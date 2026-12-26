# Progression : campagne → premières cartes → fin de jeu (1.0)

Sources : fichiers du jeu 1.0.1 (niveaux des zones, récompenses de quête, paliers de gemmes), notes de patch 1.0,
et pour les conseils de jeu, guides de leveling 0.5 (maxroll, domistae, mobalytics, game8) dont les principes
restent valables. **Les guides 1.0 n'ont pas été relus** : pour la méta (quelle aptitude, quelle ascendance, seuils
de dégâts), fais une recherche web récente avant d'affirmer. Les seuils chiffrés de vie et de dégâts par seconde
sont des ordres de grandeur, pas des règles.

## Sommaire
1. Structure de la campagne et récompenses permanentes
2. Principes de leveling (gemmes, arme, objets, résistances, mouvement)
3. Aptitudes de leveling par classe et transitions
4. Épreuves d'ascendance
5. Premières cartes et milieu de jeu
6. Fin de jeu
7. Erreurs fréquentes
8. Gabarit de plan par paliers

---

## 1. Campagne 1.0

- **6 actes, plus d'Interludes** (supprimés en 1.0, contenu « déplacé ailleurs »). Niveaux des zones (fichiers du
  jeu) ; le niveau du personnage suit à peu près (l'expérience de campagne a été ajustée en 1.0) :

| Acte | Zones | Ville | Pénalité de résistance |
|---|---|---|---|
| Acte 1 | 1 à 15 | Campement de la Clairière | 0 % |
| Acte 2 | 16 à 32 | La Caravane des Arduras | −10 % |
| Acte 3 | 33 à 45 | Campement de la Ziggourat | −20 % (−30 % dès la zone 45) |
| Acte 4 | 46 à 53 | Marcheroi | −30 % |
| Acte 5 | 54 à 60 | La Cachette | −40 % (−50 % dès la zone 60) |
| Acte 6 | 61 à 64 | Tout ce qu'il reste | −50 % |
| Fin de jeu | 65 et plus | — | **−60 %** |

- **Points de Talent d'Ensemble d'armes** : **26** donnés par des quêtes (livres de compétence de boss, Le Luth perdu
  à l'Acte 1, Le Poids des traditions à l'Acte 2…), tous obtenus vers le niveau 65 (fichiers du jeu ; PoB en compte
  24). Ne pas les rater : l'outil les compte d'après le niveau du build.
- **Passifs de quête de l'arbre** (1.0 : ce sont des **nœuds de l'arbre** à allouer, sans coût en point ; le jeu
  affiche encore leur nom en anglais, donné entre parenthèses). Certains demandent de **choisir une variante** — choisis selon les faiblesses du
  build :

| Acte | Récompense | Effet |
|---|---|---|
| 1 | « Tête du Loup de l'hiver » (*Head of the Winter Wolf*) — Beira, La Clairière | +10 % Résistance au froid |
| 1 | « Crâne florigemme » (*Gembloom Skull*) — Roi des Brumes, Freyépine | +30 Esprit |
| 1 | « Essence de Moultecierge » (*Candlemass' Essence*) — Manoir d'Ogham | +20 Vie maximale |
| 2 | « Reliques de clan » (*Clan Relics*) — Keth ou Les Fosses à ossements | au choix : +1 emplacement de Charme et +30 % de charges de Charme, **ou** +1 emplacement et +30 % de durée des Charmes |
| 2 | « Sœurs de Garukhan » (*Sisters of Garukhan*) — Les Cimes de Deshar | +10 % Résistance à la foudre |
| 3 | « Antivenin » (*Venom Draught*) — Les Cryptes du Venin | au choix : +25 % Seuil d'Étourdissement, **ou** +30 % Seuil d'Altération élémentaire, **ou** +25 % Régénération de Mana |
| 3 | « Le Noyau de flammes » (*The Flame Core*) — Machinarium de Jiquani | +10 % Résistance au feu |
| 3 | « Crâne flêtrigemme » (*Gemrot Skull*) — Ignagduk, Le Marais des Azaks | +30 Esprit |
| 4 | « Enseignement karui » (*Karui Lesson*) — L'Île de Whakapanu | au choix : 30 % d'Armure, d'Évasion et d'ES (« Enseignement de Kaom », *Kaom's Lesson*), **ou** 15 % de l'Armure contre l'élémentaire + Déviation à 12 % de l'Évasion + Recharge d'ES 12 % plus rapide (« Enseignement de Rakiata », *Rakiata's Lesson*) |
| 4 | « Œil d'Hinekora » (*Eye of Hinekora*) | +5 % Mana maximal |
| 4 | « Tatouage de Ngamahu », « Tatouage de Tawhoa », « Tatouage de Tasalio » (*Tattoo of…*) — Les Couloirs des morts | chacun au choix : +5 d'un attribut **ou** +5 % d'une résistance (feu / foudre / froid) |
| 4 | « Déesse de la Justice » (*Goddess of Justice*) | au choix : +30 % de récupération des Flacons de Vie **ou** de Mana |
| 4 | « Bénédiction de Vorana », « Bénédiction d'Uhtred », « Bénédiction de Medved » (*Vorana's / Uhtred's / Medved's Boon*) — rencontres de Vestige d'Expédition, Marcheroi | +5 % à toutes les Résistances élémentaires ; +10 Esprit ; +5 % Vie et Mana maximales |
| 5 | « Fiole mystérieuse » (*Mysterious Vial*) — Les Citernes | +5 % Vie maximale |
| 5 | « Crâne écorcigemme » (*Gemcrust Skull*) — Crypte infestée | +40 Esprit |

  Hors arbre (bonus permanents de quête) : +10 Vie, +5 % Vie maximale, +10 Force, +10 % de zone d'effet, +5 % de
  Résistance au Chaos. Les bénédictions de Qimah (0.5) n'existent plus.
