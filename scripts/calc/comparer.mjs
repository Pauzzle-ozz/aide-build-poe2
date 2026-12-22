// Compare notre moteur aux résultats de Path of Building figés dans test/fixtures/calc/ (builds de référence).
// Utilisé par test/calc-reference.test.mjs ; `node scripts/calc/comparer.mjs [nombre de lignes]` affiche les écarts.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib/paths.mjs';
import { finaliserObjet } from '../../src/core/items-model.mjs';
import { rassembler } from '../../src/core/calc/personnage.mjs';
import { calculer } from '../../src/core/calc/stats.mjs';
import { LIGNES_MAISON } from './lignes-maison.mjs';

const lire = (...f) => JSON.parse(fs.readFileSync(path.join(ROOT, ...f), 'utf8'));

/** Données du moteur, builds de référence et résultats de PoB. */
export function chargerReference(data) {
  const builds = lire('test', 'fixtures', 'calc', 'builds.json');
  for (const b of builds) for (const it of Object.values(b.items)) finaliserObjet(data.objets, it);
  const { lignes } = lire('data', 'calc', 'lignes.json');
  const base = lire('data', 'calc', 'base.json');
  return {
    calcul: { lignes, base },
    // sans les lignes traduites par le projet, que PoB ne compte pas : la comparaison se fait à égalité
    commePob: { lignes: Object.fromEntries(Object.entries(lignes).filter(([g]) => !LIGNES_MAISON[g])), base },
    builds,
    pob: lire('test', 'fixtures', 'calc', 'pob.json'),
  };
}

/** Modificateurs que PoB range autrement que nous, sans effet sur le résultat (ou effet pas encore compté, et nommé). */
const RANGES_AUTREMENT = {
  CharmLimit: 'emplacements de Charme de la ceinture : pas encore comptés',
  ExtraSkill: 'aptitudes conférées par un objet : session S18',
  RageRegen: 'PoB recopie l’Augmentation de régénération de Mana (ManaRegenAppliesToRageRegen)',
  JewelFunc: 'rayon d’un joyau : appliqué par joyauxCalcul, les stats des passifs renforcés sont comparées',
  JewelData: 'Les Chatoyants : effet appliqué par joyauxCalcul',
  GrantedPassive: 'Les Voix : Châsses ouvertes par chassesJoyaux',
  CanSocketJewelBaseRuby: 'Châsse de Joyau de la Bague : vérifiée par refusJoyau',
  CanSocketJewelBaseSapphire: 'Châsse de Joyau de la Bague : vérifiée par refusJoyau',
  SocketedRuneEffect: 'déjà appliqué aux Runes par lireObjetCalcul',
  SocketedIdolsUseBondedModifiers: 'effets liés des Runes : pas encore comptés',
  MovementSpeedAppliesToEnergyShieldRecharge: 'effet de Rune écrit sur deux lignes : PoB lit chaque ligne à part et ne le reconnaît pas',
};
/** Effets d'une clé de voûte donnée par un objet : « Item » chez nous, « Tree » dans PoB. */
const DONNES_PAR_OBJET = ['GiantsBlood', 'HalvesLifeFromStrength', 'GlobalWeaponAttributeRequirements'];
const rangeAutrement = (nom) => RANGES_AUTREMENT[nom] || DONNES_PAR_OBJET.includes(nom) || /^Condition:ConnectedTo.+Start$/.test(nom);

/** Modificateurs de l'arbre et de l'équipement, avant toute condition : { identiques, ecarts: [{ cle, nous, pob }] }. */
export function comparerModificateurs(env, ref) {
  const sommes = {};
  for (const liste of env.joueur.mods.mods.values()) {
    for (const m of liste) {
      // effet d'un joyau sur les passifs de son rayon : PoB le range avec l'arbre
      const origine = m.rayon ? 'Tree' : String(m.source).split(':')[0];
      if (origine !== 'Tree' && origine !== 'Item') continue;
      const cle = [m.n, m.t, m.f || 0, m.k || 0, origine].join('|');
      const s = (sommes[cle] ||= [0, 0]);
      if (typeof m.v === 'number') s[0] += m.v;
      s[1]++;
    }
  }
  let identiques = 0;
  const ecarts = [];
  for (const cle of new Set([...Object.keys(sommes), ...Object.keys(ref.sommes)])) {
    const [a, b] = [sommes[cle] || [0, 0], ref.sommes[cle] || [0, 0]];
    if (Math.abs(a[0] - b[0]) < 0.011 && (a[1] === b[1] || a[0])) identiques++;
    else if (!rangeAutrement(cle.split('|')[0])) ecarts.push({ cle, nous: a, pob: b });
  }
  return { identiques, ecarts };
}

