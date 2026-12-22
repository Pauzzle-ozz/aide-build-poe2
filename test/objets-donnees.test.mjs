// Objets 1.0 (data/bases.json, mods.json, stat-texts.json, socketables.json, uniques.json, générés par
// `npm run donnees -- objets` depuis les fichiers du jeu) : libellés officiels, cohérence des renvois, cas vérifiés
// pendant la recherche (docs/plan-1.0/recherche/06-objets.md) et sur une copie d'objet faite en jeu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { affixesPossibles, paliers, nomAccorde, decrireStatsObjet, statsDuMod, DOMAINES } from '../src/core/items-logic.mjs';

const FICHIERS = ['bases.json', 'mods.json', 'stat-texts.json', 'socketables.json', 'uniques.json'];
const lire = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const { classes, bases, raretes } = lire('bases.json');
const { mods, etiquettes } = lire('mods.json');
const statTexts = lire('stat-texts.json');
const socketables = lire('socketables.json');
const { uniques } = lire('uniques.json');
const modParId = new Map(mods.map((m) => [m.id, m]));
const base = (en) => {
  const b = bases.find((x) => x.nom.en === en && !x.cachee);
  assert.ok(b, en);
  return b;
};

test('chaque fichier fait moins de 25 Mio (limite de Cloudflare Pages)', () => {
  for (const f of FICHIERS) assert.ok(fs.statSync(path.join(ROOT, 'data', f)).size < 25 * 1024 * 1024, f);
});

test('39 classes d\'objets avec les libellés officiels du client français', () => {
  assert.equal(classes.length, 39);
  const c = Object.fromEntries(classes.map((x) => [x.id, x]));
  assert.equal(c.Ring.nom.fr, 'Bagues');
  assert.equal(c.Ring.singulier.fr, 'Bague');
  assert.equal(c.Buckler.singulier.fr, 'Bocle');
  assert.equal(c.Focus.nom.fr, 'Foci');
  assert.equal(c.Focus.singulier.fr, 'Focus');
  assert.equal(c.Flail.singulier.fr, "Fléau d'armes");
  assert.equal(c.TowerShield.nom.fr, 'Pavois');
  assert.equal(c.CrestShield.nom.fr, 'Écus', 'espace finale du jeu retirée');
  assert.equal(c.Targe.nom.fr, 'Targes');
  assert.equal(c.Warstaff.singulier.fr, 'Bâton de combat');
  for (const x of classes) assert.ok(x.bases > 0, x.id);
});

test('bases : 1 609 proposées (1 077 normales + 532 runeforgées), ids du jeu uniques', () => {
  assert.equal(new Set(bases.map((b) => b.id)).size, bases.length);
  const proposees = bases.filter((b) => !b.cachee);
  assert.equal(proposees.length, 1609);
  assert.equal(proposees.filter((b) => b.runeforgee).length, 532);
  for (const b of bases) {
    for (const i of b.implicites || []) assert.ok(modParId.has(i), `${b.id} : implicite ${i}`);
    assert.ok(b.etiquettes.includes('default'), b.id);
  }
});

test('bases vérifiées pendant la recherche (Tiare kamasienne, Arc de fanatique, Dread Longsword)', () => {
  const tiare = base('Kamasan Tiara');
  assert.equal(tiare.nom.fr, 'Tiare kamasienne');
  assert.deepEqual(tiare.defenses, { bouclierEnergie: 103 });
  assert.deepEqual(tiare.attributs, { int: 107 });
  assert.equal(tiare.niveauRequis, 75);
  const arc = base('Fanatic Bow');
  assert.deepEqual(arc.arme, { min: 45, max: 75, critique: 6.5, attaquesParSeconde: 1.2, portee: 120 });
  assert.deepEqual(arc.implicites, ['BowImplicitBaseChaosDamage3']);
  const epee = base('Dread Longsword');
  assert.equal(epee.nom.fr, "Épée longue d'effroi", 'pas de nom français dans le jeu : traduit par le projet');
  assert.deepEqual(epee.maison, ['nom']);
  assert.equal(epee.genre, 'F');
  assert.equal(tiare.maison, undefined);
  assert.deepEqual(epee.attributs, { for: 75, dex: 53 });
  assert.equal(epee.niveauRequis, 61);
});

