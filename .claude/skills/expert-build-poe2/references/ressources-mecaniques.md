# Ressources et systèmes : Esprit, mana, attributs, points, Ensembles d'armes, gemmes, méta-gemmes

Sources : fichiers du jeu 1.0.1 (arbre, gemmes, récompenses de quête), glossaire du jeu 1.0, PoB PoE2 0.27,
notes de patch 1.0, mémoire du projet (règles vérifiées dans les données). Valeurs de coût à revérifier avec
`details_gemme` (elles varient avec le niveau de la gemme).

## Sommaire
1. Points de passif et d'ascendance
2. Ensembles d'armes
3. Attributs et prérequis
4. Esprit (budget et coûts)
5. Mana
6. Gemmes : emplacements, soutiens, paliers, lignage
7. Méta-gemmes et Énergie (Déclenchement lors de…, Évocations, Totems)
8. Charges, Rage, Ténèbres, Enchaînement, Infusions et autres ressources de combat

---

## 1. Points

- **125 Points de Talent** au niveau 100 : 99 (1 par niveau) + **26 Points de Talent d'Ensemble d'armes** donnés
  par les quêtes de la campagne, tous obtenus vers le niveau 65 (fichiers du jeu 1.0 ; PoB 0.27 en compte 24 —
  à confirmer en jeu). Les nœuds de quête de l'arbre (Esprit, résistances…) s'allouent **sans coûter de point**.
- **8 points d'ascendance** (Épreuves d'ascendance ; voir `progression.md`).
- Exceptions d'ascendance : Chasseur de sorcières « Maître d'armes » (100 Points de Talent deviennent des Points de
  Talent d'Ensemble d'armes), Maître d'armes « Maître polyvalent » (*Manifold Master* : 3ᵉ Ensemble d'armes, 6 points convertis, une
  « Maîtrise d'arme » (*Weapon Mastery*) gratuite par ensemble), nœuds « Octroie 1 point de Talent » (Oracle, Exploratrice, Maître
  d'armes). Lire `ascendances/<classe>.md`.
- Respec : payant en or, coût croissant avec le niveau ; nœuds d'attributs moins chers. Pense la respec dans le
  plan de progression (aptitude de leveling ≠ aptitude finale). (1.0 : remboursement gratuit de l'arbre pour tous
  les personnages existants.)

## 2. Ensembles d'armes

- Deux ensembles (trois avec « Maître polyvalent »). Les Points de Talent d'Ensemble d'armes s'attribuent
  **différemment dans chaque ensemble** et dans l'arbre par défaut (glossaire) ; ils ne sont actifs qu'avec
  l'ensemble correspondant. Une branche commencée avec un ensemble ne se prolonge pas avec l'autre.
- Chaque aptitude est **affectée** à un ensemble (ou suit l'ensemble actif) : elle utilise les passifs et l'arme
  de cet ensemble. Usages typiques :
  - isoler une Marque, une malédiction, Trombe ou une Évocation sur l'ensemble 2 avec des passifs dédiés ;
  - arme de mobilité / utilitaire (masse bas niveau + Bond percutant pour franchir les rebords) ;
  - deux spécialisations (physique sur l'ensemble 1, chaos sur l'ensemble 2…).
- Pièges : mauvaise affectation = Effets bénéfiques perdus ; **Esprit différent entre les ensembles** (sceptre,
  passifs d'ensemble, aptitudes persistantes propres à un ensemble — glossaire « Esprit ») = réservations qui
  sautent au changement ; les cumuls d'**Enchaînement sont perdus à la Permutation d'armes** (sauf Maître
  martial, Artiste martial).

## 3. Attributs

- Force : +2 Vie par point (moitié avec Sang de géant). Intelligence : +2 Mana par point. Dextérité : +6
  Précision par point. Aucun autre bonus inhérent (ni dégâts, ni Évasion, ni ES).
- Classe de départ (For/Dex/Int, fichiers du jeu 1.0) : Guerrier 15/7/7 ; Rôdeuse et Chasseresse 7/15/7 ;
  Mercenaire et **Duelliste** 11/11/7 ; Moine et **Ombre** 7/11/11 ; Magicienne et Sorcière 7/7/15 ;
  Druide 11/7/11. Le Duelliste part du même point de l'arbre que le Mercenaire, l'Ombre du même que le Moine.
- Prérequis d'une gemme d'aptitude mono-attribut : **157** de l'attribut au niveau 20 (niveau requis 90 ;
  infobulle de `details_gemme`). **Chaque soutien ajoute +5** (« généralement ») au prérequis de sa couleur
  sur l'aptitude. Un soutien dont le prérequis n'est pas rempli est désactivé.
- Nœuds « +5 à n'importe quel Attribut » : choix For/Dex/Int (`choisir_attributs`). Prends seulement ce qu'il
  faut pour les gemmes et l'équipement, le reste en Force (vie) en général. Les *Tattoo* de l'Acte 4 peuvent
  donner +5 d'un attribut au lieu d'une résistance.
- Contournements : Capacité d'adaptation (Légionnaire Serti : prérequis des gemmes satisfaits par l'attribut le
  plus haut), Efficacité accrue (bonus inhérents des attributs doublés, 20 % de Perte d'Attributs), Sang de géant
  (prérequis des armes martiales triplés), Voie du Poing-de-pierre (Artiste martial : les Gants deviennent des
  Poings de pierre).

## 4. Esprit

- **0 de base**. Passifs de quête de l'arbre (noms anglais en jeu, voir `progression.md`) : **110 au total** —
  +30 « Crâne florigemme » (Roi des Brumes, Freyépine, Acte 1), +30 « Crâne flêtrigemme » (Ignagduk, Le Marais des
  Azaks, Acte 3), +40 « Crâne écorcigemme » (Crypte infestée, Acte 5, zone de niveau 58), +10 « Bénédiction
  d'Uhtred » (rencontres de Vestige d'Expédition, Marcheroi). Les Interludes et Lythara n'existent plus en 1.0.
