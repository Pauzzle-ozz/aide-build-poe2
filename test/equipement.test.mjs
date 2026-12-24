// Les deux équipements d'un personnage importé : celui du jeu (verrouillé) et le théorique (libre). Voir src/core/equipement.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { createBuild, normalizeBuild, summarizeBuild } from '../src/core/build-model.mjs';
import { garderBuild } from '../src/core/echanges.mjs';
import { avecEquipement, equipementActif, equipementVerrouille, marquerEquipementDuJeu } from '../src/core/equipement.mjs';

const data = loadData();
const op = (b, o) => applyOp(data, b, o);
const base = (b, slot) => b.items[slot]?.baseEn || null;
const [EPEE, HACHE] = ['Wooden Club', 'Warpick'];

/** Un personnage tel qu'il arrive du jeu, avec une arme et un casque. */
function importe(arme = EPEE) {
  const b = createBuild({ class: 'Warrior', level: 30 });
  op(b, { op: 'equip', slot: 'Weapon 1', base: arme });
  op(b, { op: 'equip', slot: 'Helmet', base: 'Rusted Greathelm' });
  b.pob = { personnage: 'x'.repeat(40) };
  return marquerEquipementDuJeu(b);
}

test("l'équipement du jeu ne se modifie pas ; le théorique part d'une copie", () => {
  const b = importe();
  assert.equal(equipementVerrouille(b), true);
  for (const o of [{ op: 'equip', slot: 'Weapon 1', base: HACHE }, { op: 'unequip', slot: 'Helmet' }, { op: 'lockWeapon', slot: 'Weapon 1' }]) assert.throws(() => op(b, o), /vient du jeu/);
  assert.equal(base(b, 'Weapon 1'), EPEE);
  op(b, { op: 'choisirEquipement', equipement: 'theorique' });
  assert.equal(equipementActif(b), 'theorique');
  assert.equal(base(b, 'Weapon 1'), EPEE, 'une copie au départ');
  op(b, { op: 'equip', slot: 'Weapon 1', base: HACHE });
  op(b, { op: 'unequip', slot: 'Helmet' });
  assert.equal(base(avecEquipement(b, 'jeu'), 'Weapon 1'), EPEE, 'celui du jeu ne bouge pas');
  op(b, { op: 'choisirEquipement', equipement: 'jeu' });
  assert.deepEqual([base(b, 'Weapon 1'), !!b.items.Helmet], [EPEE, true]);
  op(b, { op: 'choisirEquipement', equipement: 'theorique' });
  assert.deepEqual([base(b, 'Weapon 1'), !!b.items.Helmet], [HACHE, false], 'le théorique est retrouvé tel quel');
  op(b, { op: 'choisirEquipement', equipement: 'theorique', recopier: true });
  assert.deepEqual([base(b, 'Weapon 1'), !!b.items.Helmet], [EPEE, true], 'on peut repartir de celui du jeu');
});

test("un objet équipé depuis une autre page va dans l'équipement théorique", () => {
  const b = importe();
  op(b, { op: 'equip', slot: 'Weapon 1', base: HACHE, theorique: true });
  assert.equal(equipementActif(b), 'theorique');
  assert.equal(base(b, 'Weapon 1'), HACHE);
  assert.equal(base(avecEquipement(b, 'jeu'), 'Weapon 1'), EPEE);
});

test("un build créé dans l'outil n'a qu'un équipement, qui se modifie", () => {
  const b = createBuild({ class: 'Warrior' });
  op(b, { op: 'equip', slot: 'Weapon 1', base: EPEE });
  assert.equal(equipementActif(b), null);
  assert.equal(avecEquipement(b, 'jeu'), null);
  assert.throws(() => op(b, { op: 'choisirEquipement', equipement: 'theorique' }), /qu'un équipement/);
});

test('personnage réimporté : son équipement du jeu est remplacé, le théorique reste', () => {
  const b = importe();
  op(b, { op: 'equip', slot: 'Weapon 1', base: HACHE, theorique: true });
  const suite = { ...b, ...garderBuild(b, importe('Warpick')) };
  assert.equal(equipementActif(suite), 'jeu');
  assert.equal(base(suite, 'Weapon 1'), 'Warpick');
  assert.equal(base(avecEquipement(suite, 'theorique'), 'Weapon 1'), HACHE);
  // sans équipement théorique commencé : rien de plus
  const seul = { ...importe(), ...garderBuild(importe(), importe('Warpick')) };
  assert.equal(avecEquipement(seul, 'theorique'), null);
});

test('relecture du disque : ancien import marqué, champ abîmé réparé, résumé parlant', () => {
  const ancien = JSON.parse(JSON.stringify(importe()));
  delete ancien.equipement;
  assert.equal(equipementActif(normalizeBuild(ancien, data)), 'jeu');
  const bac = { ...JSON.parse(JSON.stringify(importe())), sandbox: true };
  delete bac.equipement;
  assert.equal(equipementActif(normalizeBuild(bac, data)), null, 'le bac à sable reste libre');
  const abime = { ...JSON.parse(JSON.stringify(importe())), equipement: { actif: 'theorique' } };
  assert.equal(normalizeBuild(abime, data).equipement, undefined, "sans équipement du jeu à retrouver, c'est un build ordinaire");
  const b = importe();
  op(b, { op: 'equip', slot: 'Weapon 1', base: HACHE, theorique: true });
  const relu = normalizeBuild(JSON.parse(JSON.stringify(b)), data);
  assert.equal(base(avecEquipement(relu, 'jeu'), 'Weapon 1'), EPEE);
  assert.ok(summarizeBuild(relu, data).equipement);
});
