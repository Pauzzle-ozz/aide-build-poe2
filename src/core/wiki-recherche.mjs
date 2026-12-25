// Recherche du wiki : toutes les rubriques à la fois, en français et en anglais, sans accents ni majuscules.
// Elle comprend les mots des joueurs (« crit », « shock ») et corrige les fautes de frappe quand un mot n'existe nulle part.
// Sans module Node : navigateur et tests.
import { norm } from './text.mjs';
import { ABREVIATIONS, SYNONYMES } from './wiki-synonymes.mjs';

const simplifier = (s) => norm(s).replace(/œ/g, 'oe').replace(/æ/g, 'ae');
/** Texte réduit à ses mots, séparés par une espace. */
export const enMots = (s) => simplifier(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Petits mots qu'on ne cherche pas, sauf quand il n'y a qu'eux. */
const VIDES = new Set('de du des d l la le les un une et ou a au aux en the of to an and or'.split(' '));

// ---------------------------------------------------------------- Textes d'un article

const ETIQUETTES = ['tags', 'tagsEn', 'base', 'baseEn', 'classFr', 'classEn', 'classPluralFr', 'classPluralEn', 'category'];
const TEXTES = ['stats', 'statsEn', 'implicits', 'implicitsEn', 'explicits', 'explicitsEn', 'description', 'descriptionEn'];
/** Ce qu'est l'article, avec les mots du jeu et ceux de l'outil : aucun texte ne le dit. */
const SORTES = {
  keystone: 'talent charnière clé de voûte keystone', notable: 'talent éminent notable', normal: 'talent mineur petit passif', jewel: 'châsse de joyau jewel socket',
  support: 'gemme de soutien support gem', lineage: 'soutien de lignage lineage support gem', spirit: "gemme d'esprit spirit gem", meta: 'gemme méta meta gem',
};
const effetsGemme = (t) => (t?.sets || []).flatMap((s) => [s.title, ...(s.lines || [])]);
/** Un Talent qui change selon la classe : ce qu'il devient, nom compris. */
const versions = (it, nom = 'name', effets = 'stats') => Object.values(it.classOptions || {}).filter((o) => o.stats).map((o) => `${o[nom]} : ${(o[effets] || []).join(', ')}`);
const prets = new WeakMap(); // article -> ses textes simplifiés, préparés une fois
const bloc = (l) => ` ${enMots(l.filter(Boolean).join(' '))} `;

function preparer(it, lexique) {
  let p = prets.get(it);
  if (!p) {
    const champs = (l) => l.flatMap((c) => it[c] || []);
    p = {
      noms: [it.name, it.nameEn].filter(Boolean).map((n) => ` ${enMots(n)} `),
      etiquettes: bloc([...champs(ETIQUETTES), SORTES[it.type] || SORTES[it.kind], lexique?.ascendances.get(it.ascendancy)]),
      texte: bloc([...champs(TEXTES), ...effetsGemme(it.tooltip), ...effetsGemme(it.tooltipEn), ...versions(it), ...versions(it, 'nameEn', 'statsEn')]),
    };
    prets.set(it, p);
  }
  return p;
}

// ---------------------------------------------------------------- Mots connus

/**
 * Ce que la recherche sait des mots : équivalences du glossaire du jeu, mots des joueurs, vocabulaire (pour les fautes).
 * @param glossaire { entries, forms, formsEn }
 * @param articles () => tous les articles, lus seulement s'il faut corriger une faute
 * @param ascendances Map id -> noms de l'ascendance
 * @param lang langue des noms montrés
 */
export function faireLexique({ glossaire, articles = () => [], ascendances = new Map(), lang = 'fr' }) {
  const { entries = {}, forms = {}, formsEn = {} } = glossaire || {};
  const expressions = new Map(); // mot ou suite de mots -> { formes, terme, slug, etranger }
  const parSlug = new Map();
  const formesDe = (slug) => parSlug.get(slug) || [];
  for (const [f, slug] of [...Object.entries(forms), ...Object.entries(formsEn)]) {
    if (!parSlug.has(slug)) parSlug.set(slug, []);
    parSlug.get(slug).push(enMots(f));
  }
  for (const [slug, e] of Object.entries(entries)) parSlug.set(slug, [...formesDe(slug), enMots(e.t), enMots(e.tEn)]);
  // la langue affichée passe devant : « électrocuté » n'est pas « electrocute » (Foudroiement)
  const [ici, ailleurs] = lang === 'en' ? [formsEn, forms] : [forms, formsEn];
  const ajouter = (f, slug, etranger) => {
    const m = enMots(f);
    if (m && entries[slug] && !expressions.has(m)) expressions.set(m, { formes: formesDe(slug), terme: entries[slug].t, slug, etranger });
  };
  for (const [f, slug] of Object.entries(ici)) ajouter(f, slug, false);
  for (const [f, slug] of Object.entries(ailleurs)) ajouter(f, slug, true);
  const enFrancais = new Map(Object.entries(forms).map(([f, slug]) => [enMots(f), slug]));
  for (const [slug, e] of Object.entries(entries)) enFrancais.set(enMots(lang === 'en' ? e.tEn : e.t), slug);
  for (const [terme, mots, plus = ''] of SYNONYMES) {
    const slug = enFrancais.get(enMots(terme));
    const formes = [enMots(terme), ...plus.split(',').map(enMots).filter(Boolean), ...formesDe(slug)];
    // en anglais, un terme sans entrée au glossaire n'a pas de nom à montrer
    const montre = lang === 'en' ? entries[slug]?.t : terme;
    for (const m of mots.split(',').map(enMots)) expressions.set(m, { formes, terme: montre, slug, etranger: true });
  }
  for (const [court, nomEn] of Object.entries(ABREVIATIONS)) expressions.set(court, { formes: [enMots(nomEn)], nomEn, etranger: true });

  let vocabulaire = null; // mot -> nombre d'articles qui l'ont
  const corrections = new Map();
  const lexique = {
    expressions,
    ascendances,
    /** Nom montré d'un article, d'après son nom dans l'une des langues. */
    nomDe: (nom) => articles().find((it) => it.nameEn === nom || it.name === nom)?.name,
    /** Le mot le plus proche d'un mot que rien ne contient : null s'il est connu, trop court, ou trop loin de tout. */
    corriger(mot) {
      if (mot.length < 4 || /\d/.test(mot)) return null;
      if (!corrections.has(mot)) {
        vocabulaire ||= compter(articles(), lexique);
        corrections.set(mot, plusProche(mot, vocabulaire));
      }
      return corrections.get(mot);
    },
    /** Un mot simplifié, écrit comme dans le jeu (« etincelle » -> « étincelle »). */
    graphie(mot) {
      for (const it of articles()) {
        const p = preparer(it, lexique);
        const source = p.noms.some((n) => n.includes(` ${mot} `)) ? [it.name, it.nameEn] : p.texte.includes(` ${mot} `) ? TEXTES.flatMap((c) => it[c] || []) : null;
        const trouve = source?.join(' ').match(/[\p{L}\p{N}]+/gu)?.find((m) => enMots(m) === mot);
        if (trouve) return trouve.toLowerCase();
      }
      return mot;
    },
  };
  return lexique;
}

function compter(articles, lexique) {
  const n = new Map();
  for (const m of lexique.expressions.keys()) for (const x of m.split(' ')) n.set(x, 1);
  for (const it of articles) {
    const p = preparer(it, lexique);
    // un mot de nom compte davantage : c'est ce qu'on cherche le plus souvent
    for (const [t, poids] of [[p.noms.join(''), 5], [p.etiquettes, 1], [p.texte, 1]]) for (const x of new Set(t.split(' '))) if (x.length > 2) n.set(x, (n.get(x) || 0) + poids);
  }
  return n;
}

// ---------------------------------------------------------------- Fautes de frappe

const PROCHES = ['cszkqx', 'iy', 'mn', 'fv', 'gj', 'ao', 'ea'];
const semblables = (a, b) => PROCHES.some((g) => g.includes(a) && g.includes(b));
const seuil = (n) => (n < 6 ? 1 : n < 8 ? 1.5 : 2);

/** Écart entre un mot tapé et le début d'un mot connu (lettre en trop, en moins, changée, inversée), et lettres qui restent à taper. */
function ecart(tape, connu) {
  const a = tape;
  const b = connu.slice(0, a.length + 2);
  let avant = null;
  let ligne = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const l = [i];
    for (let j = 1; j <= b.length; j++) {
      // lettre doublée ou non (« etincele »), lettre muette (« inekora ») : une demi-faute
      const enMoins = b[j - 1] === b[j - 2] || b[j - 1] === 'h' ? 0.5 : 1;
      const enTrop = a[i - 1] === a[i - 2] || a[i - 1] === 'h' || (i === a.length && /[sx]/.test(a[i - 1])) ? 0.5 : 1;
      const changee = a[i - 1] === b[j - 1] ? 0 : semblables(a[i - 1], b[j - 1]) ? 0.5 : 1;
      l[j] = Math.min(l[j - 1] + enMoins, ligne[j] + enTrop, ligne[j - 1] + changee);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) l[j] = Math.min(l[j], avant[j - 2] + 1);
    }
    avant = ligne;
    ligne = l;
  }
  const e = Math.min(...ligne);
  return [e, connu.length - ligne.lastIndexOf(e)];
}

