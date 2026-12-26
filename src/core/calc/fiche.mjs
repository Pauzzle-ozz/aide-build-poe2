// Fiche du personnage : ce que le moteur de calcul a trouvé, dit avec les rubriques et les mots de l'écran « Personnage »
// du jeu (jeu/CharacterPanelTabs et CharacterPanelStats). Trois usages :
//   - calculerFiche() : les stats d'un build ;
//   - ecarts() : ce qui change entre deux builds (« +12 Vie ») ;
//   - origines() : d'où vient une valeur (« D'où ça vient »).
// Sans module Node : utilisé par le navigateur, et prêt pour les outils MCP.
import { creerAptitudes, RAISONS } from './aptitudes.mjs';
import { rassembler, penaliteResistances } from './personnage.mjs';
import { calculer } from './stats.mjs';
import { statsEcuyer } from './creatures.mjs';
import { survie } from './survie.mjs';
import { armesEnsemble, ensembleDuSlot, nombreEnsembles, SLOT_LABEL, slotEnsemble, nomEmplacement } from '../build-model.mjs';
import { estSlotEcuyer, placeEcuyer } from '../ecuyer.mjs';
import { chasseCorps } from '../tatouages.mjs';
import { chassesJoyaux, estSlotJoyau, genreJoyau } from '../joyaux.mjs';
import { decrireObjet } from '../items-model.mjs';

// ---------------------------------------------------------------------------------------------------- Nombres

const INSECABLE = '\u00a0';
/** Nombre à la française : 1 240 ; 3,5. */
export function nombre(v, decimales = 0) {
  const p = 10 ** decimales;
  const r = Math.round((v + Number.EPSILON) * p) / p;
  return (Object.is(r, -0) ? 0 : r).toLocaleString('fr-FR', { maximumFractionDigits: decimales }).replace('-', '−');
}
export const signe = (v, d) => `${v > 0 ? '+' : ''}${nombre(v, d)}`;
const UNITES = { '%': `${INSECABLE}%`, s: `${INSECABLE}s`, '': '' };

const ATTRIBUT_FR = { Str: 'Force', Dex: 'Dextérité', Int: 'Intelligence' };

// ---------------------------------------------------------------------------------------------------- Rubriques

const ELEMENTS = [
  { cle: 'Fire', ton: 'fire', nom: 'feu', de: 'au feu' },
  { cle: 'Cold', ton: 'cold', nom: 'froid', de: 'au froid' },
  { cle: 'Lightning', ton: 'light', nom: 'foudre', de: 'à la foudre' },
  { cle: 'Chaos', ton: 'chaos', nom: 'chaos', de: 'au chaos' },
];
const contreMonstre = (s, env) => `un monstre ordinaire de niveau ${env.ennemi.niveau}`;
const present = (cle) => (s) => s[cle] > 0;
const part = (nom, texte) => ({ cle: nom, nom, nb: 1, texte });
const reserves = (s) => ({
  titre: 'Ce que vous avez à perdre',
  sources: [
    part('Vie', nombre(s.LifeUnreserved)), s.EnergyShield > 0 && part("Bouclier d'énergie", nombre(s.EnergyShield)), s.Ward > 0 && part('Sauvegarde runique', nombre(s.Ward)),
    s.manaPourVie > 0 && part(`Mana, qui prend ${nombre(s.manaPourVie)} % des dégâts`, nombre(Math.max(s.ManaUnreserved, 0))),
  ].filter(Boolean),
});
const ALLIES_DEVANT = { spectres: ['Vos Spectres prennent', 'leur Vie n’est pas connue'], totem: ['Votre Totem prend', 'sa Vie n’est pas connue'], compagnon: ['Votre Compagnon prend', 'sa Vie n’est pas connue'] };
/** Les alliés qui prennent des dégâts à votre place, en une phrase. */
const partage = (env) => (env.survie?.allies || []).map(({ qui, part: p, vie }) => {
  const [debut, inconnue] = ALLIES_DEVANT[qui];
  return `${debut} ${nombre(p * 100)} % des dégâts à votre place${vie == null ? `, mais ${inconnue} : le calcul n’en tient pas compte` : ''}.`;
}).join(' ');
/** Ce qui reste d'une réserve une fois les aptitudes persistantes actives ; l'écart n'est dit que s'il ne suit pas le maximum. */
const nonReserve = (cle, libelle) => ({
  id: `${cle}Unreserved`, libelle, reserve: cle, montre: (s) => s[`${cle}Unreserved`] < s[cle],
  ecart: (a, b) => (b[cle] - a[cle] !== b[`${cle}Unreserved`] - a[`${cle}Unreserved`] ? libelle : null),
});

/**
 * Une ligne de la fiche : { id, libelle, stat, unite, decimales, ton, montre(s), noms (modificateurs qui la composent),
 * base (noms des ajouts, s'ils diffèrent), piece (défense portée par les pièces d'équipement), phrase(s, env) (ce qu'il
 * faut savoir pour la lire), parts(s) (groupes tout prêts pour « D'où ça vient »), ecart (nom court dans « +12 Vie » ; null :
 * l'écart n'est pas annoncé), moinsMieux, infini (mot pour une valeur sans limite) }.
 */
