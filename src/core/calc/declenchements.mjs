// Aptitudes déclenchées (moteur de calcul, S20) : combien de fois par seconde elles partent. Suit Modules/CalcTriggers.lua de
// Path of Building. Trois familles :
//   - déclenchées par les Touches, les Touches critiques ou l'utilisation d'une autre aptitude (CONFIG) ;
//   - enchâssées dans une méta-gemme, qui accumule de l'Énergie puis les lance toutes (META) ;
//   - « Porteur de peste », qui stocke les dégâts du Poison.
// L'aptitude qui déclenche est celle du build qui la fait partir le plus souvent : chacune est calculée à part, comme si
// c'était elle qu'on jouait.
import { arrondir } from './mods.mjs';
import { calculer } from './stats.mjs';
import { TYPES } from './ennemi.mjs';

// ------------------------------------------------------------------ quelles aptitudes peuvent en déclencher une autre

/** Cette aptitude part-elle déjà toute seule ? */
export const estDeclenchee = (apt, T) => !!(apt.donnees.triggeredByUnique || apt.donnees.triggered || apt.types.has(T.InbuiltTrigger) || apt.types.has(T.Triggered) || apt.gemme?.conferee?.declenchee);

/** Aptitude que le joueur utilise lui-même (ni Totem, ni Piège, ni Créature). */
function utilisee(env, apt, { condition, declencheesAussi } = {}) {
  const T = env.catalogue.types;
  const d = apt.drapeaux;
  if (apt.impossible || d.totem || d.trap || d.mine || apt.types.has(T.OtherThingUsesSkill) || apt.types.has(T.UsedByProxy)) return false;
  if (env.enCours?.includes(env.aptitudes.indexOf(apt))) return false; // elle attend elle-même notre résultat
  return (declencheesAussi || !estDeclenchee(apt, T)) && (!condition || condition(apt, T));
}
/** … et qui Touche. */
const quiTouche = (env, apt, options = {}) => apt.drapeaux.hit && (options.sansTouche || !apt.drapeaux.fakeHit) && utilisee(env, apt, options);

const attaqueDeMelee = (a, T) => a.types.has(T.Melee) && a.types.has(T.Attack);
const attaque = (a, T) => a.types.has(T.Attack);
const sort = (a, T) => a.types.has(T.Spell);
const attaqueAProjectile = (a, T) => a.types.has(T.Projectile) && a.types.has(T.Attack);

/** Résultat complet d'une autre aptitude du build : { env, apt, r }. */
function resultatDe(env, apt, calculerDegats) {
  const racine = env.racine || env;
  const i = env.aptitudes.indexOf(apt);
  const enCours = [...(env.enCours || []), env.aptitudes.indexOf(env.principale)].sort((a, b) => a - b);
  const cache = (racine.sources ||= new Map());
  const cle = `${i}|${enCours}`;
  if (!cache.has(cle)) {
    const e = env.copier();
    Object.assign(e, { racine, enCours, principale: e.aptitudes[i] });
    calculer(e);
    cache.set(cle, { env: e, apt: e.principale, r: calculerDegats(e, e.principale) });
  }
  return cache.get(cle);
}
const coupsParSeconde = (s) => s.HitSpeed || s.Speed || 0;

// ------------------------------------------------------------------ déclenchées par une autre aptitude

const lePlusVite = (s) => coupsParSeconde(s);
const lePlusCritique = (s) => coupsParSeconde(s) * (s.CritChance || 0);
const critiqueElementaire = (s) => ((s.FireHitAverage || 0) + (s.ColdHitAverage || 0) + (s.LightningHitAverage || 0) > 0 ? lePlusCritique(s) + 1e-12 : -1);
const EXPRESSION = { 'Fiery Explosion': 'Str', 'Icy Wave': 'Int', 'Arcing Bolt': 'Dex' };
/** « Expression élémentaire » : chaque effet a une chance proportionnelle à son attribut. */
const partAttribut = (env, apt) => {
  const a = EXPRESSION[apt.partie.nom];
  const { Str = 0, Dex = 0, Int = 0 } = env.joueur.stats;
  return !a ? 1 : Str + Dex + Int > 0 ? { Str, Dex, Int }[a] / (Str + Dex + Int) : 1 / 3;
};

