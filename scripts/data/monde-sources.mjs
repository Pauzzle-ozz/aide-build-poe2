// Ce que le jeu ne relie pas lui-même, écrit à la main pour data/monde.json (scripts/data/monde.mjs) : quelle zone donne
// quelle récompense permanente, quelles zones vont ensemble, et ce qu'on trouve chez chaque Boss ou dans chaque mécanique.
// Relevé le 25/12/2026 (jeu 1.0.1) dans les tables MapPins, Quest, QuestStates, WorldAreas et EndgameMaps.
// Le générateur signale tout identifiant que le jeu ne connaît plus.

/** Zones de campagne en plusieurs morceaux dans les fichiers, une seule pour le joueur : morceau -> zone affichée. */
export const MORCEAUX = { G2_3a: 'G2_3', G2_3s: 'G2_3', G2_8a: 'G2_8', G4_8b: 'G4_8a', G4_11_1b: 'G4_11_1a', G3_10_Airlock: 'G3_10' };

/** Zones que les fichiers contiennent, mais où l'on ne va pas (texte provisoire, aucune zone n'y mène). */
export const HORS_JEU = ['G1_10', 'G3_15', 'G4_ship', 'G4_6', 'G4_12', 'G5_3_2', 'G6_7'];

/** Zones de campagne dont l'identifiant ne commence pas par « G<acte>_ ». */
export const ANNEXES = { Abyss_Intro: 2, Abyss_Hub: 2, IncursionHub: 3, IncursionTemple: 3, ExpeditionSubArea_Kalguur_Act1: 1, ExpeditionSubArea_Kalguur_Act2: 2, ExpeditionSubArea_Kalguur_Act3: 3, ExpeditionSubArea_Kalguur_Act4: 4 };

/** Boss d'une zone que le jeu range dans une autre (les étages de L'Épreuve des Sekhemas). */
export const BOSS_DE = { G2_13: ['Sanctum_1', 'Sanctum_2', 'Sanctum_3', 'Sanctum_4'] };

/** Fautes du jeu corrigées à l'affichage. */
export const NOMS = { G4_9_: "L'Île du Déclin" };

/**
 * Récompenses permanentes de la campagne : { zone, passif } (un passif « récompense de quête » de l'arbre) ou { zone, points }
 * (Points de Talent d'Ensemble d'armes). lieu : point d'intérêt de la carte ; faire : ce qu'il faut faire, si l'arbre ne le dit pas.
 * ou : deuxième zone où l'on peut l'avoir.
 */
