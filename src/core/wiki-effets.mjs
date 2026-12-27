// « Que donne-t-il ? » : les questions de la Recherche intelligente sur les effets, communes aux Uniques, aux affixes, aux passifs,
// aux gemmes, aux Runes… Une réponse se reconnaît au texte français officiel des effets, ligne par ligne.
// Sans module Node : navigateur et tests.

const lues = new WeakMap(); // article -> ses lignes, en français
const enFr = (it, champ, lang) => it[lang === 'en' ? `${champ}En` : champ];
/** Les lignes d'effet d'un article, en français, quelle que soit la langue affichée. */
export function lignesFr(it, lang) {
  if (!lues.has(it)) {
    const l = it.effets ? it.effets.flatMap((e) => [...(e.texte?.fr || []), ...(e.texteLie?.fr || [])]) // Augmentations
      : it.famille?.tables ? [enFr(it, 'name', lang)] // affixes : le nom est l'effet
      : [it.genre === 'talent' ? '' : enFr(it, 'description', lang), ...['stats', 'implicits', 'explicits'].flatMap((c) => enFr(it, c, lang) || [])];
    lues.set(it, l.filter(Boolean).flatMap((x) => x.split('\n')));
  }
  return lues.get(it);
}

/** La réponse d'un article ne change pas : on ne relit ses textes qu'une fois. */
export function retenir(lire) {
  const su = new WeakMap();
  return (it, ctx) => {
    if (!su.has(it)) su.set(it, lire(it, ctx));
    return su.get(it);
  };
}
/** Une même ligne dit tout ce qui est voulu, et rien de ce qui est écarté. */
const dit = (voulus, sauf) => retenir((it, ctx) => lignesFr(it, ctx.lang).some((l) => voulus.every((re) => re.test(l)) && !sauf?.test(l)));

/** [id, nom, ce que dit la ligne, ce qu'elle ne dit pas, aide] */
const reponse = (avant, sauf) => ([id, nom, re, sien, aide]) => ({ id, nom, aide, re, garde: dit([...avant, re], sien || sauf) });

// ---------------------------------------------------------------- Précisions

