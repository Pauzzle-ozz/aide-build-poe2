// Les deux passifs de l'Artiste martial qui changent l'équipement : Runes tatouées (src/core/tatouages.mjs) et Poings de pierre
// (src/core/poings.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadData } from '../src/server/data.mjs';
import { createBuild, unlockedSlots } from '../src/core/build-model.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { buildToPobXml, pobXmlToBuild } from '../src/core/pob.mjs';
import { creerObjet } from '../src/core/items-model.mjs';
import { enPoingsDePierre } from '../src/core/poings.mjs';
import { CHASSES_CORPS, runesTatouables } from '../src/core/tatouages.mjs';
import { calculerFiche } from '../src/core/calc/fiche.mjs';

const data = loadData();
const o = data.objets;
const lire = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'calc', `${n}.json`), 'utf8'));
const calcul = { lignes: lire('lignes').lignes, base: lire('base'), aptitudes: lire('aptitudes') };
const [MERIDIENS, POINGS] = [39552, 39595];
function moine(...passifs) {
  const b = createBuild({ class: 'Monk', level: 80 });
  b.ascendancy = data.graph.classById.Monk.ascendancies.find((a) => a.nameEn === 'Martial Artist').id;
  for (const id of passifs) applyOp(data, b, { op: 'allocate', node: id });
  return b;
}
const stats = (b) => calculerFiche(b, data, calcul).joueur.stats;

test('Runes tatouées : cinq Châsses, ouvertes par « Méridiens runiques », et comptées dans les valeurs', () => {
  const b = moine(MERIDIENS);
  assert.ok(unlockedSlots(b, data.graph).tatouages && !unlockedSlots(moine(), data.graph).tatouages);
  const vie = runesTatouables(o, b, 'Body Armour Rune #1').find((r) => r.effet.texte.en.some((l) => /^\+\d+ to maximum Life$/.test(l)));
  const avant = stats(b).Life;
  applyOp(data, b, { op: 'tattooRune', socket: 'Body Armour Rune #1', rune: vie.aug.nom.fr });
  assert.ok(stats(b).Life > avant);
  const sansPassif = structuredClone(b);
  sansPassif.tree.nodes = [];
  assert.equal(stats(sansPassif).Life, stats({ ...sansPassif, tatouages: undefined }).Life, 'sans le passif, elle ne compte plus');
  applyOp(data, b, { op: 'tattooRune', socket: 'Body Armour Rune #1' });
  assert.equal(b.tatouages, undefined);
  assert.throws(() => applyOp(data, b, { op: 'tattooRune', socket: 'Anneau', rune: vie.aug.id }), /Châsse inconnue/);
});

test('Runes tatouées : l’aller-retour avec Path of Building les garde', () => {
  const b = moine(MERIDIENS);
  for (const { id } of CHASSES_CORPS) applyOp(data, b, { op: 'tattooRune', socket: id, rune: runesTatouables(o, b, id)[3].aug.id });
  const { build, warnings } = pobXmlToBuild(buildToPobXml(b, data), data);
  assert.deepEqual(build.tatouages, b.tatouages);
  assert.ok(!warnings.some((w) => /tatouée/.test(w)));
});

test('Poings de pierre : les gants changent de base, leurs modificateurs prennent leur équivalent, à la même place dans la plage', () => {
  const b = moine();
  b.items.Gloves = creerObjet(o, { baseId: 'Metadata/Items/Armours/Gloves/FourGlovesDexInt5', rarity: 'rare', qualite: 20, mods: [{ id: 'Strength6' }, { id: 'IncreasedLife5', valeurs: [60] }, { id: 'FireResist5', valeurs: [28] }, { id: 'LocalIncreasedEvasionRating3' }] });
  const gants = structuredClone(b.items.Gloves);
  const { item } = enPoingsDePierre(o, b.items.Gloves);
  assert.match(item.baseId, /FourGlovesDexIntAscendancy/);
  assert.equal(item.mods.length, 4);
  assert.ok(item.mods.every((m) => m.id.startsWith('HandWraps')), item.mods.map((m) => m.id).join());
  assert.deepEqual(b.items.Gloves, gants, 'l’objet du build ne change pas');
  const avec = structuredClone(b);
  applyOp(data, avec, { op: 'allocate', node: POINGS });
  assert.ok(unlockedSlots(avec, data.graph).poings);
  const fiche = calculerFiche(avec, data, calcul);
  assert.deepEqual([fiche.joueur.objets.Gloves.defenses.evasion, fiche.joueur.objets.Gloves.defenses.bouclierEnergie], [240, 96]);
  assert.deepEqual(fiche.joueur.objets.Gloves.inconnues, []);
});
