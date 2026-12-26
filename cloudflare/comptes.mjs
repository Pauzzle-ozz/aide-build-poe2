// Comptes du site : un pseudo, un mot de passe, les builds enregistrés de ce compte et le lien de son IA. Pas d'adresse mail.
//
// Chaque pseudo a son propre espace (Durable Object « Compte », cloudflare/worker.mjs) avec sa petite base de données : les
// comptes sont séparés les uns des autres, et deux demandes sur le même compte passent l'une après l'autre.
// Ce fichier ne dépend pas de Cloudflare : il est testé avec la vraie base de Node (test/comptes.test.mjs).
//
// Gardé : le pseudo, une empreinte salée de la clé tirée du mot de passe (src/core/comptes-regles.mjs), une empreinte de chaque
// connexion ouverte, les builds, le lien de l'IA. Ni adresse IP, ni adresse mail, ni mot de passe.
import { clePseudo, defautPseudo, empreinte, hexa, LIMITES } from '../src/core/comptes-regles.mjs';

const JOUR = 24 * 3600 * 1000;
const CONNEXIONS_MAX = 20;
const DUREE = 400 * JOUR; // la durée la plus longue qu'un navigateur accepte ; repoussée à chaque visite
const ESSAIS = 5; // avant la première attente

const bon = (corps, plus) => ({ status: 200, corps, ...plus });
const non = (status, error) => ({ status, corps: { error } });
const EXPIREE = () => non(401, "Vous n'êtes plus connecté à votre compte. Reconnectez-vous.");

