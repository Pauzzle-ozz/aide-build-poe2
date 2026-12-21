# 1.2 — Les sources de données et leur rôle

*Étape 1.2 du [plan](../PLAN.md), faite le 21/12/2026. Les nouveautés de contenu (notes de version) sont dans
[03-nouveautes-1.0.md](03-nouveautes-1.0.md).*

## En bref

- **Toutes les sources sont déjà à jour pour la 1.0** : fichiers du jeu (1.0.0c), Path of Building PoE2 v0.27.0
  (20/12, arbre `1_0`), poe2db (arbre `1.0`), API d'échange (ligue « Conquerors of Wraeclast »), RePoE (1.0.0.5.3).
- **Source de référence = les fichiers du jeu** pour tout ce qu'ils contiennent (noms EN/FR, statistiques, gemmes,
  objets, affixes, zones, glossaire). **Path of Building** pour ce qu'ils ne donnent pas directement : positions de
  l'arbre, modificateurs des uniques, formules de calcul.
- poe2db (aujourd'hui source FR principale, ~1 000 pages lues) devient une **source de secours**. Vérification :
  sur 4 485 passifs comparables, 96 % des noms FR de l'outil sont identiques à ceux du jeu ; les 4 % restants sont
  des trous de l'outil (textes restés en anglais) ou des corrections de traduction faites en 1.0.

## Source de référence par domaine

| Domaine | Référence | Complément | Remarque |
|---|---|---|---|
| Passifs : noms, statistiques, type (EN/FR) | Jeu : `PassiveSkills` + descriptions de stats | PoB `TreeData/1_0` | textes officiels |
| Arbre : positions, liaisons, groupes, orbites | PoB `TreeData/1_0/tree.json` | `passiveskillgraph.psg` du jeu | PoB a déjà décodé le graphe |
| Images de l'arbre et des gemmes | PoB (atlas `.dds.zst`) | jeu `art/` (DDS) | le projet sait déjà les convertir |
| Classes et ascendances | Jeu : `Characters`, `Ascendancy` | PoB (classes de l'arbre) | |
| Gemmes : liste, paliers, niveaux, étiquettes, compatibilité | Jeu : `SkillGems`, `GemEffects`, `GrantedEffects*`, `SupportGemFamily` | PoB `Data/Skills` (déjà prêt pour le calcul) | |
| Infobulles des gemmes (EN/FR) | Jeu : descriptions de stats (gemmes, aptitudes, `specific_skill_stat_descriptions/`) | poe2db (méthode actuelle) | à valider en 1.4 |
| Bases d'objets | Jeu : `BaseItemTypes`, `ArmourTypes`, `WeaponTypes`, `ShieldTypes`, `AttributeRequirements` | PoB `Data/Bases` | |
| Affixes : préfixes, suffixes, paliers, poids | Jeu : `Mods`, `ModType`, `ModFamily`, `Tags`, `Stats` | RePoE `mods.json` (déjà mis en forme) | |
| Uniques : modificateurs | PoB `Data/Uniques` (EN) | API d'échange FR (noms), descriptions de stats (lignes FR) | absent des tables du jeu |
| Texte de n'importe quel modificateur (EN/FR) | Jeu : descriptions de stats | API d'échange (méthode actuelle) | |
| Glossaire | Jeu : `KeywordPopups` | poe2db Keywords (méthode actuelle) | même contenu, à la source |
| Zones, actes, niveaux, quêtes | Jeu : `WorldAreas`, `Acts`, `Quest*` | — | |
| Formules (dégâts, défenses…) | PoB `Modules/Calc*.lua`, `Data/Global.lua`, `Data/Misc.lua` | notes de version, wiki | pas dans les données (étape 1.6) |
| Suivi des versions | version du jeu (`buildid`, libellé), schéma `dat-schema`, PoB (version + commit) | | à noter dans `data/meta.json` (RePoE n'étant qu'un contrôle, sa version n'est notée que si on s'en sert) |

## État de chaque source (21/12/2026)

| Source | Version | Accès | Rôle demain |
|---|---|---|---|
| Fichiers du jeu (Steam) | 1.0.0c (`buildid` 27491293) | local, `pathofexile-dat` 16.1.1 | **principal** |
| Path of Building PoE2 | v0.27.0 (commit 4ca8cb2 du 21/12) | `sources/PathOfBuilding-PoE2` (mis à jour aujourd'hui) | arbre, uniques, calcul |
| poe2db | arbre `1.0` (`/data/passive-skill-tree/1.0/data_fr.json`, 5,8 Mo) | web | secours FR |
| API d'échange `trade2` | ligue « Conquerors of Wraeclast » | web (`/api/trade2/data/stats`, `/items`) | secours FR des mods, noms d'uniques |
| RePoE (fork PoE2) | 1.0.0.5.3 | web (`repoe-fork.github.io/poe2/*.json`) | contrôle croisé |

## Ce que les données disent déjà de la 1.0 (comparaison 0.5 → 1.0)

### Arbre passif (PoB `0_5` → `1_0`)

| | 0.5 | 1.0 |
|---|---|---|
| Nœuds | 4 914 | 5 443 |
| Notables | 1 193 | 1 326 |
| Clés de voûte | 33 | 38 |
| Châsses de joyau | 18 | **66** |
| Nœuds d'ascendance | 431 | 509 |
| Classes dans l'arbre | 8 | **10** (+ Duelliste, + Ombre) |

- Ascendances des deux nouvelles classes : **Duelliste** → Maître d'armes, Chevalier ; **Ombre** → Assassin,
  Infiltrateur. Les autres ascendances (Exploratrice, Marcheuse spirituelle, Artiste martial, Oracle, Chaman,
  Forgeron de Kitava, Disciple de Varashta, Liche abyssale…) existaient **déjà** dans l'arbre 0.5 de l'outil.
- Nouvelles clés de voûte : Étreinte de la Nuit, Volonté indomptable, Secours d'urgence, Ingéniosité trarthienne,
  Archerie arcanique, Désintégration flétrissante.
- **Migration des builds** (étape 2.6) : 4 788 nœuds sur 4 914 gardent leur identifiant, 126 disparaissent (dont 20
  notables : Alignement des étoiles, Briser le cœur, Contrôle de la magie, Danse avec la Mort, Tir précis, Arrêt du
  cœur, Momentum…). **Piège** : 386 nœuds gardent leur identifiant mais changent de nom et d'effet (ex. « Précision »
  devient « Durée des Charges de frénésie ») et 518 autres gardent leur nom avec des statistiques modifiées. Une
  migration « par identifiant » ne suffit donc pas : il faudra comparer nom + effet et prévenir l'utilisateur.
- Nœuds « commutables » par classe (`isSwitchable` + `options`) : un même nœud a un autre effet pour certaines
  classes (déjà vu pour le Druide) — à gérer dans `tree-logic` (étape 1.3).

### Gemmes (outil 0.5 → fichiers du jeu 1.0)
- 961 gemmes dans l'outil ; 1 314 noms de gemmes dans le jeu (hors entrées `[DNT]`). La différence brute
  (414 « nouvelles », 61 « disparues ») mélange vraies nouveautés (aptitudes du Duelliste et de l'Ombre : pièges,
  lames, ombres…), aptitudes accordées par des objets/ascendances, gemmes de test (« Playtest », « Coming Soon ») et
  renommages (ex. « Projectile Acceleration I/II/III » regroupées) → tri précis à l'étape 1.4.
- Beaucoup d'aptitudes nouvelles **n'ont pas encore de nom FR** dans le client 1.0.0c (Shadowstep, Blade Vortex,
  Cobra Lash, pièges…) : prévoir un affichage « nom anglais, traduction officielle manquante ».

### Objets
- Bases : 1 837 dans l'outil, 1 910 dans PoB 1.0 (le jeu en liste 5 921, monnaies et objets de monstres compris).
- Uniques : 433 dans l'outil, 499 dans PoB 1.0 (+ dossier `Special`).
- Nouveaux fichiers dans PoB : pièces (`coin`), membres d'Incursion (`incursionlimb`), talismans, outils de pièges
  (`traptool`), uniques de cœurs d'âme (`soulcore`) et de teintures (`tincture`) — à détailler en 1.5.

## Conséquences pour l'Acte 2

1. Le pipeline (`npm run jeu` à partir de la session S1, puis les générateurs de `data/`) lira directement les fichiers du jeu (via `pathofexile-dat`, à ajouter aux dépendances
   de développement) ; PoB reste nécessaire pour l'arbre, les uniques et le calcul.
2. La francisation actuelle (poe2db + API d'échange + `traductions-manuelles.json`) sera remplacée par les textes FR
   du jeu, avec poe2db et l'API en secours ; un rapport listera les textes sans traduction officielle.
3. Le skill expert (`.claude/skills/expert-build-poe2/`) et ses études de cas sont à revoir : certains notables cités
   n'existent plus.
