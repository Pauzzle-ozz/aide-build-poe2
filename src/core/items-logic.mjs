// Règles des objets 1.0 sur les données générées depuis les fichiers du jeu (data/bases.json, data/mods.json,
// data/stat-texts.json, data/socketables.json, data/uniques.json : voir scripts/data/items.mjs).
// Sans module Node : sert au serveur, aux outils MCP et au navigateur (éditeur d'objets de l'Acte 3).
//
// Méthode et validation : docs/plan-1.0/recherche/06-objets.md § 2.2 à 2.4.
//   - Affixe possible sur une base = même domaine, bon genre (préfixe / suffixe…), et poids d'apparition > 0 : on
//     parcourt les étiquettes de poids du mod DANS L'ORDRE, la première portée par la base donne le poids, puis
//     on le multiplie par le premier poids de génération qui correspond (Item:GetModSpawnWeight de Path of
//     Building). En 1.0 les poids valent 0 ou 1 : « possible / impossible », pas de probabilités.
//   - Niveau : un mod apparaît si niveau de l'objet ≥ niveau du mod ; un seul mod par famille sur un objet.
//   - Palier (« Palier : 5 » du jeu) : rang du mod parmi ceux du même groupe (ModType) et du même genre possibles
//     sur la base, du plus haut niveau (Palier 1) au plus bas, en comptant aussi ceux au-dessus du niveau de
//     l'objet.
//   - Niveau requis d'un objet = max(niveau requis de la base, floor(0,8 × niveau de chaque mod), niveau des
//     Augmentations enchâssées) — règle de Path of Building, cohérente avec le jeu.
import { decrireStats } from './stat-format.mjs';

/** Domaines des mods (table Mods du jeu ; les noms d'énumération du schéma viennent de PoE1 : numéros seulement). */
export const DOMAINES = {
  objet: 1, // équipement : affixes, implicites, corruption
  flacon: 2, // flacons et charmes
  joyau: 11,
  profane: 28, // Modificateurs Profanés
  marqueDeSang: 30, // Marques de sang
  membre: 39, // Membres transcendants (implicites)
  piece: 40, // Pièce de Prospéro
};

/** Genre d'un mod (colonne GenerationType du jeu). */
export const GENRES = { 1: 'prefixe', 2: 'suffixe', 3: 'implicite', 5: 'corruption' };

/** Facteur du niveau requis apporté par un mod (Path of Building). */
export const FACTEUR_NIVEAU_REQUIS = 0.8;

/** Index des données d'objets : { bases, mods, … } → Maps par identifiant (à faire une fois). */
export function indexerObjets({ bases = { bases: [] }, mods = { mods: [] } } = {}) {
  return {
    bases: new Map(bases.bases.map((b) => [b.id, b])),
    mods: new Map(mods.mods.map((m) => [m.id, m])),
    classes: new Map((bases.classes || []).map((c) => [c.id, c])),
  };
}

/** Poids d'apparition d'un mod sur un objet portant ces étiquettes (Set ou tableau). 0 = impossible. */
export function poidsMod(mod, etiquettes) {
  const porte = etiquettes instanceof Set ? etiquettes : new Set(etiquettes);
  for (const [tag, poids] of mod.poids || []) {
    if (!porte.has(tag)) continue;
    let p = poids;
    for (const [t, pct] of mod.poidsGeneration || []) {
      if (porte.has(t)) {
        p = (p * pct) / 100;
        break;
      }
    }
    return p;
  }
  return 0;
}

/**
 * Mods possibles sur une base.
 * @param base entrée de bases.json
 * @param mods liste des mods (mods.json → .mods)
 * @param options
 *   niveau : niveau de l'objet (défaut : sans limite) ;
 *   genres : ['prefixe', 'suffixe'] par défaut ('corruption' pour l'Orbe vaal) ;
 *   domaine : domaine des mods (défaut : celui de la base ; DOMAINES.profane, DOMAINES.marqueDeSang…) ;
 *   familles : familles déjà présentes sur l'objet (exclues) ;
 *   etiquettes : étiquettes en plus de celles de la base.
 */
export function affixesPossibles(base, mods, options = {}) {
  const { niveau = Infinity, genres = ['prefixe', 'suffixe'], domaine = base.domaine, familles = [], etiquettes = [] } = options;
  const porte = new Set([...(base.etiquettes || []), ...etiquettes]);
  const prises = new Set(familles);
  return mods.filter(
    (m) =>
      m.domaine === domaine &&
      genres.includes(m.genre) &&
      m.niveau <= niveau &&
      !(m.familles || []).some((f) => prises.has(f)) &&
      poidsMod(m, porte) > 0,
  );
}

/**
 * Paliers des mods possibles sur une base : Map id → { palier, nombre } (1 = le plus haut niveau).
 * À appeler sur TOUS les mods possibles (sans limite de niveau), comme le jeu.
 */
export function paliers(possibles) {
  const groupes = new Map();
  for (const m of possibles) {
    const cle = `${m.genre}|${m.groupe}`;
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(m);
  }
  const out = new Map();
  for (const liste of groupes.values()) {
    liste.sort((a, b) => b.niveau - a.niveau || a.id.localeCompare(b.id));
    liste.forEach((m, i) => out.set(m.id, { palier: i + 1, nombre: liste.length }));
  }
  return out;
}

