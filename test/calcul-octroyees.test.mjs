// Aptitudes octroyées par la base d'un objet (baguette, bâton, sceptre, trois amulettes) : infobulle, copie du jeu, échange avec
// Path of Building, calcul, et leur place sur la page Gemmes (src/core/calc/octroyees.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { createBuild } from '../src/core/build-model.mjs';
import { canSupport } from '../src/core/gems-logic.mjs';
import { creerObjet, decrireObjet, nomOctroi, octroiDeBase } from '../src/core/items-model.mjs';
import { lireTexteObjet } from '../src/core/items-copie.mjs';
import { itemToPobText } from '../src/core/items-text.mjs';
import { changerBase, specDe } from '../src/core/items-editeur.mjs';
import { buildToPobXml, pobXmlToBuild } from '../src/core/pob.mjs';
import { personnageVersBuild } from '../src/core/personnage-poe.mjs';
import { calculerFiche } from '../src/core/calc/fiche.mjs';
import { aptitudesOctroyees } from '../src/core/calc/octroyees.mjs';
import { candidats } from '../src/core/calc/fiche-degats.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';
import { reponsePoe } from './reponse-poe.mjs';

const data = loadData();
const o = data.objets;
const { calcul } = chargerReference(data);
const base = (en, octroi) => o.basesListe.find((b) => b.nom.en === en && !b.cachee && (!octroi || b.aptitudes.some((a) => a.endsWith(octroi))));
const gemme = (fin) => data.gems.find((g) => g.id.endsWith(`/SkillGem${fin}`)).id;
const objet = (en, spec = {}) => creerObjet(o, { rarity: 'NORMAL', baseId: base(en).id, ...spec });
const lignes = (it, lang = 'fr') => decrireObjet(o, it, lang).implicites.flatMap((x) => x.lignes);

test('chaque base sait quelle gemme elle octroie, et le dit dans son infobulle', () => {
  const l = o.basesListe.filter((b) => b.octroie);
  assert.ok(l.length > 50);
  for (const b of l) {
    assert.equal(b.aptitudes.length, b.octroie.fr.length, b.nom.fr);
    assert.equal(b.aptitudes.length, b.octroie.en.length, b.nom.fr);
    for (const a of b.aptitudes) assert.ok(data.gemsById.has(a), `${b.nom.fr} : ${a}`);
  }
  assert.deepEqual(lignes(objet('Ashen Staff')), ["Octroie l'Aptitude : Niveau (1-20) Trait de feu"]);
  assert.equal(nomOctroi("Octroie l'Aptitude : Niveau (1-20) Trait de feu"), 'Trait de feu');
  assert.equal(nomOctroi('Grants Skill: Raise Shield'), 'Raise Shield');
  // l'éclat du piège s'affiche par un implicite : il reste devant
  assert.deepEqual(lignes(objet('Urn Trap'), 'en').map(nomOctroi), ['Shrapnel Trap', 'Release Toxins']);
});

test('un unique garde sa propre ligne, sans celle de la base en double', () => {
  for (const u of o.uniquesListe.filter((x) => o.bases.get(x.base)?.octroie)) {
    const l = decrireObjet(o, creerObjet(o, { uniqueId: u.id }), 'en').implicites.flatMap((x) => x.lignes).filter((x) => /^Grants Skill/.test(x));
    assert.equal(new Set(l).size, l.length, u.nom.en);
    assert.equal(octroiDeBase(o, { uniqueId: u.id, baseId: u.base }), null);
  }
});

