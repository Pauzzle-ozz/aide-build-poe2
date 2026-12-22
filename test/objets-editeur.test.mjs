// Éditeur d'objets (src/core/items-editeur.mjs) : limites d'affixes, Paliers permis par le niveau de l'objet, changement
// de rareté et de base, et ce qu'on propose dans une case vide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { createBuild } from '../src/core/build-model.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { affixesAjoutables, combinaisonsRunes, creerObjet, decrireObjet, effetAugmentation, effetRune, limitesAffixes, nbVariantes, paliersBase, placesAffixes, qualiteMaxObjet, reglesChasses, variantesDe } from '../src/core/items-model.mjs';
import { lireTexteObjet } from '../src/core/items-copie.mjs';
import { itemToPobText } from '../src/core/items-text.mjs';
import { lignesObjet } from '../src/core/calc/objets.mjs';
import { aChercher, affixesEnTrop, ajouterAffixe, armesDesAptitudes, basesConseillees, changerBase, changerChasses, changerCorrompu, changerPalier, changerRarete, chassesMaxObjet, chassesObjet, choixAffixes, choixAugmentations, corruptionsPossibles, lignesReglables, poserCorruption, poserRune, reglerLigne, deuxMains, famillesAffixes, niveauManquant, nouvelObjet, prerequisManquants, raretesDeBase, resistancesManquantes, specDe } from '../src/core/items-editeur.mjs';

const data = loadData();
const o = data.objets;
// par nom anglais : les noms français peuvent être affinés
const base = (en) => o.basesListe.find((b) => b.nom.en === en && !b.cachee);
const TIARE = base('Kamasan Tiara');
const mod = (id) => o.mods.get(id);
const remplir = (spec, genre, n) => {
  for (let i = 0; i < n; i++) spec = ajouterAffixe(spec, affixesAjoutables(o, spec, { genre })[0]);
  return spec;
};

test('nouvel objet : rare au niveau du personnage, implicites de la base ; un Flacon est magique', () => {
  const s = nouvelObjet(TIARE, { niveau: 82 });
  assert.equal(s.rarity, 'RARE');
  assert.equal(s.niveauObjet, 82);
  assert.equal(nouvelObjet(TIARE, { niveau: 10 }).niveauObjet, 75, 'jamais sous le niveau de la base');
  const flacon = o.basesListe.find((b) => b.classe === 'LifeFlask' && !b.cachee);
  assert.deepEqual(raretesDeBase(flacon), ['NORMAL', 'MAGIC']);
  assert.equal(nouvelObjet(flacon).rarity, 'MAGIC');
  assert.ok(creerObjet(o, s).name);
});

test('préfixes et suffixes permis : rareté, puis bases qui les changent', () => {
  assert.deepEqual(limitesAffixes(o, nouvelObjet(TIARE)), { prefixes: 3, suffixes: 3 });
  const crepuscule = nouvelObjet(base('Dusk Ring'));
  assert.deepEqual(limitesAffixes(o, crepuscule), { prefixes: 4, suffixes: 2 });
  assert.deepEqual(limitesAffixes(o, { ...crepuscule, rarity: 'MAGIC' }), { prefixes: 2, suffixes: 0 });
  assert.deepEqual(limitesAffixes(o, { ...crepuscule, rarity: 'NORMAL' }), { prefixes: 0, suffixes: 0 });
  assert.deepEqual(limitesAffixes(o, nouvelObjet(base('Tenebrous Ring'))), { prefixes: 1, suffixes: 5 });
  // la place en plus sert vraiment
  const plein = remplir(crepuscule, 'prefixe', 4);
  assert.equal(placesAffixes(o, plein).prefixes, 4);
  assert.equal(affixesAjoutables(o, plein, { genre: 'prefixe' }).length, 0);
});

test('qualité maximale : 20 %, plus celle de la base', () => {
  assert.equal(qualiteMaxObjet(o, nouvelObjet(TIARE)), 20);
  const arc = o.basesListe.find((b) => b.classe === 'Bow' && !b.cachee && (b.implicites || []).some((i) => mod(i)?.stats?.some(([id]) => id === 'local_maximum_quality_+')));
  assert.equal(qualiteMaxObjet(o, nouvelObjet(arc)), 40);
  assert.equal(qualiteMaxObjet(o, nouvelObjet(base('Ruby Ring'))), 0);
});

