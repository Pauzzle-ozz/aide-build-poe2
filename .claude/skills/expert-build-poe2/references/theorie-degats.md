# Théorie : calcul et scaling des dégâts (PoE2, 1.0)

Sources : glossaire du jeu 1.0 (outil `glossaire`, valeurs « par défaut » du jeu), infobulles des gemmes 1.0
(`details_gemme`), code de Path of Building PoE2 0.27 (`CalcOffence.lua`, constantes « (PoB) ») et notes de
patch 1.0. Les chiffres de gemmes et de passifs ci-dessous ont été relevés dans les données 1.0.1 : revérifie
avec `details_gemme` / `details_passif` avant de les citer (un correctif peut les changer).

## Sommaire
1. Ordre de calcul d'une Touche
2. Augmentation vs Davantage : la règle qui décide de presque tout
3. Plats ajoutés, « Rajoute X % sous forme de », conversion
4. Touches critiques (fortement réduites en 1.0)
5. Vitesse, précision, niveaux de gemmes
6. Mitigation ennemie : résistances, Pénétration, Exposition, malédictions, Effets néfastes
7. Altérations à dégâts (Embrasement, Poison, Saignement)
8. Altérations à accumulation (Gel, Foudroiement, Étourdissement massif, Verrouillage), Électrocution, Frigorification
9. Dégâts « mécaniques » (projectiles, répétitions, Ombres, totems, créatures)
10. Évaluer un nœud ou un soutien : méthode chiffrée

---

## 1. Ordre de calcul d'une Touche (PoB, CalcOffence)

1. **Base** : arme (attaques) ou gemme (sorts), + dégâts plats ajoutés × efficacité, × multiplicateur de base
   de l'aptitude (« Dégâts d'attaque X % »).
2. **Conversion** : celle de l'aptitude d'abord, puis la conversion des autres sources sur ce qui reste
   (glossaire « Conversion des Dégâts » : deux étapes). Au-delà de 100 %, les conversions sont réduites au prorata.
3. **« Rajoute X % des Dégâts sous forme de Y »** : calculé sur la base (convertie ou non), avant les
   Augmentations et les Davantage.
4. **Modificateurs** : pour chaque type *final*, (1 + Σ Augmentations − Σ Réductions) × Π (1 + Davantage)
   × Π (1 − Perte). En 1.0, certains **affixes d'objet** sont des Davantage (préfixes de dégâts des sorts des
   Bâtons, Baguettes et Foci, ex. « 52 à 57 % Davantage de dégâts des sorts » sur une Baguette).
5. **Multiplicateurs de Touche** : Touche critique (moyenne = 1 − c + c × (1 + bonus)), chance de dégâts doubles.
6. **Mitigation de l'ennemi** : armure (physique), résistances − Pénétration − Exposition, puis
   « dégâts subis » (Électrocution, Flétrissure…).
7. **Dégâts par seconde** = dégât moyen × vitesse × chance de toucher (+ répétitions, projectiles qui touchent…).

## 2. Augmentation vs Davantage

- **Augmentation / Réduction** : toutes celles qui s'appliquent vont dans **un seul pot** additif. Avec déjà
  +300 %, un Talent éminent « +30 % » ne donne que 430/400 = **+7,5 % réel**. Exemple : +20 % Feu et +20 % Élémentaire
  donnent ×1,4 ; la 2ᵉ ne vaut que +16,7 %.
- **Davantage / Perte** : chaque source multiplie séparément. Deux × 20 % Davantage = ×1,44.
  Sources principales : gemmes de soutien, ascendance, certains Talents charnières, affixes d'armes de lanceur (1.0).
  D'où la grande valeur de chaque emplacement de soutien supplémentaire.
- **Réductions vs Pertes** côté défense, même logique : 3 × 20 % de Réduction = −60 % ; 3 × 20 % de Perte =
  −48,8 %.
