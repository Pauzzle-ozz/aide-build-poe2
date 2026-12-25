// Logique de l'arbre passif (partagée entre le navigateur et le serveur) : départs de classe, recherche de chemin,
// allocation / désallocation, Ensembles d'armes, variantes, nœuds de quête, points dépensés.
//
// Règles reprises de Path of Building 0.27 (Classes/PassiveSpec.lua, Modules/Build.lua) :
// - nœud commutable : `classOptions[classe ou ascendance]` remplace nom, effets, icône (et l'ascendance : les nœuds
//   de la Liche deviennent ceux de la Liche abyssale) ; la classe passe avant l'ascendance, comme dans PoB ;
// - Ensembles d'armes : un nœud alloué en mode « Ensemble d'armes N » n'agit qu'avec cet ensemble. Les nœuds
//   d'ascendance (sauf ceux réservés aux ensembles), les Talents charnières et les châsses de joyau restent communs ;
//   en mode ensemble, on ne passe ni par un autre ensemble ni par un Talent charnière ou une châsse non allouée.
//   Coût : un Point de Talent d'Ensemble d'armes paie un nœud dans CHAQUE ensemble → points de passif dépensés =
//   nœuds communs + max(nœuds de chaque ensemble) ; chaque ensemble est limité aux points d'ensemble disponibles ;
// - `isOnlyWeaponSet` (Maîtrises d'arme du Maître d'armes) : seulement en mode ensemble, un seul par parent et par
//   ensemble ; `extraWeaponSet` (« Maître polyvalent ») ouvre l'Ensemble d'armes n°3 ;
// - variantes (`isMultipleChoiceVariant`) : allouer le nœud choisit sa première option ; les nœuds dont
//   `variantRequirement` ne correspond pas au choix restent cachés et inaccessibles ;
// - `unlockConstraint` : nœud accessible seulement si tous les nœuds listés sont alloués ;
// - nœuds gratuits (`isFreeAllocate`) : ne coûtent aucun point ; les récompenses de quête, sans liaison, s'allouent
//   seules et restent communes à tous les ensembles ;
// - « Peut attribuer des passifs depuis le point de départ de … » (`alternateStart`) : départ supplémentaire.
//
// Modèle (build.tree) : nodes = tous les nœuds alloués ; weaponSet1/2/3 = ceux alloués en mode ensemble ;
// attributes = { id: 'Strength' | … } ; variants = { id: effectId }.

export const WEAPON_SETS = [1, 2, 3];
const setKey = (m) => `weaponSet${m}`;

export class TreeGraph {
  constructor(tree) {
    this.tree = tree;
    this.nodes = tree.nodes;
    this.classes = tree.classes;
    this.classById = {};
    this.ascById = {};
    for (const c of tree.classes) {
      this.classById[c.id] = c;
      for (const a of c.ascendancies) this.ascById[a.id] = { ...a, classId: c.id };
    }
  }

  node(id) {
    return this.nodes[String(id)] || null;
  }

  // --- Vue d'un nœud pour un build -----------------------------------------------------------------------

  /** Option de classe ou d'ascendance qui s'applique à ce nœud pour ce build (ou null). */
  classOption(node, build) {
    const o = node?.classOptions;
    if (!o) return null;
    return o[build?.class] || (build?.ascendancy && o[build.ascendancy]) || null;
  }

  /** Ascendance effective du nœud (la Liche abyssale reprend les nœuds de la Liche). */
  ascendancyOf(node, build) {
    return this.classOption(node, build)?.ascendancy ?? node?.ascendancy ?? null;
  }

  /** Les Talents d'une ascendance, tels qu'elle les donne (la Liche abyssale reprend l'arbre de la Liche avec ses propres effets). */
  talentsAscendance(id) {
    const build = { class: this.ascById[id]?.classId, ascendancy: id };
    return Object.values(this.nodes).filter((n) => this.ascendancyOf(n, build) === id && n.type !== 'ascendancyStart' && n.type !== 'image').map((n) => this.view(n, build));
  }

  /** Ce qu'un nœud devient pour d'autres classes ou ascendances : [{ cle, qui (son nom), ascendance (booléen), name, stats… }]. */
  versionsDe(node) {
    return Object.entries(node?.classOptions || {}).filter(([, o]) => o.stats)
      .map(([cle, o]) => ({ ...o, cle, qui: (this.classById[cle] || this.ascById[cle])?.name, ascendance: !!this.ascById[cle] }));
  }

  /** Variante choisie d'un nœud à variantes (ou null). */
  variantOf(node, build) {
    const e = build?.tree?.variants?.[node.id];
    return e == null ? null : node.variants?.find((v) => v.effectId === Number(e)) || null;
  }