- **Total en fin de campagne** : 110 d'Esprit ; jusqu'à +20 % de résistance par élément (voir
  `theorie-defenses.md`).

## 2. Principes de leveling

- **Le niveau de gemme fait l'essentiel des dégâts** au début, surtout pour les sorts et les créatures. Monte
  l'aptitude principale avec les Gemmes d'aptitude brutes ; réserve celles de haut niveau à l'aptitude principale.
- **Attaques : l'arme avant tout.** Regarde les vendeurs à chaque passage ; sinon prends une base de ton niveau et
  améliore-la (Orbe de transmutation, Orbe d'augmentation, Orbe royal, Orbe d'alchimie) ; une Rune du Fer dans une
  châsse de rune ; Pierre à aiguiser de forgeron (qualité d'arme, jusqu'à 50 % en 1.0).
- **Sorts** : +niveaux de sorts (Bâton, Baguette, Focus, Sceptre, Amulette ; réduits et passés en préfixes en
  1.0), vitesse d'incantation, mana. Les préfixes de dégâts des armes de lanceur sont des **Davantage** en 1.0.
- **Créatures** : « +1 au niveau des gemmes de Créatures » = la meilleure amélioration du début.
- **Priorité d'objets en campagne** : vitesse de déplacement > résistances > vie > dégâts de base >
  multiplicateurs > défenses. La rareté ne compte pas : un objet magique bat souvent un rare.
- Bottes : la vitesse de déplacement monte par paliers avec le niveau de l'objet — en reprendre à chaque acte.
- Flacons à jour (Flacon de vie mineur 1, moyen 4, considérable 10, immense 16, gigantesque 23, colossal 30,
  gargantuesque 40, transcendant 50, ultime 60) ; Charmes : de pierre (niv. 8, Étourdissement), de dégel (12, Gel),
  en rubis / saphir / topaze (5) pour les boss d'un élément.
- **Résistances** : ≥ 30 % en campagne malgré la pénalité, plus contre les boss d'un élément (froid pour le Comte
  Geonor en fin d'Acte 1). Alloue les passifs de quête de résistance dès qu'ils sont obtenus.
- **Arbre** : aller droit à la première grappe de dégâts de l'aptitude, puis alterner dégâts / vie / défense.
  Respec bon marché au début (or).
