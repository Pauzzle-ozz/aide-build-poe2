// Dégâts d'une aptitude (moteur de calcul, S18 et S20), étape par étape. Suit Modules/CalcOffence.lua de Path of
// Building, qui sert de référence : test/calcul-degats.test.mjs compare chaque résultat, écart < 1 %.
//
// Le résultat garde toutes les étapes, pas seulement le total : ce que donnent l'arme ou l'aptitude, les dégâts ajoutés,
// la conversion, les augmentations, les « davantage », les Touches critiques, ce que l'ennemi en retire, la vitesse et la
// chance de toucher — avec, à chaque fois, les modificateurs qui y contribuent et d'où ils viennent (mod.source).
//
// calculerDegats(env, aptitude) → {
//   aptitude: { id, nom, partie, niveau, qualite, soutiens }, impossible, stats (totaux, noms de PoB),
//   mains: [{ main: 'principale' | 'secondaire' | null, stats, etapes }], vitesse, multiplicateurs, duree, declenchement,
//   creature, nonComptes }
// À appeler une fois par préparation (rassembler, creerAptitudes, calculer) : le calcul ajoute des modificateurs à l'aptitude.
//
// Les altérations et les dégâts sur la durée sont dans alterations.mjs. Ce qui n'est pas compté est signalé dans nonComptes.
import { couts, coutsParSeconde } from './couts.mjs';
import { arrondir } from './mods.mjs';
import { KeywordFlag, ModFlag, et, ou, sans } from './drapeaux.mjs';
import { alterationsDeMain, reunirAlterations, surLaDuree, totaux } from './alterations.mjs';
import { AVANT_DEGATS, TOUCHES_REPETEES } from './aptitudes-propres.mjs';
import { calculerCreature, creatureAuChoix, creaturesDe } from './creatures.mjs';
import { declencher } from './declenchements.mjs';
import { INFO_TYPES } from './aptitudes.mjs';
import { ELEMENTS, TYPES, borner, elementaire, nomsDegats, provenance, resistanceEnnemi } from './ennemi.mjs';

export { TYPES };

export const NON_COMPTES = {
  creatures: 'Dégâts de ces Créatures : leurs valeurs ne sont pas encore connues',
  creatureAuChoix: 'Dégâts des Créatures : ils dépendent du monstre capturé, à choisir sur la page Gemmes',
  declenchement: "Aptitude déclenchée : l'outil ne sait pas à quelle fréquence, le chiffre est celui d'une utilisation",
  sansSource: "Aptitude déclenchée : rien dans ce build ne la déclenche pour l'instant",
  energie: "Les Aptitudes enchâssées demandent plus d'Énergie que la méta-gemme ne peut en garder",
  propre: "Règle propre à cette Aptitude, pas encore calculée",
};

// ------------------------------------------------------------------ formules du jeu

/** Chance de toucher d'une Attaque, en %. */
export function chanceToucher(evasion, precision, sansPlafond = false) {
  if (precision < 0) return 5;
  const p = arrondir(((precision * 1.25) / (precision + evasion * 0.3)) * 100);
  return Math.max(sansPlafond ? p : Math.min(p, 100), 5);
}
/** Réduction des dégâts physiques par l'Armure de l'ennemi, en % (négative si son Armure est brisée sous zéro). */
function reductionParArmure(armure, degats, rapport) {
  if (!armure && !degats) return 0;
  const r = (Math.abs(armure) / (Math.abs(armure) + degats * rapport)) * 100;
  return armure < 0 ? -r : r;
}
/** Résistance après pénétration : elle ne descend pas sous le minimum (0 en général). */
const apresPenetration = (resistance, minimum, penetration) => (resistance > minimum ? Math.max(resistance - penetration, minimum) : resistance);

/** Recharge en secondes, arrondie au battement du serveur comme dans le jeu : { valeur, exacte, arrondie }. */
function rechargeDetaillee(mods, cfg, donnees, misc) {
  const ajout = mods.somme('BASE', cfg, 'CooldownRecovery');
  const impose = mods.impose(cfg, 'CooldownRecovery');
  let r = impose ?? ((donnees.cooldown || 0) + ajout + (donnees.cooldown ? mods.somme('BASE', cfg, 'CooldownRecoveryFromTemporalis') : 0)) / Math.max(0, mods.multiplicateurDe(cfg, 'CooldownRecovery'));
  if (donnees.cooldown && mods.somme('BASE', cfg, 'CooldownRecoveryFromTemporalis')) r = Math.max(r, 0.1);
  // plusieurs utilisations en réserve : pas d'arrondi
  if (donnees.storedUses > 1 || mods.somme('BASE', cfg, 'AdditionalCooldownUses') > 0) return { valeur: r, exacte: r, arrondie: false };
  return { valeur: Math.ceil(r * misc.ServerTickRate) / misc.ServerTickRate, exacte: r, arrondie: true };
}
export const recharge = (...args) => rechargeDetaillee(...args).valeur;

// ------------------------------------------------------------------ modificateurs recopiés d'une stat à l'autre

/** Étiquettes d'un effet recopié à x % : son plafond commun suit. */
const etiquettes = (g, mult = 1, creature = false) => g?.map((t) => (creature && t.type === 'ActorCondition' && t.actor === 'parent' ? { type: 'Condition', var: t.var } : t.limitTotal ? { ...t, limit: t.limit * mult } : t));

