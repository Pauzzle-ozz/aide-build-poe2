// Recherche du wiki (src/core/wiki-recherche.mjs), sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { chercher, correspond } from '../src/core/wiki-recherche.mjs';

const { gems, items, tree } = loadData();
const passifs = Object.values(tree.nodes).filter((n) => n.name && n.stats);
const RUBRIQUES = [{ id: 'passifs', articles: passifs }, { id: 'gemmes', articles: gems }, { id: 'uniques', articles: items.uniques }];
const trouver = (q) => chercher(RUBRIQUES, q);

test('le nom exact passe devant, et sa rubrique aussi', () => {
  for (const [q, rubrique] of [['Étincelle', 'gemmes'], ['Temporalis', 'uniques']]) {
    const [r] = trouver(q);
    assert.deepEqual([r.id, r.resultats[0].name], [rubrique, q]);
  }
});

test('sans accents ni majuscules, en français comme en anglais', () => {
  const premier = (q) => trouver(q)[0].resultats[0].name;
  for (const q of ['etincelle', 'ÉTINCELLE', '  étincelle ', 'spark']) assert.equal(premier(q), 'Étincelle', q);
  assert.ok(correspond({ name: "Cœur d'acier", stats: [] }, 'coeur acier'));
  // un effet se cherche aussi dans l'autre langue
  assert.ok(correspond({ name: 'X', stats: ['10% de Vie maximale'], statsEn: ['10% maximum Life'] }, 'maximum life'));
});

test('tous les mots doivent y être ; un nom compte plus qu\'un effet', () => {
  const articles = [
    { name: 'Rempart', stats: ['Dégâts de Feu'] },
    { name: 'Sceau de feu', stats: [] },
    { name: 'Feu', stats: [] },
    { name: 'Glace', stats: ['Dégâts de Froid'] },
  ];
  const noms = (q) => (chercher([{ id: 'x', articles }], q)[0]?.resultats || []).map((a) => a.name);
  assert.deepEqual(noms('feu'), ['Feu', 'Sceau de feu', 'Rempart']);
  assert.deepEqual(noms('degats feu'), ['Rempart']);
  assert.deepEqual(noms('feu froid'), []);
});

test('rien à chercher : aucun résultat, et le filtre laisse tout passer', () => {
  assert.deepEqual(trouver('  '), []);
  assert.ok(correspond(gems[0], ''));
  assert.deepEqual(trouver('zzzzqqq'), []);
});
