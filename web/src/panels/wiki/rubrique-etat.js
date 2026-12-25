// Ce qu'une rubrique du wiki montre : sa liste rangée, cherchée et filtrée, et l'article dont l'adresse ouvre la fiche.
// Le même pour l'ordinateur (Rubrique.jsx) et le téléphone (tel/WikiTel.jsx) ; chacun le présente à sa façon.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { facettes, filtrerSections, nombreFiltres } from '@core/wiki-filtres.mjs';
import { correspond, lire, rangerSections } from '@core/wiki-recherche.mjs';
import { useLang } from '../../lang.jsx';
import { chercherWiki, contexteDe, estArticle, lexiqueDe, sectionsDe, trouverArticle } from '../../wiki.js';

/** Rubriques sans choix de personnage : la même chose pour tous. */
const COMMUNES = ['ascendances', 'affixes', 'artisanat', 'augmentations', 'delire', 'ameliorations', 'zones', 'mecaniques', 'glossaire'];
/** Aucun filtre. Un filtre qu'on ne pose pas n'a pas de valeur (wiki-filtres.mjs) ; les émotions sont la palette des recettes. */
export const TOUT = { emotions: [], seules: false };
const uniques = (sections) => [...new Map(sections.flatMap((s) => s.items).map((it) => [it.id, it])).values()];

/**
 * id : article dont l'adresse ouvre la fiche ; q, setQ : recherche dans la rubrique ; cls, setCls : personnage ('all' : tous)
 * choixVoulu : les filtres demandés en y arrivant ; choixPris() : c'est fait
 */
export function useRubrique({ data, rubrique, id, q, setQ, choixVoulu, choixPris, cls, setCls }) {
  const { lang } = useLang();
  const [choix, setChoix] = useState({ ...TOUT, ...choixVoulu });
  useEffect(() => choixPris(), []);
  const changer = (c) => setChoix((x) => ({ ...x, ...c }));
  const [plies, setPlies] = useState({});
  const liste = useRef(null); // ce qui défile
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
  const plier = (sec) => setPlies((c) => ({ ...c, [sec]: !c[sec] }));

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

  return { choix, changer, effacer, filtres, poses, commune, dist, cherche, demande, lexique, sections, total, chezTous, ailleurs, article, premierCommun, plies, plier, allerA, liste };
}
