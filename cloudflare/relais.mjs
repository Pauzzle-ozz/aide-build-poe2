// Relais entre l'IA du visiteur et les pages du site ouvertes avec son lien (un relais par lien : Durable Object « SessionClaude »,
// cloudflare/worker.mjs ; côté page : web/src/web/ia.js).
// Ce fichier ne dépend pas de Cloudflare : il est testé avec de fausses pages (test/relais.test.mjs).
//
// Plusieurs pages peuvent être ouvertes avec le même lien : plusieurs onglets, ou plusieurs appareils connectés au même compte.
// L'IA travaille sur celle que le joueur a regardée en dernier ; si elle est en veille, sur la suivante.
//
// Un téléphone qui passe du site à l'application de l'IA met la page en veille. L'IA attend alors un moment qu'elle revienne ; et ce qu'elle
// répond dans la discussion (src/core/discussion.mjs) est gardé ici, puis donné à la première page qu'on regarde.
//
// Messages, en JSON :
//   relais → page   { id, method, url, body }   une demande de l'IA
//                   { id, sonde: true }         « êtes-vous réveillée ? »
//                   { active }                  l'IA travaille-t-elle sur cette page ?
//   page → relais   { id, ok, result | error }  la réponse
//                   { vue }                     regardée il y a tant de millisecondes (0 : à l'instant)
const OUVERT = 1; // WebSocket.OPEN
const UN_AN = 365 * 24 * 3600 * 1000;

/** Fermeture voulue par le compte (lien changé ou coupé, mot de passe changé) : la page redemande son lien. */
export const COUPE = 4001;

export const PAS_DE_PAGE =
  "Le site Aide Build PoE2 n'est pas ouvert chez l'utilisateur, ou la connexion à une IA n'y est pas active. " +
  "Demande-lui d'ouvrir le site dans son navigateur (connecté à son compte, s'il en a un) et de vérifier, avec le bouton « Votre IA » du menu, que la connexion est prête, puis réessaie.";
const PAGE_FERMEE = "La page du site s'est fermée pendant l'opération : elle a pu être faite, ou non. Vérifie avec lire_build avant de recommencer.";
const TROP_LONG = "Le site ne répond pas (onglet en veille ?). Demande à l'utilisateur d'afficher l'onglet du site, puis réessaie.";
const EN_VEILLE =
  "Le site ne répond pas : il est en veille chez l'utilisateur, ou il vient de le fermer. Rien n'a été fait. Demande-lui de revenir sur la page du site et d'y rester, puis réessaie. " +
  "S'il t'a écrit depuis la page Notes, tu peux déjà lui répondre avec repondre_discussion : il lira ta réponse en revenant.";

/** Réponses gardées pour une page en veille : combien, et combien de temps. */
const REPONSES_MAX = 20;
export const GARDE_MS = 7 * 24 * 3600 * 1000;
/** Partie depuis moins longtemps : la page va sans doute revenir. */
const RETOUR_MS = 10 * 60 * 1000;
/** Page qui vient de répondre : inutile de lui demander si elle est réveillée. */
const FRAICHE_MS = 5000;
const estReponse = (method, url, body) => method === 'POST' && /^\/api\/builds\/[^/]+\/discussion$/.test(url) && body?.de === 'ia';

export class Relais {
  /**
   * @param pages    () => WebSockets du relais, dans l'ordre d'arrivée
   * @param coffre   { get(clé), put(clé, valeur), delete(clé) }, promesses : ce qui reste quand le relais s'arrête
   * @param patience ce qu'on attend le retour d'une page en veille
   */
  constructor({ pages, coffre = null, maintenant = Date.now, delai = 25000, delaiSonde = 1500, patience = 20000 }) {
    Object.assign(this, { pages, coffre, maintenant, delai, delaiSonde, patience });
    this.attente = new Map();
    this.compteur = 0;
    this.vives = new WeakMap(); // page -> dernière fois qu'elle a répondu
    this.retours = new Set(); // demandes qui attendent qu'une page revienne
    this.livre = false;
  }

  /** Pages ouvertes, la dernière regardée d'abord. */
  rangees() {
    const vue = (p) => p.deserializeAttachment()?.vue ?? 0;
    return this.pages().filter((p) => p.readyState === OUVERT).reverse().sort((a, b) => vue(b) - vue(a));
  }