test('affixes proposés : un par famille, au plus haut Palier permis par le niveau de l’objet', () => {
  const vie = (niveauObjet) => choixAffixes(o, { ...nouvelObjet(TIARE), niveauObjet }, 'prefixe').flatMap((t) => t.affixes).find((a) => a.mod.groupe === 'IncreasedLife');
  assert.equal(vie(100).palier, 1);
  const bas = vie(30);
  assert.ok(bas.palier > 1 && bas.mod.niveau <= 30);
  assert.equal(bas.nombre, vie(100).nombre, 'le nombre de Paliers ne dépend pas du niveau');
  const themes = choixAffixes(o, nouvelObjet(TIARE, { niveau: 90 }), 'suffixe', { utiles: ['ColdResistance', 'FireResistance'] });
  assert.equal(themes[0].theme, 'utiles');
  assert.deepEqual(themes[0].affixes.map((a) => a.mod.groupe), ['ColdResistance', 'FireResistance'], 'dans l’ordre demandé');
  const groupes = themes.flatMap((t) => t.affixes.map((a) => a.mod.groupe));
  assert.equal(new Set(groupes).size, groupes.length, 'chaque famille une seule fois');
  // une famille déjà sur l'objet n'est plus proposée
  const avec = ajouterAffixe(nouvelObjet(TIARE, { niveau: 90 }), themes[0].affixes[0].mod);
  assert.ok(!choixAffixes(o, avec, 'suffixe').some((t) => t.affixes.some((a) => a.mod.groupe === 'ColdResistance')));
});

test('familles : du Palier 1 au dernier, comme les Paliers du jeu', () => {
  const pal = paliersBase(o, TIARE);
  for (const [cle, mods] of famillesAffixes(o, TIARE)) mods.forEach((m, i) => assert.equal(pal.get(m.id).palier, i + 1, cle));
});

test('changer de Palier garde la place dans la plage', () => {
  const [un, deux] = famillesAffixes(o, TIARE).get('prefixe|IncreasedLife');
  const [[, min1, max1]] = un.stats;
  const [[, min2, max2]] = deux.stats;
  assert.deepEqual(changerPalier(o, { id: un.id, valeurs: [max1] }, deux), { id: deux.id, valeurs: [max2] });
  assert.deepEqual(changerPalier(o, { id: un.id, valeurs: [min1], fracture: true }, deux), { id: deux.id, valeurs: [min2], fracture: true });
  assert.deepEqual(changerPalier(o, { id: un.id }, deux).valeurs, [max2], 'sans valeur choisie : le haut de la plage');
});

test('niveau de l’objet trop bas pour ses affixes', () => {
  const s = ajouterAffixe(nouvelObjet(TIARE, { niveau: 82 }), famillesAffixes(o, TIARE).get('prefixe|IncreasedLife')[0]);
  assert.equal(niveauManquant(o, s), null);
  const requis = mod(s.mods[0].id).niveau;
  assert.equal(niveauManquant(o, { ...s, niveauObjet: requis }), null);
  assert.equal(niveauManquant(o, { ...s, niveauObjet: requis - 1 }), requis);
  assert.equal(niveauManquant(o, { ...s, niveauObjet: undefined }), null, 'niveau inconnu : rien à dire');
});

test('changer de rareté : les affixes en trop s’en vont, et le nom avec', () => {
  const s = { ...remplir(remplir(nouvelObjet(TIARE, { niveau: 82 }), 'prefixe', 2), 'suffixe', 2), nom: 'Couronne du soir' };
  const m = changerRarete(o, s, 'MAGIC');
  assert.deepEqual(m.mods.map((l) => l.id), [s.mods[0].id, s.mods[2].id]);
  assert.equal(m.nom, undefined);
  assert.equal(changerRarete(o, s, 'NORMAL').mods.length, 0);
  assert.equal(s.mods.length, 4, 'la description de départ n’est pas modifiée');
  assert.deepEqual(affixesEnTrop(o, { ...s, rarity: 'MAGIC' }), { prefixes: 1, suffixes: 1 });
});

