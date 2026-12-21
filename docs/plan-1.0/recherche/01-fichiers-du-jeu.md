# 1.1 — Les fichiers du jeu (PoE2 1.0.0c)

*Étape 1.1 du [plan](../PLAN.md), faite le 21/12/2026 sur le client Steam 1.0.0c (`buildid` 27491293).*

## En bref

- On lit **directement l'installation Steam** : 1 105 tables de données (1 002 non vides), dont 237 existent aussi
  en français (224 non vides). Export complet en 1 minute.
- Le schéma communautaire `dat-schema` (version du 17/12/2026) décode correctement **1 000 tables**. Les 94 tables
  « schéma trop long » sont toutes **vides** (reliquats de PoE1) ; seules 2 tables réelles (épingles de la carte) ont
  des colonnes de fin non décrites, sans intérêt pour nous.
  **Attention** : 10 des tables marquées « ok » ont une colonne de type `array` **sans type d'élément** que la
  bibliothèque ne sait pas lire (erreur « fn is not a function ») — par exemple `WorldAreas._c53`, `Chests`,
  `MonsterVarieties`, `NPCAudio`. Le reste de ces tables est lisible ; le pipeline (S1) doit sauter ces colonnes
  proprement.
- **Les textes FR officiels sont dans les fichiers** : noms d'objets, de passifs, d'aptitudes, de zones, d'affixes,
  glossaire du jeu avec ses définitions, et descriptions de statistiques (le texte de chaque modificateur) pour
  ~96 % des statistiques.
- **Décision D2 (prise le 21/12)** : les fichiers du jeu deviennent la source principale, en anglais comme en français.
  poe2db et l'API d'échange ne servent plus qu'en secours.

## Procédure

**Depuis la session S1 (21/12/2026) : `npm run jeu`** (`scripts/jeu.mjs` + `scripts/data/jeu/`) fait tout en une
commande (~30-45 s) : mêmes tables, même forme de rangées que l'export de recherche (vérifié : les 1 342 fichiers de
tables sont identiques octet pour octet), plus de fichiers bruts (26 087 au lieu de 16 796, voir les pièges), et un
`meta.json` (version du jeu et du schéma). Mode d'emploi : README, « Mettre à jour les données du jeu après un
patch ». Les scripts de recherche ci-dessous restent pour mémoire.

Les scripts de recherche sont dans [`outils/`](outils/) (copie de travail dans `sources/outils-dat/`, non publiée) :

| Script | Rôle |
|---|---|
| `exporter.mjs` | toutes les tables EN + FR → JSON, `schema.json`, `resume.json` |
| `fichiers.mjs` | extrait des fichiers bruts (dossiers ou fichiers) de l'index du jeu |
| `tables.cjs` | accès rapide aux tables exportées (`T('Mods')`, `T('Mods','French')`) |
| `csd-prototype.cjs` | **prototype du lecteur des descriptions de stats** (voir § suivant) : chaîne d'`include`, conditions, ~40 fonctions de format, balises retirées ; repli sur l'anglais |
| `infobulle-gemme.cjs` | infobulle d'une gemme à un niveau donné, EN/FR, avec le prototype |
| `verif-objet.mjs` | recoupement de la copie d'objet « Scie de ronces » avec les tables |

Les autres scripts jetables des étapes 1.2 à 1.8 (comparaisons 0.5 → 1.0, couverture FR, essais fengari…) sont
archivés **en local seulement** dans `sources/outils-dat/recherche-acte1/` : ils contiennent des chemins de la
machine, ne pas les publier tels quels.

**Version du jeu installée** : `buildid` dans `<Steam>/steamapps/appmanifest_2694490.acf` (27491293 pour 1.0.0c ;
mise à jour en attente si `TargetBuildID` diffère). Libellé « 1.0.0c » : ligne « User agent: … poe2_production/tags/
1.0.0c » de `<jeu>/logs/LatestClient.txt`, présente seulement si le jeu a été lancé depuis la mise à jour.
Seule l'installation **Steam** (`Bundles2/_.index.bin`) est prise en charge ; le client autonome (`Content.ggpk`)
n'a pas été étudié.

