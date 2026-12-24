// Créatures (moteur de calcul, S20) : leurs statistiques et les dégâts de chacune de leurs aptitudes. Suit
// createMinionSkills et initMinionModDB de Path of Building (Modules/CalcActiveSkill.lua et CalcPerform.lua).
//
// Une Créature se calcule comme un personnage : on lui fabrique un « env » à elle, où env.joueur est la Créature, et le reste du
// moteur (stats.mjs, degats.mjs) s'en sert sans le savoir. Elle ne reçoit du personnage que ce qui vise les Créatures : les
// effets « vos Créatures ont… », ceux des gemmes de soutien, et les bienfaits et Auras qui s'étendent aux alliés.
//
// Les Spectres et les Compagnons capturés sont le monstre que porte la gemme du build (gem.monstre, src/core/monstres.mjs).
// L'Écuyer du Chevalier porte ses propres objets et utilise les aptitudes qu'on lui donne : voir ecuyer.mjs.
import { creerSavoir, donneesArme } from './aptitudes.mjs';
import { aptitudesEcuyer, equiperEcuyer, ID_ECUYER, nombreAptitudes, ordresDeLEcuyer } from './ecuyer.mjs';
import { BaseMods, arrondir, mettreAEchelle } from './mods.mjs';
import { calculerActeur } from './stats.mjs';
import { ModFlag } from './drapeaux.mjs';
import { niveauEcuyer } from '../ecuyer.mjs';

const ELEMENTS = ['Fire', 'Cold', 'Lightning', 'Chaos'];
const TYPES = ['Physical', ...ELEMENTS];
const SANS_SAVOIR = 'MeleeAtAnimationSpeed';

/** Ids des Créatures qu'appelle une aptitude (vide : inconnues de Path of Building, ou au choix du joueur). */
export function creaturesDe(apt, catalogue) {
  const ids = [...(creatureAuChoix(apt) && apt.gemme?.monstre ? [apt.gemme.monstre] : apt.effet.listeCreatures || []), ...apt.soutiens.flatMap((s) => s.effet.ajouteCreatures || [])];
  return [...new Set(ids)].filter((id) => catalogue.creatures[id]);
}
/** Le joueur choisit lui-même le monstre (Spectre, Compagnon capturé). */
export const creatureAuChoix = (apt) => /^(Spectre|Companion): /.test(apt.effet.nom);

/** Combien de ces Créatures peuvent exister en même temps (null : le jeu n'a pas de limite propre, l'Esprit décide). */
export function limiteCreatures(env, apt, id) {
  if (id === ID_ECUYER) return 1;
  const { limite } = env.catalogue.creatures[id];
  if (!limite) return null;
  const { mods: m, cfg } = apt;
  const val = (nom) => m.somme('BASE', cfg, nom) * m.multiplicateurDe(cfg, nom);
  return Math.floor(env.joueur.mods.impose(null, limite) ?? val(limite) + val('ActiveMinionLimit')) || null;
}

/** Niveau de la Créature : celui que donne la gemme qui l'appelle, entre 1 et 100. */
function niveauCreature(env, apt, id) {
  if (id === ID_ECUYER) return niveauEcuyer(env.niveau);
  const { minionLevel, minionLevelIsEnemyLevel, minionLevelIsPlayerLevel } = apt.donnees;
  const n = minionLevelIsEnemyLevel ? env.ennemi.niveau : minionLevelIsPlayerLevel ? Math.min(env.niveau, minionLevelIsPlayerLevel) : minionLevel || env.catalogue.niveauxCreatures[apt.niveau - 1];
  return Math.max(1, Math.min(100, n || 1));
}

