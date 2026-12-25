// Une rubrique du wiki : son sommaire, sa liste rangée, et la fiche de l'article choisi (sur téléphone, par-dessus la liste).
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { correspond } from '@core/wiki-recherche.mjs';
import { rubriqueParMot } from '../../adresse.js';
import { pressable } from '../../a11y.js';
import { isSandbox } from '../../sandbox.js';
import { useLang } from '../../lang.jsx';
import Icone from '../../components/Icone.jsx';
import { THEMES } from '../../library-sections.js';
import { useIsMobile } from '../../mobile.js';
import { FAMILLES } from '../../wiki-recettes.js';
import { chercherWiki, estArticle, sectionsDe, trouverArticle } from '../../wiki.js';
import { AideAmeliorer } from './Ameliorer.jsx';
import { AideDelire, Palette } from './Delire.jsx';
import Entree from './Entree.jsx';
import Fiche from './Fiche.jsx';

/** Rubriques sans choix de personnage : la même chose pour tous. */
const COMMUNES = ['artisanat', 'augmentations', 'delire', 'ameliorations', 'glossaire'];
/** À lire avant de choisir un article. */
const AIDES = { delire: AideDelire, ameliorations: AideAmeliorer };
/** Les filtres propres à une rubrique, quand rien n'est choisi. */
const TOUT = { theme: 'all', emotions: [], seules: false, famille: 'all' };

/** Sections qui contiennent ce qu'on cherche, sans les titres restés vides. */
function filtrer(sections, q) {
  const l = q.trim() ? sections.map((s) => ({ ...s, items: s.items.filter((it) => correspond(it, q)) })) : sections;
  const out = [];
  for (let i = 0; i < l.length; i++) {
    const s = l[i];
    if (s.depth === 1) {
      const dedans = new Set(); // un article peut être dans plusieurs sections
      for (let j = i + 1; j < l.length && l[j].depth !== 1; j++) for (const it of l[j].items) dedans.add(it.id);
      if (dedans.size) out.push({ ...s, total: dedans.size });
    } else if (s.items.length) out.push(s);
  }
  return out;
}

function Classes({ data, build, cls, setCls }) {
  return (
    <div className="lib-classes" role="group" aria-label="Personnage">
      {data.graph.classes.map((c) => (
        <button key={c.id} className={`lib-class ${cls === c.id ? 'on' : ''}`} aria-pressed={cls === c.id} onClick={() => setCls(c.id)} title={`${c.name} : ${c.ascendancies.map((a) => a.name).join(', ')}`}>
          <span className="portrait" style={{ backgroundImage: c.background ? `url(/assets/${c.background.image})` : undefined }} />
          <span className="nm">{c.name}</span>
          {c.id === build.class && <span className="mine">{isSandbox(build) ? 'bac à sable' : 'votre build'}</span>}
        </button>
      ))}
      <button className={`lib-class all ${cls === 'all' ? 'on' : ''}`} aria-pressed={cls === 'all'} onClick={() => setCls('all')}>
        <span className="portrait">✦</span>
        <span className="nm">Toutes</span>
      </button>
    </div>
  );
}

function Sommaire({ sections, premierCommun, allerA }) {
  return (
    <nav className="lib-nav" aria-label="Sommaire">
      {sections.map((s, i) => {
        if (s.depth === 1) {
          return (
            <div key={s.id}>
              {s.id === premierCommun && <div className="lib-nav-sep">Communs à toutes les classes</div>}
              <div className="lib-nav-h" {...pressable(() => allerA(s.id))}>{s.title} <span className="cnt">({s.total})</span></div>
            </div>
          );
        }
        // intertitre quand le groupe change (« Gemmes d'aptitude », « Gemmes d'esprit », « Soutiens rouges »…)
        const avant = sections[i - 1];
        return (
          <div key={s.id}>
            {s.groupe && s.groupe !== (avant?.depth === 2 ? avant.groupe : null) && <div className="lib-nav-g">{s.groupe}</div>}
            <div className={`lib-nav-i ${s.groupe ? 'sub' : ''}`} {...pressable(() => allerA(s.id))}>{s.title} <span className="cnt">({s.items.length})</span></div>
          </div>
        );
      })}
    </nav>
  );
}

