// data/obtention.json : comment obtenir chaque objet du wiki (artisanat, Augmentations, gemmes, Uniques, bases).
//
// Ce que le jeu relie lui-même :
//   ThreeToOneRecipes          Établi de reforgeage : trois objets identiques en donnent un autre
//   Expedition2Recipes         Formes runiques des Vestiges de Vérisium et leur récompense
//   Expedition2VerisiumCrafts  forge runique : bases runeforgées, Minerais étoilés
//   gems.json, tree.json, bases.json, uniques.json : gemmes à graver, et ce qui octroie les autres
// Le reste (mécaniques, Boss) vient de scripts/data/obtention-sources.mjs, avec son origine (jeu ou joueurs).
//
// Forme : { sources: { clé: { texte, joueurs? } }, inscriptions: { clé: nom }, materiaux: { id: nom },
//           artisanat | augmentations | gemmes | uniques | bases: { id: { voies, sert? } } }
//   voie   'clé'                        une des sources
//          { reforge: id }              trois de cet objet, à l'Établi de reforgeage
//          { inscriptions, nombre?, niveau? }  Forme runique d'un Vestige (nombre : exemplaires, niveau : de la gemme)
//          { inscriptions, parmi }      Forme runique qui donne un Unique au hasard de cette sorte
//          { forge: idBase, avec: [[id, nombre]] }   forge runique
//          { forgeUnique: [id] }       forge runique, mais seulement pour ces Uniques
//          { brute, niveau }            gemme à graver
//          { echange: id, contre: [id], carte?, inconnu? }  échange secret (data/ameliorations.json) : contre ces Uniques, dans cette Carte
//          { minerai: id }              Minerai étoilé, à l'Enclume de Vérisium ; { detruit: id } Unique détruit pour l'obtenir
//          { objets: [{ base | unique }] }  octroyée par ces objets ; { passifs: [id] } par ces passifs
// Une base absente tombe au hasard ; les versions runeforgées d'un Unique n'ont pas de fiche.
//   sert   id de l'objet que donnent trois exemplaires, ou 'hasard' (un autre objet du même genre)
import { gemmeAMonstre } from '../../src/core/monstres.mjs';
import { table } from './jeu/index.mjs';
import { retirerBalises } from '../../src/core/stat-format.mjs';
import { ABSENTS, ARTISANAT, AUGMENTATIONS, BASES, GENRES, LIGNAGE, SOURCES, UNIQUES } from './obtention-sources.mjs';

const court = (id) => id.split('/').pop();
/** Sortes d'Uniques qu'un Vestige peut donner : fin de l'identifiant de la recette -> classes d'objet. */
const SORTES = {
  UniqueBodyArmour1: ['Body Armour'], UniqueBoots1: ['Boots'], UniqueGloves1: ['Gloves'], UniqueHelmet1: ['Helmet'], UniqueBow1: ['Bow'],
  UniqueCrossbow1: ['Crossbow'], UniqueFocus1: ['Focus'], UniqueOneHandMace1: ['One Hand Mace'], UniqueQuarterstaff1: ['Warstaff'],
  UniqueQuiver1: ['Quiver'], UniqueSceptre1: ['Sceptre'], UniqueShield1: ['Shield', 'Buckler'], UniqueSpear1: ['Spear'], UniqueStaff1: ['Staff'],
  UniqueTalisman1: ['Talisman'], UniqueTwoHandMace1: ['Two Hand Mace'], UniqueWand1: ['Wand'], UniqueSword1: ['One Hand Sword', 'Two Hand Sword'],
  UniqueAmulet1: ['Amulet'], UniqueBelt1: ['Belt'], UniqueRing1: ['Ring'],
};
/** Sources qui veulent dire « comme les autres » : l'Orbe de chance et les Vestiges valent alors aussi. */
const ORDINAIRE = 'uniqueHasard';

