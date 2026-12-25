// Table « texte anglais du jeu → modificateurs » du moteur de calcul (data/calc/lignes.json) : toutes les lignes des
// passifs, affixes, uniques et Augmentations, lues une fois pour toutes par l'analyseur de Path of Building.
//
// Clé de la table : le texte avec « # » à la place de chaque nombre (gabarit). Valeurs : une liste de modificateurs
// { n: nom, t: type, v: valeur, f?: drapeaux, k?: mots-clés, g?: conditions } ou, quand un nombre change la nature de
// la ligne, { l: [numéros des nombres littéraux], c: { "valeur|valeur": modificateurs } }.
// Une valeur { $: [constante, i, pente, …] } dépend du i-ème nombre de la ligne (compté à partir de 1).
import { createHash } from 'node:crypto';
import { decrireStatsObjet, statsDuMod } from '../../src/core/items-logic.mjs';
import { decouperLigne, modsLigne, sansPuce } from '../../src/core/calc/lignes.mjs';
import { lancerPob } from './pob-natif.mjs';
import { LIGNES_MAISON } from './lignes-maison.mjs';

/** Path of Building croit comprendre cette ligne (il cherche un passif de ce nom) ; tirée au hasard, elle ne peut pas être comptée. */
const AU_HASARD = ['Allocates a random Notable Passive Skill'];

const PLAGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;

/** Les bornes d'une ligne écrite avec des plages : « +(10-15) to Strength » → « +10 to Strength », « +15 to Strength ». */
export function bornesLigne(ligne) {
  if (!ligne.includes('(')) return [ligne];
  const lire = (i) => ligne.replace(PLAGE, (...m) => m[i]).replace(/\+-/g, '-');
  return [...new Set([lire(1), lire(2)])];
}

/** Toutes les lignes du jeu, par source : { source, id, possible?, groupes: [[lignes d'un effet, dans l'ordre]…] }. */
export function collecterLignes({ tree, mods, statTexts, uniques, socketables, bases }) {
  const out = [];
  const decrire = (stats) => decrireStatsObjet(statTexts, stats, { langue: 'English' }).lignes.map((l) => l.texte);
  const effets = (mod) => {
    // joyau « perdu dans le temps » : l'effet donné aux passifs, sans « Les Talents Mineurs dans le Rayon octroient également »
    if (mod.passifs) mod = { ...mod, texte: { en: decrire(statsDuMod(mod, mod.stats.map(([, min]) => min))) } };
    // valeurs fixes : le texte des données (certains nombres y sont remplacés par un nom)
    if (!mod.stats?.length || mod.stats.every(([, min, max]) => min === max)) return texteSeul(mod.texte?.en);
    const bornes = [0, 1].map((k) => mod.stats.map(([, min, max]) => (k ? max : min)));
    const g = bornes.map((v) => decrire(statsDuMod(mod, v))).filter((l) => l.length);
    return g.length ? g : texteSeul(mod.texte?.en);
  };
  const texteSeul = (lignes) => {
    if (!lignes?.length) return [];
    const b = lignes.map(bornesLigne);
    return [b.map((x) => x[0]), b.map((x) => x[x.length - 1])];
  };
  for (const n of Object.values(tree.nodes)) {
    if (n.type === 'image') continue;
    const groupes = [n.statsEn, ...Object.values(n.classOptions || {}).map((o) => o.statsEn), ...(n.options || []).map((o) => o.statsEn), ...(n.variants || []).map((o) => o.statsEn)].filter((l) => l?.length);
    if (groupes.length) out.push({ source: 'passif', id: n.id, nom: n.nameEn, groupes });
  }
  // aptitude qu'octroie une base (baguette, bâton, sceptre…) ; une par ligne
  for (const b of bases.bases) if (b.octroie) out.push({ source: 'base', id: b.id, groupes: b.octroie.en.flatMap((l) => texteSeul([l])) });
  for (const m of mods.mods) out.push({ source: 'affixe', id: m.id, possible: !!m.possible, groupes: effets(m) });
  for (const u of uniques.uniques) {
    for (const l of [...(u.implicites || []), ...(u.mods || [])]) {
      out.push({ source: 'unique', id: u.id, groupes: l.stats?.length && !l.aptitude ? effets({ stats: l.stats, texte: l.texte }) : texteSeul(l.texte?.en) });
    }
  }
  for (const a of socketables.augmentations) {
    for (const e of a.effets || []) out.push({ source: 'augmentation', id: a.id, groupes: [...texteSeul(e.texte?.en), ...texteSeul(e.texteLie?.en)] });
  }
  for (const c of out) c.groupes = c.groupes.map((g) => g.map(sansPuce));
  return out;
}

const cles = { name: 'n', type: 't', value: 'v', flags: 'f', keywordFlags: 'k', tags: 'g' };
/** Écriture courte d'un modificateur (les modificateurs imbriqués aussi). */
export function court(x) {
  if (Array.isArray(x)) return x.map(court);
  if (!x || typeof x !== 'object') return typeof x === 'number' ? Number(x.toPrecision(12)) : x;
  if (x.$) return { $: x.$.map((v) => Number(v.toPrecision(12))) };
  const mod = typeof x.name === 'string' && typeof x.type === 'string' && 'value' in x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [mod ? cles[k] || k : k, court(v)]));
}