/** « Présage funeste imminent » : la Malédiction s'achève à la fin de sa Durée, ou quand on la relance avant. */
function finsDeMalediction(env, apt, { apt: a, r }) {
  const parSeconde = r.stats.Speed;
  if (a.donnees.curseZone) return parSeconde;
  const fin = r.stats.Duration ? 1 / r.stats.Duration : Infinity;
  return fin < parSeconde ? fin : parSeconde * Math.max(env.joueur.mods.somme('BASE', null, 'Multiplier:CurseOverlaps'), 1);
}
/** « Ruine de Doedre » : chaque Sol maudit actif fait naître un crapaud. */
function crapauds(env, apt, { apt: a, r }) {
  const s = r.stats;
  const sols = (1 + 2 * (a.donnees.spellCascadesPerSide || 0)) * (s.Repeats || 1);
  const limite = (a.donnees.curseZoneLimit || 1) + a.mods.somme('BASE', a.cfg, 'SkillLimit');
  const intervalle = apt.mods.somme('BASE', apt.cfg, 'ToadSpawnInterval') / 1000;
  return intervalle > 0 ? Math.min(s.Speed * sols * (s.Duration || 0), limite) / intervalle : 0;
}

/**
 * Par id d'aptitude déclenchée.
 *   condition : quelles aptitudes la déclenchent ; note : laquelle choisir (la plus haute) ; utilisation : au lancement, pas à la Touche
 *   soutenue : seulement celles que soutient la gemme qui la donne ; declencheesAussi : une aptitude déclenchée peut la déclencher
 *   tue : chaque Touche est supposée tuer ; chanceDesMods : chance donnée par un effet ; part, rythme : cas particuliers
 */
const surMort = { soutenue: true, tue: true, chanceDesMods: true, declencheesAussi: true };
const surLancement = { soutenue: true, utilisation: true, declencheesAussi: true };
const flammes = (condition) => ({ soutenue: true, condition, chanceDesMods: true, declencheesAussi: true });
const CONFIG = {
  ElementalExpressionTriggeredPlayer: { note: lePlusCritique, condition: attaqueDeMelee, declencheesAussi: true, part: partAttribut },
  ElementalStormPlayer: { note: critiqueElementaire, condition: sort, cumule: true, declencheesAussi: true },
  HollowResonancePlayer: { note: lePlusCritique, declencheesAussi: true },
  RainOfBladesTriggeredPlayer: { condition: attaqueAProjectile, declencheesAussi: true },
  UniqueBreachLightningBoltPlayer: { note: lePlusCritique, declencheesAussi: true },
  UniqueDuskVigilTriggeredBlazingClusterPlayer: { condition: sort, utilisation: true, declencheesAussi: true },
  UniqueEarthboundTriggeredSparkPlayer: { tue: true, chanceDesMods: true, declencheesAussi: true },
  TriggeredManaFlarePlayer: { soutenue: true, condition: sort, note: lePlusCritique },
  TriggeredManaFlareAttackPlayer: { soutenue: true, condition: attaque, note: lePlusCritique },
  TriggeredBloodNovaPlayer: { soutenue: true, condition: attaque, declencheesAussi: true },
  DoomBlastPlayer: { soutenue: true, utilisation: true, tue: true },
  DoomBlastPlayerTwo: { soutenue: true, utilisation: true, rythme: finsDeMalediction },
  ChaosFrogExplosionPlayer: { soutenue: true, utilisation: true, rythme: crapauds },
  TriggeredDecayingHexPlayer: surLancement,
  TriggeredCorruptingCryPlayer: surLancement,
  TriggeredCorruptingCryTwoPlayer: surLancement,
  TriggeredCorruptingCryThreePlayer: surLancement,
  TriggeredFieryDeathPlayer: surMort,
  TriggeredLightningDetonateDeadPlayer: surMort,
  TriggeredSupportFrozenSpiteIceFragmentPlayer: surMort,
  TriggeredBoneShrapnelPlayer: surMort,
  TriggeredVolcanicEruptionPlayer: { soutenue: true, chanceDesMods: true },
  TriggeredFanTheFlamesPlayer: flammes(attaque),
  TriggeredFanTheFlamesPlayerTwo: flammes(attaque),
  TriggeredFanTheFlamesSpellPlayer: flammes(sort),
  TriggeredFanTheFlamesSpellPlayerTwo: flammes(sort),
  TriggeredBrambleslamPlayer: surLancement,
  TriggeredCraterPlayer: surLancement,
};

