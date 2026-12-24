// Ce que le calcul des dégâts suppose (S19) : l'ennemi visé, et l'état du combat (Charges, « si vous avez Tué Récemment »…).
// Rien n'est supposé en silence : la page Dégâts montre ces réglages, et le joueur les change.
//
// Un réglage : { ennemi, niveau, conditions: { cle: vrai | faux }, compteurs: { cle: n }, phases: { effet: n }, sansEffets: [cles] }
//   cle : nom de la condition dans le moteur (celui de Path of Building), précédé de « ennemi: » si c'est l'ennemi qui la porte.
// optionsCalcul() en fait les options de rassembler(). `pob` : le réglage du même nom dans Path of Building, pour comparer
// (test/calcul-hypotheses.test.mjs) ; absent : il n'en a pas.

// ---------------------------------------------------------------------------------------------------- L'ennemi

const sansEffet = (n, v) => ({ n, t: 'MORE', v, source: 'Config' });
const COMMUNS_BOSS = [sansEffet('CurseEffectOnSelf', -50), sansEffet('ExposureEffectOnSelf', -50), sansEffet('SlowEffectOnSelf', -50), sansEffet('PoiseThreshold', 500)];
/** resistance : aux éléments, en % ; stabilite : % de seuil en plus avant de l'étourdir, le geler… ; niveau : le leur, s'il ne suit pas celui du personnage ; pob : enemyIsBoss. */
export const ENNEMIS = [
  { id: 'ordinaire', nom: 'Un monstre ordinaire', contre: 'un monstre ordinaire', resistance: 0, pob: 'None' },
  { id: 'boss', nom: 'Un Boss', contre: 'un Boss', resistance: 30, stabilite: 213, unique: true, pob: 'Boss' },
  { id: 'final', nom: 'Un Boss final', contre: 'un Boss final', resistance: 50, stabilite: 838, unique: true, niveau: 82, final: true, pob: 'Pinnacle' },
];
export const ENNEMI_PAR_ID = new Map(ENNEMIS.map((e) => [e.id, e]));
export const NIVEAU_ENNEMI_MAX = 85;

/** Réglages de départ : un Boss du niveau du personnage, aucune condition remplie. */
export const REGLAGES_DEPART = { ennemi: 'boss', niveau: null, conditions: {}, compteurs: {}, phases: {}, sansEffets: [] };

export const niveauEnnemi = (reglages, niveauPerso) => {
  const e = ENNEMI_PAR_ID.get(reglages.ennemi) || ENNEMIS[1];
  return Math.min(NIVEAU_ENNEMI_MAX, reglages.niveau || e.niveau || niveauPerso || 1);
};

// ---------------------------------------------------------------------------------------------------- Conditions

const c = (texte, pob, reste) => ({ texte, pob, ...reste });
/**
 * Conditions que le joueur peut remplir : texte à cocher, aussi (ce qu'elles entraînent), exclut (ce qui ne va pas avec),
 * sauf (condition du build qui l'empêche), multiplicateurs et modsEnnemi (ce qu'elles posent en plus).
 */
