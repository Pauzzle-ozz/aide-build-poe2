// Builds de référence du banc de comparaison avec Path of Building : un par ascendance (toutes les classes), à des
// niveaux variés, avec un équipement complet. Ils sont fabriqués par tirage reproductible (même graine = mêmes builds) :
// ce ne sont pas de bons builds, ils servent à couvrir le plus de passifs, d'affixes, de runes et d'uniques possible.
import { createBuild, slotEnsemble } from '../../src/core/build-model.mjs';
import { creerObjet, affixesAjoutables, augmentationsPossibles } from '../../src/core/items-model.mjs';
import { chassesJoyaux, genreChasse, genrePassif, passifsDansRayon, rayonJoyau, slotJoyau } from '../../src/core/joyaux.mjs';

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

/**
 * Builds de référence des joyaux : l'arbre s'étend vers des Châsses, remplies une à une selon un thème (joyaux magiques et
 * rares, perdus dans le temps, corrompus avec « Les Chatoyants », Nuance du Spectre, Phylactère, Châsses Sénestres…).
 */
export function fabriquerBuildsJoyaux(data) {
  const { graph, objets: o } = data;
  const base = (en) => o.basesListe.find((b) => b.classe === 'Jewel' && b.nom.en === en);
  const BASIQUES = ['Ruby', 'Emerald', 'Sapphire', 'Diamond'];
  const joyau = (alea, { en, rarity = 'RARE', corrompu = false, sauf = null }) => {
    let it = creerObjet(o, { baseId: base(en).id, rarity, nom: 'Reference Jewel', niveauObjet: 84, corrompu });
    for (let i = 0; i < 4; i++) {
      const l = affixesAjoutables(o, it, { niveau: 84 }).filter((m) => m.stats?.length && !sauf?.test(m.id));
      if (!l.length) break;
      const m = choisir(l, alea);
      it = creerObjet(o, { ...it, mods: [...it.mods, { id: m.id, valeurs: tirer(m.stats, alea) }] });
    }
    return it;
  };
  const basique = (alea, options = {}) => joyau(alea, { en: choisir(BASIQUES, alea), rarity: alea() < 0.5 ? 'MAGIC' : 'RARE', ...options });
  const temps = (alea, options = {}) => joyau(alea, { en: `Time-Lost ${choisir(BASIQUES, alea)}`, ...options });
  const unique = (uniqueId, options) => creerObjet(o, { uniqueId, ...options });
  const uniqueTire = (uniqueId, alea) => unique(uniqueId, { mods: o.uniques.get(uniqueId).mods.filter((l) => l.mod && l.stats?.length).map((l) => ({ id: l.mod, valeurs: tirer(l.stats, alea) })) });
  // Rayon Grand : PoB n'applique pas « 25 % de Réduction d'Effet » des Talents Mineurs, on ne le tire donc pas
  const sauf = /^JewelRadiusLargeSize$/;
  const THEMES = [
    { class: 'Warrior', ascendancy: null, joyaux: (a) => [basique(a), basique(a), basique(a), basique(a)] },
    { class: 'Ranger', ascendancy: null, joyaux: (a) => [temps(a, { sauf }), temps(a, { sauf }), temps(a, { sauf })] },
    { class: 'Sorceress', ascendancy: 'Disciple of Varashta', passifs: ['Baryanic Leylines'], joyaux: (a) => [temps(a, { sauf }), temps(a, { sauf }), basique(a)] },
    { class: 'Mercenary', ascendancy: null, joyaux: (a) => [unique('The_Adorned', { variante: 1, mods: [{ id: 'CorruptedMagicJewelModEffectUnique__1', valeurs: [83] }] }), basique(a, { rarity: 'MAGIC', corrompu: true }), basique(a, { rarity: 'MAGIC', corrompu: true }), basique(a, { rarity: 'RARE', corrompu: true }), temps(a, { rarity: 'MAGIC', corrompu: true, sauf })] },
    { class: 'Monk', ascendancy: null, joyaux: () => [unique('Grand_Spectrum'), unique('Grand_Spectrum__2'), unique('Grand_Spectrum__3')] },
    { class: 'Witch', ascendancy: 'Lich', passifs: ['Crystalline Phylactery'], joyaux: (a) => [basique(a), basique(a)] },
    { class: 'Huntress', ascendancy: null, joyaux: (a) => [unique('Voices', { variante: 2 }), basique(a), basique(a), basique(a), basique(a)] },
    { class: 'Druid', ascendancy: null, objets: { 'Ring 1': 'Safrins_Resolve', 'Body Armour': 'Tabula_Rasa' }, joyaux: (a) => [basique(a), ...[1, 2, 3, 4, 5, 6].map(() => basique(a, { rarity: 'RARE' })), basique(a, { en: 'Ruby' })] },
  ];
  return THEMES.map((theme, i) => {
    const alea = hasard(5000 + i);
    const b = createBuild({ name: `Joyaux ${i + 1}`, class: theme.class, ascendancy: theme.ascendancy, level: 92 });
    b.id = `joyaux-${i + 1}`;
    b.createdAt = b.updatedAt = '2026-01-01T00:00:00.000Z';
    for (const [slot, id] of Object.entries(theme.objets || {})) b.items[slot] = uniqueTire(id, alea);
    for (const nom of theme.passifs || []) graph.allocate(b, Object.values(graph.nodes).find((n) => n.nameEn === nom).id);
    const pris = new Set();
    for (const it of theme.joyaux(alea)) {
      // une Châsse libre qui accepte ce joyau (celles des objets, du Phylactère et des Voix d'abord), sinon la plus proche
      const rayon = rayonJoyau(o, graph, it, { plus: 40 });
      let c = !rayon && it.rarity !== 'UNIQUE' ? chassesJoyaux(b, data).find((x) => x.ouverte && !x.item && x.genre !== 'arbre' && accepte(data, b, x.slot, it)) : null;
      if (!c) {
        const dist = graph.distances(b);
        const libres = Object.values(graph.nodes)
          .filter((n) => genreChasse(n) === 'arbre' && dist.has(n.id) && !b.items[slotJoyau(n.id)])
          // rayons séparés : quand deux joyaux touchent le même passif, PoB ne compte que le premier
          .filter((n) => !rayon || ![...passifsDansRayon(graph, n.id, rayon)].some((id) => pris.has(id)))
          .sort((x, y) => dist.get(x.id) - dist.get(y.id));
        graph.allocate(b, libres[0].id);
        c = { slot: slotJoyau(libres[0].id), id: libres[0].id };
      }
      b.items[c.slot] = it;
      if (rayon) {
        // des passifs Mineurs et éminents dans le rayon
        const dedans = passifsDansRayon(graph, c.id, rayon);
        for (const id of dedans) pris.add(id);
        const dist = graph.distances(b);
        const cibles = [...dedans].map((id) => graph.node(id)).filter((n) => genrePassif(n) && dist.has(n.id)).sort((x, y) => dist.get(x.id) - dist.get(y.id));
        for (const genre of ['eminents', 'eminents', 'mineurs']) {
          const n = cibles.find((x) => genrePassif(x) === genre && !b.tree.nodes.includes(x.id));
          if (n) try { graph.allocate(b, n.id); } catch { /* hors d'atteinte */ }
        }
      }
    }
    const attrs = ['Strength', 'Dexterity', 'Intelligence'];
    for (const id of b.tree.nodes) if (graph.node(id)?.isAttribute) b.tree.attributes[id] = choisir(attrs, alea);
    return b;
  });
}

