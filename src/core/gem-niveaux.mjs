// Une gemme à un niveau donné : niveau requis, coût, recharge, et les lignes de son infobulle qui changent avec le niveau.
// Données : data/gem-valeurs.json (scripts/data/gems.mjs). Sans module Node : navigateur et tests.

/** « 61.3333 » -> « 61.3 » ; le jeu écrit ses nombres avec un point. */
const arrondi = (v) => String(Math.round(Number(v) * 10) / 10);
const remplir = (texte, nombres) => {
  let i = 0;
  return texte.replace(/#/g, () => nombres[i++] ?? '#');
};

/** v : l'entrée de la gemme ; niveau : de 1 à v.max. @returns { requis, cout: [texte], recharge, blocs: [{ titre, lignes }] } */
export function gemmeAuNiveau(v, niveau, lang = 'fr') {
  const i = Math.min(Math.max(1, niveau), v.max) - 1;
  const blocs = new Map();
  for (const l of v[lang] || v.fr || []) {
    if (!l.v[i]) continue; // cette ligne n'existe pas à ce niveau
    const titre = l.bloc || null;
    if (!blocs.has(titre)) blocs.set(titre, []);
    blocs.get(titre).push(remplir(l.texte, l.v[i]));
  }
  return {
    requis: v.niveau?.[i] ?? null,
    cout: (v.cout || []).map((c) => (c[lang] || c.fr).replace('{0}', arrondi(c.v[i]))),
    recharge: v.recharge ? arrondi(v.recharge[i]) : null,
    blocs: [...blocs].map(([titre, lignes]) => ({ titre, lignes })),
  };
}

/** Le plus haut niveau de la gemme qu'un personnage de ce niveau peut utiliser. */
export function niveauPourPersonnage(v, personnage) {
  if (!v.niveau) return v.max;
  const n = v.niveau.filter((requis) => requis <= personnage).length;
  return Math.max(1, n);
}
