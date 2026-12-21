# 1.4 — Gemmes (1.0)

*Étape 1.4 du [plan](../PLAN.md), faite le 21/12/2026 sur le client 1.0.0c : tables
`sources/jeu-1.0.0c/tables/{English,French}/`, descriptions de stats `sources/jeu-1.0.0c/fichiers/data/statdescriptions/`,
recoupées avec Path of Building PoE2 v0.27.0, l'API d'échange officielle (`/api/trade2/data/items`), poe2db et les
notes de version ([03-nouveautes-1.0.md](03-nouveautes-1.0.md)). Comparaison avec l'outil actuel : `data/gems.json`
(966 gemmes, construit en 0.5). Les scripts d'analyse étaient jetables (hors projet) ; la méthode est décrite ici pour
être refaite dans `scripts/data/`.*

## En bref

- **Tout est dans les tables du jeu, en anglais et en français.** La chaîne `SkillGems → BaseItemTypes → GemEffects →
  GrantedEffects → GrantedEffectsPerLevel / GrantedEffectStatSets(PerLevel) → ActiveSkills` donne pour chaque gemme et
  chaque niveau le coût, la Réservation, les valeurs déjà calculées (Nova de glace niveau 20 : 131 à 196 Dégâts de
  Froid) et la compatibilité des soutiens. PoB et poe2db ne sont plus nécessaires pour les gemmes.
- **Piège de nom de colonne** : le palier d'une gemme est `SkillGems.CraftingLevel` ; la colonne `SkillGems.Tier` est
  le rang I/II/III d'une série de soutiens. PoB renomme les deux (`Tier` / `SupportTier`).
- **870 gemmes disponibles** dans les données 1.0 : **777 taillables** (218 Gemmes d'aptitude, 56 Gemmes d'Esprit,
  17 Gemmes Méta, 486 Gemmes de soutien) + **93 Gemmes de soutien de Lignage**. À part : 94 aptitudes conférées par une
  ascendance, 182 conférées seulement par un objet.
- **Par rapport à l'outil** : 59 aptitudes/Méta taillables nouvelles, 82 soutiens taillables nouveaux, 14 soutiens de
  Lignage nouveaux, 56 gemmes renommées, 5 supprimées, 43 soutiens devenus non taillables (palier 0 = « ne peut plus
  être obtenue » des notes). Deux familles nouvelles : **Épée** (Duelliste) et **Dague & Piège** (Ombre).
- **Familles et classes** : `SkillCraftingData` (12 lignes, une par classe) relie chaque classe à sa famille de
  l'Artisanat de gemmes. Une gemme peut être dans **plusieurs familles**, et **les soutiens ont aussi une famille**
  (Brutalité I : Masse + Hache) alors que l'outil les classe tous « communs à toutes les classes ».
- **Règle « une gemme par Catégorie de soutien et par aptitude » confirmée** par les textes du client. Le jeu impose
  d'autres limites que l'outil ignore : une seule copie d'un soutien de Lignage **sur tout le personnage**, Limite de
  Gemmes d'aptitude kalguuriennes (1 à 6 selon le niveau), Prérequis de Gemme de soutien cumulatif (5 points
  d'attribut par soutien), 2 à 5 châsses.
- **Compatibilité** : `canSupport` ignore les types d'aptitude des Créatures, les types ajoutés par les autres soutiens
  et les restrictions d'arme ; sur 168 489 couples soutien × aptitude disponibles, **1 740** sont refusés par l'outil
  alors que PoB les accepte. 16 types d'aptitude de la 0.5 n'existent plus, 108 sont nouveaux (le code ne nomme aucun
  type : seules les données changent).
- **Esprit** : Réservation fixe par niveau ; 65 aptitudes/Méta disponibles réservent de l'Esprit (30, 60 ou 100 ;
  les Créatures squelettiques baissent avec le niveau, de 165 à 20) ; 30 soutiens ajoutent une « Réservation supplémentaire » (10 à 45).
- **Infobulles FR reconstructibles** depuis les descriptions de stats du client : sur les 870 gemmes, 2 758 lignes FR
  produites dont **199 retombent sur l'anglais** (113 gemmes, ≈ 7 %), 29 gemmes sans aucune ligne ; l'en-tête (coût,
  temps, prérequis) s'assemble à partir des tables.