test('changer de base : les affixes communs restent, les autres sont annoncés', () => {
  const es = famillesAffixes(o, TIARE).get('prefixe|LocalEnergyShieldPercent')[0];
  const vie = famillesAffixes(o, TIARE).get('prefixe|IncreasedLife')[2];
  let s = { ...ajouterAffixe(ajouterAffixe(nouvelObjet(TIARE, { niveau: 82 }), es), vie), qualite: 20 };
  const { spec, retires } = changerBase(o, s, base('Imperial Greathelm') || o.basesListe.find((b) => b.classe === 'Helmet' && !b.cachee && b.defenses?.armure && !b.defenses.bouclierEnergie && b.niveau >= 75));
  assert.deepEqual(retires, [es.id]);
  assert.deepEqual(spec.mods, [{ id: vie.id, valeurs: s.mods[1].valeurs }]);
  assert.equal(spec.qualite, 20);
  assert.ok(creerObjet(o, spec).name);
  // une bague n'a pas de qualité, et ses propres implicites
  const bague = changerBase(o, { ...s, mods: [] }, base('Ruby Ring')).spec;
  assert.equal(bague.qualite, undefined);
  assert.deepEqual(bague.implicites.map((l) => l.id), base('Ruby Ring').implicites);
});

test('objet équipé → description → objet : rien ne se perd', () => {
  const s = { ...remplir(remplir(nouvelObjet(TIARE, { niveau: 82 }), 'prefixe', 3), 'suffixe', 3), nom: 'Essai', qualite: 12 };
  const item = creerObjet(o, s);
  assert.deepEqual(creerObjet(o, specDe(item)), item);
});

test('prérequis : niveau et attributs qui manquent au personnage', () => {
  const d = decrireObjet(o, creerObjet(o, nouvelObjet(TIARE)), 'fr');
  assert.deepEqual(d.attributsRequis, { int: TIARE.attributs.int });
  assert.deepEqual(prerequisManquants(d, { niveau: 80, stats: { Str: 0, Dex: 0, Int: 200 } }), []);
  assert.deepEqual(prerequisManquants(d, { niveau: 60, stats: { Str: 0, Dex: 0, Int: 50 } }), [
    { genre: 'niveau', requis: 75, actuel: 60 },
    { genre: 'int', requis: TIARE.attributs.int, actuel: 50 },
  ]);
  assert.deepEqual(prerequisManquants(d, { niveau: 80 }), [], 'sans calcul, les attributs ne sont pas jugés');
});

const STATS = { Str: 20, Dex: 150, Int: 150, FireResist: -55, FireResistMax: 75, ColdResist: 40, ColdResistMax: 75, LightningResist: 75, LightningResistMax: 75, ChaosResist: 0, ChaosResistMax: 75 };

test('à chercher : Vie, Vitesse de Déplacement sur des bottes, Résistances qui manquent', () => {
  assert.deepEqual(resistancesManquantes(STATS), { FireResistance: 130, ColdResistance: 35, ChaosResistance: 75 });
  assert.deepEqual(aChercher(o, TIARE, { niveau: 90, stats: STATS }).map((x) => x.groupe), ['IncreasedLife', 'FireResistance', 'ColdResistance', 'ChaosResistance']);
  const bottes = o.basesListe.find((b) => b.classe === 'Boots' && !b.cachee);
  assert.ok(aChercher(o, bottes, { niveau: 90, stats: STATS }).some((x) => x.groupe === 'MovementVelocity'));
  assert.ok(!aChercher(o, TIARE, { stats: { ...STATS, ChaosInoculation: true } }).some((x) => x.groupe === 'IncreasedLife'));
  assert.ok(aChercher(o, TIARE, { niveau: 20 }).every((x) => x.mod.niveau <= 20));
});

