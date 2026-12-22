// Connexion directe au compte Path of Exile (src/server/compte-poe.mjs), contre un faux serveur : aucune requête ne
// part vers le vrai site. Le faux serveur vérifie ce que la documentation demande (PKCE, droits, en-têtes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { loadData } from '../src/server/data.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';
import { createApp } from '../src/server/app.mjs';
import { APPLICATION, CHEMIN_RETOUR, attenteDemandee, creerCompte } from '../src/server/compte-poe.mjs';
import { empreinteNom } from '../src/server/echanges.mjs';
import { disqueMemoire } from './outils-mcp.mjs';
import { reponsePoe } from './reponse-poe.mjs';

const data = loadData();
const graph = data.graph;
const { builds } = chargerReference(data);
const avecObjets = builds.find((b) => Object.keys(b.items).length > 2);
const application = { id: 'outil-essai', contact: 'essai@example.invalid', version: '9' };
const RETOUR = `http://127.0.0.1:4747${CHEMIN_RETOUR}`;

/** Faux Path of Exile. */
function fauxSite({ personnage = reponsePoe({ ...avecObjets, name: 'Zoé_Lame' }, data) } = {}) {
  const s = { appels: [], jetons: new Set(), codes: new Map(), suites: new Set(), n: 0, entetes: {}, panne: null };
  const json = (statut, corps) => new Response(JSON.stringify(corps), { status: statut, headers: { 'Content-Type': 'application/json', ...s.entetes } });
  const jeton = () => {
    const acces = `acces-${++s.n}`;
    const suite = `suite-${s.n}`;
    s.jetons.add(acces);
    s.suites.add(suite);
    return json(200, { access_token: acces, refresh_token: suite, expires_in: 36000, token_type: 'bearer', scope: 'account:characters', username: 'Joueur#1234' });
  };
  s.demander = async (url, options = {}) => {
    const u = new URL(url);
    s.appels.push(`${options.method || 'GET'} ${u.host}${decodeURIComponent(u.pathname)}`);
    assert.match(options.headers['User-Agent'], /^OAuth outil-essai\/9 \(contact: essai@example\.invalid\)$/);
    if (s.panne) return s.panne();
    if (u.pathname === '/oauth/token') {
      const c = new URLSearchParams(options.body);
      assert.equal(c.get('client_id'), 'outil-essai');
      assert.equal(c.has('client_secret'), false, 'un client public n\'a pas de secret');
      if (c.get('grant_type') === 'refresh_token') return s.suites.delete(c.get('refresh_token')) ? jeton() : json(400, { error: 'invalid_grant' });
      const defi = s.codes.get(c.get('code'));
      s.codes.delete(c.get('code'));
      const bon = defi && c.get('redirect_uri') === RETOUR.replace(':4747', `:${defi.port}`) && crypto.createHash('sha256').update(c.get('code_verifier')).digest('base64url') === defi.defi;
      return bon ? jeton() : json(400, { error: 'invalid_grant' });
    }
    const porte = /^Bearer (.+)$/.exec(options.headers.Authorization || '')?.[1];
    if (!s.jetons.has(porte)) return json(401, { error: 'invalid_token' });
    if (u.pathname === '/character/poe2') {
      return json(200, { characters: [
        { name: 'Ancien', class: 'Witch', level: 90, league: 'Standard' },
        { name: 'Zoé_Lame', class: personnage.character.class, level: personnage.character.level, league: 'Standard', current: true },
        { name: 'Parti', class: 'Witch', level: 2, deleted: true },
      ] });
    }
    if (decodeURIComponent(u.pathname) === '/character/poe2/Zoé_Lame') return json(200, personnage);
    if (u.pathname === '/character/poe2/Vide') return json(200, { character: null });
    return json(404, { error: { code: 1, message: 'Resource not found' } });
  };
  /** Le joueur accepte sur la page officielle : renvoie ce que le site ajoute à l'adresse de retour. */
  s.accepter = (adresse) => {
    const u = new URL(adresse);
    assert.equal(u.origin + u.pathname, 'https://www.pathofexile.com/oauth/authorize');
    const q = u.searchParams;
    assert.equal(q.get('client_id'), 'outil-essai');
    assert.equal(q.get('response_type'), 'code');
    assert.equal(q.get('scope'), 'account:characters', 'seulement la lecture des personnages');
    assert.equal(q.get('code_challenge_method'), 'S256');
    const retour = new URL(q.get('redirect_uri'));
    assert.equal(retour.hostname, '127.0.0.1');
    const code = `code-${++s.n}`;
    s.codes.set(code, { defi: q.get('code_challenge'), port: retour.port });
    return { code, state: q.get('state') };
  };
  return s;
}
async function connecter(options = {}) {
  const site = fauxSite();
  let heure = Date.parse('2026-12-22T12:00:00Z');
  const compte = creerCompte({ graph, application, demander: site.demander, maintenant: () => heure, ...options });
  await compte.retour(site.accepter(compte.connexion({ retour: RETOUR, origine: 'http://localhost:4747' })));
  return { site, compte, avancer: (s) => (heure += s * 1000) };
}

