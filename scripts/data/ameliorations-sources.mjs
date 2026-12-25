// Les façons d'améliorer un objet Unique que le jeu ne décrit pas lui-même : échanges secrets, objets donnés à un
// personnage, objets qui éclosent. Relevé le 25/12/2026 (jeu 1.0.1), chaque lieu et chaque étape vient de joueurs, sauf mention.
//
// Ce que disent les fichiers du jeu : la table GraphicalItemExchange liste les sept échanges et les objets qu'ils
// demandent (ItemConditions). Elle ne dit ni où ils se font, ni ce qu'on reçoit.
//
// Sources des joueurs : gamerant, poe2db, poe2wiki, note.com (fresh_okapi3816), gamesfuze, playerauctions.
//
// etat   'sur'        des joueurs l'ont fait, le lieu et le résultat sont connus
//        'inconnu'    l'échange existe dans le jeu, personne ne l'a encore trouvé
//        'inactif'    prévu dans le jeu, mais pas activé
// porter 'equipe' | 'inventaire' | 'soi' (sur soi, sans qu'on sache si l'inventaire suffit) ; precision : ce qu'il faut savoir de plus
// source 'studio' : annoncé par les notes de version du jeu ; sans elle, relevé par des joueurs
// donne  objet Unique reçu ({ id } de uniques.json, ou { nom } s'il n'y est pas) ; prend : ce que l'échange garde

/** Les échanges de la table GraphicalItemExchange, dans son ordre. entrees : vérifiées par le générateur. */
export const ECHANGES = {
  BereksTaming: {
    id: 'le-domptage',
    etat: 'sur',
    entrees: ["Berek's Grip", "Berek's Pass", "Berek's Respite"],
    donne: 'The Taming',
    carte: 'MapAzmerianRanges',
    porter: 'inventaire',
    precision: "Les trois bagues doivent être dans votre inventaire en arrivant : c'est ce qui ouvre la porte. Inutile de les équiper.",
    etapes: [
      "Mettez les trois bagues de Berek dans votre inventaire.",
      "Lancez une Carte Crêtes azmériennes.",
      "Longez la paroi près du départ, jusqu'à une grotte fermée par une porte ronde. Elle n'apparaît pas sur la mini-carte.",
      "La porte s'ouvre si vous avez les trois bagues. Posez-les sur l'autel, puis cliquez sur « Échanger ».",
    ],
    prend: 'Les trois bagues disparaissent.',
  },
  UniqueExchange4: {
    id: 'makoto',
    etat: 'sur',
    entrees: ['Hiltless'],
    donne: 'Makoto',
    carte: 'MapUniqueMerchant06',
    porter: 'equipe',
    precision: "Lame nue doit être équipée : il faut frapper une statue avec elle. Vous la placez ensuite dans la fenêtre d'échange.",
    etapes: [
      'Équipez Lame nue.',
      'Entrez dans la Carte Unique Sanctuaire silencieux.',
      'Trouvez les trois statues, et frappez celle du milieu avec Lame nue.',
      "Un emplacement s'ouvre : placez-y Lame nue, puis cliquez sur « Échanger ».",
    ],
    prend: 'Lame nue disparaît. Makoto ne tombe pas : cet échange est le seul moyen connu de l\'avoir.',
  },
  UniqueExchange3: {
    id: 'volonte-d-hinekora',
    etat: 'sur',
    entrees: ["Hinekora's Sight"],
    donne: "Hinekora's Will",
    carte: 'MapSinkhole',
    porter: 'soi',
    precision: "Les joueurs disent seulement de l'avoir sur soi. Équipez-la pour ne pas prendre de risque.",
    etapes: [
      "Prenez Vue d'Hinekora sur vous.",
      'Lancez une Carte Doline.',
      'Terrassez Yama le Blanc, puis prenez le portail bleu qui apparaît.',
      'Allez jusqu\'au bout pour trouver Navali : elle échange l\'amulette.',
    ],
    prend: "Vue d'Hinekora disparaît. Le jeu retient que l'échange a été fait : il ne marche sans doute qu'une fois par personnage.",
  },
  UniqueExchange5: {
    id: 'lame-de-la-confluence',
    etat: 'inconnu',
    entrees: ['Sacred Flame'],
    donne: 'Edge of Confluence',
    texte: "Les fichiers du jeu disent que Flamme sacrée s'échange contre Lame de la Confluence. Aucun joueur n'a encore trouvé l'endroit.",
  },
  UniqueExchange2: {
    id: 'oeil-de-chayula',
    etat: 'inconnu',
    entrees: ['Eye of Chayula'],
    texte: "Les fichiers du jeu disent qu'Œil de Chayula s'échange contre une autre amulette. Aucun joueur n'a encore trouvé ni l'endroit, ni ce qu'on reçoit.",
  },
  UniqueExchange7: {
    id: 'elysium',
    etat: 'inconnu',
    entrees: ['Elysium'],
    texte: "Les fichiers du jeu disent qu'Elysium s'échange. Aucun joueur n'a encore trouvé ni l'endroit, ni ce qu'on reçoit. Des joueurs pensent à Requiem, une épée au même dessin, sans preuve.",
  },
  UniqueExchange6: {
    id: 'quatre-au-feu',
    etat: 'inactif',
    entrees: ['Redbeak', 'Bluetongue', 'Greentusk', 'Mageblood'],
    texte: "Le jeu prévoit de jeter ces quatre objets au feu : sa fenêtre demande, en anglais, « Cast them into the fire? » (Les jeter au feu ?). Le studio a dit que ce secret n'était pas encore en service. Gardez vos objets pour l'instant.",
  },
};

