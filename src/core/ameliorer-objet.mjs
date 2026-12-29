// « Améliorer cet objet » : combien de Châsses, quelle Qualité, à quoi sert son niveau, ce qu'on peut utiliser dessus et combien de
// fois, dans quel ordre, et pourquoi le jeu refuse. Sans module Node : navigateur, serveur et tests.
//
// D'où viennent les règles (fichiers du jeu 1.0.1) : la base (Châsses, Qualité, Raretés), le mode d'emploi de chaque monnaie, le
// glossaire et les messages de refus. Ce que le jeu n'écrit pas est marqué `joueurs` : relevé par des joueurs. Une seule table,
// REGLES, sert à la fiche d'un objet (ce qui va dessus) et à celle d'une monnaie (comment l'utiliser).
import { affixesPossibles } from './items-logic.mjs';
import { VERSION_OBJET, chassesUnique, decrireObjet, limitesAffixes, reglesChasses } from './items-model.mjs';
import { affixesDeBase, etendue, nomClasse } from './wiki-affixes.mjs';

const LANCEUR = ['Wand', 'Staff', 'Sceptre'];
const SORTES = { Jewel: 'joyau', LifeFlask: 'flacon', ManaFlask: 'flacon', UtilityFlask: 'charme', Ring: 'bague', Amulet: 'amulette', Belt: 'ceinture', Quiver: 'carquois' };
/** Sorte d'objet, au sens de l'artisanat ; null : le jeu ne dit pas comment le modifier (Canne à pêche, Membres transcendants…). */
export function sorteDe(o, base) {
  if (LANCEUR.includes(base.classe)) return 'lanceur';
  const dans = (c) => o.categoriesAug.get(c)?.classes.includes(base.classe);
  return dans('Martial Weapon') ? 'arme' : dans('Armour') ? 'armure' : SORTES[base.classe] || null;
}
const EQUIPEMENT = ['arme', 'lanceur', 'armure', 'bague', 'amulette', 'ceinture', 'carquois'];
const ACCESSOIRE = ['bague', 'amulette', 'ceinture'];
const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;

// ---------------------------------------------------------------------------------------------- Ce que l'objet permet

/** Valeur d'un effet que l'objet a toujours : implicites de sa base, ou lignes de l'Unique. */
function effetFixe(o, base, u, id) {
  const lignes = u ? [...(u.implicites || []), ...(u.mods || [])] : (base.implicites || []).map((i) => o.mods.get(i));
  return lignes.flatMap((l) => l?.stats || []).filter(([s]) => s === id).reduce((n, [, a, b]) => n + Math.max(a, b), 0);
}

/**
 * Châsses d'Augmentation : { orbes : combien d'Orbes d'artificier l'objet accepte, nombre : ses Châsses sans exception,
 * fixe : il les a d'office, comme : il compte comme cette classe, orne : ses Châsses reçoivent des joyaux, nonCite : relevé par des joueurs }.
 */
export function chassesDe(o, base, u = null) {
  const rien = { orbes: 0, nombre: 0 };
  if (/J/.test(u?.chasses || '') && !chassesUnique(u)) return { ...rien, orne: true };
  const fixe = chassesUnique(u) || effetFixe(o, base, u, 'local_has_X_sockets');
  if (fixe) return { ...rien, nombre: fixe, fixe: true };
  if (!base.chassesMax) {
    const { classe } = reglesChasses(o, u ? { uniqueId: u.id, baseId: base.id } : { baseId: base.id, implicites: (base.implicites || []).map((id) => ({ id })) });
    return classe !== base.classe ? { ...rien, nombre: 1, comme: classe } : rien;
  }
  const n = base.chasses.split(' ').length + effetFixe(o, base, u, 'local_item_max_sockets_+');
  // le mode d'emploi de l'Orbe d'artificier ne cite pas les Sceptres, alors que des Augmentations sont faites pour eux
  return { orbes: n, nombre: n, ...(base.classe === 'Sceptre' ? { nonCite: true } : {}) };
}

const QUALITE = {
  arme: { outil: 'CurrencyWeaponQuality', infuseur: 'CurrencyIncursionMartialWeaponQuality', effet: 'Chaque point donne 1% davantage de Dégâts Physiques.' },
  armure: { outil: 'CurrencyArmourQuality', infuseur: 'CurrencyIncursionWeaponOrArmourQualityHigh', effet: "Chaque point donne 1% davantage d'Armure, d'Évasion, de Bouclier d'énergie et de Sauvegarde runique." },
  lanceur: { outil: 'CurrencyMagicQuality', infuseur: 'CurrencyIncursionCasterWeaponQuality', effet: "Elle renforce l'Aptitude que l'objet octroie, comme la Qualité d'une gemme." },
  flacon: { outil: 'CurrencyFlaskQuality', effet: 'Chaque point donne 1% davantage de récupération de Vie ou de Mana.' },
  charme: { effet: "Chaque point donne 1% d'augmentation de la durée du Charme." },
  bague: { catalyseurs: /^CurrencyJewelleryQuality/, infuseur: 'CurrencyIncursionJewelleryQuality' },
  amulette: { catalyseurs: /^CurrencyJewelleryQuality/, infuseur: 'CurrencyIncursionJewelleryQuality' },
  joyau: { catalyseurs: /^CurrencyJewelQuality/ },
};
const EFFET_CATALYSEUR = "Chaque Catalyseur renforce une seule sorte de modificateurs : ceux de Vie, de Feu, de Vitesse…";

/** Qualité : { max (0 : l'objet n'en a pas), outil, infuseur, catalyseurs: [ids], effet, lignes: [{ nom, avant, apres }] }. */
export function qualiteDe(o, base, u = null) {
  const q = QUALITE[sorteDe(o, base)];
  if (!q) return { max: 0, catalyseurs: [], lignes: [] };
  const max = 20 + effetFixe(o, base, u, 'local_maximum_quality_+');
  const aussi = !q.catalyseurs && effetFixe(o, base, u, 'item_can_have_catalyst_quality_in_addition_to_base_quality') ? QUALITE.bague.catalyseurs : null;
  const re = q.catalyseurs || aussi;
  const catalyseurs = re ? o.artisanatListe.filter((a) => re.test(a.id)).map((a) => a.id) : [];
  const lire = (qualite) => decrireObjet(o, { v: VERSION_OBJET, rarity: 'NORMAL', baseId: base.id, implicites: [], mods: [], runes: [], qualite }).proprietes || [];
  // le jeu ne donne ces chiffres que pour les Dégâts et les défenses ; un Unique a les siens, déjà modifiés
  const avec = u || !['arme', 'armure'].includes(sorteDe(o, base)) ? [] : lire(max);
  const lignes = lire(0).flatMap((p) => {
    const apres = p.libelle && avec.find((x) => x.libelle === p.libelle);
    return apres && apres.valeur !== p.valeur ? [{ nom: p.libelle, avant: p.valeur, apres: apres.valeur }] : [];
  });
  return { max, outil: q.outil || null, infuseur: q.infuseur || null, catalyseurs, aussi: !!aussi, effet: q.effet || EFFET_CATALYSEUR, lignes };
}

const MONTRES = 6;
/**
 * Niveau de l'objet : à partir duquel le meilleur Palier de chaque affixe peut tomber.
 * @returns { max, total, lignes: [{ niveau, familles: [{ id, genre, texte: [lignes du Palier 1] }] }], reste: { niveau, nombre } | null }
 */
export function niveauxDe(o, base, lang = 'fr') {
  const familles = affixesDeBase(o, base)
    .filter((g) => ['prefixe', 'suffixe'].includes(g.id))
    .flatMap((g) => g.themes.flatMap((t) => t.familles.map((f) => ({ id: f.id, genre: f.genre, mod: f.mods[0] }))));
  const max = Math.max(1, ...familles.map((f) => f.mod.niveau));
  const lignes = [];
  let montres = 0;
  for (const niveau of [...new Set(familles.map((f) => f.mod.niveau))].sort((a, b) => b - a)) {
    if (montres >= MONTRES) break;
    const ici = familles.filter((f) => f.mod.niveau === niveau);
    lignes.push({ niveau, familles: ici.map((f) => ({ id: f.id, genre: f.genre, texte: etendue(o, [f.mod], lang) })) });
    montres += ici.length;
  }
  const reste = familles.filter((f) => f.mod.niveau < lignes.at(-1)?.niveau);
  return { max, total: familles.length, lignes, reste: reste.length ? { niveau: Math.max(...reste.map((f) => f.mod.niveau)), nombre: reste.length } : null };
}

