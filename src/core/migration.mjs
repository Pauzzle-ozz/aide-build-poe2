// Migration des builds enregistrés avec l'outil 0.5 vers les données 1.0 (session S9).
//
// Un build 0.5 se reconnaît à son arbre sans `variants` (champ ajouté en 1.0) et sans `versionJeu`. Il est migré à
// sa première lecture (src/core/build-store.mjs), en local comme en ligne, puis enregistré avec un rapport
// (`build.migration`) que l'interface affiche à l'ouverture et que Claude lit avec le résumé du build.
//
// Données : data/migration-0.5.json (scripts/data/migration-05.mjs) décrit la 0.5 seulement ; la comparaison se fait
// ici, contre les données 1.0 du moment.
//  - Passifs : même identifiant et même nom → gardé (« effet modifié » si ses statistiques ont changé) ; autre nom
//    au même endroit → retiré, « à replacer » ; identifiant disparu → retiré. Les passifs gardés qui ne sont plus
//    reliés au départ sont reliés de nouveau par le chemin le plus court (passifs « ajoutés pour relier »).
//  - Gemmes : renommées (même identifiant interne) signalées ; supprimées remplacées par leur successeur quand le
//    jeu en désigne un ; soutiens qui ne se gravent plus signalés.
//  - Objets (lignes de texte en 0.5) : relus comme un objet copié en jeu → objet 1.0 en structure ; bases et uniques
//    renommés d'après Path of Building ; lignes que la 1.0 ne connaît plus gardées en texte et signalées.
// Sans module Node : partagé entre le serveur local et la version en ligne.
import { gemmeAMonstre } from './monstres.mjs';
import { norm } from './text.mjs';
import { normalizeBuild, SLOT_LABEL } from './build-model.mjs';
import { lireTexteObjet, squelette, sansPlagesCopiees, valeursDepuisLignes } from './items-copie.mjs';
import { lignesMod, finaliserObjet } from './items-model.mjs';
import { affixesPossibles } from './items-logic.mjs';

export const VERSION_05 = '0.5';
const TYPES = { n: 'normal', N: 'notable', K: 'keystone', J: 'jewel' };
const ETAPES = [1, 2, 3];
// passifs ajoutés au plus pour relier un passif gardé qui ne tient plus au départ (plus si son groupe est plus grand)
const CHEMIN_COURT = 3;

/**
 * Signature d'un effet (liste de lignes) : mots triés, sans puces ni casse. Insensible à l'ordre des lignes et aux
 * retours à la ligne, sensible aux nombres et aux mots.
 */
