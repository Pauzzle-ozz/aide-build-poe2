# 1.2 — Nouveautés de la 1.0

*Étape 1.2 du [plan](../PLAN.md), faite le 21/12/2026. Sources principales : notes de version officielles
**1.0.0** (<https://pathofexile2.com/community/post/683>, publiées le 08/12/2026), **1.0.0b**
(<https://pathofexile2.com/community/post/8442>, 14/12), **1.0.0c** (<https://pathofexile2.com/community/post/12865>, 17/12)
et leurs correctifs ; page officielle <https://pathofexile2.com/fullrelease> ; communiqué de presse du 12/11/2026
(<https://www.pathofexile.com/forum/view-thread/4013917>). Recoupé avec les fichiers du jeu 1.0.0c
(`sources/jeu-1.0.0c/`, voir [01](01-fichiers-du-jeu.md)).*

**Repères de fiabilité utilisés dans ce document**
- **[officiel]** : écrit dans les notes de version, la page Full Release ou un communiqué de Grinding Gear Games.
- **[données]** : constaté dans les fichiers du jeu 1.0.0c (tables exportées à l'étape 1.1).
- **[secondaire]** : site communautaire (poe2db, poe-vault, ConquestCapped…), à revérifier.
- Noms : nom FR officiel tiré des fichiers du jeu (même ligne en anglais et en français). *Italique + ⚠* = le nom
  est identique à l'anglais dans les fichiers FR 1.0.0c (non traduit) ou introuvable : on garde l'anglais.
- Les dates de publication sont celles affichées par le forum (heure locale de la machine).

## En bref

- **Sortie** : la 1.0 (« Full Release ») est sortie le **11 décembre 2026 (PST)**, en jeu gratuit, sur PC, Mac,
  Steam, Epic, PlayStation et Xbox **[officiel]**. Le client installé (1.0.0c) correspond au patch du 17/12 et à
  ses correctifs jusqu'au 18/12.
- **10 classes jouables** : Duelliste et Ombre arrivent ; Maraudeur et Templier restent absents (présents dans les
  données sans ascendance réelle) **[officiel + données]**.
- **26 ascendances**, dont 4 nouvelles : Chevalier et Maître d'armes (Duelliste), Assassin et Infiltrateur (Ombre).
  Le Maître d'armes donne un **troisième Ensemble d'armes** **[officiel + données]**.
- **Campagne complète en 6 actes, Interludes supprimés** ; Acte 5 = zones de niveau 54 à 60, Acte 6 = 61 à 64,
  fin de jeu à partir de 65 **[officiel + données]**.
- **Arbre passif refondu, remboursement gratuit pour tous** : 63 châsses de joyau déplacées derrière les notables,
  au moins 522 nouveaux passifs, 6 nouvelles clés de voûte, *Danse avec la Mort* retirée, presque toutes les
  Chances de Touche critique retirées de l'arbre **[officiel]**.
- **57 nouvelles aptitudes** (23 Duelliste, 29 Ombre dont 8 pièges, 5 autres) et de nouvelles mécaniques :
  Furtivité, Ténèbres, Ombres (*Shades*), Postures **[officiel]**.
- **Gemmes de soutien** : 84 nouvelles (dont 13 de Lignage), 49 retirées (38 entrées des notes), 31 renommées ;
  Pénétration élémentaire remplace les trois pénétrations ; Volatilité supprimée **[officiel]**.
- **Objets** : nouvelles classes Épées à une main / à deux mains, Dagues, Pièges ; les boucliers sont scindés en
  Pavois, Écus et Targes (+ Bocles) ; qualité maximale portée à **50 %** ; bonus de niveaux de gemmes des armes de
  lanceur réduits et passés en **préfixes**, dégâts de sort des préfixes en **« davantage »** **[officiel]**.
- **Uniques** : 67 « nouveaux » (dont 6 qui remplacent d'anciens uniques), 50 retravaillés, 66 rééquilibrés
  **[officiel]**.
- **Mécaniques chiffrées modifiées** : Saignement 30 % (au lieu de 15 %), Poison 4 s (au lieu de 2 s),
  Embrasement 5 s (au lieu de 4 s), Exposition −30 % (au lieu de −20 %), Armure complètement brisée +25 %
  (au lieu de +20 %), Empalement limité à 20 cumuls, 6 emplacements de Charmes au maximum, « Temps d'attaque
  total » remplacé par « Temps d'attaque supplémentaire » **[officiel]**.
- **Traduction FR incomplète dans le client 1.0.0c** : ascendance Maître d'armes, clé de voûte Étreinte de la Nuit,
  quelques aptitudes et uniques restent en anglais dans les fichiers FR **[données]**.

---

## Classes et ascendances

### Classes

| Nom FR | Nom EN | Statut | Détail |
|---|---|---|---|
| Duelliste | Duelist | **ajoutée** (jouable) | Épées ; départ partagé avec le Mercenaire (`DUELIST`) ; 140 nouveaux passifs dans cette zone ; mécanique des Postures (Posture de préparation, Posture du sang, Posture du sable) **[officiel]** |
| Ombre | Shadow | **ajoutée** (jouable) | Dagues, Pièges, Ombres (*Shades*, copies d'ombre) ; départ partagé avec le Moine (`SIX`) ; 166 nouveaux passifs ; Furtivité et Ténèbres **[officiel]** |
| Guerrier, Rôdeuse, Chasseresse, Sorcière, Magicienne, Mercenaire, Moine, Druide | Warrior, Ranger, Huntress, Witch, Sorceress, Mercenary, Monk, Druid | déjà jouables | 8 classes de l'accès anticipé (modifiées par l'arbre, les gemmes et les ascendances) |
| Maraudeur, Templier | Marauder, Templar | **non jouables** | Présentes dans `Characters` mais leurs ascendances sont des lignes `[DNT-UNUSED]` **[données]** ; le communiqué annonce « ten playable classes » **[officiel]** |

### Ascendances

Le communiqué du 12/11 annonce **26 ascendances** : c'est exactement le compte des ascendances réelles des données
(3 Guerrier, 2 Rôdeuse, 3 Chasseresse, 3 Sorcière, 3 Magicienne, 3 Mercenaire, 3 Moine, 2 Druide, 2 Duelliste,
2 Ombre), la Liche abyssale étant une **variante** de la Liche (`BaseAscendancy` = Liche, 4 nœuds) **[données]**.

Changement général : les nœuds à choix multiples s'affichent désormais en **liste** (plus en cercle) ; les
personnages existants doivent refaire leurs choix **[officiel]**.

| Nom FR | Nom EN | Classe | Statut | Détail |
|---|---|---|---|---|
| Chevalier | Knight | Duelliste | **ajoutée** | *Squire* (compagnon équipable qui utilise toute Gemme d'aptitude de mêlée), *War Banners* aux couleurs des empires, *Mounted Charge* **[officiel, communiqué]** ; 26 nœuds **[données]** |
| Maître d'armes | Master at Arms | Duelliste | **ajoutée** | Nœud *Manifold Master* : « Gain an additional Weapon Set / Select 1 free Weapon Mastery for each Weapon Set » ; nœuds à choix (*Formative Years*, *Lessons in War* → 4 nœuds *Warband*, *Traditions of Combat*) ; 95 nœuds ; **textes des nœuds non traduits en FR** **[données]**. Disponibilité : voir « Points non confirmés » |
| Assassin | Assassin | Ombre | **ajoutée** | Aptitude Traqueur sanguinaire (*Bloodstalker*, choisit une proie) citée dans 1.0.0c **[officiel]** |
| Infiltrateur | Infiltrator | Ombre | **ajoutée** | Appelé « Saboteur » par erreur sur l'infographie, corrigé par GGG **[officiel, fil du communiqué]** |
| Héraut de la guerre | Warbringer | Guerrier | modifiée | Blocage des petits passifs 8 % (6 %), Mur de bois 30 % (20 %), Esprits ancestraux enrichis |
| Forgeron de Kitava | Smith of Kitava | Guerrier | modifiée | Arme manifestée : 50 % davantage de dégâts ; sort de feu de *Heat of the Forge* 20–400 % |
| Titan | Titan | Guerrier | modifiée | *Earthbreaker* : 35 % de Chances cumulatives de réplique (25 %) |
| Oracle | Oracle | Druide | modifiée | *Harmony Within*, *Forced Outcome* (50 % au lieu de 30 %), *First Sting* |
| Tacticien | Tactician | Mercenaire | modifiée | *Whoever Pays Best* : double Gloire max ; Bannières sans limite devenues la règle |
| Chasseur de sorcières | Witch Hunter (`Witchhunter`) | Mercenaire | modifiée | Barrière de *Sorcery Ward* plafonnée à 5 000 (32 000) |
| Légionnaire Serti | Gemling Legionnaire | Mercenaire | modifiée | Effets de qualité de *Advanced Thaumaturgy* revus pour ~70 aptitudes |
| Sagittaire | Deadeye | Rôdeuse | modifiée | Changement de description seulement |
| Exploratrice | Pathfinder | Rôdeuse | modifiée | Concoctions revues (Acide → Poison nécrotique + nuage de gaz), *Sustainable Practices* 60 % |
| Marcheuse spirituelle | Spirit Walker | Chasseresse | modifiée | 2 nouvelles bêtes uniques apprivoisables (*The Vermin Lord*, *Siro*) ; nœuds renommés L'Équilibre de la Mórrigan, La Guidance de la Catha |
| Ritualiste | Ritualist | Chasseresse | modifiée | *Wildwood Persistence*, *Mind Phylacteries* 20 %, *Blood Boil* retravaillé |
| Mage de sang | Blood Mage | Sorcière | **retravaillée** | + Domination du sang (aptitude Domination) ; Pointes de sang → Exsanguination ; Marées sanguines → Réserve de sang ; *Gore Spike* **retiré** |
| Infernaliste | Infernalist | Sorcière | **retravaillée** | Pacte pyromantique retravaillé ; Molosse infernal fidèle n'est plus un Compagnon ; + Meute fidèle, Vassal de K'Tash (Invocation de Mage démoniaque), Pacte infernal (choix : Pacte de Beidat / de Ghorr / de K'Tash) ; *Bringer of Flame*, *Grinning Immolation*, *Seething Body* **retirés** |
| Liche | Lich | Sorcière | modifiée | Description de *Price of Power* seulement |
| Liche abyssale | Abyssal Lich | Sorcière (variante de Liche) | modifiée | Bonus des âmes de *Umbral Well* revus |
| Disciple de Varashta | Disciple of Varashta | Magicienne | modifiée | *Ruzhan's Trap* renommé Manœuvre de Ruzhan (*Ruzhan's Gambit*) |
| Tisseuse d'orages | Stormweaver | Magicienne | modifiée | Tempête élémentaire : 20 % davantage de dégâts |
| Acolyte de Chayula | Acolyte of Chayula | Moine | **retravaillée** | + Ordre des Gardiens (Compagnon), Enseignements partagés (Voie du Rêveur), Héraut du Rêveur (Héraut de Chayula + Courroux du Rêveur) ; *Unravelling* devient un choix à 4 options ; *Inner Turmoil* **retiré** |
| Artiste martial | Martial Artist | Moine | modifiée | Modificateurs des gants de pierre réduits ; « par niveau » → « par 2 niveaux » |
| Évocateur | Invoker | Moine | modifiée | 15 % de dégâts en plus en Froid / Foudre (10 %) ; *Elemental Expression* devient une Attaque |
| Amazone, Chronomancienne, Chaman | Amazon, Chronomancer, Shaman | — | non citées | Aucune modification annoncée |

---

## Campagne

- **Actes 5 et 6 ajoutés** : retour à Oriath ; **24 zones** pour les deux actes, **18 nouveaux boss uniques**, plus de
  20 rencontres « Champion Rare » ; plus de 120 nouveaux types de base au style des actes 5 et 6 **[officiel]**.
- **Interludes supprimés** ; « leur contenu a été déplacé ailleurs dans le jeu » (sans détail). Quêtes désactivées :
  *Recruit the Ezomytes*, *Recruit the Maraketh*, *Recruit the Vaal*, *Clearing the Way*, *Howling Winds*,
  *Siege of Oriath*. Les bonus du repère des Sept Piliers (Qimah) sont retirés des personnages existants
  **[officiel]**.
- L'expérience gagnée pendant la campagne a été ajustée pour éviter d'être sous-niveau **[officiel]**.

### Niveaux de zone par acte **[données]**

| Acte | Zones (hors `[DNT]`) | Niveau des zones | Ville |
|---|---|---|---|
| Acte 1 | 17 | 1 à 15 | Campement de la Clairière (*Clearfell Encampment*) |
| Acte 2 | 22 | 16 à 32 | La Caravane des Arduras (*The Ardura Caravan*) |
| Acte 3 | 20 | 33 à 45 | Campement de la Ziggourat (*Ziggurat Encampment*) |
| Acte 4 | 22 | 46 à 53 | Marcheroi (*Kingsmarch*) |
| **Acte 5** | 18 | **54 à 60** | La Cachette (*The Hideaway*) |
| **Acte 6** | 8 | **61 à 64** | Tout ce qu'il reste (*All That Remains*) |
| Fin de jeu | — | 65 et plus | — |

**Zones des actes 5 et 6** **[données]** :

| Nom FR | Nom EN | Niveau |
|---|---|---|
| Le Port d'Oriath | Oriath Harbour | 54 |
| Les Bas quartiers de Théopolis | Slums of Theopolis | 54 |
| Les Citernes | The Cisterns | 55 |
| Square des mécènes | Plaza of Patrons | 55 |
| La Grande arène | The Grand Arena | 56 |
| Panthéon éternel | Eternal Pantheon | 56 |
| Tombeaux sanctifiés | The Hallowed Tombs | 56 |
| Domaines déchus | Fallen Estates | 57 |
| Jardins de Cécilia | Gardens of Cecilia | 57 |
| Domaine du Haut Templier | Estate of the High Templar | 58 |
| La Crypte | The Undercroft | 58 |
| Crypte infestée | Blighted Crypt | 58 |
| Berceau des Neuf | Cradle of the Nine | 59 |
| Le Hall de la Procession | The Procession Hall | 59 |
| Antre du plaisir | Den of Pleasure | 59 |
| Les Terrasses nobles | Noble Terraces | 60 |
| Place du Sauveur | Square of the Saviour | 60 |
| Étendue corrompue | Corrupted Expanse | 61 |
| Le Rêve d'Asala | Asala's Dream | 61 |
| Le Rêve de Doryani | Doryani's Dream | 61 |
| Le Rêve de Tavakai | Tavakai's Dream | 61 |
| Le Rêve d'Oriana | Oriana's Dream | 63 |
| Le Domaine de la Bête | Domain of the Beast | 64 |
| Le Nexus du Cauchemar | Nexus of Nightmare | 64 |

### Pénalité de résistance par niveau de zone **[données]**

Table `ResistancePenaltyPerAreaLevel` de la 1.0.0c (les paliers tombent sur les changements d'acte) :

| Niveau de zone | Pénalité aux Résistances élémentaires | Correspond à |
|---|---|---|
| 1 à 15 | 0 % | Acte 1 |
| 16 à 32 | −10 % | Acte 2 |
| 33 à 44 | −20 % | Acte 3 |
| 45 à 53 | −30 % | fin de l'Acte 3, Acte 4 |
| 54 à 59 | −40 % | Acte 5 |
| 60 à 64 | −50 % | fin de l'Acte 5, Acte 6 |
| 65 et plus | −60 % | fin de jeu |

Un guide communautaire donne les mêmes valeurs (Acte 5 −40 %, Acte 6 −50 %, cartes −60 %) **[secondaire]**.
Les notes officielles ne parlent pas de la pénalité.

### Les entrées « Conquerors » de la table `Acts`

`ConquerorsEzomytes`, `ConquerorsMaraketh`, `ConquerorsKarui` (numéros d'acte 11 à 13, libellés FR « Ville
ézomyte », « Ville maraketh », « Ville karuie », ville = celle de la fin de jeu) **ne sont pas des actes de la
campagne** : ce sont les trois factions de la ligue *Conquerors of Wraeclast*, avec leurs châteaux dans `WorldAreas`
(*Rathmire Castle* ézomyte, *Lazarin Castle* maraketh, *Morukoa Castle* karui, niveau 80) **[données]**. La ligue
propose de « choisir entre trois factions » **[officiel]**. → À exclure de la liste des actes dans l'outil.

---

## Gemmes

### Nouvelles aptitudes du Duelliste (23) **[officiel]**

| Nom FR | Nom EN | Statut | Détail |
|---|---|---|---|
| Parade arcanique | Arcane Parry | ajoutée |  |
| Lame conductrice | Blade Conduit | ajoutée |  |
| Plongée de lame | Blade Plunge | ajoutée |  |
| Lame ensanglantée | Bloodied Blade | ajoutée |  |
| Taillade chargée | Charged Slash | ajoutée |  |
| Cyclone | Cyclone | ajoutée |  |
| Entaille tellurique | Earthrend | ajoutée |  |
| Frappes résonnantes | Echoing Strikes | ajoutée |  |
| Engagement | Engage | ajoutée |  |
| Éviscération | Eviscerate | ajoutée |  |
| *Gladiator's Prowess* ⚠ | Gladiator's Prowess | ajoutée |  |
| Hémorragie | Haemorrhage | ajoutée |  |
| Intimidation | Intimidate | ajoutée |  |
| Perforation | Perforate | ajoutée |  |
| Pluie d'acier | Rain of Steel | ajoutée |  |
| Ruée lacérante | Rending Dash | ajoutée |  |
| Balayage de sable | Sand Scour | ajoutée |  |
| *Sandblast* ⚠ | Sandblast | ajoutée |  |
| Métal bouillonnant | Seething Metal | ajoutée |  |
| Vents tranchants | Slicing Winds | ajoutée |  |
| *Shock and Awe* ⚠ | Shock and Awe | ajoutée |  |
| *Skewer* ⚠ | Skewer | ajoutée |  |
| Tranche-monde | Worldcutter | ajoutée |  |

### Nouvelles aptitudes de l'Ombre (29) **[officiel]**

Les 8 pièges correspondent aux « eight trap types » du communiqué.

| Nom FR | Nom EN | Statut | Détail |
|---|---|---|---|
| Lame de la nuit | Blade of Night | ajoutée |  |
| Vortex de lames | Blade Vortex | ajoutée |  |
| Voile des ténèbres | Cloak of Darkness | ajoutée |  |
| Piège à dispersion | Cluster Trap | ajoutée | Piège |
| Croc de cobra | Cobra Lash | ajoutée |  |
| Piège percutant | Concussive Trap | ajoutée | Piège |
| Plan de secours | Contingency Plan | ajoutée |  |
| Détonation | Detonate | ajoutée |  |
| Duplicité | Duplicity | ajoutée |  |
| Éclipse | Eclipse | ajoutée |  |
| Piège foudroyant | Electrocution Trap | ajoutée | Piège |
| Couteaux éthérés | Ethereal Knives | ajoutée |  |
| Piège incendiaire | Fire Trap | ajoutée | Piège |
| Piège gelant | Freezing Trap | ajoutée | Piège |
| Marché sinistre | Grim Bargain | ajoutée |  |
| Tranchant dentelé | Jagged Edge | ajoutée |  |
| Cauchemar | Nightmare | ajoutée |  |
| Piège du néant | Null Trap | ajoutée | Piège |
| Volée pestilentielle | Pestilent Volley | ajoutée |  |
| Piège de poison | Poison Trap | ajoutée | Piège |
| Collecteur de débris | Scrap Collector | ajoutée |  |
| Assaut ombreux | Shadow Assault | ajoutée |  |
| Extraction ombreuse | Shadow Extraction | ajoutée |  |
| Linceul | Shroud | ajoutée |  |
| Morsure de vipère | Viper's Bite | ajoutée |  |
| Frappe de vipère | Viper Strike | ajoutée |  |
| *Weaver's Trap* ⚠ | Weaver's Trap | ajoutée | Piège |
| Lames tourbillonnantes | Whirling Blades | ajoutée |  |
| Murmures des damnés | Whispers of the Damned | ajoutée |  |

### Autres nouvelles aptitudes **[officiel]**

| Nom FR | Nom EN | Statut | Détail |
|---|---|---|---|
| Forge en fusion | Molten Forge | ajoutée | Masse |
| Rage sanguinaire | Blood Rage | ajoutée | Lance |
| *Spirits of Solerai* ⚠ | Spirits of Solerai | ajoutée | Magicienne, aptitude persistante |
| Extraction d'âme | Soul Extraction | ajoutée | Occulte ; retire la Décomposition |
| Déchirure d'âme | Soulrend | ajoutée | Occulte ; accordée par la nouvelle base Bâton déchirant (*Rending Staff*), appelée « Soul Rend » dans les notes |

Aptitudes accordées par les ascendances (nouvelles) : Domination, Exsanguination, Réserve de sang, Invocation de
Mage démoniaque, Pacte de Beidat / de Ghorr / de K'Tash, Voie du Rêveur, Héraut de Chayula, Courroux du Rêveur
**[officiel + données]**.

### Aptitudes renommées, retirées, changées de palier

| Nom FR | Nom EN 1.0 | Statut | Détail |
|---|---|---|---|
| Éclats électrochoquants | Shockburst Shards | renommée | ex-*Galvanic Shards* ; palier 9 (au lieu de 5) ; n'inflige plus d'Électrocution, n'accumule plus de Foudroiement, ne fait plus de chaîne |
| Carreaux galvaniques | Galvanic Rounds | renommée | ex-*Shockburst Rounds* ; palier 5 (au lieu de 11). **Les deux noms sont échangés** : dans les données, `SkillGemGalvanicShards` s'appelle désormais Shockburst Shards et `SkillGemShockburstRounds` Galvanic Rounds **[données]** (la section « microtransactions » des notes dit l'inverse) |
| Mirage projeté | Projected Mirage | renommée | ex-*Mirage Archer* (gemme d'Esprit) |
| Manœuvre de Ruzhan | Ruzhan's Gambit | renommée | ex-*Ruzhan's Trap* (Disciple de Varashta) |
| Réfutation | Refutation | **retirée** | « Can no longer be obtained » |
| Convalesence | Convalescence | modifiée | n'est plus proposée sur la page Sorcière de la taille des gemmes d'Esprit |
| Esprits enragés | Raging Spirits | modifiée | proposée sur la page Sorcière au lieu de Magicienne |
| Tir de glace | Ice Shot | palier | palier 5 |
| Flèches à pointe de glace | Ice-Tipped Arrows | palier | palier 9 |
| Carreaux à déflagration orageuse | Stormblast Bolts | palier | palier 11 (au lieu de 9) |
| Orbe des orages | Orb of Storms | palier | palier 5 (au lieu de 3) |
| Claquement | Snap | palier | palier 3 (au lieu de 5) |
| Faveur de l'alchimiste | Alchemist's Boon | palier | gemme d'Esprit persistante palier 4 (au lieu de 14) |
| Parade, Lever de bouclier | Parry, Raise Shield | modifiée | ont maintenant des niveaux 1 à 20 (un seul niveau avant) |

Soutiens qui changent de palier **[officiel]** : Malédiction intensifiée (*Heightened Curse*) palier 5,
*Hexbloom* ⚠ palier 2, Sol tenace I palier 3 (2), Sol tenace II palier 5 (3), Réarmement I palier 1 (3),
*Remnant Potency I* ⚠ palier 3 (2), Résonance des Reliquats palier 5 (3), Reliquats altruistes palier 5 (2).

### Changements de système (aptitudes et gemmes) **[officiel]**

- **Temps d'attaque total supprimé**, remplacé par le **Temps d'attaque supplémentaire** (profite de la Vitesse
  d'attaque globale) ; certaines aptitudes de déplacement ont un temps d'utilisation minimal.
- **Recharges** : la plupart démarrent quand l'effet commence (une interruption ne consomme plus la recharge) ;
  contourner une recharge la relance.
- **Totems** : le coût de l'aptitude est payé par le joueur à chaque utilisation ; les totems utilisent les recharges,
  charges et infusions du joueur.
- **Renforcement ancestral** : crée 2 ancêtres qui infligent 50 % moins de dégâts ; marche avec les Frappes
  canalisées.
- **Créatures** : nouveau type **Mort-vivant** (Réanimation en Zombie, Esprits enragés, squelettes, Spectres…) ;
  calcul des dégâts des Spectres et bêtes apprivoisées corrigé (≈ 25 % moins au niveau 10, 55 % au niveau 20,
  70 % au niveau 30 sur les sorts et les dégâts ajoutés) ; Adjonction spectrale coûte jusqu'à 35 % d'Esprit en moins
  pour les monstres faibles ; Compagnons ressuscitent en 15 s (autres Créatures 7,5 s).
- **Arbalètes** : les aptitudes de munitions rechargent en arrière-plan et paient leur coût à l'utilisation (coûts
  en Mana listés dans les notes) ; les grenades consomment une recharge par grenade.
- **Soutiens** : les soutiens déclencheurs qui infligeaient des dégâts d'Attaque ou de Sort s'adaptent à l'aptitude
  soutenue ; les soutiens ne supposent plus qu'une attaque touche (Forme vide, lancer de Piège) ; plusieurs
  soutiens liés à l'Électrocution marchent aussi avec le Foudroiement.
- **Aptitudes déclenchées à coût 0** : n'ont plus de coût du tout (les coûts ajoutés ne s'appliquent plus).
- **L'Encapuchonné** (*The Hooded One*) peut « remodeler » une gemme contre de l'or en gemme brute du même type et niveau ;
  en 1.0.0c, il prévient qu'une gemme avec des châsses de soutien ajoutées repassera à 2 châsses.
- **Esprit** : aucune modification des sources d'Esprit n'est annoncée. Changements liés : clé de voûte Étreinte de la
  Nuit (« vous n'avez pas d'Esprit »), implicite +20 d'Esprit sur la Lance de frappe (*Striking Spear*), réductions
  d'Esprit de plusieurs uniques.
- **Gemmes Méta** : correctifs seulement (*Cast on Critical* : multiplicateur caché retiré ; *Cast on Elemental
  Ailment* ; Énergie plafonnée à 100 % du Seuil d'Altération de la cible).

### Nouvelles Gemmes de soutien (13 de Lignage + 71 autres) **[officiel]**

| Nom FR | Nom EN | Statut | Détail |
|---|---|---|---|
| Reproche de Sombrelangue | Darktongue's Reproach | ajoutée | soutien de Lignage |
| Fléau du Grand loup | Greatwolf's Bane | ajoutée | soutien de Lignage |
| Volée d'Hyrri | Hyrri's Draw | ajoutée | soutien de Lignage |
| Ambition d'Innocence | Innocence's Ambition | ajoutée | soutien de Lignage |
| Vent violent de Lundara | Lundara's Gale | ajoutée | soutien de Lignage |
| Fierté de Méginord | Meginord's Pride | ajoutée | soutien de Lignage |
| Feu de Ngamahu | Ngamahu's Fire | ajoutée | soutien de Lignage |
| Dévotion de Sévira | Sevira's Devotion | ajoutée | soutien de Lignage |
| Malfaisance de Sévira | Sevira's Malice | ajoutée | soutien de Lignage |
| Voracité de Silas | Silas' Hunger | ajoutée | soutien de Lignage |
| Lamentation de Péché | Sin's Lament | ajoutée | soutien de Lignage |
| Malveillance de Soléraï | Solerai's Spite | ajoutée | soutien de Lignage |
| Gouverne de Viridi | Viridi's Lead | ajoutée | soutien de Lignage |
| Reliquats abondants I | Abundant Remnants I | ajoutée | |
| Reliquats abondants II | Abundant Remnants II | ajoutée | |
| Amplification | Amplification | ajoutée | |
| Avantage ancestral | Ancestral Advantage | ajoutée | |
| Brasier ancestral | Ancestral Inferno | ajoutée | |
| Implosion d'armure | Armour Implosion | ajoutée | |
| Mana atmosphérique | Atmospheric Mana | ajoutée | |
| Ombres enjôleuses | Beguiling Shades | ajoutée | |
| Jaillissement de lames | Blade Eruption | ajoutée | |
| Ravage sanglant | Blood Reave | ajoutée | |
| Fureur sanguinaire | Bloodthirst | ajoutée | |
| Verrouillage destructeur | Breaking Pin | ajoutée | |
| Posture d'envergure | Cleaving Stance | ajoutée | |
| Inhibiteur de froid | Cold Inhibitor | ajoutée | |
| Combustion | Combustion | ajoutée | |
| Dissimulation | Conceal | ajoutée | |
| Décomposition | Decay | ajoutée | |
| Posture défensive | Defensive Stance | ajoutée | |
| Démembrement I | Dismember I | ajoutée | |
| Démembrement II | Dismember II | ajoutée | |
| Durabilité II | Durability II | ajoutée | |
| Pénétration élémentaire | Elemental Penetration | ajoutée | |
| Sables abrasifs | Eroding Sands | ajoutée | |
| Intensification totémique | Escalating Totems | ajoutée | |
| Excision | Excision | ajoutée | |
| Repli explosif | Explosive Retreat | ajoutée | |
| Inhibiteur de feu | Fire Inhibitor | ajoutée | |
| Fontaine de Colère | Font of Anger | ajoutée | |
| Depuis les confins glacés | From the Icy Brink | ajoutée | |
| Lames galvanisantes I | Galvanising Blades I | ajoutée | |
| Lames galvanisantes II | Galvanising Blades II | ajoutée | |
| Carnage glorieux | Glorious Carnage | ajoutée | |
| Entaille | Gouge | ajoutée | |
| Tige conductrice | Grounding Rod | ajoutée | |
| Tempête grandissante | Growing Storm | ajoutée | |
| Fatalité inexorable | Imminent Doom | ajoutée | |
| Lame empalante I | Impaling Blade I | ajoutée | |
| Lame empalante II | Impaling Blade II | ajoutée | |
| Lame empalante III | Impaling Blade III | ajoutée | |
| Amélioration infernale | Infernal Empowerment | ajoutée | |
| Inhibiteur d'infusions | Infusion Inhibitor | ajoutée | |
| Inhibiteur de foudre | Lightning Inhibitor | ajoutée | |
| Bombardement lunaire | Lunar Bombardment | ajoutée | |
| *Multitrap* ⚠ | Multitrap | ajoutée | |
| Plaie béante | Open Wound | ajoutée | |
| Plaie béante II | Open Wound II | ajoutée | |
| Surcanalisation | Overchannel | ajoutée | |
| Fureur écrasante | Overpowering Fury | ajoutée | |
| Verrouillage prolongé | Pinned | ajoutée | |
| Détonation contrôlée | Planned Fuse | ajoutée | |
| Foudroiement prolongé | Prolonged Electrocution | ajoutée | |
| Marionnettiste I | Puppet Master I | ajoutée | |
| Marionnettiste II | Puppet Master II | ajoutée | |
| Trempe | Quench | ajoutée | |
| Répit | Reprieve | ajoutée | |
| Ombres résistantes I | Resilient Shades I | ajoutée | |
| Ombres résistantes II | Resilient Shades II | ajoutée | |
| *Sand and Death* ⚠ | Sand and Death | ajoutée | |
| Tempête de sable | Sandstorm | ajoutée | |
| Flamme calcinante III | Searing Flame III | ajoutée | |
| Lames affûtées | Sharpened Blades | ajoutée | |
| Parade fracassante | Shattering Parry | ajoutée | |
| Cible facile | Sitting Duck | ajoutée | |
| Arachnobots | Skitterbots | ajoutée | |
| Tir spectral cadencé | Spectral Staggershot | ajoutée | |
| Tir spectral jumelé | Spectral Twinshot | ajoutée | |
| Glace à fragmentation | Splintering Ice | ajoutée | |
| Sol instable | Unstable Ground | ajoutée | |
| Vampirisme | Vampirism | ajoutée | |
| Ombres instables | Volatile Shades | ajoutée | |
| Lames de vent | Wind Blades | ajoutée | |

### Gemmes de soutien retirées (38 lignes des notes, 49 gemmes) **[officiel]**

« Can no longer be obtained » : les exemplaires existants restent, sauf mention contraire.

| Nom FR | Nom EN | Statut | Détail |
|---|---|---|---|
| Mélange | Admixture | retirée | Ne peut plus être obtenue |
| Alignement I / Alignement II / Alignement III | Alignment I, II, and III | retirée | Ne peut plus être obtenue |
| Bris d'armure / Bris d'armure II / Bris d'armure III | Armour Break I, II, III | retirée | Ne peut plus être obtenue ; les gemmes existantes donnent l'effet de *Break Endurance* (même famille) |
| Barbelés III | Barbs III | retirée | Ne peut plus être obtenue |
| Saignement I / Saignement II / Saignement III / Saignement IV | Bleed I, II, III, and IV | retirée | Ne peut plus être obtenue |
| Angle mort | Blindside | retirée | Ne peut plus être obtenue |
| Prime II | Bounty II | retirée | Ne peut plus être obtenue |
| Fissures ramifiées I | Branching Fissures | retirée | Ne peut plus être obtenue |
| Cerveau de Brutus | Brutus' Brain | retirée | Ne peut plus être obtenue |
| Brillance de Catha | Catha's Brilliance | retirée | Ne peut plus être obtenue |
| Catharsis | Catharsis | retirée | Ne peut plus être obtenue ; les exemplaires existants sont supprimés à la connexion |
| — | Cold Penetration | retirée | Ne peut plus être obtenue ; convertie en Pénétration élémentaire |
| Compassion | Commiserate | retirée | Ne peut plus être obtenue |
| Barrière crépitante | Crackling Barrier | retirée | Ne peut plus être obtenue |
| Excision | Excise | retirée | Ne peut plus être obtenue |
| Exécration | Execrate | retirée | Ne peut plus être obtenue |
| — | Fire Penetration | retirée | Ne peut plus être obtenue ; convertie en Pénétration élémentaire |
| Pénétration du feu II | Fire Penetration II | retirée | Ne peut plus être obtenue |
| Incision | Incision | retirée | Ne peut plus être obtenue |
| Critique inexorable | Inexorable Critical I | retirée | Ne peut plus être obtenue |
| — | Inexorable Critical II | retirée | Ne peut plus être obtenue |
| — | Lighting Penetration | retirée | Ne peut plus être obtenue ; convertie en Pénétration élémentaire |
| Atteinte | Overreach | retirée | Ne peut plus être obtenue |
| Sol tenace III | Persistent Ground III | retirée | Ne peut plus être obtenue |
| Verrouillage II | Pin II | retirée | Ne peut plus être obtenue |
| Verrouillage III | Pin III | retirée | Ne peut plus être obtenue |
| Critiques névralgiques | Pinpoint Critical | retirée | Ne peut plus être obtenue |
| Poison I / Poison II / Poison III | Poison I, II, and III | retirée | Ne peut plus être obtenue |
| Magie pratique II | Practical Magic II | retirée | Ne peut plus être obtenue |
| — | Projectile Acceleration III | retirée | Ne peut plus être obtenue |
| — | Rapid Attacks III | retirée | Ne peut plus être obtenue (contradiction dans les notes : aussi annoncée renommée en *Frantic Rapid Attacks*) |
| Totems renforcés I / Totems renforcés II | Reinforced Totems I and II | retirée | Ne peut plus être obtenue |
| Puissance des Reliquats III | Remnant Potency III | retirée | Ne peut plus être obtenue |
| Apex déchirant | Rending Apex | retirée | Ne peut plus être obtenue |
| Syzygie | Syzygy | retirée | Ne peut plus être obtenue |
| Remontée I / Remontée II | Upwelling I and II | retirée | Ne peut plus être obtenue |
| Vélocité totémique III | Urgent Totems III | retirée | Ne peut plus être obtenue |
| Volatilité | Volatility | retirée | Ne peut plus être obtenue ; les exemplaires existants sont supprimés à la connexion |

### Gemmes de soutien renommées (31) **[officiel]**

| Nouveau nom FR | Nouveau nom EN | Ancien nom EN | Détail |
|---|---|---|---|
| Croissance maligne | Malignant Growth | Accelerated Growth II |  |
| Exploitation des faiblesses | Find Weakness | Ambush Support |  |
| Conservation de munitions mesurée | Measured Ammo Conservation | Ammo Conservation III |  |
| Volonté du maître | Master's Will | Bidding III |  |
| Attaque surprise | Surprise Attack | Blind I |  |
| Puissance aveuglante | Blinding Potency | Blind II |  |
| Brutalité pure | Pure Brutality | Brutality III |  |
| Crescendo ancestral | Ancestral Crescendo | Crescendo III |  |
| Conflux élémentaire | Elemental Conflux | Elemental Armament III | retravaillée |
| Étincelles chargées | Charged Sparks | Empowered Sparks I |  |
| Étincelles polaires | Polar Sparks | Empowered Sparks II | retravaillée |
| Brasier | Inferno | Eternal Flame III |  |
| Chargeur flambant neuf | Fresh Clip | Fresh Clip I |  |
| Chargeur rapide | Rapid Clip | Fresh Clip II |  |
| Inhibiteur de charges | Charge Inhibitor | Inhibitor | retravaillée |
| Sol tectonique | Tectonic Ground | Jagged Ground II |  |
| Nova déferlante | Burst Nova | Nova Projectiles II |  |
| Suramplification | Overamplification | Overcharge |  |
| Verrouillage | Pin | Pin I |  |
| Sacrilège omniprésent | Pervasive Profanity | Profanity II |  |
| Déphasage | Phasing | Projectile Acceleration II |  |
| Projectiles lourds I | Heavy Projectiles I | Projectile Deceleration I |  |
| Projectiles lourds II | Heavy Projectiles II | Projectile Deceleration II |  |
| Attaques rapides frénétiques | Frantic Rapid Attacks | Rapid Attacks III |  |
| Soumission | Subjugation | Refraction III |  |
| Résonance des Reliquats | Remnant Resonance | Remnant Potency II |  |
| Fracture ouverte | Compound Fracture | Rupture |  |
| Étourdissement incessant | Relentless Stun | Stun III |  |
| Affliction aiguë | Acute Affliction | Swift Affliction III |  |
| Ivresse meurtrière I | Thrill of the Kill I | Thrill of the Kill |  |
| Soulèvement sismique | Seismic Upheaval | Upheaval II |  |

Autres soutiens retravaillés notables : Prime (*Bounty*) donne maintenant des charges de Flacons et de Charmes ;
*Encroaching Ground*, *Armour Explosion* (copie le niveau de la gemme parente) **[officiel]**.

---

## Arbre passif

**[officiel]** sauf mention.

- **Remboursement gratuit** de l'arbre pour tous les personnages existants (« sheer amount of additions, removals
  and alterations »).
- **Châsses de joyau** : il n'y en a plus sur les grands axes d'attributs ; **63 châsses**, placées derrière des
  notables. Commande `/reclaimjewels` pour récupérer les joyaux perdus.
- **Rayon des joyaux qui modifient les passifs dans un rayon : −30 %** (uniques compris, objets existants touchés).
- **Nouveaux passifs** :

| Zone de l'arbre | Thème | Nombre |
|---|---|---|
| Duelliste / Mercenaire | Duelliste | 140 |
| Ombre / Moine | Ombre | 166 |
| Chasseresse / Rôdeuse | Chasseresse | 31 |
| Chasseresse / Rôdeuse | Flacons | 35 |
| Guerrier | Fissures | 22 |
| Guerrier / Druide | Totems | 37 |
| Sorcière / Magicienne | Sorts physiques et Verrouillage | 23 |
| Sorcière / Magicienne | Flacons de Mana | 23 |
| Sorcière / Magicienne | Décomposition | 12 |
| Druide | Vitesse de Recouvrement (petits passifs Recouvrement 4 % au lieu de 3 %) | 5 |
| Mercenaire | Vitesse d'Embrasement et dégâts de Feu | 8 |
| (divers) | Aptitudes à fragments | 20 |
| **Total** | | **522** |

- **Clés de voûte** :

| Nom FR | Nom EN | Statut | Détail |
|---|---|---|---|
| Secours d'urgence | Emergency Aid | ajoutée | Sud-est du départ Duelliste/Mercenaire : vos Compagnons utilisent vos Flacons de Vie à Vie basse |
| Ingéniosité trarthienne | Trarthan Ingenuity | ajoutée | Sud-est Duelliste/Mercenaire : grenades avec toute arme martiale en main principale, coûtent 10 charges de Flacon de Mana |
| Archerie arcanique | Arcane Archery | ajoutée | Est Rôdeuse/Chasseresse : Baguette avec un Arc, bonus de la Baguette réduits de 50 % |
| Désintégration flétrissante | Withering Disintegration | ajoutée | Nord-est Sorcière/Magicienne : la Flétrissure augmente aussi les dégâts de Chaos au Toucher subis ; vous n'infligez aucun dégât sur la durée |
| Volonté indomptable | Indomitable Will | ajoutée | Nord-ouest Sorcière/Magicienne : les bonus de Seuil basés sur le Bouclier d'énergie utilisent la Mana à la place |
| Étreinte de la Nuit | Embrace the Night | ajoutée | Nord-est Ombre/Moine : pas d'Esprit ; *Nightguard* ⚠ de base 100, +10 par niveau ; les dégâts subis sont réservés sur la *Nightguard* pendant 5 s. **Texte non traduit en FR** **[données]** |
| En Harmonie avec la douleur | Pain Attunement | retravaillée | 20 % davantage de dégâts pendant 8 s quand on est touché à Vie basse ; les Touches subies ont 50 % davantage de Bonus de Dégâts critiques |
| Posture inflexible | Unwavering Stance | retravaillée | Immunité à l'Étourdissement léger ; en Sprint, les Touches donnent 35 % d'accumulation d'Étourdissement massif au lieu d'étourdir ; bonus de Sprint divisé par deux |
| Danse avec la Mort | Dance with Death | **retirée** | Les objets portant cette clé de voûte ont *Désintégration flétrissante* à la place. (Une version intermédiaire des notes la disait « retravaillée et déplacée » ; corrigé le 11/12.) La ligne existe encore dans `PassiveSkills` **[données]** |

- **Retraits massifs dans l'arbre** :
  - presque toutes les **Chances de Touche critique augmentées** (remplacées par des dégâts conditionnels aux
    Touches critiques ou du Bonus de Dégâts critiques) ;
  - les sources de **Saignement** et de **Poison** (y compris l'Incision) ;
  - les sources de **Bris d'armure, Aveuglement, Hébétement, Empalement** ;
  - les sources de **charges maximales** (charges d'Endurance, de frénésie, de Puissance) sauf les notables qui donnaient +2, qui
    donnent maintenant +1 ; les notables qui avaient +1 ont à la place de meilleures valeurs sur leurs autres stats.
- **Flacons** : les bonus « pendant l'effet du Flacon » deviennent des bonus à durée fixe ; récupération des Flacons
  de Mana ×2,5 (le plus souvent 25 % au lieu de 10 %), récupération de Vie des Flacons ×2 (20 % au lieu de 10 %),
  charges par seconde ×2,5 (0,25 au lieu de 0,1).
- **Répliques des Fracas** : toutes les sources deviennent des **Chances cumulatives**, avec des valeurs plus hautes.
- *Péril grandissant* (notable d'onction seulement) : 1 % de dégâts de Chaos sur la durée par Résistance au Chaos
  plafonnée (au lieu de par Volatilité).
- **Points de Talent d'Ensemble d'armes** : **rien n'est annoncé** (voir « Points non confirmés »). Seul changement lié :
  le Maître d'armes a un troisième Ensemble d'armes.
- Le fichier de l'arbre (JSON) devait être publié « peu avant la sortie » ; PoB 0.27 a déjà l'arbre `1_0`
  (voir le [plan](../PLAN.md)).

---

## Objets

### Classes et types de base **[officiel + données]**

| Nom FR | Nom EN | Statut | Détail (nombre de bases dans les données 1.0.0c) |
|---|---|---|---|
| Épées à une main | One Hand Swords | **ajoutée** | « over 20 » bases **[officiel]** ; 27 **[données]** |
| Épées à deux mains | Two Hand Swords | **ajoutée** | « over 20 » ; 37 |
| Dagues | Daggers | **ajoutée** | « over 20 » ; 24 |
| Pièges | Traps (`TrapTool`) | **ajoutée** | « over 20 » ; 22 ; nouvelle arme de l'Ombre |
| Pavois | Tower Shields | **scindée** | Les Boucliers sont répartis en 3 classes ; les objets existants sont convertis ; 60 |
| Écus | Crest Shields | **scindée** | 45 |
| Targes | Targes | **scindée** | Accordent **Parade** au lieu de Lever de bouclier ; 46 |
| Bocles | Bucklers | inchangée | Toujours considérés comme des Boucliers ; 51 |
| Bâton déchirant | Rending Staff | nouvelle base | Accorde Déchirure d'âme |
| Lance à lame | Bladed Spear | renommée | ex-*Sword Spear* |
| Arbalète résistante | Stout Crossbow | **retirée** | ne peut plus être obtenue |

- Plus de **120 nouveaux types de base** au style des actes 5 et 6 (notes) ; le communiqué parle de « over 200 new
  base item types » **[officiel, chiffres différents]**.
- Les données contiennent aussi des Griffes (13 bases) et Fléaux d'armes (13 bases) que rien n'annonce
  **[données]** → à ne pas proposer tant que ce n'est pas confirmé.
- **Armes martiales** : vitesse d'attaque, Chances de Touche critique et dégâts de base de nombreuses armes modifiés
  (liste longue dans les notes, « base Damage changes are far too numerous to list ») ; une arme à deux mains fait
  environ **1,3 fois** les dégâts d'une arme à une main (1,4 avant) ; modificateurs de dégâts physiques et
  élémentaires ajoutés des armes à deux mains réduits d'environ 9 %. Nombreux nouveaux implicites (Bâtons de combat,
  Arcs, Arbalètes, Lances, Masses) qui ne touchent pas les objets existants.
- **Niveaux requis** modifiés : 16 bases passent de 65 à 61, Arbalète tendue (*Tense Crossbow*) 5, Arbalète bandée
  (*Flexed Crossbow*) 67 (77), *Conqueror Plate* / *Corvus Mantle* / *Enlightened Robe* 67 (68), etc.
- **Qualité maximale : 50 %** (40 % avant), seulement pour la qualité de l'objet lui-même.

### Affixes **[officiel]**

- **Armes de lanceur** : +niveaux à toutes les gemmes de sort : Bâton +4 max (au lieu de +6), Baguette +3 (+4),
  Focus +1 (+2) ; +niveaux par étiquette : Bâton +5 (+7), Baguette +4 (+5). Ces modificateurs, et ceux de niveaux
  de Créatures des Sceptres, deviennent des **préfixes** (suffixes avant).
- Les préfixes de « dégâts de sort augmentés » ou « dégâts d'un type augmentés » des Bâtons, Baguettes et Foci
  deviennent des dégâts **« davantage »** (ex. Baguette *Runic* : 52 à 57 % Davantage de dégâts des sorts ; Bâton
  *Runic* : 88 à 99 %). Tableau complet des paliers dans les notes.
- Nouveaux suffixes d'armes de lanceur (Effet des Malédictions, Décomposition infligée, projectiles de sort
  supplémentaires, Infusions élémentaires max, effet de l'Exposition, amplitude de la Flétrissure, charges de
  Puissance supplémentaires) et de Sceptre (*Puppet Master*) ; **18 nouveaux suffixes d'armes**.
- **Chances de Touche critique des armes martiales** : deviennent une **augmentation locale** (57–66 % au palier 1)
  au lieu de « +x % » (+4,41–5 %) ; *of Unmaking* 35–40 %.
- **Gants** : le Bonus de Dégâts critiques ne peut plus apparaître, les Chances de Touche critique si.
- **Vie maximale** sur armure de torse : palier 1 = +225 à 250 (+200 à 214 avant).
- **Bijoux** : dégâts des sorts sur Amulette 39–45 % au palier 1 (27–30 %) ; dégâts de Feu / Froid / Foudre / Chaos
  sur Bague 35–40 % (27–30 %) ; vitesse d'incantation réduite (bijoux 21–24 %, Baguettes et Foci 28–30 %,
  Bâtons 43–48 %).
- **Carquois** : plus de dégâts élémentaires ajoutés aux attaques ; vitesse des projectiles 36–40 % (42–46 %) ;
  dégâts des aptitudes d'Arc 41–45 % (51–58 %).
- **Ceintures** : nouveaux préfixes de charges de Flacon par seconde (0,56–0,62 au palier max) ; implicites +1 à 2
  emplacements de Charme (1 à 3 avant) ; Ceinture fine, Ceinture en cuir brut, Ceinture en lin revues.
- **Joyaux** : plages de valeurs resserrées ; plus de Chances de Touche critique, plus de Bonus de Dégâts critiques
  propres à une arme ou à un type d'aptitude, plus de chances de Saignement / Aveuglement / Hébétement / Incision,
  Vitesse d'attaque seulement générale ; 16 nouveaux modificateurs (Duelliste, Ombre, Guerrier) et 14 nouveaux
  modificateurs de joyaux *Time-Lost*.
- Plus de Chances d'Empoisonnement sur les implicites de corruption ni les joyaux.

### Runes, Noyaux d'âme et artisanat **[officiel]**

- Nouveau : **Noyau d'âme de Vizoma** (*Soul Core of Vizoma*) ; **7 nouvelles runes** *Aldur's Legacy* (liées à la
  châsse) ; *Rune of Acrobatics* renommée **Rune de la Libération** (+1 emplacement de Charme dans une arme) ;
  **Runes de la Vision** retirées ; valeurs revues pour plusieurs runes (Rune du Corps, du Désert, de la Glace, du Fer,
  de l'Esprit, de la Pierre, de l'Orage…) et idoles.
- **Flux** glaçant / flamboyant / crépitant / du néant : transforment **un seul** modificateur aléatoire.
- **Orbe fissurant** : il faut au moins 4 modificateurs **fissurables** ; les modificateurs profanés ne peuvent pas
  être fissurés.
- **Réforge** (ligue) : remplace des modificateurs indésirables par des modificateurs fissurés aléatoires ; matériaux
  renommés en 1.0.0c *Sanguar Resin / Thread / Oil* (ex-*Crimson Copper / Leather / Silver*) — **en FR, les
  fichiers 1.0.0c gardent les anciens noms** « Cuivre cramoisi », « Cuir cramoisi », « Argent cramoisi »
  **[données]**.
- L'établi *Reforging Bench* est renommé *Forgemaster's Bench*.

### Objets uniques **[officiel]**

« Making unique items better has been a significant focus of 1.0. » Le communiqué parle de « over 40 brand-new
Unique Items » et « more than 70 revamped ».

**Nouveaux uniques (67)** — 6 d'entre eux remplacent un ancien unique (précisé dans les mises à jour du
8 et du 10/12). Noms FR = colonne `Text2` de la table `Words` :

| Nom FR | Nom EN | Statut | Détail |
|---|---|---|---|
| Abyssus | Abyssus | ajouté |  |
| Égide de l'aurore | Aegis Aurora | ajouté |  |
| Agnar | Agnar | ajouté |  |
| *Ako's Answer* ⚠ | Ako's Answer | ajouté |  |
| *Ancestral Commander* ⚠ | Ancestral Commander | ajouté |  |
| Mande-cendres | Ashcaller | ajouté |  |
| Cartouchière de Belmund | Belmund's Bandolier | ajouté |  |
| Fléau de Belmund | Belmund's Bane | ajouté |  |
| Bienveillance | Benevolence | ajouté | remplace *Keeper's Oblation* |
| *Blue Tongue* ⚠ | Blue Tongue | ajouté |  |
| Amalgos | Bonemeld | ajouté |  |
| *Conqueror's Demand* ⚠ | Conqueror's Demand | ajouté |  |
| Berceau de Sang | Cradle of Blood | ajouté |  |
| Défi de Daresso | Daresso's Defiance | ajouté |  |
| Main de la Mort | Death's Hand | ajouté |  |
| Hurleffroi | Dreadroar | ajouté |  |
| Peste-nuit | Duskblight | ajouté |  |
| *Echo of Kalandra* ⚠ | Echo of Kalandra | ajouté | remplace *Iter Exilium* |
| Lame de la Confluence | Edge of Confluence | ajouté |  |
| Elysium | Elysium | ajouté |  |
| *Ervig's Ruin* ⚠ | Ervig's Ruin | ajouté |  |
| Funestevol | Fellflight | ajouté |  |
| Fidelio | Fidelio | ajouté |  |
| Briseportes | Gatecrasher | ajouté |  |
| Cloche retournetombe | Graveturn Bell | ajouté | remplace *Dead Ringer* |
| Défenseverte | Greentusk | ajouté |  |
| *Hand of the Lords* ⚠ | Hand of the Lords | ajouté |  |
| Main de la Noirceur purulente | Hand of Weeping Black | ajouté |  |
| Lame nue | Hiltless | ajouté |  |
| Volonté d'Hinekora | Hinekora's Will | ajouté |  |
| Racines de Kaom | Kaom's Roots | ajouté |  |
| Makoto | Makoto | ajouté |  |
| Hurlenuit | Nighthowl | ajouté |  |
| Rôdenuit | Nightwalker | ajouté |  |
| Sacrifice d'Oro | Oro's Sacrifice | ajouté |  |
| *Penance* ⚠ | Penance | ajouté |  |
| *Reach of Night* ⚠ | Reach of Night | ajouté |  |
| Rougebec | Redbeak | ajouté |  |
| Rênes du Seigneur | Reins of the Lord | ajouté |  |
| Requiem | Requiem | ajouté |  |
| Déferlance | Riptide | ajouté |  |
| Lame de sable | Sable Edge | ajouté | remplace *Rod of Enervation* |
| Attrape-cris | Screamcatcher | ajouté |  |
| Foulées de sept lieues | Seven-League Step | ajouté |  |
| Lune brisée | Shattered Moon | ajouté |  |
| Piqûre frissonnante | Shiversting | ajouté |  |
| Brise-siège | Siegebreaker | ajouté |  |
| *Silver Wolves Heirloom* ⚠ | Silver Wolves Heirloom | ajouté | remplace *Domhan's Despair* |
| Éclat de Soléraï | Solerai's Radiance | ajouté |  |
| Linceul du chagrin | Sorrowshroud | ajouté |  |
| Grêlépines | Spinehail | ajouté |  |
| Ode au fidèle | Stalwart Ode | ajouté |  |
| L'Attache céleste | The Celestial Brace | ajouté |  |
| La Flamme de l'Espoir | The Flame of Hope | ajouté |  |
| Le Monarque sacré | The Hallowed Monarch | ajouté |  |
| Les Défunts honorés | The Honoured Dead | ajouté |  |
| Le Léviathan | The Leviathan | ajouté |  |
| *The River* ⚠ | The River | ajouté |  |
| Les Sables du Temps | The Sands of Time | ajouté |  |
| La Traction thaumique | The Thaumic Draw | ajouté |  |
| Le Vagabond | The Wanderer | ajouté |  |
| Le Guetteur dans l'Obscurité | The Watcher in the Dark | ajouté |  |
| Foulées de Boisbrasier | Torchoak Step | ajouté |  |
| *Vile Communion* ⚠ | Vile Communion | ajouté | remplace *Feast of Entropy* |
| Tranchevent | Windripper | ajouté |  |
| Morsure de l'hiver | Winter's Bite | ajouté |  |
| Courroux de Zalatl | Zalatl's Ire | ajouté |  |

**Uniques retravaillés (50)** — FR (EN), « → » = renommé en 1.0 :

Vœu d'absolution (Aerisvane's Wings → *Pledge of Absolution*) · Hurlement de l'Alpha (Alpha's Howl) · Tablier d'Émiran (Apron of Emiran) · Cendrelambeaux (Ashrend) · Morsure de scarabée (Beetlebite) · Naissance de la Fureur (Birth of Fury) · Barrière de sang (Bloodbarrier) · Prix du sang (Blood Price) · *Blue Flame Bracers* ⚠ (Blue Flame Bracers) · Vifharnais (Briskwrap) · *Byrnabas* ⚠ (Byrnabas) · Attise-cierge (Candlemaker) · Coup fatal (Deathblow) · Floripoussière (Dustbloom) · *Everlasting Gaze* ⚠ (Everlasting Gaze) · Gardien oublié (Forgotten Warden) · Obscuriforme (Gloomform) · Vue d'Hinekora (Hinekora's Sight) · Tombeau de glace (Icetomb) · Mains oisives (Idle Hands) · Igniferis · Précepte incandescent (Infernoclasp → *Molten Tenet*) · Remorquille (Keelhaul) · La Bise glaçante (Kingsguard → *The Biting Gale*) · Bourgeon de vie (Lifesprig) · Talisman pierre de lynx (Ligurium Talisman) · Nébuloch (Nebuloch) · Sombrécaille (Nightscale) · Pragmatisme (Pragmatism) · Bastion d'Obern (Obern's Bastion) · *Pandemonius* ⚠ (Pandemonius) · Marchepouvoir (Powertread) · Mue de Quatl (Quatl's Molt) · Peine radieuse (Radiant Grief) · Bannière des Rougelame (Redblade Banner) · Rondeau de la Fragilité (Rondel of Fragility) · Œuf du Serpent (Serpent's Egg) · Sceau d'assurance (Surefooted Sigil) · Pierre de Lazhwar (Stone of Lazhwar) · Piétineur (Trampletoe) · Vœu de Naoma (The Dancing Mirage → *Vow of Noama* (sic)) · La Formation déchue (The Fallen Formation) · La Poursuite infinie (The Infinite Pursuit) · Marche-tonnerre (Thunderstep) · Brise-marées (Tidebreaker) · Cataphracte titanpourrit (Titanrot Cataphract) · Umbilicus Immortalis · Grondevent (Windscream) · Sang de Xoph (Xoph's Blood) · Sarape de Zerphi (Zerphi's Serape)

**Uniques rééquilibrés : 66** (liste dans les notes). Beaucoup de changements « n'affectent pas les objets
existants » ou demandent un Orbe divin : l'outil devra gérer des **variantes** (ancienne / nouvelle) comme le fait
Path of Building.

---

## Mécaniques

Valeurs **[officiel]** (notes 1.0.0, « Player Changes » et suivants), sauf mention.

| Mécanique (FR) | EN | Avant | 1.0 |
|---|---|---|---|
| Saignement — amplitude de base | Bleeding magnitude | 15 % des dégâts physiques du Toucher avant atténuation, par seconde | **30 %** |
| Saignement — durée sur les monstres | Bleeding duration (monsters) | 5 s | **8 s** (Saignement subi par les joueurs et les Créatures : inchangé) |
| Poison — durée de base | Poison duration | 2 s | **4 s** |
| Poison nécrotique | Necrotic Poison | — | **nouveau** : Poison qui ne compte pas dans la limite de Poisons |
| Nuages de gaz | Gas Clouds | réappliquent des Poisons | **un seul Poison nécrotique** tant que la cible reste dans le nuage |
| Embrasement — durée de base | Ignite duration | 4 s | **5 s** |
| Propagation (Incendie…) | Wildfire spread | toutes les 1 s | **0,5 s** |
| Exposition | Exposure | −20 % | **−30 %** aux Résistances élémentaires |
| Sensibilité aux critiques | Critical Weakness | +1 % de Chances de base, 4 s, 20 cumuls | **+1 % de Chances totales** (ne profite plus des % augmentés), **8 s**, **10 cumuls** |
| Bris d'armure / Armure complètement brisée — durée | Armour Break duration | 12 s | **15 s** |
| Armure complètement brisée | Fully Broken Armour | +20 % de dégâts physiques subis | **+25 %** |
| Armure scindée | Sundered Armour | +20 % supplémentaires | **+25 %** ; rafraîchit la durée de l'armure brisée |
| Empalement | Impale | limite 60 | **limite 20**, plus facile à appliquer ; une Touche qui peut Empaler n'extrait jamais l'Empalement |
| Extraction d'Empalement sur cible Empoisonnée | — | — | explosion de 20 % des dégâts stockés (1,5 m) + **Plaies suppurantes** (+2 % d'effet du Poison par cumul, 20 cumuls, 4 s → **8 s** en 1.0.0b) |
| Gel et Verrouillage | Freeze, Pin | consommés une fois | consommables **1 fois** (Normal, Magique), **2** (Rare), **3** (Unique) |
| Flétrissure | Withered | 5 % de dégâts de Chaos subis | **5 % d'augmentation des dégâts sur la durée subis**, jusqu'à **10** fois |
| Sol irrégulier | Jagged Ground | — | durée de base **4 s**, ralentit de **40 %** |
| Éruption arcanique | Arcane Surge | 4 s | **8 s** |
| Instabilité | Volatility | — | **supprimée** (gemmes liées supprimées à la connexion) |
| Sang corrompu | Corrupted Blood | — | **retravaillé** : perte de Vie supplémentaire quand on subit des dégâts, plafonnée à la moitié de la Vie max |
| Coups d'ouverture | Opening Blows | « ennemis à Vie pleine » | **nouveau** : ennemi au-dessus de 65 % (Normal), 80 % (Magique), 90 % (Rare), 95 % (Unique) de Vie |
| Décomposition | Decay | — | **nouveau** débuff de certaines aptitudes de Chaos, retiré par d'autres pour infliger beaucoup plus de dégâts |
| Enchaînement — retombée | Combo falloff | variable | **toujours 6 s** |
| Combat à deux armes | Dual wielding | incohérent | frappe avec les 2 armes = vitesse **moyenne** des deux ; deux Touches séparées |
| Temps d'attaque | Total Attack Time | fixe | remplacé par **Temps d'attaque supplémentaire** |
| Puissance du joueur | Power | 5 | **1** |
| Emplacements de Charmes | Charm Slots | 3 max | **6 max** |
| Qualité des objets | Item quality | 40 % max | **50 % max** |
| Esprits possesseurs | Spirit of the Owl… | — | bonus de l'Esprit du Hibou, du Serpent, du Primate, de l'Ours, du Sanglier, du Taureau, du Loup, du Cerf, du Chat réécrits |

**Touches critiques** : en plus de la Sensibilité aux critiques, l'arbre perd presque toutes ses Chances de Touche
critique, les armes martiales passent en augmentation locale, les gants et joyaux changent (voir Objets). Le but
annoncé : « prevent 100% crit chance from being easily reachable ». **Aucun changement du Bonus de Dégâts
critiques de base n'est annoncé.**

**Non annoncé** (pas de changement écrit dans les notes) : formules d'Armure, d'Évasion, de Bouclier d'énergie, de
Blocage, de Déviation, effets des attributs, Esprit par acte. À vérifier dans les données (étape 1.6).

---

## Fin de jeu

- **Arbre de l'Atlas principal recréé** : bonus regroupés dans beaucoup moins de nœuds, certains nœuds de
  difficulté deviennent des choix ; **75 points** pour tout allouer (notes) — le communiqué parle de « 70 more
  impactful nodes » ; points obtenus seulement sur les cartes à icône de la forteresse et les objectifs de quête ;
  boss finaux de ligue : 3 points (6 avant) **[officiel]**.
- **Ligue *Conquerors of Wraeclast*** : armée, troupes, forteresse à bâtir (3 factions), plus de 100 châteaux à
  assiéger en commun par faction (bonus de Rareté des objets, cartes spéciales), jusqu'à 3 commandants qui
  explorent l'Atlas en temps réel, réforge des objets ; récompenses de défis : ensemble d'armure *Lordsworn*
  (2, 4, 6, 8 défis) ; versions Standard, Hardcore, SSF **[officiel]**. 1.0.0c : coût en or divisé par deux, troupes
  « Veteran » (+50 % de puissance d'armée) et « Elite » (+100 %).
- **Cartes** : « over 150 endgame maps » **[officiel, communiqué]** ; 1.0.0c active 10 nouvelles cartes avec les boss de
  l'Acte 5 (*Cabaret, Cloister, Colony, Domicile, Ghetto, Mausoleum, Mezzanine, Plaza, Septic, Wharf*) et 3 repaires ;
  6 cartes peuvent désormais être « échouées » (non rejouables après une mort).
- Reliquaire du Crépuscule : 2 259 uniques « foiled » possibles en plus ; *Corrupted Precursor Beacon* : 48 uniques
  en plus, Épées, Dagues et Pièges ajoutés ; plusieurs Présages de Rituel retirés **[officiel]**.

---

## Impacts pour l'outil

| Changement | Ce qu'il faut faire (Acte 2 sauf mention) |
|---|---|
| Duelliste et Ombre jouables | Portraits, sélection de classe, attributs et Vie/Mana de départ (`Characters`), départs dans l'arbre : Duelliste = départ `DUELIST` partagé avec le Mercenaire, Ombre = `SIX` partagé avec le Moine. Garder Maraudeur et Templier **masqués**. |
| 4 nouvelles ascendances + Liche abyssale (variante) | Images et nœuds ; afficher la Liche abyssale comme variante de la Liche. Nœuds à choix multiples en **liste** (comme en jeu). Le Maître d'armes a 95 nœuds dont des choix imbriqués (*Warband*) → l'interface d'ascendance doit gérer des choix qui révèlent d'autres nœuds. |
| Troisième Ensemble d'armes (Maître d'armes) | Le modèle de build doit accepter **3 Ensembles d'armes** (prévu « I / II » en A4) et une *Weapon Mastery* par ensemble. |
| Nœuds d'ascendance retirés (*Gore Spike*, *Bringer of Flame*, *Grinning Immolation*, *Seething Body*, *Inner Turmoil*) et retravaillés | Migration des builds 0.5 : prévenir l'utilisateur et retirer les nœuds disparus. |
| Arbre refondu + remboursement gratuit | Remplacer entièrement l'arbre (arbre `1_0`). GGG a remboursé tous les personnages : pour les builds 0.5, proposer une **migration au mieux** (même identifiant + même nom → conservé ; sinon listé comme « à replacer ») plutôt qu'une correspondance complète. 63 châsses de joyau à de nouvelles positions. |
| Clés de voûte nouvelles / retirées | Données et fiches du skill expert ; *Danse avec la Mort* retirée (garder la ligne pour les objets anciens). |
| Rayon des joyaux −30 % | Recalculer les nœuds « dans le rayon » avec les nouveaux rayons (`PassiveJewelRadii`). |
| 57 nouvelles aptitudes, renommages, paliers | Régénérer gemmes et paliers depuis les fichiers ; **relier les gemmes par identifiant interne, pas par nom** (Shockburst / Galvanic ont échangé leurs noms). Les builds 0.5 qui utilisent *Galvanic Shards*, *Mirage Archer*, *Refutation*… doivent être migrés ou signalés. |
| 84 soutiens ajoutés, ~49 retirés, 31 renommés | Régénérer ; table de correspondance ancien → nouveau nom pour les builds 0.5 ; marquer les soutiens « plus obtenables » (ils existent encore dans les données). Pénétration feu/froid/foudre → Pénétration élémentaire. Volatilité et Catharsis supprimées. |
| Règles de soutien | Les soutiens déclencheurs s'adaptent Attaque / Sort ; soutiens qui exigent une Touche ; nouveau type Mort-vivant pour les Créatures → mettre à jour `gems-logic.mjs` (types d'aptitude dans `GrantedEffects`). |
| Nouvelles classes d'objets (Épées, Dagues, Pièges) et boucliers scindés | Emplacements et compatibilités (une main / deux mains, main secondaire), filtres de la bibliothèque, icônes. Une Targe accorde Parade (et plus Lever de bouclier). Les Bocles restent des Boucliers. |
| Bases modifiées (vitesse, critique, dégâts, niveaux requis, implicites) | Tout reprendre des fichiers 1.0.0c ; ne rien garder des données 0.5. |
| Affixes revus (préfixes de niveaux, « davantage » sur les armes de lanceur, critique locale, joyaux) | Régénérer `Mods` ; l'éditeur d'objets (A3) doit savoir qu'un même affixe peut être **préfixe** sur une base et pas sur une autre, et que des affixes d'objet peuvent être des **multiplicateurs « davantage »** (le futur moteur A1 doit les traiter comme tels). |
| Qualité max 50 % | Limite de l'éditeur d'objets. |
| Emplacements de Charmes jusqu'à 6, ceintures +1 à 2 | Équipement : nombre d'emplacements de Charmes variable selon la ceinture et les autres sources. |
| Uniques : 67 nouveaux, 50 retravaillés, renommages, variantes | Reprendre les uniques de Path of Building 0.27 ; noms FR via `Words.Text2` ; gérer les variantes « ancienne version ». |
| Valeurs de mécaniques (Saignement, Poison, Embrasement, Exposition, Empalement, Sensibilité aux critiques…) | Fiches du skill expert, glossaire et futures formules du moteur (1.6 / A1) avec les valeurs 1.0. |
| Temps d'attaque supplémentaire | Le moteur de dégâts (A5) doit ajouter ce temps à la durée d'attaque au lieu d'imposer un temps total. |
| Campagne en 6 actes, sans Interludes | Wiki (B5) : actes 1 à 6 avec les niveaux de zone ci-dessus ; exclure les entrées `Conquerors*` et les zones `[DNT]`. Pénalité de résistance par niveau de zone (table ci-dessus) pour la feuille de personnage. |
| Nouveaux mots du glossaire (Coups d'ouverture, Poison nécrotique, Décomposition, Furtivité, Ténèbres, Ombre, Posture de préparation, Plaies suppurantes…) | Régénérer le glossaire depuis `KeywordPopups` ; certaines **définitions FR sont encore en anglais** dans 1.0.0c (ex. Coups d'ouverture, Décomposition) → les signaler, revérifier au prochain patch. |
| Textes FR manquants | Repli sur l'anglais + liste dans `traductions-manuelles.json` ; rapport de couverture (2.7) : ascendance Maître d'armes, Étreinte de la Nuit, *Gladiator's Prowess*, *Shock and Awe*, *Skewer*, *Sandblast*, *Weaver's Trap*, *Spirits of Solerai*, plusieurs uniques. |
| Builds 0.5 de manière générale | Arbre remboursé, gemmes renommées ou retirées, objets aux bases modifiées : afficher un rapport de migration à l'ouverture d'un ancien build (2.6). |

---

## Points non confirmés

- **Disponibilité du Maître d'armes** : le communiqué du 12/11 dit « The Duelists' second ascendancy, Master of Arms,
  will arrive at a later date », mais les notes 1.0.0 (« New Ascendancy: The Master at Arms »), la page Full Release
  (« In 1.0, we are introducing two Ascendancy Classes for Duelist ») et poe2db (version 1.0.0) le donnent présent ;
  les données 1.0.0c contiennent ses 95 nœuds, non traduits en FR. Conclusion probable : disponible ; à confirmer
  en jeu.
- **Heure de sortie** : 11 h PST (20 h en France) selon des sites secondaires ; GGG ne donne que la date.
- **Esprit par acte** et **Points de Talent d'Ensemble d'armes** : rien dans les notes. Dans `QuestStaticRewards`, la
  somme brute des points d'Ensemble d'armes vaut 26 (14 lignes), mais certaines quêtes peuvent être désactivées
  (Interludes) → à vérifier à l'étape 1.3.
- **Où sont passés les Interludes** (« moved elsewhere in the game ») : épreuves d'ascendance, bonus de campagne
  (+Résistances, Chaos), quêtes de points de passif — non décrits. Un guide parle de +20 % à toutes les
  Résistances élémentaires via les bonus de campagne et d'un bonus de Résistance au Chaos à l'Acte 6
  **[secondaire]**.
- **Mécanisme exact de la pénalité de résistance** : la table par niveau de zone est cohérente avec un guide
  communautaire, mais la table `QuestStaticRewards` contient aussi une ligne −30 % (élémentaire et Chaos) liée à une
  quête ; laquelle s'applique est à vérifier (1.6).
- **Nombre de nouvelles bases** : « over 120 » (notes) contre « over 200 » (communiqué) ; nombre de nœuds de l'Atlas :
  75 points (notes) contre « 70 nodes » (communiqué).
- **Griffes et Fléaux d'armes** : présents dans les données (13 bases chacun), jamais annoncés.
- **Contradictions des notes** : *Rapid Attacks III* à la fois « can no longer be obtained » et « renamed to Frantic
  Rapid Attacks » (la gemme existe sous ce nouveau nom dans les données) ; noms Shockburst / Galvanic inversés dans la
  section microtransactions ; *The Dancing Mirage* « renamed to Vow of Noama » (le FR dit « Vœu de Naoma ») ;
  allié de la ligue appelé *Varric* (notes) ou *Varek* (page Full Release).
- **Bonus de Dégâts critiques de base, formules d'Armure / Évasion / Bouclier d'énergie / Blocage / attributs** :
  aucun changement écrit ; à confirmer avec PoB 0.27 et les données (1.6).
- **Noms FR** : 7 nouveaux uniques et 4 uniques retravaillés introuvables dans `Words` (*Ancestral Commander*,
  *Blue Tongue*, *Conqueror's Demand*, *Ervig's Ruin*, *Hand of the Lords*, *Reach of Night*, *The River*,
  *Blue Flame Bracers*, *Byrnabas*, *Everlasting Gaze*, *Pandemonius*) — probablement stockés ailleurs ; noms FR des
  autres noms introuvables gardés en anglais dans ce document.
- **Notes non relues en détail** : la section « Bug Fixes » (≈ 400 lignes) et le détail des ~66 uniques rééquilibrés
  et des changements de valeurs d'aptitudes (dégâts par niveau) — ces valeurs viendront des fichiers du jeu.

## Sources

**Officielles (Grinding Gear Games)**
- Notes 1.0.0 : <https://pathofexile2.com/community/post/683> (annonce sur l'ancien forum :
  <https://www.pathofexile.com/forum/view-thread/4023062>) ; report des notes : <https://www.pathofexile.com/forum/view-thread/4022338>
- Liste des notes PoE2 : <https://pathofexile2.com/community/patch-notes>
- Correctifs 1.0.0 (1 à 9) : <https://pathofexile2.com/community/post/1956>, <https://pathofexile2.com/community/post/2301>,
  <https://pathofexile2.com/community/post/2591>, <https://pathofexile2.com/community/post/2895>,
  <https://pathofexile2.com/community/post/2941>, <https://pathofexile2.com/community/post/4349>,
  <https://pathofexile2.com/community/post/4505>, <https://pathofexile2.com/community/post/6360>,
  <https://pathofexile2.com/community/post/7232>
- 1.0.0b : <https://pathofexile2.com/community/post/8442> ; correctifs <https://pathofexile2.com/community/post/8957>,
  <https://pathofexile2.com/community/post/9380>, <https://pathofexile2.com/community/post/10735>
- 1.0.0c : <https://pathofexile2.com/community/post/12865> ; correctifs <https://pathofexile2.com/community/post/13080>,
  <https://pathofexile2.com/community/post/13417>, <https://pathofexile2.com/community/post/13854>,
  <https://pathofexile2.com/community/post/15301>, <https://pathofexile2.com/community/post/15409>
- Page Full Release : <https://pathofexile2.com/fullrelease>
- Communiqué du 12/11/2026 : <https://www.pathofexile.com/forum/view-thread/4013917>
- Communiqué du 25/08/2026 (annonce de la date) : <https://www.pathofexile.com/forum/view-thread/3999509>

**Secondaires**
- poe2db, Maître d'armes : <https://poe2db.tw/us/Master_at_Arms>
- poe-vault, résumé de la 1.0 : <https://www.poe-vault.com/poe2/news/path-of-exile-2-1-0-patch-notes-the-biggest-changes>
- ConquestCapped, résistances (vu en résultat de recherche, non ouvert) : <https://conquestcapped.com/guides/path-of-exile-2/resistances/>
- Heure de sortie (résultats de recherche) : <https://www.g2a.com/news/game-spotlights/path-of-exile-2-1-0-release-time/>,
  <https://www.rpgsite.net/news/21936-path-of-exile-2-now-available-free-to-play-1-0-download>

**Fichiers du jeu 1.0.0c** (`sources/jeu-1.0.0c/tables/English|French/`) : `Characters`, `Ascendancy`, `Acts`,
`WorldAreas`, `ResistancePenaltyPerAreaLevel`, `QuestStaticRewards`, `ActiveSkills`, `BaseItemTypes`, `ItemClasses`,
`PassiveSkills`, `KeywordPopups`, `Words` ; `fichiers/data/statdescriptions/*.csd`.