  /** Dit à chaque page si c'est sur elle que l'IA travaille. */
  annoncer() {
    this.rangees().forEach((p, i) => this.#envoyer(p, { active: i === 0 }));
  }

  /** Demande de l'IA, faite dans la page. Jamais envoyée à deux pages : elle serait faite deux fois. */
  async appeler(method, url, body) {
    const page = await this.#attendre();
    if (!page) {
      if (this.coffre && estReponse(method, url, body)) return this.#mettreDeCote({ method, url, body });
      throw new Error(this.rangees().length || (await this.#vientDePartir()) ? EN_VEILLE : PAS_DE_PAGE);
    }
    const m = await this.#demander(page, { method, url, body: body ?? null }, this.delai);
    if (!m) throw new Error(TROP_LONG);
    if (!m.ok) throw new Error(m.error || 'Erreur dans le site.');
    return m.result;
  }

  /** Une page réveillée ; s'il n'y en a pas, on attend un moment que le joueur revienne sur le site. */
  async #attendre() {
    const fin = this.maintenant() + this.patience;
    for (;;) {
      const page = await this.#choisir();
      if (page) return page;
      const reste = fin - this.maintenant();
      if (reste <= 0) return null;
      if (!this.rangees().length && !(await this.#vientDePartir())) return null;
      if (!(await this.#retour(reste))) return null;
    }
  }

  async #vientDePartir() {
    return this.maintenant() - ((await this.coffre?.get('partie')) ?? -Infinity) < RETOUR_MS;
  }

  /** Vrai dès qu'une page dit qu'on la regarde ; faux si rien ne vient à temps. */
  #retour(delai) {
    return new Promise((resolve) => {
      const revenue = (oui) => {
        clearTimeout(minuterie);
        this.retours.delete(revenue);
        resolve(oui);
      };
      const minuterie = setTimeout(() => revenue(false), delai);
      this.retours.add(revenue);
    });
  }

  /** La page réveillée où travailler, ou null. Une page en veille reste reliée un moment sans répondre : on demande d'abord. */
  async #choisir() {
    const pages = this.rangees();
    if (!pages.length) return null;
    if (this.maintenant() - (this.vives.get(pages[0]) ?? -Infinity) < FRAICHE_MS) return pages[0];
    const reveillees = new Set();
    const sondes = pages.map((p) => this.#demander(p, { sonde: true }, this.delaiSonde).then((m) => m && reveillees.add(p), () => {}));
    await sondes[0];
    if (reveillees.has(pages[0])) return pages[0];
    await Promise.all(sondes); // parties ensemble : leur délai est fini aussi
    const i = pages.findIndex((p) => reveillees.has(p));
    if (i < 0) return null;
    for (const p of pages.slice(0, i)) p.serializeAttachment({ vue: 0 }); // elle repassera devant dès qu'on la regardera
    this.annoncer();
    return pages[i];
  }

  // ------------------------------------------------------------ réponses gardées pour une page en veille
  async #mettreDeCote(demande) {
    const gardees = (await this.coffre.get('reponses')) || [];
    await this.coffre.put('reponses', [...gardees, { ...demande, le: this.maintenant() }].slice(-REPONSES_MAX));
    return { gardee: true };
  }

  /** Donne les réponses gardées à la page qu'on regarde. Une page qui n'a pas ce build les laisse à un autre appareil. */
  async #livrer(page) {
    if (!this.coffre || this.livre) return;
    this.livre = true;
    try {
      for (const r of (await this.coffre.get('reponses')) || []) {
        const vieille = this.maintenant() - r.le > GARDE_MS;
        const m = vieille ? null : await this.#demander(page, { method: r.method, url: r.url, body: r.body }, this.delai).catch(() => null);
        if (!vieille && !m) break; // rendormie : la prochaine fois (le numéro de la réponse évite qu'elle s'écrive deux fois)
        if (!vieille && !m.ok) continue;
        const reste = ((await this.coffre.get('reponses')) || []).filter((x) => x.body.numero !== r.body.numero);
        await (reste.length ? this.coffre.put('reponses', reste) : this.coffre.delete('reponses'));
      }
    } finally {
      this.livre = false;
    }
  }

  /** Réponse de la page, ou null si elle n'a rien dit à temps. */
  #demander(page, message, delai) {
    const id = ++this.compteur;
    return new Promise((resolve, reject) => {
      const minuterie = setTimeout(() => {
        this.attente.delete(id);
        resolve(null);
      }, delai);
      this.attente.set(id, { page, resolve, reject, minuterie });
      this.#envoyer(page, { id, ...message });
    });
  }

  #envoyer(page, message) {
    try {
      page.send(JSON.stringify(message));
    } catch {}
  }

  recevoir(page, texte) {
    if (typeof texte !== 'string') return;
    let m;
    try {
      m = JSON.parse(texte);
    } catch {
      return;
    }
    if (typeof m?.vue === 'number') {
      page.serializeAttachment({ vue: this.maintenant() - Math.min(Math.max(m.vue, 0), UN_AN) });
      this.annoncer();
      if (m.vue > 0) return;
      for (const revenue of [...this.retours]) revenue(true);
      this.#livrer(page);
      return;
    }
    const a = this.attente.get(m?.id);
    if (a?.page !== page) return;
    this.vives.set(page, this.maintenant());
    this.#finir(m.id).resolve(m);
  }

  #finir(id) {
    const a = this.attente.get(id);
    this.attente.delete(id);
    clearTimeout(a.minuterie);
    return a;
  }

  partie(page) {
    for (const [id, a] of this.attente) if (a.page === page) this.#finir(id).reject(new Error(PAGE_FERMEE));
    this.coffre?.put('partie', this.maintenant());
    this.annoncer();
  }

  /** Ferme toutes les pages : le lien ne vaut plus, ou il faut vérifier qui y a encore droit. */
  couper() {
    for (const p of this.rangees()) {
      try {
        p.close(COUPE, 'Lien à redemander');
      } catch {}
      this.partie(p);
    }
    this.coffre?.delete('partie');
    this.coffre?.delete('reponses');
  }
}
