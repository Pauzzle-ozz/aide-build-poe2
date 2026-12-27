// « Recherche intelligente » du wiki : une suite de questions, chacune choisie d'après la réponse précédente, jusqu'aux articles.
// Ici le moteur ; les questions elles-mêmes sont dans wiki-arbre.mjs. Sans module Node : navigateur et tests.
//
// Tout tient dans le chemin (la liste des réponses) : la page le garde dans son adresse et le rejoue. « Retour » du navigateur
// revient donc à la question d'avant, et une adresse recopiée redonne la même recherche.
import { DEPART, QUESTIONS } from './wiki-arbre.mjs';

/** Réponse « Je ne sais pas » : on garde tout et on passe à la question d'après. */
export const PASSE = '-';
/** Réponse « Voir les articles » : on arrête les questions. */
export const VOIR = '*';
const RESTE = 'autre';
/** À partir de là, on montre les articles : les lire va plus vite qu'une question de plus. */
export const PEU = 10;

const SEPARATEUR = '~';
export const ecrireChemin = (chemin) => (chemin.length ? chemin.join(SEPARATEUR) : null);
export const lireChemin = (texte) => String(texte || '').split(SEPARATEUR).filter(Boolean);

const garder = (option, articles, ctx) => (option.garde ? articles.filter((it) => option.garde(it, ctx)) : articles);

/** Les réponses d'une question qui mènent quelque part, avec leurs articles : [{ ...option, articles }]. */
function reponsesDe(question, etat, source) {
  const options = typeof question.options === 'function' ? question.options(etat.articles, source.ctx) : question.options;
  if (!etat.articles) {
    // la rubrique n'est pas encore choisie : une réponse la choisit, ou mène à une question plus précise
    return options.map((o) => (o.rubrique ? { ...o, articles: garder(o, source.articles(o.rubrique), source.ctx) } : o)).filter((o) => !o.articles || o.articles.length);
  }
  const utiles = options.map((o) => ({ ...o, articles: garder(o, etat.articles, source.ctx) })).filter((o) => o.articles.length);
  if (question.reste === false) return utiles;
  const vus = new Set(utiles.flatMap((o) => o.articles));
  const reste = etat.articles.filter((it) => !vus.has(it));
  // rien ne se perd : ce qui n'entre dans aucune réponse a la sienne
  return reste.length && utiles.length ? [...utiles, { id: RESTE, nom: question.reste || 'Autre chose', articles: reste }] : utiles;
}

/** La première question à poser à partir de `id` : celles qui ne trieraient rien sont sautées. */
function poser(source, etat, id) {
  while (id) {
    const q = QUESTIONS[id];
    const options = reponsesDe(q, etat, source);
    if (!etat.articles) return { ...etat, id, options };
    if (etat.articles.length <= PEU) break;
    if (options.some((o) => o.articles.length < etat.articles.length)) return { ...etat, id, options };
    id = (options.length === 1 && options[0].vers) || q.puis;
  }
  return { ...etat, id: null, options: [] };
}

/** Avant la première réponse. Un état : { id de la question (null : plus rien à demander), options, rubrique, articles, montrer, reponses, chemin } */
export const commencer = (source) => poser(source, { rubrique: null, articles: null, montrer: [], reponses: [], chemin: [] }, DEPART);

/** L'état après cette réponse ; null si la question ne la connaît pas. */
export function repondre(source, etat, reponse) {
  if (!etat.id) return null;
  const q = QUESTIONS[etat.id];
  const chemin = [...etat.chemin, reponse];
  if (etat.articles && reponse === VOIR) return { ...etat, id: null, options: [], chemin };
  const passe = !!etat.articles && reponse === PASSE;
  const choix = etat.options.find((o) => o.id === reponse);
  if (!choix && !passe) return null;
  return poser(source, {
    chemin,
    reponses: [...etat.reponses, { question: q.q, nom: choix ? choix.nom : 'Je ne sais pas', avant: etat.chemin }],
    rubrique: choix?.rubrique || etat.rubrique,
    articles: choix?.articles || etat.articles,
    montrer: choix?.montrer ? [...etat.montrer, choix.montrer] : etat.montrer,
  }, choix?.vers || q.puis);
}

/**
 * Rejoue un chemin.
 * @param source { articles(rubrique) -> [article], ctx } (web/src/wiki.js)
 * @param chemin [id de réponse], PASSE et VOIR compris ; ce qui n'existe plus est ignoré, avec tout ce qui suit
 * @returns {
 *   reponses: [{ question, nom, avant: chemin d'avant cette réponse }],
 *   question: null (rien à demander de plus) ou { id, texte, aide, passe: peut-on dire « Je ne sais pas »,
 *     options: [{ id, nom, aide, nombre (null : une autre question suit), lettre, et de quoi l'illustrer : rubrique, vignette (à la place de celle de sa rubrique), classe d'objets, portrait ou icone }] },
 *   rubrique: null tant qu'elle n'est pas choisie, articles: [article], chemin: celui qui a vraiment servi }
 */
export function parcourir(source, chemin = []) {
  let etat = commencer(source);
  for (const reponse of chemin) {
    const suite = repondre(source, etat, reponse);
    if (!suite) break;
    etat = suite;
  }
  const { q, aide } = QUESTIONS[etat.id] || {};
  return {
    reponses: etat.reponses,
    chemin: etat.chemin,
    rubrique: etat.rubrique,
    articles: (etat.articles || []).map((it) => etat.montrer.reduce((x, montrer) => montrer(x, source.ctx), it)),
    question: etat.id && {
      id: etat.id, texte: q, aide, passe: !!etat.articles,
      options: etat.options.map(({ id, nom, aide: a, rubrique, vignette, classe, portrait, icone, lettre, articles }) => ({ id, nom, aide: a, rubrique, vignette, classe, portrait, icone, lettre, nombre: articles ? articles.length : null })),
    },
  };
}
