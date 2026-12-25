// data/artisanat.json : les objets qui servent à fabriquer un objet (orbes, Essences, Alliages, os, Présages,
// Catalyseurs, Émotions liquides…), leurs textes officiels et ce que le jeu garantit avec eux. Sert à la recette de
// l'éditeur d'objets (src/core/artisanat.mjs) et à l'onglet Artisanat de la Bibliothèque.
//
//   CurrencyItems ─ BaseItemTypes (noms, image, niveau) : textes et mode d'emploi
//     ├ CurrencyExchange      ceux qui existent dans la ligue en cours (les Présages retirés n'y sont plus actifs)
//     ├ TieredCurrency        niveau de modificateur minimal des versions majeures et parfaites
//     ├ Essences ─ EssenceMods ─ EssenceTargetItemCategories : modificateur garanti par classe d'objet
//     ├ AbyssBenchTicketTypes os de Profanation : classes, niveau d'objet maximal, niveau de modificateur minimal
//     ├ LiquidEmotionOutcomes modificateur garanti par joyau
//     └ BlightCraftingItems ─ BlightCraftingRecipes : les trois Émotions liquides qui instillent chaque Talent éminent
//
// Le jeu ne donne pas les chances de chaque affixe (poids 0 ou 1) : il n'y a donc aucune probabilité ici.
import { table } from './jeu/index.mjs';
import { maison } from './maison.mjs';
import { compact, iconUrl, marquesDe, CLASSES_EQUIPABLES } from './items.mjs';
import { retirerBalises, retirerMarquage } from '../../src/core/stat-format.mjs';

/** Les orbes, dans l'ordre où on s'en sert (chacun avec ses versions majeure et parfaite). */
const ORBES = ['UpgradeToMagic', 'AddModToMagic', 'UpgradeMagicToRare', 'UpgradeToRare', 'AddModToRare', 'RerollRare', 'RemoveMod', 'ModValues', 'FractureRare', 'UpgradeRandomly', 'Corrupt', 'HinekorasLock', 'Duplicate'];
/** Genre d'un objet d'artisanat d'après son identifiant, dans l'ordre de la Bibliothèque (null : pas d'artisanat d'équipement). */
const GENRES = [
  ['orbe', new RegExp(`^Currency(${ORBES.join('|')})\\d?$`)],
  ['qualite', /^Currency(Armour|Weapon|Magic|Flask)Quality$|^CurrencyAddEquipmentSocket$/],
  ['gemme', /^Currency(AddSkillGemSocket\d|GemQuality)$/],
  ['essence', /^Currency\w*Essence/],
  ['alliage', /^CurrencyVerisiumAlloy\d+$/],
  ['os', /^AbyssalBenchTicket(?!Waystone)/],
  ['presage', /^OmenOn(ExaltAdd|ExaltConsume|Chaos(LowestLevelMod|Prefix|Suffix)$|Annul|Chance|PerfectEssence|Divine|Abyss)/],
  ['catalyseur', /^CurrencyJewel(lery)?Quality/],
  ['emotion', /DistilledEmotion/],
  ['flux', /^CurrencyArcaneFlux/],
  ['vaal', /^CurrencyIncursion(DoubleCorrupt|MutateUnique|MutateCorruptionEnchant\w+|WeaponOrArmourQualityHigh|MartialWeaponQuality|CasterWeaponQuality|JewelleryQuality|ExtractAllSocketablesCurrency)$/],
];
/** Objets du jeu que la bourse ne vend pas : on ne peut pas y lire s'ils sont actifs. */
const HORS_BOURSE = new Set(['alliage', 'flux']);
/** Étiquette de modificateur améliorée par un Catalyseur (fin de son identifiant). */
const ETIQUETTES = { Life: ['life'], Mana: ['mana'], Defences: ['armour', 'evasion', 'energy_shield'], Attribute: ['attribute'], Fire: ['fire'], Cold: ['cold'], Lightning: ['lightning'], Physical: ['physical'], Attack: ['attack'], Caster: ['caster'], Chaos: ['chaos'], Speed: ['speed'], Minion: ['minion'] };
const JOYAUX = { Ruby: 'Str', Emerald: 'Dex', Sapphire: 'Int', Diamond: 'Diamond' };

