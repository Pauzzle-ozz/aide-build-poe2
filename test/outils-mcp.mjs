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
import { marcheRoutes } from '../src/core/marche-routes.mjs';
import { lireIdsMarche, lireNomsMarche } from '../src/server/marche.mjs';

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

/** Des réponses de la forme de celles de poe.ninja : aucun test ne va sur Internet. */
export async function fauxPrix({ type, ligue }) {
  if (type === 'ligues') return ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore', 'Early Access', 'HC Early Access'].map((id) => ({ id, name: id }));
  if (ligue === 'Standard') return { core: { rates: {}, primary: undefined }, lines: [] };
  const hc = ligue.startsWith('HC ');
  const ligne = (name, baseType, primaryValue, listingCount) => ({ name, baseType, primaryValue: hc ? primaryValue * 100 : primaryValue, listingCount, corrupted: false });
  const monnaie = (id, primaryValue, vendus = 1000) => ({ id, primaryValue: hc ? primaryValue * 100 : primaryValue, volumePrimaryValue: vendus * (hc ? primaryValue * 100 : primaryValue) });
  const semaine = (l, ...jours) => ({ ...l, sparkline: { totalChange: jours.at(-1), data: jours } });
  return {
    items: {
      Currency: [['divine', 'Divine Orb'], ['annul', 'Orb of Annulment'], ['aug', 'Orb of Augmentation'], ['scrap', "Armourer's Scrap"]],
      UncutGems: [['g19', 'Uncut Skill Gem (Level 19)'], ['g20', 'Uncut Skill Gem (Level 20)']],
      Ritual: [['p', 'Omen of Whittling']],
    }[type]?.map(([id, name]) => ({ id, name })),
    core: hc ? { primary: 'exalted', rates: { divine: 0.01, chaos: 0.1 } } : { primary: 'divine', rates: { exalted: 300, chaos: 25 } },
    lines: { UniqueArmours: [ligne("Kaom's Heart", 'Conqueror Plate', 0.5, 280)], UniqueWeapons: [ligne('Mjölner', 'Runemastered Torment Club', 2.9, 161), ligne('Mjölner', 'Torment Club', 0.2, 1746)], UncutGems: [semaine(monnaie('g19', 0.02), 0, null, -10, -50), monnaie('g20', 3.5)], Ritual: [monnaie('p', 0.7, 4)], PrecursorTablets: ['Normal', 'Magic', 'Rare'].map((variant, i) => ({ ...ligne('Breach Tablet', undefined, 0.1 * (i + 1), 200), variant })), UniqueTablets: [ligne('Season of the Hunt', 'Expedition Tablet', 2, 30)], Currency: [semaine(monnaie('divine', 1), 5, -20, -40), monnaie('annul', 0.38), monnaie('aug', 0.0007), monnaie('scrap', 0.006)], UniqueAccessories: [ligne('Mageblood', 'Utility Belt', 440, 4)] }[type] || [],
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
    ...marcheRoutes({ store, data, lire: fauxPrix, lireIds: lireIdsMarche, lireNoms: lireNomsMarche }),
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
  return { appeler, api, client, data, store, commandes, fermer };
}