/** La Créature telle qu'elle est appelée : { id, nom, niveau, mods, stats, objets, armes, parent, ennemi }. */
function appeler(env, apt, id) {
  const { catalogue, constantes: { monstres, creature: depart }, joueur, ennemi } = env;
  const d = catalogue.creatures[id];
  const niveau = niveauCreature(env, apt, id);
  const compagnon = apt.types.has(catalogue.types.Companion);
  const de = (table) => monstres[table][niveau - 1];
  const c = { id, nom: d.nom, niveau, stats: {}, objets: {}, parent: joueur, ennemi };
  const m = (c.mods = new BaseMods(c));
  c.joueur = c; // le moteur calcule cet acteur-là ; « player » dans une condition désigne toujours le personnage (parent)
  m.multiplicateurs.Level = niveau;
  m.ajouterListe(depart.mods);
  const base = (nom, v, type = 'BASE', ...reste) => m.nouveau(nom, type, v, 'Base', ...reste);
  base('Life', Math.floor(de(d.hostile ? 'vie' : 'vieAllie') * d.vie));
  if (d.bouclier) base('LifeConvertToEnergyShield', d.bouclier * 100);
  base('Armour', arrondir(de('armure') * (d.armure || 1)));
  base('Evasion', arrondir(de('evasion') * (d.evasion || 1)));
  const val = (nom) => joueur.mods.somme('BASE', null, nom) * joueur.mods.multiplicateurDe(null, nom);
  if (joueur.mods.drapeau(null, 'MinionAccuracyEqualsAccuracy')) base('Accuracy', val('Accuracy'));
  else base('CannotBeEvaded', true, 'FLAG');
  base('CritMultiplier', depart.critique);
  // Puits ombral : ces Créatures sont remplacées par des Âmes ombrales
  if (joueur.mods.drapeau(null, 'UmbralWell') && apt.mods.somme('BASE', apt.cfg, 'UmbralWellBuffValue') > 0) base('DealNoDamage', true, 'FLAG');
  const resistances = (d.monstre && compagnon && d.resistancesCompagnon) || d.resistances;
  ELEMENTS.forEach((e, i) => base(`${e}Resist`, resistances[i]));
  base('ProjectileCount', 1);
  base('PhysicalHeavyStunBuildup', depart.etourdissementPhysique, 'MORE');
  base('EnemyHeavyStunBuildup', depart.etourdissementMelee, 'MORE', ModFlag.Melee);
  m.ajouterListe((d.mods || []).map((x) => ({ ...x, source: `Creature:${id}` })));
  m.ajouterListe(apt.modsEnPlus || []);
  m.ajouterListe(joueur.modsCreatures || []);

  // --- son arme : la sienne, ou celle du personnage
  const table = d.hostile || d.monstre ? 'degats' : 'degatsAllie';
  const degats = Math.floor(de(table)) * d.degats * (d.fixe ? 1 : d.temps);
  // un monstre capturé garde ses dégâts d'ennemi, ramenés à ceux d'une Créature de ce niveau
  if (d.monstre) base('Damage', (arrondir((de('degatsAllie') / de('degats')) * catalogue.correctionMonstre, 2) - 1) * 100, 'MORE');
  c.armes = { 1: { type: d.arme || 'None', AttackRate: 1 / d.temps, CritChance: d.critique, PhysicalMin: Math.floor(degats * (1 - d.ecart)), PhysicalMax: Math.floor(degats * (1 + d.ecart)), source: `Creature:${id}` }, 2: {} };
  const arme = joueur.objets['Weapon 1'];
  if (apt.effet.equipementCreature && arme) {
    c.armes[1] = donneesArme(arme, 1) || c.armes[1];
    c.objets['Weapon 1'] = arme;
    m.ajouterListe(arme.mods);
  }

  // --- attributs partagés par le personnage
  for (const [drapeau, a, part] of [['StrengthAddedToMinions', 'Str', 1], ['HalfStrengthAddedToMinions', 'Str', 0.5], ['DexterityAddedToMinions', 'Dex', 1], ...(compagnon ? [['StrengthAddedToCompanions', 'Str', 1], ['DexterityAddedToCompanions', 'Dex', 1]] : [])]) {
    if (joueur.mods.drapeau(null, drapeau)) base(a, arrondir((joueur.stats[a] ?? 0) * part));
  }
  return c;
}

const colle = (nom) => nom.replace(/ /g, '');
const aEchelle = (mods, mult) => mods.map((m) => mettreAEchelle(m, mult));

