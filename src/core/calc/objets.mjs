// Objets équipés → modificateurs (moteur de calcul, S12). Un effet LOCAL (« 40% increased Armour » sur un casque) ne
// change que l'objet lui-même : il sert à calculer ses propres défenses et ne va jamais au personnage. Pour un objet en
// structure (1.0), ce sont les stats du jeu qui le disent (identifiants « local_… ») ; pour un ancien objet en lignes de
// texte, on suit la règle de Path of Building (Classes/Item.lua : effet sans condition, du type que porte l'objet).
import { decrireStatsObjet, statsDuMod } from '../items-logic.mjs';
import { attributsDemandes, ligneRayon, ligneVisible, modsAjoutes, octroiDeBase, reglesChasses, statsLiees, statsRunes, valeursMax, variantesDe } from '../items-model.mjs';
import { instillesDe } from '../instillation.mjs';
import { norm } from '../text.mjs';
import { KeywordFlag, ModFlag } from './drapeaux.mjs';
import { arrondir, creerMod, mettreAEchelle } from './mods.mjs';
import { traduireLignes } from './lignes.mjs';

/** Type d'objet dans les conditions de PoB, quand il diffère de notre classe. */
const TYPES = {
  TowerShield: 'Shield', Targe: 'Shield', CrestShield: 'Shield', Buckler: 'Shield', TrapTool: 'Trap', FishingRod: 'Fishing Rod',
  LifeFlask: 'Flask', ManaFlask: 'Flask', UtilityFlask: 'Charm', IncursionArm: 'Transcendent Limb', IncursionLeg: 'Transcendent Limb',
  AssassinCoin: "Prospero's Coin",
};
export const typeObjet = (classe) => TYPES[classe] || classe;

/** Armes de Path of Building (data.weaponTypeInfo) : drapeau de condition (« UsingBow »), une main, mêlée. */
export const INFO_ARMES = {
  Bow: ['Bow', false, false], Crossbow: ['Crossbow', false, false], Claw: ['Claw', true, true], Dagger: ['Dagger', true, true],
  Spear: ['Spear', true, true], Flail: ['Flail', true, true], Trap: ['Trap', false, false], Warstaff: ['Quarterstaff', false, true],
  'One Hand Axe': ['Axe', true, true], 'One Hand Mace': ['Mace', true, true], 'One Hand Sword': ['Sword', true, true],
  'Two Hand Axe': ['Axe', false, true], 'Two Hand Mace': ['Mace', false, true], 'Two Hand Sword': ['Sword', false, true],
  Talisman: ['Talisman', false, true], 'Fishing Rod': ['Fishing', false, true],
  Wand: ['Wand', true, false], Staff: ['Staff', false, false], Sceptre: ['Sceptre', true, false],
};

const PLAGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;
/** Ligne écrite avec des plages : le haut de chaque plage (comme les valeurs par défaut de l'éditeur). */
const auMaximum = (l) => l.replace(PLAGE, '$2').replace(/\+-/g, '-');

/** Stats d'un joyau qui règlent le joyau lui-même ou l'arbre : lues à part (joyaux.mjs), elles ne donnent rien au personnage. */
const STATS_JOYAU = /^(local_jewel_(effect_base_radius|display_radius_change|small_passive_in_radius|notable_passive_in_radius|can_allocate_passives_from)|local_unique_jewel_passive_jewel_socket_|unique_jewel_grants_x_voices_)/;

/**
 * Lignes anglaises d'un objet : [{ lignes: [texte…], locales: [bool…], origine, passifs?, aptitude? }] par effet.
 * aptitude : gemme de l'aptitude que l'objet octroie (son nom seul ne suffit pas : deux gemmes s'appellent « Conjurateur de tempête »).
 * passifs ('mineurs' ou 'eminents') : effet qu'un joyau « perdu dans le temps » donne aux passifs de son rayon.
 * lies : le personnage gagne les bonus des modificateurs Liés de toutes ses Augmentations.
 */