  /** Ce qui s'affiche pour ce nœud : attribut choisi, sinon variante, sinon option de classe, sinon le nœud. */
  view(node, build) {
    if (node.isAttribute) {
      const a = build?.tree?.attributes?.[node.id];
      const opt = a && node.options?.find((o) => o.attr === a);
      if (opt) return opt;
    }
    const v = this.variantOf(node, build);
    if (v) return v;
    const c = this.classOption(node, build);
    return c?.stats ? { ...node, ...c } : node;
  }

  nodeStats(node, build, lang = 'fr') {
    const v = this.view(node, build);
    return (lang === 'fr' ? v.stats : v.statsEn) || [];
  }

  nodeLabel(node, build, lang = 'fr') {
    const v = this.view(node, build);
    return lang === 'fr' ? v.name : v.nameEn;
  }

  /**
   * Parties affichées de ce nœud traduites par le projet, pas par le jeu : 'nom', 'effets' (de ce qui s'affiche :
   * attribut, variante ou option de classe), 'ambiance', 'quete' (du nœud). Liste vide : tout est officiel.
   */
  maisonDe(node, build) {
    const v = this.view(node, build);
    const source = v === node ? node : this.classOption(node, build)?.stats && v.id === node.id ? this.classOption(node, build) : v;
    return [...(source.maison || []).filter((p) => p === 'nom' || p === 'effets'), ...(node.maison || []).filter((p) => p === 'ambiance' || p === 'quete')];
  }

  /** Nom du nœud lui-même (option de classe comprise), sans la variante ni l'attribut choisis. */
  baseLabel(node, build, lang = 'fr') {
    const c = this.classOption(node, build);
    const v = c?.name ? c : node;
    return lang === 'fr' ? v.name : v.nameEn;
  }

  /** Icône affichée (attribut choisi, variante, option de classe, sinon celle du nœud). */
  iconOf(node, build) {
    return this.view(node, build).icon || node.icon;
  }

  /** Cadre affiché : celui de l'option de classe (ascendance de la Liche abyssale…), sinon celui du nœud. */
  overlayOf(node, build) {
    return this.classOption(node, build)?.overlay || node.overlay || null;
  }

  /** Le nœud se montre-t-il pour ce build ? (pas d'une autre classe, révélé par sa variante) */
  isShown(node, build, alloc = this.allocatedSet(build)) {
    if (!node || node.type === 'image' || node.type === 'classStart') return false;
    const asc = this.ascendancyOf(node, build);
    if (asc && this.ascById[asc]?.classId !== build.class) return false;
    if (!node.links.length && !node.isQuestReward) return false; // emplacements « fantômes » non reliés
    return this.isRevealed(node, build, alloc);
  }

  /** L'arbre de ce build a-t-il une place pour ce nœud ? Oui même s'il reste caché tant que sa variante n'est pas choisie. */
  aSaPlace(node, build) {
    return this.isShown(node?.variantRequirement ? { ...node, variantRequirement: null } : node, build, new Set());
  }

  /**
   * Mode d'allocation réel quand on choisit `node` dans le mode `mode` : les nœuds d'ascendance (hors Maîtrises
   * d'arme) et les récompenses de quête sont toujours communs.
   */
  modeFor(node, build, mode = 0) {
    mode = Number(mode) || 0;
    if (!mode || !node) return 0;
    if (node.isQuestReward || (this.ascendancyOf(node, build) && !node.isOnlyWeaponSet)) return 0;
    return mode;
  }

  // --- État du build -------------------------------------------------------------------------------------

  allocatedSet(build) {
    return new Set((build.tree?.nodes || []).map(Number));
  }

  /** Ensemble d'armes d'un nœud alloué : 0 = commun, 1 / 2 / 3. */
  modeOf(build, id) {
    for (const m of WEAPON_SETS) if (build.tree?.[setKey(m)]?.map(Number).includes(Number(id))) return m;
    return 0;
  }

  modes(build) {
    const out = new Map();
    for (const m of WEAPON_SETS) for (const id of build.tree?.[setKey(m)] || []) out.set(Number(id), m);
    return out;
  }

  /** 2 ensembles d'armes, 3 si un nœud alloué en donne un de plus (Maître d'armes). */
  weaponSetCount(build, alloc = this.allocatedSet(build)) {
    for (const id of alloc) if (this.node(id)?.extraWeaponSet) return 3;
    return 2;
  }

  /**
   * Ce que les joyaux uniques du build changent à l'arbre : null, ou { departs, libres } (joyaux.mjs, effetsArbre).
   * Branché par data-index.mjs : le graphe seul ne connaît pas les objets.
   */
  _joyaux(build, alloc) {
    return this.effetsJoyaux?.(build, alloc) || null;
  }

