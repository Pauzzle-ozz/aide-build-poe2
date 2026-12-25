// Construit les données d'objets 1.0 depuis les FICHIERS DU JEU (décision D2), en anglais et en français :
//   data/bases.json        classes d'objets (libellés officiels), bases, raretés, formats des noms
//   data/mods.json         affixes, implicites, corruption, Profanés, Marques de sang, Pièce de Prospéro…
//   data/stat-texts.json   descriptions des stats utilisées (rendu EN / FR avec src/core/stat-format.mjs)
//   data/socketables.json  Augmentations : Runes, Noyaux d'âme, Idoles, Yeux abyssaux, Brume figée
//   data/uniques.json      uniques (liste de PoB, mods du jeu : voir uniques.mjs)
// (data/artisanat.json, les objets qui servent à en fabriquer, vient de artisanat.mjs)
// Méthode, tables et validation : docs/plan-1.0/recherche/06-objets.md. Règles : src/core/items-logic.mjs.
//
//   BaseItemTypes ─ ItemClasses / ItemClassCategories (libellés), ArmourTypes, WeaponTypes, ShieldTypes,
//     │             AttributeRequirements, ItemSpirit, ItemInherentSkills, Flasks + ComponentCharges
//     └ InheritsFrom → modèles .it (étiquettes, raretés, châsses, qualité maximale)
//   Mods ─ Stats, Tags (poids d'apparition, étiquettes affichées), ModType (groupe des paliers), ModFamily
//   SoulCores ─ SoulCoreStats (effet par catégorie d'emplacement), SoulCoreStatCategories, SoulCoreLimits, SoulCoreTypes
//
// Textes pas encore traduits dans le jeu : traductions du projet (maison.mjs). Champ `maison` = parties non officielles
// (['nom', 'effets'…]) ; `texte.client` = lignes telles que le client français les affiche (donc en anglais), pour
// reconnaître un objet copié en jeu ; `frManquant` = encore en anglais.
//
// Path of Building sert seulement pour ce que le jeu ne range pas dans ses tables : bases cachées de l'éditeur
// (uniques, « Runemastered »…) et nombre maximal de châsses (directives de son export, `socketLimit`).
import fs from 'node:fs';
import path from 'node:path';
import { table, descriptions, raisonDEcarter } from './jeu/index.mjs';
import { creerLecteurIt } from './jeu/it.mjs';
import { maison, partiesMaison } from './maison.mjs';
import { POB_DATA } from '../lib/paths.mjs';
import { retirerBalises, retirerMarquage } from '../../src/core/stat-format.mjs';
import { GENRES, DOMAINES } from '../../src/core/items-logic.mjs';
import { nomDeGemme } from './noms-gemmes.mjs';
import { buildUniques, CSD_OBJETS } from './uniques.mjs';

export { CSD_OBJETS };
const CDN = 'https://cdn.poe2db.tw/image/';

/** Les 39 classes d'objets équipables (Id de ItemClasses), dans l'ordre d'affichage. */
export const CLASSES_EQUIPABLES = [
  // armes à une main
  'Claw', 'Dagger', 'Wand', 'One Hand Sword', 'One Hand Axe', 'One Hand Mace', 'Flail', 'Spear', 'Sceptre',
  // armes à deux mains
  'Bow', 'Crossbow', 'Staff', 'Warstaff', 'Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Talisman', 'TrapTool',
  // main secondaire
  'Quiver', 'TowerShield', 'CrestShield', 'Targe', 'Buckler', 'Focus',
  // armures
  'Helmet', 'Body Armour', 'Gloves', 'Boots',
  // bijoux
  'Amulet', 'Ring', 'Belt',
  // flacons, charmes, joyaux
  'LifeFlask', 'ManaFlask', 'UtilityFlask', 'Jewel',
  // autres
  'IncursionArm', 'IncursionLeg', 'AssassinCoin', 'FishingRod',
];
const FLACONS = new Set(['LifeFlask', 'ManaFlask', 'UtilityFlask']);

/** Domaines et genres des mods gardés (voir DOMAINES dans items-logic). */
const DOMAINES_AFFIXES = [DOMAINES.objet, DOMAINES.flacon, DOMAINES.joyau, DOMAINES.profane, DOMAINES.marqueDeSang, DOMAINES.piece];
const DOMAINES_CORRUPTION = [DOMAINES.objet, DOMAINES.joyau];
const DOMAINES_IMPLICITES = [DOMAINES.objet, DOMAINES.flacon, DOMAINES.joyau, DOMAINES.profane, DOMAINES.membre];

