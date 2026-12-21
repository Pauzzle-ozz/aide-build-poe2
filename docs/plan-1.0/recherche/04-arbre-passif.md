# 1.3 — Arbre passif, classes, ascendances (1.0)

*Étape 1.3 du [plan](../PLAN.md), faite le 21/12/2026. Sources : Path of Building `TreeData/1_0/tree.json`
(v0.27.0), fichiers du jeu 1.0.0c (`PassiveSkills`, `PassiveSkillQuestStaticRewards`, `QuestStaticRewards`).*

## En bref

- L'arbre 1.0 compte **5 443 nœuds** (4 914 en 0.5), **10 classes** placées dessus (+ Duelliste, + Ombre ; le
  Maraudeur et le Templier existent dans les données mais n'ont ni place dans l'arbre ni ascendance réelle) et
  **66 châsses de joyau** (18 en 0.5). Chiffres détaillés et migration : [02-sources.md](02-sources.md).
- **Nouveaux types de nœuds** que l'outil ne gère pas encore : nœuds de **récompense de quête** posés sur l'arbre,
  nœuds réservés aux **points d'ensemble d'armes**, nœuds à **variantes** (choix qui révèle d'autres passifs).
- Défaut déjà présent en 0.5, aggravé en 1.0 : les nœuds dont l'effet **change selon la classe** (78 → 175) ne sont
  pas gérés : l'outil affiche l'effet par défaut au lieu de celui de la classe.
- Les quêtes donnent **26 Points de Talent d'Ensemble d'armes** en somme brute (24 en 0.5 ; à confirmer en jeu, voir plus bas).
- Le **Maître d'armes** donne un **troisième ensemble d'armes** (« Manifold Master ») : le modèle de build devra en gérer 3. L'Esprit de campagne vient de nœuds de
  quête (+30, +30, +40, +10). La pénalité de résistance dépend du **niveau de zone** (0 % → −60 %, voir
  [07](07-mecaniques.md)) ; la ligne « −30 % après une scène de l'Acte 3 » des données est un reste de *Path of
  Exile Mobile* (drapeaux `PoEM_*`), non appliqué en PoE2.
- Textes FR des nœuds : par la table `PassiveSkills` du jeu, en reliant `PassiveSkillGraphId` à l'identifiant du
  nœud de PoB (vérifié : 4 485 correspondances). Les nœuds de quête n'ont **pas de nom FR** dans le client 1.0.0c.

## Structure (fichier `tree.json` de PoB)

Même organisation qu'en 0.5 : `classes`, `groups`, `nodes`, `constants` (rayons et angles des orbites),
`jewelSlots`, `assets`/`ddsCoords` (images), bornes `min_x…max_y`. Chaque nœud a `skill` (identifiant), `name`,
`stats`, `icon`, `group`, `orbit`, `orbitIndex`, `connections`.

### Types de nœuds

| Champ | 0.5 | 1.0 | Sens | Géré par l'outil ? |
|---|---|---|---|---|
| `isNotable` / `isKeystone` | 1 193 / 33 | 1 326 / 38 | notable, clé de voûte | oui |
| `isAttribute` + `options` | 293 | 305 | nœud d'attribut : choix Force / Dextérité / Intelligence | oui |
| `isJewelSocket` | 18 | 66 | châsse de joyau | affichage seulement |
| `ascendancyName`, `isAscendancyStart` | 431, 22 | 509, 26 | nœuds d'ascendance | oui |
| `isMultipleChoice` / `isMultipleChoiceOption` | 5 / 15 | 2 / 5 | un seul choix parmi plusieurs options | oui |
| `isFreeAllocate` | 3 | **29** | alloué sans dépenser de point | oui (non compté) |
| `unlockConstraint` | 200 | 213 | nœud débloqué par d'autres nœuds (ascendances) | lu, peu utilisé |
| `isSwitchable` + `options` par classe | 78 | **175** | **effet différent selon la classe** (Druide, Sorcière, Guerrier, Chasseresse, Duelliste, Ombre, Liche abyssale) | **non** |
| `isQuestReward` | — | **19** | récompense de quête posée sur l'arbre (gratuite) | **non** |
| `isOnlyWeaponSet` | — | **7** | allouable **uniquement** avec des points d'ensemble d'armes (Maîtrises d'arme du Maître d'armes) | **non** |
| `isMultipleChoiceVariant` + `options` | — | **21** | nœud à variantes : on choisit une option qui change son effet | **non** |
| `variantRequirement` | — | **16** | nœud visible seulement si une variante précise est choisie ailleurs | **non** |
| `isHideConnection` | — | 7 | liaison non dessinée | **non** |

Sémantique vérifiée dans PoB (`Classes/PassiveSpec.lua`, `PassiveTree.lua`, `PassiveTreeView.lua`) :
- **Commutable** : `options[<classe>]` remplace nom, icône et statistiques du nœud pour cette classe.
- **Ensemble d'armes** : un nœud `isOnlyWeaponSet` ne s'alloue qu'en mode « ensemble d'armes I ou II » ; un seul
  nœud de ce type par parent et par ensemble.
- **Variantes** : allouer un nœud `isMultipleChoiceVariant` choisit par défaut sa première option ; d'autres nœuds
  (`variantRequirement: { nodeId, effectId }`) n'apparaissent que si cette option est choisie. Exemples : « Lessons in
  War » du Maître d'armes (« choisissez une aptitude apprise auprès d'une bande de guerre », qui révèle les passifs
  associés), « Threads of Chaos » (Fils du chaos) de l'Acolyte de Chayula.

