// Le marché : prix des Uniques et de tout ce qui s'échange par piles (monnaies, Essences, Runes, Fragments…), ligue par ligue et dans toutes les
// monnaies, et ce qu'il faut chercher sur le marché officiel pour n'importe quel objet. Les articles du marché : marche-articles.mjs.
//
// Prix : estimations publiées par poe.ninja, renouvelées toutes les dix minutes. Le site du jeu interdit de lire ses annonces par un programme : pour un objet
// Rare, dont le prix dépend des affixes, le joueur regarde lui-même sur le marché officiel. Ce site ne lit pas non plus une recherche mise dans son
// adresse (vérifié le 27/12/2026) : on donne donc le nom anglais et les affixes à y coller.
// Sans module Node : navigateur, serveur, fonctions Cloudflare et outils d'IA. Lecture des prix : marche-routes.mjs.
import { nombre, signe } from './calc/fiche.mjs';

export const TYPES_PRIX = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories', 'UniqueJewels', 'UniqueFlasks', 'UniqueCharms'];
/** Le cours des monnaies, publié à part. */
export const TYPE_COURS = 'Currency';
/**
 * Les rayons du marché, dans l'ordre du menu. types : [ce que poe.ninja publie, son titre dans le rayon].
 * `mot` est dans l'adresse, en minuscules : l'identifiant d'un article a toujours une majuscule ou un tiret bas (marche-articles.mjs).
 */
export const RAYONS = [
  { mot: 'monnaies', nom: 'Monnaies', icone: 'pieces', types: [['Currency', 'Monnaies']] },
  { mot: 'essences', nom: 'Essences', icone: 'essence', types: [['Essences', 'Essences']] },
  { mot: 'runes', nom: 'Runes, Noyaux, Idoles', icone: 'rune', types: [['Runes', 'Runes'], ['SoulCores', "Noyaux d'âme"], ['Idols', 'Idoles']] },
  { mot: 'gemmes', nom: 'Gemmes', icone: 'gem', types: [['LineageSupportGems', 'Soutiens de Lignage'], ['UncutGems', 'Gemmes brutes']] },
  { mot: 'rituel', nom: 'Rituel et Présages', icone: 'rituel', types: [['Ritual', 'Rituel et Présages']] },
  { mot: 'delire', nom: 'Délire', icone: 'goutte', types: [['Delirium', 'Émotions liquides']] },
  { mot: 'breche', nom: 'Brèche', icone: 'portail', types: [['Breach', 'Brèche et Catalyseurs']] },
  { mot: 'abysse', nom: 'Abysse', icone: 'abysse', types: [['Abyss', 'Abysse']] },
  { mot: 'expedition', nom: 'Expédition', icone: 'marteau', types: [['Expedition', 'Expédition'], ['Verisium', 'Vérisium']] },
  { mot: 'fragments', nom: 'Fragments et clés', icone: 'cle', types: [['Fragments', 'Fragments et clés']] },
  { mot: 'tablettes', nom: 'Tablettes', icone: 'tablette', types: [['PrecursorTablets', 'Tablettes'], ['UniqueTablets', 'Tablettes Uniques']] },
  { mot: 'uniques', nom: 'Uniques', icone: 'unique', types: [['UniqueWeapons', 'Armes'], ['UniqueArmours', 'Armures'], ['UniqueAccessories', 'Bijoux et ceintures'], ['UniqueJewels', 'Joyaux'], ['UniqueFlasks', 'Flacons'], ['UniqueCharms', 'Charmes'], ['UniqueSanctumRelics', 'Reliques']] },
];
export const rayonDeType = new Map(RAYONS.flatMap((r) => r.types.map(([type]) => [type, r])));
/** Ce que le marché lit en plus des Uniques. */
export const TYPES_BOURSE = [...rayonDeType.keys()].filter((t) => !TYPES_PRIX.includes(t));
/** Vendu par annonces (un prix demandé) ; tout le reste s'échange par piles, contre des monnaies. */
const parAnnonces = (type) => type.startsWith('Unique') || type === 'PrecursorTablets';
const API_PRIX = 'https://poe.ninja/poe2/api/economy/';
const MARCHE = 'https://pathofexile2.com/trade/search/poe2/';
/** En dessous de dix, une seule annonce mal placée change tout. */
export const peuSur = (nombreDeVentes) => nombreDeVentes < 10;

// ---------------------------------------------------------------- Ligues