export const RUBRIQUES = [
  {
    id: 'attributs',
    titre: 'Attributs',
    lignes: [
      { id: 'Str', libelle: 'Force', ton: 'str', noms: ['Str'], phrase: () => 'Chaque point donne 2 de Vie maximale.' },
      { id: 'Dex', libelle: 'Dextérité', ton: 'dex', noms: ['Dex'], phrase: () => 'Chaque point donne 6 de Score de Précision.' },
      { id: 'Int', libelle: 'Intelligence', ton: 'int', noms: ['Int'], phrase: () => 'Chaque point donne 2 de Mana.' },
    ],
  },
  {
    id: 'vie',
    titre: 'Vie',
    lignes: [
      { id: 'Life', libelle: 'Vie maximale', ecart: 'Vie', noms: ['Life'], phrase: (s) => (s.ChaosInoculation ? 'Inoculation du Chaos fixe la Vie maximale à 1.' : null) },
      nonReserve('Life', 'Vie maximale Non Réservée'),
      { id: 'LifeRegenRecovery', libelle: 'Récupération de Vie par seconde totale', ecart: 'Récupération de Vie par seconde', decimales: 1, noms: ['LifeRegen', 'LifeRecoveryRate'], base: ['LifeRegen', 'LifeRecovery'], part: { nom: 'LifeRegenPercent', de: 'Life', texte: 'de la Vie maximale' }, phrase: () => 'Régénération seule : les Flacons et le Drain ne sont pas comptés.' },
      { id: 'LifeRecoup', libelle: 'Dégâts subis Recouverts sous forme de Vie', unite: '%', noms: ['LifeRecoup'], montre: present('LifeRecoup') },
    ],
  },
  {
    id: 'mana',
    titre: 'Mana et Esprit',
    lignes: [
      { id: 'Mana', libelle: 'Mana', noms: ['Mana'] },
      nonReserve('Mana', 'Mana Non Réservé'),
      { id: 'ManaRegenRecovery', libelle: 'Récupération de Mana par seconde totale', ecart: 'Récupération de Mana par seconde', decimales: 1, noms: ['ManaRegen', 'ManaRecoveryRate'], base: ['ManaRegen', 'ManaRecovery'], part: { nom: 'ManaRegenPercent', de: 'Mana', texte: 'du Mana' }, phrase: () => 'Régénération seule : les Flacons et le Drain ne sont pas comptés.' },
      { id: 'ManaRecoup', libelle: 'Dégâts subis Recouverts sous forme de Mana', unite: '%', noms: ['ManaRecoup'], montre: present('ManaRecoup') },
      { id: 'Spirit', libelle: 'Esprit', noms: ['Spirit'], phrase: (s) => (s.SpiritUnreserved < s.Spirit ? "C'est le total. Vos aptitudes persistantes en réservent une partie." : null) },
      { ...nonReserve('Spirit', 'Esprit Non Réservé'), phrase: (s) => (s.SpiritUnreserved < 0 ? `Il manque ${nombre(-s.SpiritUnreserved)} Esprit pour garder toutes ces aptitudes actives.` : null) },
    ],
  },
  {
    id: 'bouclier',
    titre: "Bouclier d'énergie",
    lignes: [
      { id: 'EnergyShield', libelle: "Bouclier d'énergie maximal", ecart: "Bouclier d'énergie", noms: ['EnergyShield', 'Defences'], piece: 'bouclierEnergie' },
      { id: 'EnergyShieldRecharge', libelle: "Recharge de Bouclier d'énergie par seconde", decimales: 1, noms: ['EnergyShieldRecharge'], montre: present('EnergyShield'), phrase: (s) => (s.EnergyShieldRecharge > 0 ? `Commence ${nombre(s.EnergyShieldRechargeDelay, 2)} s après les derniers dégâts subis.` : "Un effet de votre build empêche la Recharge.") },
      { id: 'EnergyShieldRechargeDelay', libelle: "Délai de Recharge du Bouclier d'énergie", unite: 's', decimales: 2, moinsMieux: true, noms: ['EnergyShieldRechargeFaster'], sansFormule: true, montre: (s) => s.EnergyShield > 0 && s.EnergyShieldRecharge > 0, ecart: (a, b) => (a.EnergyShieldRecharge > 0 && b.EnergyShieldRecharge > 0 ? "Délai de Recharge du Bouclier d'énergie" : null) },
      { id: 'EnergyShieldRegenRecovery', libelle: "Récupération de Bouclier d'énergie par seconde totale", ecart: "Récupération de Bouclier d'énergie par seconde", decimales: 1, noms: ['EnergyShieldRegen', 'EnergyShieldRecoveryRate'], base: ['EnergyShieldRegen', 'EnergyShieldRecovery', 'OverflowEnergyShieldRecovery'], part: { nom: 'EnergyShieldRegenPercent', de: 'EnergyShield', texte: "du Bouclier d'énergie maximal" }, montre: present('EnergyShieldRegenRecovery') },
      { id: 'Ward', libelle: 'Sauvegarde runique maximale', ecart: 'Sauvegarde runique', noms: ['Ward', 'Defences'], piece: 'sauvegarde', montre: present('Ward') },
      { id: 'WardRegenRecovery', libelle: 'Total de Récupération de Sauvegarde runique par seconde', ecart: 'Récupération de Sauvegarde runique par seconde', decimales: 1, noms: ['WardRegen', 'WardRecoveryRate'], base: ['WardRegen', 'WardRecovery'], part: { nom: 'WardRegenPercent', de: 'Ward', texte: 'de la Sauvegarde runique maximale' }, montre: present('Ward') },
    ],
  },
  {
    id: 'armure',
    titre: 'Armure et Évasion',
    lignes: [
      { id: 'Armour', libelle: 'Armure', noms: ['Armour', 'ArmourAndEvasion', 'Defences'], piece: 'armure' },
      {
        id: 'PhysicalDamageReduction', libelle: 'Estimation de la Réduction des Dégâts Physiques contre les Touches', ecart: 'Réduction des Dégâts Physiques', unite: '%', decimalesEcart: 1, noms: ['PhysicalDamageReduction'], montre: (s) => s.Armour > 0 || s.PhysicalDamageReduction > 0,
        phrase: (s, env) => `Contre une Touche de ${nombre(s.EnemyHit)} dégâts de ${contreMonstre(s, env)}. L'Armure protège surtout des petites Touches : contre un gros coup, la Réduction est plus faible.`,
      },
      { id: 'Evasion', libelle: "Score d'Évasion", noms: ['Evasion', 'ArmourAndEvasion', 'Defences'], piece: 'evasion' },
      { id: 'EvadeChance', libelle: "Estimation des Chances d'Éviter", ecart: "Chances d'Éviter", unite: '%', decimalesEcart: 1, noms: ['EvadeChance'], phrase: (s, env) => `Contre ${contreMonstre(s, env)}, dont la Précision est de ${nombre(s.EnemyAccuracy)}. Dépend de votre Score d'Évasion.` },
      { id: 'DeflectionRating', libelle: 'Score de Déviation', noms: ['DeflectionRating'], montre: present('DeflectionRating') },
      { id: 'DeflectChance', libelle: 'Estimation des chances de Dévier', ecart: 'Chances de Dévier', unite: '%', decimalesEcart: 1, montre: present('DeflectionRating'), phrase: (s, env) => `Contre ${contreMonstre(s, env)}. Dépend de votre Score de Déviation. Une Touche Déviée inflige ${nombre(s.DeflectEffect)} % de dégâts en moins.` },
    ],
  },
  {
    id: 'blocage',
    titre: 'Blocage',
    lignes: [
      { id: 'BlockChance', libelle: 'Chances de Blocage', unite: '%', noms: ['BlockChance'], montre: present('BlockChance'), phrase: (s) => (s.BlockChanceOverCap > 0 ? `${nombre(s.BlockChanceOverCap)} % au-delà du maximum.` : null) },
      { id: 'ProjectileBlockChance', libelle: 'Chances de Blocage contre les Projectiles', unite: '%', noms: ['ProjectileBlockChance'], montre: (s) => s.ProjectileBlockChance !== s.BlockChance, ecart: (a, b) => (a.ProjectileBlockChance - a.BlockChance !== b.ProjectileBlockChance - b.BlockChance ? 'Chances de Blocage contre les Projectiles' : null) },
      { id: 'SpellBlockChance', libelle: 'Chances de Blocage contre les Sorts', unite: '%', noms: ['SpellBlockChance'], montre: (s) => s.SpellBlockChance !== s.BlockChance && s.SpellBlockChance > 0, ecart: (a, b) => (a.SpellBlockChance - a.BlockChance !== b.SpellBlockChance - b.BlockChance ? 'Chances de Blocage contre les Sorts' : null) },
      { id: 'BlockChanceMax', libelle: 'Chances de Blocage maximales', unite: '%', noms: ['BlockChanceMax'], montre: present('BlockChance') },
    ],
  },
  {
    id: 'resistances',
    titre: 'Résistances',
    lignes: ELEMENTS.map(({ cle, ton, nom, de }) => ({
      id: `${cle}Resist`, libelle: `Résistance ${de}`, court: nom[0].toUpperCase() + nom.slice(1), ton, unite: '%', element: cle,
      total: `${cle}ResistTotal`, max: `${cle}ResistMax`,
      noms: [`${cle}Resist`, ...(cle === 'Chaos' ? [] : ['ElementalResist'])],
      phrase: (s) => (s[`${cle}ResistOverCap`] > 0
        ? `Vous avez ${nombre(s[`${cle}ResistTotal`])} % en tout, soit ${nombre(s[`${cle}ResistOverCap`])} % au-delà du maximum (${nombre(s[`${cle}ResistMax`])} %).`
        : s[`Missing${cle}Resist`] > 0 ? `Il manque ${nombre(s[`Missing${cle}Resist`])} % pour atteindre le maximum (${nombre(s[`${cle}ResistMax`])} %).` : 'Vous êtes au maximum.'),
    })),
  },
  {
    id: 'survie',
    titre: 'Ce que vous encaissez',
    lignes: [
      {
        id: 'TotalEHP', libelle: "Dégâts qu'il faut pour vous tuer", ecart: 'Dégâts pour vous tuer', infini: 'Sans limite',
        phrase: (s, env) => [`Ce qu'un Boss de niveau ${env.ennemi.niveau} doit envoyer, en coups ordinaires, avant votre mort : tout ce que vous évitez, bloquez ou réduisez est compté, mais pas ce que vous récupérez entre deux coups. Les joueurs parlent de « points de vie effectifs ».`, partage(env)].filter(Boolean).join(' '),
        parts: (s) => [reserves(s), {
          titre: 'Ce qui vous protège',
          sources: [
            s.Armour > 0 && part('Armure', nombre(s.Armour)), s.EvadeChance > 0 && part("Chances d'Éviter", `${nombre(s.EvadeChance)} %`), s.BlockChance > 0 && part('Chances de Blocage', `${nombre(s.BlockChance)} %`),
            s.DeflectChance > 0 && part('Chances de Dévier', `${nombre(s.DeflectChance)} %`), ...ELEMENTS.map((e) => part(`Résistance ${e.de}`, `${nombre(s[`${e.cle}Resist`])} %`)),
          ].filter(Boolean),
        }],
      },
      ...[{ cle: 'Physical', ton: 'phys', quoi: 'Physique' }, { cle: 'Fire', ton: 'fire', quoi: 'de Feu' }, { cle: 'Cold', ton: 'cold', quoi: 'de Froid' }, { cle: 'Lightning', ton: 'light', quoi: 'de Foudre' }, { cle: 'Chaos', ton: 'chaos', quoi: 'de Chaos' }].map(({ cle, ton, quoi }) => ({
        id: `${cle}MaximumHitTaken`, libelle: `Plus grosse Touche ${quoi} encaissée`, ton, ecart: null, infini: 'Immunisé',
        phrase: (s) => (s[`${cle}MaximumHitTaken`] === Infinity
          ? 'Ce type de dégâts ne peut pas vous tuer.'
          : `Une seule Touche ${quoi} plus forte que ça vous tue, même en partant de votre Vie pleine. Elle est comptée avant vos défenses, sans Blocage ni Évasion.`),
        parts: (s) => [reserves(s), {
          titre: 'Ce qui réduit cette Touche',
          sources: [
            cle === 'Physical' ? s.Armour > 0 && part('Armure', nombre(s.Armour)) : part(`Résistance ${ELEMENTS.find((e) => e.cle === cle).de}`, `${nombre(s[`${cle}Resist`])} %`),
            cle === 'Chaos' && s.EnergyShield > 0 && part("Dégâts de Chaos subis par le Bouclier d'énergie", 'doublés'),
          ].filter(Boolean),
        }],
      })),
    ],
  },
  {
    id: 'protection',
    titre: "Protection contre l'Étourdissement et les Altérations",
    lignes: [
      { id: 'StunThreshold', libelle: "Seuil d'Étourdissement", noms: ['StunThreshold'], phrase: (s) => (s.ChaosInoculation ? null : 'Part de votre Vie maximale, plus les effets ci-dessous.') },
      { id: 'AilmentThreshold', libelle: "Seuil d'Altération élémentaire", noms: ['AilmentThreshold'] },
    ],
  },
  {
    id: 'divers',
    titre: 'Divers',
    lignes: [
      { id: 'EffectiveMovementSpeedMod', libelle: 'Modificateur de Vitesse de déplacement', ecart: 'Vitesse de déplacement', unite: '%', modificateur: true, noms: ['MovementSpeed'] },
      { id: 'Accuracy', libelle: 'Score de Précision', noms: ['Accuracy'], phrase: () => "Avant les effets propres à chaque arme et à chaque aptitude." },
      { id: 'PowerChargesMax', libelle: 'Maximum de Charges de pouvoir', noms: ['PowerChargesMax'], montre: (s) => s.PowerChargesMax !== 3 },
      { id: 'FrenzyChargesMax', libelle: 'Maximum de Charges de frénésie', noms: ['FrenzyChargesMax'], montre: (s) => s.FrenzyChargesMax !== 3 },
      { id: 'EnduranceChargesMax', libelle: "Maximum de Charges d'endurance", noms: ['EnduranceChargesMax'], montre: (s) => s.EnduranceChargesMax !== 3 },
      { id: 'MaximumRage', libelle: 'Rage maximale', noms: ['MaximumRage'], montre: present('MaximumRage') },
    ],
  },
];
for (const r of RUBRIQUES) for (const l of r.lignes) {
  l.rubrique = r.id;
  if (l.ecart === undefined) l.ecart = l.libelle;
}
export const LIGNES = RUBRIQUES.flatMap((r) => r.lignes);
// ce qu'on regarde d'abord dans un écart ; le reste en découle (seuils, régénération) ou sert moins souvent
const PRINCIPALES = new Set(['Str', 'Dex', 'Int', 'TotalEHP', 'Life', 'Mana', 'Spirit', 'LifeUnreserved', 'ManaUnreserved', 'SpiritUnreserved', 'EnergyShield', 'Ward', 'Armour', 'Evasion', 'DeflectionRating', 'BlockChance', 'BlockChanceMax', 'EffectiveMovementSpeedMod', 'PowerChargesMax', 'FrenzyChargesMax', 'EnduranceChargesMax']);
for (const l of LIGNES) l.principale = PRINCIPALES.has(l.id) || !!l.element;
export const LIGNE_PAR_ID = new Map(LIGNES.map((l) => [l.id, l]));
export const RESISTANCES_FICHE = RUBRIQUES.find((r) => r.id === 'resistances').lignes;