test('bases conseillées : portables, une par sorte de défense, bijoux qui comblent un manque', () => {
  const casques = basesConseillees(o, 'Helmet', { niveau: 90, stats: STATS, defenses: ['Evasion', 'Energy Shield'] });
  assert.equal(casques.length, 3);
  for (const b of casques) {
    assert.ok(!b.defenses.armure && !b.runeforgee && b.niveauRequis >= 75, b.nom.fr);
    assert.ok(Object.entries(b.attributs).every(([k, v]) => v <= { for: 20, dex: 150, int: 150 }[k]), b.nom.fr);
  }
  for (const niveau of [1, 30]) for (const b of basesConseillees(o, 'Helmet', { niveau })) assert.ok(b.niveauRequis <= niveau && !/Golden/.test(b.nom.en), b.nom.fr);
  const [premiere] = basesConseillees(o, 'Ring 1', { niveau: 60, stats: STATS });
  assert.deepEqual(mod(premiere.implicites[0]).stats[0][0], 'fire_and_cold_damage_resistance_%');
  assert.ok(basesConseillees(o, 'Flask 1', { niveau: 60 }).length === 3);
  assert.ok(basesConseillees(o, 'Weapon 1', { niveau: 60, classes: ['Warstaff'] }).every((b) => b.classe === 'Warstaff'));
});

test('type d’arme : celui que les aptitudes demandent ; arme à deux mains et main secondaire', () => {
  const b = createBuild({ class: 'Monk', level: 60 });
  assert.equal(armesDesAptitudes(o, b, data.gemsById, 'Weapon 1'), null);
  const gemme = (classes) => data.gems.find((g) => g.kind === 'skill' && g.obtention === 'taillable' && String(g.weaponClasses) === classes);
  applyOp(data, b, { op: 'addSkill', gems: [gemme('Warstaff').id] });
  assert.deepEqual(armesDesAptitudes(o, b, data.gemsById, 'Weapon 1'), ['Warstaff']);
  assert.equal(armesDesAptitudes(o, b, data.gemsById, 'Weapon 2'), null);
  const spec = nouvelObjet(basesConseillees(o, 'Weapon 1', { niveau: 60, classes: ['Warstaff'] })[0], { niveau: 60 });
  applyOp(data, b, { op: 'equip', slot: 'Weapon 1', item: spec });
  assert.equal(deuxMains(o, b, 'Weapon 2')?.baseId, spec.baseId);
  assert.equal(deuxMains(o, b, 'Weapon 2 Swap'), null);
  applyOp(data, b, { op: 'equip', slot: 'Weapon 1', item: nouvelObjet(o.basesListe.find((x) => x.classe === 'Bow' && !x.cachee)) });
  assert.equal(deuxMains(o, b, 'Weapon 2'), null, 'un arc laisse sa place au Carquois');
});

// --- S16 : corruption, runes, valeurs d'un unique

const rune = (en) => o.augmentationsListe.find((a) => a.nom.en === en);

test('corruption : un seul effet, possible sur la base ; décocher « Corrompu » le retire', () => {
  const possibles = corruptionsPossibles(o, TIARE);
  assert.ok(possibles.length > 3 && possibles.every((m) => m.genre === 'corruption'));
  assert.deepEqual(choixAffixes(o, nouvelObjet(TIARE), 'corruption').flatMap((t) => t.affixes.map((a) => a.mod.id)).sort(), possibles.map((m) => m.id).sort());
  let s = remplir(nouvelObjet(TIARE, { niveau: 80 }), 'prefixe', 3);
  s = poserCorruption(o, poserCorruption(o, s, possibles[0]), possibles[1]);
  assert.equal(s.corrompu, true);
  assert.equal(s.mods.length, 4);
  assert.equal(s.mods.at(-1).id, possibles[1].id);
  assert.equal(placesAffixes(o, s).prefixes, 3, 'il ne prend pas la place d\'un affixe');
  const sans = changerCorrompu(o, s, false);
  assert.equal(sans.corrompu, undefined);
  assert.equal(sans.mods.length, 3);
  // une base où cet effet n'existe pas : il est retiré
  const bottes = base('Rough Greaves');
  const esprit = possibles.find((m) => m.id === 'CorruptionIncreasedSpirit1');
  assert.deepEqual(changerBase(o, poserCorruption(o, nouvelObjet(TIARE), esprit), bottes).retires, [esprit.id]);
});

