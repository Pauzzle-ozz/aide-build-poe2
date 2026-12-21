# 1.5 — Objets (1.0)

*Étape 1.5 du [plan](../PLAN.md), faite le 21/12/2026 sur les fichiers du jeu **1.0.0c** (`sources/jeu-1.0.0c/`,
voir [01](01-fichiers-du-jeu.md)), recoupés avec **Path of Building PoE2 v0.27.0** (export 1.0), **RePoE PoE2
1.0.0.5.3** et l'**API d'échange** officielle (EN/FR). Nouveautés générales : [03](03-nouveautes-1.0.md) ; données du
wiki : [08](08-donnees-wiki.md). Termes FR : tables `French` du client et glossaire (`KeywordPopups`).*

**Repères de fiabilité**
- **[données]** : constaté dans les tables / fichiers `.it` / descriptions de stats du client 1.0.0c.
- **[PoB]** : logique ou données de Path of Building 0.27.0 (export du jeu par l'équipe PoB).
- **[RePoE]** : export RePoE 1.0.0.5.3, utilisé pour recouper.
- **[officiel]** : notes de version (repris de [03](03-nouveautes-1.0.md)).
- **[déduit]** : conclusion de ma part, cohérente avec les données mais non écrite telle quelle.
- **[à confirmer]** : hypothèse ou point non tranché.

## En bref

- **Tout ce qu'il faut pour un éditeur d'objets est dans les fichiers du jeu**, en anglais **et** en français :
  bases (défenses, dégâts, prérequis, implicites, niveau d'apparition), **18 698 modificateurs** avec niveau,
  famille, stats, étiquettes d'apparition, et les textes FR officiels via les descriptions de stats. poe2db n'est
  plus nécessaire pour les objets.
- **39 classes d'objets équipables** (contre 33 pages poe2db dans l'outil) : nouvelles ou séparées en 1.0 →
  **Pavois / Écus / Targes / Bocles** (l'ancien « Bouclier » est éclaté), **Pièges**, **Membres transcendants**
  (bras/jambe), **Pièce** (Pièce de Prospéro), **Cannes à pêche**. **1 077 bases normales + 532 bases
  runeforgées** affichables (1 609), contre 1 750 noms dans `data/items.json` 0.5.
- Par rapport à l'outil 0.5 : 1 462 bases conservées dont **197 avec niveau requis modifié, 195 avec attributs
  modifiés, 223 avec implicite modifié**, 29 renommées, 240 devenues cachées, 19 supprimées, **93 nouvelles**.
- **Calcul des affixes possibles validé** : mêmes listes que PoB sur 10 bases sur 11 testées (étiquettes héritées
  des fichiers `.it` + implicites, premier poids qui correspond, domaine, type préfixe/suffixe). Les poids sont
  désormais **0 ou 1** : plus de vraies probabilités dans les données, seulement « possible / impossible ».
- **Paliers** : chaque affixe a un niveau ; il apparaît si **niveau de l'objet ≥ niveau du mod** ; le niveau requis
  de l'objet monte à `floor(0,8 × niveau du mod)` **[PoB]**. 1 590 affixes « normaux » possibles (907 préfixes,
  683 suffixes), niveau max 82. Limites : **Magique 1 préfixe + 1 suffixe, Rare 3 + 3** **[données]**.
- **Autres familles d'affixes 1.0** : corruption (108), essences (180 associations), **Profanés** (domaine 28),
  **Marques de sang** (domaine 30, 70 suffixes), Pièce de Prospéro (domaine 40). Les colonnes `Stat*Hardmode`
  ne concernent **aucun** affixe d'objet (mode « difficile », monstres/cartes) : à ignorer.
- **Augmentations** (table `SoulCores`, 318) : 226 **Runes**, 52 **Noyaux d'âme**, 35 **Idoles**, 4 **Yeux
  abyssaux**, 1 **Brume figée** ; effet par catégorie d'emplacement (37 catégories), limites (« Héritage d'Aldur »,
  « Augmentation antique »), effets « liés » (Chaman).
- **Uniques** : texte complet dans PoB (499 entrées + 8 générés) ; **noms FR** dans `Words` (+ API d'échange pour
  12 noms manquants) ; **lignes FR** retrouvées à 83 % par les gabarits des descriptions de stats. Environ
  **72 uniques** absents de l'outil 0.5 (03 en annonce 67 nouveaux : écart à expliquer).
- **Objets par acte** : niveau de zone par acte (A1 1–15 … A6 61–64, fin de jeu 65+) → 184 bases disponibles dès
  l'acte 1, 839 à la fin de l'acte 6, 1 077 en fin de jeu ; aucune table de restriction de butin des uniques.
- **Format recommandé** : 5 fichiers (bases, mods, textes de stats, uniques, augmentations), environ **2,0 Mio brut
  / 280 Kio compressé** — l'ordre de grandeur de `data/items.json` actuel (1,9 Mio).

---

## 1. Bases d'objets

### 1.1 Où sont les données

| Donnée | Table / fichier | Remarque |
|---|---|---|
| Nom EN/FR, classe, niveau d'apparition, implicites, étiquettes propres | `BaseItemTypes` (`Name`, `ItemClass`, `DropLevel`, `Implicit_Mods`, `Tags`, `InheritsFrom`) | FR : `BaseItemTypes` (French), colonne `Inflection` = genre (F 2 054, M 2 474, FP 321, MP 276, vide 796) |
| Classes (nom pluriel EN/FR) | `ItemClasses` (124 lignes) | Singulier FR : `ItemClassCategories` (ex. « Bague », « Bocle ») |
| Armure / Évasion / Bouclier d'énergie / malus de déplacement | `ArmourTypes` | `IncreasedMovementSpeed` en 1/100 % : −500 = −5 % |
| Dégâts, Touche critique, vitesse, portée, rechargement | `WeaponTypes` | `CritChance` en 1/100 % ; `Speed` en ms → attaques/s = 1000 / Speed ; `ReloadTime` en ms |
| Blocage | `ShieldTypes` (`Block`) | valeurs 20, 25, 26, 28 |
| Attributs requis | `AttributeRequirements` (`ReqStr`, `ReqDex`, `ReqInt`) | |
| Esprit | `ItemSpirit` (16 lignes) | sceptres : 100 |
| Aptitude octroyée par la base | `ItemInherentSkills` (58) | Baguette 15, Bâton 19, Sceptre 16, Piège 4, Amulette 3, Bras transcendant 1 |
| Flacons / Charmes | `Flasks` (32), `CharmEmpowerments` (25) | |
| Étiquettes héritées, châsses, qualité max, raretés permises | fichiers `.it` (UTF-16LE) de `Metadata/Items/…` | `tag`/`remove_tag`, `socket_info`, `max_quality`, `enable_rarity`, `inventory_type` |

### 1.2 Les 39 classes d'objets équipables

Comptes : bases **affichables** (non cachées par PoB), séparées en normales / runeforgées (Id contenant
`Verisium`, nom « … runeforgé(e) »), puis bases cachées par PoB (uniques, « runomaîtrisées »). Niveau
d'apparition (`DropLevel`) des bases affichables. **[données]** + **[PoB]**

