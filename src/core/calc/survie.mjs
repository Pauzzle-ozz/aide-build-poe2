// Survie (moteur de calcul, S20) : le plus gros coup que le personnage peut encaisser, et combien de dégâts il faut lui envoyer
// pour le tuer (points de vie effectifs). Suit buildDefenceEstimations de Path of Building (Modules/CalcDefence.lua).
//
// À appeler après calculer(env). Deux questions, deux calculs :
//   - coup maximal, par type de dégâts : ce que valent toutes les réserves (Vie, Bouclier d'énergie, Mana…) une fois la
//     Résistance et l'Armure passées. Il ne dépend pas de l'ennemi, sauf de la pénétration d'un Boss final.
//   - points de vie effectifs : on fait pleuvoir les coups moyens de l'ennemi jusqu'à la mort, Évasion et Blocage compris.
import { borner, elementaire, TYPES } from './ennemi.mjs';
import { arrondir } from './mods.mjs';
import { coupsEnnemi, protections } from './stats.mjs';
import { creaturesDe, vieCreature } from './creatures.mjs';

const { min, max } = Math;
const parType = (f) => Object.fromEntries(TYPES.map((t) => [t, f(t)]));
/** Réduction par l'Armure, en %, sans arrondi. */
const parArmure = (armure, degats, rapport) => (armure <= 0 && !degats ? 0 : (armure / (armure + degats * rapport)) * 100);
/** Réserve qui tient, quand une autre prend sa part (0 à 1) des dégâts avant elle. */
function avecPartage(reserve, autre, part) {
  if (!(autre > 0) || !(part > 0)) return reserve;
  if (part >= 1) return reserve + autre;
  const protege = (autre / part) * (1 - part);
  return max(reserve - protege, 0) + min(reserve, protege) / (1 - part);
}

/** Alliés qui prennent une part des dégâts avant le personnage : [{ qui, part (0 à 1), vie }] ; vie inconnue : null. */
function allies(env) {
  const { joueur: { mods: m, stats: s }, catalogue } = env;
  const out = [];
  const somme = (n) => m.somme('BASE', null, n);
  if (somme('TakenFromSpectresBeforeYou')) out.push({ qui: 'spectres', part: somme('TakenFromSpectresBeforeYou') / 100, vie: null });
  if (somme('TakenFromTotemsBeforeYou')) out.push({ qui: 'totem', part: somme('TakenFromTotemsBeforeYou') / 100, vie: null });
  const compagnons = (env.aptitudes || []).filter((a) => !a.impossible && a.types?.has(catalogue.types.Companion) && !a.types.has(catalogue.types.MinionsAreUndamagable));
  const lies = compagnons.filter((a) => a.donnees.loyaltyRedirect > 0);
  const globale = somme('TakenFromCompanionBeforeYou') + (somme('TakenFromCompanionBeforeYouFromDeflected') * (s.DeflectChance || 0)) / 100;
  const part = globale + (lies[0]?.donnees.loyaltyRedirect || 0);
  if (part > 0) {
    // la Vie d'un Compagnon ne compte que pour la part qui le vise
    const vies = (globale ? compagnons : lies).map((a) => ({ vie: creaturesDe(a, catalogue).reduce((x, id) => x + vieCreature(env, a, id), 0) || null, poids: lies.length && !lies.includes(a) ? globale / part : 1 }));
    const connues = vies.filter((v) => v.vie);
    out.push({ qui: 'compagnon', part: part / 100, vie: connues.length ? connues.reduce((x, v) => x + v.vie * v.poids, 0) : null });
  }
  return out;
}