/** Aptitudes dont on connaît le déclencheur (hors méta-gemmes). */
export const DECLENCHEES = Object.keys(CONFIG);

/** Effets que l'aptitude qui déclenche donne à celle qu'elle déclenche. */
function recevoirEffets(apt, source) {
  for (const { mod } of source.mods.liste(source.cfg, 'TriggeredSkillMod')) apt.mods.ajouter({ ...mod, source: mod.source || `Skill:${source.id}` });
}
const nommerSource = (a) => ({ id: a.id, nom: a.nom, gemme: a.gemme?.gem?.id || null });

function parUneAutre(env, apt, don, config, { calculerDegats, recharge }) {
  const { misc } = env.constantes;
  const T = env.catalogue.types;
  const m = apt.mods;
  const { cfg } = apt;
  let choix = null;
  for (const a of env.aptitudes) {
    if (a === apt || !(config.utilisation ? utilisee : quiTouche)(env, a, config)) continue;
    if (config.soutenue && !(a.gemme !== apt.gemme && a.soutiens.some((s) => s.instance === apt.gemme))) continue;
    const res = resultatDe(env, a, calculerDegats);
    const note = (config.note || lePlusVite)(res.r.stats);
    if (note >= 0 && (!choix || note > choix.note)) choix = { a, note, res };
  }
  if (!choix) return { sansSource: true };
  const { a, res } = choix;
  recevoirEffets(apt, res.apt);
  const s = res.r.stats;
  const out = { source: nommerSource(a), utilisation: !!config.utilisation, tue: !!config.tue, critique: false, chance: 100 };
  out.parSecondeSource = config.rythme ? config.rythme(env, apt, res) : config.utilisation ? s.Speed || 0 : coupsParSeconde(s);
  const { valeur, exacte, arrondie } = recharge(m, cfg, don, misc);
  const sansPalier = don.ignoresTickRate || !arrondie;
  out.recharge = sansPalier ? exacte : valeur;
  let rythme = 0;
  if (out.parSecondeSource > 0) {
    let chanceDeclencher = config.chanceDesMods ? m.somme('BASE', cfg, 'TriggerChance') : apt.gemme?.conferee?.chance;
    out.critique = !config.utilisation && !!(don.triggerOnCrit || m.drapeau(cfg, 'TriggerOnCrit'));
    if (!config.utilisation && (a.types.has(T.Melee) || a.types.has(T.Attack) || out.critique)) {
      if (out.critique) chanceDeclencher ??= don.chanceToTriggerOnCrit ?? res.apt.donnees.chanceToTriggerOnCrit;
      const nom = out.critique ? 'CritChance' : 'HitChance';
      const mains = res.r.mains.filter((x) => x.main);
      out.chance = mains.length > 1 && res.apt.donnees.doubleHitsWhenDualWielding ? 100 - ((100 - mains[0].stats[nom]) * (100 - mains[1].stats[nom])) / 100 : s[nom] || 0;
    }
    if (chanceDeclencher != null) {
      out.chanceDeclencher = chanceDeclencher;
      out.chance *= chanceDeclencher / 100;
    }
    if (out.chance > 0) {
      const plafond = out.recharge ? 1 / out.recharge : Infinity;
      if (sansPalier) rythme = Math.min(plafond, (out.parSecondeSource * out.chance) / 100);
      else {
        // les coups portés pendant la Recharge sont perdus : elle s'arrête au coup suivant
        const intervalle = 1 / out.parSecondeSource;
        const coups = Math.max(Math.ceil(out.recharge / intervalle - 1e-9), 1);
        rythme = 1 / ((coups - 1) * intervalle + (intervalle / out.chance) * 100);
      }
    }
    if (config.part) {
      out.part = config.part(env, apt);
      rythme *= out.part;
    }
  }
  Object.assign(don, { triggered: true, triggerRate: rythme, triggerOverlapsDuration: !!config.cumule });
  return { ...out, parSeconde: rythme };
}

