// L'Écuyer du Chevalier : un Compagnon à qui l'on donne ses propres armes, sa propre armure et ses propres aptitudes. En jeu, son
// équipement se trouve dans le panneau des Aptitudes ; dans l'outil, ses six emplacements sont rangés avec les autres
// (build.items['Squire Weapon 1']…), mais ce qu'il porte n'agit que sur lui.
// Path of Building ne le connaît pas (0.27.0) : ces noms d'emplacements sont les nôtres.
// Sans module Node ni import : utilisé partout.

export const GEMME_ECUYER = 'Metadata/Items/Gems/SkillGemSquireCompanion';

/** Emplacements de l'Écuyer → la place qu'y tient l'objet, comme pour un personnage. */
export const EMPLACEMENTS_ECUYER = {
  'Squire Weapon 1': 'Weapon 1', 'Squire Weapon 2': 'Weapon 2', 'Squire Helmet': 'Helmet',
  'Squire Body Armour': 'Body Armour', 'Squire Gloves': 'Gloves', 'Squire Boots': 'Boots',
};
export const SLOTS_ECUYER = Object.keys(EMPLACEMENTS_ECUYER);
export const estSlotEcuyer = (slot) => Object.hasOwn(EMPLACEMENTS_ECUYER, slot);
/** « Squire Helmet » → « Helmet » ; les autres emplacements ne changent pas. */
export const placeEcuyer = (slot) => EMPLACEMENTS_ECUYER[slot] || slot;
/** « Helmet » → « Squire Helmet », ou null : il ne porte ni bijou, ni ceinture, ni Flacon. */
export const slotEcuyer = (place) => SLOTS_ECUYER.find((s) => EMPLACEMENTS_ECUYER[s] === place) || null;

/** « Vous pouvez uniquement utiliser des Armes martiales de Mêlée (hors Talismans) » : classes d'objets du jeu. */
export const ARMES_ECUYER = ['Claw', 'Dagger', 'One Hand Sword', 'One Hand Axe', 'One Hand Mace', 'Flail', 'Spear', 'Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Warstaff'];

/** « L'Écuyer a un niveau de moins que vous. » */
export const niveauEcuyer = (niveau) => Math.max(1, (niveau || 1) - 1);

/** Le personnage a-t-il un Écuyer ? lignes : textes anglais de ses passifs et de ses objets. */
export const aUnEcuyer = (build, lignes = []) =>
  (build.skills || []).some((s) => s.gems?.[0]?.gemId === GEMME_ECUYER) || lignes.some((l) => /^Grants Skill: (Level \d+ )?Summon Squire$/i.test(String(l).trim()));