export const CONDITIONS = {
  // --- réserves
  LowLife: c('Votre Vie est Basse', 'conditionLowLife', { exclut: ['FullLife'] }),
  FullLife: c('Votre Vie est Pleine', 'conditionFullLife', { exclut: ['LowLife'] }),
  LowMana: c('Votre Mana est Bas', 'conditionLowMana', { exclut: ['FullMana', 'HighMana'] }),
  FullMana: c('Votre Mana est Plein', 'conditionFullMana', { exclut: ['LowMana'] }),
  HighMana: c('Votre Mana est Haut', 'conditionHighMana', { exclut: ['LowMana'] }),
  FullEnergyShield: c("Votre Bouclier d'énergie est Plein", 'conditionFullEnergyShield', { exclut: ['LowEnergyShield'] }),
  LowEnergyShield: c("Votre Bouclier d'énergie est Bas", 'conditionLowEnergyShield', { exclut: ['FullEnergyShield'] }),
  EnergyShieldRechargePastTwoSec: c("La Recharge du Bouclier d'énergie a démarré il y a moins de 2 secondes", 'conditionEnergyShieldRechargePastTwoSec'),
  MissingRunicWard: c('Il vous manque de la Sauvegarde runique', 'conditionMissingRunicWard'),
  LowRunicWard: c('Votre Sauvegarde runique est Basse', 'conditionLowRunicWard', { aussi: ['MissingRunicWard'] }),
  NoRunicWard: c("Vous n'avez plus de Sauvegarde runique", 'conditionNoRunicWard', { aussi: ['LowRunicWard', 'MissingRunicWard'] }),
  // --- ce que vous faites
  Moving: c('Vous vous déplacez', 'conditionMoving', { exclut: ['Stationary'] }),
  Stationary: c('Vous êtes stationnaire', 'conditionStationary', { exclut: ['Moving', 'Sprinting'], multiplicateurs: { StationarySeconds: 1 } }),
  Sprinting: c('Vous Sprintez', 'conditionSprinting', { exclut: ['Stationary'] }),
  Channelling: c('Vous Canalisez', 'conditionChannelling'),
  Shapeshifted: c('Vous êtes Métamorphosé', 'conditionShapeshifted'),
  ShapeshiftToAnimal: c('Vous venez de prendre une forme animale', 'conditionShapeshiftToAnimal'),
  ShapeshiftToHuman: c('Vous venez de reprendre votre forme humaine', 'conditionShapeshiftToHuman'),
  Readied: c('Vous êtes en Posture de préparation', 'conditionReadied'),
  InStealth: c('Vous êtes Furtif', 'conditionInStealth'),
  OpeningBlow: c("Le coup est un Coup d'ouverture", 'conditionOpeningBlow'),
  Empowered: c("L'Attaque est améliorée", 'conditionEmpowered'),
  Leeching: c('Vous Drainez', 'conditionLeeching'),
  LeechingLife: c('Vous Drainez de la Vie', 'conditionLeechingLife', { aussi: ['Leeching'] }),
  LeechingMana: c('Vous Drainez du Mana', 'conditionLeechingMana', { aussi: ['Leeching'] }),
  Moved2m: c("Vous vous êtes déplacé de 2 mètres pendant l'Aptitude", 'momentumDamage'),
  OnLeyline: c('Vous êtes sur une Ligne tellurique', 'onLeyline'),
  OnConsecratedGround: c('Vous êtes sur du Sol consacré', 'conditionOnConsecratedGround'),
  OnIgnitedGround: c('Vous êtes sur du Sol embrasé', 'conditionOnIgnitedGround', { aussi: ['Ignited'] }),
  OnChilledGround: c('Vous êtes sur du Sol frigorifiant', 'conditionOnChilledGround', { aussi: ['Chilled'] }),
  OnShockedGround: c('Vous êtes sur du Sol électrocutant', 'conditionOnShockedGround', { aussi: ['Shocked'] }),
  // --- ce que vous venez de faire
  CritRecently: c('Vous avez infligé une Touche critique Récemment', 'conditionCritRecently', { aussi: ['SkillCritRecently', 'CritInPast8Sec'] }),
  CritInPast8Sec: c('Vous avez infligé une Touche critique depuis moins de 8 secondes', 'conditionCritInPast8Sec'),
  KilledRecently: c('Vous avez Tué Récemment', 'conditionKilledRecently'),
  HitRecently: c('Vous avez Touché un Ennemi Récemment', 'conditionHitRecently'),
  HitMeleeRecently: c('Vous avez infligé une Touche de Mêlée Récemment', 'conditionHitMeleeRecently', { aussi: ['HitRecently'] }),
  HitProjectileRecently: c("Vous avez infligé une Touche d'Attaque à Projectiles Récemment", 'conditionHitProjectileRecently', { aussi: ['HitRecently'] }),
  UsedSkillRecently: c('Vous avez utilisé une Aptitude Récemment', 'conditionUsedSkillRecently'),
  AttackedRecently: c('Vous avez utilisé une Attaque Récemment', 'conditionAttackedRecently', { aussi: ['UsedSkillRecently'] }),
  CastSpellRecently: c('Vous avez lancé un Sort Récemment', 'conditionCastSpellRecently', { aussi: ['UsedSkillRecently'] }),
  DodgeRolledRecently: c('Vous avez effectué une Roulade Récemment', 'conditionDodgeRolledRecently'),
  BlockedRecently: c('Vous avez Bloqué Récemment', 'conditionBlockedRecently'),
  ParriedRecently: c('Vous avez Paré Récemment', 'conditionParriedRecently', { aussi: ['BlockedRecently'] }),
  BeenHitRecently: c('Vous avez été Touché Récemment', 'conditionBeenHitRecently'),
  StunnedRecently: c('Vous avez été Étourdi Récemment', 'conditionStunnedRecently', { aussi: ['BeenHitRecently'] }),
  UsedSkillFromReadyStanceRecently: c('Vous avez utilisé une Aptitude en Posture de préparation Récemment', 'conditionUsedSkillFromReadyStanceRecently', { aussi: ['UsedSkillRecently'] }),
  UsedTravelSkillRecently: c('Vous avez utilisé une Aptitude de Trajet Récemment', 'conditionUsedTravelSkillRecently', { aussi: ['UsedMovementSkillRecently', 'UsedSkillRecently'] }),
  UsedGlorySkillInPast20Sec: c('Vous avez utilisé une Aptitude de Gloire depuis moins de 20 secondes', 'conditionUsedGlorySkillInPast20Sec'),
  UsedWarcryRecently: c('Vous avez poussé un Cri de guerre Récemment', 'conditionUsedWarcryRecently', { aussi: ['UsedWarcryInPast8Seconds', 'UsedSkillRecently'] }),
  UsedWarcryInPast8Seconds: c('Vous avez poussé un Cri de guerre depuis moins de 8 secondes', 'conditionUsedWarcryInPast8Seconds'),
  TriggeredSkillRecently: c('Vous avez Déclenché une Aptitude Récemment', 'conditionTriggeredSkillRecently'),
  InfusionConsumedRecently: c('Vous avez consommé une Infusion élémentaire Récemment', 'conditionInfusionConsumedRecently'),
  GainedPowerChargeRecently: c('Vous avez gagné une Charge de pouvoir Récemment', 'conditionGainedPowerChargeRecently'),
  CastMarkRecently: c('Vous avez utilisé une Marque Récemment', 'conditionCastMarkRecently'),
  ConsumedCorpseRecently: c('Vous avez consommé un Cadavre Récemment', 'conditionConsumedCorpseRecently'),
  CollectedRemnantRecently: c('Vous avez ramassé un Reliquat Récemment', null),
  ReloadedRecently: c('Vous avez rechargé votre Arbalète Récemment', 'conditionReloadedRecently'),
  StealthBrokenRecently: c('Vous avez rompu votre Furtivité Récemment', 'conditionStealthBrokenRecently'),
  FrozenEnemyRecently: c('Vous avez Gelé un Ennemi Récemment', 'conditionFrozenEnemyRecently'),
  ChilledEnemyRecently: c('Vous avez Frigorifié un Ennemi Récemment', 'conditionChilledEnemyRecently'),
  IgnitedEnemyRecently: c('Vous avez Embrasé un Ennemi Récemment', 'conditionIgnitedEnemyRecently'),
  ShockedEnemyRecently: c('Vous avez Électrocuté un Ennemi Récemment', 'conditionShockedEnemyRecently'),
  StunnedEnemyRecently: c('Vous avez Étourdi un Ennemi Récemment', 'conditionStunnedEnemyRecently'),
  PinnedEnemyRecently: c('Vous avez Verrouillé un Ennemi Récemment', 'conditionPinnedEnemyRecently'),
  KilledShockedLast3Seconds: c('Vous avez Tué un Ennemi Électrocuté depuis moins de 3 secondes', 'conditionKilledShockedLast3Seconds'),
  AilmentConsumed: c("L'Aptitude a consommé une Altération", 'conditionAilmentConsumed'),
  IgniteConsumed: c("L'Aptitude a consommé un Embrasement", 'conditionIgniteConsumed'),
  FreezeConsumed: c("L'Aptitude a consommé un Gel", 'conditionFreezeConsumed'),
  ShockConsumed: c("L'Aptitude a consommé une Électrocution", 'conditionShockConsumed'),
  MinionsDiedRecently: c('Une de vos Créatures est morte Récemment', 'conditionMinionsDiedRecently'),
  // --- ce qui vous arrive
  Surrounded: c('Vous êtes Encerclé', 'conditionSurrounded'),
  Ignited: c('Vous êtes Embrasé', 'conditionIgnited'),
  Chilled: c('Vous êtes Frigorifié', 'conditionChilled'),
  Shocked: c('Vous êtes Électrocuté', 'conditionShocked'),
  Frozen: c('Vous êtes Gelé', 'conditionFrozen'),
  Bleeding: c('Vous Saignez', 'conditionBleeding'),
  Poisoned: c('Vous êtes Empoisonné', 'conditionPoisoned'),
  Blinded: c('Vous êtes Aveuglé', 'conditionBlinded'),
  Cursed: c('Vous êtes Maudit', null),
  // --- effets bénéfiques
  Onslaught: c('Vous avez Assaut', 'buffOnslaught'),
  ArcaneSurge: c('Vous avez Éruption arcanique', 'buffArcaneSurge'),
  UsingFlask: c('Un de vos Flacons fait effet', 'conditionUsingFlask'),
  UsingLifeFlask: c('Votre Flacon de Vie fait effet', 'conditionUsingLifeFlask', { aussi: ['UsingFlask'] }),
  UsingManaFlask: c('Votre Flacon de Mana fait effet', 'conditionUsingManaFlask', { aussi: ['UsingFlask'] }),
  UsedLifeFlaskInPast8Sec: c('Vous avez utilisé un Flacon de Vie depuis moins de 8 secondes', 'conditionUsedLifeFlaskInPast8Sec'),
  UsedManaFlaskInPast8Sec: c('Vous avez utilisé un Flacon de Mana depuis moins de 8 secondes', 'conditionUsedManaFlaskInPast8Sec'),
  NoLifeFlaskUsesLeft: c("Votre Flacon de Vie n'a plus d'utilisation", 'conditionNoLifeFlaskUsesLeft'),
  UsingCharm: c('Un de vos Charmes fait effet', 'conditionUsingCharm'),
  UsedCharmRecently: c('Vous avez utilisé un Charme Récemment', null),
  HaveTotem: c('Vous avez un Totem', 'conditionHaveTotem'),
  SummonedTotemRecently: c('Vous avez placé un Totem Récemment', 'conditionSummonedTotemRecently'),
  BannerPlanted: c('Votre Étendard est placé', 'bannerPlanted', { aussi: ['UsedGlorySkillInPast20Sec'] }),
  CompanionInPresence: c('Votre Compagnon est dans votre Présence', 'companionInPresence', { depart: true }),
  DemonForm: c('Vous êtes en Forme démoniaque', 'inDemonForm', { depart: true }),
  BlazingCritical: c("L'effet de Critiques ardents est actif", 'conditionBlazingCritical'),
  // --- l'ennemi
  'ennemi:RareOrUnique': c("L'Ennemi est Rare", 'conditionEnemyRareOrUnique'),
  'ennemi:Demon': c("L'Ennemi est un Démon", null),
  'ennemi:Slowed': c("L'Ennemi est Ralenti", null),
  'ennemi:ExitedPresenceRecently': c("L'Ennemi a quitté votre Présence Récemment", 'conditionEnemyExitedPresenceRecently'),
  'ennemi:Shocked': c("L'Ennemi est Électrocuté", 'conditionEnemyShocked'),
  'ennemi:Chilled': c("L'Ennemi est Frigorifié", 'conditionEnemyChilled'),
  'ennemi:Frozen': c("L'Ennemi est Gelé", 'conditionEnemyFrozen', { aussi: ['ennemi:Immobilised'] }),
  'ennemi:Ignited': c("L'Ennemi est Embrasé", 'conditionEnemyIgnited'),
  'ennemi:Burning': c("L'Ennemi Brûle", 'conditionEnemyBurning'),
  'ennemi:Bleeding': c("L'Ennemi Saigne", 'conditionEnemyBleeding'),
  'ennemi:Poisoned': c("L'Ennemi est Empoisonné", 'conditionEnemyPoisoned'),
  'ennemi:Electrocuted': c("L'Ennemi est Foudroyé", 'conditionEnemyElectrocuted', { aussi: ['ennemi:Immobilised'] }),
  'ennemi:HeavyStunned': c("L'Ennemi est Massivement Étourdi", 'conditionEnemyHeavyStunned', { aussi: ['ennemi:Stunned', 'ennemi:Immobilised'] }),
  'ennemi:Stunned': c("L'Ennemi est Étourdi", 'conditionEnemyStunned'),
  'ennemi:Pinned': c("L'Ennemi est Verrouillé", 'conditionEnemyPinned', { aussi: ['ennemi:Immobilised', 'ennemi:StunnedRecently'], modsEnnemi: [{ n: 'CannotEvade', t: 'FLAG', v: true, source: 'Config' }] }),
  'ennemi:Immobilised': c("L'Ennemi est Immobilisé", 'conditionEnemyImmobilised'),
  'ennemi:Dazed': c("L'Ennemi est Hébété", 'conditionEnemyDazed'),
  'ennemi:Blinded': c("L'Ennemi est Aveuglé", 'conditionEnemyBlinded'),
  'ennemi:Maimed': c("L'Ennemi est Mutilé", 'conditionEnemyMaimed'),
  'ennemi:Moving': c("L'Ennemi se déplace", 'conditionEnemyMoving'),
  'ennemi:BleedAggravated': c('Vos Saignements sont Aggravés', 'conditionBleedAggravated'),
  'ennemi:Hindered': c("L'Ennemi est Entravé", 'conditionEnemyHindered'),
  'ennemi:Intimidated': c("L'Ennemi est Intimidé", 'conditionEnemyIntimidated'),
  'ennemi:Isolated': c("L'Ennemi est Isolé", 'conditionEnemyIsolated'),
  'ennemi:LowLife': c("La Vie de l'Ennemi est Basse", 'conditionEnemyLowLife', { exclut: ['ennemi:FullLife'] }),
  'ennemi:FullLife': c("La Vie de l'Ennemi est Pleine", 'conditionEnemyFullLife', { exclut: ['ennemi:LowLife'] }),
  'ennemi:ArmourFullyBroken': c("L'Armure de l'Ennemi est complètement Brisée", 'conditionEnemyArmourBroken', {
    aussi: ['ennemi:ArmourBrokenBelowZeroMax'],
    modsEnnemi: [{ n: 'Armour', t: 'OVERRIDE', v: 0, source: 'Config', g: [{ type: 'ActorCondition', actor: 'enemy', var: 'CanArmourBreakBelowZero', neg: true }] }],
  }),
  'ennemi:Cursed': c("L'Ennemi est Maudit", 'conditionEnemyCursed'),
  'ennemi:Marked': c("L'Ennemi est Marqué", null),
  EnemyHigherLifePercent: c("L'Ennemi a une plus grande part de sa Vie que vous", 'clashCondition'),
  OpenWeaknessEnemyPresence: c('Un Ennemi avec une Faiblesse révélée est en votre Présence', 'conditionOpenWeaknessEnemyPresence'),
  EnemyHasOpenWeakness: c("L'Ennemi a une Faiblesse révélée", 'conditionEnemyHasOpenWeakness'),
  // --- forme prise par l'aptitude
  ArcLightningInfused: c("L'Aptitude a consommé une Infusion de Foudre", 'arcLightningInfused', { sauf: 'CannotConsumeInfusion' }),
  EyeOfWinterCold: c("L'Aptitude a traversé un effet de Froid", 'eyeOfWinterCold'),
  EyeOfWinterFire: c("L'Aptitude a traversé un effet de Feu", 'eyeOfWinterFire'),
  EyeOfWinterLightning: c("L'Aptitude a traversé un effet de Foudre", 'eyeOfWinterLightning'),
  TwisterCold: c("L'Aptitude a traversé un effet de Froid", 'twisterCold'),
  TwisterFire: c("L'Aptitude a traversé un effet de Feu", 'twisterFire'),
  TwisterLightning: c("L'Aptitude a traversé un effet de Foudre", 'twisterLightning'),
  CycloneCold: c("L'Aptitude a traversé un effet de Froid", null),
  CycloneFire: c("L'Aptitude a traversé un effet de Feu", null),
  CycloneLightning: c("L'Aptitude a traversé un effet de Foudre", null),
  PerfectTiming: c("L'Aptitude est relâchée avec un Timing parfait", null),
  FinalStrike: c("C'est la dernière frappe de l'enchaînement", null),
  EldritchEmpowermentSacrifice: c("Vous sacrifiez du Bouclier d'énergie à chaque Sort", 'eldritchEmpowermentSacrifice'),
};

