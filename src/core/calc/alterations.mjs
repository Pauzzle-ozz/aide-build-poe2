// Altérations et dégâts sur la durée (moteur de calcul, S20). Suit Modules/CalcOffence.lua de Path of Building.
//
//   alterationsDeMain(env, m, p, s, ctx) : une main ou un Sort — chances d'infliger, dégâts et durée du Saignement, du
//     Poison et de l'Embrasement, Électrocution et Refroidissement, ce qu'une Touche ajoute vers le Gel, l'Électrocution
//     (accumulation), l'Étourdissement et l'Immobilisation. Écrit dans s, et dans p.etapes.alterations.
//   reunirAlterations(sortie, mains, don) : les deux mains.
//   surLaDuree(env, m, cfg, ctx, quantite) : dégâts sur la durée de l'aptitude elle-même, Sols, Putréfaction.
//   totaux(env, m, cfg, ctx, mains) : Mise à mort et total par seconde.
// Noms des stats : ceux de PoB (IgniteDPS, PoisonDuration…).
import { KeywordFlag, ModFlag, et, ou, sans } from './drapeaux.mjs';
import { TYPES, borner, dureeSurEnnemi, effetSurLaDuree, elementaire, nomsDegats, provenance } from './ennemi.mjs';

/** Altérations qui infligent des dégâts. */
export const ALTERATIONS_DEGATS = ['Bleed', 'Poison', 'Ignite'];
/** États que des Touches font monter peu à peu. */
export const ACCUMULATIONS = ['Freeze', 'Electrocute', 'HeavyStun', 'Pin'];
const ELEMENTAIRES = ['Shock', 'Ignite', 'Chill', 'Freeze'];
const minuscule = (a) => a.toLowerCase();

/** Calcule f() comme pour un coup ordinaire, ou comme pour une Touche critique. */
function selonCritique(cfg, crit, f) {
  const avant = cfg.skillCond.CriticalStrike;
  cfg.skillCond.CriticalStrike = crit;
  const r = f();
  cfg.skillCond.CriticalStrike = avant;
  return r;
}

/** L'altération suit-elle les dégâts de ce type ? */
function peutInfliger(m, cfg, ctx, alteration, type, dOrigine) {
  if (!ctx.inflige[type] || !permise(ctx, alteration)) return false;
  const tous = ELEMENTAIRES.includes(alteration) && m.drapeau(cfg, 'AllDamageContributesToElementalAilments');
  if (tous || dOrigine?.[type]) return !m.drapeau(cfg, `${type}Cannot${alteration}`, `Cannot${alteration}`);
  return m.drapeau(cfg, `${type}Can${alteration}`, `Can${alteration}`);
}
/** Certaines aptitudes ne touchent pas vraiment, mais infligent une altération précise. */
const permise = ({ d, apt }, alteration) => !d.fakeHit || apt.alterationSansTouche === alteration;

/** Dégâts qui comptent pour une altération : { ordinaire: [min, max, moyenne reçue], critique: idem, types }. */
function dOu(m, cfg, ctx, p, s, alteration, dOrigine) {
  const critiques = !m.drapeau(cfg, 'AilmentsAreNeverFromCrit');
  const out = { ordinaire: [0, 0, 0], critique: [0, 0, 0], recuOrdinaire: [0, 0], recuCritique: [0, 0], types: [] };
  for (const t of TYPES) {
    // « vos Touches critiques peuvent… » : les coups ordinaires, eux, ne le font pas
    const [auCoup, auCritique] = [false, true].map((crit) => selonCritique(cfg, crit, () => peutInfliger(m, cfg, ctx, alteration, t, dOrigine)));
    if (!auCoup && !auCritique) continue;
    const plus = m.plus(cfg, `${t}${alteration}Buildup`);
    const e = p.etapes.types[t] || {};
    const mult = (e.ordinaire || e.critique)?.ennemi?.mult ?? 1;
    for (const [cle, recu, etape, nom, moyenne] of [['ordinaire', 'recuOrdinaire', e.ordinaire, 'Hit', `${t}HitAverage`], ['critique', 'recuCritique', e.critique, 'Crit', `${t}CritAverage`]]) {
      if (cle === 'critique' ? !critiques || !auCritique : !auCoup) continue;
      const impose = m.impose(cfg, `${alteration}${t}${nom}Damage`);
      const [min, max] = impose !== undefined ? [impose, impose] : etape?.inflige || [0, 0];
      out[cle][0] += min * plus;
      out[cle][1] += max * plus;
      out[cle][2] += (impose ?? s[moyenne] ?? 0) * plus;
      out[recu][0] += min * plus * mult;
      out[recu][1] += max * plus * mult;
      if (max && !out.types.includes(t)) out.types.push(t);
    }
  }
  return out;
}
const milieu = ([min, max]) => (min + max) / 2;

