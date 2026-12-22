// Ensembles d'armes (S17) : emplacements, armes verrouillées à tous les ensembles, aptitudes réservées à certains, stats de
// chaque ensemble, échanges avec Path of Building. Les stats elles-mêmes sont comparées à PoB dans calcul-reference.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { applyOp, resolveSlot, skillWarnings } from '../src/core/ops.mjs';
import { armesEnsemble, createBuild, diffBuilds, ensembleDuSlot, nombreEnsembles, normalizeBuild, plusieursEnsembles, slotEnsemble, summarizeBuild } from '../src/core/build-model.mjs';
import { armesParEnsemble, ensemblesAptitude } from '../src/core/gems-logic.mjs';
import { armesDesAptitudes } from '../src/core/items-editeur.mjs';
import { buildToPobXml, pobXmlToBuild } from '../src/core/pob.mjs';
import { autresEnsembles, calculerFiche } from '../src/core/calc/fiche.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';

const data = loadData();
const { graph } = data;
const { calcul, builds: reference } = chargerReference(data);
const op = (b, ...ops) => ops.map((o) => applyOp(data, b, o));
const equiper = (slot, base) => ({ op: 'equip', slot, base });
const stats = (b) => (n) => calculerFiche(b, data, calcul, { ensemble: n }).joueur.stats;
const parNom = (nom) => Object.values(graph.nodes).find((n) => n.nameEn === nom);
const noms = (b, ...slots) => slots.map((s) => b.items[s]?.baseEn || null);

/** Duelliste Maître d'armes, avec le troisième Ensemble d'armes. */
function maitreDArmes() {
  const b = createBuild({ class: 'Duelist', ascendancy: 'Master at Arms', level: 70 });
  graph.allocate(b, parNom('Manifold Master').id);
  return b;
}

test('emplacements : ensemble d’une arme, même main dans un autre ensemble', () => {
  assert.deepEqual(['Weapon 1', 'Weapon 2 Swap', 'Weapon 1 Set 3', 'Helmet', 'Ring 2'].map(ensembleDuSlot), [1, 2, 3, 0, 0]);
  assert.equal(slotEnsemble('Weapon 2', 2), 'Weapon 2 Swap');
  assert.equal(slotEnsemble('Weapon 2 Swap', 3), 'Weapon 2 Set 3');
  assert.equal(slotEnsemble('Weapon 1 Set 3', 1), 'Weapon 1');
  assert.equal(slotEnsemble('Helmet', 2), 'Helmet', 'le reste de l’équipement sert avec tous les ensembles');
  assert.deepEqual(armesEnsemble(3), ['Weapon 1 Set 3', 'Weapon 2 Set 3']);
  for (const s of ['Arme principale (Ensemble d’armes n°2)', "Arme principale (Ensemble d'armes n°2)", "Arme principale (Ensemble d'armes II)"]) assert.equal(resolveSlot(s), 'Weapon 1 Swap', s);
});

test('deux ensembles, trois pour le Maître d’armes', () => {
  const b = createBuild({ class: 'Monk', level: 30 });
  assert.equal(nombreEnsembles(b, graph), 2);
  assert.equal(plusieursEnsembles(b), false, 'un nouveau build n’en utilise qu’un');
  op(b, equiper('Weapon 1', 'Wrapped Quarterstaff'));
  assert.equal(plusieursEnsembles(b), false);
  op(b, equiper('Weapon 1 Swap', 'Crude Bow'));
  assert.equal(plusieursEnsembles(b), true);
  assert.equal(nombreEnsembles(maitreDArmes(), graph), 3);
});

test('arme verrouillée à tous les ensembles : une seule arme, qui suit chaque changement', () => {
  const b = maitreDArmes();
  op(b, equiper('Weapon 1', 'Wooden Club'), equiper('Weapon 1 Swap', 'Crude Bow'));
  const [r] = op(b, { op: 'lockWeapon', slot: 'Weapon 1' });
  assert.equal(r.remplaces.length, 1, 'l’arme remplacée est nommée');
  assert.deepEqual(b.armesPartagees, ['Weapon 1']);
  assert.deepEqual(noms(b, 'Weapon 1', 'Weapon 1 Swap', 'Weapon 1 Set 3'), ['Wooden Club', 'Wooden Club', 'Wooden Club']);
  // changée depuis n'importe quel ensemble
  op(b, equiper('Weapon 1 Swap', 'Smithing Hammer'));
  assert.deepEqual(noms(b, 'Weapon 1', 'Weapon 1 Swap', 'Weapon 1 Set 3'), ['Smithing Hammer', 'Smithing Hammer', 'Smithing Hammer']);
  // l'autre main garde ses propres armes
  op(b, equiper('Weapon 2 Swap', 'Leather Buckler'));
  assert.deepEqual(noms(b, 'Weapon 2', 'Weapon 2 Swap'), [null, 'Leather Buckler']);
  // déverrouillée : chaque ensemble garde la sienne, et peut changer seul
  op(b, { op: 'lockWeapon', slot: 'Weapon 1 Set 3', lock: false }, equiper('Weapon 1 Swap', 'Crude Bow'));
  assert.equal(b.armesPartagees, undefined);
  assert.deepEqual(noms(b, 'Weapon 1', 'Weapon 1 Swap', 'Weapon 1 Set 3'), ['Smithing Hammer', 'Crude Bow', 'Smithing Hammer']);
});