/** Valeur à montrer : les multiplicateurs (1,25) se disent « +25 % ». */
const valeurDe = (ligne, s) => {
  const v = s[ligne.id] ?? 0;
  return ligne.modificateur ? (v - 1) * 100 : v;
};
const ecrire = (ligne, v) => (v === Infinity ? ligne.infini || '∞' : (ligne.modificateur ? signe(v, ligne.decimales) : nombre(v, ligne.decimales)) + UNITES[ligne.unite || '']);

/** Texte d'une valeur : « 1 240 », « 75 % (112 %) », « +25 % ». */
export function texteValeur(ligne, s) {
  const t = ecrire(ligne, valeurDe(ligne, s));
  const depasse = ligne.total && s[ligne.total] > s[ligne.max];
  return depasse ? `${t} (${ecrire(ligne, s[ligne.total])})` : t;
}

/** Rubriques à montrer pour ces stats, sans les lignes qui ne concernent pas ce personnage. */
export function ficheDe(s) {
  return RUBRIQUES.map((r) => ({
    ...r,
    lignes: r.lignes.filter((l) => !l.montre || l.montre(s)).map((l) => ({ ligne: l, valeur: valeurDe(l, s), texte: texteValeur(l, s) })),
  })).filter((r) => r.lignes.length);
}

