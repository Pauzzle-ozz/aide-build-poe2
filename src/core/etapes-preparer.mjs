// Préparer les étapes d'un build évolutif (etapes.mjs) à partir d'une étape remplie, et passer d'un type de build à l'autre.
// Ce qui est préparé est un point de départ : ce qu'on peut déjà avoir à ce niveau, d'après les fichiers du jeu. Au joueur, ou à
// l'IA, de l'ajuster. Sans module Node : navigateur, serveur et outils MCP.
import { accorderArmes, createBuild, newId } from './build-model.mjs';
import { CHAMPS_ETAPE, etapesDe, ETAPES_TYPE, extraire, resumeEtapes, trouverEtape, vueEtape } from './etapes.mjs';
import { estSlotJoyau, noeudDuSlot } from './joyaux.mjs';
import { isSupportGem } from './gems-logic.mjs';
import { creerObjet, typeDefense } from './items-model.mjs';
import { meilleureBase, nouvelObjet, raretesDeBase, seTrouve } from './items-editeur.mjs';
import { itemLevel, niveauPourGraver } from './wiki-filtres.mjs';

const copie = (x) => (x === undefined ? undefined : structuredClone(x));

/** Niveau du personnage qu'il faut pour chaque niveau de gemme (data/gem-valeurs.json : le même pour toutes les Gemmes d'aptitude). */
export const NIVEAUX_GEMME = [1, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90];
export const gemmePourNiveau = (niveau) => Math.max(1, NIVEAUX_GEMME.filter((n) => n <= niveau).length);

/**
 * Points d'ascendance qu'on a en général à ce niveau : deux par Épreuve. Les deux premières se font aux Actes 2 et 3 ; le moment
 * des deux suivantes dépend du joueur, ce ne sont que des repères.
 */
const EPREUVES = [22, 38, 65, 80];
export const pointsAscendance = (niveau) => 2 * EPREUVES.filter((n) => n <= niveau).length;

/** Esprit donné par les quêtes à ce niveau. */
function espritQuetes({ graph, monde }, niveau) {
  let n = 0;
  for (const r of monde?.recompenses || []) {
    if (!r.passif || (monde.zones.get(r.zone)?.niveau ?? 100) > niveau) continue;
    for (const l of graph.nodeStats(graph.node(r.passif), {}, 'en') || []) n += Number(/^\+(\d+) to Spirit$/i.exec(l)?.[1] || 0);
  }
  return n;
}

/** Esprit qu'un groupe de gemmes réserve, d'après les infobulles du jeu. */
function espritReserve(gems) {
  const lire = (g, nom) => Number(/(\d+)/.exec((g.tooltip?.props || []).find((p) => p[0] === nom)?.[1] || '')?.[1] || 0);
  const base = lire(gems[0], 'Réservation');
  if (!base) return 0;
  const [plus, fois] = gems.slice(1).reduce(([p, f], g) => [p + lire(g, 'Réservation supplémentaire'), f * ((lire(g, 'Multiplicateur de Réservation') || 100) / 100)], [0, 1]);
  return Math.ceil((base + plus) * fois);
}

const estBut = (n) => n.type === 'notable' || n.type === 'keystone' || n.type === 'jewel' || !!n.containJewelSocket || !!n.isMultipleChoiceOption;

/**
 * L'arbre de `fin` tel qu'on peut l'avoir à ce niveau : les Talents les plus proches d'abord, tant qu'il reste des points.
 * @param deja nœuds pris à l'étape d'avant (Set, complété) : une étape ne rend jamais un passif de la précédente
 */
