// Générateur des gemmes (scripts/data/gems.mjs) contre l'export du jeu. Sauté si l'export (npm run jeu) manque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dossierExport, table, raisonDEcarter } from '../scripts/data/jeu/index.mjs';
import { ROOT } from '../scripts/lib/paths.mjs';
import { KALGUURAN_LIMIT } from '../src/core/gems-logic.mjs';

const sauter = !dossierExport({ obligatoire: false }) && 'export du jeu absent (npm run jeu)';
const lire = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));

let resultat = null;
async function genere() {
  if (!resultat) {
    const { buildGems } = await import('../scripts/data/gems.mjs');
    resultat = buildGems({ tree: lire('tree.json') });
  }
  return resultat;
}

test('data/gems.json, gem-levels.json et gem-valeurs.json sont à jour (npm run donnees -- gemmes)', { skip: sauter }, async () => {
  const { gems, levels, valeurs, _bilan } = await genere();
  assert.deepEqual(lire('gems.json'), JSON.parse(JSON.stringify(gems)));
  assert.deepEqual(lire('gem-levels.json'), JSON.parse(JSON.stringify(levels)));
  assert.deepEqual(lire('gem-valeurs.json'), JSON.parse(JSON.stringify(valeurs)));
  assert.deepEqual(_bilan.fonctionsInconnues, [], 'fonctions de format toutes connues');
});

test('limite kalguurienne = table KalguuranSupportGemLimitPerLevel du jeu', { skip: sauter }, () => {
  const paires = table('KalguuranSupportGemLimitPerLevel').map((r) => [r.Level, r.SupportCount]);
  assert.deepEqual(paires, KALGUURAN_LIMIT);
});

test('chaque gemme taillable du jeu est présente, avec son palier (sauf « Coming Soon »…)', { skip: sauter }, async () => {
  const sg = table('SkillGems');
  const ge = table('GemEffects');
  const bases = table('BaseItemTypes');
  const gems = lire('gems.json');
  const byId = new Map(gems.map((g) => [g.id, g]));
  for (const r of sg) {
    if (!(r.CraftingLevel > 0) || raisonDEcarter(bases[r.BaseItemType])) continue;
    const eff = ge[r.GemEffects?.[0]];
    const g = byId.get(`Metadata/Items/Gems/SkillGem${eff.Id}`);
    assert.ok(g, eff.Id);
    assert.equal(g.tier, r.CraftingLevel, eff.Id);
  }
});