const RESISTANCES = ['FireResistance', 'ColdResistance', 'LightningResistance', 'ChaosResistance'];
const APTITUDES = ['Spell', 'Melee', 'Projectile', 'Trap', 'MinionSpell'].flatMap((x) => [`GlobalIncrease${x}SkillGemLevelWeapon`, `GlobalIncrease${x}SkillGemLevel`]);
/** « +X % d'Augmentation de l'Armure », de l'Évasion… de la pièce elle-même, sans second effet. */
const DEFENSES = ['LocalPhysicalDamageReductionRatingPercent', 'LocalEvasionRatingIncreasePercent', 'LocalEnergyShieldPercent', 'LocalArmourAndEvasion', 'LocalArmourAndEnergyShield', 'LocalEvasionAndEnergyShield', 'LocalArmourAndEvasionAndEnergyShield'];
/** Affixes que la plupart des builds cherchent d'abord sur cette sorte d'objet (groupes du jeu), du plus utile au moins utile. */
const VISER = {
  arme: ['LocalPhysicalDamagePercent', 'LocalPhysicalDamage', ...APTITUDES, 'LocalIncreasedAttackSpeed', 'LocalCriticalStrikeChance', 'LocalCriticalStrikeMultiplier'],
  lanceur: ['LocalIncreasedSpiritPercent', ...APTITUDES, 'WandMoreSpellDamage', 'StaffMoreSpellDamage', 'IncreasedCastSpeed', 'SpellCriticalStrikeChance', 'MinionLife', 'AlliesInPresenceAllDamage'],
  armure: ['MovementVelocity', 'IncreasedLife', 'BaseSpirit', 'GlobalIncreaseSpellSkillGemLevel', 'FocusMoreSpellDamage', ...RESISTANCES, ...DEFENSES],
  bague: ['IncreasedLife', ...RESISTANCES, 'IncreasedMana'],
  amulette: ['BaseSpirit', ...APTITUDES, 'IncreasedLife', ...RESISTANCES],
  ceinture: ['IncreasedLife', ...RESISTANCES],
  carquois: ['GlobalIncreaseProjectileSkillGemLevel', 'AdditionalArrowChanceCanExceed100%', 'DamageWithBowSkills', 'IncreasedAttackSpeed', 'AttackCriticalStrikeChance', 'AttackCriticalStrikeMultiplier'],
  flacon: ['FlaskIncreasedRecoveryAmount', 'FlaskIncreasedRecoverySpeed', 'FlaskPartialInstantRecovery', 'FlaskChargesUsed', 'FlaskGainChargePerMinute'],
  charme: ['CharmIncreasedDuration', 'FlaskChargesUsed', 'FlaskGainChargePerMinute', 'FlaskIncreasedChargesAdded'],
};
const ELEMENTS = RESISTANCES.slice(0, 3);
const ENSEMBLE = {
  elements: { fr: 'à la Résistance au feu, au froid ou à la foudre', en: 'to Fire, Cold or Lightning Resistance' },
  aptitudes: { fr: 'au Niveau des Aptitudes que vous utilisez : Sorts, Mêlée, Projectiles, Créatures…', en: 'to Level of the Skills you use: Spell, Melee, Projectile, Minion…' },
};
/** [{ id, genre, texte }] : la famille d'affixe, avec sa plage entière. Trois Résistances, ou plusieurs sortes d'Aptitudes : une seule ligne. */
export function aViser(o, base, lang = 'fr') {
  const par = new Map();
  for (const g of affixesDeBase(o, base)) if (['prefixe', 'suffixe'].includes(g.id)) for (const t of g.themes) for (const f of t.familles) par.set(f.mods[0].groupe, f);
  const groupes = (VISER[sorteDe(o, base)] || []).filter((g) => par.has(g));
  const aptitudes = groupes.filter((g) => APTITUDES.includes(g));
  return groupes
    .filter((g) => !ELEMENTS.slice(1).includes(g) && !(APTITUDES.includes(g) && g !== aptitudes[0]))
    .slice(0, MONTRES)
    .map((g) => {
      const f = par.get(g);
      const texte = etendue(o, f.mods, lang);
      const plage = texte[0].split(' ')[0];
      if (g === ELEMENTS[0]) return { id: f.id, genre: f.genre, texte: [`${plage} ${ENSEMBLE.elements[lang]}`] };
      if (g === aptitudes[0] && aptitudes.length > 1) return { id: f.id, genre: f.genre, texte: [`${plage} ${ENSEMBLE.aptitudes[lang]}`] };
      return { id: f.id, genre: f.genre, texte };
    });
}

// ---------------------------------------------------------------------------------------------- Ce qu'on utilise dessus

/** État de l'objet, tel qu'on le choisit sur sa fiche. */
export const ETATS_OBJET = { normal: 'Normal', magique: 'Magique', rare: 'Rare', unique: 'Unique', corrompu: 'Corrompu' };
const TOUS = ['normal', 'magique', 'rare', 'unique'];
const LIBRE = 'Sans limite';
const UNE = '1 fois';
const garantit = (c, a) => (a.garantit || []).some((g) => (g.base ? g.base === c.base.id : g.classes?.includes(c.base.classe)));
const versions = (a) => (a.modMin ? [`Le niveau de l'objet doit être de ${a.modMin} ou plus.`] : []);
const ARTISANAT = "Un objet n'a qu'un seul Modificateur d'artisanat : Essence, Alliage ou Émotion liquide, il faut choisir.";
/** Familles d'armes, d'armures et d'accessoires des monnaies qui n'en visent qu'une. */
const VISE = [
  [/Weapon|Karui/, ['arme', 'lanceur', 'carquois']], [/Armour|Ezomyte/, ['armure']], [/Maraketh/, ['bague', 'amulette']], [/VampireJewellery/, ['amulette', 'ceinture']],
  [/Jewellery|Breach/, ['bague', 'amulette', 'ceinture']], [/Jewel/, ['joyau']],
];
const vise = (c, a) => VISE.find(([re]) => re.test(a.id))?.[1].includes(c.sorte);
/** Les matériaux de Reforge rangent la Ceinture avec les Pièces d'armure. */
const viseReforge = (c, a) => (c.sorte === 'ceinture' ? /Armour/.test(a.id) : vise(c, a));

/**
 * Une règle par usage : ids (de la monnaie), etats (de l'objet), va(c, a) : va sur cet objet, effet : ce qui se passe,
 * fois : combien de fois sur un même objet (texte, ou selon l'objet) ; pour la fiche de la monnaie : sur, refus, conseils.
 */
