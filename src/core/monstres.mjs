// Les monstres capturés : un Spectre (« Adjonction spectrale ») ou un Compagnon (« Domptage de bête »). En jeu, capturer un monstre
// change la gemme : elle l'appelle ensuite sous le nom « Spectre : … » ou « Compagnon : … », garde ses soutiens et réserve l'Esprit
// que demande ce monstre. Ici, choisir le monstre fait ce changement : gem.monstre porte son identifiant.
// Données : data/monstres.json (scripts/calc/monstres.mjs), indexées dans data.monstres.
import { norm } from './text.mjs';

const GEMMES = [
  { genre: 'spectre', capture: 'Metadata/Items/Gems/SkillGemBindSpectre', appel: 'Metadata/Items/Gems/SkillGemSummonSpectre', fr: 'Spectre', en: 'Spectre' },
  { genre: 'compagnon', capture: 'Metadata/Items/Gems/SkillGemTameBeast', appel: 'Metadata/Items/Gems/SkillGemSummonBeast', fr: 'Compagnon', en: 'Companion' },
];

/** Catégories de monstres, telles que le jeu les nomme. */
export const CATEGORIES = {
  Beast: { fr: 'Bête', en: 'Beast' }, Humanoid: { fr: 'Humanoïde', en: 'Humanoid' }, Undead: { fr: 'Mort-vivant', en: 'Undead' },
  Demon: { fr: 'Démon', en: 'Demon' }, Construct: { fr: 'Fabrication', en: 'Construct' }, Eldritch: { fr: 'Surnaturel', en: 'Eldritch' },
};

/** { id: monstre } à partir de data/monstres.json. */
export const indexerMonstres = (liste) => new Map((liste || []).map((m) => [m.id, m]));

/** La sorte de monstre que cette gemme capture ou appelle ({ genre, capture, appel, fr, en }), ou null. */
export const gemmeAMonstre = (gemId) => GEMMES.find((g) => g.capture === gemId || g.appel === gemId) || null;

/** Les monstres que cette gemme peut capturer : tous pour un Spectre, les Bêtes pour un Compagnon. */
export function monstresPour(data, gemId) {
  const sorte = gemmeAMonstre(gemId);
  if (!sorte) return [];
  return [...(data.monstres?.values() || [])].filter((m) => sorte.genre === 'spectre' || m.categorie === 'Beast');
}

/** Esprit que réserve ce monstre avec cette gemme : { valeur, pourcent (vrai : une part de l'Esprit) }. */
export const espritMonstre = (m, gemId) => (gemmeAMonstre(gemId)?.genre === 'compagnon' ? { valeur: m.espritCompagnon, pourcent: true } : { valeur: m.esprit, pourcent: false });

/** Le monstre d'une gemme du build, ou null. */
export const monstreDe = (data, g) => (g?.monstre && data.monstres?.get(g.monstre)) || null;

/** « Spectre : Loup affamé » : le nom de la gemme une fois le monstre choisi, ou null. */
export function nomAvecMonstre(data, g, lang = 'fr') {
  const m = monstreDe(data, g);
  const sorte = m && gemmeAMonstre(g.gemId);
  return sorte ? (lang === 'en' ? `${sorte.en}: ${m.nom.en}` : `${sorte.fr}\u00a0: ${m.nom.fr}`) : null;
}

/** Retire un monstre inconnu, ou posé sur une gemme qui n'en porte pas. */
export function normaliserMonstre(g) {
  if (g && 'monstre' in g && (!g.monstre || gemmeAMonstre(g.gemId)?.appel !== g.gemId)) delete g.monstre;
}

/** La gemme avec ce monstre (null : la gemme de capture, vide), ou une erreur qui dit pourquoi. ref : identifiant ou nom (FR, EN). */
export function avecMonstre(data, g, ref) {
  const sorte = gemmeAMonstre(g.gemId);
  if (!sorte) throw new Error('Cette gemme ne capture pas de monstre : seules « Adjonction spectrale » et « Domptage de bête » le font.');
  const { monstre, ...reste } = g;
  if (!ref) return { ...reste, gemId: sorte.capture };
  const n = norm(ref);
  const possibles = monstresPour(data, g.gemId);
  const nomme = (x) => norm(x.nom.fr) === n || norm(x.nom.en) === n;
  const m = data.monstres.get(ref) || possibles.find(nomme) || [...data.monstres.values()].find(nomme);
  if (!m) throw new Error(`Monstre introuvable : « ${ref} ».`);
  if (!possibles.includes(m)) throw new Error(`« ${m.nom.fr} » n'est pas une Bête : « Domptage de bête » ne peut pas en faire un Compagnon.`);
  return { ...reste, gemId: sorte.appel, monstre: m.id };
}

/** Le monstre d'un personnage importé : les fichiers échangés donnent son nom, et l'Esprit réservé quand deux monstres portent le même nom. */
export function trouverMonstre(data, gemId, nom, esprit = null) {
  const n = norm(nom);
  const memes = monstresPour(data, gemId).filter((m) => norm(m.nom.en) === n || norm(m.nom.fr) === n);
  return memes.find((m) => esprit !== null && Math.abs(espritMonstre(m, gemId).valeur - esprit) < 0.06) || memes[0] || null;
}
