// Instiller un objet : trois Émotions liquides, dans l'ordre, lui font attribuer un Talent éminent de l'arbre, sans dépenser de
// point. En jeu cela vaut pour une amulette, et pour un objet « Touché par le Corbeau » ; quelques objets en portent plusieurs
// (« Peut avoir 3 modificateurs Instillés supplémentaires »). Les recettes viennent du jeu (data/artisanat.json, `instillation`).
// Sans module Node : utilisé partout.
import { norm } from './text.mjs';

const TEXTE = { fr: (nom) => `Attribue ${nom}`, en: (nom) => `Allocates ${nom}` };
const LIGNE = /^(?:Allocates|Attribue)\s+(.+?)\s*(?:\(enchant\))?$/i;

/** Index des Talents éminents qu'on peut instiller : Map id → { id, nom, icone, stats: { fr, en }, emotions: [objet d'artisanat] }. */
export function indexerInstillables(tree, artisanat) {
  const { emotions = [], recettes = {} } = artisanat?.instillation || {};
  const objets = new Map((artisanat?.objets || []).map((a) => [a.id, a]));
  const out = new Map();
  if (!tree?.nodes) return out;
  for (const n of Object.values(tree.nodes)) {
    const r = recettes[n.id];
    if (r) out.set(n.id, { id: n.id, nom: { fr: n.name, en: n.nameEn }, icone: n.icon, stats: { fr: n.stats || [], en: n.statsEn || [] }, emotions: r.map((i) => objets.get(emotions[i])).filter(Boolean) });
  }
  return out;
}

/** Les Émotions liquides des recettes, avec leur nom court (« Ire ») : [{ id, nom, court, icone }], dans l'ordre du jeu. */
export function emotionsDe(o, lang = 'fr') {
  const { emotions = [], courts = [] } = o.instillation || {};
  return emotions.map((id, i) => {
    const a = o.artisanat.get(id);
    return { id, nom: a.nom[lang], court: courts[i][lang], icone: a.icone };
  });
}
/** Une émotion antique et l'émotion ordinaire du même nom : « DistilledEmotionTimeLost4 » → « DistilledEmotion4 ». */
export const emotionSimple = (id) => id.replace('TimeLost', '');

/** Un Talent éminent se fait-il avec les émotions choisies ? seules : rien qu'avec elles ; sinon, sa recette les contient toutes. */
export function recetteVa(talent, choisies, seules) {
  if (!choisies.length) return true;
  const ids = talent.emotions.map((e) => e.id);
  return seules ? ids.every((id) => choisies.includes(id)) : choisies.every((id) => ids.includes(id));
}

export const texteInstille = (talent, lang = 'fr') => TEXTE[lang === 'en' ? 'en' : 'fr'](talent.nom[lang === 'en' ? 'en' : 'fr']);

/** Le Talent éminent qu'attribue cette ligne d'objet (« Attribue Soif de pouvoir », « Allocates … »), ou null. */
export function talentDeLigne(o, ligne) {
  const nom = LIGNE.exec(String(ligne).trim())?.[1];
  if (!nom || !o.instillables?.size) return null;
  o._instillablesParNom ||= new Map([...o.instillables.values()].reverse().flatMap((t) => [[norm(t.nom.en), t], [norm(t.nom.fr), t]]));
  return o._instillablesParNom.get(norm(nom)) || null;
}

/** Les Talents éminents instillés sur un objet, y compris ceux qu'un ancien import avait gardés comme des lignes inconnues. */
export const instillesDe = (o, item) => [...new Set([...(item.instilles || []), ...(item.inconnues || []).map((l) => talentDeLigne(o, l)?.id).filter(Boolean)])];

/** Combien de Talents éminents cet objet peut porter. @param stat (id) => valeur de cette stat sur l'objet */
export function placesInstillation(base, stat) {
  if (base?.classe !== 'Amulet' && !stat('local_item_can_be_instilled')) return 0;
  return 1 + stat('local_item_can_have_x_additional_enchantments');
}