/** Libellés de l'infobulle d'objet (table ClientStrings) : clé de data/bases.json → Id du jeu. */
const TEXTES_INFOBULLE = {
  classe: 'ItemDisplayStringClass', rarete: 'ItemDisplayStringRarity', normal: 'ItemDisplayStringNormal',
  magic: 'ItemDisplayStringMagic', rare: 'ItemDisplayStringRare', unique: 'ItemDisplayStringUnique',
  qualite: 'Quality', niveauObjet: 'ItemDisplayStringItemLevel', chasses: 'ItemDisplayStringSockets',
  prerequis: 'ItemRequirementsLabel', niveau: 'Level', for: 'SupportGemCountShortStrength',
  dex: 'SupportGemCountShortDexterity', int: 'SupportGemCountShortIntelligence',
  physique: 'ItemDisplayWeaponPhysicalDamage', elementaire: 'ItemDisplayWeaponElementalDamage',
  chaos: 'ItemDisplayWeaponChaosDamage', feu: 'ItemDisplayWeaponFireDamage', froid: 'ItemDisplayWeaponColdDamage',
  foudre: 'ItemDisplayWeaponLightningDamage', critique: 'ItemDisplayWeaponCriticalStrikeChance',
  attaquesParSeconde: 'ItemDisplayWeaponAttacksPerSecond', rechargement: 'ItemDisplayWeaponReloadTime',
  allonge: 'ItemDisplayWeaponRange', blocage: 'ItemDisplayShieldBlockChance', armure: 'ItemDisplayArmourArmour',
  evasion: 'ItemDisplayArmourEvasionRating', bouclierEnergie: 'ItemDisplayArmourEnergyShield',
  sauvegarde: 'ItemDisplayArmourWard', vieSur: 'ItemDisplayFlaskLifeRecoveryNSeconds',
  manaSur: 'ItemDisplayFlaskManaRecoveryNSeconds', dure: 'ItemDisplayFlaskBuffDurationNSeconds',
  consomme: 'ItemDisplayChargesConsumptionOnUseNCharges', charges: 'ItemDisplayChargesCurrentOfMaxN',
  corrompu: 'ItemPopupCorrupted', reflete: 'ItemPopupMirrored', sanctifie: 'ItemPopupSanctified',
  nonIdentifie: 'ItemPopupUnidentified', objetFissure: 'ItemPopupFracturedItem',
  modImplicite: 'ModDescriptionLineImplicit', modPrefixe: 'ModDescriptionLinePrefix',
  modSuffixe: 'ModDescriptionLineSuffix', modUnique: 'ModDescriptionLineUnique',
  modProfane: 'ModDescriptionLineDesecrated', modFissure: 'ModDescriptionLineFractured',
  // joyaux : rayon, limite d'exemplaires, effets donnés aux passifs du rayon (« Les Talents Mineurs dans le Rayon octroient également {0} »)
  rayon: 'JewelRadiusLabel', limite: 'JewelItemLimit', limiteHistorique: 'HistoricJewelLimit', rayonMineurs: 'ModStatJewelAddToSmall', rayonEminents: 'ModStatJewelAddToNotable',
  // mode d'emploi en bas de l'objet copié (à ne pas prendre pour un affixe)
  emploiJoyau: 'ItemDescriptionPassiveJewel', emploiFlacon: 'ItemDescriptionFlask', emploiCharme: 'ItemDescriptionFlaskUtility1',
};
/** Passifs du rayon auxquels un affixe de joyau « perdu dans le temps » s'ajoute (Mods.RadiusJewelType ; 3 : aucun). */
const PASSIFS_RAYON = { 1: 'mineurs', 2: 'eminents' };

const nettoyer = (s) => retirerBalises(retirerMarquage(String(s ?? '').replace(/\r/g, ''))).replace(/\s+/g, ' ').trim();
export const iconUrl = (dds) => (dds ? CDN + dds.replace(/\.dds$/i, '.webp') : null);
const arrondi2 = (x) => Math.round(x * 100) / 100;
/** Nom ou libellé d'une table : { fr, en, maison?, anglais? } (domaine du dictionnaire : voir maison.mjs). */
function libelle(domaine, en, fr, options) {
  const e = nettoyer(en);
  const { texte, ...marques } = maison().choisir(domaine, e, nettoyer(fr), options);
  return { fr: texte, en: e, ...marques };
}
/** Genre d'un nom de base traduit par le projet (le jeu ne l'a pas : colonne Inflection vide), d'après son premier
 *  mot, pour accorder les noms d'affixes (« Espadon Vicieux »). Même codes que le jeu : M, F, MP, FP. */
const GENRE_DU_MOT = {
  F: ['épée', 'lame', 'machette', 'dague', 'baguette', 'veste', 'ceinture', 'arbalète', 'lance', 'perfection', 'pièce'],
  M: ['espadon', 'couteau', 'poignard', 'perce-plate', 'kriss', 'piège', 'pendentif', 'flacon', 'bâton', 'arc', 'instrument'],
  FP: ['bottes', 'mitaines'],
  MP: [],
};
export const genreDuNom = (nom) => Object.keys(GENRE_DU_MOT).find((g) => GENRE_DU_MOT[g].includes(String(nom).toLowerCase().split(' ')[0])) || null;
const nomSeul = (n) => ({ fr: n.fr, en: n.en });
/** { maison?: [parties], frManquant?: true } d'après des morceaux marqués { maison, anglais }. */
export function marquesDe(parties) {
  return {
    maison: partiesMaison(Object.fromEntries(Object.entries(parties).map(([k, p]) => [k, p?.maison]))),
    frManquant: Object.values(parties).some((p) => p?.anglais) || undefined,
  };
}
/** Champs nuls retirés (fichier plus petit). */
export function compact(o) {
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v === undefined || v === null || v === false || (Array.isArray(v) && v.length === 0)) delete o[k];
  }
  return o;
}

