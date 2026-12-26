// Prix du marché, version installée : le serveur lit poe.ninja lui-même (en ligne : functions/marche.js). Ce qui est lu est gardé dix
// minutes par src/core/marche-routes.mjs, comme poe.ninja le demande.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './data.mjs';
import { adressePrix } from '../core/marche.mjs';
import { INDISPONIBLE } from '../core/marche-routes.mjs';

export async function lirePrix(demande) {
  const url = adressePrix(demande);
  if (!url) throw new Error('Demande de prix inconnue.');
  const r = await fetch(url, { headers: { 'User-Agent': 'build-planner/1.0' }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r?.ok) throw new Error(INDISPONIBLE);
  return r.json();
}

let ids = null;
export const lireIdsMarche = () => (ids ??= JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'marche.json'), 'utf8')).ids);
