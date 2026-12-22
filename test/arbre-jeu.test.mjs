// Générateur de l'arbre (scripts/data/tree.mjs) contre l'export du jeu et Path of Building. Sauté si l'export
// du jeu (npm run jeu) ou le clone de PoB (sources/PathOfBuilding-PoE2) manque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dossierExport } from '../scripts/data/jeu/index.mjs';
import { ROOT, POB_DIR } from '../scripts/lib/paths.mjs';

const FICHIER_POB = path.join(POB_DIR, 'src', 'TreeData', '1_0', 'tree.json');
const sauter = (!dossierExport({ obligatoire: false }) && 'export du jeu absent (npm run jeu)') ||
  (!fs.existsSync(FICHIER_POB) && 'Path of Building absent (sources/PathOfBuilding-PoE2)');

let arbre = null;
async function genere() {
  if (!arbre) {
    const { buildTree } = await import('../scripts/data/tree.mjs');
    arbre = await buildTree();
  }
  return arbre;
}

test('data/tree.json est à jour (npm run donnees)', { skip: sauter }, async () => {
  const t = structuredClone(await genere());
  delete t._bilan;
  const fichier = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tree.json'), 'utf8'));
  assert.deepEqual(fichier, JSON.parse(JSON.stringify(t)));
});

test('textes anglais du jeu = textes de PoB pour plus de 99 % des nœuds', { skip: sauter }, async () => {
  const t = await genere();
  assert.deepEqual(t._bilan.avertissements, []);
  const pob = JSON.parse(fs.readFileSync(FICHIER_POB, 'utf8'));
  // PoB retire les puces « • » des listes
  const norm = (lignes) => lignes.map((l) => l.replace(/^•\s*/, '')).join('\n');
  let pareils = 0;
  const ecarts = [];
  for (const [id, n] of Object.entries(pob.nodes)) {
    if (norm(t.nodes[id].statsEn) === norm(n.stats || [])) pareils++;
    else ecarts.push(id);
  }
  const total = Object.keys(pob.nodes).length;
  assert.equal(Object.keys(t.nodes).length, total);
  assert.ok(pareils / total > 0.99, `${pareils} / ${total} identiques ; écarts : ${ecarts.slice(0, 10).join(', ')}…`);
});

test('textes français officiels : classes, ascendances, passifs', { skip: sauter }, async () => {
  const t = await genere();
  const classe = (id) => t.classes.find((c) => c.id === id);
  assert.equal(classe('Duelist').name, 'Duelliste');
  assert.equal(classe('Shadow').name, 'Ombre');
  const ascs = Object.fromEntries(t.classes.flatMap((c) => c.ascendancies).map((a) => [a.id, a.name]));
  assert.equal(ascs['Master at Arms'], "Maître d'armes");
  assert.equal(ascs['Abyssal Lich'], 'Liche abyssale');
  const nom = (en) => Object.values(t.nodes).find((n) => n.nameEn === en);
  assert.deepEqual(nom('Gembloom Skull').stats, ["+30 d'Esprit"]);
  assert.deepEqual(nom('Hollow Form Technique').stats, ["Octroie l'Aptitude : Forme vide"]);
  assert.equal(nom('Path of the Sorceress').name, 'Voie de la Magicienne');
  assert.deepEqual(nom('Path of the Sorceress').stats, [
    'Vous pouvez attribuer des Points de Talent depuis le point de départ de la Magicienne',
    'Octroie 4 points de Talent',
  ]);
  // pas encore traduits dans le client 1.0.0c : français repris d'une autre table du jeu (nom de l'objet de quête)…
  const loup = nom('Head of the Winter Wolf');
  assert.notEqual(loup.name, loup.nameEn);
  assert.deepEqual(loup.maison, ['quete']);
  // … ou traduit par le projet, et signalé
  assert.deepEqual([nom('Lessons in War').name, nom('Lessons in War').maison], ['Leçons de guerre', ['nom', 'effets', 'ambiance']]);
  assert.equal(nom('Path of the Sorceress').maison, undefined);
  assert.equal(t._bilan.nomsFrManquants + t._bilan.lignesFrManquantes, 0, 'plus rien en anglais (sinon : docs/couverture-fr.md)');
});