export function buildObtention({ gems, tree, bases, uniques, socketables, artisanat, ameliorations }) {
  const B = table('BaseItemTypes'), BF = table('BaseItemTypes', 'French');
  const nomFr = (i) => BF[i]?.Name || B[i].Name;
  const inconnus = [];
  const vues = new Set();
  const utiles = { inscriptions: {}, materiaux: {} };
  const source = (cle) => {
    if (!SOURCES[cle]) throw new Error(`Obtention : source inconnue « ${cle} »`);
    vues.add(cle);
    return cle;
  };

  // --- Établi de reforgeage
  const depuis = new Map(), vers = new Map();
  for (const r of table('ThreeToOneRecipes')) {
    vers.set(r.InputBaseItem, r.OutputBaseItem ?? 'hasard');
    if (r.OutputBaseItem != null) depuis.set(r.OutputBaseItem, r.InputBaseItem);
  }

  // --- Vestiges de Vérisium
  const runes = table('Expedition2Runes');
  const motsFr = new Map(table('KeywordPopups').map((k, i) => [k.Id, table('KeywordPopups', 'French')[i]?.Term || k.Term]));
  const inscriptions = (r) => r.Runes.map((i) => {
    const cle = runes[i].Id;
    utiles.inscriptions[cle] ||= motsFr.get(`${cle}Rune`) || cle;
    return cle;
  });
  const vestiges = new Map(), sortes = new Map();
  for (const r of table('Expedition2Recipes')) {
    if (r.Reward == null) {
      const classes = SORTES[r.Id.replace(/^\d+Slot/, '')];
      for (const c of classes || []) sortes.set(c, { inscriptions: inscriptions(r), parmi: retirerBalises(table('Expedition2Recipes', 'French')[r._i].Description) });
      if (!classes && /Slot(Unique(?!Jewellery)|Quest)/.test(r.Id)) inconnus.push(`recette ${r.Id}`);
      continue;
    }
    if (!vestiges.has(r.Reward)) vestiges.set(r.Reward, []);
    vestiges.get(r.Reward).push(r);
  }
  /** Les Formes runiques d'un objet : la plus courte, et celle qui en donne le plus (ou la gemme de plus haut niveau). */
  const voiesVestige = (i) => {
    const l = [...(vestiges.get(i) || [])].sort((a, b) => a.RuneCountRequired - b.RuneCountRequired || b.RewardCount - a.RewardCount);
    if (!l.length) return [];
    const mieux = l.at(-1);
    return (mieux === l[0] || (mieux.RewardCount === l[0].RewardCount && mieux.RewardGemLevel === l[0].RewardGemLevel) ? [l[0]] : [l[0], mieux]).map((r) => ({
      inscriptions: inscriptions(r),
      ...(r.RewardCount > 1 ? { nombre: r.RewardCount } : {}),
      ...(r.RewardGemLevel ? { niveau: r.RewardGemLevel } : {}),
    }));
  };

  // --- Objets, par numéro dans la table du jeu
  const rangParCourt = new Map(B.map((b, i) => [court(b.Id), i]));
  const rang = new Map(B.map((b, i) => [b.Id, i]));
  const idDe = new Map([...artisanat.objets.map((a) => [rangParCourt.get(a.id), a.id]), ...socketables.augmentations.map((a) => [rang.get(a.id), a.id])]);
  const reforger = (i, connus) => {
    const f = depuis.get(i), t = vers.get(i);
    return {
      avant: f != null && connus.has(idDe.get(f)) ? [{ reforge: idDe.get(f) }] : [],
      sert: t === 'hasard' ? 'hasard' : t != null && connus.has(idDe.get(t)) ? idDe.get(t) : null,
    };
  };
  const fiche = (voies, sert) => ({ voies, ...(sert ? { sert } : {}) });

  const sortie = { artisanat: {}, augmentations: {}, gemmes: {}, uniques: {}, bases: {} };
  const verifier = (table_, noms, ou) => {
    for (const n of table_ instanceof Map ? table_.keys() : Object.keys(table_)) if (!noms.has(n)) inconnus.push(`${n} (${ou})`);
  };

  // --- Artisanat
  const parIdArt = new Set(artisanat.objets.map((a) => a.id));
  verifier(ARTISANAT, new Set(artisanat.objets.map((a) => a.nom.en)), 'artisanat');
  for (const a of artisanat.objets) {
    const i = rangParCourt.get(a.id);
    const { avant, sert } = reforger(i, parIdArt);
    let cles = ARTISANAT[a.nom.en] || GENRES[a.genre];
    if (a.genre === 'emotion' && /^Ancient/.test(a.nom.en)) cles = [...cles, 'emotionAntique'];
    if (a.genre === 'catalyseur' && /^Refined/.test(a.nom.en)) cles = ['geneseRaffine'];
    const voies = [...cles.map(source), ...avant, ...voiesVestige(i)];
    sortie.artisanat[a.id] = fiche(voies.length ? voies : [source('inconnue')], sert);
  }

  // --- Augmentations
  source('heritage'); // la phrase sert aussi quand l'Unique détruit est connu
  const parIdAug = new Set(socketables.augmentations.map((a) => a.id));
  verifier(AUGMENTATIONS, new Set(socketables.augmentations.map((a) => a.nom.en)), 'Augmentation');
  const uniqueParNom = new Map(uniques.uniques.map((u) => [u.nom.en, u]));
  for (const a of socketables.augmentations) {
    const i = rang.get(a.id);
    const { avant, sert } = reforger(i, parIdAug);
    const vestige = voiesVestige(i);
    const heritage = a.nom.en.match(/^Legacy of (.+)$/)?.[1];
    let voies;
    if (AUGMENTATIONS[a.nom.en]) voies = AUGMENTATIONS[a.nom.en].map(source);
    else if (heritage) voies = uniqueParNom.has(heritage) ? [{ detruit: uniqueParNom.get(heritage).id }] : [source('heritage')];
    else if (/ThesisOf/.test(a.id)) voies = [source('these')];
    else if (a.type === 'SoulCore') voies = [source('noyau')];
    else if (a.type === 'Idol') voies = [source('idole')];
    else if (a.type === 'AbyssalEye') voies = [source('regard')];
    else {
      // les Runes ordinaires (mineure, normale, majeure, parfaite) tombent ; les Runes nommées viennent des Vestiges
      const ordinaire = sert || avant.length || /Perfect$/.test(a.id);
      voies = ordinaire ? [source('hasard'), source('runesMontagne')] : vestige.length ? [] : [source('hasard')];
    }
    sortie.augmentations[a.id] = fiche([...voies, ...avant, ...vestige], sert);
  }

  // --- Bases
  const nomsBases = new Set(bases.bases.map((b) => b.nom.en));
  verifier(BASES, nomsBases, 'base');
  const mots = table('Words');
  const materiau = (i) => {
    utiles.materiaux[court(B[i].Id)] = nomFr(i);
    return court(B[i].Id);
  };
  const forges = new Map(), minerais = new Map(), reservees = new Map();
  for (const r of table('Expedition2VerisiumCrafts')) {
    if (r.NewUniqueName != null) minerais.set(mots[r.NewUniqueName].Text, materiau(r.OriginalBaseType));
    else {
      const id = B[r.NewBaseType].Id, avec = () => r.CraftingItem.map((c, k) => [materiau(c), r.CraftingItemCount[k]]);
      const unique = uniqueParNom.get(mots[r.UniqueName].Text.trim());
      if (mots[r.UniqueName].Text === 'Void') forges.set(id, { forge: B[r.OriginalBaseType].Id, avec: avec() });
      else if (unique) reservees.set(id, [...new Set([...(reservees.get(id) || []), unique.id])]);
    }
  }
  for (const b of bases.bases) {
    const forge = forges.get(b.id) || (reservees.has(b.id) && { forgeUnique: reservees.get(b.id) });
    if (forge) sortie.bases[b.id] = fiche([forge]);
    else if (BASES[b.nom.en]) sortie.bases[b.id] = fiche(BASES[b.nom.en].map(source));
    else if (b.runeforgee && !b.cachee) sortie.bases[b.id] = fiche([source('sansRecette')]);
  }

  // --- Uniques
  verifier(UNIQUES, new Set([...uniques.uniques.map((u) => u.nom.en), ...ABSENTS]), 'Unique');
  const echanges = new Map(ameliorations.facons.filter((f) => f.genre === 'echange' && f.donne?.id).map((f) => [f.donne.id, f]));
  for (const u of uniques.uniques) {
    const echange = echanges.get(u.id);
    if (echange) {
      sortie.uniques[u.id] = fiche([{ echange: echange.id, contre: echange.entrees.map((e) => e.id), ...(echange.carte ? { carte: echange.carte } : { inconnu: true }) }]);
      continue;
    }
    const cles = UNIQUES.get(u.nom.en);
    const minerai = minerais.get(u.nom.en);
    const voies = (cles || [ORDINAIRE, 'chance']).map(source);
    if (minerai) voies.unshift({ minerai });
    if (!cles && sortes.has(u.classe)) voies.push(sortes.get(u.classe));
    sortie.uniques[u.id] = fiche(voies);
  }

  // --- Gemmes
  verifier(LIGNAGE, new Set(gems.filter((g) => g.kind === 'lineage').map((g) => g.nameEn)), 'lignage');
  const passifs = new Map();
  for (const n of Object.values(tree.nodes)) if (n.grantedSkill) passifs.set(n.grantedSkill, [...(passifs.get(n.grantedSkill) || []), n.id]);
  const octroi = new Map(); // gemme -> objets qui la donnent
  const noter = (cle, x) => octroi.set(cle, [...(octroi.get(cle) || []), x]);
  for (const b of bases.bases) if (!b.cachee && b.octroie) noter(b.octroie.en[0].replace(/^Grants Skill: (Level \S+ )?/, ''), { base: b.id });
  for (const u of uniques.uniques) for (const m of [...(u.implicites || []), ...(u.mods || [])]) if (m.aptitude) noter(m.aptitude, { unique: u.id });
  for (const g of gems) {
    const i = rang.get(g.itemId || g.id);
    const vestige = voiesVestige(i);
    let voies = [];
    if (g.obtention === 'lignage') voies = (LIGNAGE.get(g.nameEn) || ['lignageInconnue']).map(source);
    else if (gemmeAMonstre(g.id)?.appel === g.id) voies = [source(gemmeAMonstre(g.id).genre)];
    else if (g.obtention === 'indisponible') voies = [source('retiree')];
    else if (g.obtention === 'taillable') {
      const brute = g.kind === 'support' ? 'soutien' : g.kind === 'spirit' || (g.kind === 'meta' && [4, 8, 14].includes(g.tier)) ? 'esprit' : 'aptitude';
      voies = [{ brute, niveau: g.tier }, source('gemmeBrute')];
    } else {
      const p = passifs.get(g.itemId) || passifs.get(g.id);
      if (p) voies.push({ passifs: p });
      const parNom = octroi.get(g.nameEn) || [], parId = octroi.get(g.id) || [];
      const objets = [...parNom, ...parId];
      if (objets.length) voies.push({ objets });
    }
    voies.push(...vestige);
    if (!voies.length) voies = [source({ ascendance: 'ascendance', objet: 'objetSeul' }[g.obtention] || 'inconnue')];
    sortie.gemmes[g.id] = fiche(voies);
  }

  const sources = {};
  for (const [cle, [texte, origine]] of Object.entries(SOURCES)) if (vues.has(cle)) sources[cle] = { texte, ...(origine === 'joueurs' ? { joueurs: true } : {}) };
  return { sources, ...utiles, ...sortie, _bilan: { inconnus, inutiles: Object.keys(SOURCES).filter((c) => !vues.has(c)) } };
}