  /**
   * Parmi des nœuds alloués, ceux d'où un chemin peut partir : un passif pris sans lien grâce à un joyau
   * (Métamorphose contrôlée) n'ouvre pas la voie à ses voisins tant qu'il n'est pas relié au départ.
   */
  _relies(build, alloc, modes) {
    return this._joyaux(build, alloc)?.libres.size ? this.connected(build, alloc, modes, { libres: false }) : alloc;
  }

  /** Nœuds de départ : classe, ascendance, et départs supplémentaires donnés par des nœuds alloués ou un joyau. */
  startNodes(build, alloc = null) {
    const out = [];
    const c = this.classById[build.class];
    if (c?.startNode) out.push(c.startNode);
    const a = build.ascendancy && this.ascById[build.ascendancy];
    if (a?.startNode && a.classId === build.class) out.push(a.startNode);
    for (const id of alloc || this.allocatedSet(build)) {
      const s = this.node(id)?.alternateStart;
      if (s && !out.includes(s)) out.push(s);
    }
    for (const s of this._joyaux(build, alloc || this.allocatedSet(build))?.departs || []) if (!out.includes(s)) out.push(s);
    return out;
  }

  /** Nœud révélé ? (variantRequirement : le nœud parent est alloué avec la bonne variante) */
  isRevealed(node, build, alloc = this.allocatedSet(build)) {
    const r = node.variantRequirement;
    if (!r) return true;
    if (r.effectId == null || !alloc.has(r.nodeId)) return false;
    return Number(build.tree?.variants?.[r.nodeId]) === r.effectId;
  }

  isUnlocked(node, alloc) {
    return !node.unlockConstraint || node.unlockConstraint.nodes.every((id) => alloc.has(id));
  }

  /**
   * Passif caché à ce build (condition de déblocage ou de variante non remplie) : la marche à suivre pour l'atteindre,
   * dans l'ordre, au moindre coût. null s'il n'est pas caché, ou s'il est déjà alloué.
   *   { possible, autreClasse, etapes, points: { passif, ascendance } }
   * étapes : { genre: 'ascendance', ascendance, classe, remplace } (à choisir), { genre: 'passif' | 'cible', id, chemin,
   * points } (à allouer, chemin compris) et { genre: 'variante', id, effectId } (à choisir). Si le passif est réservé à une
   * autre classe, les étapes suivantes n'ont ni chemin ni points : ils dépendraient d'un autre personnage.
   */
  marcheASuivre(build, targetId, { mode = 0 } = {}) {
    const cible = this.node(targetId);
    if (!cible || cible.type === 'image') return null;
    const alloc = this.allocatedSet(build);
    if (alloc.has(cible.id) || (this.isUnlocked(cible, alloc) && this.isRevealed(cible, build, alloc))) return null;
    const essai = { ...build, tree: structuredClone(build.tree) };
    const etapes = [];
    const parent = cible.variantRequirement && this.node(cible.variantRequirement.nodeId);
    const voulue = cible.unlockConstraint?.ascendancy || this.ascendancyOf(cible, build) || (parent && this.ascendancyOf(parent, build));
    if (voulue && voulue !== build.ascendancy) {
      const classe = this.ascById[voulue].classId;
      etapes.push({ genre: 'ascendance', ascendance: voulue, classe, remplace: build.ascendancy || null });
      if (classe !== build.class) {
        const ids = [...(cible.unlockConstraint?.nodes || []), ...(parent ? [parent.id] : [])];
        etapes.push(...ids.map((id) => ({ genre: 'passif', id })), { genre: 'cible', id: cible.id });
        return { possible: false, autreClasse: true, etapes, points: null };
      }
      essai.ascendancy = voulue;
      this.sanitize(essai);
    }
    const prendre = (b, id, liste, genre, m = 0) => {
      const avant = this.pointsUsed(b);
      const { added } = this.allocate(b, id, { mode: m });
      const apres = this.pointsUsed(b);
      if (added.length) liste.push({ genre, id, chemin: added, points: { passif: apres.passive - avant.passive, ascendance: apres.ascendancy - avant.ascendancy } });
    };
    // ce qu'il faut allouer avant `id` (qui peut lui-même attendre un passif caché) ; l'ordre le moins cher l'emporte
    const ouvrir = (b, id, liste, vus = new Set()) => {
      if (vus.has(id)) throw new Error('condition circulaire');
      const n = this.node(id);
      const suite = new Set(vus).add(id);
      const manquants = (n.unlockConstraint?.nodes || []).filter((x) => !this.allocatedSet(b).has(x));
      let meilleur = null;
      for (const ordre of manquants.length ? permutations(manquants) : []) {
        const b2 = { ...b, tree: structuredClone(b.tree) };
        const l2 = [];
        try {
          for (const x of ordre) {
            ouvrir(b2, x, l2, suite);
            prendre(b2, x, l2, 'passif');
          }
        } catch {
          continue;
        }
        const cout = l2.reduce((s, e) => s + (e.points ? e.points.passif + e.points.ascendance : 0), 0);
        if (!meilleur || cout < meilleur.cout) meilleur = { cout, b: b2, liste: l2 };
      }
      if (manquants.length && !meilleur) throw new Error('inaccessible');
      if (meilleur) {
        b.tree = meilleur.b.tree;
        liste.push(...meilleur.liste);
      }
      const r = n.variantRequirement;
      if (r && !this.isRevealed(n, b)) {
        if (r.effectId == null) throw new Error('jamais révélé');
        if (!this.allocatedSet(b).has(r.nodeId)) {
          ouvrir(b, r.nodeId, liste, suite);
          prendre(b, r.nodeId, liste, 'passif');
        }
        if (Number(b.tree.variants?.[r.nodeId]) !== r.effectId) this.chooseVariant(b, r.nodeId, r.effectId);
        liste.push({ genre: 'variante', id: r.nodeId, effectId: r.effectId });
      }
    };
    try {
      ouvrir(essai, cible.id, etapes);
      const m = this.modeFor(cible, essai, mode);
      prendre(essai, cible.id, etapes, 'cible', this.isAllocatable(cible, essai, m) ? m : 0);
    } catch {
      return { possible: false, autreClasse: false, etapes: [...etapes.filter((e) => e.genre === 'ascendance'), ...(cible.unlockConstraint?.nodes || []).map((id) => ({ genre: 'passif', id })), { genre: 'cible', id: cible.id }], points: null };
    }
    const points = { passif: 0, ascendance: 0 };
    for (const e of etapes) for (const k of ['passif', 'ascendance']) points[k] += e.points?.[k] || 0;
    return { possible: true, autreClasse: false, etapes, points };
  }

