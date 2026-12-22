// Rendu des descriptions de statistiques du jeu (fichiers .csd) : choix de la variante selon les valeurs,
// fonctions de format (negate, per_minute_to_per_second…), remplissage du texte, balises du glossaire.
//
// Sans module Node : sert aux scripts de données ET au navigateur (affichage des objets, éditeur d'objets).
// Le lecteur des fichiers .csd est dans scripts/data/jeu/csd.mjs ; il produit les « descriptions » rendues ici :
//
//   description = { stats: ['stat_a', 'stat_b'], langues: { English: [variante…], French: [variante…] } }
//   variante    = { conditions: ['1|#', '#'], texte: '…{0}…', fonctions?: [['negate', 1], ['canonical_line']],
//                   tableau?: true (table_only), qualiteGemme?: true (gem_quality),
//                   maison?: true (traduction du projet : le jeu n'a pas de français, voir scripts/data/maison.mjs),
//                   anglais?: true (texte encore en anglais parmi des variantes traduites) }
//
// Règles reprises de Path of Building (src/Modules/StatDescriber.lua et src/Export/statdesc.lua), complétées
// pour les formes que PoB ignore ({:+d} sans numéro, {0:+}, lignes multiples, balises <…>{…}).
// Décimales avec un point, même en français (comme le jeu).

/** Une valeur de stat : nombre, ou plage { min, max } (affixe avec ses bornes). */
function plage(v) {
  if (v !== null && typeof v === 'object') return { min: v.min ?? 0, max: v.max ?? v.min ?? 0 };
  return { min: v ?? 0, max: v ?? 0 };
}

/** Condition d'une variante sur une valeur : « # » toute valeur, « a|b », « a|# », « #|b », « n », « !n ». */
export function conditionVraie(cond, v) {
  if (cond === '#') return true;
  if (cond[0] === '!') return v !== Number(cond.slice(1));
  const [a, b] = cond.split('|');
  const bas = a === '#' ? -Infinity : Number(a);
  const haut = b === undefined ? bas : b === '#' ? Infinity : Number(b);
  return v >= bas && v <= haut;
}

/** Première variante dont toutes les conditions sont vraies (sur la valeur basse, comme PoB). */
export function choisirVariante(variantes, valeurs, { qualite = false, tableau = false } = {}) {
  for (const v of variantes || []) {
    if (v.tableau && !tableau) continue;
    if (v.qualiteGemme && !qualite) continue;
    if (v.conditions.every((c, i) => conditionVraie(c, valeurs[i]?.min ?? 0))) return v;
  }
  return null;
}

// --- Nombres ---------------------------------------------------------------------------------------------

/** Arrondi de PoB (`round`) : au plus proche, demi vers le haut. */
export function arrondi(x, decimales = 0) {
  const p = 10 ** decimales;
  return Math.floor(x * p + 0.5) / p;
}
/** Troncature vers le bas à n décimales (`floor` de PoB), avec une marge contre les erreurs de virgule flottante. */
export function plancher(x, decimales = 0) {
  const p = 10 ** decimales;
  return Math.floor(x * p + 1e-9) / p;
}