/** « L'Augmentation de X s'applique aussi à Y » et autres effets propres à certains objets et passifs. */
function transferts(m, cfg, { env, apt, don }) {
  const { joueur } = env;
  const s = joueur.stats;
  const ajouter = (mod, sur) => m.ajouter({ ...mod, ...sur });
  const taux = (nom) => (m.maximum(cfg, nom) ?? 100) / 100;
  const recopier = (type, demande, de, vers, { mult = 1, flags, garder = () => true, f = (v) => v } = {}) => {
    for (const { mod } of m.detail(type, demande, de)) {
      if (!garder(mod)) continue;
      const drap = flags ? flags(mod.f || 0) : mod.f;
      ajouter(mod, { n: vers, v: f(mod.v * mult), f: drap || undefined, g: etiquettes(mod.g, mult) });
    }
  };
  const si = (nom, c = null) => m.drapeau(c, nom);
  if (si('TransfigurationOfBody')) m.nouveau('Damage', 'INC', Math.floor(m.somme('INC', null, 'Life') * 0.3), 'Transfiguration', ModFlag.Attack);
  if (si('TransfigurationOfMind')) m.nouveau('Damage', 'INC', Math.floor(m.somme('INC', null, 'Mana') * 0.3), 'Transfiguration');
  if (si('TransfigurationOfSoul')) m.nouveau('Damage', 'INC', Math.floor(m.somme('INC', null, 'EnergyShield') * 0.3), 'Transfiguration', ModFlag.Spell);

  // dégâts de l'arme donnés aux Sorts
  const armeAuxSorts = (parts) => {
    for (const [arme, mult] of parts) for (const t of TYPES) for (const b of ['Min', 'Max']) {
      const v = Math.floor((arme[t + b] || 0) * mult);
      if (v) m.nouveau(t + b, 'BASE', v, arme.source || 'Item:Weapon 1', ModFlag.Spell);
    }
  };
  const martiale = !!joueur.objets['Weapon 1']?.arme;
  const [a1, a2] = [joueur.armes[1], joueur.armes[2]];
  if (si('Battlemage') && martiale) armeAuxSorts([[a1, taux('MainHandWeaponDamageAppliesToSpells')]]);
  const lame = m.maximum(cfg, 'OneHandWeaponDamageAppliesToSpells');
  const [i1, i2] = [INFO_TYPES[a1.type], INFO_TYPES[a2.type]];
  if (lame && martiale && i1[2] && i1[1]) {
    const mult = (lame / 100) * (i2 ? 0.6 : 1);
    armeAuxSorts([[a1, mult], ...(i2 ? [[a2, mult]] : [])]);
  }
  // Gemling Legionnaire, « par Gemme de soutien Reliée » : toutes celles de la gemme, même si elles n'agissent pas sur cette partie
  const couleur = (c) => new Set((apt.soutiensListe || apt.soutiens).filter((x) => x.effet.couleur === c).map((x) => x.instance)).size;
  for (const [drapeau, c, noms] of [['SkillDamageIncreasedPerRedSupport', 1, ['Damage']], ['SkillSpeedIncreasedPerGreenSupport', 2, ['Speed', 'WarcrySpeed', 'TotemPlacementSpeed']], ['SkillCritChanceIncreasedPerBlueSupport', 3, ['CritChance']]]) {
    if (!si(drapeau)) continue;
    const { mod } = m.detail('FLAG', null, drapeau)[0];
    for (const n of noms) m.nouveau(n, 'INC', couleur(c) * Number(mod.v), mod.source);
  }
  // Créatures → personnage
  if (si('MinionDamageAppliesToPlayer') || si('MinionDamageAppliesToPlayer', cfg)) {
    const mult = taux('ImprovedMinionDamageAppliesToPlayer');
    for (const { mod } of m.liste(cfg, 'MinionModifier')) if (mod.n === 'Damage' && mod.t === 'INC') ajouter(mod, { v: mod.v * mult, g: etiquettes(mod.g, mult, true) });
  }
  if (si('CompanionDamageAppliesToPlayer')) {
    const T = env.catalogue.types.CreatesCompanion;
    const avec = { ...cfg, skillTypes: new Set([...cfg.skillTypes, T]) };
    const vise = (g) => g?.some((t) => t.type === 'SkillType' && (t.skillType === T || t.skillTypeList?.includes(T)));
    for (const { valeur, mod } of m.detail('LIST', avec, 'MinionModifier')) if (vise(mod.g) && valeur.mod?.n === 'Damage' && valeur.mod.t === 'INC') ajouter(valeur.mod, {});
  }
  if (si('MinionAttackSpeedAppliesToPlayer')) {
    const mult = taux('ImprovedMinionAttackSpeedAppliesToPlayer');
    for (const { mod } of m.liste(cfg, 'MinionModifier')) if (mod.n === 'Speed' && mod.t === 'INC' && (!mod.f || et(mod.f, ModFlag.Attack))) ajouter(mod, { v: mod.v * mult, f: ModFlag.Attack, g: etiquettes(mod.g, mult, true) });
  }
  // d'un genre d'action à l'autre
  const remplace = (de, ...vers) => (f) => ou(sans(f, de), ...vers);
  const a = (drap) => (mod) => !!et(mod.f || 0, drap);
  if (si('SpellDamageAppliesToAttacks')) recopier('INC', { flags: ModFlag.Spell }, 'Damage', 'Damage', { mult: taux('ImprovedSpellDamageAppliesToAttacks'), garder: a(ModFlag.Spell), flags: remplace(ModFlag.Spell, ModFlag.Attack) });
  if (si('ThornsDamageApplyToAttackDamage')) recopier('INC', { flags: ModFlag.Thorns }, 'Damage', 'Damage', { flags: remplace(ModFlag.Thorns, ModFlag.Attack) });
  if (si('CastSpeedAppliesToAttacks')) recopier('INC', { flags: ModFlag.Cast }, 'Speed', 'Speed', { mult: taux('ImprovedCastSpeedAppliesToAttacks'), garder: a(ModFlag.Cast), flags: remplace(ModFlag.Cast, ModFlag.Attack) });
  if (si('CastSpeedAppliesToProjectileSpeed')) recopier('INC', { flags: ModFlag.Cast }, 'Speed', 'ProjectileSpeed', { mult: taux('ImprovedCastSpeedAppliesToProjectileSpeed'), flags: remplace(ModFlag.Cast) });
  if (si('ProjectileSpeedAppliesToBowDamage')) recopier('INC', { flags: ModFlag.Bow }, 'ProjectileSpeed', 'Damage', { flags: () => ou(ModFlag.Bow, ModFlag.Hit) });
  if (si('WarcryDamageAppliesToSkill')) {
    for (const type of ['INC', 'MORE']) for (const { mod } of m.detail(type, { keywordFlags: KeywordFlag.Warcry }, 'Damage')) if (et(mod.k || 0, KeywordFlag.Warcry)) ajouter(mod, { k: sans(mod.k, KeywordFlag.Warcry) || undefined });
  }
  if (si('ProjectileSpeedAppliesToProjectileDamage')) recopier('INC', {}, 'ProjectileSpeed', 'Damage', { flags: () => ModFlag.Projectile });
  if (si('ClawDamageAppliesToUnarmed')) recopier('INC', { flags: ou(ModFlag.Claw, ModFlag.Hit), keywordFlags: KeywordFlag.Hit }, 'Damage', 'Damage', { garder: a(ModFlag.Claw), flags: remplace(ModFlag.Claw, ModFlag.Unarmed, ModFlag.Melee) });
  if (si('ClawAttackSpeedAppliesToUnarmed')) recopier('INC', { flags: ou(ModFlag.Claw, ModFlag.Attack, ModFlag.Hit) }, 'Speed', 'Speed', { garder: (x) => a(ModFlag.Claw)(x) && a(ModFlag.Attack)(x), flags: remplace(ModFlag.Claw, ModFlag.Unarmed) });
  if (si('ClawCritChanceAppliesToUnarmed')) recopier('INC', { flags: ou(ModFlag.Claw, ModFlag.Hit) }, 'CritChance', 'CritChance', { garder: a(ModFlag.Claw), flags: remplace(ModFlag.Claw, ModFlag.Unarmed) });
  for (const [drapeau, stat] of [['CritChanceIncreasedByUncappedLightningRes', 'LightningResistTotal'], ['CritChanceIncreasedByLightningRes', 'LightningResist'], ['CritChanceIncreasedByOvercappedLightningRes', 'LightningResistOverCap']]) {
    if (si(drapeau)) m.nouveau('CritChance', 'INC', s[stat], joueur.mods.detail('FLAG', null, drapeau)[0]?.mod.source);
  }
  if (si('LightRadiusAppliesToAccuracy')) recopier('INC', {}, 'LightRadius', 'Accuracy');
  if (si('LightRadiusAppliesToDamage')) recopier('INC', {}, 'LightRadius', 'Damage');
  // altérations et Étourdissement
  if (si('LightRadiusAppliesToIgniteMagnitude', cfg)) for (const { mod } of m.detail('INC', cfg, 'LightRadius')) ajouter(mod, { n: 'AilmentMagnitude', k: ou(mod.k, KeywordFlag.Ignite) });
  for (const [drapeau, vers] of [['PinBuildupInsteadOfHeavyStunBuildup', 'EnemyPinBuildup'], ['FreezeBuildupInsteadOfStunBuildup', 'EnemyFreezeBuildup']]) {
    if (si(drapeau)) for (const type of ['INC', 'MORE']) recopier(type, {}, 'EnemyHeavyStunBuildup', vers);
  }
  if (si('CastSpeedAppliesToTrapThrowingSpeed')) recopier('INC', { flags: ModFlag.Cast }, 'Speed', 'TrapThrowingSpeed', { flags: remplace(ModFlag.Cast) });
  // baguettes et dagues : une part de leurs dégâts va aux Sorts
  for (const [cle, type] of [['gainPercentBaseWandDamageToSpells', 'Wand'], ['gainPercentBaseDaggerDamageToSpells', 'Dagger']]) {
    if (!don[cle]) continue;
    const tenues = [a1, a2].filter((x) => x.type === type);
    for (const t of TYPES) for (const b of ['Min', 'Max']) {
      const v = Math.floor((tenues.reduce((x, y) => x + (y[t + b] || 0), 0) / (tenues.length || 1)) * (don[cle] / 100));
      if (v) m.nouveau(t + b, 'BASE', v, tenues[0].source, ModFlag.Spell);
    }
  }
}

/** « gagnez x % des dégâts sous forme d'un élément aléatoire » : en moyenne, un tiers chacun. */
function elementAuHasard(m, cfg) {
  for (const [de, vers, liste] of [
    ['DamageGainAsRandom', 'DamageGainAs', ['Fire', 'Cold', 'Lightning']], ['PhysicalDamageGainAsRandom', 'PhysicalDamageGainAs', ['Fire', 'Cold', 'Lightning']],
    ['PhysicalDamageConvertToRandom', 'PhysicalDamageConvertTo', ['Fire', 'Cold', 'Lightning']], ['PhysicalDamageGainAsColdOrLightning', 'PhysicalDamageGainAs', ['Cold', 'Lightning']],
  ]) for (const { mod } of m.detail('BASE', cfg, de)) for (const e of liste) m.ajouter({ ...mod, n: vers + e, v: mod.v / liste.length });
}

/** Projectiles d'une utilisation, chances d'en tirer d'autres comprises. */
const projectiles = (m, cfg) => m.somme('BASE', cfg, 'ProjectileCount') + (2 * m.somme('BASE', cfg, 'TwoAdditionalProjectilesChance')) / 100 + m.somme('BASE', cfg, 'SurpassingProjectileChance') / 100;

/** Barrage : les projectiles partent l'un après l'autre. */
function barrage(m, cfg, apt, T) {
  if (!apt.types.has(T.Barrageable) || !m.drapeau(null, 'SequentialProjectiles') || m.drapeau(null, 'OneShotProj', 'NoAdditionalProjectiles', 'TriggeredBySnipe')) return;
  const repetitions = m.somme('BASE', cfg, 'BarrageRepeats');
  if (repetitions > 0) {
    m.nouveau('DPS', 'MORE', (1 + repetitions) * m.multiplicateurDe(cfg, 'BarrageRepeatDamage'), 'Barrage');
    return;
  }
  const n = projectiles(m, cfg);
  const enPlus = (n - 1) * m.plus(cfg, 'ProjectileCount');
  if (enPlus <= 0) return;
  m.remplacer('SkillAttackTime', 'MORE', (m.somme('BASE', cfg, 'BarrageAttackTimePenalty') || 100) * enPlus, `Skill:${apt.id}`);
  m.nouveau('DPS', 'MORE', n, 'Barrage');
}