  /** Suit la marche à suivre d'un passif caché : alloue tout ce qu'il faut, puis lui. Comme `allocate`, en renvoyant tout. */
  debloquer(build, targetId, { mode = 0 } = {}) {
    const marche = this.marcheASuivre(build, targetId, { mode });
    if (!marche) return this.allocate(build, targetId, { mode });
    const nom = this.nodeLabel(this.node(targetId), build);
    const asc = marche.etapes.find((e) => e.genre === 'ascendance');
    if (!marche.possible || asc) throw new Error(asc ? `« ${nom} » est réservé à l'ascendance ${this.ascById[asc.ascendance].name} : choisissez-la d'abord.` : `Aucun chemin vers « ${nom} » depuis l'arbre actuel.`);
    const added = [];
    const removed = [];
    for (const e of marche.etapes) {
      if (e.genre === 'variante') removed.push(...this.chooseVariant(build, e.id, e.effectId).removed);
      else {
        const r = this.allocate(build, e.id, { mode: e.genre === 'cible' ? this.modeFor(this.node(e.id), build, mode) : 0 });
        added.push(...r.added);
        removed.push(...r.removed);
      }
    }
    return { added, removed, mode: this.modeOf(build, targetId) };
  }

  /** La condition d'un passif caché en une phrase (refus, réponses à Claude). null s'il n'est pas caché. */
  raisonCache(build, targetId) {
    const marche = this.marcheASuivre(build, targetId);
    if (!marche) return null;
    const nom = (id) => `« ${this.nodeLabel(this.node(id), build)} »`;
    const asc = marche.etapes.find((e) => e.genre === 'ascendance');
    const avant = marche.etapes.filter((e) => e.genre === 'passif').map((e) => nom(e.id));
    const variante = marche.etapes.filter((e) => e.genre === 'variante').map((e) => `la variante « ${this.node(e.id).variants.find((v) => v.effectId === e.effectId)?.name} » de ${nom(e.id)}`);
    const suite = [...avant, ...variante];
    return `${nom(targetId)} est un passif caché.${asc ? ` Il faut l'ascendance ${this.ascById[asc.ascendance].name} (${this.classById[asc.classe].name}).` : ''}${suite.length ? ` À attribuer d'abord : ${suite.join(', ')}.` : ''}`;
  }

  /** Nœud commun à tous les ensembles (jamais alloué en mode ensemble). */
  isGlobal(node, build) {
    if (node.isOnlyWeaponSet) return false;
    return !!(this.ascendancyOf(node, build) || node.type === 'keystone' || node.type === 'jewel' || node.containJewelSocket || node.isQuestReward);
  }