const LIGUE_DE_DEPART = 'Conquerors of Wraeclast';
const PERMANENTES = ['Standard', 'Hardcore', 'Early Access', 'HC Early Access'];
/** Ligues finies, la plus récente d'abord. Une ligue en cours s'y ajoute quand elle se termine. */
const PASSEES = ['Conquerors of Wraeclast', 'Forbidden Rites', 'Runes of Aldur', 'Fate of the Vaal', 'Rise of the Abyssal', 'Dawn of the Hunt'].flatMap((l) => [l, `HC ${l}`]);

const ligue = (id, groupe) => ({
  id,
  nom: id.startsWith('HC ') ? `${id.slice(3)} (Hardcore)` : id,
  groupe,
  // le marché officiel ne propose que les ligues en cours, Standard et Hardcore
  officiel: groupe === 'enCours' || id === 'Standard' || id === 'Hardcore',
});

/** Toutes les ligues : en cours, permanentes, finies. @param directes les noms donnés par poe.ninja, ou null s'il ne répond pas */
export function listeLigues(directes) {
  const la = directes?.length ? directes : [LIGUE_DE_DEPART, `HC ${LIGUE_DE_DEPART}`];
  const enCours = la.filter((id) => !PERMANENTES.includes(id));
  return [
    ...enCours.map((id) => ligue(id, 'enCours')),
    ...PERMANENTES.map((id) => ligue(id, 'permanente')),
    ...PASSEES.filter((id) => !enCours.includes(id)).map((id) => ligue(id, 'finie')),
  ];
}
export const ligueParDefaut = (ligues) => (ligues.find((l) => l.groupe === 'enCours' && !l.id.startsWith('HC ')) || ligues[0]).id;

/** La ligue que quelqu'un a écrite : nom exact, « HC … », « … Hardcore », ou le début du nom. */
export function trouverLigue(ligues, texte) {
  if (!texte) return ligues.find((l) => l.id === ligueParDefaut(ligues));
  const simple = (s) => s.toLowerCase().replace(/[()]/g, ' ').replace(/^hc /, 'hardcore ').split(/\s+/).filter(Boolean).sort().join(' ');
  const t = simple(String(texte));
  const l = ligues.find((x) => [x.id, x.nom].some((n) => simple(n) === t)) || ligues.find((x) => x.id.toLowerCase().startsWith(String(texte).toLowerCase().trim()));
  if (!l) throw new Error(`Ligue inconnue : « ${texte} ». Ligues : ${ligues.map((x) => x.nom).join(', ')}.`);
  return l;
}

/**
 * Adresse de poe.ninja à lire : la liste des ligues, ou les prix d'un type d'objet dans une ligue. null si la demande n'a pas de sens
 * (les fonctions en ligne ne servent qu'à ça).
 */
