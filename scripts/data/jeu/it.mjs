// Lecture des modèles d'objets du jeu (Metadata/Items/**/*.it, UTF-16LE avec BOM), avec leur chaîne d'héritage
// (`extends "…"`). Une base (`BaseItemTypes.InheritsFrom`) renvoie au modèle abstrait de sa classe.
//
//   tag = "x" / remove_tag = "x"           étiquettes (héritées, dans l'ordre)
//   enable_rarity / disable_rarity = "x"   raretés permises (héritées : on ajoute puis on retire)
//   socket_info = "1:5:100 2:5:100"        châsses (le plus précis l'emporte)
//   max_quality = 20, inventory_type = "Ring", block_percentage…
//
// Même lecture que Path of Building (src/Export/Scripts/bases.lua) : toutes les lignes `tag = "…"` comptent,
// y compris celles du bloc `client` (qui ne font que répéter les étiquettes).
import { fichierExtrait } from './export.mjs';

const LIGNE = /^\s*([a-z_]+)\s*=\s*(?:"([^"]*)"|(\S+))/;

/** Champs d'un fichier .it (sans l'héritage). */
export function lireIt(texte) {
  const out = { parent: null, tags: [], retirer: [], raretes: [], sansRaretes: [], valeurs: {} };
  for (const brute of texte.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const ext = brute.match(/^\s*extends\s+"([^"]+)"/);
    if (ext) {
      out.parent = ext[1] === 'nothing' ? null : ext[1];
      continue;
    }
    const m = brute.match(LIGNE);
    if (!m) continue;
    const [, cle, texteValeur, nombre] = m;
    const v = texteValeur ?? nombre;
    if (cle === 'tag') out.tags.push(['+', v]);
    else if (cle === 'remove_tag') out.tags.push(['-', v]);
    else if (cle === 'enable_rarity') out.raretes.push(v);
    else if (cle === 'disable_rarity') out.sansRaretes.push(v);
    else if (!(cle in out.valeurs)) out.valeurs[cle] = /^-?\d+$/.test(v) ? Number(v) : v;
  }
  return out;
}

/**
 * Lecteur des modèles avec cache. `lire(chemin)` rend le texte du fichier (sans extension, comme dans les tables),
 * null s'il manque.
 */
export function creerLecteurIt(lire = (chemin) => {
  const brut = fichierExtrait(`${chemin}.it`);
  return brut ? new TextDecoder('utf-16le').decode(brut) : null;
}) {
  const cache = new Map();
  const manquants = new Set();

  /** Modèle résolu : { tags, raretes, socketInfo, qualiteMax, inventaire, chaine } (null si absent). */
  function modele(chemin) {
    if (!chemin || chemin === 'nothing') return null;
    const cle = chemin.toLowerCase();
    if (cache.has(cle)) return cache.get(cle);
    cache.set(cle, null); // garde contre une boucle d'héritage
    const texte = lire(chemin);
    if (texte == null) {
      manquants.add(chemin);
      return null;
    }
    const f = lireIt(texte);
    const p = modele(f.parent);
    let tags = [...(p?.tags || [])];
    for (const [op, t] of f.tags) {
      if (op === '-') tags = tags.filter((x) => x !== t);
      else if (!tags.includes(t)) tags.push(t);
    }
    let raretes = [...(p?.raretes || [])];
    for (const r of f.raretes) if (!raretes.includes(r)) raretes.push(r);
    raretes = raretes.filter((r) => !f.sansRaretes.includes(r));
    const res = {
      tags,
      raretes,
      socketInfo: f.valeurs.socket_info ?? p?.socketInfo ?? null,
      qualiteMax: f.valeurs.max_quality ?? p?.qualiteMax ?? 0,
      inventaire: f.valeurs.inventory_type ?? p?.inventaire ?? null,
      chaine: [chemin, ...(p?.chaine || [])],
    };
    cache.set(cle, res);
    return res;
  }

  return { modele, manquants: () => [...manquants] };
}
