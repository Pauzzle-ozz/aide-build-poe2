// Une rubrique du wiki : son sommaire, sa liste rangée, et la fiche de l'article choisi (sur téléphone, par-dessus la liste).
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { facettes, filtrerSections, nombreFiltres } from '@core/wiki-filtres.mjs';
import { correspond, extrait, lire, rangerSections } from '@core/wiki-recherche.mjs';
import { rubriqueParMot } from '../../adresse.js';
import { pressable } from '../../a11y.js';
import { isSandbox } from '../../sandbox.js';
import { useLang } from '../../lang.jsx';
import Icone from '../../components/Icone.jsx';
import { useIsMobile } from '../../mobile.js';
import { chercherWiki, contexteDe, estArticle, lexiqueDe, sectionsDe, trouverArticle } from '../../wiki.js';
import { AideAmeliorer } from './Ameliorer.jsx';
import Compris from './Compris.jsx';
import { AideDelire, Palette } from './Delire.jsx';
import Entree from './Entree.jsx';
import Fiche from './Fiche.jsx';
import Filtres, { Effacer } from './Filtres.jsx';

/** Rubriques sans choix de personnage : la même chose pour tous. */
const COMMUNES = ['affixes', 'artisanat', 'augmentations', 'delire', 'ameliorations', 'glossaire'];
/** À lire avant de choisir un article. */
const AIDES = { delire: AideDelire, ameliorations: AideAmeliorer };
/** Aucun filtre. Un filtre qu'on ne pose pas n'a pas de valeur (wiki-filtres.mjs) ; les émotions sont la palette des recettes. */
const TOUT = { emotions: [], seules: false };
const uniques = (sections) => [...new Map(sections.flatMap((s) => s.items).map((it) => [it.id, it])).values()];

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
 * ouvrir(rubrique, id, retour) : aller à une fiche ; chercherDans(rubrique, q, choix) : aller à une rubrique déjà filtrée
 * choixVoulu : les filtres demandés en y arrivant ; choixPris() : c'est fait
 */
