// Le monde du jeu pour le wiki : zones et Cartes, mécaniques, monnaies hors artisanat, classes. Données : data/monde.json
// (scripts/data/monde.mjs). Sans module Node : navigateur et tests.

/** Genres de zones, dans l'ordre du wiki : [genre, titre de sa section, précision, nom au singulier]. */
export const GENRES_ZONES = [
  ['carte', 'Cartes', "les Cartes ordinaires ; leur niveau dépend de la Pierre de téléportation", 'Carte'],
  ['citadelle', 'Citadelles', 'une par Fragment de Crise', 'Citadelle'],
  ['boss', 'Grands Boss', 'il faut souvent un objet pour les affronter', 'Zone de Boss'],
  ['anomalie', "Cartes d'Anomalie", 'accès plus difficile, Boss Mortels', "Carte d'Anomalie"],
  ['unique', 'Cartes Uniques', '', 'Carte Unique'],
  ['expedition', "Zones d'Expédition", "révélées avec un Journal de bord d'Expédition", "Zone d'Expédition"],
  ['tour', 'Tours des Prédécesseurs', '', 'Tour des Prédécesseurs'],
  ['special', 'Lieux particuliers', '', 'Lieu de fin de jeu'],
  ['marchand', 'Marchands itinérants', '', 'Marchand itinérant'],
  ['repaire', 'Repaires', 'à nettoyer une fois pour les débloquer', 'Repaire'],
  ['ligue', 'Conquerors of Wraeclast', 'les zones de la ligue en cours', 'Zone de la ligue'],
];
export const FAMILLES_MECANIQUES = [
  ['ligue', 'Grandes mécaniques', 'chacune a ses monstres, ses récompenses et son Boss'],
  ['epreuve', "Épreuves d'Ascendance", 'pour choisir une Ascendance et gagner ses Points de Talent'],
  ['rencontre', 'Rencontres', 'ce que vous croisez en chemin'],
  ['atlas', "Cartes et Atlas", 'la fin de jeu'],
];

/** Range les données du monde : zones par identifiant (morceaux et doublons compris), récompenses et quêtes par zone… */
export function indexerMonde(monde) {
  if (!monde) return null;
  const zones = new Map();
  for (const z of monde.zones) for (const id of [z.id, ...(z.aussi || [])]) zones.set(id, z);
  const ranger = (l, cles) => {
    const m = new Map();
    for (const x of l) for (const k of cles(x)) m.set(k, [...(m.get(k) || []), x]);
    return m;
  };
  const mecaniques = new Map(monde.mecaniques.map((m) => [m.id, m]));
  return {
    ...monde,
    zones,
    zonesListe: monde.zones,
    mecaniques,
    recompensesDe: ranger(monde.recompenses, (r) => [r.zone]),
    quetesDe: ranger(monde.quetes, (q) => q.zones || []),
    monnaies: new Map(monde.monnaies.map((m) => [m.id, m])),
    monnaiesListe: monde.monnaies,
    // une zone, une monnaie ou un terme du glossaire -> les mécaniques qui en parlent
    mecaniquesDeZone: ranger(monde.mecaniques, (m) => (m.zones || []).map((z) => zones.get(z)?.id).filter(Boolean)),
    mecaniquesDeMonnaie: ranger(monde.mecaniques, (m) => m.monnaies || []),
    mecaniquesDeTerme: ranger(monde.mecaniques, (m) => m.termes),
  };
}

const zoneDe = (m, id) => m.zones.get(id) || null;
export const acteDe = (m, n) => m.actes.find((a) => a.id === n) || null;
/** Zones d'un acte : la ville, puis les autres du niveau le plus bas au plus haut. */
export const zonesDeActe = (m, n) => m.zonesListe.filter((z) => z.acte === n);
/** La zone de fin de jeu qui porte ce nom de Carte ({ fr, en }), pour les échanges secrets de data/ameliorations.json. */
export const zoneDeCarte = (m, nom) => (nom && m?.zonesListe.find((z) => !z.acte && z.nom.fr === nom.fr && z.nom.en === nom.en)) || null;

/**
 * Où un objet commence à tomber, d'après le niveau de zone qu'il demande.
 * @returns { niveau, acte, zone } en campagne ; { niveau, palier } dans les Cartes (Palier 1 = niveau 65) ; { niveau } au-delà, et au niveau 1
 */
export function premierEndroit(m, niveau) {
  if (!m || !(niveau > 1)) return { niveau: 1 };
  // (les ruines vaal ont leur propre niveau, qui ne suit pas celui de l'acte)
  const zone = m.zonesListe.filter((z) => z.acte && !z.ville && !z.id.startsWith('Incursion') && z.niveau >= niveau).sort((a, b) => a.niveau - b.niveau || a.acte - b.acte)[0];
  if (zone && niveau < 65) return { niveau, acte: zone.acte, zone };
  const palier = Math.max(1, niveau - 64);
  return palier <= 16 ? { niveau, palier } : { niveau };
}