- **Textes FR absents du client 1.0.0c** : 16 noms de gemmes disponibles (Skewer, Sandblast, Weaver's Trap…), 119
  descriptions FR identiques à l'anglais, une cinquantaine de noms de Catégories de soutien, 7 aptitudes d'ascendance
  sans nom FR. 33 autres noms se récupèrent ailleurs dans les tables.

---

## 1. Modèle de données

### 1.1 La chaîne des tables

```
BaseItemTypes ── nom de l'objet (FR/EN), Id « Metadata/Items/Gems/… », Tags (runeforged = kalguurienne)
   ▲ BaseItemType
SkillGems ────── 1 ligne par gemme : type, couleur, % d'attributs, palier, familles, progression
   │ GemEffects[]
   ▼
GemEffects ───── 1 effet (Id = suffixe de l'id outil), mots-clés, texte d'un soutien
   │ GrantedEffect (+ AdditionalGrantedEffects[])
   ▼
GrantedEffects ─ effet accordé : compatibilité (types), temps d'incantation, types de coût, jeux de stats
   ├─ GrantedEffectsPerLevel ........ par niveau : coût, multiplicateurs, Réservation, temps de recharge
   ├─ StatSet / AdditionalStatSets ─▶ GrantedEffectStatSets ......... stats fixes (drapeaux, constantes)
   │                                   └─ GrantedEffectStatSetsPerLevel  par niveau : valeurs, Touche critique
   └─ ActiveSkill ──────────────────▶ ActiveSkills .... nom et description FR, types, fichier .csd
                                        └─ ActiveSkillTypes[] / MinionActiveSkillTypes[] ─▶ ActiveSkillType
SupportGems ── SkillGem ─▶ SkillGems ; Family[] ─▶ SupportGemFamily (Catégorie FR) ; IsLineage
```

L'identifiant utilisé par l'outil (`Metadata/Items/Gems/SkillGem` + `GemEffects.Id`, repris de PoB) reste valable :
il se reconstruit directement depuis `GemEffects.Id`.

### 1.2 Tables et colonnes utiles

| Table | Lignes | Rôle | Colonnes utiles |
|---|---|---|---|
| `SkillGems` | 1 492 (697 aptitudes, 739 soutiens, 56 Méta) | la gemme | `BaseItemType` ; `GemType` (enum `GemTypes` : 0 aptitude, 1 soutien, 2 Méta) ; `Strength/Dexterity/IntelligenceRequirementPercent` ; `GemColour` ; `MinLevelReq` ; `ItemExperienceType` (progression) ; `CraftingTypes[]` (familles → `SkillCraftingData`) ; `GemEffects[]` ; **`CraftingLevel` = palier** ; `Tier` = rang I/II/III (107/106/16 soutiens) ; `SearchTerms[]` (→ `SkillGemSearchTerms`) ; `_c32` vrai exactement pour les 777 taillables ; `UI_Image`, `TutorialVideo` |
| `BaseItemTypes` | — | l'objet | `Id`, `Name` (FR dans `French/`), `Tags` |
| `GemEffects` | 1 494 | effet porté par la gemme | `Id`, `GrantedEffect`, `AdditionalGrantedEffects[]`, `GemTags[]` (→ `GemTags`, 72, nom FR balisé `[Fire\|Feu]`), `SupportText` (description d'un soutien, balises du glossaire) |
| `GrantedEffects` | 9 976 (785 soutiens) | effet accordé (aptitude ou soutien) | `IsSupport` ; `AllowedActiveSkillTypes[]`, `AddedActiveSkillTypes[]`, `ExcludedActiveSkillTypes[]` (→ `ActiveSkillType`, notation polonaise inverse) ; `SupportsGemsOnly`, `CannotBeSupported`, `IgnoreMinionTypes`, `AddedMinionActiveSkillTypes[]`, `SupportWeaponRestrictions[]` ; `CastTime` (ms) ; `CostTypes[]` (→ `CostTypes`, 18, FR « {0} de Mana ») ; `ActiveSkill` ; `StatSet`, `AdditionalStatSets[]` |
| `GrantedEffectsPerLevel` | 50 025 | valeurs par niveau | `Level`, `CostAmounts[]`, `CostMultiplier`, `Reservation`, `ReservationMultiplier`, `Cooldown`, `StoredUses`, `AttackSpeedMultiplier`, `AttackTime`, `ActorLevel` |
| `GrantedEffectStatSets` | 9 981 | stats fixes d'un jeu de stats | `Id`, `ImplicitStats[]` (drapeaux), `ConstantStats[]` + `ConstantStatsValues[]` |
| `GrantedEffectStatSetsPerLevel` | 60 242 | stats par niveau | `GemLevel` ; `SpellCritChance` / `AttackCritChance` (centièmes de %) ; `FloatStats[]` + `FloatStatsValues[]` + **`BaseResolvedValues[]`** (valeur finale au niveau) ; `StatInterpolations[]` (enum indexé à 1 : CONSTANT, LINEAR, EXPONENTIAL) ; `AdditionalStats[]` + `AdditionalStatsValues[]` ; `AdditionalFlags[]` |
| `ActiveSkills` | 1 430 | l'aptitude affichée | `DisplayedName`, `Description` (FR, balises du glossaire) ; `ActiveSkillTypes[]`, `MinionActiveSkillTypes[]` ; `WeaponRequirements` (→ `ActiveSkillWeaponRequirement`, 64 → `ItemClasses` FR) ; `StatDescriptionType` + `StatDescription` (0 : `skill_stat_descriptions.csd` ; 1 : fichier propre ; 2 : dossier `<aptitude>/statset_<k>.csd`, un fichier par jeu de stats) |
| `ActiveSkillType` | 320 | types d'aptitude | `Id` ; lignes 69 = OR, 70 = AND, 71 = NOT |
| `SupportGems` | 734 | infos des soutiens | `SkillGem`, `Family[]` (→ `SupportGemFamily`, 451, `Text` FR), `IsLineage`, `_c1` (50, ou 0 pour les kalguuriennes et « Coming Soon »), `_c8` (vrai pour les 22 soutiens « globaux » des Aptitudes persistantes), `FlavourText`, `Icon`. 5 soutiens de palier 0 n'y ont pas de ligne |
| `ItemExperienceTypes` / `ItemExperiencePerLevel` | 48 / 375 | progression des niveaux | `ItemCurrentLevel`, `Experience`, `Level` = niveau de personnage requis |
| `GrantedEffectQualityStats` | 607 | effets de la Qualité | `Stats[]`, `StatsValuesPermille[]`, `AltStats[]`, `AltStatValuesPermille[]` |
| `UncutGems` / `UncutGemTiers` | 43 / 42 | Gemmes brutes | `BaseItemType`, `Tier` (niveau de la Gemme brute) |
| `SkillCraftingData` | 12 | famille de chaque classe | `Id`, `Character`, `Name` (FR), icône de famille |
| `SkillGemSupports` | 594 | soutiens suggérés pour une aptitude | `SkillGem`, `Supports[]` (ex. Nova de glace → Éruption arcanique, Morsure du froid I…) |
| `SkillGemCombinationSupports` | 43 | soutiens suggérés pour un couple d'aptitudes | `SkillGem1`, `SkillGem2`, `SkillGems[]` |
| `GrantedEffectLabels` | 249 | libellés des jeux de stats | `Id`, `Text` FR (« Caché »…) |
| `ModGrantedSkills` / `ItemInherentSkills` | 161 / 58 | aptitudes conférées par un modificateur / une base | `Mod`→`Skill` ; `BaseItemType`, `SkillsGranted[]`, `NoReservation` (3) |
| `ItemSpirit` | 16 | Esprit des bases | 16 sceptres, 100 d'Esprit chacun |
| `KalguuranSupportGemLimitPerLevel` | 6 | limite kalguurienne | niveau 1 : 1, 17 : 2, 33 : 3, 45 : 4, 65 : 5, 80 : 6 |
| `GrantedSkillSocketNumbers` | 4 | châsses des aptitudes conférées par objet | niveau 1 : 2, 10 : 3, 15 : 4, 20 : 5 |
| `SkillGemInfo` | 204 | héritage PoE1 (combinaisons Blight) | inutile |

Les noms de colonnes ci-dessus sont ceux du schéma communautaire (`schema.json`). PoB utilise les siens
(`Export/spec.lua`) : `CraftingLevel` → `Tier`, `Tier` → `SupportTier`, `…RequirementPercent` → `Str`/`Dex`/`Int`,
`ItemExperienceType` → `GemLevelProgression`, `Reservation` → `SpiritReservation`. À garder en tête en lisant les deux.

### 1.3 Exemple complet : Nova de glace (Gemme d'aptitude)

| Étape | Ligne | Valeurs |
|---|---|---|
| Objet | `BaseItemTypes[489]` | `Metadata/Items/Gems/SkillGemIceNova`, FR « Nova de glace » |
| Gemme | `SkillGems[0]` | `GemType` 0, Intelligence 100 % (bleue), `CraftingLevel` 1 (palier 1), `MinLevelReq` 1, progression `PoE2GemProgressionRegular`, `CraftingTypes` [7] (Magicienne → Élémentaire), `GemEffects` [1] |
| Effet | `GemEffects[1]` | `Id` `IceNova` (→ id outil `Metadata/Items/Gems/SkillGemIceNova`, inchangé), 8 mots-clés |
| Effet accordé | `GrantedEffects[30]` `IceNovaPlayer` | `CastTime` 1000 (1 s), `CostTypes` [Mana], `ActiveSkill` 30, `StatSet` 33, `AdditionalStatSets` [8783, 9382] |
| Par niveau | `GrantedEffectsPerLevel` (40 lignes, niveaux 1 à 40) | niveau 1 : `CostAmounts` [7] → « 7 de Mana » ; niveau 20 : 74 de Mana ; `Reservation` 0 ; `CostMultiplier` 100 |
| Stats fixes | `GrantedEffectStatSets[33]` | drapeaux `is_area_damage`, `global_knockback`, `active_skill_consumes_a_cold_infusion`… ; `active_skill_base_area_of_effect_radius` = 32, `base_skill_effect_duration` = 8000 |
| Stats niveau 20 | `GrantedEffectStatSetsPerLevel` (jeu 33) | `SpellCritChance` 1200 (12 %) ; `spell_minimum/maximum_base_cold_damage` : `FloatStatsValues` 0,8 / 1,2 → **`BaseResolvedValues` 131 / 196** ; `active_skill_hit_damage_freeze_multiplier_+%_final` 157 ; `active_skill_chill_effect_+%_final` 157 |
| Jeu « Infusé de froid » | jeu 9382 `IceNovaColdInfusedPlayer` | rayon 16, 448 à 672 Dégâts de Froid au niveau 20 |
| Variante Globe de givre | jeu 8783 `IceNovaPlayerOnFrostbolt` | vide (une seule ligne) |
| Aptitude | `ActiveSkills[30]` `ice_nova` | nom et description FR (balises `[Knockback\|Repoussant]`…) ; 16 types : Spell, Hit, Area, Totemable, Multicastable, Triggerable, Cold, Unleashable, AreaSpell, Nova, Invokable, UsableWhileMoving, Cascadable, Duration, CreatesGroundEffect, ConsumesInfusion ; `StatDescriptionType` 2 → `specific_skill_stat_descriptions/ice_nova/statset_{0,1,2}.csd` |
| Rendu FR (niveau 20) | descriptions de stats | « Repousse les Ennemis » / « Rayon de la nova : 3.2 mètres » / « Inflige 131 à 196 Dégâts de Froid » / « 157% Davantage d'Accumulation de Gel » / « Intensité de la Frigorification augmentée de 157 % » ; niveau 1 : 6 à 8 Dégâts de Froid (comme poe2db en 0.5) |

### 1.4 Exemple : Brutalité I (Gemme de soutien)

| Étape | Valeurs |
|---|---|
| `BaseItemTypes[4095]` | `Metadata/Items/Gems/SupportGemBrutality`, FR « Brutalité I » |
| `SkillGems[145]` | `GemType` 1, Force 100 %, `CraftingLevel` 1, `Tier` 1 (rang I), `CraftingTypes` [6, 0] → **Masse + Hache**, `SearchTerms` [0, 2, 3] |
| `GemEffects[145]` `BrutalitySupport` | `SupportText` : « Supports any Skill that deals damage, boosting its [Physical] damage at the expense of all other [DamageTypes\|Damage Types]. » ; FR : « Modifie n'importe quelle Aptitude qui inflige des dégâts, lui octroyant davantage de dégâts Physiques… » |
| `GrantedEffects[929]` `SupportBrutalityPlayer` | `AllowedActiveSkillTypes` [Hit, DamageOverTime] (sans opérateur = l'un ou l'autre) ; rien d'exclu ni d'ajouté |
| `GrantedEffectsPerLevel` | **une seule ligne** (niveau 1) : `CostMultiplier` 120 (« Multiplicateur de Coût »), `Reservation` 0 |
| `GrantedEffectStatSets[1161]` | `non_skill_base_all_damage_%_to_gain_as_physical` = 25 → « Rajoutent 25% de leurs Dégâts sous forme de Dégâts Physiques » ; `support_steel_infusion_elemental_damage_+%_final` = −50 → « 50% de Perte de Dégâts Élémentaires » (effet changé depuis la 0.5) |
| `SupportGems` | `Family` → `Brutality` / « Brutalité » |

Soutien d'Aptitude persistante, pour comparaison : **Justesse I** a `Reservation` 10 au niveau 1 (affiché « Réservation
supplémentaire »), `SupportGems._c8` vrai, et la ligne FR « 30% d'Augmentation du Score de Précision tant qu'une
Aptitude modifiée est active ».

---

## 2. Règles

### 2.1 Paliers et niveaux requis

- **Palier** = `SkillGems.CraftingLevel`. Pour graver, il faut une Gemme brute de niveau au moins égal (ClientStrings
  `UncutGemTierTooLowError` : « Gemme brute de niveau {0} requise pour Graver »). Gemmes brutes (`UncutGems`) : Gemme
  d'aptitude brute niveaux 1 à 20, Gemme de soutien brute 1 à 5, Gemme d'esprit brute 4 à 20, + 1 de quête.
- **Paliers occupés** (777 taillables) :

| Type | Paliers |
|---|---|
| Gemmes d'aptitude (218) | 1 : 38 · 3 : 33 · 4 : 1 · 5 : 35 · 7 : 33 · 9 : 28 · 11 : 25 · 13 : 25 |
| Gemmes d'Esprit (56) | 1 : 1 · 3 : 1 · 4 : 26 · 5 : 1 · 8 : 13 · 9 : 1 · 11 : 1 · 13 : 2 · 14 : 10 |
| Gemmes Méta (17) | 3 : 1 · 7 : 2 · 8 : 5 · 9 : 1 · 11 : 1 · 13 : 2 · 14 : 5 |
| Gemmes de soutien (486) | 1 : 100 · 2 : 110 · 3 : 117 · 4 : 86 · 5 : 73 |

- **Niveau de personnage requis par niveau de gemme** (`ItemExperiencePerLevel`, progression `PoE2GemProgressionRegular`,
  colonne `Level`, valeurs reprises telles quelles par PoB) :

| Niveau de gemme | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Niveau requis | 0 | 3 | 6 | 10 | 14 | 18 | 22 | 26 | 31 | 36 | 41 | 46 | 52 | 58 | 64 | 66 | 72 | 78 | 84 | 90 |

  C'est la même table que `TIER_LEVEL` de `web/src/library-sections.js` (sauf niveau 1 : 0 au lieu de 1).
- **`SkillGems.MinLevelReq`** des aptitudes vaut cette table **+ 1** au niveau égal au palier : palier 3 → 7, 4 → 11,
  5 → 15, 7 → 23, 8 → 27, 9 → 32, 11 → 42, 13 → 53, 14 → 59. Exceptions : 5 Gemmes d'Esprit de palier 4 à 10
  (Présence flétrissante, Essaim vorace, Convalesence, Protection de fer, Métal bouillonnant), Rage sanguinaire
  (palier 7) à 31. Pour les soutiens, `MinLevelReq` vaut 1 (une exception à 5). Voir « Points non résolus ».
- **Prérequis d'attributs** : seul le pourcentage par attribut est dans les tables. La formule vient de PoB
  (`CalcTools.getGemStatRequirement`) : `arrondi((5 + (niveau requis − 3) × 1,7) × (pct/100)^0,9) + 4`, 0 en dessous
  de 8, et 0 pour les soutiens.

### 2.2 Niveau maximal et Qualité

- **Aptitudes** : 40 lignes par niveau dans `GrantedEffectsPerLevel` (niveaux 1 à 40), mais le maximum naturel est 20
  (Gemmes brutes jusqu'au niveau 20 ; ClientStrings « La gemme sélectionnée n'est pas au niveau 20. »). Au-delà :
  « +{0} Niveaux provenant de l'Objet », « … du Soutien », « … de Mods globaux », « … grâce à la Corruption ».
- **Soutiens** : 564 des 579 soutiens disponibles n'ont qu'**un seul niveau**. 15 ont plusieurs lignes (3, 4 ou 40) :
  Harmonie avec le chaos, Incendie, Mutilation, Rage I, Durée prolongée I, Charge perpétuelle, Contrecoup, Combustion,
  Avant-garde I et II, Parade fracassante, Sables abrasifs, Posture défensive, Verrouillage destructeur, Glace à
  fragmentation. PoB les ramène tous à 1 niveau ; deux nouvelles chaînes non traduites (« Stats scale to parent gem
  level », « Copies parent gem level ») suggèrent que certains suivent le niveau de l'aptitude modifiée.
- Notes de version : Parade et Lever de bouclier ont maintenant 20 niveaux (une seule ligne avant).
- **Qualité** : `GrantedEffectQualityStats` (607 lignes) ; libellé FR « Effets supplémentaires provenant de la
  Qualité : ». Prisme de lapidaire = Qualité d'une gemme.

### 2.3 Esprit et Réservation

- Glossaire (KeywordPopups) : **Esprit** (réserve pour les aptitudes à effet permanent ; les Ensembles d'armes peuvent
  en avoir une quantité différente), **Aptitudes persistantes**, **Réservation**.
- La Réservation est une valeur **fixe** par niveau (`GrantedEffectsPerLevel.Reservation`), modifiée par
  `ReservationMultiplier`.
- **65 aptitudes/Méta disponibles réservent de l'Esprit** (valeur au niveau 1) :

| Esprit | Nombre | Gemmes |
|---|---|---|
| 30 | 42 | Hérauts, Étendards, Présences, Armure arctique, Danse fantomatique, Parade arcanique, Esprits enragés, Faveur de l'alchimiste, Collecteur de débris, Tranchant dentelé, *Spirits of Solerai*, Évocation de barrière (Méta), Déclenchement lors de la mort d'une Créature (Méta), Évocation de Ravageur (Méta)… |
| 60 | 10 | Clercs squelettiques (20 au niveau 20), Meute de loups, Transfert, Conflux élémentaire, Sacrifice, Marché sinistre, Voile des ténèbres, Évocation élémentaire, Mirage projeté, Évocation féroce (ces 3 : Méta) |
| 90 | 3 | Ravageurs, Tireurs d'élite squelettiques (30 au niveau 20), Incendiaires squelettiques (39 au niveau 20) |
| 100 | 7 | Déclenchement lors d'Altérations élémentaires, lors de Critiques, lors de l'Esquive (Méta) ; Monture Rhoa, Archimage, Trinité, Rage éternelle |
| 120 / 165 | 3 | Mages de givre et Mages de l'orage squelettiques (120 → 39 au niveau 20), Brutes squelettiques (165 → 48 au niveau 20) |

- **Définition d'une « Gemme d'Esprit »** : poe2db en liste 60 = mot-clé `persistent` (69 gemmes) moins 9 aptitudes
  de Créatures (7 squelettes, Adjonction spectrale, Domptage de bête). `Reservation > 0` en donne 65 (58 en commun +
  les 7 squelettes ; Festin sinistre et Blasphème ont le mot-clé mais 0 de Réservation). Le jeu, lui, parle de
  « Gemme d'Esprit » (ClientStrings « Cet objet n'est pas une Gemme d'aptitude ni une Gemme d'Esprit. ») et la Gemme
  d'esprit brute « Crée une Gemme d'aptitude Persistante ».
