// Objets 1.0 enregistrés en structure (src/core/items-model.mjs), lecture d'un objet copié en jeu
// (src/core/items-copie.mjs), emplacements débloqués (build-model.mjs) et équipement par les opérations (ops.mjs).
// Copie de référence : docs/plan-1.0/recherche/exemples/objet-scie-de-ronces.txt (Ctrl+Alt+C dans le client FR).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { indexerObjets10, creerObjet, decrireObjet, vueObjets, emplacementsBase, affixesAjoutables, placesAffixes, lignesMod, trouverBase, trouverUnique, augmentationsPossibles } from '../src/core/items-model.mjs';
import { lireTexteObjet, modsDepuisLignes, sansPlagesCopiees } from '../src/core/items-copie.mjs';
import { itemToPobText } from '../src/core/items-text.mjs';
import { makeItem, resolveSlot } from '../src/core/ops.mjs';
import { unlockedSlots, slotShown, SLOT_IDS } from '../src/core/build-model.mjs';

const lire = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const o = indexerObjets10({ bases: lire('bases.json'), mods: lire('mods.json'), statTexts: lire('stat-texts.json'), socketables: lire('socketables.json'), uniques: lire('uniques.json') });
const SCIE = fs.readFileSync(path.join(ROOT, 'docs/plan-1.0/recherche/exemples/objet-scie-de-ronces.txt'), 'utf8');
const MODS_SCIE = [
  ['LocalIncreasedPhysicalDamagePercent4', [99]],
  ['LocalIncreasedPhysicalDamagePercentAndAccuracyRating5', [45, 122]],
  ['LocalAddedLightningDamageTwoHand4', [1, 60]],
  ['ReducedLocalAttributeRequirements4', null],
  ['LocalCriticalMultiplier4', [18]],
  ['LifeLeechLocal2', [644]],
];
const resume = (item) => item.mods.map((l) => [l.id, l.valeurs || null]);

test('Scie de ronces copiée en jeu : base, niveau, qualité, châsses, implicite, 6 affixes avec leurs valeurs, runes', () => {
  const r = lireTexteObjet(o, SCIE);
  assert.equal(r.langue, 'fr');
  assert.deepEqual(r.inconnues, []);
  assert.deepEqual(r.avertissements, []);
  const it = r.objet;
  assert.equal(it.v, 2);
  assert.equal(it.rarity, 'RARE');
  assert.equal(it.nom, 'Scie de ronces');
  assert.equal(o.bases.get(it.baseId).nom.en, 'Dread Longsword');
  assert.equal(it.niveauObjet, 68);
  assert.equal(it.qualite, 8);
  assert.equal(it.chasses, 2);
  assert.deepEqual(it.implicites.map((l) => l.id), ['SwordImplicitIntimidateOnKill1']);
  assert.deepEqual(resume(it), MODS_SCIE);
  // les deux runes ne sont connues que par leur effet additionné (« 34% … (rune) »)
  assert.deepEqual(it.statsRunes, { 'local_physical_damage_+%': 34 });
  // nos propriétés locales retrouvent celles du jeu : rien de recopié
  assert.equal(it.proprietesCopiees, undefined);
});

test('Scie de ronces : infobulle française identique au jeu (propriétés calculées, Paliers, noms accordés)', () => {
  const d = decrireObjet(o, lireTexteObjet(o, SCIE).objet, 'fr');
  assert.equal(d.classe, 'Épée à deux mains');
  assert.deepEqual(d.proprietes.map((p) => p.texte), ['Qualité: +8%', 'Dégâts Physiques: 162-336', 'Dégâts de foudre: 1-60', 'Chances de Touche critique: 5.00%', 'Attaques par seconde: 1.20']);
  // prérequis de l'objet (le jeu affiche ceux du personnage, voir 06-objets.md § 7.3)
  assert.equal(d.prerequis, 'Niveau 61, 52 For, 37 Dex');
  assert.deepEqual(d.affixes.map((a) => [a.genre, a.nom, a.palier]), [
    ['prefixe', 'Vicieuse', 5],
    ['prefixe', 'du Champion', 4],
    ['prefixe', 'Craquante', 7],
    ['suffixe', 'du Qualifié', 2],
    ['suffixe', 'de la Furie', 3],
    ['suffixe', 'de la Locuste', 4],
  ]);
  assert.deepEqual(d.affixes.map((a) => a.lignes).flat(), [
    "99% d'Augmentation des Dégâts Physiques",
    "45% d'Augmentation des Dégâts Physiques",
    '+122 au Score de Précision',
    'Ajoute 1 à 60 Dégâts de Foudre',
    "30% de Réduction du prérequis d'Attributs",
    '+18% au Bonus de Dégâts Critiques',
    '6.44% des Dégâts Physiques Drainent de la Vie',
  ]);
  assert.deepEqual(d.runes, ["34% d'Augmentation des Dégâts Physiques"]);
});