/** Sorts et Attaques répétés : 1 + nombre de répétitions, et leurs effets (moyenne sur la série). */
function repetitions(m, cfg, apt, T) {
  const exclus = ['Instant', 'Channel', 'Triggered', 'Retaliation', 'NonRepeatable'].some((t) => apt.types.has(T[t]));
  const peut = !exclus && !m.drapeau(null, 'CannotRepeat') && (apt.types.has(T.Attack) || apt.types.has(T.Spell));
  const n = 1 + (peut ? m.somme('BASE', cfg, 'RepeatCount') : 0);
  if (n <= 1) return n;
  let produit = 1;
  let somme = 0;
  const seul = m.drapeau(null, 'OnlyFinalRepeat');
  for (const { mod } of m.detail('BASE', cfg, 'RepeatFinalDoubleDamageChance')) m.ajouter({ ...mod, n: 'DoubleDamageChance', v: mod.v / n });
  for (const { mod } of m.detail('MORE', cfg, 'RepeatFinalDamage')) {
    produit *= 1 + mod.v / 100;
    somme += mod.v;
    m.ajouter({ ...mod, n: 'Damage', v: seul ? mod.v : mod.v / n });
  }
  for (const { mod } of m.detail('MORE', cfg, 'RepeatPerRepeatDamage')) {
    const v = produit !== 1
      ? ((100 + (mod.v * (n - 2)) / 2) * (n - 1) + (100 + mod.v * (n - 1)) * produit) / (n + somme / 100) - 100
      : (mod.v * (n - 1)) / 2;
    m.ajouter({ ...mod, n: 'Damage', v });
  }
  const finale = somme;
  let dernier = null;
  for (const [rang, nom] of [[2, 'One'], [3, 'Two'], [4, 'Three']]) {
    if (rang > n) break;
    for (const { mod } of m.detail('MORE', cfg, `Repeat${nom}Damage`)) {
      somme += mod.v;
      dernier = mod;
    }
  }
  if (dernier) m.ajouter({ ...dernier, n: 'Damage', v: (somme / n + 100) / (1 + finale / n / 100) - 100 });
  for (const { mod } of m.detail('FLAG', cfg, 'FinalRepeatSumsDamage')) m.ajouter({ ...mod, n: 'Damage', t: 'MORE', v: (100 * n + finale) / (1 + finale / 100) - 100 });
  if (apt.drapeaux.trap || apt.drapeaux.mine) m.nouveau('DPS', 'MORE', (n - 1) * 100, 'Répétitions');
  return n;
}

/** Arbalètes : carreaux par rechargement et temps de rechargement, pris sur l'aptitude qui charge les munitions. */
function arbalete(m, cfg, { env, apt, don }) {
  const T = env.catalogue.types;
  if (!apt.types.has(T.CrossbowSkill) || apt.types.has(T.Grenade) || apt.types.has(T.CrossbowAmmoSkill)) return;
  const munitions = env.aptitudes.find((a) => a.types.has(T.CrossbowAmmoSkill) && a.gemme === apt.gemme && a.mods);
  if (munitions) for (const n of ['CrossbowBoltCount', 'ReloadSpeed']) for (const x of munitions.mods.mods.get(n) || []) m.remplacer(n, x.t, x.v, x.source);
  else m.remplacer('CrossbowBoltCount', 'BASE', 1, `Skill:${apt.id}`);
  don.boltCount = m.somme('BASE', cfg, 'CrossbowBoltCount') || (munitions ? 0 : 1);
  const base = env.joueur.armes[1].ReloadTime;
  don.reloadTime = base ? base / m.multiplicateurDe(cfg, 'ReloadSpeed', 'Speed') : undefined;
}

/** Sceaux (« Déchaînement ») : les Sorts se répètent grâce aux sceaux gagnés avec le temps. */
function sceaux(m, cfg, { apt, don, sortie }) {
  if (!m.drapeau(null, 'HasSeals') || m.drapeau(null, 'NoRepeatBonuses')) return;
  const temps = apt.effet.temps;
  const vitesse = (1 / temps) * m.multiplicateurDe(cfg, 'Speed');
  const gain = (temps * m.somme('BASE', cfg, 'SealGainFrequency')) / m.multiplicateurDe(cfg, 'SealGainFrequency') / 100;
  sortie.SealMax = m.somme('BASE', cfg, 'SealCount');
  if (!m.drapeau(null, 'DamageSeal')) return;
  sortie.AverageBurstHits = sortie.SealMax;
  if (don.hitTimeOverride) return;
  const penalite = m.multiplicateurDe(cfg, 'SealRepeatPenalty');
  if (m.drapeau(null, 'UseMaxUnleash')) {
    for (const { mod } of m.detail('INC', {}, 'MaxSealCrit')) m.ajouter({ ...mod, n: 'CritChance' });
    m.nouveau('DPS', 'MORE', sortie.SealMax * penalite * 100, 'Sceaux');
    don.hitTimeOverride = Math.max(gain * sortie.SealMax, vitesse * 1.1);
  } else m.nouveau('DPS', 'MORE', arrondir((1 / gain / (vitesse * 1.1)) * penalite * 100, 2), 'Sceaux');
}

// ------------------------------------------------------------------ conversion

/** Parts d'un type converties vers les autres (0 à 1). propre : conversions écrites sur l'aptitude, qui passent d'abord. */
function partsConverties(m, cfg, de, propre) {
  const parts = {};
  let total = 0;
  for (const vers of TYPES) {
    const noms = propre
      ? [`SkillDamageConvertTo${vers}`, `Skill${de}DamageConvertTo${vers}`]
      : [`DamageConvertTo${vers}`, `${de}DamageConvertTo${vers}`, elementaire(de) && `ElementalDamageConvertTo${vers}`, de !== 'Chaos' && `NonChaosDamageConvertTo${vers}`].filter(Boolean);
    const v = Math.max(m.somme('BASE', cfg, ...noms), 0);
    parts[vers] = v / 100;
    total += v;
  }
  // plus de 100 % : ramené à 100 %, en gardant les proportions
  if (total > 100) for (const v of TYPES) parts[v] *= 100 / total;
  return [parts, Math.min(total, 100)];
}

/** { type: { reste, vers: { type: part } } } : conversion de l'aptitude, puis celle du personnage. */
function tableConversion(m, cfg) {
  const table = {};
  for (const de of TYPES) {
    const [parts, total] = partsConverties(m, cfg, de, true);
    const vers = { ...parts };
    let reste = 1 - total / 100;
    const ajouts = [];
    if (reste > 0) {
      const [g, t] = partsConverties(m, cfg, de, false);
      if (t > 0) {
        for (const x of TYPES) ajouts.push([x, reste * g[x]]);
        reste *= 1 - t / 100;
      }
    }
    // ce que l'aptitude a déjà converti peut l'être encore par le personnage
    for (const milieu of TYPES) if (parts[milieu] > 0) {
      const [g, t] = partsConverties(m, cfg, milieu, false);
      if (t > 0) {
        vers[milieu] = milieu === de ? vers[milieu] : parts[milieu] * (1 - t / 100);
        for (const x of TYPES) ajouts.push([x, parts[milieu] * g[x]]);
      }
    }
    for (const [x, v] of ajouts) vers[x] += v;
    // le jeu garde chaque part en pourcentage entier
    let converti = 0;
    for (const x of TYPES) {
      const pct = arrondir(vers[x] * 100);
      vers[x] = pct / 100;
      converti += pct;
    }
    table[de] = { reste: 1 - Math.min(converti / 100, 1), vers };
  }
  return table;
}

/** Dégâts gagnés « sous forme de » : { type: { type: part } }. */
function tableGains(m, cfg) {
  const froid = m.drapeau(cfg, 'DamageGainIsOnlyCold');
  const table = {};
  for (const de of TYPES) {
    table[de] = Object.fromEntries(TYPES.map((t) => [t, 0]));
    for (const vers of TYPES) {
      const e = elementaire(de);
      const nc = de !== 'Chaos';
      const perso = Math.max(m.somme('BASE', cfg, ...[`DamageAs${vers}`, `DamageGainAs${vers}`, `${de}DamageAs${vers}`, `${de}DamageGainAs${vers}`, e && `ElementalDamageAs${vers}`, e && `ElementalDamageGainAs${vers}`, nc && `NonChaosDamageAs${vers}`, nc && `NonChaosDamageGainAs${vers}`].filter(Boolean)), 0);
      const propre = Math.max(m.somme('BASE', cfg, ...[`SkillDamageGainAs${vers}`, `Skill${de}DamageGainAs${vers}`, e && `SkillElementalDamageGainAs${vers}`, nc && `SkillNonChaosDamageGainAs${vers}`].filter(Boolean)), 0);
      table[de][froid ? 'Cold' : vers] += (perso + propre) / 100;
    }
  }
  return table;
}

// ------------------------------------------------------------------ ennemi

