// data/marche.json : de la ligne d'un affixe (en anglais, sans ses nombres) à son identifiant sur le marché officiel, pour ouvrir une
// recherche déjà remplie (src/core/marche.mjs). Les identifiants viennent de Path of Building (TradeSiteStats.lua) : rien n'est
// demandé au site du jeu. Seules les lignes que nos affixes peuvent donner sont gardées.
// Et `noms` : le nom français des Uniques qui se vendent sans avoir de fiche dans le wiki (table Words du jeu).
// Usage : npm run donnees -- marche (à part ; après une mise à jour des objets ou de Path of Building).
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, POB_DIR } from '../lib/paths.mjs';
import { modeleLigne } from '../../src/core/marche.mjs';
import { table } from './jeu/index.mjs';

const GENRES = new Set(['prefixe', 'suffixe', 'implicite', 'corruption']);

/** Uniques dont poe.ninja donne le prix et que data/uniques.json n'a pas : Tablettes, Reliques, et ce que Path of Building ne décrit pas. */
const SANS_FICHE = [
  'The Grand Project', 'Anoint in Blood', 'Visions of Paradise', 'Unforeseen Consequences', 'Freedom of Faith', 'Season of the Hunt', 'Wraeclast Besieged', 'Clear Skies',
  'Cruel Hegemony', 'Mastered Domain', 'The Last Flame', 'The Desperate Alliance', 'The Changing Seasons', "The Peacemaker's Draught", 'The Burden of Leadership',
  'Gatecrasher', "Zalatl's Ire", 'Goldshaper', 'Loreweave', 'Grip of Kulemak', 'Against the Darkness', 'Megalomaniac', 'Heart of the Well', 'Flesh Crucible', 'From Nothing', 'Prism of Belief',
];
const MOT_UNIQUE = 6; // Words.Wordlist des noms d'Uniques

function nomsSansFiche() {
  const fr = table('Words', 'French');
  const noms = {};
  table('Words').forEach((w, i) => {
    if (w.Wordlist === MOT_UNIQUE && SANS_FICHE.includes(w.Text2)) noms[w.Text2] = fr[i].Text2;
  });
  return noms;
}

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
  return { ids: Object.fromEntries(Object.entries(ids).sort(([a], [b]) => (a < b ? -1 : 1))), noms: nomsSansFiche(), _sans: [...sans] };
}