/**
 * id : article dont l'adresse ouvre la fiche ; q : filtre de la rubrique ; retour : d'où l'on vient, { rubrique, id, nom }
 * ouvrir(rubrique, id, retour) : aller à une fiche ; chercherDans(rubrique, q) : aller à une rubrique déjà filtrée
 */
export default function Rubrique({ rubrique, id, q, setQ, cls, setCls, retour, ouvrir, revenir, fermer, chercherDans, outils, ...ctx }) {
  const { data, build } = ctx;
  const { lang } = useLang();
  const { nom } = rubriqueParMot.get(rubrique);
  const mobile = useIsMobile();
  const [choix, setChoix] = useState(TOUT);
  const changer = (c) => setChoix((x) => ({ ...x, ...c }));
  const Aide = AIDES[rubrique];
  const [plies, setPlies] = useState({});
  const liste = useRef(null);
  const commune = COMMUNES.includes(rubrique);
  const dist = useMemo(() => (cls === 'all' ? null : data.graph.distances({ class: cls, ascendancy: null, tree: { nodes: [] } })), [cls, data.graph]);

  const toutes = useMemo(() => sectionsDe(data, lang, rubrique, commune ? 'all' : cls, { ...choix, dist }), [data, lang, rubrique, commune, cls, choix, dist]);
  const cherche = useDeferredValue(q); // la saisie reste fluide : la liste suit
  const sections = useMemo(() => filtrer(toutes, cherche), [toutes, cherche]);
  const article = useMemo(() => (id ? trouverArticle(data, lang, rubrique, id) : null), [data, lang, rubrique, id]);
  const ailleurs = useMemo(() => chercherWiki(data, lang, cherche).filter((r) => r.id !== rubrique), [data, lang, cherche, rubrique]);

  const total = new Set(sections.flatMap((s) => s.items.map((it) => it.id))).size; // une gemme de deux familles est dans deux sections
  const premierCommun = commune ? null : sections.find((s) => s.common)?.id;
  const allerA = (sec) => {
    setPlies((c) => ({ ...c, [sec]: false }));
    document.getElementById(`lib-${sec}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    liste.current?.scrollTo(0, 0);
  }, [cls, choix]);

  // une fiche s'ouvre par son adresse : la liste montre son article, quitte à lever le filtre ou le choix du personnage
  const aMontrer = useRef(null);
  useEffect(() => {
    aMontrer.current = id;
    if (!article) return;
    const contient = (l) => l.some((s) => s.items.some((it) => estArticle(it, id)));
    if (contient(sections)) return;
    if (!contient(toutes)) {
      setChoix(TOUT);
      if (!commune) setCls('all');
    }
    if (!correspond(article.it, q)) setQ('');
  }, [rubrique, id]);
  useEffect(() => {
    if (!aMontrer.current) return;
    const sec = sections.find((s) => s.items.some((it) => estArticle(it, aMontrer.current)));
    if (!sec) return;
    if (plies[sec.id]) return setPlies((c) => ({ ...c, [sec.id]: false }));
    const ligne = liste.current?.querySelector('.lib-entry.on');
    if (!ligne) return;
    aMontrer.current = null;
    const l = ligne.getBoundingClientRect();
    const cadre = liste.current.getBoundingClientRect();
    if (l.top < cadre.top + 44 || l.bottom > cadre.bottom) ligne.scrollIntoView({ block: 'center' });
  }, [sections, plies, id]);

  return (
    <>
      {outils}
      {!commune && <Classes data={data} build={build} cls={cls} setCls={setCls} />}
      <div className="lib-filtre">
        <input className="input" type="search" aria-label={`Filtrer : ${nom}`} placeholder="Filtrer : nom, effet, mot-clé…" value={q} onChange={(e) => setQ(e.target.value)} />
        {(rubrique === 'passifs' || rubrique === 'delire') && (
          <select className="input" value={choix.theme} onChange={(e) => changer({ theme: e.target.value })} aria-label="Thème des passifs">
            {THEMES.map(([k]) => <option key={k} value={k}>{k === 'all' ? 'Tous les thèmes' : k}</option>)}
          </select>
        )}
        {rubrique === 'ameliorations' && (
          <select className="input" value={choix.famille} onChange={(e) => changer({ famille: e.target.value })} aria-label="Sorte d'objet">
            {FAMILLES.map(([k, mot]) => <option key={k} value={k}>{mot}</option>)}
          </select>
        )}
        <span className="small muted" role="status">{total} élément{total > 1 ? 's' : ''}</span>
      </div>
      {rubrique === 'delire' && <Palette o={data.objets} choisies={choix.emotions} seules={choix.seules} changer={changer} />}
      {ailleurs.length > 0 && (
        <div className="lib-ailleurs">
          <span className="muted">Aussi dans :</span>
          {ailleurs.map((r) => <button key={r.id} className="btn small" onClick={() => chercherDans(r.id, q)}>{rubriqueParMot.get(r.id).nom} <span className="muted">{r.resultats.length}</span></button>)}
        </div>
      )}

      <div className="lib-body">
        <Sommaire sections={sections} premierCommun={premierCommun} allerA={allerA} />

        <div className="lib-list" ref={liste}>
          {mobile && Aide && <details className="lib-aide"><summary>Comment faire</summary><Aide data={data} /></details>}
          {!sections.length && <div className="empty">Rien ne correspond dans cette rubrique.</div>}
          {sections.map((s) =>
            s.depth === 1 ? (
              <div key={s.id} id={`lib-${s.id}`} className="lib-h1">
                {s.id === premierCommun && cls !== 'all' && <div className="lib-common-banner">Éléments communs à toutes les classes</div>}
                <div className="t">{s.title}</div>
                {s.hint && <div className="h">{s.hint}</div>}
              </div>
            ) : (
              <div key={s.id} id={`lib-${s.id}`} className="lib-sec">
                <div className="lib-h2" {...pressable(() => setPlies((c) => ({ ...c, [s.id]: !c[s.id] })), { 'aria-expanded': !plies[s.id] })}>
                  <span className="arrow" aria-hidden="true">{plies[s.id] ? '▸' : '▾'}</span> {s.groupe ? `${s.groupe} : ${s.title[0].toLowerCase()}${s.title.slice(1)}` : s.title}
                  <span className="cnt">({s.items.length})</span>
                  {s.hint && <span className="h">{s.hint}</span>}
                </div>
                {!plies[s.id] && (
                  <div className={`lib-grid ${rubrique}`}>
                    {s.items.map((it) => <Entree key={it.id} rubrique={rubrique} it={it} data={data} build={build} points={rubrique === 'passifs' ? dist?.get(it.id) : undefined} on={!!id && estArticle(it, id)} ouvrir={ouvrir} />)}
                  </div>
                )}
              </div>
            ),
          )}
        </div>

        <div className={`lib-detail ${id ? 'open' : ''}`}>
          {id && <button className="sheet-close lib-detail-close" aria-label="Fermer la fiche" onClick={fermer}>✕</button>}
          {id && retour && <button className="btn ghost small lib-retour" onClick={revenir}><Icone nom="retour" taille={18} /> {retour.nom}</button>}
          {article ? (
            <Fiche {...ctx} rubrique={rubrique} article={article} cls={cls} dist={dist} choisirEmotions={rubrique === 'delire' ? (emotions) => { changer({ ...TOUT, emotions }); setQ(''); if (mobile) fermer(); } : undefined} voir={(r, i) => ouvrir(r, i, { rubrique, id, nom: article.it.name })} />
          ) : id ? (
            <div className="empty">Cette fiche n'existe pas, ou plus, dans le jeu.</div>
          ) : Aide ? <Aide data={data} /> : (
            <div className="empty">
              Choisissez un élément.
              {!commune && <p className="small">Le personnage choisi en haut range tout : d'abord ce qui est propre à la classe (ascendances, famille de gemmes, armes et armures adaptées), puis, en bas, ce qui est commun à toutes les classes.</p>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
