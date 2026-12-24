// D'où viennent les objets : ce que les tables du jeu ne relient pas elles-mêmes à un objet (scripts/data/obtention.mjs
// y ajoute ce qu'elles donnent : refaçonnage, Vestiges de Vérisium, forge runique, gemmes taillées ou octroyées).
//
//   SOURCES  clé -> [texte affiché, origine]
//     'jeu'     : écrit par le jeu (définitions, modes d'emploi, talents de l'Atlas) ou par ses notes de version
//     'joueurs' : relevé par des joueurs ; l'outil le signale. Relevé le 24/12/2026 (jeu 1.0.1) :
//                 poe2db.tw (« Dropped by », pages des boss et des mécaniques), maxroll.gg (tableau des butins de boss,
//                 Rituel, Abysses, Brèche, Expédition), pathofexile2guide.com, poe2wiki.net, conquestcapped.com, dving.net
//   les autres listes : nom anglais -> clés. Le générateur signale un nom que le jeu ne connaît plus.
//
// Règle : ne rien inventer. Un objet sans source connue garde « hasard » s'il tombe comme les autres, sinon « inconnue ».

export const SOURCES = {
  hasard: ["Tombe au hasard : sur les monstres, dans les coffres et dans les autres contenants.", 'jeu'],
  inconnue: ["Source particulière pas encore connue.", 'jeu'],
  sansRecette: ["Aucune recette de l'Enclume de Vérisium n'y mène dans les fichiers du jeu : on ne sait pas comment l'obtenir.", 'jeu'],
  perdu: ["Ne s'obtient plus dans le jeu.", 'joueurs'],
  spectre: ["Capturez un monstre avec « Adjonction spectrale » : votre gemme devient alors celle-ci.", 'jeu'],
  compagnon: ["Capturez une Bête Rare avec « Domptage de bête » : votre gemme devient alors celle-ci.", 'jeu'],
  retiree: ["Ne se grave plus : elle a été retirée du jeu, ou la façon de l'obtenir n'est pas connue.", 'jeu'],

  // --- Mécaniques
  delire: ["Dans le Délire : traversez un Miroir du Délire, puis tuez les monstres pris dans ses brumes.", 'jeu'],
  emotionAntique: ["Avec le talent d'Atlas « Je connais tes peurs d'enfance… », 20 % des Émotions liquides trouvées sont des Émotions liquides antiques.", 'jeu'],
  melancolie: ["Avec le talent d'Atlas « Tu ne me fais plus peur ! », les Humanoïdes Uniques tués dans les brumes du Délire ont 5 % de chances d'en céder une.", 'jeu'],
  ferocite: ["Avec le talent d'Atlas « Tu ne me fais plus peur ! », les Bêtes Uniques tuées dans les brumes du Délire ont 5 % de chances d'en céder une.", 'jeu'],
  dedain: ["Avec le talent d'Atlas « Tu ne me fais plus peur ! », les Fabrications Uniques tuées dans les brumes du Délire ont 5 % de chances d'en céder un.", 'jeu'],
  bossDelire: ["Sur les Boss des Cartes affectées par le Délire.", 'joueurs'],
  breche: ["Dans les Brèches : sur les monstres de Brèche, et au centre d'une Brèche stabilisée.", 'jeu'],
  brecheBase: ["Dans les Brèches.", 'joueurs'],
  genese: ["En faisant pousser un Don de la matrice somptueux sur l'Arbre de la genèse.", 'joueurs'],
  geneseRaffine: ["En faisant pousser un Don de la matrice somptueux sur l'Arbre de la genèse, avec le talent de cet arbre qui raffine les Catalyseurs.", 'joueurs'],
  essence: ["Sur les monstres d'Essence, emprisonnés dans un cristal : libérez-les, tuez-les, ils cèdent leur Essence.", 'jeu'],
  essenceVaal: ["Utilisez un Orbe vaal sur un monstre d'Essence avant de le libérer : ses Essences peuvent se changer en Essences corrompues.", 'joueurs'],
  essenceAbysse: ["Sur un monstre d'Essence emprisonné près d'un Abysse.", 'joueurs'],
  essenceBreche: ["Sur un monstre d'Essence emprisonné près d'une Brèche.", 'joueurs'],
  essenceSanguar: ["Sur les monstres des Essences Sanguar, ajoutés par la ligue Conquerors of Wraeclast (version 1.0.1).", 'jeu'],
  abysse: ["Dans les Abysses : Trésors abyssaux que laissent les fosses refermées, et coffres à la fin des Profondeurs abyssales.", 'jeu'],
  osAntique: ["Sur le Réceptacle de Kulemak, le Boss auquel mène une Invitation de Kulemak.", 'joueurs'],
  osAltere: ["Dans les Abysses. On ne sait pas encore précisément où.", 'joueurs'],
  presageAbysse: ["Dans les Abysses : rarement, dans les coffres à la fin des Profondeurs abyssales.", 'jeu'],
  regard: ["Dans les Abysses : dans les coffres à la fin des Profondeurs abyssales.", 'joueurs'],
  rituel: ["Faveur d'un Autel de Rituel, à acheter avec le Tribut que donnent les monstres vaincus dans le cercle.", 'joueurs'],
  rituelRare: ["Faveur rare d'un Autel de Rituel, à acheter avec du Tribut, dans les zones de niveau 79 et plus.", 'joueurs'],
  temple: ["Dans le Temple d'Atziri, que l'on ouvre en activant des Balises vaal.", 'jeu'],
  these: ["Dans le Temple d'Atziri, que l'on ouvre en activant des Balises vaal.", 'joueurs'],
  noyau: ["Surtout dans L'Épreuve de Chaos, que l'on ouvre avec un Ultimatum gravé.", 'joueurs'],
  idole: ["Sur les monstres Possédés par un Esprit azmérien.", 'jeu'],
  idoleChasse: ["Récompense des Hunting Grounds, ajoutés par la ligue Conquerors of Wraeclast (version 1.0.1).", 'jeu'],
  fissurant: ["Dans les Zones purifiées, avec le talent d'Atlas « Cicatrices dissimulées » : les Monstres Purifiés peuvent en céder.", 'jeu'],
  fissurantCercle: ["Dans les Zones purifiées, avec le talent d'Atlas « Depuis des confins indicibles » : certains Boss de Cercle d'invocation ont 5 % de chances d'en céder un.", 'jeu'],
  runesMontagne: ["Les Cartes de Biome Montagne en donnent davantage, avec le talent d'Atlas « Maîtrise de la Montagne : Runes ».", 'jeu'],
  heritage: ["Enchâssez un Héritage d'Aldur dans l'objet Unique du même nom : l'objet est détruit et devient cette Rune.", 'jeu'],
  reliquePerdue: ["Dans L'Épreuve des Sekhemas : dans les coffres au bout de la quatrième épreuve, après Zarokh, le Temporel.", 'joueurs'],
  desenchanterMagique: ["En désenchantant des objets Magiques chez un marchand : 10 Éclats de transmutation font un Orbe de transmutation.", 'joueurs'],
  desenchanterRare: ["En désenchantant des objets Rares chez un marchand : 10 Éclats royaux font un Orbe royal.", 'joueurs'],
  desenchanterUnique: ["En désenchantant des objets Uniques chez un marchand : 10 Éclats de chance font un Orbe de chance.", 'joueurs'],
  recyclerChasse: ["À l'Établi de recyclage, en recyclant de l'équipement qui a des Châsses : 10 Éclats d'artificier font un Orbe d'artificier.", 'jeu'],
  recyclerQualite: ["À l'Établi de recyclage, en recyclant de l'équipement qui a de la Qualité.", 'jeu'],

  // --- Boss (l'accès vient du mode d'emploi de l'objet qui l'ouvre)
  arbitreDivinite: ["Sur L'Arbitre de la Divinité, au sommet de la Tour des Origines : il faut y apporter un Noyau des origines.", 'joueurs'],
  bodach: ["Sur Le Bodach, à Caer Tarth : il faut attacher cinq Appels des Ombres à l'Effigie.", 'joueurs'],
  corbeau: ["Sur Le Corbeau malicieux, au Saule flétri : il faut apporter au Miroir un Reflet du Corbeau.", 'joueurs'],
  zarokh: ["Sur Zarokh, le Temporel, à la fin de la quatrième épreuve de L'Épreuve des Sekhemas.", 'joueurs'],
  sekhemas: ["Dans L'Épreuve des Sekhemas, que l'on ouvre avec un Barya du Djinn.", 'joueurs'],
  relique1: ["Sur Zarokh, le Temporel, si vous terminez L'Épreuve des Sekhemas avec la relique Unique « The Burden of Leadership ».", 'joueurs'],
  relique2: ["Sur Zarokh, le Temporel, si vous terminez L'Épreuve des Sekhemas avec la relique Unique « The Changing Seasons ».", 'joueurs'],
  relique3: ["Sur Zarokh, le Temporel, si vous terminez L'Épreuve des Sekhemas avec la relique Unique « The Last Flame ».", 'joueurs'],
  relique4: ["Sur Zarokh, le Temporel, si vous terminez L'Épreuve des Sekhemas avec la relique Unique « The Desperate Alliance ».", 'joueurs'],
  maitreEpreuves: ["Sur Le Maître des Épreuves, à la fin de L'Épreuve de Chaos : placez dans la porte un Destin lâche, un Destin mortel et un Destin victorieux.", 'joueurs'],
  olroth: ["Sur Olroth, l'Origine de la Chute, dans une Expédition ouverte avec un Journal de bord.", 'joueurs'],
  uthred: ["Sur Uthred, le Buveur d'étoiles, dans une Expédition ouverte avec un Journal de bord.", 'joueurs'],
  medved: ["Sur Medved, le Prophète déchu, dans une Expédition ouverte avec un Journal de bord.", 'joueurs'],
  styrn: ["Sur Styrn, Chevalier d'Aldur déchu, dans une Expédition.", 'joueurs'],
  aberration: ["Sur L'Aberration, sur l'Astre déchu : réparez Le Triskèle reforgé à l'Enclume de Vérisium, puis parlez à Makoru aux Ruines de Marcheroi.", 'joueurs'],
  minerai: ["Le Minerai étoilé nécessaire tombe sur L'Aberration, sur l'Astre déchu.", 'joueurs'],
  xesht: ["Sur Xesht, Nous qui ne formons qu'un, dans le Domaine distordu : apportez un Sac de Seigneur de Brèche au Rêveur, au Monastère des Gardiens.", 'joueurs'],
  vruun: ["Sur Vruun, Maréchal de Xesht, dans les Brèches.", 'jeu'],
  esh: ["Sur la Chose qui fut Esh, dans les Brèches.", 'joueurs'],
  tul: ["Sur la Chose qui fut Tul, dans les Brèches.", 'joueurs'],
  kosis: ["Sur Kosis, la Révélation, dans un Simulacre.", 'joueurs'],
  simulacre: ["Dans un Simulacre.", 'joueurs'],
  roiBrumes: ["Sur Le Roi dans les Brumes, au Cœur du Rien : il faut Une Audience avec le Roi, que proposent les Autels de Rituel.", 'joueurs'],
  arbitreCendre: ["Sur L'Arbitre de la Cendre, au Monolithe ardent : il faut trois Fragments de Crise, un par Citadelle (fer, cuivre, pierre).", 'joueurs'],
  sevira: ["Sur Sévira, Souveraine de Silas, le Boss final de la ligue Conquerors of Wraeclast.", 'joueurs'],
  kulemak: ["Sur le Réceptacle de Kulemak, le Boss auquel mène une Invitation de Kulemak.", 'joueurs'],
  profondeurs: ["Dans les Profondeurs abyssales, au bout de certains Abysses.", 'joueurs'],
  grandTresor: ["Dans les grands Trésors abyssaux, au bout des Profondeurs abyssales.", 'joueurs'],
  chambreAtziri: ["Dans la Chambre forte d'Atziri, au Temple d'Atziri.", 'joueurs'],
  reineRouge: ["Sur Atziri, la Reine rouge, au Temple d'Atziri.", 'joueurs'],
  templeGemme: ["Dans le Temple d'Atziri.", 'joueurs'],
  refuge: ["Sur Maztli et Ytzara, les Boss de la Carte d'Anomalie « Refuge scellé ».", 'joueurs'],
  manoir: ["Sur Avelyne et Varloch, les Boss de la Carte d'Anomalie « Manoir délabré ».", 'joueurs'],
  jade: ["Sur Manoki, l'Élu, le Boss de la Carte d'Anomalie « Les Îles de Jade ».", 'joueurs'],
  reservoir: ["Sur Zahmir, le Souverain des Lames, le Boss de la Carte d'Anomalie « Réservoir sacré ».", 'joueurs'],
  coffreFort: ["Dans un Coffre-fort Unique.", 'joueurs'],
  acte2: ["Dans l'Acte 2.", 'joueurs'],
  rituelUnique: ["Faveur d'un Autel de Rituel, à acheter avec du Tribut.", 'joueurs'],

  // --- Règles générales
  uniqueHasard: ["Tombe au hasard, comme la plupart des objets Uniques : sur les monstres, dans les coffres et sur les Exilés renégats.", 'jeu'],
  chance: ["Avec un Orbe de chance sur un objet Normal de la même base : il devient Unique, ou il est détruit. Un autre Unique de cette base peut sortir à la place.", 'jeu'],
  ascendance: ["Octroyée par un talent d'Ascendance : elle ne se trouve pas, et ne se grave pas.", 'jeu'],
  objetSeul: ["Un objet ou une autre aptitude la donne : elle ne se trouve pas seule.", 'jeu'],
  lignageCartes: ["Tombe au hasard dans les Cartes. Avec le talent d'Atlas « Maîtrise de la Forêt : Gemmes de soutien de lignage », les Cartes de Biome Forêt en donnent davantage.", 'jeu'],
  lignageInconnue: ["Aucune source précise n'est connue. Le jeu dit seulement que ces gemmes tombent dans les Cartes, ou sur certains Boss.", 'jeu'],
  gemmeBrute: ["Les gemmes brutes tombent au hasard, sur les monstres et dans les coffres.", 'jeu'],
};

