// Build évolutif : un seul build, avec ses étapes de l'Acte 1 à la fin de jeu. Un build sans étapes est un « build unique » : il n'évolue
// pas, et rien ici ne le touche.
//
// Modèle : build.etapes = [{ id, nom, niveau, note?, contenu? }] et build.etape = l'étape ouverte.
//   Les champs habituels du build (niveau, arbre, gemmes, équipement) sont ceux de l'étape OUVERTE : tout le reste de l'outil (calculs,
//   opérations, pages) travaille dessus sans rien savoir des étapes. Les autres rangent les leurs dans `contenu`.
//   Une étape sans `contenu` n'est pas encore commencée : elle reprend celle d'avant, et la suit tant qu'on n'y a rien changé.
//   Le nom, la classe, l'ascendance et les notes sont communs à toutes.
// Les étapes se rangent toutes seules par niveau. Préparer des étapes, changer de type de build : etapes-preparer.mjs.
// Sans module Node : navigateur, serveur et outils MCP.
import { createBuild, diffContenu, newId, nomEmplacement, normaliserContenu, SLOT_IDS } from './build-model.mjs';
import { equipementVerrouille } from './equipement.mjs';
import { recompenses } from './monde.mjs';
import { norm } from './text.mjs';

/** Ce qui change d'une étape à l'autre (avec le niveau). */
export const CHAMPS_ETAPE = ['tree', 'skills', 'items', 'armesPartagees', 'tatouages', 'equipement'];
export const ETAPES_MAX = 16;
const NOM_MAX = 60;
const NOTE_MAX = 4000;

/** Les étapes d'un nouveau build évolutif ; niveau : celui du personnage à la fin de l'étape (niveaux des zones du jeu). */
export const ETAPES_TYPE = [
  { nom: 'Acte 1', niveau: 15 },
  { nom: 'Acte 2', niveau: 32 },
  { nom: 'Acte 3', niveau: 45 },
  { nom: 'Acte 4', niveau: 53 },
  { nom: 'Acte 5', niveau: 60 },
  { nom: 'Acte 6', niveau: 64 },
  { nom: 'Premières Cartes', niveau: 78 },
  { nom: 'Fin de jeu', niveau: 92 },
];

export const estEvolutif = (build) => Array.isArray(build?.etapes) && build.etapes.length > 0;
/** Ce qu'on regarde : ce build, à cette étape. Ce qu'une page retient ne vaut que pour lui. */
export const cleBuild = (build) => (build.etape ? `${build.id} ${build.etape}` : build.id);
const niveauValide = (n, defaut = 1) => Math.max(1, Math.min(100, Math.round(Number(n)) || defaut));

// ---------------------------------------------------------------- Lire

