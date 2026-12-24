// Stats du personnage (moteur de calcul, S13) : Attributs, Vie, Mana, Esprit, Résistances, Armure, Évasion, Bouclier
// d'énergie, Déviation, Blocage, régénération et Recharge. Suit Path of Building (Modules/CalcPerform.lua et
// CalcDefence.lua), qui sert de référence : test/calcul-reference.test.mjs compare chaque stat, écart < 1 %.
//
// L'ordre des étapes compte : une stat peut servir à une autre (« 1 % d'Augmentation de l'Armure pour 10 de Force »).
// Chaque étape range ses résultats dans joueur.stats, sous le nom anglais de PoB, et peut ajouter des modificateurs
// (la Force donne de la Vie) avec leur origine.
import { ModFlag } from './drapeaux.mjs';
import { arrondir, creerMod, mettreAEchelle } from './mods.mjs';
import { appliquerEffets, conditionsPrincipale, decomposition, exposition, reservationsAptitudes } from './aptitudes-effets.mjs';

const ELEMENTS = ['Fire', 'Cold', 'Lightning'];
export const RESISTANCES = [...ELEMENTS, 'Chaos'];
export const TYPES_DEGATS = ['Physical', ...RESISTANCES];
/** Ce qui vaut pour les trois éléments : « ElementalResist », « ElementalDamageTaken »… */
const elementaire = (type, nom) => (ELEMENTS.includes(type) ? [nom] : []);
const borner = (x, min, max) => Math.max(min, Math.min(max, x));
/** Emplacements qui donnent de l'Armure, de l'Évasion ou du Bouclier d'énergie. */
const PIECES = ['Helmet', 'Gloves', 'Boots', 'Body Armour', 'Weapon 2'];

// ------------------------------------------------------------------ formules du jeu

/** Chance de toucher d'un monstre, en %. */
export function chanceToucherMonstre(evasion, precision) {
  if (precision < 0) return 5;
  return borner(arrondir((1 - (0.95 * evasion) / (evasion + 4 * precision)) * 100), 5, 100);
}
/** Chance de Déviation, en %. */
export function chanceDeviation(deviation, precision, plafond = 95) {
  if (deviation < 1) return 0;
  return borner(100 - arrondir((precision / (precision + deviation * 0.12)) * 150 - 50), 0, plafond);
}
/** Réduction des dégâts par l'Armure, en % : elle dépend de la force du coup. */
export function reductionArmure(armure, degats, rapport = 10) {
  if (!armure && !degats) return 0;
  const r = (Math.abs(armure) / (Math.abs(armure) + degats * rapport)) * 100;
  return arrondir(armure < 0 ? -r : r);
}

// ------------------------------------------------------------------ étapes

const DEFENSES_OBJET = [['Armour', 'armure'], ['Evasion', 'evasion'], ['EnergyShield', 'bouclierEnergie'], ['Ward', 'sauvegarde']];

/** Défenses et prérequis de chaque pièce d'équipement : des effets s'en servent (« 1 de Vie pour 10 d'Armure du casque »). */
function pieces({ joueur: { mods: m, stats: s, objets } }) {
  for (const [nom, cle] of DEFENSES_OBJET) for (const p of PIECES) {
    const v = objets[p]?.defenses?.[cle];
    if (!v) continue;
    s[`${nom}On${p}`] = v;
    s[`${nom}OnAllArmourItems`] = (s[`${nom}OnAllArmourItems`] || 0) + v;
  }
  for (const p of ['Weapon 1', 'Weapon 2']) if (objets[p]?.arme) s[`AccuracyOn${p}`] = objets[p].arme.precision;
  for (const p of PIECES) s[`LowestOfArmourAndEvasionOn${p}`] = Math.min(s[`ArmourOn${p}`] || 0, s[`EvasionOn${p}`] || 0);
  const tous = ['GlobalAttributeRequirements', 'GlobalItemAttributeRequirements'];
  for (const [p, o] of Object.entries(objets)) {
    const mult = m.multiplicateurDe(null, ...tous, ...(o.arme ? ['GlobalWeaponAttributeRequirements'] : []));
    for (const [a, v] of Object.entries(o.prerequis || {})) if (v) s[`${a}RequirementsOn${p}`] = Math.floor(v * mult);
  }
}

/**
 * Effets donnés à l'ennemi par le personnage (« les ennemis dans votre Présence… »). Rappelé quand de nouvelles conditions sont
 * connues : chaque effet ne se donne qu'une fois.
 */
function modificateursEnnemi({ joueur, ennemi }) {
  const donnes = (joueur.effetsDonnes ||= new Set());
  for (const { valeur, mod } of joueur.mods.detail('LIST', null, 'EnemyModifier')) if (valeur?.mod && !donnes.has(valeur.mod)) {
    donnes.add(valeur.mod);
    ennemi.mods.ajouter({ ...valeur.mod, source: valeur.mod.source || mod.source });
  }
}

function attributs({ joueur: { mods: m, stats: s } }) {
  const c = m.conditions;
  // deux passes : certains effets dépendent de l'Attribut le plus haut
  for (let passe = 0; passe < 2; passe++) {
    for (const a of ['Str', 'Dex', 'Int']) s[a] = Math.max(arrondir(m.somme('BASE', null, a) * m.multiplicateurDe(null, a)), 0);
    const tri = [s.Str, s.Dex, s.Int].sort((a, b) => a - b);
    s.LowestAttribute = tri[0];
    c.TwoHighestAttributesEqual = tri[1] === tri[2];
    for (const [a, b] of [['Dex', 'Int'], ['Str', 'Int'], ['Int', 'Dex'], ['Str', 'Dex'], ['Int', 'Str'], ['Dex', 'Str']]) c[`${a}HigherThan${b}`] = s[a] > s[b];
    for (const a of ['Str', 'Dex', 'Int']) {
      const autres = ['Str', 'Dex', 'Int'].filter((x) => x !== a);
      c[`${a}HighestAttribute`] = autres.every((x) => s[a] >= s[x]);
      c[`${a}SingleHighestAttribute`] = autres.every((x) => s[a] > s[x]);
    }
  }
  s.TotalAttr = s.Str + s.Dex + s.Int;
  s.Devotion = m.somme('BASE', null, 'Devotion');
  s.Tribute = m.somme('BASE', null, 'Tribute');

  if (m.drapeau(null, 'NoAttributeBonuses')) return;
  const x = m.drapeau(null, 'DoubledInherentAttributeBonuses') ? 2 : 1;
  if (!m.drapeau(null, 'NoStrengthAttributeBonuses', 'NoStrBonusToLife')) m.nouveau('Life', 'BASE', s.Str * (m.drapeau(null, 'HalvesLifeFromStrength') ? 1 : 2) * x, 'Attribut:Str');
  if (!m.drapeau(null, 'NoDexterityAttributeBonuses', 'NoDexBonusToAccuracy')) m.nouveau('Accuracy', 'BASE', s.Dex * (m.impose(null, 'DexAccBonusOverride') ?? 6) * x, 'Attribut:Dex');
  if (!m.drapeau(null, 'NoIntelligenceAttributeBonuses', 'NoIntBonusToMana')) m.nouveau('Mana', 'BASE', s.Int * 2 * x, 'Attribut:Int');
}

