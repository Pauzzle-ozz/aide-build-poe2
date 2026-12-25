// Filtres des rubriques du wiki : sorte, emplacement, niveau ou acte, attributs, étiquettes, thème.
// Chaque choix montre combien d'articles il laisserait, compte tenu des autres filtres : on ne tombe jamais sur une liste vide.
// Sans module Node : navigateur et tests.
import { FAMILLES_MECANIQUES, GENRES_ZONES } from './monde.mjs';

// ---------------------------------------------------------------- Niveaux et actes

/** Palier de gemme -> niveau de personnage requis pour la graver (tableau officiel des paliers). */
export const TIER_LEVEL = { 0: 1, 1: 1, 2: 3, 3: 6, 4: 10, 5: 14, 6: 18, 7: 22, 8: 26, 9: 31, 10: 36, 11: 41, 12: 46, 13: 52, 14: 58, 15: 64, 16: 66, 17: 72, 18: 78, 19: 84, 20: 90 };
/** Gemmes brutes : niveau de zone à partir duquel chacune tombe (BaseItemTypes.DropLevel), dans l'ordre de leurs niveaux. */
export const CHUTES_BRUTES = {
  aptitude: [1, 4, 7, 11, 15, 19, 23, 27, 32, 37, 42, 47, 53, 59, 62, 62, 62, 62, 62, 62],
  esprit: [null, null, null, 11, 15, 19, 23, 27, 32, 37, 42, 47, 53, 59, 62, 62, 62, 62, 62, 62],
  soutien: [1, 16, 33, 45, 55],
};
/** Niveau à partir duquel on peut graver une gemme. Un soutien ne demande aucun niveau : il attend que sa gemme brute tombe. */
export const niveauPourGraver = (g) => (g.kind === 'support' ? CHUTES_BRUTES.soutien[(g.tier || 1) - 1] : TIER_LEVEL[g.tier ?? 0]);

/** Niveaux des zones de chaque acte (table WorldAreas du jeu 1.0.1), puis les Cartes. */
export const ACTES = [
  ['acte1', 'Acte 1', 1, 15], ['acte2', 'Acte 2', 16, 32], ['acte3', 'Acte 3', 33, 45], ['acte4', 'Acte 4', 46, 53],
  ['acte5', 'Acte 5', 54, 60], ['acte6', 'Acte 6', 61, 64], ['cartes', 'Cartes', 65, Infinity],
].map(([id, nom, de, a]) => ({ id, nom, de, a, texte: a === Infinity ? `${nom}, niveau ${de} et plus` : `${nom}, niveaux ${de} à ${a}` }));

/** Niveau requis pour porter un objet, dans l'une ou l'autre langue. */
export const itemLevel = (it) => Number(/(?:Niveau|Level) (\d+)/.exec(it.requirements?.[0] || '')?.[1] || 1);

// ---------------------------------------------------------------- Thèmes (d'après le texte français des effets)