## Classes et départs

10 classes dans l'arbre, 2 par départ :

| Départ | Classes | Attributs de départ (For/Dex/Int) |
|---|---|---|
| MARAUDER | Guerrier | 15 / 7 / 7 |
| WITCH | Sorcière, Magicienne | 7 / 7 / 15 |
| RANGER | Rôdeuse, Chasseresse | 7 / 15 / 7 |
| DUELIST | **Duelliste**, Mercenaire | 11 / 11 / 7 |
| TEMPLAR | Druide | 11 / 7 / 11 |
| SIX | **Ombre**, Moine | 7 / 11 / 11 |

Ascendances par classe : voir [01-fichiers-du-jeu.md](01-fichiers-du-jeu.md#classes-et-ascendances).

## Récompenses de quête sur l'arbre (1.0)

Nœuds gratuits, débloqués par la campagne (table `PassiveSkillQuestStaticRewards`). Noms anglais : pas encore de
traduction dans le client FR 1.0.0c.

| Acte | Quête (texte du jeu) | Nœud | Effet |
|---|---|---|---|
| 1 | Find Beira in Clearfell | Head of the Winter Wolf | +10 % Résistance au Froid |
| 1 | Find the King in the Mists in Freythorn | Gembloom Skull | **+30 Esprit** |
| 1 | Find Candlemass in Ogham Manor | Candlemass' Essence | +20 Vie maximale |
| 2 | Kabala Clan Relic (Keth) **ou** Sun Clan Relic (Bone Pits) | Clan Relics (choix) | +1 emplacement de Charme et 30 % de charges de Charme en plus, **ou** +1 emplacement et 30 % de durée d'effet |
| 2 | Sisters of Garukhan shrine (Spires of Deshar) | Sisters of Garukhan | +10 % Résistance à la Foudre |
| 3 | Source of the Orok poison (Venom Crypts) | Venom Draught (choix) | 25 % seuil d'Étourdissement, **ou** 30 % seuil d'altération élémentaire, **ou** 25 % régénération de Mana |
| 3 | Find Blackjaw (Jiquani's Machinarium) | The Flame Core | +10 % Résistance au Feu |
| 3 | Find Ignagduk (Azak Bog) | Gemrot Skull | **+30 Esprit** |
| 4 | Great White One (Whakapanu Island) | Karui Lesson (choix) | 30 % Armure/Évasion/Bouclier d'énergie, **ou** 15 % de l'Armure contre les dégâts élémentaires + Déviation = 12 % de l'Évasion + recharge du Bouclier d'énergie 12 % plus rapide |
| 4 | Find Navali (Eye of Hinekora) | Eye of Hinekora | 5 % Mana maximal |
| 4 | Épreuves de Tawhoa / Tasalio / Ngamahu (Halls of the Dead) | Tattoos (3 choix) | +5 Dextérité **ou** +5 % Foudre ; +5 Intelligence **ou** +5 % Froid ; +5 Force **ou** +5 % Feu |
| 4 | Goddess of Justice (Solitary Confinement) | Goddess of Justice (choix) | 30 % récupération de Vie **ou** de Mana des Flacons |
| 5 | Clear the blockage in the Cisterns | Mysterious Vial | 5 % Vie maximale |
| 5 | Explore the Blighted Crypt | Gemcrust Skull | **+40 Esprit** |
| Kingsmarch | Expedition Remnant encounters | Vorana's / Uhtred's / Medved's Boon | +5 % toutes résistances élémentaires ; **+10 Esprit** ; 5 % Vie et Mana maximales |

Autres gains de campagne (table `QuestStaticRewards`, hors arbre) : **26 Points de Talent d'Ensemble d'armes**
en somme brute (livres d'aptitude, +2 chacun, +1 pour deux quêtes) — ⚠ 4 de ces quêtes (8 points) portent encore
« Interlude » dans leur identifiant alors que les Interludes ont été supprimés en 1.0 ([03](03-nouveautes-1.0.md)) :
total réel à confirmer en jeu, +10 Vie, +5 % Vie, +10 Force, +10 % zone d'effet,
+5 % Résistance au Chaos, bénédictions de Qimah (+5 % résistances élémentaires, +3 % déplacement, etc.).
⚠ Correction (étape 1.6) : la ligne « −30 % toutes résistances élémentaires et Chaos » (`PoEM_ACT3_CutsceneComplete`)
est un reste de *Path of Exile Mobile* (454 drapeaux `PoEM_*`) et **ne s'applique pas** en PoE2 ; à exclure, comme
toutes les lignes `PoEM_*`.

## Ce qu'il faudra changer (Acte 2)

| Fichier | Changement |
|---|---|
| `scripts/data/tree.mjs` | passer à `1_0` ; textes FR depuis `PassiveSkills` du jeu (au lieu de poe2db) ; garder `options` de **tous** les nœuds (commutables, variantes, quêtes), `isQuestReward`, `isOnlyWeaponSet`, `variantRequirement`, `isHideConnection` |
| `src/core/tree-logic.mjs` | effet selon la classe (`isSwitchable`) ; nœuds de quête gratuits (avec choix) ; allocation en mode ensemble d'armes I/II pour `isOnlyWeaponSet` ; variantes et nœuds révélés ; comptage des points (26 points d'ensemble d'armes) |
| `web/src/components/TreeView.jsx` | dessin des nœuds de quête et de variantes, liaisons cachées, nœuds masqués tant que la variante n'est pas choisie, mode « ensemble d'armes » |
| modèle de build | choix des récompenses de quête, choix des variantes ; `weaponSet1/2` existe déjà (import PoB) mais sans interface |
| migration (2.6) | 386 nœuds gardent leur identifiant en changeant d'effet : comparer nom + effet, prévenir |
| skill expert | fiches d'ascendances à régénérer (Duelliste, Ombre) ; études de cas citant des notables disparus |
| mémoire « règles vérifiées » | 24 → 26 points d'ensemble d'armes ; Esprit via nœuds de quête (+30 Acte 1, +30 Acte 3, +40 Acte 5, +10 Kingsmarch) |

> **Fait en S2 (21/12/2026)** pour `scripts/data/tree.mjs`, `src/core/tree-logic.mjs` et le modèle de build (`weaponSet1/2/3`, `variants`) : voir le bilan de S2 dans [SESSIONS.md](../SESSIONS.md). Précisions trouvées en route : les options commutables de la **Liche abyssale** ne changent que l'ascendance des 19 nœuds de la Liche (même départ) ; la valeur de `display_can_take_character_start_point` numérote les points de départ (1 = Guerrier, 3 = Magicienne…), pas les classes de `Characters` ; les textes du jeu disent « Spirit Reservation Efficiency **of Skills** » là où PoB a raccourci.