// ---------------------------------------------------------------------------------------------------- Calcul

/** Paliers de la pénalité de Résistances (jeu/ResistancePenaltyPerAreaLevel) : premier niveau de zone et moment du jeu. */
export const PALIERS_ZONE = [
  { zone: 1, moment: 'Acte 1' },
  { zone: 16, moment: 'Acte 2' },
  { zone: 33, moment: 'Acte 3' },
  { zone: 45, moment: "fin de l'Acte 3, Acte 4" },
  { zone: 54, moment: 'Acte 5' },
  { zone: 60, moment: "fin de l'Acte 5, Acte 6" },
  { zone: 65, moment: 'fin de jeu' },
].map((p) => ({ ...p, penalite: penaliteResistances(p.zone) }));

/** Palier supposé : celui choisi, sinon celui d'une zone du niveau du personnage. */
export function palierZone(build, zone = null) {
  const n = zone ?? (build.level || 1);
  return PALIERS_ZONE.findLast((p) => n >= p.zone) || PALIERS_ZONE[0];
}

/**
 * Stats d'un build, avec ce que ses aptitudes persistantes donnent et réservent (calcul.aptitudes : data/calc/aptitudes.json).
 * options : { ensemble: 1 à 3, zone: niveau de zone (absent : celui du personnage) }.
 * @returns env (moteur) : env.joueur.stats, env.nonCompris…
 */