/** Rayon de Présence et d'Encerclement, en dixièmes de mètre. */
function presence({ joueur: { mods: m, stats: s } }) {
  for (const cle of ['Presence', 'Surrounded']) {
    const [r, a] = [`${cle}Radius`, `${cle}Area`];
    const rayon = m.impose(null, r) ?? m.somme('BASE', null, r) * m.multiplicateurDe(null, r);
    const aire = m.impose(null, a) ?? Math.PI * rayon * rayon * m.multiplicateurDe(null, a);
    s[r] = Math.floor(Math.sqrt(aire / Math.PI));
  }
  const distance = Math.max(m.somme('BASE', null, 'Multiplier:enemyDistance'), 0);
  m.conditions.EnemyInPresence = s.PresenceRadius >= distance;
  m.conditions.Surrounded ||= Math.max(m.somme('BASE', null, 'SurroundedMinimum'), 1) === 1 && s.SurroundedRadius >= distance;
}

/** Charges : maximum, et nombre actuel (aucune, sauf effet ou réglage « UsePowerCharges »…). */
function charges({ joueur: { mods: m, stats: s } }) {
  const max = (n) => Math.max(m.somme('BASE', null, `${n}ChargesMax`), 0);
  s.PowerChargesMax = m.impose(null, 'PowerChargesMax') ?? max('Power');
  s.FrenzyChargesMax = m.impose(null, 'FrenzyChargesMax') ?? (m.drapeau(null, 'MaximumFrenzyChargesIsMaximumPowerCharges') ? s.PowerChargesMax : max('Frenzy'));
  s.EnduranceChargesMax = Math.max(m.impose(null, 'EnduranceChargesMax') ?? (m.drapeau(null, 'MaximumEnduranceChargesIsMaximumFrenzyCharges') ? s.FrenzyChargesMax : max('Endurance')), 0);
  let total = 0;
  for (const n of ['Power', 'Frenzy', 'Endurance']) {
    const plafond = s[`${n}ChargesMax`];
    const min = m.drapeau(null, `Minimum${n}ChargesIsMaximum${n}Charges`) ? plafond : Math.max(m.somme('BASE', null, `${n}ChargesMin`), 0);
    let ici = m.condition(`Use${n}Charges`) ? m.impose(null, `${n}Charges`) ?? plafond : 0;
    ici = Math.max(ici, Math.min(plafond, min));
    if (m.drapeau(null, `HaveMaximum${n}Charges`)) ici = plafond;
    s[`${n}Charges`] = ici;
    s[`${n}ChargesMin`] = min;
    m.multiplicateurs[`${n}Charge`] = ici;
    m.multiplicateurs[`Removable${n}Charge`] = Math.max(ici - min, 0);
    total += ici;
  }
  s.TotalCharges = total;
  m.multiplicateurs.PowerChargeMax = s.PowerChargesMax;
  m.multiplicateurs.TotalCharges = total;
}

/** Aveuglement, du personnage ou de l'ennemi : moins de Précision et d'Évasion. */
function aveuglement({ mods: m }) {
  if (!m.drapeau(null, 'Blind') || m.drapeau(null, 'BlindImmune', 'IgnoreBlindHitChance') || m.condition('CannotBeBlinded')) return;
  const e = Math.min((m.impose(null, 'BlindEffect') ?? Infinity) / 100, 1 + m.somme('INC', null, 'BlindEffect', 'BuffEffectOnSelf') / 100);
  for (const n of ['Accuracy', 'Evasion']) m.nouveau(n, 'MORE', Math.floor((m.drapeau(null, 'BlindEffectReversed') ? 20 : -20) * e), 'Effet:Blind');
}

/** Héritages de mage (ceinture unique) : ce que donne chacun, d'après sa définition dans le jeu. */
const HERITAGES = {
  Amethyst: [['ChaosResist', 'BASE', 45]],
  Basalt: [['Armour', 'INC', 150]],
  Bismuth: [['ElementalResist', 'BASE', 45]],
  Diamond: [['CritChance', 'INC', 75]],
  Gold: [['LootRarity', 'INC', 45]],
  Granite: [['Armour', 'BASE', 2000]],
  Jade: [['Evasion', 'BASE', 2000]],
  Quicksilver: [['MovementSpeed', 'INC', 30]],
  Ruby: [['FireResist', 'BASE', 60], ['FireResistMax', 'BASE', 5]],
  Sapphire: [['ColdResist', 'BASE', 60], ['ColdResistMax', 'BASE', 5]],
  Silver: [['Speed', 'INC', 30], ['WarcrySpeed', 'INC', 30], ['TotemPlacementSpeed', 'INC', 30]],
  Stibnite: [['Evasion', 'INC', 150]],
  Sulphur: [['Damage', 'INC', 60]],
  Topaz: [['LightningResist', 'BASE', 60], ['LightningResistMax', 'BASE', 5]],
};

/** Chaque Héritage ne compte qu'une fois ; ceux que l'on a en double renforcent tous les autres. */
function heritages({ joueur: { mods: m } }) {
  if (!m.drapeau(null, 'MagebloodEquipped')) return;
  const nombres = Object.keys(HERITAGES).map((h) => [h, m.somme('BASE', null, `LegacyOf${h}`)]).filter(([, n]) => n > 0);
  const doubles = nombres.reduce((s, [, n]) => s + n - 1, 0);
  const effet = 1 + (doubles * m.somme('INC', null, 'MagesLegacyEffect')) / 100;
  for (const [h] of nombres) for (const [nom, type, v] of HERITAGES[h]) m.nouveau(nom, type, Math.floor(effet * v + 1e-9), `Effet:LegacyOf${h}`);
}

/** Auras tirées d'un objet ou d'un passif (« Vous et les Alliés dans votre Présence… ») : leur part pour le personnage. */
function aurasEnPlus({ joueur: { mods: m } }) {
  const mult = m.multiplicateurDe(null, 'BuffEffectOnSelf', 'AuraEffectOnSelf');
  for (const { valeur, mod } of m.detail('LIST', null, 'ExtraAura')) {
    if (valeur.onlyAllies) continue;
    m.ajouter({ ...mettreAEchelle(valeur.mod, mult), source: valeur.mod.source || mod.source });
    if (!valeur.notBuff) m.multiplicateurs.BuffOnSelf = (m.multiplicateurs.BuffOnSelf || 0) + 1;
  }
}

/**
 * « La Malédiction Désespoir vous affecte » (Héritage du couard) : la seule que le jeu donne au personnage par un objet, avec les
 * valeurs d'une Malédiction de monstre (defaultCurseStats de Path of Building).
 */
const MALEDICTIONS_SUR_SOI = { DespairPlayer: { nom: 'Despair', effets: [['ChaosResist', -30]] } };
function maledictionsSurSoi({ joueur: { mods: m } }) {
  for (const { valeur, mod } of m.detail('LIST', null, 'ExtraCurse')) {
    const c = valeur.applyToPlayer && MALEDICTIONS_SUR_SOI[valeur.skillId];
    if (!c || m.somme('BASE', null, 'AvoidCurse') >= 100) continue;
    m.conditions.Cursed = m.conditions[`AffectedBy${c.nom}`] = true;
    m.multiplicateurs.CurseOnSelf = (m.multiplicateurs.CurseOnSelf || 0) + 1;
    const mult = Math.max(0, m.multiplicateurDe({ skillName: c.nom }, 'CurseEffectOnSelf'));
    for (const [n, v] of c.effets) m.ajouter({ ...mettreAEchelle(creerMod(n, 'BASE', v, mod.source), mult), source: mod.source });
  }
}