/** Défenses propres à chaque objet équipé. */
export function comparerObjets(env, ref) {
  const ecarts = [];
  for (const [slot, o] of Object.entries(ref.objets)) {
    const n = env.joueur.objets[slot];
    const d = n?.defenses || {};
    const nous = { armure: d.armure, evasion: d.evasion, bouclier: d.bouclierEnergie, blocage: n?.blocage, esprit: n?.esprit };
    for (const [k, v] of Object.entries(nous)) if ((o[k] || 0) !== (v || 0)) ecarts.push({ cle: `${slot} ${k}`, nous: v || 0, pob: o[k] || 0 });
  }
  return ecarts;
}

/** Conditions que PoB tire de son aptitude principale par défaut (« a touché récemment »…), ou d'un choix différent du nôtre. */
const DE_L_APTITUDE = /Recently$|^Channelling$|^Unarmed$/;

/** Calcule un build dans les mêmes conditions que PoB : ennemi ordinaire de son niveau, pénalité de Résistances de sa zone. */
export function calculerCommePob(b, data, commePob, ref) {
  const conditions = Object.fromEntries(ref.conditions.filter((c) => DE_L_APTITUDE.test(c)).map((c) => [c, true]));
  const env = rassembler(b, data, commePob, { ensemble: b.ensemble, niveauZone: b.level, niveauEnnemi: ref.ennemi, conditions });
  calculer(env);
  return env;
}

/**
 * Builds dont une ascendance ou un objet confère une aptitude toujours active, que PoB compte et pas encore nous (S18) :
 * les stats qu'elle change sont écartées de la comparaison, les autres sont vérifiées comme partout.
 */
export const APTITUDES_CONFEREES = {
  'ref-22': {
    cause: 'Barrière vertueuse (ascendance Gemling Legionnaire) : Vie, défenses et régénération',
    stats: /^(Life|LifeUnreserved|Armour|Evasion|EnergyShield|EnergyShieldRecharge|DeflectionRating|AilmentThreshold|StunThreshold|PhysicalDamageReduction|.*EvadeChance|(Life|Mana)Regen(Percent|Recovery)?)$/,
  },
};

/** Écart toléré : 1 %, ou une unité d'arrondi pour les petits nombres. */
const proche = (a, b) => Math.abs(a - b) <= Math.max(0.011, Math.abs(b) * 0.01);

/** Stats calculées : { identiques, ecarts: [{ cle, nous, pob }] }. id : build de référence, pour APTITUDES_CONFEREES. */
export function comparerStats(env, ref, id) {
  const ecarts = [];
  let identiques = 0;
  for (const [n, v] of Object.entries(ref.stats)) {
    const nous = env.joueur.stats[n];
    if (typeof v === 'number' && typeof nous === 'number' && proche(nous, v)) identiques++;
    else if (nous === v) identiques++;
    else if (APTITUDES_CONFEREES[id]?.stats.test(n)) continue;
    else ecarts.push({ cle: n, nous, pob: v });
  }
  return { identiques, ecarts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { loadData } = await import('../../src/server/data.mjs');
  const data = loadData();
  const { commePob, builds, pob } = chargerReference(data);
  const max = Number(process.argv[2] || 40);
  const ecarts = [];
  let identiques = 0;
  let stats = 0;
  for (const b of builds) {
    const env = rassembler(b, data, commePob, { ensemble: b.ensemble });
    const m = comparerModificateurs(env, pob[b.id]);
    identiques += m.identiques;
    for (const e of [...m.ecarts, ...comparerObjets(env, pob[b.id])]) ecarts.push({ id: b.id, ...e });
    const s = comparerStats(calculerCommePob(b, data, commePob, pob[b.id]), pob[b.id], b.id);
    stats += s.identiques;
    for (const e of s.ecarts) ecarts.push({ id: b.id, ...e });
  }
  console.log(`${builds.length} builds, ${identiques} modificateurs et ${stats} stats identiques, ${ecarts.length} écarts`);
  for (const e of ecarts.slice(0, max)) console.log(`${e.id}  ${e.cle} : nous ${e.nous} / PoB ${e.pob}`);
}