test('Scie de ronces : la même en anglais', () => {
  const d = decrireObjet(o, lireTexteObjet(o, SCIE).objet, 'en');
  assert.equal(d.base, 'Dread Longsword');
  assert.equal(d.prerequis, 'Level 61, 52 Str, 37 Dex');
  assert.ok(d.proprietes.some((p) => p.texte === 'Physical Damage: 162-336'));
  assert.ok(d.affixes.flatMap((a) => a.lignes).includes('Leeches 6.44% of Physical Damage as Life'));
});

test('copie simple (Ctrl+C, sans en-têtes ni plages) : mêmes affixes et mêmes valeurs', () => {
  const simple = SCIE.split(/\r?\n/).filter((l) => !l.startsWith('{')).map(sansPlagesCopiees).join('\n');
  const r = lireTexteObjet(o, simple);
  assert.deepEqual(r.inconnues, []);
  assert.deepEqual(resume(r.objet), MODS_SCIE);
  assert.deepEqual(r.objet.implicites.map((l) => l.id), ['SwordImplicitIntimidateOnKill1']);
});

test('texte de Path of Building (anglais) : aller-retour sans perte', () => {
  const it = lireTexteObjet(o, SCIE).objet;
  const pob = itemToPobText(it);
  assert.match(pob, /^Rarity: RARE\nScie de ronces\nDread Longsword\n/);
  const r = lireTexteObjet(o, pob);
  assert.equal(r.langue, 'en');
  assert.deepEqual(r.inconnues, []);
  assert.deepEqual(resume(r.objet), MODS_SCIE);
  assert.equal(r.objet.niveauObjet, 68);
  assert.equal(r.objet.qualite, 8);
});

test('objet magique : nom fait du préfixe et du suffixe accordés, relu depuis son texte', () => {
  const base = trouverBase(o, 'Dread Longsword');
  const it = creerObjet(o, { baseId: base.id, rarity: 'MAGIC', mods: [{ id: 'LocalIncreasedPhysicalDamagePercent4', valeurs: [100] }, { id: 'LocalCriticalMultiplier4', valeurs: [19] }] });
  assert.equal(it.name, "Épée longue de l'effroi Vicieuse de la Furie");
  const r = lireTexteObjet(o, itemToPobText(it));
  assert.equal(r.objet.baseId, base.id);
  assert.deepEqual(resume(r.objet), [['LocalIncreasedPhysicalDamagePercent4', [100]], ['LocalCriticalMultiplier4', [19]]]);
});

test('textes traduits par le projet : signalés, et l\'objet se relit depuis le client (anglais) ou depuis l\'outil (français)', () => {
  const { objet } = lireTexteObjet(o, SCIE);
  assert.deepEqual(decrireObjet(o, objet, 'fr').maison, ['effets']);
  assert.deepEqual(decrireObjet(o, objet, 'en').maison, []);
  // même copie avec les textes de l'outil au lieu de l'anglais du client
  const outil = SCIE.replace('Dread Longsword', "Épée longue de l'effroi").replace('Intimidate enemies in your Presence on kill', 'Vous Intimidez les ennemis dans votre Présence en tuant');
  assert.notEqual(outil, SCIE);
  const r = lireTexteObjet(o, outil);
  assert.deepEqual(r.inconnues, []);
  assert.equal(r.objet.baseId, objet.baseId);
  assert.deepEqual(r.objet.implicites, objet.implicites);
  assert.deepEqual(resume(r.objet), resume(objet));
  // base masculine : l'affixe s'accorde au nom affiché
  const arc = trouverBase(o, 'Arc de guerre');
  assert.equal(creerObjet(o, { baseId: arc.id, rarity: 'MAGIC', mods: [{ id: 'LocalIncreasedPhysicalDamagePercent4', valeurs: [100] }] }).name, 'Arc de guerre Vicieux');
});

