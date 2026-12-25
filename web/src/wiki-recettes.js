// Contenu de deux rubriques du wiki : « Recettes de Délire » (ce qu'on fait des Émotions liquides) et « Uniques à améliorer ».
import { apercuForge, familleDe, insigneDe, objetDe, titreFacon } from '@core/ameliorations.mjs';
import { emotionSimple, emotionsDe, recetteVa } from '@core/instillation.mjs';
import { THEMES, artisanatSections, garantiesDe, groupTitle, itemLevel, matchTheme } from './library-sections.js';

const autreLangue = (lang) => (lang === 'en' ? 'fr' : 'en');

// ---------------------------------------------------------------- Recettes de Délire

const FAMILLES_JOYAU = [
  ['joyau', 'Sur un Joyau basique Rare', "retire un modificateur au hasard, puis ajoute l'un de ceux-ci", (id) => !id.includes('TimeLost')],
  ['antique', 'Sur un Joyau perdu dans le temps', "retire un modificateur au hasard, puis ajoute l'un de ceux-ci", (id) => id.includes('TimeLost')],
];

/** choix : { theme, emotions: [ids choisis], seules } */
export function delireSections(data, lang = 'fr', { theme = 'all', emotions = [], seules = false } = {}) {
  const o = data.objets;
  const autre = autreLangue(lang);
  const courts = new Map(emotionsDe(o, lang).map((e) => [e.id, e.court]));
  const noms = (t, l) => t.emotions.map((e) => e.nom[l]).join(', ');
  const talents = [...(o.instillables?.values() || [])]
    .filter((t) => recetteVa(t, emotions, seules))
    .map((t) => {
      const n = data.tree.nodes[t.id];
      return { ...n, genre: 'talent', talent: t, recette: t.emotions.map((e) => ({ id: e.id, icone: e.icone, court: courts.get(e.id) })), description: noms(t, lang), descriptionEn: noms(t, autre) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, lang));
  const themes = THEMES.slice(1).map(([k]) => [k, talents.filter((t) => matchTheme(t, k))]);
  const ranges = new Set(themes.flatMap(([, l]) => l));
  const surAmulette = [
    { id: 'delire-amulette', depth: 1, title: 'Talents éminents, sur une amulette', hint: "trois Émotions liquides, dans l'ordre indiqué ; un Talent éminent est rangé dans chaque thème qui lui va", items: [] },
    ...(theme === 'all' ? [{ id: 'delire-seulement', depth: 2, title: 'Seulement par instillation', hint: "absents de l'arbre : c'est la seule façon de les avoir", items: talents.filter((t) => !t.links?.length) }] : []),
    ...[...themes, ['Autres', talents.filter((t) => !ranges.has(t))]].filter(([k]) => theme === 'all' || k === theme).map(([k, items]) => ({ id: `delire-${k}`, depth: 2, title: k, items })),
  ];
  const liquides = artisanatSections(data, lang).find((s) => s.id === 'art-emotion').items
    .filter((e) => !emotions.length || emotions.includes(emotionSimple(e.id)))
    .map((e) => ({ ...e, genreArtisanat: e.genre, genre: 'emotion', garanties: garantiesDe(o, e, lang) }));
  const surJoyau = theme === 'all' ? [
    { id: 'delire-joyaux', depth: 1, title: 'Modificateurs, sur un joyau', hint: "une seule Émotion liquide, utilisée directement sur le joyau ; l'effet dépend de sa couleur", items: [] },
    ...FAMILLES_JOYAU.map(([id, title, hint, va]) => ({ id: `delire-${id}`, depth: 2, title, hint, items: liquides.filter((e) => va(e.id)) })),
  ] : [];
  // des émotions choisies : leurs quelques effets sur les joyaux se lisent d'abord
  return emotions.length ? [...surJoyau, ...surAmulette] : [...surAmulette, ...surJoyau];
}

// ---------------------------------------------------------------- Uniques à améliorer

export const FAMILLES = [['all', 'Tous les objets'], ['armures', "Pièces d'armure"], ['armes', 'Armes'], ['bijoux', 'Amulettes, bagues et ceintures']];
const FACONS = [
  ['carte', 'Échanges trouvés', "l'endroit et les étapes sont connus", (f) => f.genre === 'echange' && f.etat === 'sur'],
  ['autre', 'Autres façons', 'sans échange secret', (f) => f.genre === 'autre'],
  ['inconnu', "Échanges que personne n'a encore trouvés", "le jeu les prévoit, mais l'endroit reste inconnu", (f) => f.etat === 'inconnu'],
  ['inactif', 'Échange pas encore activé', 'gardez vos objets pour le jour où il le sera', (f) => f.etat === 'inactif'],
];
const ORDRE_FAMILLES = ['armures', 'armes', 'bijoux'];

/** choix : { famille } */
export function ameliorationSections(data, lang = 'fr', { famille = 'all' } = {}) {
  const o = data.objets;
  const d = o.ameliorations;
  if (!d) return [];
  const autre = autreLangue(lang);
  const fiches = new Map(data.items.uniques.map((u) => [u.id, u]));

  const facons = d.facons.map((f) => {
    const entrees = f.entrees.map((e) => objetDe(o, e, lang));
    const recu = f.donne && objetDe(o, f.donne, lang);
    const familles = [...f.entrees, f.donne].filter(Boolean).map((x) => x.id && fiches.get(x.id)).filter(Boolean).map((u) => familleDe(u.itemClass));
    return {
      id: f.id, genre: 'facon', facon: f, name: titreFacon(o, f, lang), nameEn: titreFacon(o, f, autre), iconUrl: recu?.icone || entrees[0]?.icone || o.artisanat.get(f.artisanat)?.icone,
      stats: entrees.map((e) => e.nom), description: [f.carte?.[lang], f.lieu, f.texte].filter(Boolean).join(' '), descriptionEn: f.entrees.map((e) => objetDe(o, e, autre).nom).join(' '),
      familles: familles.length ? familles : ORDRE_FAMILLES, // une façon ouverte à tous les Uniques
    };
  }).filter((x) => famille === 'all' || x.familles.includes(famille));

  const forges = Object.entries(d.forges).filter(([id]) => fiches.has(id)).map(([id, etapes]) => {
    const u = fiches.get(id);
    return {
      id, genre: 'forge', etapes, unique: u, name: u.name, nameEn: u.nameEn, iconUrl: u.iconUrl, base: u.base, baseEn: u.baseEn, itemClass: u.itemClass, classFr: u.classFr, classPluralFr: u.classPluralFr,
      famille: familleDe(u.itemClass), savoir: etapes[0].savoir, insigne: insigneDe(o, etapes[0]), 
      stats: etapes.flatMap((e) => e.vers.map((v) => o.bases.get(v)?.nom[lang]).filter(Boolean)), description: '',
    };
  }).filter((x) => famille === 'all' || x.famille === famille);
  const parNiveau = (a, b) => itemLevel(a.unique) - itemLevel(b.unique) || a.name.localeCompare(b.name, 'fr');
  const kalguuriens = forges.filter((x) => x.savoir !== 'acte3').sort((a, b) => ORDRE_FAMILLES.indexOf(a.famille) - ORDRE_FAMILLES.indexOf(b.famille) || parNiveau(a, b));
  const parClasse = new Map();
  for (const x of forges.filter((f) => f.savoir === 'acte3')) parClasse.set(x.itemClass, [...(parClasse.get(x.itemClass) || []), x]);
  const classes = [...parClasse.values()].sort((a, b) => ORDRE_FAMILLES.indexOf(a[0].famille) - ORDRE_FAMILLES.indexOf(b[0].famille) || a[0].classFr.localeCompare(b[0].classFr, 'fr'));
  return [
    { id: 'am-secrets', depth: 1, title: 'Échanges secrets et façons cachées', hint: "ce que le jeu n'explique pas ; les étapes viennent de joueurs", items: [] },
    ...FACONS.map(([id, title, hint, va]) => ({ id: `am-${id}`, depth: 2, title, hint, items: facons.filter((x) => va(x.facon)) })),
    { id: 'am-enclume', depth: 1, title: "À l'Enclume de Vérisium", hint: 'le même Unique, reforgé sur un Type de base plus puissant', items: [] },
    { id: 'am-kalguuriens', depth: 2, title: 'Uniques kalguuriens', hint: "recette à trouver en fin de jeu, puis une version tirée au hasard", items: kalguuriens },
    ...classes.map((items) => ({ id: `am-${items[0].itemClass}`, depth: 2, groupe: { armures: "Pièces d'armure", armes: 'Armes', bijoux: 'Bijoux' }[items[0].famille], title: groupTitle(items[0], items[0].itemClass), items: items.sort(parNiveau) })),
  ];
}

/** Sous-titre d'une ligne de « Uniques à améliorer ». */
export function sousAmelioration(it, o, lang = 'fr') {
  if (it.genre === 'forge') {
    const e = it.etapes.at(-1);
    const { avant, versions } = apercuForge(o, it.id, e, lang);
    if (versions.length > 1) return `Une version au hasard parmi ${versions.length}`;
    const [v] = versions[0].valeurs;
    return v ? `${v.nom} : ${v.avant || 'aucune'} → ${v.apres || 'aucune'}` : `${avant} → ${versions[0].nom}`;
  }
  const { facon: f } = it;
  const lieu = f.carte ? `Carte ${f.carte[lang] || f.carte.fr}` : f.lieu;
  if (f.etat === 'sur') return [lieu, { equipe: 'objet équipé', inventaire: "objet dans l'inventaire", soi: 'objet sur vous' }[f.porter]].filter(Boolean).join(', ');
  return f.etat === 'inactif' ? 'Pas encore activé dans le jeu' : 'Endroit inconnu';
}