/** Part des dégâts d'un type que l'ennemi reçoit vraiment. Renvoie { mult, resistance | reduction, penetration, subis }. */
function effetEnnemi(env, m, cfg, d, type, moyenne) {
  const { ennemi: { mods: E }, joueur, constantes: { misc } } = env;
  let subis = E.somme('INC', cfg, 'DamageTaken', `${type}DamageTaken`);
  const plus = E.plus(cfg, 'DamageTaken', `${type}DamageTaken`);
  let resistance = 0;
  let penetration = 0;
  let minimum = 0;
  const out = {};
  const ignoree = (t) => m.drapeau(cfg, `Ignore${t}Resistance`, ...(elementaire(t) ? ['IgnoreElementalResistances'] : [])) || E.drapeau(null, `SelfIgnore${t}Resistance`);
  if (type === 'Physical') {
    const plancher = joueur.mods.condition('CanArmourBreakBelowZero', cfg) ? -E.somme('BASE', { source: 'Config' }, 'Armour') : 0;
    const base = E.somme('BASE', null, 'Armour');
    let armure = E.impose(null, 'Armour') ?? (plancher && E.condition('ArmourBrokenBelowZeroMax') ? plancher : Math.max(base ? base * E.multiplicateurDe(null, 'Armour') : 0, plancher));
    const ignore = m.drapeau(cfg, 'IgnoreEnemyArmour') ? armure : E.somme('BASE', null, 'IgnoreArmour') * E.multiplicateurDe(null, 'IgnoreArmour');
    if (ignore && armure > 0) armure = Math.max(armure - ignore, 0);
    out.armure = armure;
    const parArmure = reductionParArmure(armure, moyenne * m.plus(cfg, 'CalcArmourAsThoughDealing'), misc.ArmourRatio) * (1 - Math.min(m.somme('BASE', cfg, 'ChanceToIgnoreEnemyArmour') / 100, 1));
    const chance = Math.min(m.somme('BASE', cfg, 'ChanceToIgnoreEnemyPhysicalDamageReduction'), 100);
    if (!m.drapeau(cfg, 'IgnoreEnemyPhysicalDamageReduction') && chance < 100) {
      resistance = borner(E.somme('BASE', null, 'PhysicalDamageReduction') + m.somme('BASE', cfg, 'EnemyPhysicalDamageReduction') + parArmure, -misc.NegArmourDmgBonusCap, misc.EnemyPhysicalDamageReductionCap);
      if (resistance > 0) resistance *= 1 - (m.somme('BASE', null, 'PartialIgnoreEnemyPhysicalDamageReduction') + chance) / 100;
    }
  } else {
    let element = type;
    resistance = resistanceEnnemi(env, type, cfg);
    const plusHaute = m.drapeau(cfg, 'ChaosDamageUsesHighestResistance');
    const autre = (type === 'Chaos' && (plusHaute || m.drapeau(cfg, 'ChaosDamageUsesLowestResistance'))) || (elementaire(type) && m.drapeau(cfg, 'ElementalDamageUsesLowestResistance'));
    if (elementaire(type)) subis += E.somme('INC', cfg, 'ElementalDamageTaken');
    if (autre) for (const t of ELEMENTS) if (t !== type && !ignoree(t)) {
      const r = resistanceEnnemi(env, t, cfg);
      if (plusHaute ? resistance < r : resistance > r) [resistance, element] = [r, t];
    }
    penetration = m.somme('BASE', cfg, `${element}Penetration`, ...(elementaire(element) ? ['ElementalPenetration'] : []));
    if (elementaire(element)) minimum = m.somme('BASE', cfg, `${element}PenetrationMinimum`, 'ElementalPenetrationMinimum');
    out.element = element;
  }
  if (d.projectile) subis += E.somme('INC', null, 'ProjectileDamageTaken');
  if (d.projectile && d.attack) subis += E.somme('INC', null, 'ProjectileAttackDamageTaken');
  if (d.trap || d.mine) subis += E.somme('INC', null, 'TrapMineDamageTaken');
  let mult = (1 + subis / 100) * plus;
  const e = elementaire(type);
  const sansEffet = e && m.drapeau(cfg, 'CannotElePenIgnore');
  const jamaisPositive = e && joueur.mods.drapeau(cfg, 'IgnoreNonNegativeEleRes');
  const finale = (r) => (sansEffet ? r : jamaisPositive && r >= 0 ? 0 : apresPenetration(r, minimum, penetration));
  let effective = resistance;
  if (sansEffet || !ignoree(type)) {
    const inverse = e ? borner(m.somme('CHANCE', cfg, 'HitsInvertEleResChance'), 0, 1) : 0;
    effective = finale(resistance) * (1 - inverse) + (inverse ? finale(-resistance) * inverse : 0);
    mult *= 1 - effective / 100;
  } else out.ignoree = true;
  return { ...out, mult, resistance, penetration, effective, subis: (1 + subis / 100) * plus };
}

// ------------------------------------------------------------------ calcul

/** Passes d'une aptitude : une par main pour une Attaque, une seule sinon. */
function passes(env, apt, m, don) {
  const d = apt.drapeaux;
  const { armes } = env.joueur;
  if (!d.attack) return [{ main: null, source: don, cfg: apt.cfg }];
  const nues = env.catalogue.mainsNues;
  const base = (n) => ({ ...(d.unarmed ? nues[env.classe] || nues.Warrior : armes[n]) });
  const impose = m.impose(apt.cfg, 'WeaponBaseCritChance');
  const finir = (source) => {
    if (impose && source.type && source.type !== 'None') source.CritChance = impose;
    if (don.CritChance) source.CritChance = don.CritChance;
    return source;
  };
  const out = [];
  if (d.weapon1Attack) {
    const source = base(1);
    if (source.brisevisage && apt.effet.armes?.includes('One Hand Mace')) for (const t of TYPES) [source[`${t}Min`], source[`${t}Max`]] = source.brisevisage[t];
    out.push({ main: 'principale', source: finir(source), cfg: apt.cfg1 });
  }
  if (d.weapon2Attack) {
    const source = finir(base(2));
    // coup de Bouclier : les dégâts viennent de l'aptitude
    for (const t of ['Physical', 'Fire', 'Cold']) if (don[`setOffHand${t}Min`] && don[`setOffHand${t}Max`]) [source[`${t}Min`], source[`${t}Max`]] = [don[`setOffHand${t}Min`], don[`setOffHand${t}Max`]];
    if (don.attackTime) source.AttackRate = 1000 / don.attackTime;
    out.push({ main: 'secondaire', source, cfg: apt.cfg2 });
  }
  return out;
}

/** Précision et chance de toucher d'une main. */
function toucher(env, m, p, s, ctx) {
  const { joueur, ennemi: { mods: E }, constantes: { misc } } = env;
  const { cfg } = p;
  const { d, don, attaque } = ctx;
  const calcul = (...noms) => Math.max(0, Math.floor(m.somme('BASE', cfg, ...noms) * m.multiplicateurDe(cfg, ...noms)));
  s.Accuracy = calcul('Accuracy');
  const contre = calcul('Accuracy', 'AccuracyVsEnemy');
  const perte = Math.floor(misc.MaxAccuracyRangePenalty * m.multiplicateurDe(cfg, 'AccuracyPenalty'));
  const aDistance = (x) => 1 - (((borner(x, misc.AccuracyFalloffStart, misc.AccuracyFalloffEnd) - misc.AccuracyFalloffStart) / (misc.AccuracyFalloffEnd - misc.AccuracyFalloffStart)) * perte) / 100;
  const distance = joueur.mods.somme('BASE', null, 'Multiplier:enemyDistance');
  const facteur = joueur.mods.drapeau(cfg, 'NoAccuracyDistancePenalty') ? 1 : aDistance(distance);
  let effective = Math.floor(contre * facteur);
  if (m.drapeau(null, 'Condition:OffHandAccuracyIsMainHandAccuracy')) {
    if (p.main === 'principale') ctx.precision = [s.Accuracy, effective];
    else if (ctx.precision) [s.Accuracy, effective] = ctx.precision;
  }
  const e = { score: s.Accuracy, effective, facteurDistance: facteur, detail: { ajouts: m.detail('BASE', cfg, 'Accuracy', 'AccuracyVsEnemy'), ...provenance(m, cfg, 'Accuracy', 'AccuracyVsEnemy') } };
  if (!attaque || d.fakeHit) s.AccuracyHitChance = 100;
  else {
    const evasion = Math.max(arrondir(E.somme('BASE', null, 'Evasion') * E.multiplicateurDe(null, 'Evasion')), 0);
    const mult = m.multiplicateurDe(cfg, 'HitChance');
    const sure = m.drapeau(cfg, 'CannotBeEvaded') || don.cannotBeEvaded || E.drapeau(null, 'CannotEvade');
    s.AccuracyHitChance = sure ? 100 : chanceToucher(evasion, effective) * mult;
    e.evasion = evasion;
    if (m.drapeau(cfg, 'Condition:HitChanceCanExceed100')) {
      const surplus = Math.max(chanceToucher(evasion, effective, true) * mult, s.AccuracyHitChance) - 100;
      if (surplus > 0) m.nouveau('Multiplier:ExcessHitChance', 'BASE', arrondir(surplus, 2), 'Précision', { type: 'Condition', var: p.main === 'secondaire' ? 'OffHandAttack' : 'MainHandAttack' });
    }
  }
  s.enemyBlockChance = d.fakeHit || (attaque && E.drapeau(null, 'CannotBlockAttacks')) ? 0 : Math.max(Math.min(E.somme('BASE', cfg, 'BlockChance'), 100) - m.somme('BASE', cfg, 'reduceEnemyBlock'), 0);
  s.HitChance = s.AccuracyHitChance * (1 - s.enemyBlockChance / 100);
  e.chance = s.HitChance;
  m.conditions[`${p.main === 'secondaire' ? 'OffHand' : p.main ? 'MainHand' : 'Skill'}AccRatingHigherThanMaxLife`] = s.Accuracy > joueur.stats.Life;
  p.etapes.toucher = e;
}

