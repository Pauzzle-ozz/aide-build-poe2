// Index de recherche sur les données du jeu (data/*.json), construit côté serveur
// comme dans le navigateur (version en ligne).
import { TreeGraph } from './tree-logic.mjs';
import { norm } from './text.mjs';
import { indexerObjets10, vueObjets } from './items-model.mjs';
import { brancherJoyaux } from './joyaux.mjs';
import { indexerMonstres } from './monstres.mjs';
import { indexerMonde } from './monde.mjs';

/** Passifs qui ont un nom à eux (Talents éminents et charnières, récompenses de quête), par nom FR et EN. */
export function indexerPassifs(tree) {
  const nodesByName = new Map();
  for (const n of Object.values(tree.nodes)) {
    // passifs ordinaires : trop de noms identiques ; les récompenses de quête, elles, ont un nom propre
    if ((n.type === 'normal' && !n.isQuestReward) || n.type === 'image') continue;
    // noms propres à une classe (nœuds commutables) compris
    const names = [n.name, n.nameEn, ...Object.values(n.classOptions || {}).flatMap((o) => [o.name, o.nameEn])].filter(Boolean);
    for (const k of new Set(names.map(norm))) {
      if (!nodesByName.has(k)) nodesByName.set(k, []);
      nodesByName.get(k).push(n);
    }
  }
  return nodesByName;
}

/**
 * objets = fichiers d'objets 1.0 { bases, mods, statTexts, socketables, uniques } (data/bases.json…) : index
 * `data.objets` (modèle d'objet, items-model.mjs) et vue `data.items` au format des anciennes listes (bibliothèque,
 * glossaire, recherche). migration05 = data/migration-0.5.json (facultatif : sans lui, les builds 0.5 ne sont pas migrés).
 */
export function indexData({ tree, gems = [], objets = null, items = { bases: [], uniques: [], classes: {} }, translations = {}, glossary = { entries: {}, forms: {} }, migration05 = null, monstres = [], monde = null }) {
  const graph = new TreeGraph(tree);
  const objets10 = objets ? indexerObjets10({ ...objets, tree }) : null;
  if (objets10) {
    items = vueObjets(objets10);
    brancherJoyaux(graph, objets10);
  }

  const gemsById = new Map(gems.map((g) => [g.id, g]));
  // à nom égal (30 noms en 1.0 : Étincelle taillable et Étincelle conférée par un objet…), la gemme qu'on taille
  // passe avant celle d'un soutien de Lignage, d'une ascendance, d'un objet, puis d'une gemme retirée du jeu
  const ordre = ['taillable', 'lignage', 'kalguurienne', 'ascendance', 'objet', 'indisponible'];
  const rank = (g) => { const i = ordre.indexOf(g.obtention); return i < 0 ? ordre.length : i; };
  const gemsBySkillId = new Map();
  const gemsByName = new Map();
  for (const g of [...gems].sort((a, b) => rank(b) - rank(a))) {
    gemsBySkillId.set(g.skillId, g);
    gemsByName.set(norm(g.name), g);
    gemsByName.set(norm(g.nameEn), g);
  }
  const uniquesById = new Map(items.uniques.map((u) => [u.id, u]));
  const uniquesByName = new Map();
  for (const u of items.uniques) {
    uniquesByName.set(norm(u.name), u);
    uniquesByName.set(norm(u.nameEn), u);
  }
  const basesById = new Map(items.bases.map((b) => [b.id, b]));
  const basesByName = new Map();
  for (const b of items.bases) {
    basesByName.set(norm(b.name), b);
    basesByName.set(norm(b.nameEn), b);
  }
  const nodesByName = indexerPassifs(tree);
  return {
    tree, graph, gems, items, translations, glossary, objets: objets10,
    // instantané 0.5 pour migrer les anciens builds (data/migration-0.5.json, src/core/migration.mjs)
    migration05,
    // monstres qu'un Spectre ou un Compagnon peut être (data/monstres.json, src/core/monstres.mjs)
    monstres: indexerMonstres(monstres),
    // zones, quêtes, mécaniques et monnaies, pour le wiki (data/monde.json, src/core/monde.mjs)
    monde: indexerMonde(monde),
    gemsById, gemsBySkillId, gemsByName,
    uniquesById, uniquesByName, basesById, basesByName, nodesByName,
  };
}