- Mobilité : Roulade (frames d'invulnérabilité) ; un Bond percutant sur l'Ensemble 2 pour franchir les rebords.

## 3. Aptitudes de leveling et transitions

Palier de gemme → niveau requis : 1→1, 3→6, 5→14, 7→22, 9→31, 11→41, 13→52, 14→58. Vérifie le palier avec
`details_gemme` ; une aptitude finale de palier élevé impose une aptitude de transition. Le tableau donne des
**pistes vérifiées dans les données 1.0** (existence et palier), pas une méta : confirmer par une recherche web.

| Classe | Leveling (palier) | Transition / finale (palier) |
|---|---|---|
| Guerrier | Fracas déferlant (1) + Acharnement I ; Brise-os (1) ; Cri infernal (3) | Mur de boucliers (7), Pieux telluriques (7), Déferlement tellurique (9), Cri fortifiant (9) |
| Rôdeuse | Flèche de foudre (1), Flèche paratonnerre (1), Tir d'élite (3) pour les boss | **Tir de glace (5, niveau 14 en 1.0)** |
| Chasseresse | Taillade tourbillonnante (1) puis Trombe (1) ; Lance de foudre (3) | Trombe |
| Mercenaire | Carreaux à fragmentation + Grenade explosive (1) ; Grenade suffocante (5) ; Carreaux galvaniques (5) | Grenade à huile (9), Éclats électrochoquants (9), Conflagration (13) |
| Sorcière | Contagion (1) puis Drain d'essence (3) ; Créatures : Tireurs d'élite squelettiques (1), Exhumation (1), Tempête d'ossements (5) | Drain d'essence, Créatures |
| Magicienne | Étincelle (1), Bombe de givre (1), Mur de flammes (1), Nova de glace (1), Claquement (3) | Orbe des orages (5), Comète (11) |
| Moine | Paume meurtrière (1) + Grondement de tonnerre (1) ; Cloche tempétueuse (3) | Frappe de glace (5), Assaut tourbillonnant (11) |
| Druide | Volcan (1), Fracas bestial (1), Enchevêtrement (1) ; Fureur de la montagne (5) | Barrage d'huile (9), Plantes / Totems (Oracle), Chaman |
| **Duelliste** (Épées) | Lame ensanglantée, Taillade chargée, Engagement, Balayage de sable (1) ; Hémorragie, Entaille tellurique (3) | Perforation (5), Ruée lacérante (5), Cyclone (7), Éviscération (11), Tranche-monde (11, Épée à deux mains) |
| **Ombre** (Dagues, Pièges) | Couteaux éthérés, Linceul, Frappe de vipère, Piège gelant (1) ; Lame de la nuit, Volée pestilentielle (3) | Croc de cobra, Assaut ombreux, Piège incendiaire (5) ; Lames tourbillonnantes (7) ; Vortex de lames (11) |

- **Noms échangés en 1.0** : l'ancienne *Galvanic Shards* s'appelle désormais Éclats électrochoquants (palier 9,
  sans Électrocution ni ricochet) et l'ancienne *Shockburst Rounds* s'appelle Carreaux galvaniques (palier 5). Mirage
  projeté remplace *Mirage Archer*.
- Le Moine démarre lentement avant la 1ʳᵉ ascendance : le signaler.
- Duelliste : les Aptitudes à l'Épée utilisent la **Posture de préparation** ; l'Ombre, la Furtivité et les
  Embuscades (voir `ressources-mecaniques.md`).

## 4. Épreuves d'ascendance

8 points d'ascendance, gagnés 2 par 2. **En 1.0 l'emplacement exact des 3ᵉ et 4ᵉ ascensions n'est pas décrit
par les notes** (les Interludes ont disparu) : vérifie en jeu ou par une recherche web avant de donner un niveau.
Repères 0.5, à confirmer :

| Points | Épreuve | Moment typique (0.5) |
|---|---|---|
| 1-2 | Épreuve des Sekhemas (Acte 2) | Acte 2 |
| 3-4 | Épreuve du Chaos (Acte 3) | Acte 3 |
| 5-6 | Sekhemas ou Chaos de plus haut niveau | fin de campagne / premières cartes |
| 7-8 | Sekhemas ou Chaos avec boss | cartes avancées |

- On peut changer d'ascendance **au sein de la même classe** (désallouer puis refaire une épreuve donnant au moins
  autant de points) — règles exactes non vérifiées en 1.0.
- **Ordre des nœuds** : prends d'abord ce qui fait avancer le personnage *maintenant* (souvent la défense ou le
  moteur de leveling), puis le multiplicateur de fin de jeu. Exemples : Sagittaire → Spécialisation de la
  distance des projectiles, Munitions infinies, Vents convergents, Tireur d'élite mirage ; Artiste martial →
  Forme vide + Voie du Poing-de-pierre, puis Méridiens runiques ; Disciple de Varashta → Barya de Kélari +
  Tromperie de Kélari, Barya de Ruzhan, Le Quatrième enseignement, Rituels sacrés. Maître d'armes : choisir tôt
  « Leçons de guerre » (*Lessons in War*, bande de guerre) et « Années formatrices » (*Formative Years*). Lis toujours `ascendances/<classe>.md` pour adapter.

## 5. Premières cartes et milieu de jeu (zone 65 → 79)