test('corruption d\'un unique : affichée, comptée par le calcul, et relue dans un texte copié', () => {
  const u = o.uniquesListe.find((x) => o.bases.get(x.base)?.classe === 'Helmet' && !x.variantes);
  const esprit = mod('CorruptionIncreasedSpirit1');
  const objet = creerObjet(o, poserCorruption(o, { rarity: 'UNIQUE', uniqueId: u.id, baseId: u.base, mods: [], implicites: [] }, esprit));
  const d = decrireObjet(o, objet, 'en');
  assert.ok(d.affixes.some((a) => a.mod === esprit.id && a.lignes[0] === '+30 to Spirit'));
  assert.ok(lignesObjet(o, objet).some((g) => g.lignes.includes('+30 to Spirit')));
  const texte = ['Item Class: Helmets', 'Rarity: Unique', u.nom.en, o.bases.get(u.base).nom.en, '--------', 'Item Level: 80', '--------', '+25 to Spirit', '--------', 'Corrupted'].join('\n');
  const lu = lireTexteObjet(o, texte);
  assert.deepEqual(lu.objet.mods, [{ id: esprit.id, valeurs: [25] }]);
  assert.deepEqual(lu.inconnues, []);
});

test('runes : la plus forte que le personnage peut porter, sans dépasser les limites', () => {
  const s = changerChasses(nouvelObjet(TIARE), 2);
  const noms = (options, spec = s) => choixAugmentations(o, spec, options).flatMap((g) => g.liste.map((x) => x.aug.nom.en));
  assert.ok(noms({ niveau: 20 }).includes('Desert Rune'));
  assert.ok(!noms({ niveau: 20 }).includes('Lesser Desert Rune'), 'une plus faible de la même rune est cachée');
  assert.ok(!noms({ niveau: 20 }).includes('Greater Desert Rune'), 'trop haut niveau');
  assert.ok(noms({ niveau: 20, toutes: true }).includes('Lesser Desert Rune'));
  // ce qui manque au personnage vient d'abord
  const utiles = choixAugmentations(o, s, { niveau: 90, stats: { FireResist: 10, ColdResist: 75, LightningResist: 75, ChaosResist: 75 } })[0];
  assert.equal(utiles.type, null);
  assert.ok(utiles.liste.some((x) => x.aug.nom.en.includes('Desert Rune')) && !utiles.liste.some((x) => x.aug.nom.en.includes('Glacial Rune')));
  // « Limité à : 1 »
  const limitee = o.augmentationsListe.find((a) => a.limite?.nombre === 1 && !a.limite.nom && effetAugmentation(o, a, TIARE));
  const avec = poserRune(s, 0, limitee.id);
  assert.ok(!noms({ place: 1, toutes: true }, avec).includes(limitee.nom.en));
  assert.ok(noms({ place: 0, toutes: true }, avec).includes(limitee.nom.en), 'on peut la remettre dans sa propre Châsse');
});

test('runes : poser, remplacer, retirer ; réduire les Châsses enlève celles qui débordent', () => {
  const feu = rune('Desert Rune').id;
  const froid = rune('Glacial Rune').id;
  let s = poserRune({ ...nouvelObjet(TIARE), statsRunes: { 'base_fire_damage_resistance_%': 14 } }, 2, feu);
  assert.deepEqual([s.runes, s.chasses, s.statsRunes], [[feu], 1, undefined]);
  s = poserRune(s, 1, froid);
  assert.deepEqual(poserRune(s, 0, froid).runes, [froid, froid]);
  assert.deepEqual(poserRune(s, 0, null).runes, [froid]);
  assert.deepEqual(changerChasses(s, 1).runes, [feu]);
  assert.equal(chassesMaxObjet(o, s), TIARE.chassesMax);
  const splendeur = o.uniquesListe.find((u) => u.nom.en === "Atziri's Splendour");
  const unique = { uniqueId: splendeur.id, baseId: splendeur.base, rarity: 'UNIQUE', mods: [] };
  assert.deepEqual([chassesMaxObjet(o, unique), chassesObjet(o, unique)], [6, 6], 'ses six Châsses sont toujours là');
  const tabula = o.uniques.get('Tabula_Rasa');
  assert.equal(chassesMaxObjet(o, { rarity: 'UNIQUE', baseId: tabula.base, uniqueId: tabula.id }), 0, 'ses Châsses reçoivent des joyaux, pas des Augmentations');
  assert.equal(chassesObjet(o, changerChasses(unique, 2)), 2);
  const enchassee = poserRune(unique, 0, choixAugmentations(o, unique, { niveau: 90 })[0].liste[0].aug.id);
  assert.equal(chassesObjet(o, enchassee), 6, 'enchâsser une rune ne retire pas les autres Châsses');
  assert.equal(decrireObjet(o, creerObjet(o, enchassee)).chasses, 6);
});

