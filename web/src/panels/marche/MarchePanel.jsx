// Le marché : combien coûte un objet en ce moment, en Orbes divins, du chaos et exaltés. Une recherche, douze rayons, et la fiche de
// chaque objet. Rien à voir avec un build ; le wiki y mène. Prix : web/src/marche.js, règles : src/core/marche*.mjs.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { chercher, faireLexique } from '@core/wiki-recherche.mjs';
import { articleParId, ficheParId } from '@core/marche-articles.mjs';
import { MONNAIES, montant, pourcent, precis, RAYONS, TROIS, troisPrix, TYPES_BOURSE } from '@core/marche.mjs';
import { adresseDe, courtId } from '../../adresse.js';
import { ChoixLigue, ErreurPrix, heureDe, Ninja } from '../../components/Marche.jsx';
import Icone from '../../components/Icone.jsx';
import Page from '../../components/Page.jsx';
import { useLang } from '../../lang.jsx';
import { useArticles } from '../../marche.js';
import { isTouchInput, useIsMobile } from '../../mobile.js';
import { pile } from '../../tel/pile.js';
import { TeteSous } from '../../tel/retour.jsx';
import FicheMarche from './FicheMarche.jsx';
import { Courbe, IconeMonnaie, ImageArticle, LienMarche } from './commun.jsx';

const rayonParMot = new Map(RAYONS.map((r) => [r.mot, r]));
const RESULTATS = 60;
const BASES = 6;

/** Les articles dans la langue affichée, sous les noms de champs que lit la recherche. */
const useVus = (articles, lang) => useMemo(() => {
  const autre = lang === 'en' ? 'fr' : 'en';
  const titres = new Map(RAYONS.flatMap((r) => r.types));
  return articles.map((a) => ({
    ...a,
    name: a.nom[lang],
    nameEn: a.nom[autre],
    precisionVue: a.precision?.[lang],
    tags: [titres.get(a.type), ...['precision', 'base'].flatMap((c) => (a[c] ? [a[c].fr, a[c].en] : []))].filter(Boolean),
  }));
}, [articles, lang]);

/** Ce qui répond à la recherche : { trouves, bases } ; bases : objets sans prix à eux, qui dépendent de leurs affixes. */
function useRecherche(data, lang, vus, q) {
  const bases = useMemo(() => data.items.bases.filter((b) => !b.cachee).map((b) => ({ id: b.id, name: b.name, nameEn: b.nameEn, classFr: b.classFr, iconUrl: b.iconUrl })), [data]);
  // une faute se corrige avec les noms du marché : ceux du wiki sont bien plus nombreux, et n'ont pas tous un prix
  const lexique = useMemo(() => faireLexique({ glossaire: data.glossary, lang, articles: () => [...vus, ...bases] }), [data, lang, vus, bases]);
  return useMemo(() => {
    if (!q.trim()) return null;
    const dans = (articles) => chercher([{ id: 'x', articles }], q, lexique)[0]?.resultats || [];
    return { trouves: dans(vus.filter((a) => !a.secondaire)), bases: dans(bases).slice(0, BASES) };
  }, [lexique, vus, bases, q]);
}

const TRIS = {
  prix: (a, b) => (b.divins || 0) - (a.divins || 0),
  nom: (a, b) => a.name.localeCompare(b.name, 'fr') || (a.niveau || 0) - (b.niveau || 0),
  tendance: (a, b) => (b.semaine?.tendance ?? -Infinity) - (a.semaine?.tendance ?? -Infinity),
};

const Nom = ({ a }) => (
  <span className="marche-nom">
    <span className={a.unique ? 'nom-unique' : undefined}>{a.name}</span>
    {a.precisionVue && <span className="muted">{a.precisionVue}</span>}
  </span>
);