/** Chances d'infliger Saignement et Poison (fixes), Embrasement et Électrocution (selon les dégâts). */
function chances(env, m, cfg, ctx, p, s, seuil) {
  const { ennemi: { mods: E }, constantes: { jeu, alterations } } = env;
  const { d, sortie } = ctx;
  const out = {};
  for (const a of ['Bleed', 'Poison']) {
    const noms = [`${a}Chance`, 'AilmentChance'];
    const possible = d.hit && permise(ctx, a) && !m.drapeau(cfg, `Cannot${a}`);
    const calcul = () => Math.min(100, m.impose(cfg, `${a}Chance`) ?? (m.somme('BASE', cfg, ...noms) + E.somme('BASE', null, `Self${a}Chance`)) * m.multiplicateurDe(cfg, ...noms));
    out[a] = possible ? [selonCritique(cfg, false, calcul), selonCritique(cfg, true, calcul)] : [0, 0];
    if (possible) out[a].detail = { ajouts: m.detail('BASE', cfg, ...noms), ...provenance(m, cfg, ...noms) };
  }
  const c = s.CritChance / 100;
  for (const a of ['Ignite', 'Shock']) {
    const noms = [`Enemy${a}Chance`, 'AilmentChance'];
    const source = dOu(m, cfg, ctx, p, s, a, alterations[a].ScalesFrom);
    const [hit, crit] = a === 'Shock' ? [milieu(source.recuOrdinaire), milieu(source.recuCritique)] : [milieu(source.ordinaire), milieu(source.critique)];
    const calcul = (degats) => ((degats / seuil) * jeu[`${a}ChanceMultiplier`] + m.somme('BASE', cfg, ...noms) + E.somme('BASE', null, `Self${a}Chance`))
      * (1 + (m.somme('INC', cfg, ...noms) + E.somme('INC', null, `Self${a}Chance`)) / 100) * m.plus(cfg, ...noms) * E.plus(null, `Self${a}Chance`);
    let l = [calcul(hit), calcul(crit)];
    if (a === 'Ignite') {
      // chaque Touche rend la cible plus inflammable un moment : les coups précédents comptent aussi
      const parSeconde = (s.HitChance / 100) * (sortie.HitSpeed || sortie.Speed || 0) * s.DpsMultiplier;
      const autres = (l[0] * (1 - c) + l[1] * c) * Math.max(parSeconde * jeu.BaseFlammabilityDuration - 1, 0);
      l = l.map((x) => x + autres);
    }
    out[a] = d.hit && permise(ctx, a) && !m.drapeau(cfg, `Cannot${a}`) ? l.map((x) => Math.min(100, x)) : [0, 0];
    out[a].detail = { ajouts: m.detail('BASE', cfg, ...noms), ...provenance(m, cfg, ...noms) };
  }
  const froid = dOu(m, cfg, ctx, p, s, 'Chill', alterations.Chill.ScalesFrom);
  out.Chill = froid.ordinaire[2] > seuil / jeu.ChillEffectMultiplier ? [100, 100] : [0, 0];
  return out;
}