```bash
# une fois : installer l'extracteur (bibliothèque de SnosMe, auteur d'Awakened PoE Trade)
mkdir -p sources/outils-dat && cd sources/outils-dat
npm init -y && npm install pathofexile-dat@16.1.1
cp ../../docs/plan-1.0/recherche/outils/*.mjs .

JEU="C:/Program Files (x86)/Steam/steamapps/common/Path of Exile 2"
# toutes les tables, EN + FR, + schema.json + resume.json (contrôle de cohérence table par table)
node exporter.mjs "$JEU" ../jeu-1.0.0c
# fichiers bruts : descriptions de statistiques, graphe de l'arbre et ses réglages, distances des joyaux,
# fichiers .it des objets (étiquettes héritées, châsses, qualité max — voir 06 § 1.6)
node fichiers.mjs "$JEU" ../jeu-1.0.0c/fichiers data/statdescriptions metadata/passiveskillgraph.psg \
  metadata/passiveskillgraphguidesettings.json data/passivejeweldistancelist.pjd metadata/items
```

Résultat dans `sources/jeu-1.0.0c/` : `tables/English/*.json` (230 Mo), `tables/French/*.json` (104 Mo),
`fichiers/` (69 Mo), `schema.json`, `resume.json`. Une ligne JSON par rangée (facile à chercher). Les colonnes non
nommées par le schéma s'appellent `_c<n>` ; les références vers d'autres tables sont des numéros de ligne (`_i`).

**Pièges rencontrés**
- Dans l'index 1.0, les chemins de dossier sont **en minuscules** (`data/balance`, pas `Data/Balance`).
- Les tables PoE2 sont dans `data/balance/` (anglais) et `data/balance/french/` (français). Une table absente en
  français n'a pas de texte à traduire.
- Chaque table existe aussi en `.datcl64` (même nombre de lignes, zone de texte différente) : inutile pour nous.
- *(trouvés en S1)* L'index compte **4,9 millions de fichiers**. `getFileInfo` de `pathofexile-dat` le parcourt en
  entier à chaque appel (des minutes pour quelques milliers de fichiers) : `scripts/data/jeu/bundles.mjs` construit
  une fois une table de hachage compacte (MurmurHash64A, graine `0x1337b33f`, ~0,7 s).
- *(trouvés en S1)* `getDirContent` **oublie des sous-dossiers** (par ex. `metadata/items/sceptres`) : sa liste de
  `metadata/items` donne 291 fichiers `.it` au lieu de **309**. L'export de recherche en avait 299 (les 8 abstraits
  d'armes, de sceptres, de cœurs d'âme et de pièces avaient été ajoutés à la main) ; les 10 autres manquants ne sont
  pas des équipements (présages, cartes, fragments…), donc 06 reste valable. `npm run jeu` lit le sous-arbre entier.
