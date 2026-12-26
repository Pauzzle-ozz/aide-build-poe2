// Chargement des données générées (data/*.json) + index de recherche.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { indexData } from '../core/data-index.mjs';

export { norm, matchScore } from '../core/text.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA_DIR = path.join(ROOT, 'data');

function readJson(name, fallback) {
  const f = path.join(DATA_DIR, name);
  if (!fs.existsSync(f)) return fallback;
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

export function loadData() {
  const tree = readJson('tree.json', null);
  if (!tree) throw new Error("Données absentes : téléchargez de nouveau l'outil, ou lancez « npm run jeu » puis « npm run donnees ».");
  const data = indexData({
    tree,
    gems: readJson('gems.json', []),
    objets: {
      bases: readJson('bases.json', null),
      mods: readJson('mods.json', null),
      statTexts: readJson('stat-texts.json', null),
      socketables: readJson('socketables.json', null),
      uniques: readJson('uniques.json', null),
      artisanat: readJson('artisanat.json', { objets: [] }),
      obtention: readJson('obtention.json', null),
      ameliorations: readJson('ameliorations.json', null),
    },
    translations: readJson('translations.json', {}),
    glossary: readJson('glossary.json', { entries: {}, forms: {} }),
    monde: readJson('monde.json', null),
    migration05: readJson('migration-0.5.json', null),
    monstres: readJson('monstres.json', []),
  });
  // tables du moteur de calcul (data/calc), lues à la première demande
  let table = null;
  data.chargerCalcul = async () => {
    const lire = (n) => readJson(path.join('calc', `${n}.json`), null);
    table ||= { lignes: lire('lignes')?.lignes, base: lire('base'), aptitudes: lire('aptitudes') };
    return table.lignes && table.base && table.aptitudes ? table : null;
  };
  return data;
}