/** Saignement, Poison ou Embrasement d'une main. */
function alterationDegats(env, m, p, s, ctx, a, type, chance) {
  const { ennemi: { mods: E }, joueur, constantes: { misc, alterations } } = env;
  const { apt, d, don, sortie } = ctx;
  const { cfg } = p;
  if (m.drapeau(cfg, 'DealNoDamageOverTime') || !ctx.inflige[type] || chance[0] + chance[1] <= 0) return null;
  const nom = minuscule(a);
  const cfgDuree = {
    ...apt.cfg,
    flags: ou(ModFlag.Dot, ModFlag.Ailment, et(cfg.flags, ModFlag.WeaponMask), et(cfg.flags, ModFlag.Melee) ? ModFlag.MeleeHit : 0, et(cfg.flags, ModFlag.Weapon1H)),
    keywordFlags: ou(sans(cfg.keywordFlags, KeywordFlag.Hit), KeywordFlag[a], KeywordFlag.Ailment, KeywordFlag[`${type}Dot`]),
    skillCond: Object.assign(Object.create(cfg.skillCond), { CriticalStrike: true }),
    ...(a === 'Bleed' && don.aggravateBleedingOnHitChance >= 100 ? { overrideCond: { BleedAggravated: true } } : {}),
  };
  const c = s.CritChance / 100;
  const parTouche = (chance[0] * (1 - c) + chance[1] * c) / 100;
  s[`${a}ChancePerHit`] = parTouche * 100;

  // --- cumuls : une seule à la fois, sauf si un effet les laisse se cumuler
  const nuage = a === 'Poison' && d.gasCloudPoison;
  const necrotique = a === 'Poison' && d.necroticPoison;
  let max = 1;
  const cumulable = !nuage && (necrotique || m.drapeau(apt.cfg, `${a}CanStack`));
  if (necrotique) max = Infinity;
  else if (cumulable) max = m.impose(cfg, `${a}Stacks`) ?? (1 + m.somme('BASE', cfg, `${a}Stacks`)) * m.plus(cfg, `${a}Stacks`);
  const genre = elementaire(type) ? 'Elemental' : type;
  const dureeAptitude = don[`${nom}DurationIsSkillDuration`];
  const rythme = (m.multiplicateurDe(cfg, `${a}Faster`) + E.somme('INC', null, `Self${a}Faster`) / 100) / m.multiplicateurDe(cfg, `${a}Slower`);
  const base = (dureeAptitude && don.duration) || (joueur.mods.impose(null, `${a}DurationBase`) ?? misc[`${a}DurationBase`]);
  const nomsDuree = [`Enemy${a}Duration`, 'EnemyAilmentDuration', `Enemy${genre}AilmentDuration`, 'DamagingAilmentDuration', ...(dureeAptitude ? ['Duration'] : [])];
  const multDuree = Math.max(m.multiplicateurDe(cfgDuree, ...nomsDuree) * E.multiplicateurDe(null, `Self${a}Duration`, 'SelfAilmentDuration', `Self${genre}AilmentDuration`), 0);
  const duree = ((base * multDuree) / rythme) * dureeSurEnnemi(env, apt.cfg);
  s[`${a}Duration`] = duree;
  let cumuls = (s.HitChance / 100) * parTouche * s.DpsMultiplier;
  const parSeconde = sortie.HitSpeed || sortie.Speed || 0;
  if (nuage) cumuls = 1;
  else if (!don.triggeredOnDeath) {
    const recharge = s.Cooldown ?? (p.main && parSeconde > 0 ? 0 : sortie.Cooldown);
    if (recharge) cumuls *= duree / Math.max(recharge, s.HitTime || s.Time || 0);
    else if (parSeconde > 0) cumuls *= duree * parSeconde;
    if (d.totem) cumuls *= sortie.TotemsSummoned;
    const regle = necrotique ? 0 : E.somme('BASE', null, `Multiplier:${a}Stacks`);
    if (regle > 0) cumuls = regle;
  }
  if (cumuls <= 1 && !don.triggeredOnDeath) m.nouveau(`Condition:Single${a}`, 'FLAG', true, 'Base');
  const potentiel = cumuls / max;
  // quand la cible porte déjà l'altération, seule la plus forte compte : on tire plus souvent un gros coup
  const tirage = potentiel > 1 ? (cumuls - (max - 1) / 2) / (cumuls + 1) : 0.5;

  // --- dégâts
  const source = dOu(m, cfg, ctx, p, s, a, alterations[a].ScalesFrom);
  const tire = ([min, x]) => min + (x - min) * tirage;
  const critique = 1 - (1 - c) ** Math.max(potentiel, 1);
  const moyenne = (pc, hit, crit) => {
    const [h, k] = [chance[0] * (1 - pc), chance[1] * pc];
    return h + k > 0 ? (hit * h + crit * k) / (h + k) : 0;
  };
  const intensite = m.multiplicateurDe(cfgDuree, 'AilmentMagnitude');
  const pct = misc[`${a}PercentBase`] * intensite;
  const degatsSource = moyenne(critique, tire(source.ordinaire), tire(source.critique));
  const valeur = degatsSource * pct;
  if (!(valeur > 0)) return null;
  const subi = m.drapeau(cfg, `${a}ToChaos`) ? 'Chaos' : m.drapeau(cfg, `${a}ToFire`) ? 'Fire' : type;
  const ennemi = effetSurLaDuree(env, subi, cfgDuree);
  const effet = m.multiplicateurDe(cfgDuree, 'AilmentEffect');
  const actifs = Math.min(cumuls, max);
  const une = valeur * effet * rythme;
  s[`${a}DPSUnmitigated`] = une * actifs;
  s[`${a}DPS`] = Math.min(une * actifs * ennemi.mult, misc.DotDpsCap);
  s[`${a}StacksMax`] = max;
  s[`${a}Stacked`] = cumulable;
  s[`${a}Damage`] = s[`${a}DPS`] * duree;
  s[`${a}UnmitigatedDamage`] = moyenne(c, milieu(source.ordinaire), milieu(source.critique)) * pct * effet * rythme * duree;
  const sol = { Ignite: ['IgniteDpsAsBurningGround', 'BurningGroundDPS'], Poison: ['PoisonDpsAsCausticGround', 'CausticGroundDPS'] }[a];
  if (sol) {
    const part = Math.max(m.maximum(null, sol[0]) || 0, E.maximum(null, sol[0]) || 0);
    if (part > 0) s[sol[1]] = Math.min((une * ennemi.mult * part) / 100, misc.DotDpsCap);
  }
  return {
    parSeconde: s[`${a}DPS`], duree, chance: parTouche * 100, chances: chance, detailChance: chance.detail, source: degatsSource, types: source.types, base: misc[`${a}PercentBase`], intensite, effet, rythme,
    cumuls: actifs, cumulsMax: max, cumulable, ennemi: { ...ennemi, type: subi }, dureeBase: base, multDuree,
    detail: provenance(m, cfgDuree, 'AilmentMagnitude'), detailDuree: provenance(m, cfgDuree, ...nomsDuree), detailRythme: provenance(m, cfg, `${a}Faster`),
  };
}