const court = (id) => id.split('/').pop();
/** Texte du jeu sans ses liens, en gardant ses retours à la ligne (« d[Augment|Augmentation] » : apostrophe oubliée). */
const texteDe = (s) => String(s ?? '').replace(/\r/g, '').replace(/\bd\[/g, "d'[").split('\n').map((l) => retirerBalises(retirerMarquage(l)).replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

/** Les recettes d'instillation : { emotions: [identifiants], courts: [« Ire »…], recettes: { numéro du passif : [rang, rang, rang] } } (l'ordre compte). */
function instillation() {
  const t = (nom) => table(nom, 'English');
  const bases = t('BaseItemTypes'), passifs = t('PassiveSkills'), resultats = t('BlightCraftingResults');
  const recettes = {};
  for (const r of t('BlightCraftingRecipes')) {
    const p = resultats[r.BlightCraftingResult]?.PassiveSkill;
    if (p != null) recettes[passifs[p].PassiveSkillGraphId] = r.BlightCraftingItems;
  }
  const emotions = t('BlightCraftingItems'), emotionsFr = table('BlightCraftingItems', 'French');
  return { emotions: emotions.map((x) => court(bases[x.BaseItemType].Id)), courts: emotions.map((x, i) => ({ fr: emotionsFr[i].NameShort, en: x.NameShort })), recettes };
}

export function buildArtisanat() {
  const t = (nom) => table(nom, 'English');
  const tf = (nom) => table(nom, 'French') || [];
  const bases = t('BaseItemTypes'), basesFr = tf('BaseItemTypes');
  const objets = t('CurrencyItems'), objetsFr = tf('CurrencyItems');
  const visuels = t('ItemVisualIdentity'), mods = t('Mods');
  const classes = t('ItemClasses').map((c) => c.Id);
  const actifs = new Set(t('CurrencyExchange').filter((e) => e.EnabledInChallengeLeague).map((e) => e.Item));
  const rayons = t('CurrencyExchangeCategories').map((c) => c.Id);
  const rayon = new Map(t('CurrencyExchange').map((e) => [e.Item, rayons[e.SubCategory]]));
  const minimum = new Map(t('TieredCurrency').map((x) => [x.BaseItemType, x.MinimumModLevel]));
  const os = new Map(t('AbyssBenchTicketTypes').map((x) => [x.BaseItemType, x]));
  const essences = new Map(t('Essences').map((x) => [x.BaseItemType, x]));
  const cibles = t('EssenceTargetItemCategories'), ciblesFr = tf('EssenceTargetItemCategories');
  const emotions = new Map(t('LiquidEmotionOutcomes').map((x) => [x.BaseItemType, x]));
  const equipables = (l) => l.map((i) => classes[i]).filter((c) => CLASSES_EQUIPABLES.includes(c));

  const libelle = (en, fr) => {
    const e = texteDe(en);
    const { texte, ...marques } = maison().choisir('objets', e, texteDe(fr));
    return { fr: texte, en: e, ...marques };
  };
  /** Ce qu'une Essence ou un Alliage garantit : [{ sur (libellé du jeu), classes, mods }] (plusieurs mods : l'un d'eux au hasard). */
  const garanties = (e) =>
    t('EssenceMods').filter((x) => x.Essence === e._i).map((x) => ({
      sur: { fr: texteDe(ciblesFr[x.TargetItemCategory]?.Text || cibles[x.TargetItemCategory].Text), en: texteDe(cibles[x.TargetItemCategory].Text) },
      classes: equipables(cibles[x.TargetItemCategory].ItemClasses),
      mods: (x.OutcomeMods.length ? x.OutcomeMods : [x.Mod]).filter((m) => m != null).map((m) => mods[m].Id),
    })).filter((g) => g.classes.length && g.mods.length);
  /** Ce qu'une Émotion liquide garantit : [{ base, mods }] (base : fin de l'identifiant du joyau). */
  const joyaux = (e) =>
    Object.entries(JOYAUX).map(([pierre, fin]) => ({
      base: `Metadata/Items/Jewels/Jewel${e.RadiusJewel ? 'Radius' : ''}${fin}`,
      mods: [e[`${pierre}Prefix`], e[`${pierre}Suffix`]].filter((m) => m != null).map((m) => mods[m].Id),
    })).filter((g) => g.mods.length);

  const sortie = [];
  objets.forEach((c, i) => {
    const b = bases[c.BaseItemType];
    const id = b && court(b.Id);
    let genre = id && GENRES.find(([, re]) => re.test(id))?.[0];
    if (!genre || (!HORS_BOURSE.has(genre) && !actifs.has(c.BaseItemType))) return;
    const essence = essences.get(c.BaseItemType);
    if (genre === 'essence') genre = { EssencesPerfect: 'essenceParfaite', EssencesCorrupted: 'essenceCorrompue' }[rayon.get(c.BaseItemType)] || genre;
    const ticket = os.get(c.BaseItemType);
    const emotion = emotions.get(c.BaseItemType);
    const nom = libelle(b.Name, basesFr[c.BaseItemType]?.Name);
    const texte = libelle(c.Description, objetsFr[i]?.Description);
    if (!texte.en) return; // « Essence sangliée » : le jeu ne la décrit pas encore
    sortie.push(compact({
      id,
      genre,
      nom: { fr: nom.fr, en: nom.en },
      texte: { fr: texte.fr, en: texte.en },
      ...marquesDe({ nom, texte }),
      icone: iconUrl(visuels[b.ItemVisualIdentity]?.DDSFile),
      niveau: b.DropLevel > 1 ? b.DropLevel : null,
      // niveau minimal du modificateur ajouté
      modMin: minimum.get(c.BaseItemType) || ticket?.MinimumModLevel || null,
      objetMax: ticket?.MaximumItemLevel || null,
      classes: ticket ? equipables(ticket.UsableOnItemClasses) : null,
      garantit: essence ? garanties(essence) : emotion ? joyaux(emotion) : null,
      etiquettes: genre === 'catalyseur' ? ETIQUETTES[id.match(/Quality([A-Z][a-z]+)/)?.[1]] : null,
    }));
  });
  const rang = (x) => 100 * GENRES.findIndex(([g]) => g === x.genre.replace(/Parfaite|Corrompue/, '')) + (x.genre === 'orbe' ? ORBES.indexOf(x.id.replace(/^Currency|\d$/g, '')) : /Corrompue/.test(x.genre) ? 2 : /Parfaite/.test(x.genre) ? 1 : 0);
  return { objets: sortie.map((x, i) => [x, i]).sort(([a, i], [b, j]) => rang(a) - rang(b) || i - j).map(([x]) => x), instillation: instillation() };
}