const hasard = () => hexa(crypto.getRandomValues(new Uint8Array(32)));
/** Compare sans s'arrêter à la première différence : la durée ne dit rien de l'empreinte. */
function pareil(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const estCle = (c) => typeof c === 'string' && /^[0-9a-f]{64}$/.test(c);
const estJeton = (j) => typeof j === 'string' && /^[0-9a-f]{32}$/.test(j);
const nouveauJeton = () => hexa(crypto.getRandomValues(new Uint8Array(16)));
const estId = (id) => typeof id === 'string' && /^[A-Za-z0-9][\w-]{0,63}$/.test(id);

export class EspaceCompte {
  /**
   * @param sql          (requête, ...valeurs) => lignes
   * @param transaction  (fn) => résultat de fn, tout ou rien
   * @param vider        () => efface tout l'espace
   */
  constructor({ sql, transaction, vider, maintenant = Date.now }) {
    Object.assign(this, { sql, transaction, vider, maintenant });
  }

  /** null tant que ce pseudo n'est à personne : on n'écrit rien pour un pseudo simplement essayé. */
  compte() {
    if (!this.sql("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'compte'").length) return null;
    return this.sql('SELECT * FROM compte')[0] || null;
  }

  async agir(action, { secret, corps = {} } = {}) {
    if (action === 'creer') return this.creer(corps);
    if (action === 'entrer') return this.entrer(corps);
    const compte = this.compte();
    const session = compte && secret ? await empreinte(secret) : null;
    const ouverte = session && this.sql('SELECT vue FROM connexions WHERE empreinte = ? AND vue > ?', session, this.maintenant() - DUREE)[0];
    if (!ouverte) return EXPIREE();
    if (action === 'sortir') {
      this.sql('DELETE FROM connexions WHERE empreinte = ?', session);
      return bon({ ok: true }, { oublier: true });
    }
    if (action === 'synchro') {
      const r = this.synchro(corps);
      if (r.status !== 200 || this.maintenant() - ouverte.vue < JOUR) return r;
      this.sql('UPDATE connexions SET vue = ? WHERE empreinte = ?', this.maintenant(), session);
      return { ...r, secret }; // le navigateur repousse la fin de la connexion
    }
    if (action === 'lien') return this.lien(corps);
    if (action === 'mot-de-passe') return this.changer(corps);
    if (action === 'supprimer') {
      const refus = await this.verifier(corps.cle);
      if (refus) return refus;
      const couper = this.lienGarde()?.jeton;
      await this.vider();
      return bon({ ok: true }, { oublier: true, couper });
    }
    return non(404, 'Demande inconnue.');
  }

  async creer({ pseudo, cle }) {
    const defaut = defautPseudo(pseudo);
    if (defaut) return non(400, defaut);
    if (!estCle(cle)) return non(400, 'Demande incomplète.');
    const pris = () => non(409, `Le pseudo « ${String(pseudo).trim()} » est déjà pris. Choisissez-en un autre, ou connectez-vous si c'est le vôtre.`);
    if (this.compte()) return pris();
    const sel = hasard();
    const secret = hasard();
    const [garde, session] = [await empreinte(sel + cle), await empreinte(secret)];
    if (this.compte()) return pris(); // créé entre-temps
    this.transaction(() => {
      this.sql('CREATE TABLE compte (pseudo TEXT, sel TEXT, empreinte TEXT, cree INTEGER, rev INTEGER, echecs INTEGER, bloque INTEGER)');
      this.sql('CREATE TABLE connexions (empreinte TEXT PRIMARY KEY, vue INTEGER)');
      // build retiré : sa ligne reste, sans contenu, pour que les autres appareils l'apprennent
      this.sql('CREATE TABLE builds (id TEXT PRIMARY KEY, rev INTEGER, maj TEXT, build TEXT)');
      this.sql('INSERT INTO compte VALUES (?, ?, ?, ?, 0, 0, 0)', String(pseudo).normalize('NFKC').trim(), sel, garde, this.maintenant());
      this.sql('INSERT INTO connexions VALUES (?, ?)', session, this.maintenant());
    });
    return bon({ pseudo: this.compte().pseudo }, { secret });
  }

  /** Vérifie la clé. Au-delà de cinq erreurs de suite, chaque essai fait attendre deux fois plus longtemps (une heure au plus). */
  async verifier(cle) {
    const c = this.compte();
    const reste = c.bloque - this.maintenant();
    if (reste > 0) {
      const min = Math.ceil(reste / 60000);
      return non(429, `Trop d'essais. Réessayez dans ${min} minute${min > 1 ? 's' : ''}.`);
    }
    // compté avant de vérifier : des essais envoyés tous ensemble comptent tous
    const echecs = c.echecs + 1;
    const bloque = echecs >= ESSAIS ? this.maintenant() + Math.min(60, 2 ** (echecs - ESSAIS)) * 60000 : 0;
    this.sql('UPDATE compte SET echecs = ?, bloque = ?', echecs, bloque);
    const juste = estCle(cle) && pareil(await empreinte(c.sel + cle), c.empreinte);
    if (!juste) return non(403, 'Pseudo ou mot de passe incorrect.');
    this.sql('UPDATE compte SET echecs = 0, bloque = 0');
    return null;
  }

  async entrer({ cle }) {
    if (!this.compte()) return non(403, 'Pseudo ou mot de passe incorrect.');
    const refus = await this.verifier(cle);
    if (refus) return refus;
    const secret = hasard();
    const session = await empreinte(secret);
    this.sql('INSERT INTO connexions VALUES (?, ?)', session, this.maintenant());
    this.sql('DELETE FROM connexions WHERE empreinte NOT IN (SELECT empreinte FROM connexions ORDER BY vue DESC, rowid DESC LIMIT ?)', CONNEXIONS_MAX);
    return bon({ pseudo: this.compte().pseudo }, { secret });
  }

  /** Nouveau mot de passe : les autres appareils devront se reconnecter. */
  async changer({ cle, nouvelle }) {
    if (!estCle(nouvelle)) return non(400, 'Demande incomplète.');
    const refus = await this.verifier(cle);
    if (refus) return refus.status === 403 ? non(403, "Le mot de passe actuel n'est pas le bon.") : refus;
    const sel = hasard();
    const secret = hasard();
    const [garde, session] = [await empreinte(sel + nouvelle), await empreinte(secret)];
    this.transaction(() => {
      this.sql('UPDATE compte SET sel = ?, empreinte = ?', sel, garde);
      this.sql('DELETE FROM connexions');
      this.sql('INSERT INTO connexions VALUES (?, ?)', session, this.maintenant());
    });
    // les pages encore reliées à l'IA redemandent le lien : celles des appareils déconnectés n'y ont plus droit
    return bon({ ok: true }, { secret, couper: this.lienGarde()?.jeton });
  }

  lienGarde() {
    this.sql('CREATE TABLE IF NOT EXISTS lien (jeton TEXT, actif INTEGER)');
    return this.sql('SELECT jeton, actif FROM lien')[0] || null;
  }

  /**
   * Le lien de l'IA du joueur (/mcp/<jeton>). Un seul par compte : le même sur tous ses appareils.
   *   agir    lire, activer, desactiver ou changer
   *   jeton   lien déjà donné par ce navigateur, avant d'avoir un compte : le compte le reprend s'il n'en a pas encore, et il
   *           n'y a rien à remplacer dans l'IA
   */
  lien({ agir = 'lire', jeton }) {
    const avant = this.lienGarde();
    const poser = (j, actif) => {
      this.sql('DELETE FROM lien');
      this.sql('INSERT INTO lien VALUES (?, ?)', j, actif);
    };
    let couper;
    if (agir === 'changer') {
      poser(nouveauJeton(), 1);
      couper = avant?.jeton;
    } else if (agir === 'desactiver') {
      if (avant) poser(avant.jeton, 0);
      couper = avant?.jeton;
    } else if (agir === 'activer') poser(avant?.jeton || (estJeton(jeton) ? jeton : nouveauJeton()), 1);
    else if (agir !== 'lire') return non(400, 'Demande incomplète.');
    else if (!avant && estJeton(jeton)) poser(jeton, 1);
    const l = this.lienGarde();
    return bon({ jeton: l?.jeton || null, actif: !!l?.actif }, { couper });
  }

  /**
   * Un échange avec un appareil. rev : numéro qui avance à chaque changement du compte.
   *   depuis    dernier rev connu de l'appareil
   *   envois    [{ base, build }]  builds nouveaux ou changés là-bas ; base : le rev de la version dont ils partent (0 : aucun)
   *   retraits  [{ id, base }]     builds supprimés là-bas
   * Un envoi qui ne part pas de la version du compte n'est pas pris : l'appareil reçoit celle du compte et garde les deux
   * (src/core/mon-compte.mjs). Rien n'est donc jamais écrasé sans être vu.
   */
  synchro({ depuis = 0, envois = [], retraits = [] }) {
    if (!Array.isArray(envois) || !Array.isArray(retraits)) return non(400, 'Demande incomplète.');
    return this.transaction(() => {
      let { rev } = this.compte();
      const place = this.sql('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(build)), 0) AS octets FROM builds WHERE build IS NOT NULL')[0];
      const pris = {};
      const refus = {};
      const rendre = new Set(); // envois ou retraits écartés : l'appareil doit voir la version du compte
      const ligne = (id) => this.sql('SELECT rev, maj, LENGTH(build) AS octets FROM builds WHERE id = ?', id)[0];
      for (const { base = 0, build } of envois) {
        const id = build?.id;
        if (!estId(id) || typeof build.class !== 'string' || !build.tree) {
          if (typeof id === 'string') refus[id] = 'illisible';
          continue;
        }
        const l = ligne(id);
        const maj = String(build.updatedAt || '');
        if (l?.octets && l.maj === maj) {
          pris[id] = l.rev; // le même, déjà là
          continue;
        }
        // un build retiré du compte peut y revenir depuis un appareil qui l'a encore sans rien en savoir
        if (l && l.rev !== base && (l.octets || base)) {
          rendre.add(id);
          continue;
        }
        const json = JSON.stringify(build);
        const trop = json.length > LIMITES.octetsParBuild ? 'taille' : !l?.octets && place.n >= LIMITES.builds ? 'nombre' : place.octets - (l?.octets || 0) + json.length > LIMITES.octets ? 'place' : null;
        if (trop) {
          refus[id] = trop;
          continue;
        }
        place.n += l?.octets ? 0 : 1;
        place.octets += json.length - (l?.octets || 0);
        pris[id] = ++rev;
        this.sql('INSERT INTO builds VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET rev = excluded.rev, maj = excluded.maj, build = excluded.build', id, rev, maj, json);
      }
      for (const { id, base } of retraits) {
        const l = estId(id) && ligne(id);
        if (!l?.octets) continue;
        if (l.rev !== base) rendre.add(id); // changé ailleurs depuis : il reste
        else {
          pris[id] = ++rev;
          this.sql('UPDATE builds SET rev = ?, maj = NULL, build = NULL WHERE id = ?', rev, id);
        }
      }
      this.sql('UPDATE compte SET rev = ?', rev);
      const changements = this.sql('SELECT id, rev, build FROM builds WHERE rev > ? ORDER BY rev', Number(depuis) || 0).filter((l) => pris[l.id] !== l.rev);
      for (const id of rendre) if (!changements.some((l) => l.id === id)) changements.push(this.sql('SELECT id, rev, build FROM builds WHERE id = ?', id)[0]);
      const nombre = this.sql('SELECT COUNT(*) AS n FROM builds WHERE build IS NOT NULL')[0].n;
      return bon({ rev, pris, refus, nombre, changements: changements.map((l) => ({ id: l.id, rev: l.rev, build: l.build ? JSON.parse(l.build) : null })) });
    });
  }
}

// ------------------------------------------------------------ adresses /comptes/<action>
const ACTIONS = new Set(['creer', 'entrer', 'sortir', 'synchro', 'lien', 'mot-de-passe', 'supprimer']);
const TROP = 4_000_000;
const TEMOIN = 'compte';

/** La connexion est gardée dans un témoin (« cookie ») que les scripts de la page ne peuvent pas lire. */
function temoin(url, valeur, secondes) {
  return `${TEMOIN}=${valeur}; Path=/comptes; Max-Age=${secondes}; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}`;
}
function lireTemoin(request) {
  const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)compte=([^.;\s]+)\.([0-9a-f]{64})(?:;|$)/);
  if (!m) return {};
  try {
    return { pseudo: decodeURIComponent(m[1]), secret: m[2] };
  } catch {
    return {};
  }
}

