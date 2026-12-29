// Pages de l'application et leur adresse (partie « # » de l'URL) :
//   #/build/<id>/<page>     pages d'un build (arbre, équipement, gemmes, personnage, dégâts, notes)
//   #/bac-a-sable/<page>    les mêmes pages, dans le bac à sable
//   #/labo/<id>/<page>      les mêmes encore, dans le labo de ce build (son « essai » : src/core/essai-id.mjs)
//   #/wiki/<rubrique>/<id>  wiki : son accueil, une rubrique, une fiche (Recherche intelligente : les réponses déjà données)
//   #/marche/<endroit>      marché : un rayon (« essences »), ou un objet (« Temporalis »)
//   #/<page>                les autres pages sans build (accueil, mes builds, aide, connexion, compte)
// Les builds sont enregistrés dans ce navigateur (ou ce serveur local) : une adresse ne partage pas un build.
// `votre` : nom de la page quand elle montre votre build ; `label` : son nom ailleurs (bac à sable, bouton…).
// `court` : son nom sur les onglets du téléphone ; `tel` : page qui n'existe que là.
// `sous` : page ouverte depuis une autre, absente des menus (c'est l'autre qui y reste allumée).
// `evolutif` : page qui n'existe que pour un build évolutif (celui qui a des étapes).
// `compare` : page qui n'existe que pour un build qui a de quoi se comparer (un labo, un build à plusieurs versions).
// Les identifiants (`id`) sont ceux qu'utilisent aussi les outils de Claude (messages « ui »).
import { estEssai, idEssai, idVrai } from '@core/essai-id.mjs';

export const SANDBOX_ID = 'bac-a-sable';

export const PAGES = [
  { id: 'accueil', mot: 'accueil', label: 'Accueil', icone: 'maison', libre: true },
  { id: 'builds', mot: 'mes-builds', label: 'Mes builds', icone: 'builds', touche: 'M', libre: true },
  { id: 'etapes', mot: 'etapes', label: 'Étapes', votre: 'Vos étapes', icone: 'paliers', touche: 'E', evolutif: true },
  { id: 'tree', mot: 'arbre', label: 'Arbre passif', votre: 'Votre arbre passif', court: 'Arbre', icone: 'tree', touche: 'P' },
  { id: 'items', mot: 'equipement', label: 'Équipement', votre: 'Votre équipement', court: 'Objets', icone: 'armour', touche: 'I' },
  { id: 'skills', mot: 'gemmes', label: 'Gemmes', votre: 'Vos gemmes', icone: 'gem', touche: 'G' },
  { id: 'stats', mot: 'personnage', label: 'Personnage', votre: 'Votre personnage', court: 'Perso', icone: 'char', touche: 'C' },
  { id: 'degats', mot: 'degats', label: 'Dégâts', votre: 'Vos dégâts', icone: 'degats', touche: 'D' },
  { id: 'notes', mot: 'notes', label: 'Notes', votre: 'Vos notes', icone: 'notes', touche: 'N' },
  { id: 'discussion', mot: 'discussion', label: "Écrire à l'IA", icone: 'bulle', sous: 'notes' },
  { id: 'comparer', mot: 'comparer', label: 'Comparer', court: 'Écarts', icone: 'comparer', compare: true },
  { id: 'library', mot: 'wiki', label: 'Wiki', icone: 'book', touche: 'W', libre: true },
  { id: 'marche', mot: 'marche', label: 'Marché', icone: 'balance', touche: 'T', libre: true },
  { id: 'help', mot: 'aide', label: 'Aide', icone: 'help', touche: 'H', libre: true },
  { id: 'compte', mot: 'compte', label: 'Votre compte', icone: 'compte', libre: true },
  { id: 'connexion', mot: 'connexion', label: 'Se connecter', icone: 'compte', libre: true, sous: 'compte' },
  { id: 'profil', mot: 'creer-un-profil', label: 'Créer un profil', icone: 'compte', libre: true, sous: 'compte' },
  { id: 'import', mot: 'importer', label: 'Importer mon personnage', libre: true, sous: 'builds' },
  { id: 'menu', mot: 'menu', label: 'Menu', icone: 'menu', libre: true, tel: true },
];
export const pageParId = new Map(PAGES.map((p) => [p.id, p]));
/** Les pages d'un build : les mêmes pour le vôtre, dans son labo et dans le bac à sable. */
export const PAGES_BUILD = PAGES.filter((p) => !p.libre);
/** Celles de ce build : un build unique et le bac à sable n'ont pas d'étapes. comparable : il a de quoi se comparer (versions.js). */
export const pagesDuBuild = (build, comparable) => PAGES_BUILD.filter((p) => !p.sous && (!p.evolutif || build.etapes) && (!p.compare || comparable));
const parMot = new Map([...PAGES.map((p) => [p.mot, p]), ['bibliotheque', pageParId.get('library')]]);

