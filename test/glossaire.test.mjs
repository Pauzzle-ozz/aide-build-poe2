// Glossaire 1.0 (data/glossary.json, généré par `npm run donnees -- glossaire` depuis la table KeywordPopups du jeu
// et les liens [Id|texte] de ses textes) : définitions liées entre elles, formes reconnues dans les textes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { dossierExport, table } from '../scripts/data/jeu/index.mjs';
import { makeGlossary } from '../src/core/glossary.mjs';
import { loadData } from '../src/server/data.mjs';

const glossaire = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'glossary.json'), 'utf8'));
const { entries, forms, formsEn } = glossaire;
const sauter = !dossierExport({ obligatoire: false }) && 'export du jeu absent (npm run jeu)';
const LIEN = /data-k="([^"]+)"/g;

test('chaque terme a son nom et sa définition en français et en anglais', () => {
  assert.ok(Object.keys(entries).length > 900);
  for (const [id, e] of Object.entries(entries)) {
    for (const champ of ['t', 'd', 'tEn', 'dEn']) assert.ok(e[champ], `${id}.${champ}`);
    assert.ok(!/\[[^\]]*\|/.test(e.d + e.dEn), `${id} : lien du jeu [Id|texte] non converti`);
    assert.ok(!/<rgb|<<|\{/.test(e.d + e.dEn), `${id} : balisage du jeu restant`);
    assert.ok(!e.frManquant, `${id} : encore en anglais (scripts/data/traductions-maison.json)`);
    if (e.maison?.includes('definition')) assert.notEqual(e.d, e.dEn, id);
  }
});

test('les mots soulignés d\'une définition mènent à un autre terme du glossaire', () => {
  let liens = 0;
  for (const [id, e] of Object.entries(entries)) {
    for (const [, k] of (e.d + e.dEn).matchAll(LIEN)) {
      liens++;
      assert.ok(entries[k], `${id} → ${k}`);
    }
  }
  assert.ok(liens > 1000, `${liens} liens`);
  assert.match(entries.Shock.d, /data-k="Ailments">Altération</);
});

test('formes reconnues dans les textes : termes officiels, accords, sans mots courants', () => {
  for (const [f, id] of [...Object.entries(forms), ...Object.entries(formsEn)]) {
    assert.ok(entries[id], `${f} → ${id}`);
    assert.equal(f, f.toLowerCase(), `forme en minuscules : ${f}`);
  }
  const attendu = {
    électrocution: 'Shock', électrocuté: 'Shock', électrocutés: 'Shock', saignement: 'Bleeding',
    'touches critiques': 'Critical', altérations: 'Ailments', 'effet néfaste': 'Debuff', esprit: 'Spirit',
  };
  for (const [f, id] of Object.entries(attendu)) assert.equal(forms[f], id, f);
  for (const [f, id] of Object.entries({ shock: 'Shock', shocked: 'Shock', 'critical hit': 'Critical', bleeding: 'Bleeding' })) assert.equal(formsEn[f], id, f);
  // mots courants que le jeu ne souligne qu'en passant
  for (const f of ['toujours', 'aptitude', 'dégâts']) assert.equal(forms[f], undefined, f);
});

test('vérification des notes et recherche : termes officiels reconnus, anglais retrouvé', () => {
  const g = makeGlossary(loadData());
  const { termesOfficielsReconnus } = g.check('Les ennemis électrocutés subissent un Saignement.');
  assert.deepEqual([...termesOfficielsReconnus].sort(), ['Saignement', 'Électrocution'].sort());
  assert.equal(g.search('shock')[0].terme, 'Électrocution');
  assert.equal(g.search('Critical Hit')[0].terme, entries.Critical.t);
});

test('« Garde nocturne » renvoie à la clé de voûte qui la définit, pas à la Garde', () => {
  assert.equal(glossaire.forms['garde nocturne'], 'EmbraceTheNight');
  assert.equal(glossaire.formsEn.nightguard, 'EmbraceTheNight');
  assert.notEqual(glossaire.forms.garde, 'EmbraceTheNight');
});

test('data/glossary.json est à jour (npm run donnees -- glossaire)', { skip: sauter, timeout: 120000 }, async () => {
  const { buildGlossary } = await import('../scripts/data/glossary.mjs');
  const { _bilan, ...nouveau } = buildGlossary();
  assert.deepEqual(glossaire, JSON.parse(JSON.stringify(nouveau)));
  assert.equal(_bilan.ecartees + _bilan.refAffixes + _bilan.objetsSansDescription + _bilan.sansDefinition + _bilan.termes, _bilan.lignes);
});

test('chaque mot-clé du jeu (KeywordPopups) avec une définition est dans le glossaire', { skip: sauter }, async () => {
  const { aEcarter } = await import('../scripts/data/glossary.mjs');
  for (const r of table('KeywordPopups')) {
    if (r.ModReference != null || r.ItemReference != null || !r.Term || !r.Definition) continue;
    if (aEcarter(r)) continue;
    assert.ok(entries[r.Id], r.Id);
  }
});