test('une copie du jeu dit quelle base et quelle aptitude sont tombées', () => {
  const copie = (...l) => lireTexteObjet(o, l.join('\n'));
  const r = copie("Classe d'objet: Baguettes", 'Rareté: Rare', "Fureur d'Orage", 'Baguette flétrie', '--------', "Niveau de l'objet: 40", '--------', "Octroie l'Aptitude : Niveau 11 Trait de chaos");
  assert.deepEqual(r.inconnues, []);
  assert.equal(r.objet.octroi, undefined, 'une seule possible : rien à retenir');
  // quatre bases s'appellent « Sceptre sanctuaire » : l'aptitude les départage
  for (const [ligne, fin] of [['Pureté du feu', 'PurityOfFire'], ['Pureté de la glace', 'PurityOfIce'], ['Pureté de la foudre', 'PurityOfLightning']]) {
    const s = copie("Classe d'objet: Sceptres", 'Rareté: Normal', 'Sceptre sanctuaire', '--------', `Octroie l'Aptitude : Niveau 9 ${ligne}`);
    assert.deepEqual(s.inconnues, [], ligne);
    assert.deepEqual(o.bases.get(s.objet.baseId).aptitudes, [gemme(fin)], ligne);
  }
  const a = copie('Item Class: Amulets', 'Rarity: Normal', 'Portent Amulet', '--------', 'Grants Skill: Level 12 Sacrifice', '--------', '+1 Prefix Modifier allowed (implicit)');
  assert.deepEqual(a.inconnues, []);
  assert.equal(a.objet.octroi, gemme('Sacrifice'));
});

test('amulette dont on ne connaît pas l\'aptitude : elle le dit, et rien n\'est inventé', () => {
  const a = objet('Portent Amulet');
  assert.equal(octroiDeBase(o, a).aptitude, null);
  assert.match(lignes(a)[0], /^Octroie une Aptitude, parmi 9 possibles$/);
  assert.doesNotMatch(itemToPobText(a), /Skill/);
  const b = createBuild({ class: 'Witch', level: 80 });
  b.items.Amulet = a;
  assert.deepEqual(calculerFiche(b, data, calcul).conferees.filter((c) => !c.deBase), []);
  // l'aptitude choisie suit l'objet dans l'éditeur, et s'en va avec sa base
  const choisie = objet('Portent Amulet', { octroi: gemme('Sacrifice') });
  assert.equal(specDe(choisie).octroi, gemme('Sacrifice'));
  assert.equal(creerObjet(o, changerBase(o, specDe(choisie), base('Lament Amulet')).spec).octroi, undefined);
});

test('objet enregistré avant : sa ligne « Octroie l\'Aptitude » inconnue ne s\'affiche pas deux fois', () => {
  const it = { ...objet('Withered Wand'), inconnues: ["Octroie l'Aptitude : Niveau 11 Trait de chaos", 'Une autre ligne'] };
  assert.deepEqual(decrireObjet(o, it, 'fr').inconnues, ['Une autre ligne']);
});

test('Path of Building et Path of Exile : l\'aptitude fait l\'aller et le retour', () => {
  const b = createBuild({ name: 'Octrois', class: 'Witch', level: 70 });
  b.items['Weapon 1'] = creerObjet(o, { rarity: 'NORMAL', baseId: base('Shrine Sceptre', 'PurityOfIce').id });
  b.items.Amulet = objet('Absent Amulet', { octroi: gemme('Archmage') });
  const xml = buildToPobXml(b, data);
  // « Level (1-20) » serait lu au milieu de la fourchette : on donne le maximum, Path of Building le limite lui-même
  assert.match(xml, /Grants Skill: Level 20 Purity of Ice/);
  assert.match(xml, /Grants Skill: Level 20 Archmage/);
  for (const [nom, c] of [['PoB', pobXmlToBuild(xml, data)], ['Path of Exile', personnageVersBuild(reponsePoe(b, data), data)]]) {
    assert.deepEqual(c.warnings, [], nom);
    assert.equal(c.build.items['Weapon 1'].baseId, b.items['Weapon 1'].baseId, nom);
    assert.equal(c.build.items.Amulet.octroi, gemme('Archmage'), nom);
  }
  // textes enregistrés par une ancienne version : refaits à l'envoi
  b.items['Weapon 1'].implicits = [];
  assert.match(buildToPobXml(b, data), /Purity of Ice/);
});

