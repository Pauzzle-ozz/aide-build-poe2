// Lecteur des descriptions de statistiques du jeu (data/statdescriptions/*.csd, UTF-16LE avec BOM).
// Syntaxe : docs/plan-1.0/recherche/01-fichiers-du-jeu.md § « Descriptions de stats ». Le rendu (variantes,
// fonctions de format, balises) est dans src/core/stat-format.mjs, partagé avec le navigateur.
import { decrireStats, decrireDescription } from '../../../src/core/stat-format.mjs';

const CONDITION = /^[!#\d|-]+$/;
// mots-clés de variante sans argument ; tous les autres prennent le mot suivant (« negate 1 », « reminderstring X »)
const SANS_ARGUMENT = new Set(['canonical_line', 'markup']);

/** Chemin d'un fichier du jeu tel que l'index le connaît : minuscules, barres obliques. */
export const normaliserChemin = (c) => c.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();

/** Texte d'un fichier .csd : chaîne, ou octets UTF-16LE (avec BOM) ou UTF-8 (avec BOM). */
export function decoderCsd(source) {
  if (typeof source === 'string') return source.replace(/^\uFEFF/, '');
  const o = source instanceof Uint8Array ? source : new Uint8Array(source);
  const utf8 = o[0] === 0xef && o[1] === 0xbb && o[2] === 0xbf;
  return new TextDecoder(utf8 ? 'utf-8' : 'utf-16le').decode(o).replace(/^\uFEFF/, '');
}

/** Une ligne de variante : conditions, drapeaux (table_only, gem_quality), "texte", fonctions. */
export function lireVariante(ligne) {
  const q1 = ligne.indexOf('"');
  const q2 = ligne.lastIndexOf('"');
  if (q1 < 0 || q2 <= q1) return null;
  const avant = ligne.slice(0, q1).trim().split(/\s+/).filter(Boolean);
  const apres = ligne.slice(q2 + 1).trim().split(/\s+/).filter(Boolean);
  const v = { conditions: avant.filter((t) => CONDITION.test(t)), texte: ligne.slice(q1 + 1, q2) };
  for (const d of avant.filter((t) => !CONDITION.test(t))) {
    if (d === 'table_only') v.tableau = true;
    else if (d === 'gem_quality') v.qualiteGemme = true;
    else (v.drapeaux ||= []).push(d);
  }
  const fonctions = [];
  for (let k = 0; k < apres.length; k++) {
    const nom = apres[k];
    const arg = apres[k + 1];
    if (SANS_ARGUMENT.has(nom) || arg === undefined) fonctions.push([nom]);
    else { fonctions.push([nom, /^-?\d+$/.test(arg) ? Number(arg) : arg]); k++; }
  }
  if (fonctions.length) v.fonctions = fonctions;
  return v;
}

/**
 * Lit un fichier .csd.
 * @param source texte ou octets du fichier
 * @param options langues : langues gardées en plus de l'anglais (défaut : ['French'] ; null = toutes)
 * @returns { includes: [chemins], descriptions: [{ stats, id?, langues }], sansDescription: [stats] }
 */
export function lireCsd(source, { langues = ['French'] } = {}) {
  const lignes = decoderCsd(source).split(/\r?\n/);
  const garder = (l) => l === 'English' || langues === null || langues.includes(l);
  const res = { includes: [], descriptions: [], sansDescription: [] };
  let i = 0;
  const suivante = () => {
    while (i < lignes.length && !lignes[i].trim()) i++;
    return i < lignes.length ? lignes[i++].trim() : null;
  };
  const lireVariantes = () => {
    const n = parseInt(suivante(), 10);
    const out = [];
    for (let k = 0; k < n; k++) {
      const v = lireVariante(suivante() ?? '');
      if (v) out.push(v);
    }
    return out;
  };
  while (i < lignes.length) {
    const ligne = suivante();
    if (ligne === null) break;
    const mot = ligne.split(/\s+/)[0];
    if (mot === 'include') {
      const m = ligne.match(/"([^"]+)"/);
      if (m) res.includes.push(normaliserChemin(m[1]));
    } else if (mot === 'no_description') {
      res.sansDescription.push(...ligne.split(/\s+/).slice(1));
    } else if (mot === 'description') {
      const entete = suivante().split(/\s+/);
      const n = parseInt(entete[0], 10);
      const d = { stats: entete.slice(1, 1 + n), langues: { English: lireVariantes() } };
      const id = ligne.split(/\s+/)[1];
      if (id) d.id = id;
      while (i < lignes.length && lignes[i].trim().startsWith('lang ')) {
        const langue = suivante().match(/"([^"]+)"/)?.[1];
        const variantes = lireVariantes();
        if (langue && garder(langue)) d.langues[langue] = variantes;
      }
      res.descriptions.push(d);
    }
    // autres lignes (no_identifiers…) : sans intérêt
  }
  return res;
}

/**
 * Descriptions de plusieurs fichiers, avec la chaîne des `include` et un index stat → description.
 * @param lireFichier (chemin en minuscules) => octets ou texte, null si absent
 * @param options completer : (fichier lu) => fichier, pour ajouter des textes (traductions du projet, maison.mjs)
 */
export function creerDescripteur(lireFichier, { langues = ['French'], completer = (f) => f } = {}) {
  const fichiers = new Map();
  const index = new Map();

  function fichier(chemin) {
    const c = normaliserChemin(chemin);
    if (!fichiers.has(c)) {
      const brut = lireFichier(c);
      fichiers.set(c, brut == null ? null : completer(lireCsd(brut, { langues })));
    }
    return fichiers.get(c);
  }

  /** Le fichier puis ses parents (include), du plus précis au plus général. */
  function portee(chemin) {
    const ordre = [];
    const vus = new Set();
    const visiter = (c) => {
      c = normaliserChemin(c);
      if (vus.has(c)) return;
      vus.add(c);
      const f = fichier(c);
      if (!f) {
        if (ordre.length === 0) throw new Error(`Fichier de descriptions introuvable : ${c}`);
        return;
      }
      ordre.push({ chemin: c, fichier: f });
      for (const inc of f.includes) visiter(inc);
    };
    visiter(chemin);
    return ordre;
  }

  /** Index stat → { description, profondeur, ordre, fichier } pour un fichier et ses parents. */
  function indexDe(chemin) {
    const c = normaliserChemin(chemin);
    if (index.has(c)) return index.get(c);
    const carte = new Map();
    const chaine = portee(c);
    // du plus général au plus précis : le fichier le plus précis l'emporte
    for (let profondeur = chaine.length - 1; profondeur >= 0; profondeur--) {
      const { chemin: source, fichier: f } = chaine[profondeur];
      f.descriptions.forEach((description, ordre) => {
        for (const s of description.stats) carte.set(s, { description, profondeur, ordre, fichier: source });
      });
      for (const s of f.sansDescription) carte.set(s, { description: null, profondeur, ordre: -1, fichier: source });
    }
    index.set(c, carte);
    return carte;
  }

  return {
    fichier,
    portee,
    index: indexDe,
    /** Description d'une stat (ou null si absente / sans texte). */
    trouver: (chemin, stat) => indexDe(chemin).get(stat)?.description ?? null,
    /** Lignes affichées pour { stat: valeur } (voir decrireStats dans src/core/stat-format.mjs). */
    decrire: (chemin, stats, options) => {
      const carte = indexDe(chemin);
      return decrireStats((s) => carte.get(s) ?? null, stats, options);
    },
    decrireDescription,
  };
}