/** Nom de l'endroit où se range une zone : « Acte II », « Carte », « Zone de Boss »… */
export const genreDeZone = (m, z, lang = 'fr') => (z.acte ? acteDe(m, z.acte).nom[lang] : GENRES_ZONES.find(([g]) => g === z.genre)?.[3] || '');
/** Niveau à montrer : celui d'une ville ne sert à rien, celui d'une Carte ordinaire dépend de la Pierre de téléportation. */
export const niveauDeZone = (z) => (z.ville || z.id === 'IncursionHub' || (!z.acte && z.niveau <= 65) ? null : z.niveau);

/**
 * Récompenses permanentes d'une zone, prêtes à afficher : [{ zone, points?, passif?, titre, effets: [texte], choix, faire }].
 * nodes : passifs de l'arbre, dans la langue affichée ; choix : une seule des lignes, à choisir.
 */
export function recompenses(m, nodes, zoneId, lang = 'fr') {
  const fr = lang === 'fr';
  return (m.recompensesDe.get(zoneId) || []).map((r) => {
    if (r.points) return { zone: r.zone, points: r.points, titre: r.lieu?.[lang] || null, effets: [fr ? `${r.points} Points de Talent d'Ensemble d'armes` : `${r.points} Weapon Set Passive Skill Points`], choix: false, faire: r.faire?.fr };
    const n = nodes[r.passif];
    const effets = n.variants?.length ? n.variants.map((v) => v.stats.join(', ')) : n.stats;
    return { zone: r.zone, passif: n.id, titre: n.name, effets, choix: !!n.variants?.length, faire: r.faire?.fr || (n.quest?.name ? `${n.quest.name}.` : null) };
  });
}
/** La même chose en une ligne, pour une liste. */
export const gainDeZone = (m, nodes, zoneId, lang = 'fr') => recompenses(m, nodes, zoneId, lang).map((r) => r.effets.join(lang === 'fr' ? ' ou ' : ' or ')).join(' ; ');

/** Points de Talent d'Ensemble d'armes de la campagne : { acte: nombre }, et le total. */
export function pointsDeCampagne(m) {
  const parActe = {};
  for (const r of m.recompenses) if (r.points) parActe[zoneDe(m, r.zone).acte] = (parActe[zoneDe(m, r.zone).acte] || 0) + r.points;
  return { parActe, total: Object.values(parActe).reduce((a, b) => a + b, 0) };
}

const DOMAINES = ['uniques', 'gemmes', 'artisanat', 'augmentations', 'bases'];
const inverses = new WeakMap(); // données d'obtention -> source -> [[genre, id]]
function inverse(obtention) {
  if (!inverses.has(obtention)) {
    const m = new Map();
    for (const genre of DOMAINES) for (const [id, f] of Object.entries(obtention[genre])) for (const v of f.voies) if (typeof v === 'string') m.set(v, [...(m.get(v) || []), [genre, id]]);
    inverses.set(obtention, m);
  }
  return inverses.get(obtention);
}

/**
 * Ce que donnent ces sources (clés de data/obtention.json), par genre d'objet :
 * [{ genre, objets: [{ genre, id, nom, icone, sources: [clé] }], joueurs }] ; joueurs : relevé par des joueurs, pas écrit par le jeu.
 */
export function gagne({ objets: o, gems }, sources, lang = 'fr') {
  if (!o?.obtention || !sources?.length) return [];
  const inv = inverse(o.obtention);
  const parGemme = new Map((gems || []).map((g) => [g.id, g]));
  const trouver = {
    gemmes: (id) => { const g = parGemme.get(id); return g && { nom: g.name, icone: g.iconUrl }; },
    ...Object.fromEntries(['uniques', 'artisanat', 'augmentations', 'bases'].map((g) => [g, (id) => { const x = o[g].get(id); return x && { nom: x.nom[lang] || x.nom.fr, icone: x.icone }; }])),
  };
  const vus = new Map();
  for (const s of sources) for (const [genre, id] of inv.get(s) || []) {
    const cle = `${genre} ${id}`;
    if (vus.has(cle)) { vus.get(cle).sources.push(s); continue; }
    const x = trouver[genre](id);
    if (x) vus.set(cle, { genre, id, ...x, sources: [s] });
  }
  return DOMAINES.map((genre) => {
    const objets = [...vus.values()].filter((x) => x.genre === genre).sort((a, b) => a.nom.localeCompare(b.nom, lang));
    return { genre, objets, joueurs: objets.some((x) => x.sources.every((s) => o.obtention.sources[s].joueurs)) };
  }).filter((g) => g.objets.length);
}
