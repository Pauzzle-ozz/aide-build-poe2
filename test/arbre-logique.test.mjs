// Logique de l'arbre (src/core/tree-logic.mjs) sur un petit arbre fabriqué à la main : chemins, points,
// Ensembles d'armes, variantes, récompenses de quête, déblocages, départs supplémentaires, options de classe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TreeGraph, questPointsForLevel, passivePointsForLevel } from '../src/core/tree-logic.mjs';
import { createBuild, normalizeBuild } from '../src/core/build-model.mjs';

/*
  Guerrier : départ 1 ─ 2 ─ 3 ─ 4 ─ 5 (clé de voûte)
                       │    │    └─ 7 (notable)
                       │    └─ 6 (châsse de joyau)
                       ├─ 30 (débloqué par 11)   └─ 50 (commutable : effet propre au Guerrier)
                       └─ 8 ─ 9 (choix multiple : 9 → options 91 / 92)
  Titan : départ 10 ─ 11 (ouvre l'Ensemble III, +2 points d'ensemble) ─ 12 / 13 (Maîtrises : ensembles seulement)
                  ├─ 14 (variantes 100 / 200) ─ 15 (révélé par 200), 16 (jamais révélé)
                  └─ 17 (départ supplémentaire : celui de la Sorcière, 40) ; 18 (+3 points de passif)
  Sorcière : départ 40 ─ 41 ; Liche : départ 60 ─ 61 (nœuds repris par la Liche abyssale)
  Quêtes : 20 (seul), 21 (à variantes) ; image 99
*/
function arbre() {
  const nodes = {};
  const add = (id, extra = {}, links = []) => {
    nodes[id] = { id, name: `N${id}`, nameEn: `N${id}`, type: 'normal', stats: [`fr${id}`], statsEn: [`en${id}`], links: [], ...extra };
    for (const l of links) {
      nodes[id].links.push(l);
      nodes[l].links.push(id);
    }
  };
  add(1, { type: 'classStart', classesStart: ['Warrior'] });
  add(2, {}, [1]);
  add(3, {}, [2]);
  add(4, {}, [3]);
  add(5, { type: 'keystone' }, [4]);
  add(6, { type: 'jewel' }, [3]);
  add(7, { type: 'notable' }, [4]);
  add(8, {}, [2]);
  add(9, { isMultipleChoice: true }, [8]);
  add(91, { isMultipleChoiceOption: true }, [9]);
  add(92, { isMultipleChoiceOption: true }, [9]);
  add(10, { type: 'ascendancyStart', ascendancy: 'Titan' });
  add(11, { ascendancy: 'Titan', type: 'notable', extraWeaponSet: true, weaponPoints: 2 }, [10]);
  add(12, { ascendancy: 'Titan', isOnlyWeaponSet: true, isFreeAllocate: true, isHideConnection: true }, [11]);
  add(13, { ascendancy: 'Titan', isOnlyWeaponSet: true, isFreeAllocate: true, isHideConnection: true }, [11]);
  add(14, {
    ascendancy: 'Titan',
    isMultipleChoiceVariant: true,
    variants: [
      { effectId: 100, name: 'Rouge', nameEn: 'Red', stats: ['rouge'], statsEn: ['red'] },
      { effectId: 200, name: 'Bleu', nameEn: 'Blue', stats: ['bleu'], statsEn: ['blue'] },
    ],
  }, [10]);
  add(15, { ascendancy: 'Titan', variantRequirement: { nodeId: 14, effectId: 200 } }, [14]);
  add(16, { ascendancy: 'Titan', variantRequirement: { nodeId: 14 } }, [14]);
  add(17, { ascendancy: 'Titan', alternateStart: 40 }, [10]);
  add(18, { ascendancy: 'Titan', grantsPoints: 3 }, [10]);
  add(20, { isQuestReward: true, isFreeAllocate: true, stats: ['+30 Esprit'] });
  add(21, {
    isQuestReward: true,
    isFreeAllocate: true,
    isMultipleChoiceVariant: true,
    variants: [{ effectId: 1, name: 'A', nameEn: 'A', stats: ['a'], statsEn: ['a'] }, { effectId: 2, name: 'B', nameEn: 'B', stats: ['b'], statsEn: ['b'] }],
  });
  add(30, { unlockConstraint: { nodes: [11] } }, [2]);
  add(40, { type: 'classStart', classesStart: ['Witch'] });
  add(41, {}, [40]);
  add(50, { classOptions: { Warrior: { name: 'Guerrier', nameEn: 'Warrior', stats: ['w'], statsEn: ['w'] } } }, [3]);
  add(60, { type: 'ascendancyStart', ascendancy: 'Lich', classOptions: { 'Abyssal Lich': { ascendancy: 'Abyssal Lich' } } });
  add(61, { ascendancy: 'Lich', classOptions: { 'Abyssal Lich': { ascendancy: 'Abyssal Lich' } } }, [60]);
  add(99, { type: 'image' });
  return {
    version: 'test',
    points: { passive: 125, ascendancy: 8, weaponSet: 26, quests: 26 },
    classes: [
      { id: 'Warrior', name: 'Guerrier', startNode: 1, ascendancies: [{ id: 'Titan', name: 'Titan', startNode: 10 }] },
      { id: 'Witch', name: 'Sorcière', startNode: 40, ascendancies: [{ id: 'Lich', name: 'Liche', startNode: 60 }, { id: 'Abyssal Lich', name: 'Liche abyssale', startNode: 60 }] },
    ],
    nodes,
  };
}

