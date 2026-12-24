// Lignes que l'analyseur de Path of Building ne comprend pas (PoB 0.27.0) et que le projet traduit lui-même : les plus
// fréquentes dans l'arbre et sur les affixes, et toutes celles qui touchent les défenses. Mêmes noms de modificateurs
// que PoB quand il en a un, sinon un nom du même style. À revoir à chaque mise à jour de PoB : `npm run donnees -- calcul` signale
// une ligne d'ici que PoB comprend désormais (la version de PoB passe alors devant).
//
// Écriture : gabarit (« # » = un nombre) → modificateurs ; n(i) = le i-ème nombre de la ligne, n(i, pente) sa valeur
// multipliée. skillType : numéros de SkillType dans PoB (Data/Global.lua) : 2 Sort, 89 Bannière, 251 Plante. Un effet sans chiffre utile au calcul n'a pas sa place ici : il reste « non compris » dans le rapport.
const n = (i = 1, pente = 1, constante = 0) => ({ $: [constante, i, pente] });
const mod = (nom, type, valeur, ...tags) => ({ n: nom, t: type, v: valeur, ...(tags.length ? { g: tags } : {}) });
const inc = (nom, ...tags) => [mod(nom, 'INC', n(), ...tags)];
const base = (nom, ...tags) => [mod(nom, 'BASE', n(), ...tags)];
const red = (nom, ...tags) => [mod(nom, 'INC', n(1, -1), ...tags)];
const drapeau = (nom, ...tags) => [mod(nom, 'FLAG', true, ...tags)];
const si = (nom) => ({ type: 'Condition', var: nom });
const parMultiple = (nom, div) => ({ type: 'Multiplier', var: nom, ...(div ? { div } : {}) });

