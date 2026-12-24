// Adresses des pages (web/src/adresse.js) : retour, avance et rechargement du navigateur reposent dessus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESPACES, PAGES, PAGES_BUILD, SANDBOX_ID, adresseDe, espaceDe, lireAdresse, nomDePage } from '../web/src/adresse.js';
import { SANDBOX_ID as ID_DU_COEUR } from '../src/core/build-store.mjs';

test('chaque page a une adresse qui se relit à l\'identique', () => {
  for (const id of ['abc123', SANDBOX_ID]) {
    for (const p of PAGES) {
      const a = adresseDe(p.id, id);
      assert.deepEqual(lireAdresse(a), { page: p.id, buildId: p.libre ? null : id }, a);
    }
  }
  assert.equal(new Set(PAGES.map((p) => p.mot)).size, PAGES.length);
  assert.equal(new Set(PAGES.map((p) => p.touche)).size, PAGES.length);
});

test('adresses incomplètes, anciennes ou inconnues', () => {
  assert.equal(lireAdresse(''), null);
  assert.equal(lireAdresse('#/'), null);
  assert.equal(lireAdresse('#/nimporte'), null);
  assert.equal(lireAdresse('#/build/x/aide'), null); // une page sans build ne se lit pas comme une page de build
  assert.equal(lireAdresse('#/build/%E0%A4%A/arbre'), null);
  assert.equal(adresseDe('inconnue', 'x'), '#/mes-builds');
  // le bac à sable avait l'adresse d'un build, et le wiki s'appelait la bibliothèque
  assert.deepEqual(lireAdresse('#/build/bac-a-sable'), { page: 'tree', buildId: SANDBOX_ID });
  assert.deepEqual(lireAdresse('#/bac-a-sable'), { page: 'tree', buildId: SANDBOX_ID });
  assert.deepEqual(lireAdresse('#/bibliotheque'), { page: 'library', buildId: null });
});

test('trois espaces : votre build, le bac à sable, le wiki', () => {
  assert.equal(SANDBOX_ID, ID_DU_COEUR);
  const vus = new Set(PAGES.flatMap((p) => [espaceDe(p.id, 'abc'), espaceDe(p.id, SANDBOX_ID)]).filter(Boolean));
  assert.deepEqual([...vus].sort(), ESPACES.map((e) => e.id).sort());
  for (const p of PAGES_BUILD) {
    assert.deepEqual([espaceDe(p.id, 'abc'), espaceDe(p.id, SANDBOX_ID)], ['build', 'bac'], p.id);
    assert.match(nomDePage(p.id, 'abc'), /^Vo(tre|s) /);
    assert.doesNotMatch(nomDePage(p.id, SANDBOX_ID), /^Vo(tre|s) /);
  }
  assert.equal(espaceDe('builds', SANDBOX_ID), 'build');
  assert.equal(nomDePage('library', 'abc'), 'Wiki');
});
