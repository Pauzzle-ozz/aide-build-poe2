// Liens entre les fiches d'objets du wiki : ce qu'on trouve à partir d'une base, d'un Unique ou d'une Augmentation.
// Tout se relie par identifiant du jeu. Sans module Node : navigateur et tests.
import { augmentationsPossibles } from './items-model.mjs';
import { GROUPES_CLASSES } from './wiki-filtres.mjs';

const index = (liste, cle) => {
  const m = new Map();
  for (const x of liste) {
    const k = cle(x);
    if (k == null) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
};

/** Uniques qui ont cette base, du plus bas niveau au plus haut. */
export function uniquesDeBase(o, baseId) {
  o._uniquesParBase ||= index(o.uniquesListe, (u) => u.base);
  return [...(o._uniquesParBase.get(baseId) || [])].sort((a, b) => (a.niveauRequis || 0) - (b.niveauRequis || 0) || a.nom.fr.localeCompare(b.nom.fr, 'fr'));
}

/** Ce que devient une base ordinaire à l'Enclume de Vérisium : [bases], une par version. Demande `obtention`. */
export function forgesDeBase(o, baseId) {
  if (!o.obtention) return [];
  o._forgesParBase ||= index(
    Object.entries(o.obtention.bases).flatMap(([id, f]) => f.voies.filter((v) => v.forge).map((v) => ({ de: v.forge, base: o.bases.get(id) }))).filter((x) => x.base && !x.base.cachee),
    (x) => x.de,
  );
  return (o._forgesParBase.get(baseId) || []).map((x) => x.base);
}

/** Augmentations qui vont dans une base, comptées par sorte : [{ id, nom: { fr, en }, nombre }]. */
export function augmentationsDeBase(o, base, options) {
  const nombres = new Map();
  for (const a of augmentationsPossibles(o, base, options)) nombres.set(a.type, (nombres.get(a.type) || 0) + 1);
  return o.typesAug.filter((t) => nombres.has(t.id)).map((t) => ({ ...t, nombre: nombres.get(t.id) }));
}

/** Types d'objets rangés par emplacement, comme dans les filtres : [{ titre, classes }]. */
export const parEmplacement = (classes) => GROUPES_CLASSES.map(([, titre, , l]) => ({ titre, classes: l.filter((c) => classes.includes(c)) })).filter((g) => g.classes.length);