/** Rangées par niveau ; à niveau égal, dans l'ordre où elles ont été ajoutées. */
const ranger = (etapes) => etapes.map((e, i) => [e, i]).sort(([a, i], [b, j]) => a.niveau - b.niveau || i - j).map(([e]) => e);
const vide = () => { const { tree, skills, items } = createBuild(); return { tree, skills, items }; };
/** La part d'un build qui change d'une étape à l'autre. */
export const extraire = (b) => Object.fromEntries(CHAMPS_ETAPE.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
/** Ce qu'une étape reprend de la précédente : tout, mais l'équipement du jeu n'y est plus verrouillé. */
const heritage = (contenu) => { const { equipement, ...reste } = contenu; return reste; };
/** Pour savoir si deux contenus sont les mêmes ; l'identifiant d'un groupe de gemmes et l'ordre des passifs ne comptent pas. */
const cleContenu = (c) => {
  const { nodes, attributes, variants, ...t } = c.tree;
  const trie = (l) => [...(l || [])].sort((a, b) => a - b);
  const objets = (o) => Object.entries(o || {}).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([trie(nodes), [1, 2, 3].map((k) => trie(t[`weaponSet${k}`])), objets(attributes), objets(variants), c.skills.map(({ id, ...s }) => s), objets(c.items), c.armesPartagees || [], objets(c.tatouages)]);
};

/** Les étapes telles qu'elles sont, dans l'ordre : [{ id, nom, niveau, note, ouverte, commencee, contenu }] (contenu : partagé, à ne pas modifier). */
export function etapesDe(build) {
  if (!estEvolutif(build)) return [];
  let avant = null;
  const etapes = build.etapes.map((e) => (e.id === build.etape ? { ...e, niveau: build.level } : e));
  return ranger(etapes).map((e) => {
    const ouverte = e.id === build.etape;
    const propre = ouverte ? extraire(build) : e.contenu || null;
    const contenu = propre || (avant ? heritage(avant) : vide());
    avant = contenu;
    return { id: e.id, nom: e.nom, niveau: e.niveau, note: e.note || '', ouverte, commencee: !!propre, contenu };
  });
}

/** Le build à cette étape, comme un build ordinaire (sans étapes) : pour ses calculs, ses comparaisons, son envoi dans le jeu. */
export function vueEtape(build, id) {
  const e = etapesDe(build).find((x) => x.id === id);
  if (!e) throw new Error("Cette étape n'existe pas dans ce build.");
  const { etapes, etape, equipement, armesPartagees, tatouages, ...commun } = build;
  return { ...commun, ...e.contenu, level: e.niveau };
}

/** Ouverte et encore identique à celle d'avant : elle continue de la suivre. */
const suit = (liste, i) => i > 0 && !equipementVerrouille(liste[i].contenu) && cleContenu(liste[i].contenu) === cleContenu(liste[i - 1].contenu);

/** Pour les listes : [{ id, nom, niveau, note, ouverte, commencee }] ; commencee : elle a quelque chose à elle. */
export function resumeEtapes(build) {
  const l = etapesDe(build);
  return l.map(({ contenu, ...e }, i) => ({ ...e, commencee: i === 0 ? contenu.tree.nodes.length + contenu.skills.length + Object.keys(contenu.items).length > 0 : e.commencee && !suit(l, i) }));
}

/** Étape demandée par son identifiant, son nom, son numéro ou son niveau (« Acte 3 », « fin de jeu », 3, « niveau 45 »). */
export function trouverEtape(build, ref) {
  const l = etapesDe(build);
  if (!l.length) throw new Error("Ce build est un build unique : il n'a pas d'étapes. Faites-en d'abord un build évolutif (une copie : l'original ne change pas).");
  if (ref == null || ref === '') return l.find((e) => e.ouverte);
  const t = norm(ref);
  const niveau = /^(?:niveau|niv\.?)\s*(\d+)$/.exec(t)?.[1];
  const hit = l.find((e) => e.id === ref) || l.find((e) => norm(e.nom) === t) || (niveau && l.find((e) => e.niveau === Number(niveau))) || (/^\d+$/.test(t) && l[Number(t) - 1]) || l.find((e) => norm(e.nom).includes(t));
  if (!hit) throw new Error(`Étape inconnue « ${ref} ». Étapes : ${l.map((e) => `${e.nom} (niveau ${e.niveau})`).join(', ')}.`);
  return hit;
}

// ---------------------------------------------------------------- Changer (le build donné est modifié)

/** Remet les étapes d'aplomb (build relu, reçu d'un compte ou d'une sauvegarde). */
export function normaliserEtapes(build) {
  if (!estEvolutif(build)) {
    delete build.etapes;
    delete build.etape;
    return build;
  }
  const vus = new Set();
  build.etapes = build.etapes.filter((e) => e && typeof e === 'object').slice(0, ETAPES_MAX).map((e, i) => {
    let id = typeof e.id === 'string' && /^[\w-]{1,40}$/.test(e.id) ? e.id : newId();
    if (vus.has(id)) id = newId();
    vus.add(id);
    return {
      id,
      nom: String(e.nom || `Étape ${i + 1}`).slice(0, NOM_MAX),
      niveau: niveauValide(e.niveau),
      ...(e.note ? { note: String(e.note).slice(0, NOTE_MAX) } : {}),
      ...(e.contenu && typeof e.contenu === 'object' ? { contenu: e.contenu } : {}),
    };
  });
  if (!build.etapes.length) return normaliserEtapes(build);
  if (!vus.has(build.etape)) {
    // l'étape ouverte n'existe plus : le contenu du haut du build va à celle de son niveau, ou à la première qui n'en a pas
    build.etape = (build.etapes.find((e) => !e.contenu && e.niveau === build.level) || build.etapes.find((e) => !e.contenu) || build.etapes[0]).id;
  }
  for (const e of build.etapes) {
    if (e.id === build.etape) {
      e.niveau = build.level;
      delete e.contenu;
    } else if (e.contenu) {
      e.contenu = extraire(normaliserContenu({ ...e.contenu }));
    }
  }
  return build;
}

/** Applique `fn(vue)` à chaque étape qui a son propre contenu, l'ouverte comprise ; vue : { class, ascendancy, level, tree, skills, items… }. */
export function pourChaqueEtape(build, fn) {
  const sorties = [fn(build)];
  for (const e of build.etapes || []) {
    if (e.id === build.etape || !e.contenu) continue;
    const vue = { ...extraire(e.contenu), class: build.class, ascendancy: build.ascendancy, level: e.niveau };
    sorties.push(fn(vue));
    e.contenu = extraire(vue);
  }
  return sorties;
}

/** Ouvre une étape : son contenu passe en haut du build, celui de l'étape qu'on quitte est rangé. @returns l'étape ouverte */
export function ouvrirEtape(build, ref) {
  const cible = trouverEtape(build, ref);
  if (cible.ouverte) return cible;
  const l = etapesDe(build);
  const i = l.findIndex((e) => e.ouverte);
  const quittee = build.etapes.find((e) => e.id === build.etape);
  quittee.niveau = build.level;
  // rien changé depuis celle d'avant : elle reste à commencer, et continue de la suivre
  if (suit(l, i) || (i === 0 && cleContenu(l[0].contenu) === cleContenu(vide()))) delete quittee.contenu;
  else quittee.contenu = extraire(build);
  const contenu = structuredClone(cible.contenu);
  for (const k of CHAMPS_ETAPE) {
    if (contenu[k] === undefined) delete build[k];
    else build[k] = contenu[k];
  }
  build.level = cible.niveau;
  build.etape = cible.id;
  delete build.etapes.find((e) => e.id === cible.id).contenu;
  return trouverEtape(build, cible.id);
}

/** Ajoute une étape (sans l'ouvrir) ; elle reprend celle d'avant. */
export function ajouterEtape(build, { nom, niveau, note } = {}) {
  trouverEtape(build);
  if (build.etapes.length >= ETAPES_MAX) throw new Error(`Un build évolutif a ${ETAPES_MAX} étapes au plus.`);
  const n = niveauValide(niveau, build.level);
  const e = { id: newId(), nom: String(nom || '').trim().slice(0, NOM_MAX) || `Niveau ${n}`, niveau: n, ...(note ? { note: String(note).slice(0, NOTE_MAX) } : {}) };
  build.etapes.push(e);
  return trouverEtape(build, e.id);
}

/** Change le nom, le niveau ou la note d'une étape. */
export function changerEtape(build, ref, { nom, niveau, note } = {}) {
  const { id, ouverte } = trouverEtape(build, ref);
  figerSuivantes(build, id, niveau);
  const e = build.etapes.find((x) => x.id === id);
  if (nom != null && String(nom).trim()) e.nom = String(nom).trim().slice(0, NOM_MAX);
  if (niveau != null) {
    e.niveau = niveauValide(niveau, e.niveau);
    if (ouverte) build.level = e.niveau;
  }
  if (note != null) {
    if (String(note).trim()) e.note = String(note).slice(0, NOTE_MAX);
    else delete e.note;
  }
  return trouverEtape(build, id);
}

/** Une étape va changer de place ou disparaître : celle qui la suivait garde son contenu. */
function figerSuivantes(build, id, niveau) {
  const l = etapesDe(build);
  const i = l.findIndex((e) => e.id === id);
  if (niveau != null && (niveauValide(niveau) === l[i].niveau || (niveauValide(niveau) >= (l[i - 1]?.niveau ?? 1) && niveauValide(niveau) <= (l[i + 1]?.niveau ?? 100)))) return;
  const garder = (e) => {
    if (e && !e.commencee && cleContenu(e.contenu) !== cleContenu(vide())) build.etapes.find((x) => x.id === e.id).contenu = structuredClone(e.contenu);
  };
  if (niveau != null) garder(l[i]);
  garder(l[i + 1]);
}

/** Supprime une étape ; si elle était ouverte, celle d'avant (ou d'après) s'ouvre. */
export function supprimerEtape(build, ref) {
  const { id, nom, ouverte } = trouverEtape(build, ref);
  if (build.etapes.length < 2) throw new Error('Un build évolutif garde au moins une étape.');
  figerSuivantes(build, id);
  if (ouverte) {
    const l = etapesDe(build);
    const i = l.findIndex((e) => e.id === id);
    ouvrirEtape(build, (l[i - 1] || l[i + 1]).id);
  }
  build.etapes = build.etapes.filter((e) => e.id !== id);
  return { nom };
}

/** Repart de l'étape d'avant : son arbre, ses gemmes et son équipement remplacent ceux de cette étape. */
export function reprendrePrecedente(build, ref) {
  const { id, ouverte, nom } = trouverEtape(build, ref);
  const l = etapesDe(build);
  const avant = l[l.findIndex((e) => e.id === id) - 1];
  if (!avant) throw new Error(`« ${nom} » est la première étape : il n'y a rien avant elle.`);
  if (!ouverte) delete build.etapes.find((e) => e.id === id).contenu;
  else {
    const c = structuredClone(heritage(avant.contenu));
    for (const k of CHAMPS_ETAPE) {
      if (c[k] === undefined) delete build[k];
      else build[k] = c[k];
    }
  }
  return { nom, avant: avant.nom };
}

/** Étapes reçues entières (Path of Building) : celles qui sont pareilles à la précédente la suivent, elles sont « à commencer ». */
export function allegerEtapes(build) {
  const l = etapesDe(build);
  for (let i = l.length - 1; i > 0; i--) if (!l[i].ouverte && l[i].commencee && suit(l, i)) delete build.etapes.find((e) => e.id === l[i].id).contenu;
  return build;
}

// ---------------------------------------------------------------- Comparer

/** Ce qui sépare deux versions d'un build évolutif, étape par étape : textes de « modifications non validées ». */
export function diffEtapes(avant, apres) {
  const [a, b] = [etapesDe(avant), etapesDe(apres)];
  const out = [];
  const parId = new Map(a.map((e) => [e.id, e]));
  b.forEach((e, i) => {
    const s = parId.get(e.id);
    if (!s) return void out.push(`étape « ${e.nom} » ajoutée`);
    const d = [];
    if (s.nom !== e.nom) d.push('nom');
    if (s.niveau !== e.niveau) d.push('niveau');
    if (s.note !== e.note) d.push('conseils');
    // elle suit celle d'avant dans les deux versions : son changement est déjà dit là-bas
    const j = a.indexOf(s);
    const suivent = (!e.commencee || suit(b, i)) && (!s.commencee || suit(a, j)) && b[i - 1]?.id === a[j - 1]?.id;
    if (!suivent || i === 0) d.push(...diffContenu(s.contenu, e.contenu));
    if (d.length) out.push(`${e.nom} : ${d.join(', ')}`);
  });
  const reste = new Set(b.map((e) => e.id));
  for (const e of a) if (!reste.has(e.id)) out.push(`étape « ${e.nom} » supprimée`);
  return out;
}

const compter = (l) => l.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());

