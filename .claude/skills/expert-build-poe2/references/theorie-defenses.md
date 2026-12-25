# Théorie : défenses (PoE2, 1.0)

Sources : glossaire du jeu 1.0 (outil `glossaire`), fichiers du jeu 1.0.1 (table de pénalité de résistance,
récompenses de quête de l'arbre), code PoB PoE2 0.27 (`CalcDefence.lua`), notes de patch 1.0. Les formules
d'Armure, d'Évasion, de Déviation, de Blocage et de Bouclier d'énergie n'ont **pas** changé en 1.0.
Principe : **aucune couche ne suffit seule**. Un build doit répondre aux trois menaces — gros coups physiques,
dégâts élémentaires/chaos, altérations et dégâts sur la durée — avec mitigation + réserve + récupération.

## Sommaire
1. Résistances
2. Armure
3. Évasion et Déviation
4. Bouclier d'énergie et Recharge de Vie
5. Blocage
6. Réserves particulières : Sauvegarde runique, Mana (L'Esprit dépasse la Matière), débordement, transferts de dégâts
7. Seuils (Étourdissement, Altération) et altérations subies
8. Récupération : Drain, Recouvrement, régénération, flacons, Charmes
9. Talents charnières défensifs
10. Valeurs repères par palier
11. Diagnostiquer « je meurs »

---

## 1. Résistances

- Maximum de base **75 %**, plafond absolu 90 % (« +X % à la Résistance maximale »). Le négatif augmente les
  dégâts subis (passer de 75 % à 50 % **double** les dégâts élémentaires subis).
- **Pénalité de résistance élémentaire selon le niveau de la zone** (table du jeu 1.0, même échelle que PoB) :

| Niveau de zone | Pénalité (Feu, Froid, Foudre) | Moment |
|---|---|---|
| 1 à 15 | 0 % | Acte 1 |
| 16 à 32 | −10 % | Acte 2 |
| 33 à 44 | −20 % | Acte 3 |
| 45 à 53 | −30 % | fin de l'Acte 3, Acte 4 |
| 54 à 59 | −40 % | Acte 5 |
| 60 à 64 | −50 % | fin de l'Acte 5, Acte 6 |
| 65 et plus | **−60 %** | fin de jeu |

  La Résistance au Chaos n'a pas de pénalité. (Les fichiers contiennent aussi une ligne « −30 % à l'Acte 3 » :
  c'est un reste de Path of Exile Mobile, ni appliqué par PoB ni cohérent avec la table — ne pas en tenir compte.)
- **Bonus de résistance de la campagne (1.0)** : passifs de quête de l'arbre (à allouer, voir
  `progression.md`, qui donne aussi leur nom anglais) — +10 % Froid (« Tête du Loup de l'hiver », Acte 1),
  +10 % Foudre (« Sœurs de Garukhan », Acte 2), +10 % Feu (« Le Noyau de flammes », Acte 3), trois Tatouages de
  l'Acte 4 au choix +5 % d'une résistance **ou** +5 d'un attribut, +5 % à toutes les Résistances élémentaires (« Bénédiction de
  Vorana », Marcheroi) ; hors arbre, +5 % de Résistance au Chaos.
  Soit **jusqu'à +20 % par élément**. En fin de jeu il faut ~**135 %** brut par élément pour être à 75 % →
  **~115 à 120 % sur l'équipement** selon le choix des Tatouages.
- Objectifs : ≥ 30 % pendant la campagne (plus contre les boss d'un élément précis) ; **75 % élémentaire avant les
  premières cartes** ; chaos qui monte progressivement (viser positif dès les cartes moyennes, 30-75 % en fin de
  jeu, ou Inoculation du Chaos). La Résistance excédentaire protège des malédictions et réductions ennemies.

## 2. Armure

- Réduction des dégâts physiques d'une Touche = **A / (A + 10 × D)** (PoB `ArmourRatio = 10`), plafond **90 %**.
  Exemple : 10 000 d'armure vs coup de 1 000 → 50 % ; vs coup de 5 000 → 16,7 %. **Forte contre les petits coups,
  faible contre les gros.** Par défaut, elle ne s'applique qu'aux dégâts physiques.
- « X % de l'Armure s'applique aussi aux Dégâts élémentaires » (« Enseignement de Rakiata », choix de la récompense
  de quête « Enseignement karui » de l'Acte 4 : 15 % ; soutien Réfraction I : 20 % au Toucher via Armure réfractaire ; objets) : rend l'armure utile contre
  l'élémentaire (cœur des builds Titan et Mur de bouclier).
- Réflexes de fer : convertit tout le Score d'Évasion en Armure.
- Qualité maximale des objets : **50 %** en 1.0 (40 % avant) → davantage de défenses sur l'équipement.

## 3. Évasion et Déviation

- **Évasion** : fonctionne contre **toutes les Touches** (attaques, sorts, zones), **sauf** les attaques de boss
  signalées par un flash rouge. Chance d'être touché (PoB) ≈ 1 − 0,95 × E / (E + 4 × Précision ennemie), évasion
  plafonnée à 95 %. Ne protège pas des DoT.
- **Déviation** : jet séparé de l'évasion ; **une Touche Déviée perd 40 % de ses dégâts** (glossaire) ; chance
  plafonnée à 95 % (supposition de PoB). Sources : « Score de Déviation équivalent à X % de l'Évasion » (gants,
  bottes, torse, petits nœuds), « Enseignement de Rakiata » (12 % de l'Évasion), Réfraction I (15 %). Coups déviés : chances
  d'Évasion Défavorables, chances de Déviation Favorables.
- Couche typique Dextérité : évasion + Déviation + Vent porteur (Sagittaire : jusqu'à 10 cumuls, +10 % de Score
  d'Évasion chacun, tous perdus quand on est Touché) + Aveuglement des ennemis. Faiblesse : gros coups qui
  passent, DoT, attaques à flash rouge → ajouter une réserve (ES/vie) et du chaos.

## 4. Bouclier d'énergie (ES) et Recharge de Vie

- Protège la vie de tout **sauf** le Saignement et le Poison ; le **chaos retire le double d'ES** (glossaire).
- **Recharge** : 12,5 % du maximum par seconde après **4 s** sans dégâts. Leviers : « Démarrage de la Recharge du
  Bouclier d'énergie plus rapide », Le Quatrième enseignement (Disciple de Varashta : −1 s de délai de base, 40 %
  Davantage de Recharge à ES Bas), « Enseignement de Rakiata » (12 % plus rapide ; l'autre choix, « Enseignement de Kaom », donne 30 %
  d'Augmentation de l'Armure, de l'Évasion et du Bouclier d'énergie).
- **Recharge de Vie** (1.0, mécanisme commun) : la Vie perdue se recharge à 12,5 %/s après 4 s ; les modificateurs
  de Recharge du Bouclier d'énergie s'y appliquent aussi. Jeunesse éternelle fait recharger la Vie à la place de
  l'ES (50 % de Perte de récupération de Vie des Flacons).
- Le seuil d'Étourdissement est basé sur la vie : un build ES a besoin de « Seuil d'Étourdissement basé sur
  l'ES » ou d'un Charme de pierre, sinon il se fait étourdir (Volonté indomptable remplace ces bonus d'ES par la
  Mana).
- Batterie surnaturelle : l'ES maximal devient de la Mana (coûts doublés). Serment du Zélote, Jeunesse éternelle,
  Foi meurtrie : variantes de récupération (lire `cles-de-voute.md`). Protection épaisse : +40 % d'ES mais 5 % des
  dégâts ignorent l'ES (incompatible avec Inoculation du Chaos).
- Danse fantomatique (gemme d'Esprit, 30) : donne des Voiles fantomatiques (3 au maximum) — lire `details_gemme`.

## 5. Blocage

- Maximum de base 50 %, plafond absolu 90 %. Un Blocage annule **tous** les dégâts du Toucher, mais
  l'Étourdissement s'applique quand même ; on ne peut pas Bloquer en étant Étourdi ou Gelé, ni bloquer les
  attaques de boss à flash rouge (glossaire).
- 1.0 : les boucliers sont scindés en Pavois, Écus et Targes (+ Bocles) ; une Targe accorde Parade au lieu de
  Lever de bouclier. Barrière importante et Cœur du Gardien (Talents éminents) : 30 % d'Augmentation des chances de
  Bloquer (contre −20 % d'Armure / d'ES).
- Rempart : la Roulade n'évite plus les dégâts, mais les Touches subies pendant une Roulade ont 30 % de Perte.

## 6. Réserves particulières

- **Sauvegarde runique** (*Runic Ward*, glossaire 1.0) : dernier rempart — des dégâts qui devraient tuer laissent la
  Vie à 1 et la Sauvegarde runique absorbe le reste (si elle suffit) ; elle se régénère à 5 %/s. Un monstre qui en
  a ne peut pas subir de Coup de grâce. Les sources en 1.0 sont à vérifier avec les outils de recherche.
- **L'Esprit dépasse la Matière** : tous les dégâts retirent du Mana avant la Vie, 50 % de Perte de Taux de
  Récupération de Mana → builds « gros Mana ».
- Débordement de la réserve : Festin sinistre (Vie de Créatures emmagasinée), Reliquats de Mana, Sanguinomancie
  (Mage de sang, coûts en Vie + Reliquats de Vie) : lire leur texte exact.
- Transfert de dégâts : « Physique subi sous forme de Foudre » ne s'applique pas aux DoT ; « sous forme de Feu »
  s'applique aussi au Saignement (maxroll, 0.5 — à revérifier).
- Étreinte de la Nuit (Talent charnière de l'Ombre, effets traduits par l'outil) : vous n'avez plus aucun Esprit, mais une réserve
  de Garde nocturne (*Nightguard*, 100 de base, +10 par niveau) qui encaisse les dégâts à la place de l'ES et de la Vie pendant 5 s.

## 7. Seuils et altérations subies

- **Seuil d'Étourdissement = Vie maximale** (PoB) ; choix de la récompense de quête « Antivenin » de l'Acte 3 :
  +25 % (« Antivenin de Pierre »). Trop peu de vie = Étourdissements légers constants. Posture inflexible les supprime.
- **Seuil d'Altération** du joueur ≈ 50 % de la Vie (PoB) ; même quête, autre choix : +30 % de Seuil d'Altération
  élémentaire.
- **Durées sur le joueur** (glossaire) : Gel 2 s, Frigorification 2 s, Électrocution 4 s, Saignement 5 s (non
  doublé quand le joueur bouge… sauf Saignement Aggravé), Verrouillage 2 s, Armure complètement brisée 4 s.
- Réponses aux altérations : **Charmes** (jusqu'à **6 emplacements** en 1.0 ; la Ceinture en donne 1 à 2, la
  récompense de quête « Reliques de clan » de l'Acte 2 un de plus) — Charme de dégel (Gel), Charme de pierre
  (Étourdissement), Charme paratonnerre (Électrocution), Charme d'extinction (Embrasement), Charme de
  cicatrisation (Saignement), Charme antidote (Poison), Charme purifiant ; Charmes en rubis / saphir / topaze /
  améthyste contre un élément ou le chaos ; résistances (réduisent la durée et l'effet), immunités d'ascendance
  ou d'uniques. Inoculation du Chaos donne aussi l'immunité au Saignement.
- Robustesse des monstres : +100 % de Robustesse = 50 % de dégâts subis en moins (glossaire).

## 8. Récupération

- **Drain** : **une seule instance par ressource** à la fois (glossaire), sur 1 seconde ; dégâts par coup
  comptés jusqu'à 40 000 (PoB). Ne drainer que le type de dégâts qu'on inflige. Pacte vaal : 50 % Davantage de
  Vie Drainée, 67 % de Perte de vitesse, la Vie ne se récupère que par le Drain.
- **Recouvrement** : une part des dégâts subis revient sur 8 s (glossaire). Excellent contre beaucoup de petits
  coups.
- **Régénération** : Vie (nœuds, objets), Mana (4 %/s de base).
- **Flacons** (1.0) : les bonus « pendant l'effet du Flacon » de l'arbre deviennent des bonus à durée fixe ;
  récupération des Flacons de Vie doublée et des Flacons de Mana ×2,5 ; charges par seconde ×2,5. Paliers des
  Flacons de vie (niveau requis) : mineur 1, moyen 4, considérable 10, immense 16, gigantesque 23, colossal 30,
  gargantuesque 40, transcendant 50, ultime 60. Récompense de quête de l'Acte 4 (« Déesse de la Justice ») : +30 % de
  récupération des Flacons de Vie **ou** de Mana. Oasis : plus de Charmes mais 30 % Davantage de récupération des
  Flacons.

## 9. Talents charnières défensifs (texte exact dans `cles-de-voute.md`)

| Talent charnière | Pour qui | Attention |
|---|---|---|
| Inoculation du Chaos | builds ES purs | Vie = 1 ; immunité au chaos **et au Saignement** ; incompatible avec les effets « ignorent votre ES » (Protection épaisse) ; jamais de flacon qui retire de la vie |
| L'Esprit dépasse la Matière | gros Mana (Int, Batterie surnaturelle) | récupération de Mana réduite |
| Batterie surnaturelle | lanceurs de sorts avec ES | coûts en Mana doublés, plus d'ES défensif |
| Volonté indomptable | gros Mana | bonus de Seuil basés sur l'ES → sur la Mana |
| Réflexes de fer | armure | perd l'évasion |
| Coups déviés | évasion / Déviation | évasion Défavorable |
| Serment du Zélote / Jeunesse éternelle / Foi meurtrie | hybrides vie/ES | changent la recharge d'ES |
| Pacte vaal | Drain | plus de récupération hors Drain |
| Posture inflexible | armure lourde | immunité à l'Étourdissement léger ; en Sprint, accumulation d'Étourdissement massif réduite ; bonus de Sprint divisé par deux |
| Pouls irrégulier | défense vs DoT | moins vs DoT récent, plus vs ancien |
| Rempart | bouclier/armure | la Roulade n'évite plus les dégâts (30 % de Perte à la place) |
| En Harmonie avec la douleur | Vie basse | 20 % Davantage de dégâts 8 s quand on est Touché à Vie basse ; les Touches subies ont 50 % Davantage de Bonus de Dégâts critiques |
| Étreinte de la Nuit | Ombre | plus d'Esprit ; réserve *Nightguard* |

## 10. Valeurs repères (ordres de grandeur, sources non officielles, à revalider en 1.0)

| Palier | Résistances élémentaires | Chaos | Vie / ES | Remarques |
|---|---|---|---|---|
| Actes 1-2 (zones 1-32) | ≥ 30 % (pénalité 0 puis −10 %) | — | vie qui suit le niveau | flacons à jour |
| Actes 3-4 (33-53) | ≥ 30-50 % malgré la pénalité (−20 puis −30 %) | — | ~1 000-1 500 | Charmes contre Gel/Étourdissement |
| Actes 5-6 (54-64) | 50-75 % (−40 puis −50 %) | début | ~1 500-2 500 | prévoir la fin de jeu |
| Cartes de début (65-74) | **75 %** | positif | ~2 000-3 000 PV effectifs | 2 couches (mitigation + réserve) |
| Cartes avancées (75-79) | 75 % (+excédent) | 30 %+ | ~3 000+ | |
| Fin de jeu / boss de pinacle | 75 % (+Résistance maximale) | 50-75 % ou Inoculation du Chaos | 4 000-6 000+ | réponses à toutes les altérations |

Vérifier dans PoB (« coup maximal encaissable » par type, PV effectifs) plutôt que se fier à un seul chiffre.

## 11. Diagnostiquer « je meurs »

1. **De quoi ?** Gros coup unique (→ réserve, armure, Déviation, blocage, Résistance maximale) ; enchaînement de
   petits coups (→ évasion, armure, Recouvrement) ; dégâts élémentaires (→ résistances) ; chaos (→ résistance au
   chaos / ES) ; DoT ou sol (→ régénération, flacons, Charmes, résistances) ; altérations (Gel, Étourdissement,
   Électrocution → Charmes, seuils).
2. **Contrôle des bases** : résistances (pénalité de la zone comprise), passifs de quête de résistance alloués,
   vie/ES par rapport au palier, flacons à jour, résistance au chaos.
3. **Couches** : au moins une mitigation + une réserve + une récupération. Ajoute la couche manquante avant
   d'empiler la couche existante (rendement décroissant).
4. **Jouabilité** : la Roulade a des frames d'invulnérabilité (pas contre les zones) ; tuer plus vite est aussi
   une défense (le contrôle — Gel, Verrouillage, Étourdissement — empêche les monstres de frapper).