/** Tout ce qui se vide avant la mort. */
function reservesDe(env) {
  const { joueur: { mods: m, stats: s } } = env;
  const somme = (...n) => m.somme('BASE', null, ...n);
  let vie = s.LifeUnreserved;
  if (m.conditions.LowLife) vie = min(vie, s.Life * (somme('LowLifePercentage') || env.constantes.misc.LowPoolThreshold));
  vie = max(vie, 1);
  const partage = min(somme('DamageTakenFromManaBeforeLife'), 100);
  const garde = min(somme('GuardAbsorbRate'), 100);
  return {
    vie,
    mana: max(s.ManaUnreserved || 0, 0),
    bouclier: s.EnergyShieldRecoveryCap || 0,
    sauvegarde: somme('WardBypass') ? 0 : s.Ward || 0,
    // part de la perte de Vie qui n'arrive que plus tard
    evitee: min(somme('LifeLossPrevented'), 100) / 100,
    // dégâts qui passent à travers le Bouclier d'énergie, et ceux que la Mana prend avant la Vie
    contourne: parType((t) => borner(m.impose(null, `${t}EnergyShieldBypass`) ?? somme(`${t}EnergyShieldBypass`), 0, 100) / 100),
    surMana: parType((t) => min(partage + somme(`${t}DamageTakenFromManaBeforeLife`), 100) / 100),
    // les dégâts de Chaos retirent deux fois plus de Bouclier d'énergie
    usure: parType((t) => (t === 'Chaos' && !m.drapeau(null, 'ChaosNotDoubleESDamage') ? 2 : 1)),
    vieEternelle: m.drapeau(null, 'EternalLife'),
    egide: { tous: m.maximum(null, 'AegisValue') || 0, elements: m.maximum(null, 'ElementalAegisValue') || 0 },
    garde: { part: garde / 100, reste: garde ? min(m.maximum(null, 'GuardAbsorbLimit') || 0, 2 * (m.drapeau(null, 'GuardMaximumBasedOnEnergyShield') ? s.EnergyShield : s.Life)) : 0 },
    allies: allies(env),
  };
}

/** Ce que valent ces réserves contre un type de dégâts : { duree (dégâts sur la durée), coup (un seul coup) }. */
function valeurDesReserves(R, t) {
  const calculer = (vie) => {
    let v = R.surMana[t] ? avecPartage(vie, R.mana, R.surMana[t]) : vie;
    const bouclier = R.bouclier / R.usure[t];
    const c = R.contourne[t];
    if (R.vieEternelle) v += bouclier / (1 - c);
    else if (c < 1) v = c ? avecPartage(v, bouclier, 1 - c) : v + bouclier;
    return v;
  };
  let coup = calculer(R.vie / (1 - R.evitee)) + R.sauvegarde + max(R.egide.tous, elementaire(t) ? R.egide.elements : 0);
  coup = avecPartage(coup, R.garde.reste, R.garde.part);
  for (const a of R.allies) coup = avecPartage(coup, a.vie, a.part);
  return { duree: calculer(R.vie) + R.sauvegarde, coup };
}

/** Réserves pleines, prêtes à être vidées par encaisser(). */
const pleines = (R, { sauvegarde = true } = {}) => ({
  vie: R.vie, mana: R.mana, bouclier: R.bouclier, sauvegarde: sauvegarde ? R.sauvegarde : 0, garde: R.garde.reste, egide: { ...R.egide }, allies: R.allies.map((a) => a.vie || 0), surplus: 0, reste: 0,
});

/** Retire des dégâts (déjà réduits, par type) aux réserves, dans l'ordre du jeu ; surplus : dégâts de trop, une fois mort. */
function encaisser(R, p, degats) {
  const prendre = (cle, voulu) => {
    const pris = min(voulu, p[cle]);
    p[cle] -= pris;
    return pris;
  };
  p.surplus = 0;
  let [resteMana, resteBouclier] = [Infinity, Infinity];
  const restes = {};
  for (const t of TYPES) {
    let x = degats[t] || 0;
    if (!x) continue;
    R.allies.forEach((a, i) => {
      const pris = min(x * a.part, p.allies[i]);
      p.allies[i] -= pris;
      x -= pris;
    });
    for (const cle of elementaire(t) ? ['elements', 'tous'] : ['tous']) {
      const pris = min(x, p.egide[cle]);
      p.egide[cle] -= pris;
      x -= pris;
    }
    if (p.garde > 0) x -= prendre('garde', x * R.garde.part);
    if (x > 0) restes[t] = x;
  }
  for (const t of [...TYPES].reverse()) {
    let x = restes[t];
    if (!x) continue;
    const c = R.contourne[t];
    const usure = R.usure[t];
    const vieQuiTient = p.vie / (1 - R.evitee);
    const part = R.surMana[t];
    const mana = part < 1 ? min(vieQuiTient / (1 - part) - vieQuiTient, p.mana) : p.mana;
    if (p.bouclier > 0 && R.vieEternelle) {
      const pris = min(x, p.bouclier / (1 - c) / usure);
      p.bouclier -= pris * (1 - c) * usure;
      resteBouclier = min(resteBouclier, p.bouclier);
      x -= pris;
    } else if (p.bouclier > 0 && c < 1) {
      const utile = c > 0 ? min(((mana + vieQuiTient) / c) * usure - (mana + vieQuiTient), p.bouclier) : p.bouclier;
      const pris = min(x * (1 - c), utile / usure);
      resteBouclier = min(resteBouclier, utile - pris * usure);
      p.bouclier -= pris * usure;
      x -= pris;
    }
    if (part > 0 && p.mana > 0) {
      const pris = min(x * part, mana);
      resteMana = min(resteMana, mana - pris);
      p.mana -= pris;
      x -= pris;
    } else resteMana = 0;
    if (R.evitee) {
      const tient = p.vie / (1 - R.evitee);
      if (tient < x) {
        p.surplus += x - tient;
        x = tient;
      }
      x -= x * R.evitee;
    }
    if (p.vie > 0) {
      x -= prendre('vie', min(x, p.vie - 1));
      x -= prendre('sauvegarde', x); // la Sauvegarde runique retient le coup mortel
      if (x > 0) x -= prendre('vie', x);
    }
    p.surplus += x;
  }
  p.reste = p.vie / (1 - R.evitee) + (Number.isFinite(resteMana) ? resteMana : 0) + (Number.isFinite(resteBouclier) ? resteBouclier : 0) + p.sauvegarde;
  return p;
}

