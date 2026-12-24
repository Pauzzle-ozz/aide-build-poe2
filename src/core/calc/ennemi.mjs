// Ce que partagent les dégâts au Toucher (degats.mjs) et les dégâts sur la durée (alterations.mjs) : types de dégâts,
// Résistance de l'ennemi, provenance d'un multiplicateur.

/** Types de dégâts, dans l'ordre où le jeu les convertit. */
export const TYPES = ['Physical', 'Lightning', 'Cold', 'Fire', 'Chaos'];
export const ELEMENTS = ['Lightning', 'Cold', 'Fire'];
export const elementaire = (t) => ELEMENTS.includes(t);
export const borner = (x, min, max) => Math.max(min, Math.min(max, x));

/** Noms des dégâts qui profitent à un type (« dégâts », « dégâts de Feu », « dégâts élémentaires »). */
export const nomsDegats = (t) => ['Damage', `${t}Damage`, ...(elementaire(t) ? ['ElementalDamage'] : [])];

/** Ce qui compose un multiplicateur, pour l'expliquer : { augmentation: [...], davantage: [...] }. */
export const provenance = (m, cfg, ...noms) => ({ augmentation: m.detail('INC', cfg, ...noms), davantage: m.detail('MORE', cfg, ...noms) });

/** Résistance de l'ennemi à un type de dégâts, avant pénétration. */
export function resistanceEnnemi(env, type, cfg) {
  const { ennemi: { mods: E }, joueur, constantes: { misc } } = env;
  let r = E.impose(cfg, `${type}Resist`);
  if (r === undefined) {
    if (joueur.mods.drapeau(null, `Enemy${type}ResistEqualToYours`)) r = joueur.stats[`${type}Resist`];
    else {
      const noms = [`${type}Resist`, ...(elementaire(type) ? ['ElementalResist'] : [])];
      r = E.somme('BASE', cfg, ...noms) * Math.max(E.multiplicateurDe(cfg, ...noms), 0);
    }
  }
  return borner(r, misc.ResistFloor, misc.EnemyMaxResist);
}

/**
 * Part des dégâts sur la durée que l'ennemi reçoit : { mult, resistance, subis }. cfgSubis : pour « dégâts subis ».
 * reduction : sa réduction des dégâts physiques compte (dégâts d'une aptitude ; le Saignement, lui, l'ignore).
 */
export function effetSurLaDuree(env, type, cfg, { cfgSubis = cfg, reduction = false } = {}) {
  const { ennemi: { mods: E }, constantes: { misc } } = env;
  const noms = ['DamageTaken', 'DamageTakenOverTime', `${type}DamageTaken`, `${type}DamageTakenOverTime`, ...(elementaire(type) ? ['ElementalDamageTaken'] : [])];
  const subis = (1 + E.somme('INC', cfgSubis, ...noms) / 100) * E.plus(cfgSubis, ...noms);
  const resistance = reduction && type === 'Physical' ? borner(E.somme('BASE', null, 'PhysicalDamageReduction'), 0, misc.EnemyPhysicalDamageReductionCap) : resistanceEnnemi(env, type, cfg);
  return { mult: (1 - resistance / 100) * subis, resistance, subis };
}

/** Durée des effets néfastes sur l'ennemi : un Boss s'en débarrasse plus vite. */
export const dureeSurEnnemi = (env, cfg) => 1 / Math.max(env.constantes.misc.BuffExpirationSlowCap, env.ennemi.mods.multiplicateurDe(cfg, 'BuffExpireFaster'));
