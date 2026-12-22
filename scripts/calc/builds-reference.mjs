// Builds de référence du banc de comparaison avec Path of Building : un par ascendance (toutes les classes), à des
// niveaux variés, avec un équipement complet. Ils sont fabriqués par tirage reproductible (même graine = mêmes builds) :
// ce ne sont pas de bons builds, ils servent à couvrir le plus de passifs, d'affixes, de runes et d'uniques possible.
import { createBuild } from '../../src/core/build-model.mjs';
import { creerObjet, affixesAjoutables, augmentationsPossibles } from '../../src/core/items-model.mjs';

/** Nombres pseudo-aléatoires reproductibles (mulberry32). */
function hasard(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NIVEAUX = [90, 12, 78, 34, 95, 55, 68, 84, 22, 98, 47, 72, 61, 88];
const ARMURES = { Helmet: 'Helmet', 'Body Armour': 'Body Armour', Gloves: 'Gloves', Boots: 'Boots' };
const BIJOUX = { Amulet: 'Amulet', 'Ring 1': 'Ring', 'Ring 2': 'Ring', Belt: 'Belt' };
// armes : [classe de la main principale, classe de la main secondaire]
const ARMES = {
  Warrior: [['Two Hand Mace'], ['One Hand Mace', 'TowerShield'], ['One Hand Mace', 'One Hand Mace']],
  Ranger: [['Bow', 'Quiver'], ['Bow', 'Quiver']],
  Huntress: [['Spear', 'Buckler'], ['Spear', 'Targe'], ['Spear', 'Buckler']],
  Witch: [['Wand', 'Focus'], ['Sceptre', 'Focus'], ['Staff'], ['Wand', 'CrestShield']],
  Sorceress: [['Staff'], ['Wand', 'Focus'], ['Staff']],
  Mercenary: [['Crossbow'], ['Crossbow'], ['Crossbow']],
  Monk: [['Warstaff'], ['Warstaff'], ['Warstaff']],
  Druid: [['Talisman'], ['Staff']],
  Duelist: [['Two Hand Sword'], ['One Hand Sword', 'Targe']],
  Shadow: [['Dagger', 'Dagger'], ['Claw', 'Claw']],
};

/** Fabrique les builds de référence. Renvoie des builds en structure (les textes des objets se recalculent). */
export function fabriquerBuilds(data) {
  const { graph, objets: o } = data;
  const builds = [];
  let num = 0;
  for (const c of graph.classes) {
    c.ascendancies.forEach((asc, rang) => {
      const alea = hasard(1000 + num);
      const niveau = NIVEAUX[num % NIVEAUX.length];
      const b = createBuild({ name: `Référence ${num + 1}`, class: c.id, ascendancy: niveau >= 22 ? asc.id : null, level: niveau });
      b.id = `ref-${String(num + 1).padStart(2, '0')}`;
      b.createdAt = b.updatedAt = '2026-01-01T00:00:00.000Z';
      passifs(b, graph, alea);
      equipement(b, o, alea, (ARMES[c.id] || [['One Hand Mace', 'TowerShield']])[rang % (ARMES[c.id]?.length || 1)], num);
      builds.push(b);
      num++;
    });
  }
  return builds;
}

const choisir = (liste, alea) => liste[Math.floor(alea() * liste.length)];

function passifs(b, graph, alea) {
  const tous = Object.values(graph.tree.nodes);
  const essayer = (id, mode = 0) => {
    const avant = structuredClone(b.tree);
    try {
      graph.allocate(b, id, { mode });
    } catch {
      return;
    }
    const u = graph.pointsUsed(b);
    const d = graph.pointsAvailable(b);
    if (u.passive > d.passive || u.ascendancy > d.ascendancy || u.weaponSets.some((x) => x > d.weaponSet)) b.tree = avant;
  };
  // récompenses de quête : une sur deux
  for (const n of tous.filter((x) => x.isQuestReward)) if (alea() < 0.5 && b.level > 30) essayer(n.id);
  if (b.ascendancy) {
    const asc = tous.filter((n) => graph.ascendancyOf(n, b) === b.ascendancy && n.type === 'notable');
    for (let i = 0; i < 14 && asc.length; i++) essayer(choisir(asc, alea).id);
  }
  // une clé de voûte proche, puis des passifs notables de plus en plus loin jusqu'à épuisement des points
  const cible = (type, max) => {
    const dist = graph.distances(b);
    const l = tous.filter((n) => n.type === type && !graph.ascendancyOf(n, b) && dist.get(n.id) > 0 && dist.get(n.id) <= max);
    if (l.length) essayer(choisir(l, alea).id);
  };
  if (b.level >= 60) cible('keystone', 25);
  for (let i = 0; i < 60; i++) {
    const u = graph.pointsUsed(b);
    const d = graph.pointsAvailable(b);
    if (u.passive >= d.passive) break;
    cible(alea() < 0.85 ? 'notable' : 'normal', i < 8 ? 8 : 12);
  }
  const attrs = ['Strength', 'Dexterity', 'Intelligence'];
  for (const id of b.tree.nodes) if (graph.node(id)?.isAttribute) b.tree.attributes[id] = choisir(attrs, alea);
}

function equipement(b, o, alea, [arme, main2], num) {
  const poser = (slot, classe, { uniqueChance = 0.15 } = {}) => {
    const uniques = o.uniquesListe.filter((u) => {
      const base = o.bases.get(u.base);
      return base?.classe === classe && (u.niveauRequis || 1) <= b.level && !u.retire;
    });
    if (uniques.length && alea() < uniqueChance) {
      const u = choisir(uniques, alea);
      const lignes = [...(u.implicites || []), ...(u.mods || [])].filter((l) => l.mod && l.stats?.length);
      b.items[slot] = creerObjet(o, { uniqueId: u.id, variante: 1, qualite: 0, mods: lignes.map((l) => ({ id: l.mod, valeurs: tirer(l.stats, alea) })) });
      return;
    }
    const bases = o.basesListe.filter((x) => x.classe === classe && !x.cachee && x.raretes?.includes('rare') && (x.niveauRequis || 1) <= b.level && (x.niveauRequis || 1) >= Math.min(b.level, 65) - 30);
    if (!bases.length) return;
    const base = choisir(bases, alea);
    const niveauObjet = Math.min(86, b.level + 4);
    let it = creerObjet(o, { baseId: base.id, rarity: 'RARE', nom: `Reference ${slot}`, niveauObjet, implicites: (base.implicites || []).map((id) => (o.mods.get(id)?.stats?.length ? { id, valeurs: tirer(o.mods.get(id).stats, alea) } : { id })) });
    for (let i = 0; i < 6; i++) {
      const l = affixesAjoutables(o, it, { niveau: niveauObjet }).filter((m) => m.stats?.length);
      if (!l.length) break;
      const m = choisir(l, alea);
      it = creerObjet(o, { ...it, mods: [...it.mods, { id: m.id, valeurs: tirer(m.stats, alea) }] });
    }
    const runes = [];
    if (base.arme || base.defenses) {
      it.qualite = choisir([0, 0, 13, 20], alea);
      const possibles = augmentationsPossibles(o, base).filter((a) => (a.niveau || 0) <= b.level);
      for (let i = 0; i < 2 && possibles.length; i++) runes.push(choisir(possibles, alea).id);
    }
    b.items[slot] = creerObjet(o, { ...it, runes, chasses: runes.length });
  };
  for (const [slot, classe] of Object.entries({ ...ARMURES, ...BIJOUX })) if (alea() < 0.93) poser(slot, classe);
  poser('Weapon 1', arme, { uniqueChance: 0.1 });
  if (main2) poser('Weapon 2', main2, { uniqueChance: 0.1 });
  if (num % 3 === 0) {
    poser('Charm 1', 'UtilityFlask', { uniqueChance: 0 });
    poser('Flask 1', 'LifeFlask', { uniqueChance: 0 });
  }
}

/** Valeurs tirées dans les plages d'un mod. */
function tirer(stats, alea) {
  return stats.map(([, min, max]) => Math.round(min + alea() * (max - min)));
}

/** Build réduit à l'essentiel pour le fichier de test : objets en structure, sans les textes recalculables. */
export function reduireBuild(b) {
  const garder = ['v', 'rarity', 'baseId', 'uniqueId', 'variante', 'nom', 'niveauObjet', 'qualite', 'implicites', 'mods', 'runes', 'chasses', 'corrompu'];
  return {
    ...b,
    items: Object.fromEntries(Object.entries(b.items).map(([s, it]) => [s, Object.fromEntries(garder.filter((k) => it[k] !== undefined).map((k) => [k, it[k]]))])),
  };
}