function reduireArbre({ graph, monde }, fin, niveau, deja) {
  const modes = graph.modes(fin);
  const mode = (id) => modes.get(id) || 0;
  const voulus = new Set(fin.tree.nodes);
  const quete = new Map((monde?.recompenses || []).filter((r) => r.passif).map((r) => [Number(r.passif), monde.zones.get(r.zone)?.niveau ?? 1]));
  const essai = (ids) => {
    const b = { ...fin, level: niveau, tree: { ...fin.tree, nodes: ids } };
    for (const k of [1, 2, 3]) b.tree[`weaponSet${k}`] = ids.filter((id) => mode(id) === k);
    return b;
  };
  const tient = (plus) => {
    const b = essai([...deja, ...plus]);
    const [u, a] = [graph.pointsUsed(b), graph.pointsAvailable(b)];
    return u.passive <= a.passive && u.ascendancy <= Math.min(a.ascendancy, pointsAscendance(niveau)) && u.weaponSets.every((n) => n <= a.weaponSet);
  };
  // récompenses de quête : dès que leur zone est faite
  for (const id of voulus) if (graph.node(id)?.isFreeAllocate && !graph.node(id).links.length && (quete.get(id) ?? 1) <= niveau) deja.add(id);

  for (;;) {
    // chemins les plus courts depuis ce qui est pris, sans sortir de l'arbre voulu
    const b = essai([...deja]);
    const file = [...deja, ...graph.startNodes(b, deja)];
    const venu = new Map(file.map((id) => [id, null]));
    for (let t = 0; t < file.length; t++) {
      const n = graph.node(file[t]);
      for (const nb of n?.links || []) {
        if (venu.has(nb) || !voulus.has(nb)) continue;
        // d'un passif commun vers n'importe lequel ; d'un passif d'Ensemble d'armes vers le même ensemble
        if (mode(n.id) && mode(nb) !== mode(n.id)) continue;
        if (!graph.canStep(n, graph.node(nb), b, mode(nb), deja)) continue;
        venu.set(nb, n.id);
        file.push(nb);
      }
    }
    const chemin = (id) => {
      const c = [];
      for (let x = id; x != null && !deja.has(x) && voulus.has(x); x = venu.get(x)) c.unshift(x);
      return c;
    };
    const accessibles = file.filter((id) => !deja.has(id) && voulus.has(id));
    if (!accessibles.length) break;
    // les Talents éminents, charnières et Châsses d'abord (du plus proche au plus loin), puis le reste
    const buts = accessibles.filter((id) => estBut(graph.node(id)));
    const ordre = [...buts, ...accessibles.filter((id) => !buts.includes(id))].map(chemin);
    const bon = ordre.find(tient);
    if (bon) {
      bon.forEach((id) => deja.add(id));
      continue;
    }
    // plus assez de points pour un but entier : on avance vers le plus proche
    const debut = ordre.map((c) => c.slice(0, 1)).find(tient);
    if (!debut) break;
    deja.add(debut[0]);
  }
  return essai([...deja]).tree;
}

/** L'objet tel qu'on peut le porter à ce niveau : lui-même, sinon la meilleure base du même genre, sans affixe. null : rien d'équivalent. */
function reduireObjet(o, item, niveau) {
  if (itemLevel(item) <= niveau) return copie(item);
  const base = o?.bases.get(item.baseId);
  if (!base) return null;
  const portable = (b) => seTrouve(b) && (b.niveauRequis || 1) <= niveau;
  // une base de bijou compte par son implicite : on garde la même, ou rien
  const parRang = base.defenses || base.arme || base.flacon?.vie || base.flacon?.mana || base.classe === 'Quiver';
  const choisie = portable(base) && !parRang ? base : parRang ? o.basesListe.filter((b) => b.classe === base.classe && typeDefense(b) === typeDefense(base) && portable(b)).sort(meilleureBase)[0] : null;
  if (!choisie) return null;
  const raretes = raretesDeBase(choisie);
  return creerObjet(o, { ...nouvelObjet(choisie, { niveau }), rarity: raretes.includes('NORMAL') ? 'NORMAL' : raretes.at(-1) });
}

/**
 * Le contenu d'une étape, d'après une étape plus avancée : ce qu'on peut déjà avoir à ce niveau.
 * @returns { contenu, manque: { gemmes: [gemId], esprit: [gemId], objets: [slot] } }
 */
export function reduire(data, fin, niveau, deja = new Set()) {
  const { graph, gemsById, objets: o } = data;
  const manque = { gemmes: [], esprit: [], objets: [] };
  const tree = reduireArbre(data, fin, niveau, deja);

  const items = {};
  for (const [slot, item] of Object.entries(fin.items || {})) {
    if (estSlotJoyau(slot) && noeudDuSlot(slot) && !tree.nodes.includes(noeudDuSlot(slot))) continue;
    const neuf = reduireObjet(o, item, niveau);
    if (neuf) items[slot] = neuf;
    else manque.objets.push(slot);
  }

  let esprit = espritQuetes(data, niveau) + Object.values(items).flatMap((it) => it.explicits || []).reduce((n, l) => n + Number(/^\+(\d+) to Spirit$/i.exec(l)?.[1] || 0), 0);
  const octroyees = new Set(tree.nodes.flatMap((id) => (graph.nodeStats(graph.node(id), fin, 'en') || []).map((l) => /^Grants Skill: (?:Level \S+ )?(.+)$/i.exec(l)?.[1]).filter(Boolean)));
  const skills = [];
  for (const s of fin.skills || []) {
    const g = gemsById.get(s.gems[0]?.gemId);
    if (!g) continue;
    const trop = g.obtention === 'taillable' ? !isSupportGem(g) && niveauPourGraver(g) > niveau : g.obtention === 'ascendance' ? !octroyees.has(g.nameEn) && pointsAscendance(niveau) === 0 : false;
    if (trop) {
      manque.gemmes.push(g.id);
      continue;
    }
    const gems = s.gems.filter((x, i) => {
      const d = gemsById.get(x.gemId);
      return i === 0 || (d && d.kind !== 'lineage' && niveauPourGraver(d) <= niveau) || (d?.kind === 'lineage' && niveau >= 65);
    }).map((x) => {
      const d = gemsById.get(x.gemId);
      return isSupportGem(d) ? copie(x) : { ...copie(x), level: Math.min(x.level || 1, gemmePourNiveau(niveau)) };
    });
    const cout = s.enabled === false ? 0 : espritReserve(gems.map((x) => gemsById.get(x.gemId)));
    if (cout > esprit) {
      manque.esprit.push(g.id);
      continue;
    }
    esprit -= cout;
    skills.push({ ...copie(s), gems });
  }

  const vue = { class: fin.class, ascendancy: fin.ascendancy, level: niveau, tree: copie(tree), skills, items, ...(fin.armesPartagees ? { armesPartagees: [...fin.armesPartagees] } : {}), ...(fin.tatouages ? { tatouages: { ...fin.tatouages } } : {}) };
  graph.sanitize(vue);
  accorderArmes(vue, graph);
  return { contenu: extraire(vue), manque };
}