test('raretés (table Rarity) : Magique 1 + 1, Rare 3 + 3', () => {
  assert.deepEqual(raretes.magic, { min: 1, max: 2, prefixes: 1, suffixes: 1 });
  assert.deepEqual(raretes.rare, { min: 4, max: 6, prefixes: 3, suffixes: 3 });
});

test('Tiare kamasienne : 125 affixes possibles (8 types de préfixes, 12 de suffixes), plus 9 corruptions, 12 Profanés, 3 Marques de sang', () => {
  const t = base('Kamasan Tiara');
  const p = affixesPossibles(t, mods);
  assert.equal(p.length, 125);
  assert.equal(new Set(p.filter((m) => m.genre === 'prefixe').map((m) => m.groupe)).size, 8);
  assert.equal(new Set(p.filter((m) => m.genre === 'suffixe').map((m) => m.groupe)).size, 12);
  assert.equal(affixesPossibles(t, mods, { genres: ['corruption'] }).length, 9);
  assert.equal(affixesPossibles(t, mods, { domaine: DOMAINES.profane }).length, 12);
  assert.equal(affixesPossibles(t, mods, { domaine: DOMAINES.marqueDeSang }).length, 3);
  // au niveau d'objet 75, les paliers 76 à 82 ne sont pas accessibles
  assert.ok(affixesPossibles(t, mods, { niveau: 75 }).every((m) => m.niveau <= 75));
  assert.ok(affixesPossibles(t, mods, { niveau: 75 }).length < 125);
});

test('Scie de ronces (copie faite en jeu) : paliers, noms accordés, textes français', () => {
  const epee = base('Dread Longsword');
  const pal = paliers(affixesPossibles(epee, mods));
  // [id du mod, palier affiché en jeu, nom affiché, valeurs de l'objet copié]
  const attendu = [
    ['LocalIncreasedPhysicalDamagePercent4', 5, 'Vicieuse', [99], ['99% d\'Augmentation des Dégâts Physiques']],
    ['LocalIncreasedPhysicalDamagePercentAndAccuracyRating5', 4, 'du Champion', [45, 122], ['45% d\'Augmentation des Dégâts Physiques', '+122 au Score de Précision']],
    ['LocalAddedLightningDamageTwoHand4', 7, 'Craquante', [1, 60], ['Ajoute 1 à 60 Dégâts de Foudre']],
    ['ReducedLocalAttributeRequirements4', 2, 'du Qualifié', null, ['30% de Réduction du prérequis d\'Attributs']],
    ['LocalCriticalMultiplier4', 3, 'de la Furie', [18], ['+18% au Bonus de Dégâts Critiques']],
    ['LifeLeechLocal2', 4, 'de la Locuste', [644], ['6.44% des Dégâts Physiques Drainent de la Vie']],
  ];
  for (const [id, palier, nom, valeurs, lignes] of attendu) {
    const m = modParId.get(id);
    assert.equal(pal.get(id)?.palier, palier, id);
    assert.equal(nomAccorde(m.nom.fr, epee.genre), nom, id);
    const r = decrireStatsObjet(statTexts, statsDuMod(m, valeurs), { langue: 'French' });
    assert.deepEqual(r.lignes.map((l) => l.texte), lignes, id);
  }
  // l'implicite n'a pas de texte français dans le jeu : traduit par le projet, et tel que le client l'affiche
  const implicite = modParId.get(epee.implicites[0]);
  assert.deepEqual(implicite.texte.fr, ['Vous Intimidez les ennemis dans votre Présence en tuant']);
  assert.deepEqual(implicite.texte.client, ['Intimidate enemies in your Presence on kill']);
  assert.deepEqual(implicite.maison, ['effets']);
});