/** Bienfaits et Auras du personnage que reçoit aussi la Créature. */
function bienfaits(env, c) {
  const { joueur } = env;
  const J = joueur.mods;
  const m = c.mods;
  const cachee = m.drapeau(null, 'HiddenMonster');
  const aurasPourSoi = J.drapeau(null, 'SelfAurasCannotAffectAllies', 'SelfAurasOnlyAffectYou', 'SelfAuraSkillsCannotAffectAllies');
  const recus = new Map();
  for (const apt of env.aptitudes) {
    if (apt.impossible || (env.sansEffets?.has(`${apt.cleGroupe}:${apt.id}`) && apt !== env.principale)) continue;
    const { mods: A, cfg, drapeaux: d } = apt;
    for (const e of apt.effets) {
      if (e.condition && !A.condition(e.condition, cfg)) continue;
      if (e.conditionEnnemi && !env.ennemi.mods.condition(e.conditionEnnemi)) continue;
      let liste = null;
      if (e.type === 'Buff' && (!d.totem || e.pourTotem) && (e.pourCreatures || (e.allies && !cachee) || (A.drapeau(null, 'BuffAppliesToAllies') && !cachee))) {
        const [qui, avec] = e.deLAptitude ? [A, cfg] : [J, null];
        const mult = (1 + (qui.somme('INC', avec, 'BuffEffect') + m.somme('INC', null, 'BuffEffectOnSelf')) / 100) * qui.plus(avec, 'BuffEffect') * m.plus(null, 'BuffEffectOnSelf') * qui.multiplicateurDe(avec, 'Magnitude');
        liste = aEchelle(e.mods, mult);
      } else if (e.type === 'Aura' && !cachee && !aurasPourSoi) {
        const mult = (1 + (A.somme('INC', cfg, 'AuraEffect', 'BuffEffect') + m.somme('INC', cfg, 'BuffEffectOnSelf', 'AuraEffectOnSelf')) / 100) * A.plus(cfg, 'AuraEffect', 'BuffEffect') * m.plus(cfg, 'BuffEffectOnSelf', 'AuraEffectOnSelf') * A.multiplicateurDe(cfg, 'Magnitude');
        liste = aEchelle([...e.mods, ...J.liste(cfg, 'ExtraAuraEffect').map((x) => x.mod)], mult);
        m.conditions.AffectedByAura = true;
      }
      if (!liste) continue;
      m.conditions[`AffectedBy${colle(e.nom)}`] = true;
      const deja = recus.get(e.nom);
      if (!deja) recus.set(e.nom, liste);
      else for (const x of liste) {
        const i = x.t === 'LIST' ? -1 : deja.findIndex((y) => y.n === x.n && y.t === x.t && (y.f || 0) === (x.f || 0) && (y.k || 0) === (x.k || 0) && JSON.stringify(y.g || []) === JSON.stringify(x.g || []));
        if (i < 0) deja.push(x);
        else if (typeof x.v === 'number' && x.v > deja[i].v) deja[i] = x;
      }
    }
  }
  for (const liste of recus.values()) m.ajouterListe(liste);
  // « Les Alliés dans votre Présence… » (Sceptres, passifs)
  if (cachee || J.drapeau(null, 'SelfAurasCannotAffectAllies')) return;
  const mult = m.multiplicateurDe(null, 'BuffEffectOnSelf', 'AuraEffectOnSelf');
  for (const { valeur, mod } of J.detail('LIST', null, 'ExtraAura')) m.ajouter({ ...mettreAEchelle(valeur.mod, mult), source: valeur.mod.source || mod.source });
}

/** Ids des aptitudes de la Créature id : les siennes, et celles que lui donnent un soutien ou un objet. */
export function savoirsCreature(env, apt, id) {
  const { effets, creatures } = env.catalogue;
  const ids = [...creatures[id].savoirs];
  for (const v of apt.mods.liste(apt.cfg, 'ExtraMinionSkill')) if (!v.minionList || v.minionList.includes(id)) ids.push(v.skillId);
  const connus = ids.filter((id) => effets[id]);
  return connus.length ? connus : [SANS_SAVOIR].filter((id) => effets[id]);
}

/** Le jeu ne donne pas la vitesse d'attaque de quelques monstres : leurs dégâts par seconde n'auraient pas de sens. */
export const cadenceInconnue = (catalogue, id, savoir) => !!catalogue.creatures[id].monstre && !catalogue.creatures[id].temps && !!catalogue.effets[savoir].jeux[0].drapeaux?.attack;

/**
 * Parties d'une attaque de Créature qui infligent des dégâts (leur rang) : le lancer d'un Projectile, puis son explosion… Le jeu
 * range aussi parmi elles des parties cachées et d'autres qui ne blessent pas (la Rune que pose une Créature).
 */