/** Flétrissure et Incisions posées sur l'ennemi : ce que chaque cumul lui fait. */
function fletrissureEtIncision({ mods: m }, { mods: E }) {
  const effet = m.maximum(null, 'WitherEffectStack');
  if (effet) {
    m.nouveau('Condition:CanWither', 'FLAG', true, 'Config');
    E.nouveau('DamageTakenOverTime', 'INC', effet, 'Effet:Withered', { type: 'Multiplier', var: 'WitheredStack', limit: 10 });
    for (const t of ['Chaos', 'Fire']) if (m.drapeau(null, `WitheredAdds${t}HitDamageTaken`)) E.nouveau(`${t}DamageTaken`, 'INC', effet, 'Effet:Withered', ModFlag.Hit, { type: 'Multiplier', var: 'WitheredStack', limit: E.impose(null, 'WitheredStacksFromYou') ?? 10 });
  }
  if (m.drapeau(null, 'Condition:CanInflictIncision')) E.nouveau('SelfBleedChance', 'BASE', 10 * (1 + m.somme('INC', null, 'IncisionEffect') / 100), 'Effet:Incision', { type: 'Multiplier', var: 'IncisionStack', limit: 10 });
}

/** Effets nommés (Déferlement, Rage, Aveuglement…) actifs sur le personnage, et Aveuglement de l'ennemi. */
function effets({ joueur, ennemi }) {
  const { mods: m, stats: s } = joueur;
  if (m.drapeau(null, 'Onslaught')) {
    const e = Math.floor(10 * (1 + m.somme('INC', null, 'OnslaughtEffect', 'BuffEffectOnSelf') / 100));
    m.nouveau('Speed', 'INC', 2 * e, 'Effet:Onslaught', 0x1);
    m.nouveau('Speed', 'INC', 2 * e, 'Effet:Onslaught', 0x10);
    m.nouveau('WarcrySpeed', 'INC', 2 * e, 'Effet:Onslaught');
    m.nouveau('MovementSpeed', 'INC', e, 'Effet:Onslaught');
  }
  aveuglement(joueur);
  if (!joueur.parent) aveuglement(ennemi); // une seule fois, pas pour chaque Créature
  heritages({ joueur });
  if (m.drapeau(null, 'ManaRegenAppliesToRageRegen')) for (const { valeur, mod } of m.detail('INC', null, 'ManaRegen')) m.ajouter({ ...mod, g: undefined, n: 'RageRegen', v: valeur });
  if (m.drapeau(null, 'Condition:CanGainRage') || m.somme('BASE', null, 'RageRegen') > 0) {
    s.MaximumRage = m.somme('BASE', null, 'MaximumRage') * m.multiplicateurDe(null, 'MaximumRage');
    const min = Math.min(m.somme('BASE', null, 'MinimumRage'), s.MaximumRage);
    s.Rage = Math.max(Math.min(m.somme('BASE', null, 'Multiplier:RageStack'), s.MaximumRage), min, 0);
    s.RageEffect = m.impose(null, 'RageEffect') ?? Math.floor(s.Rage * m.multiplicateurDe(null, 'RageEffect'));
    m.nouveau('Multiplier:Rage', 'BASE', s.Rage, 'Base');
    m.nouveau('Multiplier:RageEffect', 'BASE', s.RageEffect, 'Base');
    if (s.RageEffect) m.nouveau('Damage', 'MORE', s.RageEffect, 'Effet:Rage', ModFlag.Attack);
    if (s.Rage === s.MaximumRage) m.conditions.HaveMaximumRage = true;
  }
  const bienfait = (...noms) => 1 + m.somme('INC', null, 'BuffEffectOnSelf', ...noms) / 100;
  if (m.drapeau(null, 'Gigantic')) for (const n of ['Life', 'Damage']) m.nouveau(n, 'MORE', 20, 'Effet:Gigantic');
  if (m.drapeau(null, 'UnholyMight')) {
    m.nouveau('Multiplier:UnholyMightMagnitude', 'BASE', 100, 'Effet:UnholyMight');
    m.nouveau('DamageGainAsChaos', 'BASE', 0.3 * bienfait(), 'Effet:UnholyMight', { type: 'Multiplier', var: 'UnholyMightMagnitude' });
  }
  if (m.drapeau(null, 'Mysticism')) {
    m.nouveau('Damage', 'MORE', Math.floor(15 * bienfait('MysticismEffect')), 'Effet:Mysticism', ModFlag.Spell);
    m.nouveau('SpellCostESInsteadOfMana', 'FLAG', true, 'Effet:Mysticism');
  }
  if (!joueur.parent) fletrissureEtIncision(joueur, ennemi);
  // Vol qui continue une fois la réserve pleine : le personnage est toujours en train de voler
  if (m.drapeau(null, 'CanLeechLifeOnFullLife') && !m.drapeau(null, 'GhostReaver')) m.conditions.Leeching = m.conditions.LeechingLife = true;
  if (m.drapeau(null, 'CanLeechEnergyShieldOnFullEnergyShield')) m.conditions.Leeching = m.conditions.LeechingEnergyShield = true;
  if (m.condition('OnConsecratedGround')) m.nouveau('LifeRegenPercent', 'BASE', 5 * (1 + m.somme('INC', null, 'ConsecratedGroundEffect') / 100), 'Effet:ConsecratedGround');
}

/** Ce que l'Électrocution, la Frigorification et l'Armure Brisée de l'ennemi changent aux dégâts qu'il subit. */
function etatsEnnemi(env) {
  const { joueur: { mods: J }, ennemi: { mods: E } } = env;
  const apt = env.principale && !env.principale.impossible ? env.principale : null;
  const [m, cfg] = apt ? [apt.mods, apt.cfg] : [J, null];
  for (const [nom, etat, max] of [['Chill', 'Chilled', 50], ['Shock', 'Shocked', 100]]) {
    const noms = [`${nom}Base`, `${nom}Override`, `${nom}Minimum`];
    const sources = J.detail('BASE', null, ...noms);
    if (!sources.length || !E.condition(etat)) continue;
    let [force, minimum] = [0, 0];
    for (const { valeur, mod } of sources) {
      const fixe = mod.n === `${nom}Override`;
      const v = fixe ? valeur : valeur * m.multiplicateurDe(cfg, `Enemy${nom}Magnitude`, 'AilmentMagnitude') * E.multiplicateurDe(null, `Self${nom}Magnitude`, 'AilmentMagnitude');
      if (mod.n === `${nom}Minimum`) minimum += v;
      force = Math.max(force, v, minimum);
    }
    const plafond = J.impose(null, `${nom}Max`) ?? Math.max(max, ...(env.aptitudes || []).filter((a) => a.mods).map((a) => max + a.mods.somme('BASE', null, `${nom}Max`)));
    force = Math.floor(Math.min(Math.max(force, E.somme('BASE', null, `${nom}Val`)), plafond));
    if (nom === 'Shock' || J.drapeau(null, 'ChillEffectIncDamageTaken')) E.nouveau('DamageTaken', 'INC', force, `Effet:${nom}`);
    E.nouveau(`Multiplier:${nom}Effect`, 'BASE', force, `Effet:${nom}`);
  }
  if (E.condition('ArmourFullyBroken')) {
    const v = 25 * (1 + J.somme('INC', null, 'FullyBrokenArmourEffect') / 100);
    const types = J.drapeau(null, 'FullyBrokenArmourIncreasesAllDamageFromHits') ? [''] : ['Physical', ...['Cold', 'Fire', 'Lightning'].filter((t) => J.drapeau(null, `ArmourBreak${t}DamageTaken`))];
    for (const t of types) E.nouveau(`${t}DamageTaken`, 'INC', v, 'Effet:ArmourBreak', 0x4);
  }
}