/** Construit la table et son bilan de couverture. */
export function construireLignes(donnees) {
  const collecte = collecterLignes(donnees);
  const groupes = new Map();
  for (const c of collecte) {
    for (const g of c.groupes) groupes.set(g.join('\n'), g);
  }
  const r = lancerPob('traduire.lua', [...groupes.values()]);
  for (const l of AU_HASARD) if (l in r.etats) {
    delete r.gabarits[decouperLigne(l).gabarit];
    r.etats[l] = 'non';
  }
  const table = {};
  const trier = (o) => Object.keys(o).sort();
  for (const g of trier(r.gabarits)) {
    const e = r.gabarits[g];
    // liste vide = ligne comprise mais sans effet sur le personnage (« Can be modified while Corrupted »…)
    const liste = (l) => (Array.isArray(l) ? court(l) : []);
    table[g] = e.mods ? liste(e.mods) : { l: e.litteraux, c: Object.fromEntries(trier(e.cas).map((k) => [k, liste(e.cas[k])])) };
  }
  // lignes traduites par le projet : seulement celles du jeu que PoB ne comprend pas
  const avertissements = [];
  const gabarits = new Set(Object.keys(r.etats).map((l) => decouperLigne(l).gabarit));
  for (const [g, mods] of Object.entries(LIGNES_MAISON)) {
    if (table[g]) avertissements.push(`ligne maison désormais comprise par PoB : ${g}`);
    else if (!gabarits.has(g)) avertissements.push(`ligne maison absente du jeu : ${g}`);
    else table[g] = mods;
  }
  const lignes = Object.fromEntries(trier(table).map((g) => [g, table[g]]));
  const etats = Object.fromEntries(Object.entries(r.etats).map(([l, e]) => [l, e === 'ok' ? (r.fonctions.includes(l) ? 'rayon' : 'pob') : modsLigne(lignes, l) ? 'maison' : 'non']));
  return { lignes, collecte, etats, avertissements };
}

const NOMS_SOURCES = { passif: 'Passifs de l’arbre', 'affixe possible': 'Affixes qu’on peut avoir', affixe: 'Tous les affixes des données', unique: 'Objets uniques', base: 'Aptitudes octroyées par une base', augmentation: 'Runes et autres Augmentations' };
/** Part des lignes comprises, par source : { source: { total, comprises, maison, pct } } (chaque ligne d'un passif ou d'un affixe). */
export function bilanCouverture({ collecte, etats }) {
  const out = {};
  for (const s of Object.keys(NOMS_SOURCES)) {
    const b = { total: 0, comprises: 0, maison: 0 };
    for (const c of collecte) {
      if (s === 'affixe possible' ? !(c.source === 'affixe' && c.possible) : c.source !== s) continue;
      for (const l of c.groupes[0] || []) {
        b.total++;
        if (etats[l] === 'pob' || etats[l] === 'maison') b.comprises++;
        if (etats[l] === 'maison') b.maison++;
      }
    }
    b.pct = Math.round((1000 * b.comprises) / b.total) / 10;
    out[s] = b;
  }
  return out;
}

/** Empreinte des lignes du jeu : la table est à refaire quand elles changent (test calcul-donnees). */
export function empreinteLignes(collecte) {
  const h = createHash('sha256');
  for (const l of [...new Set(collecte.flatMap((c) => c.groupes.flat()))].sort()) h.update(`${l}\n`);
  return h.digest('hex').slice(0, 16);
}

/** Rapport lisible (docs/couverture-calcul.md) : bilan, puis lignes non comprises, les plus fréquentes d'abord. */
export function rapportCouverture(r, meta) {
  const bilan = bilanCouverture(r);
  const manque = new Map();
  for (const c of r.collecte) {
    if (c.source === 'affixe' && !c.possible) continue;
    for (const l of new Set(c.groupes[0] || [])) {
      if (r.etats[l] === 'pob' || r.etats[l] === 'maison') continue;
      const g = decouperLigne(l).gabarit;
      if (!manque.has(g)) manque.set(g, { n: 0, sources: new Set() });
      const x = manque.get(g);
      x.n++;
      x.sources.add(c.source);
    }
  }
  const liste = [...manque].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]));
  const pct = (b) => b.pct.toLocaleString('fr-FR', { minimumFractionDigits: 1 });
  return [
    '# Couverture du moteur de calcul',
    '',
    '> Généré par `npm run donnees -- calcul` : ne pas modifier à la main.',
    `> Jeu ${meta.jeu}, Path of Building ${meta.pob}.`,
    '',
    'Une ligne est « comprise » quand le moteur sait la traduire en modificateurs (table `data/calc/lignes.json`). Les',
    'lignes non comprises sont listées plus bas : l’outil doit les signaler, jamais les compter en silence.',
    '',
    '| Source | Lignes | Comprises | dont traduites par le projet |',
    '|---|---|---|---|',
    ...Object.entries(bilan).map(([s, b]) => `| ${NOMS_SOURCES[s]} | ${b.total} | ${pct(b)} % | ${b.maison} |`),
    '',
    `## Lignes non comprises (${liste.length} textes différents)`,
    '',
    '« # » remplace les nombres. Fréquence = nombre de passifs, d’affixes possibles, d’uniques et d’Augmentations.',
    '',
    '| Fréquence | Texte anglais | Où |',
    '|---|---|---|',
    ...liste.map(([g, x]) => `| ${x.n} | ${g.replace(/\|/g, '\\|')} | ${[...x.sources].join(', ')} |`),
    '',
  ].join('\n');
}