- Équipement : **sceptre** (la plus grosse source ; un seul), torse, amulette, Lance de frappe (+20 d'Esprit
  implicite en 1.0), uniques (Aubétreinte +100, Mante animique +75, Hurlement de l'Alpha +60, Étreinte du Paria
  +50…).
- Ascendance : « Guidez-moi à travers la Grâce... » (Évocateur, Esprit selon l'ES ou l'évasion du torse), Flux
  sacré (Chaman, +40 par emplacement de Charme vide), Volonté de Beidat (Infernaliste, Esprit selon la Vie
  réservée), Tacticien (réductions de coût). Étreinte de la Nuit (Ombre) : **plus d'Esprit du tout**.
- **Coûts de réservation (1.0.1, niveau 1)** :
  | Coût | Gemmes |
  |---|---|
  | 30 | Héraut de la glace, Héraut du tonnerre, Héraut de la cendre, Héraut de la peste, Héraut du sang, Danseur du vent, Danse fantomatique, Régulation des charges, Reliquats de Mana, Armure arctique, Berserk, Frénésie du combat, Convalesence, Siphonnage des éléments, Attrition, Festin sinistre, Esprits enragés, Étendard de guerre, Déclenchement lors de la mort d'une Créature, Évocation de barrière, Évocation de Ravageur |
  | 60 | Meute de loups, Mirage projeté (ex-*Mirage Archer*), Conflux élémentaire, Évocation élémentaire, Évocation féroce |
  | 100 | Déclenchement lors de Critiques, Déclenchement lors d'Altérations élémentaires, Déclenchement lors de l'Esquive, Archimage, Trinité, Rage éternelle |
  | 75 / totem | Lien ancestral (Talent charnière) |
  | variable | Créatures et compagnons (selon le niveau ; Domptage de bête) |
  Blasphème : 60 d'Esprit par malédiction. Les soutiens ajoutés à une gemme d'Esprit augmentent sa réservation
  (ex. Réfraction I : +10).
- Modificateurs : Confiance mutuelle (Talent charnière des Compagnons), Seigneur des Terres sauvages, Idolâtrie
  (Marcheuse spirituelle, efficacité de réservation par Idole) — lire leur texte.
- **Budget** : liste toujours les réservations et leur total vs l'Esprit disponible **à ce palier**
  (60 après l'Acte 3, 110 en fin de campagne sans sceptre ; bien plus en fin de jeu selon l'équipement). Ex.
  classique : 2 Hérauts (60) en milieu de campagne, puis une méta-gemme à 100 avec le sceptre.

## 5. Mana

- Mana maximal = 4 × niveau + 30 + 2 × Intelligence (PoB) ; régénération 4 %/s de base.
- Chaque soutien multiplie le coût (**Multiplicateur de Coût**, souvent 110-120 %) ; les +niveaux de gemme
  augmentent le coût. Gemmes parfois gardées bas niveau : Taillade tourbillonnante, Enchevêtrement, Volcan,
  Bombe vivante…
