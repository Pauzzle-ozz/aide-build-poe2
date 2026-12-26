// Modèle de build (format JSON stocké dans builds/) + résumé lisible.
import { aggregateLines, computeAttributes } from './stats.mjs';
import { armesParEnsemble, checkSkills, supportRequirements } from './gems-logic.mjs';
import { nomAvecMonstre, normaliserMonstre } from './monstres.mjs';
import { chassesJoyaux, estSlotJoyau, nomChasse } from './joyaux.mjs';
import { normaliserEquipement } from './equipement.mjs';
import { aUnEcuyer, estSlotEcuyer } from './ecuyer.mjs';
import { donneTatouages, tatouagesDuBuild } from './tatouages.mjs';
import { donnePoings, enPoingsDePierre } from './poings.mjs';
import { combinaisonsPermises } from './combinaisons.mjs';
import { diffEtapes, estEvolutif, normaliserEtapes } from './etapes.mjs';
import { normaliserVersion } from './versions.mjs';

// Emplacements d'équipement (identifiants de Path of Building). « debloque » : emplacement qui n'existe qu'avec un
// passif (Bague 3, Ensemble d'armes n°3, Pièces de Prospéro, équipement de l'Écuyer) ou des emplacements de Charme en plus (Charmes 4 à 6) ;
// « special » : Membres transcendants, affichés à la demande.
export const SLOTS = [
  { id: 'Weapon 1', label: 'Arme principale' },
  { id: 'Weapon 2', label: 'Main secondaire' },
  { id: 'Helmet', label: 'Casque' },
  { id: 'Body Armour', label: 'Armure de torse' },
  { id: 'Gloves', label: 'Gants' },
  { id: 'Boots', label: 'Bottes' },
  { id: 'Amulet', label: 'Amulette' },
  { id: 'Ring 1', label: 'Bague gauche' },
  { id: 'Ring 2', label: 'Bague droite' },
  { id: 'Ring 3', label: 'Bague 3', debloque: 'bague3' },
  { id: 'Belt', label: 'Ceinture' },
  { id: 'Flask 1', label: 'Flacon de Vie' },
  { id: 'Flask 2', label: 'Flacon de Mana' },
  { id: 'Charm 1', label: 'Charme 1' },
  { id: 'Charm 2', label: 'Charme 2' },
  { id: 'Charm 3', label: 'Charme 3' },
  { id: 'Charm 4', label: 'Charme 4', debloque: 'charmes' },
  { id: 'Charm 5', label: 'Charme 5', debloque: 'charmes' },
  { id: 'Charm 6', label: 'Charme 6', debloque: 'charmes' },
  { id: 'Weapon 1 Swap', label: "Arme principale (Ensemble d'armes n°2)" },
  { id: 'Weapon 2 Swap', label: "Main secondaire (Ensemble d'armes n°2)" },
  { id: 'Weapon 1 Set 3', label: "Arme principale (Ensemble d'armes n°3)", debloque: 'ensemble3' },
  { id: 'Weapon 2 Set 3', label: "Main secondaire (Ensemble d'armes n°3)", debloque: 'ensemble3' },
  { id: 'Arm 1', label: 'Bras transcendant 1', special: true },
  { id: 'Arm 2', label: 'Bras transcendant 2', special: true },
  { id: 'Leg 1', label: 'Jambe transcendante 1', special: true },
  { id: 'Leg 2', label: 'Jambe transcendante 2', special: true },
  { id: "Prospero's Coin 1", label: 'Pièce de Prospéro 1', debloque: 'pieces' },
  { id: "Prospero's Coin 2", label: 'Pièce de Prospéro 2', debloque: 'pieces' },
  { id: 'Squire Weapon 1', label: "Arme principale de l'Écuyer", debloque: 'ecuyer' },
  { id: 'Squire Weapon 2', label: "Main secondaire de l'Écuyer", debloque: 'ecuyer' },
  { id: 'Squire Helmet', label: "Casque de l'Écuyer", debloque: 'ecuyer' },
  { id: 'Squire Body Armour', label: "Armure de torse de l'Écuyer", debloque: 'ecuyer' },
  { id: 'Squire Gloves', label: "Gants de l'Écuyer", debloque: 'ecuyer' },
  { id: 'Squire Boots', label: "Bottes de l'Écuyer", debloque: 'ecuyer' },
];
export const SLOT_IDS = SLOTS.map((s) => s.id);
export const SLOT_LABEL = Object.fromEntries(SLOTS.map((s) => [s.id, s.label]));
export const SLOT_BY_ID = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
/**
 * Nom d'un emplacement, Châsses de Joyau comprises (joyaux.mjs) : « Casque », « Châsse de Joyau près de « … » ».
 * @param ctx { graph, build, lang } : sans le graphe, une Châsse de l'arbre n'est pas située
 */
