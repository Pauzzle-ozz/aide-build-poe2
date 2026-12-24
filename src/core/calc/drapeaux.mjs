// Drapeaux des modificateurs, comme dans Path of Building (Data/Global.lua) : à quoi un modificateur s'applique
// (attaque, sort, type d'arme…). ModFlag dépasse 32 bits : les tests se font par moitiés (& de JavaScript = 32 bits).

export const ModFlag = {
  Attack: 0x1, Spell: 0x2, Hit: 0x4, Dot: 0x8, Cast: 0x10, Thorns: 0x20,
  Melee: 0x100, Area: 0x200, Projectile: 0x400, SourceMask: 0x600, Ailment: 0x800, MeleeHit: 0x1000, Weapon: 0x2000,
  Axe: 0x10000, Bow: 0x20000, Claw: 0x40000, Dagger: 0x80000, Mace: 0x100000, Staff: 0x200000, Sword: 0x400000,
  Wand: 0x800000, Unarmed: 0x1000000, Fishing: 0x2000000, Crossbow: 0x4000000, Flail: 0x8000000, Spear: 0x10000000,
  Quarterstaff: 0x20000000, Talisman: 0x40000000, Trap: 0x80000000,
  WeaponMelee: 0x100000000, WeaponRanged: 0x200000000, Weapon1H: 0x400000000, Weapon2H: 0x800000000,
  WeaponMask: 0xf5fff0000,
};

export const KeywordFlag = {
  Aura: 0x1, Curse: 0x2, Warcry: 0x4, Movement: 0x8, Physical: 0x10, Fire: 0x20, Cold: 0x40, Lightning: 0x80,
  Chaos: 0x100, Vaal: 0x200, Bow: 0x400, Arrow: 0x800, Trap: 0x1000, Mine: 0x2000, Totem: 0x4000, Minion: 0x8000,
  Attack: 0x10000, Spell: 0x20000, Hit: 0x40000, Ailment: 0x80000, Brand: 0x100000, Poison: 0x200000, Bleed: 0x400000, Ignite: 0x800000,
  PhysicalDot: 0x1000000, LightningDot: 0x2000000, ColdDot: 0x4000000, FireDot: 0x8000000, ChaosDot: 0x10000000,
  MatchAll: 0x40000000,
};

const MOITIE = 2 ** 32;

/** ET binaire sur des drapeaux de plus de 32 bits. */
export function et(a, b) {
  if (!a || !b) return 0;
  return ((Math.floor(a / MOITIE) & Math.floor(b / MOITIE)) >>> 0) * MOITIE + ((a & b) >>> 0);
}

/** OU binaire sur des drapeaux de plus de 32 bits. */
export const ou = (...liste) => liste.reduce((a, b) => ((Math.floor((a || 0) / MOITIE) | Math.floor((b || 0) / MOITIE)) >>> 0) * MOITIE + (((a || 0) | (b || 0)) >>> 0), 0);

/** Les drapeaux de a, sans ceux de b. */
export const sans = (a, b) => (a || 0) - et(a, b);

/** Tous les drapeaux du modificateur sont-ils présents dans la demande ? (un modificateur sans drapeau vaut partout) */
export const contient = (demande, drapeauxMod) => !drapeauxMod || et(demande, drapeauxMod) === drapeauxMod;

/** Mots-clés : un seul suffit, sauf avec MatchAll (tous exigés). */
export function motsClesVrais(demande, motsClesMod) {
  if (!motsClesMod) return true;
  const mod = (motsClesMod & ~KeywordFlag.MatchAll) >>> 0;
  if (!mod) return true;
  const commun = (demande & mod) >>> 0;
  return motsClesMod & KeywordFlag.MatchAll ? commun === mod : commun !== 0;
}
