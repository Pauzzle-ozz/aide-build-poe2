// Outil local : connexion directe au compte Path of Exile, pour importer un personnage sans passer par Path of Building.
//
// EN ATTENTE D'UN IDENTIFIANT. Path of Exile donne un identifiant à chaque application, sur demande, et n'accepte plus
// de nouvelles demandes (« We are currently unable to process new applications », page relue le 26/12/2026 :
// https://www.pathofexile.com/developer/docs). Tant qu'APPLICATION est vide, rien n'est proposé dans l'interface et
// aucune requête ne part. On n'emprunte pas l'identifiant d'un autre outil (celui de Path of Building est « pob ») :
// l'outil se ferait passer pour lui, et c'est l'accès de tous ses joueurs qui serait menacé.
// Le jour venu : demander un « public client » avec l'adresse de retour ci-dessous, puis remplir APPLICATION.
//
// Déroulement (https://www.pathofexile.com/developer/docs/authorization, client public, « Authorization Code » avec PKCE) :
// le joueur se connecte sur le site officiel, qui le renvoie ici avec un code valable 30 secondes, échangé contre un
// jeton. Seul le droit de lire les personnages est demandé. Les jetons restent en mémoire : jamais écrits sur le disque,
// jamais donnés à l'interface, oubliés quand l'outil s'arrête.
import crypto from 'node:crypto';
import { resumePersonnage } from '../core/personnage-poe.mjs';
import { empreinteNom, localSeulement } from './echanges.mjs';

/** id : identifiant donné par Path of Exile ; contact : adresse exigée dans l'en-tête User-Agent. */
export const APPLICATION = { id: '', contact: '', version: '1.0.0' };
export const CHEMIN_RETOUR = '/api/compte/retour';
const DROITS = 'account:characters';
const DELAI_CONNEXION = 10 * 60 * 1000;

const base64url = (octets) => octets.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * Secondes à attendre d'après les en-têtes de limite : Retry-After, ou une règle dont tous les essais sont pris
 * (X-Rate-Limit-Client: 10:5:10 = 10 essais par 5 s, 10 s de pause ; …-State: 10:5:0 = 10 essais pris).
 */
export function attenteDemandee(entetes) {
  let s = Number(entetes.get('retry-after')) || 0;
  for (const regle of (entetes.get('x-rate-limit-rules') || '').split(',').map((r) => r.trim()).filter(Boolean)) {
    const lire = (nom) => (entetes.get(nom) || '').split(',').map((x) => x.split(':').map(Number));
    const etats = lire(`x-rate-limit-${regle}-state`);
    for (const [i, [max, periode]] of lire(`x-rate-limit-${regle}`).entries()) {
      const [pris, , pause] = etats[i] || [];
      if (pause > 0) s = Math.max(s, pause);
      else if (max && pris >= max) s = Math.max(s, periode);
    }
  }
  return s;
}

