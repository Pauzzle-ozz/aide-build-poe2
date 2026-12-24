// Logique de l'arbre sur les vraies données 1.0 (data/tree.json, généré par `npm run donnees`) : classes et
// ascendances, chemins, récompenses de quête, Maître d'armes (Ensemble III, Maîtrises, variantes), Liche abyssale,
// Exploratrice (départ supplémentaire), Oracle (nœuds débloqués), points.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TreeGraph } from '../src/core/tree-logic.mjs';
import { createBuild, normalizeBuild } from '../src/core/build-model.mjs';
import { ROOT } from '../scripts/lib/paths.mjs';

const tree = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tree.json'), 'utf8'));
const g = new TreeGraph(tree);
const build = (cls, asc = null, level = 100) => normalizeBuild(createBuild({ class: cls, ascendancy: asc, level }));
const parNom = (en) => {
  const n = Object.values(tree.nodes).find((x) => x.nameEn === en);
  assert.ok(n, en);
  return n;
};

test('arbre 1.0 : 10 classes, 27 ascendances, liaisons symétriques', () => {
  assert.equal(tree.version, '1_0');
  assert.ok(tree.jeu?.version, 'version du jeu notée');
  assert.equal(tree.classes.length, 10);
  const ascs = tree.classes.flatMap((c) => c.ascendancies);
  assert.equal(ascs.length, 27, '26 ascendances + la Liche abyssale');
  for (const c of tree.classes) {
    assert.ok(g.node(c.startNode)?.classesStart?.includes(c.id), c.id);
    for (const a of c.ascendancies) assert.equal(g.node(a.startNode)?.type, 'ascendancyStart', a.id);
  }
  assert.ok(tree.classes.some((c) => c.id === 'Duelist' && c.name === 'Duelliste'));
  assert.ok(tree.classes.some((c) => c.id === 'Shadow' && c.name === 'Ombre'));
  for (const n of Object.values(tree.nodes)) for (const l of n.links) assert.ok(g.node(l).links.includes(n.id), `${n.id}-${l}`);
});

test('chaque classe atteint son notable le plus proche ; le retrait du premier nœud vide l\'arbre', () => {
  for (const c of tree.classes) {
    const b = build(c.id);
    const dist = g.distances(b);
    const [cible, d] = [...dist].filter(([id]) => g.node(id).type === 'notable' && !g.node(id).ascendancy).sort((x, y) => x[1] - y[1])[0];
    const r = g.allocate(b, cible);
    assert.equal(r.added.length, d, c.id);
    assert.equal(g.pointsUsed(b).passive, d);
    g.deallocate(b, r.added[0]);
    assert.deepEqual(b.tree.nodes, [], c.id);
  }
});

test('récompenses de quête : 19 nœuds gratuits, +110 Esprit au total', () => {
  const b = build('Warrior');
  const quetes = Object.values(tree.nodes).filter((n) => n.isQuestReward);
  assert.equal(quetes.length, 19);
  for (const q of quetes) g.allocate(b, q.id);
  assert.equal(g.pointsUsed(b).passive, 0);
  const esprit = b.tree.nodes.flatMap((id) => g.nodeStats(g.node(id), b, 'en')).reduce((s, l) => s + Number(l.match(/^\+(\d+) to Spirit$/)?.[1] || 0), 0);
  assert.equal(esprit, 30 + 30 + 40 + 10);
  assert.deepEqual(g.nodeStats(parNom('Gembloom Skull'), b), ["+30 d'Esprit"]);
  // les nœuds à choix prennent leur première option
  assert.equal(Object.keys(b.tree.variants).length, quetes.filter((q) => q.variants).length);
});

