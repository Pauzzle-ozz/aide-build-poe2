// data/ameliorations.json : les objets Uniques qu'on peut améliorer, et comment.
//
//   Expedition2VerisiumCrafts   Enclume de Vérisium : le même Unique sur un meilleur Type de base, et ce que ça coûte
//     └ AwardDisplay            ce qu'il faut avoir débloqué (le même drapeau de quête que la recette)
//   GraphicalItemExchange       échanges secrets dans certaines Cartes ─ ItemConditions : les objets demandés
// Les lieux et les étapes viennent de scripts/data/ameliorations-sources.mjs (relevés par des joueurs).
//
// Forme : { materiaux: { id: { nom, icone, insigne?, zone? } }, savoirs: { clé: { nom } },
//           forges: { idUnique: [{ de, vers: [idBase], avec: [[idMateriau, nombre]], savoir }] }, sansFiche: [{ fr, en }],
//           facons: [{ id, genre: 'echange' | 'autre', etat, entrees, donne, carte, porter, precision, etapes, prend, texte, source? }] }
//   vers   plusieurs bases : l'une d'elles, tirée au hasard (Uniques kalguuriens)
import { table } from './jeu/index.mjs';
import { iconUrl } from './items.mjs';
import { retirerBalises } from '../../src/core/stat-format.mjs';
import { AUTRES, ECHANGES } from './ameliorations-sources.mjs';

const court = (id) => id.split('/').pop();
/** Nom du savoir à débloquer, d'après l'annonce du jeu qui porte le même drapeau. */
const SAVOIRS = {
  ExpeditionAct3CraftingKnowledgeUnlocked: 'acte3',
  ExpeditionLogbookKalguuranWeaponCraftingUnlocked: 'armes',
  ExpeditionLogbookKalguuranArmourCraftingUnlocked: 'armures',
  ExpeditionLogbookKalguuranJewelleryCraftingUnlocked: 'bijoux',
};