/**
 * Ce qu'on fait pour passer d'une étape à la suivante. avant : null pour la première.
 * @returns { prendre: [id], rendre: [id], ascendance: [id], quete: [id] (récompenses de quête, sans dépenser de point), gemmes: { plus: [{ gemId, level }], moins: [gemId], montent: [{ gemId, de, a }], soutiens: { plus: [gemId], moins: [gemId] } },
 *   objets: [{ slot, avant: objet | null, apres: objet | null }], rien }
 */
export function passage(graph, build, avant, apres) {
  const vue = { ...build, ...apres.contenu };
  const A = new Set(avant?.contenu.tree.nodes || []);
  const B = new Set(apres.contenu.tree.nodes);
  const dansAsc = (id) => !!graph.ascendancyOf(graph.node(id), vue);
  const deQuete = (id) => !!graph.node(id).isQuestReward;
  const neufs = [...B].filter((id) => !A.has(id) && graph.node(id));
  const aptitudes = (c) => (c?.skills || []).filter((s) => s.enabled !== false).flatMap((s) => (s.gems[0] ? [s.gems[0]] : []));
  const soutiens = (c) => compter((c?.skills || []).filter((s) => s.enabled !== false).flatMap((s) => s.gems.slice(1).filter((g) => g.enabled !== false).map((g) => g.gemId)));
  const reste = [...aptitudes(avant?.contenu)];
  const plus = [];
  const montent = [];
  for (const g of aptitudes(apres.contenu)) {
    const i = reste.findIndex((x) => x.gemId === g.gemId);
    if (i < 0) plus.push({ gemId: g.gemId, level: g.level });
    else {
      const [x] = reste.splice(i, 1);
      if ((x.level || 1) !== (g.level || 1)) montent.push({ gemId: g.gemId, de: x.level || 1, a: g.level || 1 });
    }
  }
  const [sa, sb] = [soutiens(avant?.contenu), soutiens(apres.contenu)];
  const ecart = (x, y) => [...x].flatMap(([id, n]) => Array(Math.max(0, n - (y.get(id) || 0))).fill(id));
  const cle = (it) => (it ? JSON.stringify([it.baseId, it.uniqueId, it.rarity, it.name, it.explicits, it.runesEn]) : '');
  const [ia, ib] = [avant?.contenu.items || {}, apres.contenu.items];
  const objets = [...new Set([...SLOT_IDS, ...Object.keys(ia), ...Object.keys(ib)])].filter((s) => cle(ia[s]) !== cle(ib[s])).map((slot) => ({ slot, avant: ia[slot] || null, apres: ib[slot] || null }));
  const r = {
    prendre: neufs.filter((id) => !dansAsc(id) && !deQuete(id)),
    ascendance: neufs.filter(dansAsc),
    quete: neufs.filter(deQuete),
    rendre: [...A].filter((id) => !B.has(id) && graph.node(id)),
    gemmes: { plus, moins: reste.map((g) => g.gemId), montent, soutiens: { plus: ecart(sb, sa), moins: ecart(sa, sb) } },
    objets,
  };
  r.rien = !neufs.length && !r.rendre.length && !plus.length && !r.gemmes.moins.length && !montent.length && !r.gemmes.soutiens.plus.length && !r.gemmes.soutiens.moins.length && !objets.length;
  return r;
}