  /** Le nœud peut-il être alloué par ce build (dans ce mode) ? */
  isAllocatable(node, build, mode = 0) {
    if (!node) return false;
    if (node.type === 'classStart' || node.type === 'ascendancyStart' || node.type === 'image') return false;
    const asc = this.ascendancyOf(node, build);
    if (asc && asc !== build.ascendancy) return false;
    if (node.isOnlyWeaponSet && mode === 0) return false;
    if (mode > 0 && node.isQuestReward) return false;
    if (mode > 0 && !node.isOnlyWeaponSet && (node.type === 'keystone' || node.type === 'jewel' || node.containJewelSocket)) return false;
    return true;
  }

  /** Peut-on traverser de `from` vers `to` lors d'une recherche de chemin ? */
  canStep(from, to, build, mode = 0, alloc = this.allocatedSet(build)) {
    if (!to) return false;
    if (to.type === 'image') return false;
    // les départs (classe / ascendance) sont des sources, jamais des passages
    if (to.type === 'classStart' || to.type === 'ascendancyStart') return false;
    const ascTo = this.ascendancyOf(to, build);
    const ascFrom = this.ascendancyOf(from, build);
    if (ascTo && ascTo !== build.ascendancy) return false;
    if (!ascFrom && ascTo) return false;
    if (ascFrom && !ascTo) return false;
    // une option de choix multiple n'est pas un passage
    if (from.isMultipleChoiceOption) return false;
    if (!this.isRevealed(to, build, alloc) || !this.isUnlocked(to, alloc)) return false;
    if (to.isOnlyWeaponSet && mode === 0) return false;
    if (mode > 0 && !alloc.has(to.id) && !to.isOnlyWeaponSet && (to.type === 'keystone' || to.type === 'jewel' || to.containJewelSocket)) return false;
    return true;
  }

  /**
   * Chemin le plus court (liste d'ids à allouer, dans l'ordre) pour atteindre `targetId` dans le mode voulu
   * (0 = arbre commun, 1 à 3 = Ensemble d'armes). Renvoie [] si déjà alloué dans ce mode, null si inaccessible.
   * Sources : départs + nœuds alloués communs (et ceux de l'ensemble en mode ensemble). En mode commun, un nœud
   * d'ensemble sur le chemin redevient commun (comme dans PoB).
   */
  findPath(build, targetId, mode = 0) {
    const target = this.node(targetId);
    if (!target || !this.isAllocatable(target, build, mode)) return null;
    const alloc = this.allocatedSet(build);
    if (!this.isRevealed(target, build, alloc) || !this.isUnlocked(target, alloc)) return null;
    const modes = this.modes(build);
    const sourceOk = (id) => {
      const m = modes.get(id) || 0;
      return m === 0 || m === mode;
    };
    if (alloc.has(target.id) && (sourceOk(target.id) || this.isGlobal(target, build))) return [];
    // nœud gratuit sans liaison (récompense de quête) : s'alloue seul
    if (target.isFreeAllocate && !target.links.length) return [target.id];
    // passif dans le rayon d'un joyau qui dispense du lien
    if (this._joyaux(build, alloc)?.libres.has(target.id)) return [target.id];
    const sources = [...[...this._relies(build, alloc, modes)].filter(sourceOk), ...this.startNodes(build, alloc)];
    const isSource = new Set(sources);
    const prev = new Map();
    const queue = [];
    for (const s of sources) {
      prev.set(s, null);
      queue.push(s);
    }
    let head = 0;
    while (head < queue.length) {
      const id = queue[head++];
      const n = this.node(id);
      if (!n) continue;
      for (const nb of n.links) {
        if (prev.has(nb)) continue;
        const m = this.node(nb);
        if (!this.canStep(n, m, build, mode, alloc)) continue;
        // en mode ensemble, les nœuds d'un autre ensemble ne sont pas des passages
        if (mode > 0 && alloc.has(nb) && !sourceOk(nb)) continue;
        prev.set(nb, id);
        if (nb === target.id) {
          const path = [];
          let cur = nb;
          while (cur !== null && !isSource.has(cur)) {
            path.unshift(cur);
            cur = prev.get(cur);
          }
          return path;
        }
        queue.push(nb);
      }
    }
    return null;
  }

