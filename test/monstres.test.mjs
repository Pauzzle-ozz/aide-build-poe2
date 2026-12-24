// Spectres et Compagnons : le monstre que porte la gemme (src/core/monstres.mjs), ses dégâts et l'Esprit qu'il réserve. Les dégâts de
// 75 monstres sont aussi comparés à Path of Building (calcul-degats.test.mjs, creatures.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadData } from '../src/server/data.mjs';
import { createBuild, normalizeBuild, summarizeBuild } from '../src/core/build-model.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { buildToPobXml, pobXmlToBuild } from '../src/core/pob.mjs';
import { CATEGORIES, monstresPour, trouverMonstre } from '../src/core/monstres.mjs';
import { calculerFiche } from '../src/core/calc/fiche.mjs';
import { candidats, ficheDegats } from '../src/core/calc/fiche-degats.mjs';

const data = loadData();
const lire = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'calc', `${n}.json`), 'utf8'));
const calcul = { lignes: lire('lignes').lignes, base: lire('base'), aptitudes: lire('aptitudes') };
const [SPECTRE, COMPAGNON] = ['Metadata/Items/Gems/SkillGemSummonSpectre', 'Metadata/Items/Gems/SkillGemSummonBeast'];
function avec(gemme, monstre) {
  const b = createBuild({ class: 'Witch', level: 80 });
  const { skill } = applyOp(data, b, { op: 'addSkill', gems: [{ name: gemme, level: 18 }, 'Acharnement I'] });
  if (monstre) applyOp(data, b, { op: 'chooseMonster', skillId: skill.id, monster: monstre });
  return b;
}

test('tous les monstres ont un nom, une Catégorie, un Esprit et des statistiques', () => {
  assert.ok(data.monstres.size > 600);
  for (const m of data.monstres.values()) {
    const c = calcul.aptitudes.creatures[m.id];
    assert.ok(m.nom.fr && m.nom.en && CATEGORIES[m.categorie] && m.esprit > 0 && m.espritCompagnon > 0 && c?.monstre, m.id);
    for (const s of c.savoirs) assert.ok(calcul.aptitudes.effets[s], `${m.id} : ${s}`);
  }
  assert.ok(monstresPour(data, COMPAGNON).every((m) => m.categorie === 'Beast'));
  assert.equal(monstresPour(data, SPECTRE).length, data.monstres.size);
});

test('choisir le monstre change la gemme de capture, comme en jeu, et garde ses soutiens', () => {
  const b = avec('Adjonction spectrale');
  const [c] = candidats(b, data, calcul);
  assert.match(c.impossible, /page Gemmes/, 'sans monstre, l’outil dit quoi faire');
  const id = b.skills[0].id;
  applyOp(data, b, { op: 'chooseMonster', skillId: id, monster: 'Loup affamé' });
  assert.deepEqual([b.skills[0].gems[0].gemId, b.skills[0].gems[0].level, b.skills[0].gems.length], [SPECTRE, 18, 2]);
  assert.match(summarizeBuild(b, data).skills[0].gems[0].name, /^Spectre\s: Loup affamé$/);
  const [d] = candidats(b, data, calcul);
  assert.ok(ficheDegats(b, data, calcul, d.cle).chiffre.valeur > 0);
  applyOp(data, b, { op: 'chooseMonster', skillId: id });
  assert.equal(b.skills[0].gems[0].gemId, 'Metadata/Items/Gems/SkillGemBindSpectre');
  assert.ok(!('monstre' in b.skills[0].gems[0]));
});

test('refus : monstre inconnu, monstre qui n’est pas une Bête pour un Compagnon, gemme qui ne capture rien', () => {
  assert.throws(() => avec('Adjonction spectrale', 'Licorne'), /introuvable/);
  assert.throws(() => avec('Domptage de bête', 'Goliath'), /pas une Bête/);
  assert.throws(() => avec('Étincelle', 'Loup affamé'), /ne capture pas/);
  const b = avec('Étincelle');
  b.skills[0].gems[0].monstre = [...data.monstres.keys()][0];
  assert.ok(!('monstre' in normalizeBuild(b).skills[0].gems[0]));
});

test('l’Esprit réservé est celui du monstre : fixe pour un Spectre, une part de l’Esprit pour un Compagnon', () => {
  const loup = [...data.monstres.values()].find((m) => m.nom.en === 'Hungry Wolf');
  const sans = (b) => ({ ...b, skills: b.skills.map((s) => ({ ...s, gems: s.gems.slice(0, 1) })) });
  const spectre = calculerFiche(sans(avec('Adjonction spectrale', loup.id)), data, calcul).joueur.stats;
  assert.equal(spectre.SpiritUnreserved, spectre.Spirit - loup.esprit);
  const seul = sans(avec('Domptage de bête', loup.id));
  applyOp(data, seul, { op: 'equip', slot: 'Weapon 1', base: data.objets.basesListe.find((x) => x.classe === 'Sceptre' && !x.cachee && x.esprit).nom.en, rarity: 'normal' });
  const compagnon = calculerFiche(seul, data, calcul).joueur.stats;
  assert.ok(compagnon.Spirit > 0);
  assert.ok(Math.abs(compagnon.Spirit - compagnon.SpiritUnreserved - (compagnon.Spirit * loup.espritCompagnon) / 100) <= 1);
});

test('aller-retour avec Path of Building : le même monstre', () => {
  for (const [g, m] of [['Adjonction spectrale', 'Goliath'], ['Domptage de bête', 'Loup affamé']]) {
    const b = avec(g, m);
    const xml = buildToPobXml(b, data);
    assert.match(xml, g === 'Domptage de bête' ? /<BeastCompanion id=/ : /<Spectre id=/);
    const { build } = pobXmlToBuild(xml, data);
    assert.deepEqual(build.skills[0].gems[0], b.skills[0].gems[0]);
  }
});

test('deux monstres du même nom se reconnaissent à l’Esprit réservé (import du jeu)', () => {
  const parNom = Map.groupBy(data.monstres.values(), (m) => m.nom.en);
  const [a, b] = [...parNom.values()].find((l) => l.length > 1 && l[0].esprit !== l[1].esprit);
  for (const m of [a, b]) assert.equal(trouverMonstre(data, SPECTRE, m.nom.en, m.esprit).id, m.id);
  assert.equal(trouverMonstre(data, SPECTRE, 'Unicorn'), null);
});

test('un monstre dont le jeu ne donne pas la vitesse d’attaque n’a pas de dégâts par seconde inventés', () => {
  const b = avec('Adjonction spectrale', 'Contre-déferlante');
  assert.ok(candidats(b, data, calcul).every((c) => /vitesse d'attaque/.test(c.impossible)));
});
