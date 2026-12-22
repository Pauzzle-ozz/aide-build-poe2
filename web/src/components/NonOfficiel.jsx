// Marque des textes qui ne viennent pas du français officiel du jeu (S10, voir scripts/data/maison.mjs) :
// traduits par le projet (« Traduction non officielle »), ou encore en anglais.
import { useLang } from '../lang.jsx';

const PARTIES = {
  nom: 'nom', base: 'base', effets: 'effets', description: 'description', definition: 'définition', categorie: 'catégorie',
  runes: 'runes', lies: 'effets liés', variantes: 'variantes', affixes: "noms d'affixes", quete: 'quête', ambiance: "texte d'ambiance",
};

/**
 * maison = parties traduites par le projet (['nom', 'effets']…) ; anglais = une partie est encore en anglais.
 * Rien en langue EN : les textes anglais sont ceux du jeu.
 */
export function NonOfficiel({ maison, anglais }) {
  const { lang } = useLang();
  if (lang !== 'fr') return null;
  const parties = Object.keys(PARTIES).filter((k) => maison?.includes(k)).map((k) => PARTIES[k]);
  return (
    <>
      {parties.length > 0 && <div className="unofficial">Traduction non officielle ({parties.join(', ')}) : le jeu affiche ce texte en anglais</div>}
      {anglais && <div className="unofficial">Texte anglais du jeu : pas encore traduit en français dans le jeu</div>}
    </>
  );
}

/** Repère court dans une liste (affixes, variantes) : « ✎ non officiel ». */
export function MarqueNonOfficiel({ si }) {
  const { lang } = useLang();
  return si && lang === 'fr' ? <span className="tag unofficial-tag" title="Traduction non officielle : le jeu affiche ce texte en anglais">non officiel</span> : null;
}