| Classe FR (officiel) | Singulier FR | Id | Normales | Runeforgées | Cachées | DropLevel | Châsses (`.it`) |
|---|---|---|---|---|---|---|---|
| Flacons de Vie | Flacon | LifeFlask | 9 | 0 | 0 | 1–60 | — |
| Flacons de Mana | Flacon | ManaFlask | 9 | 0 | 1 | 1–60 | — |
| Charmes | Charme | UtilityFlask | 13 | 0 | 0 | 5–50 | — |
| Amulettes | Amulette | Amulet | 21 | 0 | 5 | 1–50 | type bijou ¹ |
| Bagues | Bague | Ring | 29 | 0 | 0 | 1–52 | type bijou ¹ |
| Ceintures | Ceinture | Belt | 16 | 0 | 5 | 1–61 | type bijou ¹ |
| Carquois | Carquois | Quiver | 11 | 0 | 0 | 1–61 | type bijou ¹ |
| Griffes | Griffe | Claw | 13 | 0 | 0 | 1–65 | `1:5:100` |
| Dagues | Dague | Dagger | 23 | 0 | 1 | 1–79 | `1:5:100` |
| Baguettes | Baguette | Wand | 14 | 0 | 5 | 1–61 | `1:5:100` |
| Épées à une main | Épée à une main | One Hand Sword | 25 | 0 | 2 | 1–79 | `1:5:100` |
| Haches à une main | Hache à une main | One Hand Axe | 13 | 0 | 0 | 1–61 | `1:5:100` |
| Masses à une main | Masse à une main | One Hand Mace | 27 | 9 | 8 | 1–79 | `1:5:100` |
| Fléaux d'armes | Fléau d'armes | Flail | 13 | 0 | 0 | 1–61 | `1:5:100` |
| Lances | Lance | Spear | 29 | 7 | 1 | 1–79 | `1:5:100` |
| Sceptres | Sceptre | Sceptre | 15 | 0 | 1 | 1–61 | `1:5:100` |
| Arcs | Arc | Bow | 28 | 8 | 1 | 1–79 | `1:5:100 2:5:100` |
| Arbalètes | Arbalète | Crossbow | 30 | 5 | 3 | 1–79 | 2 châsses |
| Bâtons | Bâton | Staff | 14 | 0 | 4 | 1–65 | 2 châsses |
| Bâtons de combat | Bâton de combat | Warstaff | 28 | 5 | 6 | 1–79 | 2 châsses |
| Épées à deux mains | Épée à deux mains | Two Hand Sword | 26 | 2 | 9 | 1–79 | 2 châsses |
| Haches à deux mains | Hache à deux mains | Two Hand Axe | 13 | 0 | 0 | 1–61 | 2 châsses |
| Masses à deux mains | Masse à deux mains | Two Hand Mace | 26 | 9 | 8 | 1–79 | 2 châsses |
| Talismans | Talisman | Talisman | 25 | 4 | 2 | 1–79 | 2 châsses |
| Pièges | Piège | TrapTool | 22 | 0 | 0 | 1–79 | 2 châsses |
| Casques | Casque | Helmet | 115 | 94 | 53 | 1–80 | 1 châsse |
| Armures | Armure | Body Armour | 154 | 141 | 76 | 1–80 | 2 châsses |
| Gants | Gants | Gloves | 90 | 76 | 38 | 1–80 | 1 châsse |
| Bottes | Bottes | Boots | 90 | 76 | 27 | 1–80 | 1 châsse |
| Pavois | Pavois | TowerShield | 25 | 20 | 15 | 1–80 | 1 châsse |
| Écus | Écu | CrestShield | 21 | 18 | 6 | 1–80 | 1 châsse |
| Targes | Targe | Targe | 21 | 18 | 7 | 1–80 | 1 châsse |
| Bocles | Bocle | Buckler | 23 | 20 | 8 | 1–80 | 1 châsse |
| Foci | Focus | Focus | 23 | 20 | 8 | 1–80 | 1 châsse |
| Joyaux | Joyau | Jewel | 8 | 0 | 1 | 20 | — |
| Bras transcendant | Membre transcendant | IncursionArm | 6 | 0 | 0 | 1 | — |
| Jambe transcendante | Membre transcendant | IncursionLeg | 6 | 0 | 0 | 1 | — |
| Pièce | Pièce | AssassinCoin | 2 | 0 | 0 | 1 | — (Magique seulement) |
| Cannes à pêche | Canne à pêche | FishingRod | 1 | 0 | 0 | 1 | — |

¹ Bijoux, ceintures et carquois : `socket_info = "0:1:1 1:9999:100 2:9999:90 3:9999:80 4:9999:30 5:9999:20
6:9999:5"` — par défaut **0 châsse** (voir § 3.4). Le nom FR de la classe Écus contient une espace finale dans les
données (`"Écus "`) : à nettoyer. Total : **1 077 normales + 532 runeforgées = 1 609 affichables** ; PoB contient
1 910 entrées (301 cachées).