const unique = (en, plus = {}) => {
  const u = o.uniquesListe.find((x) => x.nom.en === en);
  return { uniqueId: u.id, baseId: u.base, rarity: 'UNIQUE', implicites: [], mods: [], ...plus };
};
const carte = (spec, lang = 'en') => decrireObjet(o, creerObjet(o, spec), lang);

test('Châsses : règles écrites sur l\'objet (types acceptés, effet augmenté, « comme un casque »)', () => {
  // Splendeur d'Atziri : Noyaux d'âme seulement, qui comptent aussi comme sur un casque ; aucun prérequis d'attribut
  const s = unique("Atziri's Splendour", { variante: [1, 6] });
  assert.deepEqual([...new Set(choixAugmentations(o, s, { niveau: 90 }).flatMap((g) => g.liste.map((x) => x.aug.type)))], ['SoulCore']);
  assert.deepEqual(carte(s).attributsRequis, {});
  const r = reglesChasses(o, s);
  assert.deepEqual([r.classe, r.aussi, r.seulement], ['Body Armour', ['Helmet'], 'SoulCore']);
  const double = o.augmentationsListe.find((a) => a.type === 'SoulCore' && effetAugmentation(o, a, { classe: 'Helmet' }) && effetAugmentation(o, a, { classe: 'Body Armour' }) && effetAugmentation(o, a, { classe: 'Helmet' }) !== effetAugmentation(o, a, { classe: 'Body Armour' }));
  if (double) assert.ok(effetRune(o, double, r).stats.length >= effetAugmentation(o, double, { classe: 'Body Armour' }).stats.length);
  // essence « 60 % d'Augmentation de l'effet des objets enchâssés » : 14 % de Résistance devient 22 %
  const augmentee = { ...nouvelObjet(TIARE), mods: [{ id: 'EssenceLocalRuneAndSoulCoreEffect1' }], runes: [rune('Desert Rune').id] };
  assert.deepEqual(carte(augmentee).runes, ['+22% to Fire Resistance']);
  assert.match(lignesObjet(o, creerObjet(o, augmentee)).find((g) => g.origine === 'rune').lignes[0], /\+22% to Fire/);
  // Path of Building applique lui-même l'Augmentation : on lui donne l'effet de départ
  assert.match(itemToPobText(creerObjet(o, augmentee)), /\{rune\}\+14% to Fire/);
  // Appel du Chercheur de runes : des runes seulement, à effet doublé
  assert.deepEqual([reglesChasses(o, unique("Runeseeker's Call")).seulement, reglesChasses(o, unique("Runeseeker's Call")).effet.Rune], ['Rune', 100]);
  // Amulette coronale : une Châsse, runes de casque, sans celles interdites aux bijoux
  const amulette = nouvelObjet(o.basesListe.find((b) => b.nom.en === 'Corona Amulet'));
  assert.equal(chassesMaxObjet(o, amulette), 1);
  const pour = choixAugmentations(o, amulette, { niveau: 90 }).flatMap((g) => g.liste);
  assert.ok(pour.length > 5 && pour.every((x) => !x.aug.interdite?.bijou));
  assert.equal(chassesMaxObjet(o, nouvelObjet(o.basesListe.find((b) => b.nom.en === 'Gold Amulet'))), 0);
});