/** Rubriques du wiki. `court` : son nom dans le menu de gauche. `mot` sert partout d'identifiant : adresse, genre d'objet (src/core/obtention.mjs), listes. */
export const RUBRIQUES = [
  { mot: 'passifs', nom: 'Passifs', icone: 'tree', texte: "Les Talents de l'arbre et ceux des ascendances" },
  { mot: 'ascendances', nom: 'Classes et ascendances', court: 'Classes', icone: 'char', texte: "Ce que chacune apporte, avec ses Talents et ses gemmes" },
  { mot: 'gemmes', nom: 'Gemmes', icone: 'gem', texte: "Aptitudes, Esprit et soutiens, avec leurs effets" },
  { mot: 'uniques', nom: 'Uniques', icone: 'unique', texte: 'Les objets Uniques et la façon de les obtenir' },
  { mot: 'bases', nom: 'Bases', icone: 'armour', texte: 'Armes, armures, bijoux, flacons et charmes' },
  { mot: 'affixes', nom: 'Affixes', icone: 'paliers', texte: 'Les bonus des objets Magiques et Rares, avec leurs Paliers' },
  { mot: 'artisanat', nom: 'Monnaies et artisanat', court: 'Monnaies', icone: 'marteau', texte: 'Orbes, Essences, Présages, clés, Fragments…' },
  { mot: 'augmentations', nom: 'Augmentations', icone: 'rune', texte: "Runes, Noyaux d'âme et Idoles à enchâsser" },
  { mot: 'delire', nom: 'Recettes de Délire', icone: 'goutte', texte: 'Tout ce que donnent les Émotions liquides' },
  { mot: 'ameliorations', nom: 'Uniques à améliorer', icone: 'enclume', texte: "Échanges secrets et Enclume, étape par étape" },
  { mot: 'zones', nom: 'Zones et Cartes', icone: 'carte', texte: "La campagne acte par acte, puis la fin de jeu" },
  { mot: 'mecaniques', nom: 'Mécaniques', icone: 'portail', texte: "Brèche, Délire, Épreuves… et ce qu'on y gagne" },
  { mot: 'glossaire', nom: 'Glossaire', icone: 'mots', texte: 'Les mots du jeu et leur définition officielle' },
];
/** Deux pages du wiki à part : elles ne contiennent rien à elles, elles choisissent dans les rubriques. */
export const RECHERCHE = { mot: 'recherche-intelligente', nom: 'Recherche intelligente', icone: 'questions', texte: 'Vous ne savez pas quoi chercher ? Répondez à quelques questions, elles mènent aux bons articles.' };
export const MON_PERSONNAGE = { mot: 'mon-personnage', nom: 'Mon personnage', icone: 'boussole', texte: 'Ce qui lui va à son niveau : gemmes, équipement, Uniques, Talents, et ce que l\'acte lui réserve' };
export const PAGES_WIKI = [RECHERCHE, MON_PERSONNAGE];
export const estPageWiki = (mot) => PAGES_WIKI.some((p) => p.mot === mot);
export const rubriqueParMot = new Map([...PAGES_WIKI, ...RUBRIQUES].map((r) => [r.mot, r]));
/** « Metadata/Items/Gems/SkillGemSpark » -> « SkillGemSpark » : assez pour reconnaître un article dans sa rubrique. */
export const courtId = (id) => String(id).split('/').pop();
export const ACCUEIL_WIKI = { rubrique: null, id: null };

