// Banc d'essai des outils MCP (S7) : le serveur MCP de src/mcp/tools.mjs branché, dans le même processus, sur les
// routes partagées (build-routes, search-routes) et un stockage de builds EN MÉMOIRE (aucun fichier de builds/ n'est
// lu ni écrit). Utilisé par test/outils-mcp.test.mjs ; utilisable aussi à la main :
//   const { appeler } = await ouvrirOutils(); console.log(await appeler('rechercher_passifs', { recherche: 'Vie' }));
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from '../src/mcp/tools.mjs';
import { loadData } from '../src/server/data.mjs';
import { nodePob } from '../src/server/pob.mjs';
import { BuildStore } from '../src/core/build-store.mjs';
import { buildRoutes, matchRoute } from '../src/core/build-routes.mjs';
import { searchRoutes } from '../src/core/search-routes.mjs';
import { makeGlossary } from '../src/core/glossary.mjs';

let donnees = null;

/** Stockage en mémoire (même interface que les fichiers builds/*.json). */
export function disqueMemoire() {
  const m = new Map();
  return {
    read: (n) => (m.has(n) ? JSON.parse(m.get(n)) : null),
    write: (n, o) => m.set(n, JSON.stringify(o)),
    remove: (n) => m.delete(n),
    has: (n) => m.has(n),
    names: () => [...m.keys()],
  };
}

/** lireGuide : (fichier du skill) => texte, pour brancher aussi guide_expert (absent par défaut). */
/** disque : stockage déjà rempli (disqueMemoire() + write), par exemple avec un build 0.5 à migrer. */
export async function ouvrirOutils({ pob = nodePob, lireGuide = null, disque = null, enLigne = false } = {}) {
  donnees ||= loadData();
  const data = donnees;
  const store = new BuildStore(data, disque || disqueMemoire());
  const glossary = makeGlossary(data);
  const commandes = [];
  const routes = [
    ...buildRoutes({ store, data, pob, extraState: () => ({ uiClients: 1 }) }),
    ...searchRoutes({ store, data, glossary }),
    ['post', '/api/ui', (req) => (commandes.push(req.body), { ok: true, uiClients: 1 })],
  ];
  const api = async (method, url, body) => {
    const u = new URL(url, 'http://outil.test');
    const hit = matchRoute(routes, method, u.pathname);
    if (!hit) throw new Error(`Route inconnue : ${method} ${u.pathname}`);
    const req = { params: hit.params, query: Object.fromEntries(u.searchParams), body: body === undefined ? {} : JSON.parse(JSON.stringify(body)) };
    const out = await hit.handler(req);
    return out === undefined ? {} : JSON.parse(JSON.stringify(out));
  };
  const serveur = createMcpServer({ api, interfaceUrl: 'http://localhost:4747', lireGuide, enLigne });
  const [cote1, cote2] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'banc-essai', version: '1.0.0' });
  await Promise.all([serveur.connect(cote1), client.connect(cote2)]);

  /** Appelle un outil ; renvoie { erreur, texte, json } (json si la réponse est du JSON). */
  async function appeler(nom, args = {}) {
    const r = await client.callTool({ name: nom, arguments: args });
    const texte = r.content?.map((c) => c.text).join('\n') ?? '';
    let json = null;
    try {
      json = JSON.parse(texte);
    } catch {}
    return { erreur: !!r.isError, texte, json };
  }
  const fermer = async () => {
    await client.close();
    await serveur.close();
  };
  return { appeler, client, data, store, commandes, fermer };
}