function plusProche(mot, vocabulaire) {
  for (const x of vocabulaire.keys()) if (x.includes(mot)) return null;
  const max = seuil(mot.length);
  let mieux = null;
  let note = Infinity;
  for (const [x, n] of vocabulaire) {
    if (x.length < 3 || x.length < mot.length - max) continue;
    const [e, reste] = ecart(mot, x);
    if (e > max) continue;
    // à écart égal : la même première lettre, un mot tapé jusqu'au bout, puis le mot le plus courant
    const total = e + (x[0] === mot[0] ? 0 : 0.4) + reste * 0.1 - Math.min(0.3, Math.log10(n) * 0.1);
    if (total < note) [mieux, note] = [x, total];
  }
  return mieux;
}

// ---------------------------------------------------------------- Ce qui est demandé

/**
 * Lit une recherche : ses mots, ce qu'ils veulent dire, et ce qu'il faut en dire à l'utilisateur.
 * @returns { groupes: [[{ f, genre }]], mots, entiers, equivalents, notes } ; genre : 'saisi', 'entier' (mot complet) ou 'terme'
 *   notes : { genre: 'correction', saisi, mot } ou { genre: 'terme', saisi, terme, slug }
 */
export function lire(q, lexique) {
  let mots = enMots(q).split(' ').filter(Boolean);
  const notes = [];
  const connu = (i) => [4, 3, 2, 1].some((n) => lexique.expressions.has(mots.slice(i, i + n).join(' ')));
  if (lexique) {
    mots = mots.map((m, i) => {
      if (VIDES.has(m) || connu(i)) return m;
      const mieux = lexique.corriger(m);
      if (!mieux) return m;
      if (m.slice(0, -1) !== mieux) notes.push({ genre: 'correction', saisi: m, mot: lexique.graphie(mieux) }); // un pluriel n'est pas une faute
      return mieux;
    });
  }
  const groupes = [];
  const equivalents = [];
  const utiles = mots.some((m) => !VIDES.has(m));
  for (let i = 0; i < mots.length;) {
    let pris = 1;
    let e = null;
    for (let n = Math.min(4, mots.length - i); n && !e; n--) {
      e = lexique?.expressions.get(mots.slice(i, i + n).join(' '));
      if (e) pris = n;
    }
    const saisi = mots.slice(i, i + pris).join(' ');
    i += pris;
    if (!e && utiles && VIDES.has(saisi)) continue;
    // une abréviation n'est pas le début d'un autre mot : « es » ne cherche pas « essence »
    const formes = [{ f: saisi, genre: e?.etranger && saisi.length < 4 ? 'entier' : 'saisi' }];
    if (/.{3}[sx]$/.test(saisi)) formes.push({ f: saisi.slice(0, -1), genre: 'entier' }); // pluriel
    if (e) {
      // une forme qui en prolonge une autre n'apporte rien, sauf si l'autre ne se cherche qu'en mot entier
      const autres = [...new Set(e.formes)].filter((f) => f.length > 1 && f !== saisi).sort((a, b) => a.length - b.length);
      const gardees = [];
      for (const f of autres) if (!gardees.some((g) => g.length >= LONG && f.startsWith(g))) gardees.push(f);
      formes.push(...gardees.map((f) => ({ f, genre: 'terme' })));
      const terme = e.nomEn ? lexique.nomDe(e.nomEn) : e.terme;
      if (e.etranger && terme && enMots(terme) !== saisi) notes.push({ genre: 'terme', saisi, terme, slug: e.slug });
      equivalents.push(...(terme ? [enMots(terme)] : []), ...e.formes);
    }
    groupes.push(formes);
  }
  const entier = mots.join(' ');
  return { groupes, mots: mots.filter((m) => !VIDES.has(m)), entiers: [...new Set([enMots(q), entier])].filter(Boolean), equivalents: groupes.length === 1 ? equivalents : [], notes };
}

