// Filtres communs (scripts/data/jeu/filtres.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raisonDEcarter, garder } from '../scripts/data/jeu/filtres.mjs';

test('contenus internes écartés', () => {
  assert.equal(raisonDEcarter({ Id: 'G4_ship', Name: '[DNT] Ship' }), '[DNT]');
  assert.equal(raisonDEcarter({ Name: '[DNT-UNUSED] Vahi Loa' }), '[DNT-UNUSED]');
  assert.equal(raisonDEcarter({ Name: '[UNUSED] Levitation' }), '[UNUSED]');
  assert.equal(raisonDEcarter({ Text: '[DNT] [UNUSED] Gird yourself' }), '[DNT]');
  assert.equal(raisonDEcarter({ Id: 'PoEM_Quest1' }), 'Path of Exile Mobile');
  assert.equal(raisonDEcarter({ Name: 'Coming Soon' }), 'Coming Soon');
  assert.equal(raisonDEcarter({ Text: 'Coming soon' }), 'Coming Soon');
  assert.equal(raisonDEcarter({ Id: 'Metadata/Items/Gem/SkillGemPlaytestAttack', Name: 'Playtest Attack' }), 'Playtest');
  assert.equal(raisonDEcarter({ Id: 'playtest_attack' }), 'Playtest');
  for (const id of ['BlackTest', 'Design', 'Design_Lite', 'Programming', 'Programming_Lite']) {
    assert.equal(raisonDEcarter({ Id: id, Name: 'x' }, 'WorldAreas'), 'zone de test', id);
  }
});

test('contenus normaux gardés (pas de faux positifs)', () => {
  assert.equal(raisonDEcarter({ Id: 'ObjectDisplayTestDelveMineralVein', Text: 'x' }), null); // « …DisplayTest… »
  assert.equal(raisonDEcarter({ Text: 'New Hardcore\nChallenge League\nComing Soon' }), null); // texte d'interface
  assert.equal(raisonDEcarter({ Id: 'DesignerNotes' }, 'WorldAreas'), null);
  assert.equal(raisonDEcarter({ Id: 'Design' }, 'BaseItemTypes'), null); // règle propre à WorldAreas
  assert.equal(raisonDEcarter({ Id: 'G1_1', Name: 'The Riverbank' }, 'WorldAreas'), null);
  assert.equal(raisonDEcarter({ Id: 'Strength1', Name: 'of the Brute', Stat1: 3 }), null);
});

test('garder : copie filtrée qui conserve les numéros de ligne', () => {
  const rangees = [{ _i: 0, Name: 'A' }, { _i: 1, Name: '[DNT] B' }, { _i: 2, Name: 'C' }];
  assert.deepEqual(garder(rangees).map((r) => r._i), [0, 2]);
  assert.equal(rangees.length, 3);
});