const REGLES = [
  {
    cle: 'transmutation', groupe: 'affixes', ids: /^CurrencyUpgradeToMagic\d?$/, etats: ['normal'],
    effet: 'Il devient Magique, avec 1 modificateur.', fois: UNE, sur: 'Un objet Normal.', pourquoi: "Ensuite, l'objet n'est plus Normal.",
    refus: (a) => ["L'objet est déjà Magique, Rare ou Unique.", ...versions(a)],
    conseils: ["Prenez plusieurs bases Normales identiques : si le modificateur ne va pas, recommencez sur une autre. Aucun objet ne rend sa Rareté Normale à un objet."],
  },
  {
    cle: 'augmentation', groupe: 'affixes', ids: /^CurrencyAddModToMagic\d?$/, etats: ['magique'],
    effet: "Ajoute le modificateur qui manque : un préfixe si l'objet a un suffixe, et l'inverse.", fois: UNE, sur: 'Un objet Magique.', pourquoi: 'Un objet Magique a deux modificateurs au plus : 1 préfixe et 1 suffixe.',
    refus: (a) => ["L'objet a déjà ses deux modificateurs.", ...versions(a)],
    conseils: ["Utilisez-le avant l'Orbe royal ou l'Essence : une fois l'objet Rare, il ne marche plus, et il coûte bien moins cher qu'un Orbe exalté."],
  },
  {
    cle: 'royal', groupe: 'affixes', ids: /^CurrencyUpgradeMagicToRare\d?$/, etats: ['magique'], va: (c) => c.rare,
    effet: 'Il devient Rare : il garde ses modificateurs et en gagne 1.', fois: UNE, sur: 'Un objet Magique.', pourquoi: "Ensuite, l'objet est Rare.",
    refus: (a) => ["L'objet n'est pas Magique.", 'Un Flacon ou un Charme : ils ne deviennent jamais Rares.', ...versions(a)],
    conseils: ["Attendez que l'objet Magique ait deux bons modificateurs : ce sont eux qui font sa valeur.", "Si une Essence donne un affixe que vous cherchez, prenez-la à la place : elle rend aussi l'objet Rare, mais son affixe est garanti."],
  },
  {
    cle: 'alchimie', groupe: 'affixes', ids: /^CurrencyUpgradeToRare$/, etats: ['normal', 'magique'], va: (c) => c.rare,
    effet: 'Il devient Rare, avec 4 modificateurs au hasard.', fois: UNE, sur: 'Un objet Normal ou Magique.', pourquoi: "Ensuite, l'objet est Rare.",
    refus: () => ["L'objet est déjà Rare ou Unique.", 'Un Flacon ou un Charme : ils ne deviennent jamais Rares.'],
    conseils: ["Utilisez-le sur un objet Normal : sur un objet Magique, les modificateurs déjà là sont perdus.", "C'est la façon rapide, pour la campagne ou les Pierres de téléportation. Pour un objet à garder, passez par Magique puis Rare."],
  },
  {
    cle: 'essence', titre: 'Essences', groupe: 'affixes', genre: ['essence'], etats: ['magique'], va: garantit,
    effet: 'Il devient Rare : il garde ses modificateurs et en gagne 1, garanti.', fois: UNE, sur: 'Un objet Magique, du type indiqué plus haut.', pourquoi: "Ensuite, l'objet est Rare. " + ARTISANAT,
    refus: () => ["L'objet n'est pas Magique."],
    conseils: ["Elle remplace l'Orbe royal. Arrivez avec deux bons modificateurs, et laissez libre le côté où va le sien, préfixe ou suffixe."],
  },
  {
    cle: 'exalte', groupe: 'affixes', ids: /^CurrencyAddModToRare\d?$/, etats: ['rare'],
    effet: (c) => `Ajoute 1 modificateur au hasard, tant qu'il reste de la place : ${c.max} en tout.`, fois: 'Tant que la place reste', sur: 'Un objet Rare.', pourquoi: 'Un objet Rare a six modificateurs au plus, 3 préfixes et 3 suffixes (quatre pour un joyau).',
    refus: (a) => ["L'objet est plein.", "L'objet n'est pas Rare.", ...versions(a)],
    conseils: ["Avec un Présage d'Exaltation, vous choisissez le côté : sénestre pour un préfixe, dextre pour un suffixe.", "En campagne, ne remplissez que l'arme, ou l'objet que vous garderez longtemps."],
  },
  {
    cle: 'chaos', groupe: 'affixes', ids: /^CurrencyRerollRare\d?$/, etats: ['rare'],
    effet: 'Retire 1 modificateur au hasard, puis en ajoute 1.', fois: LIBRE, sur: 'Un objet Rare.', pourquoi: "Il peut aussi retirer un bon modificateur : arrêtez-vous quand l'objet vous convient.",
    refus: (a) => ["L'objet n'est pas Rare.", ...versions(a)],
    conseils: ["Il est utile tant que l'objet a plus de mauvais modificateurs que de bons.", "Un Présage d'Effacement protège un côté entier ; celui d'Amenuisement retire le modificateur de plus bas niveau."],
  },
  {
    cle: 'annulation', groupe: 'affixes', ids: /^CurrencyRemoveMod$/, etats: ['magique', 'rare'],
    effet: 'Retire 1 modificateur au hasard, sans le remplacer.', fois: LIBRE, sur: 'Un objet Magique ou Rare.', pourquoi: 'Tant que l\'objet a un modificateur à perdre. Un Modificateur fissuré ne part jamais.',
    refus: () => ["L'objet est Normal ou Unique."],
    conseils: ["Le hasard choisit : avec un seul mauvais modificateur sur six, vous en perdez un bon cinq fois sur six.", "Un Présage d'Annulation limite la perte aux préfixes (sénestre) ou aux suffixes (dextre). Le Présage de Lumière ne vise que le Modificateur Profané."],
  },
  {
    cle: 'garanti', titre: 'Essences parfaites ou corrompues, Alliages', groupe: 'affixes', genre: ['essenceParfaite', 'essenceCorrompue', 'alliage'], etats: ['rare'], va: garantit,
    effet: 'Remplace 1 modificateur au hasard par un autre, garanti.', fois: UNE, sur: 'Un objet Rare, du type indiqué plus haut.', pourquoi: ARTISANAT,
    refus: () => ["L'objet a déjà un Modificateur d'artisanat.", "L'objet n'est pas Rare."],
    conseils: ["Utilisez-la tant que l'objet a un mauvais modificateur à perdre.", "Un Présage de Cristallisation choisit le côté qui perd un modificateur : sénestre pour les préfixes, dextre pour les suffixes."],
  },
  {
    cle: 'emotion', titre: 'Émotions liquides', groupe: 'affixes', genre: ['emotion'], etats: ['rare'], va: (c, a) => c.sorte === 'joyau' && garantit(c, a),
    effet: 'Remplace 1 modificateur au hasard par un autre, garanti.', fois: UNE, sur: (a) => (/TimeLost/.test(a.id) ? 'Un Joyau perdu dans le temps Rare.' : 'Un Joyau Rare. Ou trois Émotions liquides sur une amulette, au Saule flétri.'), pourquoi: ARTISANAT,
    refus: (a) => ["Le joyau a déjà un Modificateur d'artisanat.", "Le joyau n'est pas Rare.", /TimeLost/.test(a.id) ? "Le joyau n'est pas un Joyau perdu dans le temps." : "C'est un Joyau perdu dans le temps : il lui faut une Émotion antique."],
    conseils: ["Utilisez-la tant que le joyau a un mauvais modificateur à perdre."],
  },
  {
    cle: 'os', titre: 'Os pour Profaner', groupe: 'affixes', genre: ['os'], etats: ['rare'], va: (c, a) => a.classes?.includes(c.base.classe),
    effet: 'Ajoute 1 Modificateur Profané, que vous choisissez ensuite au Puits des Âmes.', fois: UNE, sur: 'Un objet Rare, du type indiqué plus haut.', pourquoi: "Un objet qui a un Modificateur Profané ne peut pas être Profané à nouveau.",
    refus: (a) => ["L'objet a déjà un Modificateur Profané.", a.objetMax && `L'objet est de niveau ${a.objetMax + 1} ou plus : prenez un os préservé ou antique.`, ...versions(a)].filter(Boolean),
    conseils: ["Gardez une place libre : si l'objet est plein, il perd un modificateur au hasard.", "Un Présage de Nécromancie choisit entre préfixe et suffixe ; celui des Échos abyssaux propose une deuxième fois des modificateurs.", "Pour recommencer, retirez d'abord le Modificateur Profané : un Orbe d'annulation avec le Présage de Lumière ne vise que lui."],
  },
  {
    cle: 'fissure', groupe: 'affixes', ids: /^CurrencyFractureRare$/, etats: ['rare'],
    effet: 'Verrouille 1 modificateur au hasard : il ne pourra plus partir ni changer.', fois: UNE, sur: 'Un objet Rare qui a au moins 4 modificateurs.', pourquoi: 'Un objet déjà Fissuré est refusé.',
    refus: () => ["L'objet a moins de 4 modificateurs. Le Modificateur Profané ne compte pas : il ne peut pas être Fissuré.", "L'objet a déjà un Modificateur fissuré."],
    conseils: ["Utilisez-le avec 4 modificateurs, pas 6 : le bon a alors une chance sur quatre d'être choisi.", "Une fois le bon modificateur verrouillé, les Orbes du chaos et d'annulation ne le menacent plus."],
  },
  {
    cle: 'flux', titre: 'Flux de Résistance', groupe: 'affixes', genre: ['flux'], etats: ['magique', 'rare'], va: (c) => c.resistances,
    effet: 'Change une Résistance en une autre, de même force.', fois: LIBRE, sur: 'Un objet Magique ou Rare qui a une Résistance.', pourquoi: "Tant que l'objet a une Résistance à changer.",
    refus: () => ["L'objet n'a aucune Résistance à changer."],
    conseils: ["C'est le moyen de garder un objet quand il manque une seule Résistance à votre personnage."],
  },
  {
    cle: 'forgemarque', titre: 'Forgemarques', groupe: 'affixes', ids: /^ConquerorsReforge(Weapon|Armour|Jewellery|Jewel)(Low|High)?$/, etats: ['magique', 'rare'], va: viseReforge,
    effet: "Met une Forgemarque à la place d'un modificateur de votre choix. À l'Établi de reforgeage, elle devient un Modificateur fissuré.", fois: "Avant l'Établi", sur: 'Le type d\'objet indiqué plus haut, avec un modificateur à remplacer.', pourquoi: "Un objet peut porter plusieurs Forgemarques à la fois. Une fois Reforgé, il a un Modificateur fissuré et n'en accepte plus.",
    refus: () => ["L'objet a déjà un Modificateur fissuré."],
    conseils: ["Vous choisissez le modificateur qui part : visez le plus mauvais.", "Posez toutes vos Forgemarques avant d'aller à l'Établi de reforgeage."],
  },
  {
    cle: 'forgemarqueAmeliorante', groupe: 'affixes', ids: /^ConquerorsReforge\w+ModTier$/, etats: ['magique', 'rare'], va: viseReforge,
    effet: "Améliore d'un Palier un modificateur de votre choix, à l'Établi de reforgeage.", fois: "Avant l'Établi", sur: "Le type d'objet indiqué plus haut, de niveau 35 ou moins.", pourquoi: 'Le modificateur ne doit pas être déjà à son meilleur Palier.',
    refus: () => ["Le niveau de l'objet dépasse 35.", 'Le modificateur a déjà son meilleur Palier.', "L'objet a déjà un Modificateur fissuré."],
    conseils: ["On n'en trouve que dans les Actes 1 et 2 : dépensez-les sur votre arme de campagne, ils ne servent plus ensuite."],
  },
  {
    cle: 'sang', titre: 'Marques de sang', groupe: 'affixes', ids: /^ConquerorsReforge(Karui|Ezomyte|Maraketh|VampireJewellery)$/, etats: ['magique', 'rare'], va: (c, a) => vise(c, a) && c.sorte !== 'carquois',
    effet: "Met une Marque de sang à la place d'un suffixe de votre choix. L'Établi de reforgeage la révèle.", fois: UNE, sur: "Le type d'objet indiqué plus haut, avec un suffixe à remplacer.", pourquoi: 'Un objet porte une seule Marque de sang.',
    refus: () => ["L'objet n'a pas de suffixe à remplacer.", "L'objet a déjà une Marque de sang."],
    conseils: ["Regardez d'abord les Marques de sang possibles, sur la fiche de la base, dans les affixes."],
  },
  {
    cle: 'divin', groupe: 'valeurs', ids: /^CurrencyModValues$/, etats: ['magique', 'rare', 'unique'], va: (c) => c.varie,
    effet: 'Relance les valeurs de tous les modificateurs, dans leurs plages.', fois: LIBRE, sur: 'Un objet qui a des modificateurs aux valeurs variables.', pourquoi: 'Les valeurs peuvent aussi baisser.',
    refus: () => ["Aucune valeur de l'objet ne varie."],
    conseils: ["Gardez-le pour la fin : il ne change ni les affixes ni leurs Paliers. Un mauvais Palier reste mauvais.", "C'est aussi la monnaie des échanges chers : comparez son prix au gain avant de le dépenser."],
  },
  {
    cle: 'hinekora', groupe: 'valeurs', ids: /^CurrencyHinekorasLock$/, etats: TOUS,
    effet: 'Montre d\'avance le résultat du prochain orbe.', fois: 'Une par essai', sur: 'Un objet.', pourquoi: "La moindre modification de l'objet efface la prévision : il en faut une autre.",
    refus: () => [],
    conseils: ["Très chère : elle sert avant un geste sans retour, comme un Orbe vaal ou un Orbe fissurant sur un objet de grande valeur."],
  },
  {
    cle: 'qualite', groupe: 'base', ids: /^Currency(Armour|Magic|Weapon|Flask)Quality$/, etats: TOUS, va: (c, a) => c.qualite.outil === a.id,
    effet: (c) => `Monte la Qualité, jusqu'à ${c.qualite.max}%.`, fois: (c) => `Jusqu'à ${c.qualite.max}%`, sur: (a) => ({ CurrencyArmourQuality: "Une Pièce d'armure.", CurrencyMagicQuality: 'Une Baguette, un Bâton ou un Sceptre.', CurrencyWeaponQuality: 'Une Arme martiale.', CurrencyFlaskQuality: 'Un Flacon. Pas un Charme.' })[a.id], pourquoi: "Autant qu'il en faut pour atteindre 20%, la Qualité maximale. Quelques bases vont plus haut.",
    refus: () => ["L'objet est déjà à sa Qualité maximale."],
    conseils: ["Montez la Qualité quand l'objet est encore Normal : chaque utilisation en donne plus que sur un objet Rare (relevé par des joueurs).", "La Qualité ne change ni le nombre de Châsses, ni les affixes possibles."],
  },
  {
    cle: 'catalyseur', titre: 'Catalyseurs', groupe: 'base', genre: ['catalyseur'], etats: ['magique', 'rare', 'unique'], va: (c, a) => c.qualite.catalyseurs.includes(a.id),
    effet: (c) => `Monte la Qualité d'une seule sorte de modificateurs, jusqu'à ${c.qualite.max}%.`, fois: (c) => `Jusqu'à ${c.qualite.max}%`, sur: (a) => (/JewelQuality/.test(a.id) ? 'Un joyau.' : 'Une bague ou une amulette.'), pourquoi: "Autant qu'il en faut pour atteindre la Qualité maximale.",
    refus: () => ["L'objet est déjà à sa Qualité maximale."],
    conseils: ["Choisissez le type d'abord : un autre Catalyseur remplace la Qualité déjà posée, elle ne s'ajoute pas.", "Le Présage d'Exaltation catalysante consomme cette Qualité pour orienter l'Orbe exalté : remettez-en ensuite."],
  },
  {
    cle: 'infuseur', groupe: 'base', ids: /^CurrencyIncursion(WeaponOrArmourQualityHigh|MartialWeaponQuality|CasterWeaponQuality|JewelleryQuality)$/, etats: TOUS, va: (c, a) => c.qualite.infuseur === a.id,
    effet: 'Monte la Qualité au-delà du maximum, avec une chance de le Corrompre.', fois: "Jusqu'à +10%", sur: (a) => ({ CurrencyIncursionWeaponOrArmourQualityHigh: "Une Pièce d'armure à sa Qualité maximale.", CurrencyIncursionMartialWeaponQuality: 'Une Arme martiale à sa Qualité maximale.', CurrencyIncursionCasterWeaponQuality: 'Une Baguette, un Bâton ou un Sceptre à sa Qualité maximale.', CurrencyIncursionJewelleryQuality: 'Une bague ou une amulette à sa Qualité maximale.' })[a.id], pourquoi: 'Jusqu\'à 10% de plus que la Qualité maximale. S\'il Corrompt l\'objet, c\'est fini.',
    refus: () => ["L'objet n'a pas encore sa Qualité maximale.", "L'objet est Corrompu."],
    conseils: ["Finissez les affixes et les Châsses avant : s'il Corrompt l'objet, vous ne pourrez plus rien y changer."],
  },
  {
    cle: 'artificier', groupe: 'base', ids: /^CurrencyAddEquipmentSocket$/, etats: TOUS, va: (c) => c.chasses.orbes > 0,
    effet: "Ajoute 1 Châsse d'Augmentation.", fois: (c) => `${c.chasses.orbes} fois`, sur: "Une arme ou une Pièce d'armure.", pourquoi: "Une seule fois sur une arme à une main, un casque, des gants, des bottes, un bouclier ou un focus. Deux fois sur une Armure de torse ou une arme à deux mains.",
    refus: () => ["L'objet a déjà toutes ses Châsses. Ni la Qualité, ni la Rareté, ni le niveau n'en ajoutent.", 'Une bague, une amulette, une ceinture, un carquois, un joyau, un Flacon ou un Charme.', "L'objet est Corrompu."],
    conseils: ["Regardez d'abord si l'objet a déjà une Châsse : certains tombent avec.", "Son texte ne cite pas les Sceptres : ils en acceptent un aussi (relevé par des joueurs).", "Recyclez l'équipement à Châsses à l'Établi de recyclage : 10 Éclats d'artificier font un Orbe d'artificier."],
  },
  {
    cle: 'enchasser', groupe: 'base', ids: null, etats: [...TOUS, 'corrompu'], va: (c) => c.chasses.nombre > 0 || c.chasses.orbes > 0,
    effet: "Une Rune, un Noyau d'âme, une Idole… dans chaque Châsse. On peut la remplacer, pas la reprendre.", fois: 'Remplaçable', titre: 'Augmentations',
  },
  {
    cle: 'instillation', groupe: 'base', ids: null, etats: TOUS, va: (c) => c.sorte === 'amulette',
    effet: "Au Saule flétri, trois Émotions liquides lui donnent un Talent éminent de l'arbre, sans dépenser de point.", fois: '1 Talent à la fois', titre: 'Émotions liquides', versDelire: true,
  },
  {
    cle: 'flux20', groupe: 'base', ids: /^CurrencyUpgradeInherentTo20$/, etats: TOUS, va: (c) => !!c.base.octroie,
    effet: "Monte l'Aptitude octroyée au niveau 20.", fois: UNE, sur: "Un objet qui octroie une Aptitude.", pourquoi: "Ensuite, l'Aptitude est déjà au niveau 20.",
    refus: () => ["L'objet n'octroie aucune Aptitude."],
    conseils: ["Sans lui, il faut trouver un nouvel objet pour avoir une Aptitude de plus haut niveau : gardez-le pour une arme que vous jouerez longtemps."],
  },
  {
    cle: 'chance', groupe: 'risque', ids: /^CurrencyUpgradeRandomly$/, etats: ['normal'], va: (c) => c.uniques,
    effet: "Il devient Unique, ou il est détruit.", fois: UNE, sur: 'Un objet Normal.', pourquoi: "L'objet devient Unique ou disparaît.",
    refus: () => ["L'objet n'est pas Normal.", "Aucun Unique n'existe pour cet objet."],
    conseils: ["Choisissez la base de l'Unique que vous cherchez. Rien ne garantit que ce sera celui-là.", "Le Présage de Chance évite la destruction."],
  },
  {
    cle: 'vaal', groupe: 'risque', ids: /^CurrencyCorrupt$/, etats: TOUS,
    effet: (c) => (c.chasses.orbes ? "Change l'objet au hasard : peut-être une Châsse de plus, un enchantement, des modificateurs changés, ou rien. Il devient Corrompu." : "Change l'objet au hasard, ou pas. Il devient Corrompu."), fois: UNE, sur: "Presque tout : équipement, joyaux, gemmes, Flacons, Pierres de téléportation…", pourquoi: 'Un objet Corrompu ne peut plus être modifié ensuite.',
    refus: () => ["L'objet est déjà Corrompu, Reflété ou Sanctifié."],
    conseils: ["Tout le reste d'abord : Qualité, Châsses, affixes, valeurs.", "Ne l'utilisez jamais sur un objet que vous ne pouvez pas remplacer : il peut perdre ses bons modificateurs. Le jeu ne publie pas les chances.", "Le Présage de Corruption évite le résultat « rien ne change »."],
  },
  {
    cle: 'miroir', groupe: 'risque', ids: /^CurrencyDuplicate$/, etats: ['normal', 'magique', 'rare'], va: (c) => EQUIPEMENT.includes(c.sorte),
    effet: "Crée une copie Reflétée, que plus rien ne modifie. L'original ne change pas.", fois: LIBRE, sur: "Un objet qui s'équipe et qui n'est pas Unique.", pourquoi: "L'original reste modifiable ; la copie, non.",
    refus: () => ["L'objet est Unique.", "L'objet est lui-même une copie."],
    conseils: ["Regardez son prix au marché avant de l'utiliser : le vendre rapporte souvent plus que la copie."],
  },
  {
    cle: 'architecte', groupe: 'risque', ids: /^CurrencyIncursionDoubleCorrupt$/, etats: ['corrompu'], va: (c) => c.sorte === 'joyau' || EQUIPEMENT.includes(c.sorte),
    effet: 'Le Corrompt une deuxième fois : il change au hasard, ou il est détruit.', fois: UNE, sur: "Une pièce d'équipement ou un joyau Corrompu.", pourquoi: 'Un objet ne se Corrompt pas plus de deux fois.',
    refus: () => ["L'objet n'est pas Corrompu.", "L'objet est déjà Corrompu à deux reprises."],
    conseils: ["L'objet peut disparaître, avec ses Augmentations."],
  },
  {
    cle: 'sacrifice', groupe: 'risque', ids: /^CurrencyIncursionMutateCorruptionEnchant/, etats: ['corrompu'], va: (c, a) => !c.unique && vise(c, a),
    effet: 'Améliore son enchantement de Corruption, et retire 1 modificateur au hasard.', fois: UNE, sur: "Un objet Rare Corrompu, du type indiqué plus haut, avec un enchantement de Corruption.", pourquoi: "Ensuite, l'enchantement est déjà amélioré.",
    refus: () => ["L'objet n'a pas d'enchantement de Corruption.", 'Cet enchantement est déjà amélioré.', "L'objet n'est pas Rare."],
    conseils: ["Il retire un modificateur : gardez-le pour un objet qui en a un inutile."],
  },
  {
    cle: 'siphonneur', groupe: 'risque', ids: /^CurrencyIncursionVaalIncubator$/, etats: ['corrompu'], va: (c) => !c.unique && ACCESSOIRE.includes(c.sorte),
    effet: "Après un certain nombre d'éliminations, un modificateur au hasard perd un Palier et les autres deviennent plus forts.", fois: UNE, sur: 'Un Accessoire Rare Corrompu : bague, amulette ou ceinture.', pourquoi: "Un seul à la fois. Le jeu ne dit pas si l'on peut recommencer ensuite.",
    refus: () => ["L'objet n'est pas Corrompu.", "L'objet n'est pas Rare."],
    conseils: ["Les valeurs améliorées peuvent dépasser le maximum normal de 10%."],
  },
  {
    cle: 'culture', groupe: 'risque', ids: /^CurrencyIncursionMutateUnique$/, etats: ['unique', 'corrompu'], va: (c) => !!c.unique,
    effet: "Sur un Unique vaal Corrompu, remplace jusqu'à 2 modificateurs. Tout autre Unique devient un Unique Corrompu au hasard, de la même classe.", fois: UNE, sur: 'Un objet Unique.', pourquoi: 'Un Unique qui a déjà un modificateur vaal est refusé.',
    refus: () => ["C'est un Unique Corrompu qui n'est pas vaal.", 'Cet Unique a déjà un modificateur vaal.'],
    conseils: ["Attention : sur un Unique qui n'est pas vaal, vous perdez l'objet et en recevez un autre."],
  },
  {
    cle: 'extraction', groupe: 'risque', ids: /^CurrencyIncursionExtractAllSocketablesCurrency$/, etats: [...TOUS, 'corrompu'], va: (c) => c.chasses.nombre > 0,
    effet: "Détruit l'objet et vous rend ses Augmentations.", fois: UNE, sur: "Un objet qui a des Augmentations enchâssées.", pourquoi: "L'objet est détruit.",
    refus: () => ['Toutes ses Augmentations sont Liées à une Châsse.', "L'objet n'a pas d'Augmentation."],
    conseils: ["À faire quand vous changez d'arme et que ses Augmentations valent plus qu'elle."],
  },
  // --- gemmes et Noyaux d'âme : pas sur la fiche d'un objet, seulement sur celle de la monnaie
  {
    cle: 'qualiteGemme', ids: /^CurrencyGemQuality$/, etats: [], fois: "Jusqu'à 20%", sur: "Une Gemme d'aptitude ou d'Esprit. Pas une Gemme de soutien.", pourquoi: "Autant qu'il en faut pour atteindre 20%.",
    refus: () => ['La gemme est déjà à sa Qualité maximale.', "C'est une Gemme de soutien : elle ne se modifie pas.", 'La gemme est Corrompue.'],
    conseils: ["Regardez sur la fiche de la gemme ce que donne sa Qualité : pour certaines, c'est énorme, pour d'autres presque rien."],
  },
  {
    cle: 'joaillier', ids: /^CurrencyAddSkillGemSocket\d$/, etats: [], fois: UNE, sur: (a) => `Une Gemme d'aptitude qui a moins de ${a.id.at(-1)} Châsses de Gemme de soutien.`, pourquoi: (a) => `Ensuite, la gemme a déjà ses ${a.id.at(-1)} Châsses.`,
    refus: (a) => [`La gemme a déjà ${a.id.at(-1)} Châsses de Gemme de soutien ou plus.`, "L'Aptitude vient d'un objet ou d'une ascendance : ses Châsses n'augmentent qu'avec le niveau de l'objet ou du personnage.", 'La gemme est Corrompue.'],
    conseils: (a) => (a.id.endsWith('3') ? ['Commencez par votre Aptitude principale : une Gemme de soutien de plus y compte bien plus qu\'ailleurs.'] : ["Inutile de passer par les orbes plus petits : il marche directement sur une gemme qui n'a que 2 Châsses."]),
  },
  {
    cle: 'gemmeCristal', ids: /^CurrencyIncursionDoubleCorruptGem$/, etats: [], fois: UNE, sur: "Une Gemme d'aptitude Corrompue.", pourquoi: 'Elle change au hasard, ou elle est détruite.',
    refus: () => ["La gemme n'est pas Corrompue."], conseils: ["La gemme peut disparaître : gardez-en une autre du même niveau."],
  },
  {
    cle: 'noyau', ids: /^CurrencyIncursionModifySoulCore$/, etats: [], fois: 'Tant qu\'il existe', sur: "Un Noyau d'âme, avant de l'enchâsser.", pourquoi: 'Chaque essai peut le détruire.',
    refus: () => ["Ce n'est pas un Noyau d'âme."], conseils: ["À tenter sur un Noyau d'âme dont vous n'avez pas besoin."],
  },
];