export const THEMES = [
  ['Foudre', /foudre|électrocut|foudroi/i],
  ['Feu', /\bfeu\b|embras|inflammab/i],
  ['Froid', /froid|gel\b|gèle|frigorif/i],
  ['Chaos', /chaos|poison|empoison/i],
  ['Physique', /physique|saignement|hémorragie/i],
  ['Critique', /critique/i],
  ['Attaque', /attaque|mêlée|bâton|\barmes?\b/i],
  ['Sort', /\bsorts?\b|incantation/i],
  ['Créatures et compagnons', /créature|compagnon|totem/i],
  ['Vie', /\bvie\b/i],
  ['Mana', /mana/i],
  ["Bouclier d'énergie", /bouclier d'énergie/i],
  ['Évasion', /évasion|déviation/i],
  ['Armure', /\barmure\b/i],
  ['Résistances', /résistance/i],
  ['Charges', /charges? de (pouvoir|frénésie|endurance)/i],
  ['Attributs', /\bforce\b|dextérité|intelligence|attribut/i],
  ['Esprit', /\besprit\b/i],
];
/** Nom et effets d'un article en français, quelle que soit la langue affichée. */
function texteFr(it, lang) {
  if (it.effets) return it.effets.flatMap((e) => [...(e.texte?.fr || []), ...(e.texteLie?.fr || [])]).join(' '); // augmentations
  const [nom, ...champs] = lang === 'en' ? ['nameEn', 'statsEn', 'implicitsEn', 'explicitsEn'] : ['name', 'stats', 'implicits', 'explicits'];
  return [it[nom], ...champs.flatMap((c) => it[c] || [])].join(' ');
}
export const themesDe = (it, lang = 'fr') => {
  const t = texteFr(it, lang);
  return THEMES.filter(([, re]) => re.test(t)).map(([k]) => k);
};

// ---------------------------------------------------------------- Classes d'objets, par emplacement

/** [identifiant, titre, choix de tout le groupe, classes d'objets du jeu]. */
export const GROUPES_CLASSES = [
  ['une-main', 'Armes à une main', 'Toutes les armes à une main', ['Claw', 'Dagger', 'One Hand Sword', 'One Hand Axe', 'One Hand Mace', 'Flail', 'Spear', 'Wand', 'Sceptre']],
  ['deux-mains', 'Armes à deux mains', 'Toutes les armes à deux mains', ['Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Warstaff', 'Staff', 'Bow', 'Crossbow', 'Talisman', 'TrapTool', 'FishingRod']],
  ['seconde-main', 'Seconde main', 'Toute la seconde main', ['TowerShield', 'Targe', 'CrestShield', 'Buckler', 'Focus', 'Quiver']],
  ['tenue', "Pièces d'armure", "Toutes les pièces d'armure", ['Helmet', 'Body Armour', 'Gloves', 'Boots']],
  ['accessoires', 'Accessoires', 'Tous les accessoires', ['Amulet', 'Ring', 'Belt']],
  ['autres', 'Autres objets', 'Tous les autres objets', ['Jewel', 'LifeFlask', 'ManaFlask', 'UtilityFlask', 'IncursionArm', 'IncursionLeg', 'AssassinCoin']],
];
const groupeDe = new Map(GROUPES_CLASSES.flatMap(([id, , , classes]) => classes.map((c) => [c, id])));
const ordreClasses = GROUPES_CLASSES.flatMap(([id, , , classes]) => [id, ...classes]);
const avecGroupes = (classes) => [...new Set([...classes, ...classes.map((c) => groupeDe.get(c)).filter(Boolean)])];
/** Les classes d'objets d'une valeur choisie : une classe, ou tout un emplacement. */
const classesChoisies = (v) => GROUPES_CLASSES.find(([id]) => id === v)?.[3] || [v];

const parClasse = (id, nom, tous, classesDe) => ({
  id, nom, tous,
  valeurs: (it, ctx) => avecGroupes(classesDe(it, ctx)),
  ordre: ordreClasses,
  groupes: GROUPES_CLASSES.map(([g, titre, , classes]) => [titre, [g, ...classes]]),
  nomDe: (v, ctx) => GROUPES_CLASSES.find(([g]) => g === v)?.[2] || ctx.classes?.get(v) || v,
});

// ---------------------------------------------------------------- Attributs

const ATTRIBUTS = {
  str: 'Force', dex: 'Dextérité', int: 'Intelligence',
  'str+dex': 'Force et Dextérité', 'str+int': 'Force et Intelligence', 'dex+int': 'Dextérité et Intelligence', 'str+dex+int': 'Les trois', aucun: 'Aucun',
};
/** Attributs demandés par un objet, dans l'une ou l'autre langue (« 33 For, 24 Dex »). */
const attributsRequis = (it) => {
  const s = it.requirements?.[0] || '';
  return [[/\d (For|Str)\b/, 'str'], [/\d Dex\b/, 'dex'], [/\d Int\b/, 'int']].filter(([re]) => re.test(s)).map(([, a]) => a).join('+') || 'aucun';
};
const parAttribut = (valeurs) => ({ id: 'attribut', nom: 'Attributs requis', tous: 'Tous les attributs', valeurs, ordre: Object.keys(ATTRIBUTS), nomDe: (v) => ATTRIBUTS[v] });

// ---------------------------------------------------------------- Niveau : un acte, ou de tant à tant

/** niveauDe rend null quand le jeu n'en donne pas (gemme octroyée par un objet…). */
const parNiveau = (niveauDe, nom = 'Niveau requis') => ({
  id: 'niveau', nom, tous: 'Tous les niveaux', plage: true,
  valeurs: (it, ctx) => {
    const n = niveauDe(it, ctx);
    return n == null ? [] : ACTES.filter((a) => n >= a.de && n <= a.a).map((a) => a.id);
  },
  dans: (it, { de, a }, ctx) => {
    const n = niveauDe(it, ctx);
    return n != null && n >= (de || 0) && n <= (a || Infinity);
  },
  ordre: ACTES.map((a) => a.id),
  nomDe: (v) => ACTES.find((a) => a.id === v)?.texte,
});

// ---------------------------------------------------------------- Une liste de filtres par rubrique

const parTheme = { id: 'theme', nom: 'Thème', tous: 'Tous les thèmes', valeurs: (it, ctx) => themesDe(it, ctx.lang), ordre: THEMES.map(([k]) => k), nomDe: (v) => v };
const simple = (id, nom, tous, noms, valeurs) => ({ id, nom, tous, valeurs, ordre: Object.keys(noms), nomDe: (v) => noms[v] || v });

const SORTES_PASSIFS = { keystone: 'Talents charnières', notable: 'Talents éminents', ascendance: "Talents d'ascendance", normal: 'Talents mineurs', jewel: 'Châsses de joyau', quete: 'Récompenses de quête' };
const SORTES_GEMMES = { skill: "Gemmes d'aptitude", spirit: "Gemmes d'Esprit", meta: 'Gemmes Méta', support: 'Gemmes de soutien', lineage: 'Soutiens de Lignage' };
const OBTENTIONS = { taillable: 'À graver', kalguurienne: 'Vestiges de Vérisium', lignage: 'Trouvées en jeu', objet: 'Octroyées par un objet', ascendance: 'Octroyées par une ascendance' };
const SORTES_AFFIXES = { prefixe: 'Préfixes', suffixe: 'Suffixes', corruption: 'Effets de la corruption' };
/** D'où vient un affixe : ce qui le fait apparaître sur un objet. */
export const ORIGINES_AFFIXES = { naturel: 'Au hasard', artisanat: 'Seulement par artisanat', corruption: 'Effets de la corruption', profane: 'Modificateurs Profanés', sang: 'Marques de sang' };
const ACTES_ZONES = { 1: 'Acte I', 2: 'Acte II', 3: 'Acte III', 4: 'Acte IV', 5: 'Acte V', 6: 'Acte VI' };
const SORTES_ZONES = { campagne: 'Campagne', ...Object.fromEntries(GENRES_ZONES.map(([g, titre]) => [g, titre])) };
const FAMILLES = { armures: "Pièces d'armure", armes: 'Armes', bijoux: 'Amulettes, bagues et ceintures' };

const parEtiquette = {
  id: 'etiquettes', nom: 'Étiquettes', tous: 'Toutes les étiquettes', plusieurs: true,
  valeurs: (it) => it.tags || [], nomDe: (v) => v,
};
const TYPE_OBJET = parClasse('type', "Type d'objet", "Tous les types d'objets", (it) => [it.itemClass]);

const DES_ARMES = parClasse('arme', 'Arme demandée', 'Toutes les armes', (it) => it.weaponClasses || []);
const SANS_ARME = 'sans';
/** Un soutien suit l'aptitude qu'il modifie : il ne demande rien lui-même. */
const ARME_DEMANDEE = {
  ...DES_ARMES,
  valeurs: (it, ctx) => (it.weaponClasses?.length ? DES_ARMES.valeurs(it, ctx) : it.kind === 'support' || it.kind === 'lineage' ? [] : [SANS_ARME]),
  avant: [SANS_ARME],
  ordre: [SANS_ARME, ...ordreClasses],
  nomDe: (v, ctx) => (v === SANS_ARME ? 'Sans arme particulière' : DES_ARMES.nomDe(v, ctx)),
};

export const FILTRES = {
  passifs: [
    simple('type', 'Sorte', 'Toutes les sortes', SORTES_PASSIFS, (it) => (it.isQuestReward ? ['quete'] : it.ascendancy ? ['ascendance'] : [it.type])),
    parTheme,
  ],
  gemmes: [
    simple('type', 'Sorte', 'Toutes les sortes', SORTES_GEMMES, (it) => [it.kind]),
    parEtiquette,
    parAttribut((it) => [ATTRIBUTS[it.color] ? it.color : 'aucun']),
    parNiveau((it) => (it.obtention === 'taillable' ? niveauPourGraver(it) : null), 'Niveau pour la graver'),
    ARME_DEMANDEE,
    simple('obtention', "D'où elle vient", 'Toutes les origines', OBTENTIONS, (it) => [it.obtention]),
  ],
  uniques: [TYPE_OBJET, parAttribut((it) => [attributsRequis(it)]), parNiveau(itemLevel), parTheme],
  bases: [TYPE_OBJET, parAttribut((it) => [attributsRequis(it)]), parNiveau(itemLevel)],
  affixes: [
    {
      ...parClasse('type', "Type d'objet", "Tous les types d'objets", (it) => it.classes),
      // la liste montre alors la plage et les Paliers de l'affixe sur cet objet
      montrer: (it, v, ctx) => ctx.affixeSur?.(it, classesChoisies(v)) || it,
    },
    simple('genre', 'Sorte', 'Toutes les sortes', SORTES_AFFIXES, (it) => [it.genre]),
    parTheme,
    simple('origine', "D'où il vient", 'Toutes les origines', ORIGINES_AFFIXES, (it) => [it.origine]),
  ],
  artisanat: [parClasse('pour', 'À utiliser sur', 'Tous les objets', (it) => (it.garantit || []).flatMap((g) => g.classes || []))],
  augmentations: [
    {
      ...parClasse('pour', 'À enchâsser dans', 'Tous les objets', (it, ctx) => it.effets.flatMap((e) => ctx.categories?.get(e.categorie)?.classes || [])),
      // la liste montre alors l'effet de la Rune sur cet objet, pas sur les autres
      montrer: (it, v, ctx) => {
        const voulues = classesChoisies(v);
        const effets = it.effets.filter((e) => ctx.categories?.get(e.categorie)?.classes.some((c) => voulues.includes(c)));
        return { ...it, stats: effets.flatMap((e) => [...(e.texte?.[ctx.lang] || []), ...(e.texteLie?.[ctx.lang] || [])]) };
      },
    },
    parNiveau((it) => it.niveau || 1),
    parTheme,
  ],
  delire: [parTheme],
  ameliorations: [
    simple('famille', "Sorte d'objet", 'Tous les objets', FAMILLES, (it) => it.familles || [it.famille]),
    parNiveau((it) => (it.unique ? itemLevel(it.unique) : null)),
  ],
  ascendances: [],
  zones: [
    simple('acte', 'Acte', 'Tous les actes', ACTES_ZONES, (it) => { const a = it.acte?.id ?? it.zone?.acte; return a ? [String(a)] : []; }),
    simple('type', 'Sorte', 'Toutes les sortes', SORTES_ZONES, (it) => [it.zone?.genre || 'campagne']),
    simple('gain', 'À ne pas rater', 'Toutes les zones', { permanent: 'Avec une récompense permanente' }, (it) => (it.gain ? ['permanent'] : [])),
  ],
  mecaniques: [simple('famille', 'Sorte', 'Toutes les sortes', Object.fromEntries(FAMILLES_MECANIQUES.map(([f, titre]) => [f, titre])), (it) => [it.mecanique.famille])],
  glossaire: [],
};

// ---------------------------------------------------------------- Appliquer

const valeursChoisies = (f, v) => (f.plusieurs ? v || [] : v == null || v === '' ? [] : [v]);
const actif = (f, v) => (f.plage && v && typeof v === 'object' ? !!(v.de || v.a) : valeursChoisies(f, v).length > 0);
const accepte = (f, v, it, ctx) => {
  if (!actif(f, v)) return true;
  if (f.plage && typeof v === 'object') return f.dans(it, v, ctx);
  const a = f.valeurs(it, ctx);
  return valeursChoisies(f, v).every((x) => a.includes(x));
};

/** Nombre de filtres posés. */
export const nombreFiltres = (rubrique, choix) => (FILTRES[rubrique] || []).filter((f) => actif(f, choix[f.id])).length;

/** L'article passe-t-il tous les filtres choisis ? choix : { [id du filtre]: valeur, [valeurs] ou { de, a } } */
export const passe = (it, rubrique, choix, ctx = {}) => (FILTRES[rubrique] || []).every((f) => accepte(f, choix[f.id], it, ctx));

/** Sections réduites aux articles qui passent les filtres, montrés selon ces choix. */
export function filtrerSections(sections, rubrique, choix, ctx = {}) {
  const poses = (FILTRES[rubrique] || []).filter((f) => actif(f, choix[f.id]));
  if (!poses.length) return sections;
  const montrer = poses.filter((f) => f.montrer);
  const vus = new Map(); // un article présent dans deux sections reste le même
  const voir = (it) => {
    if (!vus.has(it.id)) vus.set(it.id, montrer.reduce((x, f) => f.montrer(x, choix[f.id], ctx), it));
    return vus.get(it.id);
  };
  return sections.map((s) => ({ ...s, items: s.items.filter((it) => poses.every((f) => accepte(f, choix[f.id], it, ctx))).map((it) => (montrer.length ? voir(it) : it)) }));
}

/**
 * Les filtres d'une rubrique, avec ce que chaque choix laisserait.
 * @returns [{ id, nom, tous, plusieurs, plage, choisi, options: [{ id, nom, nombre }], groupes: [[titre, options]] | null }]
 *   sans les choix qui ne donneraient rien
 */
export function facettes(articles, rubrique, choix, ctx = {}) {
  const filtres = FILTRES[rubrique] || [];
  return filtres.map((f) => {
    const autres = filtres.filter((x) => x !== f);
    const nombres = new Map();
    for (const it of articles) {
      if (!autres.every((x) => accepte(x, choix[x.id], it, ctx))) continue;
      if (f.plusieurs && !accepte(f, choix[f.id], it, ctx)) continue; // une étiquette de plus s'ajoute aux premières
      for (const v of f.valeurs(it, ctx)) nombres.set(v, (nombres.get(v) || 0) + 1);
    }
    const choisi = choix[f.id];
    const choisies = f.plage && choisi && typeof choisi === 'object' ? [] : valeursChoisies(f, choisi);
    for (const v of choisies) if (!nombres.has(v)) nombres.set(v, 0);
    const option = (v) => ({ id: v, nom: f.nomDe(v, ctx), nombre: nombres.get(v) });
    const rang = (v) => { const i = f.ordre.indexOf(v); return i < 0 ? 999 : i; };
    const ids = [...nombres.keys()].filter((v) => !(f.plusieurs && choisies.includes(v)));
    ids.sort(f.ordre ? (a, b) => rang(a) - rang(b) : (a, b) => f.nomDe(a, ctx).localeCompare(f.nomDe(b, ctx), 'fr'));
    const groupes = f.groupes && [
      ...(f.avant || []).filter((v) => nombres.has(v)).map((v) => [null, [option(v)]]),
      ...f.groupes.map(([titre, l]) => {
        const dedans = l.filter((v) => nombres.has(v));
        // « tout le groupe » ne sert à rien quand il n'y a qu'un type dedans
        return [titre, (dedans.length === 2 && !choisies.includes(dedans[0]) ? dedans.slice(1) : dedans).map(option)];
      }).filter(([, l]) => l.length),
    ];
    return { id: f.id, nom: f.nom, tous: f.tous, plusieurs: !!f.plusieurs, plage: !!f.plage, choisi, options: ids.map(option), groupes: groupes || null };
  });
}
