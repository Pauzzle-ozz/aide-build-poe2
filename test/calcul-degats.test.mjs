// Banc des dégâts : chaque aptitude du jeu et chacune de ses parties, avec cinq gemmes de soutien, sur un build de référence
// (test/fixtures/calc/degats.json, figé par `npm run donnees -- calcul`), calculées par notre moteur et par Path of Building.
// Et de la même façon : les aptitudes déclenchées avec ce qui les déclenche (lies.json), et les attaques des Créatures (creatures.json).
// Pour voir les écarts un par un : node scripts/calc/banc-degats.mjs [filtre]
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { ECARTS_VOULUS, comparerCas } from '../scripts/calc/banc-degats.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';

const data = loadData();
const ref = { data, ...chargerReference(data) };
const comparer = (liste) => liste.map((cas) => ({ cas, ...comparerCas(cas, ref) }));
const resultats = comparer(ref.degats);
const lies = comparer(ref.lies);
const creatures = comparer(ref.creatures);
const sansEcart = (liste) => {
  const faux = liste.filter((x) => x.ecarts.length);
  assert.equal(faux.length, 0, faux.slice(0, 20).map(({ cas, ecarts }) => `${cas.id} (${cas.build})\n${ecarts.map((e) => `  ${e.cle} : nous ${e.nous} / PoB ${e.pob}`).join('\n')}`).join('\n'));
};

test('le banc couvre assez d’aptitudes, de builds et de soutiens', () => {
  assert.ok(ref.degats.length > 700);
  assert.ok(new Set(ref.degats.map((c) => c.effet)).size > 500);
  assert.ok(new Set(ref.degats.map((c) => c.build)).size > 20);
  assert.ok(new Set(ref.degats.flatMap((c) => c.gemmes.slice(1).map(([id]) => id))).size > 400);
  assert.ok(ref.degats.filter((c) => c.pob.stats?.TotalDPS > 0).length > 500, 'des dégâts par seconde à comparer');
});

test('mêmes dégâts que Path of Building, à 1 % près, pour chaque aptitude : Touches, altérations, dégâts sur la durée', () => {
  const avec = (stat) => ref.degats.filter((c) => c.pob.stats?.[stat] > 0).length;
  for (const stat of ['IgniteDPS', 'PoisonDPS', 'BleedDPS', 'TotalDotDPS', 'FreezeBuildupAvg']) assert.ok(avec(stat) > 15, `${stat} : ${avec(stat)} aptitudes`);
  sansEcart(resultats);
});

test('mêmes aptitudes déclenchées que Path of Building : par une autre aptitude, par l’Énergie d’une méta-gemme, par un objet', () => {
  assert.ok(ref.lies.length > 60);
  assert.ok(ref.lies.filter((c) => c.pob.stats?.Speed > 0).length > 40, 'des fréquences à comparer');
  sansEcart(lies);
});

test('mêmes Créatures que Path of Building : Vie, limite, et dégâts de chaque attaque', () => {
  assert.ok(ref.creatures.length > 60);
  assert.ok(new Set(ref.creatures.map((c) => c.creature)).size > 20);
  sansEcart(creatures);
});

test('chaque écart voulu sert encore, et reste rare', () => {
  for (const [nom, { cause }] of Object.entries(ECARTS_VOULUS)) {
    assert.ok(cause);
    assert.ok([...resultats, ...lies, ...creatures].some((x) => x.voulus.includes(nom)), `« ${nom} » ne sert plus : à retirer`);
  }
  const concernes = resultats.filter((x) => x.voulus.length);
  assert.ok(concernes.length < resultats.length * 0.08, `${concernes.length} aptitudes sur ${resultats.length}`);
});

test('les étapes gardées redonnent le résultat', () => {
  for (const { cas, r } of resultats) {
    if (!r || r.impossible) continue;
    for (const { stats, etapes } of r.mains) {
      const { ordinaire, critique } = etapes.total;
      const attendu = ordinaire * (1 - stats.CritChance / 100) + (critique * stats.CritChance) / 100;
      if (stats.AverageHit) assert.ok(Math.abs(attendu - stats.AverageHit) < 1e-6 * attendu, cas.id);
      const parType = Object.values(etapes.types).reduce((s, t) => s + (t.ordinaire?.moyenne || 0), 0);
      assert.ok(Math.abs(parType - ordinaire) < 1e-6 * Math.max(1, ordinaire), `${cas.id} : ${parType} / ${ordinaire}`);
    }
  }
});

test('calculer une aptitude prend quelques millisecondes', () => {
  const quelques = ref.degats.filter((_, i) => i % 8 === 0);
  const t = performance.now();
  for (const c of quelques) comparerCas(c, ref);
  assert.ok((performance.now() - t) / quelques.length < 60);
});