/** Vie, Mana et Esprit maximum. */
function reserves({ joueur: { mods: m, stats: s } }) {
  s.ChaosInoculation = m.drapeau(null, 'ChaosInoculation');
  for (const r of ['Life', 'Mana', 'Spirit']) {
    const base = m.somme('BASE', null, r);
    const conv = Math.min(m.somme('BASE', null, `${r}ConvertToEnergyShield`, `${r}ConvertToArmour`, `${r}ConvertToEvasion`), 100);
    const gagne = m.somme('BASE', null, `Extra${r}`);
    const ajout = m.somme('BASE', null, `${r}Total`);
    const v = arrondir((base * (1 - conv / 100) + gagne) * m.multiplicateurDe(null, r) + ajout);
    // Inoculation du Chaos passe après : certains effets se servent de la Vie d'avant
    s[r] = (r === 'Life' && s.ChaosInoculation ? null : m.impose(null, r)) ?? Math.max(v, r === 'Spirit' ? 0 : 1);
  }
  s.LifeBeforeChaosInoculation = s.Life;
  if (s.ChaosInoculation) {
    s.Life = 1;
    m.conditions.FullLife = true;
  }
  s.LowestOfMaximumLifeAndMaximumMana = Math.min(s.Life, s.Mana);
}

/**
 * Part réservée de chaque réserve, par les aptitudes persistantes (env.reservations, si elles ont été créées) et certains
 * effets.
 */
function reservations(env) {
  const { joueur: { mods: m, stats: s }, constantes } = env;
  if (env.aptitudes) env.reservations = reservationsAptitudes(env);
  const liste = env.reservations || [];
  for (const r of ['Life', 'Mana', 'Spirit']) {
    const max = s[r];
    let fixe = 0;
    let pct = r === 'Life' ? m.somme('BASE', null, 'ExtraLifeReserved') : 0;
    for (const x of liste) if (x.reserve === r) {
      fixe += x.fixe || 0;
      pct += x.pourcent || 0;
    }
    const pris = fixe + Math.ceil((max * pct) / 100);
    s[`${r}Reserved`] = Math.min(pris, max);
    s[`${r}Unreserved`] = max - pris;
    if (max > 0) {
      const seuil = m.somme('BASE', null, `Low${r}Percentage`) || constantes.misc.LowPoolThreshold;
      // la seule Vie d'Inoculation du Chaos ne peut pas mettre en Vie basse
      if (!(r === 'Life' && s.ChaosInoculation && max === 1) && (max - pris) / max <= seuil) m.conditions[`Low${r}`] = true;
    }
  }
}

/** « Les modificateurs de Résistance au Feu donnent aussi… » : recopie les parts qui ne viennent pas des valeurs de départ. */
function convertirResistances(m) {
  for (const [suffixe, stat] of [['MaxResConvertTo', 'ResistMax'], ['ResConvertTo', 'Resist']]) {
    for (const de of RESISTANCES) {
      for (const vers of RESISTANCES) {
        const taux = m.somme('BASE', null, `${de}${suffixe}${vers}`) / 100;
        if (!taux) continue;
        const total = m.detail('BASE', null, `${de}${stat}`).reduce((t, d) => t + (d.mod.source === 'Base' ? 0 : d.valeur), 0);
        if (total) m.nouveau(`${vers}${stat}`, 'BASE', total * taux, `Conversion:${de}`);
        if (stat === 'Resist') for (const type of ['INC', 'MORE']) for (const d of m.detail(type, null, `${de}Resist`)) m.nouveau(`${vers}Resist`, type, d.valeur * taux, d.mod.source);
      }
    }
  }
}

function resistances({ joueur: { mods: m, stats: s }, constantes: { misc } }) {
  convertirResistances(m);
  const bonusBlocage = m.drapeau(null, 'MaxBlockChanceModsApplyMaxResist') && m.impose(null, 'BlockChanceMax') === undefined ? m.somme('BASE', null, 'BlockChanceMax') : 0;
  const maximum = (e, bonus) => m.impose(null, `${e}ResistMax`) ?? Math.min(misc.MaxResistCap, m.somme('BASE', null, `${e}ResistMax`, ...elementaire(e, 'ElementalResistMax')) + bonus);
  if (m.drapeau(null, 'ElementalResistMaxIsHighestResistMax')) {
    const haut = Math.max(0, ...ELEMENTS.map((e) => maximum(e, 0)));
    for (const e of ELEMENTS) m.nouveau(`${e}ResistMax`, 'OVERRIDE', haut, 'Conversion:ResistMax');
  }
  for (const e of RESISTANCES) {
    const noms = [`${e}Resist`, ...elementaire(e, 'ElementalResist')];
    const total = Math.trunc(m.impose(null, `${e}Resist`) ?? m.somme('BASE', null, ...noms) * Math.max(m.multiplicateurDe(null, ...noms), 0));
    s[`${e}ResistTotal`] = total;
    const max = Math.trunc(maximum(e, bonusBlocage));
    const finale = Math.max(Math.min(total, max), misc.ResistFloor);
    s[`${e}ResistMax`] = max;
    s[`${e}Resist`] = finale;
    s[`${e}ResistOverCap`] = Math.max(0, total - max);
    s[`${e}ResistOver75`] = Math.max(0, finale - 75);
    s[`Missing${e}Resist`] = Math.max(0, max - finale);
  }
}

function blocage({ joueur: { mods: m, stats: s, objets }, ennemi, constantes: { misc } }) {
  const impose = m.impose(null, 'BlockChanceMax');
  const base = m.somme('BASE', null, 'BaseBlockChanceMax');
  // « les modificateurs du Blocage maximum valent pour les Résistances maximales à la place »
  if (m.drapeau(null, 'MaxBlockChanceModsApplyMaxResist')) s.BlockChanceMax = impose ?? base;
  else s.BlockChanceMax = Math.min(impose ?? base + m.somme('BASE', null, 'BlockChanceMax'), misc.BlockChanceCap);
  s.ShieldBlockChance = objets['Weapon 2']?.blocage || 0;
  const bouclier = m.impose(null, 'ReplaceShieldBlock') ?? s.ShieldBlockChance;
  const mult = m.multiplicateurDe(null, 'BlockChance');
  if (m.drapeau(null, 'MaxBlockIfNotBlockedRecently')) {
    s.BlockChance = s.BlockChanceMax;
    s.BlockChanceOverCap = 0;
  } else {
    const total = arrondir((bouclier + m.somme('BASE', null, 'BlockChance')) * mult);
    s.BlockChance = Math.min(total, s.BlockChanceMax);
    s.BlockChanceOverCap = Math.max(0, total - s.BlockChanceMax);
  }
  s.ProjectileBlockChance = Math.min(s.BlockChance + m.somme('BASE', null, 'ProjectileBlockChance') * mult, s.BlockChanceMax);

  const maxSorts = m.drapeau(null, 'SpellBlockChanceMaxIsBlockChanceMax') ? s.BlockChanceMax
    : Math.min(impose ?? m.somme('BASE', null, 'BaseSpellBlockChanceMax', 'SpellBlockChanceMax', 'BlockChanceMax'), misc.BlockChanceCap);
  s.SpellBlockChanceMax = maxSorts;
  if (m.drapeau(null, 'MaxSpellBlockIfNotBlockedRecently')) s.SpellBlockChance = maxSorts;
  else if (m.drapeau(null, 'SpellBlockChanceIsBlockChance')) s.SpellBlockChance = s.BlockChance;
  else s.SpellBlockChance = Math.min(arrondir(s.BlockChance + m.somme('BASE', null, 'SpellBlockChance') * mult), maxSorts);

  // Sorts lancés sous forme de Projectiles : la meilleure des deux chances
  s.SpellProjectileBlockChance = Math.max(Math.min(s.SpellBlockChance + m.somme('BASE', null, 'ProjectileSpellBlockChance') * m.multiplicateurDe(null, 'SpellBlockChance'), maxSorts), s.ProjectileBlockChance, 0);

  if (m.drapeau(null, 'CannotBlockAttacks') || ennemi.mods.drapeau(null, 'CannotBeBlocked')) s.BlockChance = s.ProjectileBlockChance = 0;
  if (m.drapeau(null, 'CannotBlockSpells') || ennemi.mods.drapeau(null, 'CannotBeBlocked')) s.SpellBlockChance = s.SpellProjectileBlockChance = 0;
  // « votre chance de Blocage est chanceuse » : deux essais, le meilleur compte
  for (const n of ['BlockChance', 'ProjectileBlockChance', 'SpellBlockChance', 'SpellProjectileBlockChance']) {
    let p = Math.max(s[n] - ennemi.mods.somme('BASE', null, 'reduceEnemyBlock'), 0);
    const [chance, malchance] = [m.drapeau(null, `${n}IsLucky`), m.drapeau(null, `${n}IsUnlucky`)];
    if (chance && !malchance) p = (1 - (1 - p / 100) ** 2) * 100;
    else if (malchance && !chance) p = (p / 100) * p;
    s[`Effective${n}`] = p;
  }
}