export function buildAmeliorations({ bases, uniques, artisanat }) {
  const B = table('BaseItemTypes'), BF = table('BaseItemTypes', 'French');
  const mots = table('Words'), motsFr = table('Words', 'French');
  const visuels = table('ItemVisualIdentity');
  const connues = new Set(bases.bases.map((b) => b.id));
  const parNom = new Map(uniques.uniques.map((u) => [u.nom.en, u]));
  const inconnus = [];

  // --- Enclume de Vérisium
  const savoirDe = new Map(), savoirs = {};
  for (const a of table('AwardDisplay')) {
    const cle = SAVOIRS[a.Id];
    if (!cle) continue;
    savoirDe.set(a._c3, cle);
    // « Recette de Runeforgeage débloquée\n<smaller>{Armes Uniques kalguuriennes} » : la deuxième ligne dit de quoi il s'agit
    const nom = (t) => t.Text.split('\n').at(-1).replace(/^<\w+>\{(.*)\}$/, '$1');
    savoirs[cle] = { nom: { fr: nom(table('AwardDisplay', 'French')[a._i]), en: nom(a) } };
  }
  if (Object.keys(savoirs).length !== Object.keys(SAVOIRS).length) inconnus.push(`savoirs de l'Enclume : ${Object.keys(savoirs)}`);
  const materiaux = {};
  const materiau = (i) => {
    const id = court(B[i].Id);
    const insigne = Number(id.match(/^CurrencyVerisiumMetalUnique(\d)$/)?.[1]) || null;
    materiaux[id] ||= { nom: { fr: BF[i].Name, en: B[i].Name }, icone: iconUrl(visuels[B[i].ItemVisualIdentity]?.DDSFile), ...(insigne ? { insigne, zone: B[i].DropLevel } : {}) };
    return id;
  };
  const forges = {}, sansFiche = new Map();
  for (const r of table('Expedition2VerisiumCrafts')) {
    const en = mots[r.UniqueName].Text.trim();
    if (r.NewUniqueName != null || en === 'Void') continue;
    const u = parNom.get(en);
    if (!u) {
      const fr = motsFr[r.UniqueName];
      sansFiche.set(en, { fr: (fr.Text2 || fr.Text).replace(/^\[DNT\]/, '').trim(), en }); // [DNT] : pas encore traduit par le jeu
      continue;
    }
    const vers = B[r.NewBaseType].Id;
    // deux recettes (Sanctuaire de Geofri, Envol de l'Horreur) citent leur résultat comme départ : la vraie base est celle de l'Unique
    const de = r.OriginalBaseType === r.NewBaseType ? u.base : B[r.OriginalBaseType].Id;
    for (const b of [de, vers]) if (!connues.has(b)) inconnus.push(`base ${b}`);
    const avec = r.CraftingItem.map((c, k) => [materiau(c), r.CraftingItemCount[k]]);
    const savoir = savoirDe.get(r._c5[0]);
    if (!savoir) inconnus.push(`savoir de ${en}`);
    const etapes = (forges[u.id] ||= []);
    const meme = etapes.find((e) => e.de === de && JSON.stringify(e.avec) === JSON.stringify(avec));
    if (meme) meme.vers.push(vers);
    else etapes.push({ de, vers: [vers], avec, savoir });
  }
  // une base déjà runeforgée est la suite d'une première étape
  for (const [id, etapes] of Object.entries(forges)) {
    const arrivees = new Set(etapes.flatMap((e) => e.vers));
    etapes.sort((a, b) => arrivees.has(a.de) - arrivees.has(b.de));
    if (etapes.length > 1 && !etapes.slice(1).every((e) => arrivees.has(e.de))) inconnus.push(`étapes de ${id}`);
  }

  // --- Échanges secrets et autres façons
  const unique = (en) => {
    const u = parNom.get(en);
    if (u) return { id: u.id };
    // pas dans la liste des Uniques (Path of Building ne l'a pas encore) : son nom et son image du jeu
    const i = mots.findIndex((w) => w.Text.trim() === en);
    if (i < 0) throw new Error(`Améliorations : Unique inconnu « ${en} »`);
    const place = table('UniqueStashLayout').find((x) => x.WordsKey === i);
    return { nom: { fr: (motsFr[i].Text2 || motsFr[i].Text).trim(), en }, icone: iconUrl(visuels[place?.ItemVisualIdentityKey]?.DDSFile) };
  };
  const zones = new Map(table('WorldAreas').map((z, i) => [z.Id, { fr: table('WorldAreas', 'French')[i]?.Name || z.Name, en: z.Name }]));
  const facon = (genre, f) => {
    if (f.carte && !zones.has(f.carte)) throw new Error(`Améliorations : Carte inconnue « ${f.carte} »`);
    if (f.artisanat && !artisanat.objets.some((a) => a.id === f.artisanat)) throw new Error(`Améliorations : objet inconnu « ${f.artisanat} »`);
    return { ...f, genre, entrees: (f.entrees || []).map(unique), ...(f.donne ? { donne: unique(f.donne) } : {}), ...(f.carte ? { carte: zones.get(f.carte) } : {}) };
  };
  const demandes = demandesDuJeu(mots);
  for (const [id, noms] of demandes) {
    const s = ECHANGES[id];
    if (!s) inconnus.push(`échange ${id} (${noms.join(', ')})`);
    else if ([...noms].sort().join() !== [...s.entrees].sort().join()) inconnus.push(`échange ${id} : le jeu demande ${noms.join(', ')}`);
  }
  for (const id of Object.keys(ECHANGES)) if (!demandes.has(id)) inconnus.push(`échange ${id} : absent du jeu`);
  const facons = [...Object.values(ECHANGES).map((f) => facon('echange', f)), ...AUTRES.map((f) => facon('autre', f))];

  return { materiaux, savoirs, forges, sansFiche: [...sansFiche.values()], facons, _bilan: { inconnus } };
}

/** Les objets que demande chaque échange secret : Map identifiant -> noms anglais. */
function demandesDuJeu(mots) {
  const conditions = table('ItemConditions'), echanges = table('GraphicalItemExchange');
  const out = new Map(echanges.map((e) => [e.Id, []]));
  for (const c of table('GraphicalItemExchangeSlot')) for (const i of c.ItemCondition) out.get(echanges[c.Item].Id).push(mots[conditions[i].Words].Text.trim());
  return out;
}
