// Règles des gemmes 1.0 (src/core/gems-logic.mjs) sur les vraies données (data/gems.json) : compatibilité
// (types des Créatures, types ajoutés par les autres soutiens, CannotBeSupported), arme exigée, Catégorie en double,
// Lignage une fois par personnage, limite kalguurienne, 5 soutiens au plus, Prérequis de gemme de soutien.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { createBuild } from '../src/core/build-model.mjs';
import {
  matchExpr, canSupport, canSupportInGroup, checkSkills, supportRequirements, equippedWeaponClasses, kalguuranLimit, KALGUURAN_LIMIT, MAX_SUPPORTS,
} from '../src/core/gems-logic.mjs';

const gems = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'gems.json'), 'utf8'));
const gemsById = new Map(gems.map((g) => [g.id, g]));
const G = (en) => {
  const g = gems.find((x) => x.nameEn === en && x.obtention !== 'indisponible') || gems.find((x) => x.nameEn === en);
  assert.ok(g, en);
  return g;
};
/** Build d'essai : groupes = [[aptitude, soutien…], …] (noms anglais) ; items = { slot: { itemClass } } */
const build = (groupes, { level = 90, items = {} } = {}) => ({
  ...createBuild({ class: 'Duelist', level }),
  items,
  skills: groupes.map((noms, i) => ({ id: `s${i}`, enabled: true, gems: noms.map((n) => ({ gemId: G(n).id, level: 20, quality: 0, enabled: true })) })),
});
const avert = (b, opts) => checkSkills(b, gemsById, opts);

test('expressions de types (notation polonaise inverse, comme le jeu)', () => {
  const T = (...t) => new Set(t);
  assert.equal(matchExpr(['Melee', 'Hit', 'AND'], T('Melee', 'Hit')), true);
  assert.equal(matchExpr(['Melee', 'Hit', 'AND'], T('Melee')), false);
  assert.equal(matchExpr(['Melee', 'Hit', 'AND'], T('Melee'), T('Hit')), true, 'types des Créatures');
  assert.equal(matchExpr(['Spell', 'Attack', 'OR'], T('Attack')), true);
  assert.equal(matchExpr(['Spell', 'NOT'], T('Attack')), true);
});

test('les soutiens modifient les Créatures par leurs types (sauf IgnoreMinionTypes)', () => {
  const brutes = G('Skeletal Brute');
  const acharnement = G('Brink I'); // exige Mêlée ET Touche : seules les Créatures en ont
  assert.equal(canSupport(acharnement, brutes), true);
  assert.equal(canSupport(acharnement, { ...brutes, minionSkillTypes: [] }), false);
  const ignore = { ...acharnement, ignoreMinionTypes: true };
  assert.equal(canSupport(ignore, brutes), false);
  // sur les vraies données, beaucoup de couples ne passent que par les types des Créatures
  let parCreatures = 0;
  const actives = gems.filter((g) => g.minionSkillTypes?.length && g.obtention !== 'indisponible');
  const soutiens = gems.filter((g) => g.kind === 'support' && g.obtention !== 'indisponible');
  for (const a of actives) for (const s of soutiens) if (canSupport(s, a) && !canSupport(s, { ...a, minionSkillTypes: [] })) parCreatures++;
  assert.ok(parCreatures > 500, `${parCreatures} couples`);
});

test('un soutien peut rendre l\'aptitude compatible avec un autre (types ajoutés)', () => {
  const affaib = G('Enfeeble');
  const doedre = G("Doedre's Undoing"); // ajoute le type Limit
  const surab = G('Overabundance I'); // exige Limit
  assert.ok(doedre.addedSkillTypes.includes('Limit'));
  assert.equal(canSupport(surab, affaib), false);
  assert.equal(canSupportInGroup(surab, affaib, [doedre]), true);
  const seul = avert(build([['Enfeeble', 'Overabundance I']]));
  assert.ok(seul.some((w) => w.incompatible));
  const ensemble = avert(build([['Enfeeble', "Doedre's Undoing", 'Overabundance I']]));
  assert.ok(!ensemble.some((w) => w.incompatible), JSON.stringify(ensemble));
});

test('aptitude qui ne peut pas être modifiée', () => {
  const a = G('Abyssal Apparition');
  assert.equal(a.cannotBeSupported, true);
  assert.equal(canSupport(G('Brutality I'), a), false);
});

