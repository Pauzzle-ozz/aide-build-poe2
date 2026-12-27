// Les questions de la « Recherche intelligente » du wiki, branche par branche. Le moteur qui les pose : wiki-questions.mjs.
//
// Une question : { q, aide?, options, puis? : la question d'après, reste? : nom de la réponse « Autre chose » (false : pas de reste) }
//   options : une liste, ou (articles, ctx) => liste quand elles se lisent dans les articles qui restent.
// Une réponse : { id, nom, aide?, garde? : (article, ctx) => reste-t-il ?, vers? : sa question à elle (sinon `puis`), rubrique? : celle
//   qu'elle choisit, classe?, portrait? ou vignette? : de quoi l'illustrer, montrer? : (article, ctx) => l'article tel qu'on le montre alors }
// On peut poser une question trop fine : celles qui ne trieraient rien se sautent d'elles-mêmes.
import { mainAttrs, CLASS_WEAPONS } from './mon-personnage.mjs';
import { ACTES, FILTRES, GROUPES_CLASSES, itemLevel, niveauPourGraver, ORIGINES_AFFIXES } from './wiki-filtres.mjs';
import { FAMILLES_MECANIQUES, GENRES_ZONES } from './monde.mjs';
import { lignesFr, questionsEffets, retenir } from './wiki-effets.mjs';

export const DEPART = 'depart';

const court = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const texte = (it, ctx) => lignesFr(it, ctx.lang).join('\n');
/** Le texte français de l'article dit cela. */
const ecrit = (re, sauf) => retenir((it, ctx) => re.test(texte(it, ctx)) && !sauf?.test(texte(it, ctx)));
const nomFr = (it, ctx) => (ctx.lang === 'en' ? it.nameEn : it.name) || it.name;
const genre = (...genres) => (it) => genres.includes(it.genre);
const etiquette = (...ids) => (it) => ids.some((id) => it.tagIds?.includes(id));
const filtre = (rubrique, id) => FILTRES[rubrique].find((f) => f.id === id);

// ---------------------------------------------------------------- Questions qui servent à plusieurs branches

const ARMES = [...GROUPES_CLASSES[0][3], ...GROUPES_CLASSES[1][3]];
const SECONDE = GROUPES_CLASSES[2][3];
const PIECES = GROUPES_CLASSES[3][3];
/** [id, nom, types d'objets du jeu, celui qui l'illustre, question d'après] */
const LIEUX = [
  ['arme', 'Une arme', ARMES, 'Two Hand Sword', 'arme'],
  ['seconde', 'Un bouclier, un focus ou un carquois', SECONDE, 'TowerShield', 'seconde'],
  ['casque', 'Un casque', ['Helmet'], 'Helmet', 'defense'],
  ['torse', 'Une armure de torse', ['Body Armour'], 'Body Armour', 'defense'],
  ['gants', 'Des gants', ['Gloves'], 'Gloves', 'defense'],
  ['bottes', 'Des bottes', ['Boots'], 'Boots', 'defense'],
  ['amulette', 'Une amulette', ['Amulet'], 'Amulet'],
  ['bague', 'Une bague', ['Ring'], 'Ring'],
  ['ceinture', 'Une ceinture', ['Belt'], 'Belt'],
  ['joyau', 'Un joyau', ['Jewel'], 'Jewel', 'joyau'],
  ['flacon', 'Un Flacon ou un Charme', ['LifeFlask', 'ManaFlask', 'UtilityFlask'], 'LifeFlask', 'flacon'],
];

/** Une réponse par type d'objet. classesDe(article, ctx) : les siens ; montrer(article, types, ctx) : ce qu'il donne dessus. */
const parType = (classes, classesDe, montrer) => (articles, ctx) => classes.map((c) => ({
  id: court(c), nom: ctx.classes?.get(c) || c, classe: c,
  garde: (it) => classesDe(it, ctx).includes(c),
  ...(montrer && { montrer: (it, x) => montrer(it, c, x) }),
}));