/** Objets d'artisanat. Les autres suivent leur genre (GENRES). */
export const GENRES = {
  orbe: ['hasard'], qualite: ['hasard', 'recyclerQualite'], gemme: ['hasard'],
  essence: ['essence'], essenceParfaite: ['essence'], essenceCorrompue: ['essenceVaal'],
  alliage: [], flux: [], // Vestiges de Vérisium (table du jeu)
  os: ['abysse'], presage: ['rituel'], catalyseur: ['breche', 'genese'], emotion: ['delire'], vaal: ['temple'],
};
export const ARTISANAT = {
  'Fracturing Orb': ['fissurant', 'fissurantCercle'],
  'Orb of Transmutation': ['hasard', 'desenchanterMagique'],
  'Regal Orb': ['hasard', 'desenchanterRare'],
  'Orb of Chance': ['hasard', 'desenchanterUnique'],
  "Artificer's Orb": ['hasard', 'recyclerChasse'],
  'Potent Liquid Melancholy': ['melancolie', 'bossDelire'],
  'Potent Liquid Ferocity': ['ferocite', 'bossDelire'],
  'Potent Liquid Contempt': ['dedain', 'bossDelire'],
  'Altered Collarbone': ['osAltere'],
  'Ancient Jawbone': ['abysse', 'osAntique'],
  'Ancient Rib': ['abysse', 'osAntique'],
  'Ancient Collarbone': ['abysse', 'osAntique'],
  'Essence of the Abyss': ['essenceAbysse'],
  'Essence of the Breach': ['essenceBreche'],
  'Essence of the Sanguar': ['essenceSanguar'],
  'Bloodbound Essence': ['essenceSanguar'],
  'Omen of Abyssal Echoes': ['presageAbysse'],
  'Omen of the Sovereign': ['presageAbysse'],
  'Omen of the Liege': ['presageAbysse'],
  'Omen of the Blackblooded': ['presageAbysse'],
  'Omen of Putrefaction': ['presageAbysse'],
  'Omen of Light': ['presageAbysse'],
  'Omen of Sinistral Necromancy': ['presageAbysse'],
  'Omen of Dextral Necromancy': ['presageAbysse'],
  'Omen of Sinistral Erasure': ['rituelRare'],
  'Omen of Dextral Erasure': ['rituelRare'],
  'Omen of Sinistral Annulment': ['rituelRare'],
  'Omen of Dextral Annulment': ['rituelRare'],
  'Omen of the Blessed': ['rituelRare'],
  'Omen of Sanctification': ['rituelRare'],
};