const SUR_DEGATS = [
  ['ajoute', 'Ajoutés à vos Touches', /ajoute/i],
  ['autre-type', "Gagnés ou convertis depuis d'autres dégâts", /sous forme de|converti/i],
  ['resistance', 'Passer la Résistance des ennemis', /pén[eè]tr|résistance/i],
  ['augmente', 'En infliger davantage', /augmentation|davantage/i],
];
const SUR_VIE = [
  ['maximale', 'Plus de Vie maximale', /vie maximale/i],
  ['regeneration', 'La Régénération de Vie', /régén/i],
  ['drain', 'Le Drain de Vie', /drain/i],
  ['tuer', 'De la Vie par Ennemi Tué', /tué|tuant|tuez/i],
  ['flacon', 'Les Flacons de Vie', /flacon/i],
  ['basse', 'Quand la Vie est Basse', /basse/i],
  ['recuperer', 'En récupérer autrement', /récup|recouvr|gagnez/i],
];
const SUR_MANA = [
  ['maximal', 'Plus de Mana maximal', /mana maximal/i],
  ['regeneration', 'La Régénération de Mana', /régén/i],
  ['drain', 'Le Drain de Mana', /drain/i],
  ['cout', 'Le Coût en Mana', /coût|coûte/i],
  ['tuer', 'Du Mana par Ennemi Tué', /tué|tuant|tuez/i],
  ['flacon', 'Les Flacons de Mana', /flacon/i],
  ['recuperer', 'En récupérer autrement', /récup|recouvr|gagnez/i],
];
const SUR_BOUCLIER = [
  ['maximal', "Plus de Bouclier d'énergie", /augmentation d.*bouclier d'énergie|bouclier d'énergie maximal|\+.*bouclier d'énergie/i, /recharge/i],
  ['recharge', 'Une Recharge plus rapide', /recharge/i],
  ['recuperer', 'En récupérer autrement', /récup|recouvr|drain|régén/i],
];
const SUR_RESISTANCES = [
  ['feu', 'La Résistance au feu', /\bfeu\b/i],
  ['froid', 'La Résistance au froid', /froid/i],
  ['foudre', 'La Résistance à la foudre', /foudre/i],
  ['chaos', 'La Résistance au chaos', /chaos/i],
  ['toutes', 'Toutes les Résistances élémentaires', /toutes|élémentaires/i],
  ['maximale', 'Une Résistance maximale plus haute', /maximale/i],
];
const SUR_CRITIQUE = [
  ['chances', 'Des critiques plus fréquents', /chances/i],
  ['bonus', 'Des critiques plus puissants', /bonus/i],
];
const SUR_CHARGES = [
  ['pouvoir', 'Charges de pouvoir', /pouvoir/i],
  ['frenesie', 'Charges de frénésie', /frénésie/i],
  ['endurance', "Charges d'endurance", /endurance/i],
];
const SUR_ALLIES = [
  ['degats', 'Leurs dégâts', /dégâts|critique/i, /subi/i],
  ['survie', 'Leur survie', /\bvie\b|résistance|armure|évasion|bloqu|subi/i],
  ['vitesse', 'Leur vitesse', /vitesse/i],
  ['nombre', 'Leur nombre ou leur niveau', /niveau|limite|nombre|supplémentaire/i],
];

// ---------------------------------------------------------------- Les effets

const SUBIS = /subi|seuil|s'appliquent? également|sur vous\b/i;
const RESISTANCE_ENNEMIE = /ennemi|cible|pén[eè]tr|ignor/i;

const EFFETS = [
  {
    id: 'degats', nom: 'Des dégâts', aide: 'physiques, élémentaires, critiques, des Sorts…', q: 'Quels dégâts ?', reste: "D'autres dégâts", re: /dégât|critique|épines/i, sauf: SUBIS,
    sous: [
      ['physiques', 'Dégâts Physiques', /dégâts( \S+)? physiques/i, null, null, SUR_DEGATS],
      ['feu', 'Dégâts de Feu', /dégâts( \S+)? de feu/i, null, null, SUR_DEGATS],
      ['froid', 'Dégâts de Froid', /dégâts( \S+)? de froid|et de froid/i, null, null, SUR_DEGATS],
      ['foudre', 'Dégâts de Foudre', /dégâts( \S+)? de foudre|et de foudre/i, null, null, SUR_DEGATS],
      ['chaos', 'Dégâts de Chaos', /dégâts( \S+)? de chaos|et de chaos/i, null, null, SUR_DEGATS],
      ['elementaires', 'Dégâts élémentaires', /dégâts( \S+)? élémentaires/i, null, 'le Feu, le Froid et la Foudre à la fois', SUR_DEGATS],
      ['critiques', 'Touches critiques', /critique/i, null, null, SUR_CRITIQUE],
      ['attaques', 'Dégâts des Attaques', /dégâts d'attaque|dégâts des attaques|attaques? .*dégâts|dégâts .*\bavec les\b(?! (sorts|aptitudes))/i],
      ['sorts', 'Dégâts des Sorts', /dégâts (des|de) sorts|sorts? .*dégâts/i],
      ['melee', 'Dégâts en Mêlée', /dégâts .*mêlée|mêlée.*dégâts/i],
      ['projectiles', 'Dégâts des Projectiles', /dégâts des projectiles|projectiles?.*dégâts/i],
      ['zone', "Dégâts de Zone d'effet", /dégâts de zone|zone d'effet.*dégâts|dégâts.*zone d'effet/i],
      ['allies', 'Dégâts des Créatures, Compagnons et Totems', /(créature|compagnon|totem).*dégâts|dégâts.*(créature|compagnon|totem)/i],
      ['duree', 'Dégâts sur la durée', /sur la durée|dégâts.*par seconde|dégâts.*pendant/i],
      ['epines', 'Épines', /épines/i, null, 'blesser ceux qui vous touchent'],
    ],
  },
  {
    id: 'survie', nom: 'De quoi survivre', aide: "Vie, Armure, Évasion, Bouclier d'énergie, Résistances…", q: 'Quelle défense ?',
    sous: [
      ['vie', 'La Vie', /\bvie\b/i, null, null, SUR_VIE],
      ['armure', "L'Armure", /armure/i, /bris|pièces d'armure|objet/i],
      ['evasion', "L'Évasion et la Déviation", /évasion|déviation|déviez/i],
      ['bouclier', "Le Bouclier d'énergie", /bouclier d'énergie/i, null, null, SUR_BOUCLIER],
      ['resistances', 'Les Résistances', /résistance/i, RESISTANCE_ENNEMIE, null, SUR_RESISTANCES],
      ['blocage', 'Le Blocage et la Parade', /bloqu|blocage|parade|parez|parer/i],
      ['sauvegarde', 'La Sauvegarde runique', /sauvegarde runique/i],
      ['subis', 'Subir moins de dégâts', /subissez|dégâts .*subis|subis .*dégâts/i],
      ['alterations', "Résister à l'Étourdissement et aux altérations", /seuil|immunis|sur vous\b|ne pouvez pas être/i],
    ],
  },
  {
    id: 'vitesse', nom: 'De la vitesse', aide: "déplacement, attaque, incantation, temps de recharge…", q: 'Quelle vitesse ?', reste: 'Une autre vitesse', re: /vitesse/i, sauf: /régénération/i,
    sous: [
      ['deplacement', 'Vitesse de déplacement', /vitesse de déplacement/i],
      ['attaque', "Vitesse d'Attaque", /vitesse d'attaque/i],
      ['incantation', "Vitesse d'incantation", /incantation/i],
      ['aptitudes', 'Vitesse des Aptitudes', /vitesse des aptitudes/i],
      ['projectiles', 'Vitesse des Projectiles', /vitesse des (projectiles|carreaux|flèches)/i],
      ['recharge', 'Vitesse de recharge des aptitudes', /vitesse de (recharge\b|récupération)/i, null, 'les réutiliser plus tôt'],
      ['rechargement', "Vitesse de Rechargement des Arbalètes", /rechargement/i],
    ],
  },
  {
    id: 'ressources', nom: "Du Mana, de l'Esprit ou des Charges", aide: 'aussi la Rage, la Gloire, les Flacons et les Charmes', q: 'Laquelle de ces ressources ?',
    sous: [
      ['mana', 'Le Mana', /mana/i, null, null, SUR_MANA],
      ['esprit', "L'Esprit", /\bd'esprit\b|\bl'esprit\b|réservation/i, null, 'ce que réservent les aptitudes persistantes'],
      ['charges', "Les Charges d'endurance, de frénésie ou de pouvoir", /charges? (de (pouvoir|frénésie)|d'endurance)/i, null, null, SUR_CHARGES],
      ['rage', 'La Rage', /\brage\b/i],
      ['gloire', 'La Gloire', /gloire/i],
      ['infusions', 'Les Infusions élémentaires', /infusion/i],
      ['flacons', 'Les Flacons', /flacon/i],
      ['charmes', 'Les Charmes', /\bcharmes?\b/i],
    ],
  },
  {
    id: 'ennemis', nom: 'Un effet sur les ennemis', aide: 'embraser, geler, empoisonner, étourdir, maudire…', q: 'Que leur arrive-t-il ?',
    sous: [
      ['embrasement', 'Embrasement', /embras|inflammab/i, /sur vous/i],
      ['electrocution', 'Électrocution', /électrocu/i, /sur vous/i],
      ['foudroiement', 'Foudroiement', /foudroi/i, /sur vous/i],
      ['gel', 'Gel', /\bgel\b|\bgel[eé]|\bgèle/i, /seuil|sur vous/i],
      ['frigorification', 'Frigorification', /frigorif/i, /sur vous/i],
      ['poison', 'Poison', /poison/i, /sur vous/i],
      ['saignement', 'Saignement', /saign/i, /sur vous/i],
      ['etourdissement', 'Étourdissement', /étourdi/i, /seuil|sur vous|récupération/i],
      ['bris', "Bris d'armure", /bris.*armure|armure.*bris/i, /subi/i],
      ['malediction', 'Malédiction', /malédiction|maudi/i],
      ['marque', 'Marque', /\bmarques?\b|\bmarqué/i],
      ['immobilisation', 'Immobilisation ou Verrouillage', /immobilis|verrouill/i],
      ['ralentissement', 'Ralentissement', /ralenti|entrav/i, /sur vous/i],
      ['aveuglement', 'Aveuglement', /aveugl/i],
      ['exposition', 'Exposition', /exposition/i],
      ['fletrissure', 'Flétrissure', /flétri/i],
      ['hebetement', 'Hébétement', /hébét/i],
      ['alterations', "N'importe quelle altération", /altération/i, /seuil|sur vous/i],
    ],
  },
  {
    id: 'aptitudes', nom: 'Un effet sur mes aptitudes', aide: 'une aptitude en plus, des niveaux, une plus grande zone…', q: 'Quel effet ?',
    sous: [
      ['octroi', 'Une aptitude en plus', /octroie l'aptitude/i, null, "l'objet la donne tant qu'on le porte"],
      ['niveaux', 'Des niveaux en plus', /au niveau (de|des|d')/i],
      ['zone', "Une plus grande Zone d'effet", /zone d'effet/i],
      ['projectiles', 'Les Projectiles', /projectile|flèche|carreau/i],
      ['duree', 'Une durée plus longue', /durée/i, /sur la durée/i],
      ['creatures', 'Les Créatures', /créature/i, null, null, SUR_ALLIES],
      ['compagnons', 'Les Compagnons', /compagnon/i, null, null, SUR_ALLIES],
      ['totems', 'Les Totems', /totem/i, null, null, SUR_ALLIES],
      ['cris', 'Les Cris de guerre', /cris? de guerre/i],
      ['etendards', 'Les Étendards', /étendard/i],
      ['herauts', 'Les Hérauts', /héraut/i],
      ['metamorphose', 'La Métamorphose', /métamorphos|forme d'ours|loup-garou|wyverne/i],
      ['pieges', 'Les Pièges, les Périls et les Grenades', /piège|péril|grenade/i],
      ['presence', 'La Présence et les Auras', /présence|\bauras?\b/i],
      ['canalisation', 'La Canalisation', /canalis/i],
      ['frappes', 'Les Frappes et les aptitudes de Fracas', /frappe|fracas/i],
      ['soutiens', 'Les gemmes elles-mêmes', /gemme/i],
    ],
  },
  {
    id: 'attributs', nom: 'Des attributs', aide: 'Force, Dextérité, Intelligence', q: 'Quel attribut ?',
    sous: [
      ['force', 'Force', /\bforce\b/i],
      ['dexterite', 'Dextérité', /dextérité/i],
      ['intelligence', 'Intelligence', /intelligence/i],
      ['tous', "Tous les attributs, ou n'importe lequel", /attributs?\b/i, /prérequis/i],
      ['prerequis', "Moins d'attributs demandés", /prérequis/i],
    ],
  },
  {
    id: 'arme', nom: 'Un bonus avec une arme précise', aide: 'ou avec un Bouclier, un Carquois…', q: 'Quelle arme ?',
    sous: [
      ['arcs', 'Arcs', /\barcs?\b(?! électrique)/i],
      ['arbaletes', 'Arbalètes', /arbalète/i],
      ['lances', 'Lances', /\blances?\b(?! (un|une|des|le|la|les|l)\b)/i],
      ['batons', 'Bâtons', /bâtons?\b(?! de combat)/i],
      ['batons-combat', 'Bâtons de combat', /bâtons? de combat/i],
      ['masses', 'Masses', /\bmasses?\b/i],
      ['epees', 'Épées', /épées?\b/i],
      ['haches', 'Haches', /haches?\b/i],
      ['dagues', 'Dagues', /dagues?\b/i],
      ['griffes', 'Griffes', /griffes?\b/i],
      ['fleaux', "Fléaux d'armes", /fléaux? d'armes/i],
      ['baguettes', 'Baguettes', /baguettes?\b/i],
      ['sceptres', 'Sceptres', /sceptres?\b/i],
      ['foci', 'Foci', /\bfocus\b|\bfoci\b/i],
      ['talismans', 'Talismans', /talismans?\b/i],
      ['boucliers', 'Boucliers', /boucliers?\b(?! d'énergie)|bocle|pavois|targe|\bécus?\b/i],
      ['carquois', 'Carquois', /carquois/i],
      ['mains-nues', 'Mains nues', /mains? nues?/i],
      ['deux-armes', 'Deux armes à la fois', /deux armes/i],
      ['une-main', "N'importe quelle arme à une main", /armes?( \S+)? à une main/i],
      ['deux-mains', "N'importe quelle arme à deux mains", /armes?( \S+)? à deux mains/i],
    ],
  },
  {
    id: 'butin', nom: 'Un meilleur butin', aide: "Rareté des objets, Or, Expérience", q: 'Quel butin ?',
    sous: [
      ['rarete', 'Des objets plus rares', /rareté/i],
      ['or', "De l'Or", /\bd'or\b/i],
      ['experience', "De l'Expérience", /expérience/i],
    ],
  },
];

/**
 * Les questions « Que donne-t-il ? », puis « Lequel ? », puis une dernière précision.
 * @param p début de leurs identifiants ; q : la première question ; puis : la question d'après
 * @param plus la question « et aussi ? », pour ce qui a souvent plusieurs effets
 * @returns { [id de question]: question }, la première sous `${p}-effet`
 */
export function questionsEffets(p, q, puis, plus) {
  const questions = {};
  const premiere = `${p}-effet`;
  const fin = plus ? `${premiere}-plus` : puis;
  questions[premiere] = {
    q, puis,
    options: EFFETS.map((e) => {
      const id = `${premiere}-${e.id}`;
      const sous = e.sous.map((s) => {
        const [sousId, , re, sauf, , precisions] = s;
        const o = reponse(e.re ? [e.re] : [], e.sauf)(s);
        if (precisions) {
          o.vers = `${id}-${sousId}`;
          questions[o.vers] = { q: `${o.nom} : plus précisément ?`, puis: fin, options: precisions.map(reponse([re], sauf || e.sauf)) };
        }
        return o;
      });
      questions[id] = { q: e.q, puis: fin, reste: e.reste, options: sous };
      return { id: e.id, nom: e.nom, aide: e.aide, vers: id, garde: e.re ? dit([e.re], e.sauf) : (it, ctx) => sous.some((o) => o.garde(it, ctx)) };
    }),
  };
  if (plus) {
    const effets = questions[premiere].options.map(({ id, nom, aide, garde }) => ({ id, nom, aide, garde }));
    // un effet que tous donnent est celui qu'on vient de choisir
    questions[fin] = { q: plus, puis, reste: 'Rien de plus', options: (articles, ctx) => effets.filter((o) => !articles.every((it) => o.garde(it, ctx))) };
  }
  return questions;
}
