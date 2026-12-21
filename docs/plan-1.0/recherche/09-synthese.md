# 1.8 — Synthèse de l'Acte 1 et plan détaillé de l'Acte 2

*Étape 1.8 du [plan](../PLAN.md), faite le 21/12/2026. Résume les livrables 01 à 08 et fixe l'ordre de travail de
l'Acte 2.*

## Bilan de la recherche

| Livrable | Ce qu'on sait maintenant |
|---|---|
| [01 Fichiers du jeu](01-fichiers-du-jeu.md) | Lecture directe de l'installation Steam (1.0.0c) : 1 105 tables EN, 237 FR, descriptions de stats dans toutes les langues ; schéma communautaire à jour. |
| [02 Sources](02-sources.md) | Fichiers du jeu = référence ; PoB 0.27 pour positions de l'arbre, uniques et formules ; poe2db/API d'échange en contrôle. |
| [03 Nouveautés 1.0](03-nouveautes-1.0.md) | Sortie le 11/12/2026 ; Duelliste et Ombre ; 26 ascendances ; 6 actes sans Interludes ; arbre refondu ; 57 aptitudes, 84 soutiens nouveaux ; boucliers scindés ; qualité 50 % annoncée. |
| [04 Arbre](04-arbre-passif.md) | 5 443 nœuds ; nouveaux types (quête, ensemble d'armes, variantes, commutables par classe) ; 3e ensemble d'armes (Maître d'armes) ; migration délicate (386 nœuds changent d'effet sous le même identifiant). |
| [05 Gemmes](05-gemmes.md) | Tout est dans les tables (valeurs par niveau, compatibilité) ; palier = `CraftingLevel` ; familles Épée (Duelliste) et Dague & Piège (Ombre) ; 1 740 couples aptitude/soutien refusés à tort par l'outil actuel. |
| [06 Objets](06-objets.md) | 39 classes, 1 609 bases ; calcul des affixes possibles validé contre PoB (10/11) ; poids 0/1 seulement ; runes et cœurs d'âme ; uniques via PoB + noms FR du jeu ; 4 libellés FR faux dans l'outil actuel. |
| [07 Mécaniques](07-mecaniques.md) | Formules (base, défenses, dégâts) sourcées dans PoB ; pénalité de résistance par niveau de zone (0 → −60 %) ; recommandation D1 : moteur maison JS vérifié contre PoB. |
| [08 Wiki](08-donnees-wiki.md) | Campagne, fin de jeu, monnaies, monstres, glossaire avec liens, aides à la recherche : tout existe en FR officiel. |

## Décisions

| # | Décision | État |
|---|---|---|
| D1 | Moteur de calcul : moteur maison en JS, modèle de modificateurs de PoB, table stat → modificateurs générée hors ligne par PoB, vérification contre PoB | **décidé** le 21/12 (exigence : fidèle aux données du jeu) |
| D2 | Fichiers du jeu = source officielle ; anglais complet ; français du jeu (~96 %) ; reste traduit « maison » et signalé | **décidé** le 21/12 |
| D3 | Wiki : même application, deux espaces (« Atelier » et « Wiki »), données chargées à la demande par rubrique | **décidé** le 21/12 |

## Modèle de données cible (`data/`, généré par `npm run data`)

| Fichier | Contenu | Source | Taille estimée |
|---|---|---|---|
| `meta.json` | versions : client du jeu, schéma, PoB, date | — | < 1 Kio |
| `tree.json` | arbre 1.0 : positions, liaisons, types de nœuds, options par classe/variante/quête, textes EN/FR | PoB `1_0` + `PassiveSkills` | ~3-4 Mo |
| `gems.json` | gemmes : palier, familles, types, valeurs par niveau, compatibilité, disponibilité, infobulles EN/FR | tables gemmes + `.csd` | ~6 Mo (à découper si besoin) |
| `bases.json`, `mods.json`, `stat-texts.json`, `uniques.json`, `socketables.json` | objets (format de [06](06-objets.md)) | tables objets + `.csd` + PoB | ~2 Mo |
| `glossary.json` | glossaire du jeu, liens `[Id|texte]` | `KeywordPopups` | ~0,7 Mo |
| `areas.json` | actes, zones, niveaux, boss, pénalité de résistance | `WorldAreas`, `Acts`, `ResistancePenaltyPerAreaLevel` | < 0,5 Mo |
| `calc/*.json` (Acte 3) | stat → modificateurs, nœud → modificateurs, constantes | PoB hors ligne | quelques Mo |
| `scripts/data/traductions-manuelles.json` (existant, gardé) | textes sans FR officiel, traduits à la main, marqués « non officiel » | — | petit |

Règles communes : filtrer `[DNT]`, `[UNUSED]`, `PoEM_*` (Path of Exile Mobile), zones de test et contenus PoE1 ;
relier tout par **identifiant interne**, jamais par nom ; chaque fichier < 25 Mio (limite Cloudflare Pages).

## Plan détaillé de l'Acte 2

**Ordre anglais → français** (demande de l'utilisateur) : chaque étape construit d'abord les données **anglaises**
(référence complète) ; comme les textes FR officiels sont sur la même ligne des mêmes fichiers, chaque étape les
garde au passage, et l'étape 2.7 traite ce qui manque (traductions maison, rapport de couverture, vérifications).

| Étape | Contenu | Fichiers touchés | Dépend de |
|---|---|---|---|
| **2.1 Pipeline du jeu** | ajouter `pathofexile-dat` (dépendance de dev) ; commande `npm run jeu` → export dans `sources/jeu-<version>/` ; module `scripts/data/jeu/` : lecture de l'index Steam, schéma (copie gardée), tables, **lecteur des `.csd`** (descriptions de stats EN/FR + fonctions de format dans `src/core/stat-format.mjs`) ; filtres communs ; `meta.json` repris en 2.2 ; détail dans [SESSIONS S1](../SESSIONS.md) | `scripts/`, `package.json`, `README.md` | — |
| **2.2 Arbre 1.0** | arbre `1_0` ; textes du jeu ; nœuds commutables par classe, de quête (avec choix), d'ensemble d'armes, variantes, liaisons cachées ; 10 classes (portraits Duelliste, Ombre) ; 3 ensembles d'armes ; rayons de joyaux 1.0 | `scripts/data/tree.mjs`, `src/core/tree-logic.mjs`, `TreeView.jsx`, `build-model.mjs`, images | 2.1 |
| **2.3 Gemmes 1.0** | gemmes depuis les tables (palier = `CraftingLevel`, familles multiples) ; règles complètes (`canSupport` avec Créatures et types ajoutés, restriction d'arme, Lignage unique, limite kalguurienne, +5 d'attribut par soutien) ; infobulles depuis les `.csd` | `scripts/data/gems.mjs`, `gems-logic.mjs`, `gem-classes.js`, `library-sections.js`, `SkillsPanel.jsx` | 2.1 |
| **2.4 Objets 1.0** | 39 classes et libellés officiels ; bases, mods, augmentations, uniques ; nouveaux emplacements (Bague 3, ensemble 3, Charmes 4-6, membres, Pièces) ; **objet stocké en structure** (base, niveau, Id des mods) en gardant la lecture de l'ancien format | `scripts/data/items.mjs` (+ `mods.mjs`, `stat-texts.mjs`), `items-text.mjs`, `build-model.mjs`, `ops.mjs`, `ItemsPanel.jsx` | 2.1 |
| **2.5 Le reste** | glossaire depuis `KeywordPopups` ; bibliothèque ; outils MCP (recherche/équipement selon le nouveau modèle) ; import/export PoB 0.27 ; skill expert (fiches régénérées, valeurs 1.0 : Saignement, Poison, Embrasement, Exposition…, études de cas revues) | `scripts/data/glossary.mjs`, `src/mcp/`, `src/core/pob.mjs`, `.claude/skills/expert-build-poe2/` | 2.2-2.4 |
| **2.6 Migration des builds 0.5** | nœuds : même identifiant + même nom → gardés, sinon listés « à replacer » ; gemmes par identifiant interne (renommées gardées, supprimées signalées) ; bases et uniques renommés ; rapport affiché à l'ouverture d'un ancien build | `src/core/` (nouveau `migration.mjs`), interface | 2.2-2.4 |
| **2.7 Français** | couverture FR officielle mesurée ; traductions maison des manques (vocabulaire officiel) marquées « non officiel » dans l'interface ; vérification des termes (glossaire, `verifier_texte`) ; rapport | `scripts/data/`, `scripts/data/traductions-manuelles.json`, interface | 2.2-2.5 |
| **2.8 Recette et mise en ligne** | tests (arbre, gemmes, objets, migration, MCP local et en ligne) ; build web < 25 Mio par fichier ; commit + push (accord de l'utilisateur) | — | tout |

Découpage en sessions : voir le [plan de sessions](../SESSIONS.md) (S1 à S11 pour l'Acte 2 ; les étapes les plus
grosses — arbre, objets, 2.5 — sont coupées en deux sessions).

## À vérifier en jeu (quand l'occasion se présente)

Ces points ne se tranchent pas avec les données seules :
1. ~~Copier un objet en jeu et le coller~~ — ✅ **fait le 21/12** avec un rare à runes ([06 § 7](06-objets.md#7-texte-copié-depuis-le-jeu--vérifié-sur-un-vrai-objet-21122026)) :
   format relevé, formules de dégâts et paliers confirmés, l'import actuel ne lit pas ce format. Encore utile : un
   unique, un objet corrompu ou profané. **Nouveau** : les prérequis d'attributs affichés incluent les modificateurs
   du personnage (109 / 78 au lieu de 52 / 37) — lesquels ?
2. Qualité maximale d'un objet : 20 % (données) ou 50 % (notes de version) ?
3. Total des Points de Talent d'Ensemble d'armes en fin de campagne : 26 (somme brute) ou moins ?
4. La pénalité de résistance affichée suit-elle la zone où l'on se trouve ou la progression ?

## Risques

- **Nouveau patch** (1.0.1…) pendant l'Acte 2 : le pipeline 2.1 doit permettre de tout régénérer en une commande ;
  vérifier la version du schéma à chaque fois.
- **Textes FR manquants** dans le client (aptitudes du Duelliste/de l'Ombre, Maître d'armes) : ils arriveront avec
  les patchs ; le rapport de 2.7 dira quoi retraduire.
- **Builds des utilisateurs en ligne** (stockés dans leur navigateur) : la migration 2.6 doit tourner aussi dans la
  version en ligne (code dans `src/core/`).
