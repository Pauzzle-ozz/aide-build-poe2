// Version en ligne (Cloudflare) : pas de serveur pour les builds. L'API tourne directement dans
// le navigateur, avec les mêmes routes que le serveur local (src/core/build-routes.mjs et
// src/core/search-routes.mjs), et les builds de chaque visiteur sont gardés dans la mémoire de SON
// navigateur (localStorage). Ce qui passe par le Worker Cloudflare (cloudflare/worker.mjs) : les icônes
// de poe2db (/img), les liens de partage PoB (/api/pob-url), le relais vers l'IA du visiteur (web/src/web/ia.js) et,
// si le visiteur s'est créé un compte, une copie de ses builds enregistrés (/comptes, src/core/mon-compte.mjs) ; et les prix du
// marché (/marche, src/core/marche-routes.mjs).
import { BuildStore } from '@core/build-store.mjs';
import { idVrai } from '@core/essai-id.mjs';
import { buildRoutes, matchRoute } from '@core/build-routes.mjs';
import { fichierDiscussion } from '@core/discussion.mjs';
import { searchRoutes } from '@core/search-routes.mjs';
import { makeGlossary } from '@core/glossary.mjs';
import { indexData } from '@core/data-index.mjs';
import { pobSourceUrl } from '@core/pob-source.mjs';
import { estBuild05 } from '@core/migration.mjs';
import { indexerMonde } from '@core/monde.mjs';
import { INDISPONIBLE, marcheRoutes } from '@core/marche-routes.mjs';
import { dater } from '@core/marche.mjs';
import { CHEMIN as MON_COMPTE, ErreurCompte, HORS_LIGNE, MEMOIRE, mesRoutes, MonCompte } from '@core/mon-compte.mjs';

const PREFIX = 'aide-build-poe2:';

// Builds de test publiés par erreur le 15/11/2026 (proposés en exemple à la première visite) :
// on les retire des navigateurs qui les ont reçus, s'ils n'ont pas été modifiés depuis.
const ANCIENS_EXEMPLES = {
  '34mdk7ubhqtg': '2026-11-15T01:00:33.123Z',
  d9druh09hqs5: '2026-11-15T01:00:43.365Z',
  qjvmjdsghqt4: '2026-11-15T01:00:39.103Z',
  yi28ec8fhqsr: '2026-11-15T01:01:11.593Z',
};
function retirerAnciensExemples(disk) {
  for (const [id, updatedAt] of Object.entries(ANCIENS_EXEMPLES)) {
    try {
      if (disk.read(id)?.updatedAt === updatedAt && !disk.has(`_brouillon-${id}`)) disk.remove(id);
    } catch {}
  }
}

// ------------------------------------------------------------ mémoire du navigateur
function browserDisk() {
  let ls = null;
  try {
    ls = window.localStorage;
    ls.setItem(`${PREFIX}_test`, '1');
    ls.removeItem(`${PREFIX}_test`);
  } catch {
    ls = null;
  }
  if (!ls) {
    // stockage bloqué (navigation privée stricte, cookies refusés…) : on garde en mémoire le temps de la visite
    const mem = new Map();
    return {
      persistent: false,
      read: (n) => (mem.has(n) ? JSON.parse(mem.get(n)) : null),
      write: (n, o) => void mem.set(n, JSON.stringify(o)),
      remove: (n) => void mem.delete(n),
      has: (n) => mem.has(n),
      names: () => [...mem.keys()],
    };
  }
  return {
    persistent: true,
    read(n) {
      const s = ls.getItem(PREFIX + n);
      return s == null ? null : JSON.parse(s);
    },
    write(n, o) {
      try {
        ls.setItem(PREFIX + n, JSON.stringify(o));
      } catch {
        throw new Error('La mémoire du navigateur est pleine : téléchargez une sauvegarde (Mes builds), puis supprimez des builds pour faire de la place.');
      }
    },
    remove: (n) => ls.removeItem(PREFIX + n),
    has: (n) => ls.getItem(PREFIX + n) != null,
    names() {
      const out = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k?.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
      }
      return out;
    },
  };
}

// ------------------------------------------------------------ fichiers de données (chargés une seule fois)
const files = new Map();
/** Fichier JSON statique (data/*.json, assets/sprites.json), partagé avec l'interface : un seul téléchargement */
export function fetchJson(path) {
  if (!files.has(path)) {
    files.set(
      path,
      fetch(path).then((r) => {
        if (!r.ok) throw new Error(`Impossible de charger ${path} (HTTP ${r.status})`);
        return r.json();
      }),
    );
    files.get(path).catch(() => files.delete(path)); // la prochaine demande réessaiera
  }
  return files.get(path);
}