/** Électrocution et Refroidissement : ils n'infligent pas de dégâts, leur intensité dépend du coup. */
function alterationSansDegats(env, m, cfg, ctx, p, s, a, chance, seuil) {
  const { ennemi: { mods: E }, constantes: { jeu, alterations, sansDegats } } = env;
  if (chance[0] + chance[1] <= 0) return null;
  const c = s.CritChance / 100;
  const [h, k] = [chance[0] * (1 - c), chance[1] * c];
  const source = dOu(m, cfg, ctx, p, s, a, alterations[a].ScalesFrom);
  const degats = h + k > 0 ? ((source.ordinaire[2] * h + source.critique[2] * k) / (h + k)) * m.plus(cfg, `${a}AsThoughDealing`) : 0;
  if (!(degats > 0)) return null;
  const nomsDuree = [`Enemy${a}Duration`, 'EnemyElementalAilmentDuration', 'EnemyAilmentDuration'];
  const nomsSubis = [`Self${a}Duration`, 'SelfElementalAilmentDuration', 'SelfAilmentDuration'];
  const duree = sansDegats[a].duration * (1 + (m.somme('INC', cfg, ...nomsDuree) + E.somme('INC', null, ...nomsSubis)) / 100) * m.plus(cfg, ...nomsDuree) * E.plus(null, ...nomsSubis) * dureeSurEnnemi(env, ctx.apt.cfg);
  const effet = m.multiplicateurDe(cfg, `Enemy${a}Magnitude`, 'AilmentMagnitude') * E.multiplicateurDe(cfg, `Self${a}Magnitude`, 'AilmentMagnitude');
  const parTouche = h + k;
  Object.assign(s, { [`${a}Chance`]: parTouche, [`${a}Duration`]: duree, [`${a}EffectMod`]: effet });
  // Électrocution : une intensité de base ; Refroidissement : selon les dégâts, entre un minimum et un maximum
  const max = m.impose(null, `${a}Max`) ?? sansDegats[a].max;
  const intensite = a === 'Shock' ? sansDegats.Shock.default * effet : Math.max((jeu.ChillEffectMultiplier * degats * effet) / seuil, sansDegats.Chill.min * effet);
  return { chance: parTouche, chances: chance, detailChance: chance.detail, duree, intensite: Math.min(Math.floor(intensite), max), effet, types: source.types, detail: provenance(m, cfg, `Enemy${a}Magnitude`, 'AilmentMagnitude'), detailDuree: provenance(m, cfg, ...nomsDuree) };
}

