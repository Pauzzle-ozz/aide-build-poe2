// Le compte du joueur, vu de l'appareil : se connecter, et garder ici et dans le compte les mêmes builds enregistrés.
// Partagé par la version en ligne (web/src/web/backend.js) et l'outil local (src/server/mon-compte.mjs) ; le serveur est
// dans cloudflare/comptes.mjs, qui décrit l'échange.
//
// Seules les versions enregistrées voyagent : ni les modifications pas encore validées, ni les essais, ni le bac à sable.
// Règle : ne jamais perdre un build. Changé des deux côtés, il est gardé en double ; supprimé d'un côté et changé de
// l'autre, il reste.
//
// « _compte » (à côté des builds) : { pseudo, expire, rev, vus: { id: { rev, maj } }, retraits: { id: rev }, refus: { id: { maj, raison } }, … }
//   vus : la version du compte dont part chaque build d'ici ; un build dont la date (updatedAt) n'est plus `maj` a changé ici.
import { cleDuMotDePasse, clePseudo, defautMotDePasse, defautPseudo, OCTETS_PAR_ENVOI } from './comptes-regles.mjs';
import { newId } from './build-model.mjs';

export const MEMOIRE = '_compte';
const TOURS_MAX = 40;

/** Erreur du serveur des comptes ; status 0 : pas de réponse. */
export class ErreurCompte extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const HORS_LIGNE = 'Le site ne répond pas : vérifiez votre connexion à Internet.';

export class MonCompte {
  /**
   * @param store     BuildStore
   * @param envoyer   (action, corps) => réponse ; lève ErreurCompte
   * @param prevenir  (état) => void, à chaque changement
   * @param verrou    (fn) => résultat de fn, seule à tourner (plusieurs onglets ouverts)
   */
  constructor({ store, envoyer, prevenir = () => {}, verrou = (fn) => fn(), delai = 800 }) {
    Object.assign(this, { store, envoyer, prevenir, verrou, delai });
    this.enCours = null;
    this.recoit = false;
    this.minuterie = null;
    store.on('retire', (id) => this.#noterRetrait(id));
    for (const e of ['build', 'list']) store.on(e, () => this.#planifier());
  }

  #lire() {
    let m = null;
    try {
      m = this.store.disk.read(MEMOIRE);
    } catch {}
    return { pseudo: null, expire: false, rev: 0, vus: {}, retraits: {}, refus: {}, nombre: 0, le: null, erreur: null, ...(m || {}) };
  }

  #ecrire(m) {
    this.store.disk.write(MEMOIRE, m);
    this.prevenir(this.etat());
  }

  /** Ce que montre l'interface. */
  etat() {
    const m = this.#lire();
    const ici = this.store.list();
    if (!m.pseudo) return { pseudo: null, dernier: m.dernier, ici: ici.length };
    const nom = new Map(ici.map((b) => [b.id, b.name]));
    return {
      pseudo: m.pseudo,
      expire: m.expire,
      ici: ici.length,
      nombre: m.nombre,
      attente: this.#reste(m),
      refus: Object.entries(m.refus).filter(([id]) => nom.has(id)).map(([id, r]) => ({ id, nom: nom.get(id), raison: r.raison })),
      le: m.le,
      erreur: m.erreur,
      enCours: !!this.enCours,
    };
  }