// ---------------------------------------------------------------- Notes

/** Une forme plus courte, ajoutée par la recherche, doit être un mot entier : « targe » n'est pas « target ». */
const LONG = 6;
/** Points d'un mot dans un texte : mot entier, début de mot, puis morceau de mot (seulement à partir de quatre lettres). */
function points(texte, { f, genre }, [entier, debut, morceau]) {
  if (!texte.includes(f)) return 0;
  const baisse = genre === 'terme' ? 0.9 : 1;
  if (texte.includes(` ${f} `)) return entier * baisse;
  if (genre === 'entier' || (genre === 'terme' && f.length < LONG)) return 0;
  if (texte.includes(` ${f}`)) return debut * baisse;
  return genre === 'saisi' && f.length > 3 ? morceau : 0;
}
/** Le nom dans la langue affichée passe devant : « Electrocution », en anglais, est le Foudroiement. */
const AUTRE_LANGUE = 0.95;
const NOM = [20, 14, 6];
const ETIQUETTE = [8, 6, 2];
const TEXTE = [3, 2, 1];

/** Note d'un article : { n: 0 si l'un des mots n'y est pas, nom: tous les mots sont dans son nom }. */
export function noter(it, r, lexique) {
  const p = preparer(it, lexique);
  let n = 0;
  let nom = true;
  for (const formes of r.groupes) {
    let mieux = 0;
    let dansNom = 0;
    for (const f of formes) {
      p.noms.forEach((x, i) => { dansNom = Math.max(dansNom, points(x, f, NOM) * (i ? AUTRE_LANGUE : 1)); });
      mieux = Math.max(mieux, points(p.etiquettes, f, ETIQUETTE), points(p.texte, f, TEXTE));
    }
    if (!dansNom) nom = false;
    mieux = Math.max(mieux, dansNom);
    if (!mieux) return { n: 0, nom: false };
    n += mieux;
  }
  // « vol de vie » veut dire Drain de Vie : à égalité, ce qui parle de vie passe devant le Drain de Mana
  for (const m of r.mots) if (p.noms.some((x) => x.includes(` ${m} `))) n += 0.1;
  for (const e of r.entiers) {
    const i = p.noms.indexOf(` ${e} `);
    if (i >= 0) return { n: n + 1000 * (i ? AUTRE_LANGUE : 1), nom: true };
    if (p.noms.some((x) => x.startsWith(` ${e} `))) n += 100;
    else if (p.noms[0]?.startsWith(` ${e}`)) n += 10;
    // les mots demandés se suivent : « vitesse de déplacement »
    else if (e.includes(' ')) n += p.noms.some((x) => x.includes(` ${e}`)) ? 40 : p.etiquettes.includes(` ${e}`) ? 12 : p.texte.includes(` ${e}`) ? 6 : 0;
  }
  // le terme officiel d'abord, puis ce qu'il regroupe (« Boucliers », puis « Pavois »)
  const rangs = r.equivalents.map((e, i) => [i, p.noms.indexOf(` ${e} `)]).filter(([, j]) => j >= 0).map(([i, j]) => (i ? 700 : 800) * (j ? AUTRE_LANGUE : 1));
  if (rangs.length) return { n: n + Math.max(...rangs), nom: true };
  return { n, nom };
}