test('mods : stats décrites, étiquettes affichées, textes EN et FR', () => {
  assert.equal(new Set(mods.map((m) => m.id)).size, mods.length);
  // stats sans description : seulement des stats cachées du jeu (« hidden », « dummy »…) et quelques effets d'aptitude
  const sansDescription = new Set();
  for (const m of mods) {
    for (const [s] of m.stats || []) if (!(s in statTexts.stats)) sansDescription.add(s);
    for (const e of m.etiquettes || []) assert.ok(etiquettes[e], `${m.id} : étiquette ${e}`);
  }
  assert.ok(sansDescription.size < 50, [...sansDescription].join(', '));
  assert.ok(!sansDescription.has('base_maximum_life'));
  const vie = modParId.get('IncreasedLife10');
  assert.deepEqual(vie.texte, { fr: ['+(160-179) de Vie maximale'], en: ['+(160-179) to maximum Life'] });
  assert.equal(nomAccorde(vie.nom.fr, 'F'), 'Féconde');
  assert.equal(nomAccorde(vie.nom.fr, 'M'), 'Fécond');
  assert.deepEqual(etiquettes.physical, { fr: 'Physique', en: 'Physical' });
  // Parade, Lever le bouclier, Lancer de lance : implicites sans description, texte « Octroie l'Aptitude »
  assert.match(modParId.get('ShieldImplicitDisplayRaiseShield1').texte.fr[0], /^Octroie l'Aptitude/);
});

test('stat-texts : chaque description renvoyée par l\'index existe', () => {
  for (const [s, i] of Object.entries(statTexts.stats)) {
    if (i < 0) continue;
    assert.ok(statTexts.descriptions[i]?.stats.includes(s), s);
  }
});

test('Augmentations : 226 Runes, 52 Noyaux d\'âme, 35 Idoles, 4 Yeux abyssaux, 1 Brume figée', () => {
  const { types, categories, augmentations } = socketables;
  assert.deepEqual(types.map((x) => x.nom.fr), ['Rune', "Noyau d'âme", 'Idole', 'Œil abyssal', 'Brume figée']);
  const par = (ty) => augmentations.filter((a) => a.type === ty).length;
  assert.deepEqual([par('Rune'), par('SoulCore'), par('Idol'), par('AbyssalEye'), par('CongealedMist')], [226, 52, 35, 4, 1]);
  const ids = new Set(categories.map((c) => c.id));
  for (const a of augmentations) for (const e of a.effets) assert.ok(ids.has(e.categorie), `${a.id} : ${e.categorie}`);
  const desert = augmentations.find((a) => a.nom.en === 'Lesser Desert Rune');
  assert.equal(desert.nom.fr, 'Rune du Désert mineure');
  assert.ok(categories.find((c) => c.id === 'Martial Weapon').classes.includes('Bow'));
  assert.ok(categories.find((c) => c.id === 'Armour').classes.includes('Helmet'));
});

test('uniques : base connue, nom français du jeu (Words) ou de l\'API d\'échange, lignes du jeu', () => {
  const basesIds = new Set(bases.map((b) => b.id));
  assert.equal(new Set(uniques.map((u) => u.id)).size, uniques.length);
  for (const u of uniques) assert.ok(basesIds.has(u.base), `${u.nom.en} : base ${u.base}`);
  const parNom = (en) => uniques.find((u) => u.nom.en === en);
  assert.equal(parNom('Headhunter').nom.fr, 'Chasseur de têtes');
  assert.equal(parNom('Mageblood').nom.fr, 'Sang de mage');
  assert.equal(parNom('Vow of Naoma').nomSource, 'api-echange');
  const a = parNom('Andvarius');
  assert.deepEqual(a.mods.map((l) => l.texte.fr[0]), [
    "(50-70)% d'Augmentation de la Rareté des Objets cédés",
    '+10 de Dextérité',
    '-20% à toutes les Résistances Élémentaires',
  ]);
  // base selon la version actuelle : « {version:1,2}Vagabond Armour / {version:3}Knight Armour »
  assert.equal(bases.find((b) => b.id === parNom('Irongrasp').base).nom.en, 'Knight Armour');
  // aptitude octroyée par la base, en tête des implicites (comme PoB)
  assert.match(parNom('Doomgate').implicites[0].texte.en[0], /^Grants Skill: Raise Shield$/);
});
