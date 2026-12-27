// Worker Cloudflare de la version en ligne (configuration : wrangler.jsonc). Le site lui-même est servi
// par Cloudflare Pages (https://aide-build-poe2.pages.dev, dossier functions/), qui transmet ici, par la
// liaison de service OUTILS, ce qui demande un relais permanent :
//   /mcp/<jeton>        serveur MCP pour l'IA du visiteur : Claude, ChatGPT, Gemini… (son lien personnel, gardé dans son
//                       compte du site, ou dans son navigateur s'il n'a pas de compte)
//   /relais/<jeton>     WebSocket ouvert par chaque page du site : relaie les demandes de l'IA vers
//                       le navigateur, où sont enregistrés les builds (cloudflare/relais.mjs, web/src/web/ia.js)
//   /comptes/<action>   comptes du site, pseudo et mot de passe (cloudflare/comptes.mjs)
// Toute autre adresse (ancienne adresse *.workers.dev) redirige vers le site.
import { DurableObject } from 'cloudflare:workers';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createMcpServer } from '../src/mcp/tools.mjs';
import { EspaceCompte, repondreComptes } from './comptes.mjs';
import { handleImg, handleMarche, handlePobUrl } from './handlers.mjs';
import { GARDE_MS, Relais } from './relais.mjs';
import { lireGuide } from './skill.mjs';

const JETON = '([a-f0-9]{32})';
const RELAIS = new RegExp(`^/relais/${JETON}$`);
const MCP = new RegExp(`^/mcp/${JETON}/?$`);

/** Un relais par lien personnel : garde les WebSockets des pages du site (nom de classe gardé : Cloudflare y attache les relais) */
export class SessionClaude extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const garde = ctx.storage;
    const coffre = {
      get: (cle) => garde.get(cle),
      delete: (cle) => garde.delete(cle),
      put: async (cle, valeur) => {
        await garde.put(cle, valeur);
        await garde.setAlarm(Date.now() + GARDE_MS); // rien n'est gardé plus longtemps
      },
    };
    this.relais = new Relais({ pages: () => ctx.getWebSockets(), coffre });
    // les « ping » de la page reçoivent « pong » sans réveiller le relais
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** Ouverture du WebSocket par une page */
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket attendu', { status: 426 });
    const [client, serveur] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(serveur);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Appel de l'API de l'outil, exécuté dans une page (appelé par le serveur MCP) */
  appeler(method, url, body) {
    return this.relais.appeler(method, url, body);
  }

  couper() {
    this.relais.couper();
  }

  /** Personne n'est revenu depuis longtemps : ce qui attendait est effacé. */
  async alarm() {
    await this.ctx.storage.deleteAll();
  }

  webSocketMessage(ws, message) {
    this.relais.recevoir(ws, message);
  }

  webSocketClose(ws, code, reason) {
    try {
      ws.close(code, reason);
    } catch {}
    this.relais.partie(ws);
  }

  webSocketError(ws) {
    this.relais.partie(ws);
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

const relaisDe = (env, jeton) => env.SESSIONS.get(env.SESSIONS.idFromName(jeton));

/** Serveur MCP sans session : chaque requête de l'IA est traitée seule, les outils passent par le relais */
async function serveurMcp(request, env, jeton) {
  // pas de flux d'évènements (GET) ni de session à fermer (DELETE) : autorisé par le protocole
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const relais = relaisDe(env, jeton);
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
      return relaisDe(env, m[1]).fetch(request);
    }
    if (pathname.startsWith('/comptes/')) {
      return repondreComptes(request, (pseudo) => env.COMPTES.get(env.COMPTES.idFromName(pseudo)), (jeton) => relaisDe(env, jeton).couper());
    }
    if ((m = pathname.match(MCP))) return serveurMcp(request, env, m[1]);
    // une IA cherche aussi une page de connexion sous le lien (/mcp/<jeton>/.well-known/…) : il n'y en a pas, le lien suffit
    if (pathname.startsWith('/mcp/')) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
    // le site est sur Cloudflare Pages
    return Response.redirect(new URL(pathname + url.search, env.SITE).href, 301);
  },
};
