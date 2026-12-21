// Lecteur des fichiers .csd (scripts/data/jeu/csd.mjs) sur de petits fichiers d'essai en mémoire (UTF-16LE + BOM,
// comme ceux du jeu) : conditions, negate, {0:+d}, {:+d}, \n, balises, include, repli sur l'anglais.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireCsd, lireVariante, creerDescripteur, decoderCsd } from '../scripts/data/jeu/csd.mjs';

const utf16 = (texte) => Buffer.from('\uFEFF' + texte.replace(/\n/g, '\r\n'), 'utf16le');

const PARENT = `no_identifiers
no_description stat_cachee
description
	1 base_maximum_life
	1
		# "{0:+d} to maximum [Life]"
	lang "French"
	1
		# "{0:+d} de [Life|Vie] maximale"
	lang "German"
	1
		# "{0:+d} maximales Leben"

description
	1 attack_speed_+%
	2
		1|# "{0}% increased [Attack] Speed"
		#|-1 "{0}% reduced [Attack] Speed" negate 1
	lang "French"
	2
		1|# "{0}% d'Augmentation de la Vitesse d'[Attack|attaque]"
		#|-1 "{0}% de Réduction de la Vitesse d'[Attack|attaque]" negate 1
description
	1 sans_francais
	1
		# "English only {0}"
description
	2 min_added_fire max_added_fire
	1
		# # "Adds {0} to {1} Fire Damage"
	lang "French"
	1
		# # "Ajoute {0} à {1} Dégâts de [Fire|Feu]"
description
	1 deux_lignes
	1
		# "Line one {:+d}\\nLine two"
	lang "French"
	1
		# "Ligne un {:+d}\\nLigne deux"
description
	1 regen_per_minute
	1
		# "Regenerate {0} Life per second" per_minute_to_per_second 1
description
	1 table_et_qualite
	3
		#  table_only "Table@{0}"
		1000 gem_quality "{0:+d} quality text" milliseconds_to_seconds 1
		# "{0} normal" canonical_line
`;

const ENFANT = `include "Data/StatDescriptions/Parent.csd"
description
	1 base_maximum_life
	1
		# "Child override {0}"
description
	1 enfant_seul
	1
		# "Child {0}"
`;

test('ligne de variante : conditions, drapeaux, texte, fonctions', () => {
  assert.deepEqual(lireVariante('#|-1 "{0}% reduced" negate 1'), { conditions: ['#|-1'], texte: '{0}% reduced', fonctions: [['negate', 1]] });
  assert.deepEqual(lireVariante('1|# # "{1}% et {0}" canonical_line canonical_stat 2'), {
    conditions: ['1|#', '#'], texte: '{1}% et {0}', fonctions: [['canonical_line'], ['canonical_stat', 2]],
  });
  assert.deepEqual(lireVariante('#  table_only "Table@{0}"'), { conditions: ['#'], texte: 'Table@{0}', tableau: true });
  assert.deepEqual(lireVariante('1000 gem_quality "x"'), { conditions: ['1000'], texte: 'x', qualiteGemme: true });
});

test('fichier : includes, no_description, descriptions, langues gardées (anglais + français par défaut)', () => {
  assert.equal(decoderCsd(utf16('é')), 'é');
  const f = lireCsd(utf16(PARENT));
  assert.deepEqual(f.includes, []);
  assert.deepEqual(f.sansDescription, ['stat_cachee']);
  assert.equal(f.descriptions.length, 7);
  assert.deepEqual(f.descriptions[0].stats, ['base_maximum_life']);
  assert.deepEqual(Object.keys(f.descriptions[0].langues), ['English', 'French']);
  assert.deepEqual(f.descriptions[3].stats, ['min_added_fire', 'max_added_fire']);
  assert.equal(f.descriptions[6].langues.English.length, 3);
  assert.deepEqual(Object.keys(lireCsd(utf16(PARENT), { langues: null }).descriptions[0].langues), ['English', 'French', 'German']);
  assert.deepEqual(lireCsd(ENFANT).includes, ['data/statdescriptions/parent.csd']);
});

const fichiers = { 'data/statdescriptions/parent.csd': utf16(PARENT), 'data/statdescriptions/enfant.csd': utf16(ENFANT) };
const d = creerDescripteur((c) => fichiers[c] ?? null);
const decrire = (stats, options) => d.decrire('Data/StatDescriptions/Parent.csd', stats, options).lignes.map((l) => l.texte);

test('rendu en anglais et en français', () => {
  assert.deepEqual(decrire({ base_maximum_life: 40 }), ['+40 to maximum Life']);
  assert.deepEqual(decrire({ base_maximum_life: 40 }, { langue: 'French' }), ['+40 de Vie maximale']);
  assert.deepEqual(decrire({ 'attack_speed_+%': -8 }, { langue: 'French' }), ["8% de Réduction de la Vitesse d'attaque"]);
  assert.deepEqual(decrire({ min_added_fire: 3, max_added_fire: 7 }, { langue: 'French' }), ['Ajoute 3 à 7 Dégâts de Feu']);
  assert.deepEqual(decrire({ min_added_fire: 3 }), ['Adds 3 to 0 Fire Damage']); // stat absente = 0, comme le jeu
  assert.deepEqual(decrire({ deux_lignes: 2 }, { langue: 'French' }), ['Ligne un +2', 'Ligne deux']);
  assert.deepEqual(decrire({ regen_per_minute: 126 }), ['Regenerate 2.1 Life per second']);
  assert.deepEqual(decrire({ table_et_qualite: 1000 }), ['1000 normal']);
  assert.deepEqual(decrire({ table_et_qualite: 1000 }, { qualite: true }), ['+1 quality text']);
});

test('repli sur l\'anglais quand le jeu n\'a pas de texte français', () => {
  const r = d.decrire('data/statdescriptions/parent.csd', { sans_francais: 5 }, { langue: 'French' });
  assert.deepEqual(r.lignes, [{ texte: 'English only 5', stats: ['sans_francais'], repliAnglais: true }]);
});

test('include : le fichier le plus précis l\'emporte, les lignes du parent viennent d\'abord', () => {
  const r = d.decrire('data/statdescriptions/enfant.csd', { enfant_seul: 1, base_maximum_life: 40, 'attack_speed_+%': 5, stat_cachee: 1, inconnue: 1 });
  assert.deepEqual(r.lignes.map((l) => l.texte), ['5% increased Attack Speed', 'Child override 40', 'Child 1']);
  assert.deepEqual(r.sansTexte, ['stat_cachee']);
  assert.deepEqual(r.inconnues, ['inconnue']);
  assert.deepEqual(d.portee('data/statdescriptions/enfant.csd').map((p) => p.chemin), [
    'data/statdescriptions/enfant.csd', 'data/statdescriptions/parent.csd',
  ]);
  assert.throws(() => d.decrire('data/statdescriptions/absent.csd', {}), /introuvable/);
});