/**
 * Builds de référence des Ensembles d'armes : des armes et des passifs propres à chaque ensemble. Le même build est calculé une
 * fois par ensemble tenu (champ « ensemble » : 2 ou 3 ; le n°1 est couvert partout ailleurs, et par le premier de la série).
 */
/** Builds qui changent l'ordre dans lequel les réserves se vident : Mana avant la Vie, Bouclier d'énergie contourné, perte de Vie retardée… */
export function fabriquerBuildsSurvie(data) {
  const { graph, objets: o } = data;
  const THEMES = [
    { class: 'Sorceress', asc: 'Stormweaver', passifs: ['Force of Will', 'Mind Over Matter', 'Heavy Buffer'], armes: ['Wand', 'Focus'] },
    { class: 'Witch', asc: 'Lich', passifs: ['Eternal Life', 'Soulless Form', 'Mental Perseverance'], armes: ['Wand', 'Focus'] },
    { class: 'Witch', asc: 'Blood Mage', passifs: ['Grasping Wounds', 'Heavy Buffer', 'Lucidity'], armes: ['Staff'] },
    { class: 'Sorceress', asc: 'Disciple of Varashta', passifs: ["Varashta's Intuition", 'Heavy Buffer', 'Mental Perseverance'], armes: ['Staff'] },
    { class: 'Monk', passifs: ['Chakra of Thought', 'Lucidity'], armes: ['Warstaff'] },
  ];
  const id = (nom) => Object.values(graph.nodes).find((n) => n.nameEn === nom).id;
  return THEMES.map((theme, i) => {
    const alea = hasard(12000 + i);
    const cls = graph.classes.find((c) => c.id === theme.class);
    const b = createBuild({ name: `Survie ${i + 1}`, class: cls.id, ascendancy: cls.ascendancies.find((a) => a.nameEn === theme.asc)?.id || null, level: [92, 85, 77, 96, 58][i] });
    b.createdAt = b.updatedAt = '2026-01-01T00:00:00.000Z';
    for (const nom of theme.passifs) graph.allocate(b, id(nom));
    for (const n of b.tree.nodes) if (graph.node(n)?.isAttribute) b.tree.attributes[n] = choisir(['Strength', 'Intelligence'], alea);
    equipement(b, o, alea, theme.armes, 1);
    b.id = `survie-${i + 1}`;
    return b;
  });
}