// ------------------------------------------------------------------ méta-gemmes et Énergie

/** Énergie que coûte une aptitude enchâssée : selon son temps d'incantation. */
const energieDe = (a) => {
  const parSeconde = 1000 / a.donnees.energyPerCastTimeMs;
  return (a.effet.temps || 0) * parSeconde + a.mods.somme('BASE', a.cfg, 'TotalCastTime') * parSeconde * 2;
};
/** L'Énergie gagnée est arrondie au centième inférieur. */
const arrondirEnergie = (x, mult) => Math.floor(x * mult * 100 + 1e-9) / 100;
const puissance = (env) => env.joueur.mods.impose(null, 'MonsterPower') ?? env.joueur.mods.somme('BASE', null, 'MonsterPower');
const seuilAlteration = (env) => env.constantes.monstres.seuilAlteration[env.ennemi.niveau - 1] * env.ennemi.mods.multiplicateurDe(null, 'EnemyAilmentThreshold');

/** Dégâts d'une Touche avant les défenses de l'ennemi : ils décident de l'Énergie gagnée. */
function degatsAvantEnnemi({ apt, r }, critique) {
  const parMain = r.mains.map(({ stats, etapes }) => TYPES.reduce((x, t) => {
    const e = etapes.types[t] || {};
    const crit = e.critique?.frappe || 0;
    return x + (critique ? crit : ((e.ordinaire?.frappe || 0) * (100 - stats.CritChance) + crit * stats.CritChance) / 100);
  }, 0));
  const somme = parMain.reduce((x, y) => x + y, 0);
  return parMain.length > 1 && parMain.every((x) => x > 0) && !apt.donnees.combinesHitsWhenDualWielding ? somme / parMain.length : somme;
}

function energieParTouche({ stat, critique }) {
  return (env, res, meta, plafond) => {
    const s = res.r.stats;
    const parSeconde = coupsParSeconde(s) * (s.DpsMultiplier || 1) * ((critique ? s.CritChance || 0 : s.HitChance ?? 100) / 100);
    const p = puissance(env);
    return [Math.min((meta.donnees[stat] * p * degatsAvantEnnemi(res, critique)) / seuilAlteration(res.env), p, plafond), parSeconde];
  };
}

/** Gels par seconde quand on frappe sans arrêt : une cible gelée ne monte plus, et résiste de plus en plus. */
function gelsParSeconde(jeu, coups, accumulation, temps) {
  const penalite = jeu.FreezeThresholdModifier / 100;
  const [passes, mesures] = [32, 32];
  const fins = [];
  let coup = 0;
  let debut = 0;
  for (let gel = 1; gel <= passes + mesures; gel++) {
    if (gel === passes + 1) debut = coup;
    fins.push(coup / coups + jeu.FreezeModifierDuration);
    coup += Math.max(Math.ceil(temps * coups - 1e-9), 1);
    let total = 0;
    for (;;) {
      while (fins.length && fins[0] * coups <= coup + 1e-9) fins.shift();
      const parCoup = accumulation / (1 + penalite * fins.length);
      const manque = Math.ceil((100 - total) / parCoup - 1e-9);
      const possible = fins.length ? Math.ceil(fins[0] * coups - coup - 1e-9) : Infinity;
      if (manque <= possible) {
        coup += manque - 1;
        break;
      }
      total += possible * parCoup;
      coup += possible;
    }
  }
  return (mesures * coups) / (coup - debut);
}