const parOutil = new Map();
/** La règle d'une monnaie d'artisanat (objet de data/artisanat.json ou de monde.monnaies). */
function regleDe(a) {
  if (!parOutil.has(a.id)) parOutil.set(a.id, REGLES.find((r) => r.ids?.test(a.id) || r.genre?.includes(a.genre)) || null);
  return parOutil.get(a.id);
}
const dire = (x, ...args) => (typeof x === 'function' ? x(...args) : x);

/** Quand « fois » dépend de l'objet, ce qu'en dit la fiche de la monnaie. */
const FOIS_VARIABLE = { qualite: "Jusqu'à la Qualité maximale", catalyseur: "Jusqu'à la Qualité maximale", artificier: "1 ou 2 fois, selon l'objet" };

/** Pour la fiche d'une monnaie : { sur, fois, pourquoi, refus: [texte], conseils: [texte] } ; null : pas de règle (clés, Fragments…). */
export function usageDe(a) {
  if (a.genre === 'presage') {
    return {
      sur: "Votre inventaire : clic droit pour l'activer, puis utilisez l'orbe dont il parle.", fois: "Un Présage par orbe", pourquoi: "Il est consommé quand il se déclenche.",
      refus: [], conseils: ["Vérifiez qu'il est bien actif avant de dépenser l'orbe.", "Désactivez-le si vous allez utiliser le même orbe sur un autre objet : il se déclencherait sur le prochain."],
    };
  }
  const r = regleDe(a);
  return r && { sur: dire(r.sur, a), fois: typeof r.fois === 'string' ? r.fois : FOIS_VARIABLE[r.cle], pourquoi: dire(r.pourquoi, a), refus: r.refus(a), conseils: dire(r.conseils, a) };
}