/** Augmentations : celles qui ont une source à elles ; les autres suivent leur type (obtention.mjs). */
export const AUGMENTATIONS = {
  'Bat Idol': ['idoleChasse'],
  'Raven-Touched Shard': ['delire'],
  'Emergent Vigour': ['inconnue'],
  'Emergent Possibility': ['inconnue'],
  'Emergent Protection': ['inconnue'],
  'Emergent Instinct': ['inconnue'],
  'Carved Cunning': ['inconnue'],
  'Carved Majesty': ['inconnue'],
  'Carved Mischief': ['inconnue'],
  'Carved Tenacity': ['inconnue'],
};

/** Bases qui ne tombent qu'à un endroit (nom anglais). */
export const BASES = {
  'Time-Lost Ruby': ['reliquePerdue'],
  'Time-Lost Emerald': ['reliquePerdue'],
  'Time-Lost Sapphire': ['reliquePerdue'],
  'Time-Lost Diamond': ['zarokh'],
  'Breach Ring': ['brecheBase'],
};

const liste = (cles, noms) => noms.split('|').map((n) => [n.trim(), cles]);

/** Uniques aux effets tirés au sort, que l'outil n'a pas encore (Path of Building les fabrique à part) : leur source est déjà notée. */
export const ABSENTS = new Set(["Sekhema's Resolve", 'Against the Darkness', 'Megalomaniac', 'From Nothing', 'Prism of Belief', 'Grip of Kulemak', 'Heart of the Well']);

