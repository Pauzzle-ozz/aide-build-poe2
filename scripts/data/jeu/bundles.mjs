// Accès aux fichiers du jeu dans les « bundles » Steam (Bundles2/_.index.bin), avec pathofexile-dat.
// Dans l'index 1.0, les chemins sont en minuscules (data/balance/mods.datc64).
//
// getFileInfo de la bibliothèque parcourt toute la table des fichiers (~5 millions d'entrées) à chaque appel :
// des minutes pour quelques milliers de fichiers. On construit donc une fois une table hachage → entrée.
import fs from 'node:fs/promises';
import path from 'node:path';
import { decompressSliceInBundle, decompressedBundleSize, readIndexBundle } from 'pathofexile-dat/bundles.js';
import { normaliserChemin } from './csd.mjs';

const TAILLE_FICHIER = 20; // hachage 8 + n° de bundle 4 + position 4 + taille 4
const GRAINE = 0x1337b33fn;
const M = 0xc6a4a7935bd1e995n;
const R = 47n;
const u64 = (x) => BigInt.asUintN(64, x);

/** Hachage MurmurHash64A d'un chemin, comme l'index du jeu (graine 0x1337b33f). */
export function hacherChemin(chemin) {
  const d = new TextEncoder().encode(chemin);
  const vue = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let h = GRAINE ^ u64(BigInt(d.length) * M);
  const reste = d.length & 7;
  const aligne = d.length - reste;
  for (let i = 0; i < aligne; i += 8) {
    let k = u64(vue.getBigUint64(i, true) * M);
    k ^= k >> R;
    k = u64(k * M);
    h = u64((h ^ k) * M);
  }
  if (reste) {
    for (let j = reste - 1; j >= 0; j--) h ^= BigInt(d[aligne + j]) << BigInt(8 * j);
    h = u64(h * M);
  }
  h ^= h >> R;
  h = u64(h * M);
  return h ^ (h >> R);
}

/** Chemins d'une partie de la liste compressée de l'index (même algorithme que unpackPaths de la bibliothèque). */
export function deballerChemins(octets) {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const decodeur = new TextDecoder('utf-8');
  const out = [];
  let bases = [];
  let modeBase = false;
  let o = 0;
  while (o <= octets.byteLength - 4) {
    const n = vue.getInt32(o, true) - 1;
    o += 4;
    if (n === -1) {
      modeBase = !modeBase;
      if (modeBase) bases = [];
      continue;
    }
    const fin = octets.indexOf(0, o);
    let p = decodeur.decode(octets.subarray(o, fin));
    o = fin + 1;
    if (n < bases.length) p = bases[n] + p;
    (modeBase ? bases : out).push(p);
  }
  return out;
}

/**
 * Ouvre l'index du jeu.
 * @param dossierJeu dossier d'installation (contient Bundles2/)
 * @param options cacheMax : nombre de bundles gardés en mémoire (chacun fait au plus quelques dizaines de Mo)
 */