export function calculerFiche(build, data, calcul, { ensemble = 1, zone = null } = {}) {
  const env = rassembler(build, data, calcul, { ensemble, niveauZone: palierZone(build, zone).zone });
  if (calcul.aptitudes) creerAptitudes(env, build, { data, catalogue: calcul.aptitudes });
  env.permanentsSeulement = true;
  calculer(env);
  survivre(env);
  return env;
}

/** Ajoute aux stats ce que le personnage encaisse face à un Boss (les autres lignes de la fiche parlent d'un monstre ordinaire). */
function survivre(env) {
  const { conditions } = env.ennemi.mods;
  const { Unique, RareOrUnique } = conditions;
  Object.assign(conditions, { Unique: true, RareOrUnique: true });
  env.survie = survie(env, 'boss');
  Object.assign(conditions, { Unique, RareOrUnique });
  const { stats, mods } = env.joueur;
  for (const [cle, v] of Object.entries(env.survie)) if (cle === 'TotalEHP' || /MaximumHitTaken$/.test(cle)) stats[cle] = v;
  stats.manaPourVie = Math.min(mods.somme('BASE', null, 'DamageTakenFromManaBeforeLife'), 100);
}

/** Les valeurs de l'Écuyer du Chevalier (les mêmes noms que celles du personnage), ou null si le personnage n'en a pas. */
export const valeursEcuyer = (build, data, calcul, options) => (calcul.aptitudes ? statsEcuyer(calculerFiche(build, data, calcul, options)) : null);

/** Ensemble d'armes à tenir pour voir l'effet d'un emplacement : le sien pour une arme, sinon celui qu'on regarde. */
export const ensembleDe = (slot, actif = 1) => ensembleDuSlot(slot) || actif;

/**
 * Ce que le personnage gagne et perd en passant à chacun de ses autres Ensembles d'armes.
 * @param stats (n) => stats du build avec l'ensemble n (ou null)
 * @returns [{ n, sansArme (le jeu refuse d'y passer), liste: écarts }]
 */
export function autresEnsembles(build, graph, actif, stats) {
  const ici = stats(actif);
  if (!ici) return [];
  const arme = (n) => armesEnsemble(n).some((s) => build.items[s]);
  return [1, 2, 3].slice(0, nombreEnsembles(build, graph)).filter((n) => n !== actif).map((n) => {
    const la = stats(n);
    return { n, sansArme: !arme(n) && [1, 2, 3].some(arme), liste: la ? ecarts(ici, la) : [] };
  });
}

/**
 * Ce que donnerait un clic sur un passif : le prendre avec son chemin, ou le retirer avec ceux qui en dépendent.
 * Un passif d'attribut ou à variantes a un essai par choix possible.
 * @returns null (rien à essayer) ou { retirer, nb (passifs ajoutés ou retirés), ensemble (1 à 3, ou null s'il est commun),
 *   essais: [{ nom, ton, build }] }
 */
export function essaisPassif(graph, build, id, { mode = 0 } = {}) {
  const n = graph.node(id);
  if (!n || n.type === 'ascendancyStart') return null;
  const copie = () => ({ ...build, tree: structuredClone(build.tree) });
  if (build.tree.nodes.includes(n.id)) {
    const b = copie();
    const { removed } = graph.deallocate(b, n.id);
    return { retirer: true, nb: removed.length, ensemble: graph.modeOf(build, n.id) || null, essais: [{ nom: null, build: b }] };
  }
  let nb = 0;
  let ensemble = null;
  const essayer = (choix = {}, suite) => {
    const b = copie();
    const r = graph.allocate(b, n.id, { mode });
    suite?.(b);
    nb = r.added.length;
    ensemble = r.mode || null;
    return { nom: null, ...choix, build: b };
  };
  try {
    let essais;
    if (n.isAttribute) essais = [['Strength', 'Str'], ['Dexterity', 'Dex'], ['Intelligence', 'Int']].map(([a, k]) => essayer({ nom: ATTRIBUT_FR[k], ton: k.toLowerCase() }, (b) => { b.tree.attributes[n.id] = a; }));
    else if (n.isMultipleChoiceVariant && n.variants?.length > 1) essais = n.variants.map((v) => essayer({ nom: v.name }, (b) => graph.chooseVariant(b, n.id, v.effectId)));
    else essais = [essayer()];
    return { retirer: false, nb, ensemble, essais };
  } catch {
    return null; // hors d'atteinte, autre ascendance… : la carte du passif dit pourquoi
  }
}

// ---------------------------------------------------------------------------------------------------- Écarts

/** Écart tel qu'on le lit : la différence entre les deux valeurs affichées (ou un peu plus précis pour les estimations). */
function difference(ligne, a, b) {
  const d = 10 ** (ligne.decimalesEcart ?? ligne.decimales ?? 0);
  return Math.round((Math.round(b * d + 1e-7) - Math.round(a * d + 1e-7))) / d;
}

/**
 * Ce qui change d'un build à l'autre, dans l'ordre de la fiche, le principal d'abord.
 * @returns [{ id, libelle, delta, texte: '+12', sens: 1 (mieux), -1 (moins bien) ou 0, note }]
 */