export function lignesObjet(o, item, { lies = false } = {}) {
  if (item.v !== 2) {
    const groupe = (l, origine) => (l?.length ? [{ lignes: l.map(auMaximum), locales: null, origine }] : []);
    return [...groupe(item.implicits, 'implicite'), ...groupe(item.socketed, 'rune'), ...groupe(item.explicits, 'affixe')];
  }
  const base = o.bases.get(item.baseId);
  const out = [];
  const decrire = (stats) => decrireStatsObjet(o.statTexts, stats, { langue: 'English' }).lignes;
  const ajouter = (mod, valeurs, origine, texte = null) => {
    if (!mod.stats?.length) {
      if (texte?.length) out.push({ lignes: texte.map(auMaximum), locales: texte.map(() => false), origine, aptitude: mod.aptitude });
      return;
    }
    const vals = valeurs || valeursMax(mod);
    const l = decrire(statsDuMod(mod, vals)).filter((x) => !x.stats.every((s) => STATS_JOYAU.test(s)));
    // ligne à valeurs fixes : le texte des données remplace certains nombres par un nom (passif, aptitude…)
    const fixe = !valeurs && !mod.passifs && mod.stats.every(([, min, max]) => min === max) && texte?.length === l.length;
    if (l.length) out.push({ lignes: l.map((x, i) => (fixe ? texte[i] : x.texte)), locales: l.map((x) => x.stats.every((s) => s.startsWith('local_'))), origine, ...(mod.passifs ? { passifs: mod.passifs } : {}) });
  };
  const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
  if (u) {
    // base changée tant que l'objet est équipé (poings.mjs) : ses implicites s'ajoutent
    if (base && base.id !== u.base) for (const id of base.implicites || []) ajouter(o.mods.get(id), null, 'implicite', o.mods.get(id).texte?.en);
    const versions = variantesDe(u, item.variante);
    const choisies = new Map([...(item.mods || []), ...(item.implicites || [])].filter((l) => l.valeurs).map((l) => [l.id, l.valeurs]));
    for (const [liste, origine] of [[u.implicites, 'implicite'], [u.mods, 'affixe']]) {
      for (const l of liste || []) {
        if (!ligneVisible(l, versions)) continue;
        ajouter(l.aptitude ? { stats: [], aptitude: l.aptitude } : l, l.mod ? choisies.get(l.mod) : null, origine, l.texte?.en);
      }
    }
    for (const l of modsAjoutes(o, u, item)) ajouter(o.mods.get(l.id), l.valeurs, 'affixe', o.mods.get(l.id).texte?.en);
  } else {
    const octroi = octroiDeBase(o, item);
    if (octroi?.aptitude) ajouter({ stats: [], aptitude: octroi.aptitude }, null, 'implicite', octroi.texte.en);
    for (const l of item.implicites || []) if (o.mods.has(l.id)) ajouter(o.mods.get(l.id), l.valeurs, 'implicite', o.mods.get(l.id).texte?.en);
    for (const l of item.mods || []) if (o.mods.has(l.id)) ajouter(o.mods.get(l.id), l.valeurs, 'affixe', o.mods.get(l.id).texte?.en);
  }
  // runes : effets additionnés par stat, comme sur l'objet en jeu
  const runes = base ? (item.runes || []).map((id) => o.augmentations.get(id)).filter(Boolean) : [];
  const regles = reglesChasses(o, item);
  const stats = statsRunes(o, runes, regles);
  if (!item.runes?.length && item.statsRunes) Object.assign(stats, item.statsRunes);
  if (Object.keys(stats).length) ajouter({ stats: Object.entries(stats).map(([id, v]) => [id, v, v]) }, null, 'rune');
  else if (item.lignesRunes?.en?.length) out.push({ lignes: item.lignesRunes.en, locales: null, origine: 'rune' });
  const liees = Object.entries(statsLiees(o, runes, regles, lies));
  if (liees.length) ajouter({ stats: liees.map(([id, v]) => [id, v, v]) }, null, 'liee');
  return out;
}

/** Étiquettes des affixes et implicites de l'objet (« life », « resistance »…) : les Affinités comptent les objets par étiquette. */
function etiquettesObjet(o, item) {
  const ids = [...(item.implicites || []), ...(item.mods || [])].map((l) => l.id);
  const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
  for (const l of [...(u?.implicites || []), ...(u?.mods || [])]) if (l.mod) ids.push(l.mod);
  return new Set(ids.flatMap((id) => o.mods.get(id)?.etiquettes || []));
}

/** Retire de la liste les effets locaux d'un nom et d'un type donnés, et renvoie leur somme (calcLocal de PoB). */
function retirerLocal(mods, nom, type, drapeaux = 0) {
  let total = 0;
  for (let i = mods.length - 1; i >= 0; i--) {
    const m = mods[i];
    if (m.local === false || m.n !== nom || m.t !== type || (m.f || 0) !== drapeaux || m.k || m.g?.length) continue;
    total += type === 'FLAG' ? 1 : m.v;
    mods.splice(i, 1);
  }
  return total;
}