// ---------------------------------------------------------------------------------------------------- Compteurs

const CHARGES = [['Power', 'Charges de pouvoir'], ['Frenzy', 'Charges de frénésie'], ['Endurance', "Charges d'endurance"]];
/**
 * Ce qui se compte : texte, max (nombre, ou stat du personnage qui le donne), depart (déjà compté par le moteur), suppose (le moteur choisit
 * lui-même la valeur de départ, selon le build), lit (noms lus par les effets « par
 * Charge… »), pose(n) → { conditions, multiplicateurs, mods, multiplicateursEnnemi }, essai (valeur essayée pour savoir s'il compte).
 */
export const COMPTEURS = {
  ...Object.fromEntries(CHARGES.map(([n, texte]) => [`${n}Charges`, {
    texte, max: `${n}ChargesMax`, lit: [`${n}Charge`, `Removable${n}Charge`, 'TotalCharges'], pob: [`use${n}Charges`, `override${n}Charges`],
    pose: (v) => ({ conditions: { [`Use${n}Charges`]: true }, mods: [{ n: `${n}Charges`, t: 'OVERRIDE', v, source: 'Config' }] }),
  }])),
  RageStack: { texte: 'Rage', max: 'MaximumRage', lit: ['Rage', 'RageEffect'], pob: 'multiplierRage' },
  ComboStacks: { texte: "Cumuls d'Enchaînement", max: 20, pob: 'multiplierCombo' },
  enemyDistance: { texte: "Distance de l'Ennemi, en mètres", depart: 2, min: 1, max: 12, pob: 'enemyDistance', echelle: 10, pose: (v) => ({ mods: [{ n: 'Multiplier:enemyDistance', t: 'BASE', v: v * 10 - 20, source: 'Config' }] }) },
  EnemyKilledRecently: { texte: 'Ennemis Tués Récemment', max: 50, pob: 'multiplierKilledRecently', pose: (v) => ({ conditions: { KilledRecently: true }, multiplicateurs: { EnemyKilledRecently: v } }) },
  NearbyEnemies: { texte: 'Ennemis proches de vous', max: 20, pob: 'multiplierNearbyEnemies', pose: (v) => ({ conditions: { OnlyOneNearbyEnemy: v === 1 }, multiplicateurs: { NearbyEnemies: v } }) },
  NearbyRareOrUniqueEnemies: { texte: 'Ennemis Rares ou Uniques proches de vous', max: 5, pob: 'multiplierNearbyRareOrUniqueEnemies', pose: (v) => ({ conditions: { AtMostOneNearbyRareOrUniqueEnemy: v === 1, 'ennemi:NearbyRareOrUniqueEnemy': true }, multiplicateurs: { NearbyRareOrUniqueEnemies: v, NearbyEnemies: v } }) },
  NearbyAlly: { texte: 'Alliés proches de vous', max: 20, pob: 'multiplierNearbyAlly' },
  MinionPresenceCount: { texte: 'Créatures dans votre Présence', max: 30, pob: 'multiplierMinionsInPresence' },
  SquireSkillsUsed: { texte: "Aptitudes différentes utilisées par votre Écuyer au cours des 8 dernières secondes", max: 'SquireSkillsMax', suppose: true, pob: null },
  SummonedMinion: { texte: 'Créatures invoquées', max: 30, pob: 'multiplierSummonedMinion' },
  BuriedBladesInPresence: { texte: 'Lames enfouies dans votre Présence', max: 20, pob: 'multiplierBuriedBladesInPresence' },
  WarcryUsedRecently: { texte: 'Cris de guerre poussés Récemment', max: 6, pob: 'multiplierWarcryUsedRecently', avec: 'UsedWarcryRecently', pose: (v) => ({ conditions: { UsedWarcryRecently: true, UsedWarcryInPast8Seconds: true, UsedSkillRecently: true }, mods: [{ n: 'Multiplier:WarcryUsedRecently', t: 'OVERRIDE', v, source: 'Config' }] }) },
  NonInstantSpellCastRecently: { texte: 'Sorts lancés Récemment', max: 40, pob: 'multiplierNonInstantSpellCastRecently' },
  ManaSpentRecently: { texte: 'Mana dépensé Récemment', max: 5000, pas: 50, essai: 500, pob: 'multiplierManaSpentRecently' },
  ChannellingTime: { texte: 'Secondes de Canalisation', max: 20, pob: 'multiplierChannelling', pose: (v) => ({ conditions: { Channelling: true }, multiplicateurs: { ChannellingTime: v } }) },
  PoisonAppliedRecently: { texte: 'Poisons infligés Récemment', max: 50, pob: 'multiplierPoisonAppliedRecently' },
  IgniteAppliedRecently: { texte: 'Embrasements infligés Récemment', max: 50, pob: 'multiplierIgniteAppliedRecently' },
  HazardsTriggeredPast8s: { texte: 'Périls Déclenchés au cours des 8 dernières secondes', max: 20, pob: 'multiplierHazardsTriggeredPast8s' },
  BlockedPast10Sec: { texte: 'Coups Bloqués au cours des 10 dernières secondes', max: 20, pob: 'multiplierBlockedPast10Sec' },
  BeenHitRecently: { texte: 'Touches subies Récemment', max: 20, pob: 'multiplierBeenHitRecently', pose: (v) => ({ conditions: { BeenHitRecently: true }, multiplicateurs: { BeenHitRecently: v } }) },
  DifferentAmmoFired: { texte: 'Types de Munitions tirés au cours des 10 dernières secondes', depart: 1, max: 10, pob: 'multiplierDifferentAmmoFired' },
  DifferentGrenadeFired: { texte: 'Types de Grenades tirés au cours des 10 dernières secondes', depart: 1, max: 10, pob: 'multiplierDifferentGrenadeFired' },
  SacrificialFlame: { texte: 'Cumuls de Flamme sacrificielle', depart: 3, max: 10, pob: 'multiplierSacrificialFlame' },
  ScavengedPlatingStacks: { texte: "Cumuls d'Armure de récupération", max: 20, pob: 'scavengedPlatingStacks' },
  ValourStacks: { texte: 'Vaillance de votre Étendard', max: 100, pob: 'bannerValour' },
  PurpleFlamesCount: { texte: 'Flammes pourpres ramassées', depart: 10, max: 10, pob: 'purpleFlameStacks' },
  ResonanceCount: { texte: 'Résonance de Trinité', max: 300, pas: 10, essai: 150, pob: 'configResonanceCount' },
  DemonFlameStacks: { texte: 'Cumuls de Flamme démoniaque', depart: 10, max: 100, pob: 'demonFormStacks' },
  WhirlwindStages: { texte: 'Paliers de Tourbillon', max: 4, lit: ['WhirlwindStages', 'WhirlwindStageAfterFirst'], pob: 'whirlwindStages', pose: (v) => ({ multiplicateurs: { WhirlwindStages: v, WhirlwindStageAfterFirst: v - 1 } }) },
  SigilOfPowerStage: { texte: 'Paliers du Sceau de pouvoir', depart: 1, max: 4, pob: 'sigilOfPowerStages' },
  StationarySeconds: { texte: 'Secondes passées stationnaire', max: 20, pob: 'conditionStationary', pose: (v) => ({ conditions: { Stationary: true }, multiplicateurs: { StationarySeconds: v } }) },
  GrenadeStationarySeconds: { texte: 'Secondes passées au sol par la Grenade', max: 10, pob: 'adhesiveGrenadesStationary' },
  SecondsSinceInevitableCrit: { texte: 'Secondes depuis la dernière Touche critique inévitable', depart: 10, max: 20, pob: 'SecondsSinceInevitableCrit', pose: (v) => ({ conditions: v <= 3 ? { CritRecently: true, SkillCritRecently: true } : {}, mods: [{ n: 'Multiplier:SecondsSinceInevitableCrit', t: 'OVERRIDE', v, source: 'Config' }] }) },
  IncisionConsumedRecently: { texte: 'Incisions consommées Récemment', max: 50, pob: 'incisionConsumedRecently' },
  DifferentElementalSkillUsedRecently: { texte: "Éléments d'Aptitudes différents utilisés Récemment", max: 3, pob: null },
  JaggedEdgeShards: { texte: 'Éclats de Tranchant dentelé', max: 20, pob: 'jaggedEdgeShards' },
  BossFaceBroken: { texte: 'Boss Uniques vaincus pendant la campagne', max: 20, pob: 'configBossFaceBroken' },
  'ennemi:PoisonStacks': { texte: "Poisons sur l'Ennemi", max: 50, pob: 'multiplierPoisonOnEnemy', pose: (v) => ({ conditions: { 'ennemi:Poisoned': true }, multiplicateursEnnemi: { PoisonStacks: v } }) },
  'ennemi:WitheredStack': { texte: "Cumuls de Flétrissure sur l'Ennemi", max: 10, pob: 'multiplierWitheredStackCount' },
  'ennemi:IncisionStack': { texte: "Incisions sur l'Ennemi", max: 10, pob: 'multiplierIncisionStackCount' },
  'ennemi:EnemyPresenceSeconds': { texte: "Secondes passées par l'Ennemi dans votre Présence", max: 20, pob: 'enemyMultiplierEnemyPresenceSeconds' },
};
/** Compteur que lit un effet : nom lu → clé du compteur. */
export const COMPTEUR_LU = new Map(Object.entries(COMPTEURS).flatMap(([cle, x]) => (x.lit || [cle]).map((nom) => [nom, cle])));

