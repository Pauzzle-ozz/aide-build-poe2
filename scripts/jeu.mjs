// npm run jeu : exporte les fichiers du jeu installé (Steam) vers sources/jeu-<version>/ (non publié).
//   tables/English/*.json, tables/French/*.json   toutes les tables (une rangée JSON par ligne)
//   fichiers/                                      descriptions de stats, graphe de l'arbre, fichiers .it des objets…
//   schema.json, resume.json (contrôle table par table), meta.json (version du jeu et du schéma)
// puis note ce dossier dans sources/jeu-courant.txt (lu par scripts/data/jeu/export.mjs).
//
// Options : --schema-recent   télécharge le dernier schéma, vérifie les tables utilisées, remplace la copie
//           --sortie <dossier> exporte ailleurs (sans changer sources/jeu-courant.txt)
//           --libelle 1.0.1   nomme l'export courant quand le jeu n'a pas été lancé depuis la mise à jour (son numéro
//                             n'est alors écrit nulle part) : renomme le dossier, sans relire le jeu
//
// Séparée de `npm run data` pendant la transition vers la 1.0 (voir docs/plan-1.0/SESSIONS.md).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { trouverJeu, versionJeu } from './data/jeu/dossier.mjs';
import { ouvrirIndex } from './data/jeu/bundles.mjs';
import { lireTable, rangeesEnJson } from './data/jeu/tables.mjs';
import {
  chargerSchemaLocal, telechargerSchema, enregistrerSchema, indexerSchema, dateSchema, TABLES_UTILISEES,
} from './data/jeu/schema.mjs';
import { FICHIER_COURANT, dossierExport, metaExport } from './data/jeu/export.mjs';

const LANGUES = [
  { nom: 'English', dossier: 'data/balance' },
  { nom: 'French', dossier: 'data/balance/french' },
];
const FICHIERS = [
  'data/statdescriptions',
  'metadata/passiveskillgraph.psg',
  'metadata/passiveskillgraphguidesettings.json',
  'data/passivejeweldistancelist.pjd',
  'metadata/items',
];
// suppression d'un dossier, avec nouvelles tentatives si Windows tient encore des fichiers (antivirus, indexation)
const EFFACER_DOSSIER = { recursive: true, force: true, maxRetries: 10, retryDelay: 500 };
const LISIBLE = new Set(['ok', 'colonnes manquantes en fin']);

const args = process.argv.slice(2);
const option = (nom) => args.includes(nom);
const valeur = (nom) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : null; };
const mo = (octets) => `${(octets / 1024 / 1024).toFixed(0)} Mo`;
const relatif = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

/** Renomme un dossier. Sous Windows, un antivirus ou l'indexation peut encore tenir les fichiers qu'on vient
 *  d'écrire (EPERM / EBUSY) : on réessaie pendant une trentaine de secondes. */
async function renommer(de, vers) {
  for (let essai = 1; ; essai++) {
    try {
      return await fsp.rename(de, vers);
    } catch (e) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code) || essai >= 30) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

/** Lit les tables utilisées avec un schéma : liste des problèmes (vide = tout se lit). */
async function verifierSchema(index, schemaParNom) {
  const problemes = [];
  for (const nom of TABLES_UTILISEES) {
    for (const langue of LANGUES) {
      const octets = await index.lire(`${langue.dossier}/${nom.toLowerCase()}.datc64`);
      if (!octets) {
        if (langue.nom === 'English') problemes.push(`${nom} : absente du jeu`);
        continue;
      }
      const { info } = lireTable(octets, schemaParNom.get(nom.toLowerCase()) ?? null);
      if (!LISIBLE.has(info.statut)) problemes.push(`${nom} (${langue.nom}) : ${info.statut}`);
      else if (info.erreurs) problemes.push(`${nom} (${langue.nom}) : ${info.erreurs.join(' ; ')}`);
    }
  }
  return problemes;
}