  /** Ceux que le compte n'a pas, ou pas dans cette version. */
  #aEnvoyer(m) {
    return this.store.list().filter((b) => m.vus[b.id]?.maj !== b.updatedAt && m.refus[b.id]?.maj !== b.updatedAt);
  }

  // ------------------------------------------------------------ se connecter, se déconnecter
  async creer({ pseudo, motDePasse }) {
    const defaut = defautPseudo(pseudo) || defautMotDePasse(motDePasse, pseudo);
    if (defaut) throw new Error(defaut);
    return this.#ouvrir('creer', pseudo, motDePasse);
  }

  async entrer({ pseudo, motDePasse }) {
    if (defautPseudo(pseudo) || !motDePasse) throw new Error('Écrivez votre pseudo et votre mot de passe.');
    return this.#ouvrir('entrer', pseudo, motDePasse);
  }

  async #ouvrir(action, pseudo, motDePasse) {
    const r = await this.envoyer(action, { pseudo: String(pseudo).trim(), cle: await cleDuMotDePasse(pseudo, motDePasse) });
    const avant = this.#lire();
    // même compte qu'avant sur cet appareil : ses builds sont reconnus, au lieu d'être gardés en double.
    // On ne retient que ceux qui sont encore là : un build effacé pendant qu'on était déconnecté reste dans le compte.
    const vus = clePseudo(avant.pseudo || avant.dernier) === clePseudo(r.pseudo) ? Object.fromEntries(Object.entries(avant.vus).filter(([id]) => this.store.exists(id))) : {};
    this.#ecrire({ pseudo: r.pseudo, vus });
    return this.synchroniser();
  }

  /** retirer : ne rien laisser sur cet appareil (sauf ce qui n'a pas pu partir dans le compte). */
  async sortir({ retirer = false } = {}) {
    if (!this.#lire().pseudo) return this.etat();
    if (retirer) await this.synchroniser();
    try {
      await this.envoyer('sortir', {});
    } catch (e) {
      if (e.status !== 401) throw e; // la connexion était déjà finie
    }
    const m = this.#lire();
    let restes = 0;
    if (retirer) {
      const enAttente = new Set(this.#aEnvoyer(m).map((b) => b.id));
      this.recoit = true;
      try {
        for (const { id } of this.store.list()) {
          if (enAttente.has(id) || m.refus[id] || this.store.hasDraft(id)) restes++;
          else this.store.remove(id, { source: 'compte' });
        }
      } finally {
        this.recoit = false;
      }
    }
    this.#ecrire({ dernier: m.pseudo, vus: retirer ? {} : m.vus });
    return { ...this.etat(), restes };
  }

  async changerMotDePasse({ actuel, nouveau }) {
    const { pseudo } = this.#lire();
    const defaut = defautMotDePasse(nouveau, pseudo);
    if (defaut) throw new Error(defaut);
    const [cle, nouvelle] = [await cleDuMotDePasse(pseudo, actuel || ''), await cleDuMotDePasse(pseudo, nouveau)];
    // seule à parler au compte : une autre demande partirait avec la connexion que celle-ci remplace
    await this.verrou(() => this.#demander('mot-de-passe', { cle, nouvelle }));
    return this.etat();
  }

  /** Efface le compte et ses builds sur le site ; ceux de cet appareil restent. */
  async supprimer({ motDePasse }) {
    const cle = await cleDuMotDePasse(this.#lire().pseudo, motDePasse || '');
    await this.verrou(async () => {
      await this.#demander('supprimer', { cle });
      this.#ecrire({});
    });
    return this.etat();
  }

  /** Le lien de l'IA, gardé dans le compte (EspaceCompte.lien) : { jeton, actif }, ou null si on n'est pas connecté. */
  lienIA(demande) {
    return this.verrou(() => {
      const m = this.#lire();
      return m.pseudo && !m.expire ? this.#demander('lien', demande) : null;
    });
  }

  async #demander(action, corps) {
    try {
      return await this.envoyer(action, corps);
    } catch (e) {
      if (e.status === 401) this.#ecrire({ ...this.#lire(), expire: true });
      throw e;
    }
  }

  // ------------------------------------------------------------ garder les mêmes builds des deux côtés
  #noterRetrait(id) {
    const m = this.#lire();
    if (this.recoit || !m.pseudo || !m.vus[id]) return;
    this.#retirer(m, id);
    this.#ecrire(m);
    this.#planifier();
  }

  #retirer(m, id) {
    m.retraits[id] = m.vus[id].rev;
    delete m.vus[id];
    delete m.refus[id];
  }

  #reste(m) {
    return this.#aEnvoyer(m).length + Object.keys(m.retraits).length;
  }

  /** Après un changement ici : on attend un instant, et on n'appelle le site que s'il y a quelque chose à envoyer. */
  #planifier() {
    if (this.recoit) return;
    clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => {
      const m = this.#lire();
      if (m.pseudo && !m.expire && this.#reste(m)) this.synchroniser();
    }, this.delai);
    this.minuterie.unref?.();
  }

  /** Envoie ce qui a changé ici, reçoit ce qui a changé ailleurs. Rend l'état ; une panne y est écrite, elle ne lève rien. */
  synchroniser() {
    // une demande pendant un échange : il fera un tour de plus
    if (this.enCours) this.encore = true;
    this.enCours ??= this.#echanger().finally(() => {
      this.enCours = null;
      this.prevenir(this.etat());
    });
    return this.enCours.then(() => this.etat());
  }

  async #echanger() {
    if (!this.#lire().pseudo || this.#lire().expire) return;
    this.prevenir({ ...this.etat(), enCours: true });
    try {
      await this.verrou(async () => {
        for (let tour = 0; tour < TOURS_MAX; tour++) {
          this.encore = false;
          const m = this.#lire();
          if (!m.pseudo) return;
          const envois = [];
          let octets = 0;
          for (const { id } of this.#aEnvoyer(m)) {
            const build = this.store.get(id);
            octets += JSON.stringify(build).length;
            if (envois.length && octets > OCTETS_PAR_ENVOI) break;
            envois.push({ base: m.vus[id]?.rev || 0, build });
          }
          const retraits = Object.entries(m.retraits).map(([id, base]) => ({ id, base }));
          const r = await this.envoyer('synchro', { depuis: m.rev, envois, retraits });
          this.#appliquer(r, envois, retraits);
          if (!this.encore && !this.#reste(this.#lire())) return;
        }
      });
    } catch (e) {
      const m = this.#lire();
      if (m.pseudo) this.#ecrire({ ...m, expire: m.expire || e.status === 401, erreur: e.status === 401 ? null : String(e.message || e) });
    }
  }

  #appliquer(r, envois, retraits) {
    const { store } = this;
    const m = this.#lire(); // relue : un build a pu changer ou partir pendant l'échange
    const avant = store.state.activeBuildId;
    const doubles = [];
    for (const { build } of envois) {
      if (r.pris[build.id]) {
        m.vus[build.id] = { rev: r.pris[build.id], maj: build.updatedAt };
        delete m.refus[build.id];
        if (!store.exists(build.id)) this.#retirer(m, build.id); // supprimé ici pendant l'envoi
      } else if (r.refus[build.id]) m.refus[build.id] = { maj: build.updatedAt, raison: r.refus[build.id] };
    }
    for (const { id } of retraits) delete m.retraits[id];

    this.recoit = true;
    try {
      for (const { id, rev, build } of r.changements) {
        const local = store.exists(id) ? store.get(id) : null;
        const change = !!local && m.vus[id]?.maj !== local.updatedAt;
        if (build) {
          delete m.retraits[id]; // changé ailleurs : il reste, même supprimé ici entre-temps
          if (local?.updatedAt !== build.updatedAt) {
            if (change) doubles.push(this.#garderAPart(local, 'version de cet appareil'));
            if (local && store.hasDraft(id)) {
              doubles.push(this.#garderAPart(store.working(id), 'modifications non validées'));
              store.disk.remove(store.draftKey(id));
            }
            store.poser(build);
          }
          m.vus[id] = { rev, maj: build.updatedAt };
        } else if (local && (change || store.hasDraft(id))) {
          m.vus[id] = { rev, maj: null }; // supprimé ailleurs, mais changé ici : il y retourne
        } else {
          if (local) store.remove(id, { source: 'compte' });
          delete m.vus[id];
        }
      }
      Object.assign(m, { rev: r.rev, nombre: r.nombre, le: new Date().toISOString(), erreur: null });
      this.#ecrire(m);
      if (doubles.length) this.prevenir({ ...this.etat(), doubles }); // dit une fois
      if (r.changements.length) {
        store.emit('list', store.list());
        const actif = store.state.activeBuildId;
        if (actif === avant && r.changements.some((c) => c.id === actif)) store.emit('build', { build: store.working(actif), source: 'compte' });
      }
    } finally {
      this.recoit = false;
    }
  }

  #garderAPart(build, mot) {
    const b = { ...structuredClone(build), id: newId(), name: `${build.name} (${mot})` };
    delete b.pending;
    delete b.pendingChanges;
    delete b.versionDe; // un build à part : la version, c'est l'autre
    this.store.poser(b);
    return b.name;
  }
}

/** Routes de l'interface. Pas d'outil d'IA pour elles, et le relais du site les refuse (web/src/web/ia.js). */
export const CHEMIN = '/api/mon-compte';
export function mesRoutes(compte) {
  return [
    ['get', CHEMIN, () => compte.etat()],
    ['post', `${CHEMIN}/creer`, (req) => compte.creer(req.body || {})],
    ['post', `${CHEMIN}/entrer`, (req) => compte.entrer(req.body || {})],
    ['post', `${CHEMIN}/sortir`, (req) => compte.sortir(req.body || {})],
    ['post', `${CHEMIN}/synchro`, () => compte.synchroniser()],
    ['post', `${CHEMIN}/mot-de-passe`, (req) => compte.changerMotDePasse(req.body || {})],
    ['post', `${CHEMIN}/supprimer`, (req) => compte.supprimer(req.body || {})],
  ];
}