export default function Rubrique({ rubrique, id, q, setQ, choixVoulu, choixPris, cls, setCls, retour, ouvrir, revenir, fermer, chercherDans, outils, ...ctx }) {
  const { data, build } = ctx;
  const { lang } = useLang();
  const { nom } = rubriqueParMot.get(rubrique);
  const mobile = useIsMobile();
  const [choix, setChoix] = useState({ ...TOUT, ...choixVoulu });
  useEffect(() => choixPris(), []);
  const changer = (c) => setChoix((x) => ({ ...x, ...c }));
  const Aide = AIDES[rubrique];
  const [plies, setPlies] = useState({});
  const liste = useRef(null);
  const commune = COMMUNES.includes(rubrique);
  const dist = useMemo(() => (cls === 'all' ? null : data.graph.distances({ class: cls, ascendancy: null, tree: { nodes: [] } })), [cls, data.graph]);

  const cherche = useDeferredValue(q); // la saisie reste fluide : la liste suit
  const lexique = lexiqueDe(data, lang);
  const ctxFiltres = contexteDe(data, lang);
  // les recettes se rangent par thème : en choisir un ne garde que sa section
  const ranger = (theme, classe = commune ? 'all' : cls) => sectionsDe(data, lang, rubrique, classe, { emotions: choix.emotions, seules: choix.seules, theme, dist });
  const base = useMemo(() => ranger(null), [data, lang, rubrique, commune, cls, choix.emotions, choix.seules, dist]);
  const toutes = useMemo(
    () => filtrerSections(rubrique === 'delire' && choix.theme ? ranger(choix.theme) : base, rubrique, choix, ctxFiltres),
    [base, rubrique, choix, ctxFiltres],
  );
  const sections = useMemo(() => rangerSections(toutes, cherche, lexique), [toutes, cherche, lexique]);
  const filtres = useMemo(() => facettes(uniques(rangerSections(base, cherche, lexique)), rubrique, choix, ctxFiltres), [base, cherche, lexique, rubrique, choix, ctxFiltres]);
  const demande = useMemo(() => lire(cherche, lexique), [cherche, lexique]);
  const poses = nombreFiltres(rubrique, choix);
  // le personnage choisi laisse de côté les gemmes et les ascendances des autres : dire que la recherche y a trouvé quelque chose
  const chezTous = useMemo(
    () => (commune || cls === 'all' || !(cherche.trim() || poses) ? 0 : uniques(rangerSections(filtrerSections(ranger(null, 'all'), rubrique, choix, ctxFiltres), cherche, lexique)).length),
    [commune, cls, cherche, poses, rubrique, choix, ctxFiltres, lexique],
  );
  const effacer = () => setChoix((x) => ({ ...TOUT, emotions: x.emotions, seules: x.seules }));
  const article = useMemo(() => (id ? trouverArticle(data, lang, rubrique, id) : null), [data, lang, rubrique, id]);
  const ailleurs = useMemo(() => chercherWiki(data, lang, cherche).filter((r) => r.id !== rubrique), [data, lang, cherche, rubrique]);

  const total = uniques(sections).length; // une gemme de deux familles est dans deux sections
  const premierCommun = commune ? null : sections.find((s) => s.common)?.id;
  const allerA = (sec) => {
    setPlies((c) => ({ ...c, [sec]: false }));
    document.getElementById(`lib-${sec}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    liste.current?.scrollTo(0, 0);
  }, [cls, choix, cherche]);

  // une fiche s'ouvre par son adresse : la liste montre son article, quitte à lever le filtre ou le choix du personnage
  const aMontrer = useRef(null);
  useEffect(() => {
    aMontrer.current = id;
    if (!article) return;
    const contient = (l) => l.some((s) => s.items.some((it) => estArticle(it, id)));
    if (contient(sections)) return;
    if (!contient(toutes)) {
      setChoix(TOUT);
      if (!commune && !contient(base)) setCls('all');
    }
    if (!correspond(article.it, q, lexique)) setQ('');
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
        <input className="input" type="search" aria-label={`Chercher dans : ${nom}`} placeholder="Chercher : nom, effet, mot-clé…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="small muted" role="status">{total} élément{total > 1 ? 's' : ''}</span>
        {!mobile && poses > 0 && <Effacer effacer={effacer} />}
      </div>
      <Compris data={data} q={cherche} ouvrir={ouvrir} />
      <Filtres filtres={filtres} poses={poses} total={total} changer={changer} effacer={effacer} />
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
          {!sections.length && (
            <div className="empty">
              Rien ne correspond dans cette rubrique{poses ? ' avec ces filtres' : ''}.
              {poses > 0 && <p><Effacer effacer={effacer} /></p>}
            </div>
          )}
          {chezTous > total && (
            <p className="lib-autres">
              {chezTous - total === 1 ? '1 autre réponse appartient à un autre personnage.' : `${chezTous - total} autres réponses appartiennent à d'autres personnages.`}{' '}
              <button className="btn small" onClick={() => setCls('all')}>Voir pour toutes les classes</button>
            </p>
          )}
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
                    {s.items.map((it) => <Entree key={it.id} rubrique={rubrique} it={it} data={data} build={build} points={rubrique === 'passifs' ? dist?.get(it.id) : undefined} trouve={extrait(it, demande, lexique)} on={!!id && estArticle(it, id)} ouvrir={ouvrir} />)}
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
            <Fiche {...ctx} rubrique={rubrique} article={article} cls={cls} dist={dist} chercherDans={chercherDans} depuis={retour} classe={rubrique === 'affixes' ? choix.type : null} choisirEmotions={rubrique === 'delire' ? (emotions) => { changer({ ...TOUT, emotions }); setQ(''); if (mobile) fermer(); } : undefined} voir={(r, i) => ouvrir(r, i, { rubrique, id, nom: article.it.name })} />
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