export function fabriquerBuildsEnsembles(data) {
  const { graph, objets: o } = data;
  const THEMES = [
    { class: 'Duelist', asc: 'Master at Arms', passifs: ['Manifold Master'], armes: { 1: ['Two Hand Sword'], 2: ['One Hand Sword', 'Targe'], 3: ['One Hand Axe', 'One Hand Axe'] }, tenus: [1, 2, 3] },
    { class: 'Witch', armes: { 1: ['Wand', 'Focus'], 2: ['Sceptre', 'CrestShield'] }, tenus: [1, 2] },
    { class: 'Huntress', armes: { 1: ['Spear', 'Buckler'], 2: ['Bow', 'Quiver'] }, tenus: [2] },
    // un ensemble sans arme : à mains nues
    { class: 'Monk', armes: { 1: ['Warstaff'] }, tenus: [2] },
  ];
  return THEMES.flatMap((theme, i) => {
    const alea = hasard(9000 + i);
    const cls = graph.classes.find((c) => c.id === theme.class);
    const b = createBuild({ name: `Ensembles ${i + 1}`, class: cls.id, ascendancy: cls.ascendancies.find((a) => a.nameEn === theme.asc)?.id || null, level: [94, 80, 66, 88][i] });
    b.createdAt = b.updatedAt = '2026-01-01T00:00:00.000Z';
    for (const nom of theme.passifs || []) graph.allocate(b, Object.values(graph.nodes).find((n) => n.nameEn === nom).id);
    const sets = Object.keys(theme.armes).length > 2 ? [1, 2, 3] : [1, 2];
    // passifs communs, puis ceux de chaque ensemble
    for (const mode of [0, 0, 0, 0, 0, ...sets, ...sets, ...sets, ...sets]) {
      const dist = graph.distances(b, mode);
      const l = Object.values(graph.nodes).filter((n) => n.type === 'notable' && !graph.ascendancyOf(n, b) && !b.tree.nodes.includes(n.id) && dist.get(n.id) > 0 && dist.get(n.id) <= 7 && graph.isAllocatable(n, b, mode));
      if (l.length) essayerPassif(b, graph, choisir(l, alea).id, mode);
    }
    const attrs = ['Strength', 'Dexterity', 'Intelligence'];
    for (const id of b.tree.nodes) if (graph.node(id)?.isAttribute) b.tree.attributes[id] = choisir(attrs, alea);
    equipement(b, o, alea, [], 1);
    for (const n of sets) (theme.armes[n] || []).forEach((classe, main) => {
      const seul = { items: {}, level: b.level };
      equipement(seul, o, alea, main ? [null, classe] : [classe], 1);
      const it = seul.items[`Weapon ${main + 1}`];
      if (it) b.items[slotEnsemble(`Weapon ${main + 1}`, n)] = it;
    });
    return theme.tenus.map((ensemble) => ({ ...structuredClone(b), id: `ensembles-${i + 1}-${ensemble}`, ensemble }));
  });
}

