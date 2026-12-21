// Règles des objets (src/core/items-logic.mjs), lecteur des modèles .it et des sources d'uniques de PoB, sur de
// petits exemples : pas besoin du jeu ni des données générées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  poidsMod, affixesPossibles, paliers, niveauRequis, nomAccorde, nomMagique, decrireStatsObjet, statsDuMod, trouveurTextes,
} from '../src/core/items-logic.mjs';
import { lireIt, creerLecteurIt } from '../scripts/data/jeu/it.mjs';
import { lireBlocs, lireLigne, idUnique } from '../scripts/data/uniques.mjs';

const mod = (id, extra) => ({ id, domaine: 1, genre: 'prefixe', niveau: 1, groupe: 'G', familles: [id], stats: [], poids: [['default', 1]], ...extra });

test('poids : la première étiquette portée par la base décide (même un 0), puis le poids de génération', () => {
  const m = mod('a', { poids: [['ring', 0], ['default', 1]] });
  assert.equal(poidsMod(m, ['default', 'ring']), 0, 'ring arrive avant default : 0');
  assert.equal(poidsMod(m, ['default', 'amulet']), 1);
  assert.equal(poidsMod(mod('b', { poids: [['helmet', 1]] }), ['default']), 0, 'aucune étiquette : 0');
  const g = mod('c', { poids: [['default', 1]], poidsGeneration: [['ring', 50], ['default', 200]] });
  assert.equal(poidsMod(g, new Set(['default', 'ring'])), 0.5, 'premier poids de génération qui correspond');
});

test('affixes possibles : domaine, genre, niveau de l\'objet, familles déjà prises', () => {
  const base = { domaine: 1, etiquettes: ['default', 'helmet'] };
  const mods = [
    mod('vie1', { familles: ['Vie'], niveau: 1 }),
    mod('vie2', { familles: ['Vie'], niveau: 40 }),
    mod('res', { genre: 'suffixe', familles: ['Res'] }),
    mod('flacon', { domaine: 2 }),
    mod('anneau', { poids: [['ring', 1]] }),
    mod('corr', { genre: 'corruption' }),
  ];
  const ids = (o) => affixesPossibles(base, mods, o).map((m) => m.id);
  assert.deepEqual(ids(), ['vie1', 'vie2', 'res']);
  assert.deepEqual(ids({ niveau: 20 }), ['vie1', 'res']);
  assert.deepEqual(ids({ familles: ['Vie'] }), ['res']);
  assert.deepEqual(ids({ genres: ['corruption'] }), ['corr']);
  assert.deepEqual(ids({ etiquettes: ['ring'] }), ['vie1', 'vie2', 'res', 'anneau']);
});

test('paliers : 1 = plus haut niveau, par groupe et par genre', () => {
  const p = paliers([
    mod('v1', { groupe: 'Vie', niveau: 1 }),
    mod('v3', { groupe: 'Vie', niveau: 60 }),
    mod('v2', { groupe: 'Vie', niveau: 30 }),
    mod('r1', { groupe: 'Vie', genre: 'suffixe', niveau: 10 }),
  ]);
  assert.deepEqual(p.get('v3'), { palier: 1, nombre: 3 });
  assert.deepEqual(p.get('v1'), { palier: 3, nombre: 3 });
  assert.deepEqual(p.get('r1'), { palier: 1, nombre: 1 });
});

test('niveau requis : base, 80 % du niveau des mods, Augmentations', () => {
  assert.equal(niveauRequis({ niveauRequis: 61 }, [{ niveau: 54 }]), 61);
  assert.equal(niveauRequis({ niveauRequis: 10 }, [{ niveau: 54 }]), 43);
  assert.equal(niveauRequis({ niveauRequis: 10 }, [], [{ niveau: 50 }]), 50);
  assert.equal(niveauRequis(null), 1);
});

test('noms d\'affixes accordés au genre de la base, noms des objets magiques', () => {
  const nom = '<if:MS>{Vicieux}<elif:FS>{Vicieuse}<elif:MP>{Vicieux}<elif:FP>{Vicieuses}';
  assert.equal(nomAccorde(nom, 'M'), 'Vicieux');
  assert.equal(nomAccorde(nom, 'F'), 'Vicieuse');
  assert.equal(nomAccorde(nom, 'FP'), 'Vicieuses');
  assert.equal(nomAccorde(nom, ''), 'Vicieuse', 'base sans genre : féminin singulier (observé en jeu)');
  assert.equal(nomAccorde('du Phoque', 'F'), 'du Phoque');
  const libelles = { French: { prefixe: '{0} {1}', suffixe: '{0} {1}', prefixeSuffixe: '{0} {1} {2}' }, English: { prefixe: '{1} {0}', suffixe: '{0} {1}', prefixeSuffixe: '{1} {0} {2}' } };
  assert.equal(nomMagique(libelles, 'French', 'Tiare kamasienne', 'Féconde', 'du Phoque'), 'Tiare kamasienne Féconde du Phoque');
  assert.equal(nomMagique(libelles, 'English', 'Kamasan Tiara', 'Fecund', 'of the Seal'), 'Fecund Kamasan Tiara of the Seal');
  assert.equal(nomMagique(libelles, 'English', 'Kamasan Tiara', null, 'of the Seal'), 'Kamasan Tiara of the Seal');
});