- **Soutiens** : `CostMultiplier` (100 : 338, 120 : 120, 110 : 38, 130 : 18, 150 : 11, 115 : 11, 140 : 2, 200 : 2,
  90 : 1…) ; **30 soutiens ont une Réservation propre** (« Réservation supplémentaire », 10 à 45 : Justesse I/II,
  Clarté I/II, Vitalité I/II, Phytothérapie I/II, Cannibalisme I/II, Peau épineuse I/II, Mysticisme I/II, Frappe
  déséspérée I/II [sic], Sang chaud, Tête froide, Cœur résilient, Mana atmosphérique, Marionnettiste I/II, Héraut
  mortel, Réfraction I/II, Soumission, Sa déclaration, Cœur de Séraphin 45, Allonge de l'Arbitre, Encensoir de
  Tangmazu) ; 9 ont un `ReservationMultiplier` ≠ 100 (Malédiction intensifiée 140, Créatures colossales 130, Brillance
  de Catha 125, Exploitation des faiblesses 120, Dynamisation de Khatal 120, Moisson d'essence 110, Durabilité I/II
  110, Désir de Dialla 90).
- Libellés FR du client : Multiplicateur de Coût, Multiplicateur de Réservation, Réservation, Réservation
  supplémentaire, Coût, Temps d'incantation, Chances de Touche critique, Temps de recharge, Vitesse d'attaque, Dégâts
  d'Attaque, Temps d'utilisation, « {0} : » (titre d'un jeu de stats).

### 2.4 Gemmes Méta

- Glossaire : les **Gemmes Méta** sont des Gemmes d'aptitude dans lesquelles on enchâsse d'autres Gemmes d'aptitude
  (qu'elles utilisent, Déclenchent ou dont elles appliquent les effets) ; Gemmes d'aptitude et Gemmes de soutien y
  sont interchangeables ; une Gemme Méta ne peut pas aller dans une autre. **Gemmes de Soutien reliées** : un soutien
  enchâssé dans une aptitude Méta reste relié à elle **et** à toutes les aptitudes qu'elle contient.
- 17 taillables : Blasphème (8), Bondissement (3), Rugissement féroce (7), Déclenchement lors d'Altérations
  élémentaires (14, 100 d'Esprit), Déclenchement lors de Critiques (14, 100), Évocation de barrière (8, 30),
  Déclenchement lors de l'Esquive (14, 100), Totem Guerrier ancestral (13), Totem incantateur (7), Déclenchement lors
  de la mort d'une Créature (8, 30), Main de Chayula (9), Évocation élémentaire (8, 60), Évocation de Ravageur (14, 30),
  Mirage projeté (8, 60), Canon mortier (11), Évocation féroce (14, 60), *Weaver's Trap* (13, non traduite).
- Aucune colonne « contient des aptitudes » : une Méta se reconnaît à `GemType` 2. Les règles d'enchâssement dans une
  Méta (types acceptés) passent par les mêmes `Allowed/ExcludedActiveSkillTypes` que les soutiens.

### 2.5 Châsses

- **2 châsses de base** (chaîne non traduite du nouveau « Gem Reshaping » : « Reshaping it will reduce its Socket count
  to 2 ») ; Orbe de joaillier mineur → 3, majeur → 4, parfait → 5.
- Aptitudes conférées par un objet : 2 à 5 châsses selon le niveau (`GrantedSkillSocketNumbers` : 1 → 2, 10 → 3,
  15 → 4, 20 → 5).
- **Nouveau en 1.0 : le remodelage** (fenêtres `GemRecyclingWindow*`, non traduites) : une gemme redevient une Gemme
  brute du même niveau, perd sa Qualité, et seulement si elle est taillable. Notes : proposé par l'Encapuchonné contre
  de l'or.
- L'outil ne limite pas le nombre de soutiens d'un groupe.

### 2.6 Compatibilité soutien ↔ aptitude

Colonnes : `AllowedActiveSkillTypes`, `ExcludedActiveSkillTypes` (expressions en notation polonaise inverse avec les
lignes OR/AND/NOT), `AddedActiveSkillTypes` (types ajoutés à l'aptitude modifiée), `AddedMinionActiveSkillTypes`,
`IgnoreMinionTypes`, `SupportsGemsOnly`, `CannotBeSupported`, `SupportWeaponRestrictions` (dans `GrantedEffects`) ;
`ActiveSkillTypes` + `MinionActiveSkillTypes` (dans `ActiveSkills`).

Sur les 579 soutiens disponibles (486 taillables + 93 Lignage) :

| Colonne | Soutiens concernés |
|---|---|
| types autorisés | 565 (dont 145 en expression avec opérateurs) ; 14 sans restriction |
| types exclus | 216 (dont 41 en expression) |
| types ajoutés | 94 (souvent des marqueurs `SupportedByX` pour l'exclusion mutuelle, `Duration` 29…) |
| `IgnoreMinionTypes` | 140 |
| `AddedMinionActiveSkillTypes` | 1 |
| `SupportWeaponRestrictions` | 4 : Piétinement, Lames affûtées, Lames de vent, Volée d'Hyrri |
| `SupportsGemsOnly` | 0 |

Aucune aptitude disponible n'a `CannotBeSupported`.

PoB (`CalcTools.canGrantedEffectSupportActiveSkill`, `CalcActiveSkill`) : teste aussi les **types de Créatures**
de l'aptitude (sauf si le soutien a `IgnoreMinionTypes`), ajoute les **types ajoutés par les autres soutiens** du
groupe en deux passes jusqu'à stabilité, et vérifie l'arme. Test sur les 579 × 291 = **168 489 couples** soutien ×
aptitude/Méta taillables : algorithme de l'outil 43 069 compatibles, algorithme PoB avec types de Créatures 44 809,
soit **1 740 couples refusés à tort par l'outil** (ex. Harmonie avec le feu → Réanimation en Zombie, squelettes).

**Types d'aptitude** : 16 types utilisés par l'outil 0.5 n'existent plus (Damage, Trappable, Mineable, Triggers,
MeleeSingleTarget, RequiresShield, SummonsAttackTotem, CanHaveMultipleOngoingSkillInstances, ModifiesNextSkill,
ManualCooldownConsumption, SupportedByGarukhan, ReservationBecomesCost, Trapped, RemoteMined, FrozenSpite,
RequiresBuckler) ; 108 sont nouveaux (Hit, ShieldSkill, ElementalStatus, Strike, TriggersOtherSkill, TriggeredByTrap,
ThrowsTrap, Runic, AppliesCoating, ReadiedStance…). Le code ne contient aucun nom de type : régénérer les données
suffit.

### 2.7 Limites d'enchâssement (textes du client)

| Règle | Texte FR officiel | Source |
|---|---|---|
| Une gemme par **Catégorie** de soutien **par aptitude** | « Vous ne pouvez pas avoir plusieurs copies de la même Catégorie de Gemme de soutien enchâssées en même temps. » ; « Les Gemmes de soutien de la même Catégorie ne peuvent pas être enchâssées simultanément dans la même aptitude, mais peuvent être utilisées pour modifier d'autres aptitudes. » ; erreur « Vous avez déjà {0} gemme de soutien de cette catégorie enchâssée dans cette aptitude. » | ClientStrings 888 et 8774, KeywordPopups 598 |
| Soutien utilisable sur plusieurs aptitudes | glossaire « Gemmes de soutien » : s'appliquent seulement à l'aptitude où elles sont enchâssées ; le texte EN ajoute « or for Supports that grant global benefits to persistent reservation Skills while active » (absent du FR) = les 22 soutiens `_c8` | KeywordPopups 191 |
| **Lignage : une seule copie sur tout le personnage** | « Vous ne pouvez Enchâsser qu'une seule copie d'une même Gemme de soutien de Lignage à travers l'ensemble de vos Aptitudes. » ; « Votre personnage utilise déjà cette Gemme de soutien » ; stat `lineage_support_gem_limit_+` (limite modifiable) | KeywordPopups 608, ClientStrings 7545 et 8437 |
| **Prérequis de Gemme de soutien** | « Chaque Gemme de soutien enchâssée entraîne un Prérequis d'Attributs cumulatif, généralement d'une valeur de cinq… » ; « Vous pouvez enchâsser une Gemme de soutien tous les 5 points de l'Attribut correspondant » | KeywordPopups 233, ClientStrings 7668, `SupportGems._c1` = 50 |
| **Limite de Gemmes d'aptitude kalguuriennes** | « Le nombre de Gemmes de soutien kalguuriennes que vous pouvez utiliser est limité par le niveau de votre personnage » : niveau 1+ : 1, 17+ : 2, 33+ : 3, 45+ : 4, 65+ : 5, 80+ : 6 (le titre dit « d'aptitude », le texte « de soutien ») | KeywordPopups 950, `KalguuranSupportGemLimitPerLevel` |

Gemmes kalguuriennes : 36 gemmes portent le tag `runeforged` (26 aptitudes dont 4 en double pour l'Infiltrateur, 1 Méta
« Éclats d'animus », 9 soutiens dont Conviction d'Olroth et Orgueil d'Olroth en Lignage) ; toutes de palier 0 ; elles existaient déjà en 0.5 et se
montent avec le Flux thaumaturgique.

### 2.8 Comparaison avec `src/core/gems-logic.mjs`

| Règle du jeu | Dans l'outil | Écart |
|---|---|---|
| 1re gemme = aptitude, soutiens ensuite | `checkSkills` le vérifie | OK |
| Une gemme par Catégorie par aptitude | `supportFamilies` (champ `gemFamily` de PoB, sinon nom sans chiffre romain) | OK ; en 1.0, prendre `SupportGems.Family[]` (7 soutiens ont 2 Catégories, 2 n'en ont aucune) |
| Types autorisés / exclus | `canSupport` : `matchExpr` sur `skillTypes` de l'aptitude ; évaluation identique à PoB (pile, vrai si une valeur vraie) | OK |
| Types de Créatures (`MinionActiveSkillTypes`, sauf `IgnoreMinionTypes`) | ignorés | **1 740 couples refusés à tort** |
| Types ajoutés par les autres soutiens (`AddedActiveSkillTypes`, `AddedMinionActiveSkillTypes`) | ignorés | un soutien qui rend l'aptitude compatible avec un autre n'est pas pris en compte |
| Restriction d'arme (4 soutiens) | ignorée | Piétinement, Lames affûtées, Lames de vent, Volée d'Hyrri |
| `CannotBeSupported`, `SupportsGemsOnly` | ignorés | aucun effet sur les gemmes disponibles aujourd'hui |
| Lignage : 1 copie par personnage | absent | à ajouter (à l'échelle du build) |
| Limite kalguurienne selon le niveau | absent | à ajouter |
| Prérequis d'attributs (+5 par soutien) | absent (seulement lu dans l'infobulle poe2db 0.5) | à calculer pour l'atelier de build (Acte 3) |
| Nombre de châsses (2 à 5) | absent | à ajouter (avertissement au-delà de 5 soutiens) |

---

## 3. Liste des gemmes 1.0

### 3.1 Classement

| Catégorie | Nombre | Repère |
|---|---|---|
| Gemmes d'aptitude taillables | 218 | palier > 0, `GemType` 0, sans Réservation (50 sont aussi conférées par un objet) |
| Gemmes d'Esprit taillables | 56 | palier > 0, `GemType` 0, Réservation > 0 |
| Gemmes Méta taillables | 17 | palier > 0, `GemType` 2 |
| Gemmes de soutien taillables | 486 | palier > 0, `GemType` 1 |
| Gemmes de soutien de Lignage | 93 | `SupportGems.IsLineage` (palier 0) |
| **Disponibles** | **870** | |
| Conférées par une ascendance | 94 | `PassiveSkills.GrantedSkill` des nœuds d'ascendance |
| Conférées seulement par un objet | 182 | `ModGrantedSkills`, `ItemInherentSkills` |
| Autres de palier 0 | 204 | 129 soutiens hors Lignage, 62 aptitudes, 13 Méta |
| Exclues | 142 | 94 `[DNT]`/`[UNUSED]`, 45 « Coming Soon », 3 « Playtest » |
| **Total `SkillGems`** | **1 492** | |

Recoupements : les listes de taille de poe2db donnent 486 soutiens et 231 + 60 = 291 aptitudes, exactement nos
paliers > 0 ; l'API d'échange compte 1 048 gemmes (dont 45 brutes) et inclut 109 des 129 soutiens de palier 0 hors
Lignage. Parmi ces 129 : 43 étaient taillables dans l'outil 0.5 (§ 3.6), 32 étaient déjà de palier 0, 48 n'étaient pas
dans l'outil, 6 sont kalguuriens.

### 3.2 Familles par classe (`SkillCraftingData`)

Une gemme de plusieurs familles compte dans chacune. « Aptitudes » inclut les Gemmes d'Esprit.

| Classe | `Id` | Famille (FR) | Aptitudes (dont Esprit) | Méta | Soutiens |
|---|---|---|---|---|---|
| Guerrier | Brute | Masse | 31 (8) | 1 | 128 |
| Moine | Monk | Bâton de combat | 25 (5) | 5 | 6 |
| Rôdeuse | Ranger | Arc | 33 (9) | 1 | 91 |
| Mercenaire | Mercenary | Arbalète | 32 (8) | 1 | 25 |
| Chasseresse | Huntress | Lance | 31 (8) | 1 | 30 |
| Magicienne | Sorceress | Élémentaire | 32 (8) | 3 | 103 |
| Sorcière | Witch | Occulte | 30 (11) | 4 | 32 |
| Druide | Druid | Primitif | 29 (10) | 4 | 26 |
| **Duelliste** | Gladiator | **Épée** | 31 (9) | 0 | 28 |
| **Ombre** | Assassin | **Dague & Piège** | 32 (8) | 1 | 15 |
| Maraudeur | Marauder | Hache | 0 | 0 | 6 |
| Templier | Templar | Fléau d'armes | 0 | 0 | 3 |

- `SkillGems.CraftingTypes` est une **liste** : 27 aptitudes/Esprit/Méta et 7 soutiens sont dans plusieurs familles
  (ex. Héraut du tonnerre : Bâton de combat + Arc + Arbalète + Lance ; Brutalité I : Masse + Hache).
- Seul changement de famille pour une gemme existante : Esprits enragés passe d'Élémentaire à Occulte (notes :
  « proposée sur la page Sorcière au lieu de Magicienne »).
- Maraudeur et Templier : familles présentes, sans aptitude (classes non jouables, cf. [04-arbre-passif.md](04-arbre-passif.md)).

### 3.3 Nouvelles gemmes par rapport à l'outil

Repères : `*` = nom FR pris dans `ActiveSkills` (l'objet gemme n'est pas traduit), `†` = nom FR pris sur une autre
gemme qui partage l'effet, *italique* = aucun nom FR dans le client.

#### Aptitudes, Gemmes d'Esprit et Gemmes Méta taillables (59)

| Nom FR | Nom EN | Type | Palier | Famille |
|---|---|---|---|---|
| Forge en fusion * | Molten Forge | Aptitude | 1 | Masse |
| Carreaux galvaniques | Galvanic Rounds | Aptitude | 5 | Arbalète |
| Éclats électrochoquants | Shockburst Shards | Aptitude | 9 | Arbalète |
| Rage sanguinaire * | Blood Rage | Aptitude | 7 | Lance |
| *Spirits of Solerai* | Spirits of Solerai | Esprit | 4 | Élémentaire |
| Adjonction spectrale | Bind Spectre | Aptitude | 7 | Occulte |
| Extraction d'âme * | Soul Extraction | Aptitude | 11 | Occulte |
| Balayage de sable | Sand Scour | Aptitude | 1 | Épée |
| Engagement | Engage | Aptitude | 1 | Épée |
| Lame ensanglantée | Bloodied Blade | Aptitude | 1 | Épée |
| Taillade chargée | Charged Slash | Aptitude | 1 | Épée |
| Entaille tellurique | Earthrend | Aptitude | 3 | Épée |
| Hémorragie | Haemorrhage | Aptitude | 3 | Épée |
| Intimidation * | Intimidate | Aptitude | 3 | Épée |
| Métal bouillonnant * | Seething Metal | Esprit | 4 | Épée |
| Parade arcanique * | Arcane Parry | Esprit | 4 | Épée |
| Perforation | Perforate | Aptitude | 5 | Épée |
| Plongée de lame | Blade Plunge | Aptitude | 5 | Épée |
| Ruée lacérante | Rending Dash | Aptitude | 5 | Épée |
| Cyclone | Cyclone | Aptitude | 7 | Épée |
| *Skewer* | Skewer | Aptitude | 7 | Épée |
| Vents tranchants * | Slicing Winds | Aptitude | 7 | Épée |
| Frappes résonnantes * | Echoing Strikes | Aptitude | 9 | Épée |
| *Gladiator's Prowess* | Gladiator's Prowess | Aptitude | 9 | Épée |
| Lame conductrice * | Blade Conduit | Aptitude | 9 | Épée |
| Éviscération * | Eviscerate | Aptitude | 11 | Épée |
| Tranche-monde * | Worldcutter | Aptitude | 11 | Épée |
| Pluie d'acier * | Rain of Steel | Aptitude | 13 | Épée |
| *Sandblast* | Sandblast | Aptitude | 13 | Épée |
| *Shock and Awe* | Shock and Awe | Aptitude | 13 | Épée |
| Couteaux éthérés | Ethereal Knives | Aptitude | 1 | Dague & Piège |
| Frappe de vipère | Viper Strike | Aptitude | 1 | Dague & Piège |
| Linceul | Shroud | Aptitude | 1 | Dague & Piège |
| Piège gelant | Freezing Trap | Aptitude | 1 | Dague & Piège |
| Lame de la nuit | Blade of Night | Aptitude | 3 | Dague & Piège |
| Piège percutant | Concussive Trap | Aptitude | 3 | Dague & Piège |
| Volée pestilentielle * | Pestilent Volley | Aptitude | 3 | Dague & Piège |
| Collecteur de débris * | Scrap Collector | Esprit | 4 | Dague & Piège |
| Tranchant dentelé * | Jagged Edge | Esprit | 4 | Dague & Piège |
| Assaut ombreux | Shadow Assault | Aptitude | 5 | Dague & Piège |
| Croc de cobra * | Cobra Lash | Aptitude | 5 | Dague & Piège |
| Murmures des damnés * | Whispers of the Damned | Aptitude | 5 | Dague & Piège |
| Piège incendiaire * | Fire Trap | Aptitude | 5 | Dague & Piège |
| Extraction ombreuse * | Shadow Extraction | Aptitude | 7 | Dague & Piège |
| Lames tourbillonnantes * | Whirling Blades | Aptitude | 7 | Dague & Piège |
| Piège de poison * | Poison Trap | Aptitude | 7 | Dague & Piège |
| Marché sinistre * | Grim Bargain | Esprit | 8 | Dague & Piège |
| Détonation * | Detonate | Aptitude | 9 | Dague & Piège |
| Duplicité * | Duplicity | Aptitude | 9 | Dague & Piège |
| Morsure de vipère * | Viper's Bite | Aptitude | 9 | Dague & Piège |
| Piège foudroyant * | Electrocution Trap | Aptitude | 9 | Dague & Piège |
| Piège du néant * | Null Trap | Aptitude | 11 | Dague & Piège |
| Plan de secours * | Contingency Plan | Aptitude | 11 | Dague & Piège |
| Vortex de lames * | Blade Vortex | Aptitude | 11 | Dague & Piège |
| Cauchemar | Nightmare | Aptitude | 13 | Dague & Piège |
| Éclipse * | Eclipse | Aptitude | 13 | Dague & Piège |
| Piège à dispersion * | Cluster Trap | Aptitude | 13 | Dague & Piège |
| *Weaver's Trap* | Weaver's Trap | Méta | 13 | Dague & Piège |
| Voile des ténèbres * | Cloak of Darkness | Esprit | 14 | Dague & Piège |

Adjonction spectrale existait déjà en 0.5 mais manquait à l'outil (absente de PoB v0.27.0) ; Cyclone porte le même nom
dans les deux langues. Déchirure d'âme (*Soulrend*), annoncée par les notes, est conférée par la base Bâton
déchirant : elle est rangée avec les aptitudes d'objet.

#### Gemmes de soutien taillables (82)

| Nom FR | Nom EN | Palier | Famille |
|---|---|---|---|
| *Stunforged* | Stunforged | 1 | Masse |
| Briser et Endurer | Break Endurance | 2 | Masse |
| Brise posture | Break Posture | 3 | Masse |
| Fureur écrasante | Overpowering Fury | 3 | Masse |
| Implosion d'armure | Armour Implosion | 3 | Masse |
| Flamme calcinante III | Searing Flame III | 4 | Masse |
| Amplification | Amplification | 2 | Arc |
| Foudroiement prolongé | Prolonged Electrocution | 3 | Arc |
| Durabilité II | Durability II | 4 | Arc |
| Tir spectral cadencé | Spectral Staggershot | 5 | Arc |
| Tir spectral jumelé | Spectral Twinshot | 5 | Arc |
| Cible facile | Sitting Duck | 3 | Arbalète |
| Combustion | Combustion | 3 | Arbalète + Lance |
| Détonation contrôlée | Planned Fuse | 5 | Arbalète |
| Fatalité inexorable | Imminent Doom | 1 | Élémentaire |
| Glace à fragmentation | Splintering Ice | 1 | Élémentaire |
| Verrouillage destructeur | Breaking Pin | 1 | Élémentaire |
| Pénétration élémentaire † | Elemental Penetration | 2 | Élémentaire |
| Inhibiteur d'infusions | Infusion Inhibitor | 2 | Élémentaire |
| Marionnettiste I | Puppet Master I | 2 | Élémentaire |
| Reliquats abondants I | Abundant Remnants I | 2 | Élémentaire |
| Verrouillage prolongé | Pinned | 2 | Élémentaire |
| Décomposition | Decay | 3 | Élémentaire |
| *Wasting Hex* | Wasting Hex | 3 | Élémentaire |
| Brasier ancestral | Ancestral Inferno | 4 | Élémentaire |
| Depuis les confins glacés | From the Icy Brink | 4 | Élémentaire |
| Inhibiteur de feu | Fire Inhibitor | 4 | Élémentaire |
| Inhibiteur de foudre | Lightning Inhibitor | 4 | Élémentaire |
| Inhibiteur de froid | Cold Inhibitor | 4 | Élémentaire |
| Marionnettiste II | Puppet Master II | 4 | Élémentaire |
| Reliquats abondants II | Abundant Remnants II | 4 | Élémentaire |
| Mana atmosphérique | Atmospheric Mana | 5 | Élémentaire |
| Tige conductrice | Grounding Rod | 3 | Occulte |
| Tempête grandissante | Growing Storm | 4 | Occulte |
| Bombardement lunaire | Lunar Bombardment | 2 | Primitif |
| Étincelles polaires | Polar Sparks | 4 | Primitif |
| Amélioration infernale | Infernal Empowerment | 1 | Épée |
| Carnage glorieux | Glorious Carnage | 1 | Épée |
| Démembrement I | Dismember I | 1 | Épée |
| Jaillissement de lames | Blade Eruption | 1 | Épée |
| Lame empalante I | Impaling Blade I | 1 | Épée |
| Lames galvanisantes I | Galvanising Blades I | 1 | Épée |
| Parade fracassante | Shattering Parry | 1 | Épée |
| Plaie béante | Open Wound | 1 | Épée |
| Sables abrasifs | Eroding Sands | 1 | Épée |
| Trempe | Quench | 1 | Épée |
| Vampirisme | Vampirism | 1 | Épée |
| Entaille | Gouge | 2 | Épée |
| Fureur sanguinaire | Bloodthirst | 2 | Épée |
| Lames affûtées | Sharpened Blades | 2 | Épée |
| Posture défensive | Defensive Stance | 2 | Épée |
| Surcanalisation | Overchannel | 2 | Épée |
| Tempête de sable | Sandstorm | 2 | Épée |
| Avantage ancestral | Ancestral Advantage | 3 | Épée |
| Démembrement II | Dismember II | 3 | Épée |
| Lame empalante II | Impaling Blade II | 3 | Épée |
| Lames galvanisantes II | Galvanising Blades II | 3 | Épée |
| Posture d'envergure | Cleaving Stance | 3 | Épée |
| Répit | Reprieve | 3 | Épée |
| Ravage sanglant | Blood Reave | 4 | Épée |
| *Sand and Death* | Sand and Death | 4 | Épée |
| Lame empalante III | Impaling Blade III | 5 | Épée |
| Lames de vent | Wind Blades | 5 | Épée |
| Plaie béante II | Open Wound II | 5 | Épée |
| Dissimulation | Conceal | 1 | Dague & Piège |
| Ombres instables | Volatile Shades | 1 | Dague & Piège |
| Ombres résistantes I | Resilient Shades I | 2 | Dague & Piège |
| Repli explosif | Explosive Retreat | 2 | Dague & Piège |
| *Chain Reaction* | Chain Reaction | 3 | Dague & Piège |
| *Cloud Of Vipers* | Cloud Of Vipers | 3 | Dague & Piège |
| Excision | Excision | 3 | Dague & Piège |
| Ombres enjôleuses | Beguiling Shades | 3 | Dague & Piège |
| *Calculated Traps* | Calculated Traps | 4 | Dague & Piège |
| *Deatheater* | Deatheater | 4 | Dague & Piège |
| *Multitrap* | Multitrap | 4 | Dague & Piège |
| Arachnobots | Skitterbots | 5 | Dague & Piège |
| *Dark Torture* | Dark Torture | 5 | Dague & Piège |
| *Inner Rage* | Inner Rage | 5 | Dague & Piège |
| Ombres résistantes II | Resilient Shades II | 5 | Dague & Piège |
| Fontaine de Colère | Font of Anger | 1 | Hache + Masse |
| Sol instable | Unstable Ground | 1 | Hache + Masse |
| Intensification totémique | Escalating Totems | 3 | Hache + Masse |

Par famille : Épée 28, Élémentaire 18, Dague & Piège 15, Masse 6, Arc 5, Hache + Masse 3, Occulte 2, Primitif 2,
Arbalète 2, Arbalète + Lance 1. Briser et Endurer et Brise posture sont absents de PoB v0.27.0. Étincelles polaires
(ex-*Empowered Sparks II*) manquait déjà à l'outil 0.5.

#### Gemmes de soutien de Lignage (14)

Appel d'Atziri (*Atziri's Call*), Dévotion de Sévira (*Sevira's Devotion*), Feu de Ngamahu (*Ngamahu's Fire*), Fierté
de Méginord (*Meginord's Pride*), Fléau du Grand loup (*Greatwolf's Bane*), Glas du Rêveur (*Dreamer's Knell*),
Gouverne de Viridi (*Viridi's Lead*), Hymne de Styrn (*Styrn's Anthem*), Malfaisance de Sévira (*Sevira's Malice*),
Malveillance de Soléraï (*Solerai's Spite*), Reproche de Sombrelangue (*Darktongue's Reproach*), Vent violent de
Lundara (*Lundara's Gale*), Volée d'Hyrri (*Hyrri's Draw*), Voracité de Silas (*Silas' Hunger*).

### 3.4 Gemmes renommées (56, même effet qu'en 0.5)

| 0.5 (FR) | 0.5 (EN) | 1.0 (FR) | 1.0 (EN) | Palier 0.5 → 1.0 |
|---|---|---|---|---|
| Accélération des projectiles I | Projectile Acceleration I | Accélération des projectiles | Projectile Acceleration | 1 → 1 |
| Accélération des projectiles II | Projectile Acceleration II | Déphasage | Phasing | 4 → 4 |
| Accélération des projectiles III | Projectile Acceleration III | Balistique | Ballistics | 5 → 0 (plus taillable) |
| Affliction fulgurante III | Swift Affliction III | Affliction aiguë | Acute Affliction | 5 → 5 |
| Ambroisie | Ambrosia | Ambroisie I | Ambrosia I | 2 → 2 |
| Archer mirage | Mirage Archer | Mirage projeté | Projected Mirage | 8 → 8 |
| Armement élémentaire III | Elemental Armament III | Confluence élémentaire | Elemental Confluence | 5 → 5 |
| Attaques rapides III | Rapid Attacks III | Attaques rapides frénétiques | Frantic Rapid Attacks | 5 → 0 (plus taillable) |
| Attisement des flammes | Fan The Flames | Attisement des flammes I | Fan The Flames I | 2 → 2 |
| Aveuglement I | Blind I | Attaque surprise | Surprise Attack | 2 → 2 |
| Aveuglement II | Blind II | Puissance aveuglante | Blinding Potency | 5 → 5 |
| Bris d'armure I | Armour Break I | Bris d'armure | Armour Break | 2 → 0 (plus taillable) |
| Brutalité III | Brutality III | Brutalité pure | Pure Brutality | 5 → 5 |
| Chargeur flambant neuf I | Fresh Clip I | Chargeur flambant neuf | Fresh Clip | 2 → 2 |
| Chargeur flambant neuf II | Fresh Clip II | Chargeur rapide | Rapid Clip | 4 → 4 |
| Conservation de munitions III | Ammo Conservation III | Conservation de munitions mesurée | Measured Ammo Conservation | 5 → 5 |
| Conspiration tourbillonnante | Spiraling Conspiracy | Conspiration tourbillonnante | Spiralling Conspiracy | aptitude d'objet (orthographe EN seulement) |
| Crescendo III | Crescendo III | Crescendo ancestral | Ancestral Crescendo | 5 → 5 |
| Critique inexorable I | Inexorable Critical I | Critique inexorable | Inexorable Critical | 3 → 0 (plus taillable) |
| Critique inexorable II | Inexorable Critical II | Critique inexorable assumée | Avowed Inexorable Critical | 4 → 0 (plus taillable) |
| Croissance accélérée II | Accelerated Growth II | Croissance maligne | Malignant Growth | 5 → 5 |
| Décélération des projectiles I | Projectile Deceleration I | Projectiles lourds I | Heavy Projectiles I | 1 → 1 |
| Décélération des projectiles II | Projectile Deceleration II | Projectiles lourds II | Heavy Projectiles II | 3 → 3 |
| Durabilité | Durability | Durabilité I | Durability I | 2 → 2 |
| Électrocution propagée | Shock Conduction | Électrocution propagée I | Shock Conduction I | 2 → 2 |
| Embuscade | Ambush | Exploitation des faiblesses | Find Weakness | 1 → 1 |
| Étincelles améliorées I | Empowered Sparks I | Étincelles chargées | Charged Sparks | 2 → 2 |
| Étourdissement III | Stun III | Étourdissement incessant | Relentless Stun | 5 → 5 |
| Exigences III | Bidding III | Volonté du maître | Master's Will | 5 → 5 |
| Flamme éternelle III | Eternal Flame III | Brasier | Inferno | 4 → 4 |
| Foudre vivante | Living Lightning | Foudre vivante I | Living Lightning I | 2 → 2 |
| Incantation rapide III | Rapid Casting III | Incantation rapide alternée | Shifting Rapid Casting | 5 → 5 |
| Inhibiteur | Inhibitor | Inhibiteur de charges | Charge Inhibitor | 2 → 2 |
| Ivresse meurtrière | Thrill of the Kill | Ivresse meurtrière I | Thrill of the Kill I | 1 → 1 |
| Magie pratique I | Practical Magic I | Magie pratique | Practical Magic | 3 → 3 |
| Marquage funeste | Mark for Death | Marquage funeste I | Mark for Death I | 2 → 2 |
| Marque de siphonnement | Mark of Siphoning | Marque de siphonnement I | Mark of Siphoning I | 1 → 1 |
| Nova de projectiles I | Nova Projectiles I | Nova de projectiles | Nova Projectiles | 2 → 2 |
| Nova de projectiles II | Nova Projectiles II | Nova déferlante | Burst Nova | 4 → 4 |
| Perspicacité de Morrigan | Morrigan's Insight | Clairvoyance de la Mórrigan | Mórrigan's Insight | Lignage |
| Prime I | Bounty I | Prime | Bounty | 2 → 2 |
| Refraction III | Refraction III | Soumission | Subjugation | 5 → 5 |
| Reliquats puissants I | Remnant Potency I | Puissance des Reliquats | Remnant Potency | 2 → 3 |
| Reliquats puissants II | Remnant Potency II | Résonance des Reliquats | Remnant Resonance | 3 → 5 |
| Rupture | Rupture | Fracture ouverte | Compound Fracture | 3 → 3 |
| Sacrilège I | Profanity I | Sacrilège | Profanity | 1 → 1 |
| Sacrilège II | Profanity II | Sacrilège omniprésent | Pervasive Profanity | 5 → 5 |
| Scinde-gel | Freezefork | Lamentation de Péché | Sin's Lament | Lignage |
| Serment d'Oisin | Oisin's Oath | Serment d'Oisín | Oisín's Oath | Lignage |
| Sol irrégulier I | Jagged Ground I | Sol irrégulier | Jagged Ground | 2 → 2 |
| Sol irrégulier II | Jagged Ground II | Sol tectonique | Tectonic Ground | 5 → 5 |
| Soulèvement I | Upheaval I | Soulèvement | Upheaval | 1 → 1 |
| Soulèvement II | Upheaval II | Soulèvement sismique | Seismic Upheaval | 5 → 5 |
| Surcharge | Overcharge | Suramplification | Overamplification | 4 → 4 |
| Transperce-flammes | Flamepierce | Ambition d'Innocence | Innocence's Ambition | Lignage |
| Verrouillage I | Pin I | Verrouillage | Pin | 1 → 1 |

Les séries « Accélération des projectiles I/II/III » ne sont pas fusionnées : chaque gemme garde son effet sous un
nouveau nom. Les notes annoncent « Conflux élémentaire » pour l'ex-Armement élémentaire III ; les données disent
**Confluence élémentaire** (*Elemental Confluence*) — Conflux élémentaire est une autre gemme (Esprit, palier 14).

### 3.5 Gemmes supprimées (5)

| 0.5 (FR) | 0.5 (EN) | Type | Palier 0.5 | Remplacée par |
|---|---|---|---|---|
| Carreaux électrochoquants | Shockburst Rounds | Aptitude | 11 | Carreaux galvaniques (palier 5) |
| Éclats galvaniques | Galvanic Shards | Aptitude | 5 | Éclats électrochoquants (palier 9) |
| Pénétration de la foudre | Lightning Penetration | Soutien | 2 | Pénétration élémentaire |
| Pénétration du feu I | Fire Penetration I | Soutien | 2 | Pénétration élémentaire |
| Pénétration du froid | Cold Penetration | Soutien | 2 | Pénétration élémentaire |

Les objets gemmes existent toujours (mêmes `BaseItemTypes`) mais pointent vers un nouvel effet : l'id outil change.
Pour les deux carreaux, les noms sont échangés entre les deux objets (cf. [03-nouveautes-1.0.md](03-nouveautes-1.0.md)).

### 3.6 Soutiens qui ne sont plus taillables (43)

Palier > 0 dans l'outil 0.5, palier 0 en 1.0 ; ils recoupent la liste « Can no longer be obtained » des notes :
Alignement III, Angle mort, Apex déchirant, Attaques rapides frénétiques, Atteinte, Balistique, Barbelés III, Barrière
crépitante, Bris d'armure, Bris d'armure II, Bris d'armure III, Catharsis, Compassion, Critique inexorable, Critique
inexorable assumée, Critiques névralgiques, Excision (*Excise*), Exécration, Fissures ramifiées I, Fissures ramifiées
II, Incision, Magie pratique II, Mélange, Pénétration du feu II, Poison I, Poison II, Poison III, Prime II, Puissance
des Reliquats III, Remontée I, Remontée II, Saignement I, Saignement II, Saignement III, Saignement IV, Sol tenace III,
Syzygie, Totems renforcés I, Totems renforcés II, Vélocité totémique III, Verrouillage II, Verrouillage III, Volatilité.

### 3.7 Palier modifié (17 gemmes existantes)

| Gemme (FR) | EN | Palier 0.5 → 1.0 |
|---|---|---|
| Carreaux à déflagration orageuse | Stormblast Bolts | 9 → 11 |
| Claquement | Snap | 5 → 3 |
| Faveur de l'alchimiste | Alchemist's Boon | 14 → 4 |
| Flèches à pointe de glace | Ice-Tipped Arrows | 5 → 9 |
| Orbe des orages | Orb of Storms | 3 → 5 |
| Tir de glace | Ice Shot | 9 → 5 |
| Avant-garde II | Vanguard II | 2 → 3 |
| Flamme calcinante I | Searing Flame I | 3 → 2 |
| Flamme calcinante II | Searing Flame II | 4 → 3 |
| Floraison calamiteuse | Hex Bloom | 3 → 2 |
| Hémocristaux | Haemocrystals | 3 → 2 |
| Malédiction intensifiée | Heightened Curse | 1 → 5 |
| Réarmement I | Rearm I | 3 → 1 |
| Reliquats altruistes | Selfless Remnants | 2 → 5 |
| Sol tenace II | Persistent Ground II | 3 → 5 |
| Puissance des Reliquats | Remnant Potency | 2 → 3 |
| Résonance des Reliquats | Remnant Resonance | 3 → 5 |

### 3.8 Aptitudes conférées par une ascendance (94)

Repérées par `PassiveSkills.GrantedSkill` sur les nœuds d'ascendance (toutes de palier 0). Nom FR en italique quand
seul l'anglais existe.

| Ascendance | Nb | Aptitudes |
|---|---|---|
| Acolyte de Chayula | 6 | Au cœur de la Brèche, Illusion du Néant, Archonte de Chayula, Héraut de Chayula *, Gardien de la flamme *, Voie du Rêveur * |
| Amazone | 1 | Éruption élémentaire |
| Artiste martial | 3 | Forme vide, Focalisation vide, Résonance vide |
| Assassin | 3 | Traqueur sanguinaire *, Dans les Ombres *, *Assassin's Mark* |
| Chaman | 1 | Apocalypse |
| Chasseur de sorcières | 1 | Égide magique |
| Chevalier | 11 | Invocation d'écuyer *, 3 ordres (« Ordre : {0} » : *Rapid Reposition*, *Bolstered Bulwark*, *Fervent Cry*), Char du libérateur *, Bannières maraketh, karuie, vaal, ézomyte, kalguurienne *, Lié par l'honneur * |
| Chronomancienne | 4 | Faille temporelle, Arrêt du temps, Réinitialisation temporelle, Agonie inévitable |
| Disciple de Varashta | 12 | Navira, le Dernier mirage ; Fracturation, Puits et Oasis de Navira ; Ruzhan, l'Épée ardente ; Manœuvre, Sentence et Fureur de Ruzhan ; Kélari, les Sables souillés ; Tromperie, Jugement et Malédiction de Kélari |
| Évocateur | 3 | Méditation, Avatar déchaîné, Manifestation élémentaire |
| Exploratrice | 5 | Concoctions explosive, fulminante, fracassante, acide, hémorragique |
| Forgeron de Kitava | 3 | Sort de feu au Toucher, Manifestation d'arme, Renforcement d'arme |
| Héraut de la guerre | 2 | Enveloppe de jade, Esprits ancestraux |
| Infernaliste | 7 | Mage démoniaque, Invocation de Molosse infernal, Forme démoniaque, Pactes de Beidat, de Ghorr, de K'Tash *, Pacte pyromantique * |
| Infiltrateur | 8 | Lignes telluriques *, Reliquats de Kalguur *, Fragments du passé *, Runes conductrices *, Prototype d'Izaro *, Bouc émissaire *, Pièges à fléchettes *, Chef-d'œuvre de Cadigan * |
| Légionnaire Serti | 1 | Barrière vertueuse |
| Liche abyssale | 1 | Apparition abyssale |
| Mage de sang | 4 | Exsanguination, Reliquats de Vie, Réserve de sang *, Domination * |
| Maître d'armes | 6 | Forge du Grand fondu *, *Conduit of the Stormy Seas*, *Tempest of the Snowy Peaks*, *Blood of the Arena*, *Sand of the Dunes*, *Blades of the Blackguard* |
| Marcheuse spirituelle | 3 | Ruée vivace, Protecteur sauvage, Munificence primitive |
| Oracle | 2 | Alignement du destin, Moment de vulnérabilité |
| Ritualiste | 3 | Sacrifice rituel, Furoncle de sang, Procession de la reine |
| Sagittaire | 2 | Tireur d'élite mirage, Tirs ciblés |
| Tacticien | 1 | Tir de soutien |
| Tisseuse d'orages | 1 | Tempête élémentaire |

`*` : l'objet gemme n'a pas de nom FR, le nom vient d'`ActiveSkills` (38 gemmes d'ascendance sans nom FR d'objet, 31
récupérables ainsi, dont les 3 ordres du Chevalier dont le nom contient `{0}`).

### 3.9 Écarts avec les notes de version (03)

| Notes | Données 1.0.0c |
|---|---|
| 84 nouveaux soutiens (13 Lignage + 71) | 96 nouveaux pour l'outil (82 + 14 Lignage) ; en plus des notes : *Stunforged*, Briser et Endurer, Brise posture, *Wasting Hex*, Étincelles polaires, *Chain Reaction*, *Cloud Of Vipers*, *Calculated Traps*, *Deatheater*, *Dark Torture*, *Inner Rage*, Appel d'Atziri, Glas du Rêveur, Hymne de Styrn |
| Ambition d'Innocence, Lamentation de Péché « ajoutées » | même effet que Transperce-flammes et Scinde-gel de la 0.5 : renommées |
| 57 nouvelles aptitudes | 59 taillables : + Carreaux galvaniques et Éclats électrochoquants (nouvel effet), + Adjonction spectrale (absente de l'outil) ; − Déchirure d'âme (aptitude d'objet) |
| Alignement I et II « retirées » | encore taillables (paliers 3 et 4) dans les données |
| Cerveau de Brutus, Brillance de Catha « retirées » | toujours marquées Lignage : à retirer des 93 si les notes ont raison |
| *Rapid Attacks III* retirée **et** renommée | les deux : renommée Attaques rapides frénétiques, palier 0 |

---

## 4. Textes français

### 4.1 Noms

Sur les 870 gemmes disponibles, **71 ont un nom FR identique à l'anglais** dans `BaseItemTypes` :

- **33 récupérables ailleurs** : 32 via `ActiveSkills.DisplayedName` (toutes les aptitudes marquées `*` ci-dessus) et
  Pénétration élémentaire via les anciens objets qui partagent son effet.
- **18 légitimes** (même mot en français, gemmes déjà là en 0.5) : Contagion, Rage I/II/III, Corrosion, Crescendo I/II,
  Attrition, Sacrifice, Berserk, Glacier, Extraction, Culmination I/II, Cadence, Verglas, Perfection, et Convalescence
  (l'aptitude est écrite « Convalesence » dans le client FR).
- **4 probablement légitimes** (nouvelles, mot existant en français) : Combustion, Amplification, Cyclone, Excision.
- **16 vraiment non traduites** : *Wasting Hex*, *Stunforged*, *Multitrap*, *Calculated Traps*, *Inner Rage*, *Dark
  Torture*, *Chain Reaction*, *Cloud Of Vipers*, *Sand and Death*, *Deatheater* (soutiens) ; *Gladiator's Prowess*,
  *Skewer*, *Shock and Awe*, *Sandblast*, *Spirits of Solerai* (aptitudes) ; *Weaver's Trap* (Méta).
- Aptitudes d'ascendance : 7 sans aucun nom FR (*Assassin's Mark*, 5 aptitudes du Maître d'armes, et Apocalypse qui
  est le même mot).
- Plusieurs noms FR ont une **espace finale** dans le client (« Rage sanguinaire␣ », « Décomposition␣ ») : à rogner.

### 4.2 Descriptions, Catégories, mots-clés

- **119 descriptions FR identiques à l'anglais** (surtout nouveaux soutiens et Lignages). Les descriptions FR présentes
  gardent les balises du glossaire (`[Knockback|Repoussant]`) : l'outil peut s'en servir pour souligner les termes.
- **Catégories de soutien** : 353 utilisées par les soutiens disponibles (144 regroupent au moins 2 gemmes) ; 63 ont
  un texte FR identique à l'anglais, dont une partie légitime (Rage, Inferno, Corrosion, Combustion, Crescendo, Glacier,
  Extraction, Culmination, Cadence, Verglas, Perfection, Fissures, Amplification) et une cinquantaine non traduites
  (*Boosted Strike*, *Infusion Inhibitor*, *Sharpened Blades*, *Elemental Penetration*…).
- **Mots-clés** : `GemTags` FR complet (72), sous la forme `[Fire|Feu]`.
- **Chaînes du remodelage** (« Gem Reshaping ») non traduites : pas encore de terme FR officiel.

### 4.3 Reconstruire l'infobulle depuis les descriptions de stats

Méthode testée (script jetable) : pour chaque jeu de stats d'une gemme, rassembler drapeaux (`ImplicitStats`),
constantes (`ConstantStats`), valeurs du niveau (`BaseResolvedValues` pour les `FloatStats`, `AdditionalStats`) — le
jeu de base étant fusionné dans les jeux additionnels —, puis les passer dans le fichier `.csd` de l'aptitude (chaîne
d'`include` : spécifique → `skill_stat_descriptions` → `active_skill_gem_stat_descriptions` → `stat_descriptions` ;
`gem_stat_descriptions` pour les soutiens), bloc `lang "French"`, en appliquant les fonctions de format (`negate`,
`divide_by_ten_1dp_if_required`, `milliseconds_to_seconds_2dp_if_required`, `per_minute_to_per_second`…).

| Test | Résultat |
|---|---|
| Nova de glace niveaux 1 et 20 | entièrement FR, valeurs justes (cf. § 1.3) ; jeu « Infusé de froid » : rayon 1,6 m, Sol frigorifiant 8 s, 448 à 672 |
| Brutalité I, Justesse I, Pénétration élémentaire | entièrement FR (« Les Aptitudes modifiées Pénètrent 30% des Résistances Élémentaires de l'Ennemi ») |
| Vortex de lames | presque tout en FR ; une ligne fausse (« every 540 seconds ») faute de la fonction `degrees_per_second_to_degrees_2dp_if_required` |
| Héraut de la cendre | une ligne retombe sur l'anglais |
| **Les 870 gemmes** (soutiens niveau 1, aptitudes niveau 20) | 2 760 lignes EN, 2 758 FR ; **199 lignes FR retombent sur l'anglais** sur 113 gemmes (≈ 7 %) ; **29 gemmes sans aucune ligne** (7 Créatures squelettiques, Illusion persistante, Adjonction spectrale, 3 Étendards, Inscription ardente, Mirage projeté, Appel d'Atziri, Hymne de Styrn, Lame empalante I à III, Répit, 7 pièges, Ombres instables, Repli explosif) |

Fonctions de format rencontrées et non gérées par le test : `one_hundred_divide_by_value`,
`multiplicative_damage_modifier`, `degrees_per_second_to_degrees_2dp_if_required`. Il en existe une cinquantaine ;
`Modules/StatDescriber.lua` de PoB sert de référence (il ne gère pas non plus la dernière).

### 4.4 Ce qui manque pour une infobulle complète

- **En-tête** à assembler : mots-clés (`GemTags` FR), Palier (ClientStrings « (Palier {0}) »), Niveau, Coût (`CostTypes`
  FR × `CostAmounts`), Temps d'incantation (`CastTime`), Chances de Touche critique (`SpellCritChance`/100),
  Multiplicateur de Coût, Réservation, Prérequis (niveau + formule d'attributs de PoB), arme requise
  (`ActiveSkillWeaponRequirement` → `ItemClasses` FR).
- **Description** avec balises du glossaire ; **effets de Qualité** (`GrantedEffectQualityStats`).
- **Jeux de stats** : titre FR via `GrantedEffectLabels` (« Caché » à masquer), lignes `table_only` à écarter, stats
  des Créatures (pour les squelettes, Adjonction spectrale…), pièges.
- **Format des nombres** : le test produit « 3.2 mètres » ; le client FR affiche bien un **point** (vérifié en jeu le 21/12, [06 § 7.1](06-objets.md)).
- Pour les 7 % de lignes sans texte FR et les 29 gemmes vides, garder poe2db en secours (ou l'anglais) jusqu'à un
  correctif du client.

---

## Ce qu'il faudra changer (Acte 2)

| Fichier | Aujourd'hui (0.5) | À faire pour la 1.0 |
|---|---|---|
| `scripts/data/gems.mjs` | lit `Gems.lua` + `Skills/*.lua` de PoB, puis les pages FR de poe2db (listes, infobulles FR et EN) ; `kind` déduit de la page poe2db ; `tier` = `g.Tier` de PoB ; famille par `GEM_CATEGORY_CLASS` ou devinée par l'arme (`WEAPON_CATEGORY`, `WEAPON_FR`) ; `classes` à un seul élément | Lire directement les tables (chaîne § 1.1). **Palier = `CraftingLevel`**. Type : `GemType` + Réservation + `SupportGems.IsLineage`. Familles = `CraftingTypes[]` → `SkillCraftingData` (liste, soutiens compris). Nom FR : `BaseItemTypes` FR → `ActiveSkills.DisplayedName` → autre objet du même effet, rogné. Mots-clés `GemTags` FR, arme requise via `ActiveSkillWeaponRequirement` → `ItemClasses` FR (supprimer `WEAPON_FR`). Nouveaux champs : `minionSkillTypes`, `addedSkillTypes`, `addedMinionSkillTypes`, `ignoreMinionTypes`, `weaponRestrictions`, Catégories (`Family[]` + texte FR), `lineage`, `kalguuran`, `globalPersistent` (`_c8`), Réservation / multiplicateurs par niveau, soutiens suggérés (`SkillGemSupports`), disponibilité (taillable / Lignage / ascendance / objet / plus obtenable). Infobulles générées depuis les `.csd` + en-tête, poe2db en secours. Garder l'id `Metadata/Items/Gems/SkillGem` + `GemEffects.Id`. Filtrer `[DNT]`, `[UNUSED]`, « Coming Soon », « Playtest » |
| `src/core/gems-logic.mjs` | `canSupport` : exclusions puis types requis, sur les types de base | Ajouter les types de Créatures (sauf `IgnoreMinionTypes`), les types ajoutés par les autres soutiens du groupe (deux passes comme PoB), la restriction d'arme, `CannotBeSupported` / `SupportsGemsOnly`. `checkSkills` : Catégories depuis les données ; nouvelles alertes Lignage (1 copie par build), limite kalguurienne selon le niveau, plus de 5 soutiens ; Prérequis d'attributs cumulés (pour l'atelier de l'Acte 3) |
| `web/src/gem-classes.js` | 8 classes dans `CLASS_CATEGORY` ; soutiens « communs à toutes les classes » | Ajouter `Duelist: 'Épée'` et `Shadow: 'Dague & Piège'` ; gérer plusieurs familles par gemme ; libellé des soutiens selon leur famille (avec la couleur en complément) |
| `web/src/library-sections.js` | sections par famille pour les aptitudes, soutiens par couleur | Classer aussi les soutiens par famille ; vérifier `TIER_LEVEL` (§ 2.1, niveau 1 et `MinLevelReq` + 1) |
| `scripts/data/francisation.mjs` (l. 155-200) | aptitudes d'ascendance devinées en lisant « Grants Skill: » dans les nœuds, aptitudes d'objet via le texte des uniques | Utiliser `PassiveSkills.GrantedSkill` + ascendance du nœud, `ModGrantedSkills`, `ItemInherentSkills` |
| `src/core/search-routes.mjs`, `web/src/panels/SkillsPanel.jsx` | filtre `kind` skill/spirit/meta/support/lineage ; `canSupport` | Garder les mêmes `kind` (calculés autrement) ; filtres par famille ; affichage « Palier » |
| Builds enregistrés | ids 0.5 | Signaler les 5 gemmes supprimées (§ 3.5) et les 43 plus taillables ; les 56 renommées gardent leur id |
| Traduction (après l'anglais) | — | Liste § 4.1 à suivre à chaque mise à jour du client (16 noms, 119 descriptions, ~50 Catégories) |

---

## Points non résolus

1. **Soutiens de palier 0 hors Lignage (129)** : les 43 de la § 3.6 sont confirmés « ne peut plus être obtenue » par
   les notes ; pour les 86 autres (anciens retraits, kalguuriens, *Mana Burst*, *Frenzied Slicing*…), aucune colonne
   ne dit s'ils s'obtiennent encore. poe2db en écarte 64, l'API d'échange en garde 109.
2. **`MinLevelReq` = table + 1** pour les aptitudes : niveau réellement exigé pour graver ou pour utiliser ? À voir en
   jeu (ex. une gemme de palier 3 : niveau 6 ou 7).
3. **Usage des familles de soutiens** dans l'Artisanat de gemmes : filtre d'affichage par classe ou vraie
   restriction ? L'option « Restrictions d'Artisanat de gemmes » (« Empêche de graver des gemmes que vous ne pourrez
   pas enchâsser ou que vous avez déjà enchâssées ») laisse penser à un simple filtre.
4. **Définition des Gemmes d'Esprit** : 60 (poe2db), 65 (Réservation > 0) ou 69 (mot-clé `persistent`) ; choix à faire
   pour le classement du wiki.
5. **Contradictions notes / données** : Alignement I et II (retirés selon les notes, taillables dans les données),
   Cerveau de Brutus et Brillance de Catha (retirés selon les notes, toujours Lignage).
6. **Soutiens à plusieurs niveaux** (15) : PoB les force à 1 niveau ; suivent-ils le niveau de l'aptitude modifiée
   (« Stats scale to parent gem level ») ?
7. ~~Format des nombres en FR~~ (point, vérifié en jeu) ; reste : rendu exact des 3 fonctions de format non gérées.
8. **PoB v0.27.0 incomplet** : Adjonction spectrale, Briser et Endurer, Brise posture absents ; ne plus dépendre de PoB
   pour la liste.
9. **Termes FR à venir** : remodelage des gemmes, 16 noms de gemmes, 7 aptitudes d'ascendance, ~50 Catégories ; à
   revérifier au prochain correctif du client.
10. **Obtention des gemmes kalguuriennes en 1.0** (36 gemmes `runeforged`, toutes de palier 0) : non documentée ici
    (cf. étape objets / wiki).
