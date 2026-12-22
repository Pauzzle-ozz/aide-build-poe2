// Lecture de l'export du jeu (fait par `npm run jeu`) pour les générateurs de data/.
// Dossier : variable POE2_EXPORT, sinon celui noté dans sources/jeu-courant.txt.
//   tables/English/<Table>.json, tables/French/<Table>.json  rangées { _i, colonnes… }
//   fichiers/<chemin du jeu>                                  fichiers bruts (descriptions de stats, arbre…)
//   meta.json, resume.json, schema.json
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../lib/paths.mjs';
import { creerDescripteur, normaliserChemin } from './csd.mjs';
import { maison } from '../maison.mjs';

export const FICHIER_COURANT = path.join(ROOT, 'sources', 'jeu-courant.txt');

/** Dossier de l'export à utiliser, ou null (ou erreur si `obligatoire`) s'il n'y en a pas. */
export function dossierExport({ obligatoire = true } = {}) {
  let d = process.env.POE2_EXPORT || null;
  if (!d && fs.existsSync(FICHIER_COURANT)) d = fs.readFileSync(FICHIER_COURANT, 'utf8').trim() || null;
  if (d) d = path.resolve(ROOT, d);
  if (d && fs.existsSync(path.join(d, 'tables', 'English'))) return d;
  if (!obligatoire) return null;
  throw new Error(
    d ? `Export du jeu introuvable ou incomplet : ${d}` : 'Aucun export du jeu : lancez « npm run jeu » (ou indiquez POE2_EXPORT).',
  );
}

const caches = new Map();
function cacheDe(dossier) {
  if (!caches.has(dossier)) caches.set(dossier, { tables: new Map(), descripteur: null });
  return caches.get(dossier);
}

/**
 * Une table de l'export (gardée en mémoire).
 * @param nom nom du schéma (« Mods », « BaseItemTypes »…)
 * @param langue 'English' (défaut) ou 'French'
 * @returns rangées ; en français, null si la table n'a pas de version française (pas de texte à traduire)
 */
export function table(nom, langue = 'English', dossier = dossierExport()) {
  const c = cacheDe(dossier).tables;
  const cle = `${langue}/${nom}`;
  if (c.has(cle)) return c.get(cle);
  const f = path.join(dossier, 'tables', langue, `${nom}.json`);
  let rangees = null;
  if (fs.existsSync(f)) rangees = JSON.parse(fs.readFileSync(f, 'utf8'));
  else if (langue === 'English') throw new Error(`Table « ${nom} » absente de l'export (${dossier}).`);
  c.set(cle, rangees);
  return rangees;
}

/** Contenu brut d'un fichier extrait (chemin du jeu, insensible à la casse), ou null. */
export function fichierExtrait(chemin, dossier = dossierExport()) {
  const f = path.join(dossier, 'fichiers', normaliserChemin(chemin));
  return fs.existsSync(f) ? fs.readFileSync(f) : null;
}

/** Descriptions de statistiques de l'export (voir creerDescripteur dans csd.mjs), gardées en mémoire. Les textes que
 *  le jeu n'a pas traduits sont complétés par les traductions du projet, marquées `maison` (voir maison.mjs). */
export function descriptions(dossier = dossierExport()) {
  const c = cacheDe(dossier);
  c.descripteur ||= creerDescripteur((chemin) => fichierExtrait(chemin, dossier), { completer: maison().completerDescriptions });
  return c.descripteur;
}

/** meta.json de l'export (version du jeu, schéma…), ou null. */
export function metaExport(dossier = dossierExport()) {
  const f = path.join(dossier, 'meta.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

/** Vide le cache (après un nouvel export dans le même processus). */
export function viderCache() {
  caches.clear();
}
