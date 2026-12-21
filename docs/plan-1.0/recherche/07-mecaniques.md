# 1.6 — Mécaniques et moteur de calcul (1.0)

*Étape 1.6 du [plan](../PLAN.md), faite le 21/12/2026 : formules, ordre de calcul et données du futur moteur de la
feuille de personnage en temps réel (Acte 3 : A1, A2, A5), d'après **Path of Building PoE2 0.27.0** et les fichiers du
jeu **1.0.0c**. Changements officiels de la 1.0 : [03](03-nouveautes-1.0.md).*

**Conventions**
- `PoB/` = `sources/PathOfBuilding-PoE2/src/` ; `jeu/` = `sources/jeu-1.0.0c/tables/English/` (même ligne dans
  `French/`). « Glossaire » = table `KeywordPopups` du jeu (définitions officielles, termes FR officiels).
- Dans les formules : `BASE` = somme des valeurs plates ; `inc` = somme des « augmenté(e)s / réduit(e)s » en % ;
  `more` = produit des `(1 + v/100)` de tous les « davantage / moins » ; `round` = arrondi, `floor` = partie entière.
- Les noms entre accents graves (`Life`, `EvadeChance`…) sont les noms internes de PoB, à garder dans le code.

## En bref

- **Le jeu ne livre pas ses formules**, seulement des constantes (`GameConstants`, `Metadata/Characters/Character.ot`,
  tables de monstres par niveau) et le glossaire. Les formules viennent de PoB. Elles concordent avec le glossaire
  1.0 partout où on a pu comparer (2 écarts mineurs, voir « Points non résolus »).
- **Modèle de PoB** : chaque effet devient un modificateur `{nom, type, valeur, drapeaux, conditions}`, avec les types
  BASE, INC, MORE, FLAG, OVERRIDE, LIST, MAX. Toute statistique vaut `BASE × (1 + inc/100) × more`. C'est ce
  modèle qu'il faut reprendre.
- **PoB lit les passifs et les objets par le texte anglais** (`ModParser`, 7 623 lignes) et **les gemmes par
  identifiant de stat** (`SkillStatMap`, 1 053 stats).
  - Le texte couvre **86,7 %** des lignes de l'arbre 1.0 (85 % des nœuds entièrement compris).
  - `SkillStatMap` ne couvre que **10 %** des 1 594 identifiants de stat des passifs et **30 %** des 260 des affixes.
  - Il faut donc **construire nous-mêmes** la table « identifiant de stat → modificateurs », à partir de ce que PoB
    sait lire.
- **Personnage de base 1.0**, identique pour les 12 classes sauf les attributs de départ :
  - Vie = 12 × niveau + 16 + 2 × Force ; Mana = 4 × niveau + 30 + 2 × Intelligence ;
  - Précision = 6 × (niveau − 1) + 6 × Dextérité ; Évasion de base 7 ;
  - Bonus de Dégâts critiques +100 % ; Esprit 0 (il vient des nœuds de quête, des objets et des passifs).
- **Pénalité de résistance : elle dépend du niveau de zone** : 0 % jusqu'au niveau 15, puis −10 % par palier, jusqu'à
  −60 % dès le niveau 65 (table `ResistancePenaltyPerAreaLevel`).
  - La ligne « −30 % après une scène de l'Acte 3 » de `QuestStaticRewards` est un reste de **Path of Exile Mobile**
    (préfixe `PoEM_`). Elle n'est **pas appliquée** en PoE2, ce qui corrige [04](04-arbre-passif.md).
- **Défenses** :
  - Armure : `A / (A + 10 × dégâts)`, plafond 90 % ;
  - Évasion contre la Précision ennemie : `1 − 0,95 E / (E + 4 P)`, plafond 95 % ;
  - Déviation : 40 % des dégâts évités ;
  - Blocage : maximum 50 % de base, plafond 90 % ;
  - Résistances : maximum 75 %, plafond 90 %, plancher −200 %.
- **Dégâts au Toucher**, dans cet ordre : base de l'arme ou de l'aptitude, dégâts ajoutés, Conversion des Dégâts
  (celle de l'aptitude d'abord, sans héritage des modificateurs du type d'origine), augmenté, davantage, Touche
  critique, vitesse, chance de toucher, puis Résistances, Pénétration et Exposition de l'ennemi.
- **Changements 1.0 qui touchent les formules** :
  - Saignement 30 %/s pendant 8 s, Poison 4 s, Embrasement 5 s ;
  - Exposition −30 %, réduite selon la rareté du monstre ;
  - Sensibilité aux critiques en Chances *totales* ; Armure complètement brisée +25 % ;
  - Flétrissure = dégâts sur la durée subis ; Temps d'attaque supplémentaire.
  - Défenses et attributs ne changent pas. **Plusieurs valeurs du skill expert (0.5) sont périmées.**
- **D1 : moteur maison en JS** qui reprend le modèle de modificateurs de PoB (licence MIT).
  - La correspondance stat → modificateurs est **pré-calculée hors ligne** par PoB lui-même, au moment de
    `npm run data`.
  - PoB natif (LuaJIT) sert d'**oracle de tests**.
  - Faire tourner le Lua de PoB dans le navigateur est écarté : dialecte Lua maison, environ 35 fois plus lent que le
    JS, 33,5 Mo de Lua à charger.
- **Étapes** : v1 feuille défensive (A2), v2 dégâts au Toucher de l'aptitude principale (A5), v3 Altérations,
  Étourdissement, points de vie effectifs et Créatures.

---

## 1. Le modèle de statistiques

### 1.1 Dans le jeu : identifiants de stat

Tout ce qui modifie un personnage est une liste de couples (identifiant de stat, valeur) :

| Source | Table et colonnes |
|---|---|
| Passifs | `PassiveSkills.Stats` + `Stat1Value` à `Stat5Value` |
| Affixes, implicites, runes | `Mods.Stat1` à `Stat8` avec leurs plages de valeurs |
| Gemmes, par niveau | `GrantedEffectStatSetsPerLevel` (`BaseResolvedValues`, `AdditionalStats`, `FloatStats`…) |
| Récompenses de quête | `QuestStaticRewards.RewardStats` / `RewardStatsValues` |

Les textes affichés (EN et FR) sont générés depuis ces stats par les descriptions de stat
(`sources/jeu-1.0.0c/fichiers/data/statdescriptions/*.csd`).

La table `Stats` (30 151 lignes) dit si une stat est **locale** (`IsLocal`, `IsWeaponLocal`), c'est-à-dire si elle
modifie l'objet lui-même (dégâts de l'arme, Armure du casque) et pas le personnage. Elle dit aussi si la stat est
virtuelle (`IsVirtual`).

**Ce que le jeu ne dit pas** : ce que *fait* chaque stat. `ContextFlags` est vide pour toutes les stats de dégâts
testées (`spell_damage_+%`, `bow_damage_+%`…) ; ce câblage est dans l'exécutable. Les noms suivent des conventions
utiles, sans couvrir le « sujet » de la stat :

| Suffixe ou préfixe | Sens | Exemple |
|---|---|---|
| `_+%` | augmenté / réduit | `evasion_rating_+%` |
| `_+%_final` | davantage / moins | — |
| `base_…` ou sans suffixe | valeur plate | `base_maximum_life` |
| `local_…` | stat locale à l'objet | `local_physical_damage_+%` |

### 1.2 Dans PoB : le modificateur

Un modificateur PoB (`PoB/Classes/ModStore.lua`, `ModDB.lua`, `ModList.lua`, 2 081 lignes en tout) :

```
{ name = "Life", type = "INC", value = 8, flags = 0, keywordFlags = 0, <conditions…> }
```

**Types**

| Type | Rôle |
|---|---|
| `BASE` | valeur plate |
| `INC` | augmenté / réduit |
| `MORE` | davantage / moins |
| `FLAG` | vrai / faux, par exemple une clé de voûte |
| `OVERRIDE` | impose une valeur |
| `LIST` | données structurées |
| `MAX` | maximum |

**Calcul** : `calcLib.val(nom) = Sum(BASE) × (1 + Sum(INC)/100) × More(MORE)`, où `More = Π(1 + v/100)`.