function energieParAlteration(env, res, meta, plafond) {
  const s = res.r.stats;
  const { jeu } = env.constantes;
  const coups = (coupsParSeconde(s) * (s.DpsMultiplier || 1) * (s.HitChance ?? 100)) / 100;
  if (!(coups > 0)) return null;
  const p = puissance(env);
  const d = meta.donnees;
  const { mods, cfg } = res.apt;
  const dureeGel = jeu.FreezeDuration * (1 + (mods.somme('INC', cfg, 'EnemyFreezeDuration', 'EnemyAilmentDuration', 'EnemyElementalAilmentDuration') + res.env.ennemi.mods.somme('INC', null, 'SelfFreezeDuration', 'SelfElementalAilmentDuration', 'SelfAilmentDuration', 'HoarfrostFreezeDuration')) / 100);
  const gels = s.FreezeBuildupAvg > 0 ? gelsParSeconde(jeu, coups, s.FreezeBuildupAvg, dureeGel) : 0;
  const sources = [
    [(coups * (s.ShockChance || 0)) / 100, d.energyPerPowerOnShock * p],
    [(coups * (s.IgniteChancePerHit || 0)) / 100, Math.min((d.energyPerPowerOnIgnite * p * (s.IgniteUnmitigatedDamage || 0)) / seuilAlteration(res.env), p)],
    [gels, d.energyPerPowerOnFreeze * p],
  ];
  const total = sources.reduce((x, [n]) => x + n, 0);
  return total > 0 ? [sources.reduce((x, [n, e]) => x + n * Math.min(e, plafond), 0) / total, total] : null;
}

/** Roulades enchaînées sans arrêt : une Énergie par mètre entier. */
function energieRoulade(env, meta) {
  const { mods, stats } = env.joueur;
  const cfg = { skillCond: { DodgeRolledRecently: true } };
  const mouvement = stats.MovementSpeedMod || 1;
  const vitesse = mods.multiplicateurDe(cfg, 'DodgeRollSpeed') * mouvement;
  const parMetre = meta.donnees.energyPerMetreDodgeRolling;
  if (mods.drapeau(null, 'Condition:CannotDodgeRoll') || vitesse <= 0) return [parMetre, 0];
  const val = (nom) => mods.somme('BASE', cfg, nom) * mods.multiplicateurDe(cfg, nom);
  const metres = Math.floor(Math.floor(val('DodgeRollDistance') * Math.sqrt(mouvement) * 10 + 1e-9) / 10 + 1e-9);
  return [parMetre, (metres * (stats.ActionSpeedMod || 1) * Math.sqrt(vitesse)) / val('DodgeRollTime')];
}

/** Blocages : selon les coups que porte l'ennemi, moins ceux qu'on évite. */
function energieBlocage(env, meta) {
  const s = env.joueur.stats;
  const genres = [['Melee', 'EffectiveAttackDodgeChance', 'EffectiveBlockChance'], ['Projectile', 'EffectiveAttackDodgeChance', 'EffectiveProjectileBlockChance'], ['Spell', 'EffectiveSpellDodgeChance', 'EffectiveSpellBlockChance'], ['SpellProjectile', 'EffectiveSpellDodgeChance', 'EffectiveSpellProjectileBlockChance']];
  const chance = genres.reduce((x, [g, esquive, blocage]) => x + (1 - (s[`${g}EvadeChance`] || 0) / 100) * (1 - (s[esquive] || 0) / 100) * ((s[blocage] || 0) / 100), 0) / genres.length;
  return [meta.donnees.energyOnBlock, s.enemySkillTime > 0 ? chance / s.enemySkillTime : 0];
}