export const RECOMPENSES = [
  { zone: 'G1_2', passif: 34570, lieu: 'G1_2_CarrionCrone' },
  { zone: 'G1_11', points: 2, lieu: 'G1_11_Crowbell', faire: 'Terrassez Le Clochebeau, puis utilisez le livre qu\'il cède.' },
  { zone: 'G1_12', passif: 46213, lieu: 'G1_12_KingInTheMists' },
  { zone: 'G1_13_1', points: 2, lieu: 'G1_13_1_UnaLute', faire: "Trouvez le luth d'Una dans sa cabane, puis rapportez-le-lui au Campement de la Clairière." },
  { zone: 'G1_15', passif: 17386, lieu: 'G1_15_Candlemass' },
  { zone: 'G2_4_1', points: 2, lieu: 'G2_4_1_Kabala', faire: 'Terrassez Kabala, Reine de la constriction, puis utilisez le livre qu\'elle cède.' },
  { zone: 'G2_6', passif: 22820, lieu: 'G2_6_FragmentAltarLeft', faire: "Trouvez la Relique du clan Kabala à Keth et la Relique du clan du Soleil dans Les Fosses à ossements, puis posez-les sur l'autel de la Vallée des Titans : vous choisissez l'une des deux récompenses." },
  { zone: 'G2_8', points: 2, lieu: 'G2_8_FinalLetter', faire: "Trouvez la Lettre d'adieu, puis rapportez-la à Shambrin, à la Caravane des Arduras." },
  { zone: 'G2_9_2', passif: 49308, lieu: 'G2_9_2_LightningShrine' },
  { zone: 'G3_3', points: 2, lieu: 'G3_3_Silverback', faire: "Terrassez Poing d'argent, le Puissant, puis utilisez le livre qu'il cède." },
  { zone: 'G3_4', passif: 52660, lieu: 'G3_4_DenOfSnakes' },
  { zone: 'G3_6_1', passif: 49123, lieu: 'G3_6_1_Blackjaw' },
  { zone: 'G3_7', passif: 14354, lieu: 'G3_7_Ignagduk' },
  { zone: 'G3_16', points: 2, lieu: 'G3_16_BloodSacrifice', faire: "Trouvez l'autel du Sacrifice de sang et accomplissez le sacrifice." },
  { zone: 'G4_1_1', points: 2, lieu: 'G4_1_1_BlindBeast', faire: 'Terrassez La Bête aveugle, puis utilisez le Tome embrumé qu\'elle cède.' },
  { zone: 'G4_3_1', passif: 61963, lieu: 'G4_3_1_GreatWhiteOne' },
  { zone: 'G4_4_1', passif: 9654, lieu: 'G4_4_1_NavaliReward' },
  { zone: 'G4_4_2', passif: 30762 },
  { zone: 'G4_4_2', passif: 61559 },
  { zone: 'G4_4_2', passif: 7855 },
  { zone: 'G4_4_3', points: 2, faire: "Terminez L'Épreuve des Ancêtres, puis utilisez le Tatouage d'Hinekora que vous recevez." },
  { zone: 'G4_5_2', passif: 64768 },
  { zone: 'G5_3_1', passif: 48343 },
  { zone: 'G5_4', points: 2, lieu: 'G5_4_Boss', faire: 'Terrassez Armando, la Bête de scène, puis utilisez le livre qu\'il cède.' },
  { zone: 'G5_6', points: 2, lieu: 'G5_6_Boss', faire: 'Terrassez Thrax, le Cyclope de Trarthus, puis utilisez le livre qu\'il cède.' },
  { zone: 'G5_8_2', passif: 55625, lieu: 'G5_8_2_Boss' },
  { zone: 'G6_5', points: 2, lieu: 'G6_5_Boss', faire: 'Terrassez Oriana, la Fracturée, puis utilisez le livre qu\'elle cède.' },
  { zone: 'G6_6_2', points: 2, faire: "Terrassez La Bête : elle termine la campagne, et un livre de Spécialisation vous est remis au début de la fin de jeu." },
];
/** Récompenses permanentes de fin de jeu : les trois Bénédictions des Expéditions. */
export const RECOMPENSES_FIN = { passifs: [44745, 7753, 57906] };

/** Genre d'une Carte de fin de jeu d'après son identifiant, dans l'ordre (null : pas de fiche). */
export const GENRES_CARTES = [
  [null, /^PlayerAtlasHideout$|^Conquerors_Castle_\w+PvP$|^Delirium_VastiriOutskirts$|^MapChateau$/],
  ['citadelle', /^MapUberBoss_(Iron|Stone|Copper)Citadel$/],
  ['ligue', /^Conquerors_/],
  ['special', /_Quest$/],
  ['anomalie', /^Map(UberBoss_JadeCitadel|CavernCity|DerelictMansion|VaalVault)$/],
  ['boss', /^MapUberBoss_|^MapMothersoul_|^ExpeditionSubArea_\w+Boss$|^Abyss_Pinnacle$|^RitualLeagueBoss$|^ChayulaLeague_TowerBoss$/],
  ['expedition', /^ExpeditionLogBook_/],
  ['marchand', /^MapUniqueMerchant|^Map_HildaCampsite$/],
  ['repaire', /_Claimable$/],
  ['tour', /^MapPrecursorTower|^MapUniqueInitialTower$/],
  ['special', /^MapUniqueReactor_|^EndgameDoodad_|^ChayulaLeague|^Delirium_|^IncursionHubEndgame$|^MapMonument$|^MapVoidReliquary$|^G_Endgame_Town$/],
  ['unique', /^MapUnique/],
  ['carte', /^Map/],
];
/** Votre camp : le jeu y inscrit le tout premier Boss de la campagne, une valeur d'attente. */
export const SANS_BOSS = ['Conquerors_Castle_Unclaimed'];
/** Zones de fin de jeu absentes de la liste des Cartes, mais que l'on visite : identifiant -> genre. */
export const ZONES_EN_PLUS = { Abyss_Boss1: 'boss', Abyss_Boss2: 'boss' };