/** Équivalent du `%g` de C (6 chiffres significatifs, zéros inutiles retirés). */
export function formatG(x) {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return '0';
  const exposant = Math.floor(Math.log10(Math.abs(Number(x.toPrecision(6)))));
  if (exposant < -4 || exposant >= 6) {
    const [m, e] = x.toExponential(5).split('e');
    const n = Number(e);
    return `${m.replace(/\.?0+$/, '')}e${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`;
  }
  return x.toFixed(Math.max(0, 5 - exposant)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

/** Un nombre selon le format de la valeur : 'd' entier (tronqué), 'g', '.2f', 's' (texte). */
export function formaterNombre(x, fmt = 'd', signe = false) {
  if (fmt === 's') return String(x);
  let s;
  if (fmt === 'g') s = formatG(x);
  else if (fmt === '.2f') s = x.toFixed(2);
  else s = String(Math.trunc(x));
  if (s === '-0') s = '0';
  return signe && x >= 0 ? '+' + s : s;
}

function valeurTexte(v, signe) {
  if (v.min === v.max) return formaterNombre(v.min, v.fmt, signe);
  if (v.fmt === 's') return String(v.min);
  if (signe) {
    return v.max < 0
      ? `-(${formaterNombre(-v.min, v.fmt)}-${formaterNombre(-v.max, v.fmt)})`
      : `+(${formaterNombre(v.min, v.fmt)}-${formaterNombre(v.max, v.fmt)})`;
  }
  return `(${formaterNombre(v.min, v.fmt)}-${formaterNombre(v.max, v.fmt)})`;
}

// --- Fonctions de format (« negate 1 », « per_minute_to_per_second 2 »…) ----------------------------------

const elem = (f, fmt) => (v) => ({ min: f(v.min), max: f(v.max), fmt: fmt ?? v.fmt });
// pour les fonctions décroissantes : la borne basse devient la haute
const inverse = (f, fmt) => (v) => ({ min: f(v.max), max: f(v.min), fmt: fmt ?? v.fmt });

/** Fonctions qui transforment la valeur, comme dans PoB. */
export const FONCTIONS = {
  negate: inverse((x) => -x),
  invert_chance: inverse((x) => 100 - x),
  negate_and_double: inverse((x) => -2 * x),
  divide_by_two_0dp: elem((x) => arrondi(x / 2)),
  divide_by_three: elem((x) => x / 3, 'g'),
  divide_by_four: elem((x) => x / 4, 'g'),
  divide_by_five: elem((x) => x / 5, 'g'),
  divide_by_six: elem((x) => x / 6, 'g'),
  divide_by_ten_0dp: elem((x) => arrondi(x / 10)),
  divide_by_ten_1dp: elem((x) => arrondi(x / 10, 1), 'g'),
  divide_by_ten_1dp_if_required: elem((x) => arrondi(x / 10, 1), 'g'),
  divide_by_twelve: elem((x) => x / 12, 'g'),
  divide_by_fifteen_0dp: elem((x) => arrondi(x / 15)),
  divide_by_twenty: elem((x) => x / 20, 'g'),
  divide_by_twenty_then_double_0dp: elem((x) => arrondi(x / 20) * 2),
  divide_by_fifty: elem((x) => x / 50, 'g'),
  divide_by_one_hundred: elem((x) => x / 100, 'g'),
  divide_by_one_hundred_0dp: elem((x) => arrondi(x / 100), 'g'),
  divide_by_one_hundred_1dp: elem((x) => arrondi(x / 100, 1), 'g'),
  divide_by_one_hundred_2dp: elem((x) => arrondi(x / 100, 2), 'g'),
  divide_by_one_hundred_2dp_if_required: elem((x) => arrondi(x / 100, 2), 'g'),
  divide_by_one_hundred_and_negate: inverse((x) => -x / 100, 'g'),
  divide_by_one_thousand: elem((x) => x / 1000, 'g'),
  divide_by_ten_thousand_1dp: elem((x) => arrondi(x / 10000, 1), 'g'),
  // PoB (StatDescriber) tronque à une décimale ; les variantes _0dp/_1dp/_2dp arrondissent.
  per_minute_to_per_second: elem((x) => plancher(x / 60, 1), 'g'),
  per_minute_to_per_second_0dp: elem((x) => arrondi(x / 60)),
  per_minute_to_per_second_1dp: elem((x) => arrondi(x / 60, 1), 'g'),
  per_minute_to_per_second_2dp: elem((x) => arrondi(x / 60, 2), 'g'),
  per_minute_to_per_second_2dp_if_required: elem((x) => arrondi(x / 60, 2), 'g'),
  milliseconds_to_seconds: elem((x) => x / 1000, 'g'),
  milliseconds_to_seconds_halved: elem((x) => x / 2000, 'g'),
  milliseconds_to_seconds_0dp: elem((x) => arrondi(x / 1000)),
  milliseconds_to_seconds_1dp: elem((x) => arrondi(x / 1000, 1), 'g'),
  milliseconds_to_seconds_2dp: elem((x) => arrondi(x / 1000, 2), 'g'),
  milliseconds_to_seconds_2dp_if_required: elem((x) => arrondi(x / 1000, 2), 'g'),
  deciseconds_to_seconds: elem((x) => x / 10, '.2f'),
  '30%_of_value': elem((x) => x * 0.3),
  '60%_of_value': elem((x) => x * 0.6),
  one_hundred_divide_by_value: inverse((x) => arrondi(100 / x, 2), 'g'),
  // Absente de PoB. Déduite du texte qui l'utilise (« Les Lames orbitent autour de vous toutes les {0} secondes »,
  // valeur 540) : une vitesse en degrés par seconde devient la durée d'un tour complet (360 / x).
  degrees_per_second_to_degrees_2dp_if_required: inverse((x) => arrondi(360 / x, 2), 'g'),
  multiplicative_damage_modifier: elem((x) => 100 + x),
  multiplicative_permyriad_damage_modifier: elem((x) => 100 + x / 100, 'g'),
  times_one_point_five: elem((x) => x * 1.5),
  double: elem((x) => x * 2),
  multiply_by_four: elem((x) => x * 4),
  multiply_by_four_and_negate: inverse((x) => -x * 4),
  multiply_by_ten: elem((x) => x * 10),
  times_twenty: elem((x) => x * 20),
  multiply_by_one_hundred: elem((x) => x * 100),
  plus_two_hundred: elem((x) => x + 200),
  subtract_one: elem((x) => x - 1),
  add_one: elem((x) => x + 1),
};

/** Mots-clés sans effet sur la valeur. */
export const FONCTIONS_NEUTRES = new Set(['canonical_line', 'canonical_stat', 'reminderstring', 'markup']);

/** Fonctions qui remplacent un numéro par un nom (passif, classe d'objet, soutien…) : il faut une table pour
 *  les résoudre (option `recherches`), sinon le numéro reste affiché. */
export const FONCTIONS_RECHERCHE = new Set([
  'passive_hash', 'passive_keystone_index', 'mod_value_to_item_class', 'display_indexable_support',
  'affliction_reward_type', 'headhunter_indexable_monster_mod_name', 'mages_legacy_index', 'tempest_mod_text',
  'specific_skill', 'lesser_affinity', 'medium_affinity', 'greater_affinity', 'ultimatum_wager_type_hash',
  'tree_expansion_jewel_passive', 'soul_entrapment_soul_name', 'conquerors_reforge_currency_hash_index',
]);

// --- Texte -----------------------------------------------------------------------------------------------

const PLACE = /\{(\d*)(:?)([+-]?)([d%]?)\}/g;

/** Retire les balises de mise en forme `<enchanted>{{texte}}` (en gardant le texte et les {0}). */
export function retirerMarquage(t) {
  if (!t.includes('<')) return t;
  let out = '';
  let i = 0;
  while (i < t.length) {
    const m = t[i] === '<' && /^<[^<>{}]+>\{/.exec(t.slice(i));
    if (!m) { out += t[i++]; continue; }
    let j = i + m[0].length;
    let profondeur = 1;
    while (j < t.length && profondeur) {
      if (t[j] === '{') profondeur++;
      else if (t[j] === '}') profondeur--;
      j++;
    }
    let dedans = t.slice(i + m[0].length, j - 1);
    // « {{texte}} » : une paire d'accolades en plus autour du texte (mais « {0} » est une valeur)
    if (/^\{[^{}]*\}$/.test(dedans) && !/^\{\d*(:[+-]?[d%]?)?\}$/.test(dedans)) dedans = dedans.slice(1, -1);
    out += retirerMarquage(dedans);
    i = j;
  }
  return out;
}

/** Remplace les valeurs dans le texte : {0}, {}, {0:+d}, {:+d}, {0:d}, {0:-d}, {0:+}, {0:+%}. */
export function remplirTexte(texte, valeurs) {
  return texte.replace(PLACE, (tout, n, deuxPoints, signe) => {
    const v = valeurs[n === '' ? 0 : Number(n)];
    if (!v) return tout;
    return valeurTexte(v, signe === '+');
  }).replace(/%%/g, '%');
}

/** Coupe un texte en lignes : « \n » dans les fichiers du jeu (une barre oblique seule compte aussi, comme PoB). */
export function couperLignes(texte) {
  return texte.replace(/\\+n?/g, '\n').split('\n');
}

/** Balises du glossaire : « [Attack|attaque] » → « attaque », « [Life] » → « Life ». */
export function retirerBalises(texte) {
  return texte.replace(/\[([^\]|]+)\|([^\]]*)\]/g, '$2').replace(/\[([^\]|]+)\]/g, '$1');
}