/** Effets d'une arme que le jeu réserve à ses propres attaques (Classes/Item.lua : « convert […] modifiers to local »). */
function propreALArme(m) {
  const f = m.f || 0;
  if (['PoisonChance', 'BleedChance'].includes(m.n)) return f !== ModFlag.Spell && (!m.g?.length || (m.g.length === 1 && m.g[0].type === 'Condition' && m.g[0].var === 'CriticalStrike'));
  if (m.g?.length || (m.k && m.k !== KeywordFlag.Attack)) return false;
  if (['Accuracy', 'CritMultiplier'].includes(m.n)) return !f;
  if (m.n === 'ImpaleChance') return f !== ModFlag.Spell;
  return ['LifeOnHit', 'ManaOnHit', 'PhysicalDamageLifeLeech', 'PhysicalDamageManaLeech'].includes(m.n) && f === ModFlag.Attack;
}

const DEFENSES = [
  ['armure', 'Armour', ['ArmourAndEvasion', 'ArmourAndEnergyShield']],
  ['evasion', 'Evasion', ['ArmourAndEvasion', 'EvasionAndEnergyShield']],
  ['bouclierEnergie', 'EnergyShield', ['ArmourAndEnergyShield', 'EvasionAndEnergyShield']],
  ['sauvegarde', 'Ward', []],
];

/**
 * Lit un objet équipé. options : { lies } (voir lignesObjet).
 * @returns { type, classe, base, rarete, corrompu, qualite, lignes, mods (pour le personnage), defenses, blocage, esprit,
 *   arme, rayon: { mineurs, eminents } (joyau « perdu dans le temps » : modificateurs donnés aux passifs de son rayon),
 *   inconnues: [lignes que le moteur ne compte pas] }
 */