const g = new TreeGraph(arbre());
const guerrier = (extra = {}) => normalizeBuild({ ...createBuild({ class: 'Warrior', ascendancy: 'Titan', level: 100 }), ...extra });
const trie = (a) => [...a].map(Number).sort((x, y) => x - y);

test('chemin le plus court, allocation et retrait en cascade', () => {
  const b = guerrier();
  assert.deepEqual(g.findPath(b, 4), [2, 3, 4]);
  assert.deepEqual(g.allocate(b, 7).added, [2, 3, 4, 7]);
  assert.equal(g.pointsUsed(b).passive, 4);
  assert.deepEqual(g.findPath(b, 7), []);
  assert.equal(g.findPath(b, 99), null, 'une image ne s\'alloue pas');
  assert.equal(g.findPath(b, 41), null, 'le départ de la Sorcière n\'est pas le nôtre');
  assert.deepEqual(trie(g.deallocate(b, 3).removed), [3, 4, 7]);
  assert.deepEqual(trie(b.tree.nodes), [2]);
});

test('choix multiple : une seule option par parent, sans traverser une option', () => {
  const b = guerrier();
  g.allocate(b, 91);
  assert.ok(b.tree.nodes.includes(91));
  const r = g.allocate(b, 92);
  assert.deepEqual(r.removed, [91]);
  assert.ok(!b.tree.nodes.includes(91));
});