/** Effets qui recopient des augmentations d'une stat vers une autre, avant de calculer les défenses. */
function transferts({ joueur: { mods: m, stats: s } }) {
  const recopier = (drapeau, noms, vers, f = (v) => v) => {
    if (m.drapeau(null, drapeau)) for (const { valeur, mod } of m.detail('INC', null, ...noms)) m.ajouter({ ...mod, g: undefined, n: vers, v: f(valeur) });
  };
  const pct = (m.maximum(null, 'ImprovedArmourAppliesToEnergyShieldRecharge') || 100) / 100;
  recopier('ArmourAppliesToEnergyShieldRecharge', ['Armour', 'ArmourAndEvasion', 'Defences'], 'EnergyShieldRecharge', (v) => Math.floor(v * pct));
  recopier('MovementSpeedAppliesToEnergyShieldRecharge', ['MovementSpeed'], 'EnergyShieldRecharge');
  recopier('ManaRegenAppliesToEnergyShieldRecharge', ['ManaRegen'], 'EnergyShieldRecharge');
  recopier('LifeRegenAppliesToManaRegen', ['LifeRegen'], 'ManaRegen');
  // « L'Armure est augmentée de la Résistance au Feu non plafonnée » (Uncapped = total, Overcapped = ce qui dépasse)
  for (const [n, defense, res] of [['EnergyShieldIncreasedBy', 'EnergyShield', 'Cold'], ['ArmourIncreasedBy', 'Armour', 'Fire'], ['EvasionRatingIncreasedBy', 'Evasion', 'Cold'], ['EvasionRatingIncreasedBy', 'Evasion', 'Lightning'], ['AilmentThresholdIncreasedBy', 'AilmentThreshold', 'Chaos']]) {
    for (const [mot, stat] of [['Uncapped', 'ResistTotal'], ['Overcapped', 'ResistOverCap']]) {
      const trouve = m.detail('FLAG', null, `${n}${mot}${res}Res`)[0];
      if (trouve) m.nouveau(defense, 'INC', s[`${res}${stat}`], trouve.mod.source);
    }
  }
}

/** Armure, Évasion, Bouclier d'énergie et Garde runique : pièces d'équipement, conversions et gains compris. */
function defenses({ joueur: { mods: m, stats: s, objets } }) {
  const R = [
    { nom: 'Armour', cle: 'armure', mods: ['Armour', 'ArmourAndEvasion', 'Defences'], defense: true },
    { nom: 'Evasion', cle: 'evasion', mods: ['Evasion', 'ArmourAndEvasion', 'Defences'], defense: true },
    { nom: 'EnergyShield', cle: 'bouclierEnergie', mods: ['EnergyShield', 'Defences'], defense: true },
    { nom: 'Life', mods: ['Life'] },
    { nom: 'Mana', mods: ['Mana'] },
    { nom: 'Ward', cle: 'sauvegarde', mods: ['Ward', 'Defences'], defense: true },
  ];
  for (const r of R) {
    r.pieces = Object.fromEntries(PIECES.map((p) => [p, (r.cle && objets[p]?.defenses?.[r.cle]) || 0]));
    r.recu = 0;
    r.ajout = m.somme('BASE', null, `${r.nom}Total`);
    r.taux = Object.fromEntries(R.map((v) => [v.nom, m.drapeau(null, `${r.nom}CannotBeConverted`) ? 0 : Math.min(m.somme('BASE', null, `${r.nom}ConvertTo${v.nom}`), 100)]));
    r.converti = Object.values(r.taux).reduce((a, b) => a + b, 0);
    if (r.converti > 100) {
      for (const k in r.taux) r.taux[k] *= 100 / r.converti;
      r.converti = 100;
    }
  }
  // dans l'ordre : ce qu'une défense reçoit d'une autre peut être converti à son tour
  for (const de of R) {
    const base = m.impose(null, ...de.mods) ?? m.somme('BASE', null, ...de.mods) + de.recu;
    const pieces = { ...de.pieces };
    for (const vers of R) {
      if (vers === de) continue;
      const taux = de.taux[vers.nom] + m.somme('BASE', null, `${de.nom}GainAs${vers.nom}`);
      if (taux <= 0) continue;
      const part = (x) => (de.defense ? (x * taux) / 100 : arrondir((x * taux) / 100));
      if (de.defense) for (const p of PIECES) {
        if (vers.defense) vers.pieces[p] += part(pieces[p]);
        else vers.recu += part(pieces[p]);
      }
      vers.recu += part(base);
      vers.ajout += part(de.ajout);
    }
    if (de.defense) {
      const reste = (100 - de.converti) / 100;
      for (const p of PIECES) de.pieces[p] = pieces[p] * reste;
      de.recu = base * reste;
      de.ajout *= reste;
    }
  }
  for (const r of R) {
    if (!r.defense) {
      if (r.recu) m.nouveau(`Extra${r.nom}`, 'BASE', r.recu, 'Conversion');
      if (r.ajout) m.nouveau(`${r.nom}Total`, 'BASE', r.ajout - m.somme('BASE', null, `${r.nom}Total`), 'Conversion');
      continue;
    }
    let total = r.ajout;
    for (const p of PIECES) if (r.pieces[p]) total += r.pieces[p] * m.multiplicateurDe({ slotName: p }, ...r.mods);
    total += r.recu * m.multiplicateurDe(null, ...r.mods);
    s[r.nom] = Math.max(arrondir(total), 0);
  }
  s.EnergyShield = m.impose(null, 'EnergyShield') ?? s.EnergyShield;
  s.MaximumEnergyShield = s.EnergyShield;
  if (m.drapeau(null, 'CannotHaveES')) s.EnergyShield = 0;
  s.ArmourDefense = (m.maximum(null, 'ArmourDefense') || 0) / 100;
  s.LowestOfArmourAndEvasion = Math.min(s.Armour, s.Evasion);
  const plafonds = [m.drapeau(null, 'ArmourESRecoveryCap') && s.Armour, m.drapeau(null, 'EvasionESRecoveryCap') && s.Evasion].filter((x) => x !== false);
  s.EnergyShieldRecoveryCap = Math.min(s.EnergyShield, ...plafonds);
}