/** Les zones qui ont une récompense permanente, entre deux étapes : au-dessus du niveau `de`, jusqu'au niveau `a`. */
export function zonesEntre(monde, de, a) {
  if (!monde) return [];
  return [...monde.recompensesDe.keys()].map((id) => monde.zones.get(id)).filter((z) => z && z.niveau > de && z.niveau <= a).sort((x, y) => x.niveau - y.niveau);
}
export const recompensesEntre = ({ graph, monde }, de, a, lang = 'fr') => zonesEntre(monde, de, a).flatMap((z) => recompenses(monde, graph.nodes, z.id, lang));

/** Un passage en mots : { aPrendre, aRendre, gemmes, equipement }. vue : le build où il mène. */
export function nommerPassage({ graph, gemsById }, vue, p, lang = 'fr') {
  const nomTalent = (id) => graph.nodeLabel(graph.node(id), vue, lang);
  const gemme = (id) => { const g = gemsById.get(id); return (lang === 'en' && g?.nameEn) || g?.name || id; };
  const objet = (it) => (it ? (lang === 'en' && it.nameEn) || it.name : null);
  const majeur = (id) => ['notable', 'keystone', 'jewel'].includes(graph.node(id).type);
  const noms = (ids) => ids.filter(majeur).map(nomTalent);
  const autres = (ids) => ids.filter((id) => !majeur(id)).length;
  return {
    aPrendre: { talents: noms(p.prendre), autresPassifs: autres(p.prendre), ascendance: p.ascendance.map(nomTalent), recompensesDeQuete: p.quete.map(nomTalent) },
    aRendre: { talents: noms(p.rendre), autresPassifs: autres(p.rendre) },
    gemmes: {
      ajouter: p.gemmes.plus.map((g) => `${gemme(g.gemId)} (niveau ${g.level || 1})`),
      retirer: p.gemmes.moins.map(gemme),
      monter: p.gemmes.montent.map((g) => `${gemme(g.gemId)} : niveau ${g.de} à ${g.a}`),
      soutiensAjoutes: p.gemmes.soutiens.plus.map(gemme),
      soutiensRetires: p.gemmes.soutiens.moins.map(gemme),
    },
    equipement: p.objets.map((o) => ({ emplacement: nomEmplacement(o.slot, { graph, build: vue, lang }), avant: objet(o.avant), apres: objet(o.apres) })),
  };
}

/** Les étapes en clair, avec ce qui change de l'une à l'autre : pour l'IA et les textes. */
export function decrireEtapes(data, build, lang = 'fr') {
  const { graph } = data;
  const l = etapesDe(build);
  if (!l.length) return { evolutif: false, etapes: [] };
  const resume = resumeEtapes(build);
  const etapes = l.map((e, i) => {
    const vue = vueEtape(build, e.id);
    const [u, d] = [graph.pointsUsed(vue), graph.pointsAvailable(vue)];
    return {
      id: e.id,
      nom: e.nom,
      niveau: e.niveau,
      ouverte: e.ouverte,
      commencee: resume[i].commencee,
      note: e.note,
      points: { passifs: u.passive, disponibles: d.passive, ascendance: u.ascendancy },
      ...nommerPassage(data, vue, passage(graph, build, l[i - 1] || null, e), lang),
      recompensesDeQuete: recompensesEntre(data, l[i - 1]?.niveau ?? 0, e.niveau, lang).map((r) => `${r.titre ? `${r.titre} : ` : ''}${r.effets.join(r.choix ? ' ou ' : ', ')}`),
    };
  });
  return { evolutif: true, etapes };
}