/** Tout ce qu'il faut savoir d'un objet pour lui appliquer les règles. */
function contexte(data, base, u) {
  const o = data.objets;
  const rare = !!base.raretes?.includes('rare');
  const lim = limitesAffixes(o, { baseId: base.id, rarity: 'RARE', implicites: (base.implicites || []).map((id) => ({ id })) });
  const groupes = new Set(affixesPossibles(base, o.modsListe).map((m) => m.groupe));
  return {
    data, o, base, unique: u, sorte: sorteDe(o, base), rare, lim, max: lim.prefixes + lim.suffixes,
    chasses: chassesDe(o, base, u), qualite: qualiteDe(o, base, u),
    resistances: RESISTANCES.some((g) => groupes.has(g)),
    uniques: !!base.raretes?.includes('unique') && o.uniquesListe.some((x) => x.base === base.id),
    varie: !u || [...(u.implicites || []), ...(u.mods || [])].some((l) => (l.stats || []).some(([, a, b]) => a !== b)),
    corrompuDOffice: !!u?.mods?.some((l) => l.texte?.en?.includes('Corrupted')),
    modifiableCorrompu: !!u && effetFixe(o, base, u, 'local_item_allow_modification_while_corrupted') > 0,
  };
}

/** Les états que cet objet peut avoir, dans l'ordre : [{ id, nom }]. */
function etatsDe(c) {
  const ids = c.unique ? (c.corrompuDOffice ? ['corrompu'] : ['unique', 'corrompu']) : [c.base.raretes.includes('normal') && 'normal', c.base.raretes.includes('magic') && 'magique', c.rare && 'rare', 'corrompu'].filter(Boolean);
  return ids.map((id) => ({ id, nom: ETATS_OBJET[id] }));
}

