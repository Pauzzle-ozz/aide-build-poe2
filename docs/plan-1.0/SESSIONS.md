# Sessions de travail — passage à la 1.0

> ✅ **Projet terminé et en ligne le 25/12/2026** : S1 à S28, U1, U2 et E1 à E9 sont faites et publiées (`main` et `passage-1.0` au même point).
> Il n'y a plus de session marquée ▶. Une nouvelle idée devient une session S41, S42… (voir « Plus tard », B7).
>
> ⚠ Un envoi sur `main` publie le site aussitôt : toujours demander l'accord de l'utilisateur avant.

**Pour l'utilisateur** : au début d'une session, dis simplement « **Session suivante** » (ou « lis le plan et fais la
suite »). Claude lit ce fichier, fait la session marquée ▶, puis te dit à la fin ce qui a été fait, ce que tu peux
vérifier et quelle est la suivante. Si une session est trop longue, elle s'arrête à un point propre et la suivante
la reprend (« S5 (suite) »).

Plan général et décisions : [PLAN.md](PLAN.md). Recherche : [recherche/](recherche/) (synthèse :
[09-synthese.md](recherche/09-synthese.md)).

---

## Protocole (pour Claude, à chaque session)

**Début**
1. `git status`. Si la branche **`passage-1.0`** existe, `git switch passage-1.0` ; sinon on est avant S1 (elle sera
   créée depuis `main`). Si des fichiers ne sont pas commités, comprendre d'où ils viennent avant de changer de
   branche ou de toucher à quoi que ce soit (l'utilisateur a parfois une autre session ouverte).
2. **Ensuite seulement**, relire ce fichier → session marquée ▶ ; lire les règles de
   [PLAN.md](PLAN.md#règles-valables-pour-toutes-les-sessions), les [pièges](#pièges-à-connaître) ci-dessous et les
   documents de la ligne « À lire » de la session (pas plus : le reste à la demande).
3. À partir de S2 : comparer la version du jeu installé (`buildid` de
   `<Steam>/steamapps/appmanifest_2694490.acf`, voir [01](recherche/01-fichiers-du-jeu.md#procédure)) avec celle de
   l'export (`buildid` de `meta.json` dans le dossier noté par `sources/jeu-courant.txt`). Si le jeu a été mis à
   jour, **demander d'abord à l'utilisateur** (22/12/2026 : l'éditeur interdit les applications qui « interagissent avec
   le jeu ou ses fichiers », sous peine de fermeture du compte ; à lui de décider), puis `npm run jeu`, `npm test`, et noter
   les différences dans le journal.

**Pendant**
- Données = fichiers du jeu (D2). Moteur de calcul maison, **fidèle aux données du jeu**, vérifié contre PoB (D1).
  Wiki dans la même application, espaces « Atelier » et « Wiki » (D3).
- Relier tout par identifiant interne, jamais par nom. Tests `node --test` pour chaque logique ajoutée
  (`npm test`, créé en S1).
- Ne jamais écrire de chemin `C:\Users\…` ni d'information personnelle dans un fichier commité.

**Fin**
1. Lancer `npm test` ; si l'interface a changé : `npm run dev`, vérifier dans le navigateur (ordinateur **et**
   affichage téléphone).
2. Cocher les cases ici et dans [PLAN.md](PLAN.md), ajouter une ligne au journal de PLAN.md, déplacer le ▶ sur la
   session suivante (ou écrire « SN (suite) : reprendre à … » si elle n'est pas finie).
3. Commit sur `passage-1.0` (message en français). Push : seulement avec l'accord de l'utilisateur.
4. Dernier message à l'utilisateur : ce qui est fait, 1 à 3 choses simples à vérifier, la session suivante.

### Pièges à connaître

- **Construire l'interface depuis la racine, avec `npm run build:web`** (→ `web/dist-web`). Lancé depuis `web/`, `vite build`
  ne trouve pas `vite.config.mjs` et écrase `web/dist`, que l'outil de l'utilisateur sert en direct (arrivé en S15). Pour
  réparer : construire le dernier commit dans une copie à part, puis remettre son `web/dist`.
- **Ne pas lancer `npm run data` ni `npm run setup -- --update`** tant que la chaîne n'a pas été refaite (S2 à S5) :
  `build-data.mjs` relance toujours `francise()`, qui **réécrit** `data/tree.json`, `gems.json`, `items.json`,
  `a-traduire.json` et `meta.json` (fichiers suivis par git et publiés). Résultat : un mélange 0.5 / 1.0. Depuis S2,
  `npm run data` **refuse de se lancer** (sauf `FORCER_CHAINE_05=1`). Pour régénérer seulement le glossaire 0.5 :
  importer `buildGlossary()`.
- **Données 1.0 : `npm run donnees`** (`scripts/donnees.mjs`, depuis S2) régénère `data/tree.json` et
  `data/meta.json` depuis l'export du jeu + PoB ; S4 y a ajouté les gemmes (`npm run donnees -- gemmes` :
  `data/gems.json`, `data/gem-levels.json`), S5 y ajoute les objets, S7 le glossaire (`npm run donnees -- glossaire` :
  `data/glossary.json`, ~9 s). Les tests `arbre-jeu`, `gemmes-jeu`, `objets-jeu` et `glossaire` échouent si ces
  fichiers ne sont plus à jour avec l'export.
- **Instantané 0.5 : `npm run donnees -- migration`** (S9) écrit `data/migration-0.5.json` (passifs, gemmes et
  renommages de la 0.5, lus par la migration des builds). Domaine « à part » : jamais refait par `npm run donnees` seul,
  car il lui faut le commit 0.5 `7dc897a` de git et l'arbre `TreeData/0_5` de PoB. Fichier figé : ne plus le refaire.
- **Essayer les outils MCP sans l'interface** : `test/outils-mcp.mjs` (`ouvrirOutils()` → `appeler('nom', { … })`)
  branche le serveur MCP sur les routes et un stockage de builds **en mémoire** (le dossier `builds/` n'est pas touché).
- Tout fichier `data/*.json` est **copié dans le site** (`vite.config.mjs`, `copyGameData`) : les données brutes du
  jeu vont dans `sources/` (non publié), jamais à la racine de `data/`.
- Les exports bruts (`sources/jeu-1.0.0c/`), le clone de PoB et les scripts de recherche archivés
  (`sources/outils-dat/recherche-acte1/`) n'existent **que sur cette machine** (`sources/` est ignoré par git).
  L'export se refait avec `npm run jeu` (~1 min, jeu Steam requis) ; sans lui, `npm test` saute les tests du jeu.
- **Lire les données du jeu** (à partir de S2) : `import { table, descriptions, garder } from './jeu/index.mjs'`
  (depuis `scripts/data/`). `table('Mods')` = rangées anglaises `{ _i, Id, Stat1… }` (références = numéros de ligne
  `_i`) ; `table('Mods', 'French')` = mêmes lignes, textes FR (null si la table n'a pas de version FR) ;
  `descriptions().decrire('data/statdescriptions/stat_descriptions.csd', { base_maximum_life: 40 }, { langue: 'French' })`
  = lignes affichées (`repliAnglais: true` si le jeu n'a pas de texte FR). `garder(rangees, nomTable)` écarte
  `[DNT]`, PoEM, zones de test… sans toucher aux numéros de ligne. Les valeurs peuvent être des plages `{ min, max }`.
- Ne pas utiliser `getFileInfo` / `getDirContent` de `pathofexile-dat` directement : lents et incomplets (voir
  [01, pièges](recherche/01-fichiers-du-jeu.md#procédure)) ; passer par `scripts/data/jeu/bundles.mjs`.

---

## Acte 2 — Mise à jour de l'outil (anglais d'abord, français gardé au passage, puis complété)

### S1 — Pipeline des fichiers du jeu (2.1)
- **À lire** : [01-fichiers-du-jeu.md](recherche/01-fichiers-du-jeu.md) (procédure, syntaxe des `.csd`, pièges),
  [09-synthese.md](recherche/09-synthese.md) (modèle de données), scripts de [recherche/outils/](recherche/outils/)
  (surtout `exporter.mjs`, `fichiers.mjs`, `csd-prototype.cjs`).
- **Choix déjà faits** (ne pas les rediscuter)
  - Commande **`npm run jeu`** (nouveau `scripts/jeu.mjs`), **séparée de `npm run data`** pendant toute la
    transition : elle exporte le jeu vers **`sources/jeu-<version>/`** (`<version>` = libellé du jeu, par exemple
    `1.0.0c`, sinon `build<buildid>`) (`tables/English`, `tables/French`,
    `fichiers/`, `schema.json`, `resume.json`, `meta.json`), même forme de rangées que l'export de recherche (`_i`,
    noms du schéma, `_c<n>`) pour que les notes 04 à 08 restent valables. Les générateurs de `data/` (S2 à S5)
    liront cet export via `scripts/data/jeu/` : dossier donné par `POE2_EXPORT`, sinon celui noté dans
    `sources/jeu-courant.txt` (écrit par `npm run jeu`).
  - Fichiers extraits : `data/statdescriptions/`, `metadata/passiveskillgraph.psg`,
    `metadata/passiveskillgraphguidesettings.json`, `data/passivejeweldistancelist.pjd`, `metadata/items/`.
  - **Schéma** : copie versionnée dans le dépôt, `scripts/data/jeu/schema.json` (2,7 Mo, depuis
    `sources/jeu-1.0.0c/schema.json`, v7 du 17/12/2026), utilisée par défaut (reproductible, hors ligne).
    `npm run jeu -- --schema-recent` télécharge le dernier, vérifie que toutes les tables utilisées se lisent, puis
    remplace la copie.
  - **Version du jeu** : `buildid` lu dans `appmanifest_2694490.acf`, libellé dans `logs/LatestClient.txt` (voir 01).
  - Lecteur `.csd` dans `scripts/data/jeu/` ; **fonctions de format dans `src/core/stat-format.mjs`** (sans module
    Node), car le navigateur s'en servira pour afficher les objets (S5, S6, éditeur d'objets).
  - `data/meta.json` n'est pas touché en S1 (la version va dans l'export) ; il sera réécrit par la nouvelle chaîne
    à partir de S2, avec le vrai commit de PoB (`git rev-parse HEAD`, l'ancien code lit `.git/HEAD` et obtient
    « ref: refs/heads/dev »). PoB est noté « 0.27.0 + commit ».
  - Tests : `npm test` = `node --test "test/**/*.test.mjs"` (**pas** `node --test test/` : sous Node 24 un dossier
    en argument échoue) ; les tests qui ont besoin du jeu ou de
    l'export sont **sautés** (pas en échec) s'ils sont absents.
- **À faire**
  - [x] Créer la branche `passage-1.0` depuis `main`.
  - [x] `pathofexile-dat@16.1.1` et `pathofexile-dat-schema@8.0.0` en dépendances de développement (versions
        exactes).
  - [x] `scripts/data/jeu/` : dossier du jeu (Steam par défaut, variable `POE2_DIR` sinon ; vérifier
        `Bundles2/_.index.bin`), index (chemins en minuscules), schéma, tables EN/FR (colonnes `array` sans type :
        sauter la colonne, pas la table), extraction des fichiers, `table(nom, langue)` avec cache.
  - [x] Lecteur `.csd` (en partant de `csd-prototype.cjs`) + `src/core/stat-format.mjs` ; gérer aussi `{:+d}`
        (sans numéro) et les textes sur plusieurs lignes (`\n`), que le prototype ignore.
  - [x] Filtres communs, sur les champs `Id`, `Name` et `Text` : `[DNT]`, `[DNT-UNUSED]`, `[UNUSED]`, identifiants
        `PoEM_*`, zones de test de `WorldAreas` (`BlackTest`, `Design`, `Programming`…), textes « Coming Soon » et
        « Playtest ». Le tri des contenus PoE1 se fait domaine par domaine dans les sessions suivantes.
  - [x] Tests sans le jeu : lecteur `.csd` sur un petit fichier d'essai (conditions, `negate`, `{0:+d}`, `{:+d}`, `\n`, balises,
        `include`, repli sur l'anglais).
  - [x] Tests avec l'export : tables clés non vides, autant de lignes en FR qu'en EN, identifiants connus présents
        (mod `Strength1`, base `FourTwoHandSword15` « Dread Longsword », 12 `Characters`) — **pas** de nombres de
        lignes figés (ils changent à chaque patch).
  - [x] Tests de descriptions : les 7 lignes FR de la [Scie de ronces](recherche/exemples/objet-scie-de-ronces.txt)
        (attendu = la copie du jeu, point décimal compris), l'implicite sans FR (→ texte anglais), et en anglais les
        mêmes mods (attendu = textes de PoB `src/Data/ModItem.lua`) ; plus `base_maximum_life` et une stat
        `per_minute_to_per_second`.
  - [x] README : partie « Mettre à jour les données du jeu après un patch » (`npm run jeu`) + l'avertissement sur
        `npm run data` (voir Pièges).
- **Terminé quand** : `npm run jeu` régénère l'export en une commande (~1 min) et `npm test` passe.
- **Ce que tu vérifies** : rien de visible sur le site ; je te montre le résumé de la commande.
- ✅ **Fait le 21/12/2026** : export en 30-45 s (1 105 tables EN, 237 FR, 26 087 fichiers, 457 Mo), tables
  identiques octet pour octet à l'export de recherche ; `npm test` = 34 tests (12 sautés sans jeu ni export).
  Découvertes (détail dans [01](recherche/01-fichiers-du-jeu.md#procédure)) : la bibliothèque est très lente pour
  trouver un fichier (index de 4,9 millions de fichiers → table de hachage maison) et oublie des sous-dossiers
  (18 fichiers `.it` manquaient ; ceux des équipements avaient été ajoutés à la main pendant la recherche) ; le
  lecteur `.csd` redonne **4 062 textes anglais d'affixes sur 4 069** de PoB (les 7 écarts expliqués) et les
  7 lignes FR de la Scie de ronces à l'identique. `--schema-recent` testé : le dernier schéma publié est encore
  celui du 17/12. Point ouvert : arrondi de `per_minute_to_per_second` sur une valeur non ronde (voir « Quand tu
  joues »).

### S2 — Arbre 1.0 : données et règles (2.2)
- **À lire** : [04-arbre-passif.md](recherche/04-arbre-passif.md) ; dans les pièges ci-dessus, « Lire les données du
  jeu » (module `scripts/data/jeu/`, fait en S1). `data/meta.json` est réécrit à partir de cette session (voir S1,
  « Choix déjà faits »).
- **À faire**
  - [x] `scripts/data/tree.mjs` : arbre PoB `1_0` + textes du jeu (`PassiveSkills` EN/FR).
  - [x] `src/core/tree-logic.mjs` : nœuds commutables par classe, nœuds de quête (avec choix), nœuds d'Ensemble
        d'armes, variantes, liaisons cachées, nœuds gratuits ; 3e Ensemble d'armes (Maître d'armes).
  - [x] Tests : chemins, points comptés, nœuds de quête, Ensemble d'armes.
- **Terminé quand** : la logique de l'arbre passe tous les tests avec les données 1.0.
- **Ce que tu vérifies** : rien encore (l'interface vient en S3).
- ✅ **Fait le 21/12/2026**. `npm run donnees` (nouveau `scripts/donnees.mjs`) écrit `data/tree.json` 1.0 (5 443
  nœuds, 3,2 Mo, < 1 s) et `data/meta.json` (jeu 1.0.0c build 27491293, schéma 7, PoB 0.27.0 + commit). Chaque nœud
  de PoB = la rangée de `PassiveSkills` dont `PassiveSkillGraphId` est son id (5 443 / 5 443, et toutes les
  options) ; effets rendus avec `passive_skill_stat_descriptions.csd` : en anglais, **identiques à PoB pour plus de
  99 % des nœuds** (écarts = textes plus récents du jeu, puces « • », lignes que PoB ajoute à la main : le jeu les
  tire de `GrantedSkill`, `SkillPointsGranted`, `WeaponPointsGranted` + `ClientStrings`). Sans français officiel :
  71 noms (dont les 19 récompenses de quête) et 194 lignes, marqués `frManquant` (à traiter en S10).
  `tree-logic` réécrit (règles de PoB, détail en tête du fichier) ; modèle de build : `weaponSet1/2/3`, `variants`.
  `npm run data` désactivé. 26 nouveaux tests (`arbre-logique`, `arbre-donnees`, `arbre-jeu`) ; `npm test` = 60.
  Vérifié en plus : la version en ligne construite avec l'arbre 1.0 s'ouvre sans erreur (ordinateur et téléphone),
  avec les 10 classes et 27 ascendances en français.
  **Choix faits** (pour S3 et la suite) :
  - Points de passif = niveaux + **26** points de quête (somme brute de `QuestStaticRewards.WeaponPassives`, PoB
    garde 24) + nœuds « Octroie N points de Talent » ; **à confirmer en jeu** (voir « Quand tu joues »).
  - Ensembles d'armes comme PoB : un nœud appartient à **un seul** ensemble ; coût = nœuds communs + le plus grand
    ensemble ; clés de voûte, châsses, récompenses de quête et nœuds d'ascendance restent communs ; les
    Maîtrises d'arme du Maître d'armes sont **gratuites** (PoB les compte dans l'ensemble : on suit le texte du jeu).
  - « Depuis le point de départ de … » (Exploratrice) : la valeur de la stat numérote les départs (1 = Guerrier,
    3 = Magicienne…) ; la correspondance est lue dans le texte de la stat, pas dans `Characters`.
  - Statistiques du résumé (`summarizeBuild`) : nœuds communs + Ensemble d'armes I ; les nœuds des ensembles II et III
    sont listés à part (`weaponSetNodes`) en attendant les statistiques par ensemble (S17).

### S3 — Arbre 1.0 : interface (2.2)
- **À lire** : [04-arbre-passif.md](recherche/04-arbre-passif.md) (parties interface) ; l'en-tête de
  `src/core/tree-logic.mjs` (règles) ; le bilan de S2 ci-dessus.
- **Point de départ** (état laissé par S2) : `data/tree.json` est déjà en 1.0 sur la branche et l'interface s'ouvre,
  mais `TreeView.jsx` ignore les nouveaux champs : `isQuestReward` + `quest` (nom de la quête), `variants` +
  `isMultipleChoiceVariant` (choix, `graph.chooseVariant`), `variantRequirement` (nœuds à cacher tant que la variante
  n'est pas choisie : `graph.isRevealed`), `classOptions` (affichage par `graph.view` / `nodeLabel` / `nodeStats`, et
  ascendance effective `graph.ascendancyOf` à utiliser à la place de `n.ascendancy`), `isOnlyWeaponSet`,
  `isHideConnection` (déjà retiré de `edges`), `alternateStart`, `grantsPoints`, `weaponPoints`, `frManquant`.
  Allocation en mode ensemble : `graph.allocate(build, id, { mode: 1|2|3 })` ; points : `graph.pointsUsed` (avec
  `weaponSets`) et `graph.pointsAvailable` (avec `weaponSet`, `weaponSetCount`). Les opérations (`src/core/ops.mjs`,
  outils MCP) n'ont pas encore de `mode` ni de choix de variante : à ajouter avec l'interface. Images :
  `TREE_VERSION` de `scripts/lib/paths.mjs` (utilisé par `extract-assets.mjs`) vaut encore `0_5`.
  ⚠ Ne pas modifier un ancien build 0.5 sur cette branche avant S9 : `sanitize()` retirerait les nœuds disparus.
- **À faire**
  - [x] 10 classes et 26 ascendances (portraits Duelliste et Ombre, ordre du jeu) ; images de l'arbre 1.0.
  - [x] Affichage des nœuds de quête et d'Ensemble d'armes ; choix de l'Ensemble d'armes I / II / III.
  - [x] Variantes (choix et nœuds révélés), nœuds commutables par classe, compteur des points d'ensemble ; mode
        ensemble et choix de variante aussi dans `src/core/ops.mjs` (et donc pour Claude).
  - [x] Rayons des châsses de joyaux 1.0.
- **Terminé quand** : on peut faire un arbre 1.0 complet dans l'interface, sur ordinateur et téléphone.
- **Ce que tu vérifies** : créer un Duelliste Maître d'armes, poser quelques passifs, changer d'Ensemble d'armes.
- ✅ **Fait le 21/12/2026**. Classes dans l'ordre de la table `Characters` du jeu (Sorcière, Rôdeuse, Duelliste,
  Ombre, Guerrier, Magicienne, Chasseresse, Mercenaire, Moine, Druide ; `pobIndex` garde le numéro de PoB pour
  l'export) ; **27** ascendances gardées (la Liche abyssale n'est pas désactivée dans les données du jeu). Images de
  l'arbre 1.0 (`TREE_VERSION` = `1_0`, `npm run assets` : portraits Duelliste et Ombre, Assassin, Infiltrateur,
  Chevalier, Maître d'armes, icônes des récompenses de quête). Interface (`TreeView.jsx`, nouveau
  `web/src/tree-style.js`) : barre « Arbre commun / Ensemble d'armes n°1, n°2 (n°3) » avec points utilisés /
  disponibles, bandeau du jeu « Attribuer des Points à l'Ensemble d'armes n°N », couleurs de PoB (rouge, vert,
  bleu) sur les chemins et les anneaux ; récompenses de quête (gratuites, toujours communes) ; variantes (choix à
  l'allocation, clic droit pour changer, nœuds révélés) ; options par classe (icône, cadre, nom, effets) ; rayons
  des châsses au survol (cercles et noms officiels « Petit, Moyen, Grand, Très grand », valeurs du jeu
  `PassiveJewelRadii` × `PassiveTreeJewelDistanceMultiplier` = 0,84) ; fiche téléphone selon l'ensemble choisi.
  Opérations (`ops.mjs`) : `allocate` avec `weaponSet` (1 à 3, « I / II / III ») et `variant`, nouvelle opération
  `chooseVariant` ; MCP : `allouer_passifs` (`ensemble`, `variante`), nouvel outil `choisir_variante`, résumé avec
  points d'ensemble, récompenses de quête et variantes ; recherche de passifs : noms par classe, textes des
  variantes, quêtes. 9 tests de plus (`npm test` = 69). Vérifié dans la version en ligne construite, sur ordinateur
  et sur téléphone tactile : Maître d'armes, ensembles I / II / III, Maîtrise d'arme dans l'ensemble n°3,
  « Lessons in War » et ses nœuds révélés, « Clan Relics », rayons des châsses.
  **Choix faits** :
  - Textes officiels repris de `ClientStrings` (« Attribuer des Points à l'Ensemble d'armes n°1 », « Points de
    Talent d'Ensemble d'armes », noms des rayons). Noms sans FR officiel (19 récompenses de quête,
    « Lessons in War »…) affichés en anglais avec « Texte anglais du jeu : pas encore traduit en français dans le
    jeu » (une récompense de quête dont le nom FR = le nom EN est marquée `frManquant`).
  - Un passif déjà dans un ensemble n'est pas repris dans un autre (message clair) ; nœuds d'ascendance (sauf
    Maîtrises d'arme) et récompenses de quête restent communs même si un ensemble est sélectionné
    (`graph.modeFor`) ; clés de voûte et châsses refusées en mode ensemble avec l'explication.
  - Points ouverts : ordre des classes à confirmer sur l'écran du jeu (voir « Quand tu joues ») ; l'ensemble
    « utilisé en Métamorphose » du Druide (texte présent dans `ClientStrings`) n'est pas géré.

### S4 — Gemmes 1.0 (2.3)
- **À lire** : [05-gemmes.md](recherche/05-gemmes.md).
- **À faire**
  - [x] `scripts/data/gems.mjs` depuis les tables (palier = `CraftingLevel`, familles par classe, valeurs par niveau).
  - [x] `gems-logic.mjs` : compatibilité complète (les 1 740 couples refusés à tort), restriction d'arme, Lignage
        une fois par personnage, limite kalguurienne, +5 d'attribut par soutien.
  - [x] Infobulles depuis les `.csd` ; `gem-classes.js`, `library-sections.js`, `SkillsPanel.jsx`.
- **Terminé quand** : toutes les gemmes 1.0 sont présentes et les règles testées.
- **Ce que tu vérifies** : chercher une gemme nouvelle de la 1.0, lui mettre des soutiens.
- ✅ **Fait le 21/12/2026**. `scripts/data/gems.mjs` réécrit depuis les tables du jeu (l'ancien générateur 0.5
  devient `scripts/data/gems-05.mjs`) : `npm run donnees -- gemmes` écrit `data/gems.json` (1 344 gemmes, 4,1 Mo)
  et `data/gem-levels.json` (valeurs par niveau pour les calculs de l'Acte 3, 1,5 Mo). 777 taillables (486 soutiens
  et 291 aptitudes, comme les listes du jeu), 93 Lignages, 94 d'ascendance, 174 conférées par un objet,
  30 kalguuriennes, 176 qui ne se taillent plus ; 143 écartées (`[DNT]`, « Coming Soon »…). Familles des 10 classes
  lues dans `SkillCraftingData` (Épée = Duelliste, Dague & Piège = Ombre ; Hache et Fléau d'armes n'ont pas de
  classe jouable). Infobulles FR et EN générées depuis les `.csd` avec l'en-tête officiel (`ClientStrings` :
  Palier, Niveau, Coût, Réservation, Prérequis, Type d'arme requis, Catégorie, Qualité…), valeurs du niveau 1 au
  niveau 20 ; nouvelle fonction de format `degrees_per_second_to_degrees_2dp_if_required` (absente de PoB,
  déduite du texte : 360 / x). `gems-logic.mjs` : types des Créatures (sauf `IgnoreMinionTypes`), types ajoutés
  par les autres soutiens (passes jusqu'à stabilité), `CannotBeSupported`, arme exigée (aptitude et soutien),
  Catégorie en double sur une aptitude, Lignage une fois par personnage, limite kalguurienne (table du jeu),
  5 soutiens au plus, Prérequis de gemme de soutien cumulés (5 par soutien), avec les textes officiels.
  Interface : infobulle structurée (FR / EN), sélecteur d'aptitudes par famille, sélecteur de soutiens par famille
  qui tient compte des soutiens déjà enchâssés et signale « Catégorie déjà prise », alerte kalguurienne et
  « Prérequis de gemme de soutien » sous les compétences ; bibliothèque rangée par famille (aptitudes, Esprit,
  Méta, ascendances, soutiens de la famille ; en bas les autres familles, les kalguuriennes, les Lignages). MCP :
  `rechercher_gemmes` (10 familles, obtention, `inclure_indisponibles`), `details_gemme` (fiche française sans
  les doublons anglais), `soutiens_compatibles` (Catégories, arme), résumé avec les Prérequis de gemme de soutien.
  18 tests de plus (`npm test` = 87). Vérifié dans la version en ligne construite, sur ordinateur et téléphone
  tactile : Perforation (Duelliste) + Brutalité I, puis Brutalité II (alerte de Catégorie), carte en anglais,
  bibliothèque du Duelliste et de l'Ombre.
  **Choix faits** :
  - Toutes les gemmes non écartées sont gardées avec un champ `obtention` (`taillable`, `lignage`,
    `ascendance`, `objet`, `kalguurienne`, `indisponible`) : les anciens builds retrouvent leurs gemmes ; les
    sélecteurs, la bibliothèque et la recherche cachent « indisponible » (ne se taille plus : retirée du jeu ou
    obtention inconnue). Deux objets du même effet (même id, 5 cas) : on garde le plus facile à obtenir.
  - Gemmes d'Esprit = colonne `SkillGems._c33` (60 taillables dont 10 Méta, comme poe2db) ; les `kind` restent
    `skill`, `support`, `spirit`, `meta`, `lineage`.
  - Soutiens utilisables par toutes les classes (`classes: ['common']`) mais avec leurs familles ; niveau maximal 1
    sauf s'ils ont 5 niveaux ou moins dans les tables.
  - Limite kalguurienne comptée sur les soutiens seulement (le texte du jeu parle de « Gemmes de soutien
    kalguuriennes ») ; arme exigée contrôlée seulement si une arme équipée est connue (mains principale et
    secondaire des deux ensembles, pour les aptitudes de Bouclier) ; Prérequis d'attributs à bas niveau = 0
    (formule de PoB) ; icônes toujours servies par le CDN de poe2db (chemins lus dans le jeu).
  - Objets encore en 0.5 : alias de classes PoB → jeu (Quarterstaff → Warstaff, Shield → TowerShield, Trap →
    TrapTool) ; `CLASS_WEAPONS` (bibliothèque) n'a pas encore le Duelliste ni l'Ombre (pas de plantage, sections
    d'armes vides) : à compléter avec les objets 1.0 (S5-S6).
  - Points ouverts : 539 lignes d'effet sur 6 162 et 39 noms sans français officiel (affichés en anglais avec la
    mention) ; obtention des gemmes kalguuriennes en 1.0 (voir « Quand tu joues ») ; fonction de format des degrés
    déduite.

### S5 — Objets 1.0 : données (2.4)
- **À lire** : [06-objets.md](recherche/06-objets.md) § 1 à 5 et « Ce qu'il faudra changer ».
- **À faire**
  - [x] `bases.json` (39 classes, libellés officiels : Bagues, Bocles, Foci, Fléaux d'armes, Pavois / Targes / Écus),
        `mods.json` (affixes, paliers, niveaux, étiquettes), `stat-texts.json`, `uniques.json` (PoB + noms FR du jeu),
        `socketables.json` (runes, cœurs d'âme, idoles…).
  - [x] Calcul « affixes possibles sur cette base » et numéro de **Palier** (1 = meilleur), testés contre PoB et
        contre la Scie de ronces.
- **Terminé quand** : les fichiers d'objets sont générés, chacun < 25 Mio, et les contrôles passent.
- **Ce que tu vérifies** : rien de visible (l'interface vient en S6).
- ✅ **Fait le 21/12/2026**. Nouveau générateur `scripts/data/items.mjs` (l'ancien 0.5 devient
  `scripts/data/items-05.mjs`, reste de l'ancienne chaîne désactivée ; `data/items.json` 0.5, que l'interface lit
  encore, est remplacé en S6) et `scripts/data/uniques.mjs` ; `npm run donnees -- objets` (≈ 1 s) écrit
  `data/bases.json` (1,1 Mo), `mods.json` (2,3 Mo), `stat-texts.json` (0,9 Mo), `socketables.json` (0,3 Mo) et
  `uniques.json` (0,8 Mo). Lecteur des modèles `.it` du jeu (`scripts/data/jeu/it.mjs` : étiquettes, raretés,
  qualité maximale, châsses). Règles dans `src/core/items-logic.mjs` (sans module Node, utilisable par le site).
  - **Bases** : 39 classes avec les libellés du client français (Bagues, Bocles, Foci, Fléaux d'armes, Pavois,
    Targes, Écus…) ; 1 911 bases, dont 1 609 proposées (1 077 normales + 532 runeforgées), les autres gardées pour
    les anciens objets ; 70 sans nom français dans le jeu (affichées en anglais). Défenses, dégâts, attributs,
    Esprit, aptitudes octroyées, Flacons et Charmes, châsses, raretés possibles, icônes. Raretés (table `Rarity`)
    et format des noms d'objets magiques (FR : « Base Préfixe Suffixe »).
  - **Mods** : 4 812 (préfixes, suffixes, implicites, corruption, Profanés, Marques de sang, Pièce de Prospéro,
    essences), dont 3 176 encore obtenables ; textes EN et FR rendus depuis les `.csd` (170 sans français
    officiel) ; noms français avec leurs formes masculin / féminin, accordés au genre de la base.
  - **Augmentations** : 226 Runes, 52 Noyaux d'âme, 35 Idoles, 4 Yeux abyssaux, 1 Brume figée, avec leurs effets
    par catégorie d'objet, limites, effets liés et interdictions.
  - **Uniques** : 499, d'après la liste de Path of Building (qui nomme les mods du jeu), version actuelle
    seulement ; textes rendus depuis le jeu, noms FR du jeu (table `Words`), 11 noms pris à l'API d'échange
    (marqués), 1 sans nom français (Byrnabas) et 200 lignes sans français officiel.
  - **Contrôles** (23 tests de plus, `npm test` = 110) : niveau requis, étiquettes et qualité identiques à PoB
    pour toutes les bases ; affixes possibles identiques à PoB pour les 32 classes d'équipement ; Tiare
    kamasienne = 125 affixes, 9 corruptions, 12 Profanés, 3 Marques de sang (comme la recherche) ; Scie de ronces :
    Paliers, noms (« Vicieuse », « du Champion »…) et lignes françaises identiques à la copie faite en jeu ;
    uniques : 485 / 499 textes anglais identiques à PoB mot pour mot, 7 dans un autre ordre.
  **Choix faits** :
  - Identifiants : bases = `Id` du jeu (`Metadata/Items/…`), mods = `Mods.Id` (comme PoB), uniques = nom anglais
    (comme l'outil 0.5 ; `__2` pour les deux homonymes).
  - Palier = rang parmi les mods du même type possibles sur la base, **tous niveaux confondus** (1 = le plus haut
    niveau), comme l'affiche le jeu ; le niveau d'objet ne filtre que les affixes proposés.
  - Mods de poids 0 gardés avec `possible: false` (anciens objets, mods retirés) ; mods de l'Arbre de la genèse non
    repris (façonnage à part, étiquettes ajoutées par PoB seulement).
  - Base sans genre dans le jeu (ex. Dread Longsword) : féminin singulier par défaut (observé sur la Scie de
    ronces). Base runeforgée = étiquette `runeforged` ou id en `Verisium` (l'étiquette manque sur
    « Runeforged Morning Star »).
  - Ligne « Octroie l'Aptitude » écrite d'après les textes du jeu (`ClientStrings`), niveau maximal de l'aptitude
    lu dans `ItemExperiencePerLevel` ; noms des clés de voûte, aptitudes et héritages des uniques lus dans les
    tables du jeu (fonctions de recherche des `.csd`).
  - Points ouverts : PoB ajoute « Has (1-3) Charm Slot » aux ceintures uniques sans ligne de Charme, pas les
    fichiers du jeu (voir « Quand tu joues ») ; les « affinités » (Grand Spectrum…) n'ont pas de nom français ;
    les 8 uniques générés par PoB (`Special/Generated.lua`) ne sont pas repris ; sens exact de `socket_info` à
    voir en S6 ; genre par défaut à confirmer sur d'autres bases.

### S6 — Objets 1.0 : modèle et interface (2.4)
- **À lire** : [06-objets.md](recherche/06-objets.md) § 7 et « Ce qu'il faudra changer ».
- **À faire**
  - [x] Objet enregistré **en structure** (base, niveau, rareté, identifiants des affixes et valeurs, runes…), en
        gardant la lecture de l'ancien format.
  - [x] Nouveaux emplacements : Bague 3, Ensemble d'armes III, Charmes 4 à 6, et les autres de 06 § 1.3.
  - [x] Réécrire `parseItemText` pour le texte copié du jeu 1.0 (FR + passages en anglais) ; la Scie de ronces
        doit être lue entièrement.
  - [x] `ItemsPanel.jsx` ; outils MCP `rechercher_objets` et `equiper_objet`.
- **Terminé quand** : on peut coller un objet copié en jeu et l'équiper.
- **Ce que tu vérifies** : copier un objet en jeu (Ctrl+C), le coller dans l'outil, vérifier ses lignes.
- ✅ **Fait le 21/12/2026**.
  - **Modèle** (`src/core/items-model.mjs`, sans module Node) : un objet 1.0 est enregistré en structure
    `{ v: 2, rarity, baseId, uniqueId, variante, nom, niveauObjet, qualite, chasses, implicites, mods: [{ id, valeurs }],
    runes, statsRunes, corrompu… }` ; ses textes FR et EN sont recalculés depuis les données (`finaliserObjet`).
    Infobulle (`decrireObjet`) : propriétés locales calculées avec les formules de PoB (dégâts, critique, vitesse,
    défenses, blocage, flacons, Esprit), prérequis (niveau, attributs avec leur réduction), Paliers, noms d'affixes
    accordés, étiquettes, runes. Vue au format des listes 0.5 pour la bibliothèque, le glossaire et la recherche.
    Les objets 0.5 déjà enregistrés (en texte) restent lus et affichés comme avant (conversion en S9, étape 2.6).
  - **Lecture d'un objet copié** (`src/core/items-copie.mjs`, `lireTexteObjet`, à la place de `parseItemText`
    pour les objets 1.0) : copie du jeu FR ou EN, simple (Ctrl+C) ou détaillée (Ctrl+Alt+C, noms et Paliers),
    texte de Path of Building ; retrouve la base, les mods du jeu et leurs valeurs (affichage inversé), les affixes
    hybrides, les lignes d'uniques de même forme, les runes, les états. La Scie de ronces est lue entièrement
    (implicite, 6 affixes et leurs valeurs, Paliers, 162-336, runes) ; les lignes non reconnues sont gardées et
    signalées. Export / import PoB d'un build à objets 1.0 : objets identiques au retour.
  - **Emplacements** : Bague 3 (« +1 Ring Slot »), Ensemble d'armes III (« Gain an additional Weapon Set »),
    Charmes 4 à 6 (passifs, ceintures ; 6 au plus), Pièces de Prospéro (Assassin), Membres transcendants (affichés
    à la demande) : `unlockedSlots` / `slotShown` dans `build-model.mjs` ; noms français acceptés par les outils
    (« Bague 3 », « charme 5 », « Arme principale (Ensemble d'armes II) »).
  - **Interface** : `ItemsPanel.jsx` réécrit — onglets d'Ensemble d'armes I / II / III, cases qui apparaissent
    quand un passif ou un objet les débloque, Membres transcendants ; « Coller depuis le jeu » avec un aperçu
    (Paliers, lignes non reconnues) avant d'équiper ; éditeur d'objet rare / magique / normal (base, rareté, nom,
    niveau d'objet, qualité, affixes possibles regroupés par famille, Palier modifiable, curseur de valeur,
    châsses et runes) ; bouton « Modifier » sur un objet équipé ; uniques avec choix de la variante. Infobulle 1.0
    dans la langue choisie (FR / EN). Bibliothèque : classes 1.0 (Duelliste → Épées, Ombre → Dagues et Pièges,
    Pavois, Bâtons de combat), titres au pluriel officiel. Vérifié sur ordinateur et sur téléphone (tactile).
  - **Outils MCP** : `rechercher_objets` (uniques, bases, affixes possibles sur une base avec Palier et niveau,
    Augmentations avec leur effet sur la base) ; `equiper_objet` (unique + variante, base + affixes en identifiants
    ou en lignes FR / EN, runes, niveau d'objet, qualité, texte copié) ; refus si l'objet ne va pas dans
    l'emplacement.
  - **Données** : `data/items.json` (0.5) retiré, l'application lit `bases.json`, `mods.json`, `stat-texts.json`,
    `socketables.json` et `uniques.json` ; libellés officiels de l'infobulle ajoutés à `bases.json`
    (`ClientStrings` : « Dégâts Physiques », « Prérequis : », « Préfixe : « {0} » », « Palier »…).
  - **Tests** : 13 de plus (`test/objets-modele.test.mjs`), `npm test` = 123.
  **Choix faits** :
  - Valeurs enregistrées = valeurs brutes du jeu, dans l'ordre des stats du mod (Vol de vie 644 = 6,44 %) ; un
    affixe sans valeur affiche ses plages.
  - Runes d'une copie faite en jeu : le texte ne donne que leur effet total (« 34% … (rune) »), gardé tel quel
    (`statsRunes`) ; les runes sont nommées quand on les choisit dans l'éditeur ou dans un texte PoB.
  - Propriétés toujours recalculées ; celles du texte copié ne sont gardées que si notre calcul diffère (aucun cas
    sur la Scie). Prérequis d'attributs **de l'objet** (52 / 37), pas ceux du personnage montrés en jeu (06 § 7.3).
  - Ceinture unique sans valeur choisie (« Possède (1-2) Emplacement de Charme ») : on compte le haut de la plage.
  - Lignes sans traduction française dans le jeu (implicite de la Scie) : en anglais, comme le jeu.
  - Points ouverts : Chakra (Méridiens runiques) et Babiole ne sont pas encore des emplacements ; « effets liés »
    des runes non comptés ; valeurs d'un unique réglables seulement par collage (pas de curseur) ; Charmes des
    ceintures selon PoB ou le jeu (voir « Quand tu joues »).

### S7 — Glossaire, bibliothèque, outils MCP, Path of Building (2.5)
- **À lire** : [08-donnees-wiki.md](recherche/08-donnees-wiki.md) (glossaire), [02-sources.md](recherche/02-sources.md).
- **À faire**
  - [x] Glossaire depuis `KeywordPopups` (liens entre définitions).
  - [x] Bibliothèque et tous les outils MCP adaptés aux nouvelles données.
  - [x] Import / export Path of Building 0.27 (format 1.0).
- **Terminé quand** : les outils MCP répondent avec les données 1.0, en local.
- **Ce que tu vérifies** : importer un build PoB 1.0 trouvé en ligne.
- ✅ **Fait le 21/12/2026**.
  - **Glossaire** (`scripts/data/glossary.mjs`, `npm run donnees -- glossaire` ; l'ancien générateur 0.5 devient
    `glossary-05.mjs`) : 1 012 termes de la table `KeywordPopups` (nom et définition FR / EN ; 104 dont le jeu n'a que
    le texte anglais, signalés « pas encore traduit en français dans le jeu »). Les liens `[Id|texte]` des définitions
    deviennent des mots cliquables (5 721 liens, aucun cassé) ; ceux qui ne mènent à rien dans le jeu (`SwordParry`,
    `PinnacleKey1`…) restent du texte. Formes reconnues dans les textes (2 266 FR, 1 886 EN) relevées dans les liens
    de 84 tables et 849 fichiers `.csd` du jeu (« électrocutés » → Électrocution).
  - **Bibliothèque** : onglet « Glossaire » (termes par lettre, définition liée, nom dans l'autre langue) ; dans
    « Passifs », sections « Récompenses de quête » et « Châsses de joyau ». Vérifié sur ordinateur et téléphone.
  - **Outils MCP** : les 35 outils essayés avec les données 1.0 (`test/outils-mcp.test.mjs`) ; `etat_outil` donne la
    version du jeu ; corrigés : `dupliquer_build` sans build précisé (« Build introuvable : active ») et copie créée
    sans identifiant (`normalizeBuild`). Textes d'aide (outil, Aide) : données venant des fichiers du jeu.
  - **Path of Building 0.27** (`src/core/pob.mjs`) : classe par `integerId`, ascendance par son rang, nœuds de départ,
    `WeaponSet1-3`, `VariantOverride`, gemmes par `gemId` (objet du jeu, ajouté à `gems.json` en `itemId` quand il
    diffère : 1 016 gemmes) puis `variantId` ; compétences conférées (« Conférée par « Rêve éveillé » ») ; codes
    couleur retirés des notes. Un vrai build PoB 1.0 (Moine, Acolyte de Chayula niv. 40, pobb.in) s'importe sans
    avertissement et revient identique après export. Un unique « non tiré » exporté (plages « (20-30)% ») est relu.
  - **Tests** : 15 de plus (`outils-mcp`, `glossaire`, `pob`), `npm test` = 138.
  **Choix faits** :
  - Format de `glossary.json` gardé (`entries`, `forms`, `formsEn`) ; clés = identifiants du jeu (`Shock`).
  - Mots-clés qui renvoient à un objet : gardés seulement pour les monnaies qui ont une description (nom et texte de
    l'objet) ; ceux qui renvoient à un affixe (Arbre de la genèse) : non repris ; lignes `[DNT]` écartées.
  - Une forme d'un seul mot n'est gardée que si elle ressemble au terme ou si le jeu la souligne au moins 1 fois sur
    5 (« toujours », « aptitude » écartés) ; un mot seul d'un terme composé n'est pas une forme (« critiques »).
  - Import PoB : ce que l'outil ne gère pas encore est **signalé** sans bloquer : joyaux de l'arbre, châsses de
    joyau des équipements (« Helmet Jewel Socket 1 »), runes de l'Artiste martial, compétences par Ensemble d'armes
    (`set1/set2/set3`), nœuds inconnus, gemmes inconnues, lignes d'objet non reconnues.

### S8 — Skill expert en 1.0 (2.5)
- **À lire** : [03-nouveautes-1.0.md](recherche/03-nouveautes-1.0.md), [07-mecaniques.md](recherche/07-mecaniques.md)
  (valeurs 1.0).
- **À faire**
  - [x] Fiches régénérées ; fiches d'ascendances du Duelliste et de l'Ombre ; valeurs 1.0 (Saignement, Poison,
        Embrasement, Exposition…) ; études de cas 0.5 revues ou retirées.
  - [x] Recopier les nouvelles fiches dans `src/mcp/guide.mjs` et `cloudflare/skill.mjs`.
- **Terminé quand** : le skill ne contient plus de valeur 0.5 fausse.
- **Ce que tu vérifies** : poser une question de build 1.0 à Claude.
- ✅ **Fait le 22/12/2026**.
  - **Fiches générées** (`scripts/generer_references.mjs`, réécrit) : 12 fiches depuis `data/tree.json` 1.0.0c, dont
    `duelist.md` et `shadow.md` ; 38 clés de voûte. Chaque nœud d'ascendance avec ses **variantes**, les **choix**
    et les nœuds qu'ils révèlent (Maître d'armes), les nœuds « Ensemble d'armes seulement », le 3ᵉ Ensemble, les
    points en plus ; l'aptitude conférée (texte de la gemme) ; les définitions du glossaire des mécaniques rares ;
    Liche abyssale = variante de la Liche (13 effets différents) ; notables de l'arbre propres à chaque classe.
    Textes non traduits par le jeu signalés. En-tête sans date (sortie identique d'une fois sur l'autre).
  - **Références réécrites pour la 1.0** : `theorie-degats.md`, `theorie-defenses.md`, `ressources-mecaniques.md`,
    `progression.md`, `glossaire-fr.md` (valeurs vérifiées dans le glossaire du jeu et avec `details_gemme` :
    Saignement 30 %/s, Poison 20 %, Embrasement 20 %, Exposition −30 %, Armure Complètement brisée +25 % pendant
    15 s, Touches critiques inévitables, Infusions 20 s, totems qui font payer le coût, soutiens retirés ou renommés,
    26 Points de Talent d'Ensemble d'armes, 110 d'Esprit, gemme de niveau 20 à 157, 6 actes et récompenses de
    quête). `etudes-de-cas.md` : gardé comme **builds 0.5**, avec une ligne « En 1.0 » par cas (noms renommés,
    effets changés, noms introuvables marqués « ? »). `SKILL.md` : sources (fichiers du jeu), version 1.0.0c, ce qui
    change le raisonnement en 1.0, nouvelles règles (variantes, passifs de quête, soutiens « ne se taille plus »).
  - **Guide** : `duelist.md` et `shadow.md` ajoutés à `src/mcp/guide.mjs` et `cloudflare/skill.mjs` (bundle du Worker
    essayé à blanc : les 19 fichiers y sont) ; le zip du skill du site les contient.
  - **Corrigé** : à nom de gemme égal (30 noms en double en 1.0), `details_gemme` et la recherche donnent la gemme
    qu'on taille avant celle d'un objet ou d'une gemme retirée (« Étincelle » donnait l'Étincelle d'un objet).
  - **Tests** : `test/skill-expert.test.mjs` (fiches à jour, mêmes fichiers en local et en ligne, une fiche par
    classe, valeurs 0.5 connues absentes, gemme taillable d'abord, `guide_expert` Duelliste / Ombre) ; le banc
    `test/outils-mcp.mjs` peut brancher `guide_expert`. `npm test` = 143.
  **Choix faits** :
  - Études de cas **gardées** (leçons transférables) plutôt que retirées, marquées 0.5 ; la méta 1.0 n'est pas
    écrite dans le skill (guides 1.0 non relus) : le skill demande une recherche web récente.
  - Noms que le jeu n'a pas traduits (récompenses de quête, *Expedition Remnant*…) laissés en anglais, en italique,
    jamais traduits « maison » dans le skill.
  - Le vérificateur `verifier_noms.mjs` interroge le serveur du port 4747 : tant que ton outil local tourne avec
    l'ancien code, ses propositions de vocabulaire sont celles de la 0.5 (relancer l'outil).
  - Les évals 2 et 3 du skill utilisent les builds « Moine Foudre » 0.5 (`evals/builds/`) : migrés en S9.

### S9 — Migration des builds 0.5 (2.6)
- **À lire** : [04-arbre-passif.md](recherche/04-arbre-passif.md) (correspondance des nœuds),
  [05-gemmes.md](recherche/05-gemmes.md) (renommages).
- **À faire**
  - [x] `src/core/migration.mjs` : nœuds gardés ou « à replacer », gemmes et objets renommés ou supprimés.
  - [x] Rapport affiché à l'ouverture d'un ancien build (en local et en ligne).
  - [x] Migrer aussi les 4 builds des évals du skill (`.claude/skills/expert-build-poe2/evals/builds/`).
- **Terminé quand** : tes builds 0.5 s'ouvrent sans erreur, avec la liste de ce qui a changé.
- **Ce que tu vérifies** : ouvrir un de tes anciens builds.
- ✅ **Fait le 22/12/2026**.
  - **Constat** : de la 0.5 à la 1.0, les passifs gardent leur numéro (aucun déplacement) ; 4 374 passifs 0.5
    ont le même nom, 392 sont remplacés par un autre passif au même endroit, 126 ont disparu. Gemmes : 905
    identiques, 56 renommées, 5 retirées (remplacées : Carreaux électrochoquants → Carreaux galvaniques, Éclats
    galvaniques → Éclats électrochoquants, Pénétration de la foudre / du feu / du froid → Pénétration élémentaire).
    29 bases et 5 uniques renommés (listes de PoB).
  - **Données** : `scripts/data/migration-05.mjs` → `data/migration-0.5.json` (0,58 Mo, 145 Ko compressé) : nom FR/EN,
    type et signature de l'effet de chaque passif 0.5 (options de classe comprises), gemmes, renommages. Chargé par
    `src/server/data.mjs` ; en ligne, seulement si un build 0.5 est présent (ou à la restauration d'une sauvegarde).
  - **Migration** (`src/core/migration.mjs`, `migrerBuild`) : passifs gardés si même nom (effet modifié signalé
    avec l'avant / après) ; un passif remplacé n'est gardé que s'il sert de passage ; les passifs gardés coupés du
    reste sont reliés par le plus court chemin (au plus 3 passifs, ou la taille du groupe), sinon « à replacer » ;
    nœuds d'une autre ascendance « retirés » (ex. passifs de l'Oracle). Gemmes renommées, remplacées, retirées ou
    « ne se taille plus ». Objets 0.5 (texte) relus par le collage d'objet de S6 → objets 1.0 : implicites de base
    remis, valeurs hors plage ramenées au palier le plus proche, lignes inconnues gardées en texte, bases et uniques
    renommés. Rapport `build.migration` (avec l'`original` 0.5 et `vu`), champ `versionJeu` sur tous les builds.
  - **Où** : `BuildStore` migre un build 0.5 à sa **première lecture** et le réécrit (dossier `builds/` en local,
    navigateur en ligne), aussi pour le brouillon, le bac à sable et la restauration d'une sauvegarde 0.5.
    `planifier_arbre.mjs --build` migre en mémoire. `lire_build` (MCP) affiche « BUILD MIGRÉ » et le rapport.
  - **Interface** : fenêtre « Ce build vient de la version 0.5 » à l'ouverture (passifs à replacer cliquables,
    effets modifiés, chemins refaits, gemmes, équipement, rappel des récompenses de quête), bouton « Voir les
    changements dans l'arbre » (surligne les passifs), « J'ai compris » ; dans « Mes builds » : étiquette « venu
    de la 0.5 » et bouton « Ce qui a changé en 1.0 ». Vérifié sur ordinateur et téléphone (site construit).
  - **Évals du skill** : les 4 « Moine Foudre » migrés (4/4 : 113 → 98 passifs), avec leur rapport ; versions 0.5
    dans `test/fixtures/builds-0.5/evals/`. `SKILL.md` : quoi faire d'un build migré.
  - **Tests** : `test/migration.test.mjs` sur 16 builds 0.5 fabriqués avec l'outil 0.5 (2 par classe 0.5, armes,
    uniques, rares, gemmes retirées) + les 4 des évals : aucun passif retiré par `sanitize`, pas plus de 3 points
    ajoutés, gemmes et objets valides, cas précis (Arrêt du cœur, Je suis le Tonnerre…, Pénétration de la foudre,
    Matsya, Armoured Vest → Adorned Coat), stockage, brouillon, restauration, MCP. `npm test` = 153.
  **Choix faits** :
  - Pas de remplacement automatique d'un passif disparu par un autre : les points libérés restent à replacer par
    le joueur (ou par Claude, à sa demande) ; le rapport dit lesquels.
  - Le rapport s'affiche une fois (« vu » dès qu'on le ferme) et reste disponible dans « Mes builds ».
  - Une copie (dupliquer, bac à sable copié) ne garde pas le rapport ; la sauvegarde 0.5 est gardée dans le build.
  - Les récompenses de quête de la 1.0 ne sont pas ajoutées : le rapport rappelle de les prendre selon l'avancée.
  - Ton outil local (port 4747) tourne encore avec l'ancien code : relance-le pour que tes builds soient migrés.
    Ton `builds/_bac-a-sable.json` est un bac à sable 0.5 : il sera migré à sa première ouverture.

### S10 — Français (2.7)
- **À lire** : PLAN.md D2 ; [02-sources.md](recherche/02-sources.md) (couverture FR).
- **À faire**
  - [x] Rapport de couverture (officiel / maison) ; traductions maison des manques, avec le vocabulaire officiel.
  - [x] Marque « traduction non officielle » dans l'interface ; vérification des termes (`verifier_texte`).
- **Terminé quand** : tout s'affiche en français, et chaque texte maison est signalé.
- **Ce que tu vérifies** : parcourir l'arbre et les objets, repérer un texte mal traduit.
- ✅ **Fait le 22/12/2026**. 17 513 textes : 91,7 % en français officiel, 1 455 traduits par le projet, 0 en anglais.
  - **Dictionnaire** : `scripts/data/traductions-maison.json`, texte anglais du jeu → français, par domaine.
    `maison` = notre traduction ; `officiel` = traduction que le jeu donne ailleurs (« Crâne florigemme » : l'objet
    est traduit, pas le passif) ; `identique` = même texte dans les deux langues. Il ne sert que si le jeu n'a pas
    de français : dès qu'il traduit un texte, sa version est prise. **Pour corriger une traduction** : changer la
    ligne, puis `npm run donnees`.
  - **Rapport** : `docs/couverture-fr.md`, réécrit par `npm run donnees` : part officielle par sorte de texte, ce
    qui manque, entrées devenues inutiles.
  - **Marques** : champ `maison` (liste des parties traduites) sur les passifs, gemmes, objets, lignes d'uniques et
    termes. Interface : « Traduction non officielle (nom, effets…) : le jeu affiche ce texte en anglais » sur les
    fiches, « non officiel » dans les listes d'affixes ; rien en mode EN. Outils MCP et fiches du skill aussi.
  - **Collage** : un objet copié en jeu mélange français et anglais non traduit ; les deux sont reconnus.
  - **Skill** : récompenses de quête et zones en français, nom anglais entre parenthèses ; `verifier_noms.mjs`
    connaît les récompenses de quête et les variantes.
  - **Corrigé au passage** : la bibliothèque devenait blanche si on changeait d'onglet avec une fiche ouverte ;
    liens faux vers des gemmes (« Invocation », « Rend », « Requiem ») et de « Garde nocturne » vers la Garde.
  - Vérifié sur ordinateur et téléphone (site construit). `npm test` = 161 (dont `test/francais.test.mjs`).
  **À savoir** : l'ancienne chaîne 0.5 (`francisation.mjs`, `traductions-manuelles.json`, `a-traduire.json`) ne sert
  plus qu'à `build-data.mjs`, désactivé.

### S11 — Recette et mise en ligne de la 1.0 (2.8)
- **À faire**
  - [x] Tous les tests ; outils MCP en local et en ligne ; `npm run build:web`, chaque fichier < 25 Mio.
  - [x] Avec ton accord : fusion de `passage-1.0` dans `main` et push → le site passe en 1.0.
  - [ ] Après la fusion (demandé le 21/12) : contrôle Cloudflare « Workers Builds » en échec sur toute branche autre
        que `main` (« Missing entry-point » : la commande des branches non principales ne donne pas la config). Dans
        le tableau de bord, Worker `aide-build-poe2-claude` → Settings → Build : commande des branches non
        principales = `npx wrangler versions upload --config cloudflare/wrangler.jsonc`, ou désactiver ces
        constructions. Réglage du tableau de bord : à faire par toi, Claude n'y a pas accès.
- **Terminé quand** : le site en ligne est en 1.0.
- **Ce que tu vérifies** : le site en ligne, sur ordinateur et téléphone.
- **Recette faite le 22/12/2026** (jeu inchangé : build 27491293), dans un clone neuf de la branche, comme Cloudflare :
  - 161 tests (138 dans le clone, où les 23 qui demandent l'export du jeu sont sautés) ; site de 33 Mo, 253 fichiers,
    le plus gros `gems.json` = 4,4 Mo ; Worker 1,8 Mo (362 Ko compressé), les 19 fiches du skill dedans.
  - Claude en ligne : site (`wrangler pages dev`) et Worker (`wrangler dev`) reliés en local, un vrai navigateur et un
    vrai client MCP par `/mcp/<jeton>` : 36 outils sur 36 sans échec, message clair si l'onglet est fermé. En local
    (stdio) : 37 outils listés, 6 essayés (tous le sont dans `npm test`).
  - Passage 0.5 → 1.0 à la même adresse : vrai site 0.5 (`main`) puis site 1.0 dans le même navigateur, 16 builds et un
    brouillon : tous migrés, rapport affiché une seule fois, sur ordinateur et téléphone.
  - Tous les panneaux ouverts sans erreur (ordinateur FR et EN, affichage téléphone FR) ; icônes et liens PoB relayés.
  - **Corrigé** : `npm run setup` échouait (il appelait la chaîne 0.5 désactivée) et réécrivait `.mcp.json` avec un
    chemin absolu ; Échap ne fermait pas « Connecter Claude » ni « Importer / Exporter » ; README remis à jour (fin de
    l'avertissement « passage en cours », sources) ; messages d'erreur « données absentes ».
- ✅ **Mis en ligne le 22/12/2026** (accord donné, `main` = 0bc48a2, avance rapide) : les deux contrôles Cloudflare ont
  réussi. Rejoué sur https://aide-build-poe2.pages.dev : 36 outils MCP sur 36, tous les panneaux sans erreur, 16 builds
  0.5 sur 16 convertis (ordinateur et téléphone), données identiques à celles du dépôt.
- **Reste à faire par toi** : la commande des autres branches dans le tableau de bord Cloudflare (case ci-dessus).

---

## Acte 3 — Refonte

Deux chantiers menés ensemble : le **moteur** (statistiques et dégâts) et l'**interface**, dont tous les choix sont dans
[refonte-interface.md](refonte-interface.md) (décision D4). La nouvelle structure est posée d'abord (U1, U2) : les écrans
qui viennent ensuite (Personnage, Équipement, Dégâts) sont construits une seule fois, directement dedans.

**Pour toute session qui touche à l'écran** : lire [refonte-interface.md](refonte-interface.md), charger les skills
`frontend-design` et `ui-ux-pro-max`, regarder des captures (ordinateur et téléphone) avant de conclure. Pas de maquette à
faire valider : on construit, l'utilisateur essaie, et ses corrections passent **au début de la session suivante**.

### A. Atelier de build complet

Le moteur se construit par étapes (v0 à v3, voir [07-mecaniques.md](recherche/07-mecaniques.md#étapes)), chacune
vérifiée contre PoB sur des builds de référence.

### U1 — ✅ Nouvelle structure : pages, menu, bandeau (A6)
- **À lire** : [refonte-interface.md](refonte-interface.md) ; `web/src/App.jsx`, `TopBar.jsx`, `MobileNav.jsx`,
  `Window.jsx`, `styles.css`.
- **À faire**
  - [x] Variables de style communes (couleurs, tailles, espaces) ; contrastes corrigés.
  - [x] Pages à la place des panneaux ; une adresse par page (retour, avance, rechargement).
  - [x] Menu avec icônes et mots, repliable ; cinq onglets sur téléphone ; « Atelier » et « Bibliothèque » séparés (le
        wiki prendra la place de la Bibliothèque).
  - [x] Bandeau du personnage (classe, niveau, points restants, attributs, Valider / Annuler), sur toutes les pages.
  - [x] L'arbre se range en miniature et revient où on l'avait laissé ; il ne dessine plus quand il est caché.
  - [x] Outils de Claude (`naviguer_interface`, messages) reliés aux pages, sans couper l'utilisateur en pleine saisie.
  - [x] Les anciens panneaux Équipement et Personnage, tels quels mais en pleine page, en attendant S14 et S15.
- **Terminé quand** : tout ce qui marchait marche encore, plus aucun panneau ne recouvre l'arbre, `npm test` passe.
- **Ce que tu vérifies** : te promener dans le menu, utiliser « retour », ouvrir l'outil sur ton téléphone.

### U2 — ✅ Pages Mes builds, Gemmes, Notes, Aide (A6)
- **À faire**
  - [x] Mes builds : accueil, création en trois choix, importer, sauvegarder, « Ce qui a changé en 1.0 ».
  - [x] Gemmes : compétences, détail, soutiens possibles côte à côte (sur téléphone : l'un après l'autre).
  - [x] Notes en largeur de lecture ; Aide raccourcie, à jour avec les pages ; textes des pages vides.
  - [x] Essai de prise en main : créer un build, poser cinq passifs, ajouter une aptitude, sans ouvrir l'aide.
- **Terminé quand** : ces quatre pages suivent le document, sur ordinateur et téléphone.
- **Ce que tu vérifies** : créer un build de zéro et me dire où tu as hésité.
- **Mise en ligne possible** dès la fin de U2, avec ton accord : cette partie ne dépend pas du moteur.

### S12 — ✅ Moteur v0 : modificateurs (A1)
- **À lire** : [07-mecaniques.md](recherche/07-mecaniques.md) § 1 et « Décision D1 : recommandation ».
- **À faire**
  - [x] Table « stat → modificateurs » générée hors ligne avec PoB (`data/calc/`) ; base de modificateurs
        (BASE / INC / MORE / FLAG / OVERRIDE) dans `src/core/calc/`. **Chaque modificateur garde sa provenance**
        (passif, objet, gemme) : les pages Personnage et Dégâts en ont besoin pour « D'où ça vient ».
  - [x] Rapport de couverture (≥ 85 % des lignes de passifs, ≥ 90 % des affixes) ; tests unitaires.
  - [x] Banc de comparaison avec PoB (20 à 30 builds de référence).
- **Terminé quand** : chaque passif et affixe est traduit en modificateurs, avec un rapport de couverture.
- **À savoir pour la suite**
  - `npm run donnees -- calcul` (à part, ~30 s, Python 3 et Windows) refait `data/calc/`, le rapport
    [couverture-calcul.md](../couverture-calcul.md) et le banc `test/fixtures/calc/`. À relancer après une mise à jour du
    jeu ou de PoB : le test `calcul-donnees` le dit. Écarts avec PoB : `node scripts/calc/comparer.mjs`.
  - Couverture : passifs 91,9 %, affixes possibles 94,8 %, uniques 84,9 %, Augmentations 84,1 %.
  - `rassembler()` ne compte pas encore, et devra le dire : lignes non comprises (`nonCompris`), joyaux (absents du modèle
    de build), Charmes et Flacons, effets « liés » des Runes, effets donnés par une aptitude (S18).
  - Version web : `vite.config.mjs` ne copie que `data/*.json` ; ajouter `data/calc/` quand S14 s'en servira.

### S13 — ✅ Moteur v1 : défenses (A1)
- **À faire** : Attributs, Vie, Mana, Bouclier d'énergie, Esprit, Résistances avec pénalité de zone, Armure,
  Évasion, Déviation, Blocage, régénération et Recharges. Écart avec PoB < 1 % sur les builds de référence.
- **Terminé quand** : les défenses de tous les builds de référence correspondent à PoB.
- **À savoir pour la suite**
  - Emploi : `const env = rassembler(build, data, { lignes, base }, { ensemble, niveauZone, niveauEnnemi })`, puis
    `calculer(env)` **une seule fois** ; les stats sont dans `env.joueur.stats` (noms de PoB, en anglais, jamais
    affichés). Environ 2 ms par build : S14 peut tout recalculer au survol, sans calcul partiel.
  - « D'où ça vient » : `env.joueur.mods.detail(type, null, nom)` donne chaque valeur avec sa source (`Tree:id`,
    `Item:emplacement`, `Attribut:Str`, `Effet:…`, `Conversion:…`, `Base`).
  - `niveauZone` absent = fin de jeu (−60 % aux Résistances élémentaires). S14 doit dire quelle zone est supposée.
  - Les réductions de dégâts et l'Évasion dépendent d'un ennemi ordinaire de `niveauEnnemi` (`stats.EnemyHit`,
    `stats.EnemyAccuracy`) : à afficher avec le chiffre.
  - Banc : 1 967 stats comparées sur 27 builds, aucun écart de plus de 1 %. Deux builds ont des stats écartées, nommées
    dans `APTITUDES_CONFEREES` (`scripts/calc/comparer.mjs`) : Barrière vertueuse et Désespoir, des aptitudes données
    par une ascendance ou un unique. Un test rappelle de les retirer quand S18 les comptera.
  - Restent à compter, et à dire à l'écran : la liste de S12, plus l'Esprit réservé par les aptitudes (`env.reservations`
    est prêt) et la Précision propre à chaque arme (S18).

### S14 — ✅ Page Personnage en temps réel (A2, A6)
- **À faire** : page Personnage avec les rubriques et les mots de l'écran du jeu, « D'où ça vient » sur chaque valeur ;
  vrais chiffres dans le bandeau ; écarts en direct quand on pointe ou touche un passif ou un objet (« +12 Vie, −3 % de
  Résistance au Feu »).
- **Ce que tu vérifies** : poser un passif de Vie et voir le total changer dans le bandeau.
- **Fait le 22/12/2026** : `src/core/calc/fiche.mjs` (rubriques, écarts, provenance, effets non comptés), `web/src/calcul.js`
  (calcul gardé par build, zone choisie), `Valeurs.jsx` (bandeau), `Ecarts.jsx` (cartes des passifs et des objets), page
  Personnage refaite. Environ 4 ms par passif pointé. 11 tests.
  - Résistances : zone supposée = celle du niveau du personnage, modifiable sur la page et gardée dans le navigateur.
  - Un passif d'attribut montre l'effet des trois choix ; un passif lointain, l'effet de tout le chemin.
  - La page nomme ce qui n'est pas compté : joyaux, Flacons, Charmes, aptitudes, et chaque effet que le calcul ne lit pas.
  - `lignes.mjs` reconnaît maintenant les effets écrits sur deux lignes ; table régénérée, une exception de plus dans
    `comparer.mjs` (une Rune que PoB lit mal).
- **Reste pour la suite** : écarts au changement d'une gemme (S18) ; dégâts dans le bandeau (S19) ; joyaux dans l'éditeur (S15, S16).

### E1 — ✅ Échanges avec le jeu et Path of Building (A7)
- **But, demandé par l'utilisateur le 22/12** : « un bouton, on clique, ça nous met sur Path of Building, on se connecte,
  on retourne sur le site et tout est bon ». Le moins de clics possible, chaque clic restant montré.
- **À faire, du jeu vers l'outil** : fenêtre « Importer mon personnage »
  - [x] Bouton « Ouvrir Path of Building » : l'outil local lance le programme ; le site passe par un lien `pob2:` (à
        vérifier avec une vraie installation). S'il n'est pas installé : lien vers la page officielle de téléchargement.
  - [x] Les clics à faire dans PoB, en images, avec le nom exact des boutons : *Import/Export Build*, *Authorize with Path
        of Exile* (la première fois), le personnage, *Passive Tree and Jewels*, *Items and Skills*, puis enregistrer.
  - [x] Retour sans rien copier : la fenêtre attend, et ouvre le personnage dès que PoB l'a enregistré. Outil local : il
        surveille le dossier `Path of Building (PoE2)/Builds`. Site sur Chrome et Edge : dossier autorisé une fois
        (`showDirectoryPicker`), relu au retour sur l'onglet. Autres navigateurs : bouton « Coller » (*Generate* puis
        *Copy* dans PoB) ou fichier `.xml` glissé.
  - [x] « Mettre à jour mon personnage » : relit le même fichier dans le même build, en brouillon.
- **À faire, de l'outil vers le jeu** : bouton « Envoyer dans le jeu »
  - [x] Fichier `.build` (JSON) pour le Planificateur de Build du jeu : passifs (`stringId`) et leur Ensemble d'armes, gemmes
        (`itemId`) et soutiens, notes d'équipement. Modèle : `Modules/BuildExportPoE2.lua` de PoB ; format documenté sur
        pathofexile.com/developer/docs/game. Méta-gemmes pas acceptées par le jeu : le dire.
  - [x] Outil local : écrit dans `Documents/My Games/Path of Exile 2/BuildPlanner`, sans écraser un fichier qui ne vient
        pas de nous. Site : fichier à télécharger, avec le dossier où le mettre.
- **Connexion directe au compte** : écrite dans E2, en attente d'un identifiant à nous. L'éditeur n'accepte plus de nouvelles
  applications (page lue le 22/12/2026) et on n'emprunte pas l'identifiant de PoB. Jamais de cookie de session ni de mot de passe demandé à l'utilisateur.
- **Ce que tu vérifies** : importer ton vrai personnage, puis voir ton build dans le Planificateur du jeu.
- **Fait le 22/12/2026** : page `#/importer` (une page, pas une fenêtre) ; `src/core/echanges.mjs` (en-tête d'un build de PoB,
  réimport dans le même build, fichier `.build`), `src/server/echanges.mjs` (trouver et ouvrir PoB, lire son dossier, écrire dans
  celui du jeu ; routes refusées à tout autre site), `web/src/web/pob-dossier.js` (dossier autorisé, Chrome et Edge). Un
  personnage enregistré arrive en 2 à 3 s. 13 tests.
- **Pas encore vu en vrai** (PoB n'est pas installé sur l'ordinateur de travail) : la recherche du programme et le lien
  `pob2:` avec une vraie installation ; le fichier `.build` lu par le jeu. À corriger dès le premier essai de l'utilisateur.
- **Premier essai de l'utilisateur** (22/12/2026) : « Erreur HTTP 404 ». L'outil démarré par Claude avant E1 tournait encore, et
  `lancer` gardait ce vieux serveur avec l'interface neuve. Corrigé : `src/server/version.mjs` (empreinte donnée par `/api/state`),
  `scripts/lib/outil-en-cours.mjs` (`lancer` remplace un outil ancien), message clair à la place du 404. Path of Building
  n'était pas installé : le vrai essai reste à faire.
- **Reste possible** : prévenir, à l'ouverture d'un build relié, qu'une version plus récente existe dans PoB.

### E2 — ✅ Personnage lu directement dans la réponse de Path of Exile (A7)
- **But, demandé par l'utilisateur le 22/12** : reprendre la méthode de Path of Building (code libre, licence MIT) pour importer
  le personnage sans intermédiaire. La licence couvre le code, pas l'identifiant `pob` que Path of Exile a donné à cet outil : on
  ne s'en sert pas, même pour un essai (l'outil se ferait passer pour PoB).
- **Fait le 22/12/2026**
  - [x] `src/core/personnage-poe.mjs` : réponse de `GET /character/poe2/<nom>` → build (arbre, Ensembles d'armes, choix, objets
        avec leurs modificateurs exacts, joyaux, gemmes). Partagé avec la version en ligne, sans Node.
  - [x] Outil local : PoB garde la dernière réponse reçue à côté de son programme (`poe_api_response.json`). On la lit : le
        personnage arrive dès *Passive Tree and Jewels*, sans *Items and Skills* ni *Save*, et sans les arrondis de PoB.
  - [x] `src/server/compte-poe.mjs` : connexion au compte (OAuth, client public, PKCE), liste des personnages, import, mise à
        jour, déconnexion, limites de requêtes. **Rien ne s'affiche et rien n'est envoyé tant qu'`APPLICATION` est vide.**
  - [x] Un personnage se reconnaît à l'empreinte de son nom (`buildLie`), qu'il vienne du compte, de la réponse ou d'un build
        enregistré par PoB : il met à jour le même build.
  - [x] `data/tree.json` : `jewelSlots`, ordre des Châsses utilisé par Path of Exile (le même que celui de PoB).
  - [x] Lecture des objets collés améliorée au passage : valeurs négatives ou nulles, lignes dont le mot change avec la valeur,
        et « Implicits: N » de PoB qui compte aussi les Runes (des affixes passaient pour des implicites).
- **Vérifié** : les 42 builds de référence écrits comme Path of Exile les enverrait puis relus (avec et sans identifiants), mêmes
  valeurs calculées ; toutes les gemmes ; comparaison avec l'import de PoB ; connexion contre un faux serveur ; page essayée
  dans un navigateur (ordinateur et téléphone).
- **Pas encore vu en vrai** : une réponse du vrai Path of Exile, et l'endroit où une vraie installation de PoB écrit ce fichier.
  S'il n'est pas trouvé, l'import par *Save* (E1) reste en place.
- **Le jour où les demandes rouvrent** (https://www.pathofexile.com/developer/docs) : demander un « public client » avec le droit
  `account:characters` et l'adresse de retour `http://127.0.0.1:4747/api/compte/retour`, puis remplir `APPLICATION`.
- **Reste possible** : lire les identifiants exacts des modificateurs (`{range:…}`) dans un build enregistré par PoB.

### S15 — ✅ Page Équipement et éditeur d'objets, partie 1 (A3, A6)
- **À faire** : page Équipement (mannequin et objet choisi côte à côte, cases vides qui proposent quoi mettre) ; choisir
  base, niveau d'objet, rareté ; ajouter des affixes **seulement parmi ceux possibles** sur cette base (nombre max de
  préfixes et suffixes, paliers selon le niveau d'objet) ; qualité.
- **Ce que tu vérifies** : fabriquer une arme rare et voir les affixes proposés.
- **Fait le 22/12/2026** : page refaite (`web/src/panels/equipement/`, styles `equipement.css`), règles de l'éditeur dans
  `src/core/items-editeur.mjs` (sans interface, prêtes pour les outils MCP). 14 tests.
  - Trois colonnes : mannequin (cases carrées, ombre de l'objet attendu, alerte si un prérequis manque), objet, et à côté
    sa carte ou ce qu'on peut lui ajouter. Sur téléphone, l'un après l'autre.
  - Case vide : bases que le personnage peut porter, ce qu'il lui manque (Vie, Résistances), uniques à son niveau, recherche.
  - Affixes : un par famille, au meilleur Palier permis par le niveau de l'objet, avec ce que chacun rapporterait ;
    échelle des Paliers, un curseur par valeur. Les bases qui changent le nombre d'affixes ou la qualité sont suivies.
  - Chaque geste change le build en brouillon, sans bouton « Équiper ». Ctrl+V n'importe où sur la page ouvre l'objet copié.
- **Pour S16** : curseurs des valeurs d'un unique (seules sa version et sa qualité se règlent), runes en vraie liste avec
  leurs effets, modificateurs de corruption, joyaux.

### S16 — ✅ Éditeur d'objets, partie 2 (A3)
- **À faire** : implicites, runes et autres objets à enchâsser, corruption ; un objet collé depuis le jeu devient
  modifiable ; écarts de statistiques avant / après.
- **Ce que tu vérifies** : coller un objet du jeu, changer une rune, voir l'effet.
- **Fait le 22/12/2026** (sauf les joyaux, voir la suite). 9 tests.
  - **Châsses** : nombre, liste des Augmentations possibles avec leur effet sur cet objet et ce que le personnage y
    gagnerait (`ChoixRune.jsx`), la plus forte version que le personnage peut porter d'abord.
  - **Règles écrites sur l'objet** (`reglesChasses` dans `items-model.mjs`, seule source pour la carte, le calcul et la
    liste) : types acceptés, « comme s'il s'agissait d'un casque », effet des objets enchâssés augmenté. Path of Building
    reçoit l'effet de départ (`item.pob`), car il applique l'Augmentation lui-même.
  - **Texte copié** : il ne nomme pas les runes. Une seule combinaison possible : elles sont retrouvées ; sinon l'éditeur
    propose les combinaisons. Les versions d'un unique copié se retrouvent d'après ses lignes.
  - **Uniques** : un curseur par valeur qui varie ; plusieurs variantes à la fois (`variante` est alors une liste : Morior
    Invictus 3, Splendeur d'Atziri 2, Sang de mage 4). « N'a pas de prérequis d'Attributs » est suivi.
  - **Corruption** : case « Corrompu » puis un seul effet, parmi ceux possibles sur la base.
  - « Depuis l'objet de départ » : ce que les réglages ont changé, et un bouton pour y revenir.
  - Limite : les bijoux à Châsse (Amulette coronale…) en ont une seule d'après le wiki ; les fichiers du jeu ne le disent pas.

### S16 (suite) — ✅ Joyaux (A3)
- **À faire** : joyaux des châsses de l'arbre (Rubis, Émeraude, Saphir, joyaux à rayon, uniques) avec le même éditeur ;
  leur place dans le build, leur effet dans le calcul (rayon compris), l'import et l'export Path of Building
  (`<Sockets>`, aujourd'hui signalé et ignoré). Puis les Châsses de joyau de certains uniques (« J » dans `chasses`).
- **Ce que tu vérifies** : mettre un joyau dans l'arbre et voir la Vie ou les Résistances changer.
- **Fait le 22/12/2026.** 17 tests ajoutés (331 en tout). Banc de référence : 35 builds, dont 8 de joyaux, 2 437
  modificateurs et 2 554 stats identiques à Path of Building.
  - **Rangement** : dans `build.items`, sous les noms de PoB : `Jewel <idNœud>` et `<emplacement> Jewel Socket <n>`. Un
    joyau reste gardé, sans effet, si sa Châsse n'est plus attribuée (la raison est affichée).
  - **Règles** : `src/core/joyaux.mjs` (Châsses de l'arbre, Sénestres des Voix, Phylactère cristallin, objets comme Tabula
    Rasa ; joyaux acceptés, exemplaires permis, rayon et passifs touchés). `src/core/calc/joyaux.mjs` pour le calcul.
    `brancherJoyaux` est à appeler sur **chaque** `TreeGraph` : le navigateur construit le sien (App.jsx, lang.jsx).
  - **Interface** : liste « Joyaux » sous l'équipement, même éditeur que les objets ; dans l'arbre, le joyau et son rayon
    sont dessinés, un clic sur la Châsse propose de choisir un joyau ou de la retirer.
  - **Échanges** : import et export PoB dans les deux sens ; dans le fichier du Planificateur du jeu, le joyau est décrit sur
    le passif de sa Châsse. Joyau copié en jeu reconnu (essayé avec les textes officiels, pas avec une vraie copie).
  - **Limites** : les Joyaux intemporels (Tragédie héroïque, Haine éternelle) ne sont pas calculés, comme dans PoB, et c'est
    signalé. Deux joyaux « perdus dans le temps » sur le même passif s'ajoutent ici ; PoB ne compte que le premier. **À
    confirmer en jeu.**

### S17 — ✅ Ensembles d'armes (A4)
- **À faire** : Ensembles d'armes I / II (et III pour le Maître d'armes), leurs points de passif, statistiques
  par ensemble ; choix de l'ensemble dans le bandeau, valable sur toutes les pages.
- **Ce que tu vérifies** : passer d'un ensemble à l'autre et voir les stats changer.
- **Fait le 22/12/2026.** 27 tests ajoutés (358 en tout). Banc de référence : 42 builds, dont 7 qui tiennent un ensemble
  précis, 2 881 modificateurs et 3 067 stats identiques à Path of Building, aucun écart.
  - **Ensemble tenu** : un seul choix pour toutes les pages (`web/src/ensemble.js`, `ChoixEnsemble.jsx`), affiché dans le
    bandeau dès que le build se sert d'un autre ensemble que le n°1. En pointer un autre montre ce qu'il changerait. Tout
    nouvel appel à `calcul.stats` ou `calcul.env` doit recevoir l'ensemble tenu (`useEnsemble`, `ensembleDe(slot, tenu)`).
  - **Personnage** : ce que chaque autre ensemble ferait gagner et perdre. Un ensemble sans arme est signalé : le jeu refuse
    d'y passer.
  - **Équipement** : « Verrouiller à tous les Ensembles d'armes » (`build.armesPartagees`, opération `lockWeapon`) : une copie
    dans chaque ensemble, tenues à jour par `accorderArmes` après chaque opération. Une case vide propose de garder l'arme
    d'un autre ensemble.
  - **Gemmes** : « Utilisé avec l'Ensemble d'armes » (`skill.ensembles`, absent = tous) ; un ensemble dont l'arme ne convient
    pas dit pourquoi.
  - **Arbre** : attribuer des points à un ensemble le fait tenir ; « Arbre commun » ne change rien.
  - **Échanges** : Path of Building garde les ensembles des aptitudes et les armes verrouillées, dans les deux sens. Outils de
    Claude complétés (`ensembles`, `tous_les_ensembles`, `ensemble`).
  - **Corrigé en passant** : les Runes comptées étaient toujours celles de l'arme du n°1 ; le Toucher de Kalandra reflète
    maintenant l'autre Bague.
  - Le nom affiché est partout celui du jeu : « Ensemble d'armes n°2 » (et non « II », encore accepté en saisie).
- **Pour S18** : l'aptitude principale dira quel ensemble tenir (`ensemblesAptitude` donne ceux qui lui conviennent).

### S18 — ✅ Moteur v2 : dégâts au Toucher (A1)
- **À faire** : dégâts de l'aptitude principale : base de l'arme ou de l'aptitude, ajouts, conversion et gain,
  augmenté et davantage, Touches critiques, vitesse, Précision, résistances, pénétration, Exposition. Le résultat garde
  **chaque étape** du calcul, pas seulement le total. Écart avec PoB < 1 %.
- **Fait (24/12/2026)**
  - [x] **Catalogue des aptitudes** : `data/calc/aptitudes.json` (1,4 Mo), fait par `npm run donnees -- calcul`. Path of Building
    n'a pas encore 33 gemmes du jeu qu'on peut obtenir (3 taillables) : `env.gemmesInconnues`, nommées dans Personnage.
  - [x] **Moteur** : `aptitudes.mjs` (gemmes, soutiens, niveaux, aptitudes conférées par un passif, un objet ou l'arme),
    `aptitudes-effets.mjs` (bienfaits, Auras, Malédictions, réservations, Exposition), `aptitudes-propres.mjs` (18 règles
    propres), `couts.mjs`, `degats.mjs`. Usage : `rassembler` → `creerAptitudes` → `env.principale = apt` → `calculer(env)` →
    `calculerDegats(env, apt)` → `{ aptitude, impossible, stats, mains: [{ main, stats, etapes }], cadence, couts, nonComptes }`.
  - [x] **Banc** : 815 cas (566 aptitudes, chacune de leurs parties, cinq soutiens tirés au sort) comparés à Path of Building
    à moins de 1 % (`node scripts/calc/banc-degats.mjs [filtre]`). Les écarts voulus sont nommés avec leur cause dans
    `ECARTS_VOULUS`, et un test signale ceux qui ne servent plus. Les 42 builds de référence n'ont plus aucune exception.
  - [x] **À l'écran** : Personnage compte les bonus permanents des aptitudes persistantes et montre l'Esprit, la Vie et le Mana
    Non Réservés, avec ce qui les réserve ; la carte d'une gemme dit ce qu'elle y change (écarts promis en S14).
- **Pour S19**
  - `calculerFiche` ne compte que les effets permanents (`env.permanentsSeulement`) et n'a pas d'aptitude principale. La page
    Dégâts doit faire son propre `env` par aptitude : effets temporaires compris, comme Path of Building, et à dire.
  - À montrer comme hypothèses : `env.hypotheses` (Compagnon présent, 10 flammes ramassées), phases, ennemi, Charges.
  - `RAISONS[r.impossible]` et `NON_COMPTES[clé]` donnent les phrases ; les noms de `catalogue.effets` sont en anglais, ceux des
    gemmes (`apt.gemme.gem`) dans les deux langues. L'ensemble tenu : `ensemblesAptitude`.
  - Calculer un build avec 8 aptitudes prend environ 2 ms : comparer tous les soutiens possibles se fait à la volée.
- **Pour S20** : vitesse des aptitudes déclenchées, vitesse de pose des Totems et des Pièges, Attaques renforcées par un Cri de
  guerre, Créatures ; `calculerDegats` les annonce déjà dans `nonComptes`.

### S19 — ✅ Page Dégâts (A5, A6)
- **À lire** : [refonte-interface.md, La page Dégâts](refonte-interface.md#la-page-dégâts).
- **Fait (24/12/2026)**
  - [x] Dégâts de chaque aptitude du build, avec le mot « théorique » à côté du chiffre ; dégâts dans le bandeau.
  - [x] « D'où ça vient » : les étapes du calcul, puis les passifs, objets et gemmes de chaque étape.
  - [x] Hypothèses visibles et modifiables : ennemi, charges, conditions « si… » ; ce qui n'est pas compté est nommé.
  - [x] Comparer deux états ; « Ce qui aiderait le plus » (le moteur est relancé avec un petit bonus de chaque sorte).
  - [x] Page Gemmes : ce que chaque soutien possible apporte en dégâts. Aptitude pleine : on choisit le soutien à remplacer.
- **Comment c'est fait**
  - `src/core/calc/hypotheses.mjs` : ennemis, conditions et compteurs que le joueur peut régler, et leur réglage du même nom dans
    Path of Building (`pob`), comparés un à un (`test/fixtures/calc/reglages.json`, 295 cas). `optionsCalcul(reglages)` en fait les
    options de `rassembler`. Au départ : un Boss du niveau du personnage, aucune condition remplie.
  - `src/core/calc/fiche-degats.mjs` : `candidats` (aptitudes et parties qui infligent des dégâts), `ficheDegats` (chiffre, faits,
    étapes, sources), `hypotheses`, `essaisAide`, `comparerFiches`, `ecartDegats`. Une clé d'aptitude : `groupe|effet|partie`.
  - `suivreLectures` (mods.mjs) note les conditions que le calcul a lues : la page ne propose que celles qui changent le chiffre.
  - `web/src/degats.js` : l'aptitude suivie, les réglages et le repère de chaque build (gardés dans le navigateur) ;
    `useParTranches` enchaîne les essais par tranches de 12 ms. Un calcul prend 5 à 8 ms, tous les soutiens environ une demi-seconde.
  - Toute comparaison de deux états passe par `useComparer` (Ecarts.jsx) : les dégâts viennent en tête.
- **Ce que tu vérifies** : comparer deux soutiens sur une aptitude ; me dire si on comprend d'où vient le chiffre.
- **Pour S20** : les nouveaux dégâts s'ajoutent à `chiffre()` et aux étapes ; retirer alors les phrases de `NON_COMPTES`, la note de
  la page Gemmes (« Les altérations ne sont pas encore comptées ») et la ligne « Pas encore comptés » de la page Aide.

### S20 — ✅ Moteur v3 : Altérations et le reste (A1)
- **Fait (24/12/2026)**, en une seule session
  - [x] Altérations (Embrasement, Saignement, Poison, Électrocution, Gel…) et Étourdissement ; dégâts sur la durée des aptitudes.
  - [x] Ce que le personnage encaisse : points de vie effectifs et coup maximal par type de dégâts, dans la page Personnage
    (« Ce que vous encaissez », avec le détail).
  - [x] Créatures, Totems et Pièges, aptitudes déclenchées ; aptitudes conférées par les uniques.
  - [x] Page Dégâts, gains des soutiens et page Aide accordés ; ce qui reste non calculé est nommé (ex. les Spectres).
- **Comment c'est fait**
  - `src/core/calc/` : `alterations.mjs`, `ennemi.mjs`, `survie.mjs`, `creatures.mjs` (une aptitude de Créature à la fois),
    `declenchements.mjs` (source, énergie, délai) ; `calculerDegats` les appelle, `fiche-degats.mjs` les met en phrases.
  - Comparé à Path of Building sans écart non expliqué : 817 aptitudes, 300 réglages, 87 cas liés (Totems, déclenchements :
    `lies.json`), 78 Créatures (`creatures.json`), 2 679 valeurs de survie sur 47 builds. Les écarts voulus sont nommés avec leur
    cause dans `ECARTS_VOULUS` (`scripts/calc/banc-degats.mjs`).
  - Sans source de déclenchement trouvée, on fait comme Path of Building : l'aptitude est comptée comme lancée à la main.
- **Ce que tu vérifies** : une aptitude qui inflige une Altération, une Créature, et « Ce que vous encaissez ».

### S21 — ✅ Finitions de l'Atelier (A6)
- **Fait (24/12/2026)**
  - [x] Aptitude donnée par la **base** d'un objet (baguettes, bâtons, sceptres, pièges, trois amulettes où on la choisit) : sur la
    carte de l'objet, dans Gemmes sans rien ajouter soi-même (soutiens possibles, désactivable), dans Dégâts et Personnage,
    dans une copie du jeu, dans l'import du personnage et dans l'échange avec Path of Building.
  - [x] Cohérence entre les pages : espaces insécables et guillemets posés à la construction, phrases à la place des tirets,
    mêmes boutons partout, noms d'objets et de Catégories en anglais quand on choisit EN.
  - [x] Liste « C'est réussi quand » de [refonte-interface.md](refonte-interface.md) contrôlée : parcours d'un débutant (build,
    passifs, aptitude, arme) joué sur ordinateur et téléphone ; « retour » ; clavier ; 360, 390, 800, 1280 et 1600 px ; aucun
    texte sous 14 px, aucun contraste sous 4,5:1, zones de toucher de 44 px.
  - [x] Fluidité mesurée : changement de page en 11 à 26 ms sur ordinateur (77 ms à la première ouverture d'Équipement) ; sur un
    téléphone ralenti 4 fois, 25 à 80 ms, et 60 à 317 ms à la première visite.
- **Comment c'est fait**
  - `src/core/calc/octroyees.mjs` : les aptitudes données ne sont pas enregistrées dans le build. Un groupe provisoire les montre,
    et n'entre dans le build que si on lui ajoute un soutien ou si on la désactive.
  - `scripts/typographie.mjs`, branché dans `vite.config.mjs` : écrire « mot » avec des espaces normales dans le code suffit.
  - Cinq builds de référence `octrois-1` à `octrois-5` (52 en tout). Ils ont révélé trois erreurs du moteur, corrigées : le niveau
    de l'aptitude envoyé à Path of Building, le coût en Mana ajouté à tort à une aptitude gratuite, et Éruption arcanique et Sol
    consacré, sans effet une fois cochés.
- **Ce que tu vérifies** : une baguette, un bâton ou un sceptre, puis son aptitude dans Gemmes et dans Dégâts.

### S22 — Recette et mise en ligne de l'Atelier ✅ (24/12/2026)
- **À faire**
  - [x] Tests, comparaison PoB finale, recette dans un clone neuf.
  - [x] Avec ton accord : avance rapide de `main` sur `passage-1.0` et push des deux, puis rejouer les contrôles sur le site.
- **Recette faite le 24/12/2026** (jeu inchangé : build 27643583) :
  - **Comparaison finale avec Path of Building** sur des builds et des aptitudes tirés avec d'autres graines que celles du banc
    (six tirages, plus de 800 aptitudes chacun) : elle a trouvé des règles rares que le moteur ne connaissait pas, corrigées et
    testées (`test/calcul-regles.test.mjs`) : modificateurs Liés des Runes et des Idoles (Chamane, Idole du Renard), Talisman
    nécromantique, « Équilibre de la Mórrígan », Prérequis convertis, « Efficience intégrée », « Héritage du couard », dégâts de
    Chaos ajoutés par l'ennemi. Quatre builds `regles-1` à `regles-4` rejoignent le banc (56 en tout, 842 aptitudes).
  - Écart voulu de plus : Path of Building calcule le Boost ancestral de « Poing de guerre » sans l'appliquer aux Attaques.
  - 485 tests ; dans le clone, les 23 qui demandent l'export du jeu sont sautés. Site de 36 Mo, 249 fichiers, le plus gros 4,4 Mo.
  - **Builds de la version en ligne** : 56 builds enregistrés par la version S11 et les 16 builds 0.5, ouverts à la même adresse
    dans la nouvelle : rien de perdu, brouillon compris, toutes les pages sans erreur (ordinateur et téléphone, FR et EN). Les
    lignes « Base Type Id » que l'ancienne version gardait sur les objets importés disparaissent à l'ouverture.
  - Claude en ligne (Pages et Worker en local, vrai navigateur, vrai client MCP) : 36 outils sur 36, message clair page fermée.
  - Refaire ces contrôles : `test/outils-mcp.test.mjs` accepte n'importe quel client MCP à la place de `ouvrirOutils()`.
- ✅ **Mis en ligne le 24/12/2026** (accord donné, `main` = eca9b12, avance rapide, avec E3, E4 et S23) : les deux contrôles Cloudflare
  ont réussi.
  - **Avant l'envoi** : clone neuf (526 tests, dont 24 sautés sans l'export du jeu ; 36 Mo, 251 fichiers) ; 72 builds ouverts sur le site d'avant puis dans
    la nouvelle version à la même adresse : aucune différence, brouillon compris, 360 pages sans erreur.
  - **Sur le vrai site** : 35 pages sur 35 sur ordinateur et en format téléphone, sans erreur ; données identiques à celles du dépôt ; tous
    les outils de Claude par le vrai lien `/mcp/<jeton>`.
  - **À refaire en S28** : dans Playwright, ouvrir le site encore en ligne, y mettre des builds dans `localStorage`, garder
    `storageState()`, puis servir `web/dist-web` à la même adresse avec `context.route(…, r => r.fulfill({ path }))`. On essaie ainsi
    le passage d'une version à l'autre avant tout push.

### E3 — Corrections après essai (demandées le 24/12/2026, avant la mise en ligne)
- **À faire** (mots de l'utilisateur, résumés)
  - [x] **Bibliothèque** : quand on ouvre un élément, voir son image en grand, puis dessous ses effets.
  - [x] **Arbre** : un passif caché (affiché mais pas disponible) dit la marche à suivre pour l'atteindre, avec les passifs exacts
    à prendre.
  - [x] **Personnage** : plus de valeurs « par acte » ; tout se calcule pour le personnage tel qu'il est (niveau, passifs, ascendance).
  - [x] **Équipement** : ce que chaque objet apporte aux dégâts.
  - [x] **Gemmes** : choisir une gemme montre ses dégâts comme sur la page Dégâts ; chaque soutien dit aussi combien de dégâts il
    ajoute, pas seulement le pourcentage.
  - [x] **Équipement du jeu** : après l'import du personnage, son équipement ne se modifie plus ; un équipement « théorique » à côté
    se modifie librement.
  - [x] **Artisanat** : pour un objet théorique, les objets d'artisanat nécessaires (avec leur fiche) et l'ordre pour les utiliser.
- **Fait le 24/12/2026** (503 tests ; pages vues sur ordinateur et téléphone) :
  - **Arbre** : les 197 passifs entourés sur la capture de l'utilisateur sont les « Voies inexplorées » de l'Oracle (Druide),
    ouvertes par « La Voie invisible » ; 16 autres passifs cachés demandent une paire ou un trio de Talents. « Débloquer »
    donne les étapes et leur coût (`marcheASuivre`, `Deblocage.jsx`).
  - **Équipement** : `build.equipement` garde l'équipement du jeu et le théorique (`src/core/equipement.mjs`) ; celui du jeu
    ne se modifie plus, un objet choisi ailleurs va dans le théorique.
  - **Gemmes** : la fiche de la page Dégâts (`FicheDegats.jsx`) sert aux deux pages ; chaque soutien dit ce qu'il ajoute.
  - **Artisanat** : `data/artisanat.json` (230 objets, `scripts/data/artisanat.mjs`), recette dans `src/core/artisanat.mjs`,
    « Comment le fabriquer » dans l'éditeur, onglet Artisanat dans la Bibliothèque.
  - **À retenir** : le jeu ne donne pas les chances des affixes (poids 0 ou 1), donc jamais de pourcentage : on dit combien
    d'affixes différents peuvent tomber. Un orbe majeur ou parfait retire les Paliers trop bas, pas l'affixe (règle décrite par
    les joueurs, pas par les fichiers du jeu). Un seul Modificateur d'artisanat et un seul Profané par objet. Seuls les
    Présages actifs dans la ligue sont gardés (table `CurrencyExchange`).
  - Pas fait : partir de l'objet qu'on porte déjà ; Marques de sang ; bonus des Catalyseurs dans le calcul.

### E4 — Trois espaces, ordres des djinns, comment obtenir chaque objet (demandé le 24/12/2026)
- **À faire** (mots de l'utilisateur, résumés)
  - [x] **Trois espaces** séparés : « votre… » (arbre, équipement, gemmes, personnage, dégâts du build), un **bac à sable** indépendant
    avec les mêmes pages, où tout se choisit et se fabrique, et le **Wiki**. L'équipement théorique d'E3 y laisse sa place au bac à sable.
  - [x] **Ordres des djinns** (« Manœuvre de Ruzhan », « Tromperie de Kélari ») : leurs dégâts, et aucun soutien proposé, puisqu'ils
    prennent ceux de la gemme du djinn.
  - [x] **Comment l'obtenir** : pour chaque objet d'artisanat, gemme de soutien de Lignage, objet unique et base, la façon particulière
    de l'obtenir ; sinon, dire qu'il tombe au hasard.
- **Fait** :
  - **Espaces** : `ESPACES` et `PAGES` dans `web/src/adresse.js` (`#/build/…`, `#/bac-a-sable/…`, `#/wiki`) ; le build est verrouillé
    s'il vient du jeu, et `essayerEnBac` l'emporte dans le bac à sable. `build.equipement.theorique` n'est plus lu que pour y ouvrir
    un équipement commencé avec E3. Dans le bac à sable, les bases proposées ne tiennent pas compte des attributs.
  - **Ordres** : `cannotBeSupported` et `ordreDe` dans `data/gems.json` (table `SkillGems` : pas de châsse ; `GrantedEffects` : quelle
    Créature) ; `src/core/ordres.mjs`. L'attaque commandée est rangée avec l'ordre (`par` : la gemme du djinn).
  - **Attaques de Créature en plusieurs parties** : le calcul ne prenait que la première ; elles sont toutes proposées
    (`partiesSavoir`, sixième champ de la clé d'une aptitude). La Tornade de « Manœuvre de Ruzhan » compte ses Touches répétées
    (`TOUCHES_REPETEES`), que Path of Building compte pour une seule.
  - **Comment l'obtenir** : `data/obtention.json`, écrit par `npm run donnees -- objets` (ou `gemmes`). Le jeu donne l'Établi de
    reforgeage (`ThreeToOneRecipes`), les Vestiges de Vérisium (`Expedition2Recipes`), l'Enclume de Vérisium
    (`Expedition2VerisiumCrafts`) et les gemmes brutes. Le reste (Boss, ligues) est écrit à la main dans
    `scripts/data/obtention-sources.mjs`, et marqué « relevé par des joueurs » quand le jeu ne le dit pas. `src/core/obtention.mjs`
    en fait des phrases : wiki, éditeur d'objets, carte des gemmes de Lignage, outils de Claude (`commentObtenir`, type
    `artisanat` de `rechercher_objets`). Nouvel onglet « Augmentations » dans le wiki.
- **À transmettre** :
  - Un nom inconnu dans `obtention-sources.mjs` s'affiche pendant `npm run donnees -- objets` : à relire à chaque mise à jour du jeu.
  - Sans source connue : 8 Augmentations (« Emergent… » et « Carved… » en anglais), 20 gemmes de Lignage, 4 bases runeforgées
    (Grand apparat, Grand visage, Grandes manchettes, Grandes cuissardes) et l'endroit précis de la Clavicule altérée.
  - Les Uniques aux effets tirés au sort (`ABSENTS`) ne sont toujours pas dans l'outil ; leur source est déjà notée.

### E5 — Tout ce qu'on peut équiper et enchâsser (demandé le 24/12/2026, après la mise en ligne) ✅
- **À faire** (mots de l'utilisateur, résumés)
  - [x] **Écuyer** du Chevalier : pouvoir l'équiper, et calculer ses dégâts.
  - [x] **Gemmes Méta** (exemple donné : « Bannière ézomyte ») : enchâsser des gemmes d'aptitude, pas seulement des soutiens ; passer en
    revue **toutes** les aptitudes du jeu et ce qu'on peut y enchâsser.
  - [x] **Enquête** : chercher les autres manques du même genre, et les corriger.
- **Fait** :
  - **Écuyer** : `src/core/ecuyer.mjs` (six emplacements `Squire …`, les noms sont les nôtres), `src/core/calc/ecuyer.mjs`, bascule « Votre
    personnage / Votre Écuyer » dans Équipement (`EtatEcuyer.jsx`). Path of Building ne le connaît pas : rien à comparer.
  - **Enchâsser** : champ `enchasse` dans `data/gems.json`, `enchassables` et `relationsGemme` (`gems-logic.mjs`), choix « Aptitudes /
    Soutiens » dans Gemmes, liste dans la fiche du wiki (`Compatibles.jsx`). 322 428 paires aptitude-soutien et 18 249 paires Méta
    comparées à Path of Building ; les écarts restants viennent de 7 aptitudes sans châsse dans le jeu. « Bannière ézomyte » porte 6
    Malédictions ; les quatre autres bannières ne portent aucune aptitude, d'après les fichiers du jeu.
  - **Manques trouvés et comblés** : Runes tatouées (`tatouages.mjs`) et Poings de pierre (`poings.mjs`) de l'Artiste martial ; monstre
    choisi pour les Spectres et les Bêtes domptées (`monstres.mjs`, `data/monstres.json`, opération `chooseMonster`) ; instillation des
    amulettes (`instillation.mjs`, `Instillation.jsx`, 963 recettes dans `data/artisanat.json`) ; combinaisons d'armes permises par un passif ou un
    Unique, Flacons de Portaille, trois exemplaires d'un même soutien de Lignage avec Solus Ipse (`combinaisons.mjs`, repris par
    `unlockedSlots`).
  - **Vieux défaut corrigé** : une ligne d'objet encore en fourchette (« (2-4) … ») se perdait en passant par Path of Building.
- **À transmettre** :
  - L'arme de l'Écuyer compte pour tous ses dégâts ; il est supposé utiliser toutes ses aptitudes en 8 secondes (réglable).
  - Non comptés : « Rempart renforcé », « Cri fervent », les modificateurs propres à une Bête rare, 5 monstres sans vitesse d'attaque.
  - Avec « Voie du Poing-de-pierre », les modificateurs de Gants uniques sont gardés tels quels.
  - `npm run donnees -- calcul` peut échouer une fois au chargement de Path of Building (`loadBuildFromXML`) : relancer suffit.

### B. Wiki

### S23 — Deux espaces : Atelier et Wiki (B1) ✅ (24/12/2026)
- **À faire** : l'espace Wiki, avec sa navigation et son accueil (une grande recherche et les rubriques), dans le même style
  de base ; données chargées seulement quand on l'ouvre, rubrique par rubrique ; une adresse par fiche.
- **Fait** :
  - **Adresses** : `#/wiki`, `#/wiki/<rubrique>`, `#/wiki/<rubrique>/<id>` (`RUBRIQUES`, `courtId` dans `web/src/adresse.js`). Le `mot` d'une
    rubrique est son identifiant partout, le même que le genre de `src/core/obtention.mjs`. L'endroit du wiki vit dans `App.jsx`
    (`wiki`, `allerWiki(rubrique, id)`) : tout lien vers une fiche passe par là.
  - **Pages** : `web/src/panels/wiki/` (`WikiPanel` : l'endroit et le chemin du retour ; `Accueil`, `Rubrique`, `Entree`, `Fiche`) ;
    `web/src/wiki.js` prépare chaque rubrique quand on l'ouvre et la garde.
  - **Recherche** : `src/core/wiki-recherche.mjs`, sans accents ni majuscules, dans les deux langues, le nom avant l'effet.
- **À transmettre à S24** : pas encore de tolérance aux fautes ni de synonymes ; « ire » trouve aussi « … moire » (morceaux de mots) ; les
  effets détaillés des gemmes (`tooltip.sets`) ne sont pas cherchés, seulement leur description et leurs étiquettes.
- **Piège** : dans Chrome, `scrollTo` et `scrollIntoView` rendent une promesse. Un `useEffect(() => x.scrollTo(…))` sans accolades fait
  planter la page quand on la quitte.

### E6 — Infobulle, recettes de Délire, Uniques à améliorer (demandé le 25/12/2026) ✅
- **À faire** (mots de l'utilisateur, résumés)
  - [x] **Infobulle au survol** : elle « bloque le mouvement » de la souris ; trouver une façon de ne plus être gêné.
  - [x] **Recettes de Délire** : un index de toutes les recettes et de tout ce qu'on peut en faire, dans le wiki.
  - [x] **Uniques à améliorer** : la liste des armures, armes et amulettes qui évoluent, avec la Carte, les étapes, et si l'objet doit être
    équipé ou seulement dans l'inventaire.
- **Fait** :
  - **Infobulle** : `web/src/carte-place.js` (elle se pose derrière la souris, d'après son sens), `HoverCard.jsx` (la souris passe au travers ;
    clic droit = épingler, sans qu'elle bouge ; clic dehors ou Échap = fermer). Même règle pour les définitions des mots soulignés (`Terms.jsx`).
  - **`#/wiki/delire`** : `web/src/wiki-recettes.js`, `web/src/panels/wiki/Delire.jsx`, `src/core/instillation.mjs` (`emotionsDe`, `recetteVa`).
    963 Talents éminents par thème, dont 18 absents de l'arbre (identifiants `DeliriumAnoint_…`) ; 26 émotions sur les joyaux.
  - **`#/wiki/ameliorations`** : `src/core/ameliorations.mjs`, `web/src/panels/wiki/Ameliorer.jsx`, `data/ameliorations.json`. 289 Uniques à
    l'Enclume de Vérisium, dont 11 kalguuriens (une version au hasard), et 11 autres façons (`scripts/data/ameliorations-sources.mjs`).
  - Les outils de Claude donnent `commentAmeliorer` dans `rechercher_objets`.
- **À transmettre** :
  - Trois échanges existent dans le jeu sans que personne ait trouvé où (Lame de la Confluence, Œil de Chayula, Elysium), un n'est pas
    activé (Rougebec, Languebleue, Défenseverte, Sang de mage) : à compléter dans `ameliorations-sources.mjs` quand on saura.
  - Les étapes des échanges viennent de joueurs, pas du jeu ; à vérifier si l'utilisateur les essaie.
  - 11 Uniques ont une recette à l'Enclume mais pas de fiche (Path of Building ne les a pas encore).
  - Les 55 combinaisons d'émotions sans résultat dans les fichiers du jeu ne sont pas montrées.

### S24 — Recherche (B2) ✅
- **À faire** : recherche FR / EN tolérante (accents, fautes, synonymes : « shock » → Électrocution), filtres (type,
  emplacement, niveau, attributs, classe, acte, étiquettes), résultats groupés.
- **Fait** :
  - **`src/core/wiki-recherche.mjs`** : `faireLexique` (glossaire du jeu + `wiki-synonymes.mjs`), `lire(q, lexique)` (groupes de formes et notes à
    montrer), `noter`, `chercher`, `rangerSections` (« Dans le nom » d'abord, puis le rangement habituel), `extrait` (la ligne qui répond).
    Une faute n'est corrigée que si aucun mot du wiki ne contient ce qui est tapé. Un mot de trois lettres ou moins se cherche en début de mot.
  - **`src/core/wiki-filtres.mjs`** : `FILTRES` par rubrique, `facettes` (choix et nombres), `filtrerSections`. Les actes viennent des niveaux de
    zone (table `WorldAreas` : 1-15, 16-32, 33-45, 46-53, 54-60, 61-64, puis Cartes 65 et plus).
  - Interface : `Filtres.jsx`, `Compris.jsx`, `Rubrique.jsx`, `Accueil.jsx`, `Entree.jsx` ; sur téléphone, les filtres sont derrière un bouton.
    Quand le personnage choisi cache des réponses, un bouton propose toutes les classes.
  - Au passage : une définition ouverte au survol se ferme quand son mot quitte la page (`Terms.jsx`) ; les thèmes marchent aussi en anglais.
- **À transmettre** :
  - Le filtre « Acte » compare le niveau requis aux niveaux de zone : il ne dit pas où l'objet se trouve. S27 (objets par acte) peut
    partir de `ACTES`, et y ajouter les vraies zones.
  - Les outils de Claude (`rechercher_gemmes`, `rechercher_objets`…) gardent leur ancienne recherche (`matchScore`), sans fautes ni synonymes.
  - Les filtres ne sont pas dans l'adresse : ils se perdent en changeant de rubrique.
  - Pendant une passe complète, `test/objets-jeu.test.mjs` a échoué une fois sans message, puis plus jamais (seul, par moitiés, puis en entier).

### S25 — Fiches, partie 1 : objets (B3) ✅
- **À faire** : bases, uniques, affixes avec le tableau des paliers, runes et objets à enchâsser, liens entre fiches.
- **Fait** :
  - **Rubrique `#/wiki/affixes`** : 1 317 familles d'affixes, chacune avec ses Paliers par type d'objet. `src/core/wiki-affixes.mjs`
    (`idFamille`, `famillesAffixesWiki`, `affixesDeBase`, `garantiesDeFamille`, `osDeFamille`), `web/src/wiki-affixes.js`,
    `web/src/panels/wiki/Affixes.jsx`. Origines : au hasard, artisanat seulement, corruption, Profanés, Marques de sang, joyaux, Flacons, pièces.
  - **Fiche d'une base** : affixes possibles (préfixes et suffixes, d'après le niveau de l'objet), Uniques sur cette base, version
    runeforgée, ce qu'on peut y enchâsser. **Fiche d'un Unique** : sa base. **Augmentation** : où elle va. **Essence, os…** : l'affixe donné.
    `src/core/wiki-fiches.mjs`, `web/src/panels/wiki/LiensObjet.jsx`.
  - Recherche : « préfixe de vie » et « résistance casque » mènent à la bonne fiche (`rang`, bonus par mot dans le nom).
  - Données : l'effet de l'Essence du Délire (« Attribue un Talent éminent aléatoire ») n'avait pas de texte ; il est lu dans `EssenceMods`.
    Path of Building croit le comprendre : `AU_HASARD` (`scripts/calc/lignes.mjs`) le déclare non compté.
- **À transmettre** :
  - `chercherDans(rubrique, q, choix)` (`WikiPanel.jsx`) ouvre une liste déjà filtrée : utile à S26 et S28.
  - **Tests** : `node --test --test-concurrency=6` passe en 20 s. En lançant beaucoup plus de fichiers à la fois, un fichier qui charge tout
    l'export du jeu a échoué deux fois sans message (`objets-jeu` en S24, `glossaire` en S25), jamais seul. Cause non prouvée.
  - `npm run donnees -- calcul` en entier (3 min 20) a perdu 2 des 842 cas de `test/fixtures/calc/degats.json`, que Path of Building donne
    pourtant bien quand on les lui demande seuls, avec les mêmes chiffres. Les anciens cas sont gardés. Si on le relance, comparer le nombre de cas.

### E7 — Carte d'un talent comme en jeu (demandé le 25/12/2026, capture à l'appui) ✅
- **À faire** : dans l'arbre, que la carte au survol ressemble à celle du jeu.
- **Fait** :
  - Elle se pose au-dessus du talent, centrée (sinon en dessous, sinon à côté), ne suit plus la souris et ne sort pas de l'arbre :
    `placerAutour` (`web/src/carte-place.js`), option `ancre` de `useHoverCard`.
  - Grand cadre pour le nom, fond noir transparent sans bordure, effets à gauche, état en gris tout en bas (« Talent non attribué »,
    `PassiveNodeUnallocated` du jeu) avec le nombre de points. Classe `.tt-talent` (`cartes.css`), partagée avec le wiki et la fiche du téléphone.
  - Au survol, elle ne dit que l'essentiel et ce qu'un clic changerait. Le type et le nom anglais viennent quand on l'épingle.
- **À transmettre** : les cartes des gemmes et des objets n'ont pas changé ; l'utilisateur n'a parlé que de l'arbre.

### E8 — Une version faite pour le téléphone (demandé le 25/12/2026) ✅
- **À faire** : « le site spécialisé pour le téléphone quand on l'ouvre pour le téléphone », pour le wiki, le bac à sable et le build.
  La version ordinateur ne change pas.
- **Fait** :
  - Barre du bas à quatre endroits : Mon build, Bac à sable, Wiki, Menu. En haut d'un build, son nom et ses six pages. Toucher le nom
    ouvre une feuille : classe, niveau, valeurs, autres builds. À l'horizontale, la barre passe à gauche.
  - Un écran à la fois, en pleine largeur : liste des objets portés puis l'objet ; aptitudes puis soutiens ; rubrique puis fiche. En haut,
    une flèche dit où l'on revient. Le bouton « retour » du téléphone ferme ce qui est ouvert avant de changer de page.
  - Wiki : filtres et sommaire dans une feuille, liste retrouvée au même endroit après une fiche.
  - Contrôlé en 390, 360 et 844 × 390 : aucun débordement, cibles au doigt. Ordinateur comparé avant / après en 1440 et 1000 px : 14 pages
    sur 15 identiques au pixel près ; la quinzième est l'Aide, qui a une section de plus.
- **À transmettre** :
  - Tout est dans `web/src/tel/` et `web/src/styles/telephone.css` (chargé en dernier). La limite est `useIsMobile` (`web/src/mobile.js`).
  - Ce qui s'ouvre par-dessus une page appelle `useRetour(ouvert, fermer)` ; un écran ouvert depuis un autre met `TeteSous`
    (`tel/retour.jsx`). L'historique est géré par `tel/pile.js` (testé). Ne pas pousser d'adresse autrement que par `pile.aller`.
  - Une classe CSS de la version téléphone ne doit pas porter un nom déjà pris (`.menu` a fait sortir un bouton de la barre).
  - La logique d'une rubrique du wiki (`panels/wiki/rubrique-etat.js`) sert aux deux versions.

### E9 — Un compte : pseudo et mot de passe (demandé le 25/12/2026) ✅
- **À faire** : se connecter avec un pseudo et un mot de passe seulement, pas d'adresse mail, pour retrouver ses builds enregistrés.
- **Fait** :
  - Page « Votre compte » (menu de gauche, Menu du téléphone, Mes builds, création du premier build). Créer, se connecter, changer de mot
    de passe, se déconnecter (en laissant ou non ses builds sur l'appareil), supprimer le compte.
  - Les builds enregistrés vont et viennent tout seuls entre les appareils ; les modifications non validées et le bac à sable restent sur
    place. Rien n'est écrasé : changé des deux côtés, un build est gardé en double ; supprimé d'un côté et changé de l'autre, il reste.
  - Marche aussi dans l'outil local, avec le même compte que le site.
  - Serveur : `cloudflare/comptes.mjs`, un espace (Durable Object `Compte`) par pseudo dans le Worker existant ; appareil :
    `src/core/mon-compte.mjs` ; règles communes : `src/core/comptes-regles.mjs`. 15 tests, sur une vraie base SQLite, et essai avec deux
    navigateurs, le site et le Worker tournant ici (`wrangler pages dev` et `wrangler dev`).
- **Sécurité** : le mot de passe ne quitte pas l'appareil ; une clé en est tirée (PBKDF2, 600 000 tours) et le serveur n'en garde qu'une
  empreinte salée. Connexion dans un témoin illisible par les scripts, attente croissante après cinq erreurs, demandes d'un autre site
  refusées. Claude n'a accès à aucune route du compte.
- **À transmettre** :
  - **À la mise en ligne** : rien à créer dans le tableau de bord. La migration `v2` du Worker crée l'espace des comptes au déploiement. Essayer
    ensuite sur le vrai site : créer un compte d'essai, s'y connecter d'un second navigateur, le supprimer.
  - Un mot de passe oublié ne se retrouve pas ; l'écran le dit avant la création.
  - `/api/compte` est la connexion Path of Exile (en attente) ; le compte du site est `/api/mon-compte` ici et `/comptes` sur le site.
  - Un build est « changé » quand sa date (`updatedAt`) change : ce qui passe par `store.noter` seul (rapport de migration lu) ne voyage pas.
  - Pas de limite sur le nombre de comptes créés : la formule gratuite de Cloudflare a la sienne (100 000 demandes par jour).

### S26 — Fiches, partie 2 : le reste (B3) ✅
- **À faire** : gemmes, passifs, ascendances, mécaniques, zones et actes, monnaies. L'ancienne Bibliothèque est retirée
  quand le wiki couvre tout ce qu'elle faisait.
- **Fait** :
  - **Zones et Cartes** (`#/wiki/zones`, 325 articles) : actes, zones avec niveau, Boss et zones voisines, récompenses permanentes (« À ne
    pas rater »), Cartes, Citadelles, grands Boss, zones de la ligue. **Mécaniques** (22) : règle du jeu, objets, lieux, Uniques et gemmes.
    **Classes et ascendances** (37). **Monnaies et artisanat** : 114 monnaies, clés et objets de fin de jeu en plus de l'artisanat.
  - **Gemme** : niveau réglable (effets, coût, prérequis), réglé au départ sur le plus haut que le personnage ouvert peut porter.
  - Données : `scripts/data/monde.mjs` + `monde-sources.mjs` → `data/monde.json` ; `gems.mjs` → `data/gem-valeurs.json`.
    Logique : `src/core/monde.mjs`, `src/core/gem-niveaux.mjs`. Pages : `web/src/wiki-monde.js`, `web/src/panels/wiki/Monde.jsx`, `GemmeNiveaux.jsx`.
  - Vocabulaire vérifié dans les fichiers du jeu et corrigé partout : **Talent éminent**, **Talent charnière**, **Talent mineur**. « Clé de
    voûte » n'existe pas dans le jeu français ; la recherche comprend toujours les anciens mots.
  - Un échange secret mène à la fiche de sa Carte, et l'inverse (`zoneDeCarte`).
  - « Voir dans l'arbre » n'est proposé que si l'arbre du build a une place pour le Talent (`graph.aSaPlace`) ; `montrer(ids, { ensemble: true })`
    centre la vue sur tout ce qui est montré.
- **À transmettre** :
  - Pour S27 : `niveauDeZone`, `recompenses`, `gagne` (`src/core/monde.mjs`) donnent le niveau d'une zone, ce qu'elle apporte et ce qu'on y
    trouve ; `data/obtention.json` a les voies d'obtention de chaque objet.
  - Les zones d'une mécanique et ses Uniques viennent en partie de relevés de joueurs : c'est écrit sur la fiche.
  - Les fiches ne donnent ni la liste des monstres d'une zone, ni les chances de trouver un objet.
  - Le nom de fichier `cles-de-voute.md` et le sujet MCP `cles-de-voute` sont gardés, pour ne rien casser chez Claude.

### S27 — « Mon personnage » et objets par acte (B4, B5) ✅
- **À faire** : choisir classe, ascendance, niveau, arme → tout ce qui le concerne ; objets disponibles par acte et
  par niveau.
- **Fait** :
  - Page `#/wiki/mon-personnage` (en tête du wiki et de son menu, ordinateur et téléphone). Elle suit le build ouvert tant qu'on ne change
    rien ; les choix sont gardés dans le navigateur, et le build n'est jamais modifié.
  - Contenu : l'acte (niveaux, baisse des Résistances, Épreuve d'Ascendance, « À ne pas rater »), les gemmes qui arrivent, les bases à
    porter et la prochaine à guetter, les Uniques de l'acte, les Talents, puis tout ce qui arrive dans l'acte pour toutes les classes.
  - Chaque base, Unique et gemme dit à partir de quelle zone il tombe (`tombe` dans `src/core/obtention.mjs`), dans les outils de Claude aussi.
  - Logique : `src/core/mon-personnage.mjs` ; page : `web/src/panels/wiki/MonPersonnage.jsx`.
- **Corrigé au passage** :
  - Les Gemmes de soutien de Palier 2 à 5 étaient annoncées trop tôt : leur gemme brute tombe à partir des zones 16, 33, 45 et 55.
  - La Liche abyssale n'avait aucun Talent dans le wiki (elle reprend l'arbre de la Liche) : `graph.talentsAscendance`. Un Talent qui change
    selon la classe montre toutes ses versions sur sa fiche, et la recherche les trouve (`graph.versionsDe`).
- **À transmettre** :
  - L'arbre n'a aucun Talent éminent qui nomme les Bâtons, les Baguettes ou les Sceptres : la page n'en montre pas pour ces armes.
  - Les Uniques sont rangés par niveau requis ; le jeu ne donne pas leurs chances de tomber.

### S28 — Ponts entre Wiki et Atelier, mise en ligne (B6) ✅
- **À faire** : « équiper », « ajouter au build », « voir dans l'arbre » ; recette et mise en ligne avec ton accord.
- **Fait** :
  - « Sur votre build » sur les fiches des Uniques, des bases, des Augmentations, des gemmes, des Talents à instiller et des ascendances : où
    ça va, ce que ça remplace, un bouton qui le fait puis ouvre l'objet ou l'aptitude. Logique : `src/core/ponts.mjs` (chaque pont donne
    l'opération d'`ops.mjs` à lancer) ; affichage : `web/src/panels/wiki/Ponts.jsx`.
  - Équipement venu du jeu : « Essayer » en ouvre une copie dans le bac à sable. Bac à sable ouvert : tout s'y fait directement.
  - Une ascendance ou une classe qui n'est pas celle du build : « Créer » ouvre « Nouveau build » déjà rempli (`nouveauBuild` dans `App.jsx`), comme
    « Créer un build avec ce personnage » sur « Mon personnage ».
  - Dans l'autre sens, « Sa fiche dans le wiki » : objet porté, aptitude, carte épinglée d'un Talent (sa fiche au doigt sur téléphone) ; la page
    Personnage mène à « Mon personnage ». Sur ordinateur aussi, un bouton ramène à la page d'où l'on vient.
- **À transmettre** :
  - Une gemme donnée par un objet ou un Talent ne s'ajoute pas à la main : la fiche dit ce qu'il faut équiper ou prendre.
  - `test/ponts.test.mjs` lance pour de vrai l'opération de chaque Unique, Augmentation et soutien, et vérifie qu'elle fait ce qui est annoncé.
- ✅ **Mis en ligne le 25/12/2026** (accord donné, `main` = 215ffb1, avance rapide, avec E6 à E9 et S24 à S27).
  - **Avant l'envoi** : clone neuf (646 tests, dont 26 sautés sans l'export du jeu ; 38 Mo, 255 fichiers) ; 20 builds de toutes les classes ouverts sur le
    site d'avant puis dans la nouvelle version à la même adresse : mêmes valeurs, mêmes enregistrements ; Worker essayé avec `wrangler deploy --dry-run`.
  - **Sur le vrai site** : 38 pages sur 38 sur ordinateur et en taille téléphone, sans erreur ; les ponts vers le build ; un compte d'essai sur deux
    navigateurs (création, synchronisation, mot de passe changé), puis supprimé ; les 36 outils de Claude par un lien personnel.
  - **Piège** : pousser aussi `passage-1.0` lance une seconde construction du Worker, qui échoue toujours (réglage noté en S11). Seule celle de `main`
    compte : `gh api "repos/…/commits/main/check-runs?filter=all"` montre les deux.

### S29 — ChatGPT et Gemini aussi ✅ (26/12/2026)
- **Demande** : que le serveur MCP serve à d'autres IA que Claude, et dire si elles peuvent utiliser le skill.
- **Fait** :
  - Même lien personnel pour toutes. Fenêtre « Connecter votre IA » (`web/src/components/ConnecterIA.jsx`) : les étapes de Claude, ChatGPT ou Gemini, et
    l'endroit où ranger le skill. L'aide de l'outil installé donne aussi les réglages de l'application ChatGPT, de Codex et d'Antigravity.
  - Chaque outil dit s'il lit, écrit ou efface (`src/mcp/annotations.mjs`) : sans cela, ChatGPT demande un accord même pour une recherche.
  - Pas de page de connexion : `/.well-known/…` et `/mcp/<jeton>/.well-known/…` répondent 404 (avant, l'accueil du site).
  - L'essentiel des consignes tient dans les 512 premiers caractères (ChatGPT n'en garde pas plus de façon sûre). `guide_expert` se lit aussi par parties.
  - Les messages dans l'interface sont signés du nom de l'IA (`src/core/ia.mjs`), « Votre IA » si on ne la reconnaît pas.
- **Décision** : le skill reste dans `.claude/skills/`, seule source. Les autres IA le reçoivent par `guide_expert`, sans rien installer ; le même .zip va dans
  `~/.agents/skills`, lu par l'application ChatGPT, Codex et Antigravity.
- **Limites, qui viennent d'OpenAI et de Google (pages officielles lues le 25/12/2026)** : sur chatgpt.com, l'ajout n'est annoncé que pour Business, Enterprise
  et Edu, et jamais depuis un téléphone ; l'application Gemini ne le permet qu'aux États-Unis, en anglais, à partir de 18 ans. En France : Antigravity.
- **Essayé** : Codex 0.180, Gemini CLI 0.74 et Antigravity CLI 1.6, dans des dossiers à part (branchement, liste des outils ; création d'un build et message
  avec Codex). Pas essayé : une vraie conversation, qui demande un compte ChatGPT ou Google.
- Les noms internes `SessionClaude` (Cloudflare y attache les relais), `aide-build-poe2-claude` (Worker, liens déjà donnés) et `source: 'claude'` sont gardés.

### S30 — Un build qui évolue, de l'Acte 1 à la fin de jeu ✅ (26/12/2026)
- **Demande** : ne plus faire un build par acte ; deux types de builds, « évolutif » et « unique », pour que les builds existants ne risquent rien.
- **Fait** :
  - Le type se choisit à la création. Un build évolutif a 8 étapes (6 actes, Premières Cartes, Fin de jeu), 16 au plus, chacune avec son niveau, son arbre,
    ses gemmes et son équipement. Passer d'un type à l'autre fait toujours une copie.
  - Barre des étapes sous le nom du build (ordinateur) ou en haut de l'écran (téléphone) ; page « Vos étapes » (touche E) : ce qui change d'une étape à
    l'autre, récompenses de quête d'ici là, conseils.
  - « Préparer les étapes d'avant » : d'une étape avancée, l'outil déduit ce qu'on peut avoir à chaque niveau, sans jamais prendre un passif à rendre plus tard.
  - Outil d'IA `etapes_build` ; le skill ne fait plus qu'un seul build évolutif pour toute la progression.
  - Path of Building : une configuration par étape, à l'aller et au retour. Planificateur de Build du jeu : un seul fichier, chaque chose avec ses niveaux.
- **Modèle** (`src/core/etapes.mjs`, `etapes-preparer.mjs`) : les champs du haut du build sont ceux de l'étape ouverte, le reste de l'outil ne sait rien des
  étapes. Une étape sans `contenu` suit celle d'avant. Ouvrir une étape n'est pas une modification.
- **Pas vérifié** : `level_interval` (les niveaux dans le fichier envoyé au jeu) est dans la documentation officielle, mais n'a pas été essayé dans le jeu.
  En cas de souci : envoyer une seule étape à la fois.

### S31 — Les prix du marché, par ligue ✅ (26/12/2026)
- **Demande** : relier les armes et les équipements au marché officiel pour avoir une idée des prix, ligue par ligue (en cours, Standard, Hardcore, anciennes).
- **Fait** :
  - Uniques : prix estimé dans la page Équipement, l'éditeur d'objet, les listes d'Uniques et les fiches du wiki, avec le total de l'équipement.
  - Objets Rares et Magiques : pas de prix fiable, donc un lien « marché officiel » qui ouvre la recherche déjà remplie (base, affixes, valeurs proches).
  - Choix de la ligue, gardé d'une visite à l'autre : 16 ligues, en cours, permanentes et terminées. Outil d'IA `prix_marche`.
- **D'où viennent les prix** : estimations de poe.ninja, gardées 1 heure. GGG interdit les appels programmés à la recherche du marché officiel
  (`/api/trade2`) : l'outil ne fait qu'ouvrir la page dans le navigateur du joueur. Ne pas changer cela.
- **Modèle** : `src/core/marche.mjs` (calculs), `marche-routes.mjs` (routes), `src/server/marche.mjs` (en local) et `functions/marche.js` + Worker (en ligne) ;
  `data/marche.json` relie nos affixes aux identifiants du marché (`npm run donnees -- marche`).
- **Limites** : 489 Uniques sur 499 ont un prix dans la ligue en cours ; Standard, Hardcore et trois anciennes ligues n'en ont aucun.
  Le lien vers le marché officiel n'existe que pour les ligues en cours, Standard et Hardcore : il ne propose plus les ligues terminées.
- **Corrigé au passage** : en ligne, l'IA n'aurait pas reçu les récompenses de quête des étapes d'un build évolutif (manque de S30).
- **En ligne le 26/12/2026** avec S30 (`main` = 5e5d9cc), contrôlé sur le vrai site : pages, prix, étapes, comptes, 38 outils d'IA. poe.ninja répond bien aux serveurs de Cloudflare.
- **Pas vérifié** : la recherche bien remplie une fois connecté au marché officiel.

### S32 — Le lien de l'IA est celui du compte ✅ (26/12/2026)
- **Demande** : que le MCP soit propre au compte du site, et non au navigateur.
- **Fait** :
  - Connecté à son compte, le joueur a un seul lien, le même sur tous ses appareils, sans rien activer sur les suivants. Sans compte, rien ne change.
  - Le lien déjà collé dans une IA est repris par le compte à la première visite : rien à refaire. Si le compte en a déjà un, le site dit de remplacer l'ancien.
  - Site ouvert sur plusieurs appareils : l'IA travaille sur la page regardée en dernier. Page en veille ou fermée : sur la suivante.
  - « Changer de lien » et « Désactiver » valent pour tous les appareils. Se déconnecter, changer de mot de passe ou supprimer le compte coupe les appareils
    qui n'y ont plus droit. Le lien, lui, survit à un changement de mot de passe (la page le dit).
  - Au passage : sur téléphone, le site se relie dès l'ouverture ; avant, il fallait ouvrir le menu.
- **Modèle** : table `lien` et action `/comptes/lien` (`EspaceCompte.lien`), `cloudflare/relais.mjs` (choix de la page, testé sans Cloudflare),
  `web/src/web/ia.js` (le lien du compte n'est jamais rangé dans le navigateur). Une demande de l'IA n'est jamais envoyée à deux pages.
- **Limite** : le site doit toujours être ouvert quelque part. Les modifications non validées restent sur l'appareil où l'IA les a faites.
- **En ligne le 26/12/2026** (`main` = 68e7113), contrôlé sur le vrai site avec un vrai client MCP, plusieurs navigateurs et un format téléphone simulé ; comptes d'essai supprimés.
- **Pas vérifié** : un vrai téléphone en veille.

### S33 — Un essai dans chaque build, et ses versions ✅ (26/12/2026)
- **Demande** : dans un build importé du jeu ou suivi, un espace à côté qui « compte pour du beurre », où l'on teste et où l'IA cherche des
  améliorations, sans que le vrai build change ; un essai qui plaît s'enregistre comme nouvelle version, cinq au plus.
- **Fait** :
  - « Essayer » copie le build dans un onglet à côté. On passe de l'un à l'autre d'un clic, sur la même page et à la même étape. Tout s'y modifie,
    l'équipement importé du jeu aussi. L'essai est vert, et une ligne dit ce qu'il fait gagner ou perdre.
  - Page « Comparer » : dégâts de chaque aptitude et valeurs du personnage des deux côtés, puis passifs, gemmes et objets qui changent.
  - Un essai s'enregistre comme nouvelle version (avec un nom si l'on veut), remplace le build (en brouillon, à valider), repart du build ou se supprime.
  - Versions : cinq au plus, rangées ensemble dans « Mes builds », chacune avec son propre essai ; on en compare deux au choix.
  - IA : outil `essai_build` ; elle y travaille quand on lui demande d'améliorer un build. La page ouverte la suit.
  - Téléphone : mêmes onglets. Couché, le haut passe sur deux lignes quand il y a des onglets ou des étapes (le nom d'un build évolutif y disparaissait).
- **Modèle** : l'essai de `abc` est le build `essai-abc`, hors de la liste (`src/core/essai.mjs`) ; une version est un build ordinaire avec
  `versionDe` (`src/core/versions.mjs`). Chiffres comparés : `src/core/calc/comparer-builds.mjs` pour l'IA, `ComparerPanel.jsx` pour la page.
- **Limites** : un essai reste sur l'appareil où il est fait (les versions, elles, suivent le compte). Remplacer un personnage importé ne remplace pas
  son équipement du jeu.
- **En ligne le 26/12/2026** (`main` = ba9074b), contrôlé sur le vrai site : essai, versions, page Comparer, IA par un vrai client MCP, compte sur un
  ordinateur et un téléphone simulés ; compte d'essai supprimé.
- **Pas vérifié** : un vrai téléphone.

### S34 — Le labo : un bouton, et le build ouvert dans le menu ✅ (26/12/2026)
- **Demande** : après essai de S33 en ligne, la présentation ne plaît pas. Un autre nom qu'« Essayer », un espace indépendant du build de base, un seul
  bouton pour passer de l'un à l'autre, et le nom du build ouvert dans le menu de gauche, sous « Mes builds », pour être sûr d'y être.
- **Fait** :
  - La copie s'appelle le **labo**, l'original le **build principal**. Plus d'onglets ni de bouton « Essayer ».
  - Menu : sous « Mes builds », le nom du build ouvert, la liste de ses versions s'il en a plusieurs, et le bouton « Principal | Labo ». Menu replié : une
    fiole. Sur un écran peu haut, la miniature de l'arbre et les lignes se tassent pour que tout tienne.
  - Dans le labo, tout passe au vert, et l'écart avec le build principal s'affiche sous chaque valeur du haut.
  - Téléphone : la fiole en haut, le bouton et les versions dans la feuille du build, « Écarts » quand il y a de quoi comparer.
  - Le bac à sable prend un seau pour icône : la fiole est celle du labo.
  - IA : l'outil s'appelle `labo_build` (avant : `essai_build`).
- **Modèle** : rien ne change dans ce qui est rangé. Le code dit encore « essai » (`essai-<id>`, `src/core/essai.mjs`) : les labos commencés avec S33 se
  retrouvent. Adresse `#/labo/<id>/<page>`, l'ancienne marche encore ; sur un appareil qui n'a pas ce labo, elle ouvre le build principal.
  `web/src/components/BuildOuvert.jsx` remplace `Versions.jsx`.
- **En ligne le 26/12/2026** avec S35 (`main` = fb0b202), contrôlé sur le vrai site : labo, versions, IA par un vrai client MCP, compte sur un ordinateur et un
  téléphone simulés ; compte d'essai supprimé.
- **Pas vérifié** : un vrai téléphone.

### S35 — « Mettre à jour » un personnage importé ✅ (26/12/2026)
- **Demande** : quand le personnage a avancé en jeu, un bouton qui met son build à jour, sans refaire l'import à chaque fois.
- **Accès direct relu ce jour-là** : Path of Exile n'accepte toujours pas de nouvelles applications (« We are currently unable to process new
  applications »), et interdit d'utiliser les adresses internes de son site. Le personnage passe donc encore par Path of Building.
- **Fait** :
  - Bouton « Mettre à jour » en haut d'un build importé, là où « Valider » apparaît ensuite. Il s'allume quand Path of Building a reçu ce personnage depuis
    la dernière mise à jour ; reçu depuis moins de 10 minutes, un clic suffit.
  - Sinon une fenêtre : Path of Building s'ouvre (sur le site, il faut un clic), les boutons à y cliquer, et le build se met à jour à l'arrivée du
    personnage. Un autre personnage ne change rien. Une version reçue il y a longtemps est proposée avec son heure.
  - Le résultat est un brouillon, avec ce qui a changé : « niveau 53 à 56, 6 passifs pris, 1 objet changé ». Modifications en cours : on demande avant.
  - Navigateur qui ne lit pas de dossier (Firefox) : le code copié dans Path of Building met à jour le même build ; celui d'un autre personnage est refusé.
  - Corrigé au passage : réimporter un build évolutif ne reprenait que l'étape ouverte ; comparer un build importé annonçait à tort un réglage d'équipement.
- **Modèle** : `sourceDe`, `plusRecent`, `garderBuild` (`src/core/echanges.mjs`), `resumerChangements` (`src/core/essai.mjs`), `web/src/mise-a-jour.js`,
  `components/MiseAJour.jsx` ; `components/RecevoirPob.jsx` est partagé avec la page d'import.
- **Limites** : pas sur téléphone (Path of Building est un programme d'ordinateur). Ni dans un labo, ni sur une version 2 à 5 : ce ne sont pas le personnage du jeu.
- **En ligne le 26/12/2026** (`main` = fb0b202), contrôlé sur le vrai site avec un dossier de Path of Building simulé dans le navigateur.
- **Pas vérifié** : avec le vrai Path of Building (faux programme et faux dossiers dans les essais).

### S36 — Import sur le site : le personnage n'arrivait pas ✅ (26/12/2026)
- **Signalé par l'utilisateur** : sur le site en ligne, après « Passive Tree and Jewels » et « Items and Skills » dans Path of Building, rien n'arrive.
- **Cause** : la lecture marchait, pas le parcours. Le site ne voit que ce qui est enregistré (« Save ») dans le dossier choisi ; l'outil du PC, lui, lit
  la réponse du jeu sans « Save ». La page ne le disait pas assez, demandait le dossier en dernier, et surtout ignorait en silence un personnage
  enregistré avant qu'elle soit ouverte ou rechargée : elle disait « on attend » alors qu'il était là. Reproduit avec un vrai fichier de Path of Building.
- **Fait** :
  - Relier le dossier est la première étape (page d'import et fenêtre « Mettre à jour ») ; un dossier qui ne ressemble pas au bon est signalé.
  - « Save » : « c'est ce clic qui l'envoie ici ». De retour sur la page sans que rien soit arrivé, elle dit que ce clic manque.
  - Page rechargée : l'attente continue. Personnage enregistré depuis moins de 24 heures et pas encore ici : proposé à la dernière étape, « L'importer ».
  - « Il est déjà ouvert ? Passez plutôt sur sa fenêtre » : le bouton du site ouvre un second Path of Building, vide.
  - « Download information not found », nom que Path of Building donne à tous quand le site l'ouvre, devient « Personnage sans nom ». Deux personnages
    enregistrés sous ce même nom ne se mélangent plus : le second n'est pas pris pour une mise à jour du premier.
  - Navigateur qui ne lit pas de dossier (Firefox) : « Generate » puis « Copy » à la place de « Save ».
- **Modèle** : `Dossier`, `useRetourVide` (`components/RecevoirPob.jsx`), `douteux` (`web/pob-dossier.js`), `autrePerso` (`src/core/echanges.mjs`).
- **En ligne le 26/12/2026** (`main` = 2b80ddf), contrôlé sur le vrai site avec un dossier simulé et un personnage inventé.
- **Pas vérifié** : le choix du dossier dans le vrai Chrome de l'utilisateur, avec son Path of Building.

### S37 — Recherche intelligente, annexes, écrire à l'IA, et deux corrections ✅ (27/12/2026)
Cinq demandes de l'utilisateur, le même jour.

1. **Recherche intelligente** (wiki, `#/wiki/recherche-intelligente`) : pour qui ne sait pas quoi écrire. « Je cherche un Unique, un affixe, un objet
   d'artisanat, un passif, une recette… », puis des questions qui dépendent de la réponse, jusqu'à dix articles ou moins. « Je ne sais pas » passe à la
   question suivante, « Voir les articles » arrête là, chaque réponse donnée se change d'un clic. La recherche classique ne change pas.
   - Environ 315 questions (`src/core/wiki-arbre.mjs`), dont celles sur les effets, communes à toutes les branches (`wiki-effets.mjs`) ; le moteur est
     `wiki-questions.mjs`. Une question qui ne trierait rien est sautée ; « Autre chose » apparaît quand un article n'entre dans aucune réponse.
   - Les réponses sont dans l'adresse : « retour » revient à la question d'avant.
   - Essayé par les tests : tous les chemins sans « Je ne sais pas » (11 100 questions et arrivées), en français et en anglais. Aucun article oublié.
2. **Principal et annexes** : les versions 2 à 5 deviennent les annexes **i, ii, iii, iv, v**, donc cinq en plus du principal. Une rangée sous le nom du build passe
   de l'une à l'autre. Un labo gardé devient l'annexe suivante ; « Créer une annexe » s'en passe. Les versions déjà faites gardent leur contenu et leur nom.
3. **Écrire à l'IA** (page Notes, second onglet) : le message part dans l'application Claude déjà écrit (`claude://claude.ai/new?q=`), et il est copié. Sur
   téléphone, aucun lien officiel n'écrit le message : il est copié, à coller. L'IA lit la question et le build (`lire_discussion`), n'écrit que dans une annexe
   (`creer_annexe`), et répond dans l'onglet (`repondre_discussion`). Pas de clé d'API : c'est l'abonnement du joueur.
   - Site en veille ou fermé : la réponse attend sept jours au plus dans le relais. Le message copié contient tout le build, pour que l'IA réponde quand même.
   - La discussion reste sur l'appareil ; elle ne part pas avec le compte.
4. **« Rôle dans le build »** (gemmes) et conseils des étapes : le texte s'affiche en entier, avec un petit bouton « Modifier » (`components/TexteModifiable.jsx`).
5. **Marché** : le prix s'affiche dans la monnaie où l'objet se vend d'ordinaire (Orbes divins, du chaos, exaltés, d'augmentation…), avec les cours de poe.ninja, relus toutes les
   dix minutes. Le marché officiel n'ouvre pas de recherche déjà remplie : le bouton copie le nom anglais et ouvre le marché. Le moins cher et la moyenne des
   cinq moins chers ne se calculent pas : GGG interdit de lire ses annonces par programme.
- **En ligne le 27/12/2026** (`main` = d71e6cb), contrôlé sur le vrai site avec une IA simulée : recherche intelligente, annexe créée, réponse affichée, réponse donnée
  site fermé puis reçue au retour, prix du marché, format téléphone. Avant l'envoi, 16 builds et versions de la version d'avant ouverts sans différence.
- **Pas vérifié** : l'ouverture de la vraie application Claude, un vrai téléphone, le collage sur le marché officiel avec un compte.

### S38 — Accueil, page de connexion, page de création de profil ✅ (29/12/2026)
- **Demande** : une page d'accueil, une page de connexion, une page de création de profil ; chaque connexion, la première comprise, ouvre sur l'accueil.
- **Fait** :
  - **Accueil** (`#/accueil`) : reprendre son build (ou en créer un, importer son personnage), ses autres builds, son compte, puis le wiki, la recherche
    intelligente et le bac à sable. À droite, l'arbre passif en grand, avec les Talents du build allumés. En tête du menu de gauche, et premier bouton de la
    barre du bas sur téléphone.
  - **Se connecter** (`#/connexion`) et **Créer un profil** (`#/creer-un-profil`) sont deux pages à part. Un profil, c'est toujours un pseudo et un mot de passe :
    rien ne change dans les comptes ni sur le serveur. « Votre compte » (`#/compte`) ne sert plus qu'une fois connecté.
  - Chaque visite commence par l'accueil, et on y revient après s'être connecté ou avoir créé son profil. Une page rechargée reste où elle était ; un lien
    vers le wiki, l'aide, la connexion ou la création de profil s'ouvre directement.
- **Modèle** : `pageDArrivee`, `pageDuCompte`, `estConnecte` (`web/src/adresse.js`), `nouvelleVisite` et `entrerCompte` (`App.jsx`), `panels/AccueilPanel.jsx`,
  `panels/ConnexionPanel.jsx`, `components/FormulaireCompte.jsx`, `styles/accueil.css`. Une visite = un onglet (`sessionStorage`).
- **En ligne le 29/12/2026** (`main` = ea534ca), contrôlé sur le vrai site : arrivée sur l'accueil, profil créé, déconnexion, mauvais mot de passe, reconnexion ;
  compte d'essai supprimé.
- **Pas vérifié** : un vrai téléphone.

### S39 — Le marché, quatrième espace (29/12/2026)
- **Demande** : un espace à part, « Marché » : on y met un objet et on sait ce qu'il coûte en Orbes exaltés, divins et du chaos, au cours du moment ; depuis
  le wiki, un bouton y mène.
- **Fait** :
  - `#/marche` (touche `T`) : la recherche, ce que vaut un Orbe divin, douze rayons, environ 1 500 articles. La fiche d'un objet donne son prix dans les
    trois monnaies, sa courbe des sept derniers jours, ses autres niveaux, raretés ou bases, le nom anglais pour le marché officiel, et sa fiche du wiki.
  - Dans le wiki : monnaies, objets d'artisanat, Augmentations, soutiens de Lignage, Uniques et bases montrent leur prix et « Voir sur le marché ».
  - `prix_marche` (IA) répond pour n'importe quel objet, plus seulement pour les Uniques.
- **Source** : poe.ninja, qui renouvelle ses prix toutes les dix minutes ; l'heure affichée est la sienne. GGG interdit de lire son marché par programme : aucun
  appel n'y est fait. Un objet Rare ou Magique n'a pas de cours. Standard et Hardcore ont peu de prix, une ligue terminée souvent aucun.
- **Modèle** : `src/core/marche.mjs` (`RAYONS`, `tableBourse`, `troisPrix`), `src/core/marche-articles.mjs`, routes `/api/marche/bourse` et `/api/marche/lire`,
  `web/src/marche.js` (deux lectures : Uniques, et tout le reste), `panels/marche/`, `styles/marche.css`. Noms français des Uniques sans fiche : `data/marche.json`.
- **Pas vérifié** : un vrai téléphone.

### S40 — « Améliorer cet objet » dans le wiki (29/12/2026)
- **Demande** : sur la fiche de chaque objet, une rubrique qui dit comment l'améliorer : combien de fois un orbe marche dessus, comment bien le fabriquer, les
  bonnes pratiques, et ce que les joueurs ne savent pas. Son exemple : un second Orbe d'artificier refusé sur un sceptre à 20% de Qualité.
- **Fait** :
  - Bases et Uniques : six familles en tuiles, chacune avec sa réponse (« 1 Châsse », « 20% »…) : Bien le fabriquer, Châsses, Qualité, Niveau de l'objet, Ce qui va
    dessus (selon l'état : Normal, Magique, Rare, Unique, Corrompu), Refus et pièges. Un Unique qui peut évoluer garde « Le rendre plus puissant ».
  - Monnaies et Présages : « Bien l'utiliser » (sur quoi, combien de fois, quand le jeu refuse). Gemmes : « Améliorer cette gemme ». Augmentations : « Avant de l'enchâsser ».
  - IA : `rechercher_objets` donne la même chose pour l'objet cherché par son nom exact (`artisanatDeCetObjet`, `bienLUtiliser`).
- **Sources** : fichiers du jeu 1.0.1 (bases, modes d'emploi des monnaies, glossaire, messages de refus au mot près dans les deux langues). Ce que le jeu n'écrit pas est
  marqué « relevé par des joueurs » : la Qualité monte plus vite sur un objet Normal, les résultats de l'Orbe vaal, l'Orbe d'artificier sur un Sceptre (son texte ne le cite pas).
- **Modèle** : `src/core/ameliorer-objet.mjs` (une seule table `REGLES` pour la fiche d'un objet et celle d'une monnaie), `panels/wiki/AmeliorerObjet.jsx`, styles dans
  `pages.css`, `test/ameliorer-objet.test.mjs`. Nouvelle monnaie : lui donner une règle, sinon un test échoue.
- **Corrigé au passage** : dans une fiche, deux blocs avaient la même clé React ; en changeant d'objet, l'ancien restait affiché.
- **Pas vérifié** : un vrai téléphone ; combien de Qualité donne chaque utilisation (aucune source sûre, donc aucun chiffre).

- **En ligne** : S39 et S40 publiées le 29/12/2026 (`main` = e0ed235), avec l'accord de l'utilisateur. Contrôlé sur le vrai site : les 23 rayons de prix, la fiche
  d'un sceptre, le passage du wiki au marché, et la largeur d'un téléphone.

### S41 — « Pourquoi ce chiffre ? » (30/12/2026)
- **Demande** : à côté des dégâts théoriques d'une gemme, un bouton qui ouvre une petite fenêtre : pourquoi elle en fait autant, tout ce qui agit dessus, et un petit texte.
- **Fait** : le bouton est sur les pages Gemmes et Dégâts. La fenêtre donne quelques phrases (la base, ce qui fait monter ou baisser le chiffre, la cadence, l'Ennemi), puis
  au choix « Ce qui agit dessus » (gemme et soutiens, équipement, passifs, autres aptitudes, situation du combat, le plus fort d'abord) ou « Étape par étape ».
  Un clic mène au passif, à l'objet ou à la gemme.
- **Mesure** : ce que chacun apporte est le même calcul, refait sans lui (environ 10 ms chacun, moins d'une seconde pour un build). Un effet indirect est donc compté aussi.
- **Modèle** : `src/core/calc/pourquoi.mjs` (`raconter`, `acteurs`, `apport`), `components/PourquoiDegats.jsx`, styles dans `degats.css`, `test/calcul-pourquoi.test.mjs`.
- **Pas vérifié** : un vrai téléphone (seulement son format).

### Plus tard — tes idées (B7)
Les ajouter ici sous forme de sessions S42, S43… quand tu les donnes.

---

## Quand tu joues (vérifications utiles, à me donner à n'importe quelle session)

- Qualité maximale d'un objet : 20 % ou 50 % ?
- L'ordre des classes sur l'écran de création de personnage (l'outil suit la table `Characters` du jeu :
  Sorcière, Rôdeuse, Duelliste, Ombre, Guerrier, Magicienne, Chasseresse, Mercenaire, Moine, Druide).
- Total des Points de Talent d'Ensemble d'armes en fin de campagne (l'outil compte **26** d'après les données du
  jeu, Path of Building 24 ; et peut-on prendre le **même** passif dans les deux ensembles ? PoB dit non).
- Ta classe et ton ascendance : pour comprendre pourquoi ton épée demande 109 Force (voir
  [06 § 7.3](recherche/06-objets.md)).
- Une copie (Ctrl+C) d'un **unique**, d'un objet **corrompu** ou **profané**.
- Les gemmes **kalguuriennes** (ex. Infusion runique, Poing de Kalguur) : comment les obtient-on en 1.0 ? (l'outil
  les propose sans le savoir). Et une gemme de **palier 3** se taille-t-elle au niveau 6 ou 7 ?
- Une copie (Ctrl+C) d'une **ceinture unique**, par exemple **La Grinceinture** : a-t-elle une ligne « Emplacements
  de Charme » (Path of Building en ajoute de 1 à 3, les fichiers du jeu n'en ont pas) ? Et une copie d'une
  **base sans genre** autre qu'une épée (masculin ou féminin dans le nom des affixes ?).
- Une copie d'un objet avec de la **Régénération de Vie par seconde** : la valeur affichée a-t-elle une ou deux
  décimales ? (le jeu stocke une valeur par minute ; on ne sait pas encore s'il arrondit ou tronque, voir S1).