const cote = (cle) => (cle.startsWith('ennemi:') ? ['ennemi', cle.slice(7)] : ['joueur', cle]);

/** Valeur maximale d'un compteur pour ce personnage (0 : il ne peut pas en avoir). */
export const maxCompteur = (compteur, stats) => (typeof compteur.max === 'string' ? Math.floor(stats?.[compteur.max] || 0) : compteur.max);

/** Réglages → options de rassembler() et de creerAptitudes(). */
export function optionsCalcul(reglages = REGLAGES_DEPART, niveauPerso = 1) {
  const r = { ...REGLAGES_DEPART, ...reglages };
  const out = {
    ennemi: ENNEMI_PAR_ID.has(r.ennemi) ? r.ennemi : 'boss', niveauEnnemi: niveauEnnemi(r, niveauPerso),
    conditions: {}, conditionsEnnemi: {}, multiplicateurs: {}, multiplicateursEnnemi: {}, mods: [], modsEnnemi: [], phases: r.phases, sansEffets: r.sansEffets,
  };
  const poser = (cle, vrai) => {
    const [qui, nom] = cote(cle);
    out[qui === 'ennemi' ? 'conditionsEnnemi' : 'conditions'][nom] = vrai;
  };
  for (const [cle, n] of Object.entries(r.compteurs)) {
    const compteur = COMPTEURS[cle];
    if (!compteur || !(n > 0 || (compteur.depart && n === 0))) continue;
    const [qui, nom] = cote(cle);
    const p = compteur.pose?.(n) || (compteur.depart && { mods: [{ n: `Multiplier:${nom}`, t: 'OVERRIDE', v: n, source: 'Config' }] }) || { [qui === 'ennemi' ? 'multiplicateursEnnemi' : 'multiplicateurs']: { [nom]: n } };
    for (const [k, v] of Object.entries(p.conditions || {})) poser(k, v);
    Object.assign(out.multiplicateurs, p.multiplicateurs);
    Object.assign(out.multiplicateursEnnemi, p.multiplicateursEnnemi);
    out.mods.push(...(p.mods || []));
  }
  for (const [cle, vrai] of Object.entries(r.conditions)) {
    const condition = CONDITIONS[cle];
    if (!condition) continue;
    // décochée : seulement utile pour ce qui est supposé vrai au départ
    if (!vrai) {
      if (condition.depart) poser(cle, false);
      continue;
    }
    // empêchée par un effet du build (« ne peut pas consommer d'Infusions ») : c'est le moteur qui le voit
    if (condition.sauf) out.mods.push({ n: `Condition:${cle}`, t: 'FLAG', v: true, source: 'Config', g: [{ type: 'Condition', var: condition.sauf, neg: true }] });
    else for (const k of [cle, ...(condition.aussi || [])]) poser(k, true);
    Object.assign(out.multiplicateurs, condition.multiplicateurs);
    out.modsEnnemi.push(...(condition.modsEnnemi || []));
  }
  return out;
}