export const LIGNES_MAISON = {
  // --- Défenses, réserves, seuils
  '#% increased Stun Threshold while Parrying': inc('StunThreshold', si('Parrying')),
  '#% increased Stun Threshold during Empowered Attacks': inc('StunThreshold', si('Empowered')),
  'Stun Threshold is Doubled while Blocking': [mod('StunThreshold', 'MORE', 100, si('Blocking'))],
  '#% increased Evasion Rating while Parrying': inc('Evasion', si('Parrying')),
  '#% increased speed of Recoup Effects': inc('RecoupSpeed'),
  '#% of Physical Damage prevented Recouped as Life': base('PhysicalDamagePreventedLifeRecoup'),
  '#% of Damage taken from Deflected Hits Recouped as Life': base('DeflectedDamageLifeRecoup'),
  '#% of damage Blocked is Recouped as Mana': base('BlockedDamageManaRecoup'),
  '#% reduced Armour Break taken': red('ArmourBreakTaken'),
  '+#% to all Elemental Resistances per Rune in your Equipment': base('ElementalResist', parMultiple('RunesSocketedIn')),
  '+# to maximum Life per Charm': base('Life', parMultiple('EquippedCharm')),
  '+# to Deflection Rating per # missing Energy Shield': [mod('DeflectionRating', 'BASE', n(), { type: 'PerStat', stat: 'MissingEnergyShield', div: n(2) })],
  '#% increased Mana Regeneration Rate per # Reserved Spirit': [mod('ManaRegen', 'INC', n(), { type: 'PerStat', stat: 'SpiritReserved', div: n(2) })],
  '-# seconds to base Energy Shield Recharge delay': [mod('EnergyShieldRechargeFaster', 'BASE', n(1, -1))],
  '#% faster start of Energy Shield Recharge while affected by an Archon Buff': inc('EnergyShieldRechargeFaster', si('AffectedByArchon')),
  'Regenerate #% of maximum Life per second if you have collected a Remnant Recently': base('LifeRegenPercent', si('CollectedRemnantRecently')),
  'Regenerate #% of maximum Mana per second if you have collected a Remnant Recently': base('ManaRegenPercent', si('CollectedRemnantRecently')),
  '#% increased Life Recovery rate per #% missing Unreserved Life': [mod('LifeRecoveryRate', 'INC', n(), { type: 'PerStat', stat: 'MissingUnreservedLifePercent', div: n(2) })],
  "#% increased Chance to Block if you've Blocked a Hit with a Blocking Skill Recently": inc('BlockChance', si('BlockedWithSkillRecently')),
  '#% of Damage taken from Hits bypasses Energy Shield if Energy Shield is below half': base('EnergyShieldBypassFromHits', si('EnergyShieldBelowHalf')),
  "#% reduced Slowing Potency of Debuffs on You if you've used a Charm Recently": red('SlowEffectOnSelf', si('UsedCharmRecently')),
  '#% of Physical damage taken as Lightning damage while Blocking': base('PhysicalDamageTakenAsLightning', si('Blocking')),
  'Life Leech can Overflow maximum Life': drapeau('LifeLeechOverflow'),
  '+# to Maximum Darkness': base('Darkness'),
  '#% less Damage taken of each Elemental Damage Type per matching Adaptation': ['Fire', 'Cold', 'Lightning'].map((e) => mod(`${e}DamageTaken`, 'MORE', n(1, -1), parMultiple(`${e}Adaptation`))),
  '#% reduced additional Life Loss from Corrupted Blood': red('CorruptedBloodLifeLoss'),
  '#% of Mana Recovery from Flasks also applies to Life': base('ManaFlaskAppliesToLife'),
  '#% of Life Recovery from Flasks also applies to Mana': base('LifeFlaskAppliesToMana'),

  // Artiste martial, « Voie du Poing-de-pierre » : les Gants eux-mêmes changent (src/core/poings.mjs)
  'Gloves you equip have their Base Type transformed to Fists of Stone while equipped, and': drapeau('GlovesAreFistsOfStone'),
  'their Explicit Modifiers are transformed into more powerful related Modifiers': [],
  'Ignore Attribute Requirements to equip Gloves': drapeau('IgnoreGloveAttributeRequirements'),

  // --- Passifs fréquents
  '+#% Surpassing chance to Pierce a target': base('SurpassingPierceChance'),
  'Bow Attacks have +#% Surpassing chance to fire an additional Projectile': [{ ...mod('SurpassingProjectileChance', 'BASE', n()), k: 0x800 }],
  'Projectiles have #% chance for an additional Projectile when Forking': base('ForkExtraProjectileChance'),
  'Remnants can be collected from #% further away': inc('RemnantPickupRange'),
  '#% chance for Remnants you pick up to count as picking up an additional Remnant': base('RemnantPickupTwiceChance'),
  '#% chance to create an additional Remnant': base('AdditionalRemnantChance'),
  '#% increased Damage with Ambushing Skills': inc('Damage', si('Ambushing')),
  '#% increased Critical Hit chance with Ambushing Skills': inc('CritChance', si('Ambushing')),
  '#% increased Immobilisation Buildup with Ambushing Skills': inc('EnemyImmobilisationBuildup', si('Ambushing')),
  '#% increased Glory generation': inc('GloryGeneration'),
  '#% increased Glory generation for Banner Skills': inc('GloryGeneration', { type: 'SkillType', skillType: 89 }),
  '#% increased Impale Magnitude': inc('ImpaleEffect'),
  '#% Surpassing chance to extract an additional Impale': base('SurpassingImpaleExtractChance'),
  'You can apply +# Maximum Impales on targets': base('ImpaleStacksMax'),
  '#% increased Archon Buff duration': inc('ArchonDuration'),
  '#% increased effect of Archon Buffs on you': inc('ArchonEffect'),
  'Archon recovery period expires #% faster': inc('ArchonRecoveryRate'),
  'Debuffs you inflict have #% increased Slow Magnitude': inc('SlowMagnitude'),
  '#% increased Pin Duration': inc('PinDuration'),
  '#% increased Magnitude of Daze': inc('DazeMagnitude'),
  '#% increased Daze Duration': inc('DazeDuration'),
  '#% increased Hinder Duration': inc('HinderDuration'),
  '#% increased Armour Break Duration': inc('ArmourBreakDuration'),
  '#% increased Electrocution Duration': inc('EnemyElectrocuteDuration'),
  '#% increased Jagged Ground Duration': inc('JaggedGroundDuration'),
  '#% increased Elemental Infusion duration': inc('ElementalInfusionDuration'),
  '+# to maximum number of Elemental Infusions': base('ElementalInfusionMax'),
  '#% increased Parry Hit Area of Effect': inc('AreaOfEffect', { type: 'SkillName', skillName: 'Parry' }),
  '#% increased Skill Effect Duration for Plant Skills': inc('Duration', { type: 'SkillType', skillType: 251 }),
  '+# maximum stacks of Puppet Master': base('PuppetMasterStacksMax'),
  '#% increased Effect of Puppet Master': inc('PuppetMasterEffect'),
  '#% Surpassing Chance to gain a Puppet Master stack whenever you use a Command Skill': base('SurpassingPuppetMasterChance'),
  '#% chance when you gain a Power Charge to gain an additional Power Charge': base('AdditionalPowerChargeChance'),
  '#% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge': base('AdditionalFrenzyChargeChance'),
  '#% chance when you gain an Endurance Charge to gain an additional Endurance Charge': base('AdditionalEnduranceChargeChance'),
  '#% chance to build an additional Combo on Hit': base('AdditionalComboChance'),
  '#% Chance to build an additional Combo on Hit': base('AdditionalComboChance'),
  '#% increased damage against Undead enemies': inc('Damage', { type: 'ActorCondition', actor: 'enemy', var: 'Undead' }),
  '#% increased damage against Demons': inc('Damage', { type: 'ActorCondition', actor: 'enemy', var: 'Demon' }),
  'Critical Hits Break #% increased Armour': inc('ArmourBreakEffect', { type: 'Condition', var: 'CriticalStrike' }),
  '#% chance to Maim on Hit': base('MaimChance'),
  'Attacks have #% chance to Maim on Hit': [{ ...mod('MaimChance', 'BASE', n()), f: 1 }],

  // --- Compétences à usage limité (Pièges, Fissures, Disques de sable…)
  '#% Surpassing Chance to create an additional Fissure': base('SurpassingFissureChance'),
  '#% Surpassing Chance for Fissures to Branch an additional time': base('SurpassingFissureBranchChance'),
  'Hazards have #% Surpassing Chance to Rearm': base('SurpassingHazardRearmChance'),
  'Traps have #% Surpassing Chance to Rearm': base('SurpassingTrapRearmChance'),
  '#% increased Sand Disk Travel Distance': inc('SandDiskTravelDistance'),
  'Sand Disks have #% increased Area of Effect': inc('SandDiskAreaOfEffect'),
  '+# to Buried Blade Limit': base('BuriedBladeLimit'),

  // --- Ombres et Offrandes : créatures à part, comptées avec elles (S20)
  'Shades have #% increased maximum Life': inc('ShadeLife'),
  '#% increased damage with Shades': inc('ShadeDamage'),
  '#% increased Shade duration': inc('ShadeDuration'),
  '+# to Shade Limit': base('ShadeLimit'),
  'Offerings have #% increased Maximum Life': inc('OfferingLife'),
  'Offerings have #% reduced Maximum Life': red('OfferingLife'),

  // --- Flacons, coûts
  '#% increased Mana Cost Efficiency of Spells': inc('ManaCostEfficiency', { type: 'SkillType', skillType: 2 }),
  '#% increased Mana Cost Efficiency if you have Dodge Rolled Recently': inc('ManaCostEfficiency', si('DodgeRolledRecently')),
  '#% more Recovery if used while on Low Mana': [mod('FlaskManaRecoveryLowMana', 'MORE', n())],
  'Recover # Life when Used': base('LifeOnCharmUse'),
  'Recover # Mana when Used': base('ManaOnCharmUse'),
  'Grants #% of Life Recovery to Minions': base('FlaskLifeRecoveryToMinions'),
  '#% Chance to gain a charge when you kill an enemy': base('FlaskChargeOnKillChance'),
  'Removes #% of Life Recovered from Mana when used': base('FlaskLifeRecoveryFromMana'),
  'Removes #% of Mana Recovered from Life when used': base('FlaskManaRecoveryFromLife'),
};
