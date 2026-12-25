// Ce que certains passifs et objets permettent de porter ensemble, en plus des règles habituelles :
//   « Sang de géant » (Talent charnière, ou Le Faiseur de pluie) : Haches, Masses et Épées à deux mains tenues d'une seule main ;
//   « Instruments du pouvoir » (Disciple de Varashta) : un Focus avec un Bâton ;
//   « Seigneur des Terres sauvages » : un Sceptre non Unique avec un Talisman ;
//   « Archerie arcanique » : une Baguette avec un Arc ;
//   Solus Ipse : plusieurs copies d'un même soutien de Lignage ;
//   Portaille (ceinture) : Flacons de Vie et de Mana dans l'un ou l'autre emplacement.
// Reconnus à leurs textes anglais, comme dans Path of Building. Sans module Node : utilisé partout.
const REGLES = {
  geant: /^you can wield two-handed axes, maces and swords in one hand$/i,
  focusBaton: /^you can equip a focus while wielding a staff$/i,
  sceptreTalisman: /^you can equip a non-unique sceptre while wielding a talisman$/i,
  baguetteArc: /^you can equip a wand while wielding a bow$/i,
  flacons: /^life and mana flasks can be equipped in either slot$/i,
};
/** « You can Socket 2 additional copies of each Lineage Support Gem, in different Skills » (Solus Ipse). */
const COPIES = /^you can socket (\d+) additional cop(?:y|ies) of each lineage support gem/i;
export const combinaisonsPermises = (lignes) => ({
  ...Object.fromEntries(Object.entries(REGLES).map(([k, re]) => [k, lignes.some((l) => re.test(String(l).trim()))])),
  copiesLignage: 1 + lignes.reduce((s, l) => s + Number(COPIES.exec(String(l).trim())?.[1] || 0), 0),
});

const DE_GEANT = ['Two Hand Axe', 'Two Hand Mace', 'Two Hand Sword'];
export const armeDeGeant = (base) => DE_GEANT.includes(base?.classe);

/**
 * Ce que l'arme principale laisse à l'autre main.
 * @returns null (rien de particulier), ou { seulement: classe d'objet acceptée ou null (l'arme tient les deux mains), sansUnique }
 */
export function restrictionSecondaire(base, permis = {}) {
  if (!base?.etiquettes.includes('twohand') || base.classe === 'Bow') return null;
  if (permis.geant && armeDeGeant(base)) return null;
  if (permis.focusBaton && base.classe === 'Staff') return { seulement: 'Focus' };
  if (permis.sceptreTalisman && base.classe === 'Talisman') return { seulement: 'Sceptre', sansUnique: true };
  return { seulement: null };
}

/** Cases de plus pour cette base, grâce à ces règles : la main secondaire, ou l'autre emplacement de Flacon. */
export function casesEnPlus(base, permis = {}) {
  if (permis.geant && armeDeGeant(base)) return ['Weapon 2', 'Weapon 2 Swap', 'Weapon 2 Set 3'];
  if (permis.flacons && base?.classe === 'LifeFlask') return ['Flask 2'];
  if (permis.flacons && base?.classe === 'ManaFlask') return ['Flask 1'];
  return [];
}
