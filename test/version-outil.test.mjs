// lancer.bat remplace un outil resté sur une ancienne version (démarré par Claude avant une mise à jour)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT } from '../src/server/data.mjs';
import { versionCode } from '../src/server/version.mjs';
import { arreterOutil, outilEnCours } from '../scripts/lib/outil-en-cours.mjs';

/** Serveur qui répond `corps` à /api/state, le temps de f(port). */
async function avecServeur(corps, f) {
  const s = http.createServer((q, r) => {
    r.writeHead(corps ? 200 : 404, { 'content-type': 'application/json' });
    r.end(JSON.stringify(corps || {}));
  });
  // fetch refuse quelques ports (le plus haut est 10080) : on en redemande un tant que le hasard tombe trop bas
  do {
    if (s.listening) await new Promise((ok) => s.close(ok));
    await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  } while (s.address().port <= 10080);
  try {
    return await f(s.address().port);
  } finally {
    s.closeAllConnections();
    await new Promise((ok) => s.close(ok));
  }
}

test('la version change avec le code et les données, pas avec le reste', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'version-'));
  try {
    for (const x of ['src/server', 'data/cache']) fs.mkdirSync(path.join(d, x), { recursive: true });
    const ecrire = (f, t) => fs.writeFileSync(path.join(d, f), t);
    ecrire('src/server/a.mjs', '1');
    ecrire('data/tree.json', '{}');
    const v = versionCode(d);
    assert.match(v, /^[0-9a-f]{16}$/);
    assert.equal(versionCode(d), v);
    ecrire('data/cache/image.json', '{}');
    ecrire('src/notes.txt', 'x');
    assert.equal(versionCode(d), v);
    ecrire('src/server/b.mjs', '2');
    const v2 = versionCode(d);
    assert.notEqual(v2, v);
    ecrire('data/tree.json', '{"a":1}');
    assert.notEqual(versionCode(d), v2);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

test("outil en cours : à jour, ancien, d'un autre dossier, ou un autre programme", async () => {
  const base = { treeVersion: '1_0', root: ROOT };
  const dire = (corps) => avecServeur(corps, (port) => outilEnCours(port, { version: 'v2' }));
  assert.equal(await dire({ ...base, version: 'v2' }), 'ajour');
  assert.equal(await dire({ ...base, version: 'v1' }), 'ancien');
  assert.equal(await dire(base), 'ancien', 'avant cette version, le serveur ne la donnait pas');
  assert.equal(await dire({ ...base, version: 'v2', root: path.join(ROOT, 'ailleurs') }), 'ancien');
  assert.equal(await dire({ bonjour: 1 }), 'autre');
  assert.equal(await dire(null), 'autre');
  const ferme = await avecServeur(base, (port) => port);
  assert.equal(await outilEnCours(ferme), 'libre');
});

test("l'ancien outil est arrêté et son port est libéré", { skip: process.platform !== 'win32' && 'Windows seulement' }, async () => {
  const code = "const s=require('http').createServer((q,r)=>r.end(JSON.stringify({root:'x',treeVersion:'1_0'})));const f=()=>s.listen(0,'127.0.0.1',()=>s.address().port>10080?console.log(s.address().port):s.close(f));f()";
  const p = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const port = Number(await new Promise((ok) => p.stdout.once('data', (d) => ok(String(d)))));
    assert.equal(await outilEnCours(port), 'ancien');
    assert.equal(await arreterOutil(port), true);
    assert.equal(await outilEnCours(port), 'libre');
    assert.equal(await arreterOutil(port), false, 'plus rien à arrêter');
  } finally {
    p.kill();
  }
});
