// Recherche du wiki : toutes les rubriques à la fois, en français et en anglais, sans accents ni majuscules.
// Sans module Node : navigateur et tests.
import { norm } from './text.mjs';

export const simplifier = (s) => norm(s).replace(/œ/g, 'oe').replace(/æ/g, 'ae');
const mots = (q) => simplifier(q).split(' ').filter(Boolean);

const TEXTES = ['base', 'baseEn', 'classFr', 'classEn', 'category', 'tags', 'tagsEn', 'stats', 'statsEn', 'implicits', 'implicitsEn', 'explicits', 'explicitsEn', 'description', 'descriptionEn'];
const prets = new WeakMap(); // article -> ses textes simplifiés, préparés une fois

function preparer(it) {
  let p = prets.get(it);
  if (!p) {
    p = { noms: [it.name, it.nameEn].filter(Boolean).map(simplifier), texte: simplifier(TEXTES.flatMap((c) => it[c] || []).join(' ')) };
    prets.set(it, p);
  }
  return p;
}

/** Note d'un article pour des mots cherchés : 0 si l'un d'eux n'y est pas ; un nom compte bien plus qu'un effet. */
function note(it, liste) {
  const { noms, texte } = preparer(it);
  const entier = liste.join(' ');
  let total = 0;
  for (const m of liste) {
    let n = texte.includes(m) ? 1 : 0;
    for (const nom of noms) {
      const i = nom.indexOf(m);
      if (i >= 0) n = Math.max(n, i === 0 || nom[i - 1] === ' ' || nom[i - 1] === "'" ? 10 : 5);
    }
    if (!n) return 0;
    total += n;
  }
  if (noms.includes(entier)) return total + 1000;
  if (noms.some((n) => n.startsWith(entier))) return total + 100;
  return total;
}

/** L'article contient-il tous les mots cherchés ? */
export const correspond = (it, q) => {
  const l = mots(q);
  return !l.length || note(it, l) > 0;
};

/**
 * @param rubriques [{ id, articles }]
 * @returns [{ id, resultats }] : rubriques qui en ont, celle du meilleur résultat d'abord ; articles du plus proche au plus lointain
 */
export function chercher(rubriques, q) {
  const l = mots(q);
  if (!l.length) return [];
  return rubriques
    .map(({ id, articles }) => {
      const notes = articles.map((it) => [note(it, l), it]).filter(([n]) => n);
      notes.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name, 'fr'));
      return { id, mieux: notes[0]?.[0] || 0, resultats: notes.map(([, it]) => it) };
    })
    .filter((r) => r.mieux)
    .sort((a, b) => b.mieux - a.mieux)
    .map(({ id, resultats }) => ({ id, resultats }));
}