export function signatureEffet(stats) {
  const mots = (stats || []).join(' ').replace(/[•·]/g, ' ').toLowerCase().split(/\s+/).filter(Boolean).sort();
  const s = mots.join(' ');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Build enregistré par l'outil 0.5 ? (objet brut, avant normalizeBuild) */
export function estBuild05(raw) {
  return !!raw && typeof raw === 'object' && !!raw.tree && typeof raw.tree === 'object' && !raw.versionJeu && !raw.migration && !('variants' in raw.tree);
}

/** Version des données du jeu de l'outil (ex. « 1.0.0c »). */
export function versionDonnees(data) {
  return data?.tree?.jeu?.version || data?.tree?.version || null;
}

/**
 * Migre un build 0.5 (objet brut). Renvoie un build normalisé avec `versionJeu` et `migration` (le rapport, et
 * l'original 0.5 dans `migration.original`). Ne lève pas d'erreur : une étape qui échoue est notée dans le rapport.
 */
export function migrerBuild(raw, data, { le = new Date().toISOString() } = {}) {
  const table = data.migration05;
  const original = JSON.parse(JSON.stringify(raw));
  const build = normalizeBuild(JSON.parse(JSON.stringify(raw)));
  delete build.pending;
  delete build.pendingChanges;
  const rapport = { depuis: VERSION_05, vers: versionDonnees(data), le, vu: false, erreurs: [] };
  const etape = (nom, fn) => {
    try {
      rapport[nom] = fn();
    } catch (e) {
      rapport.erreurs.push(`${nom} : ${e.message || e}`);
    }
  };
  if (!data.graph.classById[build.class]) {
    rapport.erreurs.push(`classe inconnue en 1.0 : ${build.class}`);
    build.class = data.graph.classes[0].id;
  }
  if (build.ascendancy && data.graph.ascById[build.ascendancy]?.classId !== build.class) {
    rapport.ascendanceRetiree = build.ascendancy;
    build.ascendancy = null;
  }
  etape('arbre', () => migrerArbre(build, data, table));
  etape('gemmes', () => migrerGemmes(build, data, table));
  etape('objets', () => migrerObjets(build, data, table));
  if (!rapport.arbre) data.graph.sanitize(build);
  if (!rapport.erreurs.length) delete rapport.erreurs;
  build.versionJeu = rapport.vers;
  build.migration = { ...rapport, original };
  return build;
}

// --------------------------------------------------------------------------------------------- arbre passif

/** Nom FR d'un passif 1.0 d'après son nom anglais (effets propres à une classe compris), pour les noms 0.5 anglais. */
function nomFrDepuisEn(data, nomEn) {
  if (!data._nomsFrParEn) {
    const m = new Map();
    for (const n of Object.values(data.tree.nodes)) {
      for (const v of [n, ...Object.values(n.classOptions || {})]) if (v.nameEn && v.name && !m.has(norm(v.nameEn))) m.set(norm(v.nameEn), v.name);
    }
    data._nomsFrParEn = m;
  }
  return data._nomsFrParEn.get(norm(nomEn)) || null;
}

function migrerArbre(build, data, table) {
  const g = data.graph;
  const t = build.tree;
  const avant = [...t.nodes];
  const avantSet = new Set(avant);
  const modesAvant = g.modes(build);
  const res = { gardes: 0, modifies: [], remplaces: [], passages: [], retires: [], ajoutes: [], nonRelies: [], passifs: { avant: 0, apres: 0 } };
  const remplaces = new Map(); // id → ligne du rapport : un autre passif occupe cette place en 1.0

  // points de passif dépensés en 0.5 : communs + le plus grand des ensembles d'armes (ascendance à part)
  const parEnsemble = [0, 0, 0];
  let communs = 0;
  const garder = [];
  for (const id of avant) {
    const e = table?.noeuds?.[id];
    const n = g.node(id);
    if (n && (n.type === 'classStart' || n.type === 'ascendancyStart')) continue;
    if (e && !e[5]) {
      const m = modesAvant.get(id) || 0;
      if (m) parEnsemble[m - 1]++;
      else communs++;
    }
    if (!e) {
      // passif inconnu de l'instantané 0.5 : gardé s'il existe
      if (n) {
        garder.push(id);
        res.gardes++;
      }
      continue;
    }
    const [nomFr, nomEn, type, sig, detail, , opts] = e;
    const o = opts && (opts[build.class] || (build.ascendancy && opts[build.ascendancy])) || null;
    const nomEn05 = o ? o[0] : nomEn;
    const ligne = { id, nom: o ? nomFrDepuisEn(data, o[0]) || o[0] : nomFr, type: TYPES[type] || 'normal' };
    if (!n) {
      // Talent éminent ou charnière du même nom ailleurs dans l'arbre 1.0 (pour la montrer)
      if (type !== 'n') {
        const ailleurs = (data.nodesByName?.get(norm(nomFr)) || data.nodesByName?.get(norm(nomEn05)) || []).filter((x) => g.isShown(x, build)).map((x) => x.id);
        if (ailleurs.length) ligne.ailleurs = ailleurs;
      }
      res.retires.push(ligne);
      continue;
    }
    const c = g.classOption(n, build);
    if (norm(g.baseLabel(n, build, 'en')) !== norm(nomEn05)) {
      // gardé pour l'instant : s'il sert de passage vers d'autres passifs gardés, il reste (voir plus bas)
      remplaces.set(id, { ...ligne, apres: g.baseLabel(n, build, 'fr'), apresType: n.type });
      garder.push(id);
      continue;
    }
    garder.push(id);
    const stats10 = c?.statsEn || n.statsEn || [];
    if (signatureEffet(stats10) !== (o ? o[1] : sig)) {
      res.modifies.push({ ...ligne, avant: o ? null : detail || null, apres: c?.stats || n.stats || [] });
    } else res.gardes++;
  }
  res.passifs.avant = communs + Math.max(...parEnsemble);

  // 1. on retire ce qui n'existe plus, puis on relie de nouveau les passifs gardés qui ne tiennent plus au départ
  const garderSet = new Set(garder);
  t.nodes = garder;
  for (const m of ETAPES) t[`weaponSet${m}`] = (t[`weaponSet${m}`] || []).filter((id) => garderSet.has(id));
  const { dropped } = g.sanitize(build);
  let attente = dropped.filter((id) => g.node(id) && !remplaces.has(id));
  const nonRelies = [];
  // groupes de passifs détachés (reliés entre eux) : un chemin plus long vaut la peine s'il en récupère autant
  const groupe = new Map();
  const enAttente = new Set(attente);
  for (const id of attente) {
    if (groupe.has(id)) continue;
    const membres = [id];
    groupe.set(id, membres);
    for (let i = 0; i < membres.length; i++) {
      for (const nb of g.node(membres[i])?.links || []) {
        if (enAttente.has(nb) && !groupe.has(nb)) {
          groupe.set(nb, membres);
          membres.push(nb);
        }
      }
    }
  }
  const coutMax = (id) => Math.max(CHEMIN_COURT, groupe.get(id)?.length || 1);
  while (attente.length) {
    // le plus proche d'abord : les chaînes de passifs se reconstruisent de proche en proche ; un passif isolé qu'il
    // faudrait relier par un long détour (Châsse de Joyau déplacée…) est laissé à replacer
    let meilleur = null;
    const parMode = new Map();
    for (const id of attente) {
      const m = modesAvant.get(id) || 0;
      if (!parMode.has(m)) parMode.set(m, []);
      parMode.get(m).push(id);
    }
    for (const [m, ids] of parMode) {
      const d = g.distances(build, m);
      for (const id of ids) {
        const x = d.get(id);
        if (x != null && x <= coutMax(id) && (!meilleur || x < meilleur.d)) meilleur = { id, m, d: x };
      }
    }
    if (!meilleur) break;
    try {
      g.allocate(build, meilleur.id, { mode: meilleur.m });
    } catch {
      nonRelies.push(meilleur.id);
    }
    const alloc = g.allocatedSet(build);
    attente = attente.filter((id) => id !== meilleur.id && !alloc.has(id));
  }
  nonRelies.push(...attente);

  // 2. un passif dont la place est prise par un autre en 1.0 est retiré, sauf s'il sert de passage à d'autres
  for (let change = true; change; ) {
    change = false;
    for (const id of remplaces.keys()) {
      const alloc = g.allocatedSet(build);
      if (!alloc.has(id)) continue;
      alloc.delete(id);
      const modes = g.modes(build);
      modes.delete(id);
      if (g.connected(build, alloc, modes).size !== alloc.size) continue;
      g.deallocate(build, id);
      change = true;
    }
  }

  const label = (id) => {
    const n = g.node(id);
    return { id, nom: n ? g.baseLabel(n, build, 'fr') : String(id), type: n?.type || 'normal' };
  };
  const final = g.allocatedSet(build);
  for (const x of remplaces.values()) (final.has(x.id) ? res.passages : res.remplaces).push(x);
  res.ajoutes = [...final].filter((id) => !avantSet.has(id)).map(label);
  // raison : réservé (débloqué par un passif d'ascendance non pris, ou d'une autre ascendance), ou trop loin
  res.nonRelies = nonRelies.filter((id) => !final.has(id)).map((id) => {
    const x = label(id);
    const n = g.node(id);
    const asc = n?.unlockConstraint?.ascendancy || (n && g.ascendancyOf(n, build));
    if (n && (!g.isUnlocked(n, final) || (asc && asc !== build.ascendancy) || !g.isAllocatable(n, build))) {
      x.raison = 'reserve';
      if (asc) x.ascendance = g.ascById[asc]?.name || asc;
    } else x.raison = 'loin';
    return x;
  });
  // un passif « modifié » qui n'a pas pu être relié n'est plus dans l'arbre : il n'est compté qu'une fois
  const perdus = new Set(res.nonRelies.map((x) => x.id));
  res.modifies = res.modifies.filter((x) => !perdus.has(x.id));
  res.passifs.apres = g.pointsUsed(build).passive;
  // nouveauté 1.0 : les récompenses de quête (Esprit, résistances…) se prennent sur l'arbre
  if (![...final].some((id) => g.node(id)?.isQuestReward)) res.sansRecompensesQuete = true;
  return res;
}

// --------------------------------------------------------------------------------------------- gemmes

function migrerGemmes(build, data, table) {
  const out = [];
  const nom05 = (id) => table?.gemmes?.[id]?.[0] || String(id).replace(/^.*\/SkillGem/, '');
  for (const s of build.skills) {
    const groupe = () => s.label || (s.gems.map((x) => data.gemsById.get(x.gemId)).find((x) => x && x.kind !== 'support')?.name) || null;
    const garder = [];
    for (const gem of s.gems) {
      const gd = data.gemsById.get(gem.gemId);
      const e = table?.gemmes?.[gem.gemId];
      if (!gd) {
        const rem = table?.gemmesRemplacees?.[gem.gemId];
        const rd = rem && data.gemsById.get(rem);
        if (rd && !s.gems.some((x) => x !== gem && x.gemId === rem) && !garder.some((x) => x.gemId === rem)) {
          out.push({ groupe: groupe(), etat: 'remplacee', avant: nom05(gem.gemId), apres: rd.name, gemId: rem });
          garder.push({ ...gem, gemId: rem });
        } else {
          out.push({ groupe: groupe(), etat: 'supprimee', avant: nom05(gem.gemId), ...(rd ? { proche: rd.name } : {}) });
        }
        continue;
      }
      garder.push(gem);
      if (e && (norm(e[0]) !== norm(gd.name) || norm(e[1]) !== norm(gd.nameEn))) {
        out.push({ groupe: groupe(), etat: 'renommee', avant: e[0], apres: gd.name, gemId: gd.id });
      }
      if (gd.obtention === 'indisponible' && !gemmeAMonstre(gd.id)) out.push({ groupe: groupe(), etat: 'plusObtenable', avant: gd.name, gemId: gd.id });
    }
    s.gems = garder;
  }
  return out;
}

// --------------------------------------------------------------------------------------------- objets

const RARETE_TEXTE = {
  en: { NORMAL: 'Normal', MAGIC: 'Magic', RARE: 'Rare', UNIQUE: 'Unique' },
  fr: { NORMAL: 'Normal', MAGIC: 'Magique', RARE: 'Rare', UNIQUE: 'Unique' },
};

/** Texte « copié en jeu » d'un objet 0.5 (lignes de texte), dans la langue où il a le plus de lignes. */
export function texteObjet05(it, table) {
  const nb = (a) => (Array.isArray(a) ? a.length : 0);
  const lang = nb(it.explicits) + nb(it.implicits) >= nb(it.explicitsFr) + nb(it.implicitsFr) && (it.baseEn || it.nameEn) ? 'en' : 'fr';
  const en = lang === 'en';
  const renommes = { base: null, unique: null };
  let nom = en ? it.nameEn || it.name : it.name || it.nameEn;
  let base = en ? it.baseEn || it.base : it.base || it.baseEn;
  // les renommages de Path of Building sont en anglais : on les applique au nom anglais, même pour un texte français
  const baseEn = it.baseEn || null;
  if (baseEn && table?.basesRenommees?.[baseEn]) {
    renommes.base = [baseEn, table.basesRenommees[baseEn]];
    if (en) base = renommes.base[1];
  }
  const uniqueEn = it.rarity === 'UNIQUE' ? it.nameEn || it.name : null;
  if (uniqueEn && table?.uniquesRenommes?.[uniqueEn]) {
    renommes.unique = [uniqueEn, table.uniquesRenommes[uniqueEn]];
    if (en) nom = renommes.unique[1];
  }
  const rarete = RARETE_TEXTE[lang][it.rarity] || 'Rare';
  const l = [`${en ? 'Rarity' : 'Rareté'}: ${rarete}`];
  if (it.rarity === 'RARE' || it.rarity === 'UNIQUE') l.push(nom || base, base);
  else l.push(base || nom); // objet magique : son nom vient de ses affixes, la base suffit
  const q = Number(it.quality ?? it.qualite);
  if (q) l.push('--------', `${en ? 'Quality' : 'Qualité'}: +${q}%`);
  // plages de l'outil 0.5 : « (6—9) » → « (6-9) », comme dans le jeu
  const pick = (fr, eng) => ((en ? eng : fr) || []).map((x) => String(x).replace(/(\d)\s*[—–]\s*(-?\d)/g, '$1-$2'));
  const implicites = pick(it.implicitsFr, it.implicits);
  const runes = pick(it.socketedFr, it.socketed);
  const affixes = pick(it.explicitsFr, it.explicits);
  if (implicites.length) l.push('--------', ...implicites.map((x) => `${x} (implicit)`));
  if (runes.length) l.push('--------', ...runes.map((x) => `${x} (rune)`));
  if (affixes.length) l.push('--------', ...affixes);
  if (it.corrupted || it.corrompu) l.push('--------', en ? 'Corrupted' : 'Corrompu');
  // texte anglais : la ligne française de l'outil 0.5 pour chaque ligne (affichage des lignes non reconnues)
  const versFr = new Map();
  if (en) {
    for (const [a, b] of [[it.implicits, it.implicitsFr], [it.explicits, it.explicitsFr], [it.socketed, it.socketedFr]]) {
      if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) a.forEach((x, i) => versFr.set(norm(sansPlagesCopiees(x)), b[i]));
    }
  }
  return { texte: l.join('\n'), lang, renommes, implicites, versFr };
}

