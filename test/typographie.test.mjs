// Espaces insécables posées à la construction du site (scripts/typographie.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guillemets, ponctuation } from '../scripts/typographie.mjs';

const N = '\u00a0';

test('les guillemets et la ponctuation double restent sur la ligne du mot', () => {
  assert.equal(guillemets('`modifier « ${nom} » sont montrés`'), `\`modifier «${N}\${nom}${N}» sont montrés\``);
  assert.equal(ponctuation("'Lequel voulez-vous remplacer ?'"), `'Lequel voulez-vous remplacer${N}?'`);
  assert.equal(ponctuation('Exemple : un arc'), `Exemple${N}: un arc`);
});

test('le code garde son sens', () => {
  assert.equal(guillemets('t.replace(/« /g, x).replace(/ »/g, y)'), 't.replace(/« /g, x).replace(/ »/g, y)');
  const choix = new Function('a', ponctuation('return a ? "oui" : "non";'));
  assert.deepEqual([choix(1), choix(0)], ['oui', 'non']);
});