/** Découpe en morceaux de texte et liens vers le glossaire : [{ texte }, { texte: 'attaque', id: 'Attack' }…]. */
export function lireBalises(texte) {
  const morceaux = [];
  let dernier = 0;
  for (const m of texte.matchAll(/\[([^\]|]+)(?:\|([^\]]*))?\]/g)) {
    if (m.index > dernier) morceaux.push({ texte: texte.slice(dernier, m.index) });
    morceaux.push({ texte: m[2] ?? m[1], id: m[1] });
    dernier = m.index + m[0].length;
  }
  if (dernier < texte.length) morceaux.push({ texte: texte.slice(dernier) });
  return morceaux;
}

// --- Rendu -----------------------------------------------------------------------------------------------

/**
 * Texte d'une description pour des valeurs données.
 * @param description { stats, langues }
 * @param valeurs tableau aligné sur description.stats (nombre ou { min, max } ; absent = 0)
 * @param options langue ('English' par défaut), qualite (variantes gem_quality), tableau (variantes table_only),
 *   balises (garder les « [Id|texte] » pour faire des liens), recherches ({ nom: (valeur, langue) => texte }),
 *   client (vrai : comme le client du jeu, donc en anglais là où il n'est pas traduit, sans les textes du projet)
 * @returns { lignes, langue, repliAnglais, maison, inconnues, nonResolues } ou null si aucune variante ne convient
 */
