// Contenu du wiki, rubrique par rubrique : rien n'est préparé avant qu'on ouvre la rubrique ou qu'on cherche.
import { passe } from '@core/wiki-filtres.mjs';
import { chercher, faireLexique } from '@core/wiki-recherche.mjs';
import { RUBRIQUES, courtId } from './adresse.js';
import { affixSections, affixeSur } from './wiki-affixes.js';
import { ameliorationSections, delireSections } from './wiki-recettes.js';
import { classeSections, mecaniqueSections, monnaieSections, zoneSections } from './wiki-monde.js';
import { passiveSections, gemSections, uniqueSections, baseSections, glossarySections, artisanatSections, augmentationSections } from './library-sections.js';

const SECTIONS = {
  passifs: (d, lang, classe, choix) => passiveSections(d, classe, choix),
  gemmes: (d, lang, classe) => gemSections(d, classe),
  uniques: (d, lang, classe) => uniqueSections(d, classe),
  bases: (d, lang, classe) => baseSections(d, classe),
  affixes: (d, lang) => affixSections(d, lang),
  ascendances: (d, lang) => classeSections(d, lang),
  artisanat: (d, lang) => [...artisanatSections(d, lang), ...monnaieSections(d, lang)],
  augmentations: (d, lang) => augmentationSections(d, lang),
  delire: (d, lang, classe, choix) => delireSections(d, lang, choix),
  ameliorations: (d, lang) => ameliorationSections(d, lang),
  zones: (d, lang) => zoneSections(d, lang),
  mecaniques: (d, lang) => mecaniqueSections(d, lang),
  glossaire: (d) => glossarySections(d),
};

const memoire = new WeakMap(); // vue des données (une par langue) -> ce qui en a déjà été préparé
const garde = (data, cle, faire) => {
  if (!memoire.has(data)) memoire.set(data, new Map());
  const m = memoire.get(data);
  if (!m.has(cle)) m.set(cle, faire());
  return m.get(cle);
};
export const sousTypes = (data) => garde(data, 'sousTypes', () => new Map(data.items.bases.map((b) => [b.nameEn, b.pob?.subType])));

/** Sections d'une rubrique, rangées pour une classe (ou 'all'). choix : ce qui change le rangement lui-même ({ dist } pour les passifs, { emotions, theme }…). */
export const sectionsDe = (data, lang, rubrique, classe, choix = {}) => SECTIONS[rubrique]({ ...data, baseSubType: sousTypes(data) }, lang, classe, choix);

/** Tous les articles d'une rubrique : identifiant court -> { it, sec }. Un Talent mineur répond aussi à l'identifiant de ses copies. */
export const articlesDe = (data, lang, rubrique) => garde(data, rubrique, () => {
  const m = new Map();
  for (const sec of sectionsDe(data, lang, rubrique, 'all')) for (const it of sec.items) for (const id of it.ids || [it.id]) if (!m.has(courtId(id))) m.set(courtId(id), { it, sec });
  return m;
});
const listeDe = (data, lang, rubrique) => garde(data, `liste ${rubrique}`, () => [...new Set([...articlesDe(data, lang, rubrique).values()].map((a) => a.it))]);
export const nombreDe = (data, lang, rubrique) => listeDe(data, lang, rubrique).length;

/** Les articles d'une entrée de liste et d'une adresse sont-ils les mêmes ? */
export const estArticle = (it, id) => courtId(it.id) === id || !!it.ids?.some((x) => courtId(x) === id);

/** Article d'une adresse : { it, sec }, ou null. Ce que les listes ne montrent pas (gemme retirée du jeu…) a quand même sa fiche. */
export function trouverArticle(data, lang, rubrique, id) {
  const a = articlesDe(data, lang, rubrique).get(id);
  if (a) return a.it.ids ? { ...a, it: { ...a.it, id: Number(id) } } : a;
  const it = {
    passifs: () => data.tree.nodes[id],
    gemmes: () => data.gems.find((g) => courtId(g.id) === id),
    uniques: () => data.items.uniques.find((u) => courtId(u.id) === id),
    bases: () => data.items.bases.find((b) => courtId(b.id) === id),
  }[rubrique]?.();
  return it?.name ? { it, sec: null } : null;
}

/** Ce que la recherche sait des mots du jeu et des joueurs, dans la langue affichée. */
export const lexiqueDe = (data, lang) => garde(data, 'lexique', () => faireLexique({
  glossaire: data.glossary,
  lang,
  ascendances: new Map(data.graph.classes.flatMap((c) => c.ascendancies.map((a) => [a.id, `${a.name} ${a.nameEn || ''}`]))),
  articles: () => garde(data, 'tout', () => RUBRIQUES.flatMap((r) => listeDe(data, lang, r.mot))),
}));

/** Ce que les filtres lisent en plus des articles (wiki-filtres.mjs) : langue, noms des types d'objets, emplacements des Runes. */
export const contexteDe = (data, lang) => garde(data, 'contexte', () => ({
  lang,
  classes: new Map(data.items.bases.map((b) => [b.itemClass, b.classPluralFr || b.classPluralEn || b.classFr])),
  categories: data.objets?.categoriesAug,
  affixeSur: (it, classes) => affixeSur(data.objets, it, classes, lang),
  // la Recherche intelligente lit aussi d'où viennent les Uniques, les bases runeforgées et les classes
  obtention: data.objets?.obtention,
  bases: data.objets?.bases,
  graph: data.graph,
}));

/** Ce que parcourt la Recherche intelligente (src/core/wiki-questions.mjs). */
export const sourceDe = (data, lang) => garde(data, 'questions', () => ({ articles: (rubrique) => listeDe(data, lang, rubrique), ctx: contexteDe(data, lang) }));

/** Combien d'articles d'une rubrique passent ces filtres, toutes classes comprises. */
export const nombreAvec = (data, lang, rubrique, choix) => listeDe(data, lang, rubrique).filter((it) => passe(it, rubrique, choix, contexteDe(data, lang))).length;

/** Cherche dans tout le wiki : [{ id: rubrique, resultats }], la rubrique du meilleur résultat d'abord. */
export const chercherWiki = (data, lang, q) => (q.trim() ? chercher(RUBRIQUES.map((r) => ({ id: r.mot, articles: listeDe(data, lang, r.mot) })), q, lexiqueDe(data, lang)) : []);
