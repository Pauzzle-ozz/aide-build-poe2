# Plan « Aide Build PoE2 » — passage à la 1.0

> **Projet terminé et en ligne le 25/12/2026** : les trois actes sont finis (S1 à S28). La suite éventuelle : tes nouvelles idées (B7).
> **[plan de sessions](SESSIONS.md)**, qui garde ce qui a été fait à chaque session. Acte 1 terminé le 21/12/2026
> ([synthèse](recherche/09-synthese.md)) ; décisions D1, D2, D3 prises ; S1 à S7 (pipeline du jeu, arbre, gemmes,
> objets, glossaire, outils MCP, Path of Building) faites le 21/12, S8 (skill expert en 1.0), S9 (migration des
> builds 0.5), S10 (français) et S11 (mise en ligne) le 22/12. Acte 2 terminé.
> (À mettre à jour à la fin de chaque session, avec une ligne dans le [journal](#journal-des-sessions).)

**Pour reprendre une session** : suivre [SESSIONS.md](SESSIONS.md) (session marquée ▶ et protocole de début et de
fin). Ce fichier-ci garde la vue d'ensemble, les règles, les décisions et le journal.

## Point de départ (21/12/2026)

- **Jeu installé** : Path of Exile 2 **1.0.1** (Steam, build 27643583). Données de l'outil à la même version.
- **Outil actuel** : données de la **0.5** — arbre PoB `0_5`, textes FR poe2db `4.5`, clone de PoB du 10/11/2026.
  Les statistiques du personnage sont une simple addition des lignes de texte (`src/core/stats.mjs`) ; aucun calcul de
  dégâts ni de défenses.
- **Sources 1.0 déjà disponibles** :
  - fichiers du jeu (installation Steam), lisibles avec `pathofexile-dat` (v16.1.1, 12/12) et le schéma communautaire
    `poe-tool-dev/dat-schema` (mis à jour pour la 1.0 du 11 au 17/12) — les fichiers contiennent aussi les textes **FR** ;
  - Path of Building PoE2 **v0.27.0** (20/12) et la branche `dev` jusqu'au commit `4ca8cb2` (21/12, clone dans
    `sources/PathOfBuilding-PoE2`), arbre `1_0` ;
  - poe2db : arbre `1.0` en FR (`/data/passive-skill-tree/1.0/data_fr.json`, 5,8 Mo contre 2 Mo en 0.5) ;
  - API d'échange `trade2` (EN/FR), export RePoE (fork PoE2).

## Règles valables pour toutes les sessions

- Tout ce que lit l'utilisateur est en français, avec les termes officiels du client FR.
- Interface : clic/souris d'abord, avec un équivalent au toucher (le site marche sur téléphone).
- Toute route utilisée par l'interface va dans `src/core/*-routes.mjs` (sinon elle manque en ligne) ; aucun module
  Node (`fs`, `zlib`…) dans `src/core/`. Un outil MCP passe par `api()` vers ces routes.
- Nouvelle fiche du skill expert → l'ajouter aussi dans `src/mcp/guide.mjs` et `cloudflare/skill.mjs`.
- Données lourdes : Cloudflare Pages limite chaque fichier à 25 Mio → découper et charger à la demande.
- Les builds déjà enregistrés (0.5) ne doivent pas casser : prévoir une migration.
- Pas de push sans accord ; un push sur `main` redéploie le site. Le travail se fait sur la branche `passage-1.0` ;
  `main` n'avance qu'aux mises en ligne (S11 et S22 faites ; ensuite S28, ou plus tôt s'il le demande).

---

## Acte 1 — Recherche et documentation

**But** : savoir exactement où se trouve chaque donnée de la 1.0, comment l'extraire (EN puis FR) et comment
fonctionnent les mécaniques, **avant** de toucher au code. Tout est écrit dans `docs/plan-1.0/recherche/`.
Les exports bruts (volumineux) vont dans `sources/` (non publié).

### 1.1 Extraction des fichiers du jeu
- [x] Installer `pathofexile-dat` dans `sources/` et le brancher sur l'installation Steam.
- [x] Lister toutes les tables de la 1.0 (schéma `dat-schema`), exporter les tables utiles en anglais et en français.
- [x] Contrôler la lecture : colonnes cohérentes, schéma à jour pour 1.0.0c, textes FR présents.
- [x] Repérer les autres fichiers utiles : descriptions de statistiques (`Metadata/StatDescriptions`), arbre passif,
      icônes et textures.
- **Livrable** : [`recherche/01-fichiers-du-jeu.md`](recherche/01-fichiers-du-jeu.md) ✅

### 1.2 Sources et nouveautés de la 1.0
- [x] Ce que PoB 0.27 apporte en plus des fichiers du jeu (positions de l'arbre, moteur de calcul, uniques mis en forme).
- [x] Ce que poe2db, l'API d'échange et RePoE apportent (et ce qui manque ailleurs).
- [x] Notes de version 1.0 officielles : classes et ascendances, aptitudes ajoutées/retirées, nouveaux objets et
      nouvelles mécaniques.
- [x] Choisir **une source de référence par domaine** (tableau).
- **Livrables** : [`recherche/02-sources.md`](recherche/02-sources.md) ✅, [`recherche/03-nouveautes-1.0.md`](recherche/03-nouveautes-1.0.md) ✅

### 1.3 Arbre passif, classes, ascendances
- [x] Structure de l'arbre 1.0 : nœuds, groupes, orbites, départs de classe, nœuds d'attributs, châsses de joyau,
      Points de Talent d'Ensemble d'armes.
- [x] Classes et ascendances (nouvelles ?), images.
- [x] Ce qui change pour `src/core/tree-logic.mjs` ; correspondance anciens → nouveaux nœuds (migration des builds).
- **Livrable** : [`recherche/04-arbre-passif.md`](recherche/04-arbre-passif.md) ✅

### 1.4 Gemmes
- [x] Aptitudes, soutiens, gemmes d'Esprit, méta-gemmes ; paliers, niveaux, châsses de soutien.
- [x] Règles de compatibilité (étiquettes), coûts, statistiques par niveau, familles de gemmes par classe.
- **Livrable** : [`recherche/05-gemmes.md`](recherche/05-gemmes.md) ✅

### 1.5 Objets
- [x] Bases par emplacement : niveau requis, attributs requis, défenses, implicites, niveau d'apparition.
- [x] **Affixes** : préfixes/suffixes, paliers, niveau d'objet requis, étiquettes et poids d'apparition par base,
      nombre maximal par rareté.
- [x] Uniques, runes et autres objets à enchâsser, flacons, charmes, joyaux, qualité, corruption.
- [x] Objets ↔ zones : niveau des zones par acte → « quels objets peuvent apparaître dans l'acte X ».
- **Livrable** : [`recherche/06-objets.md`](recherche/06-objets.md) ✅

### 1.6 Mécaniques : statistiques, dégâts, défenses
- [x] Le système de statistiques du jeu (identifiants de stat, descriptions, modificateur → stats) : socle du futur
      moteur de calcul.
- [x] Formules : attributs, Vie/Mana/Bouclier d'énergie, Esprit, résistances (pénalités), Armure, Évasion, Blocage,
      régénération ; dégâts (base d'arme et d'aptitude, plats, augmentés/réduits, davantage/moins, conversion et gain,
      Touches critiques, vitesse, altérations, pénétration, exposition) — d'après le moteur de PoB
      (`CalcOffence`, `CalcDefence`, `CalcPerform`) et les données du jeu.
- [x] Étude de faisabilité du moteur (décision D1 ci-dessous).
- **Livrable** : [`recherche/07-mecaniques.md`](recherche/07-mecaniques.md) ✅ (= spécification du moteur de l'Acte 3)

### 1.7 Données pour le wiki
- [x] Zones et actes, boss, quêtes et récompenses, monnaies, fragments, contenu de fin de jeu, épreuves d'ascendance,
      mots-clés du glossaire.
- **Livrable** : [`recherche/08-donnees-wiki.md`](recherche/08-donnees-wiki.md) ✅

### 1.8 Synthèse
- [x] Modèle de données cible (fichiers `data/` 1.0, découpage pour le site), décisions D1 à D3 tranchées,
      plan détaillé de l'Acte 2 ajusté.
- **Livrable** : [`recherche/09-synthese.md`](recherche/09-synthese.md) ✅

---

## Acte 2 — Mise à jour de l'outil (EN d'abord, puis FR)

Détail (fichiers touchés, dépendances, regroupement en sessions) : [synthèse, § Plan détaillé de l'Acte 2](recherche/09-synthese.md#plan-détaillé-de-lacte-2).

- [x] **2.1 Pipeline de données** : `npm run jeu` exporte les fichiers du jeu dans `sources/jeu-<version>/` ;
      les générateurs de `data/` (2.2 à 2.4) le lisent ; versions dans `data/meta.json` à partir de 2.2 ; procédure
      de mise à jour à chaque patch (voir [SESSIONS S1](SESSIONS.md)). ✅ S1, 21/12/2026 (le `data/meta.json` reste
      à faire avec 2.2).
- [x] **2.2 Arbre 1.0** : données, images, ascendances, nouvelles classes dans l'interface (portraits, ordre).
      Données et règles faites en S2 (21/12/2026 : `npm run donnees`, `data/tree.json` 1.0 avec les textes du jeu,
      `tree-logic` 1.0, `data/meta.json`) ; interface en S3. ✅ S2 + S3, 21/12/2026.
- [x] **2.3 Gemmes 1.0** : données et règles (`src/core/gems-logic.mjs`).
- [x] **2.4 Objets 1.0** : bases, uniques, affixes avec paliers (format prêt pour l'éditeur d'objets de l'Acte 3).
      Données et règles faites en S5 (21/12/2026 : `npm run donnees -- objets`, `src/core/items-logic.mjs`) ;
      modèle d'objet, collage d'un objet copié en jeu et interface en S6. ✅ S5 + S6, 21/12/2026.
- [x] **2.5 Le reste** : glossaire, bibliothèque, outils MCP, import/export PoB (format 1.0), skill expert
      (fiches régénérées, études de cas 0.5 revues). Glossaire, bibliothèque, outils MCP et PoB 0.27 faits en S7
      (21/12/2026) ; skill expert en S8 (22/12/2026). ✅ S7 + S8.
- [x] **2.6 Migration des builds 0.5** : correspondance des nœuds, alerte sur ce qui a disparu. Fait en S9
      (22/12/2026) : `src/core/migration.mjs`, rapport à l'ouverture, builds des évals migrés. ✅ S9.
- [x] **2.7 Traduction FR** (décision D2) : base = textes **anglais** du jeu (100 %) ; textes **FR officiels** du jeu
      partout où ils existent ; les manques sont traduits « maison » (`traductions-maison.json`), en
      respectant le vocabulaire officiel, et **signalés comme non officiels** dans l'interface ; poe2db/API d'échange
      seulement pour contrôler. Rapport de couverture (officiel / maison) à chaque mise à jour :
      [docs/couverture-fr.md](../couverture-fr.md), 91,7 % officiel, le reste traduit et signalé. ✅ S10, 22/12/2026.
- [x] **2.8 Recette et mise en ligne** : local, site, Claude en ligne. ✅ S11, 22/12/2026.

---

## Acte 3 — Refonte

Moteur et interface avancent ensemble. Choix d'interface : [refonte-interface.md](refonte-interface.md) (D4).

### A. Atelier de build complet
- [x] **A1 Moteur de statistiques** : calcul sur les identifiants de stat (plus sur le texte) ; sources = base de la
      classe et du niveau, arbre, objets, gemmes, configuration ; formules de 1.6 ; comparaison avec PoB pour valider.
- [x] **A2 Feuille de personnage en temps réel**, comme l'écran Personnage du jeu, et **écarts en direct** : survoler
      un passif ou un objet affiche ce qu'il change (« +12 Vie, −3 % de Résistance au Feu »).
- [x] **A3 Éditeur d'objets** : base, niveau d'objet, rareté, puis ajout d'affixes **uniquement parmi ceux possibles**
      sur cette base (préfixes/suffixes max, paliers selon le niveau d'objet), qualité, runes, corruption ; l'import
      d'un objet copié en jeu est conservé.
- [x] **A4 Ensembles d'armes** n°1 / n°2 (et **n°3** pour le Maître d'armes) et leurs points de passif.
- [x] **A5 Page Dégâts** : dégâts théoriques par aptitude, d'où vient chaque chiffre, hypothèses visibles (ennemi, charges,
      conditions), comparaison.
- [x] **A6 Refonte de l'interface** : des pages entières à la place des panneaux, nouveau menu, bandeau du personnage,
      arbre qui se range en miniature. Structure en U1 et U2, puis chaque page avec sa fonction (S14, S15, S19),
      finitions en S21. L'arbre passif lui-même ne change pas.
- [x] **A7 Échanges avec le jeu** (session E1) : importer son personnage par Path of Building presque sans copier-coller, et
      envoyer un build dans le Planificateur de Build du jeu.

### B. Wiki
- [x] **B1 Deux espaces** (trois depuis E4, avec le bac à sable) : « Atelier » (builds) et « Wiki », chacun avec sa navigation, dans le même style de base (D4).
- [x] **B2 Recherche** (session S24) : plein texte FR/EN tolérante (accents, fautes, synonymes « shock » → Électrocution), filtres
      (type, emplacement, niveau, attributs, classe, acte, étiquettes), résultats groupés par catégorie.
- [x] **B3 Fiches** (sessions S25 et S26) : bases, uniques, affixes (tableau des paliers), gemmes, passifs, ascendances, mécaniques, zones et
      actes, monnaies, runes… avec liens entre fiches.
- [x] **B4 « Mon personnage »** : choisir classe (+ ascendance, niveau, arme) → tout ce qui le concerne.
- [x] **B5 Objets par acte et par niveau**.
- [x] **B6 Ponts wiki ↔ build** : « équiper », « ajouter au build », « voir dans l'arbre ».
- [ ] **B7** Idées à venir de l'utilisateur.

---

## Décisions

| # | Question | Décision | Étudiée en |
|---|---|---|---|
| D1 | Moteur de calcul : moteur maison en JS ou moteur Lua de PoB ? | **Étudiée en 1.6** ([07](recherche/07-mecaniques.md)) : moteur maison en JS qui reprend le *modèle* de modificateurs de PoB (licence MIT), alimenté par une table « stat → modificateurs » que PoB génère lui-même hors ligne pendant `npm run data`, et vérifié contre PoB sur 20-30 builds de référence. Faire tourner PoB dans le navigateur est écarté (≈ 35 × plus lent, mesuré ; 14 fichiers sur 217 ne compilent pas ; > 35 Mo). ✅ **Décidé le 21/12 par l'utilisateur** : notre propre moteur, à condition qu'il soit **fidèle aux données du jeu**. | 1.6 ✅ |
| D2 | Source des textes FR : fichiers du jeu ou poe2db ? | ✅ **Décidé le 21/12 par l'utilisateur** : les **fichiers du jeu sont la source de référence**. Anglais du jeu = base complète (100 %) ; français du jeu pour tout ce qui est traduit (~96 %) ; le reste traduit « maison », marqué comme non officiel. poe2db / API d'échange seulement en contrôle ou en secours. | 1.1 ✅ |
| D3 | Wiki : même application ou application séparée ? | ✅ **Décidé le 21/12 par l'utilisateur** : même application, deux espaces séparés, « Atelier » et « Wiki » ; données du wiki chargées à la demande par rubrique. | 1.8 ✅ |
| D4 | Refonte de l'interface : dans l'Acte 3 ou dans un Acte 4 ? | ✅ **Décidé le 22/12 par l'utilisateur** : dans l'Acte 3, en commençant par la structure (U1, U2) pour ne pas construire les écrans deux fois. Des pages entières plutôt que des panneaux, une vraie page Dégâts (valeurs théoriques), simple à prendre en main. Choix de détail laissés à Claude ; corrections après essai. Voir [refonte-interface.md](refonte-interface.md). | 22/12 ✅ |

## Journal des sessions

| Date | Étapes | Résumé |
|---|---|---|
| 21/12/2026 | Plan, 1.1 | Plan en 3 actes écrit ; jeu 1.0.0c repéré sur Steam ; sources 1.0 vérifiées (PoB 0.27 `1_0`, poe2db `1.0`, dat-schema 1.0). 1.1 : 1 105 tables exportées EN + FR depuis Steam, schéma OK, textes FR officiels présents ; 12 classes et 6 actes dans les données. |
| 21/12/2026 | 1.2 → 1.8 | Acte 1 terminé : notes de version 1.0, sources, arbre, gemmes, objets, mécaniques, données du wiki, synthèse (livrables 02 à 09). D2 décidée (fichiers du jeu = source officielle). Corrections : le −30 % de l'Acte 3 est un reste de PoE Mobile ; 4 libellés FR d'objets faux dans l'outil actuel. |
| 21/12/2026 | Vérif. en jeu | Copie d'un vrai objet (rare à runes) : format FR relevé, dégâts et paliers confirmés, qualité = multiplicateur à part ; l'import actuel ne lit pas ce format (à refaire en 2.4) ; prérequis affichés modifiés par le personnage (source à trouver). Voir [06 § 7](recherche/06-objets.md). |
| 21/12/2026 | Décisions, sessions | D1 et D3 décidées par l'utilisateur ; [plan de sessions](SESSIONS.md) écrit (S1 → S28) ; documents de l'Acte 1 envoyés sur GitHub. |
| 21/12/2026 | Test de reprise | Une session neuve simulée (agent sans contexte) a relu le plan : trous comblés — scripts de recherche sauvés (`recherche/outils/`, archive locale `sources/outils-dat/recherche-acte1/`), syntaxe des `.csd` et lecture de la version du jeu documentées (01), protocole « changer de branche avant de lire le ▶ », pièges (`npm run data` à ne pas lancer), choix techniques de S1 fixés, contradictions corrigées (05, 09, 02, mémoire). |
| 21/12/2026 | S1 (2.1) | Branche `passage-1.0` créée. `npm run jeu` (`scripts/jeu.mjs`, `scripts/data/jeu/`) : export du jeu 1.0.0c (build 27491293) en 30-45 s, tables identiques à l'export de recherche, 26 087 fichiers bruts (la bibliothèque en oubliait : 18 `.it`), remplacement de l'ancien export seulement en fin de commande. Lecteur `.csd` + `src/core/stat-format.mjs` : 4 062 / 4 069 textes anglais d'affixes identiques à PoB, Scie de ronces FR à l'identique. Filtres communs. `npm test` créé (34 tests). Schéma : la copie du 17/12 est toujours la dernière publiée. |
| 21/12/2026 | S2 (2.2) | Arbre 1.0 : `npm run donnees` (`scripts/donnees.mjs`) écrit `data/tree.json` (PoB `1_0` + textes EN/FR du jeu par `PassiveSkillGraphId`, effets identiques à PoB pour > 99 % des nœuds ; 71 noms et 194 lignes sans FR officiel, marqués) et `data/meta.json` (versions du jeu, du schéma et de PoB). `tree-logic` réécrit d'après PoB : commutables par classe (et Liche abyssale), quêtes, variantes, Ensembles d'armes I à III, déblocages, départs supplémentaires, points. `npm run data` désactivé. 26 tests de plus (60). Points de quête : 26 selon le jeu, 24 selon PoB — à confirmer en jeu. |
| 21/12/2026 | S3 (2.2) | Arbre 1.0 dans l'interface : 10 classes (ordre de la table `Characters`) et 27 ascendances, images 1.0, barre des Ensembles d'armes I / II / III (points, bandeau et couleurs du jeu), récompenses de quête, variantes et nœuds révélés, options par classe, rayons des châsses 1.0 (valeurs et noms du jeu). Opérations et outils MCP : ensemble et variante (`choisir_variante`). Vérifié sur ordinateur et téléphone. 69 tests. Ordre des classes à confirmer en jeu. |
| 21/12/2026 | S4 (2.3) | Gemmes 1.0 depuis les tables du jeu : `npm run donnees -- gemmes` écrit `data/gems.json` (1 344 gemmes : 777 taillables, 93 Lignages, 94 d'ascendance, 174 d'objet, 30 kalguuriennes, 176 qui ne se taillent plus) et `data/gem-levels.json` ; familles des 10 classes, infobulles FR / EN depuis les `.csd`. Règles : types des Créatures et types ajoutés, arme exigée, Catégorie, Lignage une fois, limite kalguurienne, 5 soutiens, Prérequis de gemme de soutien. Interface et outils MCP à jour, vérifiés sur ordinateur et téléphone. 87 tests. Obtention des kalguuriennes en 1.0 à confirmer. |
| 21/12/2026 | S5 (2.4, données) | Objets 1.0 depuis les fichiers du jeu : `npm run donnees -- objets` écrit `data/bases.json` (39 classes aux libellés officiels, 1 911 bases dont 1 609 proposées), `mods.json` (4 812 mods), `stat-texts.json`, `socketables.json` (318 Augmentations) et `uniques.json` (499, liste de PoB, textes et noms FR du jeu). `items-logic.mjs` : affixes possibles, Paliers, niveau requis, noms accordés au genre. Identique à PoB (bases, affixes de 32 classes, 485 uniques mot pour mot) et à la Scie de ronces copiée en jeu. `data/items.json` reste 0.5 jusqu'à S6. 110 tests. |
| 21/12/2026 | S6 (2.4, modèle et interface) | Objet 1.0 enregistré en structure (`items-model.mjs` : base, mods du jeu et valeurs, runes ; infobulle FR / EN recalculée avec Paliers et propriétés locales). Collage d'un objet copié en jeu (`items-copie.mjs` : FR ou EN, copie simple ou détaillée, texte PoB) : Scie de ronces lue entièrement. Emplacements Bague 3, Ensemble d'armes III, Charmes 4 à 6, Pièces de Prospéro, Membres transcendants. `ItemsPanel.jsx` réécrit (ensembles d'armes, collage avec aperçu, éditeur d'affixes, variantes d'uniques), bibliothèque aux classes 1.0, outils MCP `rechercher_objets` / `equiper_objet`. `data/items.json` 0.5 retiré. 123 tests. |
| 21/12/2026 | S7 (2.5) | Glossaire 1.0 depuis la table `KeywordPopups` (`npm run donnees -- glossaire`) : 1 012 termes FR / EN liés entre eux (5 721 liens, aucun cassé), 104 sans texte français dans le jeu signalés, formes relevées dans les textes du jeu. Bibliothèque : onglet Glossaire, Récompenses de quête, Châsses de joyau. 35 outils MCP essayés avec les données 1.0 (banc `test/outils-mcp.mjs`), `dupliquer_build` corrigé. Path of Building 0.27 : classe, ascendance, Ensembles d'armes, variantes, gemmes par identifiant du jeu ; un vrai build PoB 1.0 importé sans avertissement et identique après aller-retour. 138 tests. |
| 22/12/2026 | S8 (2.5) | Skill expert en 1.0 : `generer_references.mjs` réécrit (variantes, choix et nœuds révélés, aptitudes conférées, Liche abyssale), 12 fiches dont Duelliste et Ombre, 38 clés de voûte ; `SKILL.md`, théorie des dégâts et des défenses, ressources, progression et glossaire réécrits avec les valeurs 1.0 vérifiées (glossaire du jeu, `details_gemme`) ; études de cas gardées comme builds 0.5 avec une ligne « En 1.0 » par cas. Fiches ajoutées au guide local et au Worker. `details_gemme` donne la gemme taillable avant son homonyme d'objet. 143 tests. |
| 22/12/2026 | S9 (2.6) | Migration des builds 0.5 : instantané `data/migration-0.5.json` (`npm run donnees -- migration`), `src/core/migration.mjs` (passifs gardés, effets modifiés, passifs à replacer, chemins refaits au plus court ; gemmes renommées ou remplacées ; objets 0.5 convertis en objets 1.0), migration à la première lecture (local et en ligne, brouillon, bac à sable, restauration), rapport à l'ouverture et dans « Mes builds », `lire_build` le résume. 4 builds des évals migrés ; 16 builds 0.5 de test (toutes les classes). 153 tests. |
| 22/12/2026 | S10 (2.7) | Français : 17 513 textes, 91,7 % en français officiel, 1 455 traduits par le projet (`scripts/data/traductions-maison.json`), 0 en anglais ; rapport `docs/couverture-fr.md` à chaque `npm run donnees`. Marque « Traduction non officielle » dans l'arbre, les gemmes, les objets, le glossaire, la bibliothèque, les outils MCP et le skill. Bibliothèque : écran blanc au changement d'onglet corrigé. Vérifié sur ordinateur et téléphone. 161 tests. |
| 22/12/2026 | S11 (2.8, recette) | Recette dans un clone neuf : 161 tests, site construit (33 Mo, plus gros fichier 4,4 Mo), Worker et site reliés en local, 36 outils MCP sur 36 par le lien personnel avec un vrai navigateur, passage du site 0.5 au site 1.0 dans le même navigateur (16 builds et un brouillon migrés, ordinateur et téléphone). Corrigés : `npm run setup`, Échap sur les fenêtres, README. |
| 22/12/2026 | S11 (2.8, mise en ligne) | `main` avancée à 0bc48a2 avec l'accord de l'utilisateur : site et serveur MCP en ligne en 1.0.0c. Contrôlé sur le vrai site : 36 outils MCP, tous les panneaux, 16 builds 0.5 convertis (ordinateur et téléphone). Acte 2 terminé. |
| 22/12/2026 | Plan de l'Acte 3 | Refonte de l'interface intégrée à l'Acte 3 (D4) : document [refonte-interface.md](refonte-interface.md) (constats mesurés, pages, page Dégâts, direction visuelle, critères de réussite), sessions U1 et U2 ajoutées avant S12, S14 à S23 ajustées. Aucun code changé. |
| 22/12/2026 | U1 (A6) | Nouvelle structure de l'interface : pages avec leur adresse (`web/src/adresse.js`, retour / avance / rechargement), menu à icônes et mots repliable, bandeau du personnage, arbre rangé en miniature (`Scene.jsx`, `MiniArbre.jsx`, plus aucun dessin quand il est caché), cinq onglets sur téléphone, Équipement en deux colonnes. Claude ouvre les pages, mais laisse un message avec « Voir » si l'utilisateur écrit. Styles refaits dans `web/src/styles/` (plus de `styles.css`), changement de page en ~10 ms. Corrigé au passage : « d'Augmentation » affichait la définition des objets à enchâsser. 163 tests, 32 contrôles dans un navigateur (ordinateur et téléphone) |
| 22/12/2026 | **U2 faite** : Mes builds devient l'accueil (reprendre, créer en trois choix, sauvegarder), Gemmes en trois colonnes, Notes modifiées sur place, Aide raccourcie. Essai de prise en main réussi sans l'aide ; aucun texte sous 14 px ni contraste sous 4,5. Corrigé : la carte d'un passif ne s'ouvrait plus au survol depuis U1. Mise en ligne possible, avec accord |
| 22/12/2026 | **S12 faite** : base du moteur de calcul (`src/core/calc/`, `data/calc/`). Chaque ligne des passifs et des objets devient des modificateurs qui gardent leur provenance ; passifs compris à 91,9 %, affixes possibles à 94,8 %, le reste est listé dans [couverture-calcul.md](../couverture-calcul.md). Banc de 27 builds de référence (un par ascendance, niveaux 12 à 98) : 2 217 modificateurs identiques à Path of Building, aucun écart, défenses des objets comprises. Rien de visible à l'écran |
| 22/12/2026 | **S13 faite** : moteur de calcul, défenses (`src/core/calc/stats.mjs`) : Attributs, Vie, Mana, Esprit, Résistances, Armure, Évasion, Bouclier d'énergie, Déviation, Blocage, régénération et Recharge. 1 967 stats comparées à PoB sur 27 builds, aucun écart de plus de 1 % (deux aptitudes conférées mises à part, comptées en S18). 248 tests |
| 22/12/2026 | Plan | **Session E1 ajoutée** après S14, à la demande de l'utilisateur : importer son personnage en passant par Path of Building, et envoyer un build dans le Planificateur du jeu. Connexion directe au compte écartée : l'éditeur n'accepte plus de nouvelles applications. |
| 22/12/2026 | S. E1 | **Échanges avec Path of Building et avec le jeu** : page « Importer mon personnage » (ouvre PoB, montre les clics, le personnage enregistré arrive tout seul, le réimporter met à jour le même build) et « Envoyer dans le jeu » (fichier du Planificateur de Build). 261 tests. Reste à voir avec un vrai PoB et dans le jeu |
| 22/12/2026 | S. S14 | **Page Personnage en temps réel** : vraies valeurs dans le bandeau, écart quand on pointe ou change un passif ou un objet, « D'où ça vient » sur chaque valeur, zone choisie pour les Résistances, effets non comptés nommés. 272 tests |
| 22/12/2026 | S. S15 | **Page Équipement et éditeur d'objets** : une case vide propose des bases adaptées au personnage ; rareté, niveau d'objet, qualité, affixes possibles seulement, échelle des Paliers, valeurs ; ce que chaque affixe rapporterait ; objet collé par Ctrl+V. 289 tests |
| 22/12/2026 | S. S16 | **Éditeur d'objets, partie 2** : runes et autres objets à enchâsser avec leur gain, effet de corruption, valeurs et variantes des uniques, runes et versions retrouvées dans un objet copié, « Depuis l'objet de départ ». Règles de Châsses propres à un objet suivies partout (carte, calcul, liste). 298 tests. Joyaux : session à part |
| 22/12/2026 | S. S16 (suite) | **Joyaux** : Châsses de l'arbre, des Voix, du Phylactère cristallin et des objets (Tabula Rasa…), même éditeur que les objets, rayon et effet sur les passifs, joyaux dessinés dans l'arbre, import et export Path of Building, joyau copié en jeu. Banc de référence porté à 35 builds, aucun écart. 331 tests. A3 terminé ; Joyaux intemporels non calculés |
| 22/12/2026 | S. S17 | **Ensembles d'armes** : l'ensemble tenu se choisit dans le bandeau et vaut sur toutes les pages (valeurs, écarts, équipement, arbre) ; comparaison des ensembles dans Personnage ; arme verrouillée à tous les ensembles ; aptitudes réservées à certains ; import et export Path of Building. Banc de référence porté à 42 builds, aucun écart. 358 tests. A4 terminé |
| 22/12/2026 | S. E2 | **Personnage lu directement dans la réponse de Path of Exile**, à la demande de l'utilisateur : conversion reprise de Path of Building (licence MIT), personnage importé dès que PoB l'a reçu, sans l'enregistrer ; connexion directe au compte écrite et essayée contre un faux serveur, inactive tant que l'outil n'a pas son propre identifiant. 378 tests. Reste à voir avec un vrai personnage |
| 24/12/2026 | S. S18 | **Dégâts au Toucher** (`src/core/calc/degats.mjs`) : chaque aptitude, ses soutiens, ses coûts et chaque étape du calcul ; 815 cas à moins de 1 % de Path of Building, écarts voulus nommés avec leur cause. Aptitudes conférées, réservations et bonus permanents comptés dans Personnage ; Esprit Non Réservé ; effet d'une gemme sur sa carte. Les dégâts ne sont pas encore à l'écran (S19). 399 tests. Le jeu a été mis à jour par Steam (`buildid` 27643583, notre export est du 27491293) : session faite avec l'export existant, relecture à décider par l'utilisateur |
| 24/12/2026 | Données 1.0.1 | **Jeu relu en 1.0.1** (build 27643583, avec l'accord de l'utilisateur) et Path of Building 0.28.0 : 17 passifs en plus, 41 modifiés, 2 gemmes de soutien, 8 armes runeforgées, 49 textes traduits par le projet, 275 traductions retirées car le jeu les a maintenant. Moteur accordé : types d'armes et de boucliers renommés par PoB, Héritages de mage, niveau donné par un soutien à toute la gemme, Seuils d'Altération et d'Étourdissement ; bases de même nom départagées par leurs défenses. 42 builds et 817 aptitudes sans écart. 403 tests |
| 24/12/2026 | S. S19 | **Page Dégâts** : dégâts théoriques de chaque aptitude, étapes ouvertes sur leurs passifs, objets et gemmes, ennemi et conditions modifiables, « Ce qui aiderait le plus », repère pour comparer deux états ; dégâts dans le bandeau et dans les cartes ; gain de chaque soutien dans Gemmes, remplacement compris. Conditions et compteurs comparés à Path of Building (295 cas, `reglages.json`). 418 tests. A5 terminé pour les Touches |
| 24/12/2026 | S. S20 | **Altérations et le reste du moteur**, en une session : Altérations, dégâts sur la durée, Étourdissement, Créatures, Totems, Pièges, aptitudes déclenchées et aptitudes conférées par les uniques dans la page Dégâts ; points de vie effectifs et coup maximal dans Personnage (« Ce que vous encaissez »). Comparé à Path of Building sans écart non expliqué : 817 aptitudes, 300 réglages, 87 cas liés, 78 Créatures, 2 679 valeurs de survie. Non calculés, et nommés à l'écran : Spectres, Compagnons apprivoisés, quelques aptitudes déclenchées. 445 tests. A1 et A2 terminés |
| 24/12/2026 | S. S21 | **Finitions de l'Atelier**, A6 terminé : aptitude donnée par la base des baguettes, bâtons, sceptres, pièges et de trois amulettes, présente partout (carte, Gemmes, Dégâts, Personnage, copie du jeu, Path of Building) ; typographie posée à la construction (`scripts/typographie.mjs`) ; page Dégâts sans aptitude à calculer, liste des bases expliquée par les attributs, noms anglais complets ; parcours d'un débutant, tailles, contrastes, clavier, « retour » et vitesse contrôlés de 360 à 1600 px. Trois erreurs du moteur corrigées grâce à cinq nouveaux builds de référence (52 en tout). 466 tests |
| 24/12/2026 | S. S22 (recette) | **Recette avant mise en ligne** : comparaison finale avec Path of Building sur des builds tirés au hasard (règles rares ajoutées au moteur), builds de la version en ligne et de la 0.5 ouverts sans perte, clone neuf, 36 outils de Claude sur 36. 485 tests. Reste la mise en ligne, avec l'accord de l'utilisateur |
| 24/12/2026 | S. E3 | **Corrections après essai**, à la demande de l'utilisateur : image en grand dans la Bibliothèque, étapes pour débloquer un passif caché, équipement du jeu verrouillé et équipement théorique à côté, dégâts apportés par chaque objet, page Gemmes avec tous ses dégâts, Personnage calculé tel qu'il est, et **artisanat** : objets nécessaires et ordre pour fabriquer un objet, onglet Artisanat dans la Bibliothèque. 503 tests |
| 24/12/2026 | S. E4 | **Trois espaces**, à la demande de l'utilisateur : « Votre build », « Bac à sable » (mêmes pages, sans effet sur le build) et « Wiki ». Dégâts des ordres donnés aux djinns, sans soutien proposé. **Comment obtenir** chaque objet d'artisanat, Augmentation, gemme, Unique et base, dans le wiki, l'éditeur d'objets et les outils de Claude. 520 tests |
| 24/12/2026 | S. S23 | **Espace Wiki** (B1) : sa navigation dans le menu, son accueil avec une recherche dans les sept rubriques à la fois, une adresse par rubrique et par fiche (retour du navigateur, autre onglet, favori). La façon d'obtenir les objets n'est téléchargée qu'à la première fiche ouverte. La page « Bibliothèque » disparaît. 526 tests |
| 24/12/2026 | S. S22 (mise en ligne) | `main` avancée à eca9b12 avec l'accord de l'utilisateur : Atelier (Personnage, Équipement, Gemmes, Dégâts), bac à sable et wiki en ligne. Avant l'envoi, 72 builds passés du site d'avant à la nouvelle version sans aucune différence ; ensuite, sur le vrai site, toutes les pages sans erreur (ordinateur et format téléphone), données identiques au dépôt, tous les outils de Claude. Suite annoncée par l'utilisateur : S24 à S28 |
| 24/12/2026 | S. E5 | **Tout ce qu'on peut équiper et enchâsser**, signalé par l'utilisateur après la mise en ligne : équipement et dégâts de l'Écuyer, aptitudes à enchâsser dans les Gemmes Méta. Enquête sur les manques du même genre, comblés : Runes tatouées, Poings de pierre, monstres des Spectres et des Bêtes domptées, instillation des amulettes (963 recettes), combinaisons d'armes, Portaille, Solus Ipse ; lignes en fourchette qui se perdaient par Path of Building. 322 428 paires aptitude-soutien comparées à Path of Building. 547 tests. `main` avancée à ceadf4a avec l'accord de l'utilisateur ; avant l'envoi, 72 builds du site d'avant ouverts sans différence ; ensuite, sur le vrai site, 70 pages sans erreur, l'Écuyer, les Gemmes Méta et les outils de Claude essayés |
| 25/12/2026 | S. E6 | **Infobulle, recettes de Délire, Uniques à améliorer**, demandés avant la suite du wiki : l'infobulle se pose derrière la souris et ne la bloque plus (clic droit pour l'épingler) ; deux nouvelles rubriques du wiki, l'une pour tout ce que donnent les Émotions liquides, l'autre pour les Uniques qui évoluent (échanges secrets et Enclume de Vérisium), étape par étape. Les échanges viennent de relevés de joueurs, signalés. |
| 25/12/2026 | S. S24 | **Recherche du wiki** (B2) : fautes de frappe corrigées, mots des joueurs et anglais ramenés au terme officiel, qui s'affiche ; effets détaillés des gemmes cherchés ; la ligne qui répond se lit dans la liste. Filtres par rubrique (type et emplacement, acte ou niveau, attributs, étiquettes, thème, arme, origine), chaque choix disant combien il laisse. 574 tests |
| 25/12/2026 | S. S25 | **Fiches des objets** (B3, partie 1) : nouvelle rubrique Affixes, 1 317 familles avec le tableau de leurs Paliers par type d'objet et la façon de les avoir ; sur une base, ses affixes possibles, ses Uniques, sa version runeforgée et ce qu'on y enchâsse ; liens dans les deux sens entre bases, Uniques, affixes, Augmentations et artisanat. Texte manquant de l'Essence du Délire retrouvé dans les fichiers du jeu. 589 tests |
| 25/12/2026 | S. E7 | **Carte d'un talent comme en jeu**, demandée par l'utilisateur avec une capture : posée au-dessus du talent, grand cadre, fond transparent, texte à gauche, « Talent non attribué » et le nombre de points en bas ; les détails viennent quand on l'épingle. 592 tests |
| 25/12/2026 | S. E8 | **Version téléphone**, demandée par l'utilisateur : quatre endroits en bas, un écran à la fois avec une flèche qui dit où l'on revient, feuilles pour le build, les filtres et le sommaire, « retour » qui ferme avant de changer de page. Version ordinateur inchangée (comparée au pixel). 600 tests |
| 25/12/2026 | S. E9 | **Comptes**, demandés par l'utilisateur : un pseudo et un mot de passe, sans adresse mail, pour retrouver ses builds enregistrés sur tous ses appareils, dans l'outil local aussi. Rien n'est écrasé en cas de changement des deux côtés. Mot de passe jamais envoyé. 615 tests |
| 25/12/2026 | S. S26 | **Fiches du reste** (B3, fin) : zones et Cartes (325, avec les récompenses permanentes de la campagne), 22 mécaniques, classes et ascendances, monnaies et clés ; niveau réglable sur la fiche d'une gemme ; liens entre toutes ces fiches. Mots officiels partout : Talent éminent, Talent charnière, Talent mineur. « Voir dans l'arbre » ne mène plus à un écran vide pour l'ascendance d'une autre classe. 628 tests |
| 25/12/2026 | S. S27 | **« Mon personnage »** (B4, B5) : une page du wiki qui part du build ouvert, ou d'une classe, d'une ascendance, d'une arme et d'un niveau au choix, et montre ce qui lui va, acte par acte : récompenses à ne pas rater, gemmes, bases, Uniques, Talents. Chaque objet dit à partir de quelle zone il tombe. Niveau des Gemmes de soutien corrigé d'après les fichiers du jeu. La Liche abyssale montre enfin ses propres Talents. 637 tests |
| 25/12/2026 | S. S28 | **Ponts entre le wiki et les builds** (B6) : sur chaque fiche, « Sur votre build » dit où va l'objet, la gemme, l'Augmentation, le Talent à instiller ou l'ascendance, et ce qu'il remplace, puis le met en place et montre le résultat. L'équipement, les gemmes, l'arbre et la page Personnage mènent en retour au wiki. 646 tests |
| 25/12/2026 | Clôture | **Tout est en ligne** (`main` = 215ffb1) : version téléphone, comptes, carte de l'arbre comme en jeu, recettes de Délire, Uniques à améliorer, et tout le wiki de S24 à S28. Vérifié sur le vrai site. |
| 26/12/2026 | S. S30 | **Builds évolutifs**, demandés par l'utilisateur : un seul build de l'Acte 1 à la fin de jeu, avec ses étapes, à côté des builds uniques qui ne changent pas. Page « Vos étapes », préparation automatique des étapes d'avant, outil d'IA, aller-retour avec Path of Building, envoi dans le jeu en un seul fichier (niveaux non vérifiés en jeu). 673 tests |
| 26/12/2026 | S. S31 | **Prix du marché par ligue**, demandés par l'utilisateur : prix estimé des Uniques (poe.ninja, 16 ligues), lien de recherche déjà rempli vers le marché officiel pour les autres objets, total de l'équipement, outil d'IA `prix_marche`. Aucun appel programmé au marché officiel (interdit par GGG). 683 tests |
| 26/12/2026 | S. S32 | **Le lien de l'IA est celui du compte du site**, demandé par l'utilisateur : un seul lien pour tous ses appareils, le lien déjà donné est repris, l'IA travaille sur la page regardée en dernier. En ligne le jour même (`main` = 68e7113), contrôlé sur le vrai site. 692 tests |
| 26/12/2026 | S. S33 | **Un essai dans chaque build, et cinq versions**, demandés par l'utilisateur : une copie rangée avec le build, où tout se modifie sans qu'il change, avec l'écart affiché en continu, une page « Comparer » et un outil d'IA (`essai_build`) ; un essai réussi devient une nouvelle version. En ligne le jour même (`main` = ba9074b), contrôlé sur le vrai site. 714 tests |
| 26/12/2026 | S. S34 | **Le labo**, demandé par l'utilisateur après essai de S33 : l'essai d'un build s'appelle son labo, l'original le build principal, et un seul bouton du menu passe de l'un à l'autre. Le menu montre le nom du build ouvert et ses versions sous « Mes builds ». Outil d'IA renommé `labo_build`. En ligne le jour même avec S35. 716 tests |
| 26/12/2026 | S. S35 | **« Mettre à jour » un personnage importé**, demandé par l'utilisateur : un bouton en haut du build reprend le personnage tel que Path of Building vient de le recevoir, ou l'ouvre et attend. Accès direct au compte toujours fermé par Path of Exile. Réimport des builds évolutifs corrigé (toutes les étapes). En ligne le jour même (`main` = fb0b202), contrôlé sur le vrai site. 720 tests |
| 26/12/2026 | S. S36 | **Import sur le site corrigé**, signalé par l'utilisateur : le personnage n'arrivait pas s'il avait été enregistré avant l'ouverture ou le rechargement de la page, et rien ne disait que « Save » manquait. Dossier à relier en premier, personnage récent proposé, deux personnages au même nom de fichier séparés. En ligne le jour même (`main` = 2b80ddf), contrôlé sur le vrai site. 720 tests |
| 27/12/2026 | S. S37 | **Recherche intelligente, annexes, écrire à l'IA**, demandés par l'utilisateur : dans le wiki, des questions qui mènent aux articles ; un build a son principal et cinq annexes (i à v) ; un onglet de la page Notes envoie une question à Claude avec tout le build et reçoit sa réponse. Rôle des gemmes lisible en entier, prix du marché dans la monnaie de vente et nom anglais à copier. En ligne le jour même (`main` = d71e6cb), contrôlé sur le vrai site. 740 tests |
| 29/12/2026 | S. S39 | **Le marché**, quatrième espace, demandé par l'utilisateur : le prix de chaque objet en Orbes divins, du chaos et exaltés, ligue par ligue, avec sa semaine ; une recherche, douze rayons, et « Voir sur le marché » depuis le wiki. Prix de poe.ninja. 750 tests |
| 29/12/2026 | S. S40 | **« Améliorer cet objet »** dans le wiki, demandé par l'utilisateur : pour chaque base et chaque Unique, ses Châsses, sa Qualité, son niveau, ce qu'on utilise dessus et combien de fois, dans quel ordre, et pourquoi le jeu refuse ; « Bien l'utiliser » pour les monnaies, « Améliorer cette gemme » pour les gemmes. 761 tests |
| 30/12/2026 | S. S41 | **« Pourquoi ce chiffre ? »**, demandé par l'utilisateur : à côté des dégâts d'une aptitude, une fenêtre qui les explique en quelques phrases, puis montre ce que chaque soutien, objet, passif et autre aptitude apporte vraiment. 765 tests |