test('Maître d\'armes : Ensemble d\'armes III, Maîtrises d\'arme gratuites, une par ensemble', () => {
  const b = build('Duelist', 'Master at Arms');
  const maitre = parNom('Manifold Master');
  assert.equal(g.weaponSetCount(b), 2);
  g.allocate(b, maitre.id);
  assert.equal(g.weaponSetCount(b), 3);
  assert.equal(g.pointsAvailable(b).weaponSet, 26 + 6);
  const maitrises = maitre.links.map((id) => g.node(id)).filter((n) => n.isOnlyWeaponSet);
  assert.equal(maitrises.length, 7);
  assert.throws(() => g.allocate(b, maitrises[0].id), /Ensemble d'armes/);
  g.allocate(b, maitrises[0].id, { mode: 1 });
  g.allocate(b, maitrises[1].id, { mode: 2 });
  g.allocate(b, maitrises[2].id, { mode: 3 });
  const r = g.allocate(b, maitrises[3].id, { mode: 1 });
  assert.deepEqual(r.removed, [maitrises[0].id]);
  assert.deepEqual([b.tree.weaponSet1, b.tree.weaponSet2, b.tree.weaponSet3], [[maitrises[3].id], [maitrises[1].id], [maitrises[2].id]]);
  assert.deepEqual(g.pointsUsed(b).weaponSets, [0, 0, 0]);
});

test('Maître d\'armes : « Leçons de guerre » révèle les passifs de la bande de guerre choisie', () => {
  const b = build('Duelist', 'Master at Arms');
  const lecons = parNom('Lessons in War');
  const courant = parNom('Deadly Current'); // demande la variante Brinerot
  g.allocate(b, lecons.id);
  assert.equal(b.tree.variants[lecons.id], lecons.variants[0].effectId);
  assert.equal(g.findPath(b, courant.id), null);
  g.chooseVariant(b, lecons.id, courant.variantRequirement.effectId);
  assert.ok(g.allocate(b, courant.id).added.includes(courant.id));
  assert.match(g.nodeStats(lecons, b, 'en')[0], /^Grants Skill: Conduit of the Stormy Seas$/);
  const r = g.chooseVariant(b, lecons.id, lecons.variants[0].effectId);
  assert.ok(r.removed.includes(courant.id));
});

test('Liche abyssale : reprend les nœuds de la Liche', () => {
  const noeud = parNom('Incessant Cacophony');
  for (const asc of ['Lich', 'Abyssal Lich']) {
    const b = build('Witch', asc);
    const { added } = g.allocate(b, noeud.id);
    assert.ok(added.includes(noeud.id), asc);
    assert.equal(g.ascendancyOf(noeud, b), asc);
    assert.equal(g.pointsUsed(b).ascendancy, added.length, 'comptés en points d\'ascendance');
  }
  assert.equal(g.findPath(build('Witch', 'Infernalist'), noeud.id), null);
});

test('Exploratrice : « Voie de la Magicienne » ouvre le départ de la Magicienne et donne 4 points', () => {
  const b = build('Ranger', 'Pathfinder');
  const voie = parNom('Path of the Sorceress');
  const depart = tree.classes.find((c) => c.id === 'Sorceress').startNode;
  assert.equal(voie.alternateStart, depart);
  const voisin = g.node(depart).links.find((id) => !g.node(id).ascendancy && g.node(id).type !== 'classStart');
  assert.ok(g.findPath(b, voisin).length > 1);
  const avant = g.pointsAvailable(b).passive;
  const { added } = g.allocate(b, voie.id);
  assert.equal(voie.grantsPoints, 4);
  // le chemin passe aussi par « Points de passif » (+1)
  const donnes = added.reduce((s, id) => s + (g.node(id).grantsPoints || 0), 0);
  assert.ok(donnes >= 4);
  assert.equal(g.pointsAvailable(b).passive, avant + donnes);
  assert.deepEqual(g.findPath(b, voisin), [voisin]);
});

test('Oracle : les passifs cachés attendent « La Voie invisible »', () => {
  const b = build('Druid', 'Oracle');
  const cache = parNom('Hidden Forms');
  const [cle] = cache.unlockConstraint.nodes;
  assert.equal(g.findPath(b, cache.id), null);
  g.allocate(b, cle);
  const chemin = g.findPath(b, cache.id);
  assert.ok(chemin && chemin.at(-1) === cache.id);
});

test('passifs cachés : la marche à suivre mène à chacun d\'eux, au coût annoncé', () => {
  const caches = Object.values(tree.nodes).filter((n) => n.unlockConstraint && n.type !== 'image');
  assert.ok(caches.length > 150);
  const oracle = build('Druid', 'Oracle');
  const moine = build('Monk');
  for (const n of caches) {
    for (const base of [oracle, moine]) {
      const marche = g.marcheASuivre(base, n.id);
      if (!marche.possible) {
        // le seul empêchement : une ascendance d'une autre classe
        assert.ok(marche.autreClasse, `${n.name} : ${JSON.stringify(marche.etapes)}`);
        assert.notEqual(g.ascById[n.unlockConstraint.ascendancy || n.ascendancy].classId, base.class);
        continue;
      }
      const b = structuredClone(base);
      g.debloquer(b, n.id);
      assert.ok(b.tree.nodes.includes(n.id), n.name);
      assert.equal(g.sanitize(b).dropped.length, 0, n.name);
      const { passive, ascendancy } = g.pointsUsed(b);
      assert.deepEqual({ passif: passive, ascendance: ascendancy }, marche.points, n.name);
      assert.equal(g.marcheASuivre(b, n.id), null);
    }
  }
});

test('passifs cachés : ceux de l\'Oracle demandent son ascendance, une paire demande ses deux passifs', () => {
  const cache = parNom('Hidden Forms');
  const chaman = g.marcheASuivre(build('Druid', 'Shaman'), cache.id);
  assert.deepEqual(chaman.etapes.map((e) => e.genre), ['ascendance', 'passif', 'cible']);
  assert.equal(chaman.etapes[0].remplace, 'Shaman');
  assert.throws(() => g.debloquer(build('Druid', 'Shaman'), cache.id), /Oracle/);
  const viridi = parNom("Viridi's Boon") || Object.values(tree.nodes).find((n) => n.name === 'Bienfait de Viridi');
  const b = build('Monk');
  assert.match(g.raisonCache(b, viridi.id), /passif caché.*À attribuer d'abord : « .+ », « .+ »/);
  assert.throws(() => g.allocate(b, viridi.id), /passif caché/);
});

test('nœuds commutables : effet propre à la classe', () => {
  const commutables = Object.values(tree.nodes).filter((n) => n.classOptions && !n.ascendancy);
  assert.ok(commutables.length > 100);
  const differents = commutables.filter((n) => Object.entries(n.classOptions).some(([cls, o]) => o.stats && g.classById[cls] && g.nodeStats(n, build(cls), 'en').join() !== n.statsEn.join()));
  assert.ok(differents.length > 50, `${differents.length} nœuds changent d'effet selon la classe`);
});

test('Ensembles d\'armes sur le vrai arbre : coût = communs + le plus grand ensemble', () => {
  const b = build('Warrior');
  const dist = g.distances(b);
  const notables = [...dist].filter(([id]) => g.node(id).type === 'notable' && !g.node(id).ascendancy).sort((x, y) => x[1] - y[1]);
  const [n1, n2] = [notables[0][0], notables.find(([id]) => !g.findPath(b, notables[0][0]).includes(id) && id !== notables[0][0])[0]];
  const a = g.allocate(b, n1, { mode: 1 }).added.length;
  const c = g.allocate(b, n2, { mode: 2 }).added.length;
  const p = g.pointsUsed(b);
  assert.deepEqual(p.weaponSets.slice(0, 2), [a, c]);
  assert.equal(p.passive, Math.max(a, c));
  // une clé de voûte ne s'alloue pas en mode ensemble
  const cle = [...g.distances(b)].find(([id]) => g.node(id).type === 'keystone')[0];
  assert.throws(() => g.allocate(b, cle, { mode: 1 }), /commun/);
});

test('classes dans l\'ordre du jeu (table Characters), index de PoB gardé pour l\'export ; rayons des châsses', () => {
  assert.deepEqual(tree.classes.map((c) => c.id), ['Witch', 'Ranger', 'Duelist', 'Shadow', 'Warrior', 'Sorceress', 'Huntress', 'Mercenary', 'Monk', 'Druid']);
  assert.deepEqual([...tree.classes.map((c) => c.pobIndex)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const r = Object.fromEntries(tree.jewelRadii.map((x) => [x.id, x]));
  // PassiveJewelRadii.Radius × PassiveTreeJewelDistanceMultiplier (0,84), noms officiels du jeu
  assert.equal(r.Small.radius, 840);
  assert.equal(r.Medium.radius, 966);
  assert.equal(r.Large.radius, 1092);
  assert.equal(r.VeryLarge.radius, 1260);
  assert.deepEqual([r.Small.name, r.Medium.name, r.Large.name, r.VeryLarge.name], ['Petit', 'Moyen', 'Grand', 'Très grand']);
});