test('arme verrouillée : retirée partout à la fois, et le troisième ensemble suit l’ascendance', () => {
  const b = maitreDArmes();
  op(b, equiper('Weapon 1', 'Wooden Club'), { op: 'lockWeapon', slot: 'Weapon 1' });
  op(b, { op: 'deallocate', nodes: [parNom('Manifold Master').id] });
  assert.deepEqual(noms(b, 'Weapon 1', 'Weapon 1 Swap', 'Weapon 1 Set 3'), ['Wooden Club', 'Wooden Club', null]);
  op(b, { op: 'unequip', slot: 'Weapon 1 Swap' });
  assert.deepEqual(noms(b, 'Weapon 1', 'Weapon 1 Swap'), [null, null]);
  assert.equal(b.armesPartagees, undefined);
  assert.throws(() => op(b, { op: 'lockWeapon', slot: 'Weapon 1' }), /Équipez d'abord/);
  assert.throws(() => op(b, { op: 'lockWeapon', slot: 'Helmet' }), /Seule une arme/);
});

test('verrouiller une arme est une modification du brouillon', () => {
  const b = createBuild({ class: 'Monk', level: 30 });
  op(b, equiper('Weapon 1', 'Wrapped Quarterstaff'), equiper('Weapon 1 Swap', 'Wrapped Quarterstaff'));
  const avant = structuredClone(b);
  b.items['Weapon 1 Swap'] = structuredClone(b.items['Weapon 1']);
  avant.items = structuredClone(b.items);
  op(b, { op: 'lockWeapon', slot: 'Weapon 1' });
  assert.deepEqual(diffBuilds(avant, b), ['équipement']);
});

test('aptitude réservée à certains Ensembles d’armes', () => {
  const b = createBuild({ class: 'Monk', level: 30 });
  op(b, equiper('Weapon 1', 'Wrapped Quarterstaff'), equiper('Weapon 1 Swap', 'Crude Bow'));
  const [{ skill }] = op(b, { op: 'addSkill', gems: ['Lightning Arrow'] });
  assert.equal(skill.ensembles, undefined, 'sans choix : tous les ensembles');
  assert.deepEqual(skillWarnings(data, b), [], 'un des ensembles a un Arc');
  op(b, { op: 'updateSkill', skillId: skill.id, ensembles: [1] });
  assert.deepEqual(b.skills[0].ensembles, [1]);
  assert.match(skillWarnings(data, b)[0].text, /réservée à l'Ensemble d'armes n°1/);
  op(b, { op: 'updateSkill', skillId: skill.id, ensembles: ['2'] });
  assert.deepEqual(skillWarnings(data, b), []);
  op(b, { op: 'updateSkill', skillId: skill.id, ensembles: [1, 2] });
  assert.equal(b.skills[0].ensembles, undefined, 'tous = pas de réserve');
  assert.throws(() => op(b, { op: 'updateSkill', skillId: skill.id, ensembles: [3] }), /n°3/);
  assert.equal(normalizeBuild({ ...b, skills: [{ ...b.skills[0], ensembles: [] }] }).skills[0].ensembles, undefined);
});

test('ensembles qui conviennent à une aptitude, et pourquoi les autres non', () => {
  const b = maitreDArmes();
  op(b, equiper('Weapon 1', 'Crude Bow'), equiper('Weapon 1 Swap', 'Wooden Club'));
  const armes = armesParEnsemble(b, data.basesByName);
  const fleche = data.gems.find((x) => x.nameEn === 'Lightning Arrow');
  assert.deepEqual(ensemblesAptitude({}, fleche, armes, 3).map((e) => [e.n, e.possible, e.raison]), [[1, true, null], [2, false, 'arme'], [3, false, 'vide']]);
  assert.deepEqual(ensemblesAptitude({ ensembles: [2] }, fleche, armes, 3).map((e) => e.choisi), [false, true, false]);
  assert.ok(ensemblesAptitude({}, fleche, armesParEnsemble(maitreDArmes(), data.basesByName), 3).every((e) => e.possible), 'sans arme connue, rien n’est écarté');
});

test('armes proposées dans une case : celles des aptitudes qui servent avec cet ensemble', () => {
  const b = createBuild({ class: 'Monk', level: 30 });
  op(b, { op: 'addSkill', gems: ['Falling Thunder'], ensembles: [1] }, { op: 'addSkill', gems: ['Lightning Arrow'], ensembles: [2] });
  assert.deepEqual(['Weapon 1', 'Weapon 1 Swap'].map((s) => armesDesAptitudes(data.objets, b, data.gemsById, s)), [['Warstaff'], ['Bow']]);
});

test('résumé : seules les armes et les passifs de l’ensemble tenu s’additionnent', () => {
  const b = reference.find((x) => x.id === 'ensembles-1-1');
  const resume = (ensemble) => summarizeBuild(b, { graph, gemsById: data.gemsById, basesByName: data.basesByName, ensemble });
  const [un, deux] = [resume(1), resume(2)];
  assert.deepEqual([un.ensembleTenu, deux.ensembleTenu], [1, 2]);
  assert.notDeepEqual(un.itemStats, deux.itemStats);
  assert.notDeepEqual(un.passiveStats, deux.passiveStats);
  assert.equal(un.items.length, deux.items.length, 'toutes les armes restent listées');
  assert.deepEqual(resume().itemStats, un.itemStats, 'le n°1 par défaut');
  assert.equal(summarizeBuild(createBuild({ class: 'Monk' }), { graph, gemsById: data.gemsById }).ensembleTenu, null);
});

test('ce qui change en passant à un autre ensemble', () => {
  const b = reference.find((x) => x.id === 'ensembles-1-1');
  const autres = autresEnsembles(b, graph, 1, stats(b));
  assert.deepEqual(autres.map((x) => [x.n, x.sansArme]), [[2, false], [3, false]]);
  assert.ok(autres.every((x) => x.liste.length), 'chaque ensemble change des stats');
  assert.deepEqual(autresEnsembles(b, graph, 2, stats(b)).map((x) => x.n), [1, 3]);
  const moine = reference.find((x) => x.id === 'ensembles-4-2');
  assert.deepEqual(autresEnsembles(moine, graph, 1, stats(moine)).map((x) => [x.n, x.sansArme]), [[2, true]], 'sans arme, le jeu refuse la permutation');
});

test('Toucher de Kalandra : les effets de l’autre bague, y compris quand elle change', () => {
  const b = createBuild({ class: 'Monk', level: 30 });
  const mods = (place) => calculerFiche(b, data, calcul).joueur.objets[place].mods.map((m) => [m.n, m.t, m.v]);
  op(b, { op: 'equip', slot: 'Ring 1', unique: "Kalandra's Touch" });
  assert.deepEqual(mods('Ring 1'), [], 'rien à refléter');
  op(b, { op: 'equip', slot: 'Ring 2', base: 'Ruby Ring' });
  assert.ok(mods('Ring 2').length);
  assert.deepEqual(mods('Ring 1'), mods('Ring 2'));
  op(b, { op: 'equip', slot: 'Ring 2', unique: "Kalandra's Touch" });
  assert.deepEqual(mods('Ring 1'), [], 'deux miroirs ne reflètent rien');
});

test('échanges avec Path of Building : ensembles des aptitudes, arme verrouillée, ensemble tenu', () => {
  const b = maitreDArmes();
  op(b, equiper('Weapon 1', 'Wooden Club'), { op: 'lockWeapon', slot: 'Weapon 1' }, equiper('Weapon 2 Swap', 'Leather Buckler'));
  op(b, { op: 'addSkill', gems: ['Boneshatter'], ensembles: [1, 3] }, { op: 'addSkill', gems: ['Fireball'] });
  const xml = buildToPobXml(b, data, { ensemble: 2 });
  assert.match(xml, /<ItemSet id="1" title="Default" weaponSet="2">/);
  assert.match(xml, /set1="true" set2="false" set3="true"/);
  assert.equal(xml.match(/<Item id=/g).length, 2, 'l’arme verrouillée est un seul objet');
  const { build: r, warnings } = pobXmlToBuild(xml, data);
  assert.deepEqual(warnings, []);
  assert.deepEqual(r.skills.map((s) => s.ensembles), [[1, 3], undefined]);
  assert.deepEqual(r.armesPartagees, ['Weapon 1']);
  assert.deepEqual(noms(r, 'Weapon 1', 'Weapon 1 Swap', 'Weapon 1 Set 3', 'Weapon 2', 'Weapon 2 Swap'), ['Wooden Club', 'Wooden Club', 'Wooden Club', null, 'Leather Buckler']);
});