export async function ouvrirIndex(dossierJeu, { cacheMax = 24 } = {}) {
  const dossierBundles = path.join(dossierJeu, 'Bundles2');
  const indexBin = await fs.readFile(path.join(dossierBundles, '_.index.bin'));
  const indexBundle = new Uint8Array(decompressedBundleSize(indexBin));
  decompressSliceInBundle(indexBin, 0, indexBundle);
  const index = readIndexBundle(indexBundle);
  const chemins = new Uint8Array(decompressedBundleSize(index.pathRepsBundle));
  decompressSliceInBundle(index.pathRepsBundle, 0, chemins);

  // noms des bundles, dans l'ordre de l'index
  const nomsBundles = [];
  {
    const vue = new DataView(index.bundlesInfo.buffer, index.bundlesInfo.byteOffset, index.bundlesInfo.byteLength);
    const decodeur = new TextDecoder('utf-8');
    for (let o = 0; o < index.bundlesInfo.byteLength;) {
      const n = vue.getInt32(o, true);
      nomsBundles.push(`${decodeur.decode(index.bundlesInfo.subarray(o + 4, o + 4 + n))}.bundle.bin`);
      o += 4 + n + 4; // longueur, nom, taille décompressée
    }
  }
  // hachage du chemin → numéro d'entrée : table à adressage ouvert (~5 millions de fichiers ; une Map de BigInt
  // prendrait plus d'1 Go). Case = numéro d'entrée + 1 (0 = vide), position = 32 bits bas du hachage.
  const vueFichiers = new DataView(index.filesInfo.buffer, index.filesInfo.byteOffset, index.filesInfo.byteLength);
  const nombreFichiers = index.filesInfo.byteLength / TAILLE_FICHIER;
  let capacite = 1;
  while (capacite < nombreFichiers * 1.5) capacite *= 2;
  const masque = capacite - 1;
  const cases = new Uint32Array(capacite);
  for (let i = 0; i < nombreFichiers; i++) {
    let s = vueFichiers.getUint32(i * TAILLE_FICHIER, true) & masque;
    while (cases[s]) s = (s + 1) & masque;
    cases[s] = i + 1;
  }
  function entree(h) {
    const bas = Number(h & 0xffffffffn);
    const haut = Number(h >> 32n);
    for (let s = bas & masque; cases[s]; s = (s + 1) & masque) {
      const o = (cases[s] - 1) * TAILLE_FICHIER;
      if (vueFichiers.getUint32(o, true) === bas && vueFichiers.getUint32(o + 4, true) === haut) return cases[s] - 1;
    }
    return -1;
  }

  function info(c) {
    const i = entree(hacherChemin(normaliserChemin(c)));
    if (i < 0) return null;
    const o = i * TAILLE_FICHIER;
    return {
      bundle: nomsBundles[vueFichiers.getInt32(o + 8, true)],
      offset: vueFichiers.getInt32(o + 12, true),
      size: vueFichiers.getInt32(o + 16, true),
    };
  }

  const cache = new Map();
  async function bundle(nom) {
    let b = cache.get(nom);
    if (b) { cache.delete(nom); cache.set(nom, b); return b; }
    b = await fs.readFile(path.join(dossierBundles, nom));
    cache.set(nom, b);
    if (cache.size > cacheMax) cache.delete(cache.keys().next().value);
    return b;
  }

  /** Contenu d'un fichier (octets), ou null s'il n'existe pas. */
  async function lire(chemin) {
    const loc = info(chemin);
    if (!loc) return null;
    const out = new Uint8Array(loc.size);
    decompressSliceInBundle(await bundle(loc.bundle), loc.offset, out);
    return out;
  }

  // Dossiers : hachage 8, position dans la liste des chemins 4, taille des fichiers directs 4, taille du sous-arbre 4.
  // (getDirContent de la bibliothèque oublie des sous-dossiers, par ex. metadata/items/sceptres : on lit le
  // sous-arbre entier, dont les chemins se suivent dans la liste.)
  const vueDossiers = new DataView(index.dirsInfo.buffer, index.dirsInfo.byteOffset, index.dirsInfo.byteLength);
  function entreeDossier(dossier) {
    const h = hacherChemin(normaliserChemin(dossier).replace(/\/+$/, ''));
    const bas = Number(h & 0xffffffffn);
    const haut = Number(h >> 32n);
    for (let o = 0; o < index.dirsInfo.byteLength; o += TAILLE_FICHIER) {
      if (vueDossiers.getUint32(o, true) === bas && vueDossiers.getUint32(o + 4, true) === haut) {
        return {
          debut: vueDossiers.getInt32(o + 8, true),
          direct: vueDossiers.getInt32(o + 12, true),
          tout: vueDossiers.getInt32(o + 16, true),
        };
      }
    }
    return null;
  }

  /** Tous les fichiers sous un dossier, sous-dossiers compris (ou le fichier lui-même si c'en est un). */
  function listerTout(cible) {
    const c = normaliserChemin(cible).replace(/\/+$/, '');
    if (info(c)) return [c];
    const e = entreeDossier(c);
    if (!e) return [];
    const prefixe = `${c}/`;
    return [...new Set(deballerChemins(chemins.subarray(e.debut, e.debut + e.tout)))].filter((p) => p.startsWith(prefixe));
  }

  /** Contenu direct d'un dossier : { files, dirs } (chemins complets), vide si le dossier n'existe pas. */
  function lister(dossier) {
    const c = normaliserChemin(dossier).replace(/\/+$/, '');
    const e = entreeDossier(c);
    if (!e) return { files: [], dirs: [] };
    const files = deballerChemins(chemins.subarray(e.debut, e.debut + e.direct));
    const dirs = new Set();
    for (const p of listerTout(c)) {
      const fin = p.indexOf('/', c.length + 1);
      if (fin > 0) dirs.add(p.slice(0, fin));
    }
    return { files, dirs: [...dirs] };
  }

  /** Lit une liste de fichiers bundle par bundle (moins d'accès disque) : [chemin, octets] dans cet ordre. */
  async function* lireGroupe(liste) {
    const tries = liste
      .map((c) => ({ c: normaliserChemin(c), loc: info(c) }))
      .filter((x) => x.loc)
      .sort((a, b) => (a.loc.bundle < b.loc.bundle ? -1 : a.loc.bundle > b.loc.bundle ? 1 : a.loc.offset - b.loc.offset));
    for (const { c, loc } of tries) {
      const out = new Uint8Array(loc.size);
      decompressSliceInBundle(await bundle(loc.bundle), loc.offset, out);
      yield [c, out];
    }
  }

  return {
    lire, lister, listerTout, lireGroupe,
    existe: (c) => !!info(c),
    vider: () => cache.clear(),
    nombreFichiers,
  };
}