/** Les paramètres servent aux tests : adresses d'un faux serveur, horloge. */
export function creerCompte({ graph, application = APPLICATION, site = 'https://www.pathofexile.com', api = 'https://api.pathofexile.com', demander = fetch, maintenant = Date.now } = {}) {
  const possible = !!(application.id && application.contact);
  let demande = null; // connexion en cours : { etat, verif, retour, origine, expire }
  let jeton = null; // { acces, suite, expire, compte }
  let libre = 0; // pas de requête avant cette heure
  let refusee = false; // la dernière connexion n'a pas abouti

  const exiger = () => {
    if (!possible) throw new Error("L'outil n'a pas encore d'identifiant auprès de Path of Exile : passez par Path of Building.");
  };

  async function requete(url, options = {}) {
    const reste = Math.ceil((libre - maintenant()) / 1000);
    if (reste > 0) throw new Error(`Path of Exile demande de patienter : réessayez dans ${reste} s.`);
    let r;
    try {
      r = await demander(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json', 'User-Agent': `OAuth ${application.id}/${application.version} (contact: ${application.contact})`, ...options.headers } });
    } catch {
      throw new Error('Path of Exile ne répond pas. Vérifiez votre connexion à Internet, puis réessayez.');
    }
    const attente = attenteDemandee(r.headers);
    if (attente) libre = maintenant() + attente * 1000;
    if (r.status === 429) throw new Error(`Path of Exile demande de patienter : réessayez dans ${attente || 60} s.`);
    return r;
  }

  async function obtenirJeton(champs) {
    const r = await requete(`${site}/oauth/token`, { method: 'POST', body: new URLSearchParams({ client_id: application.id, ...champs }) });
    const c = await r.json().catch(() => null);
    if (!r.ok || !c?.access_token) return null;
    // une minute de marge ; sans durée annoncée, celle d'un client public
    jeton = { acces: c.access_token, suite: c.refresh_token || null, expire: maintenant() + ((Number(c.expires_in) || 36000) - 60) * 1000, compte: c.username || null };
    return jeton;
  }
  const renouveler = async () => {
    const suite = jeton?.suite;
    jeton = null;
    return suite ? obtenirJeton({ grant_type: 'refresh_token', refresh_token: suite }) : null;
  };

  async function lire(chemin) {
    exiger();
    const perdu = () => new Error('Votre connexion à Path of Exile a expiré : connectez-vous à nouveau.');
    if (jeton && maintenant() >= jeton.expire) await renouveler();
    if (!jeton) throw perdu();
    let r = await requete(api + chemin, { headers: { Authorization: `Bearer ${jeton.acces}` } });
    if (r.status === 401) {
      if (!(await renouveler())) throw perdu();
      r = await requete(api + chemin, { headers: { Authorization: `Bearer ${jeton.acces}` } });
      if (r.status === 401) {
        jeton = null;
        throw perdu();
      }
    }
    if (r.status === 404) throw new Error("Path of Exile ne trouve pas ce personnage. S'il vient d'être créé, jouez-le une fois.");
    if (r.status === 403) throw new Error("Path of Exile n'a pas donné le droit de lire vos personnages : reconnectez-vous et acceptez.");
    const c = await r.json().catch(() => null);
    if (!r.ok || !c) throw new Error(`Path of Exile a répondu par une erreur (${r.status}). Réessayez plus tard.`);
    return c;
  }

  return {
    etat: () => ({ possible, connecte: !!jeton, refusee, compte: jeton?.compte || null }),

    /** Adresse de la page de connexion officielle. retour : adresse de cet outil ; origine : page à rouvrir ensuite. */
    connexion({ retour, origine }) {
      exiger();
      const verif = base64url(crypto.randomBytes(32));
      demande = { etat: base64url(crypto.randomBytes(16)), verif, retour, origine, expire: maintenant() + DELAI_CONNEXION };
      const q = new URLSearchParams({
        client_id: application.id, response_type: 'code', scope: DROITS, state: demande.etat, redirect_uri: retour,
        code_challenge: base64url(crypto.createHash('sha256').update(verif).digest()), code_challenge_method: 'S256',
      });
      return `${site}/oauth/authorize?${q}`;
    },

    /** Retour du site officiel. Une réponse que nous n'avons pas demandée (state) est refusée. */
    async retour({ code, state, error }) {
      const d = demande;
      if (!d || state !== d.etat || maintenant() > d.expire) throw new Error("Cette connexion n'a pas été demandée par l'outil, ou elle a trop attendu. Recommencez depuis l'outil.");
      demande = null; // ne sert qu'une fois
      refusee = !!error || !code || !(await obtenirJeton({ grant_type: 'authorization_code', code: String(code), redirect_uri: d.retour, scope: DROITS, code_verifier: d.verif }));
      return d.origine;
    },

    /** Personnages de Path of Exile 2, celui joué en dernier d'abord. */
    async personnages() {
      const { characters = [] } = await lire('/character/poe2');
      return characters
        .filter((c) => c?.name && c.class && !c.deleted && !c.expired)
        .map((c) => ({ ...resumePersonnage(c, graph), personnage: empreinteNom(c.name), actuel: !!c.current }))
        .sort((a, b) => b.actuel - a.actuel || b.niveau - a.niveau || a.nom.localeCompare(b.nom));
    },
    async personnage(nom) {
      if (!nom) throw new Error('Quel personnage ?');
      const reponse = await lire(`/character/poe2/${encodeURIComponent(nom)}`);
      if (!reponse.character) throw new Error("Path of Exile n'a pas donné ce personnage. Réessayez plus tard.");
      return { personnage: reponse.character, empreinte: empreinteNom(reponse.character.name), modifieLe: new Date(maintenant()).toISOString() };
    },
    deconnexion() {
      jeton = null;
      demande = null;
    },
  };
}

const LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;

export function routesCompte(app, { compte, wrap }) {
  app.get('/api/compte/etat', localSeulement, wrap(() => compte.etat()));
  app.post('/api/compte/connexion', localSeulement, wrap((req) => ({
    // l'adresse de retour doit être une adresse 127.0.0.1 (client public) ; on revient ensuite sur celle d'où l'on vient
    url: compte.connexion({ retour: `http://127.0.0.1:${req.socket.localPort}${CHEMIN_RETOUR}`, origine: `http://${req.headers.host}` }),
  })));
  app.get('/api/compte/personnages', localSeulement, wrap(() => compte.personnages()));
  app.get('/api/compte/personnage', localSeulement, wrap((req) => compte.personnage(String(req.query.nom || ''))));
  app.post('/api/compte/deconnexion', localSeulement, wrap(() => (compte.deconnexion(), { ok: true })));
  // cette page-ci arrive depuis pathofexile.com : c'est le « state » qui prouve qu'on l'a demandée
  app.get(CHEMIN_RETOUR, async (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    if (!LOCAL.test(req.headers.host || '')) return res.status(403).end();
    try {
      res.redirect(303, `${await compte.retour(req.query)}/#/importer`);
    } catch (e) {
      res.status(400).type('text/plain; charset=utf-8').send(e.message);
    }
  });
}
