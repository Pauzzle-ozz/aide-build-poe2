// Rendu des descriptions de stats (src/core/stat-format.mjs) : sans fichier du jeu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  conditionVraie, choisirVariante, formatG, formaterNombre, remplirTexte, couperLignes, retirerBalises,
  lireBalises, retirerMarquage, FONCTIONS, decrireDescription, decrireStats,
} from '../src/core/stat-format.mjs';

const v = (min, max = min, fmt = 'd') => ({ min, max, fmt });

test('conditions des variantes', () => {
  assert.ok(conditionVraie('#', -5));
  assert.ok(conditionVraie('1|#', 1) && conditionVraie('1|#', 99) && !conditionVraie('1|#', 0));
  assert.ok(conditionVraie('#|-1', -1) && !conditionVraie('#|-1', 0));
  assert.ok(conditionVraie('5', 5) && !conditionVraie('5', 6));
  assert.ok(conditionVraie('2|4', 3) && !conditionVraie('2|4', 5));
  assert.ok(conditionVraie('!0', 3) && !conditionVraie('!0', 0));
  assert.ok(conditionVraie('-1000', -1000));
});

test('choix de la variante : première qui convient, table_only et gem_quality écartées par défaut', () => {
  const variantes = [
    { conditions: ['#'], texte: 'tableau', tableau: true },
    { conditions: ['1000'], texte: 'qualité', qualiteGemme: true },
    { conditions: ['1|#'], texte: 'positif' },
    { conditions: ['#|-1'], texte: 'négatif' },
  ];
  assert.equal(choisirVariante(variantes, [v(1000)]).texte, 'positif');
  assert.equal(choisirVariante(variantes, [v(-3)]).texte, 'négatif');
  assert.equal(choisirVariante(variantes, [v(1000)], { qualite: true }).texte, 'qualité');
  assert.equal(choisirVariante(variantes, [v(1)], { tableau: true }).texte, 'tableau');
  assert.equal(choisirVariante(variantes, [v(0)]), null);
});

test('nombres : %g de C, entiers tronqués, signe', () => {
  assert.equal(formatG(6.44), '6.44');
  assert.equal(formatG(2.1), '2.1');
  assert.equal(formatG(1 / 3), '0.333333');
  assert.equal(formatG(100), '100');
  assert.equal(formatG(123456.7), '123457');
  assert.equal(formatG(1e6), '1e+06');
  assert.equal(formatG(0.00001), '1e-05');
  assert.equal(formatG(-0.5), '-0.5');
  assert.equal(formaterNombre(7.5), '7');
  assert.equal(formaterNombre(7, 'd', true), '+7');
  assert.equal(formaterNombre(-7, 'd', true), '-7');
  assert.equal(formaterNombre(-0), '0');
  assert.equal(formaterNombre(2.5, '.2f'), '2.50');
});

test('valeurs dans le texte : toutes les formes rencontrées dans les fichiers du jeu', () => {
  const vals = [v(12), v(-3)];
  assert.equal(remplirTexte('{0}% et {1}', vals), '12% et -3');
  assert.equal(remplirTexte('{} tout seul', vals), '12 tout seul');
  assert.equal(remplirTexte('{0:+d} Vie', vals), '+12 Vie');
  assert.equal(remplirTexte('{:+d} sans numéro', vals), '+12 sans numéro');
  assert.equal(remplirTexte('{1:+d}', vals), '-3');
  assert.equal(remplirTexte('{0:d} et {:d}', vals), '12 et 12');
  assert.equal(remplirTexte('{1:-d} seconde', vals), '-3 seconde');
  assert.equal(remplirTexte('{0:+} par seconde', vals), '+12 par seconde');
  assert.equal(remplirTexte('{0:+%}%', vals), '+12%');
  assert.equal(remplirTexte('%%{0}', vals), '%12');
  // plages (affixes avec leurs bornes), comme Path of Building
  assert.equal(remplirTexte('{0}% increased', [v(85, 109)]), '(85-109)% increased');
  assert.equal(remplirTexte('{0:+d} to Accuracy', [v(98, 123)]), '+(98-123) to Accuracy');
  assert.equal(remplirTexte('{0:+d}', [v(-10, -5)]), '-(10-5)');
  assert.equal(remplirTexte('{0}%', [v(6, 6.9, 'g')]), '(6-6.9)%');
});

test('lignes multiples et balises', () => {
  assert.deepEqual(couperLignes('Ligne un\\nLigne deux'), ['Ligne un', 'Ligne deux']);
  assert.deepEqual(couperLignes('faute du jeu\\sans n'), ['faute du jeu', 'sans n']);
  assert.deepEqual(couperLignes('double\\\\nbarre'), ['double', 'barre']);
  assert.equal(retirerBalises("Vitesse d'[Attack|attaque] et [Life]"), "Vitesse d'attaque et Life");
  assert.deepEqual(lireBalises("d'[Attack|attaque]."), [{ texte: "d'" }, { texte: 'attaque', id: 'Attack' }, { texte: '.' }]);
  assert.equal(retirerMarquage('<enchanted>{{Blessed by Kaom}}'), 'Blessed by Kaom');
  assert.equal(retirerMarquage('<x>{{0}% more}'), '{0}% more');
  assert.equal(retirerMarquage('<x>{{0}}'), '{0}');
});

