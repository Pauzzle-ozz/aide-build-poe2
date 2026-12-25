// Joyaux : dans quelles Châsses ils vont, lesquels comptent, et sur quels passifs ils agissent.
//
// Un joyau est un objet 1.0 comme un autre, rangé dans build.items sous le nom d'emplacement de Path of Building :
//   « Jewel <id du nœud> »            Châsse de Joyau de l'arbre ;
//   « <emplacement> Jewel Socket <n> » Châsse de Joyau d'un objet équipé (Tabula Rasa, certaines Bagues uniques).
// Il y reste même si la Châsse n'est plus attribuée : il ne compte plus, et revient avec elle.
//
// Règles suivies : textes du jeu, et Path of Building (Modules/CalcSetup.lua, Classes/ItemsTab.lua:IsItemValidForSlot).
// Sans module Node : serveur local, navigateur, outils MCP.
import { lignesMod, modsAjoutes, valeursMax, variantesDe, ligneVisible } from './items-model.mjs';

export const CLASSE_JOYAU = 'Jewel';
const ARBRE = /^Jewel (\d+)$/;
const OBJET = /^(.+) Jewel Socket (\d+)$/;

export const slotJoyau = (id) => `Jewel ${id}`;
/** Nœud de l'arbre d'un emplacement « Jewel 1234 », ou null. */
export const noeudDuSlot = (slot) => Number(ARBRE.exec(slot)?.[1]) || null;
/** { slot, rang } de l'objet qui porte une Châsse « Ring 1 Jewel Socket 1 », ou null. */
export const parentDuSlot = (slot) => {
  const m = OBJET.exec(slot);
  return m ? { slot: m[1], rang: Number(m[2]) } : null;
};
export const estSlotJoyau = (slot) => ARBRE.test(slot) || OBJET.test(slot);

/** Genre d'une base de joyau : 'basique' (Rubis, Émeraude, Saphir, Diamant), 'rayon' (perdu dans le temps) ou 'intemporel'. */
export function genreJoyau(base) {
  if (base?.classe !== CLASSE_JOYAU) return null;
  if (base.implicites?.includes('JewelRadiusImplicit')) return 'rayon';
  return /JewelTimeless$/.test(base.id) ? 'intemporel' : 'basique';
}