- **Avant les cartes** : résistances élémentaires à **75 %** (pénalité −60 %), Flacons ultimes, bottes à jour,
  3ᵉ ascendance en cours, aptitude finale en place si possible.
- **Atlas 1.0** : l'arbre de l'Atlas est recréé (75 points pour tout allouer, gagnés sur les cartes à icône de
  forteresse et les objectifs de quête) ; plus de 150 cartes ; certaines cartes peuvent être « échouées » (non
  rejouables après une mort). Le déroulé exact (premières quêtes, forteresse) est à vérifier par une recherche web.
- **Repères (non officiels, 0.5)** :
  - défense : ~2 000-3 000 PV effectifs en début de cartes, ~3 000+ pour les cartes avancées ; chaos positif ;
  - dégâts par seconde mono-cible : ~100 k pour passer les cartes les plus dures de justesse, 200-500 k pour
    farmer confortablement, 1 M+ pour les boss de pinacle ; auto-test : un rare meurt en moins de 3 s, sinon
    renforcer avant de monter.
- **Monter en puissance avec peu de monnaie** : résistances → vie → arme ; bagues et arme sont les achats les plus
  rentables ; crafter soi-même (Essences, Runes, Présages).
- **Quand passer au build « final »** : quand les pièces qui activent le moteur sont disponibles (unique clé, arme à
  fort dégâts, assez d'Esprit pour la méta-gemme). Avant, garder la version budget plutôt que d'acheter des
  multiplicateurs sans défense.

## 6. Fin de jeu (80+)

- 4ᵉ ascendance ; Talent charnière défensif au bon moment (Inoculation du Chaos quand l'ES suffit) ; Touche critique
  seulement avec une arme et des objets qui la portent (l'arbre n'en donne presque plus en 1.0) ; Joyaux (63 châsses
  derrière des Talents éminents en 1.0, rayon des joyaux réduit de 30 %) ; soutiens de Lignage ; uniques qui activent le
  build ; résistance au chaos 50-75 % ; Résistance maximale ; réponses à toutes les altérations. Vérifier dans PoB
  (boss de pinacle ≈ 50 % de résistances élémentaires).

## 7. Erreurs fréquentes

- Garder un rare ou un unique moins bon qu'un objet magique ; ignorer les vendeurs (attaques).
- Bottes et flacons pas à jour ; rester immobile.
- 50 % de résistance au lieu de 75 % (= dégâts élémentaires subis doublés) ; affronter le Comte Geonor sans
  résistance au froid ; oublier d'allouer les passifs de quête de résistance et d'Esprit.
- Gaspiller les Gemmes d'aptitude brutes de haut niveau ; monter des gemmes au-delà de son mana.
- Choisir une variante de récompense de quête (« Antivenin », « Enseignement karui », Tatouages) sans réfléchir au build.
- Conseiller une gemme retirée en 1.0 (Saignement I, Poison I, Volatilité…) ou un ancien nom (*Galvanic Shards*).
- Monter de palier de cartes trop vite ; négliger le seuil d'Étourdissement.
- Passer aux Touches critiques trop tôt (attendre une bonne arme).

## 8. Gabarit de plan par paliers (à adapter)

Pour chaque palier, donne :
- **Aptitudes** (et soutiens validés par `soutiens_compatibles`), avec ce qui change par rapport au palier
  précédent ;
- **Passifs** à prendre dans l'ordre (coût en points), passifs de quête à allouer, et ce qu'on respec en arrivant
  au palier ;
- **Ascendance** (points disponibles à ce palier) ;
- **Objets** : 2-3 priorités ; une base / un unique accessible ;
- **Défense** : résistances visées (pénalité de la zone comprise), vie/ES, couche ajoutée ;
- **Esprit** : réservations possibles avec l'Esprit disponible à ce moment (30 après l'Acte 1, 60 après l'Acte 3,
  110 en fin de campagne, + équipement) ;
- **Signal de passage** au palier suivant (niveau, gemme débloquée, objet obtenu, palier de cartes).

Paliers suggérés : niv. 1-15 (Acte 1) / 16-32 (Acte 2) / 33-53 (Actes 3-4) / 54-65 (Actes 5-6) / premières cartes /
cartes avancées / fin de jeu. Dans l'outil, un seul **build évolutif** (`creer_build`, `type: evolutif`) : ses étapes
vont de l'Acte 1 à la fin de jeu, chacune avec ses conseils (`etapes_build`) ; les notes du build disent ce qui vaut
pour toutes.