**Drapeaux**
- `ModFlag` est un masque de 64 bits : Attaque, Sort, Toucher, Dégâts sur la durée, Mêlée, Zone d'effet,
  Projectile, Altération, et un bit par type d'arme (`PoB/Modules/Data.lua:621-643`).
- Un modificateur s'applique si **tous** ses drapeaux sont présents dans le contexte : `band(cfg.flags, mod.flags)
  == mod.flags`.
- `KeywordFlag` (32 bits) s'applique si **un** des mots-clés correspond, sauf avec `MatchAll`.

**Conditions** (les « tags »)
- `Condition` (par exemple « à Vie basse »), `ActorCondition` (ennemi, parent) ;
- `Multiplier` (« par charge de frénésie », avec un `base` possible : `valeur × n + base`), `MultiplierThreshold` ;
- `PerStat` (« par 10 Force »), `PercentStat`, `StatThreshold` ;
- `SkillType`, `SkillName`, `SkillId`, `SlotName`, `SocketedIn`, `ItemCondition`, `GemTag`, `MonsterTag` ;
- `Limit`, `DistanceRamp`, `ModFlagOr`, `KeywordFlagAnd`, `SkillPart`.

**Conséquence pour nous** : une stat du jeu ne donne pas forcément un modificateur. Elle peut en donner zéro (stat
d'affichage), un, ou plusieurs avec des conditions. Par exemple, une seule ligne peut donner des Résistances
élémentaires *par* charge d'Endurance *si* on a Bloqué récemment.

### 1.3 Comment PoB obtient les modificateurs

| Source | Méthode PoB | Fichiers | Taille |
|---|---|---|---|
| Passifs de l'arbre | texte anglais → `ModParser` | `PoB/Modules/ModParser.lua` | 7 623 lignes |
| Objets (affixes, uniques, runes) | texte anglais → `ModParser` | idem | idem |
| Cache des textes déjà lus | texte → modificateurs | `PoB/Data/ModCache.lua` | 12 411 entrées (10 328 avec modificateurs) |
| Gemmes (aptitudes, soutiens) | **identifiant de stat** → `SkillStatMap` | `PoB/Data/SkillStatMap.lua` + `PoB/Data/Skills/*.lua` | 1 053 stats |
| Personnage de base | constantes codées | `PoB/Modules/CalcSetup.lua:26-112`, `962-1036` | — |

`ModParser` repose sur de grandes tables d'expressions :

| Table | Taille | Contenu |
|---|---|---|
| `modNameList` | ~820 lignes | « maximum life » → `Life` |
| `modFlagList` / `preFlagList` | — | « with bows », « spells deal » → drapeaux |
| `modTagList` | ~880 lignes | « while on low life », « per frenzy charge » → conditions |
| `specialModList` | ~4 200 lignes | clés de voûte et lignes particulières |

`SkillStatMap` est une pure table de données : une fonction `return function(mod, flag, skill) return {…}`, sans
logique. Elle se convertit en JSON sans difficulté.

### 1.4 Couverture mesurée (scripts temporaires, arbre `1_0` de PoB et tables 1.0.0c)

| Ensemble | Éléments | Couvert par `SkillStatMap` (identifiant de stat) | Couvert par le texte (`ModCache`) |
|---|---|---|---|
| Passifs de l'arbre 1.0 | 5 443 nœuds, 1 594 identifiants de stat distincts | 162 stats (10 %), 32 % des occurrences | 5 708 / 6 585 lignes entièrement lues (**86,7 %**) ; 411 lues en partie, 444 non lues, 22 absentes du cache |
| Nœuds de l'arbre | 4 896 avec effet | — | 4 182 entièrement compris (**85 %**) |
| Affixes d'objets (poids > 0) | 1 590 affixes, 260 identifiants de stat | 78 stats (30 %), 25 % des occurrences | à mesurer, voir le passage par `ModParser` en D1 |

**Concentration des stats** : peu de stats font l'essentiel des occurrences.

| Part des occurrences couverte | Passifs : stats nécessaires | Affixes : stats nécessaires |
|---|---|---|
| 50 % | 98 | 43 |
| 80 % | 464 | 122 |
| 90 % | 949 | 162 |
| 95 % | 1 272 | 196 |
| 99 % | 1 530 | 241 |

Sur les passifs, 978 stats n'apparaissent qu'une fois : ce sont les notables et les clés de voûte.

Points à retenir sur la couverture :
- **Stat la plus fréquente** : `display_passive_attribute_text`, le petit passif « +5 à un attribut au choix ». Elle ne
  se traduit pas en modificateur : l'effet dépend du **choix enregistré dans le build** (l'outil le gère déjà avec
  `choisir_attributs`).
- Les lignes non lues par PoB sont surtout des mécaniques rares (déclenchements, effets d'Ombres, de Ténèbres…).
- **Conclusion** : une table écrite à la main ne suffit pas. Il faut un **dictionnaire généré**, plus quelques
  dizaines d'entrées manuelles pour le reste.

---

## 2. Le personnage de base

### 2.1 Classe et niveau

Les 12 classes de la table `Characters` ont la même Vie et Mana de base (`BaseMaxLife` 16, `BaseMaxMana` 30) et la
même vitesse à Mains nues (`WeaponSpeed` 606 ms, soit 1,65 attaque par seconde). Seuls les attributs de départ
changent :

| Classe | Force | Dextérité | Intelligence |
|---|---|---|---|
| Guerrier (et Maraudeur) | 15 | 7 | 7 |
| Magicienne (et Sorcière) | 7 | 7 | 15 |
| Chasseresse (et Rôdeuse) | 7 | 15 | 7 |
| Mercenaire, Duelliste | 11 | 11 | 7 |
| Moine, Ombre | 7 | 11 | 11 |
| Druide (et Templier) | 11 | 7 | 11 |

Modificateurs de base ajoutés par PoB (`PoB/Modules/CalcSetup.lua:962-1036`). Les constantes viennent du fichier
`Metadata/Characters/Character.ot`, recopié dans `PoB/Data/Misc.lua` (`data.characterConstants`) :

| Statistique | Formule | Source |
|---|---|---|
| Vie | `BASE 12 × niveau + 16`, puis +2 par point de Force | `CalcSetup.lua:971`, `CalcPerform.lua:701-708` ; `life_per_level` = 12 |
| Mana | `BASE 4 × niveau + 30`, puis +2 par point d'Intelligence | `CalcSetup.lua:972`, `CalcPerform.lua:715-718` ; `mana_per_level` = 4 |
| Précision | `6 × niveau − 6`, puis +6 par point de Dextérité | `CalcSetup.lua:979`, `CalcPerform.lua:710-713` |
| Score d'Évasion | `BASE 7` | `CalcSetup.lua:978` ; `base_evasion_rating` = 7 |
| Esprit | `BASE 0` (voir 2.3) | `CalcSetup.lua:975` |
| Bonus de Dégâts critiques | +100 % | `CalcSetup.lua:980` ; `base_critical_hit_damage_bonus` = 100 |
| Résistances Feu / Froid / Foudre | `BASE` = pénalité de zone (0 à −60, défaut −60) | `CalcSetup.lua:982-984` |
| Résistance au Chaos | 0 | — |
| Résistances maximales | 75 (`base_maximum_all_resistances_%`), plafond 90 | `CalcSetup.lua:26-112` |
| Blocage maximal | 50 (`BaseBlockChanceMax`), plafond 90 | idem |
| Régénération de Mana | 4 % de la Mana maximale par seconde (`character_inherent_mana_regeneration_rate_per_minute_%` = 240) | idem |
| Charges d'Endurance, de frénésie, de Puissance | 3 maximum chacune, 15 s, **aucun effet propre** (glossaire « Charges ») | idem |
| Rage | 30 maximum, 1 % davantage de dégâts d'Attaque par point (glossaire) | `BaseMaximumRage` = 30 |
| Seuil d'Altération élémentaire | `BASE 50 % de la Vie` (`PercentStat Life`) | `CalcSetup.lua`, `initModDB` |
| Seuil d'Étourdissement | la Vie | `CalcDefence.lua:2715-2745` |
| Chances de Touche critique | plafond 100 | `initModDB` |
| Présence | rayon de 4 m (`base_presence_radius` = 40, en dixièmes de mètre) | glossaire « Présence » |

### 2.2 Attributs

Effets (`PoB/Modules/CalcPerform.lua:690-720`, identiques au glossaire 1.0) :

| Attribut | Effet propre |
|---|---|
| Force | +2 Vie par point |
| Dextérité | +6 Précision par point |
| Intelligence | +2 Mana par point |

Les attributs n'ont **aucun autre effet** (ni Évasion, ni Bouclier d'énergie, ni dégâts), sauf mention explicite.

Variantes :
- `HalvesLifeFromStrength` : 1 Vie par point de Force ;
- `DoubledInherentAttributeBonuses` : bonus doublés ;
- `NoAttributeBonuses` : aucun bonus.

Calcul (`CalcPerform.lua:433-463`) : `attribut = max(round(BASE × (1 + inc/100) × more), 0)`. Il est fait **deux
fois** de suite, pour que les modificateurs qui dépendent d'un attribut et en donnent un autre se stabilisent.

Les attributs requis par les objets et les gemmes sont vérifiés ensuite (`CalcPerform.lua:2124`). La feuille doit
signaler un objet ou une gemme inutilisable.

### 2.3 Esprit et autres gains de campagne

- **L'Esprit vient de trois sources** :
  - les nœuds de quête de l'arbre : +30 (Acte 1), +30 (Acte 3), +40 (Acte 5), +10 (Marcheroi), voir
    [04](04-arbre-passif.md) ;
  - les objets : Sceptres, Lance de frappe, `item.spiritValue`, `CalcSetup.lua:1761` ;
  - les passifs.
- Il est calculé avec la Vie et la Mana (`CalcDefence.lua:74-133`), avec un **minimum de 0** depuis PoB 0.27.
- **L'Esprit dépend de l'Ensemble d'armes** (glossaire « Esprit ») : sceptre équipé dans un seul ensemble, passifs
  d'Ensemble d'armes. La feuille doit donc être calculée **par Ensemble d'armes actif**.
- **Réservation** (`CalcDefence.lua:177-300`) :
  - `réservé = max(round(base × multiplicateur des soutiens × (1 + inc/100) × more / (1 + efficacité/100) /
    efficacitéDavantage), 0)` ;
  - `base` = `spiritReservationFlat` de la gemme au niveau voulu ;
  - multiplicateur des soutiens = `ReservationMultiplier`, en MORE (`CalcActiveSkill.lua:796-797`, `876-877`).
- **Autres récompenses de quête** :
  - Dans l'arbre en 1.0 (`PassiveSkillQuestStaticRewards`, déjà traité par [04](04-arbre-passif.md)) : +5 % à toutes
    les Résistances élémentaires, 5 % de Vie et de Mana maximales, entre autres.
  - Hors arbre (`QuestStaticRewards`) : +10 Vie, 5 % de Vie maximale, +10 Force, 10 % de zone d'effet, +5 % de
    Résistance au Chaos, Points de Talent d'Ensemble d'armes.
  - Les bénédictions de Qimah sont **retirées** en 1.0 ([03](03-nouveautes-1.0.md)).
  - L'outil devra demander **l'avancement dans la campagne** pour les ajouter.

### 2.4 Pénalité de résistance : par niveau de zone

**Table officielle 1.0** (`jeu/ResistancePenaltyPerAreaLevel`, 100 lignes, colonnes `AreaLevel`, `Penalty`) :

| Niveau de zone | Pénalité (Feu, Froid, Foudre) | Moment de la campagne |
|---|---|---|
| 1 à 15 | 0 % | Acte 1 |
| 16 à 32 | −10 % | Acte 2 |
| 33 à 44 | −20 % | Acte 3 |
| 45 à 53 | −30 % | fin de l'Acte 3, Acte 4 |
| 54 à 59 | −40 % | Acte 5 |
| 60 à 64 | −50 % | fin de l'Acte 5, Acte 6 |
| 65 et plus | **−60 %** | fin de jeu |

- **PoB 0.27** propose la même échelle dans l'onglet Configuration (`PoB/Modules/ConfigOptions.lua:43`) : Acte 1 = 0,
  Acte 2 = −10 … Acte 6 = −50, fin de jeu = −60 (valeur par défaut).
- **La Résistance au Chaos n'a pas de pénalité.**
- Le glossaire dit seulement : « Your Elemental Resistances are lowered as you progress through the game ».

**La ligne « −30 % à l'Acte 3 » n'existe pas en PoE2.** `jeu/QuestStaticRewards` contient bien
`PoEM_ACT3_CutsceneComplete` avec `base_resist_all_elements_% = −30` et `base_chaos_damage_resistance_% = −30`. Le
message associé (`KitavaWeaken1`, en FR « L'affliction cruelle de Kitava vous a affaibli de façon permanente… ») est
celui de Path of Exile 1. Trois raisons de l'écarter :
- `QuestFlags` contient **454 drapeaux `PoEM_*`**, tous liés à l'histoire de *Path of Exile Mobile* (Zana enfant,
  Valdo…) ;
- PoB ne l'applique pas ;
- la pénalité de −60 % en fin de jeu est déjà atteinte par la seule table de zone.

[04](04-arbre-passif.md) l'annonçait comme réelle : c'est à corriger à la synthèse (1.8). La seule vérification
restante, en jeu, est dans « Points non résolus ».

**Pour l'outil** :
- un sélecteur « Acte / fin de jeu », **par défaut sur la fin de jeu (−60 %)** comme PoB ;
- afficher la Résistance et la Résistance totale, au format du jeu « 75 % (112 %) »
  (`CharacterPanelDescriptionModes` « Resistance »).

---

## 3. Défenses

Toutes les références sont dans `PoB/Modules/CalcDefence.lua` (4 384 lignes), sauf mention.

### 3.1 Vie, Mana, Bouclier d'énergie, Esprit

**Réserves** (`doActorLifeManaSpirit`, l. 74-133) :
- `réserve = round((BASE × (1 − conversion/100) + gains) × (1 + inc/100) × more + total ajouté)`, minimum 1 (Esprit :
  minimum 0).
- *Inoculation du Chaos* : Vie = 1.
- Les conversions et les « gain » (Vie → Bouclier d'énergie, Bouclier d'énergie → Mana…) sont lus avant.
- Vie non réservée = Vie − réservation (même chose pour la Mana et l'Esprit).

**Défenses primaires** : d'abord dans l'objet, puis au niveau du personnage.

Dans l'objet (`PoB/Classes/Item.lua:2800-2841`), Q = qualité (maximum **50 %** en 1.0) :
- Armure = `round((base + plat local) × (1 + (inc local + inc « Défenses » local)/100) × (1 + Q/100))` ;
- même formule pour l'Évasion et le Bouclier d'énergie, avec les hybrides (« Armure et Évasion »…) ;
- Blocage d'un bouclier = `floor((base + plat local) × (1 + inc local/100))` ;
- Esprit d'une arme = `round(base × (1 + inc local/100))` (l. 2731).
- Dégâts physiques d'une arme = `round((base + plat local) × (1 + inc local/100) × (1 + Q/100))` : la qualité est un
  multiplicateur à part. **Vérifié en jeu** sur un vrai objet ([06 § 7.2](06-objets.md#72-recoupement-avec-les-données)).

Au niveau du personnage (l. 1202-1471) :
- pour chaque emplacement, la valeur de l'objet est multipliée par les modificateurs propres à l'emplacement (par
  exemple « Armure du bouclier augmentée ») ;
- on ajoute les valeurs plates globales ;
- on applique `inc` et `more` globaux. `Armour` reçoit aussi `ArmourAndEvasion` et `Defences` ; `EnergyShield` reçoit
  `Defences` ;
- les conversions et gains entre Armure, Évasion, Bouclier d'énergie, Vie et Mana sont appliqués ;
- résultat arrondi, minimum 0 (l. 1463-1471).

### 3.2 Résistances (l. 862-1004)

```
total     = trunc(BASE(type + Élémentaire) × max(1 + inc/100, 0))   -- les fractions sont tronquées
max       = min(90, Σ BASE ResistMax(type + Élémentaire))            -- 75 de base
final     = clamp(total, −200, max)
excédent  = max(0, total − max)        manquant = max(0, max − final)
```

- `total` est la **Résistance totale**, `excédent` la **Résistance excédentaire** (glossaire).
- Il existe une variante **sur la durée** (modificateurs avec le drapeau `Dot`) et une variante **Totems**.
- Il existe des conversions de Résistance maximale (l. 873-880) et des cas particuliers de clés de voûte (l. 913-925,
  952-956).

**Dégâts subis** : `× (1 − résistance/100)`. Les dégâts de Chaos retirent **deux fois** plus de Bouclier d'énergie.
Le Saignement et le Poison **contournent** le Bouclier d'énergie (glossaire).

### 3.3 Armure, Bris d'armure

```
réduction (%) = A / (A + 10 × dégâts du Toucher) × 100            (l. 57-66, ArmourRatio = 10)
réduction physique totale = clamp(réduction Armure + réduction plate − Submersion, 0, 90)     (l. 429-462)
```

- La réduction dépend de la **taille du Toucher** : l'Armure protège mieux des petits coups (glossaire).
- Par défaut, l'Armure ne s'applique qu'aux **dégâts physiques**.
- « Armure appliquée aux dégâts de Feu », etc. : stats `display_armour_applying_to_fire` du panneau du jeu.
- Plafond de 90 % pour le joueur (`maximum_physical_damage_reduction_%`) et de **75 % pour les monstres**.
- **Bris d'armure inférieur à 0** : l'Armure devient négative et la réduction aussi, donc des dégâts physiques
  augmentés (l. 59-63, plafond 100 %).
- **Armure complètement brisée** : +25 % de dégâts physiques subis pendant 15 s (4 s sur un joueur). La quantité
  brisée est ×3 sur les monstres Normaux et ×2 sur les Magiques (glossaire). **Armure scindée** : +25 % de plus.

### 3.4 Évasion et Déviation

```
chance d'être touché par un monstre = clamp(round((1 − 0,95 × E / (E + 4 × Préc_monstre)) × 100), 5, 100)   (l. 41-47)
chance d'Évasion = min(95, 100 − (chance d'être touché − Évasion plate) × modificateurs de Précision ennemie) (l. 1514-1526)
Évasion Défavorable : p² / 100                                                                     (l. 1528)
```

- `Préc_monstre` = `monsterAccuracyTable[niveau de l'ennemi]`, avec un niveau d'ennemi par défaut de
  `min(85, niveau du personnage)` (`CalcSetup.lua:884`, 1040).
- Variantes : Mêlée, Projectile, Sort, Projectile de sort.

```
Score de Déviation = BASE + Évasion × %EvasionGainAsDeflection + Armure × %ArmourGainAsDeflection     (l. 1567)
non dévié = Préc / (Préc + 0,12 × D) × 150 − 50
chance de Dévier = clamp(100 − round(non dévié), 0, 95)                                               (l. 49-55)
Déviation Favorable : 1 − (1 − p)²
part déviée = clamp(40 + modificateurs, 0, 100)                                                       (l. 1573)
```

Une Déviation évite **40 %** des dégâts du Toucher (glossaire, `BasePercentDamageDeflected` = 40).

### 3.5 Blocage (l. 1006-1041)

```
Blocage maximal = min(50 + Σ BlockChanceMax, 90)
Chances de Bloquer = min(round((Blocage du bouclier + BASE) × (1 + inc/100) × more), maximal)
```

- Il existe une variante contre les Projectiles.
- Un Blocage annule **tous** les dégâts du Toucher, mais l'Étourdissement s'applique quand même. On ne peut pas
  Bloquer en étant Étourdi ou Gelé (glossaire).

### 3.6 Récupération (l. 1672-1880)

| Récupération | Formule |
|---|---|
| Régénération (Vie, Mana) | `(BASE + réserve × %régén/100) × (1 + inc/100) × more`, × vitesse de récupération |
| Recharge du Bouclier d'énergie | `BE × 12,5 % × (1 + inc/100) × more` par seconde (l. 1789 ; constante 750 %/min) |
| Délai de la Recharge | `4 s / (1 + Rapidité du démarrage de la Recharge du Bouclier d'énergie/100)` (l. 1808) |
| Recharge de Vie (nouveau mécanisme commun) | même formule et mêmes modificateurs que le Bouclier d'énergie (glossaire « Recharge de Vie ») |
| Drain | une instance par ressource, dégâts comptés jusqu'à 40 000 (`EffectiveMaxDamageForLeech`) ; Recouvrement |

### 3.7 Seuils, Étourdissement, Altérations subies

- **Seuil d'Altération élémentaire** = `calcLib.val(AilmentThreshold)` (l. 1969), soit 50 % de la Vie de base, puis
  modificateurs. C'est lui qui règle les chances d'Électrocution et d'Embrasement subies, et l'accumulation de Gel
  et de Foudroiement.
- **Seuil d'Étourdissement** = `(Vie ou variante + BASE) × (1 + inc/100) × more` (l. 2741).
- **Chance d'Étourdissement léger subi** = `min(200 × dégâts effectifs / seuil, 100)`, ramenée à 0 sous 15 %
  (l. 2813). Il y a 50 % d'évitement si le Bouclier d'énergie couvre le coup.
- **Durées sur le joueur** : Électrocution 4 s, Frigorification 2 s, Gel 2 s, Saignement 5 s (`gameConstants`).

### 3.8 Ce que le panneau du jeu affiche (référence pour A2)

- `jeu/CharacterPanelTabs` (49 onglets) et `jeu/CharacterPanelStats` (1 367 lignes, libellés FR à ~98 %) décrivent
  **l'écran Personnage du jeu**, avec ses libellés officiels et son format d'affichage
  (`CharacterPanelDescriptionModes`, 15 formats).
- Exemples de lignes : « 75 % (112 %) » pour une Résistance, « {0} % davantage » pour un multiplicateur, « {0} %
  (max {1} %) » pour une chance plafonnée.
- Exemples de stats : `maximum_life`, `life_unreserved`, `chance_to_evade_%_estimate`,
  `display_estimated_physical_damage_reduction_%`, `chance_to_deflect_%_estimate`, `block_%`,
  `uncapped_fire_damage_resistance_%`, `ailment_threshold`, `hundred_times_damage_per_second`.
- La feuille A2 peut **reprendre cet écran** : mêmes onglets (Résumé, Vie, Bouclier d'énergie, Mana, Armure,
  Évasion, Déviation, Résistances, Blocage, Étourdissement, Altérations ; côté aptitude Dégâts, Touches critiques,
  Précision, Altérations) et mêmes libellés FR.
- Il faut pour cela une table de correspondance « sortie du moteur → stat du panneau ».

---

## 4. Attaque et dégâts

Toutes les références sont dans `PoB/Modules/CalcOffence.lua` (6 963 lignes), sauf mention.

### 4.1 Dégâts de base

**Attaques** : l'arme, avec ses modificateurs locaux déjà appliqués (`PoB/Classes/Item.lua:2743-2776`) :
- dégâts physiques = `round((base + ajoutés locaux) × (1 + inc physique local/100) × (1 + Q/100))` ;
- élémentaires = `round((base + ajoutés locaux) × (1 + inc local de l'élément/100))` ;
- vitesse = `round(base × (1 + vitesse d'attaque locale/100), 2)` ;
- Chances de Touche critique = `(base + plat local) × (1 + inc local/100)`. **En 1.0**, les affixes de critique des
  armes martiales deviennent une **augmentation locale** ;
- Mains nues : 1,65 attaque par seconde, dégâts selon la classe (`Characters.MinDamage` / `MaxDamage`).

**Sorts** et dégâts propres aux aptitudes : valeurs par niveau de gemme (`PoB/Data/Skills/*.lua`, depuis
`GrantedEffectStatSetsPerLevel`), avec une interpolation par niveau (`PoB/Modules/CalcTools.lua:160-230`) :

```
efficacité = 3,885209 × baseEffectiveness × (1 + incrementalEffectiveness × (niv − 1)) × (1 + damageIncrementalEffectiveness)^(niv − 1)
```

Base commune (l. 4404-4447), par type de dégâts :

```
baseMin = (Min de l'arme ou de l'aptitude + BonusMin + ajoutéMin × multiplicateur d'ajout) × baseMultiplier
```

- `multiplicateur d'ajout` = `calcLib.mod(Added<Type>Damage, AddedDamage)` ;
- `baseMultiplier` = « dégâts d'attaque » de la gemme, par exemple 50 %.

### 4.2 Conversion des Dégâts et dégâts Rajoutés sous forme de… (l. 74-191, 2653-2735)

1. **Conversion de l'aptitude** d'abord, puis **conversion des autres sources** sur la part restante. C'est le
   glossaire « Conversion des Dégâts » : « deux étapes ».
2. Si le total converti dépasse 100 %, il est ramené à 100 % au prorata (l. 74-105). Chaque part est arrondie au
   pour cent entier.
3. Les dégâts convertis prennent **seulement les modificateurs du nouveau type** (aucun héritage). Les dégâts sur la
   durée ne sont pas convertis.
4. « Dégâts Rajoutés sous forme de X » : la part gagnée est calculée **depuis la base** et ne profite que des
   modificateurs de X (l. 173-191).

```
dégâts du type = base × part non convertie + convertis reçus + rajoutés reçus
```

### 4.3 Augmenté, davantage (l. 193-243)

```
dégâts finaux du type = round(dégâts du type × (1 + Σ inc des noms du type/100) × Π more × MoreMin/MoreMax)
```

- Les « noms du type » sont, par exemple pour le Feu : `Damage`, `ElementalDamage`, `FireDamage`.
- On ne garde que les modificateurs dont les **drapeaux** (Attaque, Sort, Mêlée, Zone, type d'arme…) correspondent
  au contexte de l'aptitude.
- **En 1.0**, des affixes d'armes de lanceur sont en « davantage » ([03](03-nouveautes-1.0.md)). Le moteur doit
  traiter les **affixes d'objet en MORE**.

### 4.4 Touches critiques (l. 4103-4300)

```
Chances = min(round(((base + BASE) × (1 + inc/100) × more + Sensibilité aux critiques) × 100) / 100, 100)
Chances effectives = Chances × chance de toucher
Favorable : 1 − (1 − p)²
multiplicateur = 1 + (100 + Σ Bonus de Dégâts critiques)/100 × (1 + inc/100) × more
effet moyen = 1 − c + c × multiplicateur
```

- La **base** est la Chance de l'arme pour les Attaques, celle de l'aptitude pour les Sorts.
- **Sensibilité aux critiques** (1.0) : +1 % de **Chances totales** par cumul, jusqu'à 10 cumuls, 8 s. Ces cumuls ne
  profitent plus des « augmentées ».
- Touches critiques bifurquées et critiques inévitables : traitées par PoB (l. 4103-4300).
- Le calcul se fait en **deux passes** (l. 4469 et suivantes) :
  - une passe « critique », avec le multiplicateur, dont le résultat est gardé avant atténuation pour les
    Altérations ;
  - une passe « non critique ».
- `AverageHit = coupNormal × (1 − c) + coupCritique × c`.

### 4.5 Précision et chance de toucher (l. 2924-2990)

```
Précision = floor(BASE × (1 + inc/100) × more)
pénalité de distance : aucune jusqu'à 2 m, puis linéaire jusqu'à 90 % moins à 9 m et au-delà
chance de toucher = clamp(round(1,25 × P / (P + 0,3 × E_ennemi) × 100), 5, 100)        (CalcDefence.lua:33-39)
```

- `E_ennemi` = `monsterEvasionTable[niveau]`.
- Seules les **Attaques** testent la Précision. Les Sorts touchent toujours, sauf Évasion particulière.

### 4.6 Vitesse (l. 3066-3210)

```
Attaque : temps de base = 1 / (vitesse de l'arme × (1 + multiplicateur de vitesse de la gemme/100))
                          + Temps d'attaque supplémentaire / (1 + multiplicateur de la gemme/100)        (l. 3092-3105)
Sort    : temps de base = temps d'incantation de la gemme
Vitesse = 1 / (temps de base / round((1 + inc/100) × more, 2) + temps total imposé)                       (l. 3202)
```

- **Temps d'attaque supplémentaire (1.0)** : il remplace le Temps d'attaque total. Il est **ajouté** au temps de
  l'arme et profite de la Vitesse d'attaque globale.
- **Changement PoB 0.27** : la « vitesse d'attaque de l'aptitude » s'**additionne** au multiplicateur de vitesse de la
  gemme (l. 3092-3096).
- Les aptitudes lancées par le joueur sont aussi multipliées par la Vitesse d'action (Gel, Frigorification…).

### 4.7 Ennemi : Résistances, Pénétration, Exposition, Armure

```
Résistance ennemie = clamp(résistance, −200, max 75)
avec Pénétration  : si résistance > min (0) → max(résistance − Pénétration, 0), sinon inchangée   (l. 491-496)
multiplicateur    = (1 + dégâts subis inc/100) × more subis × (1 − résistance/100)
physique          : réduction = A_ennemi / (A_ennemi + 10 × coup) + réduction plate, bornée à [−100, 75]
```

- **Pénétration** : seulement pour les Touches, jusqu'à 0 % (glossaire).
- **Exposition (1.0)** : −30 % pendant 4 s. Elle a 15 % / 30 % / 50 % moins d'effet sur les monstres Magiques,
  Rares et Uniques (glossaire).
- **Préréglages d'ennemi** de PoB (`ConfigOptions.lua` ~l. 1985-2130), à reprendre pour la configuration A5 :

| Préréglage | Résistances élémentaires | Résistance au Chaos | Autre |
|---|---|---|---|
| Aucun | 0 % | 0 % | — |
| Boss | 30 % | 0 % | — |
| Pinacle | 50 % | 0 % | niveau 82 minimum, Pénétration bloquée à 3 |
| Uber | 50 % | 0 % | 70 % moins de dégâts subis |

- **Robustesse** des monstres : +100 % de Robustesse = 50 % moins de dégâts subis (glossaire). PoB ne la modélise
  pas (aucune mention dans `PoB/Modules/`) ; l'outil peut l'ignorer en v1-v2.

### 4.8 Dégâts par seconde (l. 4912-4930)

```
dégâts moyens = AverageHit × chance de toucher
DPS total     = dégâts moyens × Vitesse × multiplicateur de DPS × nombre d'instances (projectiles, Totems…)
```

### 4.9 Altérations (v3 ; l. 5447 et suivantes, 6045-6200)

**Seuil d'Altération de l'ennemi** = `monsterAilmentThresholdTable[niveau] × modificateurs` (l. 5448).

**Altérations infligeant des Dégâts** : leur amplitude se calcule sur les dégâts du Toucher **avant atténuation**.

| Altération | Amplitude de base (par seconde) | Type de dégâts utilisé | Durée (monstres) |
|---|---|---|---|
| Saignement | **30 %** (ou 60 % si la cible bouge ou si le Saignement est aggravé) | physique | **8 s** (joueur 5 s) |
| Poison | 20 % | physique + Chaos | **4 s** |
| Embrasement | 20 % (dégâts finaux du Toucher, hors modificateurs de la cible) | Feu | **5 s** |

L'amplitude ne profite **pas** des modificateurs de dégâts infligés, mais des modificateurs de dégâts subis de la
cible (Électrocution, Flétrissure). Elle **ne** profite **pas** de la Pénétration ni du Bris d'armure.

**Chances et accumulations** :

| Effet | Formule PoB et constantes | Glossaire |
|---|---|---|
| Électrocution | chance = `coup / seuil × 25` + chance plate, × inc × more ; +20 % de dégâts subis, 8 s | 1 % par 4 % du seuil |
| Embrasement | chance via l'**Inflammabilité** cumulée sur 8 s, `coup / seuil × 20` | 1 % par 5 % du seuil |
| Frigorification | amplitude = `100 × froid / seuil × effet`, entre 30 % et 50 %, 8 s | voir « Points non résolus » pour le seuil minimal |
| Gel, Foudroiement, Étourdissement massif, Verrouillage | accumulation = `DamageScale / seuil de Robustesse ennemi × (1 + inc/100) × more × 100` % par coup (l. 6070-6080) | — |

Valeurs de `DamageScale` : Gel 2,1 ; Foudroiement 1,7 ; Étourdissement massif 0,58 ; Verrouillage 4,2.

Pour l'Étourdissement : +50 % davantage pour les dégâts physiques et +50 % pour la Mêlée du joueur (glossaire).
Cibles Hébétées : +50 % d'accumulation.

**Gel et Verrouillage** peuvent être consommés une fois de plus sur un Rare, deux fois de plus sur un Unique (1.0).

**Coup de grâce** : seuils de 35 % / 20 % / 10 % / 5 % de Vie (Normal, Magique, Rare, Unique).

---

## 5. Ordre de calcul

PoB recalcule **tout le personnage à chaque changement**, sans calcul incrémental : `PoB/Modules/Calcs.lua`
enchaîne `calcs.initEnv` → `calcs.perform` → `calcs.calcFullDPS`. Le moteur maison peut faire de même, car un calcul
complet en JS doit tenir sous la milliseconde. Ordre à respecter (`CalcSetup.lua`, `CalcPerform.lua:1397-1408` et
3732-3791) :

1. **Environnement**
   - Base du personnage (§ 2) et constantes.
   - Ennemi : niveau, puis Précision, Évasion, Armure, Vie, seuils et Résistances selon le préréglage.
   - Configuration : niveau de zone et pénalité, conditions, nombre de charges, **Ensemble d'armes actif**.
2. **Passifs alloués** : arbre, nœuds de quête, choix d'attributs, passifs de l'Ensemble d'armes actif,
   ascendance. Chacun donne ses modificateurs.
3. **Objets**
   - Les **modificateurs locaux** sont appliqués d'abord dans l'objet (`Item:BuildModListForSlotNum`,
     `Item.lua:2686`) : dégâts et vitesse de l'arme, défenses, Blocage, Esprit.
   - Puis les modificateurs **globaux** de l'objet sont ajoutés au personnage.
   - Runes et Noyaux d'âme, qualité, Charmes et Flacons actifs.
4. **Gemmes** : pour chaque aptitude, liste de modificateurs = stats de la gemme au niveau voulu + soutiens
   (`SkillStatMap`) + modificateurs du personnage filtrés par drapeaux (`CalcActiveSkill.lua`). Coûts et
   réservations.
5. **Clés de voûte** fusionnées (`mergeKeystones`, l. 1416).
6. **Attributs** (deux passes), puis bonus d'attributs, puis attributs requis (l. 2102-2124).
7. **Effets actifs** : auras, hérauts, malédictions, Expositions, conditions dérivées comme « à Vie basse ».
8. **Charges et divers** : nombre de charges, Rage (l. 3209, 3526-3527).
9. **Défense** (`calcs.defence`, l. 3732), dans cet ordre :
   1. réserves de Vie, Mana, Bouclier d'énergie, Esprit ;
   2. réservations ;
   3. Résistances ;
   4. Blocage ;
   5. Armure, Évasion, Bouclier d'énergie ;
   6. chances d'Évasion et de Déviation ;
   7. récupération ;
   8. réduction des dégâts ;
   9. seuils et Étourdissement.
10. **Estimations défensives** : points de vie effectifs, coup maximal encaissable (`buildDefenceEstimations`,
    l. 3787). Prévues en v3.
11. **Attaque de l'aptitude principale** (`calcs.offence`, l. 3791). Les autres aptitudes sont calculées en plus
    pour le total (`calcFullDPS`).

**Écarts au survol (A2)** : on calcule deux fois, avec et sans le passif ou l'objet survolé, puis on affiche les
différences non nulles. Pour une carte « gain par passif » sur tout l'arbre, il faut un calcul par nœud candidat
(quelques centaines). C'est possible en JS dans un *Web Worker*, hors de portée avec PoB dans fengari (§ 6).

---

## 6. Décision D1 : les trois options étudiées

### 6.1 Ce qui a été mesuré

**(c) Le Lua de PoB dans le navigateur avec fengari** (Lua 5.3 en JS, déjà utilisé par `scripts/lib/lua.mjs`) :

- **Compilation** : 217 fichiers (33,5 Mo) en 1,8 s, **14 échecs**, dont `CalcOffence`, `CalcSetup`,
  `CalcTriggers`, `ModParser`, `Item` et `PassiveSpec`. PoB PoE2 est écrit dans un **dialecte LuaJIT modifié** :

| Construction | Exemple | Occurrences |
|---|---|---|
| affectation composée | `limit.count += count` | 26 |
| navigation sûre | `SkillType?.[…]` | 14 |
| `continue` | — | 42 |
| `const` | — | 3 |

  Ces 85 constructions sont réparties dans 16 fichiers. Ce sont peu de lignes, mais à re-transposer à chaque
  version de PoB.
- **Autres incompatibilités** :
  - bibliothèque `bit` sur 64 bits simulés en flottants (`Data/Global.lua`), alors que les entiers de fengari font
    32 bits ;
  - `unpack`, `math.pow`, `jit.opt` (`Launch.lua:19`) ;
  - modules C `lua-utf8` et `lcurl.safe` exigés par `Modules/Common.lua` ;
  - formatage `%d` des flottants.
- **Vitesse** :
  - `ModCache` (2 Mo) se charge et s'exécute en 241 ms ;
  - une boucle de 4 millions d'itérations semblable à `ModDB:Sum` prend **585 ms dans fengari contre 17 ms en JS**,
    soit environ **35 fois plus lent** ;
  - un calcul complet prend quelques dizaines de ms à PoB en LuaJIT natif (estimation, non mesuré ici). Dans fengari,
    il faudrait compter plusieurs centaines de ms à plusieurs secondes, ce qui interdit les écarts en direct au
    survol.
- **Taille** :
  - Lua utile : `Modules` 2,8 Mo, `Classes` 2,1 Mo, aptitudes ~10 Mo, descriptions de stat 11 Mo, `ModCache` 2 Mo ;
  - plus l'arbre `TreeData/1_0` ;
  - le site Cloudflare limite chaque fichier à 25 Mio.
- **Couplage** : le calcul attend les objets `build`, `PassiveSpec`, `ItemsTab` et `SkillsTab` de l'interface de
  PoB, chargés par `HeadlessWrapper.lua` et `Launch.lua`.
- **Textes** : PoB ne travaille que sur le texte **anglais** des objets.

**(b) Réécrire PoB en JS** : environ **42 700 lignes** de Lua pour le cœur.

| Fichier | Lignes |
|---|---|
| `CalcOffence` | 6 963 |
| `CalcDefence` | 4 384 |
| `CalcPerform` | 3 995 |
| `CalcSetup` | 2 821 |
| `CalcActiveSkill` | 1 257 |
| `CalcTriggers` | 1 169 |
| `Calcs` | 947 |
| `ModParser` | 7 623 |
| `SkillStatMap` | 3 523 |
| `ModStore`, `ModDB`, `ModList` | 2 081 |

Il faudrait en plus les classes d'objets et de passifs, puis suivre chaque version de PoB à la main. PoB fait ~5
versions par ligue.

**(a) Moteur maison sur identifiants de stat** : il reprend le modèle de modificateurs et les formules utiles
(sous-ensemble de `CalcDefence`, `CalcOffence` et `CalcPerform`). La difficulté est la **traduction stat →
modificateurs**, mesurée au § 1.4 : un dictionnaire écrit à la main ne suffit pas.

### 6.2 Comparaison

| Critère | (a) moteur maison JS | (b) réécriture de PoB | (c) PoB via fengari |
|---|---|---|---|
| Travail initial | moyen : ~3 000 à 5 000 lignes JS pour v1 + v2, plus le pipeline de données | très gros (~43 k lignes) | moyen : transposition du dialecte, 64 bits, modules simulés |
| Couverture | progressive ; les lignes non comprises sont listées et signalées | celle de PoB | celle de PoB |
| Vitesse | < 1 ms par calcul (attendu) : survol et carte de l'arbre possibles | idem (a) | ~35 fois plus lent : survol en direct impossible |
| Poids en ligne | quelques Mo de JSON | idem (a) | > 35 Mo de Lua à télécharger et compiler |
| Textes FR | natifs (identifiants → descriptions FR du jeu) | idem | texte EN obligatoire pour chaque objet |
| Mise à jour à chaque patch | régénérer les données ; compléter la table pour les stats nouvelles | suivre PoB ligne à ligne | re-transposer, re-tester |
| Fidélité | à prouver par l'oracle PoB | à prouver | maximale |
| Licence | PoB est sous **licence MIT** : reprendre ses formules est permis, avec la mention de copyright | idem | idem |

---

## Décision D1 : recommandation

**Option (a), en version hybride : un moteur maison en JS qui reprend le *modèle* de PoB, alimenté par une table
stat → modificateurs que PoB génère lui-même hors ligne, et vérifié contre PoB.** Cela confirme la proposition du
plan.

### Architecture

| Élément | Emplacement | Contenu |
|---|---|---|
| Moteur | `src/core/calc/` (sans module Node, pour qu'il tourne dans le navigateur, sur Cloudflare et en local) | `mods.mjs` : base de modificateurs, port de `ModStore`, `ModDB`, `ModList` et des drapeaux de `Data/Global.lua` ; `base.mjs` (§ 2) ; `defence.mjs` (§ 3) ; `offence.mjs` (§ 4) ; `perform.mjs` (ordre du § 5) |
| Données générées | `npm run data`, en Node, hors ligne | `stat-mods.json` (identifiant de stat ou groupe de stats → gabarits de modificateurs), `passive-mods.json` (nœud → modificateurs), `skill-stats.json` (`SkillStatMap` et stats des gemmes par niveau), `constants.json` (§ 2, tables de monstres) |
| Entrée | modèle de build | objets stockés en **identifiants d'affixe + valeurs tirées** (A3), plus le texte importé, rapproché des affixes par leurs gabarits |
| Sortie | dictionnaire de statistiques nommées comme dans PoB (`Life`, `EnergyShield`, `FireResist`, `EvadeChance`…) | une table les relie aux lignes de `CharacterPanelStats` pour les libellés FR et le format |

### Génération de la table stat → modificateurs (hors ligne)

1. **Passifs** : lignes EN de l'arbre `1_0` → `ModCache` de PoB, lu par fengari, déjà dépendance du projet. Le
   fichier se charge sans erreur, contrairement aux modules de calcul.
2. **Gemmes** : `SkillStatMap.lua` et `Data/Skills/*.lua` → JSON. Ces fichiers compilent dans fengari.
3. **Affixes et uniques** :
   - texte EN généré pour deux valeurs de la plage, par les descriptions de stat ;
   - passage dans `ModParser`, hors ligne ;
   - on en déduit `valeur du modificateur = a × valeur de stat + b`.
   - `ModParser` contient une seule construction de dialecte (`?.`), à réécrire à la volée. Si fengari ne suffit pas
     (`bit`, `lua-utf8`), passer par LuaJIT.
4. **Lignes non comprises** : un **rapport de couverture** à chaque génération. Dans l'interface, un marqueur « non pris
   en compte dans le calcul » sur le passif ou l'affixe, plus une petite table manuelle pour les stats fréquentes
   restantes.

### Vérification

- Un corpus de **20 à 30 builds de référence** (toutes classes, Attaque, Sort, Créatures ; exportés avec l'export PoB
  existant de l'outil) est calculé par **PoB 0.27 natif**.
- Deux moyens de le calculer :
  - l'image Docker des tests de PoB (`ghcr.io/pathofbuildingcommunity/pathofbuilding-tests`, `busted --lua=luajit`)
    avec `HeadlessWrapper.lua` ;
  - à défaut, PoB sur le bureau, à la main.
- Les sorties sont figées dans des fichiers attendus. `npm test` compare notre moteur avec une tolérance (±1 ou
  ±0,5 %).
- Les 76 fichiers de tests de PoB (`spec/System`, 26 917 lignes, par exemple `TestDefence_spec.lua`,
  `TestOffence_spec.lua`, `TestWeaponSetPoints_spec.lua`) sont aussi une source de cas à reprendre.

### Étapes

| Version | Contenu | Plan | Critère de fin |
|---|---|---|---|
| **v0** (fin Acte 2 / début A1) | pipeline des modificateurs, rapport de couverture, port de la base de modificateurs, tests unitaires du § 1.2 | A1 | couverture ≥ 85 % des lignes de passifs, ≥ 90 % des affixes |
| **v1** | Attributs, Vie, Mana, Bouclier d'énergie, Esprit (réservation comprise), Résistances avec pénalité de zone, Armure, Évasion, Déviation, Blocage, régénération et Recharges, seuils ; feuille par Ensemble d'armes ; écarts au survol | A1, A2, A4 | écarts < 1 % avec PoB sur le corpus |
| **v2** | Dégâts au Toucher de l'aptitude choisie : base de l'arme ou de l'aptitude, dégâts ajoutés, conversion et gain, augmenté et davantage, Touches critiques, Vitesse, Précision, Résistances, Pénétration et Exposition de l'ennemi ; configuration de l'ennemi | A5 | idem, pour les aptitudes d'Attaque et de Sort simples |
| **v3** | Altérations (amplitudes, chances, Inflammabilité, accumulations), Étourdissement, points de vie effectifs et coup maximal, Créatures, Totems, déclenchements, uniques particuliers | après A5 | au cas par cas |

---

## 7. Changements de mécaniques en 1.0

### 7.1 Ce qui change dans les formules du moteur

D'après [03](03-nouveautes-1.0.md) (notes officielles), le glossaire 1.0.0c et PoB 0.27 (CHANGELOG 0.26.0 et 0.27.0,
50 derniers commits).

| Mécanique | Avant (0.5) | 1.0 | Effet sur le moteur |
|---|---|---|---|
| Saignement, amplitude | 15 %/s | **30 %/s** (glossaire, `BleedingHitDamagePercentPerMinute` = 1800) | constante |
| Saignement, durée sur les monstres | 5 s | **8 s** (joueur 5 s) | constante |
| Poison, durée | 2 s | **4 s** | constante |
| Poison nécrotique | — | nouveau : hors limite de Poisons | v3 |
| Embrasement, durée | 4 s | **5 s** | constante |
| Exposition | −20 % | **−30 %**, moins d'effet sur Magique / Rare / Unique (−15 / −30 / −50 %) | v2 |
| Sensibilité aux critiques | +1 % de base, 4 s, 20 cumuls | **+1 % de Chances totales**, 8 s, 10 cumuls | v2 (ajout après les « augmentées ») |
| Armure complètement brisée | +20 %, 12 s | **+25 %, 15 s** ; Armure scindée +25 % | v2 |
| Flétrissure | 5 % de dégâts de Chaos subis | **5 % de dégâts sur la durée subis**, 10 cumuls | v3 |
| Temps d'attaque | Temps d'attaque total imposé | **Temps d'attaque supplémentaire** ajouté au temps de l'arme | v2 (§ 4.6) |
| Vitesse d'attaque de l'aptitude | séparée | s'additionne au multiplicateur de la gemme (PoB 0.27) | v2 |
| Recharge de Vie | — | mécanisme commun avec la Recharge du Bouclier d'énergie | v1 |
| Qualité des objets | 40 % max | **50 %** | v1 (défenses), v2 (dégâts physiques) |
| Affixes d'armes de lanceur | augmenté | **davantage** pour les dégâts de sort | v2 (affixes en MORE) |
| Critique des armes martiales | +x % plat | **augmentation locale** | v2 |
| Esprit | — | minimum 0 (PoB 0.27) ; *Étreinte de la Nuit* : pas d'Esprit, nouvelle réserve *Nightguard* (`CalcDefence.lua:135`) | v1, puis v3 pour *Nightguard* |
| Charmes | 3 emplacements | jusqu'à **6** | v1 |
| Nœuds de quête et d'Ensemble d'armes sur l'arbre | options de configuration | **nœuds de l'arbre** (PoB 0.26/0.27) | v1 |
| Gel, Verrouillage | consommés une fois | 1 fois de plus sur un Rare, 2 fois sur un Unique | v3 |
| Empalement | limite 60 | limite 20 | v3 |

**Inchangé**, d'après les notes, le glossaire et l'absence de changement dans PoB 0.26/0.27 :
- formules d'Armure, d'Évasion, de Déviation, de Blocage et de Bouclier d'énergie ;
- effets des attributs ;
- Bonus de Dégâts critiques de base (+100 %) ;
- Résistances maximales (75 / 90) ;
- Électrocution 20 %.

### 7.2 Valeurs périmées dans le skill expert

Fichiers : `.claude/skills/expert-build-poe2/references/theorie-degats.md` et `theorie-defenses.md`.

| Sujet | Écrit (0.5) | 1.0 |
|---|---|---|
| Saignement | 15 %/s, 5 s | 30 %/s, 8 s sur les monstres |
| Poison | 2 s | 4 s |
| Embrasement | 4 s | 5 s |
| Exposition | −20 % | −30 %, réduite selon la rareté |
| Armure complètement brisée | 12 s | 15 s, +25 % de dégâts physiques subis |
| Flétrissure | dégâts de Chaos subis | dégâts sur la durée subis, 10 cumuls |
| Sensibilité aux critiques | Chances de base | Chances totales |

À corriger en 2.5, en même temps que les fiches générées.

---

## Données nécessaires au moteur

| Donnée | Source principale | Secours / contrôle |
|---|---|---|
| Attributs de départ, Vie et Mana de base, Mains nues | `jeu/Characters` (`BaseStrength`, `BaseDexterity`, `BaseIntelligence`, `BaseMaxLife`, `BaseMaxMana`, `WeaponSpeed`, `MinDamage`, `MaxDamage`) | PoB `CalcSetup.lua` |
| Constantes du personnage (Vie et Mana par niveau, Évasion de base, régénérations, maxima) | `Metadata/Characters/Character.ot`, à extraire avec `recherche/outils/fichiers.mjs` | PoB `Data/Misc.lua` (`characterConstants`) |
| Constantes du jeu (Altérations, Déviation, Coup de grâce, Drain…) | `jeu/GameConstants` (257 lignes, `Value` / `Divisor`) | PoB `Data/Misc.lua` (`gameConstants`), `Modules/Data.lua:247-325` (`data.misc`) |
| Constantes de monstre | `Metadata/Monsters/Monster.ot` | PoB `monsterConstants` |
| Monstres par niveau (Précision, Évasion, Armure, Vie, dégâts, seuils d'Altération et de Robustesse, résistance au Drain) | `jeu/DefaultMonsterStats` (100 niveaux) | PoB `Data/Misc.lua` (`monster…Table`) |
| Pénalité de résistance | `jeu/ResistancePenaltyPerAreaLevel` | PoB `ConfigOptions.lua:43` |
| Niveaux de zone par acte | `jeu/WorldAreas` ([03](03-nouveautes-1.0.md)) | — |
| Passifs : stats et valeurs | `jeu/PassiveSkills` + arbre PoB `1_0` ([04](04-arbre-passif.md)) | — |
| Passifs : modificateurs | PoB `Data/ModCache.lua` (texte → modificateurs), généré hors ligne | `ModParser` hors ligne |
| Récompenses de quête | `jeu/PassiveSkillQuestStaticRewards`, `jeu/QuestStaticRewards` (sans les `PoEM_*`) | — |
| Bases d'objets | `jeu/ArmourTypes` (Armure, Évasion, Bouclier d'énergie, pénalité de déplacement), `jeu/WeaponTypes` (critique, vitesse, dégâts, recharge), `jeu/ShieldTypes` (Blocage), `BaseItemTypes` (implicites) | PoB `Data/Bases/*.lua` |
| Affixes, implicites, runes | `jeu/Mods` (stats, plages, domaine, génération) | PoB `Data/ModItem.lua` |
| Stats locales ou globales | `jeu/Stats` (`IsLocal`, `IsWeaponLocal`, `IsVirtual`) | — |
| Uniques | PoB `Data/Uniques/*.lua` (texte EN → `ModParser`) | — |
| Stat → modificateurs (objets) | **à générer** : descriptions de stat + `ModParser` (D1) | table manuelle |
| Gemmes : stats par niveau, coûts, réservation, types | `jeu/GrantedEffectStatSetsPerLevel`, `GrantedEffects`, `ActiveSkills` | PoB `Data/Skills/*.lua` |
| Gemmes : stat → modificateurs | PoB `Data/SkillStatMap.lua` | — |
| Textes FR des stats (affichage, écarts au survol) | descriptions de stat FR du jeu (`fichiers/data/statdescriptions`) | — |
| Libellés et format de la feuille | `jeu/CharacterPanelStats`, `CharacterPanelTabs`, `CharacterPanelDescriptionModes` (EN et FR) | — |
| Définitions affichées au survol | `jeu/KeywordPopups` (glossaire, déjà dans l'outil) | — |
| Préréglages d'ennemi (Boss, Pinacle…) | PoB `ConfigOptions.lua` ~l. 1985-2130 | — |
| Valeurs attendues pour les tests | PoB 0.27 natif (Docker ou bureau) sur le corpus de builds | captures de l'écran Personnage du jeu |

---

## Points non résolus

1. **Pénalité de résistance, comment elle s'applique.**
   - La table par niveau de zone est sûre. On ne sait pas si c'est le niveau de la **zone actuelle** ou une
     progression **permanente**.
   - Exemple pour vérifier : un personnage revenu à l'Acte 1 garde-t-il −20 % ?
   - Le −30 % de l'Acte 3 (`PoEM_*`) est écarté avec une bonne confiance. À confirmer d'un coup d'œil en jeu : un
     personnage de l'Acte 3 doit voir −20 %, pas −50 %.
2. **Seuil minimal de l'Étourdissement léger subi par le joueur.**
   - Le glossaire « Seuil d'Étourdissement du Joueur » dit 10 %.
   - « Étourdissement », « Étourdissement léger » et PoB (`MinStunChanceNeeded`) disent 15 %.
3. **Frigorification.** PoB l'applique dès 1 % d'amplitude (`CalcOffence.lua:6053`), alors que le glossaire dit que
   les Frigorifications sous 30 % sont ignorées.
4. **+50 % de multiplicateur de dégâts sur la durée sous condition « Touche critique »**, ajouté d'office par PoB
   (`CalcSetup.lua:981`). Le glossaire n'en parle pas.
5. **Plafond de Déviation à 95 %** : c'est une supposition de PoB (commentaire « maybe a gameConstant? » dans
   `Modules/Data.lua`).
6. **Réduction de l'Armure affichée par le jeu** (`display_estimated_physical_damage_reduction_%`). On ne connaît pas
   la taille de coup de référence. PoB utilise ses propres estimations de dégâts ennemis.
7. **Évasion** : le jeu pourrait la rendre déterministe, comme l'« entropie » de PoE1. Cela ne change pas la moyenne
   affichée.
8. **Colonnes inconnues de `DefaultMonsterStats`** : `MoreElementalDamage` (0 → 100 au niveau 70 → 300 au niveau
   80), `MoreChaosDamage`, `AltLife2`, `MoreDamageAgainstNonUnique` (50).
   - PoB ne les utilise pas. Les dégâts ennemis de haut niveau, donc les points de vie effectifs en v3, pourraient
     être sous-estimés.
9. **`ModParser` hors ligne** : son exécution dans fengari n'est pas testée (réécriture de `?.`, `bit`, `lua-utf8`).
   Solution de repli : LuaJIT, ou l'image Docker de PoB.
   - On ne sait pas non plus si Docker est disponible sur la machine pour l'oracle.
10. **Couverture des affixes par `ModParser`** : non mesurée. Seule celle des passifs (86,7 %) l'est.
11. **Section « Bug Fixes » des notes 1.0** (~400 lignes) : non relue ([03](03-nouveautes-1.0.md)). Des corrections de
    mécaniques peuvent s'y cacher. PoB 0.27 les intègre en principe.
