// Comptes du site : le serveur (cloudflare/comptes.mjs, sur une vraie base SQLite) et les appareils (src/core/mon-compte.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { loadData } from '../src/server/data.mjs';
import { BuildStore, SANDBOX_ID } from '../src/core/build-store.mjs';
import { ErreurCompte, MonCompte } from '../src/core/mon-compte.mjs';
import { cleDuMotDePasse, defautMotDePasse, defautPseudo, LIMITES } from '../src/core/comptes-regles.mjs';
import { EspaceCompte, repondreComptes } from '../cloudflare/comptes.mjs';

const data = loadData();
const SITE = 'https://site.test';
const MDP = 'une phrase de passe';

/** Le Worker et ses espaces, un par pseudo, avec une horloge qu'on avance. */
function serveur() {
  const espaces = new Map();
  const s = { heure: Date.now(), panne: false, espaces, pendant: null, coupes: [] };
  const espace = (pseudo) => {
    if (!espaces.has(pseudo)) {
      const db = new DatabaseSync(':memory:');
      const e = new EspaceCompte({
        sql: (q, ...v) => db.prepare(q).all(...v),
        transaction: (fn) => {
          db.exec('BEGIN');
          try {
            const r = fn();
            db.exec('COMMIT');
            return r;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        },
        vider: () => {
          for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) db.exec(`DROP TABLE ${name}`);
        },
        maintenant: () => s.heure,
      });
      espaces.set(pseudo, Object.assign(e, { db }));
    }
    return espaces.get(pseudo);
  };
  s.demander = (action, corps, { temoin, method = 'POST', headers = {} } = {}) =>
    repondreComptes(new Request(`${SITE}/comptes/${action}`, { method, headers: { 'Content-Type': 'application/json', ...(temoin ? { Cookie: temoin } : {}), ...headers }, body: method === 'POST' ? JSON.stringify(corps) : undefined }), espace, async (jeton) => void s.coupes.push(jeton));
  return s;
}

