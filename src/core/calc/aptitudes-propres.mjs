// Règles propres à certaines aptitudes, à appliquer juste avant de calculer leurs dégâts (« preDamageFunc » des données
// d'aptitudes de Path of Building). L'export en donne la liste (champ « propre » de data/calc/aptitudes.json) :
// test/calcul-aptitudes.test.mjs vérifie qu'il n'en manque pas.
//
// m : modificateurs de l'aptitude ; don : ses valeurs (temps, dégâts…) ; s : ses résultats déjà connus (Durée, Projectiles) ; apt : elle.
import { ModFlag } from './drapeaux.mjs';
import { statsEffet } from './aptitudes.mjs';

/** Phases accumulées en canalisant : le coup part après n temps d'utilisation. */
const phases = (nom, { coup = true } = {}) => (m, cfg, don) => {
  const n = m.somme('BASE', cfg, `Multiplier:${nom}`);
  don.channelTimeMultiplier = n;
  if (coup) don.hitTimeMultiplier = n;
};
const partDuTemps = (m, cfg, don) => { don.hitTimeMultiplier = don.channelTimeMultiplier = don.channelPercentOfAttackTime; };

const cyclone = (m, cfg, don, s) => {
  if (don.sandDiskSpawnInterval && don.sandDiskHitInterval && s.Duration > 0) don.hitTimeOverride = (don.sandDiskSpawnInterval * don.sandDiskHitInterval) / s.Duration;
};

/** Coups en plus, donnés plus vite que le premier : la vitesse moyenne de la série. */
function rafale(m, source, coups, plusVite) {
  const temps = 1 + (coups - 1) / (1 + (plusVite || 0) / 100);
  m.nouveau('Speed', 'MORE', (coups / temps - 1) * 100, source, ModFlag.Attack);
}

/**
 * Zones qui frappent plusieurs fois pendant leur Durée, que Path of Building compte pour une seule Touche : par aptitude, puis par
 * partie, le temps entre deux Touches (en secondes, selon le niveau). Valeurs des données d'aptitudes du jeu.
 */
export const TOUCHES_REPETEES = {
  // « Les Tornades touchent les Ennemis toutes les {0} secondes » : 0,7 s au niveau 1, 0,51 s au niveau 100
  FireRuneFireDjinn: { 2: (niveau) => 0.7 - (0.19 * (Math.min(niveau, 100) - 1)) / 99 },
};

export const AVANT_DEGATS = {
  DetonatingArrowPlayer(m, cfg, don, s, apt) {
    // l'explosion n'a lieu qu'à la dernière phase : elle les compte toutes
    if (apt.jeu > 0) m.nouveau('Multiplier:DetonatingArrowStage', 'BASE', statsEffet(apt.effet, apt.effet.jeux[0], apt.rang, apt.qualite).detonating_arrow_max_number_of_stages, 'Skill:DetonatingArrowPlayer');
    phases('DetonatingArrowStage')(m, cfg, don);
  },
  SuperchargedSlamPlayer: phases('SuperchargedSlamStage'),
  FlameblastPlayer: phases('FlameblastStage'),
  IncineratePlayer: phases('IncinerateStage', { coup: false }),
  TemperWeaponPlayer: phases('TemperWeaponStage', { coup: false }),
  SnipePlayer: partDuTemps,
  GatheringStormPlayer: partDuTemps,
  PerfectStrikePlayer: partDuTemps,
  PlasmaBlastPlayer: (m, cfg, don) => { don.channelTimeMultiplier = 1; },
  ShieldChargePlayer: (m, cfg, don) => { don.hitTimeMultiplier = don.channelTimeMultiplier = 1; },
  CyclonePlayer: cyclone,
  ArcticCyclonePlayer: cyclone,
  BonestormPlayer(m, cfg, don, s) {
    const n = m.somme('BASE', cfg, 'Multiplier:BonestormStage');
    don.hitTimeMultiplier = don.channelTimeMultiplier = Math.ceil(n / s.ProjectileCount);
    don.dpsMultiplier = n;
  },
  FlickerStrikePlayer(m, cfg, don) {
    const n = m.somme('BASE', cfg, 'AdditionalFlickersPerPowerCharge');
    don.averageBurstHits = 1 + n;
    if (n > 0) m.nouveau('Speed', 'MORE', ((1 + n) / (1 + n / (1 + don.flickerMoreSpeed / 100)) - 1) * 100, 'Skill:FlickerStrikePlayer', ModFlag.Attack);
  },
  EvisceratePlayer(m, cfg, don) {
    const n = m.somme('BASE', cfg, 'EviscerateStrikes');
    if (n <= 0) return;
    don.averageBurstHits = n;
    m.nouveau('Speed', 'MORE', (n / (1 + n / (1 + don.flickersMoreSpeed / 100)) - 1) * 100, 'Skill:EvisceratePlayer', ModFlag.Attack);
    m.nouveau('Damage', 'MORE', ((n - 1) * don.damagePerFlicker) / 2, 'Skill:EvisceratePlayer', ModFlag.Attack);
  },
  InfernalStepPlayer(m, cfg, don) {
    const n = (don.baseFlickers || 0) + m.somme('BASE', cfg, 'AdditionalFlickersPerSacrificialFlame');
    don.averageBurstHits = n;
    if (n > 1) rafale(m, 'Skill:InfernalStepPlayer', n, don.flickerMoreSpeed);
  },
  PerforatePlayer(m, cfg, don) {
    if (don.perforateDrill && don.hitTimeOverride > 0) don.averageBurstHits = Math.floor(0.8 / don.hitTimeOverride) + 1;
  },
  // la Créature explose : une part de sa Vie, en dégâts de Feu
  MinionInstability(m, cfg, don, s) {
    don.FireBonusMin = don.FireBonusMax = (s.Life || 0) * (don.selfFireExplosionLifeMultiplier || 0);
  },
  ChaosFrogExplosionPlayer(m, cfg) {
    if (m.somme('BASE', cfg, 'ToadSpawnInterval') === 0) m.nouveau('DealNoDamage', 'FLAG', true, 'Skill:ChaosFrogExplosionPlayer');
  },
};