/** Ce qu'on trouve chez un Boss ou dans un lieu : zone -> clés de scripts/data/obtention-sources.mjs. */
export const SOURCES_ZONES = {
  G2_13: ['zarokh', 'sekhemas', 'reliquePerdue'],
  G3_10: ['maitreEpreuves', 'noyau'],
  IncursionTemple: ['temple', 'these', 'chambreAtziri', 'reineRouge', 'templeGemme'],
  MapUberBoss_Monolith: ['arbitreCendre'],
  MapUberBoss_Divinity: ['arbitreDivinite'],
  MapUberBoss_Ritual: ['bodach'],
  MapUberBoss_Delirium: ['corbeau'],
  MapUberBoss_FallenStar: ['aberration', 'minerai'],
  RitualLeagueBoss: ['roiBrumes'],
  Abyss_Pinnacle: ['kulemak', 'osAntique'],
  ExpeditionSubArea_OlrothBoss: ['olroth'],
  ExpeditionSubArea_UhtredBoss: ['uthred'],
  ExpeditionSubArea_MedvedBoss: ['medved'],
  ChayulaLeague_TowerBoss: ['esh', 'tul'],
  Conquerors_Castle_Vampire_Arena: ['sevira'],
  MapVaalVault: ['refuge'],
  MapDerelictMansion: ['manoir'],
  MapUberBoss_JadeCitadel: ['jade'],
  MapCavernCity: ['reservoir'],
};

/**
 * Les mécaniques du jeu, dans l'ordre du wiki. termes : entrées du glossaire (la première donne le texte principal, les autres
 * suivent) ; contenus : ce que le jeu ajoute aux Cartes (EndgameMapContent) ; zones : où la voir dans la campagne et ses Boss ;
 * sources : ce qu'on y gagne ; image : l'objet dont elle prend l'image (sinon la première monnaie) ; monnaies : objets de data/monde.json et de data/artisanat.json qui l'ouvrent ou la modifient.
 */
