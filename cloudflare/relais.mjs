// Relais entre l'IA du visiteur et les pages du site ouvertes avec son lien (un relais par lien : Durable Object « SessionClaude »,
// cloudflare/worker.mjs ; côté page : web/src/web/ia.js).
// Ce fichier ne dépend pas de Cloudflare : il est testé avec de fausses pages (test/relais.test.mjs).
//
// Plusieurs pages peuvent être ouvertes avec le même lien : plusieurs onglets, ou plusieurs appareils connectés au même compte.
// L'IA travaille sur celle que le joueur a regardée en dernier ; si elle est en veille, sur la suivante.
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

export class Relais {
  /** @param pages () => WebSockets du relais, dans l'ordre d'arrivée */
  constructor({ pages, maintenant = Date.now, delai = 25000, delaiSonde = 1500 }) {
    Object.assign(this, { pages, maintenant, delai, delaiSonde });
    this.attente = new Map();
    this.compteur = 0;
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
    const page = await this.#choisir();
    if (!page) throw new Error(PAS_DE_PAGE);
    const m = await this.#demander(page, { method, url, body: body ?? null }, this.delai);
    if (!m) throw new Error(TROP_LONG);
    if (!m.ok) throw new Error(m.error || 'Erreur dans le site.');
    return m.result;
  }

  /** Une page de téléphone en veille reste reliée un moment sans répondre : quand il y en a plusieurs, on demande d'abord. */
  async #choisir() {
    const pages = this.rangees();
    if (pages.length < 2) return pages[0];
    const reveillees = new Set();
    const sondes = pages.map((p) => this.#demander(p, { sonde: true }, this.delaiSonde).then((m) => m && reveillees.add(p), () => {}));
    await sondes[0];
    if (reveillees.has(pages[0])) return pages[0];
    await Promise.all(sondes); // parties ensemble : leur délai est fini aussi
    const i = pages.findIndex((p) => reveillees.has(p));
    if (i < 0) return this.rangees()[0];
    for (const p of pages.slice(0, i)) p.serializeAttachment({ vue: 0 }); // elle repassera devant dès qu'on la regardera
    this.annoncer();
    return pages[i];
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
      return this.annoncer();
    }
    const a = this.attente.get(m?.id);
    if (a?.page !== page) return;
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
  }
}