// ------------------------------------------------------------ codes Path of Building
async function through(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
function fromBase64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const browserPob = {
  async decode(code) {
    let bytes;
    try {
      bytes = fromBase64(String(code).trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'));
    } catch {
      throw new Error("Code PoB invalide : collez le code d'export complet, ou un lien pobb.in / poe.ninja.");
    }
    for (const format of ['deflate', 'deflate-raw']) {
      try {
        return new TextDecoder().decode(await through(bytes, new DecompressionStream(format)));
      } catch {}
    }
    throw new Error("Code PoB invalide : collez le code d'export complet, ou un lien pobb.in / poe.ninja.");
  },
  async encode(xml) {
    return toBase64(await through(new TextEncoder().encode(xml), new CompressionStream('deflate'))).replace(/\+/g, '-').replace(/\//g, '_');
  },
  async resolveInput(input) {
    const url = pobSourceUrl(input);
    if (!url) return String(input).trim();
    const r = await fetch(`/api/pob-url?u=${encodeURIComponent(String(input).trim())}`);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      throw new Error(j.error || `Impossible de récupérer ${url} (HTTP ${r.status})`);
    }
    return (await r.text()).trim();
  },
};

// ------------------------------------------------------------ notifications (remplacent le WebSocket du serveur local)
const listeners = new Set();
function dispatch(msg) {
  const s = JSON.stringify(msg);
  // comme un message réseau : copie neuve, reçue après la réponse en cours
  setTimeout(() => {
    for (const fn of listeners) fn(JSON.parse(s));
  }, 0);
}
export async function subscribe(fn) {
  await init();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ------------------------------------------------------------ compte du site
/** La connexion est gardée par le navigateur, hors de portée des scripts : rien à ranger ici. */
async function envoyerAuCompte(action, corps) {
  const body = JSON.stringify(corps);
  let r;
  try {
    // petit envoi : il part même si la page se ferme juste après
    r = await fetch(`/comptes/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 50000 });
  } catch {
    throw new ErreurCompte(0, HORS_LIGNE);
  }
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new ErreurCompte(r.status, j?.error || 'Les comptes ne répondent pas pour le moment. Réessayez dans quelques minutes.');
  return j;
}
/** Un seul onglet à la fois échange avec le compte. */
const unSeulOnglet = (fn) => (navigator.locks ? navigator.locks.request(`${PREFIX}compte`, fn) : fn());

// ------------------------------------------------------------ prix du marché (functions/marche.js)
async function lirePrix({ type, ligue }) {
  const r = await fetch(`/marche?${new URLSearchParams({ type, ...(ligue ? { ligue } : {}) })}`).catch(() => null);
  if (!r?.ok) throw new Error(INDISPONIBLE);
  const du = Date.parse(r.headers.get('X-Prix-Du'));
  return dater(await r.json(), du ? (Date.now() - du) / 1000 : 0);
}
let fichierMarche = null;
const lireMarche = () => (fichierMarche ??= fetchJson('/data/marche.json').catch((e) => { fichierMarche = null; throw e; }));

// ------------------------------------------------------------ démarrage
let ready = null;
function init() {
  ready ??= (async () => {
    const noms = ['tree', 'gems', 'bases', 'mods', 'stat-texts', 'socketables', 'uniques', 'artisanat', 'monstres', 'translations', 'glossary'];
    const [tree, gems, bases, mods, statTexts, socketables, uniques, artisanat, monstres, translations, glossaryData] = await Promise.all(noms.map((n) => fetchJson(`/data/${n}.json`)));
    const data = indexData({ tree, gems, objets: { bases, mods, statTexts, socketables, uniques, artisanat }, monstres, translations, glossary: glossaryData });
    const glossary = makeGlossary(data);
    const disk = browserDisk();
    const firstVisit = !disk.has('_etat');
    retirerAnciensExemples(disk);
    // builds enregistrés avec l'outil 0.5 : l'instantané 0.5 (≈ 150 Ko) n'est téléchargé que s'il y en a
    data.chargerMigration05 = async () => {
      data.migration05 ||= await fetchJson('/data/migration-0.5.json');
    };
    // façon d'obtenir et d'améliorer chaque objet : téléchargée quand Claude cherche un objet ou une gemme
    data.chargerObtention = async () => {
      const lire = async (n) => { data.objets[n] ||= await fetchJson(`/data/${n}.json`); };
      await Promise.all([lire('obtention'), lire('ameliorations')]);
    };
    // zones du jeu : pour dire à Claude les récompenses de quête de chaque étape
    data.chargerMonde = async () => {
      data.monde ||= indexerMonde(await fetchJson('/data/monde.json').catch(() => null));
    };
    // tables du moteur de calcul : l'interface les a d'ordinaire déjà chargées
    data.chargerCalcul = async () => {
      const [lignes, base, aptitudes] = await Promise.all(['lignes', 'base', 'aptitudes'].map((n) => fetchJson(`/data/calc/${n}.json`)));
      return { lignes: lignes.lignes, base, aptitudes };
    };
    const ancien = (n) => {
      try {
        return estBuild05(disk.read(n));
      } catch {
        return false;
      }
    };
    if (disk.names().some(ancien)) await data.chargerMigration05();
    const store = new BuildStore(data, disk);
    store.on('build', ({ build, source }) => dispatch({ type: 'build', build, source }));
    store.on('list', (list) => dispatch({ type: 'list', list }));
    store.on('active', (id) => dispatch({ type: 'active', activeBuildId: id }));
    store.on('discussion', (d) => dispatch({ type: 'discussion', ...d }));
    const compte = new MonCompte({ store, envoyer: envoyerAuCompte, verrou: unSeulOnglet, prevenir: (etat) => dispatch({ type: 'compte', etat }) });

    // builds modifiés dans un autre onglet : on rafraîchit la liste (et le build ouvert s'il est concerné)
    window.addEventListener('storage', (e) => {
      if (!e.key?.startsWith(PREFIX)) return;
      const name = e.key.slice(PREFIX.length);
      const active = store.state.activeBuildId;
      try {
        if (name === MEMOIRE) return dispatch({ type: 'compte', etat: compte.etat() });
        if (name.startsWith(fichierDiscussion(''))) return dispatch({ type: 'discussion', cle: name.slice(fichierDiscussion('').length) });
        dispatch({ type: 'list', list: store.list() });
        // le build ouvert, ou celui dont on regarde l'essai
        for (const id of new Set([active, idVrai(active)])) {
          if (store.exists(id) && [store.key(id), `_brouillon-${id}`].includes(name)) dispatch({ type: 'build', build: store.working(id), source: 'onglet' });
        }
      } catch {}
    });

    const routes = [
      ...buildRoutes({ store, data, pob: browserPob, extraState: () => ({ web: true, firstVisit, persistent: disk.persistent, uiClients: 1 }) }),
      ...searchRoutes({ store, data, glossary }),
      ...mesRoutes(compte),
      ['post', `${MON_COMPTE}/lien`, (req) => compte.lienIA(req.body)], // seulement en ligne : l'outil local a son propre serveur MCP
      ...marcheRoutes({ store, data, lire: lirePrix, lireIds: async () => (await lireMarche()).ids, lireNoms: async () => (await lireMarche()).noms }),
      // commandes d'interface envoyées par Claude (centrer l'arbre, ouvrir une page, afficher un message)
      ['post', '/api/ui', (req) => {
        dispatch({ type: 'ui', ...(req.body || {}) });
        return { ok: true, uiClients: 1 };
      }],
    ];
    return { store, routes };
  })();
  return ready;
}

/** Équivalent d'un appel HTTP au serveur local */
export async function request(method, url, body) {
  const u = new URL(url, location.origin);
  if (!u.pathname.startsWith('/api/')) {
    if (method !== 'GET') throw new Error(`Requête impossible : ${method} ${u.pathname}`);
    return fetchJson(u.pathname + u.search);
  }
  const { routes } = await init();
  const hit = matchRoute(routes, method, u.pathname);
  if (!hit) throw new Error(`Fonction indisponible dans la version en ligne (${method} ${u.pathname}).`);
  // copies JSON à l'aller et au retour, comme à travers le réseau : l'interface ne partage aucun objet avec le stockage
  const req = { params: hit.params, query: Object.fromEntries(u.searchParams), body: body === undefined ? {} : JSON.parse(JSON.stringify(body)) };
  const out = await hit.handler(req);
  return out === undefined ? {} : JSON.parse(JSON.stringify(out));
}