/** Gel, Électrocution, Étourdissement Lourd, Immobilisation : part de la jauge remplie par une Touche, en moyenne (en %). */
function accumulation(env, m, cfg, ctx, p, s, a) {
  const { ennemi: { mods: E, niveau }, constantes: { jeu, accumulations, monstres } } = env;
  if (!ctx.d.hit || ctx.d.fakeHit || m.drapeau(cfg, `Cannot${a}`)) return 0;
  const autres = { HeavyStun: ['EnemyStunThreshold'], Freeze: ['EnemyAilmentThreshold'], Electrocute: ['EnemyAilmentThreshold'] }[a] || [];
  const seuil = Math.floor(monstres.seuilAccumulation[niveau - 1] * E.multiplicateurDe(null, 'PoiseThreshold', `${a}Threshold`, ...autres));
  const source = dOu(m, cfg, ctx, p, s, a, accumulations[a].ScalesFrom);
  const critiques = !m.drapeau(cfg, 'AilmentsAreNeverFromCrit');
  const degats = critiques ? source.ordinaire[2] * (1 - s.CritChance / 100) + (source.critique[2] * s.CritChance) / 100 : source.ordinaire[2];
  const inc = m.somme('INC', cfg, ...(m.drapeau(cfg, `PinBuildupInsteadOf${a}Buildup`) ? [] : [`Enemy${a}Buildup`]), 'EnemyImmobilisationBuildup');
  const plus = m.plus(cfg, `Enemy${a}Buildup`, 'EnemyImmobilisationBuildup') * E.multiplicateurDe(null, `${a}Buildup`, 'ImmobilisationBuildup', ...(a === 'HeavyStun' ? ['StunBuildup'] : []));
  return (jeu[`${a}DamageScale`] / seuil) * (1 + inc / 100) * plus * 100 * degats;
}

export function alterationsDeMain(env, m, p, s, ctx) {
  const { ennemi: { mods: E, niveau }, constantes: { alterations, monstres } } = env;
  const { cfg } = p;
  const e = (p.etapes.alterations = {});
  const seuil = monstres.seuilAlteration[niveau - 1] * E.multiplicateurDe(null, 'EnemyAilmentThreshold');
  const c = chances(env, m, cfg, ctx, p, s, seuil);
  for (const a of ALTERATIONS_DEGATS) {
    const type = alterations[a].DamageType;
    // « vos dégâts de Feu peuvent faire Saigner » quand les dégâts physiques sont interdits
    const types = ctx.inflige[type] ? [type] : TYPES.filter((t) => m.drapeau(ctx.apt.cfg, `${t}Can${a}`));
    for (const t of types) {
      const r = alterationDegats(env, m, p, s, ctx, a, t, c[a]);
      if (r) e[a] = r;
    }
  }
  for (const a of ['Shock', 'Chill']) {
    const r = alterationSansDegats(env, m, cfg, ctx, p, s, a, c[a], seuil);
    if (r) e[a] = r;
  }
  for (const a of ACCUMULATIONS) {
    const v = accumulation(env, m, cfg, ctx, p, s, a);
    s[`${a}BuildupAvg`] = v;
    if (v > 0) e[a] = { parTouche: v, detail: provenance(m, cfg, `Enemy${a}Buildup`, 'EnemyImmobilisationBuildup') };
  }
}

