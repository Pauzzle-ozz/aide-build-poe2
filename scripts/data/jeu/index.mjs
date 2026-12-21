// Accès aux données du jeu (Acte 2) : point d'entrée pour les générateurs de data/.
//
//   import { table, descriptions, garder } from './jeu/index.mjs';
//   const mods = table('Mods');                    // rangées anglaises { _i, Id, Stat1… }
//   const modsFr = table('Mods', 'French');        // mêmes lignes, textes français (null si pas de version FR)
//   descriptions().decrire('data/statdescriptions/stat_descriptions.csd', { base_maximum_life: 40 }, { langue: 'French' })
//
// L'export lui-même est fait par `npm run jeu` (scripts/jeu.mjs).
export { table, fichierExtrait, descriptions, metaExport, dossierExport, viderCache, FICHIER_COURANT } from './export.mjs';
export { raisonDEcarter, aEcarter, garder } from './filtres.mjs';
export { lireCsd, creerDescripteur, normaliserChemin } from './csd.mjs';
export { TABLES_UTILISEES } from './schema.mjs';