- Conséquence : diversifier les axes. Quand le pot d'Augmentation est gros, un point vaut mieux en vitesse,
  Pénétration, défense, ou dans un Talent éminent qui ouvre un nouvel axe.

Soutiens « Davantage » courants (valeurs 1.0.1, à revérifier avec `details_gemme`) :
- Brutalité pure (palier 5) : 30 % Davantage de dégâts Physiques, plus aucun dégât de Chaos ni élémentaire.
  **Brutalité I / II ne sont plus des Davantage** : elles Rajoutent 25 / 30 % des dégâts sous forme de dégâts
  Physiques, avec 50 % de Perte de dégâts élémentaires.
- Destruction maîtrisée : 30 % Davantage de dégâts au Toucher des Sorts, mais plus de Touches critiques.
- Focalisation élémentaire : 25 % Davantage de dégâts élémentaires, mais plus d'Altérations élémentaires.
- Armement élémentaire I : 20 % Davantage de dégâts d'Attaque élémentaires.
- Incantation réfléchie : 35 % Davantage de dégâts des Sorts, 15 % de Perte de Vitesse d'incantation.
- Exécution II : 50 % Davantage de dégâts au Toucher contre les ennemis à Vie Basse.
- Accélération (*Momentum*) : 40 % Davantage de dégâts pour le reste de l'utilisation après un déplacement d'au
  moins 2 mètres pendant l'aptitude.
- Contreparties fréquentes : Ricochet I (−30 % au Toucher après avoir Ricoché), Tir multiple I (+2 Projectiles,
  −35 % de dégâts, −20 % de Vitesse des Aptitudes), Poison mortel I / II (−25 / −30 % au Toucher pour +75 / +100 %
  d'Amplitude du Poison).
- Coût : chaque soutien a un **Multiplicateur de Coût** (souvent 110 à 120 %), qui se multiplie.

## 3. Plats ajoutés, « Rajoute », conversion

- **Plats ajoutés** : s'ajoutent à la base, avant tout multiplicateur. Énormes en début de jeu (base faible),
  relativement moins forts ensuite. Les plats et l'« Augmentation des Dégâts physiques » **locaux** d'une arme
  ne touchent que les attaques faites avec cette arme ; ils ne touchent pas les sorts.
- **Rajoute X % sous forme de Y** : ajoute une couche de dégâts sans rien retirer ; plusieurs « Rajoute »
  s'additionnent entre eux, puis l'ensemble est multiplié par tout le reste. La partie ajoutée n'est affectée que
  par les modificateurs du **nouveau** type (et des catégories générales qui la couvrent : Élémentaire, Sort…).
- **Conversion** : **pas d'héritage en PoE2** — les dégâts convertis ne profitent que des modificateurs de leur
  type **final**. Du physique converti en feu ne profite plus des « Augmentation des Dégâts physiques ».
  Donc : concentre l'arbre sur le type final. Les dégâts sur la durée ne sont pas convertis.
- Une conversion à 100 % vers un élément permet d'utiliser toutes les mécaniques de cet élément (Gel avec le
  froid, Électrocution avec la foudre, Embrasement avec le feu) et de concentrer soutiens et passifs.
- **Pacte de la flamme noire** (les Sorts de Feu convertissent 100 % de leur feu en chaos, qui contribue quand
  même à l'Inflammabilité et à l'Embrasement) et **Avatar du feu** (75 % des dégâts convertis en feu, plus aucun
  dégât non feu) sont des conversions : lire leur texte exact dans `cles-de-voute.md`.

## 4. Touches critiques

**Ce qui change en 1.0** (notes de patch) : l'arbre perd presque toutes ses « Chances de Touche critique
augmentées » (remplacées par des dégâts ou du Bonus de Dégâts critiques conditionnels aux Touches critiques) ;
les Chances de Touche critique des armes martiales deviennent une **augmentation locale** (57 à 66 % au palier 1)
au lieu d'un « +x % » ; les gants ne peuvent plus avoir de Bonus de Dégâts critiques (mais des Chances, oui) ; les
joyaux perdent les Chances de Touche critique. But annoncé : que 100 % de chances ne soit plus facile à atteindre.