export const MECANIQUES = [
  { id: 'breche', famille: 'ligue', termes: ['ContainsBreach', 'BreachWombgift', 'Hiveblood'], contenus: ['Breach', 'BreachHive'], zones: ['ChayulaLeague', 'ChayulaLeague_Tower', 'ChayulaLeague_TowerBoss'], sources: ['breche', 'brecheBase', 'genese', 'geneseRaffine', 'vruun', 'esh', 'tul', 'xesht', 'essenceBreche'], monnaies: ['CurrencyBreachShard', 'CurrencyBreachFragment', 'BreachPinnacleKey', 'BreachAugment'] },
  { id: 'delire', famille: 'ligue', termes: ['ContainsDelirium', 'DeliriumGigaMirror'], contenus: ['Delirium', 'Simulacrum'], zones: ['G4_2_2', 'Delirium_Act1Town', 'MapUberBoss_Delirium'], sources: ['delire', 'emotionAntique', 'melancolie', 'ferocite', 'dedain', 'bossDelire', 'corbeau', 'kosis', 'simulacre'], monnaies: ['CurrencyAfflictionShard', 'CurrencyAfflictionFragment', 'DeliriumPinnacleKey', 'DeliriumAugment'] },
  { id: 'rituel', famille: 'ligue', termes: ['ContainsRitual', 'RitualRiteOfTheNameless'], contenus: ['Ritual', 'Wildwood'], zones: ['G1_12', 'MapUberBoss_Ritual', 'RitualLeagueBoss'], sources: ['rituel', 'rituelRare', 'rituelUnique', 'roiBrumes', 'bodach'], monnaies: ['CurrencyRitualBossFragment', 'RitualPinnacleKey', 'RitualPinnacleEffigyPiece', 'CurrencyWildwoodFragment', 'RitualAugment'] },
  { id: 'expedition', famille: 'ligue', termes: ['ContainsExpedition', 'ContainsExpedition2', 'GrandExpedition', 'RemnantBonusReward'], contenus: ['Expedition', 'GrandExpedition'], zones: ['ExpeditionSubArea_Kalguur_Act1', 'ExpeditionSubArea_Kalguur_Act2', 'ExpeditionSubArea_Kalguur_Act3', 'ExpeditionSubArea_Kalguur_Act4', 'ExpeditionSubArea_OlrothBoss', 'ExpeditionSubArea_UhtredBoss', 'ExpeditionSubArea_MedvedBoss', 'ExpeditionSubArea_VoranaBoss', 'MapUberBoss_FallenStar'], sources: ['olroth', 'uthred', 'medved', 'styrn', 'aberration', 'minerai'], monnaies: ['Expedition2Logbook', 'Expedition2LogbookSpecial', 'CurrencyVerisiumMetal1', 'ExpeditionPinnacleKeyShard', 'ExpeditionPinnacleKey', 'ExpeditionAugment'], fin: 'passifs' },
  { id: 'abysses', famille: 'ligue', termes: ['ContainsAbyss', 'AbyssalDepths', 'AbyssCrack', 'AbyssalModifiers'], contenus: ['Abyss', 'AbyssOverrun', 'AbyssDepths', 'AbyssFissure'], zones: ['Abyss_Intro', 'Abyss_Hub', 'Abyss_Boss1', 'Abyss_Boss2', 'Abyss_Pinnacle'], sources: ['abysse', 'osAntique', 'osAltere', 'presageAbysse', 'regard', 'kulemak', 'profondeurs', 'grandTresor', 'essenceAbysse'], monnaies: ['AbyssPinnacleKey', 'AbyssalBenchTicketWaystone', 'AbyssAugment'] },
  { id: 'temple', famille: 'ligue', nom: { fr: "Temple d'Atziri", en: "Atziri's Temple" }, termes: ['ContainsIncursion'], contenus: ['Incursion'], zones: ['IncursionHub', 'IncursionTemple', 'IncursionHubEndgame'], sources: ['temple', 'these', 'chambreAtziri', 'reineRouge', 'templeGemme'], monnaies: ['IncursionAugment', 'CurrencyIncursionDoubleCorruptGem', 'CurrencyIncursionModifySoulCore', 'CurrencyIncursionCorruptTablet'] },
  { id: 'conquerants', famille: 'ligue', image: 'ConquerorsReforgeWeapon', termes: ['ConquerorsTroopRecruitment', 'ConquerorsSupplies', 'Forgemark', 'Bloodmark', 'UpgradingForgemark', 'ConquerorsRecruitmentOutpost'], nom: { fr: 'Conquerors of Wraeclast', en: 'Conquerors of Wraeclast' }, contenus: [], zones: ['Conquerors_Castle_Unclaimed', 'Conquerors_Castle_Ezomyte', 'Conquerors_Castle_Maraketh', 'Conquerors_Castle_Karui', 'Conquerors_Castle_Vampire', 'Conquerors_Castle_Vampire_Arena'], sources: ['sevira', 'essenceSanguar', 'idoleChasse'], monnaies: ['ConquerorsReforgeWeaponLow', 'ConquerorsReforgeArmourLow', 'ConquerorsReforgeJewelleryLow', 'ConquerorsReforgeJewel', 'EzomyteKey', 'MarakethKey', 'KaruiKey'] },

  { id: 'sekhemas', famille: 'epreuve', termes: ['SekhemaKeys', 'AscendancyPoints'], contenus: ['BossSanctumKey'], zones: ['G2_13'], sources: ['zarokh', 'sekhemas', 'relique2', 'relique3', 'reliquePerdue'], monnaies: ['SanctumKey'], nom: { fr: "L'Épreuve des Sekhemas", en: 'Trial of the Sekhemas' } },
  { id: 'chaos', famille: 'epreuve', termes: ['UltimatumRuin', 'AscendancyPoints'], contenus: ['BossUltimarumKey'], zones: ['G3_10'], sources: ['maitreEpreuves', 'noyau'], monnaies: ['UltimatumKeyNew', 'TrialmasterKey1', 'TrialmasterKey2', 'TrialmasterKey3'], nom: { fr: "L'Épreuve de Chaos", en: 'The Trial of Chaos' } },

  { id: 'essences', famille: 'rencontre', image: 'CurrencyGreaterEssenceLife', termes: ['Essence'], contenus: ['EssenceOverrun', 'EssenceTwinned', 'EssenceTransfer'], sources: ['essence', 'essenceVaal', 'essenceAbysse', 'essenceBreche', 'essenceSanguar'] },
  { id: 'coffres-forts', famille: 'rencontre', termes: ['Strongbox', 'BasicStrongbox', 'OrnateStrongbox', 'ResearchersStrongbox', 'CartographersStrongbox', 'SecuredStrongbox'], contenus: ['StrongboxMonsterousTreasure', 'StrongboxUnique', 'StrongboxOpenTwiceChance'], sources: ['coffreFort'], monnaies: ['StrongboxKey', 'OmenStrongboxOpenableAgain'] },
  { id: 'autels', famille: 'rencontre', termes: ['Shrine', 'ShrineMonster', 'CovetousShrine', 'EnlighteningShrine', 'GloomShrine', 'GreedShrine'], contenus: ['ShrinesReleaseSpirits', 'ShrineEffect', 'ShrinePackSize', 'ShrineElementalBonus', 'ShrineExiry', 'ShrineRogueExile'], sources: [], monnaies: ['OmenShrineAdditionalEffect'] },
  { id: 'exiles', famille: 'rencontre', termes: ['RogueExile'], contenus: ['RogueExileHuntingGrounds', 'RogueExileTwin', 'RogueExilePossesOnSpiritDeath', 'RogueExileUpgraded'], sources: [], monnaies: ['OmenRogueExileSummonsPartyMember'] },
  { id: 'esprits', famille: 'rencontre', termes: ['AzmeriSpirit', 'AzmeriSpiritVivid', 'AzmeriSpiritWild', 'AzmeriSpiritPrimal'], contenus: ['AzmeriSpiritGuide', 'AzmeriSpiritHighPower', 'AzmeriMovingMaps', 'AzmeriMovingMapsUpgraded', 'AzmeriSpiritSwarm', 'AzmeriSpiritBossPossessed'], sources: ['idole'], monnaies: ['OmenTormentedMonsterReleased'] },
  { id: 'cercles', famille: 'rencontre', termes: ['StoneSummoningCircle'], contenus: ['StoneCircleDoubleBoss', 'StoneCircleExtras', 'StoneCircleBossEmpoweredPerEnemySlain'], sources: ['fissurantCercle'] },

  { id: 'cartes', famille: 'atlas', nom: { fr: 'Cartes', en: 'Maps' }, termes: ['Waystone', 'Biome', 'LimitedRespawn', 'AtlasDifficulty'], contenus: ['Irradiated', 'MagicMonsters', 'ItemRarity', 'ItemRarityGreater', 'ExperienceGain', 'DuplicatedRares', 'GiantMonsters', 'CorruptionRandomArea', 'OneOfAll', 'ExceptionalItemChance', 'RareCurrencyOnly', 'Headhunter', 'AllDropsNotEquipment', 'AllDropsNotGold', 'LivesAndEffectiveness'], sources: ['lignageCartes'], monnaies: ['Waystone'] },
  { id: 'boss-de-carte', famille: 'atlas', termes: ['MapBoss', 'PowerfulMapBoss', 'DeadlyMapBoss', 'GreatBeast', 'HildasFavour'], contenus: ['PowerfulMapBoss', 'HildaHuntBoss', 'BossUniqueItem', 'MapBossesInArea'], sources: [], monnaies: ['MapBossAugment'] },
  { id: 'anomalies', famille: 'atlas', termes: ['HiddenMaps'], contenus: [], zones: ['MapVaalVault', 'MapDerelictMansion', 'MapUberBoss_JadeCitadel', 'MapCavernCity'], sources: ['refuge', 'manoir', 'jade', 'reservoir'] },
  { id: 'citadelles', famille: 'atlas', image: 'BurningMonolithKey1', termes: ['Citadel', 'IronCitadel', 'StoneCitadel', 'CopperCitadel', 'CitadelBossImproved'], contenus: [], zones: ['MapUberBoss_IronCitadel', 'MapUberBoss_StoneCitadel', 'MapUberBoss_CopperCitadel', 'MapUberBoss_Monolith'], sources: ['arbitreCendre'], monnaies: ['BurningMonolithKey1', 'BurningMonolithKey2', 'BurningMonolithKey3'] },
  { id: 'tours', famille: 'atlas', termes: ['PrecursorTower', 'Tablet', 'PrecursorTerraformer', 'CorruptedPrecursorBeacon'], contenus: ['TabletDoubleEffect'], zones: ['MapUberBoss_Divinity'], sources: ['arbitreDivinite'], monnaies: ['GenericAugment', 'CurrencyIncursionCorruptTablet', 'MothersoulEgg', 'MothersoulEmbryo', 'MothersoulCombined'] },
  { id: 'corruption', famille: 'atlas', image: 'CurrencyCorrupt', termes: ['ContainsCorruption', 'CorruptedNexus', 'CorruptedBoss', 'CorruptedMonster', 'ObeliskCorruption'], contenus: [], sources: ['fissurant'] },
  { id: 'cartes-uniques', famille: 'atlas', termes: ['ContainsUniqueMap', 'ContainsWanderingTrader', 'ContainsHideout'], contenus: ['UniqueMap', 'Merchant', 'ClaimableHideout'], sources: [] },
];

/** Objets sans mode d'emploi à la bourse, mais qui ouvrent ou modifient quelque chose : fin de l'identifiant -> terme du glossaire qui les décrit. */
export const OBJETS_EN_PLUS = {
  cartes: ['TowerAugment/GenericAugment', 'TowerAugment/MapBossAugment', 'TowerAugment/BreachAugment', 'TowerAugment/ExpeditionAugment', 'TowerAugment/DeliriumAugment', 'TowerAugment/RitualAugment', 'TowerAugment/AbyssAugment', 'TowerAugment/IncursionAugment'],
  epreuves: ['Sanctum/SanctumKey', 'Ultimatum/UltimatumKeyNew'],
};
