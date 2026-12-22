// Joyaux dans le calcul : ceux des Châsses attribuées (ou des objets équipés) comptent comme un objet, plus ou moins
// fort selon la Châsse ; ceux qui sont « perdus dans le temps » renforcent les passifs de leur rayon. Suit
// calcs.initEnv et calcs.buildModListForNode de Path of Building (Modules/CalcSetup.lua). Règles : ../joyaux.mjs.
import { chassesJoyaux, genrePassif, passifsDansRayon, rayonJoyau, statsObjet } from '../joyaux.mjs';
import { lireObjetCalcul } from './objets.mjs';

const BONUS_CORROMPU = 'local_unique_jewel_passive_jewel_socket_mod_effect_+%_with_corrupted_';

/**
 * Joyaux qui comptent pour ce build.
 * @param modsArbre modificateurs des passifs actifs (BaseMods) ; portes : emplacements d'objets équipés qui comptent
 * @returns { liste: [{ slot, id, lu, echelle, rayon, passifs: ensemble de nœuds, stats }], surPassif(noeud) } ;
 *   surPassif : { mods, effet } ajoutés à un passif attribué par les joyaux dont il est dans le rayon, ou null
 */
export function joyauxCalcul(build, data, table, { niveau, modsArbre, portes }) {
  const { graph, objets: o } = data;
  if (!o) return { liste: [], surPassif: () => null };
  const actifs = chassesJoyaux(build, data).filter((c) => c.actif && (!c.parent || portes.has(c.parent)));
  // « Les Chatoyants » : les joyaux Corrompus Magiques (ou Rares) de l'arbre ont plus d'effet
  const corrompus = { MAGIC: 0, RARE: 0 };
  const plusRayon = modsArbre.somme('INC', null, 'NonUniqueTimeLostJewelRadius');
  const liste = actifs.map((c) => {
    const stats = statsObjet(o, c.item);
    if (c.genre === 'arbre') {
      corrompus.MAGIC += stats[`${BONUS_CORROMPU}magic_jewel_socketed`] || 0;
      corrompus.RARE += stats[`${BONUS_CORROMPU}rare_jewel_socketed`] || 0;
    }
    return { slot: c.slot, id: c.id, genre: c.genre, item: c.item, stats, lu: lireObjetCalcul(data, table, c.item, c.slot, niveau) };
  });
  for (const j of liste) {
    j.echelle = 1;
    if (j.genre === 'phylactere') j.echelle += modsArbre.somme('INC', null, 'SocketedJewelEffect') / 100;
    if (j.genre === 'arbre' && j.lu.corrompu) j.echelle += (corrompus[j.item.rarity] || 0) / 100;
    // les effets de rayon ne sortent que d'une Châsse ordinaire de l'arbre
    j.rayon = j.genre === 'arbre' ? rayonJoyau(o, graph, j.item, { plus: plusRayon }) : null;
    j.passifs = j.rayon ? passifsDansRayon(graph, j.id, j.rayon) : new Set();
  }
  const agissent = liste.filter((j) => j.passifs.size && (j.lu.rayon || j.stats['local_jewel_small_passive_in_radius_effect_+%'] || j.stats['local_jewel_notable_passive_in_radius_effect_+%']));
  // Deux joyaux qui touchent le même passif : chacun y ajoute ses effets, comme leur texte le dit (Path of Building
  // n'applique que le premier). À CONFIRMER EN JEU.
  const surPassif = (n) => {
    const genre = genrePassif(n);
    if (!genre) return null;
    const touches = agissent.filter((j) => j.passifs.has(n.id));
    if (!touches.length) return null;
    const cle = `local_jewel_${genre === 'mineurs' ? 'small' : 'notable'}_passive_in_radius_effect_+%`;
    return {
      mods: touches.flatMap((j) => (j.lu.rayon?.[genre] || []).map((m) => [{ ...m, rayon: true }, j.echelle])),
      effet: touches.reduce((s, j) => s + Math.trunc((j.stats[cle] || 0) * j.echelle), 0),
    };
  };
  return { liste, surPassif };
}
