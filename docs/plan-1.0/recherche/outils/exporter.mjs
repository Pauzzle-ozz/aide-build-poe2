// Recherche 1.1 : exporte TOUTES les tables du jeu (Data/Balance, EN + FR) depuis l'installation Steam,
// avec le schéma communautaire dat-schema, et contrôle la cohérence schéma / fichiers.
// Usage : node exporter.mjs "<dossier du jeu>" "<dossier de sortie>"
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  decompressSliceInBundle, decompressedBundleSize, readIndexBundle, getDirContent, getRootDirs, getFileInfo,
} from 'pathofexile-dat/bundles.js';
import { readDatFile, readColumn, getHeaderLength } from 'pathofexile-dat/dat.js';
import { SCHEMA_URL, SCHEMA_VERSION } from 'pathofexile-dat-schema';

const [GAME, OUT] = process.argv.slice(2);
if (!GAME || !OUT) { console.error('Usage : node exporter.mjs <jeu> <sortie>'); process.exit(1); }
const POE2 = 2;
const LANGS = [
  { name: 'English', dir: 'data/balance' },
  { name: 'French', dir: 'data/balance/french' },
];

// --- index des bundles
const bundleCache = new Map();
async function fetchBundle(name) {
  let b = bundleCache.get(name);
  if (!b) { b = await fs.readFile(path.join(GAME, 'Bundles2', name)); bundleCache.set(name, b); }
  return b;
}
const indexBin = await fs.readFile(path.join(GAME, 'Bundles2', '_.index.bin'));
const indexBundle = new Uint8Array(decompressedBundleSize(indexBin));
decompressSliceInBundle(indexBin, 0, indexBundle);
const index = readIndexBundle(indexBundle);
const pathReps = new Uint8Array(decompressedBundleSize(index.pathRepsBundle));
decompressSliceInBundle(index.pathRepsBundle, 0, pathReps);

async function readFile(p) {
  const loc = getFileInfo(p, index.bundlesInfo, index.filesInfo);
  if (!loc) return null;
  const bundle = await fetchBundle(loc.bundle);
  const out = new Uint8Array(loc.size);
  decompressSliceInBundle(bundle, loc.offset, out);
  return out;
}
function listDir(dir) {
  return getDirContent(dir, pathReps, index.dirsInfo);
}

// --- schéma
const schema = await (await fetch(SCHEMA_URL)).json();
if (schema.version !== SCHEMA_VERSION) throw new Error(`Schéma v${schema.version} ≠ attendu v${SCHEMA_VERSION}`);
await fs.mkdir(OUT, { recursive: true });
await fs.writeFile(path.join(OUT, 'schema.json'), JSON.stringify(schema));
const schemaByName = new Map();
for (const t of schema.tables) {
  if (!(t.validFor & POE2)) continue;
  schemaByName.set(t.name.toLowerCase(), t);
}

function headersFor(sch, dat) {
  const headers = [];
  let offset = 0;
  sch.columns.forEach((c, i) => {
    const h = {
      name: c.name || `_c${i}`,
      offset,
      ref: c.references?.table || null,
      type: {
        array: c.array,
        interval: c.interval,
        integer: c.type === 'u16' ? { unsigned: true, size: 2 } : c.type === 'u32' ? { unsigned: true, size: 4 }
          : c.type === 'i16' ? { unsigned: false, size: 2 } : c.type === 'i32' ? { unsigned: false, size: 4 }
          : c.type === 'enumrow' ? { unsigned: false, size: 4 } : undefined,
        decimal: c.type === 'f32' ? { size: 4 } : undefined,
        string: c.type === 'string' ? {} : undefined,
        boolean: c.type === 'bool' ? {} : undefined,
        key: (c.type === 'row' || c.type === 'foreignrow') ? { foreign: c.type === 'foreignrow' } : undefined,
      },
    };
    headers.push(h);
    offset += getHeaderLength(h, dat);
  });
  return { headers, schemaLength: offset };
}

function writeRows(file, rows) {
  return fs.writeFile(file, '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n');
}

const resume = { jeu: GAME, schemaCreeLe: new Date(schema.createdAt * 1000).toISOString(), tables: {} };
for (const lang of LANGS) {
  bundleCache.clear();
  const outDir = path.join(OUT, 'tables', lang.name);
  await fs.mkdir(outDir, { recursive: true });
  const { files } = listDir(lang.dir);
  const dats = files.filter((f) => f.endsWith('.datc64')).sort();
  const datcl = files.filter((f) => f.endsWith('.datcl64')).length;
  console.log(`${lang.name} : ${dats.length} fichiers .datc64 (+ ${datcl} .datcl64) dans ${lang.dir}`);
  (resume.fichiers ||= {})[lang.name] = { datc64: dats.length, datcl64: datcl };
  for (const f of dats) {
    const sch = schemaByName.get(path.posix.basename(f, '.datc64'));
    const name = sch ? sch.name : path.posix.basename(f, '.datc64');
    const info = (resume.tables[name] ||= {});
    const bin = await readFile(f);
    const dat = readDatFile('.datc64', bin);
    const r = { lignes: dat.rowCount, octetsParLigne: dat.rowLength };
    if (!sch) { r.statut = 'absent du schéma'; info[lang.name] = r; continue; }
    const { headers, schemaLength } = headersFor(sch, dat);
    r.octetsSchema = schemaLength;
    r.colonnes = headers.length;
    r.colonnesNommees = sch.columns.filter((c) => c.name).length;
    r.statut = schemaLength === dat.rowLength ? 'ok' : schemaLength < dat.rowLength ? 'colonnes manquantes en fin' : 'SCHÉMA TROP LONG';
    const cols = [];
    const erreurs = [];
    for (const h of headers) {
      if (h.offset + getHeaderLength(h, dat) > dat.rowLength) { erreurs.push(`${h.name} : hors ligne`); continue; }
      try { cols.push({ name: h.name, data: readColumn(h, dat) }); } catch (e) { erreurs.push(`${h.name} : ${e.message}`); }
    }
    if (erreurs.length) r.erreurs = erreurs;
    const rows = Array.from({ length: dat.rowCount }, (_, i) => {
      const o = { _i: i };
      for (const c of cols) o[c.name] = c.data[i];
      return o;
    });
    await writeRows(path.join(outDir, `${name}.json`), rows);
    info[lang.name] = r;
  }
}

// --- autres dossiers utiles (repérage)
const reperage = { racine: getRootDirs(pathReps, index.dirsInfo) };
for (const d of ['metadata', 'data', 'data/statdescriptions', 'art', 'art/2dart', 'art/2ditems']) {
  try { const c = listDir(d); reperage[d] = { fichiers: c.files.length, exemples: c.files.slice(0, 60), dossiers: c.dirs }; }
  catch (e) { reperage[d] = `erreur : ${e.message}`; }
}
resume.reperage = reperage;
await fs.writeFile(path.join(OUT, 'resume.json'), JSON.stringify(resume, null, 2));
console.log('Terminé.');