export function decrireDescription(description, valeurs, options = {}) {
  const { langue = 'English', balises = false, recherches = {} } = options;
  let variantes = description.langues[langue];
  let repliAnglais = !variantes && langue !== 'English';
  if (!variantes) variantes = description.langues.English;
  const vals = description.stats.map((_, i) => ({ ...plage(valeurs[i]), fmt: 'd' }));
  let variante = choisirVariante(variantes, vals, options);
  if (!variante) {
    // PoB : une plage qui commence ou finit à 0 sans variante pour 0 essaie 1 / -1 (affixes « 0 à N »)
    const essai = vals.map((v) => ({ ...v, min: v.min === 0 && v.max > 0 ? 1 : v.min, max: v.min < 0 && v.max === 0 ? -1 : v.max }));
    variante = choisirVariante(variantes, essai, options);
  }
  if (!variante) return null;
  if (variante.maison && options.client) return { ...decrireDescription(description, valeurs, { ...options, langue: 'English' }), repliAnglais: true };
  if (variante.anglais) repliAnglais = true;
  const inconnues = [];
  const nonResolues = [];
  for (const [nom, arg] of variante.fonctions || []) {
    if (FONCTIONS_NEUTRES.has(nom) || typeof arg !== 'number') continue;
    const i = arg - 1;
    if (!vals[i]) continue;
    if (FONCTIONS[nom]) vals[i] = FONCTIONS[nom](vals[i]);
    else if (recherches[nom]) {
      if (vals[i].min !== vals[i].max) continue;
      const nomTrouve = recherches[nom](vals[i].min, langue);
      if (nomTrouve != null) vals[i] = { min: nomTrouve, max: nomTrouve, fmt: 's' };
    } else if (FONCTIONS_RECHERCHE.has(nom)) nonResolues.push(nom);
    else inconnues.push(nom);
  }
  let texte = remplirTexte(retirerMarquage(variante.texte), vals);
  if (!balises) texte = retirerBalises(texte);
  return {
    lignes: couperLignes(texte),
    langue: repliAnglais ? 'English' : langue,
    repliAnglais,
    maison: !!variante.maison,
    inconnues,
    nonResolues,
  };
}

/**
 * Lignes affichées pour un ensemble de stats (un affixe, un objet, un passif), dans l'ordre du jeu.
 * @param trouver (idStat) => { description, profondeur, ordre } | null — description null = stat sans texte
 *   (no_description) ; profondeur 0 = le fichier lui-même, 1 = son parent (include)…
 * @param stats { idStat: valeur } (nombre ou { min, max }) ; les valeurs nulles sont ignorées
 * @returns { lignes: [{ texte, stats, repliAnglais, maison? }], sansTexte, inconnues, sansVariante, fonctionsInconnues,
 *   fonctionsNonResolues }
 */
export function decrireStats(trouver, stats, options = {}) {
  const choisies = new Map();
  const sansTexte = [];
  const inconnues = [];
  for (const [id, v] of Object.entries(stats)) {
    const p = plage(v);
    if (p.min === 0 && p.max === 0) continue;
    const t = trouver(id);
    if (!t) inconnues.push(id);
    else if (!t.description) sansTexte.push(id);
    else if (!choisies.has(t.description)) choisies.set(t.description, t);
  }
  const triees = [...choisies.values()].sort((a, b) => b.profondeur - a.profondeur || a.ordre - b.ordre);
  const lignes = [];
  const sansVariante = [];
  const fonctionsInconnues = new Set();
  const fonctionsNonResolues = new Set();
  for (const { description } of triees) {
    const r = decrireDescription(description, description.stats.map((s) => stats[s]), options);
    if (!r) { sansVariante.push(description.stats.join(' ')); continue; }
    r.inconnues.forEach((f) => fonctionsInconnues.add(f));
    r.nonResolues.forEach((f) => fonctionsNonResolues.add(f));
    for (const texte of r.lignes) lignes.push({ texte, stats: description.stats, repliAnglais: r.repliAnglais, ...(r.maison ? { maison: true } : {}) });
  }
  return {
    lignes,
    sansTexte,
    inconnues,
    sansVariante,
    fonctionsInconnues: [...fonctionsInconnues],
    fonctionsNonResolues: [...fonctionsNonResolues],
  };
}