export function lireObjetCalcul(data, table, item, slot, niveau, options) {
  const o = data.objets;
  const base = o.bases.get(item.baseId) || o.basesParNom.get(norm(item.baseEn || item.base || '')) || (item.uniqueId && o.bases.get(o.uniques.get(item.uniqueId)?.base)) || null;
  const source = `Item:${slot}`;
  const main = /^Weapon 2/.test(slot) || /2$/.test(slot) ? 2 : 1;
  const mods = [];
  const inconnues = [];
  const toutes = [];
  const groupes = lignesObjet(o, item, options).map((g) => ({ ...g, ...traduireLignes(table, g.lignes, source, g.locales) }));
  // « x % d'Augmentation de l'effet des Runes enchâssées » : déjà dans les stats des runes d'un objet 1.0
  const effetRunes = item.v === 2 ? 0 : groupes.flatMap((g) => g.mods).reduce((s, m) => s + (m.n === 'SocketedRuneEffect' && m.t === 'INC' ? m.v : 0), 0);
  for (const g of groupes) if (g.aptitude) for (const m of g.mods) if (m.n === 'ExtraSkill') m.v = { ...m.v, gemId: g.aptitude };
  const rayon = {};
  for (const r of groupes) {
    if (r.passifs) {
      const habiller = (l) => ligneRayon(o, r.passifs, l, 'en');
      toutes.push(...r.lignes.map(habiller));
      inconnues.push(...r.inconnues.map(habiller));
      (rayon[r.passifs] ||= []).push(...r.mods.map(({ local, ...m }) => m));
      continue;
    }
    toutes.push(...r.lignes);
    mods.push(...(effetRunes && r.origine === 'rune' ? r.mods.map((m) => mettreAEchelle(m, 1 + effetRunes / 100)) : r.mods));
    inconnues.push(...r.inconnues);
  }
  // éléments de Résistance écrits sur l'objet lui-même, sans ses Runes (« par objet équipé avec un mod de Résistance au froid »)
  const resistances = ['Fire', 'Cold', 'Lightning', 'Chaos'].filter((e) => groupes.some((r) => !['rune', 'liee'].includes(r.origine) && !r.passifs && r.mods.some((m) => m.t === 'BASE' && (m.n === `${e}Resist` || (e !== 'Chaos' && m.n === 'ElementalResist')))));
  // effets propres à une main ou à un emplacement, et noms à compléter (« {Hand} », « {SlotName} »)
  const emplacement = slot.replace(/ (Swap|Set 3)$/, '');
  const remplacer = (x) => x.replace('{SlotName}', emplacement).replace('{Hand}', main === 1 ? 'MainHand' : 'OffHand').replace('{OtherSlotNum}', main === 1 ? '2' : '1');
  for (let i = mods.length - 1; i >= 0; i--) {
    const m = mods[i];
    // prérequis d'attributs de l'objet : déjà comptés dans son infobulle
    if (m.local !== false && /Requirement/.test(m.n)) mods.splice(i, 1);
    else if (m.n === 'SocketCount') mods.splice(i, 1); // « Possède 3 emplacements » : une règle de l'objet, pas du personnage
    else if (m.g?.some((t) => (t.type === 'SlotNumber' || t.type === 'InSlot') && t.num !== main)) mods.splice(i, 1);
    else if (m.g) m.g = m.g.filter((t) => t.type !== 'InSlot').map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, typeof v === 'string' ? remplacer(v) : v])));
  }

  const qualite = (item.qualite ?? item.quality ?? 0) + retirerLocal(mods, 'Quality', 'BASE');
  const lu = {
    slot, type: typeObjet(base?.classe || item.itemClass), classe: base?.classe || null, base, nom: item.name || base?.nom.fr || slot, nomEn: item.nameEn || base?.nom.en || null, rarete: item.rarity,
    corrompu: !!(item.corrompu || item.corrupted), qualite, lignes: toutes, inconnues, mods, resistances, etiquettes: etiquettesObjet(o, item),
    ...(Object.keys(rayon).length ? { rayon } : {}),
    instilles: item.v === 2 ? instillesDe(o, item) : [],
  };
  if (qualite) mods.push(creerMod(`Multiplier:QualityOn${emplacement}`, 'BASE', qualite, 'Quality'));
  if (!base) return lu;

  // prérequis d'attributs : ce que l'objet y change ne vaut que pour lui
  const propres = groupes.flatMap((g) => g.mods).filter((m) => m.local !== false && /Requirement/.test(m.n));
  const somme = (nom, type) => propres.reduce((s, m) => s + (m.n === nom && m.t === type ? Number(m.v) : 0), 0);
  const requis = attributsDemandes(base.attributs, {
    sans: propres.some((m) => m.n === 'NoAttributeRequirements'),
    plat: { for: somme('StrRequirement', 'BASE'), dex: somme('DexRequirement', 'BASE'), int: somme('IntRequirement', 'BASE') },
    inc: { for: somme('StrRequirement', 'INC'), dex: somme('DexRequirement', 'INC'), int: somme('IntRequirement', 'INC') },
    converti: { for: somme('AttributeRequirementsConvertedToStrength', 'BASE'), dex: somme('AttributeRequirementsConvertedToDexterity', 'BASE'), int: somme('AttributeRequirementsConvertedToIntelligence', 'BASE') },
  });
  lu.prerequis = { Str: requis.for, Dex: requis.dex, Int: requis.int };
  if (base.esprit) {
    const sans = retirerLocal(mods, 'NoSpirit', 'FLAG');
    const plat = retirerLocal(mods, 'Spirit', 'BASE');
    const inc = retirerLocal(mods, 'Spirit', 'INC');
    lu.esprit = sans ? 0 : arrondir((base.esprit + plat) * (1 + inc / 100));
  }
  if (base.arme) {
    lu.arme = armeLocale(o, base, mods, qualite);
    lu.arme.precision = mods.reduce((s, m) => s + (m.n === 'Accuracy' && m.t === 'BASE' && !m.g?.length ? m.v : 0), 0);
    // Précision, Touches critiques… écrites sur une arme : elles ne valent que pour les attaques de cette main
    const main1 = { type: 'Condition', var: main === 1 ? 'MainHandAttack' : 'OffHandAttack' };
    for (const m of mods) if (propreALArme(m)) m.g = [...(m.g || []), main1];
  }
  else if (base.etiquettes?.includes('armour')) { // même sans défense propre (Habillement)
    const L = (n, t) => retirerLocal(mods, n, t);
    const commun = Object.fromEntries(['ArmourAndEvasion', 'ArmourAndEnergyShield', 'EvasionAndEnergyShield'].map((n) => [n, [L(n, 'BASE'), L(n, 'INC')]]));
    const defInc = L('Defences', 'INC');
    const sansQualite = L('AlternateQualityArmour', 'BASE') > 0;
    lu.defenses = {};
    for (const [cle, nom, couples] of DEFENSES) {
      const plat = (base.defenses?.[cle] || 0) + L(nom, 'BASE') + couples.reduce((s, c) => s + commun[c][0], 0);
      const inc = L(nom, 'INC') + couples.reduce((s, c) => s + commun[c][1], 0) + defInc;
      const parNiveau = L(`${nom}PerLevel`, 'BASE');
      const v = arrondir((plat + Math.floor(parNiveau * niveau)) * (1 + inc / 100) * (sansQualite ? 1 : 1 + qualite / 100));
      if (v) lu.defenses[cle] = v;
    }
    // valeur imposée par un unique (« Has no Energy Shield »…)
    for (const m of mods) if (m.n === 'ArmourData' && m.t === 'LIST') {
      const d = DEFENSES.find(([, nom]) => nom === m.v?.key);
      if (d) lu.defenses[d[0]] = m.v.value;
      else if (m.v?.key === 'BlockChance') lu.blocageImpose = m.v.value;
    }
    if (base.blocage) lu.blocage = Math.floor((base.blocage + L('BlockChance', 'BASE')) * (1 + L('BlockChance', 'INC') / 100) + 1e-9);
    if (lu.blocageImpose != null) lu.blocage = lu.blocageImpose;
    if (base.defenses?.deplacement) mods.push(creerMod('MovementSpeed', 'BASE', base.defenses.deplacement / 100, source, { type: 'Condition', var: 'IgnoreMovementPenalties', neg: true }));
  }
  for (const m of mods) delete m.local;
  return lu;
}