/** Utilisations par seconde d'une main. */
function vitesse(env, m, p, s, ctx) {
  const { constantes: { misc }, joueur } = env;
  const { apt, d, don, attaque, sortie, T } = ctx;
  const { cfg, source } = p;
  const temps = apt.effet.temps;
  const fixer = (t) => { s.Time = t; s.Speed = t ? 1 / t : 0; };
  const e = (p.etapes.vitesse = {});
  s.Repeats = sortie.Repeats;
  if (temps === 0 && !don.castTimeOverride && !don.triggered) fixer(0);
  else if (don.timeOverride != null) fixer(don.timeOverride);
  else if (don.fixedCastTime) fixer(temps);
  else if (don.triggered && don.triggerRate !== undefined) {
    s.Speed = don.triggerRate;
    s.Time = s.Speed ? 1 / s.Speed : 0;
    don.showAverage = false;
  }
  else {
    let base;
    if (attaque) {
      const mult = (don.attackSpeedMultiplier || 0) + (don.attackSpeedFinal || 0);
      if (mult && source.AttackRate) source.AttackRate *= 1 + mult / 100;
      const ajout = (don.additionalAttackTime || 0) / (1 + mult / 100);
      if (don.castTimeOverridesAttackTime) base = don.castTimeOverride || temps;
      else {
        base = 1 / (source.AttackRate || 1) + ajout + m.somme('BASE', cfg, 'Speed');
        const allonge = m.multiplicateurDe(apt.cfg, 'SkillAttackTime');
        if (allonge > 0) base *= allonge;
      }
    } else base = (don.castTimeOverride || temps || 1) + m.somme('BASE', cfg, 'Speed');
    const mult = arrondir(m.multiplicateurDe(cfg, 'Speed'), 2);
    if (d.warcry) {
      base = m.somme('BASE', apt.cfg, 'WarcryCastTime');
      s.Speed = Math.min((1 / base) * m.multiplicateurDe(apt.cfg, 'WarcrySpeed') * joueur.stats.ActionSpeedMod, misc.ServerTickRate);
    } else s.Speed = 1 / (base / mult + m.somme('BASE', cfg, 'TotalAttackTime', 'TotalCastTime'));
    Object.assign(e, { base: 1 / base, multiplicateur: mult, detail: provenance(m, cfg, 'Speed') });
    if (d.selfCast && !d.warcry) {
      s.Speed *= joueur.stats.ActionSpeedMod;
      if (joueur.stats.ActionSpeedMod !== 1) e.action = joueur.stats.ActionSpeedMod;
    }
    s.CastRate = s.Speed;
    if (don.channelTimeMultiplier != null) s.ChannelTime = canalisation(don, s.Speed);
    if (d.totem) s.Speed *= 1 + joueur.mods.somme('INC', null, 'TotemActionSpeed') / 100;
    if (sortie.Cooldown) {
      s.Cooldown = sortie.Cooldown;
      e.recharge = sortie.Cooldown;
      if (!m.drapeau(apt.cfg, 'CooldownDoesNotLimitSkillSpeed')) s.Speed = Math.min(s.Speed, (1 / s.Cooldown) * s.Repeats);
    }
    // ces aptitudes ont un rythme connu : on peut donner un total par seconde
    if ((s.Cooldown && d.selfCast) || don.maxHitRatePerEnemy || don.hitTimeOverride || don.hitRateLimitedByDetonation) don.showAverage = false;
    if (!apt.types.has(T.Channel)) s.Speed = Math.min(s.Speed, misc.ServerTickRate * s.Repeats);
    if (don.reloadTime > 0) {
      rechargement(m, apt, don, s, e);
      don.showAverage = false;
    }
    s.Time = s.Speed ? 1 / s.Speed : 0;
  }
  if (don.utilisationsMax !== undefined && s.Speed > don.utilisationsMax) fixer(don.utilisationsMax ? 1 / don.utilisationsMax : 0);
  tempsDuCoup(s, ctx);
  e.parSeconde = s.Speed;
}

/** Durée d'une canalisation complète. */
const canalisation = (don, parSeconde) => Math.max(don.channelTimeMultiplier / (don.channelTimeOverride ? 1 / don.channelTimeOverride : parSeconde), don.minChannelTime || 0);

/** Arbalète : temps de tir de tous les carreaux, puis rechargement. */
function rechargement(m, apt, don, s, e) {
  s.FiringRate = s.Speed;
  s.BoltCount = don.boltCount;
  s.ReloadTime = don.reloadTime;
  const gratuit = m.somme('BASE', apt.cfg, 'ChanceToNotConsumeAmmo');
  const instantane = Math.min(m.somme('BASE', apt.cfg, 'InstantReloadChance'), 100);
  s.EffectiveBoltCount = gratuit > 0 ? (gratuit < 100 ? s.BoltCount / (1 - gratuit / 100) : Infinity) : s.BoltCount;
  s.TotalFiringTime = gratuit >= 100 ? 0 : s.EffectiveBoltCount / s.FiringRate;
  s.EffectiveReloadTime = s.ReloadTime * (1 - instantane / 100);
  const cycle = s.TotalFiringTime + s.EffectiveReloadTime;
  s.Speed = gratuit >= 100 ? s.FiringRate : s.EffectiveBoltCount / cycle;
  Object.assign(e, { tir: s.FiringRate, carreaux: s.EffectiveBoltCount, rechargement: s.EffectiveReloadTime });
  for (const [n, duree] of [['Four', 4], ['Eight', 8]]) {
    const nom = `Multiplier:BoltsReloadedPast${n}Seconds`;
    const v = m.impose({ source: 'Config' }, nom) ?? (gratuit >= 100 ? 0 : (s.BoltCount * duree) / cycle);
    if (v > 0) m.remplacer(nom, 'BASE', v, `Skill:${apt.id}`);
  }
}

/** Quand les coups ne suivent pas la vitesse d'utilisation (canalisation, intervalle entre deux coups…). */
function tempsDuCoup(s, { env, don, d, sortie }, final = false) {
  if (don.triggeredOnDeath) return;
  if (don.hitTimeOverride || (!final && don.maxHitRatePerEnemy)) {
    if (!final && don.maxHitRatePerEnemy) don.hitTimeOverride = Math.max(don.hitTimeOverride || 0, don.maxHitRatePerEnemy);
    s.HitTime = don.hitTimeOverride;
    s.HitSpeed = 1 / s.HitTime;
  } else if (don.hitRateLimitedByDetonation && s.Time && sortie.DetonationTime > 0 && sortie.ActiveEarthquakeLimit > 0) {
    s.HitTime = Math.max(s.Time, sortie.DetonationTime / sortie.ActiveEarthquakeLimit);
    s.HitSpeed = 1 / s.HitTime;
  } else if (final && don.timeOverride != null) s.Time = don.timeOverride;
  else if (don.hitTimeMultiplier && s.Time !== undefined) {
    s.HitTime = s.Time * don.hitTimeMultiplier;
    if (d.channelRelease && don.minChannelTime) s.HitTime = Math.max(s.HitTime, don.minChannelTime);
    const c = s.Cooldown;
    if (c && don.triggered) s.HitSpeed = 1 / Math.max(s.HitTime, c);
    else if (c && (final || !d.channelRelease)) s.HitSpeed = 1 / (s.HitTime + c);
    else s.HitSpeed = final ? Math.min(1 / s.HitTime, env.constantes.misc.ServerTickRate) : 1 / s.HitTime;
  }
}

/**
 * « Cri infernal » : les Attaques de Mêlée qui suivent sont renforcées et gagnent des dégâts de Feu, tant qu'il en reste.
 * Écrit dans ctx.cri la part des Attaques renforcées (en %).
 */
function criInfernal(env, m, ctx) {
  const { apt, T, sortie } = ctx;
  const { misc } = env.constantes;
  if (!apt.types.has(T.Melee) || [T.NeverExertable, T.Triggered, T.OtherThingUsesSkill, T.Retaliation].some((t) => apt.types.has(t))) return null;
  const cri = env.aptitudes.find((a) => a.id === 'InfernalCryPlayer' && !a.impossible);
  if (!cri || !(sortie.Speed > 0)) return null;
  const attaques = env.joueur.mods.somme('BASE', null, 'NumInfernalEmpowers');
  const instantane = cri.mods.drapeau(cri.cfg, 'InstantWarcry') || cri.donnees.SupportedByAutoexertion;
  const temps = instantane ? 0 : 1 / Math.min((1 / cri.mods.somme('BASE', cri.cfg, 'WarcryCastTime')) * cri.mods.multiplicateurDe(cri.cfg, 'WarcrySpeed') * env.joueur.stats.ActionSpeedMod, misc.ServerTickRate);
  const cycle = recharge(cri.mods, cri.cfg, cri.donnees, misc) + temps;
  const reserves = cri.donnees.storedUses ?? cri.mods.somme('BASE', cri.cfg, 'AdditionalCooldownUses');
  const part = Math.min(100, Math.min(attaques / sortie.Speed / cycle, 1) * 100 * reserves);
  const gain = cri.mods.somme('BASE', apt.cfg, 'InfernalExtraFireDamageMultiplier');
  const compte = m.drapeau(null, 'Condition:WarcryMaxHit') ? 100 : part;
  if (gain > 0) m.nouveau('DamageGainAsFire', 'BASE', (gain * compte) / 100, `Skill:${cri.id}`, ModFlag.Melee);
  return { id: cri.id, gemme: cri.gemme?.gem?.id || null, attaques, cycle, part, gain };
}

/** Boost ancestral (« Poing de guerre », « Appel ancestral », « Emprise ancestrale ») : part des coups renforcés. */
function boostAncestral(m, p, s, ctx) {
  const { apt, T, sortie } = ctx;
  const { cfg } = p;
  const mult = m.somme('BASE', cfg, 'AncestralBoostMoreDamage') / 100;
  const effets = [];
  let part = 0;
  const maximum = m.drapeau(null, 'Condition:WarcryMaxHit');
  const poser = (nom, pct) => {
    part = Math.max(part, pct);
    effets.push({ nom, part: pct, mult: 1 + mult * (maximum ? 1 : pct / 100) });
  };
  const cadence = (recharge) => Math.min(1 / sortie.Speed / recharge, 1) * 100;
  const libre = !apt.types.has(T.Vaal) && !apt.types.has(T.OtherThingUsesSkill);
  const poing = m.somme('BASE', cfg, 'FistOfWarCooldown');
  if (apt.types.has(T.Slam) && libre) {
    if (m.drapeau(cfg, 'AncestralEmpowerment')) poser('AncestralEmpowerment', Math.min(50 + (poing ? cadence(poing) : 0), 100));
    else if (poing) poser('FistOfWar', cadence(poing));
  }
  const appel = m.somme('BASE', cfg, 'AncestralCallCooldown');
  if (appel && libre && !apt.types.has(T.Channel)) poser('AncestralCall', cadence(appel));
  // « Impitoyable » : un coup sur quelques-uns étourdit bien plus
  const impitoyables = m.somme('BASE', cfg, 'RuthlessBlowMaxCount');
  if (impitoyables > 0 && !ctx.impitoyable) {
    ctx.impitoyable = true;
    m.nouveau('EnemyHeavyStunBuildup', 'MORE', (arrondir(100 / impitoyables) * m.somme('BASE', cfg, 'RuthlessBlowStunMultiplier')) / 100, 'Impitoyable');
  }
  // Attaques renforcées : leurs augmentations comptent à proportion
  if (!ctx.renforce) {
    const tout = m.drapeau(cfg, 'MaxBoostedUptimeRatio');
    const renforcees = tout || m.drapeau(cfg, 'MaxEmpoweredUptimeRatio') ? 100 : Math.max(part, ctx.cri?.part || 0);
    const boostees = tout ? 100 : part;
    if (renforcees > 0) m.nouveau('Damage', 'INC', (m.somme('INC', cfg, 'EmpoweredIncrease') * (maximum ? 100 : renforcees)) / 100, 'Attaques renforcées', ModFlag.Attack);
    if (boostees > 0) m.nouveau('Damage', 'INC', (m.somme('INC', cfg, 'AncestralBoostDamage') * (maximum ? 100 : boostees)) / 100, 'Boost ancestral', ModFlag.Attack);
    ctx.renforce = renforcees > 0 || boostees > 0;
  }
  s.EmpoweredUptime = part;
  return effets;
}