- *(trouvés en S1)* Une colonne `array` sans type se lit tant que tous ses tableaux sont vides (`[]`) : on la garde
  alors (comme l'export de recherche) ; seules 11 colonnes de 10 tables sont vraiment sautées.

### Descriptions de stats (`.csd`) : syntaxe

Fichiers `data/statdescriptions/*.csd`, en **UTF-16LE avec BOM**, toutes les langues dans le même fichier. Le texte
d'une stat se cherche dans le fichier de l'aptitude ou de l'objet, puis dans les fichiers cités par `include`.

```
include "Data/StatDescriptions/stat_descriptions.csd"         ← fichier parent (chaîne ; chemin à mettre en minuscules)
no_description stat_x                                          ← stat sans texte
description [identifiant facultatif]
	2 stat_a stat_b                                            ← nombre de stats, puis leurs identifiants
	3                                                          ← nombre de variantes (anglais)
		1|# 0 "{0}% d'[Attack|attaque]…" canonical_line          ← une condition par stat, texte, fonctions
		#|-1 0 "{0}% …" negate 1                                 ← « negate 1 » s'applique à la valeur n° 1
		# # "…" reminderstring ReminderTextX
	lang "French"                                              ← mêmes variantes dans une autre langue
	3
		…
```

- **Conditions** (une par stat, dans l'ordre) : `#` = toute valeur ; `a|b` = de a à b ; `a|#` = a ou plus ;
  `#|b` = b ou moins ; `n` = exactement n ; `!n` = tout sauf n. On prend la **première** variante dont toutes les
  conditions sont vraies.
- **Valeurs** : `{0}`, `{1}`… (n° de stat), `{}` (= `{0}`), `{0:+d}` et `{:+d}` (signe + affiché ; la forme sans
  numéro, 212 fois dans `stat_descriptions.csd`, n'est **pas** gérée par le prototype). Les textes sur plusieurs
  lignes contiennent `\n` (plus de 4 000 fois) : une ligne de stat peut donner plusieurs lignes affichées.
- **Fonctions** : nom suivi du n° de valeur (`negate 1`, `divide_by_one_hundred 2`, `per_minute_to_per_second 1`,
  `milliseconds_to_seconds_2dp 1`…) ; sans n° : `canonical_line`, `table_only` ; `reminderstring X` ajoute un
  texte de rappel.
- **Balises** : `[Id|texte affiché]` ou `[Id]` (lien vers le glossaire, `KeywordPopups`) — garder `Id` pour les liens.
- Décimales affichées avec un **point**, même en français (vérifié en jeu, 06 § 7.1).
- Référence : PoB `src/Export/statdesc.lua` (lecture) et `src/Modules/StatDescriber.lua` (rendu) ; prototype dans
  [`outils/csd-prototype.cjs`](outils/csd-prototype.cjs).
- *(S1)* Lecteur définitif : `scripts/data/jeu/csd.mjs` (lecture, `include`) + `src/core/stat-format.mjs` (rendu,
  aussi pour le navigateur). Formes en plus de celles ci-dessus : mots placés **avant** le texte, `table_only`
  (24 617 lignes, texte des tableaux de gemmes) et `gem_quality` (3 267, bonus de qualité), écartés par défaut comme
  dans PoB ; `{0:d}`, `{:d}`, `{0:-d}`, `{0:+}`, `{0:+%}` ; `%%` ; balises `<enchanted>{{…}}` (contenus PoE1) ; une
  barre oblique seule (`\s`, faute du jeu) = saut de ligne, comme PoB ; fonctions qui renvoient un nom
  (`passive_hash`, `display_indexable_support`…) laissées en nombre tant qu'on ne leur donne pas la table.
- *(S1)* Contrôle : les textes anglais de **4 062 affixes sur 4 069** de PoB (`Data/Mod*.lua`, plages comprises)
  sont identiques (100 % de `ModItem.lua`, 2 672). Les 7 écarts : 5 textes que le jeu a changés depuis
  (« … Reservation Efficiency of Skills »), 1 `{0:+%}` que PoB ne remplace pas, et `per_minute_to_per_second` sur une
  valeur non ronde (20/min : PoB écrit « 0.333333 » dans ses fichiers mais son affichage tronque à « 0.3 », règle
  reprise ici ; **à vérifier en jeu**).

## Ce qu'on trouve, par domaine

### Classes et ascendances
- **`Characters`** (12) : les 12 classes, avec attributs de départ, Vie/Mana de base, aptitude de départ.
  Maraudeur, Sorcière, Rôdeuse, Duelliste, Ombre, Templier, Guerrier, Magicienne, Chasseresse, Mercenaire, Moine,
  Druide. Elles partagent 6 départs dans l'arbre (MARAUDER = Maraudeur + Guerrier, WITCH = Sorcière + Magicienne,
  RANGER = Rôdeuse + Chasseresse, DUELIST = Duelliste + Mercenaire, TEMPLAR = Templier + Druide,
  SIX = Ombre + Moine).
- **`Ascendancy`** (37) : ascendances avec nom FR. Les lignes `[DNT-UNUSED]` sont des emplacements vides (Maraudeur
  et Templier n'en ont aucune de réelle). Ascendances réelles trouvées (nœuds dans `PassiveSkills`) :

  | Classe | Ascendances (FR) |
  |---|---|
  | Guerrier | Titan, Héraut de la guerre, Forgeron de Kitava |
  | Rôdeuse | Sagittaire, Exploratrice |
  | Chasseresse | Amazone, Marcheuse spirituelle, Ritualiste |
  | Sorcière | Infernaliste, Mage de sang, Liche (+ « Liche abyssale », 4 nœuds, variante) |
  | Magicienne | Tisseuse d'orages, Chronomancienne, Disciple de Varashta |
  | Mercenaire | Tacticien, Chasseur de sorcières, Légionnaire Serti |
  | Moine | Artiste martial, Évocateur, Acolyte de Chayula |
  | Druide | Oracle, Chaman |
  | Duelliste | Maître d'armes (95 nœuds, **non traduit**), Chevalier |
  | Ombre | Assassin, Infiltrateur |

  L'arbre `1_0` de Path of Building confirme les deux nouvelles classes de la 1.0 : **Duelliste** (Maître d'armes,
  Chevalier) et **Ombre** (Assassin, Infiltrateur). Toutes les autres ascendances ci-dessus existaient déjà en 0.5
  (voir [02-sources.md](02-sources.md)). Maître d'armes n'a pas encore de traduction FR dans le client 1.0.0c.

### Arbre passif
- **`PassiveSkills`** (10 948, arbre du personnage + atlas + autres arbres) : nom, icône, statistiques
  (`Stats` + `Stat1Value`…), type (notable, clé de voûte, attribut, châsse de joyau), ascendance, identifiant
  dans le graphe (`PassiveSkillGraphId`), points accordés.
- **Positions et liaisons** : pas dans les tables, mais dans `metadata/passiveskillgraph.psg` (binaire). Path of
  Building sait le lire (`src/Export/Scripts/passivetree.lua`) et publie l'arbre `1_0` déjà converti : on partira
  de lui (étape 1.3).
- Autres : `PassiveSkillTrees`, `PassiveSkillQuestStaticRewards`, `PassiveJewelSlots`/`Radii`,
  `PassiveSkillVariants`, `ClassPassiveSkillOverrides`, `AscendancyPassiveSkillOverrides`.

### Gemmes
- Chaîne : **`SkillGems`** (1 492 ; palier `Tier`, couleur, part d'attributs requis) → **`GemEffects`** (étiquettes)
  → **`GrantedEffects`** (9 976 ; types d'aptitude autorisés/ajoutés/exclus pour les soutiens, temps d'incantation)
  → **`GrantedEffectsPerLevel`** (coûts, réservation, recharge par niveau) et **`GrantedEffectStatSets`** /
  **`GrantedEffectStatSetsPerLevel`** (statistiques par niveau, chance de coup critique, multiplicateur de base).
- Textes : `ActiveSkills` (nom + description FR), `SkillGemInfo` (descriptions longues), `SupportGemFamily`
  (catégories de soutien, FR), `GemTags` (étiquettes, FR).
- Divers : `SupportGems`, `UncutGems`/`UncutGemTiers` (gemmes non taillées), `ItemSpirit`, `MinionStats`.

### Objets
- **`BaseItemTypes`** (5 921) : nom, classe d'objet, taille, **niveau d'apparition** (`DropLevel`), implicites,
  étiquettes (servent aux poids des affixes).
- `ItemClasses` (124, FR) et `ItemClassCategories` ; caractéristiques par famille : `ArmourTypes` (Armure, Évasion,
  Bouclier d'énergie), `WeaponTypes` (dégâts, vitesse, critique, portée), `ShieldTypes` (blocage),
  `AttributeRequirements`, `Flasks`, `CharmEmpowerments`.
- À enchâsser : `SoulCores` / `SoulCoreStats` / `SoulCoreStatCategories` (runes, âmes… avec ce qu'elles donnent
  selon l'emplacement), `Essences`, `EssenceMods`.
- Uniques : `UniqueStashLayout` + `Words` (noms, FR), `UniqueOrigins`. **Leurs modificateurs ne sont pas reliés**
  dans les tables (à confirmer en 1.5) → Path of Building `Data/Uniques` pour l'anglais.
- Monnaies : `CurrencyItems` (descriptions FR), `CurrencyExchange`.

### Modificateurs et statistiques (le cœur du futur calcul)
- **`Mods`** (18 698) : `Level` = niveau d'objet requis, `GenerationType` (1 = préfixe, 2 = suffixe, 3 = unique…),
  `Families` (deux affixes de la même famille s'excluent), jusqu'à 8 statistiques avec leurs plages, poids
  d'apparition par étiquette (`SpawnWeight_Tags` / `SpawnWeight_Values`), nom d'affixe (FR). 1 590 affixes
  d'objets ont un poids > 0.
  Exemple, « Vie maximale » : 13 paliers, de « Hale » (niv. 1, +10 à 19) à « Prime » (niv. 80, +225 à 250),
  possibles sur torse, bouclier, casque, gants, bottes, ceinture, amulette, bague.
- **`Stats`** (30 151) : identifiants de statistique (`base_maximum_life`…), local/global, etc.
- **`data/statdescriptions/*.csd`** (UTF-16, 27 fichiers + un dossier par aptitude) : comment chaque statistique
  s'écrit, **dans toutes les langues** — ex. `base_maximum_life` → « {0:+d} de Vie maximale ». C'est ce qui
  permettra de traduire n'importe quel modificateur et d'afficher les objets comme en jeu.
- **`CharacterPanelStats`** (1 367) : la feuille de personnage du jeu (onglets, libellés FR, statistiques
  affichées). Modèle tout trouvé pour la feuille de stats de l'Acte 3.
- `ModType`, `ModFamily`, `Tags`, `ModEffectStats`, `StatsFromSkillStats`.
- À comprendre plus tard : `Mods.HasHardmodeStatValues` / `Stat*Hardmode` (valeurs d'un mode de difficulté ?).

### Zones, actes, quêtes, fin de jeu
- **`WorldAreas`** (558) : acte, **niveau de zone**, ville, connexions, boss et monstres → base de « quels objets
  peuvent apparaître dans l'acte X » (zone niv. N ⇒ bases dont le niveau d'apparition ≤ N).
- **`Acts`** : Act1 à **Act6**, Endgame, et trois entrées « Conquerors » (Ezomytes, Maraketh, Karui) à identifier.
- `Quest`, `QuestRewards`, `QuestStaticRewards`, `QuestRewardOffers`, **`ResistancePenaltyPerAreaLevel`**
  (pénalité de résistance par niveau de zone), `EndgameMaps`, `EndgameMapContent`, `MapPins`.

### Textes
- **`KeywordPopups`** (1 174) : le glossaire officiel (terme + définition, FR à ~90 %) — même contenu que la page
  poe2db/Keywords utilisée aujourd'hui, mais à la source.
- `ClientStrings` / `ClientStrings2` (interface), `FlavourText`, `Words` (noms d'uniques et formes
  masculin/féminin des noms de rares en FR).

## Ce qui n'est PAS dans les fichiers (ou pas directement)

| Besoin | Où le trouver |
|---|---|
| Positions/liaisons de l'arbre | `passiveskillgraph.psg` (binaire) → export `1_0` de Path of Building |
| Modificateurs des uniques | Path of Building (`Data/Uniques`), FR reconstruit avec les descriptions de stats |
| Formules de calcul (dégâts, Armure, Évasion…) | dans l'exécutable du jeu → moteur de PoB + documentation (étape 1.6) |
| Images | fichiers DDS dans `art/` (`art/2ditems` objets, `art/2dart/skillicons`, `art/2dart/passivetree`) : extractibles, le projet a déjà un décodeur DDS |

## Couverture du français (textes non vides traduits)

Les pourcentages comptent comme « non traduits » les mots identiques dans les deux langues (Titan, Oracle) et les
entrées internes `[DNT]` ; la couverture réelle est donc plus haute.

| Table | Textes | Traduits |
|---|---|---|
| `BaseItemTypes.Name` | 5 500 | 92 % |
| `PassiveSkills.Name` | 10 768 | 82 % (beaucoup de « Attribut », d'atlas et de `[DNT]`) |
| `Mods.Name` (noms d'affixes) | 7 130 | 89 % |
| `ActiveSkills` (nom / description) | 1 208 / 1 055 | 91 % / 92 % |
| `KeywordPopups` (terme / définition) | 922 / 914 | 92 % / 88 % |
| `WorldAreas.Name` | 557 | 92 % |
| `ItemClasses.Name` | 96 | 95 % |
| `CharacterPanelStats.Text` | 300 | 98 % |
| `ClientStrings.Text` | 9 735 | 93 % |
| descriptions de statistiques (`stat_descriptions.csd`) | 11 395 | 96 % |

## Pour la suite

- Volume : l'export complet pèse ~400 Mo ; le site n'embarquera que des extraits construits par `npm run data`
  (Acte 2), découpés en fichiers de moins de 25 Mio.
- Schéma : une copie versionnée sert par défaut (`scripts/data/jeu/schema.json` à partir de S1) ; on ne télécharge
  le dernier qu'à la demande (`npm run jeu -- --schema-recent`), après un patch. Voir [SESSIONS S1](../SESSIONS.md).
- Étape suivante : **1.2** — comparer avec Path of Building 0.27 / poe2db / API d'échange, lire les notes de
  version 1.0 et trancher la source de référence par domaine.
