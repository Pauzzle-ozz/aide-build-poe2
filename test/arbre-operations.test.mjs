// Opérations sur l'arbre (src/core/ops.mjs, utilisées par l'interface et par Claude) avec les vraies données 1.0 :
// Ensembles d'armes, variantes, récompenses de quête, noms propres à la classe, réinitialisation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { indexData } from '../src/core/data-index.mjs';
import { applyOp, resolveWeaponSet, resolveVariant, resolveNode } from '../src/core/ops.mjs';
import { createBuild, normalizeBuild, summarizeBuild, diffBuilds } from '../src/core/build-model.mjs';
import { ROOT } from '../scripts/lib/paths.mjs';

const tree = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tree.json'), 'utf8'));
const data = indexData({ tree });
const g = data.graph;
const build = (cls, asc = null) => normalizeBuild(createBuild({ class: cls, ascendancy: asc, level: 100 }));
const parNom = (en) => Object.values(tree.nodes).find((x) => x.nameEn === en);

test('ensemble d\'armes demandé : nombres, chiffres romains, « n°2 »', () => {
  assert.equal(resolveWeaponSet(undefined), 0);
  assert.equal(resolveWeaponSet(0), 0);
  assert.equal(resolveWeaponSet(2), 2);
  assert.equal(resolveWeaponSet('III'), 3);
  assert.equal(resolveWeaponSet('n°1'), 1);
  assert.throws(() => resolveWeaponSet(4), /inconnu/);
});

test('allocation dans un Ensemble d\'armes, par nom ; Maîtrise d\'arme seulement en ensemble', () => {
  const b = build('Duelist', 'Master at Arms');
  applyOp(data, b, { op: 'allocate', nodes: ['Manifold Master'] });
  assert.equal(g.weaponSetCount(b), 3);
  const malice = parNom('Weapon Mastery: Malice');
  assert.throws(() => applyOp(data, b, { op: 'allocate', nodes: [malice.id] }), /Points de Talent d'Ensemble d'armes/);
  const r = applyOp(data, b, { op: 'allocate', nodes: ['Weapon Mastery: Malice'], weaponSet: 3 });
  assert.equal(r.added[0].weaponSet, 3);
  assert.equal(r.added[0].target.weaponSet, 3);
  assert.deepEqual(b.tree.weaponSet3, [malice.id]);
  // un notable de l'arbre commun dans l'ensemble n°1
  const dist = g.distances(b, 1);
  const [cible] = [...dist].filter(([id]) => g.node(id).type === 'notable' && !g.ascendancyOf(g.node(id), b)).sort((x, y) => x[1] - y[1])[0];
  const r2 = applyOp(data, b, { op: 'allocate', nodes: [cible], weaponSet: 'I' });
  assert.ok(r2.added[0].path.every((p) => p.weaponSet === 1));
  assert.ok(g.pointsUsed(b).weaponSets[0] > 0);
  const s = summarizeBuild(b, { graph: g, gemsById: new Map() });
  assert.deepEqual(s.points.weaponSetUsed.length, 3);
  assert.ok(s.weaponSetNodes.some((n) => n.weaponSet === 1));
});

test('variantes : à l\'allocation ou après, par numéro ou par nom ; les nœuds révélés suivent', () => {
  const b = build('Duelist', 'Master at Arms');
  const lecons = parNom('Lessons in War');
  applyOp(data, b, { op: 'allocate', nodes: [lecons.id], variant: 'Brinerot' });
  const brinerot = lecons.variants.find((v) => v.nameEn === 'Brinerot');
  assert.equal(b.tree.variants[lecons.id], brinerot.effectId);
  const revele = Object.values(tree.nodes).find((n) => n.variantRequirement?.nodeId === lecons.id && n.variantRequirement.effectId === brinerot.effectId);
  assert.ok(g.isShown(revele, b));
  assert.equal(g.nodeLabel(lecons, b, 'en'), 'Brinerot', 'le nom affiché suit la variante');
  assert.equal(g.baseLabel(lecons, b, 'en'), 'Lessons in War', 'le nom du nœud lui-même (« révélé par … de … »)');
  applyOp(data, b, { op: 'allocate', nodes: [revele.id] });
  assert.ok(b.tree.nodes.includes(revele.id));
  const r = applyOp(data, b, { op: 'chooseVariant', node: 'Lessons in War', variant: 1 });
  assert.equal(r.variant.effectId, lecons.variants[0].effectId);
  assert.ok(r.removed.some((x) => x.id === revele.id), 'passif de l\'ancienne variante retiré');
  assert.throws(() => resolveVariant(lecons, 'nimporte quoi xyz'), /Choix : 1\./);
  const s = summarizeBuild(b, { graph: g, gemsById: new Map() });
  assert.equal(s.variants.length, 1);
  assert.throws(() => applyOp(data, build('Warrior'), { op: 'chooseVariant', node: lecons.id, variant: 1 }), /n'est pas alloué/);
});

test('récompenses de quête : allouées seules, choix de la variante, toujours communes', () => {
  const b = build('Warrior');
  const reliques = parNom('Clan Relics');
  applyOp(data, b, { op: 'allocate', nodes: [reliques.id], weaponSet: 1, variant: 2 });
  assert.equal(g.modeOf(b, reliques.id), 0);
  assert.equal(b.tree.variants[reliques.id], reliques.variants[1].effectId);
  applyOp(data, b, { op: 'allocate', nodes: ['Gembloom Skull'] });
  const s = summarizeBuild(b, { graph: g, gemsById: new Map() });
  assert.equal(s.questRewards.length, 2);
  assert.equal(g.pointsUsed(b).passive, 0);
});

test('nom propre à la classe : un nœud commutable se trouve par le nom affiché pour la classe', () => {
  const n = Object.values(tree.nodes).find((x) => x.type === 'notable' && x.classOptions && Object.entries(x.classOptions).some(([k, o]) => o.name && o.name !== x.name && tree.classes.some((c) => c.id === k)));
  const [cls, opt] = Object.entries(n.classOptions).find(([k, o]) => o.name && o.name !== n.name && tree.classes.some((c) => c.id === k));
  const b = build(cls);
  assert.equal(resolveNode(data, b, opt.name).id, n.id);
  assert.equal(g.nodeLabel(n, b), opt.name);
});

test('réinitialisation et brouillon : ensembles et variantes compris', () => {
  const b = build('Duelist', 'Master at Arms');
  applyOp(data, b, { op: 'allocate', nodes: ['Manifold Master', 'Lessons in War'] });
  applyOp(data, b, { op: 'allocate', nodes: ['Weapon Mastery: Malice'], weaponSet: 2 });
  const avant = structuredClone(b);
  applyOp(data, b, { op: 'chooseVariant', node: 'Lessons in War', variant: 3 });
  assert.deepEqual(diffBuilds(avant, b), ['variantes']);
  applyOp(data, b, { op: 'resetTree' });
  assert.deepEqual([b.tree.nodes, b.tree.weaponSet1, b.tree.weaponSet2, b.tree.weaponSet3, b.tree.variants], [[], [], [], [], {}]);
});