export function ecarts(avant, apres) {
  const out = [];
  const poser = (ligne, delta, reste) => out.push({
    id: ligne.id,
    ton: ligne.ton,
    principale: ligne.principale,
    delta,
    texte: signe(delta, ligne.decimalesEcart ?? ligne.decimales) + UNITES[ligne.unite || ''],
    sens: Math.sign(delta) * (ligne.moinsMieux ? -1 : 1),
    ...reste,
  });
  for (const ligne of LIGNES) {
    const libelle = typeof ligne.ecart === 'function' ? ligne.ecart(avant, apres) : ligne.ecart;
    if (!libelle) continue;
    const delta = difference(ligne, valeurDe(ligne, avant), valeurDe(ligne, apres));
    if (!Number.isFinite(delta)) continue; // d'une valeur sans limite à une autre : pas d'écart à dire
    if (ligne.total) {
      const [maxA, maxB] = [avant[ligne.max], apres[ligne.max]];
      if (delta) poser(ligne, delta, { libelle });
      if (maxA !== maxB) poser(ligne, maxB - maxA, { libelle: `${libelle} maximale`, id: `${ligne.id}Max` });
      // ce qui dépasse le maximum ne protège pas plus : on le dit au lieu de l'annoncer comme un gain
      const horsMax = difference(ligne, Math.max(0, avant[ligne.total] - maxA), Math.max(0, apres[ligne.total] - maxB));
      if (horsMax && maxA === maxB) poser(ligne, horsMax, { libelle, id: `${ligne.id}Total`, sens: 0, note: 'au-delà du maximum' });
    } else if (delta) poser(ligne, delta, { libelle });
  }
  return [...out.filter((x) => x.principale), ...out.filter((x) => !x.principale)];
}

/** Les deux valeurs qu'un écart (ecarts) compare : ['1 240', '1 252'] ; null : elles ne se disent pas. */
export function textesEcart(e, avant, apres) {
  const ligne = LIGNE_PAR_ID.get(e.id);
  if (ligne) return [texteValeur(ligne, avant), texteValeur(ligne, apres)];
  const base = LIGNE_PAR_ID.get(e.id.replace(/(Max|Total)$/, ''));
  const champ = e.id.endsWith('Max') ? base?.max : base?.total;
  return champ ? [avant, apres].map((s) => ecrire(base, s[champ])) : null;
}

// ---------------------------------------------------------------------------------------------------- D'où ça vient

const EFFET_FR = {
  Onslaught: 'Assaut', ArcaneSurge: 'Éruption arcanique', Blind: 'Aveuglement', ConsecratedGround: 'Sol consacré',
  LegacyOfAmethyst: "Héritage d'améthyste", LegacyOfBasalt: 'Héritage de basalte', LegacyOfBismuth: 'Héritage de bismuth', LegacyOfDiamond: 'Héritage de diamant',
  LegacyOfGold: "Héritage d'or", LegacyOfGranite: 'Héritage de granite', LegacyOfJade: 'Héritage de jade', LegacyOfQuicksilver: 'Héritage de vif-argent',
  LegacyOfRuby: 'Héritage de rubis', LegacyOfSapphire: 'Héritage de saphir', LegacyOfSilver: "Héritage d'argent", LegacyOfStibnite: 'Héritage de stibnite',
  LegacyOfSulphur: 'Héritage de soufre', LegacyOfTopaz: 'Héritage de topaze',
  Rage: 'Rage', Gigantic: 'Gigantesque', UnholyMight: 'Puissance impie', Mysticism: 'Mysticisme', Withered: 'Flétrissure', Incision: 'Incision', ArmourBreak: 'Armure Brisée', Chill: 'Frigorification', Freeze: 'Gel',
};
const RESERVE_FR = { Life: 'Vie', Mana: 'Mana', EnergyShield: "Bouclier d'énergie", Rage: 'Rage', Fire: 'Résistance au feu', Cold: 'Résistance au froid', Lightning: 'Résistance à la foudre', Chaos: 'Résistance au chaos' };

/** Gemme qui porte cet effet dans le build : l'aptitude elle-même, ou un de ses soutiens. */
function gemmeDeLEffet(env, id) {
  for (const a of [...(env.aptitudes || []), ...(env.ecuyer?.aptitudes || [])]) {
    if (a.id === id && a.gemme?.gem) return a.gemme.gem;
    const s = a.soutiens.find((x) => x.effet.id === id && x.instance?.gem);
    if (s) return s.instance.gem;
  }
  return null;
}
export const nomGemme = (gem, lang) => (lang === 'en' ? gem.nameEn.replace(/: \{0\}$/, '') : gem.name);

