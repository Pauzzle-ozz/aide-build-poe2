// Ce que les aptitudes donnent au personnage ou à l'ennemi (moteur de calcul, S18) : bienfaits, Auras, affaiblissements,
// Malédictions, réserves qu'elles occupent, et Exposition. Suit Modules/CalcPerform.lua et CalcDefence.lua de Path of
// Building. env.aptitudes vient de creerAptitudes() ; sans elles, rien ne change.
import { statsEffet } from './aptitudes.mjs';
import { arrondir, mettreAEchelle } from './mods.mjs';

const colle = (nom) => nom.replace(/ /g, '');
/** Ce qui désigne les effets d'une aptitude dans les réglages (« ne pas compter cette Malédiction »). */
export const cleEffets = (apt) => `${apt.cleGroupe}:${apt.id}`;
const memes = (a, b) => a.n === b.n && a.t === b.t && (a.f || 0) === (b.f || 0) && (a.k || 0) === (b.k || 0) && JSON.stringify(a.g || []) === JSON.stringify(b.g || []);

/** Deux aptitudes qui donnent le même effet ne s'additionnent pas : la plus forte l'emporte, effet par effet. */
function fondre(table, nom, mods) {
  const liste = table.get(nom);
  if (!liste) return void table.set(nom, [...mods]);
  for (const m of mods) {
    const i = m.t === 'LIST' ? -1 : liste.findIndex((x) => memes(x, m));
    if (i < 0) liste.push(m);
    else if (typeof m.v === 'number' && m.v > liste[i].v) liste[i] = m;
  }
}
const aEchelle = (mods, mult) => mods.map((m) => mettreAEchelle(m, mult));

/** Conditions tirées de l'aptitude principale (« si vous avez touché récemment », « en forme d'Ours »…). */
export function conditionsPrincipale(env) {
  const apt = env.principale;
  if (!apt || apt.impossible) return;
  const { mods: m } = env.joueur;
  const c = m.conditions;
  const d = apt.drapeaux;
  const T = env.catalogue.types;
  const a = (t) => apt.types.has(T[t]);
  if (!apt.donnees.triggered && !d.trap && !d.mine && !d.totem) {
    if (d.attack) c.AttackedRecently = true;
    else if (d.spell) c.CastSpellRecently = true;
    if (a('Movement')) c.UsedMovementSkillRecently = true;
    if (d.minion && d.duration) c.UsedMinionSkillRecently = true;
    if (a('Channel')) c.Channelling = true;
  }
  for (const [t, forme] of [['Bear', 'BearForm'], ['Wolf', 'WolfForm'], ['Wyvern', 'WyvernForm']]) if (a(t)) c.Shapeshifted = c[forme] = true;
  if (a('Bear')) {
    for (const e of ['Fire', 'Cold', 'Lightning']) m.nouveau(`ArmourAppliesTo${e}DamageTaken`, 'BASE', 30, 'Forme:Bear');
    m.nouveau('Armour', 'BASE', 10, 'Forme:Bear', { type: 'Multiplier', var: 'Level', base: 10 });
  }
  if (a('Wolf')) m.nouveau('MovementSpeed', 'INC', 30, 'Forme:Wolf');
  if (a('Wyvern')) for (const n of ['EnergyShieldRechargeFaster', 'StunThreshold', 'AilmentThreshold']) m.nouveau(n, 'INC', 50, 'Forme:Wyvern');
  if (d.hit && !d.fakeHit && !d.trap && !d.mine && !d.totem) {
    c.HitRecently = true;
    if (d.spell) c.HitSpellRecently = true;
  }
  if (d.totem) {
    c.HaveTotem = c.SummonedTotemRecently = true;
    if (d.hit) c.TotemsHitRecently = true;
    if (d.hit && d.spell) c.TotemsSpellHitRecently = true;
  }
}

/**
 * Bienfaits, Auras, affaiblissements et Malédictions des aptitudes utilisables. env.permanentsSeulement : seulement ceux des
 * aptitudes persistantes, que le personnage a tout le temps (page Personnage).
 */