/** Par id du soutien caché que chaque méta-gemme donne aux aptitudes qu'elle contient. genre : ce qui donne l'Énergie. */
const META = {
  SupportMetaCastOnCritPlayer: { genre: 'critique', parSource: energieParTouche({ stat: 'energyPerPowerOnCrit', critique: true }) },
  SupportMetaCastFireSpellOnHitPlayer: { genre: 'melee', parSource: energieParTouche({ stat: 'energyPerPowerOnMeleeHit' }), condition: attaqueDeMelee },
  SupportMetaCastLightningSpellOnHitPlayer: { genre: 'melee', parSource: energieParTouche({ stat: 'energyPerPowerOnMeleeHit' }), condition: attaqueDeMelee },
  SupportMetaCastOnElementalAilmentPlayer: { genre: 'alteration', parSource: energieParAlteration, sansTouche: true },
  SupportElementalInvocationPlayer: { genre: 'alteration', parSource: energieParAlteration, sansTouche: true },
  SupportMetaCastOnBlockPlayer: { genre: 'blocage', directe: energieBlocage },
  SupportMetaCastCurseOnBlockPlayer: { genre: 'blocage', directe: energieBlocage },
  SupportMetaCastOnDodgePlayer: { genre: 'roulade', directe: energieRoulade },
  SupportMetaCastOnCharmUsePlayer: { genre: 'charme', directe: (env, meta) => [meta.donnees.energyPerCharmCharge, env.joueur.mods.somme('BASE', null, 'Multiplier:CharmChargesUsedPerSecond')] },
};

function parEnergie(env, apt, don, config, { calculerDegats, recharge }) {
  const { misc } = env.constantes;
  const T = env.catalogue.types;
  const meta = env.aptitudes.find((a) => a.types.has(T.Meta) && a.groupe === apt.groupe && a.gemme === apt.declencheur.instance);
  if (!meta) return { inconnu: true };
  const invocation = meta.types.has(T.Invocation);
  const enchassees = env.aptitudes.filter((a) => a.groupe === meta.groupe && a.donnees.energyPerCastTimeMs && !a.impossible);
  let max = invocation ? 0 : meta.donnees.maxEnergy || 0;
  if (meta.donnees.maxEnergyFromSocketedSkills || invocation) for (const a of enchassees) max += energieDe(a);
  const mod = (nom) => meta.mods.multiplicateurDe(meta.cfg, nom);
  const reserve = invocation ? arrondir((meta.donnees.maxEnergy || 0) * mod('MaximumEnergy')) : null;
  if (max <= 0) return { inconnu: true };
  if (invocation && max > reserve) return { tropCher: true, meta: nommerSource(meta), energieMax: max, reserve };
  const gain = mod('EnergyGenerated');

  // --- Énergie par événement, événements par seconde, et l'aptitude qui les cause
  let choix = null;
  if (config.directe) {
    const [energie, parSeconde] = config.directe(env, meta);
    choix = { energie: arrondirEnergie(energie, gain), brute: energie, parSeconde, mult: 1 };
  } else {
    let meilleur = 0;
    for (const a of env.aptitudes) {
      if (!quiTouche(env, a, config)) continue;
      const res = resultatDe(env, a, calculerDegats);
      const mult = res.apt.mods.plus(res.apt.cfg, 'EnergyGeneratedFromSkill');
      const plafond = invocation && mult * gain > 0 ? reserve / (mult * gain) : Infinity;
      const gagnee = config.parSource(env, res, meta, plafond);
      if (!gagnee) continue; // elle n'inflige rien de ce qui donne de l'Énergie
      const [brute, parSeconde] = gagnee;
      const energie = arrondirEnergie(brute || 0, mult * gain);
      const rythme = energie > 0 ? parSeconde / Math.ceil(max / energie - 1e-9) : 0;
      if (choix && rythme <= meilleur) continue;
      meilleur = rythme;
      choix = { energie, brute, parSeconde, mult, source: nommerSource(a) };
    }
    if (!choix) return { sansSource: true, meta: nommerSource(meta), genre: config.genre };
  }
  const out = { meta: nommerSource(meta), genre: config.genre, invocation, energieMax: max, energie: choix.energie, evenements: choix.parSeconde, gainEnergie: gain * choix.mult, ...(choix.source ? { source: choix.source } : {}), puissance: puissance(env) };
  const rien = !(choix.energie * choix.parSeconde > 0);
  if (rien && !choix.source) return { ...out, parSeconde: 0, sansSource: true };
  recevoirEffets(apt, meta);
  don.triggered = true;
  if (rien) {
    don.triggerRate = 0;
    return { ...out, parSeconde: 0 };
  }

  // --- une partie de l'Énergie dépensée peut être rendue
  const chance = (nom) => Math.min(meta.mods.somme('BASE', meta.cfg, nom), 100) / 100;
  const rendue = chance('EnergyRefundChance');
  const moitie = chance('EnergyConsumeHalfChance');
  let rendus = new Map([[0, 1]]);
  if (rendue > 0 || moitie > 0) {
    for (const a of enchassees) {
      const cout = energieDe(a);
      const suivants = new Map();
      for (const [x, p] of rendus) {
        for (const [y, q] of [[0, (1 - moitie) * (1 - rendue)], [cout / 2, moitie * (1 - rendue) + (1 - moitie) * rendue], [(cout * 3) / 4, moitie * rendue]]) if (q > 0) suivants.set(x + y, (suivants.get(x + y) || 0) + p * q);
      }
      rendus = suivants;
    }
  }
  // l'Énergie en trop est perdue : il faut un nombre entier d'événements (sauf pour une Invocation, qui la garde)
  let evenements = 0;
  let cout = 0;
  for (const [x, p] of rendus) {
    const n = (max - x) / choix.energie;
    evenements += p * (invocation ? n : Math.ceil(n - 1e-9));
    cout += p * (max - x);
  }
  let plafond = Infinity;
  const propre = recharge(apt.mods, apt.cfg, don, misc).valeur;
  if (propre > 0) plafond = 1 / propre;
  if (invocation) {
    const r = recharge(meta.mods, meta.cfg, meta.donnees, misc).valeur;
    if (r > 0) plafond = Math.min(plafond, Math.floor(reserve / cout + 1e-9) / r);
  }
  don.triggerRate = Math.min(choix.parSeconde / evenements, plafond);
  return { ...out, parSeconde: don.triggerRate, ...(Number.isFinite(plafond) && plafond <= choix.parSeconde / evenements ? { limite: plafond } : {}) };
}

