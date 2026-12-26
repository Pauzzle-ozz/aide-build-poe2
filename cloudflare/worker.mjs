// Worker Cloudflare de la version en ligne (configuration : wrangler.jsonc). Le site lui-même est servi
// par Cloudflare Pages (https://aide-build-poe2.pages.dev, dossier functions/), qui transmet ici, par la
// liaison de service OUTILS, ce qui demande un relais permanent :
//   /mcp/<jeton>        serveur MCP pour l'IA du visiteur : Claude, ChatGPT, Gemini… (son lien personnel)
//   /relais/<jeton>     WebSocket ouvert par l'onglet du site : relaie les demandes de l'IA vers
//                       le navigateur, où sont enregistrés les builds (web/src/web/ia.js)
//   /comptes/<action>   comptes du site, pseudo et mot de passe (cloudflare/comptes.mjs)
// Toute autre adresse (ancienne adresse *.workers.dev) redirige vers le site.
import { DurableObject } from 'cloudflare:workers';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createMcpServer } from '../src/mcp/tools.mjs';
import { EspaceCompte, repondreComptes } from './comptes.mjs';
import { handleImg, handleMarche, handlePobUrl } from './handlers.mjs';
import { lireGuide } from './skill.mjs';

const JETON = '([a-f0-9]{32})';
const RELAIS = new RegExp(`^/relais/${JETON}$`);
const MCP = new RegExp(`^/mcp/${JETON}/?$`);
const OUVERT = 1; // WebSocket.OPEN
const DELAI = 25000;

const PAS_D_ONGLET =
  "Le site Aide Build PoE2 n'est pas ouvert chez l'utilisateur, ou la connexion à une IA n'y est pas active. " +
  "Demande-lui d'ouvrir le site dans son navigateur et de vérifier, avec le bouton « Votre IA » du menu, que la connexion est prête, puis réessaie.";

/** Un relais par lien personnel : garde le WebSocket de l'onglet du site et lui transmet les demandes de l'IA (nom de classe gardé : Cloudflare y attache les relais) */
export class SessionClaude extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.attente = new Map();
    this.compteur = 0;
    // les « ping » de l'onglet reçoivent « pong » sans réveiller le relais
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** Ouverture du WebSocket par l'onglet (un seul onglet relié à la fois : le plus récent) */
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket attendu', { status: 426 });
    for (const ancien of this.ctx.getWebSockets()) {
      try {
        ancien.close(4000, 'Relié à un autre onglet');
      } catch {}
    }
    const [client, serveur] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(serveur);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Appel de l'API de l'outil, exécuté dans l'onglet (appelé par le serveur MCP) */
  async appeler(method, url, body) {
    const ws = this.ctx.getWebSockets().filter((w) => w.readyState === OUVERT).at(-1);
    if (!ws) throw new Error(PAS_D_ONGLET);
    const id = ++this.compteur;
    const reponse = new Promise((resolve, reject) => {
      const minuterie = setTimeout(() => {
        this.attente.delete(id);
        reject(new Error("Le site ne répond pas (onglet en veille ?). Demande à l'utilisateur d'afficher l'onglet du site, puis réessaie."));
      }, DELAI);
      this.attente.set(id, { resolve, reject, minuterie });
    });
    ws.send(JSON.stringify({ id, method, url, body: body ?? null }));
    return reponse;
  }

  webSocketMessage(ws, message) {
    if (typeof message !== 'string') return;
    let m;
    try {
      m = JSON.parse(message);
    } catch {
      return;
    }
    const a = this.attente.get(m?.id);
    if (!a) return;
    this.attente.delete(m.id);
    clearTimeout(a.minuterie);
    if (m.ok) a.resolve(m.result);
    else a.reject(new Error(m.error || 'Erreur dans le site.'));
  }

  webSocketClose(ws, code, reason) {
    try {
      ws.close(code, reason);
    } catch {}
    if (this.ctx.getWebSockets().some((w) => w !== ws && w.readyState === OUVERT)) return;
    for (const [id, a] of this.attente) {
      clearTimeout(a.minuterie);
      a.reject(new Error(PAS_D_ONGLET));
      this.attente.delete(id);
    }
  }
}

/** Un compte du site par pseudo : sa connexion et ses builds enregistrés */
export class Compte extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.espace = new EspaceCompte({
      sql: (requete, ...valeurs) => ctx.storage.sql.exec(requete, ...valeurs).toArray(),
      transaction: (fn) => ctx.storage.transactionSync(fn),
      vider: () => ctx.storage.deleteAll(),
    });
  }

  agir(action, demande) {
    return this.espace.agir(action, demande);
  }
}

/** Serveur MCP sans session : chaque requête de l'IA est traitée seule, les outils passent par le relais */
async function serveurMcp(request, env, jeton) {
  // pas de flux d'évènements (GET) ni de session à fermer (DELETE) : autorisé par le protocole
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const relais = env.SESSIONS.get(env.SESSIONS.idFromName(jeton));
  const server = createMcpServer({ api: (method, url, body) => relais.appeler(method, url, body), interfaceUrl: env.SITE, enLigne: true, lireGuide, client: request.headers.get('User-Agent') });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  // le protocole demande d'accepter les deux formats de réponse ; une IA qui n'en annonce qu'un est servie quand même (toujours en JSON)
  const entetes = new Headers(request.headers);
  entetes.set('Accept', 'application/json, text/event-stream');
  return transport.handleRequest(new Request(request, { headers: entetes }));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (request.method === 'GET' && pathname === '/img') return handleImg(request, (p) => ctx.waitUntil(p));
    if (request.method === 'GET' && pathname === '/api/pob-url') return handlePobUrl(request);
    if (request.method === 'GET' && pathname === '/marche') return handleMarche(request, (p) => ctx.waitUntil(p));
    let m;
    if ((m = pathname.match(RELAIS))) {
      // seul le site lui-même peut ouvrir le relais
      if (request.headers.get('Origin') !== url.origin) return new Response('Origine refusée', { status: 403 });
      return env.SESSIONS.get(env.SESSIONS.idFromName(m[1])).fetch(request);
    }
    if (pathname.startsWith('/comptes/')) return repondreComptes(request, (pseudo) => env.COMPTES.get(env.COMPTES.idFromName(pseudo)));
    if ((m = pathname.match(MCP))) return serveurMcp(request, env, m[1]);
    // une IA cherche aussi une page de connexion sous le lien (/mcp/<jeton>/.well-known/…) : il n'y en a pas, le lien suffit
    if (pathname.startsWith('/mcp/')) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    // le site est sur Cloudflare Pages
    return Response.redirect(new URL(pathname + url.search, env.SITE).href, 301);
  },
};
