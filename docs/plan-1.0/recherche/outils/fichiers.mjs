// Recherche 1.1 : extrait des fichiers bruts du jeu (descriptions de stats, graphe de l'arbre…).
// Usage : node fichiers.mjs <jeu> <sortie> <dossier ou fichier>...
import fs from 'node:fs/promises';
import path from 'node:path';
import { decompressSliceInBundle, decompressedBundleSize, readIndexBundle, getDirContent, getFileInfo } from 'pathofexile-dat/bundles.js';
const [GAME, OUT, ...cibles] = process.argv.slice(2);
const cache = new Map();
const bundle = async (n) => cache.get(n) || cache.set(n, await fs.readFile(path.join(GAME, 'Bundles2', n))).get(n);
const ib = await fs.readFile(path.join(GAME, 'Bundles2', '_.index.bin'));
const idx = new Uint8Array(decompressedBundleSize(ib)); decompressSliceInBundle(ib, 0, idx);
const index = readIndexBundle(idx);
const pr = new Uint8Array(decompressedBundleSize(index.pathRepsBundle)); decompressSliceInBundle(index.pathRepsBundle, 0, pr);
function lister(d) { const c = getDirContent(d, pr, index.dirsInfo); return [...c.files, ...c.dirs.flatMap(lister)]; }
let n = 0;
for (const cible of cibles) {
  const fichiers = getFileInfo(cible, index.bundlesInfo, index.filesInfo) ? [cible] : lister(cible);
  for (const f of fichiers) {
    const loc = getFileInfo(f, index.bundlesInfo, index.filesInfo);
    const out = new Uint8Array(loc.size);
    decompressSliceInBundle(await bundle(loc.bundle), loc.offset, out);
    const dest = path.join(OUT, f);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, out);
    n++;
  }
}
console.log(`${n} fichiers extraits dans ${OUT}`);