test('Ensembles d\'armes : nœuds par ensemble, coût = communs + max des ensembles', () => {
  const b = guerrier();
  g.allocate(b, 3);
  g.allocate(b, 7, { mode: 1 });
  assert.deepEqual(trie(b.tree.weaponSet1), [4, 7]);
  g.allocate(b, 50, { mode: 2 });
  assert.deepEqual(b.tree.weaponSet2, [50]);
  const p = g.pointsUsed(b);
  assert.deepEqual(p.weaponSets, [2, 1, 0]);
  assert.equal(p.common, 2);
  assert.equal(p.passive, 2 + 2, 'un point d\'ensemble paie un nœud dans chaque ensemble');
  // l'ensemble II ne passe pas par les nœuds de l'ensemble I
  assert.equal(g.findPath(b, 5, 2), null);
  assert.throws(() => g.allocate(b, 7, { mode: 2 }), /déjà attribué à l'Ensemble d'armes n°1/);
  assert.throws(() => g.allocate(b, 7), /déjà attribué/, 'pas de conversion silencieuse vers l\'arbre commun');
  // sans le Titan, pas d'Ensemble III
  assert.throws(() => g.allocate(b, 8, { mode: 3 }), /Ensemble d'armes n°3/);
});

test('clés de voûte et châsses : communes, jamais en mode ensemble', () => {
  const b = guerrier();
  g.allocate(b, 3);
  assert.throws(() => g.allocate(b, 6, { mode: 1 }), /commun/);
  g.allocate(b, 4, { mode: 1 });
  assert.equal(g.findPath(b, 5, 1), null, 'la clé de voûte n\'est pas accessible en mode ensemble');
  // en mode commun, le chemin reprend le nœud 4 de l'ensemble I, qui redevient commun
  assert.deepEqual(g.allocate(b, 5).added, [4, 5]);
  assert.equal(g.modeOf(b, 4), 0);
  assert.deepEqual(b.tree.weaponSet1, []);
});

test('un nœud commun ne tient pas par un nœud d\'ensemble', () => {
  const b = guerrier({ tree: { nodes: [2, 3, 4, 7], weaponSet1: [3] } });
  const r = g.sanitize(b);
  assert.deepEqual(trie(r.dropped), [4, 7]);
  assert.deepEqual(trie(b.tree.nodes), [2, 3]);
});

test('Maîtrises d\'arme : seulement en mode ensemble, gratuites, une par parent et par ensemble ; Ensemble III', () => {
  const b = guerrier();
  g.allocate(b, 11, { mode: 1 });
  assert.equal(g.modeOf(b, 11), 0, 'un nœud d\'ascendance reste commun');
  assert.equal(g.weaponSetCount(b), 3);
  assert.throws(() => g.allocate(b, 12), /Points de Talent d'Ensemble d'armes/);
  g.allocate(b, 12, { mode: 1 });
  const r = g.allocate(b, 13, { mode: 1 });
  assert.deepEqual(r.removed, [12], 'une seule Maîtrise par ensemble');
  g.allocate(b, 12, { mode: 2 });
  // un nœud n'appartient qu'à un ensemble (comme dans PoB) : déjà pris par l'ensemble II
  assert.throws(() => g.allocate(b, 12, { mode: 3 }), /déjà attribué à l'Ensemble d'armes n°2/);
  assert.throws(() => g.allocate(b, 13, { mode: 3 }), /déjà attribué à l'Ensemble d'armes n°1/);
  assert.deepEqual(b.tree.weaponSet1, [13]);
  assert.deepEqual(b.tree.weaponSet2, [12]);
  assert.deepEqual(g.pointsUsed(b).weaponSets, [0, 0, 0], 'Maîtrises gratuites');
  assert.equal(g.pointsUsed(b).ascendancy, 1);
  // retirer le parent retire les Maîtrises et ferme l'Ensemble III
  g.deallocate(b, 11);
  assert.deepEqual(b.tree.nodes, []);
  assert.equal(g.weaponSetCount(b), 2);
});

test('variantes : première option par défaut, nœuds révélés, changement de choix', () => {
  const b = guerrier();
  g.allocate(b, 14);
  assert.equal(b.tree.variants[14], 100);
  assert.deepEqual(g.nodeStats(g.node(14), b), ['rouge']);
  assert.equal(g.findPath(b, 15), null, 'caché tant que la variante 200 n\'est pas choisie');
  assert.equal(g.findPath(b, 16), null, 'nœud d\'attente : jamais allouable');
  g.chooseVariant(b, 14, 200);
  assert.equal(g.nodeLabel(g.node(14), b, 'en'), 'Blue');
  g.allocate(b, 15);
  const r = g.chooseVariant(b, 14, 100);
  assert.deepEqual(r.removed, [15]);
  g.deallocate(b, 14);
  assert.equal(b.tree.variants[14], undefined, 'le choix part avec le nœud');
  assert.throws(() => g.chooseVariant(b, 14, 200), /n'est pas alloué/);
});

test('récompenses de quête : allouées seules, gratuites, communes, gardées quand on retire le reste', () => {
  const b = guerrier();
  assert.deepEqual(g.findPath(b, 20), [20]);
  g.allocate(b, 20);
  g.allocate(b, 21);
  assert.equal(b.tree.variants[21], 1);
  g.chooseVariant(b, 21, 2);
  assert.deepEqual(g.nodeStats(g.node(21), b), ['b']);
  // en mode Ensemble d'armes, une récompense de quête reste commune (comme les nœuds d'ascendance)
  assert.equal(g.modeFor(g.node(20), b, 1), 0);
  assert.deepEqual(g.allocate(b, 20, { mode: 1 }), { added: [], removed: [], mode: 0 });
  assert.equal(g.modeOf(b, 20), 0);
  g.allocate(b, 4);
  g.deallocate(b, 2);
  assert.deepEqual(trie(b.tree.nodes), [20, 21]);
  assert.equal(g.pointsUsed(b).passive, 0);
});

test('déblocage : un nœud attend ceux de sa contrainte', () => {
  const b = guerrier();
  g.allocate(b, 2);
  assert.equal(g.findPath(b, 30), null);
  g.allocate(b, 11);
  assert.deepEqual(g.findPath(b, 30), [30]);
  g.allocate(b, 30);
  assert.deepEqual(trie(g.deallocate(b, 11).removed), [11, 30]);
});

test('départ supplémentaire (« depuis le point de départ de … »)', () => {
  const b = guerrier();
  assert.equal(g.findPath(b, 41), null);
  g.allocate(b, 17);
  assert.ok(g.startNodes(b).includes(40));
  assert.deepEqual(g.allocate(b, 41).added, [41]);
  assert.deepEqual(trie(g.deallocate(b, 17).removed), [17, 41]);
});

test('options de classe : effet propre à la classe, Liche abyssale sur les nœuds de la Liche', () => {
  const b = guerrier();
  assert.deepEqual(g.nodeStats(g.node(50), b), ['w']);
  assert.equal(g.nodeLabel(g.node(50), b), 'Guerrier');
  const sorciere = normalizeBuild(createBuild({ class: 'Witch', ascendancy: 'Lich' }));
  assert.deepEqual(g.nodeStats(g.node(50), sorciere), ['fr50']);
  for (const asc of ['Lich', 'Abyssal Lich']) {
    const s = normalizeBuild(createBuild({ class: 'Witch', ascendancy: asc }));
    assert.deepEqual(g.startNodes(s), [40, 60]);
    assert.deepEqual(g.allocate(s, 61).added, [61], asc);
    assert.equal(g.ascendancyOf(g.node(61), s), asc);
  }
  assert.equal(g.findPath(b, 61), null, 'pas pour le Titan');
});

test('points disponibles : niveaux, quêtes, nœuds qui en donnent ou en convertissent', () => {
  const b = guerrier({ level: 1 });
  assert.deepEqual(g.pointsAvailable(b), { passive: 0, weaponSet: 0, ascendancy: 8, weaponSetCount: 2 });
  b.level = 100;
  assert.equal(g.pointsAvailable(b).passive, 99 + 26);
  assert.equal(g.pointsAvailable(b).weaponSet, 26);
  g.allocate(b, 18);
  g.allocate(b, 11);
  assert.equal(g.pointsAvailable(b).passive, 99 + 26 + 3);
  assert.equal(g.pointsAvailable(b).weaponSet, 26 + 2);
  assert.equal(questPointsForLevel(100), 26);
  assert.equal(passivePointsForLevel(10, 0), 9);
});

test('nettoyage : nœuds inconnus, ensembles impossibles, variantes invalides', () => {
  const b = guerrier({ tree: { nodes: [2, 3, 4, 5, 12345, 14], weaponSet1: [2, 3, 4, 5], weaponSet3: [], variants: { 14: 999 } } });
  const r = g.sanitize(b);
  // la clé de voûte redevient commune, et un nœud commun ne tient pas par l'ensemble I
  assert.deepEqual(r.dropped, [5]);
  assert.deepEqual(trie(b.tree.nodes), [2, 3, 4, 14]);
  assert.deepEqual(trie(b.tree.weaponSet1), [2, 3, 4]);
  assert.equal(b.tree.variants[14], 100, 'variante inconnue → première option');
});

test('affichage : nœuds montrés selon la classe et la variante, icône et cadre propres à la classe', () => {
  const b = guerrier();
  const alloc = g.allocatedSet(b);
  assert.ok(g.isShown(g.node(2), b, alloc));
  assert.ok(!g.isShown(g.node(1), b, alloc), 'départ de classe : dessiné à part');
  assert.ok(!g.isShown(g.node(99), b, alloc), 'image');
  assert.ok(!g.isShown(g.node(61), b, alloc), 'nœud de la Liche : pas pour le Guerrier');
  assert.ok(g.isShown(g.node(20), b, alloc), 'récompense de quête sans liaison : montrée');
  assert.ok(!g.isShown(g.node(15), b, alloc), 'caché tant que la variante n\'est pas choisie');
  assert.ok(g.aSaPlace(g.node(15), b), "caché, mais l'arbre peut montrer où il est");
  for (const id of [1, 61, 99, 123456]) assert.ok(!g.aSaPlace(g.node(id), b), `rien à montrer pour ${id}`);
  g.allocate(b, 14);
  g.chooseVariant(b, 14, 200);
  assert.ok(g.isShown(g.node(15), b));
  const s = normalizeBuild(createBuild({ class: 'Witch', ascendancy: 'Abyssal Lich' }));
  assert.ok(g.isShown(g.node(61), s, g.allocatedSet(s)));
  // icône et cadre : variante, option de classe
  const tree2 = arbre();
  tree2.nodes[14].variants[1].icon = 'bleu.dds';
  tree2.nodes[61].classOptions['Abyssal Lich'].overlay = { alloc: 'cadre-abyssal' };
  tree2.nodes[61].overlay = { alloc: 'cadre-liche' };
  const g2 = new TreeGraph(tree2);
  assert.equal(g2.iconOf(g2.node(14), b), 'bleu.dds');
  assert.equal(g2.overlayOf(g2.node(61), s).alloc, 'cadre-abyssal');
  assert.equal(g2.overlayOf(g2.node(61), normalizeBuild(createBuild({ class: 'Witch', ascendancy: 'Lich' }))).alloc, 'cadre-liche');
});

test('mode d\'allocation réel : ascendance et quêtes toujours communes, Maîtrises dans l\'ensemble choisi', () => {
  const b = guerrier();
  assert.equal(g.modeFor(g.node(4), b, 2), 2);
  assert.equal(g.modeFor(g.node(4), b, 0), 0);
  assert.equal(g.modeFor(g.node(11), b, 2), 0, 'nœud d\'ascendance');
  assert.equal(g.modeFor(g.node(12), b, 2), 2, 'Maîtrise d\'arme');
  assert.equal(g.modeFor(g.node(20), b, 3), 0, 'récompense de quête');
});

test('marche à suivre : passif débloqué par un autre, passif révélé par une variante', () => {
  const g = new TreeGraph(arbre());
  const b = normalizeBuild(createBuild({ class: 'Warrior', ascendancy: 'Titan' }));
  b.class = 'Warrior';
  b.ascendancy = 'Titan';
  assert.equal(g.marcheASuivre(b, 3), null);
  const m = g.marcheASuivre(b, 30);
  assert.deepEqual(m.etapes.map((e) => [e.genre, e.id, e.chemin]), [['passif', 11, [11]], ['cible', 30, [2, 30]]]);
  assert.deepEqual(m.points, { passif: 2, ascendance: 1 });
  assert.deepEqual(b.tree.nodes, []);
  const v = g.marcheASuivre(b, 15);
  assert.deepEqual(v.etapes.map((e) => [e.genre, e.id]), [['passif', 14], ['variante', 14], ['cible', 15]]);
  g.debloquer(b, 15);
  assert.ok(b.tree.nodes.includes(15));
  assert.equal(b.tree.variants[14], 200);
  assert.equal(g.marcheASuivre(b, 16).possible, false);
});