/** Chances d'Évasion et de Déviation contre un monstre du niveau choisi. */
function evasionDeviation({ joueur: { mods: m, stats: s }, ennemi, constantes: { misc } }) {
  const E = ennemi.mods;
  let precision = arrondir(E.somme('BASE', null, 'Accuracy') * E.multiplicateurDe(null, 'Accuracy'));
  if (m.drapeau(null, 'EnemyAccuracyDistancePenalty')) {
    const d = borner(m.somme('BASE', null, 'Multiplier:enemyDistance'), 20, 120);
    precision = Math.floor(precision * (1 - ((d - 20) / 100) * 0.9));
  }
  s.EnemyAccuracy = precision;
  const GENRES = { Melee: [], Projectile: [], Spell: [], SpellProjectile: ['ProjectileEvadeChance'] };
  const jamais = m.drapeau(null, 'CannotEvade') || E.drapeau(null, 'CannotBeEvaded');
  const toujours = m.drapeau(null, 'AlwaysEvade');
  const max = m.maximum(null, 'EvadeChanceMax') ?? misc.EvadeChanceCap;
  const bonus = m.somme('BASE', null, 'EvadeChance');
  const toucher = E.multiplicateurDe(null, 'HitChance');
  const brute = (evasion) => 100 - (chanceToucherMonstre(evasion, precision) - bonus) * toucher;
  for (const [g, autres] of Object.entries(GENRES)) {
    s[`${g}Evasion`] = Math.max(arrondir(s.Evasion * m.multiplicateurDe(null, `${g}Evasion`)), 0);
    s[`${g}EvadeChance`] = jamais ? 0 : toujours ? 100 : borner(brute(s[`${g}Evasion`]) * m.multiplicateurDe(null, 'EvadeChance', ...autres, `${g}EvadeChance`), 0, max);
  }
  const semblables = ['Projectile', 'Spell', 'SpellProjectile'].some((g) => s[`${g}EvadeChance`] === s.MeleeEvadeChance);
  s.EvadeChance = jamais ? 0 : toujours ? 100 : Math.min(semblables ? s.MeleeEvadeChance : brute(s.Evasion), max);
  if (!jamais && !toujours && m.drapeau(null, 'UnluckyEvade')) for (const n of ['', ...Object.keys(GENRES)]) s[`${n}EvadeChance`] *= s[`${n}EvadeChance`] / 100;

  s.DeflectionRating = m.somme('BASE', null, 'DeflectionRating')
    + ((s.Evasion * m.somme('BASE', null, 'EvasionGainAsDeflection')) / 100 + (s.Armour * m.somme('BASE', null, 'ArmourGainAsDeflection')) / 100) * m.multiplicateurDe(null, 'DeflectionRating');
  s.DeflectChance = chanceDeviation(s.DeflectionRating, precision, misc.DeflectionChanceCap);
  if (m.drapeau(null, 'DeflectIsLucky')) s.DeflectChance = (1 - (1 - s.DeflectChance / 100) ** 2) * 100;
  s.DeflectEffect = borner(misc.DeflectEffect + m.somme('BASE', null, 'DeflectEffect'), 0, 100);
}

/** Régénération par seconde. L'ordre compte : la Régénération d'une réserve peut en nourrir une autre plus loin. */
function regeneration({ joueur: { mods: m, stats: s } }) {
  if (m.condition('AffectedByArcaneSurge') || m.condition('ArcaneSurge')) {
    m.conditions.AffectedByArcaneSurge = true;
    const e = 1 + m.somme('INC', null, 'ArcaneSurgeEffect', 'BuffEffectOnSelf') / 100;
    m.nouveau(m.drapeau(null, 'ArcaneSurgeLifeRegen') ? 'LifeRegen' : 'ManaRegen', 'MORE', (m.maximum(null, 'ArcaneSurgeManaRegen') ?? 20) * e, 'Effet:ArcaneSurge');
    m.nouveau('Speed', 'INC', (m.maximum(null, 'ArcaneSurgeCastSpeed') ?? 15) * e, 'Effet:ArcaneSurge', 0x10);
  }
  s.LifeRecoveryRateMod = m.drapeau(null, 'CannotRecoverLifeOutsideLeech') ? 1 : m.multiplicateurDe(null, 'LifeRecoveryRate');
  s.ManaRecoveryRateMod = m.multiplicateurDe(null, 'ManaRecoveryRate');
  s.EnergyShieldRecoveryRateMod = m.multiplicateurDe(null, 'EnergyShieldRecoveryRate');
  const ORDRE = ['Mana', 'Life', 'EnergyShield', 'Rage', 'Ward'];
  ORDRE.forEach((r, i) => {
    const suivantes = ORDRE.slice(i + 1);
    const reserve = s[r] || 0;
    let inc = m.somme('INC', null, `${r}Regen`, `${r}RecoveryRate`);
    let parSeconde = 0;
    if (!m.drapeau(null, `No${r}Regen`, `CannotGain${r}`)) {
      if (inc) for (const x of suivantes) if (m.drapeau(null, `${r}RegenTo${x}Regen`)) {
        m.nouveau(`${x}Regen`, 'INC', inc, `Conversion:${r}`);
        inc = 0;
      }
      const base = m.somme('BASE', null, `${r}Regen`) + (reserve * m.somme('BASE', null, `${r}RegenPercent`)) / 100;
      const regen = base * (1 + inc / 100) * m.plus(null, `${r}Regen`, `${r}RecoveryRate`);
      if (regen) for (const x of suivantes) if (m.drapeau(null, `${r}RegenerationRecovers${x}`)) m.nouveau(`${x}Recovery`, 'BASE', regen, `Conversion:${r}`);
      parSeconde = arrondir(regen, 1);
    }
    s[`${r}Regen`] = parSeconde;
    const perte = m.somme('BASE', null, `${r}Degen`) + (reserve * m.somme('BASE', null, `${r}DegenPercent`)) / 100;
    s[`${r}Degen`] = perte > 0 ? perte * m.multiplicateurDe(null, `${r}Degen`) : 0;
    const recuperation = m.somme('BASE', null, `${r}Recovery`) * (s[`${r}RecoveryRateMod`] ?? 1);
    s[`${r}RegenRecovery`] = (m.drapeau(null, `UnaffectedBy${r}Regen`) ? 0 : parSeconde) - s[`${r}Degen`] + recuperation + m.somme('BASE', null, `Overflow${r}Recovery`);
    if (r === 'Life' && m.drapeau(null, 'ZealotsOath') && s.LifeRegenRecovery > 0) {
      m.nouveau('OverflowEnergyShieldRecovery', 'BASE', s.LifeRegenRecovery - recuperation, 'Conversion:Life');
      s.LifeRegenRecovery = 0;
    }
    if (s[`${r}RegenRecovery`] > 0) m.conditions[`CanGain${r}`] = true;
    s[`${r}RegenPercent`] = reserve > 0 ? arrondir((s[`${r}RegenRecovery`] / reserve) * 100, 1) : 0;
  });
}