const TYPES_DEGATS = ['Physical', 'Lightning', 'Cold', 'Fire', 'Chaos'];

/**
 * Dégâts de base d'une arme, par type : certaines naissent élémentaires (propriété implicite sans texte « x % des dégâts de
 * base sont de feu », ou dégâts de Chaos en plus de l'Arc de fanatique).
 */
function degatsDeBase(o, base) {
  const { min, max } = base.arme;
  const parts = {};
  const plats = {};
  for (const [stat, v] of (base.implicites || []).flatMap((id) => o.mods.get(id)?.stats || [])) {
    const m = /^local_weapon_implicit_hidden_(?:%_base_damage_is_|added_(minimum|maximum)_)(\w+?)(?:_damage)?$/.exec(stat);
    if (!m) continue;
    const t = m[2][0].toUpperCase() + m[2].slice(1);
    if (m[1]) (plats[t] ||= [0, 0])[m[1] === 'minimum' ? 0 : 1] += v;
    else parts[t] = (parts[t] || 0) + v;
  }
  const total = Object.values(parts).reduce((x, y) => x + y, 0);
  parts.Physical = Math.max(100 - total, 0);
  const facteur = total > 100 ? 100 / total : 1;
  return Object.fromEntries(TYPES_DEGATS.map((t) => {
    const part = ((parts[t] || 0) * (t === 'Physical' ? 1 : facteur)) / 100;
    return [t, [min, max].map((x, i) => Math.floor(x * part) + (plats[t]?.[i] || 0))];
  }));
}

/** Dégâts, critique et vitesse propres à l'arme (affixes locaux et qualité compris). */
function armeLocale(o, base, mods, qualite) {
  const a = base.arme;
  const L = (n, t, f) => retirerLocal(mods, n, t, f);
  const vitesse = L('Speed', 'INC', 1);
  const out = { type: typeObjet(base.classe), attaquesParSeconde: arrondir(a.attaquesParSeconde * (1 + vitesse / 100), 2), degats: {} };
  if (a.rechargement) out.rechargement = arrondir(a.rechargement / (1 + (L('ReloadSpeed', 'INC', 1) + vitesse) / 100), 2);
  const elem = L('LocalElementalDamage', 'INC');
  const deBase = degatsDeBase(o, base);
  for (const t of TYPES_DEGATS) {
    const phys = t === 'Physical';
    const inc = phys ? L('PhysicalDamage', 'INC') : t === 'Chaos' ? 0 : L(`Local${t}Damage`, 'INC') + elem;
    const q = phys ? 1 + qualite / 100 : 1;
    const [min, max] = ['Min', 'Max'].map((b, i) => arrondir((deBase[t][i] + L(t + b, 'BASE')) * (1 + inc / 100) * q));
    if (min > 0 && max > 0) out.degats[t] = [min, max];
  }
  out.critique = arrondir((a.critique + L('CritChance', 'BASE')) * (1 + L('CritChance', 'INC') / 100), 2);
  return out;
}