export function partiesSavoir(effet) {
  const utiles = effet.jeux.map((j, i) => (j.nom === 'Hidden' || (j.stats || []).some(([s, v]) => s === 'base_deal_no_damage' && v) ? -1 : i)).filter((i) => i >= 0);
  return utiles.length ? utiles : [0];
}

/** Niveau d'une de ses aptitudes : le plus haut que permet le niveau de la Créature. */
function niveauSavoir(effet, niveau) {
  const n = typeof effet.niveaux === 'number' ? effet.niveaux : effet.niveaux.length;
  if (n <= 1) return 1;
  const requis = effet.parNiveau?.levelRequirement;
  let out = 1;
  for (let i = 0; i < n; i++) {
    if ((Array.isArray(requis) ? requis[i] : requis) > niveau) break;
    out = i + 1;
  }
  return out;
}

/** L'« env » d'une Créature, avec tout ce qu'elle reçoit du personnage : il ne reste qu'à lui donner ses aptitudes. */
function preparer(env, apt, id) {
  const c = appeler(env, apt, id);
  const m = c.mods;
  if (id === ID_ECUYER) equiperEcuyer(env, apt, c);
  for (const { valeur, mod } of apt.mods.detail('LIST', apt.cfg, 'MinionModifier')) if (!valeur.type || valeur.type === id) m.ajouter({ ...valeur.mod, source: valeur.mod.source || mod.source });
  for (const nom of m.liste(null, 'Keystone')) m.ajouterListe(env.modsDeCle(nom));
  bienfaits(env, c);
  return { ...env, joueur: c, niveau: c.niveau, creature: true, racine: null, sources: null, enCours: null, copier: null, aptitudes: [], principale: null, permanentsSeulement: false };
}

/**
 * Dégâts d'Attaque que l'arme du personnage donne à une Créature : « Les Compagnons gagnent des Dégâts d'Attaque supplémentaires
 * équivalant à 60% des dégâts de votre arme principale », et la même règle pour les Alliés dans votre Présence.
 */
function degatsDeLArme(env, m) {
  const { joueur } = env;
  if (!joueur.objets['Weapon 1']?.arme) return [];
  const sources = new Set(m.detail('FLAG', null, 'GainMainHandDmgFromParent').map((x) => x.mod.source));
  const parts = joueur.mods.detail('BASE', null, 'Multiplier:MainHandDamageToAllies').filter((x) => sources.has(x.mod.source));
  return parts.flatMap(({ valeur, mod }) => TYPES.flatMap((t) => ['Min', 'Max'].map((b) => ({ n: t + b, t: 'BASE', v: Math.ceil(((joueur.armes[1][t + b] || 0) * valeur) / 100), source: mod.source })))).filter((x) => x.v);
}

/** Aptitudes de l'Écuyer, avec la raison pour laquelle il ne peut pas en utiliser certaines (avant ou après calculer(env)). */
export const savoirsEcuyer = (env, apt) => aptitudesEcuyer(env, preparer(env, apt, ID_ECUYER), apt);

/**
 * Les valeurs de l'Écuyer (Vie, Armure, attributs…) avec ce qu'il porte, ou null si le personnage n'en a pas. Ce qu'il change à
 * l'ennemi s'ajoute à env : à appeler sur un env qui ne sert qu'à ça.
 */
export function statsEcuyer(env) {
  const apt = env.aptitudes?.find((a) => a.groupeEcuyer);
  if (!apt) return null;
  const lui = preparer(env, apt, ID_ECUYER);
  lui.aptitudes = aptitudesEcuyer(env, lui, apt).filter((a) => !a.ordre);
  lui.principale = lui.aptitudes.find((a) => !a.impossible) || null;
  return calculerActeur(lui);
}