export function nomEmplacement(slot, { graph = null, build = null, lang = 'fr' } = {}) {
  if (!estSlotJoyau(slot)) return SLOT_LABEL[slot] || slot;
  const { nom, detail } = nomChasse(graph, slot, { build, lang, slotLabel: SLOT_LABEL });
  return detail ? `${nom} ${detail.startsWith('près') ? detail : `(${detail})`}` : nom;
}
export const WEAPON_SLOTS = ['Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Swap', 'Weapon 1 Set 3', 'Weapon 2 Set 3'];

// ---------- Ensembles d'armes : n°1 et n°2, n°3 pour le Maître d'armes
const SUFFIXE_ENSEMBLE = { 1: '', 2: ' Swap', 3: ' Set 3' };
/** Ensemble d'armes d'un emplacement (1 à 3), ou 0 s'il sert avec tous. */
export const ensembleDuSlot = (slot) => (WEAPON_SLOTS.includes(slot) ? Math.floor(WEAPON_SLOTS.indexOf(slot) / 2) + 1 : 0);
/** La même main dans un autre ensemble (« Weapon 2 », 2 → « Weapon 2 Swap ») ; les autres emplacements ne changent pas. */
export const slotEnsemble = (slot, n) => (ensembleDuSlot(slot) ? slot.replace(/ (Swap|Set 3)$/, '') + SUFFIXE_ENSEMBLE[n] : slot);
/** Les deux emplacements d'armes d'un ensemble. */
export const armesEnsemble = (n) => ['Weapon 1', 'Weapon 2'].map((s) => slotEnsemble(s, n));

/** Ensembles d'armes de ce personnage : 2, ou 3 (Maître d'armes, ou une arme encore rangée dans le n°3). */
export function nombreEnsembles(build, graph) {
  return graph.weaponSetCount(build) >= 3 || armesEnsemble(3).some((s) => build.items?.[s]) ? 3 : 2;
}

/** Le build se sert-il d'un autre ensemble que le n°1 (une arme, ou un passif) ? */
export function plusieursEnsembles(build) {
  return [2, 3].some((n) => armesEnsemble(n).some((s) => build.items?.[s]) || build.tree?.[`weaponSet${n}`]?.length > 0) || build.tree?.weaponSet1?.length > 0;
}

/**
 * Armes « verrouillées à tous les Ensembles d'armes » (build.armesPartagees : « Weapon 1 », « Weapon 2 ») : la même arme est
 * rangée dans chaque ensemble, et tout changement la suit. À appeler après une opération.
 * @param slot emplacement qui vient de changer : c'est lui qui donne l'arme
 */
export function accorderArmes(build, graph, slot = null) {
  if (!build.armesPartagees?.length) return void delete build.armesPartagees;
  const nb = graph.weaponSetCount(build);
  build.armesPartagees = build.armesPartagees.filter((main) => {
    const modele = build.items[slot && slotEnsemble(slot, 1) === main ? slot : main];
    for (const n of [1, 2, 3]) {
      const s = slotEnsemble(main, n);
      if (!modele || n > nb) delete build.items[s];
      else if (build.items[s] !== modele) build.items[s] = structuredClone(modele);
    }
    return !!modele;
  });
  if (!build.armesPartagees.length) delete build.armesPartagees;
}
export const MAX_CHARMS = 6;