/**
 * La ligne d'un article qui répond le mieux, dans la langue affichée : on voit pourquoi il est trouvé.
 * null s'il est trouvé par son nom ou son type.
 */
export function extrait(it, r, lexique) {
  if (!r.groupes.length || noter(it, r, lexique).nom) return null;
  const phrases = [it.description].flat().filter(Boolean).flatMap((d) => d.split(/(?<=[.!?])\s+/));
  const lignes = [...['stats', 'implicits', 'explicits'].flatMap((c) => it[c] || []), ...effetsGemme(it.tooltip), ...phrases, ...versions(it)].filter(Boolean);
  let mieux = null;
  let note = 0;
  for (const l of lignes) {
    const t = ` ${enMots(l)} `;
    const n = r.groupes.reduce((a, formes) => a + (Math.max(...formes.map((f) => points(t, f, TEXTE))) > 0 ? 1 : 0), 0);
    if (n > note) [mieux, note] = [l, n];
  }
  return mieux;
}

/** À note égale : le mot tapé lui-même, puis le plus courant (`rang`, sur les affixes), puis le nom le plus court. */
const parNote = (a, b) => b.n - a.n || (a.it.rang || 0) - (b.it.rang || 0) || a.it.name.length - b.it.name.length || a.it.name.localeCompare(b.it.name, 'fr');
/** Articles qui répondent, du plus proche au plus lointain : [{ it, n, nom }]. */
const repondre = (articles, r, lexique) => articles.map((it) => ({ it, ...noter(it, r, lexique) })).filter((x) => x.n).sort(parNote);