/** Source d'un modificateur, en mots : { cle (pour regrouper), nom, ids (passifs) ou slot (objet) }. */
export function lireSource(source, { graph, build, lang = 'fr', env, ligne = {} }) {
  const [genre, reste] = String(source || 'Base').split(/:(.*)/s);
  if (genre === 'Tree') {
    const n = graph.node(Number(reste));
    const nom = n ? graph.nodeLabel(n, build, lang) : `Passif ${reste}`;
    return { cle: `p:${nom}`, nom, ids: [Number(reste)] };
  }
  if (genre === 'Item') {
    const slot = slotEnsemble(reste, env.ensemble);
    const nomDe = (x) => (lang === 'en' && x?.nomEn) || x?.nom;
    if (estSlotJoyau(reste)) return { cle: `o:${reste}`, nom: nomDe(env.joueur.joyaux?.[reste]) || 'Joyau', precision: nomEmplacement(reste, { graph, build, lang }), slot: reste };
    const objet = estSlotEcuyer(reste) ? env.objetsEcuyer?.[placeEcuyer(reste)] : env.joueur.objets[reste];
    return { cle: `o:${reste}`, nom: nomDe(objet) || SLOT_LABEL[slot] || reste, precision: objet?.nom ? SLOT_LABEL[slot] : null, slot };
  }
  if (genre === 'Skill') {
    const gem = gemmeDeLEffet(env, reste);
    return gem ? { cle: `g:${gem.id}`, nom: nomGemme(gem, lang), gemme: gem.id } : { cle: 'aptitude', nom: 'Aptitude' };
  }
  if (genre === 'Rune') {
    const aug = env.objetsDuJeu?.augmentations.get(build.tatouages?.[reste]);
    return { cle: `r:${reste}`, nom: aug?.nom[lang] || 'Rune tatouée', precision: `tatouée (${chasseCorps(reste)?.nom})`, slot: reste };
  }
  if (genre === 'Creature') {
    const nom = env.catalogue?.creatures[reste]?.nom;
    return { cle: source, nom: (lang === 'en' ? nom : env.catalogue?.noms[nom]) || 'Votre Créature' };
  }
  if (genre === 'Attribut') return { cle: source, nom: ATTRIBUT_FR[reste] || reste };
  if (genre === 'Effet') return { cle: source, nom: EFFET_FR[reste] || reste };
  if (genre === 'Conversion') return { cle: source, nom: RESERVE_FR[reste] ? `Conversion (${RESERVE_FR[reste]})` : "Conversion d'une autre défense" };
  if (genre === 'Quality') return { cle: 'qualite', nom: 'Qualité' };
  if (ligne.element) return { cle: 'base', nom: `Pénalité du jeu au niveau ${env.niveau}` };
  if (['Str', 'Dex', 'Int'].includes(ligne.id)) return { cle: 'base', nom: 'Départ de la classe' };
  return { cle: 'base', nom: ['Life', 'Mana', 'Accuracy', 'Evasion', 'AilmentThreshold'].includes(ligne.id) ? `Base au niveau ${env.niveau}` : 'Base' };
}

/**
 * D'où vient la valeur d'une ligne.
 * @param ctx { graph, build, lang: langue des noms du jeu ('fr' ou 'en') }
 * @returns { phrase, groupes: [{ id, titre, total, sources: [{ nom, precision, valeur, texte, nb, ids, slot }] }], formule, autre }
 *   formule : le calcul écrit, seulement s'il redonne bien la valeur affichée ; autre : il y a des règles particulières.
 */
export function origines(env, ligne, ctx) {
  const { mods, stats: s, objets: portes } = env.joueur;
  const cadre = { ...ctx, env, ligne };
  const groupes = [];
  const grouper = (id, titre, liste, ecrireValeur, total) => {
    const par = new Map();
    for (const { source, valeur } of liste) {
      const lu = lireSource(source, cadre);
      const g = par.get(lu.cle);
      if (g) {
        g.valeur += valeur;
        if (lu.ids && !g.ids.includes(lu.ids[0])) g.ids.push(lu.ids[0]);
      } else par.set(lu.cle, { ...lu, valeur });
    }
    const sources = [...par.values()].filter((x) => x.valeur).sort((a, b) => Math.abs(b.valeur) - Math.abs(a.valeur));
    if (sources.length) groupes.push({ id, titre, total, sources: sources.map((x) => ({ ...x, nb: x.ids?.length || 1, texte: ecrireValeur(x.valeur) })) });
  };
  const detail = (type, noms) => (noms?.length ? mods.detail(type, null, ...noms).filter((d) => typeof d.valeur === 'number').map((d) => ({ source: d.mod.source, valeur: d.valeur })) : []);
  if (ligne.parts) return { phrase: ligne.phrase?.(s, env) || null, groupes: ligne.parts(s).filter((g) => g.sources.length).map((g, i) => ({ id: `part${i}`, ...g })), formule: null, autre: false };
  const u = ligne.modificateur ? '%' : ligne.unite || '';
  const plat = (v) => signe(v, 2) + UNITES[u];
  const pct = (v) => signe(v, 2) + UNITES['%'];

  if (ligne.reserve) {
    const max = s[ligne.reserve];
    const liste = (env.reservations || []).filter((r) => r.reserve === ligne.reserve).map((r) => ({ source: `Skill:${r.aptitude}`, valeur: r.fixe + Math.ceil((max * r.pourcent) / 100) }));
    grouper('reserves', 'Réservé par vos aptitudes', liste, (v) => nombre(v), nombre(liste.reduce((t, x) => t + x.valeur, 0)));
  }
  const impose = ligne.noms?.length && !ligne.modificateur ? mods.imposePar(null, ...ligne.noms) : null;
  if (typeof impose?.valeur === 'number') {
    // un effet fixe la valeur (« Vos Résistances sont de 0 % ») : le reste ne compte plus
    const lu = lireSource(impose.mod.source, cadre);
    const texte = `${nombre(impose.valeur, 2)}${UNITES[u]}`;
    groupes.push({ id: 'impose', titre: 'Valeur imposée', total: texte, sources: [{ ...lu, valeur: impose.valeur, nb: 1, texte }] });
    return { phrase: ligne.phrase?.(s, env) || null, groupes, formule: null, autre: false };
  }
  const ajouts = detail('BASE', ligne.base || ligne.noms);
  if (ligne.modificateur) for (const a of ajouts) a.valeur *= 100;
  const pieces = ligne.piece ? Object.entries(portes).filter(([, o]) => o.defenses?.[ligne.piece]).map(([place, o]) => ({ source: `Item:${place}`, valeur: o.defenses[ligne.piece] })) : [];
  const somme = (l) => l.reduce((t, x) => t + x.valeur, 0);
  if (pieces.length) grouper('pieces', "Pièces d'équipement", pieces, (v) => nombre(v, 0), nombre(somme(pieces), 0));
  grouper('ajouts', ligne.element ? 'Ajouts et pénalité' : 'Ajouts', ajouts, plat, plat(somme(ajouts)));
  let parts = [];
  if (ligne.part) {
    parts = detail('BASE', [ligne.part.nom]);
    grouper('part', `Part ${ligne.part.texte}, par seconde`, parts, pct, pct(somme(parts)));
  }
  const augmentations = detail('INC', ligne.noms);
  grouper('augmentations', 'Augmentations et Réductions', augmentations, pct, pct(somme(augmentations)));
  const davantage = detail('MORE', ligne.noms);
  const plus = ligne.noms?.length ? mods.plus(null, ...ligne.noms) : 1;
  grouper('davantage', 'Davantage et Moins', davantage, (v) => `${nombre(Math.abs(v), 2)}${UNITES['%']} ${v > 0 ? 'Davantage' : 'de Moins'}`, `×${INSECABLE}${nombre(plus, 2)}`);

  // le calcul écrit : montré seulement s'il redonne la valeur (sinon d'autres règles jouent : plafond, conversion…)
  const valeur = ligne.total ? s[ligne.total] : valeurDe(ligne, s);
  const depart = somme(pieces) + somme(ajouts) + (ligne.part ? (somme(parts) * (s[ligne.part.de] || 0)) / 100 : 0);
  const inc = somme(augmentations);
  const marge = Math.max(10 ** -(ligne.decimales || 0), Math.abs(valeur) * 0.001) * 1.01;
  let formule = null;
  let autre = false;
  if (ligne.noms?.length && !ligne.modificateur && !ligne.sansFormule) {
    const calcule = depart * (1 + inc / 100) * plus;
    if (Math.abs(calcule - valeur) <= marge) {
      if (depart && (inc || plus !== 1)) {
        const facteurs = [nombre(depart, 1), inc ? nombre(1 + inc / 100, 2) : null, plus !== 1 ? nombre(plus, 2) : null].filter(Boolean);
        formule = `${facteurs.join(` × `)} = ${nombre(valeur, ligne.decimales)}${UNITES[ligne.unite || '']}`;
      }
    } else autre = groupes.length > 0 && !ligne.phrase;
  }
  return { phrase: ligne.phrase?.(s, env) || null, groupes, formule, autre };
}

