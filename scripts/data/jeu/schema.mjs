// Schéma des tables du jeu (poe-tool-dev/dat-schema). Une copie versionnée (schema.json, ici) sert par défaut :
// export reproductible et hors ligne. `npm run jeu -- --schema-recent` télécharge le dernier, vérifie que les
// tables utilisées se lisent, puis remplace la copie.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_URL, SCHEMA_VERSION } from 'pathofexile-dat-schema';

export const SCHEMA_LOCAL = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.json');
const POE2 = 2; // ValidFor.PoE2

/** Tables lues par les générateurs de data/ et le wiki : elles doivent toutes se lire avec le schéma. */
export const TABLES_UTILISEES = [
  // classes, arbre passif
  'Characters', 'Ascendancy', 'PassiveSkills', 'PassiveSkillTrees', 'PassiveSkillQuestStaticRewards',
  'PassiveJewelSlots', 'PassiveJewelRadii', 'PassiveSkillVariants', 'ClassPassiveSkillOverrides',
  'AscendancyPassiveSkillOverrides', 'PassiveSkillMasteryEffects', 'QuestFlags', 'GameConstants',
  // gemmes
  'SkillGems', 'GemEffects', 'GrantedEffects', 'GrantedEffectsPerLevel', 'GrantedEffectStatSets',
  'GrantedEffectStatSetsPerLevel', 'GrantedEffectQualityStats', 'ActiveSkills', 'ActiveSkillType', 'SkillGemInfo',
  'SupportGemFamily', 'GemTags', 'SupportGems', 'UncutGems', 'UncutGemTiers', 'ItemSpirit', 'MinionStats',
  'ActiveSkillWeaponRequirement', 'CostTypes', 'GrantedEffectLabels', 'SkillCraftingData', 'WieldableClasses',
  'KalguuranSupportGemLimitPerLevel', 'ItemExperiencePerLevel',
  // objets
  'BaseItemTypes', 'ItemClasses', 'ItemClassCategories', 'ArmourTypes', 'WeaponTypes', 'ShieldTypes',
  'AttributeRequirements', 'Flasks', 'CharmEmpowerments', 'SoulCores', 'SoulCoreStats', 'SoulCoreStatCategories',
  'Essences', 'EssenceMods', 'UniqueStashLayout', 'UniqueOrigins', 'Words', 'ItemVisualIdentity', 'Rarity',
  'SoulCoreLimits', 'SoulCoreTypes', 'EssenceTargetItemCategories', 'ComponentCharges', 'UtilityFlaskBuffs',
  'BuffDefinitions', 'ItemInherentSkills', 'ModGrantedSkills', 'CharacterSkillDisplayMods',
  // fonctions de recherche des descriptions de stats des uniques (noms de clés de voûte, d'aptitudes…)
  'SkillGemsForUniqueStat', 'UniqueMagesLegacy', 'PassiveKeystoneList', 'AffinityStats', 'Affinities',
  // modificateurs et statistiques
  'Mods', 'ModType', 'ModFamily', 'Tags', 'Stats', 'CharacterPanelStats', 'ModEffectStats', 'StatsFromSkillStats',
  // wiki : glossaire, zones, quêtes, fin de jeu, monnaies, textes
  'KeywordPopups', 'WorldAreas', 'Acts', 'Quest', 'QuestRewards', 'QuestStaticRewards', 'QuestRewardOffers',
  'ResistancePenaltyPerAreaLevel', 'EndgameMaps', 'EndgameMapContent', 'MapPins', 'CurrencyItems',
  'CurrencyExchange', 'ClientStrings', 'ClientStrings2', 'FlavourText',
];

export function chargerSchemaLocal() {
  return JSON.parse(fs.readFileSync(SCHEMA_LOCAL, 'utf8'));
}

/** Télécharge le dernier schéma publié (sans l'enregistrer). */
export async function telechargerSchema() {
  const r = await fetch(SCHEMA_URL);
  if (!r.ok) throw new Error(`Téléchargement du schéma impossible (${r.status} ${r.statusText}) : ${SCHEMA_URL}`);
  const schema = await r.json();
  if (schema.version !== SCHEMA_VERSION) {
    throw new Error(
      `Le schéma publié est au format v${schema.version}, la bibliothèque attend v${SCHEMA_VERSION} : ` +
        'mettre à jour pathofexile-dat et pathofexile-dat-schema avant de l\'utiliser.',
    );
  }
  return schema;
}

export function enregistrerSchema(schema) {
  fs.writeFileSync(SCHEMA_LOCAL, JSON.stringify(schema));
}

/** Tables PoE2 du schéma, par nom en minuscules (les fichiers du jeu sont en minuscules). */
export function indexerSchema(schema) {
  const parNom = new Map();
  for (const t of schema.tables) if (t.validFor & POE2) parNom.set(t.name.toLowerCase(), t);
  return parNom;
}

/** Date de création du schéma (ISO). */
export const dateSchema = (schema) => new Date(schema.createdAt * 1000).toISOString();