test('sans identifiant, rien n\'est proposé et rien n\'est envoyé', async () => {
  assert.deepEqual({ id: APPLICATION.id, contact: APPLICATION.contact }, { id: '', contact: '' }, 'à remplir avec notre propre identifiant, jamais celui d\'un autre outil');
  const site = fauxSite();
  const compte = creerCompte({ graph, demander: site.demander });
  assert.deepEqual(compte.etat(), { possible: false, connecte: false, refusee: false, compte: null });
  assert.throws(() => compte.connexion({ retour: RETOUR, origine: '' }), /passez par Path of Building/);
  await assert.rejects(compte.personnages(), /identifiant/);
  await assert.rejects(compte.personnage('X'), /identifiant/);
  assert.deepEqual(site.appels, []);
});

test('connexion, liste des personnages, personnage entier, déconnexion', async () => {
  const { site, compte } = await connecter();
  assert.deepEqual(compte.etat(), { possible: true, connecte: true, refusee: false, compte: 'Joueur#1234' });
  const liste = await compte.personnages();
  assert.deepEqual(liste.map((p) => p.nom), ['Zoé_Lame', 'Ancien'], 'celui qu\'on joue d\'abord, sans les personnages supprimés');
  assert.equal(liste[0].personnage, empreinteNom('Zoé_Lame'));
  assert.equal(liste[0].classe, avecObjets.class);
  const p = await compte.personnage('Zoé_Lame');
  assert.equal(p.personnage.name, 'Zoé_Lame');
  assert.equal(p.empreinte, empreinteNom('Zoé_Lame'));
  await assert.rejects(compte.personnage('Inconnu'), /ne trouve pas/);
  await assert.rejects(compte.personnage('Vide'), /n'a pas donné/);
  assert.ok(!JSON.stringify(compte.etat()).includes('acces-'), 'le jeton ne sort pas');
  const avant = site.appels.length;
  compte.deconnexion();
  await assert.rejects(compte.personnages(), /connectez-vous à nouveau/);
  assert.equal(site.appels.length, avant);
});

test('retour refusé : sans demande, avec un autre state, deux fois, trop tard, ou refus du joueur', async () => {
  const site = fauxSite();
  let heure = 0;
  const compte = creerCompte({ graph, application, demander: site.demander, maintenant: () => heure });
  const demander = () => site.accepter(compte.connexion({ retour: RETOUR, origine: 'http://localhost:4747' }));
  await assert.rejects(compte.retour({ code: 'x', state: 'y' }), /pas été demandée/);
  const r = demander();
  for (const state of [`${r.state.slice(0, -1)}é`, ['a', 'b'], undefined]) await assert.rejects(compte.retour({ ...r, state }), /pas été demandée/);
  const tard = demander();
  heure += 11 * 60 * 1000;
  await assert.rejects(compte.retour(tard), /trop attendu/);
  assert.deepEqual(site.appels, [], 'aucun code échangé');
  assert.equal(await compte.retour({ state: demander().state, error: 'access_denied' }), 'http://localhost:4747');
  assert.equal(compte.etat().refusee, true);
  const bon = demander();
  await assert.rejects(compte.retour({ code: 'x', state: 'y' }), /pas été demandée/, 'une fausse réponse n\'annule pas la vraie');
  await compte.retour(bon);
  await assert.rejects(compte.retour(bon), /pas été demandée/, 'une demande ne sert qu\'une fois');
  assert.deepEqual([compte.etat().refusee, compte.etat().connecte], [false, true]);
});

test('jeton expiré ou refusé : renouvelé une fois, puis on redemande de se connecter', async () => {
  const { site, compte, avancer } = await connecter();
  avancer(11 * 3600);
  assert.equal((await compte.personnages()).length, 2);
  site.jetons.clear(); // refusé avant l'heure
  assert.equal((await compte.personnages()).length, 2);
  site.jetons.clear();
  site.suites.clear();
  await assert.rejects(compte.personnages(), /connectez-vous à nouveau/);
  assert.equal(compte.etat().connecte, false);
});

test('limites de Path of Exile : on attend le temps demandé, sans renvoyer de requête', async () => {
  const { site, compte, avancer } = await connecter();
  site.entetes = { 'X-Rate-Limit-Rules': 'Account', 'X-Rate-Limit-Account': '2:10:60', 'X-Rate-Limit-Account-State': '2:10:0' };
  await compte.personnages();
  const avant = site.appels.length;
  await assert.rejects(compte.personnages(), /réessayez dans 10 s/);
  assert.equal(site.appels.length, avant);
  avancer(10);
  site.entetes = {};
  site.panne = () => new Response('{}', { status: 429, headers: { 'Retry-After': '30' } });
  await assert.rejects(compte.personnages(), /réessayez dans 30 s/);
  site.panne = null;
  avancer(29);
  await assert.rejects(compte.personnages(), /réessayez dans 1 s/);
  avancer(1);
  assert.equal((await compte.personnages()).length, 2);
  const h = (o) => attenteDemandee(new Headers(o));
  assert.equal(h({}), 0);
  assert.equal(h({ 'X-Rate-Limit-Rules': 'Ip,Account', 'X-Rate-Limit-Ip': '45:60:120,180:1800:600', 'X-Rate-Limit-Ip-State': '3:60:0,180:1800:0', 'X-Rate-Limit-Account': '5:10:60', 'X-Rate-Limit-Account-State': '1:10:0' }), 1800);
  assert.equal(h({ 'X-Rate-Limit-Rules': 'Ip', 'X-Rate-Limit-Ip': '45:60:120', 'X-Rate-Limit-Ip-State': '46:60:90' }), 90);
});

test('panne : un message clair, et la connexion est gardée', async () => {
  const { site, compte } = await connecter();
  site.panne = () => { throw new TypeError('fetch failed'); };
  await assert.rejects(compte.personnages(), /ne répond pas/);
  site.panne = () => new Response('<html>', { status: 502 });
  await assert.rejects(compte.personnages(), /erreur \(502\)/);
  site.panne = () => new Response('{}', { status: 403 });
  await assert.rejects(compte.personnages(), /n'a pas donné le droit/);
  site.panne = null;
  assert.equal((await compte.personnages()).length, 2);
});

test('dans l\'outil : de la connexion au build, puis la mise à jour ; un autre site ne peut rien demander', async () => {
  const site = fauxSite();
  const { app, store } = await createApp({ disque: disqueMemoire(), compte: creerCompte({ graph, application, demander: site.demander }) });
  const serveur = http.createServer(app);
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const { port } = serveur.address();
  const appel = (methode, url, corps, entetes = {}) => new Promise((ok, non) => {
    const r = http.request({ host: '127.0.0.1', port, method: methode, path: url, headers: { ...(corps ? { 'Content-Type': 'application/json' } : {}), ...entetes } }, (res) => {
      let s = '';
      res.setEncoding('utf8').on('data', (d) => (s += d)).on('end', () => ok({ statut: res.statusCode, vers: res.headers.location, texte: s, corps: /^[[{]/.test(s) ? JSON.parse(s) : null }));
    });
    r.on('error', non);
    r.end(corps ? JSON.stringify(corps) : undefined);
  });
  try {
    for (const [m, u] of [['GET', 'etat'], ['POST', 'connexion'], ['GET', 'personnages'], ['GET', 'personnage?nom=X'], ['POST', 'deconnexion']]) {
      for (const h of [{ Origin: 'https://exemple.com' }, { 'Sec-Fetch-Site': 'cross-site' }, { Host: 'exemple.com' }]) assert.equal((await appel(m, `/api/compte/${u}`, null, h)).statut, 403, `${m} ${u}`);
    }
    assert.equal((await appel('GET', `${CHEMIN_RETOUR}?code=a&state=b`, null, { Host: 'exemple.com' })).statut, 403);
    assert.equal((await appel('GET', `${CHEMIN_RETOUR}?code=a&state=b`)).statut, 400);

    const { corps } = await appel('POST', '/api/compte/connexion', {}, { Host: `localhost:${port}` });
    const fin = await appel('GET', `${CHEMIN_RETOUR}?${new URLSearchParams(site.accepter(corps.url))}`, null, { 'Sec-Fetch-Site': 'cross-site' });
    assert.deepEqual([fin.statut, fin.vers], [303, `http://localhost:${port}/#/importer`], 'retour sur la page d\'import');
    const liste = (await appel('GET', '/api/compte/personnages')).corps;
    const recu = (await appel('GET', `/api/compte/personnage?nom=${encodeURIComponent(liste[0].nom)}`)).corps;
    const importe = (await appel('POST', '/api/personnage/import', recu)).corps;
    assert.equal(importe.build.name, 'Zoé_Lame');
    assert.deepEqual(importe.warnings, []);
    assert.deepEqual(store.get(importe.build.id).pob, { personnage: empreinteNom('Zoé_Lame'), modifieLe: recu.modifieLe });
    // le même personnage, un niveau plus haut : mis à jour en brouillon, l'identité reste
    recu.personnage.level += 1;
    const maj = (await appel('POST', '/api/personnage/import', { ...recu, dans: importe.build.id })).corps;
    assert.deepEqual([maj.build.id, maj.build.level, !!maj.build.pending], [importe.build.id, importe.build.level + 1, true]);
    assert.equal((await appel('POST', '/api/personnage/import', { personnage: { name: 'X' } })).statut, 400);
  } finally {
    await new Promise((ok) => serveur.close(ok));
  }
});