/** Ordinateur : un tableau, une colonne par monnaie. */
function Tableau({ groupes, cours, ouvert, tri, setTri, aller }) {
  const tete = (cle, contenu, reste) => (
    <th scope="col" aria-sort={tri === cle ? (cle === 'nom' ? 'ascending' : 'descending') : undefined} {...reste}>
      {setTri ? <button className={tri === cle ? 'on' : ''} onClick={() => setTri(cle)}>{contenu}</button> : <span>{contenu}</span>}
    </th>
  );
  return groupes.map(({ titre, articles }) => (
    <table key={titre || 'x'} className="marche-table">
      <caption className={titre ? undefined : 'cache-lecteur'}>{titre || 'Résultats'} {titre && <span className="muted">{articles.length}</span>}</caption>
      <thead>
        <tr>
          {tete('nom', 'Objet')}
          {TROIS.map((id) => <Colonne key={id} id={id} tete={tete} />)}
          {tete('tendance', '7 jours', { className: 'marche-semaine' })}
        </tr>
      </thead>
      <tbody>
        {articles.map((a) => (
          <tr key={a.id} className={ouvert === a.id ? 'on' : ''} onClick={() => aller(a.id)}>
            <th scope="row">
              <LienMarche id={a.id} aller={aller} aria-current={ouvert === a.id || undefined}><ImageArticle a={a} /><Nom a={a} /></LienMarche>
            </th>
            {a.divins ? troisPrix(a.divins, cours).map((p) => <td key={p.id} className={p.usuelle ? 'usuelle' : ''}>{p.valeur ?? '?'}</td>) : <td colSpan={3} className="muted">pas de prix connu</td>}
            <td className="marche-semaine">{a.semaine && <><Courbe semaine={a.semaine} />{pourcent(a.semaine.tendance)}</>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ));
}
const Colonne = ({ id, tete }) => tete('prix', <><IconeMonnaie id={id} /><span className="marche-mot">{MONNAIES[id][1]}</span></>, { className: 'marche-prix', title: MONNAIES[id][1] });

/** Téléphone : une ligne par objet, son prix dans la monnaie où il se vend ; les autres sont dans sa fiche. */
function Lignes({ groupes, cours, aller }) {
  return groupes.map(({ titre, articles }) => (
    <section key={titre || 'x'}>
      {titre && <h2 className="marche-titre">{titre} <span className="muted">{articles.length}</span></h2>}
      <div className="marche-lignes">
        {articles.map((a) => (
          <LienMarche key={a.id} id={a.id} aller={aller} className="marche-ligne">
            <ImageArticle a={a} />
            <Nom a={a} />
            <span className="marche-ligne-prix">
              {a.divins ? <b>{montant(a.divins, cours)}</b> : <span className="muted">pas de prix</span>}
              {a.semaine && <span className="muted">{pourcent(a.semaine.tendance)}</span>}
            </span>
          </LienMarche>
        ))}
      </div>
    </section>
  ));
}

/** Ce que valent les monnaies entre elles, et l'heure de ces prix. */
function Cours({ m }) {
  const { cours, lu, ligue, entier, enPanne, table, bourse } = m;
  const autres = TROIS.filter((id) => id !== 'divine' && cours[id]);
  const partiel = [table, bourse].some((t) => t && !t.complet);
  return (
    <div className="marche-cours">
      {cours.divine && autres.length > 0 && (
        <p className="marche-egal">
          <span><IconeMonnaie id="divine" /><b>1</b> {MONNAIES.divine[0]}</span>
          {autres.map((id) => <span key={id}><i>=</i><IconeMonnaie id={id} /><b>{precis(1 / cours[id])}</b> {MONNAIES[id][1]}</span>)}
        </p>
      )}
      <p className="muted" role="status">
        {lu ? <>{ligue?.groupe === 'finie' ? 'Ligue terminée, derniers prix connus. ' : ''}Prix de <Ninja /> à {heureDe(lu)}, relus toutes les dix minutes.{!entier && !enPanne ? ' La suite arrive…' : ''}{partiel ? " Une partie n'a pas répondu." : ''}</> : !enPanne && 'Lecture des prix…'}
      </p>
      {enPanne && <ErreurPrix />}
    </div>
  );
}

/**
 * endroit : un rayon, l'identifiant d'un objet, ou null ; rayon : celui de la liste ; q : la recherche écrite ;
 * aller(endroit) : sans quitter le marché ni sa recherche ; voirFiche(rubrique, id) : dans le wiki
 */
export default function MarchePanel({ data, endroit, rayon: mot, setRayon, q, setQ, aller, voirFiche, origineDe }) {
  const { lang, raw } = useLang();
  const mobile = useIsMobile();
  const m = useArticles();
  const { articles, cours, ligue, entier, enPanne } = m;
  const vus = useVus(articles, lang);
  const cherche = useDeferredValue(q);
  const recherche = useRecherche(data, lang, vus, cherche);
  const [tri, setTri] = useState('prix');
  const champ = useRef(null);
  const liste = useRef(null);
  const fiche = useRef(null);

  const id = endroit && !rayonParMot.has(endroit) ? endroit : null;
  const article = useMemo(() => id && articleParId(vus, id), [vus, id]);
  const base = useMemo(() => (id && !article && data.items.bases.find((b) => courtId(b.id) === id)) || null, [data, id, article]);
  const inconnu = useMemo(() => (id && !article && !base ? ficheParId(raw, id) : null), [raw, id, article, base]);
  const rayon = rayonParMot.get(mot);
  const nom = article?.name || base?.name || inconnu?.nom[lang];

  useEffect(() => {
    if (id) return;
    setRayon(endroit || RAYONS[0].mot);
  }, [endroit]);
  useEffect(() => {
    liste.current?.scrollTo(0, 0);
  }, [mot, cherche]);
  // ouvert depuis le wiki, ou par son adresse : la liste derrière est celle de son rayon
  useEffect(() => {
    if (article && !q.trim()) setRayon(article.rayon);
  }, [article?.id, !q.trim()]);
  useEffect(() => {
    fiche.current?.scrollTo(0, 0);
  }, [id]);
  useEffect(() => {
    document.title = `${nom ? `${nom}, marché` : 'Marché'} - Aide Build PoE2`;
  }, [nom]);
  // prêt à écrire en arrivant ; au doigt, le clavier couvrirait les prix
  useEffect(() => {
    if (!mobile && !isTouchInput()) champ.current?.focus({ preventScroll: true });
  }, []);

  const duRayon = useMemo(() => rayon.types.map(([type, titre]) => {
    const tous = vus.filter((a) => a.type === type && !a.secondaire);
    return { titre, articles: tous.filter((a) => a.divins).sort(TRIS[tri]), sans: tous.filter((a) => !a.divins).length };
  }), [vus, rayon, tri]);
  const groupes = recherche ? [{ titre: null, articles: recherche.trouves.slice(0, RESULTATS) }].filter((g) => g.articles.length) : duRayon.filter((g) => g.articles.length);
  const sansPrix = recherche ? 0 : duRayon.reduce((n, g) => n + g.sans, 0);
  const lecture = !entier && !enPanne;
  const arrives = (rayon.types.some(([type]) => TYPES_BOURSE.includes(type)) ? m.bourse : m.table)?.complet;
  const Liste = mobile ? Lignes : Tableau;

  const outils = (
    <>
      <form className="wiki-recherche marche-recherche" role="search" onSubmit={(e) => { e.preventDefault(); if (recherche?.trouves[0] && !mobile && !isTouchInput()) aller(recherche.trouves[0].id); else champ.current?.blur(); }}>
        <Icone nom="loupe" taille={24} />
        <input ref={champ} className="input" type="search" enterKeyHint="search" aria-label="Chercher le prix d'un objet" placeholder={mobile ? 'Quel objet ?' : 'Quel objet ? Orbe, Essence, Rune, Unique…'} value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      <Cours m={m} />
      {mobile && !recherche && (
        <nav className="wiki-onglets marche-rayons" aria-label="Rayons du marché">
          {RAYONS.map((r) => <button key={r.mot} className={`btn ${mot === r.mot ? 'active' : ''}`} aria-current={mot === r.mot ? 'page' : undefined} onClick={() => aller(r.mot)}>{r.nom}</button>)}
        </nav>
      )}
    </>
  );
  const contenu = (
    <>
      <Liste groupes={groupes} cours={cours} ouvert={article?.id} tri={recherche ? null : tri} setTri={recherche ? null : setTri} aller={aller} />
      {recherche?.trouves.length > RESULTATS && <p className="muted">Et {recherche.trouves.length - RESULTATS} autres : ajoutez un mot pour préciser.</p>}
      {recherche && !recherche.trouves.length && !recherche.bases.length && !lecture && <p className="empty">Rien ne se vend sous ce nom. Essayez avec moins de mots, en français ou en anglais.</p>}
      {recherche?.bases.length > 0 && (
        <section className="marche-bases">
          <h2 className="marche-titre">Bases</h2>
          <p className="muted">Un objet Rare ou Magique n'a pas de prix fixe : tout dépend de ses affixes.</p>
          <div className="marche-lignes">
            {recherche.bases.map((b) => (
              <LienMarche key={b.id} id={b.id} aller={aller} className={`marche-ligne ${base?.id === b.id ? 'on' : ''}`}>
                <ImageArticle a={{ icone: b.iconUrl }} />
                <span className="marche-nom"><span>{b.name}</span><span className="muted">{b.classFr}</span></span>
              </LienMarche>
            ))}
          </div>
        </section>
      )}
      {!recherche && !groupes.length && !lecture && !enPanne && <p className="empty">{arrives ? 'Personne ne publie de prix pour ce rayon dans cette ligue. Choisissez-en une autre en haut de la page.' : "Les prix de ce rayon ne sont pas arrivés. Ils sont redemandés d'ici deux minutes."}</p>}
      {groupes.length > 0 && sansPrix > 0 && <p className="muted">{sansPrix > 1 ? `${sansPrix} autres n'ont` : "Un autre n'a"} pas de prix connu dans cette ligue.</p>}
    </>
  );
  const detail = id && (
    <FicheMarche key={id} a={article} base={base} inconnu={inconnu} attend={!article && !base && lecture} vus={vus} m={m} aller={aller} voirFiche={voirFiche} />
  );

  if (mobile) {
    const origine = id && origineDe(`marche/${id}`);
    const versListe = { nom: recherche ? 'Résultats' : rayon.nom, revenir: () => pile.revenirA(adresseDe('marche', null, mot === RAYONS[0].mot ? null : mot)) };
    const retour = origine || versListe;
    return (
      <section className="page marche marche-tel" aria-label="Marché">
        <div className="page-corps" ref={liste} inert={!!id}>
          <div className="marche-tete"><h1>Marché</h1><ChoixLigue /></div>
          {outils}
          {contenu}
        </div>
        {id && (
          <div className="wiki-fiche" ref={fiche}>
            <TeteSous mot={retour.nom} revenir={retour.revenir} />
            <div className="wiki-fiche-corps">{detail}</div>
          </div>
        )}
      </section>
    );
  }
  return (
    <Page titre="Marché" className="marche" actions={<ChoixLigue />}>
      {outils}
      <div className={`marche-corps ${id ? 'avec-fiche' : ''}`}>
        <div className="marche-liste" ref={liste}>{contenu}</div>
        {id && (
          <aside className="marche-detail" ref={fiche} aria-label={nom || 'Prix'}>
            <button className="btn ghost carre marche-fermer" aria-label="Fermer la fiche" onClick={() => aller(mot)}><Icone nom="croix" taille={18} /></button>
            {detail}
          </aside>
        )}
      </div>
    </Page>
  );
}