const GROUPES = [['affixes', 'Ses affixes'], ['base', 'Sa Qualité et ses Châsses'], ['valeurs', 'Ses valeurs'], ['risque', 'Sans retour possible']];
/** Ce qu'on peut utiliser sur l'objet dans cet état : [{ id, titre, lignes: [{ cle, outils: [ids], effet, fois, versDelire }] }]. */
function utilisables(c, etat) {
  const tous = [...c.o.artisanatListe, ...(c.data.monde?.monnaiesListe || [])];
  const lignes = REGLES.filter((r) => r.etats.includes(etat) || (etat === 'corrompu' && c.modifiableCorrompu && r.etats.includes('unique') && r.cle !== 'vaal')).flatMap((r) => {
    const outils = r.ids || r.genre ? tous.filter((a) => regleDe(a) === r && (!r.va || r.va(c, a))) : [];
    if (!outils.length && (r.ids || r.genre || !r.va(c))) return [];
    return [{ cle: r.cle, groupe: r.groupe, outils: outils.map((a) => a.id), effet: dire(r.effet, c), fois: dire(r.fois, c), ...(r.titre ? { titre: r.titre } : {}), ...(r.versDelire ? { versDelire: true } : {}) }];
  });
  return GROUPES.map(([id, titre]) => ({ id, titre, lignes: lignes.filter((l) => l.groupe === id) })).filter((g) => g.lignes.length);
}

// ---------------------------------------------------------------------------------------------- Dans quel ordre

const COMME = { Helmet: "d'un casque", Gloves: 'de gants', Boots: 'de bottes', 'Body Armour': "d'une Armure de torse", Targe: "d'un bouclier" };