test('arme exigée : aptitude et soutien (contrôle seulement si l\'arme équipée est connue)', () => {
  const perf = build([['Perforate']], { items: { 'Weapon 1': { itemClass: 'Bow' } } });
  assert.ok(avert(perf, { weapons: equippedWeaponClasses(perf) }).some((w) => w.weapon && w.gem === 0));
  const epee = build([['Perforate']], { items: { 'Weapon 1': { itemClass: 'One Hand Sword' } } });
  assert.deepEqual(avert(epee, { weapons: equippedWeaponClasses(epee) }), []);
  assert.deepEqual(avert(perf), [], 'sans arme connue, pas de contrôle');
  // aptitude de Bouclier : la main secondaire compte
  const charge = build([['Shield Charge']], { items: { 'Weapon 1': { itemClass: 'One Hand Mace' }, 'Weapon 2': { itemClass: 'Shield' } } });
  assert.deepEqual(avert(charge, { weapons: equippedWeaponClasses(charge) }), []);
  // soutien limité à l'Arc (Volée d'Hyrri) sur une aptitude d'Arc, avec une Arbalète
  const hyrri = G("Hyrri's Draw");
  const arc = gems.find((g) => g.kind === 'skill' && g.obtention === 'taillable' && g.weaponClasses?.includes('Bow') && canSupport(hyrri, g));
  assert.ok(arc, 'une aptitude d\'Arc compatible');
  const b = build([[arc.nameEn, "Hyrri's Draw"]], { items: { 'Weapon 1': { itemClass: 'Crossbow' } } });
  assert.ok(avert(b, { weapons: ['Crossbow'] }).some((w) => w.weapon && w.gem === 1));
  assert.ok(!avert(b, { weapons: ['Bow'] }).some((w) => w.weapon));
});

test('une gemme par Catégorie sur une aptitude, et 5 soutiens au plus', () => {
  const w = avert(build([['Perforate', 'Brutality I', 'Brutality II']]));
  assert.ok(w.some((x) => x.duplicate && x.gem === 2));
  // même Catégorie sur deux aptitudes différentes : permis (règle par aptitude, pas par personnage)
  assert.ok(!avert(build([['Perforate', 'Brutality I'], ['Ice Nova', 'Brutality I']])).some((x) => x.duplicate));
  assert.equal(MAX_SUPPORTS, 5);
  const six = gems.filter((g) => g.kind === 'support' && g.obtention === 'taillable').slice(0, 6).map((g) => g.nameEn);
  assert.ok(avert(build([['Perforate', ...six]])).some((x) => x.tooMany));
});

test('Lignage : une seule copie sur tout le personnage', () => {
  const ok = avert(build([['Perforate', "Medved's Felling"]]));
  assert.ok(!ok.some((x) => x.lineage));
  const deux = avert(build([['Perforate', "Medved's Felling"], ['Shield Charge', "Medved's Felling"]]));
  const l = deux.filter((x) => x.lineage);
  assert.equal(l.length, 1);
  assert.equal(l[0].skill, 1);
  assert.match(l[0].text, /qu'une seule copie d'une même Gemme de soutien de Lignage/);
});

test('limite de Gemmes de soutien kalguuriennes selon le niveau', () => {
  assert.deepEqual(KALGUURAN_LIMIT, [[1, 1], [17, 2], [33, 3], [45, 4], [65, 5], [80, 6]]);
  assert.equal(kalguuranLimit(1), 1);
  assert.equal(kalguuranLimit(16), 1);
  assert.equal(kalguuranLimit(17), 2);
  assert.equal(kalguuranLimit(100), 6);
  const kal = gems.filter((g) => g.kind === 'support' && g.kalguuran && g.obtention === 'kalguurienne').slice(0, 2).map((g) => g.nameEn);
  assert.equal(kal.length, 2);
  const b = (level) => build([['Perforate', kal[0]], ['Ice Nova', kal[1]]], { level });
  assert.ok(avert(b(10)).some((x) => x.kalguuran && x.skill === -1));
  assert.ok(!avert(b(17)).some((x) => x.kalguuran));
});

test('Prérequis de gemme de soutien : 5 points par soutien, cumulés', () => {
  const b = build([['Perforate', 'Brutality I'], ['Ice Nova', 'Brutality I', "Hyrri's Draw"]]);
  assert.deepEqual(supportRequirements(b, gemsById), { str: 10, dex: 5, int: 0 });
  b.skills[1].gems[2].enabled = false;
  assert.deepEqual(supportRequirements(b, gemsById), { str: 10, dex: 0, int: 0 });
});