const DEFENSES = [
  ['armure', 'Armure', 'a', 'demande de la Force'],
  ['evasion', 'Évasion', 'e', 'demande de la Dextérité'],
  ['bouclier', "Bouclier d'énergie", 'b', "demande de l'Intelligence"],
  ['armure-evasion', 'Armure et Évasion', 'ae', 'Force et Dextérité'],
  ['armure-bouclier', "Armure et Bouclier d'énergie", 'ab', 'Force et Intelligence'],
  ['evasion-bouclier', "Évasion et Bouclier d'énergie", 'eb', 'Dextérité et Intelligence'],
  ['trois', 'Les trois à la fois', 'aeb'],
  ['aucune', "Aucune des trois", ''],
];
const defenseDe = (it, ctx) => {
  const l = ((ctx.lang === 'en' ? it.propertiesEn : it.properties) || []).join('\n');
  return [[/^armure/im, 'a'], [/^(score d')?évasion/im, 'e'], [/^bouclier d'énergie/im, 'b']].filter(([re]) => re.test(l)).map(([, d]) => d).join('');
};

/**
 * « Où cela se porte-t-il ? », puis le type exact d'arme, de bouclier, de flacon…
 * @param sur { puis, classesDe, montrer?, q, defense? : poser la question de la défense, joyau? : question propre aux joyaux }
 */
function questionsLieux(p, { q, puis, classesDe, montrer, defense, joyau, reste }) {
  const suites = { arme: `${p}-arme`, seconde: `${p}-seconde`, flacon: `${p}-flacon`, ...(defense && { defense: `${p}-defense` }), ...(joyau && { joyau }) };
  return {
    [`${p}-lieu`]: {
      q, puis, reste,
      options: LIEUX.map(([id, nom, classes, classe, suite]) => ({
        id, nom, classe, vers: suites[suite] || puis,
        garde: (it, ctx) => classesDe(it, ctx).some((c) => classes.includes(c)),
        // un seul type d'objet : on sait déjà quoi montrer
        ...(montrer && classes.length === 1 && { montrer: (it, ctx) => montrer(it, classes[0], ctx) }),
      })),
    },
    [`${p}-arme`]: { q: 'Quelle arme ?', puis, options: parType(ARMES, classesDe, montrer) },
    [`${p}-seconde`]: { q: 'Lequel ?', aide: "Un pavois, un écu, une targe et une bocle sont des boucliers.", puis, options: parType(SECONDE, classesDe, montrer) },
    [`${p}-flacon`]: { q: 'Lequel ?', puis, options: parType(['LifeFlask', 'ManaFlask', 'UtilityFlask'], classesDe, montrer) },
    ...(defense && {
      [`${p}-defense`]: { q: 'Quelle défense donne cet objet ?', aide: "Elle dépend des attributs qu'il demande.", puis, reste: false, options: DEFENSES.map(([id, nom, d, aide]) => ({ id, nom, aide, garde: (it, ctx) => defenseDe(it, ctx) === d })) },
    }),
  };
}

const NOMS_ACTES = (a) => (a.a === Infinity ? 'Aux Cartes' : `À l'${a.nom}`);
/** Ce qu'on peut déjà porter ou graver à ce moment du jeu. niveauDe rend null quand le jeu n'en donne pas. */
const dejaPossible = (niveauDe, puis) => ({
  q: 'Où en est votre personnage ?', aide: 'On ne garde que ce qui lui est déjà possible.', puis, reste: false,
  options: ACTES.map((a) => ({ id: a.id, nom: NOMS_ACTES(a), aide: a.a === Infinity ? `niveau ${a.de} et plus` : `niveau ${a.a} au plus`, garde: (it) => { const n = niveauDe(it); return n == null || n <= a.a; } })),
});
/** Ce qui demande juste ce niveau. */
const niveauDemande = (q, niveauDe, puis) => ({
  q, puis, reste: false,
  options: ACTES.map((a) => ({ id: a.id, nom: a.a === Infinity ? `${a.de} et plus` : `${a.de} à ${a.a}`, aide: a.a === Infinity ? 'dans les Cartes' : `pendant l'${a.nom}`, garde: (it) => { const n = niveauDe(it); return n >= a.de && n <= a.a; } })),
});

/** En dernier, quand il reste une longue liste de noms. */
const LETTRE = {
  q: 'Par quelle lettre commence son nom ?', aide: 'Si vous vous en souvenez.', reste: false,
  options: (articles, ctx) => (articles.length < 30 ? [] : [...new Set(articles.map((it) => initiale(it, ctx)))].sort().map((l) => ({ id: l.toLowerCase(), nom: l, lettre: true, garde: (it, x) => initiale(it, x) === l }))),
};
const initiale = (it, ctx) => (it.name || nomFr(it, ctx)).normalize('NFD').replace(/^[^\p{L}]+/u, '').replace(/^œ/i, 'o')[0]?.toUpperCase() || '#';

// ---------------------------------------------------------------- Uniques

const HASARD = ['hasard', 'uniqueHasard'];
const BOSS = ['sevira', 'xesht', 'arbitreDivinite', 'corbeau', 'kosis', 'maitreEpreuves', 'bodach', 'arbitreCendre', 'olroth', 'uthred', 'medved', 'styrn', 'aberration', 'minerai', 'roiBrumes', 'zarokh', 'relique2', 'relique3', 'kulemak', 'vruun', 'esh', 'tul', 'refuge', 'manoir', 'jade', 'reservoir', 'reineRouge'];
const voies = (it, ctx) => ctx.obtention?.uniques?.[it.id]?.voies || [];

// ---------------------------------------------------------------- Artisanat

const PRESAGE = genre('presage');
const parleUnique = ecrit(/\bunique\b|orbe de chance/i);
const VERSIONS = [['mineure', 'Mineure', /\bmineure?\b|\bdiluée?\b/i], ['majeure', 'Majeure', /\bmajeure?\b|\bconcentrée?\b/i], ['parfaite', 'Parfaite', /\bparfaite?\b|\bpuissante?\b/i]];
const garantitSur = (it) => (it.garantit || []).flatMap((g) => g.classes || []);
const FAIT_AVEC = [
  ['chaos', 'Un Orbe du chaos', /orbe du chaos/i], ['exalte', 'Un Orbe exalté', /orbe exalté/i], ['annulation', "Un Orbe d'annulation", /orbe d'annulation/i],
  ['divin', 'Un Orbe divin', /orbe divin/i], ['chance', 'Un Orbe de chance', /orbe de chance/i], ['essence', 'Un Alliage ou une Essence', /alliage|essence/i],
  ['profanation', 'Une Profanation', /profan/i, 'les os des Abysses'],
];
/** Un os, un Présage, une Forgemarque… : l'objet visé est écrit dans son texte. */
const VISE = [
  ['arme', 'Une arme ou un carquois', /\barme\b|baguette|carquois/i, 'Two Hand Sword'], ['armure', "Une pièce d'armure", /pièce d'armure/i, 'Body Armour'],
  ['bijou', 'Une amulette, une bague ou une ceinture', /amulette|\bbague\b|ceinture|accessoire/i, 'Amulet'], ['joyau', 'Un joyau', /joyau/i, 'Jewel'],
  ['flacon', 'Un Flacon', /flacon/i, 'LifeFlask'], ['carte', 'Une Pierre de téléportation ou une Tablette', /pierre de téléportation|tablette/i, null, 'zones'],
];
const vise = (puis) => ({ q: 'Sur quel objet ?', puis, options: VISE.map(([id, nom, re, classe, vignette]) => ({ id, nom, classe, vignette, garde: ecrit(re) })) });

const groupe = (...groupes) => (it) => groupes.includes(it.monnaie?.groupe);

// ---------------------------------------------------------------- Gemmes

const OBJET = (g) => (it) => it.obtention === g;
const TYPES_DEGATS = [['physique', 'Physiques', 'physical'], ['feu', 'De Feu', 'fire'], ['froid', 'De Froid', 'cold'], ['foudre', 'De Foudre', 'lightning'], ['chaos', 'De Chaos', 'chaos']];
/** [id, nom, étiquette en français, aide] : les étiquettes sont écrites sur la gemme elle-même. */
const parEtiquette = (l) => l.map(([id, nom, tags, aide]) => ({ id, nom, aide, garde: (it, ctx) => [tags].flat().some((t) => ((ctx.lang === 'en' ? it.tagsEn : it.tags) || []).includes(t)) }));
const SORTES_APTITUDES = parEtiquette([
  ['attaque', 'Une Attaque', 'Attaque', "elle se sert de l'arme"],
  ['sort', 'Un Sort', 'Sort', "elle ne dépend pas de l'arme"],
  ['creature', 'Une Créature ou un Compagnon', ['Créature', 'Compagnon'], 'ils se battent pour vous'],
  ['totem', 'Un Totem', 'Totem'],
  ['cri', 'Un Cri de guerre', 'Cri de guerre'],
  ['malediction', 'Une Malédiction ou une Marque', ['Malédiction', 'Marque'], 'elles affaiblissent les ennemis'],
  ['metamorphose', 'Une Métamorphose', 'Métamorphose', 'en ours, en loup-garou ou en wyverne'],
  ['piege', 'Un Piège, un Péril ou une Grenade', ['Piège', 'Péril', 'Grenade']],
  ['aura', 'Une Aura ou un Étendard', ['Aura', 'Étendard']],
  ['ordre', 'Un Ordre aux Créatures', 'Ordre'],
]);
const FACONS = parEtiquette([
  ['frappe', 'Frapper au corps à corps', ['Frappe', 'Mêlée']],
  ['fracas', 'Frapper le sol', 'Fracas'],
  ['projectile', 'Tirer un Projectile', 'Projectile'],
  ['zone', "Toucher toute une zone", "Zone d'effet"],
  ['nova', 'Exploser autour du personnage', 'Nova'],
  ['ricochet', "Sauter d'un ennemi à l'autre", 'Ricochet'],
  ['tempete', 'Lâcher une Tempête', 'Tempête'],
  ['trajet', 'Se déplacer', 'Trajet'],
  ['canalisation', 'Durer tant que la touche est enfoncée', 'Canalisation'],
  ['duree', 'Agir un certain temps', 'Durée'],
  ['prolongee', 'Se préparer, puis se relâcher', 'Prolongée'],
  ['effet', 'Donner un effet bénéfique', 'Effet bénéfique'],
  ['declenchement', 'Se déclencher toute seule', 'Déclenchement'],
]);
const degatsGemme = (puis) => ({ q: 'Quels dégâts ?', puis, reste: 'Pas de type précis', options: parEtiquette(TYPES_DEGATS.map(([id, nom]) => [id, nom, id === 'physique' ? 'Physique' : nom.replace('De ', '')])) });
const attributGemme = (puis) => ({
  q: 'De quel attribut dépend-elle ?', aide: "C'est aussi sa couleur.", puis, reste: "D'aucun des trois",
  options: [['str', 'Force', 'rouge'], ['dex', 'Dextérité', 'verte'], ['int', 'Intelligence', 'bleue']].map(([id, nom, aide]) => ({ id, nom, aide, garde: (it) => it.color === id })),
});
const armesGemme = (articles, ctx) => [
  { id: 'sans', nom: 'Aucune arme particulière', garde: (it) => !it.weaponClasses?.length },
  ...parType([...ARMES, ...SECONDE], (it) => it.weaponClasses || [])(articles, ctx),
  { id: 'mains-nues', nom: 'Mains nues', garde: (it) => !!it.weaponClasses?.includes('Unarmed') },
];

// ---------------------------------------------------------------- Classes

const classeDe = (it, ctx) => ctx.graph.classById[it.genre === 'classe' ? it.id : it.classe];
const parClasse = (idDe, vers) => (articles, ctx) => ctx.graph.classes.map((c) => ({ id: court(c.id), nom: c.name, portrait: c.background?.image, vers, garde: (it) => idDe(it, ctx) === c.id }));

// ---------------------------------------------------------------- Glossaire

/** Ce dont parle un mot : son nom le dit souvent ; sinon le début de sa définition ; sinon toute sa définition. */
const parle = (re) => retenir((it, ctx) => {
  const definition = texte(it, ctx);
  const lu = [nomFr(it, ctx), definition.split(/[.!]\s/)[0], definition].find((t) => SUJETS.some(([, , , r]) => r.test(t)));
  return !!lu && re.test(lu);
});
const SUJETS = [
  ['degats', 'Les dégâts', 'types de dégâts, Touches critiques, Pénétration…', /dégât|critique|pénétration|empalement|touche/i],
  ['alterations', 'Ce qui arrive aux ennemis', 'Embrasement, Gel, Poison, Étourdissement…', /altération|embras|gel\b|frigorif|électrocu|foudroi|poison|saign|étourdi|immobilis|ralenti|malédiction|marque\b|effets? néfastes?/i],
  ['defenses', 'Les défenses et la Vie', "Armure, Évasion, Bouclier d'énergie, Résistances…", /\bvie\b|armure|évasion|bouclier|résistance|bloqu|blocage|parade|déviation|régén|récup|recouvr|drain|sauvegarde runique/i],
  ['aptitudes', 'Les aptitudes et les gemmes', 'Attaques, Sorts, Auras, Soutiens, Mana, Esprit…', /aptitude|attaque|\bsorts?\b|gemme|aura|canalis|projectile|frappe|cri de guerre|totem|mana\b|\bd'esprit\b|\brage\b|charges?\b/i],
  ['allies', 'Les Créatures, les Compagnons et les alliés', null, /créature|compagnon|allié|mort-vivant|cadavre/i],
  ['objets', 'Les objets', "sortes d'armes, Qualité, Rareté, Runes…", /objet|équip|châsse|qualité|flacon|charme|joyau|augmentation|talisman|bâton|épée|arc\b|\barmes?\b/i],
  ['artisanat', "La fabrication et les monnaies", 'Orbes, Essences, Présages, Modificateurs…', /orbe|essence|présage|modificateur|catalyseur|corromp|corruption|artisanat|liquide|forgemarque|profan/i],
  ['monde', "Les zones, les Cartes et l'Atlas", null, /\bcartes?\b|atlas|zone\b(?! d'effet)|\bsol\b|téléportation|tablette|biome|citadelle/i],
  ['mecaniques', 'Une mécanique de ligue', 'Brèche, Délire, Expédition, Rituel, Abysse…', /brèche|délire|expédition|rituel|abys|sylve|azmérien|épreuve|honneur|sekhema|temple|vérisium|runique|autel|coffre-fort|sanguar/i],
  ['monstres', 'Les monstres et les Boss', null, /monstre|\bboss\b|exilé/i],
  ['talents', "L'arbre passif et les ascendances", null, /\btalents?\b|ascendance|passif/i],
  ['attributs', 'Les attributs et les calculs', 'Force, Augmentation, Conversion…', /\bforce\b|dextérité|intelligence|attribut|augmentation|conversion|statistique|\bstats?\b|limite|chances/i],
];

// ---------------------------------------------------------------- L'arbre

const DEPARTS = {
  unique: { nom: 'Un objet Unique', aide: 'il a son propre nom et ses propres effets', rubrique: 'uniques', vers: 'unique-lieu' },
  affixe: { nom: 'Un affixe', aide: "un bonus qu'on trouve sur les objets Magiques et Rares", rubrique: 'affixes', vers: 'affixe-lieu' },
  artisanat: { nom: "Un objet d'artisanat", aide: 'orbe, Essence, Présage… : ce qui fabrique ou change un objet', rubrique: 'artisanat', garde: (it) => it.genre !== 'monnaie', vers: 'artisanat-but' },
  passif: { nom: 'Un passif', aide: "un Talent de l'arbre, ou d'une ascendance", rubrique: 'passifs', vers: 'passif-sorte' },
  gemme: { nom: 'Une gemme', aide: "une aptitude, un effet permanent ou un soutien", rubrique: 'gemmes', vers: 'gemme-sorte' },
  recette: { nom: 'Une recette', aide: "quoi réunir pour obtenir un résultat précis", vignette: 'delire', vers: 'recette' },
  base: { nom: 'Une base', aide: "l'objet de départ, sans ses bonus : une arme, une armure, une bague…", rubrique: 'bases', vers: 'base-lieu' },
  rune: { nom: 'Une Rune ou une autre Augmentation', aide: 'à enchâsser dans un objet', rubrique: 'augmentations', vers: 'rune-lieu' },
  monnaie: { nom: 'Une clé, un Fragment ou une autre monnaie', aide: 'ce qui ouvre un endroit, ou se dépense', rubrique: 'artisanat', vignette: 'cle', garde: genre('monnaie'), vers: 'monnaie-but' },
  classe: { nom: 'Une classe ou une ascendance', aide: 'qui jouer, et ce que chacune apporte', rubrique: 'ascendances', vers: 'classe-sorte' },
  zone: { nom: 'Une zone ou une Carte', aide: 'où aller, quel Boss, quelle récompense', rubrique: 'zones', vers: 'zone-moment' },
  mecanique: { nom: 'Une mécanique du jeu', aide: 'Brèche, Délire, Rituel, Épreuves…', rubrique: 'mecaniques', vers: 'mecanique-sorte' },
  mot: { nom: 'Un mot que je ne comprends pas', aide: 'la définition officielle du jeu', rubrique: 'glossaire', vers: 'mot-sujet' },
};
const depart = (id, plus) => ({ id, ...DEPARTS[id], ...plus });

const classesObjet = (it) => [it.itemClass];
const classesRune = (it, ctx) => it.effets.flatMap((e) => ctx.categories?.get(e.categorie)?.classes || []);

export const QUESTIONS = {
  [DEPART]: {
    q: 'Que cherchez-vous ?',
    options: [...Object.keys(DEPARTS).map((id) => depart(id)), { id: 'flou', nom: 'Je ne sais pas trop', aide: "d'autres questions pour trouver", vignette: 'questions', vers: 'flou' }],
  },

  // ---- « Je ne sais pas trop » : retrouver de quoi il s'agit
  flou: {
    q: 'De quoi s\'agit-il ?',
    options: [
      { id: 'trouve', nom: "Un objet que j'ai trouvé", aide: 'je ne sais pas à quoi il sert', vignette: 'artisanat', vers: 'flou-trouve' },
      { id: 'changer', nom: 'Une façon de changer un de mes objets', aide: "l'améliorer, lui ajouter un bonus…", vignette: 'affixes', vers: 'flou-changer' },
      { id: 'porter', nom: 'Un objet à porter', aide: 'arme, armure, bijou…', vignette: 'bases', vers: 'flou-porter' },
      { id: 'perso', nom: 'Quelque chose que mon personnage sait faire', aide: 'une aptitude, un bonus', vignette: 'gemmes', vers: 'flou-perso' },
      { id: 'endroit', nom: 'Un endroit, un Boss ou une activité', vignette: 'zones', vers: 'flou-endroit' },
      depart('mot', { nom: 'Un mot lu dans le jeu' }),
    ],
  },
  'flou-trouve': {
    q: 'Que dit cet objet ?',
    options: [
      depart('artisanat', { nom: 'Il change un autre objet', aide: '« Améliore un objet… », « Retire un modificateur… »' }),
      depart('rune', { nom: "Il s'enchâsse dans un objet", aide: "Rune, Noyau d'âme, Idole…" }),
      { ...depart('gemme'), nom: "C'est une gemme" },
      depart('unique', { nom: 'Il a son propre nom, et une citation', aide: "c'est un objet Unique" }),
      depart('base', { nom: "C'est une arme, une armure ou un bijou" }),
      { ...depart('monnaie'), nom: 'Rien de tout cela', aide: 'une clé, un éclat, un Fragment, un Journal de bord…' },
    ],
  },
  'flou-changer': {
    q: 'Que voulez-vous en faire ?',
    options: [
      depart('artisanat', { nom: 'Changer ses bonus', aide: 'en ajouter, en retirer, en remplacer un' }),
      depart('rune', { nom: 'Enchâsser quelque chose dedans', aide: "Runes, Noyaux d'âme, Idoles" }),
      { id: 'unique', nom: 'Améliorer un objet Unique', aide: "à l'Enclume de Vérisium, ou en échange secret", vignette: 'ameliorations', vers: 'recette-unique' },
      { id: 'instiller', nom: 'Mettre un Talent sur une amulette', aide: 'avec trois Émotions liquides', rubrique: 'delire', garde: genre('talent'), vers: 'talent-effet' },
      depart('affixe', { nom: 'Savoir quels bonus il peut avoir' }),
    ],
  },
  'flou-porter': {
    q: 'Un objet comment ?',
    options: [
      depart('unique', { nom: 'Un objet Unique', aide: 'son nom et ses effets sont toujours les mêmes' }),
      depart('base', { nom: 'Un objet ordinaire', aide: 'pour voir ses chiffres de départ et le niveau demandé' }),
      depart('affixe', { nom: 'Un objet Magique ou Rare', aide: 'pour voir les bonus possibles' }),
    ],
  },
  'flou-perso': {
    q: "D'où cela vient-il ?",
    options: [
      depart('gemme', { nom: "D'une gemme", aide: 'ce qui se met dans la barre des aptitudes, et ses soutiens' }),
      depart('passif', { nom: "D'un point de Talent", aide: "l'arbre passif et les ascendances" }),
      depart('classe', { nom: 'De sa classe ou de son ascendance' }),
      depart('unique', { nom: "D'un objet Unique" }),
    ],
  },
  'flou-endroit': {
    q: 'Que voulez-vous retrouver ?',
    options: [
      depart('zone', { nom: 'Une zone ou une Carte' }),
      { id: 'boss', nom: 'Un Boss', aide: "la zone où il se trouve", rubrique: 'zones', garde: (it) => !!it.zone?.boss?.length, vers: 'zone-moment' },
      { id: 'gain', nom: 'Une récompense permanente', aide: "à ne pas rater pendant la campagne", rubrique: 'zones', garde: (it) => !!it.gain, vers: 'zone-acte' },
      depart('mecanique', { nom: 'Une activité', aide: 'Brèche, Délire, Rituel, Épreuves…' }),
      depart('monnaie', { nom: "Ce qu'il faut pour y entrer", aide: 'clé, Fragment, Pierre de téléportation…' }),
    ],
  },

  // ---- Uniques
  ...questionsLieux('unique', { q: 'Un Unique à porter où ?', puis: 'unique-effet', classesDe: classesObjet, defense: true, reste: 'Autre chose' }),
  ...questionsEffets('unique', 'Que donne-t-il ?', 'unique-source', 'Que donne-t-il en plus ?'),
  'unique-source': {
    q: "D'où vient-il ?", puis: 'unique-niveau', reste: "D'une activité ou d'un échange",
    options: [
      { id: 'hasard', nom: 'Il tombe au hasard', aide: "un Orbe de chance peut aussi le donner", garde: (it, ctx) => voies(it, ctx).some((v) => HASARD.includes(v)) },
      { id: 'boss', nom: "D'un Boss précis", garde: (it, ctx) => voies(it, ctx).some((v) => BOSS.includes(v)) },
      { id: 'perdu', nom: "Il ne s'obtient plus", garde: (it, ctx) => voies(it, ctx).includes('perdu') },
    ],
  },
  'unique-niveau': dejaPossible(itemLevel, 'lettre'),

  // ---- Bases
  ...questionsLieux('base', { q: 'Une base de quoi ?', puis: 'base-niveau', classesDe: classesObjet, defense: true, reste: 'Une prothèse, une pièce' }),
  'base-niveau': niveauDemande('Quel niveau demande-t-elle ?', itemLevel, 'base-forge'),
  'base-forge': {
    q: 'Ordinaire ou runeforgée ?', aide: "Une base runeforgée sort de l'Enclume de Vérisium : elle est plus puissante.", puis: 'base-effet', reste: false,
    options: [
      { id: 'ordinaire', nom: 'Ordinaire', aide: 'elle tombe au hasard', garde: (it, ctx) => !ctx.bases?.get(it.id)?.runeforgee },
      { id: 'runeforgee', nom: 'Runeforgée', garde: (it, ctx) => !!ctx.bases?.get(it.id)?.runeforgee },
    ],
  },
  ...questionsEffets('base', 'Quel effet a-t-elle déjà ?', 'lettre'),

  // ---- Affixes
  ...questionsLieux('affixe', {
    q: 'Sur quel objet ?', puis: 'affixe-effet', joyau: 'affixe-joyau', reste: 'Sur la Pièce de Prospéro',
    classesDe: (it) => it.classes, montrer: (it, classe, ctx) => ctx.affixeSur?.(it, [classe]) || it,
  }),
  'affixe-joyau': {
    q: 'Quel joyau ?', puis: 'affixe-effet', reste: 'Les deux',
    options: [
      { id: 'basique', nom: 'Un joyau ordinaire', garde: (it) => /^joyau-/.test(it.id) },
      { id: 'temps', nom: 'Un joyau perdu dans le temps', aide: 'il agit sur les Talents autour de lui', garde: (it) => /^rayon-/.test(it.id) },
    ],
  },
  ...questionsEffets('affixe', 'Quel bonus donne-t-il ?', 'affixe-origine'),
  'affixe-origine': {
    q: "Comment arrive-t-il sur l'objet ?", puis: 'affixe-genre', reste: false,
    options: [
      ['naturel', "l'objet tombe avec, ou un orbe l'ajoute"], ['artisanat', 'une Essence parfaite, un Alliage, une Émotion liquide…'], ['corruption', "un Orbe vaal l'ajoute"],
      ['profane', "un os l'ajoute, le Puits des Âmes le révèle"], ['sang', "révélée quand l'objet est Reforgé"],
    ].map(([id, aide]) => ({ id, nom: ORIGINES_AFFIXES[id], aide, garde: (it) => it.origine === id })),
  },
  'affixe-genre': {
    q: 'Préfixe ou Suffixe ?', aide: 'Un objet Rare a au plus trois Préfixes et trois Suffixes.', puis: 'affixe-objet', reste: false,
    options: [['prefixe', 'Préfixe'], ['suffixe', 'Suffixe'], ['corruption', "Ni l'un ni l'autre"]].map(([id, nom]) => ({ id, nom, garde: (it) => it.genre === id })),
  },
  // le lieu n'a pas été dit, ou l'affixe reste vague : une dernière chance de trier
  'affixe-objet': { q: 'Sur quel type d\'objet précis ?', puis: 'lettre', reste: false, options: parType([...ARMES, ...SECONDE, ...PIECES, 'Amulet', 'Ring', 'Belt'], (it) => it.classes, (it, c, ctx) => ctx.affixeSur?.(it, [c]) || it) },

  // ---- Objets d'artisanat
  'artisanat-but': {
    q: 'Que doit-il faire ?', puis: 'artisanat-objet', reste: 'Autre chose',
    options: [
      { id: 'magique', nom: 'Rendre un objet Magique', aide: 'un ou deux modificateurs', garde: ecrit(/en un objet Magique/i) },
      { id: 'rare', nom: 'Rendre un objet Rare', aide: "jusqu'à six modificateurs", vers: 'artisanat-famille', garde: ecrit(/en un objet Rare/i) },
      { id: 'ajouter', nom: 'Ajouter un modificateur', vers: 'artisanat-famille', garde: (it, ctx) => ecrit(/nouveau modificateur au hasard|y ajoutant|^profane|ajoutera (deux|uniquement|un)|remplacera tous/im)(it, ctx) },
      { id: 'choisir', nom: 'Ajouter un modificateur précis', aide: "on sait d'avance ce qu'il donnera", vers: 'artisanat-famille', garde: (it) => !!it.garantit?.length },
      { id: 'remplacer', nom: 'Remplacer un modificateur', aide: "un s'en va, un autre arrive", vers: 'artisanat-famille', garde: ecrit(/retire un modificateur|orbe du chaos|transforme un modificateur/i) },
      { id: 'retirer', nom: 'Retirer un modificateur', garde: ecrit(/supprime au hasard|orbe d'annulation/i) },
      { id: 'valeurs', nom: "Changer les chiffres d'un modificateur", aide: 'sans changer le modificateur', garde: ecrit(/valeurs numériques|orbe divin/i) },
      { id: 'controler', nom: 'Contrôler le résultat', aide: 'choisir, prévoir ou protéger avant de se lancer', vers: 'artisanat-presage', garde: (it, ctx) => PRESAGE(it) || ecrit(/prévoir|verrouillant/i)(it, ctx) },
      { id: 'qualite', nom: 'Améliorer la Qualité', vers: 'artisanat-qualite', garde: ecrit(/qualité/i) },
      { id: 'chasse', nom: 'Ajouter une Châsse', aide: 'pour une Rune, ou pour un soutien', garde: ecrit(/ajoute une châsse|nombre de châsses/i) },
      { id: 'resistance', nom: 'Changer une Résistance en une autre', garde: genre('flux') },
      { id: 'corrompre', nom: 'Corrompre un objet', aide: 'un résultat imprévisible, souvent définitif', garde: (it, ctx) => it.genre === 'vaal' || ecrit(/le corrompt|corrompre/i)(it, ctx) },
      { id: 'unique', nom: 'Obtenir un objet Unique', garde: (it, ctx) => genre('orbe', 'presage', 'vaal')(it) && parleUnique(it, ctx) },
      { id: 'gemme', nom: "Améliorer une gemme", garde: genre('gemme') },
      { id: 'copier', nom: 'Copier un objet', garde: ecrit(/copie reflétée/i) },
      { id: 'recuperer', nom: "Récupérer les Runes d'un objet", garde: ecrit(/restitue/i) },
    ],
  },
  'artisanat-famille': {
    q: "Quelle sorte d'objet ?", aide: 'Répondez « Je ne sais pas » pour les voir toutes.', puis: 'artisanat-objet', reste: false,
    options: [
      ['orbe', 'Un orbe', 'le résultat est au hasard'], ['essence', 'Une Essence', "elle rend l'objet Rare, avec un modificateur connu"],
      ['essenceParfaite', 'Une Essence parfaite', 'elle remplace un modificateur'], ['essenceCorrompue', 'Une Essence corrompue', 'elle en remplace un aussi, par un effet plus rare'],
      ['alliage', 'Un Alliage', "il vient de l'Expédition"], ['emotion', 'Une Émotion liquide', 'pour les joyaux', 'artisanat-emotion'], ['os', 'Un os des Abysses', "le modificateur se choisit au Puits des Âmes"],
      ['presage', 'Un Présage', 'il change le prochain orbe utilisé', 'artisanat-presage'], ['flux', 'Un Flux', 'il change une Résistance en une autre'], ['vaal', 'Un orbe de sacrifice', 'pour les objets Corrompus'],
    ].map(([id, nom, aide, vers]) => ({ id: court(id), nom, aide, vers, garde: genre(id) })),
  },
  'artisanat-presage': { q: 'Que voulez-vous contrôler ?', puis: 'lettre', reste: 'Autre chose', options: FAIT_AVEC.map(([id, nom, re, aide]) => ({ id, nom, aide, garde: ecrit(re) })) },
  'artisanat-emotion': {
    q: 'Quel joyau ?', puis: 'artisanat-effet', reste: false,
    options: [
      { id: 'basique', nom: 'Un joyau ordinaire', garde: (it, ctx) => !/TimeLost/.test(it.id) && !/antique/i.test(nomFr(it, ctx)) },
      { id: 'temps', nom: 'Un joyau perdu dans le temps', garde: (it, ctx) => /TimeLost/.test(it.id) || /antique/i.test(nomFr(it, ctx)) },
    ],
  },
  'artisanat-qualite': {
    q: 'La Qualité de quoi ?', puis: 'artisanat-catalyseur', reste: 'Autre chose',
    options: [
      { id: 'arme', nom: "D'une arme", classe: 'Two Hand Sword', garde: ecrit(/\barme\b|baguette/i) },
      { id: 'armure', nom: "D'une pièce d'armure", classe: 'Body Armour', garde: ecrit(/pièce d'armure/i) },
      { id: 'bijou', nom: "D'une bague ou d'une amulette", classe: 'Ring', aide: 'avec un Catalyseur', garde: ecrit(/\bbague\b|amulette/i) },
      { id: 'joyau', nom: "D'un joyau", classe: 'Jewel', aide: 'avec un Catalyseur raffiné', garde: ecrit(/joyau/i) },
      { id: 'flacon', nom: "D'un Flacon", classe: 'LifeFlask', garde: ecrit(/flacon/i) },
      { id: 'gemme', nom: "D'une gemme", vignette: 'gemmes', garde: ecrit(/gemme/i) },
    ],
  },
  'artisanat-catalyseur': {
    q: 'Quels modificateurs faut-il renforcer ?', puis: 'lettre', reste: 'Aucun en particulier',
    // le Catalyseur dit lui-même quels modificateurs il renforce
    options: (articles, ctx) => {
      const ce = (it) => /améliore les modificateurs (?:de la |de l'|de |d'|des |du )?(.+?) sur un/i.exec(texte(it, ctx))?.[1].replace(/(, | et )(de la |de l'|de |d')/g, '$1');
      return [...new Set(articles.map(ce).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')).map((m) => ({ id: court(m), nom: m[0].toUpperCase() + m.slice(1), garde: (it) => ce(it) === m }));
    },
  },
  'artisanat-objet': {
    q: 'Sur quel objet ?', puis: 'artisanat-effet', reste: "N'importe lequel",
    options: [
      ...LIEUX.filter(([id]) => id !== 'flacon').map(([id, nom, classes, classe]) => ({ id, nom, classe, garde: (it, ctx) => garantitSur(it).some((c) => classes.includes(c)) || (!it.garantit && ecrit(VISE.find(([v]) => v === ({ torse: 'armure', casque: 'armure', gants: 'armure', bottes: 'armure', amulette: 'bijou', bague: 'bijou', ceinture: 'bijou', seconde: 'armure' }[id] || id))[2])(it, ctx)) })),
    ],
  },
  ...questionsEffets('artisanat', 'Que doit donner le modificateur ?', 'artisanat-version'),
  'artisanat-version': {
    q: 'Quelle version ?', aide: 'Plus elle est forte, plus le modificateur obtenu est puissant.', puis: 'lettre', reste: 'La version de base',
    options: VERSIONS.map(([id, nom, re]) => ({ id, nom, garde: (it, ctx) => re.test(nomFr(it, ctx)) })),
  },

  // ---- Clés, Fragments et autres monnaies
  'monnaie-but': {
    q: 'À quoi sert-elle ?', puis: 'monnaie-objet',
    options: [
      { id: 'cartes', nom: 'Ouvrir ou changer une Carte', aide: 'Pierres de téléportation, Tablettes…', vers: 'lettre', garde: (it, ctx) => groupe('cartes')(it) || ecrit(/à une carte|pierre de téléportation rare|modifie une tablette/i)(it, ctx) },
      { id: 'boss', nom: 'Affronter un grand Boss', garde: (it) => groupe('Fragments', 'FragmentsUltimatum')(it) || /Kulemak|Audience|Tête du Roi|Corbeau|Triskèle|Sac de Seigneur|Simulacre/i.test(it.monnaie.nom.fr) },
      { id: 'epreuves', nom: "Entrer dans une Épreuve d'Ascendance", garde: groupe('epreuves', 'FragmentsUltimatum') },
      { id: 'coffre', nom: 'Ouvrir un coffre ou le Reliquaire', garde: (it) => groupe('FragmentsVaultKey')(it) || /^Clé/.test(it.monnaie.nom.fr) },
      { id: 'gemme', nom: 'Créer ou améliorer une gemme', garde: (it, ctx) => groupe('UncutGems')(it) || ecrit(/gemme/i)(it, ctx) },
      { id: 'objet', nom: 'Changer un objet', garde: ecrit(/modifie |modificateur|forgemarque|marque de sang|améliore |identifie/i, /carte/i) },
      { id: 'eclat', nom: 'Être réunie à d\'autres', aide: 'éclats et esquilles : en nombre, ils deviennent autre chose', garde: (it) => groupe('Shards')(it) || /^Es?quille|^Éclat/i.test(it.monnaie.nom.fr) },
      { id: 'presage', nom: 'Agir depuis l\'inventaire', aide: 'Présages et Sagas : un seul effet, puis ils disparaissent', vers: 'monnaie-presage', garde: ecrit(/actif dans votre inventaire/i) },
      { id: 'mecanique', nom: 'Elle vient d\'une mécanique', aide: 'Brèche, Délire, Expédition…', vers: 'monnaie-mecanique', garde: groupe('Breach', 'Delirium', 'Ritual', 'Expedition', 'Abyss', 'Incursion') },
      { id: 'ligue', nom: 'Elle vient de la ligue en cours', aide: 'Conquerors of Wraeclast', garde: groupe('Conquerors') },
    ],
  },
  'monnaie-mecanique': {
    q: 'Quelle mécanique ?', puis: 'monnaie-objet', reste: false,
    options: [['Breach', 'Brèche'], ['Delirium', 'Délire'], ['Ritual', 'Rituel'], ['Expedition', 'Expédition'], ['Abyss', 'Abysse'], ['Incursion', "Temple d'Atziri"]].map(([g, nom]) => ({ id: court(g), nom, garde: groupe(g) })),
  },
  'monnaie-presage': {
    q: 'Quand doit-il agir ?', puis: 'monnaie-objet',
    options: [
      ['mort', 'Quand la Vie est Basse, ou à la mort', /\bvie\b|mort\b|flacon/i], ['orbe', "Quand j'utilise un Orbe du chaos", /orbe du chaos/i], ['rencontre', 'Quand je rencontre un monstre, un Autel ou un coffre', /monstre possédé|exilé|coffre-fort|autel/i],
      ['marchand', 'Quand je vends ou que je parie', /marchand|\bpari\b/i], ['expedition', "Dans une Expédition", /journal de bord/i],
    ].map(([id, nom, re]) => ({ id, nom, garde: ecrit(re) })),
  },
  'monnaie-objet': vise('lettre'),

  // ---- Recettes
  recette: {
    q: 'Une recette pour quoi ?',
    options: [
      { id: 'talent', nom: 'Mettre un Talent sur une amulette', aide: 'avec trois Émotions liquides', rubrique: 'delire', garde: genre('talent'), vers: 'talent-effet' },
      { id: 'joyau', nom: "Changer un modificateur d'un joyau", aide: 'avec une Émotion liquide', rubrique: 'delire', garde: genre('emotion'), vers: 'emotion-joyau' },
      { id: 'forge', nom: "Améliorer un Unique à l'Enclume", aide: 'il garde ses effets, sur une base plus puissante', rubrique: 'ameliorations', garde: genre('forge'), vers: 'forge-famille' },
      { id: 'echange', nom: 'Échanger un Unique contre un autre', aide: "ce que le jeu n'explique pas", rubrique: 'ameliorations', garde: genre('facon'), vers: 'echange-etat' },
    ],
  },
  'recette-unique': {
    q: 'De quelle façon ?',
    options: [
      { id: 'forge', nom: "À l'Enclume de Vérisium", aide: 'il garde ses effets, sur une base plus puissante', rubrique: 'ameliorations', garde: genre('forge'), vers: 'forge-famille' },
      { id: 'echange', nom: 'Par un échange secret', aide: "ce que le jeu n'explique pas", rubrique: 'ameliorations', garde: genre('facon'), vers: 'echange-etat' },
    ],
  },
  ...questionsEffets('talent', 'Que doit donner le Talent ?', 'talent-ou', 'Que doit-il donner en plus ?'),
  'talent-ou': {
    q: "Ce Talent est-il aussi dans l'arbre passif ?", puis: 'talent-emotion', reste: false,
    options: [
      { id: 'arbre', nom: "Oui, il y est aussi", aide: "l'amulette évite d'aller le chercher", garde: (it) => !!it.links?.length },
      { id: 'seul', nom: 'Non, seulement avec des Émotions', garde: (it) => !it.links?.length },
    ],
  },
  'talent-emotion': { q: 'Quelle Émotion liquide avez-vous déjà ?', aide: 'On garde les recettes qui la demandent.', puis: 'talent-emotion2', reste: false, options: emotions },
  'talent-emotion2': { q: 'Une autre Émotion liquide ?', aide: 'On garde les recettes qui demandent aussi celle-ci.', puis: 'lettre', reste: false, options: emotions },
  'emotion-joyau': {
    q: 'Quel joyau ?', puis: 'emotion-effet', reste: false,
    options: [
      { id: 'basique', nom: 'Un joyau ordinaire', aide: 'Rubis, Émeraude, Saphir…', garde: (it) => !it.id.includes('TimeLost') },
      { id: 'temps', nom: 'Un joyau perdu dans le temps', garde: (it) => it.id.includes('TimeLost') },
    ],
  },
  ...questionsEffets('emotion', 'Quel modificateur voulez-vous ?', 'lettre'),
  'forge-famille': {
    q: 'Quel objet avez-vous ?', puis: 'forge-niveau', reste: false,
    options: [['armures', "Une pièce d'armure ou un bouclier", 'Body Armour'], ['armes', 'Une arme', 'Two Hand Sword'], ['bijoux', 'Une amulette, une bague ou une ceinture', 'Amulet']]
      .map(([id, nom, classe]) => ({ id, nom, classe, vers: 'forge-type', garde: (it) => it.famille === id })),
  },
  'forge-type': { q: 'Lequel ?', puis: 'forge-niveau', reste: false, options: parType([...PIECES, ...SECONDE, ...ARMES, 'Amulet', 'Ring', 'Belt'], classesObjet) },
  'forge-niveau': niveauDemande('Quel niveau demande-t-il ?', (it) => itemLevel(it.unique), 'lettre'),
  'echange-etat': {
    q: 'Que sait-on de cet échange ?', reste: false,
    options: [
      { id: 'connu', nom: "L'endroit et les étapes sont connus", garde: (it) => it.facon.genre === 'echange' && it.facon.etat === 'sur' },
      { id: 'autre', nom: "Ce n'est pas un échange", aide: "d'autres façons cachées", garde: (it) => it.facon.genre === 'autre' },
      { id: 'inconnu', nom: "Personne ne sait encore où il se fait", garde: (it) => it.facon.genre === 'echange' && it.facon.etat !== 'sur' },
    ],
  },

  // ---- Passifs
  'passif-sorte': {
    q: 'Quelle sorte de Talent ?', puis: 'passif-effet', reste: false,
    options: [
      ['eminent', 'Un Talent éminent', 'un gros bonus, avec son propre nom', 'notable'], ['charniere', 'Un Talent charnière', 'il change une règle du jeu, souvent avec une contrepartie', 'keystone'],
      ['ascendance', "Un Talent d'ascendance", 'réservé à une ascendance', 'ascendance', 'passif-classe'], ['mineur', 'Un Talent mineur', 'les petits bonus entre deux Talents éminents', 'normal'],
      ['quete', 'Une récompense de quête', 'gagnée pour toujours pendant la campagne', 'quete'], ['chasse', 'Une Châsse de joyau', "l'endroit où poser un joyau", 'jewel'],
    ].map(([id, nom, aide, type, vers]) => ({ id, nom, aide, vers, garde: (it, ctx) => filtre('passifs', 'type').valeurs(it, ctx).includes(type) })),
  },
  'passif-classe': { q: 'Quelle classe ?', puis: 'passif-rang', reste: false, options: parClasse((it, ctx) => ctx.graph.classes.find((c) => c.ascendancies.some((a) => a.id === it.ascendancy))?.id, 'passif-ascendance') },
  'passif-ascendance': {
    q: 'Quelle ascendance ?', puis: 'passif-rang', reste: false,
    options: (articles, ctx) => ctx.graph.classes.flatMap((c) => c.ascendancies).filter((a) => articles.some((it) => it.ascendancy === a.id)).map((a) => ({ id: court(a.id), nom: a.name, portrait: a.background?.image, garde: (it) => it.ascendancy === a.id })),
  },
  'passif-rang': {
    q: 'Éminent ou mineur ?', puis: 'passif-effet', reste: 'Un autre',
    options: [
      { id: 'eminent', nom: 'Un Talent éminent', aide: "ce qui fait la force de l'ascendance", garde: (it) => it.type === 'notable' },
      { id: 'mineur', nom: 'Un Talent mineur', aide: 'celui qui mène à un Talent éminent', garde: (it) => it.type === 'normal' },
    ],
  },
  ...questionsEffets('passif', 'Que donne-t-il ?', 'lettre', 'Que donne-t-il en plus ?'),

  // ---- Gemmes
  'gemme-sorte': {
    q: 'Quelle sorte de gemme ?', reste: false,
    options: [
      { id: 'aptitude', nom: "Une aptitude à utiliser", aide: 'une Attaque, un Sort, un Cri de guerre…', vers: 'gemme-origine', garde: (it) => it.kind === 'skill' },
      { id: 'esprit', nom: "Une gemme d'Esprit", aide: "un effet permanent, qui réserve de l'Esprit", vers: 'gemme-origine', garde: (it) => it.kind === 'spirit' },
      { id: 'meta', nom: 'Une gemme Méta', aide: "elle contient d'autres aptitudes, et les utilise pour vous", vers: 'gemme-origine', garde: (it) => it.kind === 'meta' },
      { id: 'soutien', nom: 'Une gemme de soutien', aide: 'elle modifie une aptitude', vers: 'soutien-aptitude', garde: (it) => it.kind === 'support' },
      { id: 'lignage', nom: 'Un soutien de Lignage', aide: 'rare et puissant : une seule de chaque', vers: 'soutien-aptitude', garde: (it) => it.kind === 'lineage' },
    ],
  },
  'gemme-origine': {
    q: "Comment l'obtient-on ?", puis: 'gemme-genre', reste: false,
    options: [
      { id: 'graver', nom: 'On la grave soi-même', aide: "avec une gemme brute", garde: OBJET('taillable') },
      { id: 'objet', nom: 'Un objet la donne', aide: "tant qu'on le porte", garde: OBJET('objet') },
      { id: 'ascendance', nom: 'Une ascendance la donne', vers: 'gemme-ascendance', garde: OBJET('ascendance') },
      { id: 'kalguurienne', nom: 'Sur un Vestige de Vérisium', aide: 'les gemmes kalguuriennes', garde: OBJET('kalguurienne') },
    ],
  },
  'gemme-ascendance': {
    q: 'Quelle ascendance ?', puis: 'gemme-genre', reste: 'Une autre',
    options: (articles, ctx) => ctx.graph.classes.flatMap((c) => c.ascendancies).map((a) => ({ id: court(a.id), nom: a.name, portrait: a.background?.image, garde: (it) => [it.grantedBy].flat().includes(a.id) })),
  },
  'gemme-genre': { q: "Qu'est-ce que c'est ?", puis: 'gemme-arme', reste: 'Autre chose', options: SORTES_APTITUDES },
  'gemme-arme': { q: 'Avec quelle arme ?', puis: 'gemme-degats', reste: false, options: armesGemme },
  'gemme-degats': degatsGemme('gemme-facon'),
  'gemme-facon': { q: 'Que fait-elle ?', puis: 'gemme-attribut', reste: 'Autre chose', options: FACONS },
  'gemme-attribut': attributGemme('gemme-niveau'),
  'gemme-niveau': dejaPossible((it) => (it.obtention === 'taillable' ? niveauPourGraver(it) : null), 'lettre'),

  'soutien-aptitude': {
    q: 'Quelle aptitude doit-elle modifier ?', puis: 'soutien-effet', reste: "N'importe laquelle",
    options: parEtiquette([
      ['attaque', 'Une Attaque', 'Attaque'], ['sort', 'Un Sort', 'Sort'], ['melee', 'Une aptitude de Mêlée', ['Mêlée', 'Frappe', 'Fracas']], ['projectile', 'Une aptitude à Projectiles', ['Projectile', 'Munitions', 'Ricochet']],
      ['zone', "Une aptitude de Zone d'effet", ["Zone d'effet", 'Nova', 'Tempête']], ['creature', 'Des Créatures ou un Compagnon', ['Créature', 'Compagnon', 'Mort-vivant', 'Ordre']], ['totem', 'Un Totem', 'Totem'], ['cri', 'Un Cri de guerre', 'Cri de guerre'],
      ['malediction', 'Une Malédiction ou une Marque', ['Malédiction', 'Marque']], ['persistant', "Une aptitude persistante", ['Persistant', 'Aura', 'Héraut', 'Étendard'], "celles qui réservent de l'Esprit"],
      ['duree', 'Une aptitude qui dure', 'Durée'], ['canalisation', 'Une aptitude canalisée', 'Canalisation'], ['piege', 'Un Piège, un Péril ou une Grenade', ['Piège', 'Péril', 'Grenade', 'Détonation']],
      ['metamorphose', 'Une Métamorphose', ['Métamorphose', 'Ours', 'Loup-garou', 'Wyverne']],
    ]),
  },
  ...questionsEffets('soutien', 'Que doit-elle lui apporter ?', 'soutien-degats'),
  'soutien-degats': degatsGemme('soutien-attribut'),
  'soutien-attribut': attributGemme('soutien-niveau'),
  'soutien-niveau': dejaPossible((it) => (it.obtention === 'taillable' ? niveauPourGraver(it) : null), 'lettre'),

  // ---- Runes et autres Augmentations
  ...questionsLieux('rune', { q: "Dans quel objet l'enchâsser ?", puis: 'rune-effet', reste: 'Autre chose', classesDe: classesRune, montrer: (it, classe, ctx) => filtre('augmentations', 'pour').montrer(it, classe, ctx) }),
  ...questionsEffets('rune', 'Que doit-elle donner ?', 'rune-sorte'),
  'rune-sorte': {
    q: 'Quelle sorte ?', puis: 'rune-niveau', reste: 'Une autre',
    options: [
      ['rune', 'Une Rune', undefined, /^Rune(?!OlrothsLegacy)/], ['heritage', "Une Rune d'Héritage", "l'effet d'un objet Unique, à mettre dans un autre objet", /^RuneOlrothsLegacy/],
      ['noyau', "Un Noyau d'âme", "surtout dans L'Épreuve de Chaos", /^(SoulCore|ThesisOf)/], ['idole', 'Une Idole', 'sur les monstres Possédés par un Esprit azmérien', /^(Talisman|Idol)/],
    ].map(([id, nom, aide, re]) => ({ id, nom, aide, garde: (it) => re.test(it.id.split('/').pop()) })),
  },
  'rune-niveau': dejaPossible((it) => it.niveau || 1, 'lettre'),

  // ---- Classes et ascendances
  'classe-sorte': {
    q: 'Une classe ou une ascendance ?', puis: 'classe-attribut', reste: false,
    options: [
      { id: 'classe', nom: 'Une classe', aide: 'choisie en créant le personnage', garde: genre('classe') },
      { id: 'ascendance', nom: 'Une ascendance', aide: 'choisie pendant la campagne, dans une Épreuve', garde: genre('ascendance') },
    ],
  },
  'classe-attribut': {
    q: 'De quel côté de l\'arbre passif ?', aide: "Les attributs disent aussi quelles armes et quelles armures lui vont.", puis: 'classe-arme', reste: false,
    options: [['str', 'Force', "Armure, Masses"], ['dex', 'Dextérité', 'Évasion, Arcs et Lances'], ['int', 'Intelligence', "Bouclier d'énergie, Sorts"], ['dex+str', 'Force et Dextérité'], ['int+str', 'Force et Intelligence'], ['dex+int', 'Dextérité et Intelligence']]
      .map(([id, nom, aide]) => ({ id: id.replace('+', '-'), nom, aide, garde: (it, ctx) => mainAttrs(classeDe(it, ctx)).sort().join('+') === id })),
  },
  'classe-arme': {
    q: 'Avec quelle arme commence-t-elle ?', puis: 'classe-classe', reste: false,
    options: (articles, ctx) => [...new Set(Object.values(CLASS_WEAPONS).flatMap((c) => c.weapons))].map((a) => ({ id: court(a), nom: ctx.classes?.get(a) || a, classe: a, garde: (it) => !!CLASS_WEAPONS[classeDe(it, ctx).id]?.weapons.includes(a) })),
  },
  'classe-classe': { q: 'Quelle classe ?', reste: false, options: parClasse((it, ctx) => classeDe(it, ctx).id) },

  // ---- Zones et Cartes
  'zone-moment': {
    q: 'À quel moment du jeu ?', reste: false,
    options: [
      { id: 'campagne', nom: 'Pendant la campagne', aide: "de l'Acte I à l'Acte VI", vers: 'zone-acte', garde: (it) => !!(it.acte || it.zone?.acte) },
      { id: 'fin', nom: 'En fin de jeu', aide: "les Cartes et les lieux de l'Atlas", vers: 'zone-genre', garde: (it) => !it.acte && !it.zone?.acte },
    ],
  },
  'zone-acte': {
    q: 'Quel acte ?', puis: 'zone-quoi', reste: false,
    options: Object.entries({ 1: 'Acte I', 2: 'Acte II', 3: 'Acte III', 4: 'Acte IV', 5: 'Acte V', 6: 'Acte VI' }).map(([n, nom]) => ({ id: `acte${n}`, nom, garde: (it) => String(it.acte?.id ?? it.zone?.acte) === n })),
  },
  'zone-quoi': {
    q: 'Que cherchez-vous dans ces zones ?', puis: 'lettre', reste: 'Une zone de passage',
    options: [
      { id: 'gain', nom: 'Une récompense permanente', aide: 'un bonus gardé pour toujours', garde: (it) => !!it.gain },
      { id: 'boss', nom: 'Un Boss', garde: (it) => !!it.zone?.boss?.length },
      { id: 'lieu', nom: 'Un lieu particulier', aide: 'une salle, un objet de quête, un personnage…', garde: (it) => !!it.zone?.lieux?.length },
      { id: 'ville', nom: 'Une ville', garde: (it) => !!it.zone?.ville },
      { id: 'acte', nom: "L'acte en entier", aide: 'tout ce qui y attend votre personnage', garde: (it) => it.genre === 'acte' },
    ],
  },
  'zone-genre': {
    q: "Quelle sorte d'endroit ?", puis: 'zone-boss', reste: false,
    options: GENRES_ZONES.map(([id, nom, aide]) => ({ id, nom, aide: aide || undefined, garde: (it) => it.zone?.genre === id })),
  },
  'zone-boss': {
    q: 'Y a-t-il un Boss ?', puis: 'lettre', reste: 'Aucun Boss connu',
    options: [
      { id: 'un', nom: 'Un seul', garde: (it) => new Set(it.zone?.boss?.map((b) => b.fr)).size === 1 },
      { id: 'plusieurs', nom: 'Plusieurs', garde: (it) => new Set(it.zone?.boss?.map((b) => b.fr)).size > 1 },
    ],
  },

  // ---- Mécaniques
  'mecanique-sorte': { q: 'Quelle sorte ?', puis: 'lettre', reste: false, options: FAMILLES_MECANIQUES.map(([id, nom, aide]) => ({ id, nom, aide, garde: (it) => it.mecanique.famille === id })) },

  // ---- Mots du jeu
  'mot-sujet': { q: 'De quoi parle ce mot ?', aide: "Un mot peut répondre à plusieurs sujets.", puis: 'lettre', reste: 'Autre chose', options: SUJETS.map(([id, nom, aide, re]) => ({ id, nom, aide, garde: parle(re) })) },

  lettre: LETTRE,
};

/** Les Émotions liquides que demandent encore ces recettes. */
function emotions(articles) {
  const vues = new Map();
  for (const it of articles) for (const e of it.recette) if (!vues.has(e.id)) vues.set(e.id, e);
  return [...vues.values()].sort((a, b) => a.court.localeCompare(b.court, 'fr')).map((e) => ({ id: court(e.id), nom: e.court, icone: e.icone, garde: (it) => it.recette.some((x) => x.id === e.id) }));
}
