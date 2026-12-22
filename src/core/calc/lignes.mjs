// Du texte anglais du jeu aux modificateurs, avec la table fabriquée hors ligne par scripts/calc/lignes.mjs
// (data/calc/lignes.json). Voir ce fichier pour le format de la table.

const NOMBRE = /\d+(?:\.\d+)?/g;

/** Ligne sans sa puce de liste (« • +1 to maximum Runic Ward per… ») ni les espaces d'une suite de phrase : PoB ne les connaît pas. */
export const sansPuce = (ligne) => ligne.trim().replace(/^[•·]\s*/, '');

/** Gabarit d'une ligne : « 12% increased maximum Life » → { gabarit: « #% increased maximum Life », nombres: ['12'] }. */
export function decouperLigne(ligne) {
  const l = sansPuce(ligne);
  return { gabarit: l.replace(NOMBRE, '#'), nombres: l.match(NOMBRE) || [] };
}

/** Remplace les valeurs { $: [constante, i, pente…] } par des nombres. */
function calculer(x, nombres) {
  if (Array.isArray(x)) return x.map((y) => calculer(y, nombres));
  if (!x || typeof x !== 'object') return x;
  if (x.$) {
    let v = x.$[0];
    for (let i = 1; i < x.$.length; i += 2) v += Number(nombres[x.$[i] - 1]) * x.$[i + 1];
    return Math.round(v * 1e9) / 1e9;
  }
  const out = {};
  for (const k in x) out[k] = calculer(x[k], nombres);
  return out;
}

/** Modificateurs d'une ligne, ou null si le moteur ne la comprend pas. */
export function modsLigne(table, ligne) {
  const { gabarit, nombres } = decouperLigne(ligne);
  let e = table[gabarit];
  if (e && !Array.isArray(e)) e = e.c[e.l.map((i) => nombres[i - 1]).join('|')];
  return e ? calculer(e, nombres) : null;
}

/**
 * Modificateurs d'une suite de lignes (celles d'un même passif ou d'un même affixe, dans l'ordre). Une ligne inconnue
 * est essayée avec les suivantes : un effet du jeu tient parfois sur plusieurs lignes.
 * locales (facultatif) : pour les lignes d'un objet, true = effet propre à l'objet, false = effet pour le personnage ;
 * chaque modificateur le garde dans `local`.
 * @returns { mods: [...], inconnues: [lignes que le moteur ne compte pas] }
 */
export function traduireLignes(table, lignes, source, locales = null) {
  const mods = [];
  const inconnues = [];
  for (let i = 0; i < lignes.length; i++) {
    let trouves = modsLigne(table, lignes[i]);
    if (!trouves) {
      let suite = sansPuce(lignes[i]);
      for (let j = i + 1; j < lignes.length && !trouves; j++) {
        suite += ` ${sansPuce(lignes[j])}`;
        trouves = modsLigne(table, suite);
        if (trouves) i = j;
      }
    }
    if (!trouves) inconnues.push(lignes[i]);
    else {
      for (const m of trouves) {
        if (m.v?.mod) m.v.mod.source = source; // modificateur porté par un autre (Créatures, Alliés, ennemis…)
        mods.push(locales ? { ...m, source, local: locales[i] } : { ...m, source });
      }
    }
  }
  return { mods, inconnues };
}