test('uniques à plusieurs versions à la fois : trois au choix sur Morior Invictus, plus sa ligne fixe', () => {
  const u = o.uniques.get(unique('Morior Invictus').uniqueId);
  assert.equal(nbVariantes(u), 3);
  assert.deepEqual(variantesDe(u, [2, 7]).slice(0, 2), [2, 7]);
  assert.equal(variantesDe(u, [2, 7]).length, 4);
  assert.equal(new Set(variantesDe(u, [5, 5, 99])).size, 4, 'jamais deux fois la même');
  const lignes = carte(unique('Morior Invictus', { variante: [1, 2, 7] })).affixes.flatMap((a) => a.lignes).join('\n');
  for (const attendu of [/Spirit per Socket/, /maximum Life per Socket/, /Chaos Resistance per Socket/, /increased Armour, Evasion and Energy Shield$/m]) assert.match(lignes, attendu);
  assert.doesNotMatch(lignes, /maximum Mana per Socket/);
  assert.equal(nbVariantes(o.uniques.get(unique('Mageblood').uniqueId)), 4);
});

test('unique copié en jeu : ses versions se retrouvent d\'après ses lignes', () => {
  const r = lireTexteObjet(o, ['Item Class: Body Armours', 'Rarity: Unique', 'Morior Invictus', o.bases.get(unique('Morior Invictus').baseId).nom.en, '--------', 'Sockets: S S S S', '--------', 'Item Level: 80', '--------', '350% increased Armour, Evasion and Energy Shield', '+55 to maximum Mana per Socket filled', '+9% to all Elemental Resistances per Socket filled', '+80 to Stun Threshold per Socket filled'].join('\n'));
  assert.deepEqual([[...r.objet.variante].sort(), r.inconnues], [[3, 5, 8], []]);
  assert.equal(r.objet.chasses, 4);
});

test('runes retrouvées d\'après leur effet total : certaines, ou plusieurs possibilités', () => {
  const total = (...noms) => {
    const t = {};
    for (const n of noms) for (const [id, v] of effetAugmentation(o, rune(n), TIARE).stats) t[id] = (t[id] || 0) + v;
    return t;
  };
  assert.deepEqual(combinaisonsRunes(o, TIARE, total('Lesser Desert Rune'), 1), [[rune('Lesser Desert Rune').id]]);
  const plusieurs = combinaisonsRunes(o, TIARE, total('Desert Rune', 'Greater Desert Rune'), 2);
  assert.ok(plusieurs.length > 1, '14 + 18 = 10 + 22');
  for (const c of plusieurs) {
    const t = {};
    for (const id of c) for (const [k, v] of effetAugmentation(o, o.augmentations.get(id), TIARE).stats) t[k] = (t[k] || 0) + v;
    assert.deepEqual(t, { 'base_fire_damage_resistance_%': 32 });
  }
  assert.deepEqual(combinaisonsRunes(o, TIARE, { 'base_fire_damage_resistance_%': 11 }, 2), [], 'aucune rune ne donne 11');
});

test("valeurs d'un unique : seules les lignes variables de sa version, réglées sans toucher aux autres", () => {
  const u = o.uniques.get('Hinekoras_Will');
  const s = { rarity: 'UNIQUE', uniqueId: u.id, baseId: u.base, implicites: [], mods: [] };
  const l = lignesReglables(o, s);
  assert.ok(l.length >= 3 && l.every((x) => x.valeurs === null && x.stats.some(([, a, b]) => a !== b)));
  const vie = l.find((x) => x.id === 'UniqueDamageTakenGainedAsLife3');
  const regle = reglerLigne(s, vie, [23]);
  assert.match(decrireObjet(o, creerObjet(o, regle), 'en').affixes.flatMap((a) => a.lignes).join('\n'), /^23% of Damage taken Recouped as Life$/m);
  assert.deepEqual(lignesReglables(o, regle).find((x) => x.id === vie.id).valeurs, [23]);
  assert.deepEqual(reglerLigne(regle, vie, null).mods, []);
  // Œuf du Serpent : une version ne montre pas les lignes des autres
  const oeuf = { rarity: 'UNIQUE', uniqueId: 'Serpents_Egg', baseId: o.uniques.get('Serpents_Egg').base, mods: [], implicites: [] };
  const ids = (variante) => lignesReglables(o, { ...oeuf, variante }).map((x) => x.id);
  assert.ok(ids(3).includes('UniqueHatchedSerpentsEggGlobalFireGemLevel1') && !ids(4).includes('UniqueHatchedSerpentsEggGlobalFireGemLevel1'));
});
