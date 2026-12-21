# 1.7 — Données disponibles pour le wiki (1.0)

*Étape 1.7 du [plan](../PLAN.md), faite le 21/12/2026 sur les fichiers du jeu 1.0.0c. Les objets par acte et par
niveau sont traités dans [06-objets.md](06-objets.md) ; gemmes : [05-gemmes.md](05-gemmes.md) ; mécaniques :
[07-mecaniques.md](07-mecaniques.md).*

## En bref

- Les fichiers du jeu contiennent de quoi alimenter un wiki très complet, **en français officiel** : campagne
  (6 actes, zones, niveaux, boss), contenu de fin de jeu, monnaies, monstres, quêtes, glossaire avec liens entre
  définitions, textes d'ambiance, icônes.
- La campagne 1.0 compte **6 actes** (niv. 1 → 64), puis la fin de jeu (atlas, niv. 65 → 80). La ligue de lancement
  s'appelle **Conquerors of Wraeclast** : villages à défendre ou à attaquer pendant la campagne, villes ézomyte,
  maraketh et karuie, et leurs versions de fin de jeu.
- Le glossaire du jeu (`KeywordPopups`, 1 174 entrées) est écrit avec des liens internes `[Id|texte]` : un wiki peut
  en faire des liens cliquables directement (l'outil le fait déjà pour ses définitions).
- Le jeu fournit aussi des **aides à la recherche** : synonymes des gemmes (`SkillGemSearchTerms`, EN/FR) et
  options du filtre d'objets (`FilterSearchOptions`, EN/FR) — utiles pour la recherche « intelligente » de l'Acte 3.
- Chaque objet pointe vers son icône (`BaseItemTypes.ItemVisualIdentity` → `ItemVisualIdentity.DDSFile`,
  ex. `Art/2DItems/.../Sceptre01.dds`) : extractible depuis le jeu au lieu du relais poe2db actuel.

## Catalogue : ce que le wiki peut contenir

| Rubrique | Tables du jeu | Volume (1.0.0c) | FR | Remarque |
|---|---|---|---|---|
| Classes, ascendances | `Characters`, `Ascendancy`, `PassiveSkills` | 12 classes (10 jouables), 27 ascendances réelles | oui | voir 01 et 04 |
| Passifs (arbre) | `PassiveSkills` + arbre PoB | 5 443 nœuds | oui (sauf nœuds de quête) | |
| Gemmes | `SkillGems`, `ActiveSkills`, `SkillGemInfo` | 632 aptitudes, 717 soutiens, 49 méta-gemmes (classes d'objet) | en grande partie | voir 05 |
| Objets de base | `BaseItemTypes`, `ItemClasses` | ~2 000 équipements | oui | voir 06 |
| Uniques | `UniqueStashLayout`, `Words` + PoB | ~500 | noms oui | voir 06 |
| Affixes | `Mods`, `Stats` + descriptions de stats | 1 590 affixes d'objets | oui | voir 06 |
| Monnaies, présages, essences | `CurrencyItems`, `Essences`, `BaseItemTypes` | 461 monnaies empilables, 50 présages, 95 essences | oui | |
| Runes, cœurs d'âme, talismans | `SoulCores*` | 318 | oui | voir 06 |
| Zones et actes | `WorldAreas`, `Acts` | 558 zones (dont ~113 de campagne, 254 cartes) | oui | ci-dessous |
| Boss | `WorldAreas.Bosses_*`, `MonsterVarieties`, `StandaloneBosses` | 3 465 monstres, 78 boss « autonomes » | oui | |
| Quêtes et récompenses | `Quest`, `QuestRewards`, `QuestStaticRewards`, `PassiveSkillQuestStaticRewards` | 152 quêtes | oui (textes de quête de l'arbre non traduits) | voir 04 |
| Fin de jeu | `EndgameMaps`, `EndgameMapContent`, `AtlasPassiveSkillSubTrees`, `MapFragmentMods` | 238 cartes, 143 contenus, 6 arbres d'atlas | oui | ci-dessous |
| Glossaire | `KeywordPopups` | 1 174 termes | ~90 % | liens `[Id|texte]` |
| Lore | `FlavourText`, `Acts.Description`, `NPCTalk*` | 3 682 textes d'ambiance | oui | |
| PNJ | `NPCs`, `NPCShops` | 1 229 | oui | |

## Campagne (zones `G1_…` à `G6_` de `WorldAreas`)

| Acte | Zones | Niveaux | Ville | Quelques boss (noms FR officiels) |
|---|---|---|---|---|
| 1 | 18 | 1 → 15 | Campement de la Clairière | Le Meunier boursouflé, Le Roi de la Rouille, Draven le Préteur éternel, Comte Géonor |
| 2 | 23 | 16 → 32 | La Caravane des Arduras | Balbala la traîtresse, Kabala Reine de la constriction, Zalmarath le Colosse, Jamanra l'Abomination |
| 3 | 21 | 33 → 45 | Campement de la Ziggourat | Xyclucian la Chimère, Ignagduk la Sorcière de la Tourbière, La Reine des immondices, Doryani Thaumaturge royal |
| 4 | 23 | 46 → 53 | Marcheroi | La Bête aveugle, Le Grand Blanc, Yama le Blanc, Tavakai le Chef de tribu |
| 5 | 19 | 54 → 60 | La Cachette | Odyg le Sergent de la Garde, Thrax le Cyclope de Trarthus, Néron Pontife d'Utopie, Lumérius le Sauveur |
| 6 | 9 | 61 → 64 | Tout ce qu'il reste | Asala la Sekhema divine, Doryani le Prodigium, Tavakai le Ngakuramakoi, Oriana la Fracturée, La Bête |

Chaque zone a : niveau, ville ou non, point de passage, connexions, boss, monstres, écran de chargement. C'est
suffisant pour une page « Acte » (zones dans l'ordre, niveaux, boss, récompenses de quête) et pour relier les objets
aux actes (voir 06).

## Ligue « Conquerors of Wraeclast »

Zones `Conquerors_*` : pendant la campagne (Actes 1 et 2 : Hameau corrompu niv. 7, Cimetière pourpre niv. 8, Village
menacé niv. 13, Prison d'Ogham niv. 15, Caravane de bandits niv. 20, Place forte du clan du Serpent niv. 24, Temple
sacré niv. 28, Réservoir aride niv. 32…), trois villes de faction (Ville ézomyte, Ville maraketh, Ville karuie) et des
versions de fin de jeu niv. 65 (Colonie vulnérable, Village profané, Nécropole des nobles, Pénitencier fortifié…).
Tables associées : `ConquerorsFactions`, `ConquerorsRecruits`, `ConquerorsTroopTypes`, `ConquerorsCastleUpgrades`,
`ConquerorsMissions` (toutes traduites). Le détail du système est à prendre dans les notes de version
([03-nouveautes-1.0.md](03-nouveautes-1.0.md)).

## Fin de jeu

- **Atlas** : 238 cartes (`EndgameMaps`) ; contenus possibles sur une carte (`EndgameMapContent`) : Boss de Carte
  puissant, Brèche, Expédition, Délire, Rituel, Abysse, Balises vaal (Incursion), Irradiée, Envahie par les
  Abyssaux, Bête colossale…
- **Arbres d'atlas** : `PassiveSkillTrees` (Default, Atlas, EndgameMap, EndgameMapStandard…) et 6 sous-arbres
  (`AtlasPassiveSkillSubTrees`) : Brèche, Expédition, Délire, Rituel, Abysse, Incursion.
- Objets de fin de jeu : 148 fragments de carte, 61 objets d'amélioration de l'Atlas, 13 clés de la Finalité,
  8 tablettes, 26 pierres de Brèche.

## Pour la recherche du wiki (Acte 3)

- `SkillGemSearchTerms` : mots de recherche des gemmes (« Strength » → « Force »…).
- `FilterSearchOptions` (246, FR à 83 %) : options du filtre d'objets du jeu (Vie, résistances…), regroupées.
- `KeywordPopups` : termes + définitions ; synonymes à compléter par la liste `JARGON` déjà présente dans l'outil
  (`src/server/glossary.mjs`, ex. « shock » → Électrocution).
- Pour « mon personnage » : attributs de départ (`Characters`), attributs requis des objets (`AttributeRequirements`),
  familles de gemmes par classe (voir 05), armes utilisables par les aptitudes (`ActiveSkillWeaponRequirement`).

## Points d'attention

- Beaucoup de lignes internes à filtrer : `[DNT]`, `[DNT-UNUSED]`, zones de test (`BlackTest`, `Design`,
  `Programming`), contenus de PoE1 restés dans les données (Casse, Delve, Panthéon…), cachettes.
- Les numéros d'acte des données ne correspondent pas tous à la campagne (Acte 10 = fin de jeu, 11 à 13 = villes de
  la ligue) : se fier aux préfixes d'identifiant (`G1_`…`G6_`).
- Volume : le wiki devra charger ses rubriques à la demande (un fichier par rubrique et par langue).
