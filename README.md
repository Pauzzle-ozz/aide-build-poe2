# Aide Build PoE2

Outil **local** et **entièrement en français** pour préparer ses builds Path of Exile 2, avec une interface
qui reprend les menus du jeu (arbre passif, équipement, gemmes, personnage) et un **serveur MCP** qui permet
à votre IA (Claude, ChatGPT, Gemini…) de lire vos builds, chercher dans les données du jeu, modifier le build et piloter l'interface en direct.

## Télécharger et lancer (Windows)

**1. Installer Node.js** (une seule fois)
Allez sur [nodejs.org](https://nodejs.org), cliquez sur le bouton de téléchargement (version « LTS »), ouvrez le
fichier téléchargé et cliquez sur « Suivant » jusqu'au bout, sans rien changer.

**2. Télécharger l'outil**
En haut de cette page GitHub, cliquez sur le bouton vert **« <> Code »**, puis sur **« Download ZIP »**.

**3. Décompresser**
Dans votre dossier Téléchargements, faites un clic droit sur `aide-build-poe2-main.zip` → **« Extraire tout… »** →
**« Extraire »**. Vous pouvez ensuite déplacer le dossier obtenu où vous voulez (sur le Bureau, par exemple).

**4. Lancer**
Ouvrez le dossier `aide-build-poe2-main` (s'il en contient un autre du même nom, ouvrez-le aussi), puis double-cliquez
sur **`lancer`**.
- La première fois, il installe ce qu'il faut (1 à 2 minutes), puis l'outil s'ouvre dans votre navigateur.
- Si Windows affiche « Windows a protégé votre ordinateur » : cliquez sur **« Informations complémentaires »**, puis
  sur **« Exécuter quand même »**.
- Pour arrêter l'outil, fermez la fenêtre noire. Pour le rouvrir, double-cliquez à nouveau sur `lancer`.
- Si une ancienne version tourne encore en arrière-plan (démarrée par votre IA, par exemple), `lancer` la remplace.

**Mettre à jour** : refaites les étapes 2 à 4, puis copiez le dossier `builds` de l'ancien dossier dans le nouveau pour
garder vos builds.

*Avec Git (pour les habitués)* : `git clone https://github.com/Pauzzle-ozz/aide-build-poe2.git`, puis `git pull`
pour mettre à jour.

## Régénérer les données (après une mise à jour du jeu)

Les données du jeu sont déjà incluses. Sans `lancer.bat` : `npm install` puis `npm start` et ouvrir
http://localhost:4747.

L'ancienne chaîne de la 0.5 (`npm run data`) est désactivée : les données 1.0 viennent de `npm run donnees`, qui lit
l'export du jeu ci-dessous. Suite du chantier (atelier de build, wiki) : [docs/plan-1.0/](docs/plan-1.0/SESSIONS.md).

### Mettre à jour les données du jeu après un patch

Les données viennent **des fichiers du jeu installé** (source officielle, textes anglais et français). Il faut
Path of Exile 2 installé avec **Steam** (le client autonome n'est pas pris en charge), et Path of Building pour les
positions de l'arbre et les images : `npm run setup` le télécharge la première fois (`npm run setup -- --update` le met à jour).

1. Laissez Steam installer la mise à jour, puis **lancez le jeu une fois** (jusqu'à l'écran de connexion suffit) :
   c'est ce qui écrit le numéro de version (« 1.0.1 ») dans le journal du jeu. Si vous l'oubliez, `npm run jeu -- --libelle 1.0.1`
   donne ce nom à l'export sans rien relire.
2. Dans le dossier de l'outil :

   ```bash
   npm run jeu      # ~1 minute : exporte toutes les tables (EN + FR) et les fichiers utiles du jeu
   npm run donnees  # quelques secondes : régénère data/ (arbre, gemmes, objets, glossaire) et data/meta.json
   npm run donnees -- calcul  # ~30 secondes (Python 3) : données du moteur de calcul, lues avec Path of Building
   npm test         # vérifie que tout se lit et que data/ est à jour
   ```

   L'export va dans `sources/jeu-<version>/` (~450 Mo, jamais publié) et son dossier est noté dans
   `sources/jeu-courant.txt`. Un ancien export n'est remplacé qu'à la fin, si tout s'est bien passé.
3. Si la commande signale des tables illisibles (le patch a changé leur format) :
   `npm run jeu -- --schema-recent` télécharge le dernier schéma communautaire des tables
   ([dat-schema](https://github.com/poe-tool-dev/dat-schema)), vérifie qu'il lit les tables utilisées, puis remplace
   la copie gardée dans `scripts/data/jeu/schema.json`. S'il ne les lit pas encore, attendre sa mise à jour (souvent
   quelques jours après un patch).

Jeu installé ailleurs que dans la bibliothèque Steam par défaut : la commande cherche aussi dans les autres
bibliothèques Steam ; sinon, indiquez le dossier avec la variable `POE2_DIR` (PowerShell :
`$env:POE2_DIR = "D:\SteamLibrary\steamapps\common\Path of Exile 2"; npm run jeu`).

## Ce que fait l'interface

L'outil a quatre espaces, séparés dans le menu :

- **Votre build** : le personnage importé du jeu, ou le build qu'on crée. Votre arbre passif, votre équipement, vos gemmes, votre
  personnage, vos dégâts, vos notes. À la création, on choisit un **build évolutif** (un seul build avec ses étapes, de l'Acte 1 à la
  fin de jeu) ou un **build unique** (un seul état). Passer de l'un à l'autre fait toujours une copie. Chaque build a son **labo**, une copie
  où l'on change tout sans qu'il bouge, et jusqu'à cinq **annexes** (i, ii, iii, iv, v) à côté du principal. Le menu montre toujours le nom du build ouvert, sous « Mes builds ».
- **Bac à sable** : les mêmes pages, libres : n'importe quelle classe, n'importe quel équipement, à fabriquer comme on veut. Rien n'y
  touche à un build.
- **Wiki** : tous les passifs, gemmes, uniques, bases, affixes (avec leurs Paliers), objets d'artisanat et Augmentations, avec la façon de les obtenir.
  Sur la fiche d'un objet, « Améliorer cet objet » : combien d'Orbes d'artificier il accepte, sa Qualité, le niveau d'objet à viser, ce qu'on utilise dessus
  et combien de fois, dans quel ordre, et pourquoi le jeu refuse. Une monnaie a « Bien l'utiliser », une gemme « Améliorer cette gemme ».
- **Marché** : le prix de chaque objet en ce moment, en Orbes divins, du chaos et exaltés, ligue par ligue, avec ce qu'il a fait en sept jours. Une recherche, douze
  rayons (monnaies, Essences, Runes, gemmes, Uniques…), et depuis chaque fiche du wiki, « Voir sur le marché ». Prix de poe.ninja, relus toutes les dix minutes.

Chaque page a sa propre adresse (« retour » du navigateur marche) ; hors de l'arbre, celui-ci se range en miniature dans le menu.

Sur téléphone, le site prend une autre forme, faite pour le doigt : six endroits en bas de l'écran (Accueil, Mon build, Bac à sable, Wiki, Marché, Menu),
un écran à la fois, et le bouton « retour » qui ferme ce qui est ouvert.

| Raccourci | Page |
|---|---|
| `M` | Mes builds, l'accueil : reprendre le build ouvert, en ouvrir un autre, en créer un en trois choix (classe, ascendance, évolutif ou unique), importer, sauvegarder |
| `E` | Vos étapes, pour un build évolutif : le chemin de l'Acte 1 à la fin de jeu, et pour chaque étape les passifs, gemmes et objets qui changent, les récompenses de quête d'ici là et vos conseils. L'outil sait préparer les étapes d'avant à partir d'une étape remplie |
| `P` / `Échap` | Arbre passif : glisser pour se déplacer, molette pour zoomer, survol = aperçu du chemin et du coût, clic = allouer / retirer, clic droit sur un nœud d'attribut attribué = Force / Dextérité / Intelligence, sur un autre = garder sa carte ouverte, passif caché = les étapes exactes pour le débloquer, barre de recherche (anneaux jaunes comme en jeu) |
| `I` | Équipement, disposé comme l'inventaire du jeu : une case vide propose quoi y mettre ; éditeur d'objets avec seulement les affixes, les Paliers, les runes et les effets de corruption possibles ; « Comment le fabriquer » : les objets d'artisanat qu'il faut pour obtenir l'objet voulu, et dans quel ordre ; ce que chaque objet apporte aux dégâts ; prix des Uniques dans la monnaie où ils se vendent, dans la ligue choisie, et nom anglais prêt à coller sur le marché officiel ; objet copié dans le jeu (Ctrl+C) à coller avec Ctrl+V ; joyaux de l'arbre et des objets. Après l'import d'un personnage, son équipement du jeu ne se modifie pas : on en essaie d'autres dans le labo du build, comparés à ceux du build principal |
| `G` | Gemmes : les aptitudes du build, celle qu'on a choisie avec ses soutiens (5 au plus), ses dégâts comme sur la page Dégâts, et les soutiens possibles avec les dégâts que chacun ajoute, côte à côte. Aptitudes filtrées par classe (familles officielles du jeu), soutiens selon leur compatibilité réelle. L'aptitude que donne un objet ou un passif (baguettes, bâtons, sceptres, certains uniques…) y apparaît toute seule, et peut recevoir des soutiens |
| `C` | Personnage : attributs, Vie, Mana, Esprit, Bouclier d'énergie, Armure, Évasion, Blocage, Résistances, et ce que vous encaissez avant de mourir, calculés en direct ; un clic sur une valeur montre d'où elle vient (niveau, passifs, objets). Avec plusieurs Ensembles d'armes, celui qu'on tient se choisit en haut de l'écran et vaut sur toutes les pages. Tout part du personnage tel qu'il est : classe, ascendance, niveau, passifs, objets et aptitudes |
| `D` | Dégâts théoriques de chaque aptitude, Créatures et Totems compris : le chiffre, ce que vos Touches provoquent (Embrasement, Poison, Gel…), « D'où ça vient » étape par étape avec les passifs, objets et gemmes de chacune, ce que le calcul suppose (ennemi, conditions, Charges : tout se change), « Ce qui aiderait le plus », et un repère pour comparer deux états |
| (menu) | Comparer, dans le labo ou une annexe : les valeurs des deux côtés, ce qui change (passifs, gemmes, objets), et quoi faire de ces changements |
| `N` | Notes du build (Markdown), modifiées sur place ; le texte est gardé dans le brouillon dès qu'on quitte la page. Second onglet, **Écrire à l'IA** : une question sur le build part dans Claude avec tout ce qu'il contient, et la réponse revient dans l'onglet ; ce qu'elle change va dans une annexe |
| `W` | Wiki. Son accueil a une grande recherche dans tout le jeu à la fois, en français ou en anglais, et ses treize rubriques ; elle corrige les fautes de frappe et comprend les mots des joueurs (« shock », « crit », « vol de vie »). **Recherche intelligente** (`#/wiki/recherche-intelligente`) : pour qui ne sait pas quoi écrire, une question à la fois (« je cherche un Unique », « à porter où ? », « que donne-t-il ? »…), jusqu'aux articles ; les questions sont dans `src/core/wiki-arbre.mjs`. **Mon personnage** (`#/wiki/mon-personnage`) part du build ouvert, ou d'une classe, d'une ascendance, d'une arme et d'un niveau au choix, et montre ce qui lui va à ce moment du jeu : récompenses de l'acte, gemmes à graver, bases à porter, Uniques, Talents, et tout ce qui arrive dans l'acte. **Sur votre build** : la fiche d'un objet, d'une gemme, d'une Augmentation, d'un Talent à instiller ou d'une ascendance dit où il irait dans le build ouvert et ce qu'il remplacerait, puis le met en place (ou l'essaie dans le bac à sable) ; l'équipement, les gemmes et l'arbre mènent en retour à leurs fiches. Chaque rubrique a ses filtres : type d'objet, acte ou niveau, attributs, étiquettes, thème. Chaque fiche a son adresse (`#/wiki/gemmes/…`) : elle s'ouvre dans un autre onglet et se garde en favori. Une rubrique est rangée par personnage : choisissez une classe (portraits en haut) et tout est trié pour elle, avec un sommaire cliquable. **Passifs** : ses ascendances, puis l'arbre commun trié par distance depuis son départ (et par thème). **Gemmes** : sa famille officielle par palier (aptitudes 1→13, esprit 4→14), ses aptitudes d'ascendance, puis les soutiens communs par couleur et palier. **Affixes** : chaque affixe du jeu, avec ses Paliers sur chaque type d'objet, le niveau d'objet demandé et ce qui permet de l'avoir ; la fiche d'une base donne l'inverse, tous les affixes qu'elle peut avoir. **Artisanat** : orbes, Essences, Présages, os, Catalyseurs…, ce que chacun fait, ce qu'il garantit selon l'objet et comment l'obtenir. **Recettes de Délire** : tout ce que donnent les Émotions liquides ; cliquez sur celles que vous avez pour voir les Talents éminents qu'elles instillent sur une amulette (18 n'existent que là) et ce qu'elles font sur un joyau. **Uniques à améliorer** : les échanges secrets et l'Enclume de Vérisium, avec la Carte, les étapes, et si l'objet doit être équipé ou seulement dans l'inventaire. **Uniques / Bases** : ses armes, les armures adaptées à ses attributs (par emplacement et type de défense, triées par niveau), puis bijoux, flacons et charmes communs, et enfin les autres armes |
| `T` | Marché (`#/marche`) : ce que vaut un Orbe divin, les prix d'un rayon, et la fiche d'un objet : son prix dans les trois monnaies, sa semaine, ses autres niveaux, raretés ou bases, et le nom anglais à coller sur le marché officiel. Un objet Rare n'a pas de cours : son prix dépend de ses affixes |
| `H` | Aide + branchement de votre IA |

**Importer mon personnage** (page Mes builds) : l'outil ouvre [Path of Building PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases),
montre les boutons à y cliquer, puis ouvre le personnage dès que Path of Building l'a reçu. Ensuite, le bouton **Mettre à jour**, en haut de ce build, le reprend tel qu'il est
devenu : d'un clic si Path of Building vient de le recevoir (le bouton s'allume), sinon il l'ouvre et attend. Le nom et les notes restent, et rien
n'est enregistré avant « Valider ». Un code, un fichier ou un lien (pobb.in, poe.ninja) marche aussi. **Envoyer dans le jeu** écrit le build pour le
Planificateur de Build du jeu (`Documents/My Games/Path of Exile 2/BuildPlanner`) : un guide affiché en jeu, qui ne place
aucun point. Sur le site, le personnage doit être enregistré dans Path of Building (bouton « Save ») : le navigateur lit un dossier choisi une fois (Chrome, Edge) et le fichier du jeu se télécharge.

**Valeurs en direct** : dégâts de l'aptitude choisie, Vie, Bouclier d'énergie, Mana et Résistances restent en haut de l'écran. Pointer un passif ou un objet montre
ce qu'il changerait (« +12 Vie »), sous le chiffre concerné et dans sa carte. Les effets que le calcul ne connaît pas encore
sont nommés dans la page Personnage.

Menu du build (son nom, en haut) : créer, dupliquer, renommer, supprimer, exporter un code Path of Building.

Les builds sont de simples fichiers JSON dans `builds/`. Avec un compte (page « Créer un profil » : un pseudo et un mot de passe, sans
adresse mail), les builds enregistrés sont aussi sur le site, et sur tous les appareils où l'on se connecte.

**Valider** (en haut à droite) : les modifications d'un build enregistré sont écrites dans un brouillon
(`builds/_brouillon-<id>.json`) et non dans le build lui-même. On peut quitter le build et revenir sans rien perdre ni rien changer :
« Valider » enregistre le brouillon, « Annuler » le supprime. La liste des builds signale ceux qui ont des modifications non validées.

**Termes soulignés** : partout où un texte du jeu s'affiche (notes, arbre, gemmes, équipement, personnage, wiki),
les termes officiels sont soulignés comme en jeu, avec leur définition officielle au survol (glossaire `data/glossary.json`,
tiré des fichiers du jeu) ; un clic sur le mot la garde ouverte. Les noms de gemmes, passifs et uniques ouvrent leur fiche. Dans une
définition, un clic sur un mot souligné ouvre le sien (avec « ← retour »).

**Infobulles « cartes »** (arbre, équipement, gemmes) : elles s'ouvrent quand la souris se pose et se ferment dès qu'elle repart. La
souris passe au travers. Dans l'arbre, la carte ressemble à celle du jeu et se pose au-dessus du talent ; dans les pages Gemmes et
Équipement elle se colle au bord de la colonne. Un clic droit épingle la carte pour lire ses mots soulignés et son nom anglais ; un clic en dehors ou
Échap la ferme (ce clic-là ne fait rien d'autre).

**Définitions à côté des cartes épinglées** : survol d'un mot souligné = aperçu ; clic = définition gardée ouverte, en colonne à côté de la
carte. Un clic dans une définition ouvre la suivante en dessous ; un clic sur un autre mot de la carte remplace toute la série.

**FR / EN** (en bas du menu) : bascule les textes du jeu en anglais officiel (passifs, gemmes, objets, définitions, noms de
classes) ; l'interface de l'outil reste en français. Les textes anglais viennent aussi des fichiers du jeu.

**Labo** : sous le nom du build, dans le menu, un bouton « Principal | Labo » fait passer du **build principal** à son **labo**, une copie où l'on change
tout, équipement importé du jeu compris. On va de l'un à l'autre d'un clic, sur la même page et à la même étape ; dans le labo, tout passe au vert, et
l'écart avec le build principal s'affiche sous chaque valeur du haut. Un labo réussi s'enregistre comme **annexe** du build (cinq au plus,
numérotées i, ii, iii, iv, v, chacune avec son propre labo), ou remplace le build principal. Une rangée sous le nom du build passe du principal à
ses annexes. Votre IA peut y chercher des améliorations sans toucher au build. Un labo reste sur l'appareil où il est fait ; les annexes voyagent
avec le compte.

**Écrire à l'IA** (page Notes) : sur ordinateur, le bouton ouvre l'application Claude avec le message déjà écrit ; sur téléphone, il le copie.
L'IA lit la question et le build avec `lire_discussion`, répond avec `repondre_discussion`, et ne modifie qu'une annexe. Sans clé d'API : c'est
l'abonnement du joueur qui répond. Sur le site, une réponse donnée pendant que l'onglet dort l'attend sept jours au plus.

**Bac à sable** : un espace à part, avec ses propres pages. On y essaie l'arbre, les gemmes et l'équipement sans jamais modifier un build enregistré. Il est conservé à part (`builds/_bac-a-sable.json`), n'apparaît pas dans la liste des builds, peut recevoir une copie d'un build (« Copier un build ici ») ou une gemme, un unique ou une base du wiki, et peut être enregistré comme nouveau build.

## Brancher votre IA (MCP)

Le serveur MCP est le même pour toutes ; seul change l'endroit où le déclarer.

- **Claude Code** : ouvrez Claude Code dans ce dossier ; `.mcp.json` déclare déjà le serveur `aide-build-poe2`.
  Pour l'avoir depuis n'importe quel dossier :
  `claude mcp add --scope user aide-build-poe2 -- node "C:\Users\...\aide build poe2\src\mcp\server.mjs"`
- **Claude Desktop** (`claude_desktop_config.json`) et **Antigravity**, l'application de Google où travaille Gemini
  (`~/.gemini/config/mcp_config.json`) :
  ```json
  { "mcpServers": { "aide-build-poe2": { "command": "node", "args": ["C:\\...\\aide build poe2\\src\\mcp\\server.mjs"] } } }
  ```
- **Application ChatGPT sur ordinateur et Codex** (réglage partagé, `~/.codex/config.toml`) :
  `codex mcp add aide-build-poe2 -- node "C:\Users\...\aide build poe2\src\mcp\server.mjs"`

Le serveur MCP démarre tout seul le serveur local (port 4747) s'il ne tourne pas déjà.

Outils disponibles : `etat_outil`, `ouvrir_interface`, `lister_builds`, `creer_build`, `creer_annexe`, `labo_build`, `bac_a_sable`, `ouvrir_build`,
`lire_build`, `modifier_build`, `etapes_build`, `dupliquer_build`, `supprimer_build`, `rechercher_passifs`, `details_passif`,
`allouer_passifs`, `retirer_passifs`, `apercu_chemin`, `choisir_attributs`, `reinitialiser_arbre`,
`rechercher_gemmes`, `details_gemme`, `soutiens_compatibles` (règles de compatibilité de PoB + « une gemme par catégorie de soutien et par aptitude »), `ajouter_competence`, `modifier_competence`, `retirer_competence`,
`rechercher_objets`, `prix_marche`, `equiper_objet`, `retirer_objet`, `ecrire_notes`, `lire_discussion`, `repondre_discussion`, `importer_pob`, `exporter_pob`,
`valider_modifications`, `annuler_modifications`, `glossaire`, `verifier_texte`,
`naviguer_interface` (centrer / surligner / ouvrir une page) et `afficher_message` (encart signé du nom de l'IA dans l'interface).
Chacun dit s'il ne fait que lire ou s'il efface quelque chose (`src/mcp/annotations.mjs`) : les IA s'en servent pour savoir quand demander votre accord.

**Vocabulaire officiel** : les consignes du serveur MCP imposent à l'IA les termes du client français. `glossaire` donne
les termes officiels et leur définition (on peut chercher en anglais : « shock » → Électrocution). `verifier_texte` repère
le jargon et l'anglais (crit, AoE, buff, minion…). `ecrire_notes` lance cette vérification automatiquement et demande de
corriger avant de terminer. Les modifications faites par l'IA restent aussi en brouillon jusqu'à ce que vous cliquiez sur « Valider ».

Exemples : « Crée-moi un Titan orienté Fracas niveau 70 et explique la progression dans les notes »,
« Montre-moi dans l'arbre les Talents charnières utiles pour un build bouclier d'énergie ».

## Organisation du code

```
scripts/            génération des données (fichiers du jeu + PoB) et des images
  extract-assets.mjs  textures DDS du jeu -> atlas WebP (web/public/assets)
  build-data.mjs      ancienne chaîne 0.5 (désactivée)
  jeu.mjs             npm run jeu : export des fichiers du jeu installé -> sources/jeu-<version>/
  donnees.mjs         npm run donnees [-- arbre|gemmes|objets|glossaire|monde] : data/ 1.0 depuis l'export du jeu + PoB
                      (data/tree.mjs, gems.mjs, items.mjs + uniques.mjs + artisanat.mjs, glossary.mjs)
  calc/               npm run donnees -- calcul : fait lire tous les textes du jeu par PoB (data/calc/), refait les
                      résultats de référence (test/fixtures/calc/) ; comparer.mjs (stats) et banc-degats.mjs (dégâts)
                      affichent les écarts avec PoB
  setup.mjs           npm run setup : télécharge PoB, refait les images, les données (si export du jeu) et l'interface
  data/obtention*.mjs façon d'obtenir chaque objet (data/obtention.json) : tables du jeu + relevés de joueurs, signalés
  data/monde*.mjs     zones, mécaniques, monnaies et classes du wiki (data/monde.json) ; data/gem-valeurs.json (gems.mjs) : chaque gemme à chaque niveau
  data/ameliorations*.mjs Uniques à améliorer (data/ameliorations.json) : Enclume de Vérisium + échanges secrets relevés par des joueurs
  data/jeu/           lecture du jeu (index Steam, tables, descriptions de stats .csd, filtres) et de son export
src/core/           logique partagée navigateur / serveur : arbre, stats, modèle de build, opérations,
                    stockage des builds (build-store), routes de l'API (build-routes, search-routes),
                    conversion PoB, échanges (personnage de PoB, fichier du Planificateur du jeu), glossaire, texte des statistiques du jeu (stat-format) ; objets 1.0 :
                    items-logic (affixes, Paliers), items-model (objet en structure, infobulle, emplacements),
                    items-copie (lecture d'un objet copié en jeu ou depuis PoB),
                    items-editeur (rareté, base, affixes et Paliers modifiables, bases conseillées),
                    joyaux (Châsses de Joyau, rayon, passifs touchés), wiki-recherche (recherche dans tout le wiki, fautes et mots des joueurs), wiki-synonymes (table des mots des joueurs), wiki-filtres (filtres des rubriques), wiki-affixes (familles d'affixes et Paliers), wiki-fiches (liens entre les fiches d'objets), mon-personnage (ce qui va à une classe, une arme et un niveau), ponts (d'une fiche du wiki au build : où va l'objet, ce qu'il remplace), ameliorations (Uniques à améliorer), instillation (recettes de Délire), equipement (équipement du jeu, qui ne se modifie pas), ordres (attaques qu'on commande à une Créature),
                    artisanat (recette d'un objet : ce qu'il faut et dans quel ordre), obtention (où trouver un objet) ;
                    calc/ = moteur de calcul (modificateurs avec leur provenance, objets, personnage, défenses ;
                    fiche.mjs = valeurs affichées, écarts, « D'où ça vient » ; degats.mjs = dégâts au Toucher,
                    alterations.mjs = altérations et dégâts sur la durée, declenchements.mjs = aptitudes déclenchées,
                    creatures.mjs = Créatures, octroyees.mjs = aptitudes données par l'équipement et les passifs,
                    survie.mjs = ce que le personnage encaisse,
                    hypotheses.mjs = ennemi et conditions, fiche-degats.mjs = ce que montre la page Dégâts)
test/               npm test (node --test) ; les tests qui demandent le jeu ou son export sont sautés sans eux
src/server/         serveur local : Express, WebSocket temps réel, fichiers builds/*.json, dossiers de PoB et du jeu (echanges)
src/mcp/            outils MCP pour les IA (tools.mjs, annotations.mjs, guide.mjs = skill expert, partagés) ; server.mjs = serveur MCP local (stdio)
web/                interface React (Vite) ; web/src/web/ = version en ligne (builds dans le navigateur, relais vers l'IA)
cloudflare/         Worker de la version en ligne (serveur MCP, relais, comptes, skill embarqué) + code partagé avec functions/
functions/          fonctions Cloudflare Pages du site (icônes poe2db, liens PoB, transmission vers le Worker)
```

Mode développement (rechargement à chaud) : `npm run dev`.

## Version en ligne (Cloudflare)

Site : **https://aide-build-poe2.pages.dev**

`npm run build:web` construit dans `web/dist-web` une version sans serveur : l'API des builds tourne dans le
navigateur (mêmes routes que le serveur local) et **chaque visiteur garde ses builds dans son navigateur**
(localStorage), avec sauvegarde/restauration dans un fichier depuis « Mes builds ».

**Votre IA en ligne** : le bouton « Votre IA » donne un lien personnel secret
`https://aide-build-poe2.pages.dev/mcp/<jeton>`, sans autre connexion. Avec un compte, ce lien est celui du compte : le même sur tous les
appareils connectés. Sans compte, il est propre au navigateur, et le compte le reprend à la connexion s'il n'en a pas encore. Il est à ajouter dans Claude (connecteur personnalisé), ChatGPT
(application sur ordinateur, Codex, ou site selon l'abonnement) ou Antigravity pour Gemini. L'application Gemini, elle, n'accepte ces
liens qu'aux États-Unis et en anglais (page d'aide de Google, décembre 2026). La fenêtre du bouton donne les étapes (`web/src/components/ConnecterIA.jsx`).
Les outils sont ceux du serveur MCP local (`src/mcp/tools.mjs`) ; chaque appel est relayé par un Durable Object
(`SessionClaude`, un par lien, `cloudflare/relais.mjs`) vers une page du site, par WebSocket (`/relais/<jeton>`), et exécuté sur les builds
de ce navigateur. Le site doit donc rester ouvert sur un appareil pendant que l'IA travaille ; s'il l'est sur plusieurs, elle travaille sur la
page regardée en dernier, ou sur la suivante si celle-ci est en veille.
`functions/.well-known/` répond « rien ici » aux IA qui cherchent une page de connexion avant de se brancher.

**Comptes** : un pseudo et un mot de passe, sans adresse mail (`/comptes/<action>`, `cloudflare/comptes.mjs`). Chaque pseudo a son
Durable Object (`Compte`), qui garde ses builds enregistrés, le lien de son IA et une empreinte salée d'une clé tirée du mot de passe ; le mot de passe
lui-même ne quitte pas l'appareil. L'échange avec les appareils est dans `src/core/mon-compte.mjs`, partagé avec l'outil local
(`POE2_SITE` y change l'adresse du site, pour les essais). Un mot de passe oublié ne se retrouve pas.

**Skill expert** : l'outil MCP `guide_expert` (`src/mcp/guide.mjs`) donne à l'IA le contenu du skill
`.claude/skills/expert-build-poe2/` par morceaux, en local comme en ligne ; les consignes du serveur MCP lui
demandent de le consulter avant tout travail sur un build. Le site propose aussi le skill à télécharger
(`/expert-build-poe2.zip`, généré par `scripts/skill-zip.mjs`) pour l'importer dans Claude
(claude.ai/customize/skills) ou le ranger dans `~/.agents/skills`, que lisent l'application ChatGPT, Codex et Antigravity.

Deux projets Cloudflare, reliés au même dépôt GitHub (chaque `git push` sur `main` republie les deux) :

| Projet | Rôle | Réglages dans le tableau de bord |
|---|---|---|
| Pages `aide-build-poe2` | le site + `functions/` (icônes, liens PoB, transmission de `/mcp`, `/relais` et `/comptes`) ; configuration `wrangler.jsonc` | Build command `npm run build:web`, output `web/dist-web` |
| Worker `aide-build-poe2-claude` | serveur MCP, relais et comptes (`cloudflare/`), sans adresse publique, joint par la liaison de service `OUTILS` ; configuration `cloudflare/wrangler.jsonc` | Deploy command `npx wrangler deploy --config cloudflare/wrangler.jsonc` |

Les deux noms doivent rester différents (sinon la liaison de service du site boucle sur lui-même).
Test en local : `npm run build:web`, puis `npx wrangler dev --config cloudflare/wrangler.jsonc` et, dans un autre
terminal, `npx wrangler pages dev`.

## Traductions

Tout est affiché en français. Ordre de priorité : les textes officiels des fichiers du jeu, puis les traductions du projet (`scripts/data/traductions-maison.json`) pour ce que le jeu n'a pas encore traduit ; celles-ci sont signalées « Traduction non officielle » dans les infobulles, car le jeu affiche encore l'anglais. Dès que le jeu traduit un texte, c'est sa version qui est prise. `npm run donnees` écrit le rapport [docs/couverture-fr.md](docs/couverture-fr.md) : part de textes officiels, traductions du projet, et ce qui reste à traduire.

## Limites connues

- Les dégâts sont théoriques : tout ce qui touche est supposé toucher la même cible. Les Spectres et
  les Bêtes domptées demandent de choisir le monstre capturé (sans les modificateurs propres à une Bête rare). Quelques aptitudes
  déclenchées dont la fréquence n'est pas connue ne sont pas comptées. L'Écuyer est supposé utiliser toutes ses aptitudes. La page
  Dégâts nomme ce qui manque à chaque chiffre. Les défenses sont calculées, joyaux compris (sauf les Joyaux intemporels), sans les
  Flacons, les Charmes ni les effets temporaires des aptitudes.
- Environ 8 % des textes de la 1.0 ne sont pas encore traduits par le jeu (surtout le Maître d'armes, l'Ombre et les récompenses de quête) : l'outil en donne une traduction non officielle, signalée comme telle.

## Sources et crédits

- **Fichiers du jeu** (Path of Exile 2 1.0.1) : passifs, gemmes, objets, affixes, glossaire, en anglais et en français.
- [Path of Building Community — PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) : positions de l'arbre, liste des uniques, images.
- [poe2db.tw](https://poe2db.tw/fr/) : icônes des gemmes et des objets.
- API officielle du site d'échange (fr.pathofexile.com) : quelques noms d'uniques en français.
- [dat-schema](https://github.com/poe-tool-dev/dat-schema) : description des tables du jeu.
- [Kami Labs — guide débutant PoE2](https://kami-labs.fr/path-of-exile-2/guide-debutant-path-of-exile-2/) (lien dans l'aide).

Path of Exile 2 et ses images sont la propriété de Grinding Gear Games. Outil de fan non officiel, non affilié à Grinding Gear Games.