- Chance = (base de l'arme pour les attaques, de l'aptitude pour les sorts + chance plate) × (1 + Augmentations)
  × Davantage, + **Sensibilité aux critiques** (+1 % de Chances **totales** par cumul, 10 cumuls, 8 s ; ne profite
  plus des Augmentations), plafonnée à 100 %.
- **Bonus de Dégâts critiques de base : +100 %** (une Touche critique fait ×2), inchangé. Les « +X % de Bonus »
  plats s'ajoutent à cette base, puis les Augmentations du Bonus le multiplient.
- Valeur moyenne : multiplicateur = 1 + c × bonus. Chance et Bonus se multiplient entre eux → **les équilibrer**.
- En 1.0 la Touche critique est un **axe de fin de build** : il faut une arme à bonne chance de base (ou une
  aptitude), des affixes d'objet et des sources d'ascendance. Ne pas compter sur l'arbre pour la chance.
- **Touches critiques inévitables** (Oracle : Résultat forcé) : une Touche qui rate son tirage est relancée
  jusqu'à réussir, mais avec **50 % de Perte de Bonus de Dégâts critiques par relance** (glossaire) → il faut
  quand même une bonne chance naturelle.
- **Technique résolue** : Précision doublée, plus aucune Touche critique → builds sans Touches critiques.
- Déclenchement lors de Critiques : son multiplicateur caché a été retiré en 1.0, et l'Énergie gagnée est
  plafonnée à 100 % du Seuil d'Altération de la cible (notes 1.0).
- Les altérations sont calculées sur la valeur de la Touche, Touche critique comprise.

## 5. Vitesse, précision, niveaux de gemmes

- Vitesse d'attaque / d'incantation : multiplie les dégâts par seconde mais aussi le coût en mana par seconde.
- **Temps d'attaque supplémentaire** (1.0) : remplace l'ancien « Temps d'attaque total » imposé ; il s'**ajoute**
  au temps de l'arme et profite de la Vitesse d'attaque globale.
- **Combat à deux armes** (1.0) : une frappe avec les deux armes a la vitesse **moyenne** des deux, en deux Touches
  séparées.
- **Précision** (attaques seulement) : chance de toucher ≈ 1,25 × Préc / (Préc + 0,3 × Évasion ennemie)
  (PoB), et elle **baisse avec la distance** (aucune pénalité jusqu'à 2 m, jusqu'à 90 % de moins à 9 m, PoB).
  Les sorts ne ratent pas. Viser ~100 % de chance de toucher pour un build d'attaque.
- **Niveaux de gemmes** : pour un sort ou une créature, +1 niveau ≈ +10 à +12 % de dégâts de base autour du
  niveau 20 (ordre de grandeur ; Étincelle : 11 à 216 au niveau 20). Les « +X au niveau des gemmes de Sort / de
  Créatures » sont donc un multiplicateur majeur. En 1.0 ils sont réduits sur les armes de lanceur (Bâton +4,
  Baguette +3, Focus +1 au maximum) et deviennent des **préfixes**. Les gemmes d'attaque montent surtout leur
  multiplicateur de l'arme.
- Mais : +niveaux = + coût en mana. Certaines gemmes se gardent volontairement bas niveau (gemmes de mise en
  place, de déclenchement, de mouvement).

## 6. Mitigation ennemie

- **Résistances ennemies** : les monstres ont des résistances, les boss davantage (préréglages PoB : Boss 30 %
  élémentaire, Pinacle et Uber 50 %).
- **Pénétration** : réduit la résistance pour *ce coup* ; **ne descend jamais sous 0 %** ; **seulement pour les
  Touches** (pas les altérations ni les dégâts sur la durée). En 1.0, le soutien **Pénétration élémentaire**
  (30 % de toutes les Résistances élémentaires) remplace les trois pénétrations par élément.