/**
 * Nombre de coups pour mourir. Les coups s'enchaînent d'abord par paquets, puis un par un quand la mort approche.
 * coup : { degats: { type: nombre }, gains (rendu à chaque coup : vie, mana, bouclier), lent, paquet, tours }
 */
function coupsPourMourir(R, misc, coup) {
  const total = TYPES.reduce((x, t) => x + (coup.degats[t] || 0), 0);
  if (!total) return Infinity;
  const paquet = coup.paquet || 1;
  const p = pleines(R, { sauvegarde: paquet === 1 });
  const rendre = (fois, plafond) => {
    for (const cle of ['vie', 'mana', 'bouclier']) p[cle] = min(p[cle] + (coup.gains[cle] || 0) * fois, plafond * R[cle]);
  };
  let [n, dun, accelere] = [0, 1, false];
  coup.tours ||= 0;
  while (p.vie > 0 && coup.tours < misc.ehpCalcMaxIterationsToCalc) {
    coup.tours++;
    if (coup.gains && (dun > 1 || paquet > 1)) rendre(dun * paquet - 1, dun * paquet);
    encaisser(R, p, Object.fromEntries(TYPES.map((t) => [t, (coup.degats[t] || 0) * dun])));
    if (p.vie > 0 && total >= misc.ehpCalcMaxDamage) return Infinity;
    if (coup.gains && p.vie > 0) rendre(1, 1);
    dun = 1;
    if (!accelere && p.vie > 0 && coup.tours < misc.ehpCalcMaxIterationsToCalc) {
      const fois = coup.lent ? 4 : misc.ehpCalcSpeedUp;
      const gros = { ...coup, degats: Object.fromEntries(TYPES.map((t) => [t, (coup.degats[t] || 0) * fois])), paquet: paquet * fois };
      dun = max((coupsPourMourir(R, misc, gros) - 1) * fois - 1, 1);
      if (dun === Infinity) return Infinity;
      coup.tours = gros.tours;
      accelere = true;
    }
    n += dun;
  }
  if (p.vie === 0 && paquet === 1) n -= p.surplus / total;
  if (p.vie >= 0 && total * n >= misc.ehpCalcMaxDamage) return Infinity;
  return max(n, 0);
}

/**
 * Survie du personnage. genre : l'ennemi dont on prend les coups ('ordinaire', 'boss', 'final' ; celui du calcul par défaut).
 * @returns { TotalEHP, NumberOfDamagingHits, TotalNumberOfHits, <Type>MaximumHitTaken, <Type>DotEHP, <Type>TotalHitPool, coup, allies }
 *   Infinity : ce type de dégâts ne peut pas tuer ce personnage.
 */