/** Les autres façons, qui ne sont ni un échange ni l'Enclume de Vérisium. */
export const AUTRES = [
  {
    id: 'tisse-savoir',
    titre: 'Soixante bagues pour Tisse-savoir',
    etat: 'sur',
    donne: 'Loreweave',
    lieu: 'Ruines de Marcheroi',
    porter: 'inventaire',
    precision: 'Les bagues se posent dans la fenêtre depuis votre inventaire. Les bagues corrompues ou non identifiées sont acceptées.',
    etapes: [
      "Trouvez « Voyage vers l'Est » dans les zones souterraines des Grandes Expéditions, et donnez-le à Dannig, aux Ruines de Marcheroi.",
      'Rassemblez 60 bagues Uniques, même les moins chères.',
      'Parlez à Dannig, choisissez « Une parure de bagues », puis posez vos 60 bagues.',
    ],
    prend: 'Les 60 bagues disparaissent. Vous recevez un Tisse-savoir avec trois modificateurs de bagues Uniques tirés au hasard ; celles que vous donnez les influencent, sans rien garantir. Vous pouvez recommencer.',
  },
  {
    id: 'oeuf-du-serpent',
    titre: "Faire éclore l'Œuf du Serpent",
    etat: 'sur',
    entrees: ["Serpent's Egg"],
    donne: "Serpent's Egg",
    lieu: "N'importe où",
    porter: 'equipe',
    precision: "L'amulette doit rester équipée : seuls les monstres tués en la portant comptent.",
    etapes: ['Équipez Œuf du Serpent.', 'Tuez 1 000 monstres sans la retirer. Elle éclot toute seule.'],
    prend: "L'amulette reste à vous, avec un ou deux niveaux de plus pour les Sorts d'un type : Physique, Feu, Froid, Foudre ou Chaos. Les exemplaires trouvés avant ce changement n'éclosent pas.",
  },
  {
    id: 'hurlepreuve',
    titre: 'Corrompre Hurlépreuve en amulette Rare',
    etat: 'sur',
    source: 'studio',
    entrees: ['Strugglescream'],
    artisanat: 'CurrencyCorrupt',
    lieu: "N'importe où",
    porter: 'inventaire',
    precision: "L'amulette se trouve dans votre inventaire : utilisez l'orbe dessus.",
    etapes: [
      "Instillez d'abord vos Talents éminents : un objet corrompu ne peut plus être instillé.",
      'Utilisez un Orbe vaal sur Hurlépreuve.',
    ],
    prend: "Elle a une chance de devenir une amulette Rare. Le studio n'en dit pas plus : ni cette chance, ni ce que l'amulette conserve. La Corruption est définitive, et son résultat peut aussi être mauvais.",
  },
  {
    id: 'orbe-de-culture-vaal',
    titre: "Changer un Unique vaal avec l'Orbe de culture vaal",
    etat: 'sur',
    artisanat: 'CurrencyIncursionMutateUnique',
    lieu: "N'importe où",
    porter: 'inventaire',
    precision: "L'objet se trouve dans votre inventaire : utilisez l'orbe dessus.",
    etapes: ['Trouvez un Orbe de culture vaal dans le Temple d\'Atziri.', 'Utilisez-le sur un Unique vaal corrompu.'],
    prend: 'Il remplace jusqu\'à deux modificateurs de cet Unique. Sur tout autre Unique corrompu, il le change en un autre Unique corrompu de la même sorte : vous perdez le vôtre.',
  },
];