const NOMBRES = /[+-]?\d+(?:\.\d+)?/g;
const nombresDe = (t) => (String(t).match(NOMBRES) || []).map(Number);

/**
 * Ligne d'affixe que la 1.0 ne reconnaît pas parce que sa valeur sort des nouvelles plages (« Adds 15 to 330 » alors
 * que le meilleur Palier va jusqu'à 328) : même texte qu'un affixe possible sur la base → valeurs ramenées dans la
 * plage du Palier le plus proche. Renvoie { id, valeurs, texte } ou null.
 */
function rattraperLigne(o, base, ligne, lang, prises) {
  const t = sansPlagesCopiees(ligne);
  const sq = squelette(t);
  const cible = nombresDe(t);
  if (!cible.length) return null;
  let meilleur = null;
  for (const m of affixesPossibles(base, o.modsListe)) {
    if ((m.familles || []).some((x) => prises.has(x))) continue;
    const txt = lang === 'en' ? m.texte?.en : m.texte?.fr;
    if (txt?.length !== 1 || squelette(txt[0]) !== sq) continue;
    const bas = nombresDe(lignesMod(o, m, m.stats.map(([, a, b]) => Math.min(a, b)), lang)[0]);
    const haut = nombresDe(lignesMod(o, m, m.stats.map(([, a, b]) => Math.max(a, b)), lang)[0]);
    if (bas.length !== cible.length || haut.length !== cible.length) continue;
    const ecart = cible.reduce((e, x, k) => e + Math.max(0, Math.min(bas[k], haut[k]) - x, x - Math.max(bas[k], haut[k])) / (Math.abs(x) || 1), 0);
    if (!meilleur || ecart < meilleur.ecart || (ecart === meilleur.ecart && m.niveau > meilleur.m.niveau)) meilleur = { m, ecart, bas, haut };
  }
  if (!meilleur) return null;
  const { m, bas, haut } = meilleur;
  let k = 0;
  const ramenee = t.replace(NOMBRES, (x) => {
    const i = k++;
    const v = Math.min(Math.max(Number(x), Math.min(bas[i], haut[i])), Math.max(bas[i], haut[i]));
    return (x.startsWith('+') && v >= 0 ? '+' : '') + String(v);
  });
  const valeurs = valeursDepuisLignes(o, m, [ramenee], lang);
  return valeurs ? { id: m.id, valeurs, texte: lignesMod(o, m, valeurs, 'fr')[0] } : null;
}

