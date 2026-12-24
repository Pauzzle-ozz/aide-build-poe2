// Ce que la page Dégâts suppose : l'ennemi visé, les Charges, les conditions « si vous avez… ».
// Chaque réglage est comparé à Path of Building (test/fixtures/calc/reglages.json, figé par `npm run donnees -- calcul`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { comparerCas } from '../scripts/calc/banc-degats.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';
import { changerCompteur, changerCondition, COMPTEURS, CONDITIONS, ENNEMIS, niveauEnnemi, optionsCalcul, reglagesPob, REGLAGES_DEPART } from '../src/core/calc/hypotheses.mjs';

const data = loadData();
const ref = { data, ...chargerReference(data) };

test('chaque réglage donne les mêmes dégâts que Path of Building', () => {
  const faux = ref.reglages.map((cas) => ({ cas, ...comparerCas(cas, ref) })).filter((x) => x.ecarts.length);
  assert.equal(faux.length, 0, faux.slice(0, 20).map(({ cas, ecarts }) => `${cas.id} (${cas.build})\n${ecarts.map((e) => `  ${e.cle} : nous ${e.nous} / PoB ${e.pob}`).join('\n')}`).join('\n'));
});

test('tous les réglages que PoB connaît sont dans le banc', () => {
  const vus = new Set(ref.reglages.map((c) => c.id.split('+').at(-1)));
  for (const [cle, x] of [...Object.entries(CONDITIONS), ...Object.entries(COMPTEURS)]) if (x.pob) assert.ok(vus.has(cle), `${cle} : à refaire avec npm run donnees -- calcul`);
  for (const e of ENNEMIS) if (e.id !== 'ordinaire') assert.ok(vus.has(e.id));
});

test('les textes sont en français, sans doublon, et disent qui est concerné', () => {
  const textes = [...Object.entries(CONDITIONS), ...Object.entries(COMPTEURS)].map(([cle, x]) => [cle, x.texte]);
  for (const [cle, t] of textes) assert.ok(t.length > 3 && !/\b(you|enemy|recently|hit|crit)\b/i.test(t), cle);
  // trois aptitudes traversent des effets de Froid, de Feu ou de Foudre : même phrase, jamais ensemble
  const uniques = textes.filter(([cle]) => !/^(EyeOfWinter|Twister|Cyclone)/.test(cle)).map(([, t]) => t);
  assert.equal(new Set(uniques).size, uniques.length);
  for (const [cle, x] of Object.entries(CONDITIONS)) for (const y of x.exclut || []) assert.ok(CONDITIONS[y], `${cle} exclut ${y}`);
});

test('cocher une condition retire celles qui ne vont pas avec', () => {
  let r = changerCondition(REGLAGES_DEPART, 'LowLife', true);
  assert.deepEqual(r.conditions, { LowLife: true });
  r = changerCondition(r, 'FullLife', true);
  assert.deepEqual(r.conditions, { FullLife: true });
  assert.deepEqual(changerCondition(r, 'FullLife', false).conditions, {});
  // ce qui est supposé vrai au départ s'écrit seulement quand on le refuse
  r = changerCondition(REGLAGES_DEPART, 'CompanionInPresence', false);
  assert.deepEqual(r.conditions, { CompanionInPresence: false });
  assert.deepEqual(changerCondition(r, 'CompanionInPresence', true).conditions, {});
  assert.deepEqual(changerCompteur(changerCompteur(REGLAGES_DEPART, 'enemyDistance', 6), 'enemyDistance', 2).compteurs, {});
});

test('les réglages deviennent des options du moteur', () => {
  const o = optionsCalcul({ ennemi: 'boss', conditions: { 'ennemi:Frozen': true, UsedWarcryRecently: true }, compteurs: { PowerCharges: 2, enemyDistance: 6 } }, 40);
  assert.equal(o.ennemi, 'boss');
  assert.equal(o.niveauEnnemi, 40);
  assert.deepEqual(o.conditionsEnnemi, { Frozen: true, Immobilised: true });
  assert.ok(o.conditions.UsedWarcryRecently && o.conditions.UsedSkillRecently && o.conditions.UsePowerCharges);
  assert.deepEqual(o.mods.map((m) => [m.n, m.t, m.v]), [['PowerCharges', 'OVERRIDE', 2], ['Multiplier:enemyDistance', 'BASE', 40]]);
  assert.equal(niveauEnnemi({ ennemi: 'final' }, 40), 82);
  assert.equal(niveauEnnemi({ ennemi: 'boss' }, 99), 85);
  assert.deepEqual(reglagesPob({ ennemi: 'boss', compteurs: { PowerCharges: 2 }, conditions: { LowLife: true } }), { enemyIsBoss: 'Boss', conditionLowLife: true, usePowerCharges: true, overridePowerCharges: 2 });
  assert.equal(optionsCalcul({ ennemi: 'inconnu', conditions: { Rien: true }, compteurs: { Rien: 3 } }, 10).ennemi, 'boss', 'un réglage inconnu est ignoré');
});
