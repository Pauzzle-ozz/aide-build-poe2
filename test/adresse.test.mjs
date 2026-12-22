// Adresses des pages (web/src/adresse.js) : retour, avance et rechargement du navigateur reposent dessus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, adresseDe, lireAdresse } from '../web/src/adresse.js';

test('chaque page a une adresse qui se relit à l\'identique', () => {
  for (const p of PAGES) {
    const a = adresseDe(p.id, 'abc123');
    assert.deepEqual(lireAdresse(a), { page: p.id, buildId: p.libre ? null : 'abc123' }, a);
  }
  assert.equal(new Set(PAGES.map((p) => p.mot)).size, PAGES.length);
  assert.equal(new Set(PAGES.map((p) => p.touche)).size, PAGES.length);
});

test('adresses incomplètes ou inconnues', () => {
  assert.equal(lireAdresse(''), null);
  assert.equal(lireAdresse('#/'), null);
  assert.equal(lireAdresse('#/nimporte'), null);
  assert.equal(lireAdresse('#/build/x/aide'), null); // une page sans build ne se lit pas comme une page de build
  assert.equal(lireAdresse('#/build/%E0%A4%A/arbre'), null);
  assert.deepEqual(lireAdresse('#/build/bac-a-sable'), { page: 'tree', buildId: 'bac-a-sable' });
  assert.equal(adresseDe('inconnue', 'x'), '#/mes-builds');
});