/** Les quatre espaces de l'outil : votre build, le bac à sable (un personnage libre), le wiki du jeu et le marché (les prix). */
export const ESPACES = [
  { id: 'build', nom: 'Votre build', icone: 'votre' },
  { id: 'bac', nom: 'Bac à sable', icone: 'seau' },
  { id: 'wiki', nom: 'Wiki', icone: 'book' },
  { id: 'marche', nom: 'Marché', icone: 'balance' },
];

/** Pages qui ne sont d'aucun espace. */
const SANS_ESPACE = ['accueil', 'help', 'menu', 'compte', 'connexion', 'profil'];

/** Espace d'une page, pour le build ouvert ; null pour celles qui n'en ont pas (l'aide…). */
export function espaceDe(page, buildId) {
  if (page === 'library') return 'wiki';
  if (page === 'marche') return 'marche';
  if (SANS_ESPACE.includes(page)) return null;
  if (pageParId.get(page)?.libre) return 'build'; // mes builds, importer
  return buildId === SANDBOX_ID ? 'bac' : 'build';
}

/** Nom d'une page : « Votre équipement » pour votre build, « Équipement » dans son labo et dans le bac à sable. */
export const nomDePage = (id, buildId) => {
  const p = pageParId.get(id);
  return (buildId !== SANDBOX_ID && !estEssai(buildId) && p.votre) || p.label;
};

/** Adresse d'une page, pour le build donné. lieu : l'endroit du wiki, { rubrique, id }, ou celui du marché, un rayon ou un objet. */
export function adresseDe(page, buildId, lieu) {
  const p = pageParId.get(page);
  if (!p) return '#/mes-builds';
  if (page === 'library' && lieu?.rubrique) return `#/${p.mot}/${lieu.rubrique}${lieu.id != null ? `/${encodeURIComponent(courtId(lieu.id))}` : ''}`;
  if (page === 'marche' && lieu) return `#/${p.mot}/${encodeURIComponent(courtId(lieu))}`;
  if (p.libre || !buildId) return `#/${p.mot}`;
  if (buildId === SANDBOX_ID) return `#/${SANDBOX_ID}/${p.mot}`;
  return `#/${estEssai(buildId) ? 'labo' : 'build'}/${encodeURIComponent(idVrai(buildId))}/${p.mot}`;
}

/** Pages qu'un lien peut ouvrir directement ; toutes les autres laissent la place à l'accueil quand on arrive sur le site. */
const DIRECTES = new Set(['library', 'marche', 'help', 'connexion', 'profil']);
/** Page à montrer en arrivant. adresse : lireAdresse(…) ou null ; visite : le site vient d'être ouvert (false : page rechargée). */
export const pageDArrivee = (adresse, visite) => (adresse && (!visite || DIRECTES.has(adresse.page)) ? adresse.page : 'accueil');

/** La page du compte qui convient : se connecter ou créer un profil n'ont de sens que sans compte ouvert, « Votre compte » qu'avec. */
export function pageDuCompte(page, compte) {
  if (!compte) return page; // on ne sait pas encore
  if (estConnecte(compte)) return page === 'connexion' || page === 'profil' ? 'compte' : page;
  return page === 'compte' ? 'connexion' : page;
}
export const estConnecte = (compte) => !!compte?.pseudo && !compte.expire;

const decoder = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
};
/** Adresse → { page, buildId, wiki?, marche? } ; null si elle ne désigne aucune page connue. */
export function lireAdresse(hash) {
  const parts = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === SANDBOX_ID) parts.unshift('build');
  if (!parts.length) return null;
  if ((parts[0] === 'build' || parts[0] === 'labo') && parts[1]) {
    const id = decoder(parts[1]);
    if (id === null) return null;
    const buildId = parts[0] === 'labo' ? idEssai(id) : id;
    const p = parMot.get(parts[2] || 'arbre');
    return p && !p.libre ? { page: p.id, buildId } : null;
  }
  const p = parMot.get(parts[0]);
  if (p?.id === 'library') {
    const rubrique = rubriqueParMot.has(parts[1]) ? parts[1] : null;
    return { page: p.id, buildId: null, wiki: { rubrique, id: rubrique && parts[2] ? decoder(parts[2]) : null } };
  }
  if (p?.id === 'marche') return { page: p.id, buildId: null, marche: parts[1] ? decoder(parts[1]) : null };
  return p ? { page: p.id, buildId: null } : null;
}
