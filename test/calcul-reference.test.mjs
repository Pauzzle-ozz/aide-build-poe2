// Banc de comparaison : 27 builds de référence (test/fixtures/calc/builds.json, un par ascendance, du niveau 12 au 98)
// calculés par notre moteur et par Path of Building (pob.json, figé par `npm run donnees -- calcul`).
// Pour voir les écarts un par un : node scripts/calc/comparer.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { rassembler } from '../src/core/calc/personnage.mjs';
import { APTITUDES_CONFEREES, calculerCommePob, chargerReference, comparerModificateurs, comparerObjets, comparerStats } from '../scripts/calc/comparer.mjs';

const data = loadData();
const { calcul, commePob, builds, pob } = chargerReference(data);
const lisible = (l) => l.map((e) => `${e.cle} : nous ${e.nous} / PoB ${e.pob}`).join('\n');

test('le banc couvre assez de builds, de classes et de niveaux', () => {
  assert.ok(builds.length >= 20);
  assert.deepEqual(Object.keys(pob).sort(), builds.map((b) => b.id).sort());
  assert.equal(new Set(builds.map((b) => b.class)).size, data.graph.classes?.length ?? Object.keys(data.graph.classById).length);
  assert.ok(Math.min(...builds.map((b) => b.level)) < 20 && Math.max(...builds.map((b) => b.level)) > 90);
});

for (const b of builds) {
  test(`${b.id} : mêmes modificateurs et mêmes défenses d’objets que Path of Building`, () => {
    const env = rassembler(b, data, commePob, { ensemble: b.ensemble });
    const m = comparerModificateurs(env, pob[b.id]);
    assert.ok(m.identiques > 5);
    assert.equal(m.ecarts.length, 0, lisible(m.ecarts));
    const o = comparerObjets(env, pob[b.id]);
    assert.equal(o.length, 0, lisible(o));
  });
}

for (const b of builds) {
  test(`${b.id} : mêmes stats que Path of Building (Attributs, réserves, Résistances, défenses, régénération), à 1 % près`, () => {
    const s = comparerStats(calculerCommePob(b, data, commePob, pob[b.id]), pob[b.id], b.id);
    assert.equal(s.ecarts.length, 0, lisible(s.ecarts));
    assert.ok(s.identiques >= 40, `${s.identiques} stats comparées`);
  });
}

test('chaque exception de la comparaison sert encore (à retirer quand le moteur saura compter l’aptitude)', () => {
  for (const id of Object.keys(APTITUDES_CONFEREES)) {
    const b = builds.find((x) => x.id === id);
    assert.ok(comparerStats(calculerCommePob(b, data, commePob, pob[id]), pob[id]).ecarts.length > 0, id);
  }
});

test('calculer un build prend quelques millisecondes', () => {
  const t = performance.now();
  for (const b of builds) calculerCommePob(b, data, commePob, pob[b.id]);
  assert.ok((performance.now() - t) / builds.length < 60);
});

test('un build se prépare en quelques millisecondes, sans modifier le build ni les données', () => {
  const avant = JSON.stringify(builds.map((b) => b.tree)) + JSON.stringify(calcul.lignes).length;
  const t = performance.now();
  for (const b of builds) rassembler(b, data, calcul);
  assert.ok((performance.now() - t) / builds.length < 50);
  assert.equal(JSON.stringify(builds.map((b) => b.tree)) + JSON.stringify(calcul.lignes).length, avant);
});