- Solutions : Drain de mana, Mana récupéré en tuant, Efficacité I, Esprit de Lavianga (Flacon de mana unique dont l'effet
  s'applique en permanence), régénération, Batterie surnaturelle, Magie du sang (coûts en Vie), Pacte pyromantique
  (Infernaliste). 1.0 : récupération des Flacons de Mana ×2,5 ; nouveaux passifs de Flacons de Mana (Sorcière /
  Magicienne).
- **Totems (1.0)** : le coût de l'aptitude d'un totem est payé **par le joueur** à chaque utilisation.
- Signal d'alerte : un build qui doit s'arrêter de lancer pour attendre son mana manque de *récupération*,
  pas forcément de mana maximal.

## 6. Gemmes

- **9 aptitudes** actives de base (+3 pour le Légionnaire Serti) ; jusqu'à **5 soutiens** par aptitude :
  2 châsses de soutien de base, portées à 3 / 4 / 5 par les Orbes de joaillier mineur / majeur / parfait
  (en leveling, réserve-les à l'aptitude principale). Certaines aptitudes d'ascendance gagnent des châsses avec
  le niveau du personnage (Forme vide, Protecteur sauvage). L'Encapuchonné peut « remodeler » une gemme contre de
  l'or (elle repasse alors à 2 châsses).
- On ne peut pas sertir deux copies de la même gemme d'aptitude dans les emplacements principaux.
- **Soutiens** : une même gemme de soutien peut servir sur **plusieurs aptitudes** ; **une seule gemme par
  Catégorie de soutien au sein d'une aptitude** (ex. Embrasement I et Embrasement III dans le même groupe → non ;
  texte du jeu + PoB). Toujours `soutiens_compatibles`. 1.0 : les soutiens déclencheurs s'adaptent Attaque /
  Sort, les soutiens ne supposent plus qu'une attaque touche, plusieurs soutiens liés à l'Électrocution
  marchent aussi avec le Foudroiement.
- **Paliers** → niveau du personnage pour la gemme brute : 1→1, 3→6, 5→14, 7→22, 9→31, 11→41, 13→52, 14→58 ;
  gemmes d'Esprit aux paliers 4 / 8 / 14 (niveaux 10 / 26 / 58). Niveaux de gemme → niveau requis : 5→14, 10→36,
  15→64, 16→66, 17→72, 18→78, 19→84, 20→90 (après 66, chaque niveau coûte ~6 niveaux de personnage, d'où
  l'importance des « +niveaux » d'équipement en fin de jeu).
- Paliers changés en 1.0 (exemples) : Tir de glace palier 5, Orbe des orages palier 5, Claquement palier 3,
  Faveur de l'alchimiste palier 4 ; Parade et Lever de bouclier ont maintenant des niveaux 1 à 20.
- Gemmes brutes : Aptitude (niv. 1-20, à réserver à l'aptitude principale pour les hauts niveaux), Soutien
  (paliers I à V), Esprit. Prisme de lapidaire : qualité, pour les gemmes qu'on garde.
- **Qualité** : effets propres à chaque gemme ; avec Thaumaturgie avancée (Légionnaire Serti) la qualité donne
  des effets supplémentaires.
- **Soutiens de Lignage** : très puissants, fin de jeu ; 13 nouveaux en 1.0. Le casque unique Solus Ipse modifie
  aussi les gemmes (lire son texte).
- **Gemmes retirées en 1.0** (ne s'obtiennent plus) : Saignement I à IV, Poison I à III, Bris d'armure I à III,
  Volatilité, Catharsis, pénétrations par élément (remplacées par Pénétration élémentaire), Réfutation… et
  31 soutiens **renommés** (Rupture → Fracture ouverte, Brutalité III → Brutalité pure…). `details_gemme` indique
  « ne se grave plus » pour une gemme retirée : ne la conseille pas.
- **Corruption / Flux thaumaturgique** : peut faire monter le niveau, mais irréversible.

## 7. Méta-gemmes et Énergie

Une méta-gemme héberge des aptitudes et les déclenche quand son **Énergie** atteint le maximum, puis repart à 0.
Méta-gemmes taillables en 1.0.1 : Déclenchement lors de Critiques, lors d'Altérations élémentaires, lors de
l'Esquive, lors de la mort d'une Créature ; Évocation élémentaire / de barrière / de Ravageur / féroce ; Totem
incantateur, Totem Guerrier ancestral ; Canon mortier ; Bondissement ; Mirage projeté. D'autres viennent d'objets
ou d'ascendances (Déclenchement en Bloquant, lors de l'utilisation d'un Charme, Projection de sortilèges, Forme
vide). (Il n'existe pas de « Déclenchement lors d'Électrocution ».)

- **Gain d'Énergie** (texte de `details_gemme`) : Critiques → 1 d'Énergie par Puissance de l'ennemi touché,
  modifié par le % de son Seuil d'Altération atteint (Puissance : Normal 1, Magique 2, Rare 5, Unique 20,
  glossaire) ; en 1.0 l'Énergie est plafonnée à 100 % du Seuil d'Altération de la cible. Esquive → par mètre de
  Roulade ; mort d'une Créature → selon sa Puissance ; Altérations élémentaires → par altération infligée ;
  Évocations → selon leur condition.
- Le coût d'un sort déclenché en Énergie dépend de son temps d'incantation de base → les sorts lents (Comète)
  coûtent cher : il faut **beaucoup de Touches**, pas de gros coups.
- Cadence rituelle (Talent charnière) : change le fonctionnement des Évocations (lire son texte).
- Fluctuation (soutien) : dégâts aléatoires sur les sorts déclenchés.
- **Totem incantateur** : seul le niveau du sort compte ; limite de totems relevée par Bois de cœur sans nom
  (Oracle, +1), Mante animique (+1), Lien ancestral (×2, 75 d'Esprit par totem). Les totems utilisent vos
  statistiques, vos temps de recharge, vos charges et vos Infusions, et vous payez leurs coûts.

## 8. Ressources de combat

- **Charges** (d'endurance / de frénésie / de pouvoir) : 3 maximum chacune, 15 s ; **aucun bonus inhérent** —
  ce sont des ressources consommées par des aptitudes (Tir de barrage, Frappe fulgurante, Totem incantateur,
  Forme vide…) ou par Régulation des charges. 1.0 : l'arbre perd la plupart de ses « charges maximales »
  (+2 → +1). Résonance permute les types ; Conducteur de Charges les donne aux alliés.
- **Rage** : 1 % Davantage de dégâts d'Attaque par cumul, 30 maximum, perte de 1 toutes les 0,2 s (suspendue 4 s
  quand on en gagne ou qu'on subit des dégâts), une Touche toutes les 0,5 s au plus (glossaire). Faim primitive
  la transforme. **Rage et Ténèbres s'excluent** (gagner l'une fait perdre l'autre s'il n'y a pas de place).
- **Ténèbres** (Ombre, 1.0, glossaire) : les Attaques d'Embuscade dépensent toutes vos Ténèbres
  pour 2 % Davantage de dégâts par Ténèbres ; 30 maximum par défaut ; elles ne diminuent que si vous n'en gagnez
  pas pendant 30 s. Liées à la **Furtivité** : une aptitude utilisée en étant Furtif tend une **Embuscade** et
  rompt la Furtivité ; les Pièges et les Marques ne la rompent pas.
- **Postures** (Duelliste, 1.0) : certaines Aptitudes à l'Épée peuvent être maintenues pour entrer en **Posture
  de préparation** (Canalisée) et gagnent des effets plus puissants ; soutiens Posture d'envergure, Posture
  défensive.
- **Enchaînement** : cumuls gagnés par les Frappes, perdus après **6 s** sans nouveau cumul et à la Permutation
  d'armes (sauf Maître martial) ; consommés par des aptitudes (Cloche tempétueuse…) ; soutiens Culmination I / II,
  Enchaînement destructeur I / II, Enchaînement maîtrisé.
- **Accélération** (soutien, ex-*Momentum*) : après 2 m parcourus pendant l'utilisation, 40 % Davantage de dégâts
  pour le reste de l'utilisation.
- **Infusions et Reliquats** (Magicienne) : certaines aptitudes (Claquement, Bombe de givre…) créent des Reliquats
  d'Infusion élémentaire ; ramasser un Reliquat donne l'Infusion **20 s** ou jusqu'à sa consommation, **3 de
  chaque type** au maximum (glossaire) ; chaque répétition d'une aptitude doit consommer sa propre Infusion.
  Équilibre élémentaire change l'élément des Reliquats.
- **Gloire** (Étendard de guerre, Marteau des Dieux, Chevalier), **Vent porteur** (Sagittaire), **Plumes**
  (Marcheuse spirituelle) : ressources d'ascendance/aptitude — lire le texte dans `ascendances/`. L'Instabilité
  n'existe plus en 1.0.