test('fonctions de format', () => {
  assert.deepEqual(FONCTIONS.negate(v(-10, -5)), v(5, 10));
  assert.equal(FONCTIONS.divide_by_one_hundred(v(644)).min, 6.44);
  assert.equal(FONCTIONS.per_minute_to_per_second(v(126)).min, 2.1);
  assert.equal(FONCTIONS.per_minute_to_per_second(v(125)).min, 2); // tronqué à une décimale (PoB)
  assert.equal(FONCTIONS.per_minute_to_per_second_2dp(v(125)).min, 2.08);
  assert.equal(FONCTIONS.milliseconds_to_seconds_2dp_if_required(v(1250)).min, 1.25);
  assert.equal(FONCTIONS.divide_by_ten_1dp_if_required(v(15)).min, 1.5);
});

const vitesse = {
  stats: ['attack_speed_+%'],
  langues: {
    English: [
      { conditions: ['1|#'], texte: '{0}% increased [Attack] Speed' },
      { conditions: ['#|-1'], texte: '{0}% reduced [Attack] Speed', fonctions: [['negate', 1]] },
    ],
    French: [
      { conditions: ['1|#'], texte: "{0}% d'Augmentation de la Vitesse d'[Attack|attaque]" },
      { conditions: ['#|-1'], texte: "{0}% de Réduction de la Vitesse d'[Attack|attaque]", fonctions: [['negate', 1]] },
    ],
  },
};

test('description : langue, repli sur l\'anglais, negate, balises gardées sur demande', () => {
  assert.deepEqual(decrireDescription(vitesse, [8], { langue: 'French' }).lignes, ["8% d'Augmentation de la Vitesse d'attaque"]);
  assert.deepEqual(decrireDescription(vitesse, [-8], { langue: 'French' }).lignes, ["8% de Réduction de la Vitesse d'attaque"]);
  assert.deepEqual(decrireDescription(vitesse, [-8]).lignes, ['8% reduced Attack Speed']);
  assert.deepEqual(decrireDescription(vitesse, [8], { langue: 'French', balises: true }).lignes, ["8% d'Augmentation de la Vitesse d'[Attack|attaque]"]);
  const anglais = { stats: ['x'], langues: { English: [{ conditions: ['#'], texte: 'Only English {0}' }] } };
  const r = decrireDescription(anglais, [3], { langue: 'French' });
  assert.deepEqual(r.lignes, ['Only English 3']);
  assert.equal(r.repliAnglais, true);
  assert.equal(r.langue, 'English');
  assert.equal(decrireDescription(vitesse, [0]), null);
});

test('description : plage commençant à 0 (règle de PoB) et fonctions à résoudre', () => {
  assert.deepEqual(decrireDescription(vitesse, [{ min: 0, max: 10 }]).lignes, ['(0-10)% increased Attack Speed']);
  const passif = { stats: ['h'], langues: { English: [{ conditions: ['#'], texte: 'Allocates {0}', fonctions: [['passive_hash', 1]] }] } };
  const brut = decrireDescription(passif, [42]);
  assert.deepEqual(brut.lignes, ['Allocates 42']);
  assert.deepEqual(brut.nonResolues, ['passive_hash']);
  assert.deepEqual(decrireDescription(passif, [42], { recherches: { passive_hash: () => 'Coeur de pierre' } }).lignes, ['Allocates Coeur de pierre']);
  const inconnue = { stats: ['h'], langues: { English: [{ conditions: ['#'], texte: '{0}', fonctions: [['fonction_future', 1]] }] } };
  assert.deepEqual(decrireDescription(inconnue, [1]).inconnues, ['fonction_future']);
});

test('plusieurs stats : ordre du jeu (fichier parent d\'abord), stats sans texte ou inconnues', () => {
  const vie = { stats: ['base_maximum_life'], langues: { English: [{ conditions: ['#'], texte: '{0:+d} to maximum Life' }] } };
  const carte = new Map([
    ['attack_speed_+%', { description: vitesse, profondeur: 0, ordre: 5 }],
    ['base_maximum_life', { description: vie, profondeur: 1, ordre: 9 }],
    ['cachee', { description: null, profondeur: 1, ordre: -1 }],
  ]);
  const r = decrireStats((s) => carte.get(s) ?? null, { 'attack_speed_+%': 5, base_maximum_life: 40, cachee: 1, inconnue: 2, nulle_ignoree: 0 });
  assert.deepEqual(r.lignes.map((l) => l.texte), ['+40 to maximum Life', '5% increased Attack Speed']);
  assert.deepEqual(r.sansTexte, ['cachee']);
  assert.deepEqual(r.inconnues, ['inconnue']);
});