/** Objets Uniques qui ont une source à eux. */
export const UNIQUES = new Map([
  ...liste(['arbitreDivinite'], 'Decree of Loyalty|Decree of Acuity|Decree of Flight|Opportunity|The Ordained|Immaculate Adherence'),
  ...liste(['bodach'], "Vestige of Darkness|Forgotten Warden|Sylvan's Effigy|Liminal Coil|Periphery"),
  ...liste(['corbeau'], "Veilpiercer|Sadist's Mercy|The Auspex|Horror's Flight|The Raven's Flock|Split Personality"),
  ...liste(['relique1'], "Sekhema's Resolve"),
  ...liste(['relique2'], 'Sandstorm Visage'),
  ...liste(['relique3'], 'Temporalis'),
  ...liste(['relique4'], 'Against the Darkness'),
  ...liste(['zarokh'], "Eshtera's Path|Safrin's Resolve|Zaida's Longevity"),
  ...liste(['sekhemas'], 'Grand Spectrum'),
  ...liste(['maitreEpreuves'], "Glimpse of Chaos|Hateforge|Mahuxotl's Machination|The Adorned|Zerphi's Genesis"),
  ...liste(['olroth'], "Keeper of the Arc|Olrovasara|Svalinn|Heroic Tragedy|Olroth's Resolve"),
  ...liste(['uthred'], "Uhtred's Chalice"),
  ...liste(['aberration'], 'Twisted Empyrean'),
  ...liste(['minerai'], "Eyes of the Runefather|The Unleashed|Eventide Petals|Duality|Serle's Grit"),
  ...liste(['xesht'], "Beyond Reach|Choir of the Storm|The Pandemonius|Xoph's Blood|Hand of Wisdom and Action|Skin of the Loyal|Controlled Metamorphosis"),
  ...liste(['kosis'], 'Assailum|Perfidy|Melting Maelstrom|Strugglescream|Collapsing Horizon'),
  ...liste(['simulacre'], 'Voices|Megalomaniac'),
  ...liste(['roiBrumes'], 'Ingenuity|The Burden of Shadows|Pragmatism|From Nothing'),
  ...liste(['arbitreCendre'], 'Ab Aeterno|Morior Invictus|Sine Aequo|Solus Ipse|Prism of Belief|Sacred Flame'),
  ...liste(['sevira'], "Belmund's Bandolier|Belmund's Bane|Cradle of Blood|Pale Sovereign's Demand|Penance|Reins of the Lord|Sable Edge"),
  ...liste(['kulemak'], "The Master's Reach|Undying Hate"),
  ...liste(['profondeurs'], 'Darkness Enthroned|The Unborn Lich|Grip of Kulemak|Heart of the Well'),
  ...liste(['chambreAtziri'], "Drillneck|Atziri's Rule|Atziri's Splendour|Atziri's Step|Atziri's Contempt"),
  ...liste(['brecheBase'], 'Nightfall'),
  ...liste(['coffreFort'], 'For Utopia'),
  ...liste(['acte2', 'rituelUnique'], 'Beetlebite'),
  ...liste(['perdu'], "The Road Warrior|Blessed Bonds|Forbidden Gaze|The Deepest Tower|Wylund's Stake|Merit of Service|The Wailing Wall"),
]);