  /** Distances (en points) depuis l'arbre alloué vers tous les nœuds accessibles (mode commun ou ensemble). */
  distances(build, mode = 0) {
    const alloc = this.allocatedSet(build);
    const modes = this.modes(build);
    const dist = new Map();
    const queue = [];
    for (const s of [...[...this._relies(build, alloc, modes)].filter((id) => [0, mode].includes(modes.get(id) || 0)), ...this.startNodes(build, alloc)]) {
      dist.set(s, 0);
      queue.push(s);
    }
    let head = 0;
    while (head < queue.length) {
      const id = queue[head++];
      const n = this.node(id);
      if (!n) continue;
      for (const nb of n.links) {
        if (dist.has(nb)) continue;
        const m = this.node(nb);
        if (!this.canStep(n, m, build, mode, alloc)) continue;
        if (mode > 0 && alloc.has(nb) && ![0, mode].includes(modes.get(nb) || 0)) continue;
        dist.set(nb, dist.get(id) + 1);
        queue.push(nb);
      }
    }
    // passifs attribuables sans lien grâce à un joyau : un point, d'où qu'on parte
    for (const id of this._joyaux(build, alloc)?.libres.keys() || []) dist.set(id, alloc.has(id) ? 0 : 1);
    return dist;
  }

  /**
   * Nœuds alloués encore valides (reliés à un départ dans leur mode, révélés, débloqués) ; les autres sont
   * « orphelins ». Les nœuds communs ne peuvent dépendre que de nœuds communs ; ceux de l'ensemble N, de nœuds
   * communs ou de l'ensemble N.
   */
  connected(build, allocSet = this.allocatedSet(build), modes = this.modes(build), { libres = true } = {}) {
    let alloc = new Set(allocSet);
    for (;;) {
      const keep = new Set();
      const parcours = (mode) => {
        const starts = this.startNodes(build, alloc);
        const visited = new Set(starts);
        const queue = [...starts];
        let head = 0;
        while (head < queue.length) {
          const id = queue[head++];
          const n = this.node(id);
          if (!n) continue;
          for (const nb of n.links) {
            if (visited.has(nb) || !alloc.has(nb)) continue;
            const m = modes.get(nb) || 0;
            if (m !== 0 && m !== mode) continue;
            if (mode > 0 && m === 0 && !keep.has(nb)) continue; // commun : doit tenir sans les ensembles
            const node = this.node(nb);
            if (!this.isAllocatable(node, build, m)) continue;
            if (!this.canStep(n, node, build, m, alloc)) continue;
            visited.add(nb);
            if (m === mode) keep.add(nb);
            queue.push(nb);
          }
        }
      };
      parcours(0);
      for (const m of WEAPON_SETS) parcours(m);
      // récompenses de quête et autres nœuds gratuits sans liaison
      for (const id of alloc) {
        const n = this.node(id);
        if (n?.isFreeAllocate && !n.links.length && this.isAllocatable(n, build, 0)) keep.add(id);
      }
      // passifs pris sans lien, tant que la Châsse du joyau qui le permet tient
      if (libres) for (const [id, chasse] of this._joyaux(build, alloc)?.libres || []) {
        if (alloc.has(id) && keep.has(chasse) && this.isAllocatable(this.node(id), build, modes.get(id) || 0)) keep.add(id);
      }
      // un nœud gardé dont la condition (variante, déblocage) tombe à cause d'un retrait : on recommence
      const stable = [...keep].every((id) => {
        const n = this.node(id);
        return this.isRevealed(n, build, keep) && this.isUnlocked(n, keep);
      });
      if (stable && keep.size === alloc.size) return keep;
      if (stable) {
        alloc = keep;
        continue;
      }
      alloc = new Set([...keep].filter((id) => {
        const n = this.node(id);
        return this.isRevealed(n, build, keep) && this.isUnlocked(n, keep);
      }));
    }
  }

  /** Écrit nodes / weaponSetN / variants / attributes à partir d'un ensemble de nœuds et de leurs modes. */
  _write(build, keep, modes) {
    build.tree.nodes = [...keep];
    for (const m of WEAPON_SETS) build.tree[setKey(m)] = [...keep].filter((id) => modes.get(id) === m);
    for (const key of ['variants', 'attributes']) {
      const map = build.tree[key];
      if (!map) continue;
      for (const id of Object.keys(map)) if (!keep.has(Number(id))) delete map[id];
    }
  }