export function appliquerEffets(env) {
  if (!env.aptitudes) return;
  const { joueur, ennemi } = env;
  const J = joueur.mods;
  const E = ennemi.mods;
  const T = env.catalogue.types;
  const bienfaits = new Map();
  const affaiblissements = new Map();
  const maledictions = [];
  env.effetsAptitudes = [];
  for (const apt of env.aptitudes) {
    const { mods: m, cfg, drapeaux: d, donnees: don } = apt;
    if (env.permanentsSeulement && !apt.types.has(T.Persistent)) continue;
    if (env.sansEffets?.has(cleEffets(apt)) && apt !== env.principale) continue; // le joueur ne la compte pas (page Dégâts)
    for (const e of apt.impossible ? [] : apt.effets) {
      if (e.condition && !m.condition(e.condition, cfg)) continue;
      if (e.conditionEnnemi && !E.condition(e.conditionEnnemi)) continue;
      const nom = colle(e.nom);
      const ampleur = m.multiplicateurDe(cfg, 'Magnitude');
      const garder = (cible, mult) => env.effetsAptitudes.push({ nom: e.nom, type: e.type, aptitude: apt.id, groupe: apt.groupe, cle: cleEffets(apt), cible, mult });
      if (e.type === 'Buff' || e.type === 'Guard') {
        if ((d.totem && !e.pourTotem) || e.pasPourJoueur || e.allies) continue;
        const [qui, c] = e.deLAptitude ? [m, cfg] : [J, null];
        const inc = qui.somme('INC', c, 'BuffEffect', 'BuffEffectOnSelf', 'BuffEffectOnPlayer') + (e.type === 'Buff' ? m.somme('INC', c, `${nom}Effect`) : 0);
        const mult = (1 + inc / 100) * qui.plus(c, 'BuffEffect', 'BuffEffectOnSelf') * qui.multiplicateurDe(c, 'Magnitude');
        J.conditions[`AffectedBy${nom}`] = true;
        fondre(bienfaits, e.nom, aEchelle(e.mods, mult));
        if (don.thisIsNotABuff) bienfaits.get(e.nom).pasUnBienfait = true;
        garder('joueur', mult);
      } else if (e.type === 'Aura') {
        if (don.auraCannotAffectSelf) continue;
        const noms = ['AuraEffect', 'BuffEffect', 'BuffEffectOnSelf', 'AuraEffectOnSelf', 'AuraBuffEffect', 'SkillAuraEffectOnSelf'];
        const mult = (1 + m.somme('INC', cfg, ...noms) / 100) * m.plus(cfg, ...noms) * ampleur;
        J.conditions.AffectedByAura = J.conditions[`AffectedBy${nom}`] = true;
        fondre(bienfaits, e.nom, aEchelle([...e.mods, ...enPlus(J, cfg, 'ExtraAuraEffect')], mult));
        garder('joueur', mult);
      } else if (e.type === 'Debuff' || e.type === 'AuraDebuff') {
        let n = don.stackCount || 1;
        if (e.cumul) {
          n = m.somme('BASE', cfg, `Multiplier:${e.cumul}`);
          if (e.cumulMax) n = Math.min(n, e.cumulMax);
          else if (e.cumulMaxVar) n = Math.min(n, m.somme('BASE', cfg, `Multiplier:${e.cumulMaxVar}`));
        }
        if (n <= 0) continue;
        E.conditions[`AffectedBy${nom}`] = J.conditions[`AffectedBy${nom}`] = true;
        let mult;
        let mods = e.mods;
        if (e.type === 'Debuff') mult = m.multiplicateurDe(cfg, 'DebuffEffect') * ampleur * m.multiplicateurDe(cfg, `${nom}Magnitude`);
        else {
          mult = J.drapeau(null, 'SelfAurasOnlyAffectYou') ? 0 : m.multiplicateurDe(cfg, 'AuraEffect', 'BuffEffect', 'DebuffEffect') * ampleur;
          mods = [...mods, ...enPlus(J, cfg, 'ExtraAuraDebuffEffect')];
        }
        const liste = aEchelle(mods, mult * n);
        if (don.stackCount || e.cumul) liste.push({ n: `Multiplier:${e.nom}Stack`, t: 'BASE', v: n, source: `Skill:${apt.id}` });
        fondre(affaiblissements, e.nom, liste);
        garder('ennemi', mult * n);
      } else if (e.type === 'Warcry') {
        // Attaques que le Cri renforce : selon la Puissance des ennemis autour
        const P = (type) => J.somme(type, null, 'WarcryPower');
        const puissance = J.impose(null, 'WarcryPower') ?? Math.max(P('BASE') * (1 + P('INC') / 100), J.somme('BASE', null, 'MinimumWarcryPower'));
        const par = m.somme('BASE', null, 'WarcryPowerPer');
        const cri = colle(e.nom.replace(/ Cry|'s/g, ''));
        const propres = m.somme('BASE', env.principale?.cfg || null, `${cri}EmpoweredAttacks`);
        const renforcees = (par > 0 ? Math.floor(Math.min(puissance, m.somme('BASE', null, 'WarcryPowerCap')) / par) : 0) + propres;
        if (renforcees > 0) {
          J.nouveau(`Num${cri}Empowers`, 'BASE', (renforcees + m.somme('BASE', null, 'ExtraEmpoweredAttacks')) * m.plus(null, 'ExtraEmpoweredAttacks'), `Skill:${apt.id}`);
          J.multiplicateurs.EmpoweringWarcryCount = (J.multiplicateurs.EmpoweringWarcryCount || 0) + 1;
        }
        J.conditions[`AffectedBy${cri}`] = true;
        garder('joueur', 1);
      } else if (e.type === 'Curse' || e.type === 'CurseBuff') {
        const marque = apt.types.has(T.Mark);
        const aura = apt.types.has(T.Aura);
        J.conditions[`SelfCast${nom}`] = !(apt.types.has(T.Triggered) || aura);
        if (E.drapeau(null, 'Hexproof') && !marque && !J.drapeau(null, 'CursesIgnoreHexproof') && !don.ignoreHexproof) continue;
        const inc = m.somme('INC', cfg, 'CurseEffect') + E.somme('INC', null, 'CurseEffectOnSelf') + (aura ? m.somme('INC', cfg, 'AuraEffect') : 0);
        const mult = aura && J.drapeau(null, 'SelfAurasOnlyAffectYou') ? 0 : (1 + inc / 100) * m.plus(cfg, 'CurseEffect') * ampleur * (marque ? 1 : E.plus(null, 'CurseEffectOnSelf'));
        const sansLimite = !marque && (m.drapeau(cfg, 'CursesIgnoreCurseLimit') || !!don.ignoreCurseLimit);
        const soi = e.type === 'CurseBuff';
        const echelle = soi ? mult * (1 + J.somme('INC', cfg, 'BuffEffectOnSelf') / 100) * J.plus(cfg, 'BuffEffectOnSelf') : mult;
        maledictions.push({ nom: e.nom, marque, sansLimite, soi, mods: e.mods.map((x) => mettreAEchelle(x, echelle, { auPlusProche: true })) });
        garder(soi ? 'joueur' : 'ennemi', mult);
      }
    }
    const flammes = !apt.impossible && !m.drapeau(cfg, 'RemnantsAffectAllies') && flammesDeChayula(m, cfg);
    if (flammes) {
      J.conditions[`AffectedBy${colle(apt.effet.nom)}`] = true;
      fondre(bienfaits, apt.effet.nom, [{ n: 'DamageGainAsChaos', t: 'BASE', v: flammes, source: `Skill:${apt.id}` }]);
      env.effetsAptitudes.push({ nom: apt.effet.nom, type: 'Buff', aptitude: apt.id, groupe: apt.groupe, cle: cleEffets(apt), cible: 'joueur', mult: 1 });
    }
    if (!apt.impossible && m.drapeau(null, 'Condition:CanWither')) J.nouveau('WitherEffectStack', 'MAX', Math.floor(5 * (1 + J.somme('INC', null, 'WitherEffect') / 100)), `Skill:${apt.id}`);
    if (!apt.impossible && m.drapeau(null, 'ApplyCriticalWeakness')) J.nouveau('ApplyCriticalWeakness', 'FLAG', true, `Skill:${apt.id}`);
  }
  for (const liste of bienfaits.values()) {
    J.ajouterListe(liste);
    if (!liste.pasUnBienfait) J.multiplicateurs.BuffOnSelf = (J.multiplicateurs.BuffOnSelf || 0) + 1;
  }
  for (const liste of affaiblissements.values()) E.ajouterListe(liste);
  poserMaledictions(env, maledictions);
}

/** Flammes pourpres de Chayula ramassées : % de dégâts gagnés sous forme de dégâts de Chaos, arrondi pour chaque flamme. */
function flammesDeChayula(m, cfg) {
  const parFlamme = m.somme('BASE', cfg, 'BreachFlameChaosGain');
  if (parFlamme <= 0 || m.drapeau(cfg, 'BreachFlameOnlyRed', 'BreachFlameOnlyBlue')) return 0;
  const double = m.drapeau(cfg, 'BreachFlameEffectDoubled') ? 2 : 1;
  return Math.floor(parFlamme * m.multiplicateurDe(cfg, 'RemnantEffect') * double) * m.somme('BASE', cfg, 'Multiplier:PurpleFlamesCount');
}

/** Décomposition de l'ennemi : ce que les aptitudes en infligent et en retirent par seconde, et la part du temps où il en reste. */
export function decomposition(env) {
  const { joueur: { mods: J }, ennemi: { mods: E } } = env;
  const [inflige, retire] = [new Map(), new Map()];
  for (const apt of env.aptitudes || []) {
    if (!apt.mods) continue;
    // la partie qui en inflige n'est pas toujours celle que l'on regarde
    const de = (stat) => Math.max(0, ...apt.effet.jeux.map((j) => (statsEffet(apt.effet, j, apt.rang)[stat] || 0) / 60));
    const garder = (table, v) => v > 0 && table.set(apt.id, Math.max(table.get(apt.id) || 0, v));
    garder(inflige, de('base_decay_to_inflict_per_minute') * apt.mods.multiplicateurDe(apt.cfg, 'DecayInflicted'));
    garder(retire, de('base_decay_to_consume_per_minute'));
  }
  const total = (table) => [...table.values()].reduce((x, v) => x + v, 0);
  const [plus, moins] = [total(inflige) + J.somme('BASE', null, 'DecayInflictedPerSecond'), total(retire)];
  const toujours = J.drapeau(null, 'EnemyAlwaysDecayed');
  if (!plus && !moins && !toujours) return;
  const part = toujours ? 1 : moins > 0 ? Math.min(plus / moins, 1) : 1;
  env.decomposition = { inflige: plus, retire: moins, part };
  if (part > 0) E.conditions.Decayed = true;
}

/** Modificateurs ajoutés à toutes les Auras (« vos Auras donnent aussi… »), semblables additionnés. */
function enPlus(mods, cfg, nom) {
  const out = [];
  for (const { mod } of mods.liste(cfg, nom)) {
    const deja = out.find((x) => memes(x, mod));
    if (deja) deja.v += mod.v;
    else out.push({ ...mod });
  }
  return out;
}

/** Une Malédiction et une Marque à la fois, sauf effet contraire : les premières de la liste comptent. */
function poserMaledictions({ joueur: { mods: J, stats: s }, ennemi: { mods: E } }, liste) {
  const limites = {
    false: J.drapeau(null, 'CurseLimitIsMaximumPowerCharges') ? s.PowerChargesMax : J.somme('BASE', null, 'EnemyCurseLimit'),
    true: J.somme('BASE', null, 'EnemyMarkLimit'),
  };
  const posees = [];
  for (const marque of [false, true]) for (const c of liste.filter((x) => x.marque === marque && !x.sansLimite)) {
    if (posees.some((x) => x.nom === c.nom && x.soi === c.soi)) continue;
    const noms = new Set(posees.filter((x) => x.marque === marque).map((x) => x.nom));
    if (noms.has(c.nom) || noms.size < limites[marque]) posees.push(c);
  }
  for (const c of liste) if (c.sansLimite && !posees.some((x) => x.nom === c.nom && x.soi === c.soi)) posees.push(c);
  J.multiplicateurs.CurseOnEnemy = new Set(posees.filter((c) => !c.marque).map((c) => c.nom)).size;
  for (const c of posees) {
    E.conditions[c.marque ? 'Marked' : 'Cursed'] = true;
    (c.soi ? J : E).ajouterListe(c.mods);
  }
}

/** Réserves occupées par les aptitudes persistantes : [{ reserve, fixe, pourcent, aptitude, groupe, calcul }]. */
export function reservationsAptitudes(env) {
  const out = [];
  if (!env.aptitudes) return out;
  const T = env.catalogue.types;
  for (const apt of env.aptitudes) {
    const { mods: m, cfg, donnees: don, types } = apt;
    if (apt.impossible) continue;
    const lien = types.has(T.SummonsTotem) && env.joueur.mods.drapeau(null, 'AncestralBond');
    if (!(types.has(T.HasReservation) && !types.has(T.ReservationBecomesCost)) && !lien) continue;
    const n = apt.niveauDonnees;
    const mult = Math.floor(m.plus(cfg, 'ReservationMultiplier') * 10000) / 10000;
    // Spectre ou Compagnon : l'Esprit que demande le monstre capturé
    const monstre = env.catalogue.creatures[apt.gemme?.monstre];
    const capture = monstre && (types.has(T.Companion) ? { spiritReservationPercent: monstre.espritCompagnon } : { spiritReservationFlat: monstre.esprit });
    const valeur = (cle) => capture?.[cle] ?? don[cle] ?? n[cle] ?? 0;
    const pools = {
      Mana: { fixe: valeur('manaReservationFlat'), pourcent: valeur('manaReservationPercent') },
      Life: { fixe: valeur('lifeReservationFlat'), pourcent: valeur('lifeReservationPercent') },
      Spirit: { fixe: valeur('spiritReservationFlat') + m.somme('BASE', cfg, 'ExtraSpirit'), pourcent: valeur('spiritReservationPercent') },
    };
    // Blasphème : un supplément par Malédiction soutenue
    if (types.has(T.IsBlasphemy)) {
      const soutenues = env.aptitudes.filter((a) => a !== apt && a.groupe === apt.groupe && a.soutiens.some((s) => s.instance === apt.gemme)).length;
      pools.Spirit.fixe += (don.blasphemyReservationFlatSpirit || 0) * soutenues;
    }
    if (m.drapeau(cfg, 'BloodMagicReserved')) for (const k of ['fixe', 'pourcent']) {
      pools.Life[k] += pools.Mana[k];
      pools.Mana[k] = 0;
    }
    const enVie = m.somme('BASE', cfg, 'LifeReservePercentPerSpirit');
    if (enVie > 0) {
      pools.Life.pourcent += (pools.Spirit.fixe + pools.Spirit.pourcent) * enVie;
      pools.Spirit.fixe = pools.Spirit.pourcent = 0;
    }
    for (const [reserve, p] of Object.entries(pools)) {
      const plus = m.plus(cfg, `${reserve}Reserved`, 'Reserved');
      const inc = m.somme('INC', cfg, `${reserve}Reserved`, 'Reserved');
      const efficacite = Math.max(m.somme('INC', cfg, `${reserve}ReservationEfficiency`, 'ReservationEfficiency'), -100);
      const efficacitePlus = m.plus(cfg, `${reserve}ReservationEfficiency`, 'ReservationEfficiency');
      const calculer = (base, decimales) => (plus > 0 && inc > -100 && base * mult !== 0 ? Math.max(arrondir((((base * mult * (100 + inc)) / 100) * plus) / (1 + efficacite / 100) / efficacitePlus, decimales), 0) : 0);
      let fixe = calculer(p.fixe, 0);
      const pourcent = calculer(p.pourcent, 2);
      if (types.has(T.MultipleReservation) || lien) fixe *= Math.max((apt.gemme?.nombre || 1) - m.somme('BASE', cfg, 'MinionFreeSpiritCount'), 0);
      if (fixe || pourcent) out.push({ reserve, fixe, pourcent, aptitude: apt.id, groupe: apt.groupe, calcul: { base: p.fixe || p.pourcent, mult, augmentation: inc, davantage: plus, efficacite, efficacitePlus } });
    }
  }
  return out;
}

/** Exposition : la plus forte de chaque élément baisse la Résistance de l'ennemi. */
export function exposition(env) {
  const { joueur: { mods: J }, ennemi: { mods: E } } = env;
  env.expositions = {};
  for (const e of ['Fire', 'Cold', 'Lightning']) {
    if (J.drapeau(null, 'ElementalEquilibrium') && E.drapeau(null, `Condition:HitBy${e}Damage`)) continue;
    const plus = J.somme('BASE', null, 'ExtraExposure', `Extra${e}Exposure`);
    const effet = J.somme('INC', null, `${e}ExposureEffect`);
    let force = 0;
    let source = null;
    for (const { valeur, mod } of E.detail('BASE', null, `${e}Exposure`)) {
      const deLAptitude = Math.max(0, ...(env.aptitudes || []).filter((a) => a.mods && !a.impossible && (mod.source === `Skill:${a.id}` || a.soutiens.some((s) => mod.source === `Skill:${s.effet.id}`))).map((a) => a.mods.somme('INC', { source: 'Skill' }, `${e}ExposureEffect`)));
      const v = Math.floor((valeur + plus) * ((effet + deLAptitude) / 100 + 1) * E.plus(null, 'ExposureEffectOnSelf'));
      if (v > force) [force, source] = [v, mod.source];
    }
    if (force <= 0) continue;
    force = Math.max(force, J.impose(null, 'ExposureMin') ?? 0);
    E.conditions[`Has${e}Exposure`] = E.conditions.HasExposure = J.conditions.AppliedExposureRecently = true;
    E.nouveau(`${e}Resist`, 'BASE', -force, source);
    env.expositions[e] = { force, source };
  }
}
