// Contenu de la rubrique « Affixes » du wiki : une ligne par effet, avec sa plage entière. Règles : src/core/wiki-affixes.mjs.
import { ORDRE_THEMES, TITRE_THEME } from '@core/items-editeur.mjs';
import { DOMAINES } from '@core/items-logic.mjs';
import { etendue, famillesAffixesWiki, nomClasse, nomsDesObjets } from '@core/wiki-affixes.mjs';
import { ORIGINES_AFFIXES } from '@core/wiki-filtres.mjs';

export const GENRE_AFFIXE = { prefixe: 'Préfixe', suffixe: 'Suffixe', corruption: 'Effet de la corruption' };
/** Ce que dit la fiche d'un affixe avant son nom, selon d'où il vient. */
export const SORTE_AFFIXE = {
  naturel: (g) => GENRE_AFFIXE[g],
  artisanat: (g) => `${GENRE_AFFIXE[g]}, seulement par artisanat`,
  profane: (g) => `Modificateur Profané, ${GENRE_AFFIXE[g].toLowerCase()}`,
  sang: () => 'Marque de sang',
  corruption: () => 'Effet de la corruption',
};
export const paliersTexte = (n) => (n > 1 ? `${n} Paliers` : 'un seul Palier');

/** Ce qu'on tape pour les trouver : « préfixe de vie », « résistance casque ». */
const MOTS = { prefixe: 'affixe préfixe affix prefix', suffixe: 'affixe suffixe affix suffix', corruption: 'corruption corrompu corrupted' };
/** À note égale, la recherche montre d'abord l'équipement, puis les joyaux. */
const rangDe = (f) => (f.origine !== 'naturel' ? 3 : f.passifs ? 2 : { [DOMAINES.objet]: 0, [DOMAINES.piece]: 4 }[f.domaine] ?? 1);

/** L'article d'une famille : son nom est son effet. tables : seulement celles des objets choisis. */
function article(o, f, lang, tables = f.tables) {
  const autre = lang === 'en' ? 'fr' : 'en';
  const mods = tables === f.tables ? f.mods : [...new Set(tables.flatMap((t) => t.mods))].sort((a, b) => b.niveau - a.niveau || a.id.localeCompare(b.id));
  const classes = [...new Set(f.tables.flatMap((t) => t.ou.map((x) => x.classe)))];
  return {
    id: f.id, famille: f, genre: f.genre, origine: f.origine,
    name: etendue(o, mods, lang).join(', '), nameEn: etendue(o, mods, autre).join(', '),
    classes,
    category: `${MOTS[f.genre]} ${ORIGINES_AFFIXES[f.origine]}`, rang: rangDe(f),
    tags: classes.map((c) => nomClasse(o, c, 'fr')), tagsEn: classes.map((c) => nomClasse(o, c, 'en')),
    paliers: Math.max(...tables.map((t) => t.mods.length)),
    objets: [...new Set(tables.flatMap((t) => nomsDesObjets(o, t.ou, lang).map((x) => x.nom)))],
    stats: [],
  };
}
/** Le même article, avec ce qu'il donne sur ces types d'objets. */
export const affixeSur = (o, it, classes, lang) => article(o, it.famille, lang, it.famille.tables.filter((t) => t.ou.some((x) => classes.includes(x.classe))));

const GENRES = [['prefixe', 'Préfixes'], ['suffixe', 'Suffixes']];
const parNom = (lang) => (a, b) => sansPlage(a.name).localeCompare(sansPlage(b.name), lang);
const sansPlage = (n) => n.replace(/^[^\p{L}]+/u, '');

export function affixSections(data, lang = 'fr') {
  const o = data.objets;
  const tous = [...famillesAffixesWiki(o).values()].map((f) => article(o, f, lang)).sort(parNom(lang));
  const lieu = (it) => it.id.match(/^(joyau|rayon|flacon|piece)-/)?.[1] || 'objet';
  const naturels = (l) => tous.filter((it) => it.origine === 'naturel' && lieu(it) === l);
  const parGenre = (id, items) => GENRES.map(([g, title]) => ({ id: `${id}-${g}`, depth: 2, title, items: items.filter((it) => it.genre === g) }));
  const equipement = naturels('objet');
  return [
    { id: 'aff', depth: 1, title: "Affixes de l'équipement", hint: "ils apparaissent au hasard sur un objet Magique ou Rare ; chaque type d'objet a les siens", items: [] },
    ...GENRES.flatMap(([g, groupe]) => ORDRE_THEMES.filter((t) => TITRE_THEME[t]).map((t) => ({ id: `aff-${g}-${t}`, depth: 2, groupe, title: TITRE_THEME[t], items: equipement.filter((it) => it.genre === g && it.famille.theme === t) })).filter((s) => s.items.length)),
    { id: 'aff-joyau', depth: 1, title: 'Affixes des joyaux', items: [] },
    ...parGenre('aff-joyau', naturels('joyau')),
    { id: 'aff-rayon', depth: 1, title: 'Affixes des joyaux perdus dans le temps', hint: 'ils agissent sur les Talents situés dans le Rayon du joyau', items: [] },
    ...parGenre('aff-rayon', naturels('rayon')),
    { id: 'aff-flacon', depth: 1, title: 'Affixes des Flacons et des Charmes', items: [] },
    ...parGenre('aff-flacon', naturels('flacon')),
    { id: 'aff-autres', depth: 1, title: 'Autres façons de les avoir', items: [] },
    { id: 'aff-artisanat', depth: 2, title: 'Seulement par artisanat', hint: "Essences parfaites, Alliages, Émotions liquides… : ils n'apparaissent jamais au hasard", items: tous.filter((it) => it.origine === 'artisanat') },
    { id: 'aff-corruption', depth: 2, title: 'Effets de la corruption', hint: "ce qu'un Orbe vaal peut ajouter", items: tous.filter((it) => it.origine === 'corruption') },
    { id: 'aff-profane', depth: 2, title: 'Modificateurs Profanés', hint: 'ajoutés avec un os, révélés au Puits des Âmes', items: tous.filter((it) => it.origine === 'profane') },
    { id: 'aff-sang', depth: 2, title: 'Marques de sang', hint: "une seule par objet, révélée quand il est Reforgé", items: tous.filter((it) => it.origine === 'sang') },
    { id: 'aff-piece', depth: 1, title: 'Affixes de la Pièce de Prospéro', items: [] },
    ...parGenre('aff-piece', naturels('piece')),
  ];
}
