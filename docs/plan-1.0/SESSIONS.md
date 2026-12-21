# Sessions de travail — passage à la 1.0

> ▶ **Prochaine session : S1 — Pipeline des fichiers du jeu** (Acte 2, étape 2.1)

**Pour l'utilisateur** : au début d'une session, dis simplement « **Session suivante** » (ou « lis le plan et fais la
suite »). Claude lit ce fichier, fait la session marquée ▶, puis te dit à la fin ce qui a été fait, ce que tu peux
vérifier et quelle est la suivante. Si une session est trop longue, elle s'arrête à un point propre et la suivante
la reprend (« S5 (suite) »).

Plan général et décisions : [PLAN.md](PLAN.md). Recherche : [recherche/](recherche/) (synthèse :
[09-synthese.md](recherche/09-synthese.md)).

---

## Protocole (pour Claude, à chaque session)

**Début**
1. Lire ce fichier → session marquée ▶ ; lire les règles de [PLAN.md](PLAN.md#règles-valables-pour-toutes-les-sessions)
   et les documents de la ligne « À lire » de la session (pas plus : le reste à la demande).
2. `git status` : se placer sur la branche de travail **`passage-1.0`** (la créer depuis `main` à S1). Le site en
   ligne reste en 0.5 sur `main` jusqu'à la fin de l'Acte 2 (S11). Si des fichiers ne sont pas commités, comprendre
   d'où ils viennent avant de toucher à quoi que ce soit.
3. À partir de S2 : comparer la version du jeu installé avec `data/meta.json`. Si le jeu a été mis à jour, relancer
   d'abord le pipeline (S1) et noter les différences dans le journal.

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

---

## Acte 2 — Mise à jour de l'outil (anglais d'abord, français gardé au passage, puis complété)

### S1 — Pipeline des fichiers du jeu (2.1)
- **À lire** : [01-fichiers-du-jeu.md](recherche/01-fichiers-du-jeu.md), [09-synthese.md](recherche/09-synthese.md)
  (modèle de données), scripts de [recherche/outils/](recherche/outils/).
- **À faire**
  - [ ] Créer la branche `passage-1.0`.
  - [ ] `pathofexile-dat` en dépendance de développement ; module `scripts/data/jeu/` : dossier du jeu (Steam par
        défaut, variable `POE2_DIR` sinon), index, schéma (copie gardée dans le dépôt), lecture des tables EN/FR.
  - [ ] Lecteur des descriptions de stats (`.csd`) : gabarits EN/FR, plages, fonctions de format (`negate`,
        `divide_by_one_hundred`, `per_minute_to_per_second`…).
  - [ ] Filtres communs (`[DNT]`, `[UNUSED]`, `PoEM_*`, zones de test) ; `data/meta.json` (version du jeu, du schéma,
        de PoB, date).
  - [ ] `npm test` (avec `node --test`) : tables lues, nombres de lignes, 10 descriptions de stats EN/FR comparées au
        jeu (dont celles de l'objet [Scie de ronces](recherche/exemples/objet-scie-de-ronces.txt)).
  - [ ] README : « mettre à jour les données après un patch » en une commande.
- **Terminé quand** : une commande régénère les données brutes du jeu, et les tests passent.
- **Ce que tu vérifies** : rien de visible sur le site ; je te montre le résumé de la commande.

### S2 — Arbre 1.0 : données et règles (2.2)
- **À lire** : [04-arbre-passif.md](recherche/04-arbre-passif.md).
- **À faire**
  - [ ] `scripts/data/tree.mjs` : arbre PoB `1_0` + textes du jeu (`PassiveSkills` EN/FR).
  - [ ] `src/core/tree-logic.mjs` : nœuds commutables par classe, nœuds de quête (avec choix), nœuds d'Ensemble
        d'armes, variantes, liaisons cachées, nœuds gratuits ; 3e Ensemble d'armes (Maître d'armes).
  - [ ] Tests : chemins, points comptés, nœuds de quête, Ensemble d'armes.
- **Terminé quand** : la logique de l'arbre passe tous les tests avec les données 1.0.
- **Ce que tu vérifies** : rien encore (l'interface vient en S3).

### S3 — Arbre 1.0 : interface (2.2)
- **À lire** : [04-arbre-passif.md](recherche/04-arbre-passif.md) (parties interface).
- **À faire**
  - [ ] 10 classes et 26 ascendances (portraits Duelliste et Ombre, ordre du jeu) ; images de l'arbre 1.0.
  - [ ] Affichage des nœuds de quête et d'Ensemble d'armes ; choix de l'Ensemble d'armes I / II / III.
  - [ ] Rayons des châsses de joyaux 1.0.
- **Terminé quand** : on peut faire un arbre 1.0 complet dans l'interface, sur ordinateur et téléphone.
- **Ce que tu vérifies** : créer un Duelliste Maître d'armes, poser quelques passifs, changer d'Ensemble d'armes.

### S4 — Gemmes 1.0 (2.3)
- **À lire** : [05-gemmes.md](recherche/05-gemmes.md).
- **À faire**
  - [ ] `scripts/data/gems.mjs` depuis les tables (palier = `CraftingLevel`, familles par classe, valeurs par niveau).
  - [ ] `gems-logic.mjs` : compatibilité complète (les 1 740 couples refusés à tort), restriction d'arme, Lignage
        une fois par personnage, limite kalguurienne, +5 d'attribut par soutien.
  - [ ] Infobulles depuis les `.csd` ; `gem-classes.js`, `library-sections.js`, `SkillsPanel.jsx`.
- **Terminé quand** : toutes les gemmes 1.0 sont présentes et les règles testées.
- **Ce que tu vérifies** : chercher une gemme nouvelle de la 1.0, lui mettre des soutiens.

### S5 — Objets 1.0 : données (2.4)
- **À lire** : [06-objets.md](recherche/06-objets.md) § 1 à 5 et « Ce qu'il faudra changer ».
- **À faire**
  - [ ] `bases.json` (39 classes, libellés officiels : Bagues, Bocles, Foci, Fléaux d'armes, Pavois / Targes / Écus),
        `mods.json` (affixes, paliers, niveaux, étiquettes), `stat-texts.json`, `uniques.json` (PoB + noms FR du jeu),
        `socketables.json` (runes, cœurs d'âme, idoles…).
  - [ ] Calcul « affixes possibles sur cette base » et numéro de **Palier** (1 = meilleur), testés contre PoB et
        contre la Scie de ronces.
- **Terminé quand** : les fichiers d'objets sont générés, chacun < 25 Mio, et les contrôles passent.
- **Ce que tu vérifies** : rien de visible (l'interface vient en S6).

### S6 — Objets 1.0 : modèle et interface (2.4)
- **À lire** : [06-objets.md](recherche/06-objets.md) § 7 et « Ce qu'il faudra changer ».
- **À faire**
  - [ ] Objet enregistré **en structure** (base, niveau, rareté, identifiants des affixes et valeurs, runes…), en
        gardant la lecture de l'ancien format.
  - [ ] Nouveaux emplacements : Bague 3, Ensemble d'armes III, Charmes 4 à 6, et les autres de 06 § 1.3.
  - [ ] Réécrire `parseItemText` pour le texte copié du jeu 1.0 (FR + passages en anglais) ; la Scie de ronces
        doit être lue entièrement.
  - [ ] `ItemsPanel.jsx` ; outils MCP `rechercher_objets` et `equiper_objet`.
- **Terminé quand** : on peut coller un objet copié en jeu et l'équiper.
- **Ce que tu vérifies** : copier un objet en jeu (Ctrl+C), le coller dans l'outil, vérifier ses lignes.

### S7 — Glossaire, bibliothèque, outils MCP, Path of Building (2.5)
- **À lire** : [08-donnees-wiki.md](recherche/08-donnees-wiki.md) (glossaire), [02-sources.md](recherche/02-sources.md).
- **À faire**
  - [ ] Glossaire depuis `KeywordPopups` (liens entre définitions).
  - [ ] Bibliothèque et tous les outils MCP adaptés aux nouvelles données.
  - [ ] Import / export Path of Building 0.27 (format 1.0).
- **Terminé quand** : les outils MCP répondent avec les données 1.0, en local.
- **Ce que tu vérifies** : importer un build PoB 1.0 trouvé en ligne.

### S8 — Skill expert en 1.0 (2.5)
- **À lire** : [03-nouveautes-1.0.md](recherche/03-nouveautes-1.0.md), [07-mecaniques.md](recherche/07-mecaniques.md)
  (valeurs 1.0).
- **À faire**
  - [ ] Fiches régénérées ; fiches d'ascendances du Duelliste et de l'Ombre ; valeurs 1.0 (Saignement, Poison,
        Embrasement, Exposition…) ; études de cas 0.5 revues ou retirées.
  - [ ] Recopier les nouvelles fiches dans `src/mcp/guide.mjs` et `cloudflare/skill.mjs`.
- **Terminé quand** : le skill ne contient plus de valeur 0.5 fausse.
- **Ce que tu vérifies** : poser une question de build 1.0 à Claude.

### S9 — Migration des builds 0.5 (2.6)
- **À lire** : [04-arbre-passif.md](recherche/04-arbre-passif.md) (correspondance des nœuds),
  [05-gemmes.md](recherche/05-gemmes.md) (renommages).
- **À faire**
  - [ ] `src/core/migration.mjs` : nœuds gardés ou « à replacer », gemmes et objets renommés ou supprimés.
  - [ ] Rapport affiché à l'ouverture d'un ancien build (en local et en ligne).
- **Terminé quand** : tes builds 0.5 s'ouvrent sans erreur, avec la liste de ce qui a changé.
- **Ce que tu vérifies** : ouvrir un de tes anciens builds.

### S10 — Français (2.7)
- **À lire** : PLAN.md D2 ; [02-sources.md](recherche/02-sources.md) (couverture FR).
- **À faire**
  - [ ] Rapport de couverture (officiel / maison) ; traductions maison des manques, avec le vocabulaire officiel.
  - [ ] Marque « traduction non officielle » dans l'interface ; vérification des termes (`verifier_texte`).
- **Terminé quand** : tout s'affiche en français, et chaque texte maison est signalé.
- **Ce que tu vérifies** : parcourir l'arbre et les objets, repérer un texte mal traduit.

### S11 — Recette et mise en ligne de la 1.0 (2.8)
- **À faire**
  - [ ] Tous les tests ; outils MCP en local et en ligne ; `npm run build:web`, chaque fichier < 25 Mio.
  - [ ] Avec ton accord : fusion de `passage-1.0` dans `main` et push → le site passe en 1.0.
- **Terminé quand** : le site en ligne est en 1.0.
- **Ce que tu vérifies** : le site en ligne, sur ordinateur et téléphone.

---

## Acte 3 — Refonte

### A. Atelier de build complet

Le moteur se construit par étapes (v0 à v3, voir [07-mecaniques.md](recherche/07-mecaniques.md#étapes)), chacune
vérifiée contre PoB sur des builds de référence.

### S12 — Moteur v0 : modificateurs (A1)
- **À lire** : [07-mecaniques.md](recherche/07-mecaniques.md) § 1 et « Décision D1 : recommandation ».
- **À faire**
  - [ ] Table « stat → modificateurs » générée hors ligne avec PoB (`data/calc/`) ; base de modificateurs
        (BASE / INC / MORE / FLAG / OVERRIDE) dans `src/core/calc/`.
  - [ ] Rapport de couverture (≥ 85 % des lignes de passifs, ≥ 90 % des affixes) ; tests unitaires.
  - [ ] Banc de comparaison avec PoB (20 à 30 builds de référence).
- **Terminé quand** : chaque passif et affixe est traduit en modificateurs, avec un rapport de couverture.

### S13 — Moteur v1 : défenses (A1)
- **À faire** : Attributs, Vie, Mana, Bouclier d'énergie, Esprit, Résistances avec pénalité de zone, Armure,
  Évasion, Déviation, Blocage, régénération et Recharges. Écart avec PoB < 1 % sur les builds de référence.
- **Terminé quand** : les défenses de tous les builds de référence correspondent à PoB.

### S14 — Feuille de personnage en temps réel (A2)
- **À faire** : feuille comme l'écran Personnage du jeu ; écarts en direct quand on pointe ou touche un passif ou un
  objet (« +12 Vie, −3 % de Résistance au Feu »).
- **Ce que tu vérifies** : poser un passif de Vie et voir le total changer.

### S15 — Éditeur d'objets, partie 1 (A3)
- **À faire** : choisir base, niveau d'objet, rareté ; ajouter des affixes **seulement parmi ceux possibles** sur
  cette base (nombre max de préfixes et suffixes, paliers selon le niveau d'objet) ; qualité.
- **Ce que tu vérifies** : fabriquer une arme rare et voir les affixes proposés.

### S16 — Éditeur d'objets, partie 2 (A3)
- **À faire** : implicites, runes et autres objets à enchâsser, corruption ; un objet collé depuis le jeu devient
  modifiable ; écarts de statistiques avant / après.
- **Ce que tu vérifies** : coller un objet du jeu, changer une rune, voir l'effet.

### S17 — Ensembles d'armes (A4)
- **À faire** : Ensembles d'armes I / II (et III pour le Maître d'armes), leurs points de passif, statistiques
  par ensemble.
- **Ce que tu vérifies** : passer d'un ensemble à l'autre et voir les stats changer.

### S18 — Moteur v2 : dégâts au Toucher (A1)
- **À faire** : dégâts de l'aptitude principale : base de l'arme ou de l'aptitude, ajouts, conversion et gain,
  augmenté et davantage, Touches critiques, vitesse, Précision, résistances, pénétration, Exposition. Écart avec
  PoB < 1 %.

### S19 — Dégâts par aptitude et configuration (A5)
- **À faire** : dégâts de chaque aptitude du build ; configuration (ennemi, charges, conditions « si… »).
- **Ce que tu vérifies** : comparer deux soutiens sur une aptitude.

### S20 — Moteur v3 : Altérations et le reste (A1)
- **À faire** : Altérations (Embrasement, Saignement, Poison…), Étourdissement, points de vie effectifs et coup
  maximal, Créatures, Totems, déclenchements, uniques particuliers. Peut demander deux sessions.

### S21 — Interface de l'Atelier (A6)
- **À faire** : refonte des panneaux arbre, équipement, gemmes, personnage, autour de la feuille en temps réel.

### S22 — Recette et mise en ligne de l'Atelier
- **À faire** : tests, comparaison PoB finale, mise en ligne avec ton accord.

### B. Wiki

### S23 — Deux espaces : Atelier et Wiki (B1)
- **À faire** : navigation séparée ; données du wiki chargées seulement quand on l'ouvre, rubrique par rubrique.

### S24 — Recherche (B2)
- **À faire** : recherche FR / EN tolérante (accents, fautes, synonymes : « shock » → Électrocution), filtres (type,
  emplacement, niveau, attributs, classe, acte, étiquettes), résultats groupés.

### S25 — Fiches, partie 1 : objets (B3)
- **À faire** : bases, uniques, affixes avec le tableau des paliers, runes et objets à enchâsser, liens entre fiches.

### S26 — Fiches, partie 2 : le reste (B3)
- **À faire** : gemmes, passifs, ascendances, mécaniques, zones et actes, monnaies.

### S27 — « Mon personnage » et objets par acte (B4, B5)
- **À faire** : choisir classe, ascendance, niveau, arme → tout ce qui le concerne ; objets disponibles par acte et
  par niveau.

### S28 — Ponts entre Wiki et Atelier, mise en ligne (B6)
- **À faire** : « équiper », « ajouter au build », « voir dans l'arbre » ; recette et mise en ligne avec ton accord.

### Plus tard — tes idées (B7)
Les ajouter ici sous forme de sessions S29, S30… quand tu les donnes.

---

## Quand tu joues (vérifications utiles, à me donner à n'importe quelle session)

- Qualité maximale d'un objet : 20 % ou 50 % ?
- Total des Points de Talent d'Ensemble d'armes en fin de campagne.
- Ta classe et ton ascendance : pour comprendre pourquoi ton épée demande 109 Force (voir
  [06 § 7.3](recherche/06-objets.md)).
- Une copie (Ctrl+C) d'un **unique**, d'un objet **corrompu** ou **profané**.
