// L'instillation d'une amulette, et ce que certains passifs permettent de porter ensemble.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadData } from '../src/server/data.mjs';
import { createBuild, unlockedSlots } from '../src/core/build-model.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { creerObjet, instillablesMax } from '../src/core/items-model.mjs';
import { lireTexteObjet } from '../src/core/items-copie.mjs';
import { buildToPobXml, pobXmlToBuild } from '../src/core/pob.mjs';
import { deuxMains, vaDans } from '../src/core/items-editeur.mjs';
import { checkSkills } from '../src/core/gems-logic.mjs';
import { calculerFiche } from '../src/core/calc/fiche.mjs';

const data = loadData();
const o = data.objets;
const lire = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'calc', `${n}.json`), 'utf8'));
const calcul = { lignes: lire('lignes').lignes, base: lire('base'), aptitudes: lire('aptitudes') };
const AMULETTE = 'Metadata/Items/Amulets/FourAmulet1';
const talents = [...o.instillables.values()];
const noeud = (nom) => Object.values(data.graph.nodes).find((n) => n.nameEn === nom);

test('chaque Talent éminent instillable a sa recette de trois Émotions liquides', () => {
  assert.ok(talents.length > 900, `${talents.length} talents`);
  for (const t of talents) assert.equal(t.emotions.length, 3, t.nom.fr);
});

test('une amulette s’instille d’un Talent éminent ; Hurlépreuve en porte quatre ; un anneau, aucun', () => {
  assert.equal(instillablesMax(o, creerObjet(o, { baseId: AMULETTE })), 1);
  assert.equal(instillablesMax(o, creerObjet(o, { uniqueId: 'Strugglescream' })), 4);
  assert.equal(instillablesMax(o, creerObjet(o, { baseId: o.basesListe.find((b) => b.classe === 'Ring' && !b.cachee).id })), 0);
});

test('le Talent instillé compte comme s’il était attribué, une seule fois', () => {
  const vie = Object.values(data.graph.nodes).find((n) => o.instillables.has(n.id) && n.statsEn?.some((l) => /^\d+% increased maximum Life$/.test(l)));
  const sans = createBuild({ class: 'Warrior', level: 60 });
  sans.items.Amulet = creerObjet(o, { baseId: AMULETTE });
  const avec = structuredClone(sans);
  avec.items.Amulet = creerObjet(o, { baseId: AMULETTE, instilles: [vie.id] });
  assert.deepEqual(avec.items.Amulet.instillesFr, [`Attribue ${vie.name}`]);
  const stat = (b) => calculerFiche(b, data, calcul).joueur.stats.Life;
  assert.ok(stat(avec) > stat(sans), 'la Vie augmente');
  // déjà pris dans l'arbre : rien de plus
  const [a1, a2] = [structuredClone(sans), structuredClone(avec)];
  for (const b of [a1, a2]) b.tree.nodes.push(vie.id);
  assert.equal(stat(a2), stat(a1));
});

test('« Allocates … » : lu dans un texte copié, en français ou en anglais, et gardé par Path of Building', () => {
  const t = talents.find((x) => x.nom.en === 'Lust for Power');
  for (const [ligne, langue] of [['Allocates Lust for Power (enchant)', 'en'], [`Attribue ${t.nom.fr} (enchant)`, 'fr']]) {
    const texte = langue === 'en' ? `Rarity: Rare\nBlight Beads\nCrimson Amulet\n--------\nItem Level: 80\n--------\n${ligne}` : `Rareté: Rare\nPerles\n${o.bases.get(AMULETTE).nom.fr}\n--------\n${ligne}`;
    const lu = lireTexteObjet(o, texte);
    assert.deepEqual(lu.objet.instilles, [t.id], langue);
    assert.deepEqual(lu.inconnues, []);
  }
  // un ancien import gardait la ligne telle quelle : elle est reconnue à la première occasion
  assert.deepEqual(creerObjet(o, { baseId: AMULETTE, inconnues: ['Allocates Lust for Power'] }).instilles, [t.id]);
  const b = createBuild({ class: 'Monk', level: 60 });
  b.items.Amulet = creerObjet(o, { baseId: AMULETTE, mods: [{ id: 'IncreasedLife4', valeurs: [50] }], instilles: [t.id] });
  const retour = pobXmlToBuild(buildToPobXml(b, data), data).build.items.Amulet;
  assert.deepEqual([retour.instilles, retour.implicites.length, retour.mods.length], [[t.id], 1, 1]);
});