/** Donne son numéro de version à un export nommé d'après le build Steam, sans relire le jeu. */
async function nommerExport(libelle) {
  if (!/^\d+\.\d+\.\d+[a-z]?$/.test(libelle)) throw new Error(`Numéro de version inattendu : « ${libelle} » (exemple : 1.0.1).`);
  const dossier = dossierExport();
  const meta = metaExport(dossier);
  if (meta.libelle) throw new Error(`L'export courant a déjà un numéro : ${meta.libelle} (${relatif(dossier)}).`);
  const sortie = path.join(ROOT, 'sources', `jeu-${libelle}`);
  if (fs.existsSync(sortie)) throw new Error(`${relatif(sortie)} existe déjà.`);
  await renommer(dossier, sortie);
  await fsp.writeFile(path.join(sortie, 'meta.json'), JSON.stringify({ ...meta, version: libelle, libelle, sourceLibelle: 'donné à la main' }, null, 2));
  fs.writeFileSync(FICHIER_COURANT, relatif(sortie) + '\n');
  console.log(`Export nommé ${libelle} (build Steam ${meta.buildid}) : ${relatif(sortie)}`);
}

async function main() {
  if (option('--libelle')) return nommerExport(valeur('--libelle') ?? '');
  const debut = Date.now();
  const jeu = trouverJeu();
  const precedent = dossierExport({ obligatoire: false });
  const v = versionJeu(jeu, precedent ? metaExport(precedent) : null);
  console.log(`Jeu : ${v.libelle ?? '(libellé inconnu)'} — build Steam ${v.buildid ?? '?'}${v.sourceLibelle ? ` (libellé : ${v.sourceLibelle})` : ''}`);
  if (v.majEnAttente) console.warn(`ATTENTION : mise à jour Steam en attente (build ${v.buildCible}). Lancez-la puis le jeu, et recommencez.`);
  if (!v.libelle) console.warn('Libellé de version inconnu (le jeu n\'a pas été lancé depuis la mise à jour) : dossier nommé d\'après le build. Pour le nommer : npm run jeu -- --libelle 1.0.1');

  const index = await ouvrirIndex(jeu.dossier);

  let schema;
  let sourceSchema = 'copie du dépôt (scripts/data/jeu/schema.json)';
  if (option('--schema-recent')) {
    console.log('Téléchargement du dernier schéma…');
    schema = await telechargerSchema();
    const ancien = chargerSchemaLocal();
    console.log(`  schéma publié le ${dateSchema(schema)} (copie actuelle : ${dateSchema(ancien)})`);
    const problemes = await verifierSchema(index, indexerSchema(schema));
    if (problemes.length) {
      throw new Error(`Le nouveau schéma ne lit pas toutes les tables utilisées (copie gardée) :\n  ${problemes.join('\n  ')}`);
    }
    enregistrerSchema(schema);
    sourceSchema = 'téléchargé (copie du dépôt remplacée)';
    console.log(`  ${TABLES_UTILISEES.length} tables utilisées lisibles : copie scripts/data/jeu/schema.json remplacée.`);
  } else {
    schema = chargerSchemaLocal();
  }
  const schemaParNom = indexerSchema(schema);

  const sortie = valeur('--sortie') ? path.resolve(valeur('--sortie')) : path.join(ROOT, 'sources', `jeu-${v.version}`);
  const temporaire = `${sortie}.tmp`;
  await fsp.rm(temporaire, EFFACER_DOSSIER);
  let octetsEcrits = 0;
  const ecrire = async (fichier, contenu) => {
    await fsp.mkdir(path.dirname(fichier), { recursive: true });
    await fsp.writeFile(fichier, contenu);
    octetsEcrits += typeof contenu === 'string' ? Buffer.byteLength(contenu) : contenu.length;
  };

  // --- tables
  const resume = { version: v.version, schemaCreeLe: dateSchema(schema), fichiers: {}, tables: {} };
  const compte = {};
  for (const langue of LANGUES) {
    const contenu = index.lister(langue.dossier).files;
    const dats = contenu.filter((f) => f.endsWith('.datc64'));
    resume.fichiers[langue.nom] = { datc64: dats.length, datcl64: contenu.filter((f) => f.endsWith('.datcl64')).length };
    process.stdout.write(`Tables ${langue.nom} : ${dats.length}… `);
    for await (const [chemin, octets] of index.lireGroupe(dats)) {
      const base = path.posix.basename(chemin, '.datc64');
      const sch = schemaParNom.get(base) ?? null;
      const nom = sch ? sch.name : base;
      const { rangees, info } = lireTable(octets, sch);
      if (rangees) await ecrire(path.join(temporaire, 'tables', langue.nom, `${nom}.json`), rangeesEnJson(rangees));
      (resume.tables[nom] ||= {})[langue.nom] = info;
      const c = (compte[langue.nom] ||= {});
      c[info.statut] = (c[info.statut] || 0) + 1;
    }
    index.vider();
    console.log(Object.entries(compte[langue.nom]).map(([s, n]) => `${n} ${s}`).join(', '));
  }

  // --- fichiers bruts
  const aExtraire = FICHIERS.flatMap((c) => index.listerTout(c));
  let nbFichiers = 0;
  for await (const [chemin, octets] of index.lireGroupe(aExtraire)) {
    await ecrire(path.join(temporaire, 'fichiers', chemin), octets);
    nbFichiers++;
  }
  console.log(`Fichiers : ${nbFichiers} extraits (${FICHIERS.join(', ')})`);

  // --- contrôle des tables utilisées
  const problemes = [];
  for (const nom of TABLES_UTILISEES) {
    const t = resume.tables[nom];
    if (!t?.English) { problemes.push(`${nom} : absente`); continue; }
    for (const [langue, info] of Object.entries(t)) {
      if (!LISIBLE.has(info.statut) || info.erreurs) problemes.push(`${nom} (${langue}) : ${info.statut}${info.erreurs ? ' — ' + info.erreurs.join(' ; ') : ''}`);
    }
  }
  const sautees = Object.entries(resume.tables)
    .filter(([, t]) => t.English?.colonnesSautees)
    .map(([nom, t]) => `${nom}.${t.English.colonnesSautees.join('/')}`);

  // --- schéma, résumé, version
  const versionOutil = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', 'pathofexile-dat', 'package.json'), 'utf8')).version;
  const meta = {
    version: v.version,
    libelle: v.libelle,
    buildid: v.buildid,
    buildCible: v.buildCible,
    majEnAttente: v.majEnAttente,
    sourceLibelle: v.sourceLibelle,
    exporteLe: new Date().toISOString(),
    schema: { version: schema.version, creeLe: dateSchema(schema), source: sourceSchema },
    outils: { 'pathofexile-dat': versionOutil },
    tables: Object.fromEntries(LANGUES.map((l) => [l.nom, Object.values(resume.tables).filter((t) => t[l.nom]).length])),
    fichiers: nbFichiers,
  };
  await ecrire(path.join(temporaire, 'schema.json'), JSON.stringify(schema));
  await ecrire(path.join(temporaire, 'resume.json'), JSON.stringify(resume, null, 2));
  await ecrire(path.join(temporaire, 'meta.json'), JSON.stringify(meta, null, 2));

  // --- remplacement de l'ancien export seulement maintenant (un échec plus haut le laisse intact)
  const ancien = `${sortie}.ancien`;
  await fsp.rm(ancien, EFFACER_DOSSIER);
  const avaitAncien = fs.existsSync(sortie);
  if (avaitAncien) await renommer(sortie, ancien);
  try {
    await renommer(temporaire, sortie);
  } catch (e) {
    if (avaitAncien) await renommer(ancien, sortie);
    throw new Error(`${e.message}\nL'export précédent est intact ; le nouvel export est resté dans ${relatif(temporaire)}.`);
  }
  await fsp.rm(ancien, EFFACER_DOSSIER);
  if (!valeur('--sortie')) fs.writeFileSync(FICHIER_COURANT, relatif(sortie) + '\n');

  console.log(`\nExport : ${relatif(sortie)} (${mo(octetsEcrits)}) en ${Math.round((Date.now() - debut) / 1000)} s`);
  console.log(`  schéma v${schema.version} du ${dateSchema(schema).slice(0, 10)} — ${sourceSchema}`);
  if (sautees.length) console.log(`  colonnes « array » sans type, sautées : ${sautees.join(', ')}`);
  if (!valeur('--sortie')) console.log(`  noté dans ${relatif(FICHIER_COURANT)}`);
  if (problemes.length) {
    console.error(`\nATTENTION : des tables utilisées ne se lisent pas bien avec ce schéma :\n  ${problemes.join('\n  ')}`);
    console.error('Après un patch du jeu, essayez : npm run jeu -- --schema-recent');
    process.exitCode = 1;
  } else {
    console.log(`  les ${TABLES_UTILISEES.length} tables utilisées se lisent.`);
  }
}

main().catch((e) => {
  console.error(`\nÉchec : ${e.message}`);
  process.exit(1);
});