/** Les étapes d'un bel objet, de la base à la corruption : [{ titre, texte, outils: [ids] }]. */
function ordreDe(c) {
  if (c.unique) return ordreUnique(c);
  const { sorte, qualite: q, chasses } = c;
  const petit = sorte === 'flacon' || sorte === 'charme';
  const joyau = sorte === 'joyau';
  const normal = c.base.raretes.includes('normal');
  const { max } = niveauxDe(c.o, c.base);
  const out = [];
  const etape = (titre, texte, ...outils) => out.push({ titre, texte, outils: outils.filter(Boolean) });

  etape('Choisir le bon exemplaire', [
    normal ? (petit ? "Partez d'un exemplaire Normal." : "Partez d'un objet Normal, pas d'un objet Rare déjà raté.") : "Partez d'un joyau Magique : il n'existe pas en Normal.",
    max > 1 && `En fin de jeu, visez un niveau d'objet de ${max} : tous les Paliers peuvent alors tomber.`,
    'Gardez-en plusieurs identiques, le hasard décidera de la suite.',
  ].filter(Boolean).join(' '));
  if (q.outil || chasses.orbes) {
    etape(q.outil && chasses.orbes ? 'Qualité et Châsses' : 'Qualité', [
      q.outil && `Montez la Qualité à ${q.max}% tout de suite : sur un objet Normal, chaque utilisation en donne plus (relevé par des joueurs).`,
      chasses.orbes && `Ajoutez ${chasses.orbes > 1 ? `ses ${chasses.orbes} Châsses` : 'sa Châsse'}, si elle${chasses.orbes > 1 ? 's' : ''} manque${chasses.orbes > 1 ? 'nt' : ''}.`,
      "Rien ne presse : cela se fait aussi plus tard, tant que l'objet n'est pas Corrompu.",
    ].filter(Boolean).join(' '), q.outil, chasses.orbes && 'CurrencyAddEquipmentSocket');
  }
  etape(normal ? 'Magique : deux bons affixes' : 'Deux bons affixes', `${normal ? "L'Orbe de transmutation en donne un, l'Orbe d'augmentation ajoute l'autre." : "Un joyau Magique en a deux au plus : l'Orbe d'augmentation ajoute celui qui manque."} ${petit ? `${sorte === 'flacon' ? 'Un Flacon' : 'Un Charme'} s'arrête là : il ne devient jamais Rare.` : "Rien de bon ? Changez d'exemplaire : c'est ici que recommencer coûte le moins cher."}`, normal && 'CurrencyUpgradeToMagic', 'CurrencyAddModToMagic');
  if (petit) {
    etape('Corriger', "Un seul des deux affixes est mauvais ? L'Orbe d'annulation en retire un au hasard, puis l'Orbe d'augmentation le remplace. C'est une chance sur deux.", 'CurrencyRemoveMod', 'CurrencyAddModToMagic');
  } else {
    etape('Rare, sans perdre les deux premiers', joyau ? "L'Orbe royal conserve les deux affixes et en ajoute un au hasard. Un joyau Rare en a quatre au plus." : "Avec une Essence, le nouvel affixe est garanti. Sinon, l'Orbe royal en ajoute un au hasard.", 'CurrencyUpgradeMagicToRare');
    etape('Remplir les places', `Un Orbe exalté ajoute un affixe : ${c.lim.prefixes} préfixes et ${c.lim.suffixes} suffixes au plus. Un Présage d'Exaltation choisit le côté.${joyau ? '' : ' Gardez une place libre pour le Modificateur Profané.'}`, 'CurrencyAddModToRare', 'OmenOnExaltAddPrefixes', 'OmenOnExaltAddSuffixes');
    etape('Verrouiller le meilleur', "Avec 4 modificateurs, l'Orbe fissurant en verrouille un au hasard. Si c'est le bon, vous pouvez changer les autres sans risque pour lui.", 'CurrencyFractureRare');
    etape("Un affixe garanti à la place d'un raté", joyau ? "Une Émotion liquide remplace un affixe au hasard par un autre, garanti. Une seule fois par joyau." : "Une Essence parfaite ou un Alliage remplace un affixe au hasard par un autre, garanti. Seulement si l'objet n'a pas déjà un Modificateur d'artisanat.", !joyau && 'OmenOnPerfectEssencePrefix', !joyau && 'OmenOnPerfectEssenceSuffix');
    etape('Le Modificateur Profané', "Un os en ajoute un. Au Puits des Âmes, vous choisissez parmi ceux proposés. Une seule fois par objet.", c.o.artisanatListe.filter((a) => a.genre === 'os' && !a.objetMax && !a.modMin && a.id !== 'AbyssalBenchTicketBreach' && a.classes?.includes(c.base.classe))[0]?.id);
  }
  etape('De meilleures valeurs', "Quand tous les affixes sont bons, l'Orbe divin relance leurs valeurs. Pas avant : il ne change pas les Paliers.", 'CurrencyModValues');
  if (q.catalyseurs.length) etape('Le Catalyseur', `Choisissez celui qui touche le plus de vos affixes, ou le plus important. Jusqu'à ${q.max}%.`);
  if (sorte === 'amulette') out.push({ titre: 'Instiller un Talent éminent', texte: "Au Saule flétri, avec trois Émotions liquides. C'est un Talent de l'arbre sans dépenser de point : à faire même sur une amulette moyenne.", outils: [], versDelire: true });
  if (chasses.nombre) etape('Les Augmentations', "Enchâssez Runes, Noyaux d'âme ou Idoles une fois l'objet choisi : ils ne se récupèrent pas, ils se remplacent.");
  etape('Tout à la fin, si vous osez', petit ? "L'Orbe vaal change l'objet au hasard, puis plus rien ne le modifie." : "L'Orbe vaal ou la Sanctification, pas les deux : ensuite, plus rien ne modifie l'objet. La Sanctification multiplie ses valeurs, entre 78% et 122%, donc parfois à la baisse. À éviter sur un objet que vous ne pouvez pas remplacer.", 'CurrencyCorrupt', !petit && 'OmenOnDivineSanctify');
  return out;
}

function ordreUnique(c) {
  const { qualite: q, chasses, sorte } = c;
  const out = [];
  const etape = (titre, texte, ...outils) => out.push({ titre, texte, outils: outils.filter(Boolean) });
  if (c.corrompuDOffice) {
    etape('Rien à préparer', "Cet Unique tombe déjà Corrompu : ni Qualité, ni Châsse, ni nouvelles valeurs. Comparez donc plusieurs exemplaires avant d'en acheter un.");
    return out;
  }
  if (c.varie) etape('Comparer les valeurs', "Deux exemplaires du même Unique n'ont pas les mêmes valeurs. Regardez-en plusieurs au marché avant de dépenser des Orbes divins.");
  if (q.outil) etape('Qualité', `Montez-la à ${q.max}%.`, q.outil);
  if (chasses.orbes) etape(chasses.orbes > 1 ? `Ses ${chasses.orbes} Châsses` : 'Sa Châsse', `Un Unique accepte ${chasses.orbes > 1 ? `${chasses.orbes} Orbes d'artificier` : "un Orbe d'artificier"}, comme sa base.`, 'CurrencyAddEquipmentSocket');
  if (c.varie) etape('De meilleures valeurs', "L'Orbe divin relance toutes les valeurs d'un coup : les bonnes peuvent baisser.", 'CurrencyModValues');
  if (q.catalyseurs.length) etape('Le Catalyseur', `Choisissez celui qui touche ses modificateurs les plus importants. Jusqu'à ${q.max}%. S'il n'en touche aucun, il ne sert à rien.`);
  if (sorte === 'amulette') out.push({ titre: 'Instiller un Talent éminent', texte: "Au Saule flétri, avec trois Émotions liquides : un Talent de l'arbre sans dépenser de point.", outils: [], versDelire: true });
  if (chasses.nombre) etape('Les Augmentations', "Quelques-unes ne vont pas dans un Unique. Celles que vous enchâssez ne se récupèrent pas, elles se remplacent.");
  etape('Tout à la fin, si vous osez', `L'Orbe vaal peut multiplier ses valeurs, entre 0,78 et 1,22, ajouter un enchantement${chasses.orbes ? ' ou une Châsse' : ''}, ou ne rien changer (relevé par des joueurs). ${c.modifiableCorrompu ? 'Cet Unique, lui, reste modifiable ensuite.' : 'Ensuite, plus rien ne le modifie.'}`, 'CurrencyCorrupt');
  return out;
}

// ---------------------------------------------------------------------------------------------- Refus et pièges

/** Les messages de refus du client français, et leur version dans le client anglais (ClientStrings, ItemError…). */
export const MESSAGES_REFUS = {
  "L'objet est déjà à son maximum de châsses.": 'Item already has the maximum number of Sockets.',
  'Cet objet ne peut pas avoir de Châsses.': 'This item cannot have Sockets.',
  'La cible est corrompue.': 'Target is corrupted.',
  'Cet objet est déjà de Qualité maximale.': 'Item is already at the maximum Quality.',
  "Cet objet n'a pas 20% de Qualité ou plus.": 'Item is not 20% or higher Quality.',
  "La cible n'est pas Rare.": 'Target is not Rare.',
  'Cet objet ne peut pas devenir un Objet rare.': 'Item cannot become Rare.',
  "Le niveau d'objet est trop bas": 'Item level is too low',
  "Le niveau d'objet est trop élevé": 'Item Level is too high',
  "Cet objet dispose déjà d'un mod d'artisanat.": 'This item already has a crafted Mod.',
  "Cet objet dispose déjà d'un Modificateur profané.": 'This item already has a Desecrated Modifier.',
  "L'objet a des mods fissurés.": 'Item has Fractured Mods',
  'Vous ne pouvez pas effectuer cette action sur un objet unique.': 'This can not be performed on a unique item.',
  'Cet objet est reflété.': 'Item is mirrored.',
  "L'objet est Sanctifié": 'Item is Sanctified',
  "Déséquipez-vous d'abord de l'objet.": 'Item is currently equipped.',
};
const messageDe = (message, lang) => (lang === 'en' ? message.split(' / ').map((m) => MESSAGES_REFUS[m]).join(' / ') : message);

/** Pourquoi le jeu refuse, avec ses mots : [{ message, texte }]. */
function refusDe(c, lang) {
  const { chasses, qualite: q, unique, rare } = c;
  const petit = ['flacon', 'charme'].includes(c.sorte);
  return [
    chasses.orbes && ["L'objet est déjà à son maximum de châsses.", `L'Orbe d'artificier s'arrête à ${pluriel(chasses.orbes, 'Châsse', 'Châsses')} sur cet objet. Celle${chasses.orbes > 1 ? 's' : ''} qu'il avait en tombant compte${chasses.orbes > 1 ? 'nt' : ''} aussi. Monter la Qualité n'en ajoute pas.`],
    !chasses.orbes && ['Cet objet ne peut pas avoir de Châsses.', chasses.fixe ? `Il a ${pluriel(chasses.nombre, 'Châsse', 'Châsses')} d'office : on n'en ajoute pas.` : chasses.orne ? "Ses Châsses reçoivent des joyaux : un objet Orné de joyaux n'a jamais de Châsse d'Augmentation." : "L'Orbe d'artificier ne va que sur les armes et les Pièces d'armure."],
    !c.modifiableCorrompu && ['La cible est corrompue.', "Il est Corrompu : c'est écrit en rouge sur l'objet. Plus aucun orbe ordinaire ne marche, et rien n'enlève la corruption."],
    q.max > 0 && ['Cet objet est déjà de Qualité maximale.', `Le maximum est de ${q.max}% ici.${q.infuseur ? ' Pour aller plus loin, il faut un Infuseur vaal.' : ''}`],
    q.infuseur && ["Cet objet n'a pas 20% de Qualité ou plus.", 'Un Infuseur vaal ne marche que sur un objet déjà à sa Qualité maximale.'],
    !unique && ["La cible n'est pas Rare.", petit ? "L'Orbe exalté et l'Orbe du chaos demandent un objet Rare : ils ne vont donc jamais sur cet objet." : "Chaque orbe a sa Rareté : transmutation sur Normal, augmentation et royal sur Magique, exalté et chaos sur Rare."],
    petit && ['Cet objet ne peut pas devenir un Objet rare.', "L'Orbe royal et l'Orbe d'alchimie ne vont pas sur les Flacons ni sur les Charmes."],
    !unique && ["Le niveau d'objet est trop bas", 'Un orbe majeur ou parfait demande un objet d\'un certain niveau : regardez « Niveau de l\'objet ».'],
    !unique && rare && ["Le niveau d'objet est trop élevé", "Un os rongé s'arrête aux objets de niveau 64 : prenez un os préservé ou antique."],
    !unique && rare && ["Cet objet dispose déjà d'un mod d'artisanat.", ARTISANAT],
    !unique && rare && ["Cet objet dispose déjà d'un Modificateur profané.", 'Un seul par objet. Pour en changer, retirez-le : Orbe d\'annulation avec le Présage de Lumière.'],
    !unique && rare && ["L'objet a des mods fissurés.", 'Un objet ne se Fissure qu\'une fois. Il n\'accepte plus non plus de Forgemarque.'],
    unique && ['Vous ne pouvez pas effectuer cette action sur un objet unique.', "Les affixes d'un Unique sont fixes : on ne peut ni en ajouter, ni en retirer."],
    ["Cet objet est reflété. / L'objet est Sanctifié", 'Une copie du Miroir de Kalandra et un objet Sanctifié ne se modifient plus.'],
    ["Déséquipez-vous d'abord de l'objet.", "Posez l'objet dans votre inventaire, puis recommencez."],
  ].filter(Boolean).map(([message, texte]) => ({ message: messageDe(message, lang), texte }));
}

/** Ce que beaucoup de joueurs ne savent pas : [{ titre, texte, joueurs }]. */
function astucesDe(c) {
  const { chasses, qualite: q, unique, rare, sorte } = c;
  return [
    chasses.orbes && ['Une Châsse de plus que la limite', 'Un objet exceptionnel, qui tombe en Normal en fin de jeu, peut avoir une Châsse de plus ou plus de 20% de Qualité. L\'Orbe vaal peut aussi en ajouter une, au hasard.'],
    chasses.nombre && ['Une Augmentation ne se retire pas', "Vous pouvez la remplacer, l'ancienne est alors perdue. Seul un Orbe d'extraction les rend, et il détruit l'objet."],
    chasses.nombre && ['Un objet Corrompu garde ses Châsses', 'La plupart des Augmentations vont encore dedans. Celles qui sont refusées le disent sur leur fiche.'],
    sorte === 'joyau' && !unique && ["Inutile de payer un orbe majeur ou parfait", "Ils écartent les Paliers de bas niveau, or les affixes des joyaux n'ont qu'un Palier. L'orbe de base donne la même chose."],
    !unique && sorte !== 'joyau' && ['Majeur et parfait ne veulent pas dire « le meilleur »', "Ces orbes évitent seulement les Paliers les plus bas. Le reste est toujours au hasard."],
    !unique && sorte !== 'joyau' && ["Le niveau de l'objet ne change jamais", "Il dépend de la zone où l'objet est tombé, et aucun orbe ne le monte. Un objet trouvé tôt ne recevra jamais les meilleurs Paliers."],
    !unique && ['Il faut parfois repartir de zéro', "Aucun orbe ne rend un objet Normal. Un objet Magique ou Rare raté se vend, se recycle ou se corrige, mais ne se remet pas à neuf."],
    ['Recyclez au lieu de vendre', "À l'Établi de recyclage, l'équipement qui a de la Qualité rend de quoi en monter une autre, et celui qui a des Châsses rend des Éclats d'artificier."],
    q.catalyseurs.length && ['Un Catalyseur efface le précédent', "Changer de type fait perdre la Qualité déjà posée."],
    sorte === 'flacon' && ['Un Flacon reste utile longtemps', "Changez-le quand sa version supérieure est disponible : sa base compte plus que ses affixes."],
    c.u?.mods?.some((l) => l.texte?.en?.some((t) => /Desecrat.*unstable/i.test(t))) && ['Il peut être Profané plusieurs fois', 'Avec une Boîte crânienne préservée. Chaque Profanation augmente ses chances d\'être détruit.'],
    c.modifiableCorrompu && ['Il reste modifiable une fois Corrompu', "C'est écrit sur cet Unique : la règle habituelle ne vaut pas pour lui."],
    sorte === 'charme' && ['Sa Qualité ne se monte pas', "La Bulle de souffleur de verre ne va que sur les Flacons."],
    !unique && rare && ['En campagne, dépensez peu', "Vous changerez d'équipement souvent. Transmutation, augmentation, puis royal ou Essence suffisent ; gardez les Orbes exaltés, divins et vaal."],
  ].filter(Boolean).map(([titre, texte]) => ({ titre, texte }));
}

// ---------------------------------------------------------------------------------------------- L'ensemble

const SANS_REGLE = { IncursionArm: "Cet objet n'a pas de Rareté, de Qualité ni de Châsse : les orbes ne le concernent pas.", AssassinCoin: "Cette pièce est toujours Magique. Elle n'a ni Qualité ni Châsse, et ne devient jamais Rare." };
SANS_REGLE.IncursionLeg = SANS_REGLE.IncursionArm;

/**
 * Tout pour la rubrique « Améliorer cet objet ».
 * @param unique identifiant de l'Unique (sans lui : la base, à fabriquer)
 * @returns { sorte, note } quand il n'y a rien à faire dessus, sinon { sorte, chasses, comme, qualite, niveaux, orbes, viser, etats,
 *   utilisables: { [etat]: groupes }, ordre, refus, astuces }
 */
export function ameliorer(data, base, { unique = null, lang = 'fr' } = {}) {
  const o = data.objets;
  const u = unique ? o.uniques.get(unique) : null;
  if (!sorteDe(o, base)) return { sorte: null, note: SANS_REGLE[base.classe] || "Le jeu ne dit pas comment modifier cet objet." };
  const c = contexte(data, base, u);
  c.u = u;
  const etats = etatsDe(c);
  return {
    sorte: c.sorte,
    classe: nomClasse(o, base.classe, lang),
    chasses: c.chasses,
    comme: COMME[c.chasses.comme] || null,
    qualite: c.qualite,
    niveaux: u ? null : niveauxDe(o, base, lang),
    orbes: u || c.sorte === 'joyau' ? [] : orbesMinimum(o, c),
    viser: u ? [] : aViser(o, base, lang),
    etats,
    utilisables: Object.fromEntries(etats.map((e) => [e.id, utilisables(c, e.id)])),
    ordre: ordreDe(c),
    refus: refusDe(c, lang),
    astuces: astucesDe(c),
  };
}

/** Niveau d'objet que demandent les orbes majeurs et parfaits : [{ nom, majeur, parfait }]. */
function orbesMinimum(o, c) {
  const de = (id) => [2, 3].map((k) => o.artisanat.get(`${id}${k}`)?.modMin);
  return [
    ['Transmutation et augmentation', ...de('CurrencyUpgradeToMagic')],
    c.rare && ['Royal, exalté et chaos', ...de('CurrencyAddModToRare')],
  ].filter(Boolean).map(([nom, majeur, parfait]) => ({ nom, majeur, parfait }));
}

/** La même chose en texte, pour une IA. */
export function ameliorerTexte(data, base, { unique = null } = {}) {
  const r = ameliorer(data, base, { unique });
  if (r.note) return { note: r.note };
  return {
    orbesDArtificier: r.chasses.orbes,
    ...(r.chasses.nombre !== r.chasses.orbes ? { chasses: r.chasses.nombre } : {}),
    qualiteMax: r.qualite.max,
    ...(r.niveaux ? { niveauObjetPourTousLesPaliers: r.niveaux.max } : {}),
    ordre: r.ordre.map((e) => `${e.titre} : ${e.texte}`),
    refus: r.refus.map((x) => `« ${x.message} » ${x.texte}`),
    bonASavoir: r.astuces.map((x) => `${x.titre} : ${x.texte}`),
  };
}

// ---------------------------------------------------------------------------------------------- Gemmes et Augmentations

const LIBELLES = { niveau: 'Son niveau', qualite: 'Sa Qualité', chasses: 'Ses Châsses de Gemme de soutien', corruption: "L'Orbe vaal", refus: 'Ce qui est refusé' };

/** Comment améliorer une gemme : [{ id, titre, texte, outils: [ids] }]. */
export function ameliorerGemme(data, gem) {
  const point = (id, texte, ...outils) => ({ id, titre: LIBELLES[id], texte, outils: outils.filter((x) => data.objets.artisanat.has(x) || data.monde?.monnaies.has(x)) });
  if (gem.kind === 'support' || gem.kind === 'lineage') {
    return [{ id: 'soutien', titre: 'Elle ne se modifie pas', texte: `Une Gemme de soutien n'a ni niveau, ni Qualité, ni Châsse à monter : le jeu refuse tous les orbes.${gem.tier && gem.kind === 'support' ? ' Pour un effet plus fort, gravez sa version de Palier supérieur, quand elle existe.' : ''} Vous pouvez la retirer d'une Aptitude et la placer dans une autre sans la perdre.`, outils: [] }];
  }
  if (gem.obtention === 'indisponible') return [];
  if (gem.obtention === 'ascendance') return [point('niveau', 'Elle vient d\'une ascendance : son niveau et ses Châsses montent avec le niveau de votre personnage. Les Orbes de joaillier sont refusés.')];
  if (gem.obtention === 'objet') {
    return [point('niveau', "Elle vient d'un objet : pour une Aptitude de plus haut niveau, il faut un nouvel objet, ou un Flux parfait qui la monte au niveau 20. Ses Châsses dépendent du niveau de l'objet : les Orbes de joaillier sont refusés.", 'CurrencyUpgradeInherentTo20')];
  }
  const kalguurienne = gem.obtention === 'kalguurienne';
  return [
    kalguurienne
      ? point('niveau', "Une gemme kalguurienne ne se grave pas : un Flux thaumaturgique la monte au niveau indiqué sur lui.", 'CurrencySetKalguuranSkillGem')
      : point('niveau', "Utilisez dessus une gemme brute de plus haut niveau : la gemme passe directement à ce niveau, en gardant ses Châsses et sa Qualité. Inutile de monter un niveau à la fois. Vérifiez avant que votre personnage a les attributs demandés.", gem.tagIds?.includes('persistent') ? 'ReservationGemUncut' : 'SkillGemUncut'),
    point('qualite', "Le Prisme de lapidaire la monte jusqu'à 20%. Ce qu'elle donne est écrit plus haut, sur la gemme : regardez avant de dépenser.", 'CurrencyGemQuality'),
    point('chasses', "Une gemme commence avec 2 Châsses. Chaque Orbe de joaillier la fait passer à 3, 4 ou 5 Châsses. Le parfait marche directement sur une gemme à 2 Châsses, les deux autres ne sont pas des étapes obligées.", 'CurrencyAddSkillGemSocket3', 'CurrencyAddSkillGemSocket4', 'CurrencyAddSkillGemSocket5'),
    point('corruption', "Il peut monter ou baisser d'un niveau, ajouter ou retirer une Châsse, changer la Qualité, ou ne rien faire (relevé par des joueurs). Corrompez une deuxième gemme identique, jamais la seule que vous avez, et seulement quand sa Qualité et ses Châsses sont faites.", 'CurrencyCorrupt'),
  ];
}

/** Ce qu'il faut savoir avant d'enchâsser une Augmentation : [{ titre, texte }]. */
export function ameliorerAugmentation(o, a) {
  return [
    { titre: 'Une fois enchâssée', texte: a.liee ? "Elle est Liée à sa Châsse : on ne peut ni la retirer, ni la remplacer, ni l'extraire. Cette Châsse lui appartient pour toujours." : "Elle ne se retire pas, mais une autre peut prendre sa place : elle est alors perdue. L'Orbe d'extraction la rend, en détruisant l'objet." },
    a.superieure && o.augmentations.has(a.superieure) && { titre: 'Une version plus forte existe', texte: "Trois exemplaires identiques donnent la suivante, à l'Établi de reforgeage. Regardez son niveau requis avant : il compte aussi pour l'objet." },
    a.limite?.nom && { titre: 'Une seule à la fois', texte: `C'est une « ${a.limite.nom.fr} » : vous ne pouvez en avoir qu'une seule enchâssée de cette sorte, même si elles sont différentes.` },
    a.niveau > 1 && { titre: `Niveau ${a.niveau} demandé`, texte: "Une fois enchâssée, elle peut relever le niveau requis de l'objet." },
    { titre: 'Dans un objet Corrompu', texte: a.interdite?.corrompu ? 'Refusée : enchâssez-la avant de Corrompre.' : 'Acceptée, si une Châsse le permet.' },
    { titre: 'Dans un Unique', texte: a.interdite?.unique ? 'Refusée.' : "Acceptée, si l'Unique a une Châsse. La plupart acceptent un Orbe d'artificier, comme leur base." },
    a.type === 'SoulCore' && { titre: 'La modifier avant', texte: "Le Déstabilisateur de Noyau change un Noyau d'âme au hasard, et peut le détruire. À faire avant de l'enchâsser." },
  ].filter(Boolean);
}