/**
 * @param espace  (clé du pseudo) => { agir(action, demande) }
 * @param couper  (jeton) => ferme les pages reliées à l'IA par ce lien
 */
export async function repondreComptes(request, espace, couper = () => {}) {
  const url = new URL(request.url);
  const json = ({ status, corps }, entetes = {}) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...entetes } });
  const action = url.pathname.split('/')[2];
  if (!ACTIONS.has(action)) return json(non(404, 'Demande inconnue.'));
  if (request.method !== 'POST') return json(non(405, 'Demande refusée.'), { Allow: 'POST' });
  // un autre site ne peut rien demander à la place du joueur ; l'outil local n'envoie pas d'origine
  const origine = request.headers.get('Origin');
  if ((origine && origine !== url.origin) || !/^application\/json\b/.test(request.headers.get('Content-Type') || '')) return json(non(403, 'Demande refusée.'));
  if (Number(request.headers.get('Content-Length')) > TROP) return json(non(413, 'Envoi trop gros.'));
  const brut = await request.text();
  if (brut.length > TROP) return json(non(413, 'Envoi trop gros.'));
  let corps;
  try {
    corps = JSON.parse(brut);
  } catch {}
  if (!corps || typeof corps !== 'object') return json(non(400, 'Demande incomplète.'));

  const ouvre = action === 'creer' || action === 'entrer';
  const connu = ouvre ? {} : lireTemoin(request);
  const pseudo = clePseudo(ouvre ? corps.pseudo : connu.pseudo);
  if (defautPseudo(pseudo)) return json(ouvre ? non(400, defautPseudo(pseudo)) : EXPIREE());
  const r = await (await espace(pseudo)).agir(action, { secret: connu.secret, corps });
  if (r.couper) await couper(r.couper);
  const pose = r.oublier || r.status === 401 ? temoin(url, '', 0) : r.secret ? temoin(url, `${encodeURIComponent(pseudo)}.${r.secret}`, DUREE / 1000) : null;
  return json(r, pose ? { 'Set-Cookie': pose } : {});
}