export function survie(env, genre) {
  const { joueur: { mods: m, stats: s }, constantes: { misc } } = env;
  const coups = coupsEnnemi(env, genre);
  const abri = protections(env, coups);
  const R = reservesDe(env);
  const pour = (t, noms) => (1 + m.somme('INC', null, ...noms) / 100) * m.plus(null, ...noms);

  // --- ce que devient un coup, type par type
  const devie = s.DeflectChance === 100 ? 1 - s.DeflectEffect / 100 : 1;
  const D = parType((t) => {
    const noms = ['DamageTaken', `${t}DamageTaken`, ...(elementaire(t) ? ['ElementalDamageTaken'] : [])];
    const touche = [...noms, 'DamageTakenWhenHit', `${t}DamageTakenWhenHit`, ...(elementaire(t) ? ['ElementalDamageTakenWhenHit'] : [])];
    const resistance = m.drapeau(null, `SelfIgnore${t}Resistance`) ? 0 : t === 'Physical' ? 0 : s[`${t}Resist`];
    const percee = resistance > 0 ? max(resistance - (coups.penetration[t] || 0), 0) : resistance;
    const somme = (...n) => m.somme('BASE', null, ...n);
    const a = abri[t];
    return {
      resiste: 1 - percee / 100,
      reduction: a.reduction,
      armure: a.armure,
      fixe: a.fixe,
      plafond: a.max,
      ajout: somme('DamageTaken', `${t}DamageTaken`, 'DamageTakenWhenHit', `${t}DamageTakenWhenHit`) + somme('DamageTakenFromAttacks', `${t}DamageTakenFromAttacks`) / 2 + somme(`${t}DamageTakenFromProjectileAttacks`) / 4
        + somme('DamageTakenFromSpells', `${t}DamageTakenFromSpells`) / 2 + somme('DamageTakenFromSpellProjectiles', `${t}DamageTakenFromSpellProjectiles`) / 4,
      apres: ((max(pour(t, [...touche, 'AttackDamageTaken']), 0) + max(pour(t, [...touche, 'SpellDamageTaken']), 0)) / 2) * devie,
      ...valeurDesReserves(R, t),
    };
  });
  // l'Armure ne protège pas des dégâts sur la durée
  const recuSurLaDuree = parType((t) => {
    const noms = ['DamageTaken', `${t}DamageTaken`, 'DamageTakenOverTime', `${t}DamageTakenOverTime`, ...(elementaire(t) ? ['ElementalDamageTaken', 'ElementalDamageTakenOverTime'] : [])];
    const resistance = m.drapeau(null, `SelfIgnore${t}Resistance`) || t === 'Physical' ? 0 : s[`${t}Resist`];
    return max((1 - resistance / 100) * (1 - abri[t].base / 100) * pour(t, noms), 0);
  });

  const out = { coup: coups, allies: R.allies };
  for (const t of TYPES) {
    out[`${t}TotalHitPool`] = D[t].coup;
    out[`${t}DotEHP`] = D[t].duree / recuSurLaDuree[t];
  }

  // --- points de vie effectifs
  const recu = parType((t) => max(coups.subis[t] * D[t].resiste * (1 - D[t].reduction / 100) + D[t].ajout, 0) * D[t].apres);
  out.NumberOfDamagingHits = coupsPourMourir(R, misc, { degats: recu, lent: R.evitee > 0 });
  const eviter = parType((t) => min(m.somme('BASE', null, `Avoid${t}DamageChance`), misc.AvoidChanceCap));
  const parGenre = TYPES.some((t) => eviter[t] > 0);
  const projectiles = min(m.somme('BASE', null, 'AvoidProjectilesChance'), misc.AvoidChanceCap);
  const bloque = (s.EffectiveBlockChance + s.EffectiveProjectileBlockChance + s.EffectiveSpellBlockChance + s.EffectiveSpellProjectileBlockChance) / 400;
  const laisse = (1 - (bloque * (100 - m.somme('BASE', null, 'BlockEffect'))) / 100) * (s.DeflectChance < 100 ? 1 - (s.DeflectChance * s.DeflectEffect) / 10000 : 1);
  const rendu = {
    vie: m.drapeau(null, 'CannotRecoverLifeOutsideLeech') ? 0 : m.somme('BASE', null, 'LifeOnBlock') * bloque,
    mana: m.somme('BASE', null, 'ManaOnBlock') * bloque,
    bouclier: (m.somme('BASE', null, 'EnergyShieldOnBlock') + m.somme('BASE', null, 'EnergyShieldOnSpellBlock') / 2) * bloque,
  };
  const gains = rendu.vie || rendu.mana || rendu.bouclier ? rendu : null;
  const recouvre = ['', ...TYPES].some((t) => ['Life', 'Mana', 'EnergyShield'].some((r) => s[`${t}${r}Recoup`] > 0));
  const reduit = parType((t) => recu[t] * laisse * (parGenre ? 1 - min(eviter[t] + projectiles / 2, misc.AvoidChanceCap) / 100 : 1));
  const pareil = TYPES.every((t) => reduit[t] === recu[t]);
  const subis = pareil && !gains && !recouvre && !R.evitee ? out.NumberOfDamagingHits : coupsPourMourir(R, misc, { degats: reduit, gains, lent: recouvre || R.evitee > 0 || !!gains });
  const jamais = min(m.somme('BASE', null, 'AvoidAllDamageFromHitsChance'), misc.AvoidChanceCap) / 100;
  const touche = (g) => (1 - s[`${g}EvadeChance`] / 100) * (1 - jamais) * (/Projectile/.test(g) && !parGenre ? 1 - projectiles / 100 : 1);
  out.TotalNumberOfHits = subis / (['Melee', 'Projectile', 'Spell', 'SpellProjectile'].reduce((x, g) => x + touche(g), 0) / 4);
  out.TotalEHP = out.TotalNumberOfHits * coups.total;

  // --- plus gros coup encaissé
  const apresReduction = (t, vers, x) => {
    const d = D[vers];
    const r = borner(parArmure(d.armure, x, misc.ArmourRatio) + d.fixe, 0, D[t].plafond);
    return arrondir(max(x * d.resiste * (1 - r / 100) + d.ajout, 0) * d.apres);
  };
  for (const t of TYPES) {
    let plus = Infinity;
    let melange = false;
    for (const vers of TYPES) {
      const part = coups.parts[t][vers] / 100;
      const d = D[vers];
      if (part <= 0 && !d.ajout) continue;
      let coup;
      if (part <= 0) coup = max(d.ajout, 0) * d.apres >= d.coup ? 0 : Infinity;
      else if (!d.armure && part === 1) coup = max(d.coup / (d.resiste * (1 - d.reduction / 100)) - d.ajout, 0) / d.apres;
      else {
        // l'Armure protège moins bien des gros coups : le coup qui vide les réserves est la racine d'une équation du second degré
        const reste = 1 - d.fixe / 100;
        const but = (d.coup / d.apres - d.ajout) / (part * d.resiste);
        const a = misc.ArmourRatio * part * reste;
        const b = d.armure * reste - d.armure - but * misc.ArmourRatio * part;
        const racine = a ? (Math.sqrt(max(b * b + 4 * a * but * d.armure, 0)) - b) / (2 * a) : Infinity;
        const sans = (d.coup / part / d.resiste / d.apres) * (1 - (d.ajout * d.apres) / d.coup);
        coup = Math.floor(max(min(racine, sans / (1 - D[t].plafond / 100)), sans));
        if (part !== 1) melange = true;
      }
      plus = min(plus, coup);
    }
    // dégâts répartis sur plusieurs types : on ajuste en rejouant le coup
    if (melange && Number.isFinite(plus)) {
      let avant;
      for (let n = 1; n <= misc.maxHitSmoothingPasses; n++) {
        const recus = {};
        for (const vers of TYPES) {
          const part = coups.parts[t][vers];
          if (part > 0 || D[vers].ajout) recus[vers] = apresReduction(t, vers, (plus * part) / 100);
        }
        const p = encaisser(R, pleines(R), recus);
        const trop = p.surplus - p.reste;
        let rapport = 0;
        for (const vers in recus) if (D[vers].coup > 0) rapport = max(rapport, (trop + D[vers].coup) / D[vers].coup);
        if (rapport <= 0) rapport = 1;
        const pas = n > 1 && avant ? min(Math.abs((trop - avant) / avant), 2) : 1;
        const ajuste = pas > 1 ? -trop / pas : n > 1 ? -trop * pas : 0;
        avant = trop;
        plus = (plus + ajuste) / Math.sqrt(rapport);
        if (Math.abs(trop) < 1) break;
      }
    }
    out[`${t}MaximumHitTaken`] = Number.isFinite(plus) ? arrondir(plus / coups.mult[t]) : Infinity;
  }
  return out;
}