/** Touches critiques d'une main : chance et bonus de dégâts. */
function critique(env, m, p, s, ctx) {
  const { ennemi: { mods: E }, joueur, catalogue } = env;
  const { cfg, source } = p;
  const e = (p.etapes.critique = {});
  if (m.drapeau(cfg, 'NeverCrit') || (m.drapeau(cfg, 'SpellSkillsCannotDealCriticalStrikesExceptOnFinalRepeat') && ctx.sortie.Repeats === 1)) {
    Object.assign(s, { PreEffectiveCritChance: 0, CritChance: 0, CritMultiplier: 0 });
    e.jamais = true;
    return;
  }
  const impose = m.impose(cfg, 'CritChance');
  let base = m.impose(cfg, 'CritChanceBase') ?? (m.drapeau(cfg, 'BaseCritFromMainHand') ? joueur.armes[1].CritChance : impose ?? source.CritChance ?? 0);
  let deuxTirages = false;
  let inevitables = false;
  let avantDouble;
  if (impose === 100) s.PreEffectiveCritChance = s.CritChance = avantDouble = 100;
  else {
    const ajout = impose === undefined ? m.somme('BASE', cfg, 'CritChance') : 0;
    const surEnnemi = impose === undefined ? E.somme('BASE', null, 'SelfCritChance') : 0;
    const inc = impose === undefined ? m.somme('INC', cfg, 'CritChance') + E.somme('INC', null, 'SelfCritChance') : 0;
    const plus = impose === undefined ? m.plus(cfg, 'CritChance') : 1;
    let c = arrondir(((base + ajout) * (1 + inc / 100) * plus + surEnnemi) * 100) / 100;
    c = Math.min(c, m.impose(null, 'CritChanceCap') ?? m.somme('BASE', cfg, 'CritChanceCap'));
    if (base + ajout > 0) c = Math.max(c, 0);
    s.PreEffectiveCritChance = c;
    Object.assign(e, { base, ajout, augmentation: inc, davantage: plus, surEnnemi, chance: c, detail: { ajouts: m.detail('BASE', cfg, 'CritChance'), ...provenance(m, cfg, 'CritChance') } });
    // une Touche critique refait le test de Précision : ratée, elle redevient un coup ordinaire
    c = (c * s.AccuracyHitChance) / 100;
    const deux = (x) => (1 - (1 - x / 100) ** 2) * 100;
    if (m.drapeau(cfg, 'CritChanceLucky')) { c = deux(c); e.chanceux = true; }
    avantDouble = c;
    deuxTirages = m.drapeau(cfg, 'BifurcateCrit');
    if (deuxTirages) c = deux(c);
    if (m.drapeau(cfg, 'InevitableCriticalHits') && c > 0) {
      // Touches critiques inévitables : le coup est retenté jusqu'à être critique, avec un bonus de plus en plus faible
      inevitables = true;
      const pc = c / 100;
      let moyenne = 0;
      for (let i = 0; i < 100; i++) {
        const bonus = 1 + (catalogue.critInevitable / 100) * i;
        if (bonus <= 0) break;
        moyenne += bonus * (1 - pc) ** i * pc;
      }
      if (deuxTirages) moyenne *= (2 * avantDouble) / c;
      m.nouveau('CritMultiplier', 'MORE', arrondir((1 - moyenne) * -100), 'Tree:55135');
      c = 100;
      e.inevitables = true;
    }
    s.CritChance = c;
  }
  if (m.drapeau(cfg, 'NoCritMultiplier')) s.CritMultiplier = 1;
  else {
    let bonus = (m.somme('BASE', cfg, 'CritMultiplier') / 100) * m.multiplicateurDe(cfg, 'CritMultiplier');
    const fixe = m.impose(ctx.apt.cfg, 'CritMultiplier');
    if (fixe !== undefined) bonus = fixe / 100;
    s.PreEffectiveCritMultiplier = 1 + bonus;
    e.detailBonus = { ajouts: m.detail('BASE', cfg, 'CritMultiplier'), ...provenance(m, cfg, 'CritMultiplier') };
    if (deuxTirages && !inevitables) bonus *= 1 + (s.CritChance > 0 ? avantDouble ** 2 / 100 / s.CritChance : 0);
    bonus = arrondir((bonus + E.somme('BASE', null, 'SelfCritMultiplier') / 100) * (1 + E.somme('INC', null, 'SelfCritMultiplier') / 100), 2);
    s.CritMultiplier = 1 + Math.max(0, bonus);
  }
  Object.assign(e, { effective: s.CritChance, multiplicateur: s.CritMultiplier });
  s.CritEffect = 1 - s.CritChance / 100 + (s.CritChance / 100) * s.CritMultiplier;
}

/** Dégâts d'une main : base, conversion, modificateurs, Touches critiques, ennemi. */
function degatsMain(env, m, p, s, ctx, boosts) {
  const { ennemi: { mods: E } } = env;
  const { apt, d, don, conversion, inflige } = ctx;
  const { cfg, source, etapes } = p;
  // dégâts doublés ou triplés
  const chance = (nom) => m.somme('BASE', cfg, `${nom}DamageChance`);
  const surCritique = (nom) => (Math.min(m.somme('BASE', cfg, `${nom}DamageChanceOnCrit`), 100) * s.CritChance) / 100;
  s.TripleDamageChance = Math.min(chance('Triple') + surCritique('Triple'), 100);
  s.DoubleDamageChance = Math.min(chance('Double') + E.somme('BASE', cfg, 'SelfDoubleDamageChance') + surCritique('Double'), 100);
  if (s.TripleDamageChance > 0) s.DoubleDamageChance = Math.max(s.DoubleDamageChance * (1 - s.TripleDamageChance / 100), 0);
  const multiples = 1 + s.DoubleDamageChance / 100 + (2 * s.TripleDamageChance) / 100;
  // réplique des Coups au sol
  s.AftershockEffect = 1;
  if (apt.types.has(ctx.T.Slam) && !don.cannotCauseAftershock) s.AftershockEffect += m.somme('BASE', cfg, 'AftershockChance') / 100;
  s.DpsMultiplier = (don.dpsMultiplier || 1) * m.multiplicateurDe(apt.cfg, 'DPS') * s.AftershockEffect;
  // celles qui frappent toute leur Durée se superposent à chaque déclenchement
  if (don.triggerOverlapsDuration && don.triggerRate !== undefined && ctx.sortie.Duration) s.DpsMultiplier *= don.triggerRate * ctx.sortie.Duration;

  // --- base et dégâts ajoutés
  const base = (etapes.base = {});
  const facteur = apt.niveauDonnees.baseMultiplier || don.baseMultiplier || 1;
  for (const t of TYPES) {
    const ajout = [`${t}Min`, `${t}Max`].map((n) => m.somme('BASE', cfg, n) + E.somme('BASE', cfg, `Self${n}`));
    const mult = m.multiplicateurDe(cfg, `Added${t}Damage`, 'AddedDamage');
    const propre = ['Min', 'Max'].map((b) => (source[t + b] || 0) + (source[`${t}Bonus${b}`] || 0));
    const total = [0, 1].map((i) => (propre[i] + ajout[i] * mult) * facteur);
    base[t] = { propre, ajout, multAjout: mult, facteur, total, ...(ajout[0] || ajout[1] ? { detail: m.detail('BASE', cfg, `${t}Min`, `${t}Max`) } : {}) };
  }
  // --- conversion, puis dégâts gagnés
  const gains = tableGains(m, apt.cfg);
  const convertis = Object.fromEntries(TYPES.map((t) => [t, [0, 1].map((i) => TYPES.reduce((x, de) => x + base[de].total[i] * conversion[de].vers[t], 0))]));
  const apres = {};
  for (const t of TYPES) {
    apres[t] = [0, 1].map((i) => base[t].total[i] * conversion[t].reste + convertis[t][i]
      + TYPES.reduce((x, de) => x + (base[de].total[i] * conversion[de].reste + convertis[de][i]) * gains[de][t], 0));
  }
  etapes.conversion = { table: conversion, gains, apres };

  // --- coup ordinaire et Touche critique
  const boost = boosts.reduce((x, b) => x * b.mult, 1);
  etapes.multiplicateurs = [{ nom: 'multiples', mult: multiples }, ...boosts].filter((x) => x.mult !== 1);
  etapes.types = {};
  const totaux = {};
  for (const crit of [true, false]) {
    cfg.skillCond.CriticalStrike = crit;
    const total = (totaux[crit] = [0, 0, 0]);
    for (const t of TYPES) {
      let [min, max] = apres[t];
      let moyenne = 0;
      const e = {};
      if (!d.hit || !inflige[t]) min = max = 0;
      else {
        if (don.unscalableDamage) [min, max] = [don[`${t}Min`] || 0, don[`${t}Max`] || 0];
        else if (min || max) {
          const noms = nomsDegats(t);
          e.augmentation = m.somme('INC', cfg, ...noms);
          e.davantage = m.plus(cfg, ...noms);
          const f = (1 + e.augmentation / 100) * e.davantage;
          e.detail = provenance(m, cfg, ...noms);
          min = arrondir(min * f * m.plus(cfg, `Min${t}Damage`));
          max = arrondir(max * f * m.plus(cfg, `Max${t}Damage`));
          const mult = multiples * boost * (crit ? s.CritMultiplier : 1);
          e.avant = [min, max];
          min *= mult;
          max *= mult;
        }
        const chanceux = m.drapeau(apt.cfg, 'LuckyHits') || (!crit && t === 'Lightning' && m.drapeau(apt.cfg, 'LightningNoCritLucky')) || (crit && m.drapeau(apt.cfg, 'CritLucky')) || (elementaire(t) && m.drapeau(apt.cfg, 'ElementalLuckHits'))
          ? 1 : Math.min(m.somme('BASE', apt.cfg, `${t}LuckyHitsChance`, 'LuckyHitsChance'), 100) / 100;
        moyenne = ((min + max) / 2) * (1 - chanceux) + ((min + 2 * max) / 3) * chanceux;
        if (chanceux) e.chanceux = chanceux;
        if (min || max) {
          e.inflige = [min, max];
          e.frappe = moyenne;
          e.ennemi = effetEnnemi(env, m, cfg, d, t, moyenne);
          min *= e.ennemi.mult;
          max *= e.ennemi.mult;
          moyenne *= e.ennemi.mult;
        }
      }
      if (min || max) (etapes.types[t] ||= {})[crit ? 'critique' : 'ordinaire'] = { ...e, recu: [min, max], moyenne };
      const suffixe = crit ? 'Crit' : '';
      s[`${t}${suffixe}Min`] = min;
      s[`${t}${suffixe}Max`] = max;
      s[`${t}${crit ? 'Crit' : 'Hit'}Average`] = moyenne;
      total[0] += min;
      total[1] += max;
      total[2] += moyenne;
    }
  }
  s.TotalMin = totaux.false[0];
  s.TotalMax = totaux.false[1];
  s.AverageHit = d.fakeHit ? 0 : totaux.false[2] * (1 - s.CritChance / 100) + (totaux.true[2] * s.CritChance) / 100;
  s.AverageDamage = (s.AverageHit * s.HitChance) / 100;
  etapes.total = { ordinaire: totaux.false[2], critique: totaux.true[2], moyenne: s.AverageHit, avecToucher: s.AverageDamage };
}