/**
 * Emplacements débloqués par l'arbre et l'équipement (textes anglais du jeu, comme Path of Building) :
 * « +1 Ring Slot » (Ritualiste), « Gain an additional Weapon Set » (Maître d'armes), « You can equip up to 2
 * Prospero's Coins » (Assassin), « +N Charm Slot(s) » / « Has N Charm Slot(s) » (passifs, ceintures ; 6 au plus), « Grants Skill:
 * Summon Squire » (Chevalier : l'équipement de l'Écuyer). Armes et Flacons que le personnage peut combiner en plus : voir
 * restrictionSecondaire et placesFlacons (combinaisons.mjs). « Can tattoo Runes onto your body » (Artiste martial : tatouages.mjs). Ce que porte l'Écuyer ne débloque rien au personnage.
 */
export function unlockedSlots(build, graph) {
  const lines = [];
  for (const id of build.tree?.nodes || []) {
    const n = graph?.node(id);
    if (n) lines.push(...(graph.nodeStats(n, build, 'en') || []));
  }
  for (const [slot, it] of Object.entries(build.items || {})) if (!estSlotJoyau(slot) && !estSlotEcuyer(slot)) lines.push(...itemLines(it, 'en'));
  let charmSlots = 0;
  for (const l of lines) {
    // « Has 2 Charm Slots », « +1 Charm Slot » ; unique sans valeur choisie : « Has (1-2) Charm Slot » → le haut
    const m = /^(?:has )?\+?(?:\((\d+)-(\d+)\)|(\d+)) charm slots?$/i.exec(String(l).trim());
    if (m) charmSlots += Number(m[2] ?? m[3]);
  }
  return {
    bague3: lines.some((l) => /^\+1 Ring Slot$/i.test(String(l).trim())),
    ensemble3: graph ? graph.weaponSetCount(build) >= 3 : false,
    pieces: lines.some((l) => /you can equip up to 2 prospero's coins/i.test(String(l))),
    charmes: Math.min(MAX_CHARMS, 3 + charmSlots),
    ecuyer: aUnEcuyer(build, lines),
    tatouages: donneTatouages(lines),
    poings: donnePoings(lines),
    ...combinaisonsPermises(lines),
  };
}

/** L'emplacement est-il disponible pour ce build (ou déjà occupé) ? special = Membres transcendants affichés. */
export function slotShown(slot, build, unlocked, { special = false } = {}) {
  const s = SLOT_BY_ID[slot];
  if (!s) return false;
  if (build.items?.[slot]) return true;
  if (s.special) return special;
  if (!s.debloque) return true;
  if (s.debloque === 'charmes') return Number(slot.slice(-1)) <= unlocked.charmes;
  return !!unlocked[s.debloque];
}

export const RARITY_FR = { NORMAL: 'Normal', MAGIC: 'Magique', RARE: 'Rare', UNIQUE: 'Unique' };

export function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function createBuild({ name = 'Nouveau build', class: cls = 'Warrior', ascendancy = null, level = 1 } = {}) {
  const now = new Date().toISOString();
  return {
    id: newId(),
    name,
    createdAt: now,
    updatedAt: now,
    class: cls,
    ascendancy,
    level,
    // nodes = tous les nœuds alloués ; weaponSetN = ceux alloués en mode Ensemble d'armes N ; variants = { id: effectId }
    tree: { nodes: [], attributes: {}, variants: {}, weaponSet1: [], weaponSet2: [], weaponSet3: [] },
    skills: [],
    items: {},
    notes: '',
  };
}

// Lignes de Path of Building que l'outil gardait autrefois comme des effets inconnus : l'identifiant de la base, et les
// modificateurs Liés, que les Runes de l'objet donnent déjà
const LIGNE_TECHNIQUE = /^(Base Type Id|Bonded|Liée?s?)\s*:/i;
function sansLignesTechniques(item) {
  if (!item?.inconnues?.some((l) => LIGNE_TECHNIQUE.test(l))) return;
  for (const k of ['inconnues', 'explicits', 'explicitsFr']) if (item[k]) item[k] = item[k].filter((l) => !LIGNE_TECHNIQUE.test(l));
  if (!item.inconnues.length) delete item.inconnues;
}

/** Remet d'aplomb l'arbre, les gemmes et l'équipement d'un build, ou d'une de ses étapes. L'objet donné est modifié. */
export function normaliserContenu(out) {
  const { tree } = createBuild();
  out.tree = { ...tree, ...(out.tree || {}) };
  out.tree.nodes = [...new Set((out.tree.nodes || []).map(Number))];
  out.tree.attributes ||= {};
  out.tree.variants ||= {};
  for (const k of ['weaponSet1', 'weaponSet2', 'weaponSet3']) out.tree[k] = [...new Set((out.tree[k] || []).map(Number))];
  out.skills = Array.isArray(out.skills) ? out.skills : [];
  for (const s of out.skills) {
    s.id ||= newId();
    s.gems = Array.isArray(s.gems) ? s.gems : [];
    s.gems.forEach(normaliserMonstre);
    if (s.enabled === undefined) s.enabled = true;
    // ensembles : Ensembles d'armes avec lesquels l'aptitude s'utilise ; absent = tous
    if (!s.ensembles?.length) delete s.ensembles;
  }
  out.items = out.items && typeof out.items === 'object' ? out.items : {};
  normaliserEquipement(out);
  for (const items of [out.items, out.equipement?.theorique?.items]) Object.values(items || {}).forEach(sansLignesTechniques);
  if (!out.armesPartagees?.length) delete out.armesPartagees;
  if (!Object.keys(out.tatouages || {}).length) delete out.tatouages;
  return out;
}

export function normalizeBuild(b) {
  const d = createBuild();
  const out = { ...d, ...b };
  // { ...build, id: undefined } (copie) : nouvel identifiant, jamais « undefined »
  if (!out.id) out.id = d.id;
  if (!out.createdAt) out.createdAt = d.createdAt;
  out.level = Math.max(1, Math.min(100, Number(out.level) || 1));
  return normaliserVersion(normaliserEtapes(normaliserContenu(out)));
}

/** Lignes de mods d'un objet équipé, dans la langue voulue */
export function itemLines(item, lang = 'fr') {
  if (!item) return [];
  const pick = (fr, en) => (lang === 'fr' ? fr || en : en || fr) || [];
  return [...pick(item.instillesFr, item.instillesEn), ...pick(item.implicitsFr, item.implicits), ...pick(item.socketedFr, item.socketed), ...pick(item.explicitsFr, item.explicits)];
}

/**
 * Résumé complet d'un build, utilisé par l'interface (page Personnage) et par Claude (MCP).
 * ctx = { graph: TreeGraph, gemsById: Map, lang, ensemble } ; ensemble : Ensemble d'armes tenu (1), pour les lignes additionnées
 */
export function summarizeBuild(build, ctx) {
  const { graph, gemsById } = ctx;
  const lang = ctx.lang || 'fr';
  const tenu = ctx.ensemble || 1;
  const cls = graph.classById[build.class];
  const asc = build.ascendancy ? graph.ascById[build.ascendancy] : null;
  const used = graph.pointsUsed(build);
  const avail = graph.pointsAvailable(build);
  const modes = graph.modes(build);

  const passiveLines = [];
  const passiveLinesEn = [];
  const keystones = [];
  const notables = [];
  const ascNodes = [];
  const weaponSetNodes = [];
  const questRewards = [];
  const variants = [];
  for (const id of build.tree.nodes) {
    const n = graph.node(id);
    if (!n) continue;
    const label = graph.nodeLabel(n, build, lang);
    const entry = { id: n.id, name: label, nameEn: n.nameEn, stats: graph.nodeStats(n, build, lang) };
    if (n.isQuestReward) questRewards.push(entry);
    const v = graph.variantOf(n, build);
    if (v) variants.push({ id: n.id, node: lang === 'fr' ? n.name : n.nameEn, variant: lang === 'fr' ? v.name : v.nameEn, effectId: v.effectId });
    const set = modes.get(n.id) || 0;
    if (set) {
      entry.weaponSet = set;
      weaponSetNodes.push(entry);
    }
    // passif d'un autre Ensemble d'armes : il n'agit pas avec celui qu'on tient
    if (set && set !== tenu) continue;
    for (const s of graph.nodeStats(n, build, lang)) passiveLines.push({ text: s, source: label });
    for (const s of graph.nodeStats(n, build, 'en')) passiveLinesEn.push(s);
    if (graph.ascendancyOf(n, build)) ascNodes.push(entry);
    else if (n.type === 'keystone') keystones.push(entry);
    else if (n.type === 'notable') notables.push(entry);
  }

  const itemLinesAll = [];
  const itemLinesEn = [];
  const items = [];
  // joyaux : ceux des Châsses attribuées, après l'équipement ; les autres sont gardés mais signalés
  const toutes = ctx.objets ? chassesJoyaux(build, { graph, objets: ctx.objets }) : [];
  const chasses = toutes.filter((c) => c.item);
  const inactifs = new Map(chasses.filter((c) => !c.actif).map((c) => [c.slot, c.raison]));
  for (const slot of [...SLOT_IDS, ...chasses.map((c) => c.slot)]) {
    const it = build.items[slot];
    if (!it) continue;
    if (inactifs.has(slot)) {
      items.push({ slot, slotLabel: nomEmplacement(slot, { graph, build, lang }), rarity: it.rarity, name: lang === 'fr' ? it.name : it.nameEn || it.name, base: lang === 'fr' ? it.base : it.baseEn || it.base, mods: itemLines(it, lang), inactif: inactifs.get(slot) });
      continue;
    }
    const label = it.name || it.base || slot;
    // les armes d'un autre ensemble et ce que porte l'Écuyer sont listés, mais n'agissent pas sur le personnage
    const autre = estSlotEcuyer(slot) || (ensembleDuSlot(slot) && ensembleDuSlot(slot) !== tenu);
    if (!autre) {
      for (const l of itemLines(it, lang)) itemLinesAll.push({ text: l, source: label });
      for (const l of itemLines(it, 'en')) itemLinesEn.push(l);
    }
    items.push({ slot, slotLabel: nomEmplacement(slot, { graph, build, lang }), rarity: it.rarity, name: lang === 'fr' ? it.name : it.nameEn || it.name, base: lang === 'fr' ? it.base : it.baseEn || it.base, mods: itemLines(it, lang) });
  }

  // Runes tatouées sur le corps (Artiste martial) : elles ne comptent que si un passif le permet
  const tatouages = ctx.objets && donneTatouages(passiveLinesEn) ? tatouagesDuBuild(build, ctx.objets).map(({ chasse, aug, effet }) => {
    for (const l of effet.texte[lang] || []) itemLinesAll.push({ text: l, source: aug.nom[lang] });
    itemLinesEn.push(...effet.texte.en);
    return { chasse: chasse.id, nom: chasse.nom, rune: aug.nom[lang], mods: effet.texte[lang] || [] };
  }) : [];

  const attributes = cls ? computeAttributes(cls.base, [...passiveLinesEn, ...itemLinesEn]) : null;

  const skills = build.skills.map((s) => ({
    id: s.id,
    label: s.label || null,
    enabled: s.enabled !== false,
    ensembles: s.ensembles || null,
    gems: s.gems.map((g) => {
      const gd = gemsById.get(g.gemId);
      return {
        gemId: g.gemId,
        name: nomAvecMonstre(ctx, g, lang) || (gd ? (lang === 'fr' ? gd.name : gd.nameEn) : g.nameSpec || g.gemId),
        ...(g.monstre ? { monstre: g.monstre } : {}),
        kind: gd?.kind || null,
        level: g.level ?? 20,
        quality: g.quality ?? 0,
        enabled: g.enabled !== false,
      };
    }),
  }));

  return {
    id: build.id,
    name: build.name,
    level: build.level,
    class: cls ? { id: cls.id, name: lang === 'fr' ? cls.name : cls.nameEn } : null,
    ascendancy: asc ? { id: asc.id, name: lang === 'fr' ? asc.name : asc.nameEn } : null,
    points: {
      passiveUsed: used.passive,
      passiveAvailableAtLevel: avail.passive,
      passiveMax: graph.tree.points?.passive ?? 123,
      ascendancyUsed: used.ascendancy,
      ascendancyMax: avail.ascendancy,
      weaponSetUsed: used.weaponSets.slice(0, avail.weaponSetCount),
      weaponSetAvailable: avail.weaponSet,
    },
    ensembleTenu: plusieursEnsembles(build) ? tenu : null,
    armesPartagees: build.armesPartagees || [],
    // 'jeu' : personnage importé, son équipement ne se modifie pas
    equipement: build.equipement?.actif || null,
    attributes,
    keystones,
    notables,
    ascendancyNodes: ascNodes,
    weaponSetNodes,
    questRewards,
    variants,
    passiveStats: aggregateLines(passiveLines).map((l) => l.text),
    itemStats: aggregateLines(itemLinesAll).map((l) => l.text),
    skills,
    skillWarnings: checkSkills(build, gemsById, { weapons: ctx.basesByName ? armesParEnsemble(build, ctx.basesByName) : null, copiesLignage: unlockedSlots(build, graph).copiesLignage }).map((w) => w.text),
    supportRequirements: supportRequirements(build, gemsById),
    items,
    tatouages: donneTatouages(passiveLinesEn) ? tatouages : null,
    // Voie du Poing-de-pierre : ce que les Gants équipés deviennent
    poings: (ctx.objets && donnePoings(passiveLinesEn) && enPoingsDePierre(ctx.objets, build.items.Gloves)?.item[lang === 'en' ? 'explicits' : 'explicitsFr']) || null,
    chassesVides: toutes.filter((c) => c.ouverte && !c.item).map((c) => ({ slot: c.slot, label: nomEmplacement(c.slot, { graph, build, lang }) })),
    notes: build.notes || '',
  };
}

/** Liste lisible des différences entre la version enregistrée d'un build et son brouillon */
export function diffBuilds(saved, draft) {
  const out = [];
  if (!saved || !draft) return out;
  if (saved.name !== draft.name) out.push('nom');
  if (saved.class !== draft.class || (saved.ascendancy || null) !== (draft.ascendancy || null)) out.push('classe / ascendance');
  if (estEvolutif(saved) && estEvolutif(draft)) out.push(...diffEtapes(saved, draft));
  else {
    if (saved.level !== draft.level) out.push('niveau');
    if (estEvolutif(saved) !== estEvolutif(draft)) out.push('étapes');
    out.push(...diffContenu(saved, draft));
  }
  if ((saved.notes || '') !== (draft.notes || '')) out.push('notes');
  return out;
}

/** Ce qui change dans l'arbre, les gemmes et l'équipement : « +3 passifs », « gemmes »… */
export function diffContenu(saved, draft) {
  const out = [];
  const A = new Set(saved.tree?.nodes || []);
  const B = new Set(draft.tree?.nodes || []);
  const added = [...B].filter((x) => !A.has(x)).length;
  const removed = [...A].filter((x) => !B.has(x)).length;
  if (added) out.push(`+${added} passif${added > 1 ? 's' : ''}`);
  if (removed) out.push(`-${removed} passif${removed > 1 ? 's' : ''}`);
  if (JSON.stringify(saved.tree?.attributes || {}) !== JSON.stringify(draft.tree?.attributes || {})) out.push('attributs');
  const sets = (t) => JSON.stringify([1, 2, 3].map((m) => [...(t?.[`weaponSet${m}`] || [])].sort((x, y) => x - y)));
  if (!added && !removed && sets(saved.tree) !== sets(draft.tree)) out.push("Ensembles d'armes");
  const vars = (t) => JSON.stringify(Object.entries(t?.variants || {}).map(([k, v]) => [Number(k), Number(v)]).sort((x, y) => x[0] - y[0]));
  if (vars(saved.tree) !== vars(draft.tree)) out.push('variantes');
  if (JSON.stringify(saved.skills || []) !== JSON.stringify(draft.skills || [])) out.push('gemmes');
  const equip = (b) => JSON.stringify([b.items || {}, b.armesPartagees || [], b.tatouages || {}, b.equipement?.actif || null]);
  if (equip(saved) !== equip(draft)) out.push('équipement');
  return out;
}