**Erreurs de libellés FR dans l'outil 0.5** (`ITEM_CLASSES` de `scripts/data/items.mjs`) : « Targe » pour Buckler
(officiel : **Bocle**), « Bouclier » unique (à éclater en **Pavois / Écus / Targes / Bocles**), « Anneau » (officiel :
**Bague**), « Focaliseur » (officiel : **Focus**, pluriel **Foci**), « Fléau » (officiel : **Fléau d'armes**).

### 1.3 Emplacements d'équipement (inventaires)

| Emplacement | Id jeu | PoB | Condition d'accès **[données]** |
|---|---|---|---|
| Armes set 1 / set 2 | Weapon1/Offhand1, Weapon2/Offhand2 | Weapon 1/2, Weapon 1/2 Swap | — |
| **Armes set 3** | Weapon3/Offhand3 | Weapon 1/2 Set 3 | stat `enable_third_weapon_set` (Maître d'armes, nœud « Manifold Master », sans nom FR dans les données) |
| Casque, Armure, Gants, Bottes, Amulette, Ceinture | Helm1, BodyArmour1, Gloves1, Boots1, Amulet1, Belt1 | idem | — |
| Bagues 1 et 2 | Ring1, Ring2 | Ring 1/2 | — |
| **Bague 3** | Ring3 | Ring 3 | `enable_ring_slot_3` (Ritualiste, « Phalange dévoilée ») |
| Flacons 1–2, Charmes 1–6 | Flask1 (positions 0–7) | Flask 1/2, Charm 1–6 | Charmes : stat `num_charm_slots` (passifs) + implicites de ceinture `BeltImplicitCharmSlots1/2/3` (1, 1–2, 1–3) ; 6 au maximum **[officiel]** |
| **Chakra** | Chakra1 | — | `enable_chakras` (Artiste martial, « Méridiens runiques ») ; reçoit des Augmentations marquées `CanSocketInMartialArtistSlots` |
| **Pièces de Prospéro** | AssassinCoins1 | Prospero's Coin 1/2 | Assassin, « Lame de Prospéro » (`has_ascendancy_assassin_contracts`) — lien à confirmer |
| **Membres transcendants** | IncursionArmLeft/Right, IncursionLegLeft/Right | Arm 1/2, Leg 1/2 | à confirmer (mécanique de ligue ?) |
| Babiole (classe « Babioles ») | Trinket1 | Trinket | contenu annexe / ligue [à confirmer] |

### 1.4 Statistiques par famille de base

| Famille | Champs | Exemple 1.0 **[données]** |
|---|---|---|
| Pièces d'armure | Armure, Évasion, Bouclier d'énergie, malus de déplacement (515 bases à −5 / −4 / −3 / −1,5 %) | **Tiare kamasienne** (Kamasan Tiara) : 103 Bouclier d'énergie, 107 Int, niv. 75, aucun implicite. **Cuirasse de Seigneur de guerre** (Warlord Cuirass) : 496 Armure, −5 % de déplacement, 121 For |
| Boucliers | + Blocage | **Pavois de Tawhoan** (Tawhoan Tower Shield) : 264 Armure, 26 % Blocage, −3 % déplacement ; **Targe dorée** (Golden Targe) : 145 Armure / 132 Évasion, 25 % Blocage |
| Armes | Dégâts min/max, Touche critique, vitesse, portée, rechargement (arbalètes) | **Arc de fanatique** (Fanatic Bow) : 45–75 physiques, 6,5 % critique, 1,20 attaque/s, portée 120, 163 Dex, niv. 79, + implicite caché 28–64 dégâts de chaos (`BowImplicitBaseChaosDamage3`, stats `local_weapon_implicit_hidden_*`, sans texte) |
| Sceptres, certaines bases | Esprit (`ItemSpirit`) | sceptres : 100 |
| Baguettes, bâtons, sceptres, pièges… | Aptitude octroyée (`ItemInherentSkills`) | ex. « Octroie l'Aptitude : … » |
| Flacons / Charmes | récupération, charges, durée (`Flasks`, `CharmEmpowerments`) | |

### 1.5 Prérequis

- **Attributs** : `AttributeRequirements` directement. **[données]**
- **Niveau requis** : *pas de colonne dans les données*. Règle d'export PoB **[PoB]** : niveau requis =
  `DropLevel` si la base a des dégâts/défenses, une aptitude intrinsèque ou des attributs requis **et**
  `DropLevel > 4` (flacons/charmes : `> 2`), puis maximum avec `floor(0,8 × niveau de l'implicite)`. Sur un objet
  façonné, PoB prend `max(niveau de la base, niveau de la rune enchâssée, floor(0,8 × niveau de chaque affixe))`.
  Cohérent avec le jeu, mais non trouvé tel quel dans les données **[à confirmer]**.
- La 1.0 a modifié beaucoup de prérequis (ex. Arbalète bandée « Flexed Crossbow » 77 → 67, Arc lourd « Heavy Bow »
  65 → 61, Arbalète tendue « Tense Crossbow » 1 → 5) : **197 niveaux requis** et **195 attributs** changés sur 1 462 bases communes.

### 1.6 Implicites et étiquettes

- Implicites : `BaseItemTypes.Implicit_Mods` → table `Mods` (type de génération 3). Fixes pour une base, leurs
  valeurs varient dans une plage. Certains implicites **ajoutent des étiquettes** (colonne `Tags` du mod, ex. une
  Bague agrippante gagne `ring` + étiquettes de l'Arbre de la genèse) et des effets spéciaux : « Cet objet gagne les
  bonus des Objets Enchâssés comme s'il s'agissait de Gants » (Bague agrippante), « … d'un Casque » (Amulette
  coronale), « … de Bottes » + « Possède 1 Emplacement de Charme » (Ceinture grouillante).
- **Étiquettes complètes d'une base** = chaîne d'héritage des fichiers `.it` (`tag` / `remove_tag`) +
  `BaseItemTypes.Tags` + `Tags` des implicites. `BaseItemTypes.Tags` seul **ne suffit pas** (il manque `helmet`,
  `armour`, `default`, `ring`…). Vérifié contre RePoE : 2 240 bases d'équipement identiques, 14 différences (toutes
  dues aux étiquettes ajoutées par un implicite ; RePoE ignore aussi `remove_tag` pour la canne à pêche).
- **223 implicites** ont changé entre 0.5 et 1.0 sur les bases communes.

### 1.7 Comparaison avec `data/items.json` (outil 0.5)

`data/items.json` : 33 classes, 1 837 entrées de bases (1 750 vraies bases reliées à PoB 0.5 + 87 parasites :
alliages, essences, runes…), 433 uniques.

| Constat sur les 1 750 bases de l'outil | Nombre |
|---|---|
| Conservées en 1.0 (même nom) | 1 462 |
| Renommées (`RenamedBases_1_0.lua` de PoB) | 29 |
| Devenues cachées (surtout « runomaîtrisées », aussi Heartwood Shortbow, Twisted Wand, Timeless Jewel…) | 240 |
| Disparues (bases provisoires 0.5 d'épées, dagues, pièges : Blessed Claymore, Arced Longsword, Keen/Iron/Obsidian/Stone/Broad/Rippled Greatsword, Ancient/Flanged Greatblade, Ultra Greatsword, Kris Knife, Vampiric Blade, Arcane Dirk, Dart/Shrapnel/Intricate/Incense/Coiled Trap) | 19 |
| **Nouvelles bases affichables** (dont 7 runeforgées) : 23 épées à deux mains, 11 à une main, 11 dagues, 14 pièges, 12 membres transcendants, Pièce de Prospéro, Canne à pêche, 3 arbalètes, 2 arcs, Golden Plate/Greaves/Bracers/Shield, Radiant Focus, Temple Spear, Pious Quarterstaff, Searing Wand | 93 |
| Runeforgées : 732 dans l'outil 0.5 → 514 noms « Runeforged … » affichables en 1.0 (532 bases) | |

Exemples de renommages (PoB) : Armoured Vest → Adorned Coat, Devout Garb → Umbral Garb, Mail Coat → Belted Coat,
Plated Raiment → Scholar's Raiment, Slayer Armour → Overclad Armour, Torment Jacket → Reckoner Jacket, Steeltoe
Boots → Studded Boots, Elegant Focus → Attuned Focus, Magus Focus → Oracular Focus, Grand Mitts → Destroyer Mitts,
Armoured Cap → Plumed Cap, Pious Sceptre → Chronal Sceptre, Sword Spear → Bladed Spear, Spriggan Staff → Druidic
Staff, Wyrm Quarterstaff → Aeonic Quarterstaff (+ variantes runeforgées). Ce fichier sert directement à la
**migration des builds**.

**Forge runique** : `Expedition2VerisiumCrafts` = 811 recettes (495 base → base runeforgée, 316 propres à un
unique, dont les runomaîtrisés). Matériaux : Vérisium (740 recettes), Vérisium exceptionnel (94), insignes
(Medved 128, Olroth 45, Vorana 77, Uthred 66). Utile au wiki (« comment obtenir cette base »).

---

## 2. Affixes

### 2.1 La table `Mods` (18 698 lignes) **[données]**

| Colonne | Sens |
|---|---|
| `Id` | identifiant (ex. `IncreasedLife10`) — **c'est lui qu'il faut stocker** dans un objet |
| `Domain` | contexte d'apparition (voir tableau) |
| `GenerationType` | 1 préfixe, 2 suffixe, 3 unique/implicite, 5 corruption, 11 essence (monstres)… |
| `Level` | niveau d'objet minimal ; `MaxLevel` = 100 pour tous les affixes d'objet ; `SpawnLevel_Override` = 30 pour 4 mods |
| `Families` → `ModFamily` | **un seul mod par famille** sur un objet (les paliers d'une même stat partagent la famille) |
| `ModType` | regroupement en « type » (ex. `IncreasedLife`), sert à afficher les paliers |
| `Stat1..6` + `Stat1..6Value` (min, max) | stats (`Stats`) et plages de valeurs |
| `SpawnWeight_Tags` / `SpawnWeight_Values` | poids d'apparition par étiquette (**0 ou 1 seulement en 1.0**) |
| `GenerationWeight_Tags` / `_Values` | multiplicateurs (en %) |
| `Tags` | étiquettes **ajoutées** à l'objet (implicites) |
| `Name` | nom d'affixe (« Fécond », « du Phoque ») — FR dans la table `Mods` French |
| `HasHardmodeStatValues`, `Stat*Hardmode` | valeurs du mode « difficile » : voir § 2.7 |

| Domaine (nom RePoE) | Contenu | Utilité éditeur |
|---|---|---|
| 1 `item` | affixes, implicites, corruption des objets | **oui** |
| 2 `flask` | flacons et charmes | **oui** |
| 11 `misc` | joyaux (PoB : étiquette `default` → `jewel`) | **oui** |
| 28 `desecrated` | **Modificateurs Profanés** | **oui** |
| 30 `conquerors` | **Marques de sang** (« Bloodmarked » dans PoB) | **oui** |
| 40 `assassin_coin` | Pièce de Prospéro | **oui** |
| 39 | membres transcendants (implicites seulement) | oui (implicites) |
| 27 `veiled`, 29 `reforged` | intermédiaires (voilés, reforge) | non |
| 3 monstres, 6 zones, … | hors objets | non |

Les noms d'énumérations du `schema.json` sont hérités de PoE1 et **ne correspondent pas** aux domaines PoE2 :
utiliser les numéros.

### 2.2 Algorithme « affixes possibles sur une base » (validé)

1. **Étiquettes de la base** (§ 1.6) : chaîne `.it` + `BaseItemTypes.Tags` + étiquettes des implicites.
2. **Filtre domaine** selon la classe : 1 (équipement), 2 (flacons, charmes), 11 (joyaux), 40 (Pièce) ; 28 / 30
   pour les sources Profané / Marques de sang.
3. **Filtre type** : `GenerationType` 1 (préfixe) ou 2 (suffixe) ; 5 pour la corruption.
4. **Poids** : parcourir `SpawnWeight_Tags` **dans l'ordre** ; le **premier** dont l'étiquette est portée par la
   base donne le poids (puis on s'arrête). Poids > 0 → possible. Ensuite, multiplier par le premier
   `GenerationWeight` qui correspond (`× valeur / 100`). C'est exactement `Item:GetModSpawnWeight` de PoB.
5. **Niveau** : `Level ≤ niveau de l'objet` (PoB ne filtre pas par niveau en façonnage libre ; l'éditeur doit le
   faire).
6. **Famille** : exclure les mods dont une famille est déjà présente sur l'objet.
7. **Limites de rareté** (`Rarity`, § 2.4).

**Validation** : liste identique à celle de PoB (`ModItem`) pour Tiare kamasienne (125 mods), Arc de fanatique
(144), Grand apparat (203), Couronne en or (97), Massue de destruction (155), Mechanised Trap (149, non traduit),
Bâton vorace (158), Carquois viscéral (97), Baguette de duel (152), Arbalète de siège (151). Seul écart : Bague
biostatique 203 contre 282 dans PoB, car PoB ajoute à toutes les bagues et ceintures les étiquettes `genesis_tree_minion` / `genesis_tree_caster`
(mods façonnés par l'**Arbre de la genèse**, l'arbre de la mécanique de Brèche alimenté au « Sang de Ruchené », ex.
`MinionDamage` avec `belt=0, genesis_tree_minion=1`). Ces mods ne sont donc possibles **que via cet arbre** : à
traiter comme une source de façonnage à part, pas comme des affixes normaux de bague/ceinture **[déduit]**.

**Volumes** : 1 590 affixes du domaine 1 avec poids > 0 (907 préfixes, 683 suffixes), niveau max 82. **1 113 autres
affixes du domaine 1 ont un poids nul partout** (anciennes versions 0.x, mods réservés aux essences…) : à exclure de
« possible » mais à **garder pour lire les objets importés** (PoB, texte copié).

Taille du choix par base représentative (préfixes / suffixes, tous paliers) : Casque (Bouclier d'énergie) 59/66 · Armure (Bouclier d'énergie) 59/82 ·
Gants Armure 83/99 · Bague 100/103 · Amulette 81/131 · Ceinture 58/82 · Arc 71/73 · Arbalète 71/80 · Épée à deux
mains 70/91 · Baguette 67/85 · Bâton 73/85 · Sceptre 74/76 · Focus 40/68 · Carquois 53/44 · Piège 71/78 · Joyau
29/24 · Flacon de Vie 33/24 · Charme 27/24 · Pièce de Prospéro 142/179 · Membres transcendants 0/0.

### 2.3 Paliers et niveau d'objet

Un « type » d'affixe (`ModType`, ex. `IncreasedLife`) a plusieurs **paliers** (mods distincts de même famille), du
plus faible (niveau 1) au plus fort. Exemple **Vie maximale** sur casque : 10 paliers aux niveaux 1, 6, 16, 24,
33, 38, 46, 54, 60, 65 ; T10 `IncreasedLife1` (niv. 1, « Tonique » / Hale) +10–19 … T1 `IncreasedLife10` (niv. 65,
« Fécond » / Fecund) +160–179. `IncreasedLife13` (« Prime », +225–250) n'existe que sur les armures.

Le **numéro de palier** (T1, T2…) n'est pas stocké : il se déduit en triant les mods possibles d'un même
`ModType` sur la base par `Level` décroissant.

### 2.4 Nombre d'affixes par rareté **[données]** (table `Rarity`)

| Rareté | Mods | Préfixes max | Suffixes max |
|---|---|---|---|
| Normal | 0 | 0 | 0 |
| Magique | 1–2 | 1 | 1 |
| Rare | 4–6 | 3 | 3 |
| Unique | texte fixe | — | — |

Exceptions : joyaux limités à 4 affixes (PoB, non trouvé dans les données) ; flacons sans rareté Rare (`.it` :
`enable_rarity`) ; Pièce de Prospéro **Magique seulement** ; certaines stats modifient les limites
(« +N préfixes/suffixes autorisés », gérées par PoB).

### 2.5 Autres sources de modificateurs

| Source | Où | Volumes / exemples **[données]** |
|---|---|---|
| **Implicites** | `Implicit_Mods` (gen. 3) | fixes par base |
| **Corruption** (Orbe vaal) | domaine 1, gen. 5, niveau 1 | 108 mods ; possibles : casque 9 (ex. +20–30 d'Esprit, +1 au maximum de Charges de puissance, +1–3 % à la Résistance au froid maximale), arc 11 (ex. projectile supplémentaire), bague 12 ; + 8 « corruptions spéciales » (gen. 3) |
| **Essences** | `Essences` (95, dont 19 parfaites), `EssenceMods` (180 = Essence × `EssenceTargetItemCategories` (51) → Mod) | mineure / normale / majeure = paliers normaux imposés (Glace mineure niv. 8, normale 46, majeure 60) ; **parfaite = mod exclusif** (ex. `EssenceDamageasExtraCold1`, niv. 72 : « Rajoute 15–20 % des Dégâts sous forme de Dégâts de Froid ») ; `EssenceReplacementType` 1 (Brèche) |
| **Modificateurs Profanés** | domaine 28, étiquettes `unveiled_mod` + `ulaman_mod` / `amanamu_mod` / `kurgal_mod` | révélés au Puits des Âmes ; Tiare kamasienne : 12 possibles (tous suffixes), Arc de fanatique : 17 ; ne peuvent pas être fissurés **[officiel]** |
| **Marques de sang** | domaine 30 | 70 suffixes ; casque 3, arc 4 ; toujours **fissurés** à la reforge (PoB) ; définition du glossaire non traduite en FR |
| **Influence runique** (PoB `runeInfluences`) | `Expedition2WarpingRuneStatToTag` (6 lignes) | Bottes : chronomancie ; Gants : tireur / décomposition ; Casque : berserk ; Arme et arme de lanceur : destruction ; Armure : âme |
| **Forgemarques** (reforge) | glossaire | modificateurs inachevés révélés au « Reforging Bench » (non traduit dans le client FR) en nouveaux mods fissurés ; Forgemarques améliorantes ; paliers Greater 35 / Perfect 50 |
| **Pièce de Prospéro** | domaine 40 | 142 préfixes / 179 suffixes possibles |
| **Membres transcendants** | domaine 39 | implicites seulement ; le fichier PoB `ModIncursionLimb` est vide (PoB cherche le domaine 37) |

### 2.6 Exemple complet n° 1 — Tiare kamasienne (Casque, Bouclier d'énergie)

Base : *Kamasan Tiara*, DropLevel 75, étiquettes `default, armour, helmet, int_armour`, 103 Bouclier d'énergie,
107 Int, aucun implicite. **8 types de préfixes, 12 types de suffixes, 125 mods** au total. Valeurs du palier le
plus fort ← plus faible ; noms FR : plus faible / plus fort. Textes FR générés depuis les descriptions de stats.

| Type | Palier max | Paliers | Niveaux | Palier min | Noms FR | `ModType` |
|---|---|---|---|---|---|---|
| Préfixe | +(451—550) au Score de Précision | 9 | 1, 11, 18, 26, 36, 48, 58, 67, 76 | +(11—32) | Précis / de l'Amazone | `IncreasedAccuracy` |
| Préfixe | +(160—179) de Vie maximale | 10 | 1, 6, 16, 24, 33, 38, 46, 54, 60, 65 | +(10—19) | Tonique / Fécond | `IncreasedLife` |
| Préfixe | +(125—149) de Mana maximal | 10 | 1, 6, 16, 25, 33, 38, 46, 54, 60, 65 | +(10—14) | Béryl / Marine | `IncreasedMana` |
| Préfixe | (16—19)% d'Augmentation de la Rareté des Objets cédés | 3 | 10, 29, 47 | (8—11)% | de la Pie / du Dragon | `ItemFoundRarityIncreasePrefix` |
| Préfixe | +(61—73) de Bouclier d'énergie maximal | 8 | 1, 8, 16, 25, 33, 46, 54, 60 | +(10—17) | Brillant / Éblouissant | `BaseLocalDefences` |
| Préfixe | (92—100)% d'Augmentation du Bouclier d'énergie | 7 | 2, 16, 33, 46, 54, 60, 65 | (15—26)% | Protecteur / Imprenable | `DefencesPercent` |
| Préfixe | (39—42)% d'Augmentation du Bouclier d'énergie ; +(42—49) de Vie maximale | 6 | 8, 16, 33, 46, 60, 78 | (6—13)% ; +(7—10) | du Moine / du Pape | `BaseLocalDefencesAndLife` |
| Préfixe | (39—42)% d'Augmentation du Bouclier d'énergie ; +(33—39) de Mana maximal | 6 | 8, 16, 33, 46, 60, 78 | (6—13)% ; +(6—8) | Imprégné / de l'Ange | `BaseLocalDefencesAndMana` |
| Suffixe | +(24—27)% à la Résistance au chaos | 6 | 16, 30, 44, 56, 68, 81 | +(4—7)% | de l'Égaré / de Bameth | `ChaosResistance` |
| Suffixe | +(41—45)% à la Résistance au froid | 8 | 1, 14, 26, 38, 50, 60, 71, 82 | +(6—10)% | du Phoque / de Haast | `ColdResistance` |
| Suffixe | +(41—45)% à la Résistance au feu | 8 | 1, 12, 24, 36, 48, 60, 71, 82 | +(6—10)% | du Dragonnet / de Tzteosh | `FireResistance` |
| Suffixe | +(41—45)% à la Résistance à la foudre | 8 | 1, 13, 25, 37, 49, 60, 71, 82 | +(6—10)% | du Nuage / d'Ephij | `LightningResistance` |
| Suffixe | (30—34)% d'Augmentation des Chances de Touche critique | 5 | 5, 20, 30, 44, 58 | (10—14)% | de la Menace / de la Ruine | `CriticalStrikeChanceIncrease` |
| Suffixe | (16—19)% d'Augmentation du Taux de recharge du Bouclier d'énergie | 1 | 48 | — | de l'Amortissement | `EnergyShieldRegeneration` |
| Suffixe | +2 au Niveau de toutes les Aptitudes de Créatures | 2 | 5, 41 | +1 | du Contremaître / du Despote | `IncreaseSocketedGemLevel` |
| Suffixe | +(34—36) d'Intelligence | 9 | 1, 11, 22, 33, 44, 55, 66, 74, 81 | +(5—8) | de l'Élève / du Génie | `Intelligence` |
| Suffixe | (15—18)% d'Augmentation de la Rareté des Objets cédés | 3 | 3, 24, 40 | (6—10)% | du Pillage / de l'Archéologie | `ItemFoundRarityIncrease` |
| Suffixe | (18.1—23) de Vie Régénérée par seconde | 8 | 1, 5, 11, 17, 26, 35, 47, 58 | (1—2) | du Triton / de la Récupération | `LifeRegeneration` |
| Suffixe | 15% d'Augmentation du Rayonnement lumineux ; +(41—60) au Score de Précision | 3 | 8, 15, 30 | 5% ; +(10—20) | du Rayonnement / de la Radiance | `LightRadiusAndAccuracy` |
| Suffixe | 35% de Réduction du prérequis d'Attributs | 5 | 24, 32, 40, 52, 60 | 15% | du Valeureux / du Compétent | `LocalAttributeRequirements` |

À noter : à niveau d'objet 75 (niveau d'apparition de la base), les paliers de niveau 76 à 82 (Précision T1,
Résistances T1, Bouclier d'énergie % + Vie T1…) **ne sont pas** accessibles. En plus : 9 corruptions, 12 Profanés, 3 Marques de sang.

### 2.7 Exemple complet n° 2 — Arc de fanatique (arme)

Base : *Fanatic Bow*, DropLevel 79, niveau requis 79, 163 Dex, 45–75 physiques, 6,5 % critique, 1,20 attaque/s,
portée 120, implicite caché 28–64 chaos ; étiquettes `default, weapon, twohand, bow, ranged, two_hand_weapon`.
**8 types de préfixes, 16 types de suffixes, 144 mods.**

| Type | Palier max | Paliers | Niveaux | Palier min | Noms FR | `ModType` |
|---|---|---|---|---|---|---|
| Préfixe | (87—100)% d'Augmentation des Dégâts Élémentaires avec les Attaques | 6 | 4, 16, 33, 46, 60, 81 | (19—35)% | Catalysant / Dévastateur | `IncreasedWeaponElementalDamagePercent` |
| Préfixe | +(551—650) au Score de Précision | 10 | 8, 13, 18, 26, 36, 48, 58, 67, 76, 82 | +(11—32) | Précis / de la Valkyrie | `IncreasedAccuracy` |
| Préfixe | Ajoute (72—81) à (110—123) Dégâts de Froid | 10 | 1, 8, 16, 33, 46, 54, 60, 65, 75, 81 | (1—2) à (3—4) | Froid / Cristallisant | `ColdDamage` |
| Préfixe | Ajoute (88—101) à (133—154) Dégâts de Feu | 10 | idem | (1—2) à (3—5) | Chauffé / Carbonisant | `FireDamage` |
| Préfixe | Ajoute (1—12) à (202—234) Dégâts de Foudre | 10 | idem | 1 à (4—6) | Bourdonnant / Pulvérisant | `LightningDamage` |
| Préfixe | Ajoute (26—39) à (44—66) Dégâts Physiques | 9 | 1, 8, 16, 33, 46, 54, 60, 65, 75 | (1—2) à (4—5) | Éclatant / Flamboyant | `PhysicalDamage` |
| Préfixe | (75—79)% d'Augmentation des Dégâts Physiques ; +(175—200) au Score de Précision | 8 | 8, 14, 23, 38, 54, 65, 70, 81 | (15—19)% ; +(16—20) | de l'Écuyer / du Dictateur | `LocalIncreasedPhysicalDamagePercentAndAccuracyRating` |
| Préfixe | (170—179)% d'Augmentation des Dégâts Physiques | 8 | 1, 8, 16, 33, 46, 60, 75, 82 | (40—49)% | Lourd / Impitoyable | `LocalPhysicalDamagePercent` |
| Suffixe | Les Attaques à l'Arc ont +(175—200)% de chances Cumulatives de tirer un Projectile supplémentaire | 4 | 46, 55, 66, 82 | +(25—50)% | du Surplus / de la Multitude | `AdditionalArrows` |
| Suffixe | Lorsque vous gagnez une Charge de frénésie, vous avez (30—50)% de chances de gagner une Charge de frénésie supplémentaire | 1 | 50 | — | *of Frenzy* (non traduit) | `AdditionalChargeChance` |
| Suffixe | Les Altérations infligeant des Dégâts que vous infligez ont (31—45)% d'Augmentation d'Amplitude | 2 | 55, 70 | (20—30)% | *of Slow Demise / of Degeneration* (non traduits) | `AilmentEffect` |
| Suffixe | +(31—33) de Dextérité | 8 | 1, 11, 22, 33, 44, 55, 66, 74 | +(5—8) | de la Mangouste / de l'Apparition | `Dexterity` |
| Suffixe | +4 au Niveau de toutes les Aptitudes à Projectiles | 4 | 18, 36, 55, 81 | +1 | du Fléchier / du Tireur | `IncreaseSocketedGemLevel` |
| Suffixe | Octroie 5 de Vie par Ennemi Touché | 4 | 8, 20, 30, 40 | 2 | du Rajeunissement / de la Subsistance | `LifeGainPerTarget` |
| Suffixe | Vous gagnez (69—84) de Vie par Ennemi Tué | 8 | 1, 11, 22, 33, 44, 55, 66, 77 | (4—6) | du Succès / de la Légende | `LifeGainedFromEnemyDeath` |
| Suffixe | (9—9.9)% des Dégâts Physiques Drainent de la Vie | 4 | 21, 38, 54, 65 | (6—6.9)% | de la Locuste / du Vampire | `LifeLeech` |
| Suffixe | 35% de Réduction du prérequis d'Attributs | 5 | 24, 32, 40, 52, 60 | 15% | du Valeureux / du Compétent | `LocalAttributeRequirements` |
| Suffixe | (57—66)% d'Augmentation des Chances de Touche critique | 6 | 1, 20, 30, 44, 59, 73 | (10—16)% | *of Menace / of Unmaking* (non traduits) | `CriticalStrikeChanceIncrease` |
| Suffixe | +(23—25)% au Bonus de Dégâts Critiques | 6 | 8, 21, 30, 44, 59, 73 | +(10—11)% | de l'Ire / de la Destruction | `CriticalStrikeMultiplier` |
| Suffixe | (17—19)% d'Augmentation de la Vitesse d'Attaque | 5 | 1, 11, 22, 30, 37 | (5—7)% | de l'Adresse / de l'Acclamation | `IncreasedAttackSpeed` |
| Suffixe | 15% d'Augmentation du Rayonnement lumineux ; +(41—60) au Score de Précision | 3 | 8, 15, 30 | 5% ; +(10—20) | du Rayonnement / de la Radiance | `LightRadiusAndAccuracy` |
| Suffixe | Vous gagnez (36—45) de Mana par Ennemi Tué | 8 | 1, 12, 23, 34, 45, 56, 67, 78 | (2—3) | de l'Absorption / de l'Assimilation | `ManaGainedFromEnemyDeath` |
| Suffixe | (8—8.9)% des Dégâts Physiques Drainent du Mana | 4 | 21, 38, 54, 65 | (5—5.9)% | de l'Asséché / du Désespéré | `ManaLeech` |
| Suffixe | (10—20)% de Réduction de Pénalité de Vitesse de déplacement lorsque vous utilisez des Aptitudes pendant le déplacement | 1 | 55 | — | *of Unencumbrance* (non traduit) | `MovementVelocityPenalty` |

Le critique local des armes atteint bien 57–66 % (cohérent avec [03](03-nouveautes-1.0.md)). En plus : 11
corruptions, 17 Profanés, 4 Marques de sang.

### 2.8 Colonnes `Stat*Hardmode`

1 177 mods ont `HasHardmodeStatValues`, dont 1 146 avec des valeurs différentes. **Aucun n'est un affixe
d'objet** : uniquement des domaines monstres, cartes, cambriolage… (3, 6, 4, 15, 12, 18, 19, 23). Associé à
`CurrencyItems.ChangedForHardmode` (78 objets, ex. Pierres de Brèche), il s'agit d'un mode de difficulté à la
« Ruthless ». **Sans intérêt pour l'éditeur.** **[déduit]**

### 2.9 Noms FR des objets magiques et rares

- Les noms d'affixes FR contiennent un balisage d'accord : `<if:MS>{…}<elif:FS>{…}<elif:MP>{…}<elif:FP>{…}` (761
  des 1 492 préfixes d'objets). Le genre vient de `BaseItemTypes` (French) `.Inflection`.
- Format d'un nom Magique (`ClientStrings`) : FR `MagicNamePrefix` = « {0} {1} », `MagicNamePrefixSuffix` =
  « {0} {1} {2} » (**la base d'abord** : « Tiare kamasienne Féconde du Phoque ») ; EN « {1} {0} {2} ». Rares : noms
  aléatoires (`RareNameFormat2Words` FR « {1}{0} »).
- Couverture FR des 2 857 mods possibles (domaines 1, 2, 11, 28, 30, 40 ; préfixes, suffixes, corruption) :
  **2 704 textes FR complets**, 131 sans texte FR (ex. `MoreSpellDamageOnWeapon1–8`, le « davantage de dégâts des
  sorts » des armes de lanceur 1.0), 22 dont une stat n'a aucune description. 452 noms d'affixes sur 2 746 sont
  identiques en EN et en FR (en partie non traduits).

### 2.10 Recoupement RePoE / PoB

- RePoE `mods.min.json` / `base_items.min.json` 1.0.0.5.3 : mêmes mods, mêmes étiquettes (écarts § 1.6).
- PoB 0.27.0 : `Data/ModItem.lua`, `ModFlask`, `ModCharm`, `ModJewel`, `ModCorrupted`, `ModRunes`, `ModVeiled`
  (domaine 28 = Profanés), `Bloodmarked` (domaine 30), `ModAssassinCoin`, `ModIncursionLimb` (vide). Mêmes listes
  que mon calcul aux étiquettes de l'Arbre de la genèse près. Sources de façonnage dans PoB : PREFIX/SUFFIX, ESSENCE, DESECRATED,
  RUNEINFLUENCED, BLOODMARKED, EMOTION (joyaux), CUSTOM.

---

## 3. Objets à enchâsser (Augmentations)

### 3.1 Inventaire **[données]**

Table `SoulCores` (318 lignes) → `BaseItemTypes` pour le nom :

| Type (FR officiel) | Nombre | Niveaux | Remarque |
|---|---|---|---|
| **Runes** | 226 | 0 à 65 | mineure / normale / majeure / parfaite + runes nommées |
| **Noyaux d'âme** | 52 | | ex. **Noyau d'âme de Vizoma** (nouveau 1.0) |
| **Idoles** | 35 | | |
| **Yeux abyssaux** | 4 | 60 | limite « Augmentation antique » |
| **Brume figée** | 1 | | |

### 3.2 Effets par emplacement

- `SoulCoreStats` (539 lignes) : pour chaque Augmentation et chaque **catégorie** (`SoulCoreStatCategories`, 37 :
  Tout, Arme martiale, Arme de lanceur de sorts, Baguette ou Bâton, Pièce d'armure, Armure, Bottes, Gants, Casque,
  Bouclier, une par classe d'arme…) : `Stats` + `StatsValues`, et `BondedStats` = **« Modificateurs liés »**, actifs
  seulement pour le Chaman avec « Sagesse des Majis ».
- Exemple, **Rune du Désert** mineure / normale / majeure / parfaite (niveaux 0 / 15 / 30 / 50) : arme martiale
  « Ajoute 4–6 → 17–20 Dégâts de Feu » ; Baguette/Bâton 12 → 18 % de dégâts en Feu ; pièce d'armure +10 → +22 % à la
  Résistance au feu ; lié : 30 % d'amplitude d'Embrasement / +20 Vie +20 Mana.
- **Noyau d'âme de Vizoma** (limite 1) : +150 au Score de Précision (arme martiale), 20 % d'Augmentation des Chances
  de Touche critique des sorts.
- **Rune de la Libération** (ex-Rune of Acrobatics, niv. 15, limite 1) : arme « +1 Emplacement de Charme » ; bottes
  distance de roulade +0,3 m.
- 7 runes « Héritage d'Aldur » (limite 1 chacune) **[officiel]**, runes de Vision supprimées **[officiel]**.

### 3.3 Restrictions

| Drapeau (`SoulCores`) | Sens |
|---|---|
| `SoulCoreLimit` → `SoulCoreLimits` | GenericLimit1/2, **AncientAugment** (1, « Augmentation antique »), **AldursLegacyLimit1** (1, « Héritage d'Aldur ») |
| `IsSocketBound` | **Augmentations liées à une Châsse** (86 runes, 4 noyaux, 1 brume) : impossibles à retirer |
| `CanSocketInUniqueItems`, `CanSocketInJewellery`, `CanSocketInCorruptedSanctified` | autorisations |
| `CanSocketInMartialArtistSlots` | Chakras de l'Artiste martial |

Erreurs client utiles : « Impossible d'enchâsser une Rune, un Noyau d'âme ou une Idole… » / « La Rune ne peut pas
être Enchâssée dans cette Classe d'objet » (`ClientStrings`).

### 3.4 Nombre de châsses

- `.it` `socket_info` : pièces d'armure (hors armure) et armes à une main `1:5:100` ; armures et armes à deux mains
  `1:5:100 2:5:100` ; bijoux/ceintures/carquois `0:1:1 1:9999:100 2:9999:90 …`. Lecture **[à confirmer]** : 1 châsse
  possible puis une 2ᵉ ; les bijoux n'en ont normalement aucune.
- **Orbe d'artificier** (description FR) : « Ajoute une Châsse d'Augmentation à une Arme martiale, une Baguette, un Bâton ou à
  une Pièce d'armure ».
- Limites PoB (`#socketLimit`) : **3** (armes à une main, casque/gants/bottes, boucliers, focus, sceptre, baguette),
  **4** (armes à deux mains, armure, arc, arbalète, bâton, talisman) ; implicite `SwordImplicitMaximumSockets1`
  (+1 châsse max : « Épée courte runique », Kalguuran Shortsword — nom non traduit en FR).
- Bijoux traités comme un autre emplacement : **Amulette coronale** (Casque), **Bague agrippante** (Gants),
  **Ceinture grouillante** (Bottes) — leurs châsses viennent probablement de l'Orbe d'artificier **[à
  confirmer]**.
- **Orbe d'extraction** : détruit l'objet et rend les Augmentations non liées.

---

## 4. Uniques

### 4.1 Où sont les modificateurs

- **Les fichiers du jeu n'ont pas la liste « unique → mods »** sous une forme exploitable directement ; PoB (export
  0.27.0) la fournit : `Data/Uniques/*.lua`, format
  `[[Nom\nBase\nVariant:…\nLeague:…\nSource:…\nImplicits: n\n{variant:1,2}{tags:…}ligne…]]`.
- 499 entrées / 497 noms (amulettes 33, ceintures 24, armures 76, bottes 30, arcs 13, arbalètes 7, dagues 4,
  flacons 19, focus 8, gants 41, casques 57, joyaux 10, masses 24, carquois 10, bagues 38, sceptres 12,
  boucliers 32, lances 11, bâtons 21, épées 12, talismans 6, baguettes 11) + **8 générés** par
  `Special/Generated.lua` (Against the Darkness, From Nothing, Prism of Belief, Megalomaniac, Flesh Crucible, Grip
  of Kulemak, Heart of the Well, Loreweave). Fichiers vides : pièces, membres, noyaux d'âme, haches, griffes,
  fléaux, pièges, cannes à pêche.
- Ligues d'origine (`League:`) : Dawn of the Hunt 106, Conquerors of Wraeclast 61, Runes of Aldur 41, Rise of the
  Abyssal 13, Fate of the Vaal 10, aucune 268 ; 49 ont une ligne `Source:`.
- Uniques renommés (PoB `renamedUniques`) : Aerisvane's Wings → Pledge of Absolution, Horns of Bynden → Horns of
  Brynden, Infernoclasp → Molten Tenet, Kingsguard → The Biting Gale, The Dancing Mirage → Vow of Naoma.

### 4.2 Noms FR

- **`Words`** (Wordlist 6 = UNIQUE_ITEM), table French, colonne **`Text2`** : ex. Trenchtimbre → « À l'unisson »,
  Headhunter → « Chasseur de têtes », Mageblood → « Sang de mage ». 43 noms identiques EN/FR (noms propres, latin).
- 12 noms PoB sans entrée `Words` → **API d'échange FR** : Vow of Naoma → « Vœu de Naoma », The Biting Gale → « La
  Bise glaçante », Molten Tenet → « Précepte incandescent », Pledge of Absolution → « Vœu d'absolution », Horns of
  Brynden → « Cornes de Brynden », Reverie → « Rêverie », Eshtera's Path → « Chemin d'Eshtéra », Splinter of
  Lorrata → « Esquille de Lorrata », Safrin's Resolve → « Détermination de Safrin », Zaida's Longevity → « Longévité
  de Zaïda », The Road Warrior → « Le Guerrier des routes » ; Byrnabas (graphie jeu : Brynabas) à vérifier.
- `UniqueStashLayout` : 517 lignes / 509 noms, avec icône (`ItemVisualIdentity.DDSFile`) et type. Différences de
  graphie jeu / PoB (Brynabas / Byrnabas, Splinter of Loratta / Lorrata, Horns of Bynden). Présents seulement dans le
  jeu : The Immortan, Husk of Dreams, Sekhema's Resolve (Feu/Froid/Foudre), Requiem, Echo of Kalandra, Zalatl's
  Ire, Gatecrasher, Graveturn Bell, Silver Wolves Heirloom (+ anciens noms comme Kingsguard).
- API d'échange : 846 entrées d'uniques EN/FR.

### 4.3 Lignes FR

Traduire chaque ligne EN par **gabarits** EN ↔ FR des descriptions de stats (`stat_descriptions.csd` +
`advanced_mod_stat_descriptions.csd` : 15 895 paires, 15 264 gabarits) : **3 029 lignes sur 3 648 (83,0 %)**
retrouvées. Échecs surtout « Grants Skill: Level (1-20) X » (noms de gemmes à traduire à part), « Feral » et lignes
spéciales. Meilleure solution **[déduit]** : relire les uniques comme des **listes de stats** (lier chaque ligne à
une stat puis la décrire en FR) plutôt que traduire du texte.

### 4.4 Nouveautés 1.0 vs `data/items.json`

- 77 noms PoB absents de l'outil, dont 5 renommages → **72 nouveaux** pour l'outil ; 13 noms de l'outil absents des
  fichiers PoB (5 renommés + 8 générés) → **aucun unique réellement retiré**.
- [03](03-nouveautes-1.0.md) annonce **67 nouveaux** uniques : l'écart (5) vient sans doute d'uniques déjà présents
  avant la 1.0 mais manquants dans les données de l'outil 0.5 **[à confirmer]**.
- 7 uniques nouveaux + 4 retravaillés absents de `Words` **[officiel / 03]**.

---

## 5. Objets par acte et par niveau

### 5.1 Règles de niveau

| Lien | Règle | Fiabilité |
|---|---|---|
| Niveau de zone → niveau de l'objet | objet trouvé = niveau du monstre / de la zone | **[déduit]** (convention du jeu, pas dans les données) |
| Niveau de l'objet → bases | `DropLevel ≤ niveau de l'objet` | **[données]** + convention |
| Niveau de l'objet → affixes | `Mods.Level ≤ niveau de l'objet` | **[données]** + convention |
| Affixes → niveau requis | `floor(0,8 × Level)` | **[PoB]** |
| Monnaies « supérieures / parfaites » | `TieredCurrency.MinimumModLevel` : Chaos sup./parfait 35/50, Transmutation 44/70, Augmentation 44/70, Exalté 35/50, Royal 35/50 | **[données]** |

### 5.2 Bases disponibles par acte

Tranches de niveau de zone (03) : A1 1–15, A2 16–32, A3 33–45, A4 46–53, A5 54–60, A6 61–64, fin de jeu 65+
(DropLevel max 80). Bases normales (1 077) dont le `DropLevel` tombe dans la tranche :

| Acte | Niveaux | Nouvelles bases | Cumul | Paliers d'affixes débloqués | Cumul |
|---|---|---|---|---|---|
| Acte 1 | 1–15 | 184 | 184 | 242 | 242 |
| Acte 2 | 16–32 | 146 | 330 | 252 | 494 |
| Acte 3 | 33–45 | 188 | 518 | 265 | 759 |
| Acte 4 | 46–53 | 103 | 621 | 147 | 906 |
| Acte 5 | 54–60 | 151 | 772 | 204 | 1 110 |
| Acte 6 | 61–64 | 67 | 839 | 28 | 1 138 |
| Fin de jeu | 65–82 | 238 | 1 077 | 452 | 1 590 |

Zones : `WorldAreas` (Id `G1_…` à `G6_…`), table `Acts` (Act1–6, Endgame = 10 ; `ConquerorsEzomytes/Maraketh/Karui`
11–13 hors campagne). Détail par zone : [08](08-donnees-wiki.md).

### 5.3 Uniques

Aucune table de restriction de butin trouvée. `UniqueOrigins` (150 : Kalguurien 15, Ezomyte 73, Vaal 61,
Seven-League 1 ; format FR « {0} : Kalguurien ») = **origine d'ambiance**, pas une règle de butin. Seule source
partielle : les lignes `Source:` de PoB (49 uniques, ex. boss). `UniqueGoldPrices` (631) donne un prix d'achat en or.
Un unique peut apparaître dès que sa base est disponible **[à confirmer]**.

---

## 6. Qualité et objets monétaires de façonnage

### 6.1 Qualité

- Glossaire : « La Qualité maximale par défaut est de 20 % » ; armes : 1 % de davantage de dégâts physiques par point
  de qualité ; pièces d'armure : 1 % de davantage de défenses ; flacons : récupération ; charmes : durée ; bijoux :
  types de qualité différents. `.it` : `max_quality = 20`.
- [03](03-nouveautes-1.0.md) annonce 50 % de qualité maximale (40 % avant) : sans doute le plafond avec des moyens
  spéciaux **[à confirmer]**.

### 6.2 Objets monétaires (`CurrencyItems`, 1 591 lignes avec `Description` FR)

| Objet (FR) | Effet (texte du client, résumé) | Simulable ? |
|---|---|---|
| Orbe de transmutation | Normal → Magique avec 1 mod | oui (tirage dans la liste possible) |
| Orbe d'augmentation | ajoute 1 mod à un Magique | oui |
| Orbe d'alchimie | Normal → Rare avec 4 mods | oui |
| Orbe royal | Magique → Rare + 1 mod | oui |
| Orbe exalté | ajoute 1 mod à un Rare | oui |
| Orbe du chaos | retire 1 mod et en ajoute 1 | oui |
| Orbe divin | relance les valeurs | oui (plages connues) |
| Orbe d'annulation | retire 1 mod | oui |
| Orbe de chance | Normal → rareté aléatoire | partiel |
| Orbe vaal | corrompt (mod de corruption, châsse…) | partiel (issues connues, probabilités non) |
| Orbe d'artificier | ajoute une Châsse | oui |
| Orbe de joaillier mineur / majeur / parfait | châsses de gemme (3 / 4 / 5) | hors objets |
| Ferraille d'armurier, Pierre à aiguiser de forgeron, Gravelet de l'arcaniste, Bulle de souffleur de verre, Prisme de lapidaire | qualité | oui (+ plafond) |
| Essences | mod imposé | oui (`EssenceMods`) |
| Orbe fissurant | fige un mod (≥ 4 mods fissurables, pas les Profanés) **[officiel]** | oui |
| Mèche de cheveux d'Hinekora, Miroir de Kalandra, Orbe d'extraction | aperçu / copie / extraction | non pertinent |

Versions **supérieures / parfaites** : niveau de mod minimal (§ 5.1). `CurrencyPerItemClassConditions` ne concerne que
les tablettes. **Les poids étant 0/1**, on peut lister les résultats possibles, **pas leurs probabilités** : un
simulateur de façonnage serait « tirage uniforme » **[déduit]**, donc à présenter comme indicatif.

Termes de glossaire disponibles : Augmentation, Noyau d'âme, Rune, Idole, Œil abyssal, Augmentations liées à une
Châsse, Modificateurs Profanés, Modificateurs fissurés, Objets corrompus, Objets sanctifiés (valeurs 78–122 %),
Objets reflétés, Présages, Forgemarques, Marques de sang, Pièces d'armure équipables, Armes martiales, Armes de
Lanceur de sorts, Accessoires, Équipement, Rareté des objets, Niveau d'objet maximal.

En-têtes du texte d'objet FR (`ClientStrings`) : « Classe d'objet », « Rareté » (Normal / Magique / Rare / Unique),
« Niveau de l'objet », « Châsses », « Prérequis », « Qualité », « Non identifié », « Corrompu »
(`[Corrupted|Corrompu]`), « Sanctifié », « Reflété », « Objet fissuré ».

---

## 7. Texte copié depuis le jeu — vérifié sur un vrai objet (21/12/2026)

Exemple fourni par l'utilisateur : rare « Scie de ronces », base *Dread Longsword* (Épée à deux mains), copie
**détaillée** (avec les en-têtes d'affixes), client FR 1.0.0c. Texte complet :
[`exemples/objet-scie-de-ronces.txt`](exemples/objet-scie-de-ronces.txt) — à garder comme cas de test de l'import.

### 7.1 Format

Blocs séparés par `--------`, dans cet ordre :
1. `Classe d'objet: Épées à deux mains` (**première ligne**, avant la rareté), `Rareté: Rare`, le nom (précédé
   d'une espace), la base.
2. Propriétés : `Qualité: +8% (augmented)`, `Dégâts Physiques: 162-336 (augmented)`,
   `Dégâts de foudre: 1-60 (lightning)`, `Chances de Touche critique: 5.00%`, `Attaques par seconde: 1.20`.
3. `Prérequis : Niveau 61, 109 (augmented) For, 78 (augmented) Dex` (espace avant « : », abréviations For / Dex).
4. `Châsses: S S` puis `Niveau de l'objet: 68`.
5. Bonus des runes **additionnés en une seule ligne** : `34% d'Augmentation des Dégâts Physiques (rune)` (deux
   runes ; 34 = par exemple Rune du Fer 16 + Rune du Fer majeure 18).
6. `{ Modificateur Implicite }` puis sa ligne.
7. Affixes : en-tête `{ Préfixe : « Vicieuse » (Palier : 5) — Dégâts, Physique, Attaque }` puis une ligne par stat.
   Chaque valeur est suivie de la plage du palier : `99(85-109)%`, `Ajoute 1(1-4) à 60(48-70)`. Affixe hybride =
   un en-tête et deux lignes. Valeur fixe = pas de plage (`30% de Réduction du prérequis d'Attributs`). Certains
   en-têtes n'ont pas d'étiquettes (`{ Suffixe : « du Qualifié » (Palier : 2) }`).
- Décimales avec un **point**, même en français (`6.44(6-6.9)%`).
- Marqueurs entre parenthèses **restés en anglais** dans le client FR : `(augmented)`, `(lightning)`, `(rune)`.
  Pas encore vus : implicite d'un objet sans en-têtes, `(desecrated)`, `(fractured)`, `(enchant)`, unique, corrompu.
- **Trous de traduction dans le jeu lui-même** : la base « Dread Longsword » et l'implicite « Intimidate enemies in
  your Presence on kill » s'affichent en anglais dans le client FR. Le `.csd` n'a pas de ligne French pour
  `chance_to_intimidate_enemies_in_presence_on_killing_blow_%`, et 22 des 37 bases d'Épées à deux mains n'ont pas de
  nom FR : les ~4 % manquants sont bien absents du jeu, pas perdus par notre extraction. L'import doit donc accepter
  un mélange FR + EN.

### 7.2 Recoupement avec les données

| Élément | Affiché en jeu | Données / calcul | |
|---|---|---|---|
| Base | 1,20 attaque/s, 5,00 % | `WeaponTypes` : 54-112, 833 ms (1000/833 = 1,20), `CritChance` 500 | ✓ |
| Dégâts physiques | 162-336 | 54 × (1 + (99 + 45 + 34)/100) × (1 + 8/100) = 162,1 ; 112 × 2,78 × 1,08 = 336,3 | ✓ |
| Dégâts de foudre | 1-60 | ajout local seul, sans qualité | ✓ |
| Niveau requis | 61 | `DropLevel` 61 ; plus haut affixe niv 54 → 0,8 × 54 = 43 < 61 | ✓ |
| Plages des affixes | 85-109, 45-54 + 98-123, 1-4 à 48-70, 17-19, 6-6,9 | `Stat*Value` identiques (le Vol de vie est en ‱ : 600-690) | ✓ |
| Paliers | 5, 4, 7, 2, 3, 4 | voir ci-dessous | ✓ |
| Attributs requis | 109 For, 78 Dex | 75 / 53 → 52 / 37 avec −30 % | ✗ voir 7.3 |

- **La qualité d'une arme est un multiplicateur à part** (« davantage »), pas une augmentation additionnée aux
  augmentations locales : en l'additionnant on obtiendrait 154-320. C'est la formule de PoB
  (`Item.lua` : `round((base + plat local) × (1 + inc local/100) × (1 + Q/100))`).
- **Palier** = rang de l'affixe dans sa famille (même `ModType`, mêmes étiquettes d'apparition, même type
  préfixe/suffixe), **1 = le plus haut niveau**, en comptant tous les paliers, même ceux au-dessus du niveau de
  l'objet. Vicieuse = `LocalIncreasedPhysicalDamagePercent4` (niv 33), 5ᵉ sur 8 ; du Champion =
  `LocalIncreasedPhysicalDamagePercentAndAccuracyRating5` (niv 54), 4ᵉ sur 8 ; Craquante =
  `LocalAddedLightningDamageTwoHand4` (niv 33), 7ᵉ sur 10 ; du Qualifié = `ReducedLocalAttributeRequirements4`
  (niv 52), 2ᵉ sur 5 ; de la Furie = `LocalCriticalMultiplier4` (niv 44), 3ᵉ sur 6 ; de la Locuste =
  `LifeLeechLocal2` (niv 21), 4ᵉ sur 5.
- **Genre des noms d'affixes** : « Vicieuse » vient de `<if:MS>{Vicieux}<elif:FS>{Vicieuse}…`. La base n'a pas de
  genre (`Inflection` vide, comme 778 bases non traduites) et le jeu a pris le **féminin singulier** (Épée ?). Règle
  par défaut à confirmer sur une base masculine non traduite.

### 7.3 Prérequis d'attributs : l'infobulle tient compte du personnage

- Données : 75 For / 53 Dex (`AttributeRequirements`, identique à PoB) ; avec −30 % : `floor` → 52 / 37.
- API d'échange (10 « Dread Longsword » en vente le 21/12) : 75 / 53 sans réduction, 52 / 37 avec −30 %, 60 / 42 avec
  −20 %, 63 / 45 avec −15 % → données et formule justes.
- Le jeu affiche 109 / 78 pour l'objet **porté** : l'écart vient de modificateurs **du personnage** (l'infobulle
  montre les prérequis finaux). Source non identifiée : aucun passif (arbre ni ascendance) n'augmente ces prérequis
  (les nœuds du Maître d'armes « Manifold Master » −20 % et « Vaal Artefacts » −30 % les réduisent) ; seuls trois
  modificateurs d'uniques les augmentent (+10, +25, +50 %). Facteur observé ≈ × 2,1 sur la valeur à −30 %.
- Conséquence : l'éditeur d'objets affiche les prérequis **de l'objet** ; le moteur de calcul (Acte 3) applique
  ensuite ceux du personnage. À l'import d'une copie, ne pas prendre ces nombres comme valeurs de l'objet.

### 7.4 L'outil actuel ne lit pas ce format

`parseItemText` (`src/core/items-text.mjs`) attend la rareté en première ligne : sur cette copie il donne
nom = « Rareté: Rare », base = « Scie de ronces », qualité 0 (il cherche `Quality:`), et range toutes les propriétés
parmi les modificateurs, plages comprises ; l'implicite n'est pas reconnu. **À réécrire en 2.4**, avec
`exemples/objet-scie-de-ronces.txt` comme premier test (résultat attendu : base, rareté, niveau d'objet, qualité,
châsses, runes, implicite, 6 affixes avec id de mod, palier et valeur).

## Ce qu'il faudra changer (Acte 2)

| Fichier | Changement |
|---|---|
| `scripts/data/items.mjs` | Abandonner poe2db pour les objets. Lire `BaseItemTypes` (EN/FR), `ItemClasses`, `ItemClassCategories`, `ArmourTypes`, `WeaponTypes`, `ShieldTypes`, `AttributeRequirements`, `ItemSpirit`, `ItemInherentSkills`, `Flasks` + étiquettes `.it`. Garder la liste « affichable » de PoB (cachées : Id avec `Unique`, « runomaîtrisées »). **Remplacer `ITEM_CLASSES`** par les 39 classes et leurs libellés FR officiels (Bague, Bocle, Focus/Foci, Fléau d'armes, Pavois/Écus/Targes). Supprimer les 87 entrées parasites. Uniques : PoB `Data/Uniques` + `Special/Generated.lua` ; noms FR `Words.Text2` puis API d'échange en secours. |
| *nouveau* `scripts/data/mods.mjs` | Exporter les mods utiles (domaines 1, 2, 11, 28, 30, 39, 40 ; préfixes, suffixes, corruption, implicites, essences) avec `Level`, familles, `ModType`, stats + plages, poids, noms EN/FR ; plus les mods à poids nul (marqués) pour l'import. |
| *nouveau* `scripts/data/stat-texts.mjs` | Gabarits EN/FR des descriptions de stats (`.csd`) pour toutes les stats utilisées, avec leurs fonctions de format (`negate`, `divide_by_one_hundred`, `per_minute_to_per_second`, `milliseconds_to_seconds`…). Partagé avec l'étape 1.6. |
| `src/core/items-text.mjs` | `translateLine` : passer de la table de l'API d'échange aux gabarits des descriptions de stats. `parseItemText` : reconnaître les en-têtes FR (« Classe d'objet », « Rareté », « Niveau de l'objet », « Châsses », « Prérequis », « Qualité ») et les états « Corrompu », « Sanctifié », « Reflété », « Objet fissuré » ; marqueurs de ligne du texte copié 1.0 (implicite, rune, profané, fissuré…) à relever sur une vraie copie. `itemToPobText` : émettre les Id de mods / la base 1.0. |
| `src/core/build-model.mjs` | `SLOTS` : ajouter Ring 3, Weapon 1/2 Set 3, Charm 4–6, Arm 1/2, Leg 1/2, Prospero's Coin 1/2 (affichés selon les conditions du § 1.3). Objet stocké **structuré** : `{ baseId, rarity, ilvl, quality, implicits:[{id, values}], mods:[{id, values, fractured?, desecrated?}], sockets:[augmentationId], corrupted, sanctified, mirrored }` + texte d'affichage calculé ; garder la lecture de l'ancien format (lignes de texte). |
| `src/core/ops.mjs` (`makeItem`) | Construire l'objet structuré ; vérifier les limites (rareté, familles, niveau). |
| Migration des builds | Renommer les bases (`RenamedBases_1_0.lua`) et les uniques (`renamedUniques`), signaler les 19 bases disparues. |
| Outils Claude (`rechercher_objets`, `equiper_objet`) | Suivre le nouveau modèle (choisir base + mods par Id). |

**Format de données recommandé** (mesuré sur un JSON compact) :

| Fichier | Contenu | Taille brute | gzip |
|---|---|---|---|
| `bases.json` | 1 609 bases : id, nom EN/FR, genre, classe, DropLevel, étiquettes, implicites, défenses/arme/blocage, attributs, châsses, qualité max | 415 Kio | 56 Kio |
| `mods.json` | 3 159 mods (domaines 1, 2, 11, 28, 30, 40 ; poids > 0 + implicites utilisés) | 826 Kio | 101 Kio |
| `stat-texts.json` | 863 blocs de descriptions EN/FR | 323 Kio | 46 Kio |
| `uniques.json` | 499 uniques (texte PoB brut) | 347 Kio | 59 Kio |
| `socketables.json` | 318 Augmentations + 539 lignes d'effets (export brut non compacté) | 178 Kio | 16 Kio |
| **Total** | | **≈ 2,0 Mio** | **≈ 280 Kio** |

Les mods à poids nul pour l'import ajouteraient environ un tiers à `mods.json` **[estimation]**. On reste très
loin de la limite de 25 Mio par fichier de Cloudflare Pages et proche de `data/items.json` actuel (1,9 Mio).

---

## Points non résolus

- **Sens exact de `socket_info`** (`n:niveau:poids` ?) et origine des châsses sur les bijoux « comme un casque /
  des gants / des bottes ».
- **Niveau de l'objet = niveau de zone** et **niveau requis = 0,8 × niveau du mod** : règles PoB / communautaires,
  non écrites dans les données.
- **Arbre de la genèse** (Brèche) : mods `genesis_tree_*` toujours dans les données (titre « L'Arbre de la genèse »
  traduit, entrées de glossaire `GenesisTree*Crafted` sans texte) ; PoB les ajoute à toutes les bagues/ceintures.
  Quelles bases peuvent les recevoir, et comment, reste à préciser.
- **Membres transcendants** (12 bases, emplacements bras/jambes) et **Babiole** : mécanique permanente ou de ligue ?
  Aucun mod hors implicites.
- **Pièce de Prospéro** : quel nœud débloque l'emplacement (Assassin « Lame de Prospéro » probable).
- **Uniques** : écart 72 (calculé) / 67 (annoncé) ; 12 noms absents de `Words` ; graphies différentes jeu / PoB ;
  uniques présents seulement dans le jeu (The Immortan, Requiem…) : actifs ou anciens ?
- **Limite de 4 affixes des joyaux** : vient de PoB, pas trouvée dans les données.
- **Textes FR manquants** : 131 mods sans texte FR (dont le « davantage de dégâts des sorts » des armes de lanceur),
  noms d'affixes non traduits (« of Frenzy », « of Menace »…) — à compléter par l'API d'échange ou laisser en
  anglais.
- **Qualité 20 % (données) contre 50 % (notes de version)** (l'objet du § 7 a 8 %, ne tranche pas).
- **Probabilités de façonnage** : poids réduits à 0/1, donc pas de probabilité exacte possible depuis les données.
- **Texte copié depuis le jeu en 1.0** : ✅ en partie, voir § 7 (rare avec runes et implicite). Restent à voir :
  unique, corrompu, profané, fissuré, objet sans en-têtes d'affixes (copie simple).
- **Prérequis d'attributs affichés en jeu** (109 / 78 au lieu de 52 / 37) : quel modificateur du personnage les
  augmente ? Voir § 7.3.
- **Genre par défaut** d'un nom d'affixe sur une base sans `Inflection` : féminin observé une fois (§ 7.2).