/** Builds dont l'arme, le sceptre ou l'amulette octroie une aptitude par sa base : aura, bannière, sort… */
export function fabriquerBuildsOctrois(data) {
  const { graph, objets: o } = data;
  const THEMES = [
    { class: 'Witch', armes: ['Stoic Sceptre', 'Focus'], amulette: ['Lament Amulet', 'IronWard'] },
    { class: 'Sorceress', armes: ['Ashen Staff'], amulette: ['Absent Amulet', 'Archmage'] },
    { class: 'Witch', armes: ['Shrine Sceptre', 'Focus'], amulette: ['Lament Amulet', 'ArcticArmour'] },
    { class: 'Sorceress', armes: ['Acrid Wand', 'Focus'], amulette: ['Portent Amulet', 'ElementalConflux'] },
    { class: 'Druid', armes: ['Rending Staff'], amulette: ['Lament Amulet', 'Barkskin'] },
  ];
  return THEMES.map((theme, i) => {
    const alea = hasard(15000 + i);
    const b = createBuild({ name: `Octrois ${i + 1}`, class: theme.class, ascendancy: null, level: [88, 74, 91, 66, 80][i] });
    b.createdAt = b.updatedAt = '2026-01-01T00:00:00.000Z';
    passifs(b, graph, alea);
    equipement(b, o, alea, [null, theme.armes[1]], 1);
    const poser = (slot, nom, gemme) => {
      const base = o.basesListe.find((x) => x.nom.en === nom && !x.cachee);
      b.items[slot] = creerObjet(o, { baseId: base.id, rarity: 'NORMAL', niveauObjet: 80, octroi: gemme && base.aptitudes.find((a) => a.endsWith(`Gem${gemme}`)) });
    };
    poser('Weapon 1', theme.armes[0]);
    poser('Amulet', ...theme.amulette);
    b.id = `octrois-${i + 1}`;
    return b;
  });
}

/**
 * Builds faits pour des règles que le tirage ne rencontre presque jamais : modificateurs Liés des Runes (Chamane) et des Idoles
 * (Idole du Renard), « Talisman nécromantique », Prérequis convertis, bonus « par Gemme de soutien Reliée » (Légionnaire Gemling).
 */