test('unique : deux lignes de même forme (Andvarius), valeurs relues, variante gardée', () => {
  const u = trouverUnique(o, 'Andvarius');
  const it = creerObjet(o, { uniqueId: u.id, implicites: [{ id: 'RingImplicitItemFoundRarityIncrease1', valeurs: [12] }], mods: [{ id: 'UniqueItemFoundRarityIncrease5', valeurs: [61] }] });
  assert.equal(it.rarity, 'UNIQUE');
  const d = decrireObjet(o, it, 'fr');
  assert.deepEqual(d.implicites[0].lignes, ["12% d'Augmentation de la Rareté des Objets cédés"]);
  assert.equal(d.affixes[0].lignes[0], "61% d'Augmentation de la Rareté des Objets cédés");
  const r = lireTexteObjet(o, itemToPobText(it));
  assert.equal(r.objet.uniqueId, u.id);
  assert.deepEqual(r.objet.implicites, [{ id: 'RingImplicitItemFoundRarityIncrease1', valeurs: [12] }]);
  assert.deepEqual(r.objet.mods.find((l) => l.id === 'UniqueItemFoundRarityIncrease5')?.valeurs, [61]);
  // unique à variantes
  const oeuf = trouverUnique(o, "Serpent's Egg");
  assert.equal(creerObjet(o, { uniqueId: oeuf.id, variante: 3 }).variante, 3);
});

test('lignes de texte FR ou EN → modificateurs du jeu (outil equiper_objet)', () => {
  const base = trouverBase(o, 'Dread Longsword');
  const fr = modsDepuisLignes(o, base, ["99% d'Augmentation des Dégâts Physiques", '+18% au Bonus de Dégâts Critiques', 'Une ligne inventée']);
  assert.deepEqual(fr.mods.map((l) => [l.id, l.valeurs]), [['LocalIncreasedPhysicalDamagePercent4', [99]], ['LocalCriticalMultiplier4', [18]]]);
  assert.deepEqual(fr.inconnues, ['Une ligne inventée']);
  const en = modsDepuisLignes(o, base, ['Leeches 6.44% of Physical Damage as Life']);
  assert.deepEqual(en.mods.map((l) => [l.id, l.valeurs]), [['LifeLeechLocal2', [644]]]);
  const mod = o.mods.get('LocalAddedLightningDamageTwoHand4');
  assert.deepEqual(lignesMod(o, mod, [3, 55], 'fr'), ['Ajoute 3 à 55 Dégâts de Foudre']);
});

test('éditeur : affixes ajoutables selon la rareté et les familles déjà prises', () => {
  const base = trouverBase(o, 'Dread Longsword');
  const vide = creerObjet(o, { baseId: base.id, rarity: 'MAGIC', mods: [] });
  const pre = affixesAjoutables(o, vide, { genre: 'prefixe', niveau: 68 });
  assert.ok(pre.length > 10 && pre.every((m) => m.genre === 'prefixe' && m.niveau <= 68));
  const un = creerObjet(o, { baseId: base.id, rarity: 'MAGIC', mods: ['LocalIncreasedPhysicalDamagePercent4'] });
  assert.equal(affixesAjoutables(o, un, { genre: 'prefixe' }).length, 0); // 1 préfixe au plus en Magique
  assert.deepEqual(placesAffixes(o, un), { prefixes: 1, suffixes: 0, maxPrefixes: 1, maxSuffixes: 1 });
  const rare = creerObjet(o, { baseId: base.id, rarity: 'RARE', mods: ['LocalIncreasedPhysicalDamagePercent4'] });
  assert.ok(!affixesAjoutables(o, rare, { genre: 'prefixe' }).some((m) => m.familles?.some((f) => o.mods.get('LocalIncreasedPhysicalDamagePercent4').familles.includes(f))));
  // runes : catégorie de l'arme
  assert.ok(augmentationsPossibles(o, base).some((a) => a.nom.en === 'Iron Rune'));
});

test('emplacements des bases : armes à une main partout, deux mains en main principale, Charmes 1 à 6', () => {
  assert.deepEqual(emplacementsBase(o, trouverBase(o, 'Dread Longsword')), ['Weapon 1', 'Weapon 1 Swap', 'Weapon 1 Set 3', 'Squire Weapon 1']);
  assert.equal(emplacementsBase(o, o.basesListe.find((b) => b.classe === 'One Hand Sword' && !b.cachee)).length, 8);
  assert.equal(emplacementsBase(o, o.basesListe.find((b) => b.classe === 'UtilityFlask')).length, 6);
  assert.deepEqual(emplacementsBase(o, o.basesListe.find((b) => b.classe === 'Ring')), ['Ring 1', 'Ring 2', 'Ring 3']);
  for (const b of o.basesListe) for (const s of emplacementsBase(o, b)) assert.ok(SLOT_IDS.includes(s), `${b.id} → ${s}`);
});

