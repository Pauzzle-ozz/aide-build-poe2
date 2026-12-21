// Lecture directe du jeu installé (Steam) : index, fichiers, dossiers. Sauté si le jeu est absent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trouverJeu } from '../scripts/data/jeu/dossier.mjs';
import { ouvrirIndex } from '../scripts/data/jeu/bundles.mjs';
import { lireTable } from '../scripts/data/jeu/tables.mjs';
import { chargerSchemaLocal, indexerSchema } from '../scripts/data/jeu/schema.mjs';

let jeu = null;
try { jeu = trouverJeu(); } catch { /* pas de jeu sur cette machine */ }
const sauter = !jeu && 'Path of Exile 2 (Steam) absent';

test('index du jeu : fichiers, dossiers (y compris ceux que la bibliothèque oublie), tables', { skip: sauter }, async () => {
  const index = await ouvrirIndex(jeu.dossier);
  assert.ok(index.existe('data/balance/mods.datc64'));
  assert.ok(index.existe('Data/Balance/French/Mods.datc64'), 'chemins insensibles à la casse');
  assert.equal(await index.lire('data/balance/nexiste_pas.datc64'), null);
  assert.ok(index.lister('data/balance').files.includes('data/balance/mods.datc64'));
  const objets = index.listerTout('metadata/items');
  assert.ok(objets.includes('metadata/items/sceptres/abstractsceptre.it'));
  assert.ok(objets.every((c) => c.startsWith('metadata/items/')));
  const { rangees, info } = lireTable(await index.lire('data/balance/mods.datc64'), indexerSchema(chargerSchemaLocal()).get('mods'));
  assert.equal(info.statut, 'ok');
  assert.ok(rangees.some((m) => m.Id === 'Strength1'));
});