/** Réunit les deux mains : elles frappent chacune leur tour, sauf aptitudes qui frappent avec les deux à la fois. */
function reunir(sortie, mains, don) {
  if (mains.length === 1) {
    for (const [k, v] of Object.entries(mains[0].stats)) if (v !== undefined) sortie[k] = v;
    return;
  }
  const [a, b] = mains.map((x) => x.stats);
  const moyenne = (k) => { if (a[k] !== undefined || b[k] !== undefined) sortie[k] = ((a[k] || 0) + (b[k] || 0)) / 2; };
  for (const k of ['PreEffectiveCritChance', 'PreEffectiveCritMultiplier', 'CritMultiplier', 'AftershockEffect']) moyenne(k);
  const somme = (k) => { sortie[k] = ((a[k] || 0) + (b[k] || 0)) / (don.combinesHitsWhenDualWielding ? 1 : 2); };
  for (const k of ['AverageDamage', 'DpsMultiplier', 'TotalDPS']) somme(k);
  sortie.CritChance = don.combinesHitsWhenDualWielding ? a.CritChance + b.CritChance - (a.CritChance * b.CritChance) / 100 : (a.CritChance + b.CritChance) / 2;
}

/** Vitesse et chance de toucher des deux mains réunies, connues avant les dégâts. */
function reunirVitesse(m, sortie, mains, ctx) {
  const { attaque } = ctx;
  const [a, b] = mains.map((x) => x.stats);
  const prendre = (k, v) => { if (v !== undefined) sortie[k] = v; };
  if (!attaque || !b) {
    for (const k of ['AccuracyHitChance', 'HitChance', 'Speed', 'Time', 'HitSpeed', 'HitTime', 'Cooldown', 'ChannelTime', 'CastRate']) prendre(k, a[k]);
    if (!attaque) return;
  } else {
    for (const k of ['AccuracyHitChance', 'HitChance']) sortie[k] = (a[k] + b[k]) / 2;
    sortie.Speed = a.Speed && b.Speed ? 2 / (1 / a.Speed + 1 / b.Speed) : 0;
    for (const k of ['HitSpeed', 'HitTime']) prendre(k, a[k] ?? b[k]);
  }
  sortie.Time = sortie.Speed ? 1 / sortie.Speed : 0;
  if (sortie.Time > 1) m.nouveau('Condition:OneSecondAttackTime', 'FLAG', true, 'Base');
  if (m.drapeau(null, 'UseOffhandAttackSpeed') && b) [sortie.Speed, sortie.Time] = [b.Speed, b.Time];
  if (ctx.don.channelTimeMultiplier != null) sortie.ChannelTime = canalisation(ctx.don, sortie.Speed);
  tempsDuCoup(sortie, ctx, true);
}

/**
 * Dégâts d'une aptitude préparée par creerAptitudes() ; env doit être passé par calculer().
 * @param creature { id, savoir, partie } : la Créature et la partie de son aptitude à calculer (creatures.mjs), rendues dans `creature`
 */