export const PREFIXE_REGLES = 'regles-';
export function fabriquerBuildsRegles(data) {
  const { graph, objets: o } = data;
  const aug = (...noms) => noms.map((en) => o.augmentationsListe.find((a) => a.nom.en === en).id);
  const THEMES = [
    { class: 'Druid', ascendancy: 'Shaman', niveau: 86, passifs: ['Wisdom of the Maji'], armes: ['Staff'] },
    { class: 'Huntress', niveau: 82, passifs: [], armes: ['Spear', 'Buckler'], runes: { 'Body Armour': aug('Fox Idol', 'Rabbit Idol', 'Lesser Desert Rune'), Gloves: aug('Wolf Idol', 'Cat Idol') } },
    { class: 'Witch', niveau: 88, passifs: ['Necromantic Talisman'], armes: ['Sceptre', 'Focus'] },
    { class: 'Mercenary', ascendancy: 'Gemling Legionnaire', niveau: 90, passifs: ['Integrated Efficiency', 'Heavy Armour'], armes: ['Crossbow'], runes: { 'Body Armour': aug('Soul Core of Atmohua', 'Soul Core of Atmohua'), Boots: aug('Soul Core of Atmohua', 'Soul Core of Zantipi'), Helmet: aug('Soul Core of Cholotl'), Gloves: aug('Soul Core of Atmohua') } },
  ];
  return THEMES.map((theme, i) => {
    const alea = hasard(16000 + i);
    const b = createBuild({ name: `Règles ${i + 1}`, class: theme.class, ascendancy: theme.ascendancy || null, level: theme.niveau });
    b.id = `${PREFIXE_REGLES}${i + 1}`;
    b.createdAt = b.updatedAt = '2026-01-01T00:00:00.000Z';
    for (const nom of theme.passifs) essayerPassif(b, graph, Object.values(graph.tree.nodes).find((n) => n.nameEn === nom).id);
    passifs(b, graph, alea);
    equipement(b, o, alea, theme.armes, 1, { sansUnique: true });
    for (const [slot, runes] of Object.entries(theme.runes || {})) if (b.items[slot]) b.items[slot] = creerObjet(o, { ...b.items[slot], runes, chasses: runes.length });
    return b;
  });
}

/** Le joyau compterait-il dans cette Châsse ? */
const accepte = (data, b, slot, it) => !!chassesJoyaux({ ...b, items: { ...b.items, [slot]: it } }, data).find((x) => x.slot === slot)?.actif;

const choisir = (liste, alea) => liste[Math.floor(alea() * liste.length)];

/** Attribue un passif si les points du personnage le permettent. */
function essayerPassif(b, graph, id, mode = 0) {
  const avant = structuredClone(b.tree);
  try {
    graph.allocate(b, id, { mode });
  } catch {
    return;
  }
  const u = graph.pointsUsed(b);
  const d = graph.pointsAvailable(b);
  if (u.passive > d.passive || u.ascendancy > d.ascendancy || u.weaponSets.some((x) => x > d.weaponSet)) b.tree = avant;
}

function passifs(b, graph, alea) {
  const tous = Object.values(graph.tree.nodes);
  const essayer = (id) => essayerPassif(b, graph, id);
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

function equipement(b, o, alea, [arme, main2], num, { sansUnique = false } = {}) {
  const poser = (slot, classe, { uniqueChance = 0.15 } = {}) => {
    const uniques = o.uniquesListe.filter((u) => {
      const base = o.bases.get(u.base);
      return base?.classe === classe && (u.niveauRequis || 1) <= b.level && !u.retire;
    });
    if (uniques.length && !sansUnique && alea() < uniqueChance) {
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
  if (arme) poser('Weapon 1', arme, { uniqueChance: 0.1 });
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
  const garder = ['v', 'rarity', 'baseId', 'uniqueId', 'variante', 'nom', 'niveauObjet', 'qualite', 'implicites', 'mods', 'runes', 'chasses', 'corrompu', 'octroi'];
  return {
    ...b,
    items: Object.fromEntries(Object.entries(b.items).map(([s, it]) => [s, Object.fromEntries(garder.filter((k) => it[k] !== undefined).map((k) => [k, it[k]]))])),
  };
}