  /**
   * Alloue `targetId` (et le chemin nécessaire) en mode commun (mode 0) ou dans l'Ensemble d'armes `mode`.
   * Retourne { added, removed, mode } ou lève une erreur.
   */
  allocate(build, targetId, { mode = 0 } = {}) {
    const target = this.node(targetId);
    if (!target) throw new Error(`Nœud inconnu : ${targetId}`);
    mode = this.modeFor(target, build, mode);
    if (mode > this.weaponSetCount(build)) throw new Error(`L'Ensemble d'armes n°${mode} n'est pas disponible pour ce build (le n°3 vient de « Maître polyvalent », Maître d'armes).`);
    const deja = this.modeOf(build, target.id);
    if (deja && deja !== mode && this.allocatedSet(build).has(target.id)) {
      throw new Error(`« ${target.name} » est déjà attribué à l'Ensemble d'armes n°${deja} : un passif n'appartient qu'à un seul ensemble.`);
    }
    if (!this.isAllocatable(target, build, mode)) {
      const asc = this.ascendancyOf(target, build);
      if (asc && asc !== build.ascendancy) {
        throw new Error(`« ${target.name} » appartient à l'ascendance ${asc}, pas à celle du build.`);
      }
      if (target.isOnlyWeaponSet) throw new Error(`« ${target.name} » s'attribue seulement avec des Points de Talent d'Ensemble d'armes.`);
      if (mode > 0) throw new Error(`« ${target.name} » est commun à tous les ensembles : attribuez-le hors du mode Ensemble d'armes.`);
      throw new Error(`« ${target.name} » ne peut pas être alloué.`);
    }
    const path = this.findPath(build, targetId, mode);
    if (path === null) throw new Error(this.raisonCache(build, targetId) || `Aucun chemin vers « ${target.name} » depuis l'arbre actuel.`);
    const removed = [];
    const nodes = this.allocatedSet(build);
    const modes = this.modes(build);
    build.tree.variants ||= {};
    for (const id of path) {
      const n = this.node(id);
      // choix multiple : une seule option par nœud parent
      if (n.isMultipleChoiceOption) {
        for (const parentId of n.links) {
          const parent = this.node(parentId);
          if (!parent?.isMultipleChoice) continue;
          for (const sib of parent.links) {
            if (sib !== id && nodes.has(sib) && this.node(sib)?.isMultipleChoiceOption) {
              nodes.delete(sib);
              removed.push(sib);
            }
          }
        }
      }
      // Maîtrise d'arme : une seule par parent et par ensemble
      if (n.isOnlyWeaponSet) {
        for (const parentId of n.links) {
          if (!nodes.has(parentId)) continue;
          for (const sib of this.node(parentId).links) {
            if (sib !== id && nodes.has(sib) && this.node(sib)?.isOnlyWeaponSet && modes.get(sib) === mode) {
              nodes.delete(sib);
              modes.delete(sib);
              removed.push(sib);
            }
          }
        }
      }
      if (n.isMultipleChoiceVariant && build.tree.variants[id] == null && n.variants?.length) {
        build.tree.variants[id] = n.variants[0].effectId;
      }
      nodes.add(id);
      const m = this.isGlobal(n, build) ? 0 : mode;
      if (m) modes.set(id, m);
      else modes.delete(id);
    }
    this._write(build, nodes, modes);
    return { added: path, removed, mode };
  }

  /** Retire un nœud et tout ce qui n'est plus relié au départ (ou n'est plus révélé / débloqué). */
  deallocate(build, targetId) {
    const id = Number(targetId);
    const alloc = this.allocatedSet(build);
    if (!alloc.has(id)) return { removed: [] };
    alloc.delete(id);
    const modes = this.modes(build);
    modes.delete(id);
    if (build.tree.variants) delete build.tree.variants[id];
    const keep = this.connected(build, alloc, modes);
    const removed = [id, ...[...alloc].filter((x) => !keep.has(x))];
    this._write(build, keep, modes);
    return { removed };
  }

  /** Choisit la variante d'un nœud à variantes alloué ; retire les nœuds révélés par l'ancienne variante. */
  chooseVariant(build, nodeId, effectId) {
    const node = this.node(nodeId);
    if (!node?.isMultipleChoiceVariant) throw new Error(`« ${node?.name ?? nodeId} » n'a pas de variantes.`);
    const v = node.variants.find((x) => x.effectId === Number(effectId));
    if (!v) throw new Error(`Variante ${effectId} inconnue pour « ${node.name} ».`);
    if (!this.allocatedSet(build).has(node.id)) throw new Error(`« ${node.name} » n'est pas alloué.`);
    build.tree.variants ||= {};
    build.tree.variants[node.id] = v.effectId;
    const alloc = this.allocatedSet(build);
    const modes = this.modes(build);
    const keep = this.connected(build, alloc, modes);
    const removed = [...alloc].filter((x) => !keep.has(x));
    this._write(build, keep, modes);
    return { removed };
  }