/** Deux mains : l'altération la plus forte est celle qui compte ; le reste en moyenne. */
export function reunirAlterations(sortie, mains) {
  const l = mains.map((x) => x.stats);
  if (l.length < 2) return; // reunir() a déjà tout pris
  const [a, b] = l;
  for (const x of ALTERATIONS_DEGATS) {
    const k = `${x}DPS`;
    if (a[k] === undefined && b[k] === undefined) continue;
    const max = Math.max(a[`${x}StacksMax`] || 1, b[`${x}StacksMax`] || 1);
    const p = 1 / max;
    for (const nom of [k, `${k}Unmitigated`]) sortie[nom] = a[nom] !== undefined && b[nom] !== undefined ? Math.max(a[nom], b[nom]) * p + Math.min(a[nom], b[nom]) * (1 - p) : a[nom] ?? b[nom];
    // altérations qui se cumulent : chaque main y met sa part
    if (a[`${x}Stacked`] || b[`${x}Stacked`]) sortie[k] = ((a[k] || 0) + (b[k] || 0)) / 2;
    for (const nom of ['Duration', 'StacksMax', 'Stacked', 'UnmitigatedDamage']) sortie[x + nom] = (b[x + nom] ?? a[x + nom]);
    sortie[`${x}ChancePerHit`] = ((a[`${x}ChancePerHit`] || 0) + (b[`${x}ChancePerHit`] || 0)) / 2;
    sortie[`${x}Damage`] = sortie[k] * sortie[`${x}Duration`];
  }
  for (const nom of ['BurningGroundDPS', 'CausticGroundDPS']) if (a[nom] || b[nom]) sortie[nom] = b[nom] ?? a[nom];
  for (const x of ['Shock', 'Chill']) for (const nom of ['Chance', 'Duration', 'EffectMod']) if (a[x + nom] !== undefined || b[x + nom] !== undefined) sortie[x + nom] = ((a[x + nom] || 0) + (b[x + nom] || 0)) / 2;
  for (const x of ACCUMULATIONS) sortie[`${x}BuildupAvg`] = ((a[`${x}BuildupAvg`] || 0) + (b[`${x}BuildupAvg`] || 0)) / 2;
}

/** Dégâts sur la durée de l'aptitude elle-même (Sols, nuages, faisceaux…). Rend les étapes. */
export function surLaDuree(env, m, cfg, ctx, quantite) {
  const { ennemi: { mods: E }, joueur, constantes: { misc }, catalogue: { types: T } } = env;
  const { apt, d, don, sortie } = ctx;
  const etapes = { types: {} };
  sortie.TotalDotInstance = 0;
  sortie.TotalDot = 0;
  const possible = !m.drapeau(cfg, 'DealNoDamageOverTime');
  const multiplicateurDuree = (M, c, t) => M.impose(c, 'DotMultiplier') ?? M.somme('BASE', c, 'DotMultiplier', `${t}DotMultiplier`);

  // --- Putréfaction
  if (possible && don.decay && ctx.inflige.Chaos) {
    const c = { ...cfg, flags: ModFlag.Dot, keywordFlags: ou(sans(cfg.keywordFlags, KeywordFlag.Hit), KeywordFlag.ChaosDot) };
    const ennemi = effetSurLaDuree(env, 'Chaos', c, { cfgSubis: null });
    sortie.DecayDPS = don.decay * m.multiplicateurDe(c, 'Damage', 'ChaosDamage') * (1 + multiplicateurDuree(m, c, 'Chaos') / 100) * ennemi.mult;
    etapes.putrefaction = { parSeconde: sortie.DecayDPS, base: don.decay, ennemi, detail: provenance(m, c, 'Damage', 'ChaosDamage') };
  }
  // --- Sol en feu laissé par le personnage
  const sol = joueur.mods.somme('BASE', null, 'DropsBurningGround');
  if (possible && sol > 0 && ctx.inflige.Fire) {
    const c = { flags: ModFlag.Dot, keywordFlags: KeywordFlag.FireDot };
    const v = sol * joueur.mods.multiplicateurDe(c, ...nomsDegats('Fire')) * (1 + multiplicateurDuree(joueur.mods, c, 'Fire') / 100) * effetSurLaDuree(env, 'Fire', c, { cfgSubis: { flags: ModFlag.Dot } }).mult;
    if (!(sortie.BurningGroundDPS >= v)) sortie.BurningGroundDPS = v;
  }

  // --- l'aptitude
  let flags = ou(ModFlag.Dot, cfg.flags);
  for (const [f, cle] of [['Area', 'dotIsArea'], ['Projectile', 'dotIsProjectile'], ['Spell', 'dotIsSpell'], ['Attack', 'dotIsAttack'], ['Hit', 'dotIsHit']]) if (!don[cle]) flags = sans(flags, ModFlag[f]);
  const base = { ...cfg, flags, keywordFlags: sans(cfg.keywordFlags, KeywordFlag.Hit) };
  const subis = { ...base, flags: sans(flags, ModFlag.Spell) };
  for (const t of TYPES) {
    // certaines aptitudes infligent plus aux cibles en Putréfaction
    const valeur = ctx.inflige[t] && possible ? (don[`${t}Dot`] || 0) + (don[`${t}DotIfDecay`] || 0) * (env.decomposition?.part || 0) : 0;
    if (!(valeur > 0)) continue;
    const c = { ...base, keywordFlags: ou(base.keywordFlags, KeywordFlag[`${t}Dot`]) };
    const ennemi = effetSurLaDuree(env, t, c, { cfgSubis: subis, reduction: true });
    const noms = nomsDegats(t);
    let inc = m.somme('INC', c, ...noms);
    if (m.drapeau(null, 'dotIsHeraldOfAsh')) inc -= m.somme('INC', cfg, ...noms);
    const plus = m.plus(c, ...noms);
    const mult = multiplicateurDuree(m, c, t);
    const aura = apt.types.has(T.Aura) && !apt.types.has(T.RemoteMined) ? m.multiplicateurDe(c, 'AuraEffect') * m.multiplicateurDe(cfg, 'Magnitude') : 1;
    const total = valeur * (1 + inc / 100) * plus * (1 + mult / 100) * aura * ennemi.mult;
    sortie[`${t}Dot`] = total;
    sortie.TotalDotInstance = Math.min(sortie.TotalDotInstance + total, misc.DotDpsCap);
    etapes.types[t] = { base: valeur, augmentation: inc, davantage: plus, mult: (1 + mult / 100) * aura, ennemi, parSeconde: total, detail: provenance(m, c, ...noms) };
  }
  const instance = sortie.TotalDotInstance;
  if (instance > 0) {
    if (m.drapeau(null, 'DotCanStack')) {
      const vitesse = d.mine ? sortie.MineLayingSpeed : d.trap ? sortie.TrapThrowingSpeed : sortie.Speed;
      etapes.cumuls = (vitesse || 0) * (sortie.Duration || 0) * (sortie.DpsMultiplier || 1) * quantite;
      sortie.TotalDot = Math.min(instance * etapes.cumuls, misc.DotDpsCap);
    } else if (m.drapeau(null, 'dotIsBurningGround')) sortie.BurningGroundDPS = Math.max(sortie.BurningGroundDPS || 0, instance);
    else if (m.drapeau(null, 'dotIsCausticGround')) sortie.CausticGroundDPS = Math.max(sortie.CausticGroundDPS || 0, instance);
    else sortie.TotalDot = instance;
  }
  etapes.parSeconde = instance;
  return etapes;
}