/** Bases de Path of Building (export du jeu par l'équipe PoB) : bases cachées et nombre maximal de châsses. */
function lireBasesPob() {
  const dir = path.join(POB_DATA, 'Bases');
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.lua')) continue;
    const t = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, '');
    for (const m of t.matchAll(/itemBases\["([^"]+)"\] = \{\n([\s\S]*?)\n\}/g)) {
      const corps = m[2];
      out.set(m[1].toLowerCase(), {
        nom: corps.match(/\tname = "([^"]*)"/)?.[1] ?? null,
        cachee: /\thidden = true/.test(corps),
        chassesMax: Number(corps.match(/\tsocketLimit = (\d+)/)?.[1]) || null,
        niveauRequis: Number(corps.match(/\treq = \{[^}]*level = (\d+)/)?.[1]) || 1,
      });
    }
  }
  return out;
}

export function buildItems({ gems = [] } = {}) {
  const t = (nom, fr) => table(nom, fr ? 'French' : undefined);
  const bases = t('BaseItemTypes');
  const basesFr = t('BaseItemTypes', 1);
  const classes = t('ItemClasses');
  const classesFr = t('ItemClasses', 1);
  const categories = t('ItemClassCategories');
  const categoriesFr = t('ItemClassCategories', 1);
  const mods = t('Mods');
  const modsFr = t('Mods', 1);
  const stats = t('Stats');
  const tags = t('Tags');
  const tagsFr = t('Tags', 1);
  const modTypes = t('ModType');
  const familles = t('ModFamily');
  const visuels = t('ItemVisualIdentity');
  const chaines = t('ClientStrings');
  const chainesFr = t('ClientStrings', 1);
  const chaines2 = t('ClientStrings2');
  const chaines2Fr = t('ClientStrings2', 1);
  const skillGems = t('SkillGems');
  const gemEffects = t('GemEffects');
  const desc = descriptions();
  const lecteurIt = creerLecteurIt();
  const pob = lireBasesPob();
  const gemmesConnues = new Set(gems.map((g) => g.id));

  const parBase = (nom) => new Map(t(nom).map((r) => [r.BaseItemType, r]));
  const armures = parBase('ArmourTypes');
  const armes = parBase('WeaponTypes');
  const boucliers = parBase('ShieldTypes');
  const attributs = parBase('AttributeRequirements');
  const esprits = parBase('ItemSpirit');
  const inherentes = parBase('ItemInherentSkills');
  const flacons = parBase('Flasks');
  const charges = new Map(t('ComponentCharges').map((r) => [r.BaseItemTypesKey, r]));
  const buffsFlacons = t('UtilityFlaskBuffs');
  const buffs = t('BuffDefinitions');
  const modsAptitudes = new Map(t('ModGrantedSkills').map((r) => [r.Mod, r.Skill]));

  const chaineParId = new Map(chaines.map((r) => [r.Id, r._i]));
  const chaine = (id, fr) => {
    const i = chaineParId.get(id);
    if (i === undefined) throw new Error(`ClientStrings : « ${id} » introuvable`);
    return String((fr ? chainesFr : chaines)[i].Text).replace(/\r/g, '');
  };
  /** Écrit chaque ligne d'un affixe comme en jeu : « Les Talents Mineurs dans le Rayon octroient également … ». */
  const habillerRayon = (texte, passifs) => {
    for (const l of Object.keys(texte)) {
      const gabarit = nettoyer(chaine(passifs === 'mineurs' ? 'ModStatJewelAddToSmall' : 'ModStatJewelAddToNotable', l !== 'en'));
      texte[l] = texte[l].map((x) => gabarit.replace('{0}', () => x));
    }
  };
  /** { fr, en, client? } : `client` (lignes du client français) seulement quand le français vient du projet. */
  const texteBilingue = (fr, en, marque, client) => ({ fr, en, ...(marque?.maison ? { client } : {}) });
  const idGemme = (sgIndex) => {
    const sg = skillGems[sgIndex];
    const eff = sg && gemEffects[sg.GemEffects?.[0]];
    return eff ? `Metadata/Items/Gems/SkillGem${eff.Id}` : null;
  };
  // « Octroie l'Aptitude : Niveau (1-20) X » : nom de l'aptitude (ActiveSkills) et niveau maximal naturel, comme
  // l'export de PoB (Export/Scripts/bases.lua) ; gabarit du jeu (ClientStrings ItemDisplayGrantedSkill)
  const effetsAccordes = t('GrantedEffects');
  const aptitudesJeu = t('ActiveSkills');
  const aptitudesJeuFr = t('ActiveSkills', 1);
  const niveauxParProgression = new Map();
  for (const r of t('ItemExperiencePerLevel')) niveauxParProgression.set(r.ItemExperienceType, (niveauxParProgression.get(r.ItemExperienceType) || 0) + 1);
  const gabaritOctroie = (fixe, fr) => chaine(fixe ? 'ItemDisplayGrantedSkillNoScaling' : 'ItemDisplayGrantedSkill', fr);
  const aptitudeOctroyee = (sgIndex) => {
    const sg = skillGems[sgIndex];
    const eff = sg && gemEffects[sg.GemEffects?.[0]];
    const ge = eff && effetsAccordes[eff.GrantedEffect];
    const as = ge && ge.ActiveSkill != null ? ge.ActiveSkill : null;
    if (as == null) return null;
    const niveaux = ge.IsSupport ? 1 : niveauxParProgression.get(sg.ItemExperienceType) || 1;
    const plageNiv = niveaux > 1 ? `(1-${niveaux})` : '';
    // aptitude traduite dans l'une ou l'autre table du jeu, sinon par le projet
    const nomEn = nettoyer(aptitudesJeu[as].DisplayedName);
    let nomFr = nettoyer(aptitudesJeuFr[as].DisplayedName);
    const gemme = !nomFr || nomFr === nomEn ? nomDeGemme(sg) : null;
    if (gemme && !gemme.maison && !gemme.anglais && gemme.fr !== gemme.en) nomFr = gemme.fr;
    const nom = maison().choisir(['gemmes', 'titres'], nomEn, nomFr);
    const ligne = (fr, n) => nettoyer(gabaritOctroie(niveaux === 1, fr).replace('{0}', n).replace('{1}', plageNiv));
    return { id: idGemme(sgIndex), texte: texteBilingue([ligne(1, nom.texte)], [ligne(0, nomEn)], nom, [ligne(1, nomEn)]), maison: nom.maison };
  };
  // implicites qui affichent une aptitude (CharacterSkillDisplayMods : Lancer de lance, Lever le bouclier, Parade) :
  // pas de texte dans les descriptions ; PoB écrit « Grants Skill: <nom de la gemme> »
  const affichages = new Map(t('CharacterSkillDisplayMods').map((r) => [r.Mod, r]));
  const aptitudeAffichee = (modIndex) => {
    const r = affichages.get(modIndex);
    const sg = r && skillGems[r.SkillGem];
    if (!sg) return null;
    const nom = nomDeGemme(sg);
    const ligne = (fr, n) => nettoyer(gabaritOctroie(true, fr).replace('{0}', n));
    return {
      id: idGemme(r.SkillGem),
      texte: texteBilingue([ligne(1, nom.fr)], [ligne(0, nom.en)], nom, [ligne(1, nom.en)]),
      maison: nom.maison,
      mainSecondaire: r.OffHandOnly || null,
    };
  };

  const bilan = {
    avertissements: [],
    basesMaison: 0,
    basesSansFr: 0,
    modsMaison: 0,
    modsSansFr: 0,
    modsSansTexte: 0,
    statsSansDescription: new Set(),
    fonctionsInconnues: new Set(),
    fonctionsNonResolues: new Set(),
  };

  // ---- noms cherchés par les fonctions de description (« Legacy of {0} », « Grants {0} »…), comme
  // Export/Scripts/statLookups.lua de PoB ; valeur de la stat = rang (à partir de 1) ou clé de la table
  const enFr = (nomTable, fr) => table(nomTable, fr ? 'French' : undefined) || table(nomTable);
  const parRang = (nomTable, colonne) => (v, langue) => {
    const r = enFr(nomTable, langue === 'French')[v - 1];
    return r ? nettoyer(r[colonne]) : null;
  };
  const gemmesUniques = new Map(t('SkillGemsForUniqueStat').map((r) => [r.Index, r.SkillGems?.[0]]));
  const recherches = {
    mages_legacy_index: parRang('UniqueMagesLegacy', 'DisplayText'),
    passive_keystone_index: parRang('PassiveKeystoneList', 'DisplayText'),
    specific_skill: (v, langue) => {
      const sg = skillGems[gemmesUniques.get(v)];
      const b = sg && (langue === 'French' ? basesFr : bases)[sg.BaseItemType];
      return b ? nettoyer(b.Name).replace(/:? ?\{0\}/, '').trim() : null;
    },
  };
  const recherchesClient = { ...recherches }; // textes tels que le client français les affiche
  for (const a of t('AffinityStats')) {
    const fonction = stats[a.Stat].Id.match(/_([a-z]+)_affinity_selection$/)?.[1];
    if (!fonction) continue;
    // noms des Affinités : pas de version française dans le jeu (colonne Id seulement), donc traduits par le projet
    const noms = new Map(t('Affinities').filter((x) => x.AffinityTier === a.AffinityTier).map((x) => [x.Key, x.Id]));
    recherches[`${fonction}_affinity`] = (v, langue) => {
      const n = noms.get(v);
      return n && langue === 'French' ? maison().choisir('uniques', n, n).texte : n ?? null;
    };
    recherchesClient[`${fonction}_affinity`] = (v) => noms.get(v) ?? null;
  }

  // ---- textes des stats (rendu avec les plages du jeu)
  const textes = (statsObj) => {
    const r = { en: [], fr: [], maison: false, anglais: false, sansTexte: [] };
    for (const [langue, cle] of [['English', 'en'], ['French', 'fr']]) {
      const d = desc.decrire(CSD_OBJETS, statsObj, { langue, recherches });
      r[cle] = d.lignes.map((l) => l.texte.trim()).filter(Boolean);
      if (cle === 'fr') {
        maison().noterLignes(d.lignes);
        if (d.lignes.some((l) => l.repliAnglais)) r.anglais = true;
        const c = desc.decrire(CSD_OBJETS, statsObj, { langue, recherches: recherchesClient, client: true });
        const client = c.lignes.map((l) => l.texte.trim()).filter(Boolean);
        if (client.join('\n') !== r.fr.join('\n')) Object.assign(r, { maison: true, client });
      }
      d.fonctionsInconnues.forEach((f) => bilan.fonctionsInconnues.add(f));
      d.fonctionsNonResolues.forEach((f) => bilan.fonctionsNonResolues.add(f));
      if (cle === 'en') {
        r.sansTexte = [...d.sansTexte, ...d.inconnues];
        d.inconnues.forEach((s) => bilan.statsSansDescription.add(s));
      }
    }
    r.texte = texteBilingue(r.fr, r.en, r, r.client);
    return r;
  };
  const statsListe = (rangee, n = 8) => {
    const out = [];
    for (let i = 1; i <= n; i++) {
      const s = rangee[`Stat${i}`];
      if (s == null) continue;
      const [min, max] = rangee[`Stat${i}Value`];
      out.push([stats[s].Id, min, max]);
    }
    return out;
  };
  const versObjet = (liste) => Object.fromEntries(liste.map(([id, min, max]) => [id, min === max ? min : { min, max }]));

  // ---- classes
  const idsClasses = new Map(classes.map((c) => [c.Id, c._i]));
  for (const c of CLASSES_EQUIPABLES) if (!idsClasses.has(c)) throw new Error(`ItemClasses : classe « ${c} » introuvable`);
  const classeDe = new Map(); // _i → Id
  const sortieClasses = CLASSES_EQUIPABLES.map((id) => {
    const c = classes[idsClasses.get(id)];
    const cf = classesFr[c._i];
    const cat = categories[c.ItemClassCategory];
    const catFr = categoriesFr[c.ItemClassCategory];
    classeDe.set(c._i, id);
    return {
      id,
      nom: nomSeul(libelle('objets', c.Name, cf.Name)),
      singulier: nomSeul(libelle('objets', cat?.Text, catFr?.Text)),
      drapeaux: c.ItemClassFlags,
    };
  });

  // ---- bases
  const modsUtilises = new Set(); // _i des mods implicites des bases
  const sortieBases = [];
  const inventaires = new Map();
  for (const b of bases) {
    const classe = classeDe.get(b.ItemClass);
    if (!classe || raisonDEcarter(b, 'BaseItemTypes')) continue;
    const fr = basesFr[b._i];
    const modele = lecteurIt.modele(b.InheritsFrom);
    if (!modele) bilan.avertissements.push(`modèle .it introuvable pour ${b.Id} (${b.InheritsFrom})`);
    const etiquettes = [...(modele?.tags || [])];
    const ajouter = (tg) => { if (!etiquettes.includes(tg)) etiquettes.push(tg); };
    for (const tg of b.Tags) ajouter(tags[tg].Id);
    const implicites = b.Implicit_Mods.filter((i) => i != null);
    for (const i of implicites) {
      modsUtilises.add(i);
      for (const tg of mods[i].Tags || []) ajouter(tags[tg].Id);
    }
    if (modele?.inventaire && !inventaires.has(classe)) inventaires.set(classe, modele.inventaire);

    const p = pob.get(b.Id.toLowerCase());
    const nomEn = nettoyer(b.Name);
    const genre = fr?.Inflection || '';
    // un genre français indique un nom traduit, même identique à l'anglais (« Claymore »)
    const nom = libelle('objets', nomEn, fr?.Name, { identique: !!genre });
    const genreMaison = nom.maison ? genreDuNom(nom.fr) : null;
    if (nom.maison && !genreMaison) bilan.avertissements.push(`genre inconnu pour la base traduite par le projet « ${nom.fr} » (GENRE_DU_MOT)`);
    if (nom.maison) bilan.basesMaison++;
    if (nom.anglais) bilan.basesSansFr++;

    const ar = armures.get(b._i);
    const ar0 = ar && (ar.Armour || ar.Evasion || ar.EnergyShield || ar.Ward || ar.IncreasedMovementSpeed);
    const ar1 = attributs.get(b._i);
    const ar2 = armes.get(b._i);
    const inh = inherentes.get(b._i);
    const fl = flacons.get(b._i);
    // Niveau requis (pas de colonne dans le jeu) : règle de l'export de Path of Building (Export/Scripts/bases.lua)
    let niveauRequis = 1;
    if ((ar2 || ar || inh || ar1) && b.DropLevel > 4) niveauRequis = b.DropLevel;
    if (FLACONS.has(classe) && b.DropLevel > 2) niveauRequis = b.DropLevel;
    for (const i of implicites) niveauRequis = Math.max(niveauRequis, Math.floor(mods[i].Level * 0.8));

    let flacon = null;
    if (fl) {
      const ch = charges.get(b.Id);
      const effet = [];
      for (const ub of fl.UtilityBuff || []) {
        const u = buffsFlacons[ub];
        const def = u && buffs[u.BuffDefinition];
        (def?.Stats || []).forEach((s, k) => {
          if (u.StatValues[k] != null) effet.push([stats[s].Id, u.StatValues[k], u.StatValues[k]]);
        });
      }
      flacon = compact({
        vie: fl.LifePerUse || null,
        mana: fl.ManaPerUse || null,
        duree: fl.RecoveryTime ? fl.RecoveryTime / 10 : null,
        chargesMax: ch?.MaxCharges || null,
        chargesParUtilisation: ch?.PerCharge || null,
        effet,
      });
      if (effet.length) {
        const tx = textes(versObjet(effet));
        flacon.texte = tx.texte;
      }
    }

    sortieBases.push(compact({
      id: b.Id,
      nom: nomSeul(nom),
      ...marquesDe({ nom }),
      genre: genre || genreMaison,
      classe,
      domaine: b.ModDomain,
      niveau: b.DropLevel,
      niveauRequis,
      etiquettes,
      implicites: implicites.map((i) => mods[i].Id),
      cachee: p ? p.cachee : true,
      horsPob: !p,
      // l'étiquette manque sur une base (Runeforged Morning Star) : les ids des bases runeforgées finissent tous par Verisium<n>
      runeforgee: etiquettes.includes('runeforged') || /Verisium\d*$/.test(b.Id),
      attributs: ar1 && (ar1.ReqStr || ar1.ReqDex || ar1.ReqInt)
        ? compact({ for: ar1.ReqStr || null, dex: ar1.ReqDex || null, int: ar1.ReqInt || null })
        : null,
      defenses: ar0
        ? compact({
            armure: ar.Armour || null,
            evasion: ar.Evasion || null,
            bouclierEnergie: ar.EnergyShield || null,
            sauvegarde: ar.Ward || null,
            // en 1/100 % dans le jeu : −500 = −5 % de Vitesse de déplacement
            deplacement: ar.IncreasedMovementSpeed ? ar.IncreasedMovementSpeed / 100 : null,
          })
        : null,
      blocage: boucliers.get(b._i)?.Block || null,
      arme: ar2
        ? compact({
            min: ar2.DamageMin,
            max: ar2.DamageMax,
            critique: ar2.CritChance / 100,
            attaquesParSeconde: arrondi2(1000 / ar2.Speed),
            portee: ar2.RangeMax,
            rechargement: ar2.ReloadTime ? ar2.ReloadTime / 1000 : null,
          })
        : null,
      esprit: esprits.get(b._i)?.SpiritGranted || null,
      aptitudes: (inh?.SkillsGranted || []).map(idGemme).filter(Boolean),
      octroie: inh?.SkillsGranted?.length
        ? (() => {
            const a = inh.SkillsGranted.map(aptitudeOctroyee).filter(Boolean);
            return a.length ? { fr: a.flatMap((x) => x.texte.fr), en: a.flatMap((x) => x.texte.en), ...(a.some((x) => x.maison) ? { maison: true } : {}) } : null;
          })()
        : null,
      aptitudesSansReservation: inh?.NoReservation || null,
      flacon,
      chasses: modele?.socketInfo || null,
      chassesMax: p?.chassesMax || null,
      qualiteMax: modele?.qualiteMax || null,
      raretes: modele?.raretes || [],
      icone: iconUrl(visuels[b.ItemVisualIdentity]?.DDSFile),
    }));
  }
  for (const c of sortieClasses) {
    c.inventaire = inventaires.get(c.id) || null;
    c.bases = sortieBases.filter((b) => b.classe === c.id).length;
  }
  for (const g of sortieBases.flatMap((b) => b.aptitudes || [])) {
    if (gemmesConnues.size && !gemmesConnues.has(g)) bilan.avertissements.push(`aptitude de base absente de gems.json : ${g}`);
  }

  // ---- uniques (avant les mods : on a besoin de la liste des bases)
  const uniques = buildUniques({ bases: sortieBases, aptitudeOctroyee, aptitudeAffichee, textes, statsListe, inherentes: new Map([...inherentes].map(([i, r]) => [bases[i].Id, r.SkillsGranted || []])) });

  // ---- mods
  const essences = new Set(t('EssenceMods').map((e) => e.Mod).filter((i) => i != null));
  // « Attribue un Talent éminent aléatoire » (Essence du Délire) : la stat est vide, le jeu écrit la phrase à côté.
  // Le client français y a laissé une faute (« Attribute »), qu'il n'a pas dans « Attribue {0} ».
  const phrasesEssences = new Map(t('EssenceMods').map((e, i) => [e.Mod, e.Text, t('EssenceMods', 1)[i].Text]).filter(([mod, en]) => mod != null && en).map(([mod, en, fr]) => [mod, { en: [en], fr: [fr.replace(/^Attribute /, 'Attribue ')] }]));
  const etiquettesBases = new Set(sortieBases.flatMap((b) => b.etiquettes));
  const etiquettesAffichees = new Map();
  const sortieMods = [];
  for (const m of mods) {
    const genre = GENRES[m.GenerationType];
    const possible = m.SpawnWeight_Values.some((v) => v > 0);
    const garde =
      (DOMAINES_AFFIXES.includes(m.Domain) && (genre === 'prefixe' || genre === 'suffixe')) ||
      (genre === 'corruption' && DOMAINES_CORRUPTION.includes(m.Domain)) ||
      (genre === 'implicite' && DOMAINES_IMPLICITES.includes(m.Domain) && possible) ||
      modsUtilises.has(m._i) ||
      essences.has(m._i);
    if (!garde || raisonDEcarter(m, 'Mods')) continue;
    const st = statsListe(m);
    const tx = textes(versObjet(st));
    if (!tx.en.length && st.length) bilan.modsSansTexte++;
    const poids = m.SpawnWeight_Tags.map((tg, k) => [tags[tg].Id, m.SpawnWeight_Values[k]]);
    const poidsGeneration = (m.GenerationWeight_Tags || []).map((tg, k) => [tags[tg].Id, m.GenerationWeight_Values[k]]);
    const affichees = (m.ImplicitTags || []).filter((tg) => tagsFr[tg]?.DisplayString || tags[tg]?.DisplayString);
    for (const tg of affichees) {
      etiquettesAffichees.set(tags[tg].Id, nomSeul(libelle('objets', tags[tg].DisplayString, tagsFr[tg].DisplayString)));
    }
    const affichee = aptitudeAffichee(m._i);
    if (affichee && !tx.en.length) Object.assign(tx, { en: affichee.texte.en, texte: affichee.texte, maison: affichee.maison });
    const phrase = phrasesEssences.get(m._i);
    if (phrase && !tx.en.length) Object.assign(tx, { en: phrase.en, texte: phrase });
    if (tx.maison) bilan.modsMaison++;
    if (tx.anglais) bilan.modsSansFr++;
    // noms des affixes (« du Champion ») ; ceux des autres mods sont internes au jeu
    const nomEn = String(m.Name ?? '').trim();
    const nomFr = String(modsFr[m._i]?.Name ?? '').trim();
    const nom = genre === 'prefixe' || genre === 'suffixe' ? maison().choisir(`${genre}s`, nomEn, nomFr) : { texte: nomFr };
    const aptitude = modsAptitudes.has(m._i) ? idGemme(modsAptitudes.get(m._i)) : affichee?.id ?? null;
    const passifs = PASSIFS_RAYON[m.RadiusJewelType];
    if (passifs) habillerRayon(tx.texte, passifs);
    sortieMods.push(compact({
      id: m.Id,
      domaine: m.Domain,
      genre: genre || `type${m.GenerationType}`,
      niveau: m.Level,
      groupe: modTypes[m.ModType]?.Name || null,
      familles: m.Families.map((f) => familles[f].Id),
      stats: st,
      // poids : on garde l'ordre (le premier qui correspond compte) ; les étiquettes absentes de toutes les bases
      // ne changent rien au résultat, sauf « default » qui est portée par toutes
      poids: poids.filter(([tg]) => etiquettesBases.has(tg) || tg === 'default'),
      poidsGeneration: poidsGeneration.filter(([tg]) => etiquettesBases.has(tg)),
      possible,
      etiquettes: affichees.map((tg) => tags[tg].Id),
      ajoute: (m.Tags || []).map((tg) => tags[tg].Id),
      essence: essences.has(m._i),
      aptitude,
      aptitudeMainSecondaire: affichee?.mainSecondaire,
      passifs,
      nom: { fr: nom.texte, en: nomEn },
      texte: tx.texte,
      ...marquesDe({ nom, effets: tx }),
    }));
  }

  // ---- Augmentations (objets à enchâsser)
  const ames = t('SoulCores');
  const amesStats = t('SoulCoreStats');
  const amesCats = t('SoulCoreStatCategories');
  const amesCatsFr = t('SoulCoreStatCategories', 1);
  const limites = t('SoulCoreLimits');
  const limitesFr = t('SoulCoreLimits', 1);
  const typesAme = t('SoulCoreTypes');
  const typesAmeFr = t('SoulCoreTypes', 1);
  const nomClasse = new Map(sortieClasses.map((c) => [c.id, c.nom]));
  const sortieCategories = amesCats.map((c, k) => {
    const cl = c.TargetItemClasses.map((i) => classes[i]?.Id).filter(Boolean);
    // catégorie par drapeau de classe (0 = Armes martiales, 5 = Pièces d'armure) ; « All » = tout l'équipement
    const parDrapeau = c.ItemClassFlag !== 8 ? sortieClasses.filter((x) => x.drapeaux.includes(c.ItemClassFlag)).map((x) => x.id) : [];
    const toutes = c.Id === 'All' ? CLASSES_EQUIPABLES.filter((x) => !FLACONS.has(x) && x !== 'Jewel') : [];
    const ids = [...new Set([...cl, ...parDrapeau, ...toutes])].filter((x) => nomClasse.has(x));
    const aff = libelle('objets', c.Display, amesCatsFr[k]?.Display);
    return compact({
      id: c.Id,
      nom: aff.fr || aff.en
        ? { fr: aff.fr || aff.en, en: aff.en || c.Id }
        : { fr: ids.map((x) => nomClasse.get(x).fr).join(', '), en: ids.map((x) => nomClasse.get(x).en).join(', ') },
      nomDeduit: !(aff.fr || aff.en),
      classes: ids,
    });
  });
  const sortieAugmentations = [];
  const statsAugmentations = new Map();
  for (const s of amesStats) {
    if (!statsAugmentations.has(s.SoulCore)) statsAugmentations.set(s.SoulCore, []);
    statsAugmentations.get(s.SoulCore).push(s);
  }
  for (const a of ames) {
    const b = bases[a.BaseItemType];
    if (!b || raisonDEcarter(b, 'BaseItemTypes')) continue;
    const fr = basesFr[a.BaseItemType];
    const lim = a.Limit != null ? limites[a.Limit] : null;
    const effets = (statsAugmentations.get(a._i) || []).map((s) => {
      const st = s.Stats.map((x, k) => [stats[x].Id, s.StatsValues[k], s.StatsValues[k]]);
      const li = (s.BondedStats || []).map((x, k) => [stats[x].Id, s.BondedStatsValues[k], s.BondedStatsValues[k]]);
      const tx = textes(versObjet(st));
      const e = { categorie: amesCats[s.StatCategory].Id, stats: st, texte: tx.texte };
      const tl = li.length ? textes(versObjet(li)) : null;
      if (tl) Object.assign(e, { liees: li, texteLie: tl.texte });
      return compact(Object.assign(e, marquesDe({ effets: tx, lies: tl })));
    });
    const desc2 = (i) => (i == null ? null : libelle('objets', chaines2[i]?.Text, chaines2Fr?.[i]?.Text));
    const nom = libelle('objets', b.Name, fr?.Name, { identique: !!fr?.Inflection });
    const [d1, d2] = [desc2(a.Description), desc2(a.ExtraDescription)];
    sortieAugmentations.push(compact({
      id: b.Id,
      nom: nomSeul(nom),
      ...marquesDe({ nom, description: d1?.maison || d1?.anglais ? d1 : d2 }),
      type: typesAme[a.Type]?.Id,
      niveau: a.RequiredLevel,
      limite: lim
        ? compact({ id: lim.Id, nombre: lim.Limit, nom: lim.Text ? nomSeul(libelle('objets', lim.Text.replace('{0}', ''), limitesFr[lim._i].Text.replace('{0}', ''))) : null })
        : null,
      liee: a.IsSocketBound,
      superieure: a.TierHigher != null ? bases[ames[a.TierHigher]?.BaseItemType]?.Id : null,
      interdite: compact({
        unique: !a.CanSocketInUniqueItems,
        bijou: !a.CanSocketInJewellery,
        corrompu: !a.CanSocketInCorruptedSanctified,
      }),
      chakra: a.CanSocketInMartialArtistSlots,
      description: d1 && nomSeul(d1),
      descriptionPlus: d2 && nomSeul(d2),
      effets,
      icone: iconUrl(visuels[b.ItemVisualIdentity]?.DDSFile),
    }));
  }
  const sortieTypes = typesAme.map((ty, k) => ({ id: ty.Id, nom: nomSeul(libelle('objets', ty.Name, typesAmeFr[k]?.Name)) }));

  // ---- descriptions des stats utilisées (dans l'ordre du jeu)
  const statsUtilisees = new Set();
  const ajouterStats = (liste) => liste?.forEach(([id]) => statsUtilisees.add(id));
  sortieMods.forEach((m) => ajouterStats(m.stats));
  sortieBases.forEach((b) => ajouterStats(b.flacon?.effet));
  sortieAugmentations.forEach((a) => a.effets.forEach((e) => { ajouterStats(e.stats); ajouterStats(e.liees); }));
  uniques.uniques.forEach((u) => [...u.implicites, ...u.mods].forEach((l) => ajouterStats(l.stats)));
  const index = desc.index(CSD_OBJETS);
  const choisies = new Map();
  const sansDescription = [];
  for (const s of statsUtilisees) {
    const e = index.get(s);
    if (!e) continue;
    if (!e.description) sansDescription.push(s);
    else if (!choisies.has(e.description)) choisies.set(e.description, e);
  }
  const triees = [...choisies.values()].sort((a, b) => b.profondeur - a.profondeur || a.ordre - b.ordre);
  const statTexts = { fichier: CSD_OBJETS, descriptions: triees.map((e) => e.description), stats: {} };
  triees.forEach((e, i) => { for (const s of e.description.stats) statTexts.stats[s] = i; });
  for (const s of sansDescription.sort()) statTexts.stats[s] = -1;

  // ---- raretés et formats des noms
  const raretes = {};
  for (const r of t('Rarity')) {
    raretes[r.Id.toLowerCase()] = { min: r.MinMods, max: r.MaxMods, prefixes: r.MaxPrefix, suffixes: r.MaxSuffix };
  }
  const libelles = Object.fromEntries(
    [['French', 1], ['English', 0]].map(([langue, fr]) => [langue, {
      prefixe: chaine('MagicNamePrefix', fr),
      suffixe: chaine('MagicNameSuffix', fr),
      prefixeSuffixe: chaine('MagicNamePrefixSuffix', fr),
      rare2: chaine('RareNameFormat2Words', fr),
      // libellés de l'infobulle et du texte copié en jeu (Ctrl+C), sans les liens du glossaire
      textes: {
        ...Object.fromEntries(Object.entries(TEXTES_INFOBULLE).map(([cle, id]) => [cle, nettoyer(chaine(id, fr))])),
        palier: (nettoyer(chaine('AdvancedCraftingTierPrefixPopupTitle', fr)).match(/\((\S+) ?: ?\{1\}\)/) || [])[1] || null,
      },
    }]),
  );

  if (lecteurIt.manquants().length) bilan.avertissements.push(`modèles .it manquants : ${lecteurIt.manquants().join(', ')}`);
  for (const c of sortieClasses) delete c.drapeaux;

  return {
    bases: { classes: sortieClasses, raretes, libelles, bases: sortieBases },
    mods: { etiquettes: Object.fromEntries([...etiquettesAffichees].sort(([a], [b]) => a.localeCompare(b))), mods: sortieMods },
    statTexts,
    socketables: { types: sortieTypes, categories: sortieCategories, augmentations: sortieAugmentations },
    uniques: { uniques: uniques.uniques },
    _bilan: {
      ...bilan,
      statsSansDescription: [...bilan.statsSansDescription],
      fonctionsInconnues: [...bilan.fonctionsInconnues],
      fonctionsNonResolues: [...bilan.fonctionsNonResolues],
      uniques: uniques.bilan,
    },
  };
}