/** Recharge du Bouclier d'énergie (ou de la Vie), et récupération d'une part des dégâts subis. */
function rechargeEtRecuperation({ joueur: { mods: m, stats: s }, constantes: { misc } }) {
  const surVie = m.drapeau(null, 'EnergyShieldRechargeAppliesToLife') && !m.drapeau(null, 'CannotRecoverLifeOutsideLeech');
  const surBouclier = !m.drapeau(null, 'NoEnergyShieldRecharge', 'CannotGainEnergyShield');
  s.EnergyShieldRecharge = 0;
  if (surVie || surBouclier) {
    const taux = misc.EnergyShieldRechargeBase * m.multiplicateurDe(null, 'EnergyShieldRecharge');
    if (surVie) s.LifeRecharge = arrondir(s.Life * taux * s.LifeRecoveryRateMod, 1);
    if (surBouclier) s.EnergyShieldRecharge = arrondir(s.EnergyShield * taux * s.EnergyShieldRecoveryRateMod, 1);
    const delai = m.impose(null, 'EnergyShieldRechargeBase') ?? misc.EnergyShieldRechargeDelay + m.somme('BASE', null, 'EnergyShieldRechargeFaster');
    s.EnergyShieldRechargeDelay = delai / (1 + m.somme('INC', null, 'EnergyShieldRechargeFaster') / 100);
  }
  for (const type of ['', ...TYPES_DEGATS]) {
    for (const r of ['Life', 'Mana', 'EnergyShield']) {
      const n = `${type}${r}Recoup`;
      const v = m.somme('BASE', null, n);
      s[n] = v * s[`${r}RecoveryRateMod`];
      const aussi = m.detail('FLAG', null, `Add${r}RecoupToEnergyShieldRecoup`)[0];
      if (aussi && v && r !== 'EnergyShield') m.nouveau(`${type}EnergyShieldRecoup`, 'BASE', v, aussi.mod.source);
    }
  }
}

/** Vitesse d'action d'un personnage ou d'un monstre (1 : normale). */
function vitesseAction(m, misc) {
  const ralenti = !m.drapeau(null, 'UnaffectedBySlows');
  const somme = (n) => m.detail('INC', null, n).reduce((t, d) => t + (ralenti || d.valeur > 0 ? d.valeur : 0), 0);
  const action = Math.max((m.maximum(null, 'MinimumActionSpeed') || 0) / 100, 1 + (Math.max(-misc.TemporalChainsEffectCap, somme('TemporalChainsActionSpeed')) + somme('ActionSpeed')) / 100);
  const reduction = m.maximum(null, 'MaximumActionSpeedReduction');
  return reduction ? Math.min((100 - reduction) / 100, action) : action;
}

/** Vitesse d'action et de déplacement, seuils d'Étourdissement et d'Altération. */
function divers({ joueur: { mods: m, stats: s }, constantes: { misc } }) {
  // Frigorifié (30 %) ou Gelé (70 %) : il agit plus lentement
  if (m.drapeau(null, 'Chill')) {
    const enPlus = m.drapeau(null, 'Condition:ChilledSelf') ? m.somme('INC', null, 'EnemyChillMagnitude') / 100 : 0;
    const force = Math.min(Math.max(Math.floor((m.impose(null, 'ChillVal') ?? 30) * (m.multiplicateurDe(null, 'SelfChillEffect') + enPlus)), 0), m.impose(null, 'ChillMax') ?? 50);
    m.nouveau('ActionSpeed', 'INC', m.drapeau(null, 'SelfChillEffectIsReversed') ? force : -force * m.multiplicateurDe(null, 'SlowEffectOnSelf'), 'Effet:Chill');
  }
  if (m.drapeau(null, 'Freeze')) m.nouveau('ActionSpeed', 'INC', -Math.max(Math.floor(70 * m.multiplicateurDe(null, 'SelfChillEffect')), 0), 'Effet:Freeze');
  const action = (s.ActionSpeedMod = vitesseAction(m, misc));
  s.MovementSpeedMod = m.impose(null, 'MovementSpeed') ?? arrondir((1 + m.somme('BASE', null, 'MovementSpeed')) * m.multiplicateurDe(null, 'MovementSpeed'), 3);
  if (m.drapeau(null, 'MovementSpeedCannotBeBelowBase')) s.MovementSpeedMod = Math.max(s.MovementSpeedMod, 1);
  s.EffectiveMovementSpeedMod = arrondir(s.MovementSpeedMod * action, 3);
  s.Accuracy = Math.max(0, Math.floor(m.somme('BASE', null, 'Accuracy') * m.multiplicateurDe(null, 'Accuracy')));

  // part du Bouclier d'énergie (ou de la Mana, avec Volonté indomptable) ajoutée aux Seuils, arrondie vers le bas
  const reserve = m.drapeau(null, 'IndomitableWill') ? s.Mana : s.EnergyShield;
  const part = (seuil) => Math.floor((reserve * m.somme('BASE', null, `${seuil}FromEnergyShield`)) / 100 + 1e-9);
  s.AilmentThreshold = (m.somme('BASE', null, 'AilmentThreshold') + part('AilmentThreshold')) * m.multiplicateurDe(null, 'AilmentThreshold');
  let base = s.Life;
  if (m.drapeau(null, 'StunThresholdBasedOnEnergyShieldInsteadOfLife')) base = (s.EnergyShield * m.somme('BASE', null, 'StunThresholdEnergyShieldPercent')) / 100;
  else if (m.drapeau(null, 'StunThresholdBasedOnManaInsteadOfLife')) base = (s.Mana * m.somme('BASE', null, 'StunThresholdManaPercent')) / 100;
  else if (s.ChaosInoculation) base = s.LifeBeforeChaosInoculation;
  s.StunThreshold = (base + part('StunThreshold') + m.somme('BASE', null, 'StunThreshold')) * m.multiplicateurDe(null, 'StunThreshold');
}

/** Force des coups de l'ennemi, par genre (part des dégâts d'un monstre de son niveau). */
const FORCE_ENNEMI = { ordinaire: 'normalEnemyDPSMult', boss: 'stdBossDPSMult', final: 'pinnacleBossDPSMult' };

/**
 * Coup moyen de l'ennemi, Touches critiques comprises : { base, total (tous types), subis (par type, une fois les « dégâts subis
 * comme dégâts de… » appliqués), parts[de][vers] en %, mult[type], penetration[type] }.
 */