/** Stats du jeu d'un objet, additionnées : { idStat: valeur } (valeurs choisies, sinon le haut des plages). */
export function statsObjet(o, item) {
  const out = {};
  const ajouter = (mod, valeurs) => {
    const vals = valeurs || valeursMax(mod);
    (mod.stats || []).forEach(([id], i) => { out[id] = (out[id] || 0) + vals[i]; });
  };
  const lignes = [...(item.implicites || []), ...(item.mods || [])];
  const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
  if (u) {
    const versions = variantesDe(u, item.variante);
    for (const l of [...(u.implicites || []), ...(u.mods || [])]) if (ligneVisible(l, versions)) ajouter(l, l.mod && lignes.find((x) => x.id === l.mod)?.valeurs);
    for (const l of modsAjoutes(o, u, item)) ajouter(o.mods.get(l.id), l.valeurs);
  } else for (const l of lignes) if (o.mods.has(l.id)) ajouter(o.mods.get(l.id), l.valeurs);
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Châsses
// ---------------------------------------------------------------------------------------------------------

const SENESTRE = 'Sinister Jewel Socket';
/** Genre d'une Châsse de l'arbre : 'arbre', 'senestre', 'phylactere' (Liche), ou null si ce nœud n'en est pas une. */
export function genreChasse(noeud) {
  if (noeud?.containJewelSocket) return 'phylactere';
  if (noeud?.type !== 'jewel') return null;
  // (dans la vue anglaise de l'interface, les deux langues sont échangées)
  return [noeud.nameEn, noeud.name, ...(noeud.statsEn || []), ...(noeud.stats || [])].includes(SENESTRE) ? 'senestre' : 'arbre';
}

// Les Voix : ordre des Châsses Sénestres attribuées (Path of Building, voicesSinisterSocketAliases)
const rangVoix = (n) => Number(/^voices_jewel_slot(\d)/.exec(n.stringId || '')?.[1]) || null;
const _voix = new WeakMap();
function chassesVoix(graph) {
  if (!_voix.has(graph)) _voix.set(graph, Object.values(graph.nodes).filter((n) => genreChasse(n) === 'senestre' && rangVoix(n)).sort((a, b) => rangVoix(a) - rangVoix(b)));
  return _voix.get(graph);
}

/** Bases acceptées par les Châsses d'un objet (« Vous pouvez uniquement Enchâsser des Joyaux de type Saphir… »). */
const TYPES_ACCEPTES = { local_can_only_socket_ruby_gems: 'Ruby', local_can_only_socket_emerald_gems: 'Emerald', local_can_only_socket_sapphire_gems: 'Sapphire' };

/** Nombre de Châsses de Joyau d'un objet (« J J » dans les données des uniques). */
export function chassesDeJoyau(o, item) {
  const u = item?.uniqueId ? o.uniques.get(item.uniqueId) : null;
  return (u?.chasses?.match(/J/g) || []).length;
}

/**
 * Pourquoi ce joyau ne va pas dans cette Châsse (phrase), ou null s'il y va.
 * @param chasse { genre: 'arbre' | 'senestre' | 'phylactere' | 'objet', porteur (objet équipé, pour 'objet') }
 */
export function refusJoyau(o, chasse, item) {
  const base = o.bases.get(item?.baseId);
  const genre = genreJoyau(base);
  if (!genre) return "Seul un Joyau va dans une Châsse de Joyau.";
  const unique = item.rarity === 'UNIQUE';
  if (chasse.genre === 'senestre' && unique) return "Une Châsse de Joyau Sénestre n'accepte pas de Joyau unique.";
  if (chasse.genre === 'phylactere' && (unique || genre !== 'basique')) return "Le Phylactère cristallin n'accepte qu'un Joyau basique non-Unique.";
  if (chasse.genre === 'objet' && chasse.porteur) {
    const stats = statsObjet(o, chasse.porteur);
    const types = Object.keys(TYPES_ACCEPTES).filter((s) => stats[s]).map((s) => TYPES_ACCEPTES[s]);
    if (types.length && !types.includes(base.nom.en)) {
      const noms = types.map((t) => o.basesParNom.get(t.toLowerCase())?.nom.fr || t).join(' ou ');
      return `Cette Châsse n'accepte que des Joyaux de type ${noms}.`;
    }
  }
  return null;
}

/** Clé et nombre d'exemplaires permis d'un joyau unique (« Maximum de : 1 ») ; les Joyaux intemporels partagent la même limite. */
export function limiteJoyau(o, item) {
  const u = item?.uniqueId ? o.uniques.get(item.uniqueId) : null;
  if (!u?.limite) return null;
  const historique = /historic/i.test(String(u.limite));
  return { cle: historique ? 'Historic' : u.nom.en, nom: historique ? 'Joyau intemporel' : u.nom.fr, nombre: parseInt(u.limite, 10) || 1 };
}

/**
 * Toutes les Châsses de Joyau d'un build : celles de l'arbre (attribuées, ou qui gardent un joyau), celles que donne
 * « Les Voix », et celles des objets équipés.
 * @param alloc nœuds attribués (par défaut : ceux du build)
 * @returns [{ slot, id (nœud) | null, parent (emplacement) | null, porteur, genre, ouverte, item | null, actif, raison }]
 *   actif : le joyau compte ; raison : pourquoi il ne compte pas.
 */
export function chassesJoyaux(build, { graph, objets: o }, alloc = null) {
  const items = build.items || {};
  const pris = alloc || new Set((build.tree?.nodes || []).map(Number));
  const out = [];
  const vues = new Set();
  const compte = new Map();
  let voix = 0;
  const juger = (c) => {
    c.actif = false;
    c.raison = null;
    if (!c.item) return c;
    if (!c.ouverte) c.raison = c.genre === 'objet' ? "Aucun objet équipé n'offre plus cette Châsse." : "Cette Châsse n'est pas attribuée dans l'arbre.";
    else c.raison = refusJoyau(o, c, c.item);
    if (c.raison) return c;
    const lim = limiteJoyau(o, c.item);
    if (lim) {
      const n = compte.get(lim.cle) || 0;
      if (n >= lim.nombre) c.raison = `Déjà ${lim.nombre} « ${lim.nom} » dans le build : c'est le maximum.`;
      else compte.set(lim.cle, n + 1);
    }
    c.actif = !c.raison;
    if (c.actif) voix = Math.max(voix, statsObjet(o, c.item).unique_jewel_grants_x_voices_jewel_sockets || 0);
    return c;
  };
  const arbre = (n, ouverte) => {
    vues.add(n.id);
    out.push(juger({ slot: slotJoyau(n.id), id: n.id, parent: null, porteur: null, genre: genreChasse(n), ouverte, item: items[slotJoyau(n.id)] || null }));
  };
  for (const id of [...pris].sort((a, b) => a - b)) {
    const n = graph.node(id);
    if (n && genreChasse(n)) arbre(n, true);
  }
  if (voix) for (const n of chassesVoix(graph).slice(0, voix)) if (!vues.has(n.id)) arbre(n, true);
  for (const [slot, it] of Object.entries(items)) {
    if (!it || estSlotJoyau(slot)) continue;
    const nb = chassesDeJoyau(o, it);
    for (let i = 1; i <= nb; i++) {
      const s = `${slot} Jewel Socket ${i}`;
      vues.add(s);
      out.push(juger({ slot: s, id: null, parent: slot, porteur: it, genre: 'objet', ouverte: true, item: items[s] || null }));
    }
  }
  // joyaux gardés dans une Châsse qui n'est plus là
  for (const [slot, it] of Object.entries(items)) {
    if (!it || !estSlotJoyau(slot)) continue;
    const id = noeudDuSlot(slot);
    if (vues.has(id ?? slot)) continue;
    const n = id && graph.node(id);
    out.push(juger({ slot, id, parent: parentDuSlot(slot)?.slot || null, porteur: null, genre: (n && genreChasse(n)) || (id ? 'arbre' : 'objet'), ouverte: false, item: it }));
  }
  return out;
}

/** La Châsse d'un emplacement (même vide, même si elle n'est pas attribuée), ou null si ce nœud n'en est pas une. */
export function chasseDuSlot(build, data, slot) {
  const c = chassesJoyaux(build, data).find((x) => x.slot === slot);
  if (c) return c;
  const n = data.graph.node(noeudDuSlot(slot));
  if (n && genreChasse(n)) return { slot, id: n.id, parent: null, porteur: null, genre: genreChasse(n), ouverte: false, item: null, actif: false, raison: null };
  const p = parentDuSlot(slot);
  return p ? { slot, id: null, parent: p.slot, porteur: null, genre: 'objet', ouverte: false, item: null, actif: false, raison: null } : null;
}

const _reperes = new WeakMap();
/** Talent éminent le plus proche d'une Châsse : sert à la situer dans l'arbre (« près de … »). */
export function repereChasse(graph, id) {
  if (!_reperes.has(graph)) _reperes.set(graph, new Map());
  const cache = _reperes.get(graph);
  if (!cache.has(id)) {
    const s = graph.node(id);
    let mieux = null;
    if (genreChasse(s) === 'arbre') {
      for (const n of Object.values(graph.nodes)) {
        if ((n.type !== 'notable' && n.type !== 'keystone') || !n.links.length || n.ascendancy || n.isQuestReward) continue;
        const d = Math.hypot(n.x - s.x, n.y - s.y);
        if (!mieux || d < mieux[0]) mieux = [d, n];
      }
    }
    cache.set(id, mieux?.[1] || null);
  }
  return cache.get(id);
}

/** Nom d'une Châsse : { nom, detail } — « Châsse de Joyau », « près de Cœur de fer ». */
export function nomChasse(graph, slot, { build = null, lang = 'fr', slotLabel = null } = {}) {
  const id = noeudDuSlot(slot);
  const n = id && graph?.node(id);
  if (n) {
    const r = repereChasse(graph, id);
    return { nom: graph.nodeLabel(n, build, lang), detail: r ? `près de «\u00a0${graph.nodeLabel(r, build, lang)}\u00a0»` : null };
  }
  const p = parentDuSlot(slot);
  return { nom: 'Châsse de Joyau', detail: p && slotLabel ? `${slotLabel[p.slot] || p.slot}${p.rang > 1 ? `, Châsse ${p.rang}` : ''}` : null };
}

// ---------------------------------------------------------------------------------------------------------
// Rayon
// ---------------------------------------------------------------------------------------------------------

const RAYONS_TEMPS = ['Small', 'Medium', 'Large', 'VeryLarge']; // local_jewel_display_radius_change : 0 à 3
/**
 * Rayon d'action d'un joyau, ou null s'il n'en a pas.
 * @param plus % d'Augmentation du rayon des joyaux « perdus dans le temps » non uniques (Lignes telluriques baryaniques)
 * @returns { id, nom: { fr, en }, min, max } en unités de l'arbre (min > 0 : anneau)
 */
export function rayonJoyau(o, graph, item, { plus = 0 } = {}) {
  const base = o.bases.get(item?.baseId);
  const liste = graph.tree.jewelRadii || [];
  const rendre = (r, facteur = 1) => r && { id: r.id, nom: { fr: r.name, en: r.nameEn }, min: 0, max: r.radius * facteur };
  if (genreJoyau(base) === 'rayon') {
    const rang = Math.min(3, statsObjet(o, item).local_jewel_display_radius_change || 0);
    return rendre(liste.find((r) => r.id === RAYONS_TEMPS[rang]), item.rarity === 'UNIQUE' ? 1 : 1 + plus / 100);
  }
  const u = item?.uniqueId ? o.uniques.get(item.uniqueId) : null;
  if (!u?.rayon) return null;
  if (u.rayon.en !== 'Variable') return rendre(liste.find((r) => r.nameEn === u.rayon.en));
  // Métamorphose contrôlée : un anneau par variante, « Only affects Passives in Medium Ring »
  const versions = variantesDe(u, item.variante);
  const anneau = (u.mods || []).filter((l) => ligneVisible(l, versions)).map((l) => /^Only affects Passives in (.+) Ring$/.exec(l.texte?.en?.[0] || '')?.[1]).find(Boolean);
  const r = liste.find((x) => x.nameEn === anneau);
  return r ? { id: r.id, nom: { fr: r.name, en: r.nameEn }, min: r.ring[0], max: r.ring[1] } : null;
}

/** Passifs (Mineurs, d'attribut, éminents, charnières) dans le rayon d'une Châsse de l'arbre : ensemble d'identifiants. */
export function passifsDansRayon(graph, id, rayon) {
  const s = graph.node(id);
  const out = new Set();
  // les Châsses Sénestres et le Phylactère n'ont pas de rayon
  if (!rayon || genreChasse(s) !== 'arbre') return out;
  for (const n of Object.values(graph.nodes)) {
    if (!['normal', 'notable', 'keystone'].includes(n.type) || n.isQuestReward || n.ascendancy || !n.links.length) continue;
    const d2 = (n.x - s.x) ** 2 + (n.y - s.y) ** 2;
    if (d2 <= rayon.max ** 2 && d2 >= rayon.min ** 2) out.add(n.id);
  }
  return out;
}

/** Genre d'un passif pour les joyaux « perdus dans le temps » : 'mineurs', 'eminents' ou null (attribut, Talent charnière…). */
export const genrePassif = (n) => (n.isQuestReward || n.ascendancy ? null : n.type === 'notable' ? 'eminents' : n.type === 'normal' && !n.isAttribute ? 'mineurs' : null);

/**
 * Ce qu'un joyau « perdu dans le temps » donne à chaque passif attribué de son rayon : { mineurs, eminents }, chacun
 * { lignes ajoutées, effet: % d'Augmentation d'Effet du passif }.
 */
export function lignesRenfort(o, item, lang = 'fr') {
  const stats = statsObjet(o, item);
  const effet = (mot) => stats[`local_jewel_${mot}_passive_in_radius_effect_+%`] || 0;
  const out = { mineurs: { lignes: [], effet: effet('small') }, eminents: { lignes: [], effet: effet('notable') } };
  for (const l of item.mods || []) {
    const m = o.mods.get(l.id);
    if (m?.passifs) out[m.passifs].lignes.push(...lignesMod(o, { ...m, passifs: undefined }, l.valeurs || valeursMax(m), lang));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Uniques qui changent l'arbre
// ---------------------------------------------------------------------------------------------------------

// « Vous pouvez attribuer des Points de Talent depuis le point de départ de… » : attributs du départ
const DEPARTS = { str: 'Warrior', dex: 'Ranger', int: 'Sorceress', strdex: 'Mercenary', strint: 'Druid', dexint: 'Shadow' };
const LIBRES = 'Passives in Radius can be Allocated without being connected to your tree';

/**
 * Ce que les joyaux uniques changent aux règles de l'arbre (branché sur le graphe par data-index.mjs).
 * @returns null (rien) ou { departs: [nœuds de départ en plus], libres: Map(passif attribuable sans lien → nœud de la Châsse) }
 */
export function effetsArbre(build, data, alloc) {
  const { graph, objets: o } = data;
  const concernes = Object.entries(build.items || {}).filter(([slot, it]) => it?.uniqueId && noeudDuSlot(slot) && alloc.has(noeudDuSlot(slot)));
  if (!concernes.length) return null;
  const departs = [];
  const libres = new Map();
  for (const c of chassesJoyaux(build, data, alloc)) {
    if (!c.actif || !c.id || !c.item.uniqueId) continue;
    for (const s of Object.keys(statsObjet(o, c.item))) {
      const classe = DEPARTS[/^local_jewel_can_allocate_passives_from_(\w+)_start$/.exec(s)?.[1]];
      const depart = classe && graph.classById[classe]?.startNode;
      if (depart) departs.push(depart);
    }
    if (o.uniques.get(c.item.uniqueId).mods?.some((l) => l.texte?.en?.includes(LIBRES))) {
      for (const id of passifsDansRayon(graph, c.id, rayonJoyau(o, graph, c.item))) if (!libres.has(id)) libres.set(id, c.id);
    }
  }
  return departs.length || libres.size ? { departs, libres } : null;
}

/** Branche sur un graphe les règles des joyaux uniques (Double personnalité, Métamorphose contrôlée). */
export function brancherJoyaux(graph, objets) {
  graph.effetsJoyaux = (build, alloc) => effetsArbre(build, { graph, objets }, alloc);
  return graph;
}