export function calculerDegats(env, apt, { creature } = {}) {
  const { constantes: { misc } } = env;
  const T = env.catalogue.types;
  const { cfg, drapeaux: d } = apt;
  const entete = {
    aptitude: { id: apt.id, nom: apt.nom, partie: apt.partie.nom, jeu: apt.jeu, groupe: apt.groupe, gemme: apt.gemme?.gem?.id || null, niveau: apt.niveau, qualite: apt.qualite, soutiens: apt.soutiens.map((x) => ({ id: x.effet.id, gemme: x.instance?.gem?.id || null, nom: x.instance?.nom || x.effet.nom, niveau: x.niveau })) },
    impossible: apt.impossible, stats: {}, mains: [], nonComptes: [],
  };
  if (apt.impossible) return entete;
  const m = apt.mods;
  const sortie = m.acteur.stats; // hérite des stats du personnage : « par Projectile », « si la Recharge… » les lisent
  const don = { ...apt.donnees };
  const attaque = !!d.attack;
  const ctx = { env, apt, d, don, attaque, sortie, T };

  entete.declenchement = declencher(env, apt, don, { calculerDegats, recharge: rechargeDetaillee });
  cfg.skillCond.SkillIsTriggered = !!don.triggered;
  for (const v of m.liste(cfg, 'SkillData')) don[v.key] = v.merge === 'MAX' ? Math.max(v.value, don[v.key] || 0) : v.value;
  transferts(m, cfg, ctx);
  barrage(m, cfg, apt, T);
  sortie.Repeats = repetitions(m, cfg, apt, T);
  arbalete(m, cfg, ctx);
  if (apt.types.has(T.Grenade)) m.nouveau('DPS', 'MORE', Math.min(m.somme('BASE', cfg, 'GrenadeActivateTwice'), 100), 'Grenade');
  if (m.drapeau(cfg, 'CanCreateHazards')) m.nouveau('DPS', 'MORE', m.somme('BASE', cfg, 'HazardRearmChance'), 'Réarmement');
  if (d.bothWeaponAttack && don.doubleHitsWhenDualWielding) m.nouveau('DPS', 'MORE', 100, 'Deux armes');
  sceaux(m, cfg, ctx);
  elementAuHasard(m, cfg);
  if (m.drapeau(null, 'SupportedByMomentum')) {
    const max = m.somme('BASE', cfg, 'MomentumStacksMax');
    if (max > 0 && !m.existe('BASE', null, 'Multiplier:MomentumStacks')) m.nouveau('Multiplier:MomentumStacks', 'BASE', Math.min((max + m.somme('BASE', cfg, 'MomentumStacksExtra')) / 2, max), 'Base');
  }
  if (d.projectile) {
    if (m.drapeau(null, 'PointBlank')) m.nouveau('Damage', 'MORE', 30, 'Tree:PointBlank', ou(ModFlag.Attack, ModFlag.Projectile), 0, { type: 'DistanceRamp', ramp: [[10, 1], [35, 0], [120, -1]] });
    if (m.drapeau(null, 'FarShot')) m.nouveau('Damage', 'MORE', 100, 'Tree:FarShot', ou(ModFlag.Attack, ModFlag.Projectile), 0, { type: 'DistanceRamp', ramp: [[10, -0.2], [25, 0], [70, 0.6]] });
    sortie.ProjectileCount = m.drapeau(cfg, 'NoAdditionalProjectiles') ? 1 + (don.fixedProjectileCount ? don.extraBaseProjectiles || 0 : 0) : projectiles(m, cfg) * m.plus(cfg, 'ProjectileCount');
  }
  if (!d.trap && !d.mine && (don.cooldown || m.somme('BASE', cfg, 'CooldownRecovery') > 0)) sortie.Cooldown = recharge(m, cfg, don, misc);
  entete.pose = pose(env, m, cfg, ctx);
  duree(env, m, cfg, don, sortie);
  if (apt.types.has(T.DetonatesAfterTime)) {
    sortie.DetonationTime = m.somme('BASE', cfg, 'DetonationTime') * m.multiplicateurDe(cfg, 'DetonationTime');
    if (don.hitRateLimitedByDetonation) sortie.ActiveEarthquakeLimit = Math.floor(m.somme('BASE', cfg, 'ActiveEarthquakeLimit', 'SkillLimit'));
  }
  // --- coûts, dont dépendent certains dégâts ajoutés
  entete.couts = couts(m, cfg, apt, T, sortie);
  sortie.ManaCostPayablePool = (sortie.ManaUnreserved || 0) + (env.joueur.mods.drapeau(null, 'EnergyShieldProtectsMana') ? sortie.EnergyShield || 0 : 0);
  if (m.drapeau(null, 'Condition:SacrificialZeal') && sortie.ManaCost) for (const b of ['Min', 'Max']) m.nouveau(`Physical${b}`, 'BASE', Math.floor(sortie.ManaCost * 0.25), 'Effet:SacrificialZeal', ModFlag.Spell);
  const intervalle = TOUCHES_REPETEES[apt.id]?.[apt.jeu]?.(env.niveau);
  if (intervalle && sortie.Duration > 0) m.nouveau('DPS', 'MORE', (Math.max(1, Math.floor(sortie.Duration / intervalle)) - 1) * 100, 'Touches répétées');
  if (apt.effet.propre) {
    const f = AVANT_DEGATS[apt.id];
    if (f) f(m, cfg, don, sortie, apt);
    else entete.nonComptes.push('propre');
  }
  if (don.explodeCorpse) {
    const vie = don.corpseLife || env.constantes.monstres.vie[env.ennemi.niveau - 1];
    const t = don.corpseExplosionDamageType || 'Physical';
    don[`${t}BonusMin`] = don[`${t}BonusMax`] = vie * (don.corpseExplosionLifeMultiplier || don.selfFireExplosionLifeMultiplier || 0);
  }
  ctx.inflige = Object.fromEntries(TYPES.map((t) => [t, !m.drapeau(cfg, `DealNo${t}`, 'DealNoDamage')]));
  ctx.conversion = tableConversion(m, cfg);

  const mains = passes(env, apt, m, don).map((p) => ({ ...p, stats: {}, etapes: {} }));
  for (const p of mains) {
    p.cfg.skillStats = p.stats;
    toucher(env, m, p, p.stats, ctx);
    vitesse(env, m, p, p.stats, ctx);
  }
  if (!mains.length) return entete;
  if (m.drapeau(null, 'OnlyFinalRepeat')) m.nouveau('DPS', 'MORE', -100 / sortie.Repeats, 'Répétitions');
  reunirVitesse(m, sortie, mains, ctx);
  const quantite = Math.max(m.somme('BASE', cfg, 'QuantityMultiplier'), 1);
  entete.cri = ctx.cri = criInfernal(env, m, ctx);
  for (const p of mains) {
    const boosts = boostAncestral(m, p, p.stats, ctx);
    critique(env, m, p, p.stats, ctx);
    degatsMain(env, m, p, p.stats, ctx, boosts);
    alterationsDeMain(env, m, p, p.stats, ctx);
    p.stats.TotalDPS = p.stats.AverageDamage * (sortie.HitSpeed || sortie.Speed || 0) * p.stats.DpsMultiplier * quantite;
  }
  const { HitSpeed, HitTime, Speed, Time, HitChance, AccuracyHitChance, ChannelTime } = sortie;
  reunir(sortie, mains, don);
  reunirAlterations(sortie, mains);
  Object.assign(sortie, { HitSpeed, HitTime, Speed, Time, HitChance, AccuracyHitChance, ChannelTime });
  sortie.showAverage = !!don.showAverage;
  sortie.AverageBurstHits = don.averageBurstHits || (sortie.Repeats > 1 ? sortie.Repeats : sortie.AverageBurstHits || 1);

  entete.duree = surLaDuree(env, m, cfg, ctx, quantite);
  totaux(env, m, ctx, mains);
  coutsParSeconde(entete.couts, m, ctx, sortie);

  const non = entete.nonComptes;
  if (d.minion && !env.creature) {
    const ids = creaturesDe(apt, env.catalogue);
    if (ids.includes(creature?.id)) entete.creature = calculerCreature(env, apt, creature.id, creature.savoir, calculerDegats, creature.partie);
    if (!ids.length) non.push(creatureAuChoix(apt) ? 'creatureAuChoix' : 'creatures');
  }
  const dec = entete.declenchement;
  if (dec?.sansSource || dec?.tropCher) non.push(dec.tropCher ? 'energie' : 'sansSource');
  else if (dec?.inconnu) non.push('declenchement');
  return {
    ...entete,
    stats: { ...sortie },
    mains: mains.map(({ main, stats, etapes }) => ({ main, stats, etapes })),
    cadence: { parSeconde: sortie.HitSpeed || sortie.Speed || 0, multiplicateur: mains[0].stats.DpsMultiplier, quantite, deuxMainsEnsemble: !!don.combinesHitsWhenDualWielding, detail: provenance(m, cfg, 'DPS') },
  };
}

/** Totems, Pièges et Mines : combien, et en combien de temps ils se posent. Rend les étapes, ou null. */
function pose(env, m, cfg, { apt, d, don, sortie }) {
  const { misc, monstres, vieTotems } = env.constantes;
  const { joueur } = env;
  const action = joueur.stats.ActionSpeedMod;
  if ((d.trap || d.mine) && !(don.trapCooldown || don.cooldown)) don.showAverage = false;
  let etapes = null;
  const vitesse = (temps, lancer, noms) => {
    const allonge = m.multiplicateurDe(cfg, lancer);
    const base = 1 / m.somme('BASE', cfg, ...temps) / (allonge > 0 ? allonge : 1);
    const parSeconde = base * m.multiplicateurDe(cfg, noms) * action;
    etapes = { base, parSeconde, detail: provenance(m, cfg, noms) };
    return parSeconde;
  };
  const nombre = (nom) => (don.trapCooldown || don.cooldown ? 1 : joueur.mods.impose(null, nom) ?? m.somme('BASE', cfg, nom) * m.multiplicateurDe(cfg, nom));
  if (d.trap) {
    sortie.TrapThrowingSpeed = Math.min(vitesse(['TrapThrowingTime'], 'SkillTrapThrowingTime', 'TrapThrowingSpeed'), misc.ServerTickRate);
    sortie.TrapThrowCount = nombre('TrapThrowCount');
    don.timeOverride = 1 / sortie.TrapThrowingSpeed / sortie.TrapThrowCount;
    const base = don.trapCooldown || don.cooldown;
    if (base) sortie.TrapCooldown = Math.ceil((base / m.multiplicateurDe(cfg, 'CooldownRecovery')) * misc.ServerTickRate) / misc.ServerTickRate;
    else if (m.somme('BASE', cfg, 'CooldownRecovery') > 0) sortie.TrapCooldown = recharge(m, cfg, don, misc);
  }
  if (d.mine) {
    sortie.MineThrowCount = nombre('MineThrowCount');
    const parSeconde = vitesse(['MineLayingTime'], 'SkillMineThrowingTime', 'MineLayingSpeed');
    sortie.MineLayingSpeed = Math.min(parSeconde / (sortie.MineThrowCount >= 1 ? 1 + (sortie.MineThrowCount - 1) * 0.1 : 1), misc.ServerTickRate);
    don.timeOverride = 1 / sortie.MineLayingSpeed / sortie.MineThrowCount / (d.trap ? sortie.TrapThrowCount : 1);
  }
  if (d.totem) {
    sortie.TotemPlacementSpeed = vitesse([d.ballista ? 'BallistaPlacementTime' : 'TotemPlacementTime'], '', 'TotemPlacementSpeed');
    sortie.TotemPlacementTime = 1 / sortie.TotemPlacementSpeed;
    sortie.ActiveTotemLimit = limiteTotems(m, cfg);
    sortie.TotemsSummoned = joueur.mods.impose(null, 'TotemsSummoned') ?? sortie.ActiveTotemLimit;
    if (apt.totem) sortie.TotemLife = arrondir(Math.floor(monstres.vieAllie[apt.totem.niveau - 1] * vieTotems[apt.totem.genre]) * m.multiplicateurDe(cfg, 'TotemLife'));
    etapes.totems = sortie.TotemsSummoned;
    etapes.vie = sortie.TotemLife;
  }
  return etapes;
}

/** Nombre de Totems que l'aptitude peut avoir en même temps. */
export const limiteTotems = (m, cfg) => m.impose(cfg, 'ActiveTotemLimit', 'ActiveBallistaLimit') ?? m.somme('BASE', cfg, 'ActiveTotemLimit', 'ActiveBallistaLimit') * m.multiplicateurDe(cfg, 'ActiveTotemLimit');

/** Durée de l'aptitude, arrondie au battement du serveur. */
function duree(env, m, cfg, don, sortie) {
  const { misc } = env.constantes;
  const base = (don.duration || 0) + m.somme('BASE', cfg, 'Duration', 'PrimaryDuration');
  if (base <= 0) return;
  let v = base * Math.max(m.multiplicateurDe(cfg, 'Duration', 'PrimaryDuration'), 0);
  if (don.debuff) v /= Math.max(misc.BuffExpirationSlowCap, env.ennemi.mods.multiplicateurDe(cfg, 'BuffExpireFaster'));
  sortie.Duration = Math.ceil(v * misc.ServerTickRate) / misc.ServerTickRate;
}
