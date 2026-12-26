// L'équipement d'un personnage importé du jeu ne se modifie pas ; on essaie dans le bac à sable. Voir src/core/equipement.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { BuildStore, SANDBOX_ID } from '../src/core/build-store.mjs';
import { createBuild, diffBuilds, normalizeBuild, summarizeBuild } from '../src/core/build-model.mjs';
import { garderBuild } from '../src/core/echanges.mjs';
import { equipementCommence, equipementVerrouille, marquerEquipementDuJeu } from '../src/core/equipement.mjs';

const data = loadData();
const op = (b, o) => applyOp(data, b, o);
const base = (b, slot) => b.items[slot]?.baseEn || null;
const copie = (o) => JSON.parse(JSON.stringify(o));
const [EPEE, HACHE] = ['Wooden Club', 'Warpick'];

/** Support de stockage en mémoire. */
function disque() {
  const m = new Map();
  return { read: (n) => (m.has(n) ? copie(m.get(n)) : null), write: (n, o) => m.set(n, copie(o)), remove: (n) => m.delete(n), has: (n) => m.has(n), names: () => [...m.keys()] };
}

/** Un personnage tel qu'il arrive du jeu, avec une arme et un casque. */
function importe(arme = EPEE) {
  const b = createBuild({ class: 'Warrior', level: 30 });
  op(b, { op: 'equip', slot: 'Weapon 1', base: arme });
  op(b, { op: 'equip', slot: 'Helmet', base: 'Rusted Greathelm' });
  b.pob = { personnage: 'x'.repeat(40) };
  return marquerEquipementDuJeu(b);
}

/** Le même, tel que l'outil l'enregistrait quand il gardait deux équipements et que le théorique était affiché. */
function avecTheorique() {
  const b = importe();
  const jeu = { items: b.items };
  const autre = createBuild({ class: 'Warrior', level: 30 });
  op(autre, { op: 'equip', slot: 'Weapon 1', base: HACHE });
  return { ...b, items: autre.items, equipement: { actif: 'theorique', jeu } };
}

test("l'équipement du jeu ne se modifie pas, et le refus dit où essayer", () => {
  const b = importe();
  assert.equal(equipementVerrouille(b), true);
  for (const o of [{ op: 'equip', slot: 'Weapon 1', base: HACHE }, { op: 'unequip', slot: 'Helmet' }, { op: 'lockWeapon', slot: 'Weapon 1' }]) assert.throws(() => op(b, o), /vient du jeu.*le labo de ce build/);
  assert.equal(base(b, 'Weapon 1'), EPEE);
  assert.equal(summarizeBuild(b, data).equipement, 'jeu');
});

test("un build créé dans l'outil se modifie directement", () => {
  const b = createBuild({ class: 'Warrior' });
  op(b, { op: 'equip', slot: 'Weapon 1', base: EPEE });
  assert.equal(equipementVerrouille(b), false);
  assert.equal(base(b, 'Weapon 1'), EPEE);
});

test('personnage réimporté : son équipement est remplacé et reste verrouillé', () => {
  const b = importe();
  const suite = { ...b, ...garderBuild(b, importe(HACHE)) };
  assert.equal(equipementVerrouille(suite), true);
  assert.equal(base(suite, 'Weapon 1'), HACHE);
});

test('relecture du disque : ancien import marqué, bac à sable libre, équipement théorique mis de côté', () => {
  const ancien = copie(importe());
  delete ancien.equipement;
  assert.equal(equipementVerrouille(normalizeBuild(ancien)), true);
  assert.equal(equipementVerrouille(normalizeBuild({ ...copie(importe()), sandbox: true })), false, 'le bac à sable reste libre');
  const abime = { ...copie(importe()), equipement: { actif: 'theorique' } };
  assert.equal(normalizeBuild(abime).equipement, undefined, "sans équipement du jeu à retrouver, c'est un build ordinaire");

  const b = normalizeBuild(copie(avecTheorique()));
  assert.equal(base(b, 'Weapon 1'), EPEE, "c'est celui du jeu qui se montre");
  assert.equal(equipementCommence(b).items['Weapon 1'].baseEn, HACHE, "l'autre n'est pas perdu");
  assert.deepEqual(diffBuilds(normalizeBuild(copie(importe())), b), [], "rien à valider de ce fait");
  assert.deepEqual(normalizeBuild(copie(b)), b, 'relu une seconde fois : identique');
});

test('copié dans le bac à sable : tout se modifie, le build ne bouge pas', () => {
  const store = new BuildStore(data, disque());
  const { id } = store.add(importe());
  store.resetSandbox({ fromBuild: id });
  const bac = store.get(SANDBOX_ID);
  assert.deepEqual([bac.copiedFrom, equipementVerrouille(bac), base(bac, 'Weapon 1')], [id, false, EPEE]);
  op(bac, { op: 'equip', slot: 'Weapon 1', base: HACHE });
  store.commit(bac);
  assert.equal(base(store.get(SANDBOX_ID), 'Weapon 1'), HACHE);
  assert.equal(base(store.working(id), 'Weapon 1'), EPEE);
  assert.equal(equipementVerrouille(store.working(id)), true);
});

test("l'équipement théorique commencé s'ouvre dans le bac à sable, puis quitte le build", () => {
  const d = disque();
  const store = new BuildStore(data, d);
  const { id } = store.add(importe());
  d.write(`_brouillon-${id}`, { ...avecTheorique(), id });
  assert.ok(equipementCommence(store.working(id)));
  store.resetSandbox({ fromBuild: id, commence: true });
  assert.equal(base(store.get(SANDBOX_ID), 'Weapon 1'), HACHE);
  const apres = store.working(id);
  assert.deepEqual([base(apres, 'Weapon 1'), equipementCommence(apres), !!apres.pending], [EPEE, null, false]);
  // sans rien de commencé : une copie ordinaire
  store.resetSandbox({ fromBuild: id, commence: true });
  assert.equal(base(store.get(SANDBOX_ID), 'Weapon 1'), EPEE);
});
