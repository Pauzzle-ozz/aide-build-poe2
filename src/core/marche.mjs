// Le marché : prix approximatif des Uniques, ligue par ligue, et recherche toute prête sur le marché officiel pour n'importe quel objet.
//
// Prix : estimations publiées par poe.ninja (Uniques seulement). Le site du jeu interdit de lire ses annonces par un programme : pour un objet
// Rare, dont le prix dépend des affixes, on ouvre la recherche sur le marché officiel et c'est le joueur qui regarde.
// Sans module Node : navigateur, serveur, fonctions Cloudflare et outils d'IA. Lecture des prix : marche-routes.mjs.
import { nombre } from './calc/fiche.mjs';

export const TYPES_PRIX = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories', 'UniqueJewels', 'UniqueFlasks', 'UniqueCharms'];
const API_PRIX = 'https://poe.ninja/poe2/api/economy/';
const MARCHE = 'https://pathofexile2.com/trade/search/poe2/';
/** En dessous, une seule annonce mal placée change tout. */
const PEU_D_ANNONCES = 10;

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
  if (!TYPES_PRIX.includes(type) || !/^[\w' ()-]{1,60}$/.test(nom || '')) return null;
  return `${API_PRIX}stash/current/item/overview?league=${encodeURIComponent(nom)}&type=${type}`;
}

// ---------------------------------------------------------------- Prix des Uniques

/**
 * Les réponses de poe.ninja, réduites à ce qui sert.
 * @returns { exaltes, lignes } : exaltes = Orbes exaltés pour un Orbe divin ; lignes = nom anglais → [[base, prix en Orbes divins, annonces]]
 */
export function tablePrix(reponses) {
  const lignes = {};
  let exaltes = null;
  for (const r of reponses) {
    const { primary, rates = {} } = r?.core || {};
    // chaque réponse dit sa monnaie : l'Orbe divin le plus souvent, l'Orbe exalté dans les petites ligues
    const enDivins = primary === 'divine' ? 1 : rates.divine;
    if (!enDivins) continue;
    exaltes ||= primary === 'exalted' ? 1 / enDivins : rates.exalted ? rates.exalted / enDivins : null;
    for (const l of r.lines || []) {
      if (!l.name || !(l.primaryValue > 0) || l.corrupted) continue;
      (lignes[l.name] ||= []).push([l.baseType || '', l.primaryValue * enDivins, l.listingCount || 0]);
    }
  }
  return { exaltes, lignes };
}

const sansForge = (base) => String(base || '').replace(/^(Runeforged|Runemastered) /, '');

/** Prix d'un Unique (noms anglais), ou null. Le même Unique runeforgé vaut souvent bien plus : on suit la base de l'objet. */
export function prixUnique(table, nomEn, baseEn) {
  const l = table?.lignes[nomEn];
  if (!l?.length) return null;
  const trouve = l.find(([b]) => b === baseEn) || l.find(([b]) => b === sansForge(baseEn)) || l.find(([b]) => b === sansForge(b)) || l[0];
  const [base, divins, annonces] = trouve;
  return { base, divins, annonces, peuSur: annonces < PEU_D_ANNONCES };
}

const arrondi = (v) => nombre(v, v < 10 ? 1 : 0);
const monnaie = (v, nom) => { const [n, adj] = nom; const s = v >= 2 ? 's' : ''; return `${arrondi(v)} ${n}${s} ${adj}${s}`; };
/** « 3,5 Orbes divins », « 12 Orbes exaltés » : la monnaie dans laquelle les joueurs comptent à ce prix-là. */
export function montant(divins, exaltes) {
  if (divins >= 0.95 || !exaltes) return monnaie(Math.max(divins, 0.1), ['Orbe', 'divin']);
  const e = divins * exaltes;
  return e < 0.95 ? "moins d'un Orbe exalté" : monnaie(e, ['Orbe', 'exalté']);
}

/** Le même, dans une phrase. */
export const environ = (divins, exaltes) => { const m = montant(divins, exaltes); return m.startsWith('moins') ? m : `environ ${m}`; };
/** Ce que vaut un Orbe divin en ce moment dans cette ligue. */
export const coursDivin = (exaltes) => (exaltes ? monnaie(exaltes, ['Orbe', 'exalté']) : null);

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

// ---------------------------------------------------------------- Recherche sur le marché officiel

/** Catégories d'objets du marché officiel, par classe du jeu. Une classe absente se cherche par le nom de sa base. */
const CATEGORIES = {
  Claw: 'weapon.claw', Dagger: 'weapon.dagger', Wand: 'weapon.wand', 'One Hand Sword': 'weapon.onesword', 'One Hand Axe': 'weapon.oneaxe', 'One Hand Mace': 'weapon.onemace',
  Flail: 'weapon.flail', Spear: 'weapon.spear', Sceptre: 'weapon.sceptre', Bow: 'weapon.bow', Crossbow: 'weapon.crossbow', Staff: 'weapon.staff', Warstaff: 'weapon.warstaff',
  'Two Hand Sword': 'weapon.twosword', 'Two Hand Axe': 'weapon.twoaxe', 'Two Hand Mace': 'weapon.twomace', Talisman: 'weapon.talisman', Quiver: 'armour.quiver', Focus: 'armour.focus',
  Buckler: 'armour.buckler', TowerShield: 'armour.towershield', CrestShield: 'armour.crestshield', Helmet: 'armour.helmet', 'Body Armour': 'armour.chest', Gloves: 'armour.gloves', Boots: 'armour.boots', Amulet: 'accessory.amulet', Ring: 'accessory.ring',
  Belt: 'accessory.belt', Jewel: 'jewel',
};

/** Une ligne d'objet en anglais, sans ses nombres : la clé de data/marche.json. */
export const modeleLigne = (texte) => String(texte).replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$1').replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
const nombresDe = (texte) => (String(texte).match(/\d+(?:\.\d+)?/g) || []).map(Number);

/** Une arme et une armure ont des affixes « locaux », que le marché range à part. */
function local(classe, modele) {
  const c = CATEGORIES[classe] || 'armour'; // sans catégorie : un bouclier
  if (c.startsWith('weapon')) return true;
  return c.startsWith('armour') && classe !== 'Quiver' && /armour|evasion|energy shield|block/.test(modele);
}

/** Les affixes d'un objet, en filtres du marché. Une valeur un peu plus basse suffit : on cherche des objets semblables, pas le même. */
function filtresAffixes(item, ids) {
  const vus = new Map();
  for (const ligne of (item.explicits || []).flatMap((l) => String(l).split('\n'))) {
    const m = modeleLigne(ligne);
    const id = (local(item.itemClass || item.classe, m) && ids[`${m} (local)`]) || ids[m];
    if (!id || vus.has(id)) continue;
    const n = nombresDe(ligne);
    const v = /# to #/.test(m) && n.length > 1 ? (n[0] + n[1]) / 2 : n[0];
    vus.set(id, { id: `explicit.stat_${id}`, ...(v > 0 ? { value: { min: v >= 10 ? Math.floor(v * 0.8) : v } } : {}) });
  }
  return [...vus.values()];
}

/**
 * Adresse d'une recherche déjà remplie sur le marché officiel, ou null si la ligue n'y est pas. Il faut y être connecté.
 * @param item un objet équipé, ou { rarity, nameEn, baseEn } @param ids table de data/marche.json (affixes ; inutile pour un Unique)
 */
export function lienMarche(item, l, ids = {}) {
  if (!l?.officiel) return null;
  const query = { status: { option: 'securable' }, stats: [{ type: 'and', filters: [] }] };
  if (item.rarity === 'UNIQUE') Object.assign(query, { name: item.nameEn, type: item.baseEn });
  else {
    const filtres = filtresAffixes(item, ids);
    const categorie = CATEGORIES[item.itemClass || item.classe];
    const type = { rarity: { option: 'nonunique' } };
    if (categorie && filtres.length) type.category = { option: categorie };
    else query.type = item.baseEn;
    query.filters = { type_filters: { filters: type } };
    // tous les affixes à la fois, personne ne vend ça : la plupart suffisent
    if (filtres.length > 3) query.stats = [{ type: 'count', filters: filtres, value: { min: Math.ceil(filtres.length * 0.65) } }];
    else query.stats[0].filters = filtres;
  }
  return `${MARCHE}${encodeURIComponent(l.id)}?q=${encodeURIComponent(JSON.stringify({ query, sort: { price: 'asc' } }))}`;
}
