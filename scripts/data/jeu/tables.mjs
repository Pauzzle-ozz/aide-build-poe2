// Lecture d'une table du jeu (.datc64) avec le schéma communautaire dat-schema.
// Rangées : { _i: numéro de ligne, <nom de colonne du schéma> ou _c<n> : valeur } ; les références vers d'autres
// tables sont des numéros de ligne (_i de la table visée), comme dans l'export de recherche de l'Acte 1.
import { readDatFile, readColumn, getHeaderLength } from 'pathofexile-dat/dat.js';

const ENTIERS = {
  u16: { unsigned: true, size: 2 },
  u32: { unsigned: true, size: 4 },
  i16: { unsigned: false, size: 2 },
  i32: { unsigned: false, size: 4 },
  enumrow: { unsigned: false, size: 4 },
};

/** En-têtes de colonnes pour pathofexile-dat, avec leur position dans la ligne. */
export function entetes(tableSchema, dat) {
  const out = [];
  let offset = 0;
  tableSchema.columns.forEach((c, i) => {
    const h = {
      name: c.name || `_c${i}`,
      offset,
      // colonne « array » sans type d'élément : la bibliothèque ne sait pas lire ses éléments (« fn is not a function »)
      illisible: c.type === 'array',
      type: {
        array: c.array,
        interval: c.interval,
        integer: ENTIERS[c.type],
        decimal: c.type === 'f32' ? { size: 4 } : undefined,
        string: c.type === 'string' ? {} : undefined,
        boolean: c.type === 'bool' ? {} : undefined,
        key: c.type === 'row' || c.type === 'foreignrow' ? { foreign: c.type === 'foreignrow' } : undefined,
      },
    };
    out.push(h);
    offset += getHeaderLength(h, dat);
  });
  return { entetes: out, octetsSchema: offset };
}

/**
 * Lit une table.
 * @param octets contenu du fichier .datc64
 * @param tableSchema entrée du schéma (null si la table n'y est pas)
 * @returns { rangees, info: { lignes, octetsParLigne, octetsSchema, colonnes, colonnesNommees, statut,
 *   colonnesSautees?, erreurs? } }
 */
export function lireTable(octets, tableSchema) {
  const dat = readDatFile('.datc64', octets);
  const info = { lignes: dat.rowCount, octetsParLigne: dat.rowLength };
  if (!tableSchema) return { rangees: null, info: { ...info, statut: 'absent du schéma' } };
  const { entetes: hs, octetsSchema } = entetes(tableSchema, dat);
  info.octetsSchema = octetsSchema;
  info.colonnes = hs.length;
  info.colonnesNommees = tableSchema.columns.filter((c) => c.name).length;
  info.statut = octetsSchema === dat.rowLength ? 'ok'
    : octetsSchema < dat.rowLength ? 'colonnes manquantes en fin' : 'schéma trop long';
  const colonnes = [];
  const sautees = [];
  const erreurs = [];
  for (const h of hs) {
    if (h.offset + getHeaderLength(h, dat) > dat.rowLength) { erreurs.push(`${h.name} : hors ligne`); continue; }
    try {
      // une colonne « array » sans type se lit tant que tous ses tableaux sont vides ([]) : on la garde alors,
      // comme l'export de recherche ; sinon on la saute (sans sauter la table)
      colonnes.push({ nom: h.name, valeurs: readColumn(h, dat) });
    } catch (e) {
      if (h.illisible) sautees.push(h.name);
      else erreurs.push(`${h.name} : ${e.message}`);
    }
  }
  if (sautees.length) info.colonnesSautees = sautees;
  if (erreurs.length) info.erreurs = erreurs;
  const rangees = Array.from({ length: dat.rowCount }, (_, i) => {
    const r = { _i: i };
    for (const c of colonnes) r[c.nom] = c.valeurs[i];
    return r;
  });
  return { rangees, info };
}

/** Une rangée JSON par ligne (facile à chercher avec un éditeur ou grep). */
export function rangeesEnJson(rangees) {
  return '[\n' + rangees.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n';
}