const envs = (b, ...n) => Object.fromEntries((n.length ? n : [1]).map((x) => [x, calculerFiche(b, data, calcul, { ensemble: x })]));
const octroyees = (b, ...n) => aptitudesOctroyees(b, { data, envs: envs(b, ...n) });

test('page Gemmes : l\'aptitude du bâton est là sans être enregistrée, au niveau du personnage', () => {
  const b = createBuild({ class: 'Sorceress', level: 12 });
  b.items['Weapon 1'] = objet('Ashen Staff');
  const { liste, complet, perdues } = octroyees(b);
  assert.deepEqual(liste.map((c) => [c.gemId, c.source.nom, c.source.slot, c.ensembles, c.groupe]), [[gemme('Firebolt'), 'Bâton cendreux', 'Weapon 1', null, null]]);
  assert.ok(liste[0].niveau > 1 && liste[0].niveau < 12);
  assert.equal(aptitudesOctroyees(b, { data, envs: envs(b), lang: 'en' }).liste[0].source.nom, 'Ashen Staff');
  assert.deepEqual(b.skills, []);
  assert.equal(complet.skills.length, 1);
  assert.deepEqual(perdues, []);
  // le groupe provisoire porte l'identifiant que le calcul lui donne : la page Dégâts parle de la même aptitude
  assert.deepEqual([...new Set(candidats(b, data, calcul, {}).map((c) => c.groupe))], [complet.skills[0].id]);
  assert.deepEqual(candidats(complet, data, calcul, {}).map((c) => c.cle), candidats(b, data, calcul, {}).map((c) => c.cle));

  // un soutien ajouté : l'aptitude entre dans le build, et reste celle du bâton
  const soutien = data.gems.find((g) => g.kind === 'support' && g.obtention === 'taillable' && canSupport(g, data.gemsById.get(gemme('Firebolt'))));
  const r = applyOp(data, b, { op: 'addSkill', gems: [...complet.skills[0].gems, { gemId: soutien.id }], enabled: true });
  const suite = octroyees(b);
  assert.equal(suite.liste.length, 1);
  assert.equal(suite.liste[0].groupe, r.skill);
  assert.equal(suite.complet, b);
  assert.equal(calculerFiche(b, data, calcul).aptitudes.filter((a) => a.gemme?.gem?.id === gemme('Firebolt')).length, 1, 'comptée une fois');

  // le bâton parti, l'aptitude ne vient plus de nulle part
  delete b.items['Weapon 1'];
  assert.deepEqual(octroyees(b).perdues, [r.skill.id]);
});

test('page Gemmes : une aura du sceptre compte dans la fiche, et peut se couper', () => {
  const b = createBuild({ class: 'Witch', level: 60 });
  b.items['Weapon 1'] = objet('Stoic Sceptre');
  const bouclier = () => calculerFiche(b, data, calcul).joueur.stats.EnergyShield; // Discipline
  assert.ok(bouclier() > 0);
  applyOp(data, b, { op: 'addSkill', gems: octroyees(b).complet.skills[0].gems, enabled: false });
  assert.equal(bouclier(), 0);
});

test('page Gemmes : une aptitude d\'un seul Ensemble d\'armes lui est réservée', () => {
  const b = createBuild({ class: 'Witch', level: 60 });
  b.items['Weapon 1'] = objet('Withered Wand');
  b.items['Weapon 1 Swap'] = objet('Ashen Staff');
  const { liste, complet } = octroyees(b, 1, 2);
  assert.deepEqual(liste.map((c) => [data.gemsById.get(c.gemId).name, c.ensembles, c.source.nom]), [['Trait de chaos', [1], 'Baguette flétrie'], ['Trait de feu', [2], 'Bâton cendreux']]);
  assert.deepEqual(complet.skills.map((s) => s.ensembles), [[1], [2]]);
});
