// Export du jeu (npm run jeu) : tables lisibles et cohérentes. Sauté si l'export est absent.
// Pas de nombres de lignes figés : ils changent à chaque patch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dossierExport, table, metaExport, garder, TABLES_UTILISEES } from '../scripts/data/jeu/index.mjs';

const EXPORT = dossierExport({ obligatoire: false });
const sauter = !EXPORT && 'export du jeu absent (npm run jeu)';

test('tables utilisées : non vides, autant de lignes en français qu\'en anglais', { skip: sauter }, () => {
  let avecFrancais = 0;
  for (const nom of TABLES_UTILISEES) {
    const en = table(nom);
    assert.ok(en.length > 0, `${nom} vide`);
    assert.equal(en[0]._i, 0);
    const fr = table(nom, 'French');
    if (fr) {
      avecFrancais++;
      assert.equal(fr.length, en.length, `${nom} : ${fr.length} lignes FR pour ${en.length} EN`);
    }
  }
  assert.ok(avecFrancais >= 20, 'trop peu de tables françaises');
  assert.equal(table('PassiveSkills', 'French').length, table('PassiveSkills').length);
});

test('identifiants connus présents', { skip: sauter }, () => {
  const mods = table('Mods');
  const force = mods.find((m) => m.Id === 'Strength1');
  assert.ok(force, 'mod Strength1');
  assert.equal(table('Stats')[force.Stat1].Id, 'additional_strength');
  const base = table('BaseItemTypes').find((b) => b.Id.endsWith('/FourTwoHandSword15'));
  assert.ok(base, 'base FourTwoHandSword15');
  assert.equal(base.Name, 'Dread Longsword');
  assert.equal(table('Characters').length, 12);
  assert.ok(table('Characters', 'French').some((c) => c.Name === 'Sorcière'));
});

test('meta.json : version du jeu et du schéma', { skip: sauter }, () => {
  const meta = metaExport();
  assert.ok(meta, 'meta.json absent : refaire npm run jeu');
  assert.ok(meta.version);
  assert.match(meta.buildid ?? '', /^\d+$/);
  assert.equal(meta.schema.version, 7);
  assert.ok(meta.tables.English > 1000 && meta.tables.French > 200);
});

test('filtres sur les vraies tables', { skip: sauter }, () => {
  const zones = garder(table('WorldAreas'), 'WorldAreas');
  assert.ok(!zones.some((z) => ['BlackTest', 'Design', 'Programming'].includes(z.Id)));
  assert.ok(zones.some((z) => z.Id === 'G1_1'));
  const bases = garder(table('BaseItemTypes'));
  assert.ok(!bases.some((b) => b.Name === 'Coming Soon' || /\[DNT/.test(b.Name)));
  assert.ok(bases.some((b) => b.Name === 'Dread Longsword'));
});
