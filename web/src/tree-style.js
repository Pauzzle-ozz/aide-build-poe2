// Couleurs et libellés partagés par l'arbre passif et ses infobulles.

// Ensembles d'armes : mêmes teintes que Path of Building (n°1 rouge, n°2 vert, n°3 bleu)
export const WEAPON_SET_COLOR = { 1: '#e2384d', 2: '#3ee27f', 3: '#4aa6ff' };
// Libellé officiel du jeu (ClientStrings « PassiveTreeDefaultAllocationOverride… »)
export const weaponSetLabel = (m) => `Ensemble d'armes n°${m}`;
export const weaponSetBanner = (m) => `Attribuer des Points à l'Ensemble d'armes n°${m}`;

// Rayons de châsse de joyau montrés au survol (les plus courants, comme PoB), couleurs de PoB
export const JEWEL_RADII_SHOWN = [
  ['Small', '#d9822b'],
  ['Medium', '#66ffcc'],
  ['Large', '#5a7dff'],
  ['VeryLarge', '#c94dff'],
];

/** Cadre du jeu selon le genre de passif (tree.nodeOverlay). */
export const TYPE_OVERLAY = { normal: 'Normal', notable: 'Notable', keystone: 'Keystone', jewel: 'Socket' };

export const COULEUR_RAYON = Object.fromEntries(JEWEL_RADII_SHOWN);

/** Rayons à dessiner : [{ id, name, radius, color }] d'après tree.jewelRadii (fichiers du jeu). */
export function jewelRadiiShown(tree) {
  const list = tree.jewelRadii || [];
  return JEWEL_RADII_SHOWN.map(([id, color]) => {
    const r = list.find((x) => x.id === id);
    return r ? { ...r, color } : null;
  }).filter(Boolean);
}