/** L'article contient-il tous les mots cherchés ? */
export const correspond = (it, q, lexique) => {
  const r = lire(q, lexique);
  return !r.groupes.length || noter(it, r, lexique).n > 0;
};

/**
 * @param rubriques [{ id, articles }]
 * @returns [{ id, resultats }] : rubriques qui en ont, celle du meilleur résultat d'abord ; articles du plus proche au plus lointain
 */
export function chercher(rubriques, q, lexique) {
  const r = lire(q, lexique);
  if (!r.groupes.length) return [];
  return rubriques
    .map(({ id, articles }) => ({ id, notes: repondre(articles, r, lexique) }))
    .filter((x) => x.notes.length)
    .sort((a, b) => b.notes[0].n - a.notes[0].n)
    .map(({ id, notes }) => ({ id, resultats: notes.map((x) => x.it) }));
}

/**
 * Sections d'une rubrique réduites à ce qu'on cherche : d'abord ce qui le porte dans son nom, ensuite le rangement habituel.
 * Un titre dont toutes les sections sont vides disparaît. q vide : seuls les titres vides partent.
 */
export function rangerSections(sections, q, lexique) {
  const r = lire(q, lexique);
  let l = sections;
  const parNom = [];
  if (r.groupes.length) {
    const vus = new Map();
    const note = (it) => {
      if (!vus.has(it.id)) vus.set(it.id, { it, ...noter(it, r, lexique) });
      return vus.get(it.id);
    };
    l = sections.map((s) => ({ ...s, items: s.items.filter((it) => { const x = note(it); return x.n && !x.nom; }) }));
    parNom.push(...[...vus.values()].filter((x) => x.n && x.nom).sort(parNote).map((x) => x.it));
  }
  const out = [];
  for (let i = 0; i < l.length; i++) {
    const s = l[i];
    if (s.depth === 1) {
      const dedans = new Set(); // un article peut être dans plusieurs sections
      for (let j = i + 1; j < l.length && l[j].depth !== 1; j++) for (const it of l[j].items) dedans.add(it.id);
      if (dedans.size) out.push({ ...s, total: dedans.size });
    } else if (s.items.length) out.push(s);
  }
  if (!parNom.length) return out;
  return [{ id: 'par-nom', depth: 1, title: 'Dans le nom', items: [], total: parNom.length }, { id: 'par-nom-liste', depth: 2, title: 'Les plus proches d\'abord', items: parNom }, ...out];
}