/** Palier d'un mod sur une base (null s'il n'y est pas possible). */
export function palierSurBase(base, mods, idMod, options = {}) {
  const mod = mods.find((m) => m.id === idMod);
  if (!mod) return null;
  const possibles = affixesPossibles(base, mods, { genres: [mod.genre], domaine: mod.domaine, etiquettes: options.etiquettes });
  return paliers(possibles).get(idMod) ?? null;
}

/**
 * Nombre maximal d'affixes pour une rareté ('normal', 'magic', 'rare') : { prefixes, suffixes, min, max }.
 * Lu dans bases.json → raretes (table Rarity du jeu).
 */
export function limitesRarete(raretes, rarete) {
  return raretes?.[rarete] ?? null;
}

/** Niveau requis d'un objet : base, mods (niveau du mod × 0,8), Augmentations enchâssées (niveau requis). */
export function niveauRequis(base, mods = [], augmentations = []) {
  let n = base?.niveauRequis ?? 1;
  for (const m of mods) if (m?.niveau) n = Math.max(n, Math.floor(m.niveau * FACTEUR_NIVEAU_REQUIS));
  for (const a of augmentations) if (a?.niveau) n = Math.max(n, a.niveau);
  return n;
}

// --- Noms ------------------------------------------------------------------------------------------------

const ACCORD = /<(if|elif):(\w+)>\{([^{}]*)\}|<else>\{([^{}]*)\}/g;
/** Genre par défaut d'une base sans genre (Inflection vide, souvent une base non traduite) : le jeu a pris le
 *  féminin singulier sur la seule copie observée (« Vicieuse » sur « Dread Longsword », 06 § 7.2). À confirmer. */
export const GENRE_PAR_DEFAUT = 'FS';

/** Genre d'une base (colonne Inflection : 'M', 'F', 'MP', 'FP') → forme des noms d'affixes ('MS', 'FS', 'MP', 'FP'). */
const FORMES = { M: 'MS', F: 'FS', MS: 'MS', FS: 'FS', MP: 'MP', FP: 'FP' };

/**
 * Nom d'affixe accordé au genre de la base : « <if:MS>{Vicieux}<elif:FS>{Vicieuse}… » → « Vicieuse ».
 * @param genre genre de la base (bases.json → genre : 'M', 'F', 'MP', 'FP') ; vide = GENRE_PAR_DEFAUT
 */
export function nomAccorde(nom, genre) {
  if (!nom || !nom.includes('<')) return nom || '';
  genre = FORMES[genre] || GENRE_PAR_DEFAUT;
  const formes = new Map();
  let autre = null;
  let premier = null;
  for (const m of nom.matchAll(ACCORD)) {
    if (m[4] !== undefined) autre = m[4];
    else {
      formes.set(m[2], m[3]);
      premier ??= m[3];
    }
  }
  return formes.get(genre) ?? autre ?? premier ?? nom.replace(/<[^>]*>|[{}]/g, '');
}

/**
 * Nom d'un objet magique, selon les formats du jeu (bases.json → libelles : « {0} {1} {2} » en français,
 * la base d'abord ; « {1} {0} {2} » en anglais).
 */
export function nomMagique(libelles, langue, nomBase, prefixe, suffixe) {
  const l = libelles?.[langue];
  if (!l) return [prefixe, nomBase, suffixe].filter(Boolean).join(' ');
  const gabarit = prefixe && suffixe ? l.prefixeSuffixe : prefixe ? l.prefixe : suffixe ? l.suffixe : '{0}';
  const vals = prefixe ? [nomBase, prefixe, suffixe] : [nomBase, suffixe];
  return gabarit.replace(/\{(\d)\}/g, (_, i) => vals[Number(i)] ?? '').replace(/\s+/g, ' ').trim();
}

// --- Textes ----------------------------------------------------------------------------------------------

/** Fonction de recherche pour decrireStats, sur data/stat-texts.json (descriptions déjà dans l'ordre du jeu). */
export function trouveurTextes(statTexts) {
  return (id) => {
    const i = statTexts.stats[id];
    if (i === undefined) return null;
    if (i < 0) return { description: null, profondeur: 0, ordre: -1 };
    return { description: statTexts.descriptions[i], profondeur: 0, ordre: i };
  };
}

/** { idStat: valeur } d'un mod : valeurs données (dans l'ordre des stats), sinon les plages du jeu. */
export function statsDuMod(mod, valeurs = null) {
  const out = {};
  (mod.stats || []).forEach(([id, min, max], i) => {
    const v = valeurs?.[i];
    out[id] = v != null ? v : min === max ? min : { min, max };
  });
  return out;
}

/**
 * Lignes affichées d'un mod (ou de plusieurs mods additionnés), dans l'ordre du jeu.
 * @param statTexts data/stat-texts.json
 * @param stats { idStat: nombre | { min, max } }
 * @param options langue ('French' | 'English'), et les options de decrireStats (balises…)
 */
export function decrireStatsObjet(statTexts, stats, options = {}) {
  return decrireStats(trouveurTextes(statTexts), stats, options);
}
