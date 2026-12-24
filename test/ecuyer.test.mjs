// L'Écuyer du Chevalier (src/core/ecuyer.mjs, src/core/calc/ecuyer.mjs) : ce qu'il porte, ce qu'il utilise, et ses dégâts. Path of
// Building ne le calcule pas : ces tests suivent les règles écrites sur sa gemme et sur ses passifs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadData } from '../src/server/data.mjs';
import { createBuild, SLOT_IDS, unlockedSlots } from '../src/core/build-model.mjs';
import { ARMES_ECUYER, GEMME_ECUYER, SLOTS_ECUYER } from '../src/core/ecuyer.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { calculerFiche } from '../src/core/calc/fiche.mjs';
import { candidats, ficheDegats } from '../src/core/calc/fiche-degats.mjs';

const data = loadData();
const lire = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'calc', `${n}.json`), 'utf8'));
const calcul = { lignes: lire('lignes').lignes, base: lire('base'), aptitudes: lire('aptitudes') };
const gemme = (en) => data.gems.find((g) => g.nameEn === en && g.obtention !== 'indisponible').id;

function chevalier(...gemmes) {
  const b = createBuild({ class: 'Duelist', level: 90 });
  b.ascendancy = data.graph.classById.Duelist.ascendancies.find((a) => a.nameEn === 'Knight').id;
  b.tree.nodes = [52006];
  applyOp(data, b, { op: 'addSkill', gems: [{ gemId: GEMME_ECUYER, level: 20 }, ...gemmes.map((n) => ({ gemId: gemme(n), level: 20 }))] });
  return b;
}
const equiper = (b, slot, base) => applyOp(data, b, { op: 'equip', slot, base, rarity: 'normal' });
const siennes = (b) => candidats(b, data, calcul).filter((c) => c.par === GEMME_ECUYER);
const degats = (b) => Math.max(0, ...siennes(b).filter((c) => !c.impossible).map((c) => ficheDegats(b, data, calcul, c.cle).chiffre.valeur));

test('ses six emplacements s’ouvrent avec sa gemme, et ne prennent que ce qu’il peut porter', () => {
  const b = chevalier();
  assert.ok(unlockedSlots(b, data.graph).ecuyer);
  assert.ok(!unlockedSlots(createBuild({ class: 'Duelist' }), data.graph).ecuyer);
  for (const s of SLOTS_ECUYER) assert.ok(SLOT_IDS.includes(s));
  for (const x of data.objets.basesListe.filter((y) => /Bow|Wand|Staff$|Sceptre|Talisman/.test(y.classe) && !ARMES_ECUYER.includes(y.classe) && !y.cachee).slice(0, 5)) {
    assert.throws(() => applyOp(data, b, { op: 'equip', slot: 'Squire Weapon 1', base: x.nom.en, rarity: 'normal' }), undefined, x.nom.en);
  }
  equiper(b, 'Squire Weapon 1', 'Fortified Hammer');
  assert.equal(b.items['Squire Weapon 1'].baseId, data.objets.basesListe.find((x) => x.nom.en === 'Fortified Hammer').id);
});

test('ses attaques demandent une arme, et ses dégâts viennent de la sienne, pas de celle du personnage', () => {
  const b = chevalier('Boneshatter');
  assert.ok(siennes(b).length && siennes(b).every((c) => c.impossible), 'sans arme : la raison est donnée');
  equiper(b, 'Squire Weapon 1', 'Fortified Hammer');
  const seul = degats(b);
  assert.ok(seul > 0);
  const arme = structuredClone(b);
  equiper(arme, 'Weapon 1', 'Fortified Hammer');
  assert.equal(degats(arme), seul, 'l’arme du personnage ne change rien aux siens');
});

test('ce qu’il porte n’agit pas sur le personnage', () => {
  const b = chevalier();
  const avant = calculerFiche(b, data, calcul).joueur.stats;
  equiper(b, 'Squire Body Armour', 'Rusted Cuirass');
  const apres = calculerFiche(b, data, calcul).joueur.stats;
  for (const s of ['Life', 'Armour', 'Evasion', 'EnergyShield', 'FireResistTotal']) assert.equal(apres[s], avant[s], s);
});