/** Complète un objet converti : implicites de la base, lignes rattrapées. Renvoie les notes du rapport. */
function completerObjet(o, objet, implicites05, lang, versFr = new Map()) {
  const notes = {};
  const base = o.bases.get(objet.baseId);
  const memes = (a, b) => norm(sansPlagesCopiees(a)) === norm(sansPlagesCopiees(b));
  let inconnues = [...(objet.inconnues || [])];
  // implicites de la base absents de la copie (texte 0.5 différent) : ceux de la 1.0
  // (la lecture du texte remet déjà ceux qui ne s'écrivent pas, comme les Dégâts de Foudre de base d'une arme)
  if (!objet.uniqueId && base?.implicites?.length && objet.implicites.every((x) => !o.mods.get(x.id)?.texte?.en?.length)) {
    objet.implicites = base.implicites.map((id) => ({ id }));
    const avant = inconnues.length;
    inconnues = inconnues.filter((l) => !implicites05.some((x) => memes(x, l)));
    if (inconnues.length < avant || implicites05.length) notes.implicitesBase = true;
  }
  if (!objet.uniqueId && base) {
    const prises = new Set(objet.mods.flatMap((l) => o.mods.get(l.id)?.familles || []));
    const reste = [];
    for (const l of inconnues) {
      const r = implicites05.some((x) => memes(x, l)) ? null : rattraperLigne(o, base, l, lang, prises);
      if (!r) {
        reste.push(l);
        continue;
      }
      objet.mods.push({ id: r.id, valeurs: r.valeurs });
      for (const x of o.mods.get(r.id)?.familles || []) prises.add(x);
      (notes.ramenees ||= []).push([versFr.get(norm(sansPlagesCopiees(l))) || l, r.texte]);
    }
    inconnues = reste;
  }
  // unique : ses lignes viennent toujours de sa définition 1.0 ; une ligne 0.5 qui n'y figure pas (même à quelques
  // mots près : « du Taux » / « de Taux ») n'est pas recopiée, seulement signalée
  if (objet.uniqueId && inconnues.length) {
    const u = o.uniques.get(objet.uniqueId);
    const souple = (t) => squelette(sansPlagesCopiees(t)).replace(/\b(de|du|des|d'|la|le|les|l'|a|au|aux|the|of|to)\b/g, ' ').replace(/[^\p{L}#%+]+/gu, ' ').trim();
    const connues = new Set([...(u?.implicites || []), ...(u?.mods || [])].flatMap((l) => [...(l.texte?.fr || []), ...(l.texte?.en || [])]).map(souple));
    const absentes = inconnues.filter((l) => !connues.has(souple(l)));
    if (absentes.length) notes.absentesUnique = absentes;
    inconnues = [];
  }
  inconnues = inconnues.map((l) => versFr.get(norm(sansPlagesCopiees(l))) || l);
  if (inconnues.length) objet.inconnues = inconnues;
  else delete objet.inconnues;
  finaliserObjet(o, objet);
  notes.inconnues = inconnues;
  return notes;
}

function migrerObjets(build, data, table) {
  const out = [];
  if (!data.objets) return out;
  for (const [slot, it] of Object.entries(build.items || {})) {
    if (!it || it.v) continue; // déjà un objet 1.0
    const avant = it.name || it.nameEn || it.base || it.baseEn || slot;
    const ligne = { emplacement: slot, emplacementNom: SLOT_LABEL[slot] || slot, avant };
    try {
      const { texte, renommes, implicites, lang, versFr } = texteObjet05(it, table);
      const r = lireTexteObjet(data.objets, texte);
      const notes = completerObjet(data.objets, r.objet, implicites, lang, versFr);
      build.items[slot] = r.objet;
      Object.assign(ligne, { etat: 'converti', apres: r.objet.name });
      if (renommes.base && r.objet.baseEn === renommes.base[1]) ligne.baseRenommee = [it.base || renommes.base[0], r.objet.base];
      if (renommes.unique && r.objet.uniqueId) ligne.uniqueRenomme = [it.name || renommes.unique[0], r.objet.name];
      if (notes.inconnues.length) ligne.lignesInconnues = notes.inconnues;
      if (notes.ramenees) ligne.valeursRamenees = notes.ramenees;
      if (notes.implicitesBase) ligne.implicitesBase = true;
      if (notes.absentesUnique) ligne.absentesUnique = notes.absentesUnique;
      if (it.rarity === 'UNIQUE' && !r.objet.uniqueId) ligne.uniquePerdu = true;
    } catch (e) {
      // base inconnue en 1.0 : l'objet reste en lignes de texte, comme en 0.5
      Object.assign(ligne, { etat: 'garde', raison: String(e.message || e) });
    }
    out.push(ligne);
  }
  return out;
}

// --------------------------------------------------------------------------------------------- rapport

/** Le rapport contient-il quelque chose à lire ? (sinon : « rien n'a changé ») */
export function changementsMigration(m) {
  if (!m) return 0;
  const a = m.arbre || {};
  return (a.modifies?.length || 0) + (a.remplaces?.length || 0) + (a.retires?.length || 0) + (a.ajoutes?.length || 0) + (a.nonRelies?.length || 0) +
    (m.gemmes?.length || 0) + (m.objets || []).filter((o) => o.etat !== 'converti' || o.lignesInconnues || o.absentesUnique || o.valeursRamenees || o.baseRenommee || o.uniqueRenomme || o.uniquePerdu).length +
    (m.erreurs?.length || 0) + (m.ascendanceRetiree ? 1 : 0);
}

const pl = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;
const liste = (xs, f = (x) => `« ${x.nom} »`) => xs.map(f).join(', ');

/**
 * Rapport en lignes de texte (pour Claude et pour un affichage simple). Sans l'original 0.5.
 * @returns null si le build n'a pas été migré
 */
export function resumerMigration(m) {
  if (!m) return null;
  const l = [];
  const a = m.arbre;
  if (a) {
    l.push(`Passifs : ${pl(a.gardes + a.modifies.length, 'gardé')} sur ${a.gardes + a.modifies.length + a.remplaces.length + (a.passages?.length || 0) + a.retires.length} ; points de passif dépensés ${a.passifs.avant} → ${a.passifs.apres}.`);
    const imp = a.modifies.filter((x) => x.type !== 'normal');
    const petits = a.modifies.length - imp.length;
    if (imp.length) l.push(`Effet modifié en 1.0 : ${liste(imp)}.`);
    if (petits) l.push(`Effet modifié en 1.0 : ${pl(petits, 'Talent mineur', 'Talents mineurs')} (valeurs différentes).`);
    if (a.remplaces.length) l.push(`À replacer (un autre passif occupe leur place en 1.0) : ${liste(a.remplaces, (x) => `« ${x.nom} » (maintenant « ${x.apres} »)`)}.`);
    if (a.passages?.length) l.push(`Gardés comme passage (un autre passif occupe leur place en 1.0) : ${liste(a.passages, (x) => `« ${x.nom} » (maintenant « ${x.apres} »)`)}.`);
    if (a.retires.length) l.push(`À replacer (n'existent plus en 1.0) : ${liste(a.retires, (x) => `« ${x.nom} »${x.ailleurs ? ' (existe ailleurs dans l\'arbre)' : ''}`)}.`);
    if (a.ajoutes.length) l.push(`Ajoutés pour relier les passifs gardés : ${pl(a.ajoutes.length, 'passif')}${a.ajoutes.some((x) => x.type !== 'normal') ? ` dont ${liste(a.ajoutes.filter((x) => x.type !== 'normal'))}` : ''}.`);
    const loin = a.nonRelies.filter((x) => x.raison !== 'reserve');
    const reserves = a.nonRelies.filter((x) => x.raison === 'reserve');
    if (loin.length) l.push(`À replacer (plus reliés au reste de l'arbre en 1.0, sauf par un long détour) : ${liste(loin)}.`);
    if (reserves.length) l.push(`Retirés (réservés à une ascendance, ou débloqués par un passif d'ascendance non pris) : ${liste(reserves, (x) => `« ${x.nom} »${x.ascendance ? ` (${x.ascendance})` : ''}`)}.`);
  }
  if (m.ascendanceRetiree) l.push(`Ascendance retirée (inconnue pour cette classe en 1.0) : ${m.ascendanceRetiree}.`);
  // une même gemme dans plusieurs groupes : une seule ligne
  const gemmes = new Map();
  for (const g of m.gemmes || []) {
    const k = [g.etat, g.avant, g.apres, g.proche].join('|');
    if (!gemmes.has(k)) gemmes.set(k, { ...g, groupes: [] });
    if (g.groupe) gemmes.get(k).groupes.push(g.groupe);
  }
  for (const g of gemmes.values()) {
    const ou = g.groupes.length ? ` (${g.groupes.join(' ; ')})` : '';
    if (g.etat === 'renommee') l.push(`Gemme renommée : « ${g.avant} » s'appelle maintenant « ${g.apres} »${ou}.`);
    else if (g.etat === 'remplacee') l.push(`Gemme retirée du jeu : « ${g.avant} » remplacée par « ${g.apres} »${ou}.`);
    else if (g.etat === 'supprimee') l.push(`Gemme retirée du jeu : « ${g.avant} » enlevée${g.proche ? ` (la plus proche : « ${g.proche} »)` : ''}${ou}.`);
    else if (g.etat === 'plusObtenable') l.push(`Gemme qui ne se grave plus en 1.0 : « ${g.avant} »${ou}.`);
  }
  for (const o of m.objets || []) {
    const ou = `${o.emplacementNom} : `;
    if (o.etat === 'garde') l.push(`${ou}« ${o.avant} » gardé tel quel (base inconnue en 1.0).`);
    else {
      if (o.baseRenommee) l.push(`${ou}base renommée « ${o.baseRenommee[0]} » → « ${o.baseRenommee[1]} ».`);
      if (o.uniqueRenomme) l.push(`${ou}unique renommé « ${o.uniqueRenomme[0]} » → « ${o.uniqueRenomme[1]} ».`);
      if (o.uniquePerdu) l.push(`${ou}unique « ${o.avant} » introuvable en 1.0, gardé comme objet rare.`);
      if (o.absentesUnique?.length) l.push(`${ou}« ${o.apres} » n'a plus ces lignes en 1.0 : ${o.absentesUnique.map((x) => `« ${x} »`).join(', ')}.`);
      if (o.valeursRamenees?.length) l.push(`${ou}valeurs ramenées dans les plages de la 1.0 : ${o.valeursRamenees.map(([a, b]) => `« ${a} » → « ${b} »`).join(', ')}.`);
      if (o.lignesInconnues?.length) l.push(`${ou}${pl(o.lignesInconnues.length, 'ligne non reconnue', 'lignes non reconnues')} en 1.0 (${o.lignesInconnues.length > 1 ? 'gardées' : 'gardée'} en texte, sans effet calculé) : ${o.lignesInconnues.map((x) => `« ${x} »`).join(', ')}.`);
    }
  }
  if (a?.sansRecompensesQuete) l.push('Nouveau en 1.0 : les récompenses de quête de la campagne (Esprit, résistances, Vie…) se prennent sur l\'arbre passif, sans dépenser de point : à ajouter selon votre avancée.');
  for (const e of m.erreurs || []) l.push(`Étape non migrée (${e}).`);
  if (!changementsMigration(m)) l.push('Rien d\'autre n\'a changé.');
  return { depuis: m.depuis, vers: m.vers, le: m.le, vu: !!m.vu, lignes: l };
}
