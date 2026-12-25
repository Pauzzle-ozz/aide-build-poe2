# Refonte de l'interface (Acte 3)

> Décision **D4** (22/12/2026). L'utilisateur veut une interface « fluide, agréable, assez simple à prendre en main »,
> avec de vraies pages à la place des petits panneaux et des dégâts bien amenés. Il laisse Claude choisir : **pas de
> maquette à faire valider, on construit, il essaie, on corrige**. L'arbre passif lui-même n'est pas refait.

Skills à charger avant tout travail d'interface : `frontend-design` (direction visuelle, relecture critique) et
`ui-ux-pro-max` (règles d'usage, accessibilité, liste de contrôle finale). En cas de conflit, ce document l'emporte.

## Ce qui ne va pas aujourd'hui

| Constat (22/12/2026) | Conséquence |
|---|---|
| Le menu est une colonne de lettres : P, M, I, G, C, N, B, ? | Il faut survoler chaque bouton pour savoir ce qu'il fait |
| Équipement, Gemmes, Personnage et Notes s'ouvrent par-dessus l'arbre et en cachent plus d'un tiers, barre de recherche comprise | Ni l'arbre ni le panneau n'ont la place qu'il leur faut |
| L'adresse ne change jamais | Le bouton « retour » du navigateur quitte le site ; recharger la page ramène à l'arbre |
| 47 des 103 tailles de texte du style sont sous 13 px ; le texte gris a un contraste de 4,15 pour 1 (minimum conseillé : 4,5) | Fatigant à lire, surtout sur téléphone |
| Personnage additionne des lignes de texte et renvoie à Path of Building pour les dégâts | Le plus important manque |
| Équipement vide = des cases vides et une phrase tout en bas | Un débutant ne sait pas par où commencer |

## Le principe : des pages, et l'arbre qui se range

Chaque partie du build devient une **page entière**. Quand on quitte l'arbre, il **rétrécit en miniature** dans le menu ;
un clic dessus et il reprend toute la place, là où on l'avait laissé. C'est le geste marquant de l'interface : tout le
reste autour doit rester calme.

```
┌──────────────┬──────────────────────────────────────────────────────────────┐
│ Atelier Wiki │ [portrait] Moine Foudre  Évocateur, niv. 30   Annuler Valider │
│              │ Vie 1 240   Bouclier 610   Rés. 75 75 60 12   Dégâts 4 880   │  ← bandeau du personnage
│ Mes builds   ├──────────────────────────────────────────────────────────────┤
│ Arbre        │                                                              │
│ Équipement ◂ │                                                              │
│ Gemmes       │                  la page, sur toute la place                 │
│ Personnage   │                                                              │
│ Dégâts       │                                                              │
│ Notes        │                                                              │
│              │                                                              │
│ ┌──────────┐ │                                                              │
│ │miniature │ │                                                              │
│ │de l'arbre│ │                                                              │
│ └──────────┘ │                                                              │
│ Aide  Claude │                                                              │
└──────────────┴──────────────────────────────────────────────────────────────┘
```

- **Menu** : une icône et un mot pour chaque page, repliable en icônes. Les raccourcis clavier restent, en bonus.
- **Bandeau du personnage** : le même sur toutes les pages de l'atelier. Quand on pointe ou qu'on change un passif, un
  objet ou une gemme, l'écart s'affiche à côté du chiffre concerné (« Vie 1 240 **+12** »). Depuis S14 : Vie,
  Bouclier d'énergie, Mana et Résistances, l'écart juste sous le chiffre ; les dégâts de l'aptitude choisie viennent en premier (S19).
- **Téléphone** (refait en E8) : une version à part. En bas, Mon build, Bac à sable, Wiki, Menu ; en haut d'un build, son nom et ses six pages.
  Un écran à la fois, une flèche qui dit où l'on revient, et « retour » qui ferme ce qui est ouvert.
- **Adresse par page** (`#/build/<id>/equipement`) : retour et avance du navigateur, rechargement au même endroit. Les
  builds restent dans le navigateur : une adresse envoyée à quelqu'un d'autre ne partage pas le build.
- Les **fenêtres** ne servent plus qu'à confirmer ou à demander une chose courte.

## Les pages

| Page | Ce qu'on y fait | Session |
|---|---|---|
| **Mes builds** | L'accueil. Un build = portrait, ascendance, niveau, aptitude principale. Créer en trois choix : classe, ascendance, niveau. | U2 |
| **Arbre** | Inchangé. Il gagne toute la largeur ; recherche et Ensembles d'armes ne sont plus jamais recouverts. | U1 |
| **Gemmes** | À gauche les compétences, au centre celle qu'on a choisie avec ses soutiens, à droite les soutiens possibles. À partir de S19, chaque soutien dit ce qu'il apporte en dégâts. | U2, S19 |
| **Équipement** | À gauche le mannequin, à droite l'objet choisi et son éditeur, sans fenêtre par-dessus. Une case vide propose quoi y mettre. | S15, S16 |
| **Personnage** | Défenses et ressources, avec les rubriques et les mots de l'écran du jeu. Un clic sur une valeur ouvre « D'où ça vient ». | S14 |
| **Dégâts** | Voir ci-dessous. | S19, S20 |
| **Notes** | Lecture confortable, largeur de ligne limitée, modification sur place. | U2 |
| **Wiki** | Un espace à part, avec sa propre navigation et le même style de base. Son accueil : une grande recherche et les rubriques. Il a remplacé la Bibliothèque en S23. | S23 à S26 |

### La page Dégâts

Elle répond à trois questions, dans cet ordre : **combien, pourquoi, et comment faire mieux.**

```
 [ Paume meurtrière ▾ ]                       Contre : [ Boss ▾ ]  niveau 60   Modifier les conditions

 4 880   Dégâts par seconde, valeur théorique
 Un Toucher : 1 500 à 2 050      Touche critique : 32 %      2,1 attaques par seconde

 D'où ça vient
 Base de l'arme et de l'aptitude      420   ███
 Dégâts ajoutés                      +180   █          2 affixes, 1 soutien
 Augmentation des Dégâts           × 2,35   ██████     14 passifs, 3 affixes
 Davantage de Dégâts               × 1,48   ███        Brutalité I, …
 Touches critiques                 × 1,31   ██
 Vitesse d'attaque                 × 2,10   █████
 Résistances de l'ennemi           × 0,85   ▪

 Ce qui aiderait le plus           +10 % de Vitesse d'attaque : +4,1 %   …
```

- **Toujours théorique, et dit clairement** : le mot est à côté du chiffre, et les hypothèses (ennemi, charges, conditions
  « si… ») sont visibles sur la page, pas cachées dans des réglages.
- **Du simple au détail** : un débutant s'arrête au grand chiffre ; chaque ligne s'ouvre sur les passifs, objets et gemmes
  qui y contribuent, avec un lien vers chacun ; la formule exacte est au dernier niveau.
- **Comparer** : garder un état A, changer une chose, lire l'écart.
- Ce que le moteur ne sait pas encore calculer est **nommé sur la page** (« non compté : … »), jamais passé sous silence.
- Les chiffres et l'ordre ci-dessus sont des exemples ; l'ordre réel vient de
  [07 § 5](recherche/07-mecaniques.md), les libellés de `CharacterPanelStats` (textes du jeu).

## Direction visuelle

Garder le monde du jeu (portraits, images d'objets, or sur fond sombre) et retirer ce qui l'encombre.

- **L'or se mérite** : il désigne ce qui est choisi ou ce sur quoi on peut agir. Plus de doubles cadres ni de dégradés
  sur chaque bouton ; on sépare par l'espace et par des fonds légèrement différents.
- **Les autres couleurs ont un sens** et seulement un : éléments, attributs, rareté, Ensembles d'armes, gain et perte.
  Jamais la couleur seule : toujours un signe ou un mot avec.
- **Cinzel** seulement pour le nom du build et le titre de page. Tout le reste en **Alegreya Sans**, chiffres alignés,
  sans petites capitales décoratives.
- **Tailles** : 16 px pour lire, 14 px au minimum. Contraste d'au moins 4,5 pour 1, donc `--text-dim`, `--gold-dim` et
  la couleur des uniques à éclaircir.
- **Mouvement** : seulement en réponse à un geste. La miniature de l'arbre, l'écart d'un chiffre, une ligne qui s'ouvre.
  Rien si le système demande de réduire les animations.
- **Mots** : verbes simples, mêmes mots du bouton au message, termes officiels du jeu. Une page vide dit quoi faire.

## Règles techniques

- `web/src/App.jsx` : les panneaux `left` / `right` / `center` deviennent des pages, avec un petit module d'adresses
  (`web/src/adresse.js`, sans nouvelle dépendance). Un build supprimé ou inconnu dans l'adresse → Mes builds.
- `TreeView.jsx` reste monté en permanence (position et zoom gardés) mais ne dessine plus quand il est caché ; la
  miniature est une image tirée de lui, refaite quand l'arbre change.
- **Claude** : `naviguer_interface` et les messages `ui` gardent leurs noms (`tree`, `items`, `skills`, `stats`, `notes`,
  `library`), traduits en pages. Nouvelles pages ajoutées à la liste. Si l'utilisateur est en train d'écrire ou de
  modifier un objet, Claude ne change pas sa page : un message avec « Voir » s'affiche.
- Style : variables communes dans un fichier, puis un fichier par page à la place des 928 lignes de `styles.css` ; les
  136 styles écrits dans les composants disparaissent page par page.
- Les textes soulignés, les cartes, le bouton FR / EN et la marque « Traduction non officielle » marchent partout.

## C'est réussi quand

- Une personne qui n'a jamais vu l'outil crée un build, pose cinq passifs, ajoute une aptitude et équipe une arme sans
  ouvrir l'aide.
- Chaque page est à un clic ; « retour » revient toujours à la page d'avant.
- Changer de page paraît immédiat (moins de 100 ms une fois les données chargées), sans que rien ne saute.
- Tout marche au doigt (cibles de 44 px), au clavier et à la souris, sur un écran de 360 px comme sur un grand écran.
- Aucun texte sous 14 px, aucun contraste sous 4,5 pour 1.