- **Exposition** : **−30 %** aux Résistances élémentaires pendant 4 s par défaut, avec **15 / 30 / 50 % de perte
  d'effet sur les monstres Magiques / Rares / Uniques** (glossaire 1.0) — contre un boss unique, l'Exposition de
  base ne vaut donc que −15 %. Peut faire passer la résistance sous 0. Les dégâts sur la durée en profitent.
- **Malédictions** : une par ennemi par défaut (Murmures du Malheur : +1 malédiction, délai d'activation doublé).
  Sensibilité aux éléments : −40 à −59 % aux Résistances élémentaires selon le niveau. Blasphème en fait une
  Aura (60 d'Esprit par malédiction, 41 à 50 % de Perte d'Amplitude). Les **Marques** sont à part : une seule
  Marque par ennemi, mais plusieurs ennemis Marqués possibles.
- **Flux de Rakiata** (soutien de Lignage) : inverse les Résistances élémentaires du monstre (+40 % → −40 %),
  mais **en 1.0 seulement pour les Aptitudes Améliorées** (texte pas encore traduit par le jeu : « … if
  Empowered »). Avec lui, ne réduis pas la résistance (Exposition, malédictions) : ça réduit le gain.
- **Bris d'armure** : réduit l'armure ennemie, pas sous 0 (sauf Impacts de l'implosion du Héraut de la guerre) ;
  à 0, **Armure complètement brisée : +25 % de dégâts Physiques subis pendant 15 s** (4 s sur un joueur), quantité
  brisée ×3 sur les monstres Normaux et ×2 sur les Magiques ; **Armure scindée** : +25 % de plus (glossaire 1.0).
  En 1.0, les soutiens Bris d'armure I à III et la plupart des sources de l'arbre sont retirés : la mécanique
  vient surtout des aptitudes (Masses…) et des ascendances. L'armure des monstres réduit au maximum 75 % des
  dégâts physiques.
- **Effets néfastes « dégâts subis augmentés »** : ils **s'additionnent entre eux** (rendement décroissant).
  Électrocution : +20 % de dégâts subis ; **Flétrissure : 5 % d'augmentation des dégâts sur la durée subis par
  cumul, 10 cumuls** (1.0 ; avec Désintégration flétrissante elle augmente aussi les dégâts de Chaos au Toucher
  subis, mais vous n'infligez plus de dégâts sur la durée) ; Intimidation : 10 % (4 s).
- **Coup de grâce** : tue sous 35 % de Vie (Normal), 20 % (Magique), 10 % (Rare), 5 % (Unique) (glossaire).
- **Coups d'ouverture** (1.0) : une Touche contre un ennemi au-dessus de 65 % (Normal), 80 % (Magique), 90 % (Rare)
  ou 95 % (Unique) de sa Vie — condition de nombreux nœuds de l'Ombre.

## 7. Altérations à dégâts

Valeurs du glossaire 1.0 et de PoB 0.27 :

| Altération | Dégâts par seconde | Durée de base | Source |
|---|---|---|---|
| Embrasement | 20 % des dégâts de **feu** finaux de la Touche | **5 s** | feu, chance via l'Inflammabilité |
| Poison | 20 % des dégâts **physiques + chaos** de la Touche | **4 s** | source explicite de chance requise |
| Saignement | **30 %** des dégâts **physiques** de la Touche avant atténuation | **8 s** sur les monstres (5 s sur les joueurs) | source explicite ; ×2 si la cible bouge ou si Aggravé ; ignore le Bouclier d'énergie |

- **Amplitude** = calculée sur la **Touche finale avant atténuation** (Augmentations et Davantage de la Touche
  déjà inclus) ; ensuite seuls s'appliquent les modificateurs d'« Amplitude de X / des Altérations à dégâts »,
  de « dégâts plus rapides » et de durée. Les Augmentations de dégâts ne comptent pas deux fois.
- **Ce qui s'applique au DoT** : résistance de la cible, Exposition, malédictions, Effets néfastes de dégâts
  subis (Électrocution, Flétrissure). **Ce qui ne s'applique pas** : Pénétration, Bris d'armure.
- **Cumul : une seule instance par défaut** pour Embrasement, Poison et Saignement — la plus forte compte. Les
  modificateurs « les cibles peuvent être affectées par +N de vos Poisons », Toxicité accablante (Exploratrice :
  deux fois plus de Poisons, 50 % de Perte de Durée), « vous pouvez infliger un Embrasement supplémentaire »
  relèvent la limite.
- **Poison nécrotique** (1.0) : un Poison qui **ne compte pas dans la limite** de Poisons ; un nuage de gaz
  n'applique qu'un seul Poison nécrotique tant que la cible y reste. Extraire un Empalement sur une cible
  Empoisonnée inflige **Plaies suppurantes** (Amplitude du Poison augmentée par cumul).
- **Sources de Saignement et de Poison en 1.0** : l'arbre perd la plupart de ses sources (Incision comprise), et
  les soutiens Saignement I à IV et Poison I à III ne s'obtiennent plus. Les chances viennent donc surtout des
  **aptitudes elles-mêmes**, des ascendances et des objets : vérifie qu'il en reste une avant de bâtir un build
  d'altération.
- **Chance d'Embraser** : via l'Inflammabilité, 1 % par tranche de 5 % du Seuil d'Altération de la cible infligée
  en feu ; **Électrocution** : 1 % par tranche de 4 %. Les gros coups infligent donc les altérations plus
  facilement ; les monstres uniques ont des seuils très élevés.
- Soutiens typiques (1.0.1) : Flamme calcinante I / II / III (−10 / −20 / −40 % au Toucher pour +50 / +75 / +150 %
  d'Amplitude de l'Embrasement), Embrasement I / II / III (dégâts 20 / 25 / 30 % plus rapides, +30 / 40 / 50 %
  d'Amplitude de l'Inflammabilité), Flamme éternelle II (+100 % de durée), Poison mortel I / II, Plaie béante
  (+15 % de dégâts Physiques subis par les cibles qui Saignent), Fracture ouverte (ex-*Rupture* : Aggrave le
  Saignement sur les ennemis Massivement Étourdis).
- Talents charnières : Assaut écarlate (Saignement Aggravé, durée de base 1 s, 50 % Davantage d'Amplitude), Pacte de la
  flamme noire, Murmures du Malheur.

## 8. Altérations à accumulation et altérations de statut

Accumulation (PoB) : % de jauge par coup ≈ dégâts × échelle / seuil du monstre × modificateurs.

| État | Échelle (PoB) | Dégâts qui comptent | Effet (glossaire 1.0) |
|---|---|---|---|
| Gel | 2,1 | froid au Toucher | immobilise **4 s** (2 s sur un joueur) |
| Foudroiement | 1,7 | foudre au Toucher, **seulement d'aptitudes ou d'effets précis** | immobilise **5 s** |
| Étourdissement massif | 0,58 | physique +50 % Davantage, mêlée du joueur +50 % Davantage ; Hébété +50 % | immobilise |
| Verrouillage | 4,2 | selon les modificateurs de Verrouillage | immobilise 3 s (2 s sur un joueur) |

- **Consommation (1.0)** : Gel, Foudroiement et Verrouillage peuvent être **Consommés 1 fois de plus sur un Rare
  et 2 fois de plus sur un Unique** avant d'être retirés — les aptitudes qui « consomment » l'état frappent donc
  plusieurs fois les boss.
- Les monstres uniques ont un seuil bien plus élevé ; une cible Étourdie / Gelée compte comme Immobilisée
  (débloque des bonus « contre les ennemis Immobilisés »).
- **« Préparé »** : au-delà d'un certain % d'accumulation, la prochaine Touche lourde applique l'état (coups
  écrasants de Brise-os ou du Titan) — seuils exacts non confirmés.
- **Électrocution** : +20 % de dégâts subis (4 s sur un joueur, 8 s sur les autres). **Frigorification** :
  ralentissement de 30 à 50 % (les Frigorifications sous 30 % sont ignorées), 2 s sur un joueur, 8 s sur les autres.
  Polcirkeln (Bague) : les ennemis Frigorifiés au Toucher peuvent être Fracassés comme s'ils étaient Gelés.
- Le contrôle est aussi une défense : un monstre Gelé, Foudroyé, Verrouillé ou Étourdi ne frappe pas.

## 9. Dégâts « mécaniques »

- **Projectiles qui touchent la même cible** : multiplicateur direct si l'aptitude le permet.
- **Répétitions, échos, Images, Ombres** : chaque répétition rejoue tout le multiplicateur du personnage. En 1.0,
  chaque Répétition augmente de 5 % le temps d'exécution de l'aptitude (glossaire « Aptitudes à répétition »).
  Les **Ombres** de l'Ombre (copies d'ombre, 6 s, limite de 3, glossaire) sont une nouvelle
  source de copies.
- **Totems** : ne sont **pas** des Créatures ; ils utilisent vos statistiques (dégâts de sort, vitesse
  d'incantation). **En 1.0, le coût de l'aptitude est payé par le joueur à chaque utilisation**, et les totems
  utilisent vos temps de recharge, vos charges et vos Infusions. Nombre de totems × cadence × niveau de gemme.
- **Créatures et compagnons** : **ne profitent pas** de vos modificateurs de dégâts, seulement des
  modificateurs « Les Créatures… / des Créatures » et des +niveaux de gemmes de Créatures ; Talisman
  nécromantique transfère les bonus de l'amulette aux créatures. 1.0 : nouveau type **Mort-vivant** (Zombies,
  squelettes, Spectres, Esprits enragés…) ; dégâts des Spectres et des bêtes apprivoisées recalculés (≈ 25 % de
  moins au niveau 10, 55 % au niveau 20) ; les Compagnons ressuscitent en 15 s, les autres Créatures en 7,5 s.
- **Déclencheurs / méta-gemmes** : les dégâts du sort déclenché suivent ses propres stats ; la fréquence dépend
  de l'Énergie gagnée (voir `ressources-mecaniques.md`). En 1.0, les soutiens déclencheurs qui infligeaient des
  dégâts d'Attaque ou de Sort s'adaptent à l'aptitude soutenue, et une aptitude déclenchée à coût 0 n'a plus de
  coût du tout.
- **Effet composé** : en supposant ~3 % Davantage par point, retirer les 24 derniers points divise les dégâts
  par seconde par ~2. Les petites améliorations se composent : ne les néglige pas en fin de build.

## 10. Évaluer un nœud ou un soutien (méthode)

1. Vérifie que la stat s'applique (tags, Touche vs DoT, type final après conversion, joueur vs créatures).
2. Additionne le pot existant du même type (via `lire_build` « stats cumulées » ou
   `planifier_arbre.mjs --stats`).
3. Gain réel d'une Augmentation de X % : (100 + total + X) / (100 + total) ; d'un Davantage : (1 + X).
4. Pondère par la disponibilité (permanent / conditionnel / boss seulement) et, pour l'Exposition ou les
   Effets néfastes, par la rareté de la cible.
5. Divise par le coût (points de chemin compris, ou emplacement de soutien, Multiplicateur de Coût et mana).
6. Compare avec la meilleure alternative sur un autre axe (vitesse, Pénétration, niveau de gemme, défense).
   Exprime le résultat en multiplicateur (« ~×1,12 ») et propose la vérification PoB.
