// data/marche.json : de la ligne d'un affixe (en anglais, sans ses nombres) à son identifiant sur le marché officiel, pour ouvrir une
// recherche déjà remplie (src/core/marche.mjs). Les identifiants viennent de Path of Building (TradeSiteStats.lua) : rien n'est
// demandé au site du jeu. Seules les lignes que nos affixes peuvent donner sont gardées.
// Usage : npm run donnees -- marche (à part ; après une mise à jour des objets ou de Path of Building).
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, POB_DIR } from '../lib/paths.mjs';
import { modeleLigne } from '../../src/core/marche.mjs';

const GENRES = new Set(['prefixe', 'suffixe', 'implicite', 'corruption']);

export function buildMarche() {
  const lire = (f) => fs.readFileSync(path.join(POB_DIR, 'src', 'Data', f), 'utf8');
  // une même phrase a parfois deux identifiants : celui que Path of Building donne aux affixes d'objets passe devant
  const usage = new Map();
  for (const [, h] of lire('ModItem.lua').matchAll(/\[(\d{6,})\] = \{/g)) usage.set(h, (usage.get(h) || 0) + 1);
  const tous = new Map();
  for (const [, id, texte] of lire('TradeSiteStats.lua').matchAll(/\["id"\] = "explicit\.stat_(\d+)",\s*\["text"\] = "((?:[^"\\]|\\.)*)"/g)) {
    const m = modeleLigne(texte.replace(/\\n/g, ' ').replace(/\\"/g, '"'));
    const la = tous.get(m);
    if (!la || (usage.get(id) || 0) > (usage.get(la) || 0)) tous.set(m, id);
  }
  const { mods } = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'mods.json'), 'utf8'));
  const ids = {};
  const sans = new Set();
  for (const mod of mods) {
    if (!mod.possible || !GENRES.has(mod.genre)) continue;
    for (const ligne of mod.texte?.en || []) {
      const m = modeleLigne(ligne);
      if (tous.has(m)) ids[m] = tous.get(m);
      else sans.add(m);
      if (tous.has(`${m} (local)`)) ids[`${m} (local)`] = tous.get(`${m} (local)`);
    }
  }
  return { ids: Object.fromEntries(Object.entries(ids).sort(([a], [b]) => (a < b ? -1 : 1))), _sans: [...sans] };
}
