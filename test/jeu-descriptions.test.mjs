// Descriptions de stats sur les vrais fichiers du jeu. Sauté si l'export est absent ; la comparaison avec Path of
// Building est sautée si son clone (sources/PathOfBuilding-PoE2) est absent.
//   - français : la copie d'objet faite en jeu (docs/plan-1.0/recherche/exemples/objet-scie-de-ronces.txt)
//   - anglais  : les textes de PoB (src/Data/ModItem.lua)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dossierExport, table, descriptions } from '../scripts/data/jeu/index.mjs';
import { ROOT, POB_DATA } from '../scripts/lib/paths.mjs';

const EXPORT = dossierExport({ obligatoire: false });
const sauter = !EXPORT && 'export du jeu absent (npm run jeu)';
const MOD_ITEM = path.join(POB_DATA, 'ModItem.lua');
const sauterPob = sauter || (!fs.existsSync(MOD_ITEM) && 'Path of Building absent (sources/PathOfBuilding-PoE2)');
const CSD = 'data/statdescriptions/stat_descriptions.csd';

/** Stats d'un mod : { id: valeur } avec les valeurs données (ou la plage du jeu si `plages`). */
function statsDuMod(idMod, valeurs = null) {
  const mod = table('Mods').find((m) => m.Id === idMod);
  assert.ok(mod, idMod);
  const S = table('Stats');
  const stats = {};
  let k = 0;
  for (let i = 1; i <= 8; i++) {
    const s = mod[`Stat${i}`];
    if (s == null) continue;
    const [min, max] = mod[`Stat${i}Value`];
    stats[S[s].Id] = valeurs ? valeurs[k++] ?? min : { min, max };
  }
  return stats;
}
const lignes = (stats, langue) => descriptions().decrire(CSD, stats, { langue }).lignes.map((l) => l.texte);

/** Textes de PoB pour un mod (ModItem.lua) ; null si absent. */
function textePob(idMod) {
  const ligne = fs.readFileSync(MOD_ITEM, 'utf8').split('\n').find((l) => l.startsWith(`\t["${idMod}"] = {`));
  const m = ligne?.match(/affix = "[^"]*", (.*?), statOrder/);
  return m ? [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]) : null;
}

// Scie de ronces : affixes (docs/plan-1.0/recherche/06-objets.md § 7.2) et valeurs de l'objet copié en jeu
const SCIE = [
  ['LocalIncreasedPhysicalDamagePercent4', [99]],
  ['LocalIncreasedPhysicalDamagePercentAndAccuracyRating5', [45, 122]],
  ['LocalAddedLightningDamageTwoHand4', [1, 60]],
  ['ReducedLocalAttributeRequirements4', null], // valeur fixe
  ['LocalCriticalMultiplier4', [18]],
  ['LifeLeechLocal2', [644]], // en ‱ : 6.44 %
];

test('Scie de ronces : les 7 lignes françaises de la copie faite en jeu', { skip: sauter }, () => {
  const copie = fs.readFileSync(path.join(ROOT, 'docs/plan-1.0/recherche/exemples/objet-scie-de-ronces.txt'), 'utf8');
  // lignes qui suivent les en-têtes d'affixes, sans les plages « (85-109) » de la copie détaillée
  const blocs = copie.split(/\r?\n/);
  const attendu = [];
  for (let i = blocs.findIndex((l) => l.startsWith('{ Préfixe')); i < blocs.length; i++) {
    const l = blocs[i].trim();
    if (l && !l.startsWith('{') && !l.startsWith('--')) attendu.push(l.replace(/\(-?[\d.]+-[\d.]+\)/g, ''));
  }
  assert.equal(attendu.length, 7);
  const obtenu = SCIE.flatMap(([id, valeurs]) => lignes(statsDuMod(id, valeurs ?? []), 'French'));
  assert.deepEqual(obtenu, attendu);
});

test('Scie de ronces : implicite sans texte français → traduction du projet, signalée ; texte anglais comme dans le client', { skip: sauter }, () => {
  const base = table('BaseItemTypes').find((b) => b.Id.endsWith('/FourTwoHandSword15'));
  const implicite = table('Mods')[base.Implicit_Mods[0]];
  const stats = { [table('Stats')[implicite.Stat1].Id]: implicite.Stat1Value[0] };
  const r = descriptions().decrire(CSD, stats, { langue: 'French' });
  assert.deepEqual(r.lignes.map((l) => l.texte), ['Vous Intimidez les ennemis dans votre Présence en tuant']);
  assert.equal(r.lignes[0].maison, true);
  assert.equal(r.lignes[0].repliAnglais, false);
  const client = descriptions().decrire(CSD, stats, { langue: 'French', client: true });
  assert.deepEqual(client.lignes.map((l) => l.texte), ['Intimidate enemies in your Presence on kill']);
  assert.equal(client.lignes[0].repliAnglais, true);
});

test('anglais : mêmes affixes, plages comprises, identiques aux textes de Path of Building', { skip: sauterPob }, () => {
  for (const [id] of SCIE) assert.deepEqual(lignes(statsDuMod(id), 'English'), textePob(id), id);
});

test('base_maximum_life', { skip: sauter }, () => {
  assert.deepEqual(lignes({ base_maximum_life: 40 }, 'French'), ['+40 de Vie maximale']);
  assert.deepEqual(lignes({ base_maximum_life: 40 }, 'English'), ['+40 to maximum Life']);
  assert.deepEqual(lignes(statsDuMod('IncreasedLife1'), 'French'), ['+(10-19) de Vie maximale']);
});

test('base_maximum_life : identique à Path of Building', { skip: sauterPob }, () => {
  assert.deepEqual(lignes(statsDuMod('IncreasedLife1'), 'English'), textePob('IncreasedLife1'));
});

test('stat « par minute » affichée par seconde (per_minute_to_per_second)', { skip: sauter }, () => {
  const stats = statsDuMod('LifeRegeneration2');
  const [id] = Object.keys(stats);
  const variante = descriptions().trouver(CSD, id).langues.English[0];
  assert.ok(variante.fonctions.some(([f]) => f === 'per_minute_to_per_second'), 'fonction attendue');
  assert.deepEqual(lignes({ [id]: 126 }, 'English'), ['2.1 Life Regeneration per second']);
  assert.match(lignes(stats, 'French')[0], /^\(2\.1-3\) /);
});

test('stat « par minute » : identique à Path of Building', { skip: sauterPob }, () => {
  for (const id of ['LifeRegeneration1', 'LifeRegeneration2', 'LifeRegeneration3']) {
    assert.deepEqual(lignes(statsDuMod(id), 'English'), textePob(id), id);
  }
});