test('textes d\'un mod depuis stat-texts (ordre du jeu, plages, valeurs choisies)', () => {
  const statTexts = {
    descriptions: [
      { stats: ['vie'], langues: { English: [{ conditions: ['#'], texte: '{0:+d} to maximum Life' }], French: [{ conditions: ['#'], texte: '{0:+d} de Vie maximale' }] } },
      { stats: ['res'], langues: { English: [{ conditions: ['#'], texte: '{0:+d}% to Fire Resistance' }] } },
    ],
    stats: { vie: 0, res: 1, cachee: -1 },
  };
  const m = { stats: [['res', 10, 15], ['vie', 40, 40], ['cachee', 1, 1]] };
  const fr = decrireStatsObjet(statTexts, statsDuMod(m), { langue: 'French' });
  assert.deepEqual(fr.lignes.map((l) => l.texte), ['+40 de Vie maximale', '+(10-15)% to Fire Resistance']);
  assert.equal(fr.lignes[1].repliAnglais, true, 'pas de français : anglais du jeu');
  assert.deepEqual(fr.sansTexte, ['cachee']);
  const choisi = decrireStatsObjet(statTexts, statsDuMod(m, [12, 40, 1]), { langue: 'English' });
  assert.deepEqual(choisi.lignes.map((l) => l.texte), ['+40 to maximum Life', '+12% to Fire Resistance']);
  assert.equal(trouveurTextes(statTexts)('inconnue'), null);
});

test('modèles .it : héritage, retrait d\'étiquette, raretés activées puis désactivées', () => {
  const fichiers = {
    'Metadata/Items/Item': 'version 3\nextends "nothing"\nBase\n{\n\ttag = "default"\n}\n',
    'Metadata/Items/Flasks/AbstractFlask': 'extends "Metadata/Items/Item"\nBase\n{\n\ttag = "flask"\n}\nQuality\n{\n\tmax_quality = 20\n}\nMods\n{\n\tenable_rarity = "normal"\n\tenable_rarity = "magic"\n\tdisable_rarity = "rare"\n\tinventory_type = "Flask"\n}\n',
    'Metadata/Items/Flasks/Odd': 'extends "Metadata/Items/Flasks/AbstractFlask"\nBase\n{\n\tremove_tag = "flask"\n\ttag = "odd"\n}\nSockets\n{\n\tsocket_info = "1:5:100"\n}\n',
  };
  assert.deepEqual(lireIt(fichiers['Metadata/Items/Item']).tags, [['+', 'default']]);
  const lecteur = creerLecteurIt((c) => fichiers[c] ?? null);
  const m = lecteur.modele('Metadata/Items/Flasks/Odd');
  assert.deepEqual(m.tags, ['default', 'odd']);
  assert.deepEqual(m.raretes, ['normal', 'magic']);
  assert.equal(m.qualiteMax, 20);
  assert.equal(m.inventaire, 'Flask');
  assert.equal(m.socketInfo, '1:5:100');
  assert.equal(lecteur.modele('Metadata/Items/Absent'), null);
  assert.deepEqual(lecteur.manquants(), ['Metadata/Items/Absent']);
});

test('sources d\'uniques de PoB : blocs, balises de ligne, identifiants', () => {
  const blocs = lireBlocs('return {\n[[\nAndvarius\nGold Ring\nUniqueDexterity4\n]],[[\nB\n{version:1,2}Vagabond Armour\n]]\n}');
  assert.deepEqual(blocs, [['Andvarius', 'Gold Ring', 'UniqueDexterity4'], ['B', '{version:1,2}Vagabond Armour']]);
  assert.deepEqual(lireLigne('{version:2}{variant:1,3}{fractured}UniqueStrength20[5,10]'), {
    balises: { version: [2], variant: [1, 3], fractured: true },
    reste: 'UniqueStrength20[5,10]',
  });
  assert.deepEqual(lireLigne('{tags:attribute}+10 to Dexterity'), { balises: { tags: ['attribute'] }, reste: '+10 to Dexterity' });
  assert.equal(idUnique("Atziri's Acuity"), 'Atziris_Acuity');
  assert.equal(idUnique("Brutus' Lead Sprinkler"), 'Brutus_Lead_Sprinkler');
});
