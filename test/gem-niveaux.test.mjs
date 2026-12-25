// Une gemme à chacun de ses niveaux (src/core/gem-niveaux.mjs), sur data/gem-valeurs.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gemmeAuNiveau, niveauPourPersonnage } from '../src/core/gem-niveaux.mjs';
import { loadData, ROOT } from '../src/server/data.mjs';

const valeurs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'gem-valeurs.json'), 'utf8'));
const etincelle = valeurs['Metadata/Items/Gems/SkillGemSpark'];

test('Étincelle : ce que montre le jeu au premier et au dernier niveau', () => {
  const [un, vingt] = [1, 20].map((n) => gemmeAuNiveau(etincelle, n));
  assert.deepEqual([un.requis, un.cout, vingt.requis, vingt.cout], [1, ['5 de Mana'], 90, ['56 de Mana']]);
  assert.equal(un.blocs[0].lignes[0], 'Inflige 1 à 10 Dégâts de Foudre');
  assert.equal(vingt.blocs[0].lignes[0], 'Inflige 11 à 216 Dégâts de Foudre');
  assert.equal(gemmeAuNiveau(etincelle, 20, 'en').cout[0], '56 Mana');
  // hors bornes : le niveau le plus proche
  assert.deepEqual(gemmeAuNiveau(etincelle, 99), vingt);
  assert.deepEqual(gemmeAuNiveau(etincelle, 0), un);
});

test('niveau de gemme le plus haut pour un personnage', () => {
  assert.equal(niveauPourPersonnage(etincelle, 1), 1);
  assert.equal(niveauPourPersonnage(etincelle, 45), 11);
  assert.equal(niveauPourPersonnage(etincelle, 100), 20);
  assert.equal(niveauPourPersonnage({ max: 3 }, 1), 3); // sans niveau requis connu
});

test('toutes les gemmes, à tous leurs niveaux : ni trou ni nombre manquant', () => {
  const gemmes = new Set(loadData().gems.map((g) => g.id));
  for (const [id, v] of Object.entries(valeurs)) {
    assert.ok(gemmes.has(id), id);
    for (const lang of ['fr', 'en']) {
      for (let n = 1; n <= v.max; n++) {
        const r = gemmeAuNiveau(v, n, lang);
        const texte = [...r.cout, ...r.blocs.flatMap((b) => b.lignes), String(r.recharge)].join('\n');
        assert.doesNotMatch(texte, /#|\{|NaN|undefined/, `${id} niveau ${n}`);
      }
    }
  }
});