/** Un navigateur : ses builds, sa connexion. */
function appareil(s) {
  const mem = new Map();
  const disque = {
    read: (n) => (mem.has(n) ? JSON.parse(mem.get(n)) : null),
    write: (n, o) => void mem.set(n, JSON.stringify(o)),
    remove: (n) => void mem.delete(n),
    has: (n) => mem.has(n),
    names: () => [...mem.keys()],
  };
  const store = new BuildStore(data, disque);
  const a = { store, disque, temoin: null, appels: 0, recus: [] };
  a.compte = new MonCompte({
    store,
    delai: 5,
    prevenir: (e) => a.recus.push(e),
    envoyer: async (action, corps) => {
      if (s.panne) throw new ErreurCompte(0, 'hors ligne');
      a.appels++;
      const r = await s.demander(action, corps, { temoin: a.temoin });
      const pose = r.headers.get('Set-Cookie');
      if (pose) a.temoin = pose.split(';')[0];
      const j = await r.json();
      await a.pendant?.(action);
      if (!r.ok) throw new ErreurCompte(r.status, j.error);
      return j;
    },
  });
  a.noms = () => store.list().map((b) => b.name).sort();
  a.niveau = (id, level) => {
    store.commit({ ...store.working(id), level });
    return store.validate(id);
  };
  return a;
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
/** Attend qu'un envoi automatique soit fini, au lieu d'une durée au hasard. */
async function jusqua(vrai, quoi) {
  for (let i = 0; i < 400; i++) {
    if (vrai()) return;
    await attendre(5);
  }
  assert.fail(`toujours pas : ${quoi}`);
}
/** Deux dates de modification ne tombent jamais sur la même milliseconde. */
const tic = () => attendre(3);

async function deuxAppareils() {
  const s = serveur();
  const [a, b] = [appareil(s), appareil(s)];
  const build = a.store.create({ name: 'Foudre', class: 'Sorceress', level: 60 });
  await a.compte.creer({ pseudo: 'Kami', motDePasse: MDP });
  await b.compte.entrer({ pseudo: 'kami', motDePasse: MDP });
  return { s, a, b, id: build.id };
}

test('pseudo et mot de passe : ce qui est accepté', () => {
  for (const p of ['Kami', 'Élodie_92', 'xX-pro-Xx', '  Kami ']) assert.equal(defautPseudo(p), null, p);
  for (const p of ['', 'ab', 'a'.repeat(21), 'deux mots', 'a@b.fr', '<b>x</b>']) assert.ok(defautPseudo(p), p);
  assert.equal(defautMotDePasse('huit car', 'Kami'), null);
  for (const m of ['', 'court', 'x'.repeat(201)]) assert.ok(defautMotDePasse(m, 'Kami'), m);
  assert.match(defautMotDePasse('Kamikazes', 'kamikazes'), /pseudo/);
});

test('la clé tirée du mot de passe : propre au pseudo, la même quelle que soit sa casse', async () => {
  const k = await cleDuMotDePasse('Kami', MDP);
  assert.match(k, /^[0-9a-f]{64}$/);
  assert.equal(await cleDuMotDePasse(' KAMI ', MDP), k);
  assert.notEqual(await cleDuMotDePasse('Kamo', MDP), k);
});

test('créer, se connecter, se tromper', async () => {
  const s = serveur();
  const cle = await cleDuMotDePasse('Kami', MDP);
  // pseudo inconnu : même réponse qu'un mauvais mot de passe, et rien n'est écrit
  const inconnu = await s.demander('entrer', { pseudo: 'Kami', cle });
  assert.equal(inconnu.status, 403);
  assert.equal(s.espaces.get('kami').db.prepare('SELECT COUNT(*) AS n FROM sqlite_master').get().n, 0);

  const r = await s.demander('creer', { pseudo: 'Kami', cle });
  assert.equal(r.status, 200);
  const pose = r.headers.get('Set-Cookie');
  for (const m of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/comptes']) assert.ok(pose.includes(m), m);
  assert.equal((await s.demander('creer', { pseudo: 'KAMI', cle })).status, 409);
  assert.equal((await s.demander('creer', { pseudo: 'autre', cle: MDP })).status, 400); // un mot de passe en clair n'est pas une clé

  assert.equal((await s.demander('entrer', { pseudo: 'kami', cle })).status, 200);
  const faux = await s.demander('entrer', { pseudo: 'kami', cle: 'f'.repeat(64) });
  assert.equal(faux.status, 403);
  assert.deepEqual(await faux.json(), await inconnu.json());
  // la base ne contient ni le mot de passe, ni la clé, ni la connexion
  const tout = JSON.stringify(['compte', 'connexions', 'builds'].map((t) => s.espaces.get('kami').db.prepare(`SELECT * FROM ${t}`).all()));
  for (const secret of [MDP, cle, pose.match(/\.([0-9a-f]{64})/)[1]]) assert.ok(!tout.includes(secret));
});

test('trop d\'erreurs : attente qui s\'allonge, même avec le bon mot de passe, puis tout revient', async () => {
  const s = serveur();
  const cle = await cleDuMotDePasse('Kami', MDP);
  await s.demander('creer', { pseudo: 'Kami', cle });
  const essai = async (c) => (await s.demander('entrer', { pseudo: 'Kami', cle: c })).status;
  const faux = 'f'.repeat(64);
  // envoyés tous ensemble, ils comptent tous
  assert.deepEqual((await Promise.all(Array.from({ length: 8 }, () => essai(faux)))).sort(), [403, 403, 403, 403, 403, 429, 429, 429]);
  assert.equal(await essai(cle), 429);
  s.heure += 61_000;
  assert.equal(await essai(faux), 403);
  s.heure += 61_000;
  assert.equal(await essai(cle), 429); // deux minutes cette fois
  s.heure += 61_000;
  assert.equal(await essai(cle), 200);
  assert.equal(await essai(faux), 403); // le compteur est reparti de zéro
  assert.equal(await essai(cle), 200);
});

test('demandes refusées : autre site, autre format, sans connexion', async () => {
  const s = serveur();
  const cle = await cleDuMotDePasse('Kami', MDP);
  const temoin = (await s.demander('creer', { pseudo: 'Kami', cle }, { headers: { Origin: SITE } })).headers.get('Set-Cookie').split(';')[0];
  const etat = async (...x) => (await s.demander(...x)).status;
  assert.equal(await etat('synchro', {}, { temoin }), 200);
  assert.equal(await etat('synchro', {}, { temoin, headers: { Origin: 'https://ailleurs.test' } }), 403);
  assert.equal(await etat('synchro', {}, { temoin, headers: { 'Content-Type': 'text/plain' } }), 403);
  assert.equal(await etat('synchro', {}, { temoin, method: 'GET' }), 405);
  assert.equal(await etat('synchro', {}), 401);
  assert.equal(await etat('synchro', {}, { temoin: temoin.replace(/.$/, (c) => (c === '0' ? '1' : '0')) }), 401);
  assert.equal(await etat('synchro', {}, { temoin: temoin.replace('compte=kami', 'compte=autre') }), 401);
  assert.equal(await etat('nimporte', {}, { temoin }), 404);
  assert.equal(await etat('synchro', { envois: 'x' }, { temoin }), 400);
  s.heure += 401 * 24 * 3600 * 1000;
  assert.equal(await etat('synchro', {}, { temoin }), 401);
});

test('un build enregistré arrive sur l\'autre appareil, ses changements et sa suppression aussi', async () => {
  const { a, b, id } = await deuxAppareils();
  assert.deepEqual(b.noms(), ['Foudre']);
  assert.deepEqual(b.store.get(id), a.store.get(id));
  assert.equal(b.compte.etat().nombre, 1);
  assert.equal(b.compte.etat().attente, 0);

  // tout seul après un changement, sans rien demander
  await tic();
  const calme = (x) => () => !x.compte.etat().attente && !x.compte.etat().enCours;
  a.niveau(id, 72);
  assert.equal(a.compte.etat().attente, 1);
  await jusqua(calme(a), 'le changement est parti tout seul');
  await b.compte.synchroniser();
  assert.equal(b.store.get(id).level, 72);

  // rien à dire : pas d'appel après une modification qui n'est pas validée
  const avant = a.appels;
  a.store.commit({ ...a.store.working(id), level: 73 });
  await attendre(40);
  assert.equal(a.appels, avant);
  await b.compte.synchroniser();
  assert.equal(b.store.get(id).level, 72);
  a.store.discard(id);

  b.store.remove(id);
  assert.equal(b.compte.etat().attente, 1);
  await jusqua(calme(b), 'la suppression est partie toute seule');
  await a.compte.synchroniser();
  assert.deepEqual(a.noms(), []);
  assert.equal(a.store.state.activeBuildId, SANDBOX_ID);
  assert.equal(a.compte.etat().nombre, 0);
});

test('changé des deux côtés : les deux versions sont gardées, partout', async () => {
  const { a, b, id } = await deuxAppareils();
  await tic();
  a.niveau(id, 80);
  await tic();
  b.niveau(id, 90);
  await a.compte.synchroniser();
  await b.compte.synchroniser();
  await a.compte.synchroniser();
  for (const x of [a, b]) {
    assert.deepEqual(x.noms(), ['Foudre', 'Foudre (version de cet appareil)']);
    assert.equal(x.store.get(id).level, 80);
    assert.equal(x.store.get(x.store.list().find((l) => l.id !== id).id).level, 90);
    assert.equal(x.compte.etat().attente, 0);
  }
});

test('modifications non validées ici, build changé ailleurs : elles deviennent un build à part', async () => {
  const { a, b, id } = await deuxAppareils();
  b.store.commit({ ...b.store.working(id), level: 91 });
  await tic();
  a.niveau(id, 80);
  await a.compte.synchroniser();
  await b.compte.synchroniser();
  assert.deepEqual(b.noms(), ['Foudre', 'Foudre (modifications non validées)']);
  assert.equal(b.store.hasDraft(id), false);
  assert.equal(b.store.get(id).level, 80);
  assert.equal(b.store.get(b.store.list().find((l) => l.id !== id).id).level, 91);
});

test('supprimé d\'un côté, changé de l\'autre : il reste', async () => {
  for (const premier of ['a', 'b']) {
    const { a, b, id } = await deuxAppareils();
    await tic();
    a.store.remove(id);
    b.niveau(id, 88);
    const ordre = premier === 'a' ? [a, b, a, b] : [b, a, b, a];
    for (const x of ordre) await x.compte.synchroniser();
    for (const x of [a, b]) {
      assert.deepEqual(x.noms(), ['Foudre'], premier);
      assert.equal(x.store.get(id).level, 88);
    }
  }
});

test('build changé, créé ou supprimé pendant l\'échange : rien ne se perd', async () => {
  const { a, b, id } = await deuxAppareils();
  await tic();
  a.niveau(id, 70);
  let neuf;
  a.pendant = async (action) => {
    if (action !== 'synchro' || neuf) return;
    await tic();
    a.niveau(id, 71);
    neuf = a.store.create({ name: 'Neuf', class: 'Monk' });
  };
  await a.compte.synchroniser();
  await b.compte.synchroniser();
  assert.deepEqual(b.noms(), ['Foudre', 'Neuf']);
  assert.equal(b.store.get(id).level, 71);

  // un build tout neuf, supprimé pendant son premier envoi, ne reste pas dans le compte
  const passager = a.store.create({ name: 'Passager', class: 'Monk' });
  a.pendant = async () => a.store.exists(passager.id) && a.store.remove(passager.id);
  await a.compte.synchroniser();
  await b.compte.synchroniser();
  assert.deepEqual(b.noms(), ['Foudre', 'Neuf']);
});

test('hors connexion : tout attend ici, puis part', async () => {
  const { s, a, b, id } = await deuxAppareils();
  s.panne = true;
  await tic();
  a.niveau(id, 77);
  const e = await a.compte.synchroniser();
  assert.equal(e.erreur, 'hors ligne');
  assert.equal(e.attente, 1);
  s.panne = false;
  assert.equal((await a.compte.synchroniser()).erreur, null);
  await b.compte.synchroniser();
  assert.equal(b.store.get(id).level, 77);
});

test('se déconnecter puis revenir : aucun double, aucun build effacé du compte', async () => {
  const { a, b, id } = await deuxAppareils();
  await a.compte.sortir();
  assert.equal(a.compte.etat().pseudo, null);
  assert.deepEqual(a.noms(), ['Foudre']);
  // pendant ce temps, l'autre appareil avance
  await tic();
  b.niveau(id, 95);
  await b.compte.synchroniser();
  await a.compte.entrer({ pseudo: 'Kami', motDePasse: MDP });
  assert.deepEqual(a.noms(), ['Foudre']);
  assert.equal(a.store.get(id).level, 95);

  // effacé ici pendant qu'on est déconnecté : il reste dans le compte et revient
  await a.compte.sortir();
  a.store.remove(id);
  await a.compte.entrer({ pseudo: 'Kami', motDePasse: MDP });
  assert.deepEqual(a.noms(), ['Foudre']);

  // ne rien laisser ici, sauf ce qui n'est pas enregistré
  const brouillon = a.store.create({ name: 'En cours', class: 'Monk', level: 10 });
  a.store.commit({ ...a.store.working(brouillon.id), level: 11 });
  const e = await a.compte.sortir({ retirer: true });
  assert.equal(e.restes, 1);
  assert.deepEqual(a.noms(), ['En cours']);
  await b.compte.synchroniser();
  assert.deepEqual(b.noms(), ['En cours', 'Foudre']);
});

test('un autre compte sur le même appareil : les builds d\'ici le rejoignent, ceux de l\'autre compte ne bougent pas', async () => {
  const { s, a, b, id } = await deuxAppareils();
  await a.compte.sortir();
  await a.compte.creer({ pseudo: 'Voisin', motDePasse: MDP });
  assert.equal(a.compte.etat().nombre, 1);
  a.store.remove(id);
  await a.compte.synchroniser();
  assert.equal(a.compte.etat().nombre, 0);
  await b.compte.synchroniser();
  assert.deepEqual(b.noms(), ['Foudre']);
  assert.equal(s.espaces.size, 2);
});

test('changer de mot de passe ferme les autres connexions ; supprimer le compte efface tout, sauf ici', async () => {
  const { s, a, b, id } = await deuxAppareils();
  await assert.rejects(a.compte.changerMotDePasse({ actuel: 'pas le bon', nouveau: 'un nouveau secret' }), /actuel/);
  await assert.rejects(a.compte.changerMotDePasse({ actuel: MDP, nouveau: 'court' }), /court/);
  await a.compte.changerMotDePasse({ actuel: MDP, nouveau: 'un nouveau secret' });
  assert.equal((await a.compte.synchroniser()).erreur, null);
  const e = await b.compte.synchroniser();
  assert.equal(e.expire, true);
  assert.equal(e.pseudo, 'Kami');
  assert.deepEqual(b.noms(), ['Foudre']);
  await assert.rejects(b.compte.entrer({ pseudo: 'Kami', motDePasse: MDP }), /incorrect/);
  await tic();
  b.niveau(id, 66); // sans connexion, il attend
  await b.compte.entrer({ pseudo: 'Kami', motDePasse: 'un nouveau secret' });
  await a.compte.synchroniser();
  assert.deepEqual(a.noms(), ['Foudre']);
  assert.equal(a.store.get(id).level, 66);

  await assert.rejects(a.compte.supprimer({ motDePasse: MDP }), /incorrect/);
  await a.compte.supprimer({ motDePasse: 'un nouveau secret' });
  assert.equal(a.compte.etat().pseudo, null);
  assert.deepEqual(a.noms(), ['Foudre']);
  assert.equal(s.espaces.get('kami').compte(), null);
  assert.equal((await b.compte.synchroniser()).expire, true);
  await a.compte.creer({ pseudo: 'Kami', motDePasse: MDP }); // le pseudo est de nouveau libre
  assert.equal(a.compte.etat().nombre, 1);
});

test('build trop gros ou compte plein : dit une fois, sans insister, et le reste passe', async () => {
  const { a, b } = await deuxAppareils();
  const gros = a.store.create({ name: 'Gros', class: 'Monk' });
  a.store.save({ ...a.store.get(gros.id), notes: 'x'.repeat(LIMITES.octetsParBuild) });
  a.store.create({ name: 'Petit', class: 'Monk' });
  const e = await a.compte.synchroniser();
  assert.deepEqual(e.refus.map((r) => [r.nom, r.raison]), [['Gros', 'taille']]);
  assert.equal(e.attente, 0);
  const avant = a.appels;
  await a.compte.synchroniser();
  assert.equal(a.appels, avant + 1);
  await b.compte.synchroniser();
  assert.deepEqual(b.noms(), ['Foudre', 'Petit']);
  // allégé, il part
  await tic();
  a.store.save({ ...a.store.get(gros.id), notes: '' });
  assert.deepEqual((await a.compte.synchroniser()).refus, []);

  for (let i = 0; i < LIMITES.builds; i++) a.disque.write(`n${i}`, { ...a.store.get(gros.id), id: `n${i}`, name: `N${i}` });
  const plein = await a.compte.synchroniser();
  assert.equal(plein.nombre, LIMITES.builds);
  assert.equal(plein.refus.length, 3);
  assert.equal(plein.refus[0].raison, 'nombre');
});

// ------------------------------------------------------------ le lien de l'IA
test('le lien de l\'IA est celui du compte : le même sur tous les appareils', async () => {
  const { s, a, b } = await deuxAppareils();
  assert.deepEqual(await a.compte.lienIA({}), { jeton: null, actif: false }); // rien tant qu'on ne l'a pas demandé
  const { jeton, actif } = await a.compte.lienIA({ agir: 'activer' });
  assert.match(jeton, /^[0-9a-f]{32}$/);
  assert.equal(actif, true);
  assert.deepEqual(await b.compte.lienIA({ agir: 'lire' }), { jeton, actif: true });
  assert.deepEqual(await b.compte.lienIA({ agir: 'activer' }), { jeton, actif: true });
  assert.deepEqual(s.coupes, []);

  // coupé, puis remis : c'est le même, rien à recoller dans l'IA
  assert.deepEqual(await b.compte.lienIA({ agir: 'desactiver' }), { jeton, actif: false });
  assert.deepEqual(await a.compte.lienIA({ agir: 'lire' }), { jeton, actif: false });
  assert.deepEqual(s.coupes, [jeton]);
  assert.deepEqual(await a.compte.lienIA({ agir: 'activer' }), { jeton, actif: true });

  // changé : l'ancien est coupé partout
  const neuf = await a.compte.lienIA({ agir: 'changer' });
  assert.notEqual(neuf.jeton, jeton);
  assert.deepEqual(await b.compte.lienIA({}), neuf);
  assert.deepEqual(s.coupes, [jeton, jeton]);
  await assert.rejects(a.compte.lienIA({ agir: 'nimporte' }), /incomplète/);

  // un autre compte a le sien
  await b.compte.sortir();
  await b.compte.creer({ pseudo: 'Voisin', motDePasse: MDP });
  assert.notEqual((await b.compte.lienIA({ agir: 'activer' })).jeton, neuf.jeton);
});

test('le lien déjà donné par un navigateur est repris par le compte, sauf s\'il en a un', async () => {
  const { a, b } = await deuxAppareils();
  const [duPC, duTel] = ['a'.repeat(32), 'b'.repeat(32)];
  assert.deepEqual(await a.compte.lienIA({ agir: 'lire', jeton: 'pas un lien' }), { jeton: null, actif: false });
  assert.deepEqual(await a.compte.lienIA({ agir: 'lire', jeton: duPC }), { jeton: duPC, actif: true });
  assert.deepEqual(await b.compte.lienIA({ agir: 'lire', jeton: duTel }), { jeton: duPC, actif: true });
  assert.deepEqual(await b.compte.lienIA({ agir: 'activer', jeton: duTel }), { jeton: duPC, actif: true });
});

test('déconnecté, plus de lien ; mot de passe changé ou compte supprimé : les pages reliées sont coupées', async () => {
  const { s, a, b } = await deuxAppareils();
  const { jeton } = await a.compte.lienIA({ agir: 'activer' });
  await a.compte.changerMotDePasse({ actuel: MDP, nouveau: 'un nouveau secret' });
  assert.deepEqual(s.coupes, [jeton]);
  assert.equal((await a.compte.lienIA({})).jeton, jeton); // toujours le même
  await assert.rejects(b.compte.lienIA({}), /plus connecté/);
  assert.equal(b.compte.etat().expire, true);
  assert.equal(await b.compte.lienIA({}), null); // on ne redemande pas pour rien

  await a.compte.supprimer({ motDePasse: 'un nouveau secret' });
  assert.deepEqual(s.coupes, [jeton, jeton]);
  assert.equal(await a.compte.lienIA({}), null);
  await a.compte.creer({ pseudo: 'Kami', motDePasse: MDP });
  assert.deepEqual(await a.compte.lienIA({}), { jeton: null, actif: false });
  await a.compte.sortir();
  assert.equal(await a.compte.lienIA({ agir: 'activer' }), null);
});