/**
 * Prépare des étapes à partir d'une étape remplie (d'ordinaire la dernière) : un point de départ, à ajuster.
 * @param depuis étape de référence (l'ouverte par défaut) ; ecraser : refait aussi celles qui sont déjà commencées
 * @returns [{ id, nom, niveau, manque }] pour les étapes préparées, dans l'ordre
 */
export function preparerEtapes(data, build, { depuis = null, ecraser = false } = {}) {
  const ref = trouverEtape(build, depuis);
  const fin = vueEtape(build, ref.id);
  if (!fin.tree.nodes.length && !fin.skills.length && !Object.keys(fin.items).length) throw new Error(`« ${ref.nom} » est vide : remplissez-la d'abord.`);
  const l = resumeEtapes(build);
  const contenus = etapesDe(build);
  const voulus = new Set(fin.tree.nodes);
  const deja = new Set();
  const faites = [];
  for (const [i, e] of l.slice(0, l.findIndex((x) => x.id === ref.id)).entries()) {
    if (e.niveau >= ref.niveau) continue;
    if (e.commencee && !ecraser) {
      // déjà remplie à la main : on n'y touche pas, et la suite part de ce qui en restera
      for (const id of contenus[i].contenu.tree.nodes) if (voulus.has(id)) deja.add(id);
      continue;
    }
    const { contenu, manque } = reduire(data, fin, e.niveau, deja);
    if (e.ouverte) {
      for (const k of CHAMPS_ETAPE) delete build[k];
      Object.assign(build, contenu);
    } else build.etapes.find((x) => x.id === e.id).contenu = contenu;
    faites.push({ id: e.id, nom: e.nom, niveau: e.niveau, manque });
  }
  // celle dont on part ne doit plus suivre une étape qui vient de changer
  if (!ref.ouverte) build.etapes.find((x) => x.id === ref.id).contenu ||= copie(ref.contenu);
  return faites;
}

// ---------------------------------------------------------------- D'un type de build à l'autre (toujours une copie)

/** Un nouveau build évolutif, vide : la première étape est ouverte. */
export function creerEvolutif(options = {}) {
  const b = createBuild(options);
  b.etapes = ETAPES_TYPE.map((e) => ({ id: newId(), ...e }));
  b.etape = b.etapes[0].id;
  b.level = b.etapes[0].niveau;
  return b;
}

/**
 * Copie évolutive d'un build unique : lui-même devient l'étape de son niveau, celles d'avant sont préparées à partir de lui, celles
 * d'après le reprennent. @returns { build, faites }
 */
export function versEvolutif(data, unique, { nom } = {}) {
  const { id, pob, migration, pending, pendingChanges, equipement, sandbox, copiedFrom, etapes, etape, ...reste } = copie(unique);
  const b = { ...reste, id: newId(), name: String(nom || `${unique.name} (évolutif)`).slice(0, 120), createdAt: new Date().toISOString() };
  const types = ETAPES_TYPE.map((e) => ({ id: newId(), ...e }));
  // sa place : l'étape dont le niveau est juste au-dessus du sien ; au-delà de la dernière, elle prend son niveau
  const sienne = types.find((e) => e.niveau >= b.level) || types.at(-1);
  sienne.niveau = b.level;
  b.etapes = types;
  b.etape = sienne.id;
  const faites = preparerEtapesOuVide(data, b);
  return { build: b, faites, etape: sienne.nom };
}
function preparerEtapesOuVide(data, b) {
  const vide = !b.tree.nodes.length && !b.skills.length && !Object.keys(b.items).length;
  return vide ? [] : preparerEtapes(data, b, {});
}

/** Copie d'une étape comme build unique. */
export function versUnique(build, ref, { nom } = {}) {
  const e = trouverEtape(build, ref);
  const { pob, migration, pending, pendingChanges, equipement, ...vue } = copie(vueEtape(build, e.id));
  return { ...vue, id: newId(), name: String(nom || `${build.name}, ${e.nom}`).slice(0, 120), createdAt: new Date().toISOString(), ...(e.note ? { notes: [build.notes, `## ${e.nom}\n\n${e.note}`].filter(Boolean).join('\n\n') } : {}) };
}
