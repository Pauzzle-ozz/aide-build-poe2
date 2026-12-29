// Prix du marché, version installée : le serveur lit poe.ninja lui-même (en ligne : functions/marche.js). Ce qui est lu est gardé par
// src/core/marche-routes.mjs jusqu'à ce que poe.ninja ait de nouveaux prix (toutes les dix minutes).
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './data.mjs';
import { adressePrix, dater } from '../core/marche.mjs';
import { INDISPONIBLE } from '../core/marche-routes.mjs';

export async function lirePrix(demande) {
  const url = adressePrix(demande);
  if (!url) throw new Error('Demande de prix inconnue.');
  const r = await fetch(url, { headers: { 'User-Agent': 'build-planner/1.0' }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r?.ok) throw new Error(INDISPONIBLE);
  return dater(await r.json(), r.headers.get('age'));
}

let fichier = null;
const lireFichier = () => (fichier ??= JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'marche.json'), 'utf8')));
export const lireIdsMarche = () => lireFichier().ids;
export const lireNomsMarche = () => lireFichier().noms;
