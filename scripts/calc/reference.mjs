// Banc de comparaison avec Path of Building : builds de référence et résultats de PoB, figés dans test/fixtures/calc/
// pour que `npm test` compare notre moteur sans avoir besoin de PoB. Refait par `npm run donnees -- calcul`.
import { buildToPobXml } from '../../src/core/pob.mjs';
import { fabriquerBuilds, fabriquerBuildsEnsembles, fabriquerBuildsJoyaux, fabriquerBuildsOctrois, fabriquerBuildsRegles, fabriquerBuildsSurvie, reduireBuild } from './builds-reference.mjs';
import { lancerPob } from './pob-natif.mjs';
import { penaliteResistances } from '../../src/core/calc/personnage.mjs';
import { ENNEMIS } from '../../src/core/calc/hypotheses.mjs';
import { TYPES } from '../../src/core/calc/ennemi.mjs';

/** Résultats de PoB gardés (Modules/CalcPerform.lua et CalcDefence.lua). */
export const STATS_COMPAREES = [
  'Str', 'Dex', 'Int', 'Life', 'Mana', 'EnergyShield', 'Ward', 'Spirit', 'Armour', 'Evasion', 'Accuracy',
  'LifeReserved', 'LifeUnreserved', 'ManaReserved', 'ManaUnreserved', 'SpiritReserved', 'SpiritUnreserved', 'LowLife',
  ...['Fire', 'Cold', 'Lightning', 'Chaos'].flatMap((e) => [`${e}Resist`, `${e}ResistTotal`, `Missing${e}Resist`, `${e}ResistOverCap`]),
  'EvadeChance', 'MeleeEvadeChance', 'ProjectileEvadeChance', 'DeflectionRating', 'DeflectChance', 'DeflectEffect',
  'BlockChance', 'ProjectileBlockChance', 'SpellBlockChance', 'BlockChanceMax', 'EffectiveBlockChance', 'BlockChanceOverCap',
  'PhysicalDamageReduction', 'FireDamageReduction', 'ColdDamageReduction', 'LightningDamageReduction', 'ChaosDamageReduction', 'ArmourDefense',
  'LifeRegen', 'LifeRegenRecovery', 'LifeRegenPercent', 'ManaRegen', 'ManaRegenRecovery', 'EnergyShieldRegen', 'EnergyShieldRegenRecovery',
  'WardRegen', 'WardRegenRecovery', 'EnergyShieldRecharge', 'EnergyShieldRechargeDelay', 'LifeRecoup', 'ManaRecoup', 'EnergyShieldRecoup',
  'StunThreshold', 'AilmentThreshold', 'MovementSpeedMod', 'EffectiveMovementSpeedMod', 'ActionSpeedMod',
  'PowerChargesMax', 'FrenzyChargesMax', 'EnduranceChargesMax', 'PresenceRadius',
];

/** Survie (CalcDefence.lua, buildDefenceEstimations), contre chaque genre d'ennemi ; « inf » : ne peut pas tuer. */
export const SURVIE_COMPAREE = ['TotalEHP', 'NumberOfDamagingHits', 'TotalNumberOfHits', 'enemySkillTime', ...TYPES.flatMap((t) => [`${t}MaximumHitTaken`, `${t}DotEHP`, `${t}TotalHitPool`])];

export function construireReference(data) {
  const builds = [...fabriquerBuilds(data), ...fabriquerBuildsJoyaux(data), ...fabriquerBuildsEnsembles(data), ...fabriquerBuildsSurvie(data), ...fabriquerBuildsOctrois(data), ...fabriquerBuildsRegles(data)];
  const pob = lancerPob('reference.lua', { stats: STATS_COMPAREES, survie: SURVIE_COMPAREE, ennemis: Object.fromEntries(ENNEMIS.map((e) => [e.id, e.pob])), builds: builds.map((b) => ({ id: b.id, xml: buildToPobXml(b, data, { ensemble: b.ensemble }), penalite: penaliteResistances(b.level), ensemble: b.ensemble || 1 })) });
  // somme arrondie : les additions de PoB laissent des poussières de virgule flottante
  const net = (x) => (typeof x === 'number' ? Number(x.toFixed(6)) : x);
  const trier = (o, f = (x) => x) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, f(o[k])]));
  return {
    builds: builds.map(reduireBuild),
    pob: trier(pob, (r) => ({ niveau: r.niveau, passifs: r.passifs, ennemi: r.ennemi, conditions: r.conditions, stats: trier(r.stats, net), survie: trier(r.survie, (x) => ({ ennemi: x.ennemi, stats: trier(x.stats, net) })), objets: trier(r.objets, (x) => trier(x)), sommes: trier(r.sommes, (s) => s.map(net)) })),
  };
}
