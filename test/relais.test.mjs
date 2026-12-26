// Relais entre l'IA et les pages du site (cloudflare/relais.mjs), avec de fausses pages : laquelle travaille, et quand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COUPE, Relais } from '../cloudflare/relais.mjs';

function banc() {
  const b = { heure: 1_000_000, pages: [] };
  b.relais = new Relais({ pages: () => b.pages, maintenant: () => b.heure, delai: 60, delaiSonde: 20 });
  /** etat : 'reveillee', 'endormie' (reste reliée sans répondre) ou 'lente' (répond aux sondes, pas aux demandes) */
  b.ouvrir = (nom, { vue, etat = 'reveillee' } = {}) => {
    const p = { nom, etat, readyState: 1, faites: [], active: null, note: null, code: null };
    p.serializeAttachment = (x) => void (p.note = structuredClone(x));
    p.deserializeAttachment = () => p.note;
    p.close = (code) => Object.assign(p, { readyState: 3, code });
    p.send = (texte) => {
      const m = JSON.parse(texte);
      if ('active' in m) return void (p.active = m.active);
      if (p.etat === 'endormie' || (p.etat === 'lente' && !m.sonde)) return;
      if (!m.sonde) p.faites.push(m.url);
      queueMicrotask(() => b.relais.recevoir(p, JSON.stringify(m.url === '/api/erreur' ? { id: m.id, ok: false, error: 'refusé' } : { id: m.id, ok: true, result: nom })));
    };
    p.regarder = (depuis = 0) => b.relais.recevoir(p, JSON.stringify({ vue: depuis }));
    b.pages.push(p);
    if (vue !== undefined) p.regarder(vue);
    return p;
  };
  b.demander = (url = '/api/builds') => b.relais.appeler('GET', url);
  return b;
}

test('aucune page, une page, une erreur de la page', async () => {
  const b = banc();
  await assert.rejects(b.demander(), /n'est pas ouvert/);
  const pc = b.ouvrir('pc', { vue: 0 });
  assert.equal(await b.demander(), 'pc');
  assert.equal(pc.active, true);
  await assert.rejects(b.demander('/api/erreur'), /refusé/);
  pc.etat = 'endormie';
  await assert.rejects(b.demander(), /ne répond pas/);
});

test('plusieurs appareils : l\'IA travaille sur la page regardée en dernier, et chaque page le sait', async () => {
  const b = banc();
  const pc = b.ouvrir('pc', { vue: 0 });
  b.heure += 1000;
  const tel = b.ouvrir('tel', { vue: 0 });
  assert.equal(await b.demander(), 'tel');
  assert.deepEqual([pc.active, tel.active], [false, true]);
  b.heure += 1000;
  pc.regarder();
  assert.equal(await b.demander(), 'pc');
  assert.deepEqual([pc.active, tel.active], [true, false]);
  // une page qui se relie en arrière-plan ne prend pas la place de celle qu'on regarde
  b.heure += 60_000;
  b.ouvrir('oubliee', { vue: 3_600_000 });
  b.ouvrir('muette'); // n'a encore rien dit
  assert.equal(await b.demander(), 'pc');
  assert.deepEqual([pc, tel].map((p) => p.faites.length), [2, 1], 'une demande n\'est faite qu\'une fois');
});

test('page en veille : on passe à la suivante, puis on y revient quand elle est regardée', async () => {
  const b = banc();
  const pc = b.ouvrir('pc', { vue: 0 });
  b.heure += 1000;
  const tel = b.ouvrir('tel', { vue: 0, etat: 'endormie' });
  assert.equal(await b.demander(), 'pc');
  assert.deepEqual([pc.active, tel.active], [true, false]);
  tel.etat = 'reveillee';
  assert.equal(await b.demander(), 'pc');
  b.heure += 1000;
  tel.regarder();
  assert.equal(await b.demander(), 'tel');
  // toutes en veille : l'IA est prévenue, rien n'est envoyé deux fois
  pc.etat = tel.etat = 'endormie';
  await assert.rejects(b.demander(), /ne répond pas/);
});

test('page fermée pendant une demande : l\'IA doit vérifier, la demande n\'est pas refaite ailleurs', async () => {
  const b = banc();
  const pc = b.ouvrir('pc', { vue: 5000 });
  const tel = b.ouvrir('tel', { vue: 0, etat: 'lente' });
  const r = assert.rejects(b.demander(), /s'est fermée.*lire_build/);
  await new Promise((f) => setTimeout(f, 5));
  tel.close(1001);
  b.relais.partie(tel);
  await r;
  assert.equal(pc.faites.length, 0);
  assert.equal(pc.active, true);
  assert.equal(await b.demander(), 'pc');
});

test('une page ne peut pas répondre à la place d\'une autre, ni par un message illisible', async () => {
  const b = banc();
  const pc = b.ouvrir('pc', { vue: 5000 });
  b.ouvrir('tel', { vue: 0, etat: 'lente' });
  const r = assert.rejects(b.demander(), /ne répond pas/);
  await new Promise((f) => setTimeout(f, 5));
  for (let id = 1; id < 6; id++) b.relais.recevoir(pc, JSON.stringify({ id, ok: true, result: 'faux' }));
  for (const x of ['pas du json', 'null', '{}', new ArrayBuffer(2)]) b.relais.recevoir(pc, x);
  await r;
});

test('lien coupé : toutes les pages sont fermées et doivent le redemander', async () => {
  const b = banc();
  const pages = [b.ouvrir('pc', { vue: 0 }), b.ouvrir('tel', { vue: 10, etat: 'lente' })];
  b.relais.couper();
  assert.deepEqual(pages.map((p) => p.code), [COUPE, COUPE]);
  await assert.rejects(b.demander(), /n'est pas ouvert/);
});