export function coupsEnnemi({ joueur: { mods: m, stats: s }, ennemi, constantes: { misc, monstres, critiqueMonstre } }, genre = ennemi.genre || 'ordinaire') {
  const E = ennemi.mods;
  const eviter = 1 - Math.min(m.somme('BASE', null, 'AvoidAllDamageFromHitsChance'), misc.AvoidChanceCap) / 100;
  const projectiles = TYPES_DEGATS.some((t) => m.somme('BASE', null, `Avoid${t}DamageChance`) > 0) ? 0 : Math.min(m.somme('BASE', null, 'AvoidProjectilesChance'), misc.AvoidChanceCap);
  const nonTouche = (g) => 100 - (1 - s[`${g}EvadeChance`] / 100) * eviter * (g === 'SpellProjectile' ? 1 - projectiles / 100 : 1) * 100;
  const evite = (s.MeleeEvadeChance + s.ProjectileEvadeChance + nonTouche('Spell') + nonTouche('SpellProjectile')) / 4;
  let crit = borner(critiqueMonstre.chance * (1 + (m.somme('INC', null, 'EnemyCritChance') + E.somme('INC', null, 'CritChance')) / 100) * (1 - evite / 100), 0, 100);
  if (m.drapeau(null, 'EnemyUnluckyCrit')) crit = (crit / 100) * crit;
  const degatsCrit = Math.max((critiqueMonstre.degats + E.somme('BASE', null, 'CritMultiplier')) * E.multiplicateurDe({ flags: 0x4 }, 'CritMultiplier'), 0);
  const effetCrit = 1 + ((crit / 100) * degatsCrit * (1 - Math.min(m.somme('BASE', null, 'ReduceCritExtraDamage'), 100) / 100)) / 100;
  const base = arrondir(monstres.degats[ennemi.niveau - 1] * 1.5 * misc[FORCE_ENNEMI[genre]]);
  const bruts = Object.fromEntries(TYPES_DEGATS.map((t) => [t, t === 'Chaos' ? arrondir(base / 2.5) : base]));
  const mult = Object.fromEntries(TYPES_DEGATS.map((t) => [t, E.multiplicateurDe(null, 'Damage', `${t}Damage`, ...elementaire(t, 'ElementalDamage'))]));
  const inflige = Object.fromEntries(TYPES_DEGATS.map((t) => {
    // « Les Ennemis dans votre Présence Rajoutent x % des Dégâts sous forme de Dégâts de Chaos » : compté sur leurs dégâts physiques, comme PoB
    const gain = E.somme('BASE', null, `PhysicalDamageGainAs${t}`, `DamageGainAs${t}`);
    return [t, bruts[t] * mult[t] + (gain > 0 ? ((bruts.Physical * gain) / 100) * E.multiplicateurDe(null, 'Damage', `${t}Damage`, 'PhysicalDamage', ...elementaire(t, 'ElementalDamage')) : 0)];
  }));
  // « x % des dégâts physiques subis comme dégâts de Feu »
  const parts = {};
  const subis = Object.fromEntries(TYPES_DEGATS.map((t) => [t, 0]));
  for (const de of TYPES_DEGATS) {
    parts[de] = {};
    let autres = 0;
    for (const vers of TYPES_DEGATS) if (vers !== de) {
      const noms = [`${de}DamageTakenAs${vers}`, `${de}DamageFromHitsTakenAs${vers}`];
      if (ELEMENTS.includes(de)) noms.push(`ElementalDamageTakenAs${vers}`, `ElementalDamageFromHitsTakenAs${vers}`);
      autres += parts[de][vers] = m.somme('BASE', null, ...noms);
    }
    parts[de][de] = Math.max(100 - autres, 0);
    for (const vers of TYPES_DEGATS) subis[vers] += (inflige[de] * effetCrit * parts[de][vers]) / 100;
  }
  const penetration = genre === 'final' ? Object.fromEntries(ELEMENTS.map((t) => [t, misc.pinnacleBossPen])) : {};
  return { genre, base, total: Object.values(bruts).reduce((a, b) => a + b, 0), subis, parts, mult, penetration };
}

/**
 * Ce qui réduit ces coups, par type : { armure (qui s'applique), base (réduction fixe, dégâts sur la durée compris), fixe (contre
 * les Touches), max, reduction (en tout, Armure comprise) }.
 */
export function protections({ joueur: { mods: m, stats: s }, constantes: { misc } }, coups) {
  const maxGlobal = m.maximum(null, 'DamageReductionMax') ?? misc.DamageReductionCap;
  return Object.fromEntries(TYPES_DEGATS.map((t) => {
    const max = Math.min(m.maximum(null, `${t}DamageReductionMax`) ?? misc.DamageReductionCap, maxGlobal);
    const base = Math.min(Math.max(0, m.somme('BASE', null, `${t}DamageReduction`, ...elementaire(t, 'ElementalDamageReduction'))), max);
    const fixe = Math.min(base + m.somme('BASE', null, `${t}DamageReductionWhenHit`), max);
    const part = (d) => (m.drapeau(null, `${d}DoesNotApplyTo${t}DamageTaken`) ? 0 : m.somme('BASE', null, `${d}AppliesTo${t}DamageTaken`));
    const partElem = ELEMENTS.includes(t) && !m.drapeau(null, 'ArmourDoesNotApplyToElementalDamageTaken') ? m.somme('BASE', null, 'ArmourAppliesToElementalDamageTaken') : 0;
    const armure = ((s.Armour * (part('Armour') + partElem)) / 100) * (1 + s.ArmourDefense)
      + Math.max((s.Evasion * part('Evasion')) / 100, 0) + Math.max((s.EnergyShield * part('EnergyShield')) / 100, 0);
    const parArmure = armure > 0 ? Math.min(max, reductionArmure(armure, coups.subis[t], misc.ArmourRatio)) : 0;
    return [t, { armure, base, fixe, max, reduction: borner(parArmure + fixe, 0, max) }];
  }));
}

/**
 * Réduction des dégâts (Armure et autres) contre un coup de l'ennemi, par type de dégâts. L'Armure protège surtout des petits
 * coups : ce chiffre n'a de sens qu'avec le coup supposé (stats.EnemyHit).
 */
function reductions(env) {
  const { joueur: { mods: m, stats: s }, ennemi, constantes: { misc } } = env;
  m.nouveau('ArmourAppliesToPhysicalDamageTaken', 'BASE', 100, 'Base');
  const coups = coupsEnnemi(env);
  s.EnemyHit = coups.base;
  // temps entre deux coups de l'ennemi : 0,7 s, plus s'il est ralenti
  s.enemySkillTime = 0.7 / (1 + ennemi.mods.somme('INC', null, 'Speed') / 100) / vitesseAction(ennemi.mods, misc);
  for (const [t, p] of Object.entries(protections(env, coups))) {
    s[`${t}EffectiveAppliedArmour`] = p.armure;
    s[`${t}DamageReduction`] = p.reduction;
  }
}

/** Les stats d'une Créature (creatures.mjs) : env.joueur est la Créature, l'ennemi est déjà prêt. */
export function calculerActeur(env) {
  modificateursEnnemi(env);
  // l'Écuyer a son propre équipement, et ses Cris et ses Marques lui servent (ecuyer.mjs)
  if (env.joueur.ecuyer) pieces(env);
  conditionsPrincipale(env);
  attributs(env);
  charges(env);
  if (env.joueur.ecuyer) {
    appliquerEffets(env);
    charges(env);
  }
  effets(env);
  reserves(env);
  resistances(env);
  reserves(env);
  reservations(env);
  blocage(env);
  transferts(env);
  defenses(env);
  evasionDeviation(env);
  reserves(env);
  reservations(env);
  regeneration(env);
  rechargeEtRecuperation(env);
  divers(env);
  reductions(env);
  return env.joueur.stats;
}

/**
 * Calcule les stats d'un personnage préparé par rassembler() ; à n'appeler qu'une fois par préparation.
 * @returns joueur.stats
 */
export function calculer(env) {
  const { ennemi, constantes } = env;
  for (const [n, table] of [['Accuracy', 'precision'], ['Evasion', 'evasion'], ['Armour', 'armure']]) {
    const facteur = (ennemi.final && constantes.bossFinal?.[table]) || 100; // un Boss final est mieux protégé que les monstres de son niveau
    ennemi.mods.nouveau(n, 'BASE', arrondir((constantes.monstres[table][ennemi.niveau - 1] * facteur) / 100), 'Config');
  }
  modificateursEnnemi(env);
  pieces(env);
  conditionsPrincipale(env);
  attributs(env);
  presence(env);
  charges(env);
  appliquerEffets(env);
  if (env.aptitudes) {
    // une aptitude peut donner des Charges, de la Présence…
    presence(env);
    charges(env);
  }
  aurasEnPlus(env);
  maledictionsSurSoi(env);
  effets(env);
  modificateursEnnemi(env);
  etatsEnnemi(env);
  reserves(env);
  resistances(env);
  reserves(env);
  reservations(env);
  blocage(env);
  transferts(env);
  defenses(env);
  evasionDeviation(env);
  // les conversions vers la Vie ou la Mana sont connues : valeurs finales
  reserves(env);
  reservations(env);
  regeneration(env);
  rechargeEtRecuperation(env);
  divers(env);
  reductions(env);
  exposition(env);
  decomposition(env);
  return env.joueur.stats;
}