/** Une aptitude de l'Écuyer : comme calculerCreature(), avec son équipement, ses soutiens, et les Cris et Marques qu'il a aussi. */
function calculerEcuyer(env, apt, choisie, calculerDegats, partie) {
  const lui = preparer(env, apt, ID_ECUYER);
  const c = lui.joueur;
  lui.aptitudes = aptitudesEcuyer(env, lui, apt, { [choisie]: partie });
  const savoir = lui.aptitudes.find((a) => a.id === choisie);
  if (!savoir) return null;
  // les ordres qu'on ne lui donne pas ne comptent pas ; celui qu'on regarde s'ajoute aux aptitudes qu'il a enchâssées
  lui.aptitudes = lui.aptitudes.filter((a) => !a.ordre || a === savoir);
  const autres = nombreAptitudes(lui.aptitudes);
  const J = env.joueur.mods.multiplicateurs;
  J.SquireSkillsUsed ??= autres + (savoir.ordre ? 1 : 0);
  env.joueur.stats.SquireSkillsMax = autres + ordresDeLEcuyer(env);
  env.ecuyer = lui; // pour dire d'où viennent les chiffres (fiche.mjs)
  const deLArme = degatsDeLArme(env, c.mods);
  for (const a of lui.aptitudes) if (a.mods && a.types.has(env.catalogue.types.Attack)) a.mods.ajouterListe(deLArme);
  lui.principale = savoir;
  calculerActeur(lui);
  c.stats.Life ??= 0;
  return {
    qui: { id: ID_ECUYER, nom: env.catalogue.creatures[ID_ECUYER].nom, niveau: c.niveau, limite: 1, parUtilisation: 1, vie: c.stats.Life, stats: { ...c.stats }, aptitudes: autres },
    savoir, lui, r: calculerDegats(lui, savoir),
  };
}

/** Vie maximale d'une Créature : elle peut prendre des dégâts à la place du personnage (survie.mjs). */
export const vieCreature = (env, apt, id) => calculerActeur(preparer(env, apt, id)).Life || 0;

/**
 * Une aptitude (savoirsCreature) d'une Créature. À appeler une fois, après calculer(env) : elle profite des effets du
 * personnage, et ce qu'elle change à l'ennemi s'ajoute à lui.
 * @param partie rang de la partie à calculer (partiesSavoir)
 * @returns { qui: { id, nom, niveau, limite, parUtilisation, vie, stats }, savoir: son aptitude, lui: son env (Écuyer), r: résultat de calculerDegats }, ou null
 */
export function calculerCreature(env, apt, id, choisie, calculerDegats, partie = 0) {
  if (id === ID_ECUYER) return calculerEcuyer(env, apt, choisie, calculerDegats, partie);
  const d = env.catalogue.creatures[id];
  const lui = preparer(env, apt, id);
  const c = lui.joueur;
  const { effets } = env.catalogue;
  const deLArme = degatsDeLArme(env, c.mods);
  for (const s of savoirsCreature(env, apt, id)) {
    const savoir = creerSavoir(lui, effets[s], niveauSavoir(effets[s], c.niveau), apt, s === choisie && effets[s].jeux[partie] ? partie : 0);
    savoir.donnees.damageEffectiveness = 1 + (apt.donnees.minionDamageEffectiveness || 0) / 100;
    if (d.correction) {
      savoir.mods.nouveau('Damage', 'MORE', -100 * d.correction, 'Base', ModFlag.Attack);
      savoir.mods.nouveau('Speed', 'MORE', 100 * d.correction, 'Base', ModFlag.Attack);
    } else if (d.degats !== 1 && !/spectre|companion/i.test(apt.effet.nom)) savoir.mods.nouveau('AddedDamage', 'MORE', (d.degats - 1) * 100, `Creature:${id}`, ModFlag.Attack);
    if (savoir.types.has(env.catalogue.types.Attack)) savoir.mods.ajouterListe(deLArme);
    lui.aptitudes.push(savoir);
  }
  const savoir = lui.aptitudes.find((a) => a.id === choisie);
  if (!savoir) return null;
  lui.principale = savoir; // comme pour le personnage, elle décide de ce que la Créature a fait récemment
  calculerActeur(lui);
  c.stats.Life ??= 0;
  const parUtilisation = Math.floor(apt.mods.somme('BASE', apt.cfg, 'MinionPerCastCount') * apt.mods.multiplicateurDe(apt.cfg, 'MinionPerCastCount')) || 1;
  const qui = { id, nom: d.nom, niveau: c.niveau, limite: limiteCreatures(env, apt, id), parUtilisation, vie: c.stats.Life, stats: { ...c.stats } };
  return { qui, savoir, r: calculerDegats(lui, savoir) };
}