  /** Nettoie le build (nœuds inconnus, déconnectés, ascendance invalide, ensembles et variantes incohérents). */
  sanitize(build) {
    const c = this.classById[build.class];
    if (!c) build.class = this.classes[0].id;
    if (build.ascendancy && this.ascById[build.ascendancy]?.classId !== build.class) build.ascendancy = null;
    build.tree.variants ||= {};
    const alloc = this.allocatedSet(build);
    const modes = this.modes(build);
    const sets = this.weaponSetCount(build, alloc);
    for (const id of [...alloc]) {
      const n = this.node(id);
      let m = modes.get(id) || 0;
      if (n && (m > sets || (m > 0 && this.isGlobal(n, build)))) {
        m = 0;
        modes.delete(id);
      }
      if (!this.isAllocatable(n, build, m)) alloc.delete(id);
      else if (n.isMultipleChoiceVariant) {
        const e = build.tree.variants[id];
        if (e == null || !n.variants.some((v) => v.effectId === Number(e))) build.tree.variants[id] = n.variants[0]?.effectId;
      }
    }
    const keep = this.connected(build, alloc, modes);
    const dropped = [...alloc].filter((x) => !keep.has(x));
    this._write(build, keep, modes);
    return { dropped };
  }

  /**
   * Points dépensés : passive = nœuds communs + max(nœuds de chaque ensemble) (un point d'ensemble paie un nœud
   * dans chaque ensemble) ; weaponSets = nœuds par ensemble ; les nœuds gratuits ne coûtent rien.
   */
  pointsUsed(build) {
    let common = 0;
    let ascendancy = 0;
    const weaponSets = [0, 0, 0];
    const modes = this.modes(build);
    for (const id of build.tree?.nodes || []) {
      const n = this.node(id);
      if (!n || n.isFreeAllocate) continue;
      if (n.type === 'classStart' || n.type === 'ascendancyStart') continue;
      if (this.ascendancyOf(n, build)) {
        if (!n.isMultipleChoiceOption) ascendancy++;
        continue;
      }
      const m = modes.get(Number(id)) || 0;
      if (m) weaponSets[m - 1]++;
      else common++;
    }
    return { passive: common + Math.max(...weaponSets), ascendancy, common, weaponSets };
  }

  /**
   * Points disponibles au niveau du build : passive = niveaux + quêtes + nœuds qui en donnent ;
   * weaponSet = Points de Talent d'Ensemble d'armes (quêtes + nœuds qui convertissent des points de passif).
   */
  pointsAvailable(build, level = build.level) {
    let extra = 0;
    let converted = 0;
    for (const id of build.tree?.nodes || []) {
      const n = this.node(id);
      if (!n) continue;
      extra += n.grantsPoints || 0;
      converted += n.weaponPoints || 0;
    }
    const quests = questPointsForLevel(level);
    const passive = passivePointsForLevel(level, quests) + extra;
    return {
      passive,
      weaponSet: Math.min(passive, quests + converted),
      ascendancy: this.tree.points?.ascendancy ?? 8,
      weaponSetCount: this.weaponSetCount(build),
    };
  }
}

/** Tous les ordres possibles d'une courte liste (3 passifs au plus dans les conditions du jeu). */
function permutations(l) {
  if (l.length < 2) return [l];
  return l.flatMap((x, i) => permutations([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r]));
}

// Récompenses de quête qui donnent des Points de Talent d'Ensemble d'armes (comptés aussi comme points de passif) :
// [niveau de zone approximatif, points]. Somme = 26, comme QuestStaticRewards.WeaponPassives dans le jeu 1.0.0c.
// Niveaux des 12 livres : ceux de la campagne 0.5 (PoB, QuestRewards.lua) ; les 2 points isolés (Expédition et un
// drapeau « FishCaught ») sont placés en fin de campagne. À CONFIRMER EN JEU : 4 des livres portent encore
// « Interlude » dans leur identifiant alors que les Interludes ont disparu en 1.0.
const WEAPON_SET_QUEST_REWARDS = [
  [10, 2], [12, 2], [25, 2], [28, 2], [34, 2], [44, 2], [51, 2], [51, 2], [61, 2], [62, 2], [62, 2], [64, 2], [65, 1], [65, 1],
];

/** Points de Talent d'Ensemble d'armes (quêtes) probablement obtenus à un niveau donné, en suivant la campagne. */
export function questPointsForLevel(level) {
  return WEAPON_SET_QUEST_REWARDS.filter(([l]) => l <= (level || 1)).reduce((s, [, p]) => s + p, 0);
}

/** Points de passif disponibles à un niveau donné (1 par niveau + Points de Talent d'Ensemble d'armes des quêtes). */
export function passivePointsForLevel(level, questPoints = questPointsForLevel(level)) {
  return Math.max(0, Math.min(99, (level || 1) - 1)) + questPoints;
}