/** Gemmes de soutien de lignage. Celles qui n'y sont pas : aucune source précise connue. */
export const LIGNAGE = new Map([
  ...liste(['lignageCartes'], "Oisín's Oath|Vilenta's Propulsion|Brutus' Brain|Ahn's Citadel|Eonyr's Thunder|Uruk's Smelting|Doedre's Undoing|Ratha's Assault|Arjun's Medal|Sione's Temper|Cirel's Cultivation|Romira's Requital|Dominus' Grasp|Dialla's Desire|Kalisa's Crescendo|Daresso's Passion|Tacati's Ire|Arakaali's Lust|Morgana's Tempest|Helbrym's Hide|Bhatair's Vengeance"),
  ...liste(['refuge'], "Atalui's Bloodletting|Atziri's Allure|Xibaqua's Rending"),
  ...liste(['refuge', 'bodach'], "Paquate's Pact"),
  ...liste(['manoir'], "Einhar's Beastrite|Ailith's Chimes|Rigwald's Ferocity"),
  ...liste(['jade'], "Kaom's Madness|Tawhoa's Tending|Rakiata's Flow|Tasalio's Rhythm"),
  ...liste(['reservoir'], "Garukhan's Resolve|Khatal's Rejuvenation"),
  ...liste(['reservoir', 'zarokh'], "Zarokh's Refrain|Varashta's Blessing"),
  ...liste(['zarokh'], "Zarokh's Revolt"),
  ...liste(['kulemak'], "Tecrod's Revenge"),
  ...liste(['grandTresor'], "Kurgal's Leash|Kulemak's Dominion|Amanamu's Tithe"),
  ...liste(['templeGemme'], "Guatelitzi's Ablation|Hayoxi's Fulmination"),
  ...liste(['reineRouge'], "Atziri's Communion|Atziri's Impatience|Zerphi's Infamy"),
  ...liste(['maitreEpreuves'], "Ixchel's Torment"),
  ...liste(['xesht'], "Xoph's Pyre|Esh's Radiance|Tul's Stillness|Uul-Netol's Embrace"),
  ...liste(['esh'], "Esh's Prowess"),
  ...liste(['tul'], "Tul's Avalanche"),
  ...liste(['olroth'], "Uhtred's Exodus|Uhtred's Omen|Uhtred's Augury"),
  ...liste(['uthred'], "Uhtred's Rite|Uhtred's Constellation"),
  ...liste(['styrn'], "Styrn's Mountain|Styrn's Ferocity"),
  ...liste(['medved'], "Vorana's Siege"),
  ...liste(['bodach'], "Catha's Brilliance|Mórrigan's Insight"),
  ...liste(['aberration'], "Olroth's Conviction|Olroth's Hubris"),
  ...liste(['vruun'], "Vruun's Inevitability|Vruun's Aftermath"),
  ...liste(['corbeau'], "Trickster's Shard|Tangmazu's Thurible"),
  ...liste(['arbitreCendre'], "Arbiter's Ignition"),
  ...liste(['arbitreDivinite'], "Her Declaration|Prototype Seventeen|Seraph's Heart"),
]);