// ------------------------------------------------------------------ Porteur de peste

/** La nova rend les dégâts stockés par le meilleur Poison du build. */
function porteurDePeste(env, apt, don, { calculerDegats }) {
  const { mods } = env.joueur;
  const reserve = mods.somme('BASE', null, 'PlagueBearerMaxDamage');
  const part = mods.somme('BASE', null, 'PlagueBearerStorageRate') / 100;
  let choix = null;
  for (const a of reserve > 0 && part > 0 ? env.aptitudes : []) {
    if (a === apt || !quiTouche(env, a, { sansTouche: true })) continue;
    const poison = resultatDe(env, a, calculerDegats).r.stats.PoisonDPSUnmitigated || 0;
    if (poison > (choix?.poison || 0)) choix = { a, poison };
  }
  don.unscalableDamage = true;
  don.triggered = false; // le joueur la relâche quand il veut, une fois pleine
  don.utilisationsMax = choix ? (choix.poison * part) / reserve : 0;
  don.PhysicalMin = don.PhysicalMax = choix ? reserve : 0;
  return choix ? { stockage: true, source: nommerSource(choix.a), reserve, parSeconde: don.utilisationsMax } : { stockage: true, sansSource: true };
}

/**
 * Écrit dans `don` à quelle vitesse l'aptitude se déclenche (triggered, triggerRate) et rend le détail, ou null si le joueur la
 * lance lui-même. sansSource : rien dans le build ne la déclenche ; inconnu : l'outil ne sait pas à quelle fréquence.
 */
export function declencher(env, apt, don, outils) {
  if (apt.id === 'PlagueBearerNovaPlayer') return porteurDePeste(env, apt, don, outils);
  const config = CONFIG[apt.id];
  if (config) return parUneAutre(env, apt, don, config, outils);
  if (apt.declencheur && don.energyPerCastTimeMs) {
    const meta = META[apt.declencheur.effet.id];
    return meta ? parEnergie(env, apt, don, meta, outils) : { inconnu: true };
  }
  return estDeclenchee(apt, env.catalogue.types) || apt.declencheur ? { inconnu: true } : null;
}