/** Mise à mort, puis total par seconde : Touches et dégâts sur la durée. */
export function totaux(env, m, ctx, mains) {
  const { ennemi: { mods: E }, constantes: { jeu, misc } } = env;
  const { d, don, sortie } = ctx;
  const rang = E.condition('Unique') ? 'Unique' : E.condition('RareOrUnique') ? 'Rare' : 'Normal';
  const seuil = jeu[`CullingStrike${rang}Threshold`];
  let mort = 0;
  for (const { cfg, stats: s } of mains) {
    if (d.fakeHit) continue;
    const coups = (s.HitChance / 100) * (sortie.HitSpeed || sortie.Speed || 0) * s.DpsMultiplier;
    let critique = m.impose(cfg, 'CriticalCullPercent') ?? (m.drapeau(cfg, 'CritCanCull') ? seuil : 0);
    if (critique > 0) critique *= Math.min(1 - (1 - s.CritChance / 100) ** coups, 1);
    const simple = m.impose(cfg, 'CullPercent') ?? (m.drapeau(cfg, 'CanCull') ? seuil : 0);
    mort = Math.max(critique, simple) * (1 + m.somme('INC', cfg, 'CullPercent') / 100);
  }
  sortie.CullPercent = mort;
  sortie.CullMultiplier = 100 / (100 - borner(mort, 0, 99));
  sortie.ReservationDpsMultiplier = 100 / (100 - E.somme('BASE', null, 'LifeReservationPercent'));
  const sommeDuree = ['TotalDot', 'PoisonDPS', 'CausticGroundDPS', 'IgniteDPS', 'BurningGroundDPS', 'BleedDPS', 'DecayDPS'].reduce((x, k) => x + (sortie[k] || 0), 0);
  sortie.TotalDotDPS = Math.min(sommeDuree, misc.DotDpsCap);
  const base = don.showAverage ? sortie.AverageDamage : sortie.TotalDPS;
  sortie.CombinedDPS = ((base || 0) + (don.showAverage ? 0 : sortie.TotalDotDPS)) * sortie.CullMultiplier * sortie.ReservationDpsMultiplier;
}