export function adressePrix({ type, ligue: nom }) {
  if (type === 'ligues') return `${API_PRIX}leagues`;
  if (!rayonDeType.has(type) || !/^[\w' ()-]{1,60}$/.test(nom || '')) return null;
  return `${API_PRIX}${parAnnonces(type) ? 'stash/current/item' : 'exchange/current'}/overview?league=${encodeURIComponent(nom)}&type=${type}`;
}

/** Note sur une réponse l'heure où poe.ninja l'a faite. age : secondes passées dans ses caches (en-tête « Age »). */
export const dater = (reponse, age) => (Array.isArray(reponse) ? reponse : { ...reponse, du: new Date(Date.now() - (Number(age) || 0) * 1000).toISOString() });
/** L'heure la plus ancienne de ces réponses : le prix affiché n'est jamais plus vieux que ce qu'on en dit. */
export const heureDesPrix = (reponses) => reponses.map((r) => r?.du).filter(Boolean).sort()[0] || new Date().toISOString();

// ---------------------------------------------------------------- Lecture des prix

/** Une réponse dit sa monnaie (l'Orbe divin le plus souvent, l'Orbe exalté dans les petites ligues) : ce qu'elle vaut en Orbes divins, ou null. */
const enDivinsDe = ({ primary, rates } = {}) => (primary === 'divine' ? 1 : rates?.divine) || null;

/** Le cours des monnaies que donnent ces réponses : { monnaie: ce qu'elle vaut en Orbes divins }. */
function coursDe(reponses) {
  const cours = {};
  for (const r of reponses) {
    const { primary, rates = {} } = r?.core || {};
    const enDivins = enDivinsDe(r?.core);
    if (!enDivins) continue;
    cours.divine = 1;
    if (primary in MONNAIES) cours[primary] ??= enDivins;
    for (const [id, pour] of Object.entries(rates)) if (id in MONNAIES && pour > 0) cours[id] ??= enDivins / pour;
    for (const l of r.lines || []) if (!l.name && l.id in MONNAIES && l.id !== 'divine' && l.primaryValue > 0) cours[l.id] ??= l.primaryValue * enDivins;
  }
  return cours;
}

/** Les sept derniers jours : { tendance: écart en %, courbe: écart de chaque jour, repere: la monnaie où il est compté }, ou null. */
function semaine(l, { primary, secondary } = {}) {
  const s = l.sparkline || l.sparkLine;
  const courbe = (s?.data || []).map((x) => (Number.isFinite(x) ? x : null));
  if (courbe.filter((x) => x !== null).length < 2 || !Number.isFinite(s.totalChange)) return null;
  // la monnaie de compte ne peut pas se compter en elle-même : poe.ninja la donne dans la suivante
  return { tendance: s.totalChange, courbe, repere: l.id === primary ? secondary : primary };
}

// ---------------------------------------------------------------- Prix des Uniques

/**
 * Les réponses de poe.ninja, réduites à ce qui sert.
 * @returns { cours, lignes } : cours = { monnaie: ce qu'elle vaut en Orbes divins } ; lignes = nom anglais → [[base, prix en Orbes divins, annonces, semaine]]
 */
export function tablePrix(reponses) {
  const lignes = {};
  for (const r of reponses) {
    const enDivins = enDivinsDe(r?.core);
    if (!enDivins) continue;
    const ici = (r.lines || []).filter((l) => l.name && l.primaryValue > 0);
    // un exemplaire corrompu a son propre prix ; on ne le prend que pour un Unique qui l'est toujours (Mégalomane)
    const intacts = new Set(ici.filter((l) => !l.corrupted).map((l) => l.name));
    for (const l of ici) if (!l.corrupted || !intacts.has(l.name)) (lignes[l.name] ||= []).push([l.baseType || '', l.primaryValue * enDivins, l.listingCount || 0, semaine(l, r.core)]);
  }
  return { cours: coursDe(reponses), lignes };
}

/**
 * Tout ce que le marché montre en plus des Uniques de l'équipement.
 * @param reponses [{ type, reponse }]
 * @returns { cours, articles: [{ type, en, base?, rarete?, divins, nombre, semaine }] } ; nombre : annonces, ou exemplaires échangés
 */
export function tableBourse(reponses) {
  const articles = [];
  for (const { type, reponse: r } of reponses) {
    const enDivins = enDivinsDe(r?.core);
    if (!enDivins) continue;
    const noms = new Map((r.items || []).map((i) => [i.id, i.name]));
    for (const l of r.lines || []) {
      const en = l.name || noms.get(l.id);
      if (!en || !(l.primaryValue > 0) || l.corrupted) continue;
      articles.push({
        type, en, divins: l.primaryValue * enDivins,
        ...(l.baseType && l.baseType !== en ? { base: l.baseType } : {}),
        ...(l.variant ? { rarete: l.variant } : {}),
        nombre: Math.round(l.listingCount ?? (l.volumePrimaryValue || 0) / l.primaryValue),
        semaine: semaine(l, r.core),
      });
    }
  }
  return { cours: coursDe(reponses.map((x) => x.reponse)), articles };
}

/** La base d'un objet runeforgé ou runomaîtrisé, avant l'Enclume. */
export const sansForge = (base) => String(base || '').replace(/^(Runeforged|Runemastered) /, '');

/** Prix d'un Unique (noms anglais), ou null. Le même Unique runeforgé vaut souvent bien plus : on suit la base de l'objet. */
export function prixUnique(table, nomEn, baseEn) {
  const l = table?.lignes[nomEn];
  if (!l?.length) return null;
  const trouve = l.find(([b]) => b === baseEn) || l.find(([b]) => b === sansForge(baseEn)) || l.find(([b]) => b === sansForge(b)) || l[0];
  const [base, divins, annonces, jours] = trouve;
  return { base, divins, annonces, peuSur: peuSur(annonces), semaine: jours };
}

/** Les monnaies dans lesquelles un objet se vend : identifiant de poe.ninja → [nom, au pluriel]. Noms du jeu (data/artisanat.json). */
export const MONNAIES = {
  mirror: ['Miroir de Kalandra', 'Miroirs de Kalandra'],
  'hinekoras-lock': ["Mèche de cheveux d'Hinekora", "Mèches de cheveux d'Hinekora"],
  divine: ['Orbe divin', 'Orbes divins'],
  'fracturing-orb': ['Orbe fissurant', 'Orbes fissurants'],
  annul: ["Orbe d'annulation", "Orbes d'annulation"],
  chaos: ['Orbe du chaos', 'Orbes du chaos'],
  'greater-chaos-orb': ['Orbe du chaos majeur', 'Orbes du chaos majeurs'],
  'perfect-chaos-orb': ['Orbe du chaos parfait', 'Orbes du chaos parfaits'],
  chance: ['Orbe de chance', 'Orbes de chance'],
  vaal: ['Orbe vaal', 'Orbes vaal'],
  alch: ["Orbe d'alchimie", "Orbes d'alchimie"],
  regal: ['Orbe royal', 'Orbes royaux'],
  'greater-regal-orb': ['Orbe royal majeur', 'Orbes royaux majeurs'],
  'perfect-regal-orb': ['Orbe royal parfait', 'Orbes royaux parfaits'],
  exalted: ['Orbe exalté', 'Orbes exaltés'],
  'greater-exalted-orb': ['Orbe exalté majeur', 'Orbes exaltés majeurs'],
  'perfect-exalted-orb': ['Orbe exalté parfait', 'Orbes exaltés parfaits'],
  transmute: ['Orbe de transmutation', 'Orbes de transmutation'],
  'greater-orb-of-transmutation': ['Orbe de transmutation majeur', 'Orbes de transmutation majeurs'],
  'perfect-orb-of-transmutation': ['Orbe de transmutation parfait', 'Orbes de transmutation parfaits'],
  aug: ["Orbe d'augmentation", "Orbes d'augmentation"],
  'greater-orb-of-augmentation': ["Orbe d'augmentation majeur", "Orbes d'augmentation majeurs"],
  'perfect-orb-of-augmentation': ["Orbe d'augmentation parfait", "Orbes d'augmentation parfaits"],
};
/** Celles dans lesquelles les joueurs affichent leurs prix : on prend la plus grosse dont il faut au moins une. */
const USUELLES = ['divine', 'chaos', 'exalted', 'aug'];

const arrondi = (v) => nombre(v, v < 10 ? 1 : 0);
/** « Orbe divin », « Orbes divins » : selon le nombre. */
export const nomMonnaie = (id, v) => MONNAIES[id][v >= 2 ? 1 : 0];
const enMonnaie = (v, id) => `${arrondi(v)} ${nomMonnaie(id, v)}`;
/** La monnaie usuelle de ce prix-là. */
function monnaieDe(divins, cours) {
  const connues = USUELLES.filter((id) => cours?.[id]).sort((a, b) => cours[b] - cours[a]);
  return connues.find((id) => divins / cours[id] >= 0.95) || connues.at(-1) || 'divine';
}
/** « 3,5 Orbes divins », « 12 Orbes du chaos », « 4 Orbes d'augmentation » : la monnaie dans laquelle les joueurs comptent à ce prix-là. */
export function montant(divins, cours) {
  const id = monnaieDe(divins, cours);
  const v = divins / (cours?.[id] || 1);
  return v < 0.95 && id !== 'divine' ? `moins d'un ${MONNAIES[id][0]}` : enMonnaie(Math.max(v, 0.1), id);
}

/** Le même prix dans toutes les autres monnaies dont on connaît le cours, de la plus chère à la moins chère : [{ id, texte, usuelle }]. */
export function autresMonnaies(divins, cours) {
  const sienne = monnaieDe(divins, cours);
  return Object.keys(MONNAIES).filter((id) => cours?.[id] && id !== sienne && divins / cours[id] >= 0.1).sort((a, b) => cours[b] - cours[a])
    .map((id) => ({ id, texte: enMonnaie(divins / cours[id], id), usuelle: USUELLES.includes(id) }));
}
/** Les trois monnaies dans lesquelles on lit un prix au marché, de la plus chère à la moins chère d'ordinaire. */
export const TROIS = ['divine', 'chaos', 'exalted'];
/** Un nombre assez précis pour se lire à toutes les tailles : « 3 137 », « 16,7 », « 0,0027 ». */
export function precis(v) {
  if (v < 0.0001) return 'moins de 0,0001';
  return nombre(v, v >= 100 ? 0 : v >= 10 ? 1 : v >= 0.1 ? 2 : v >= 0.01 ? 3 : 4);
}
/** « +67 % en 7 jours, compté en Orbes divins » : un prix ne monte ou ne descend que par rapport à une monnaie. */
export const tendanceEnClair = (s) => `${pourcent(s.tendance)} en 7 jours${s.repere in MONNAIES ? `, compté en ${MONNAIES[s.repere][1]}` : ''}`;
/** « +67 % », « −8 % », « 0 % ». */
export const pourcent = (v) => `${signe(v, Math.abs(v) < 1 ? 1 : 0)}\u00a0%`;
/** Un prix dans les trois monnaies : [{ id, nom, valeur: texte ou null si son cours est inconnu, usuelle: celle où l'objet se vend }]. */
export function troisPrix(divins, cours) {
  const sienne = monnaieDe(divins, cours);
  return TROIS.map((id) => {
    const v = cours?.[id] ? divins / cours[id] : null;
    return { id, nom: nomMonnaie(id, v), valeur: v === null ? null : precis(v), usuelle: id === sienne };
  });
}

/** Ce que vaut un Orbe divin en ce moment dans cette ligue : « 24 Orbes du chaos, 355 Orbes exaltés ». */
export const coursDivin = (cours) => autresMonnaies(1, cours).filter((m) => m.usuelle && m.id !== 'aug').map((m) => m.texte).join(', ') || null;

/** Les Uniques d'un équipement avec leur prix, et la somme. @returns { objets: [{ slot, item, prix }], divins, sansPrix, autres } */
export function prixEquipement(table, items) {
  const portes = Object.entries(items || {}).filter(([, item]) => item);
  const objets = portes.filter(([, item]) => item.rarity === 'UNIQUE').map(([slot, item]) => ({ slot, item, prix: prixUnique(table, item.nameEn, item.baseEn) }));
  return {
    objets: objets.sort((a, b) => (b.prix?.divins || 0) - (a.prix?.divins || 0)),
    divins: objets.reduce((s, x) => s + (x.prix?.divins || 0), 0),
    sansPrix: objets.filter((x) => !x.prix).length,
    autres: portes.length - objets.length,
  };
}

// ---------------------------------------------------------------- Que chercher sur le marché officiel

const ARMES = new Set(['Claw', 'Dagger', 'Wand', 'One Hand Sword', 'One Hand Axe', 'One Hand Mace', 'Flail', 'Spear', 'Sceptre', 'Bow', 'Crossbow', 'Staff', 'Warstaff', 'Two Hand Sword', 'Two Hand Axe', 'Two Hand Mace', 'Talisman']);
const SANS_DEFENSE = new Set(['Quiver', 'Amulet', 'Ring', 'Belt', 'Jewel']);

const sansNombres = (texte) => String(texte).replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$1').replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/\s+/g, ' ').trim();
/** Une ligne d'objet en anglais, sans ses nombres : la clé de data/marche.json. */
export const modeleLigne = (texte) => sansNombres(texte).toLowerCase();
const nombresDe = (texte) => (String(texte).match(/\d+(?:\.\d+)?/g) || []).map(Number);

/** Une arme et une armure ont des affixes « locaux », que le marché range à part. */
const local = (classe, modele) => ARMES.has(classe) || (!SANS_DEFENSE.has(classe) && /armour|evasion|energy shield|block/.test(modele));

/** Les affixes d'un objet, tels que le marché les écrit. Une valeur un peu plus basse suffit : on cherche des objets semblables, pas le même. */
function affixesMarche(item, ids) {
  const vus = new Map();
  for (const ligne of (item.explicits || []).flatMap((l) => String(l).split('\n'))) {
    const m = modeleLigne(ligne);
    const sien = local(item.itemClass || item.classe, m) && ids[`${m} (local)`];
    const id = sien || ids[m];
    if (!id || vus.has(id)) continue;
    const n = nombresDe(ligne);
    const v = /# to #/.test(m) && n.length > 1 ? (n[0] + n[1]) / 2 : n[0];
    vus.set(id, { texte: `${sansNombres(ligne)}${sien ? ' (Local)' : ''}`, ...(v > 0 ? { min: v >= 10 ? Math.floor(v * 0.8) : v } : {}) });
  }
  return [...vus.values()];
}

/** La page du marché officiel pour cette ligue, ou null si elle n'y est pas. Il faut y être connecté. */
export const adresseMarche = (l) => (l?.officiel ? `${MARCHE}${encodeURIComponent(l.id)}` : null);

/**
 * Ce qu'il faut chercher sur le marché officiel pour trouver cet objet, en anglais comme lui.
 * @param item un objet équipé, ou { rarity, nameEn, baseEn } @param ids table de data/marche.json (affixes ; inutile pour un Unique)
 * @returns { nom: à coller dans la barre de recherche, unique, affixes: [{ texte, min? }] à ajouter aux filtres }
 */
export function aChercher(item, ids = {}) {
  if (item.rarity === 'UNIQUE') return { nom: item.nameEn, unique: true, affixes: [] };
  return { nom: item.baseEn, unique: false, affixes: affixesMarche(item, ids || {}) };
}
