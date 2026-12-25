// Ponts wiki -> build (src/core/ponts.mjs) : ce que la fiche annonce est bien ce que l'opération fait, sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { createBuild, SLOT_BY_ID } from '../src/core/build-model.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { marquerEquipementDuJeu } from '../src/core/equipement.mjs';
import { pourAptitude, pourAscendance, pourAugmentation, pourInstillation, pourObjet, pourSoutien } from '../src/core/ponts.mjs';

const data = loadData();
const { graph, objets: o } = data;
const obtenables = data.gems.filter((g) => g.obtention !== 'indisponible');
const soutiens = obtenables.filter((g) => g.kind === 'support' || g.kind === 'lineage');
const gemme = (nom) => obtenables.find((g) => g.name === nom);
const fait = (build, op) => {
  const b = structuredClone(build);
  applyOp(data, b, structuredClone(op));
  return b;
};

/** Un build rempli par les ponts eux-mêmes : une base par emplacement, deux aptitudes. */
function rempli() {
  let b = createBuild({ class: 'Mercenary', level: 90 });
  for (const classe of ['Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Belt', 'Crossbow']) {
    const base = o.basesListe.filter((x) => x.classe === classe && !x.cachee).at(-1);
    b = fait(b, pourObjet(data, b, { base: base.id })[0].op);
  }
  b = fait(b, pourAptitude(data, b, gemme('Arc électrique')).op);
  return fait(b, pourAptitude(data, b, gemme('Boule de feu')).op);
}
const build = rempli();

test('chaque Unique et chaque base annoncent leurs emplacements, et y vont vraiment', () => {
  for (const [liste, cle] of [[data.items.uniques, 'unique'], [data.items.bases.filter((_, i) => i % 7 === 0), 'base']]) {
    for (const x of liste) {
      for (const l of pourObjet(data, build, { [cle]: x.id })) {
        if (!l.slot) continue; // un joyau, sans Châsse libre
        assert.ok(SLOT_BY_ID[l.slot], `${x.name} : ${l.slot}`);
        const apres = fait(build, l.op).items[l.slot];
        assert.equal(cle === 'unique' ? apres?.uniqueId : apres?.baseId, x.id, `${x.name} sur ${l.slot}`);
      }
    }
  }
});

test('un objet déjà porté se reconnaît, et celui qui laisse sa place est nommé', () => {
  const bague = data.items.uniques.find((u) => u.itemClass === 'Ring');
  const [gauche, droite] = pourObjet(data, build, { unique: bague.id });
  assert.deepEqual([gauche.slot, gauche.porte, gauche.remplace, droite.slot], ['Ring 1', false, null, 'Ring 2']);
  const b = fait(build, gauche.op);
  assert.deepEqual(pourObjet(data, b, { unique: bague.id }).map((l) => l.porte), [true, false]);
  const autre = data.items.uniques.find((u) => u.itemClass === 'Ring' && u.id !== bague.id);
  assert.equal(pourObjet(data, b, { unique: autre.id })[0].remplace.uniqueId, bague.id);
  // l'Unique fait sur une base n'est pas cette base
  assert.equal(pourObjet(data, b, { base: o.uniques.get(bague.id).base })[0].porte, false);
});

test("l'équipement venu du jeu est verrouillé, et un joyau sans Châsse n'a pas d'emplacement", () => {
  const b = structuredClone(build);
  marquerEquipementDuJeu(b);
  const casque = data.items.uniques.find((u) => u.itemClass === 'Helmet');
  assert.deepEqual(pourObjet(data, b, { unique: casque.id }).map((l) => l.verrouille), [true]);
  assert.ok(o.augmentations.size && [...o.augmentations.values()].every((a) => pourAugmentation(data, b, a).every((l) => l.verrouille)));
  const joyau = data.items.uniques.find((u) => u.itemClass === 'Jewel');
  assert.deepEqual(pourObjet(data, build, { unique: joyau.id }), [{ slot: null, porte: false, remplace: null, verrouille: false, op: null, chasses: 0 }]);
});

test('une Rune va dans les objets annoncés, jamais plus que leurs Châsses', () => {
  let vues = 0;
  for (const a of o.augmentations.values()) {
    for (const l of pourAugmentation(data, build, a)) {
      vues++;
      const apres = fait(build, l.op);
      assert.equal(apres.items[l.slot].runes.filter((id) => id === a.id).length, l.nombre + 1, `${a.nom.fr} sur ${l.slot}`);
    }
  }
  assert.ok(vues > 100);
  // on remplit le casque : à la fin, plus d'opération
  const rune = [...o.augmentations.values()].find((a) => !a.limite && pourAugmentation(data, build, a).some((l) => l.slot === 'Helmet'));
  let b = build;
  const casque = () => pourAugmentation(data, b, rune).find((l) => l.slot === 'Helmet');
  assert.equal(casque().vides, 0); // une base neuve n'a pas de Châsse : la première est à lui ajouter
  let mises = 0;
  while (casque().op && mises < 10) { b = fait(b, casque().op); mises++; }
  assert.equal(mises, o.bases.get(build.items.Helmet.baseId).chassesMax);
  assert.deepEqual([casque().nombre, casque().op], [mises, null]);
});