/** Les mêmes réglages dans Path of Building (onglet Configuration), ou null s'il lui en manque un. */
export function reglagesPob(reglages) {
  const r = { ...REGLAGES_DEPART, ...reglages };
  const out = { enemyIsBoss: ENNEMI_PAR_ID.get(r.ennemi).pob };
  if (r.niveau) out.enemyLevel = r.niveau;
  for (const [cle, vrai] of Object.entries(r.conditions)) {
    if (!CONDITIONS[cle]?.pob) return null;
    out[CONDITIONS[cle].pob] = cle === 'Stationary' && vrai ? 1 : vrai;
  }
  for (const [cle, n] of Object.entries(r.compteurs)) {
    const { pob, avec, echelle = 1 } = COMPTEURS[cle] || {};
    if (!pob) return null;
    if (avec) out[CONDITIONS[avec].pob] = true;
    if (Array.isArray(pob)) Object.assign(out, { [pob[0]]: true, [pob[1]]: n });
    else out[pob] = n * echelle;
  }
  return out;
}

/** Ce que l'ennemi choisi ajoute : [modificateurs de l'ennemi, multiplicateurs du joueur]. */
export function modsDeLEnnemi(id) {
  const e = ENNEMI_PAR_ID.get(id);
  if (!e?.unique) return { ennemi: [], conditions: {}, joueur: {} };
  return {
    ennemi: [...COMMUNS_BOSS, { n: 'PoiseThreshold', t: 'MORE', v: e.stabilite, source: 'Config' }, ...['Fire', 'Cold', 'Lightning'].map((t) => ({ n: `${t}Resist`, t: 'BASE', v: e.resistance, source: 'Config' }))],
    conditions: { Unique: true, RareOrUnique: true, ...(e.final ? { PinnacleBoss: true } : {}) },
    joueur: { EnemyPower: 20, WarcryPower: 20 },
    modsJoueur: [{ n: 'WarcryPower', t: 'BASE', v: 20, source: 'Config' }],
    final: !!e.final,
  };
}

/** Coche ou décoche une condition, en retirant celles qui ne vont pas avec. */
export function changerCondition(reglages, cle, vrai) {
  const conditions = { ...reglages.conditions };
  const condition = CONDITIONS[cle];
  if (vrai === !!condition?.depart) delete conditions[cle];
  else conditions[cle] = vrai;
  if (vrai) for (const x of condition?.exclut || []) delete conditions[x];
  return { ...reglages, conditions };
}
export function changerCompteur(reglages, cle, n) {
  const compteurs = { ...reglages.compteurs };
  if (n === (COMPTEURS[cle].depart || 0) && !COMPTEURS[cle].suppose) delete compteurs[cle];
  else compteurs[cle] = n;
  return { ...reglages, compteurs };
}