test('Claude peut instiller par le nom du talent', () => {
  const b = createBuild({ class: 'Monk', level: 60 });
  const r = applyOp(data, b, { op: 'equip', slot: 'Amulette', base: 'Crimson Amulet', rarity: 'RARE', mods: ['Allocates Lust for Power'] });
  assert.equal(b.items.Amulet.instilles.length, 1);
  assert.equal(r.warnings, undefined);
});

const baseDe = (classe) => o.basesListe.find((b) => b.classe === classe && !b.cachee);
const armes = (principale, passif) => {
  const b = createBuild({ class: 'Warrior', level: 90 });
  b.items['Weapon 1'] = creerObjet(o, { baseId: baseDe(principale).id });
  if (passif) b.tree.nodes.push(noeud(passif).id);
  return { b, permis: unlockedSlots(b, data.graph) };
};

test('armes à combiner : chaque passif ouvre sa combinaison, et rien d’autre', () => {
  for (const [principale, passif, acceptee, refusee] of [
    ['Two Hand Mace', "Giant's Blood", 'Two Hand Axe', 'Staff'],
    ['Staff', 'Instruments of Power', 'Focus', 'Sceptre'],
    ['Talisman', 'Lord of the Wilds', 'Sceptre', 'Focus'],
  ]) {
    const sans = armes(principale);
    assert.ok(deuxMains(o, sans.b, 'Weapon 2', sans.permis), `${principale} tient les deux mains`);
    const { b, permis } = armes(principale, passif);
    assert.equal(deuxMains(o, b, 'Weapon 2', permis), null, passif);
    const va = vaDans(o, b, 'Weapon 2', permis);
    assert.ok(va(baseDe(acceptee)), `${passif} : ${acceptee}`);
    assert.ok(!va(baseDe(refusee)), `${passif} : pas ${refusee}`);
    const r = applyOp(data, b, { op: 'equip', slot: 'Weapon 2', item: { baseId: baseDe(acceptee).id } });
    assert.equal(r.warnings, undefined);
  }
  // un Sceptre unique ne va pas avec un Talisman
  const { b, permis } = armes('Talisman', 'Lord of the Wilds');
  assert.ok(!vaDans(o, b, 'Weapon 2', permis)(baseDe('Sceptre'), true));
  // sans « Sang de géant », une arme à deux mains est refusée en main secondaire
  assert.throws(() => applyOp(data, armes('One Hand Mace').b, { op: 'equip', slot: 'Weapon 2', item: { baseId: baseDe('Two Hand Axe').id } }), /ne va pas/);
});

test('Portaille : un Flacon de Vie ou de Mana dans chaque emplacement', () => {
  const b = createBuild({ class: 'Warrior', level: 90 });
  const vie = { op: 'equip', slot: 'Flask 2', item: { baseId: baseDe('LifeFlask').id } };
  assert.throws(() => applyOp(data, b, vie), /ne va pas/);
  applyOp(data, b, { op: 'equip', slot: 'Ceinture', unique: 'Waistgate' });
  applyOp(data, b, vie);
  assert.equal(b.items['Flask 2'].classe, 'LifeFlask');
});

test('soutiens de Lignage : une copie, trois avec Solus Ipse, sur des aptitudes différentes', () => {
  const lignage = data.gems.find((g) => g.kind === 'lineage');
  const aptitude = data.gems.find((g) => g.kind === 'skill' && g.obtention === 'taillable');
  const groupe = () => ({ id: Math.random().toString(36), enabled: true, gems: [{ gemId: aptitude.id }, { gemId: lignage.id }] });
  const b = { level: 90, skills: [groupe(), groupe(), groupe(), groupe()], items: {} };
  const trop = (copiesLignage) => checkSkills(b, data.gemsById, { copiesLignage }).filter((w) => w.lineage).length;
  assert.deepEqual([trop(1), trop(3)], [3, 1]);
  const solus = createBuild();
  solus.items.Belt = creerObjet(o, { uniqueId: 'Solus_Ipse' });
  assert.equal(unlockedSlots(solus, data.graph).copiesLignage, 3);
});