test("un Talent s'instille sur l'amulette, à la place du précédent", () => {
  const [un, deux] = [...o.instillables.keys()];
  const [l] = pourInstillation(data, build, un);
  assert.deepEqual([l.slot, l.porte, l.remplace], ['Amulet', false, null]);
  const b = fait(build, l.op);
  assert.deepEqual(b.items.Amulet.instilles, [un]);
  assert.deepEqual([pourInstillation(data, b, un)[0].porte, pourInstillation(data, b, un)[0].op], [true, null]);
  const suite = pourInstillation(data, b, deux)[0];
  assert.equal(suite.remplace, un);
  assert.deepEqual(fait(b, suite.op).items.Amulet.instilles, [deux]);
  assert.deepEqual(pourInstillation(data, { ...build, items: {} }, un), []);
  assert.deepEqual(pourInstillation(data, build, -1), []);
});

test('un soutien rejoint les aptitudes annoncées ; celui de la même Catégorie laisse sa place', () => {
  let vus = 0;
  for (const s of soutiens) {
    for (const l of pourSoutien(data, build, s)) {
      vus++;
      const apres = fait(build, l.op).skills.find((x) => x.id === l.id);
      assert.deepEqual(apres.gems.map((g) => g.gemId), [l.gem.id, s.id], `${s.name} sous ${l.gem.name}`);
    }
  }
  assert.ok(vus > 200);
  const [un, deux] = [gemme('Affliction fulgurante I'), gemme('Affliction fulgurante II')];
  const avant = pourSoutien(data, build, un)[0];
  const b = fait(build, avant.op);
  const l = pourSoutien(data, b, deux).find((x) => x.id === avant.id);
  assert.equal(l.remplace.id, un.id);
  assert.deepEqual(fait(b, l.op).skills.find((x) => x.id === l.id).gems.map((g) => g.gemId), [l.gem.id, deux.id]);
  assert.deepEqual([pourSoutien(data, b, un)[0].porte, pourSoutien(data, b, un)[0].op], [true, null]);
});

test("un soutien de Lignage ne va que sur une aptitude, et cinq soutiens remplissent une aptitude", () => {
  const lignage = soutiens.find((s) => s.kind === 'lineage' && pourSoutien(data, build, s).length === 2);
  const b = fait(build, pourSoutien(data, build, lignage)[0].op);
  const [porteuse, autre] = pourSoutien(data, b, lignage);
  assert.deepEqual([porteuse.porte, autre.ailleurs, autre.op], [true, true, null]);

  let plein = build;
  const id = build.skills[0].id;
  const ici = (x, s) => pourSoutien(data, x, s).find((l) => l.id === id);
  for (const s of soutiens.filter((x) => x.kind === 'support')) {
    const l = ici(plein, s);
    if (l?.op && !l.remplace && plein.skills[0].gems.length < 6) plein = fait(plein, l.op);
  }
  assert.equal(plein.skills[0].gems.length, 6);
  const refuses = soutiens.map((s) => ici(plein, s)).filter((l) => l && !l.porte && !l.remplace);
  assert.ok(refuses.length > 10 && refuses.every((l) => l.plein && !l.op));
});

test('une aptitude se retrouve dans le build, et une Gemme Méta porte celles qui lui vont', () => {
  const arc = gemme('Arc électrique');
  assert.deepEqual(pourAptitude(data, build, arc).siennes, [build.skills[0].id]);
  const metas = obtenables.filter((g) => g.kind === 'meta' && g.enchasse && g.obtention === 'taillable');
  let portees = 0;
  for (const m of metas) {
    const b = fait(createBuild({ class: 'Sorceress', level: 90 }), { op: 'addSkill', gems: [m.id] });
    const [p] = pourAptitude(data, b, arc).porteuses;
    if (!p) continue;
    portees++;
    assert.deepEqual(fait(b, p.op).skills[0].gems.map((g) => g.gemId), [m.id, arc.id], m.name);
  }
  assert.ok(portees > 3);
});

test("changer d'ascendance dit combien de Talents s'en vont ; celle d'une autre classe ne se choisit pas", () => {
  const [une, autre] = graph.classById.Mercenary.ascendancies;
  const b = structuredClone(createBuild({ class: 'Mercenary', ascendancy: une.id, level: 90 }));
  assert.deepEqual(pourAscendance(data, b, une.id), { sienne: true, classe: true, perdus: 0, op: null });
  assert.equal(pourAscendance(data, b, autre.id).perdus, 0);
  const eminent = graph.talentsAscendance(une.id).find((n) => n.type === 'notable' && !graph.raisonCache?.(b, n.id));
  applyOp(data, b, { op: 'allocate', nodes: [eminent.id] });
  const pris = b.tree.nodes.length;
  const p = pourAscendance(data, b, autre.id);
  const apres = fait(b, p.op);
  assert.ok(p.perdus > 0);
  assert.equal(pris - apres.tree.nodes.length, p.perdus);
  assert.equal(apres.ascendancy, autre.id);
  assert.deepEqual(pourAscendance(data, b, graph.classById.Witch.ascendancies[0].id), { sienne: false, classe: false, perdus: 0, op: null });
});