// ---------------------------------------------------------------------------------------------------- Pas encore compté

/** Lignes anglaises d'un objet → les mêmes dans la langue voulue. */
function traductionObjet(objets, item, lang) {
  const map = new Map();
  const [en, vu] = item && objets ? [decrireObjet(objets, item, 'en', { lies: true }), decrireObjet(objets, item, lang, { lies: true })] : [];
  if (!en || !vu) return map;
  const paires = [...['implicites', 'affixes'].flatMap((k) => en[k].map((a, i) => [a.lignes, vu[k][i]?.lignes || []])), [en.runes, vu.runes], [en.liees, vu.liees]];
  for (const [a, b] of paires) a.forEach((t, i) => map.set(t, a.length === b.length ? b[i] : b.join(' ')));
  return map;
}

/**
 * Ce que la fiche ne compte pas, pour ce build : { lignes: [{ nom, ids | slot, textes }], manques: [phrases] }.
 * Les textes sont ceux du jeu dans la langue voulue quand on peut les retrouver, sinon en anglais.
 */
export function nonComptes(env, { graph, objets, gemmes, build, lang = 'fr' }) {
  // passif d'attribut dont l'attribut n'est pas choisi : ce n'est pas une ligne inconnue, la page le dit à part
  const sansChoix = (source) => /^Tree:/.test(source) && graph.node(Number(source.slice(5)))?.isAttribute;
  const lignes = env.nonCompris.filter((x) => !sansChoix(x.source)).map(({ source, nom, lignes: textes }) => {
    const lu = lireSource(source, { graph, build, lang, env, ligne: {} });
    if (lu.ids) {
      const n = graph.node(lu.ids[0]);
      const [en, fr] = [graph.nodeStats(n, build, 'en'), graph.nodeStats(n, build, lang)];
      if (en.length === fr.length) textes = textes.map((t) => fr[en.indexOf(t)] ?? t);
    } else if (lu.slot && lang !== 'en') {
      const vu = traductionObjet(objets, build.items[lu.slot], lang);
      textes = textes.map((t) => vu.get(t) ?? t);
    }
    textes = [...new Set(textes)];
    return { ...lu, nom: lu.slot ? nom : lu.nom, textes };
  });
  const manques = [];
  if (Object.keys(build.items || {}).filter((k) => build.items[k]).some((k) => k.startsWith('Flask') || k.startsWith('Charm'))) manques.push('Vos Flacons et vos Charmes, qui agissent seulement quand on les utilise.');
  if (objets) for (const c of chassesJoyaux(build, { graph, objets })) {
    if (c.actif && genreJoyau(objets.bases.get(c.item.baseId)) === 'intemporel') manques.push(`« ${lang === 'en' ? c.item.nameEn : c.item.name} » : ce qu'un Joyau intemporel change aux passifs autour de lui.`);
  }
  if (build.skills?.length) manques.push(env.aptitudes ? 'Les effets temporaires de vos aptitudes. Leurs dégâts sont sur la page Dégâts.' : "Vos aptitudes : leurs bonus permanents, l'Esprit qu'elles réservent, et leurs dégâts.");
  for (const { gemme } of env.gemmesInconnues || []) {
    const gem = gemmes?.get(gemme);
    if (gem) manques.push(`« ${nomGemme(gem, lang)} » : cette gemme n'est pas encore dans le calcul.`);
  }
  const persistante = env.catalogue?.types.Persistent;
  const vues = new Set();
  for (const a of env.aptitudes || []) {
    if (!a.impossible || !a.gemme?.gem || !a.types.has(persistante) || vues.has(a.gemme)) continue;
    vues.add(a.gemme);
    manques.push(`« ${nomGemme(a.gemme.gem, lang)} », qui ne peut pas s'activer. ${RAISONS[a.impossible]}`);
  }
  return { lignes, manques };
}
