// Compare notre moteur aux résultats de Path of Building figés dans test/fixtures/calc/ (builds de référence).
// Utilisé par test/calc-reference.test.mjs ; `node scripts/calc/comparer.mjs [nombre de lignes]` affiche les écarts.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib/paths.mjs';
import { finaliserObjet } from '../../src/core/items-model.mjs';
import { rassembler } from '../../src/core/calc/personnage.mjs';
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
  SocketedRuneEffect: 'déjà appliqué aux Runes par lireObjetCalcul',
  SocketedIdolsUseBondedModifiers: 'effets liés des Runes : pas encore comptés',
};
/** Effets d'une clé de voûte donnée par un objet : « Item » chez nous, « Tree » dans PoB. */
const DONNES_PAR_OBJET = ['GiantsBlood', 'HalvesLifeFromStrength', 'GlobalWeaponAttributeRequirements'];
const rangeAutrement = (nom) => RANGES_AUTREMENT[nom] || DONNES_PAR_OBJET.includes(nom) || /^Condition:ConnectedTo.+Start$/.test(nom);

/** Modificateurs de l'arbre et de l'équipement, avant toute condition : { identiques, ecarts: [{ cle, nous, pob }] }. */
export function comparerModificateurs(env, ref) {
  const sommes = {};
  for (const liste of env.joueur.mods.mods.values()) {
    for (const m of liste) {
      const origine = String(m.source).split(':')[0];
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { loadData } = await import('../../src/server/data.mjs');
  const data = loadData();
  const { commePob, builds, pob } = chargerReference(data);
  const max = Number(process.argv[2] || 40);
  const ecarts = [];
  let identiques = 0;
  for (const b of builds) {
    const env = rassembler(b, data, commePob);
    const m = comparerModificateurs(env, pob[b.id]);
    identiques += m.identiques;
    for (const e of [...m.ecarts, ...comparerObjets(env, pob[b.id])]) ecarts.push({ id: b.id, ...e });
  }
  console.log(`${builds.length} builds, ${identiques} modificateurs identiques, ${ecarts.length} écarts`);
  for (const e of ecarts.slice(0, max)) console.log(`${e.id}  ${e.cle} : nous ${e.nous} / PoB ${e.pob}`);
}