test('emplacements débloqués : Bague 3, Charmes en plus (6 au plus), Ensemble d\'armes III, Pièces de Prospéro', () => {
  const stats = { 1: ['+1 Ring Slot'], 2: ['+2 Charm Slots'], 3: ['+4 Charm Slots'], 4: ["You can equip up to 2 Prospero's Coins"], 5: ['Has (1-2) Charm Slot'] };
  const graph = (sets) => ({ node: (id) => ({ id }), nodeStats: (n) => stats[n.id] || [], weaponSetCount: () => sets });
  const build = (nodes, items = {}) => ({ tree: { nodes }, items });
  const armes = { geant: false, focusBaton: false, sceptreTalisman: false, baguetteArc: false, flacons: false, copiesLignage: 1 };
  const rien = unlockedSlots(build([]), graph(2));
  assert.deepEqual(rien, { bague3: false, ensemble3: false, pieces: false, charmes: 3, ecuyer: false, tatouages: false, poings: false, ...armes });
  const tout = unlockedSlots(build([1, 2, 3, 4]), graph(3));
  assert.deepEqual(tout, { bague3: true, ensemble3: true, pieces: true, charmes: 6, ecuyer: false, tatouages: false, poings: false, ...armes });
  const b = build([2]);
  const u = unlockedSlots(b, graph(2));
  assert.equal(u.charmes, 5);
  assert.ok(slotShown('Charm 5', b, u) && !slotShown('Charm 6', b, u));
  assert.ok(!slotShown('Ring 3', b, u) && !slotShown('Weapon 1 Set 3', b, u));
  assert.ok(!slotShown('Arm 1', b, u) && slotShown('Arm 1', b, u, { special: true }));
  assert.equal(unlockedSlots(build([5]), graph(2)).charmes, 5); // plage d'un unique sans valeur : le haut
  // un emplacement occupé reste visible (objet gardé si le passif est retiré)
  assert.ok(slotShown('Ring 3', build([], { 'Ring 3': { name: 'x' } }), u));
});

test('équiper : objet construit, texte copié, unique, base + lignes ; refus si l\'emplacement ne convient pas', () => {
  const data = { objets: o };
  const w = [];
  const scie = makeItem(data, { text: SCIE }, { slot: 'Weapon 1 Swap', warnings: w });
  assert.equal(scie.nom, 'Scie de ronces');
  assert.deepEqual(w, []);
  assert.throws(() => makeItem(data, { text: SCIE }, { slot: 'Helmet' }), /ne va pas dans l'emplacement « Casque »/);
  assert.throws(() => makeItem(data, { text: SCIE }, { slot: 'Weapon 2' }), /ne va pas/);
  const copie = makeItem(data, { item: { ...scie } }, { slot: 'Weapon 1' });
  assert.deepEqual(resume(copie), MODS_SCIE);
  assert.equal(makeItem(data, { unique: 'Andvarius' }, { slot: 'Ring 3' }).uniqueId, 'Andvarius');
  const w2 = [];
  const rare = makeItem(data, { base: 'Dread Longsword', rarity: 'rare', name: 'Essai', mods: ['+18% au Bonus de Dégâts Critiques', 'LifeLeechLocal2', 'Ligne inconnue'] }, { slot: 'Weapon 1', warnings: w2 });
  assert.deepEqual(rare.mods.map((l) => l.id), ['LifeLeechLocal2', 'LocalCriticalMultiplier4']);
  assert.equal(rare.nom, 'Essai');
  assert.match(w2.join(), /Ligne inconnue/);
  // noms français des emplacements
  assert.equal(resolveSlot('Bague 3'), 'Ring 3');
  assert.equal(resolveSlot('charme 6'), 'Charm 6');
  assert.equal(resolveSlot("Arme principale (Ensemble d'armes II)"), 'Weapon 1 Swap');
  assert.equal(resolveSlot("arme principale ensemble 3"), 'Weapon 1 Set 3');
});

test('vue de la bibliothèque : 1 618 bases et 499 uniques au format des listes', () => {
  const v = vueObjets(o);
  assert.equal(v.bases.length, 1618);
  assert.equal(v.uniques.length, 499);
  const tiare = v.bases.find((b) => b.nameEn === 'Kamasan Tiara');
  assert.equal(tiare.name, 'Tiare kamasienne');
  assert.equal(tiare.classFr, 'Casque');
  assert.deepEqual(tiare.slots, ['Helmet', 'Squire Helmet']);
  const andv = v.uniques.find((u) => u.nameEn === 'Andvarius');
  assert.equal(andv.itemClass, 'Ring');
  assert.ok(andv.explicits.length >= 3);
});
