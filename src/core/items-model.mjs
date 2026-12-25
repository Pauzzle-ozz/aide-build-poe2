// Modèle d'objet 1.0 (session S6) : un objet est enregistré EN STRUCTURE — base, rareté, affixes par identifiant
// du jeu avec leurs valeurs, runes… — et ses textes (FR et EN) sont recalculés depuis les données du jeu
// (data/bases.json, mods.json, stat-texts.json, socketables.json, uniques.json).
// Les anciens objets (outil 0.5 : des lignes de texte, sans `v`) restent lus tels quels.
//
// Objet (v: 2) :
//   { v, rarity: 'NORMAL'|'MAGIC'|'RARE'|'UNIQUE', baseId, uniqueId?, variante?, nom? (nom choisi d'un rare),
//     niveauObjet?, qualite?, implicites: [{ id, valeurs? }], mods: [{ id, valeurs?, genre?, fracture?, profane? }],
//     runes: [idAugmentation], chasses?, lignesRunes?: { fr, en } (texte copié quand les runes sont inconnues),
//     proprietesCopiees?: { fr|en: [...] }, inconnues?: [lignes], corrompu?, reflete?, sanctifie?, nonIdentifie?,
//     octroi? (gemme choisie quand la base peut octroyer plusieurs aptitudes, voir octroiDeBase),
//     instilles?: [numéros des Talents éminents instillés] (instillation.mjs),
//     fissure?,  + champs calculés (finaliserObjet) : name, nameEn, base, baseEn, classFr, classEn, iconUrl,
//     properties, propertiesEn, requirements, requirementsEn, implicitsFr, implicits, explicitsFr, explicits,
//     socketedFr, socketed }
// valeurs = valeurs des stats du jeu dans l'ordre de mod.stats (ex. Vol de vie en ‱ : 644 = 6,44 %) ; absentes =
// plages affichées « (85-109) ».
//
// Sans module Node : utilisé par le serveur local, le navigateur (version en ligne) et les outils MCP.
import { affixesPossibles, paliers, nomAccorde, nomMagique, decrireStatsObjet, statsDuMod, niveauRequis, DOMAINES } from './items-logic.mjs';
import { norm } from './text.mjs';
import { ARMES_ECUYER } from './ecuyer.mjs';
import { indexerInstillables, instillesDe, placesInstillation, talentDeLigne, texteInstille } from './instillation.mjs';

export const VERSION_OBJET = 2;
export const LANGUE = { fr: 'French', en: 'English' };
const RARETE_DONNEES = { NORMAL: 'normal', MAGIC: 'magic', RARE: 'rare', UNIQUE: 'unique' };
export const RARETES = Object.keys(RARETE_DONNEES);

// ---------------------------------------------------------------------------------------------------------
// Index des données
// ---------------------------------------------------------------------------------------------------------

/** Index des fichiers d'objets 1.0 (une fois au chargement). */
export function indexerObjets10({ bases, mods, statTexts, socketables, uniques, artisanat = { objets: [] }, obtention = null, ameliorations = null, tree = null }) {
  const o = {
    classesListe: bases.classes,
    classes: new Map(bases.classes.map((c) => [c.id, c])),
    basesListe: bases.bases,
    bases: new Map(bases.bases.map((b) => [b.id, b])),
    raretes: bases.raretes,
    libelles: bases.libelles,
    modsListe: mods.mods,
    mods: new Map(mods.mods.map((m) => [m.id, m])),
    etiquettes: mods.etiquettes,
    statTexts,
    augmentationsListe: socketables.augmentations,
    augmentations: new Map(socketables.augmentations.map((a) => [a.id, a])),
    categoriesAug: new Map(socketables.categories.map((c) => [c.id, c])),
    typesAug: socketables.types,
    uniquesListe: uniques.uniques,
    uniques: new Map(uniques.uniques.map((u) => [u.id, u])),
    artisanatListe: artisanat.objets,
    artisanat: new Map(artisanat.objets.map((a) => [a.id, a])),
    instillation: artisanat.instillation || null, // Émotions liquides des recettes, avec leur nom court
    instillables: indexerInstillables(tree, artisanat), // Talents éminents qu'on peut instiller (instillation.mjs)
    obtention, // comment obtenir chaque objet (obtention.mjs)
    ameliorations, // Uniques à améliorer (ameliorations.mjs)
    basesParNom: new Map(),
    uniquesParNom: new Map(),
    augParNom: new Map(),
    _paliers: new Map(),
    _squelettes: {},
  };
  // à nom égal, une base proposée (non cachée) passe avant les autres
  for (const b of [...bases.bases].sort((a, c) => (c.cachee ? 1 : 0) - (a.cachee ? 1 : 0))) {
    for (const n of [b.nom.fr, b.nom.en]) o.basesParNom.set(norm(n), b);
  }
  for (const u of uniques.uniques) for (const n of [u.nom.fr, u.nom.en]) if (!o.uniquesParNom.has(norm(n))) o.uniquesParNom.set(norm(n), u);
  for (const a of socketables.augmentations) for (const n of [a.nom.fr, a.nom.en]) o.augParNom.set(norm(n), a);
  return o;
}

const txt = (o, lang) => o.libelles[LANGUE[lang] || 'French'].textes;
/** Texte dans une langue : 'fr' (affiché par l'outil), 'en', ou 'client' (client français : anglais s'il n'est pas traduit). */
const pick = (v, lang) => (v ? (lang === 'en' ? v.en : (lang === 'client' && v.client) || (v.fr ?? v.en)) : null);

/** Paliers des affixes possibles sur une base (mis en cache). */
export function paliersBase(o, base) {
  if (!o._paliers.has(base.id)) o._paliers.set(base.id, paliers(affixesPossibles(base, o.modsListe)));
  return o._paliers.get(base.id);
}

// ---------------------------------------------------------------------------------------------------------
// Emplacements
// ---------------------------------------------------------------------------------------------------------

const ARMES = ['Weapon 1', 'Weapon 1 Swap', 'Weapon 1 Set 3'];
const SECONDAIRES = ['Weapon 2', 'Weapon 2 Swap', 'Weapon 2 Set 3'];
const PAR_INVENTAIRE = {
  Helm: ['Helmet'], BodyArmour: ['Body Armour'], Gloves: ['Gloves'], Boots: ['Boots'], Amulet: ['Amulet'],
  Ring: ['Ring 1', 'Ring 2', 'Ring 3'], Belt: ['Belt'], Offhand: SECONDAIRES,
  IncursionArm: ['Arm 1', 'Arm 2'], IncursionLeg: ['Leg 1', 'Leg 2'], AssassinCoins: ["Prospero's Coin 1", "Prospero's Coin 2"],
};
// l'Écuyer du Chevalier : ses emplacements viennent toujours après ceux du personnage
const SUR_ECUYER = { Helm: 'Squire Helmet', BodyArmour: 'Squire Body Armour', Gloves: 'Squire Gloves', Boots: 'Squire Boots', Offhand: 'Squire Weapon 2' };
const CHARMES = ['Charm 1', 'Charm 2', 'Charm 3', 'Charm 4', 'Charm 5', 'Charm 6'];

/** Emplacements où une base peut aller (identifiants des emplacements, comme Path of Building). */
export function emplacementsBase(o, base) {
  const c = o.classes.get(base.classe);
  if (!c) return [];
  if (c.id === 'LifeFlask') return ['Flask 1'];
  if (c.id === 'ManaFlask') return ['Flask 2'];
  if (c.id === 'UtilityFlask') return CHARMES;
  if (c.inventaire === 'Weapon') {
    const uneMain = base.etiquettes.includes('onehand');
    const ecuyer = ARMES_ECUYER.includes(c.id) ? ['Squire Weapon 1', ...(uneMain ? ['Squire Weapon 2'] : [])] : [];
    return [...ARMES, ...(uneMain ? SECONDAIRES : []), ...ecuyer];
  }
  const ecuyer = c.id !== 'Quiver' && SUR_ECUYER[c.inventaire];
  return [...(PAR_INVENTAIRE[c.inventaire] || []), ...(ecuyer ? [ecuyer] : [])];
}

/** Même emplacement pour les trois Ensembles d'armes (« Weapon 1 Swap » → « Weapon 1 »). */
export const emplacementDeBase = (slot) => String(slot).replace(/ (Swap|Set 3)$/, '');

/** La base va-t-elle dans cet emplacement ? (joyaux : toute Châsse de Joyau ; ses règles sont dans joyaux.mjs) */
export const baseVaDans = (o, base, slot) => (base.classe === 'Jewel' ? /(^| )Jewel (Socket )?\d+$/.test(slot) : emplacementsBase(o, base).includes(slot));

// ---------------------------------------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------------------------------------

/** Valeur par défaut d'un affixe ajouté : le haut de chaque plage telle qu'on la lit (« (10-15)% de Réduction », de −10 à −15 : 15). */
export const valeursMax = (mod) => (mod.stats || []).map(([, min, max]) => (Math.max(min, max) <= 0 ? Math.min(min, max) : Math.max(min, max)));

/**
 * Crée un objet 1.0 en structure, avec ses textes calculés.
 * spec = { baseId | uniqueId, rarity, nom, niveauObjet, qualite, implicites, mods: [{ id, valeurs }], runes, … }
 */
export function creerObjet(o, spec) {
  const u = spec.uniqueId ? o.uniques.get(spec.uniqueId) : null;
  if (spec.uniqueId && !u) throw new Error(`Unique inconnu : ${spec.uniqueId}`);
  const base = o.bases.get(u ? u.base : spec.baseId);
  if (!base) throw new Error(`Base inconnue : ${spec.baseId}`);
  const rarity = u ? 'UNIQUE' : String(spec.rarity || (spec.mods?.length > 2 ? 'RARE' : spec.mods?.length ? 'MAGIC' : 'NORMAL')).toUpperCase();
  if (!RARETES.includes(rarity)) throw new Error(`Rareté inconnue : ${spec.rarity}`);
  const item = { v: VERSION_OBJET, rarity, baseId: base.id };
  if (u) {
    item.uniqueId = u.id;
    const versions = variantesDe(u, spec.variante);
    if (versions) item.variante = nbVariantes(u) === 1 ? versions[0] : versions.slice(0, nbVariantes(u));
  }
  if (spec.nom && rarity === 'RARE') item.nom = String(spec.nom).slice(0, 80);
  for (const k of ['niveauObjet', 'qualite', 'chasses']) if (spec[k] != null && spec[k] !== '') item[k] = Math.max(0, Math.round(Number(spec[k]) || 0));
  item.implicites = (spec.implicites ?? (u ? [] : (base.implicites || []).map((id) => ({ id })))).map(normaliserLigne(o, u));
  item.mods = (spec.mods || []).map(normaliserLigne(o, u));
  item.runes = (spec.runes || []).filter((id) => o.augmentations.has(id));
  for (const k of ['corrompu', 'reflete', 'sanctifie', 'nonIdentifie', 'fissure']) if (spec[k]) item[k] = true;
  for (const k of ['lignesRunes', 'proprietesCopiees', 'statsRunes']) if (spec[k]) item[k] = spec[k];
  if (spec.inconnues?.length) item.inconnues = spec.inconnues;
  if (spec.instilles?.length) item.instilles = [...new Set(spec.instilles.map(Number))];
  if (!u && base.aptitudes?.length > 1 && base.aptitudes.includes(spec.octroi)) item.octroi = spec.octroi;
  return finaliserObjet(o, item);
}

/** Ligne { id, valeurs } vérifiée : mod du jeu, ou ligne propre à l'unique (ses mods ne sont pas dans mods.json). */
const normaliserLigne = (o, u = null) => (l) => {
  const ligne = typeof l === 'string' ? { id: l } : { ...l };
  const lu = u ? [...(u.implicites || []), ...(u.mods || [])].find((x) => x.mod === ligne.id && x.stats?.length) : null;
  const mod = lu ? { stats: lu.stats } : o.mods.get(ligne.id);
  if (!mod) throw new Error(`Modificateur inconnu : ${ligne.id}`);
  if (Array.isArray(ligne.valeurs)) {
    ligne.valeurs = mod.stats.map(([, min, max], i) => {
      const v = Number(ligne.valeurs[i]);
      return Number.isFinite(v) ? Math.round(v) : Math.max(min, max);
    });
  } else delete ligne.valeurs;
  return ligne;
};

/** Recalcule les textes et champs d'affichage d'un objet 1.0 (à appeler après chaque modification). */
export function finaliserObjet(o, item) {
  if (item?.v !== VERSION_OBJET) return item;
  reconnaitreInstilles(o, item);
  const fr = decrireObjet(o, item, 'fr');
  const en = decrireObjet(o, item, 'en');
  if (!fr) return item;
  const lignes = (d, k) => d[k].flatMap((x) => x.lignes);
  Object.assign(item, {
    name: fr.nom,
    nameEn: en.nom,
    base: fr.base,
    baseEn: en.base,
    classe: fr.classeId,
    classFr: fr.classe,
    classEn: en.classe,
    iconUrl: fr.icone,
    properties: fr.proprietes.map((p) => p.texte),
    propertiesEn: en.proprietes.map((p) => p.texte),
    requirements: fr.prerequis ? [fr.prerequis] : [],
    requirementsEn: en.prerequis ? [en.prerequis] : [],
    implicitsFr: lignes(fr, 'implicites'),
    implicits: lignes({ implicites: en.implicites.filter((x) => !x.aChoisir) }, 'implicites'), // Path of Building lit ces lignes
    explicitsFr: lignes(fr, 'affixes'),
    explicits: lignes(en, 'affixes'),
    socketedFr: fr.runes,
    socketed: en.runes,
    runesFr: fr.runesConnues.map((r) => r.nom),
    runesEn: en.runesConnues.map((r) => r.nom),
    itemClass: fr.classeId,
  });
  // Path of Building veut l'effet des runes sans son Augmentation, et le nombre de Châsses d'un unique
  const brutes = item.runes?.length ? lignesRunes(o, item.runes.map((id) => o.augmentations.get(id)), reglesChasses(o, item), 'en', { brut: true }) : en.runes;
  delete item.pob;
  if (fr.chasses !== (item.chasses || 0) || brutes.join() !== en.runes.join() || fr.chassesJoyau) item.pob = { chasses: fr.chasses, socketed: brutes, ...(fr.chassesJoyau ? { joyaux: fr.chassesJoyau } : {}) };
  if (fr.inconnues.length) item.explicitsFr.push(...fr.inconnues);
  if (fr.instilles.length) Object.assign(item, { instillesFr: fr.instilles, instillesEn: en.instilles });
  else for (const k of ['instillesFr', 'instillesEn']) delete item[k];
  if (item.corrompu) item.corrupted = true;
  return item;
}

// ---------------------------------------------------------------------------------------------------------
// Affichage
// ---------------------------------------------------------------------------------------------------------

/** « Les Talents Mineurs dans le Rayon octroient également … » : effet d'un joyau « perdu dans le temps » (mod.passifs). */
export function ligneRayon(o, passifs, texte, lang = 'fr') {
  const T = txt(o, lang);
  return (passifs === 'eminents' ? T.rayonEminents : T.rayonMineurs).replace('{0}', () => texte);
}

/**
 * Aptitude qu'octroie la base d'un objet (baguette, bâton, sceptre…) : { aptitude: gemme, texte: { fr, en }, maison }, ou null.
 * Trois amulettes en proposent plusieurs : item.octroi dit laquelle est tombée ; tant qu'on ne le sait pas, aptitude vaut null.
 * Un unique a la sienne dans ses propres lignes.
 */
export function octroiDeBase(o, item) {
  const base = item.uniqueId ? null : o.bases.get(item.baseId);
  if (!base?.octroie) return null;
  const nb = base.aptitudes.length;
  const i = nb > 1 ? base.aptitudes.indexOf(item.octroi) : 0;
  if (i < 0) return { aptitude: null, texte: { fr: [`Octroie une Aptitude, parmi ${nb} possibles`], en: [`Grants one of ${nb} possible Skills`] }, maison: false };
  return { aptitude: base.aptitudes[i], texte: { fr: [base.octroie.fr[i]], en: [base.octroie.en[i]] }, maison: !!base.octroie.maison };
}
/** Nom de l'aptitude dans « Octroie l'Aptitude : Niveau (1-20) Trait de chaos ». */
export const nomOctroi = (ligne) => ligne.replace(/^[^:]*:\s*((Niveau|Level) \S+\s+)?/, '');
const LIGNE_OCTROI = /^(Octroie l'Aptitude|Grants Skill)\s*:/i;

/** Lignes affichées d'un mod (valeurs choisies, sinon plages) ; texte du jeu gardé quand rien ne change. */
export function lignesMod(o, mod, valeurs, lang = 'fr') {
  if (!valeurs) return [...(pick(mod.texte, lang) || [])];
  const r = decrireStatsObjet(o.statTexts, statsDuMod(mod, valeurs), { langue: LANGUE[lang] || LANGUE.fr, client: lang === 'client' });
  return r.lignes.map((l) => (mod.passifs ? ligneRayon(o, mod.passifs, l.texte, lang) : l.texte));
}

/** Lignes d'une ligne d'unique (avec ses plages propres, parfois plus étroites que celles du mod). */
function lignesUnique(o, ligne, valeurs, lang) {
  if (!valeurs || !ligne.stats?.length || ligne.aptitude) return [...(pick(ligne.texte, lang) || [])];
  return lignesMod(o, { stats: ligne.stats }, valeurs, lang);
}

/** Mods d'un unique qui ne sont pas à lui (effet de corruption) : [{ id, valeurs }]. */
export function modsAjoutes(o, u, item) {
  const siens = new Set([...(u.implicites || []), ...(u.mods || [])].map((l) => l.mod));
  return (item.mods || []).filter((l) => !siens.has(l.id) && o.mods.has(l.id));
}

/** Version toujours présente d'un unique qui en a plusieurs à la fois (« Actuelle », sur Morior Invictus). */
const versionFixe = (u) => (u?.variantesSimultanees > 1 ? u.variantes.findIndex((x) => x.en === 'Current') + 1 : 0);

/** Nombre de versions à choisir sur un unique : 0 (une seule existe), 1, ou plusieurs à la fois (Morior Invictus, Sang de mage…). */
export const nbVariantes = (u) => (u?.variantes?.length > 1 ? (u.variantesSimultanees || 1) - (versionFixe(u) ? 1 : 0) : 0);

/**
 * Versions d'un unique qui s'appliquent (numérotées à partir de 1) : celles choisies d'abord, complétées par des valeurs
 * par défaut réparties dans la liste, puis la version toujours présente. null : l'unique n'a qu'une version.
 */
export function variantesDe(u, choix) {
  const nb = nbVariantes(u);
  if (!nb) return null;
  const fixe = versionFixe(u);
  const libres = u.variantes.map((_, i) => i + 1).filter((i) => i !== fixe);
  const voulues = [choix ?? []].flat().map(Number).filter((x) => libres.includes(x));
  const out = [...new Set(voulues)].slice(0, nb);
  for (let i = out.length; i < nb; i++) out.push([libres[Math.floor((i * libres.length) / nb)], ...libres].find((x) => !out.includes(x)));
  return fixe ? [...out, fixe] : out;
}

/** Une ligne d'unique existe-t-elle dans ces versions (variantesDe) ? */
export const ligneVisible = (ligne, versions) => !ligne.variantes || !versions || ligne.variantes.some((v) => versions.includes(v));

/**
 * Châsses d'Augmentation qu'un unique a toujours : « S S S » (« J » : Châsse de Joyau, voir joyaux.mjs), ou la ligne
 * « Possède 4 Châsses d'Augmentation ».
 */
export const chassesUnique = (u) => (u?.chasses?.match(/S/g) || []).length || Math.max(0, ...(u?.mods || []).map((l) => Number(/^Has (\d+) Augment Sockets$/.exec(l.texte?.en?.[0] || '')?.[1]) || 0));

/**
 * Infobulle d'un objet 1.0, dans une langue : en-tête, propriétés (valeurs locales calculées), prérequis,
 * implicites, affixes (avec nom, Palier et étiquettes), runes, états. null si la base n'existe plus.
 */
export function decrireObjet(o, item, lang = 'fr', { lies = false } = {}) {
  const base = o.bases.get(item.baseId);
  if (!base) return null;
  const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
  const classe = o.classes.get(base.classe);
  const T = txt(o, lang);
  const genre = base.genre;
  const nomBase = pick(base.nom, lang);

  // implicites et affixes
  const implicites = [];
  const affixes = [];
  const modsCalcul = []; // [mod, valeurs] pour les propriétés locales et le niveau requis
  const versions = variantesDe(u, item.variante);
  const octroi = octroiDeBase(o, item);
  if (u) {
    // base changée tant que l'objet est équipé (poings.mjs) : ses implicites s'ajoutent
    if (base.id !== u.base) for (const id of base.implicites || []) implicites.push({ lignes: lignesMod(o, o.mods.get(id), null, lang), mod: id, maison: null });
    const valeursDe = new Map((item.mods || []).concat(item.implicites || []).filter((l) => l.valeurs).map((l) => [l.id, l.valeurs]));
    for (const [liste, sortie] of [[u.implicites, implicites], [u.mods, affixes]]) {
      for (const l of liste || []) {
        if (!ligneVisible(l, versions)) continue;
        const vals = l.mod ? valeursDe.get(l.mod) : null;
        const lignes = lignesUnique(o, l, vals, lang);
        if (lignes.length) sortie.push({ lignes, mod: l.mod || null, fracture: !!l.fracture, profane: !!l.profane, unique: sortie === affixes, maison: l.maison ? ['effets'] : null });
        if (l.stats?.length) modsCalcul.push([{ stats: l.stats, niveau: l.niveau }, vals]);
      }
    }
    for (const l of modsAjoutes(o, u, item)) {
      const mod = o.mods.get(l.id);
      affixes.push({ lignes: lignesMod(o, mod, l.valeurs, lang), mod: mod.id, genre: mod.genre, etiquettes: (mod.etiquettes || []).map((e) => pick(o.etiquettes[e], lang) || e), maison: mod.maison || null, frManquant: !!mod.frManquant });
      modsCalcul.push([mod, l.valeurs]);
    }
  } else {
    for (const l of item.implicites || []) {
      const mod = o.mods.get(l.id);
      if (!mod) continue;
      implicites.push({ lignes: lignesMod(o, mod, l.valeurs, lang), mod: mod.id, maison: mod.maison || null });
      modsCalcul.push([mod, l.valeurs]);
    }
    // aptitude de la base : avant les autres implicites, après celles qui s'affichent par un implicite (Piège à éclats)
    if (octroi) implicites.splice(implicites.findLastIndex((x) => o.mods.get(x.mod)?.aptitude) + 1, 0, { lignes: [...pick(octroi.texte, lang)], mod: null, aptitude: octroi.aptitude, aChoisir: !octroi.aptitude, maison: octroi.maison ? ['effets'] : null });
    const pal = item.mods?.length ? paliersBase(o, base) : new Map();
    const ordre = { prefixe: 0, suffixe: 1, corruption: 2 };
    const tries = [...(item.mods || [])].map((l, i) => [l, i]).sort(([a, i], [b, j]) => {
      const ma = o.mods.get(a.id);
      const mb = o.mods.get(b.id);
      return (ordre[ma?.genre] ?? 3) - (ordre[mb?.genre] ?? 3) || i - j;
    });
    for (const [l] of tries) {
      const mod = o.mods.get(l.id);
      if (!mod) continue;
      const p = pal.get(mod.id);
      affixes.push({
        lignes: lignesMod(o, mod, l.valeurs, lang),
        mod: mod.id,
        genre: mod.genre,
        nom: mod.nom ? (lang === 'en' ? mod.nom.en : nomAccorde(mod.nom.fr, genre)) : null,
        palier: p?.palier ?? null,
        paliers: p?.nombre ?? null,
        etiquettes: (mod.etiquettes || []).map((e) => pick(o.etiquettes[e], lang) || e),
        fracture: !!l.fracture,
        profane: !!l.profane || mod.domaine === DOMAINES.profane,
        maison: mod.maison || null,
        frManquant: !!mod.frManquant,
      });
      modsCalcul.push([mod, l.valeurs]);
    }
  }

  // runes : effets de la catégorie de l'objet, additionnés comme en jeu
  const runes = [];
  let liees = [];
  let runesMaison = false;
  const augmentations = [];
  const regles = reglesChasses(o, item);
  for (const id of item.runes || []) {
    const a = o.augmentations.get(id);
    if (!a) continue;
    augmentations.push(a);
    const effet = effetRune(o, a, regles);
    if (a.maison?.includes('nom') || effet?.maison?.includes('effets')) runesMaison = true;
  }
  if (augmentations.length) {
    runes.push(...lignesRunes(o, augmentations, regles, lang));
    liees = decrireStatsObjet(o.statTexts, statsLiees(o, augmentations, regles, lies), { langue: LANGUE[lang] }).lignes.map((x) => x.texte);
    modsCalcul.push([{ stats: Object.entries(statsRunes(o, augmentations, regles)).map(([id, v]) => [id, v, v]) }, null, true]);
  }
  else if (item.statsRunes) {
    // runes connues seulement par leur effet additionné (texte copié en jeu)
    runes.push(...decrireStatsObjet(o.statTexts, item.statsRunes, { langue: LANGUE[lang] }).lignes.map((x) => x.texte));
    modsCalcul.push([{ stats: Object.entries(item.statsRunes).map(([id, v]) => [id, v, v]) }, null, true]);
  } else if (item.lignesRunes) runes.push(...(pick(item.lignesRunes, lang) || []));

  // nom
  let nom;
  if (u) nom = pick(u.nom, lang);
  else if (item.rarity === 'RARE') nom = item.nom || nomBase;
  else if (item.rarity === 'MAGIC') {
    const p = affixes.find((a) => a.genre === 'prefixe')?.nom;
    const s = affixes.find((a) => a.genre === 'suffixe')?.nom;
    nom = nomMagique(o.libelles, LANGUE[lang], nomBase, p, s);
  } else nom = nomBase;

  // propriétés reprises du texte copié (dans sa langue) quand notre calcul ne les retrouve pas
  const proprietes = item.proprietesCopiees?.[lang]
    ? item.proprietesCopiees[lang].map((texte) => ({ texte, copiee: true }))
    : proprietesObjet(o, base, modsCalcul, item.qualite || 0, lang);
  if (base.classe === 'Jewel') proprietes.push(...proprietesJoyau(o, base, u, modsCalcul, lang));

  // prérequis : niveau (base, 80 % du plus haut mod, Augmentations), attributs (réduction locale)
  const niv = u ? Math.max(u.niveauRequis || 1, base.niveauRequis || 1) : niveauRequis(base, modsCalcul.filter(([m]) => m.niveau).map(([m]) => m), augmentations);
  const somme = (id) => sommeStat(modsCalcul, id);
  const parAttribut = (f) => Object.fromEntries(Object.entries(ATTRIBUTS_STATS).map(([k, nom]) => [k, f(nom)]));
  const attributsRequis = Object.fromEntries(Object.entries(attributsDemandes(base.attributs, {
    sans: somme('local_no_attribute_requirements') > 0,
    plat: parAttribut((a) => somme(`local_${a}_requirement_+`)),
    inc: parAttribut((a) => somme('local_attribute_requirements_+%') + somme(`local_${a}_requirement_+%`)),
    converti: parAttribut((a) => somme(`local_requirements_%_to_convert_to_${a}`)),
  })).filter(([, v]) => v));
  const morceaux = [];
  if (niv > 1) morceaux.push(`${T.niveau} ${niv}`);
  for (const [k, v] of Object.entries(attributsRequis)) morceaux.push(`${v} ${T[k]}`);
  const prerequis = morceaux.length ? morceaux.join(', ') : null;

  // parties affichées qui ne viennent pas du français du jeu (traductions du projet)
  const lignesAffichees = [...implicites, ...affixes];
  const maison = lang !== 'fr' ? [] : [
    u?.maison?.includes('nom') && 'nom',
    base.maison?.includes('nom') && 'base',
    lignesAffichees.some((a) => a.maison?.includes('effets')) && 'effets',
    runesMaison && 'runes',
    liees.length > 0 && augmentationsLiees(o, augmentations, regles, lies).some((a) => effetsBruts(o, a, regles, 'liees').some((e) => e.maison?.includes('lies'))) && 'lies',
    item.rarity === 'MAGIC' && affixes.some((a) => a.maison?.includes('nom')) && 'affixes',
  ].filter(Boolean);

  const etats = [];
  if (item.fissure) etats.push(T.objetFissure);
  if (item.nonIdentifie) etats.push(T.nonIdentifie);
  if (item.corrompu) etats.push(T.corrompu);
  if (item.sanctifie) etats.push(T.sanctifie);
  if (item.reflete) etats.push(T.reflete);

  return {
    rarete: item.rarity,
    nom,
    base: nomBase,
    maison,
    affixesMaison: affixes.some((a) => a.maison?.includes('nom')),
    anglais: lang === 'fr' && !!(base.frManquant || u?.frManquant || lignesAffichees.some((a) => a.frManquant)),
    classeId: base.classe,
    classe: classe ? pick(classe.singulier, lang) : base.classe,
    icone: u?.icone || base.icone || null,
    qualite: item.qualite || 0,
    niveauObjet: item.niveauObjet || null,
    chasses: Math.max(item.chasses ?? chassesUnique(u), item.runes?.length || 0),
    chassesJoyau: (u?.chasses?.match(/J/g) || []).length,
    runesConnues: augmentations.map((a) => ({ id: a.id, nom: pick(a.nom, lang), icone: a.icone || null })),
    proprietes,
    prerequis,
    niveauRequis: niv,
    attributsRequis,
    instilles: instillesDe(o, item).map((id) => o.instillables.get(id)).filter(Boolean).map((t) => texteInstille(t, lang)),
    implicites,
    affixes,
    runes,
    liees,
    etats,
    // objet copié avant que l'outil lise l'aptitude de la base : la ligne est déjà dans les implicites
    inconnues: (item.inconnues || []).filter((l) => (!octroi || !LIGNE_OCTROI.test(l)) && !talentDeLigne(o, l)),
    textes: T,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Propriétés locales (formules de Path of Building, Classes/Item.lua ; qualité = multiplicateur à part)
// ---------------------------------------------------------------------------------------------------------

/** Somme d'une stat sur les mods (valeurs choisies, sinon { min, max } de la plage). */
function sommeStat(mods, id, borne = 'max') {
  let s = 0;
  for (const [mod, vals] of mods) {
    (mod.stats || []).forEach(([sid, min, max], i) => {
      if (sid !== id) return;
      s += vals?.[i] ?? (borne === 'min' ? Math.min(min, max) : Math.max(min, max));
    });
  }
  return s;
}

const ATTRIBUTS_STATS = { for: 'strength', dex: 'dexterity', int: 'intelligence' };

/**
 * Attributs qu'un objet demande : { for, dex, int }, une fois comptés ses effets sur ses propres prérequis (Classes/Item.lua).
 * plat, inc, converti : par attribut, l'ajout, l'Augmentation en %, et le % de tous les prérequis converti en cet attribut.
 */
export function attributsDemandes(base, { sans = false, plat = {}, inc = {}, converti = {} } = {}) {
  const cles = Object.keys(ATTRIBUTS_STATS);
  if (sans) return Object.fromEntries(cles.map((k) => [k, 0]));
  const total = cles.reduce((s, k) => s + (converti[k] || 0), 0);
  const part = (k) => (converti[k] || 0) / Math.max(100, total);
  return Object.fromEntries(cles.map((k) => {
    const autres = cles.filter((x) => x !== k);
    const propre = base?.[k] || 0;
    const v = propre * (1 - autres.reduce((s, x) => s + part(x), 0)) + part(k) * autres.reduce((s, x) => s + (base?.[x] || 0), 0) + (plat[k] || 0);
    return [k, Math.max(0, Math.floor(v * (1 + (inc[k] || 0) / 100) + 1e-9))];
  }));
}

const RAYONS_TEMPS = { fr: ['Petit', 'Moyen', 'Grand', 'Très grand'], en: ['Small', 'Medium', 'Large', 'Very Large'] };
/** « Rayon : Petit » et « Maximum de : 1 » d'un joyau. */
function proprietesJoyau(o, base, u, mods, lang) {
  const T = txt(o, lang);
  const l = lang === 'en' ? 'en' : 'fr';
  const rayon = base.implicites?.includes('JewelRadiusImplicit') ? RAYONS_TEMPS[l][Math.min(3, sommeStat(mods, 'local_jewel_display_radius_change'))] : pick(u?.rayon, lang);
  const out = [];
  if (u?.limite) out.push([T.limite, /historic/i.test(u.limite) ? T.limiteHistorique : String(u.limite)]);
  if (rayon) out.push([T.rayon, rayon]);
  return out.map(([libelle, valeur]) => ({ libelle, valeur, texte: `${libelle}: ${valeur}` }));
}

const ELEMENTS = [['feu', 'fire'], ['froid', 'cold'], ['foudre', 'lightning'], ['chaos', 'chaos']];
const arrondi = (x) => Math.floor(x + 0.5);
const deux = (x) => (Math.round(x * 100) / 100).toFixed(2);

function proprietesObjet(o, base, mods, qualite, lang) {
  const T = txt(o, lang);
  const out = [];
  const ligne = (libelle, mini, maxi, fmt = (x) => String(x), suffixe = '') => {
    const v = mini === maxi ? fmt(mini) + suffixe : `(${fmt(mini)}-${fmt(maxi)})${suffixe}`;
    out.push({ libelle, valeur: v, texte: `${libelle}: ${v}` });
  };
  const calc = (f) => [f('min'), f('max')];
  const S = (id, b) => sommeStat(mods, id, b);
  if (qualite) out.push({ libelle: T.qualite, valeur: `+${qualite}%`, texte: `${T.qualite}: +${qualite}%` });

  const a = base.arme;
  if (a) {
    // dégâts de base convertis par l'implicite caché « x % des dégâts de base sont de feu » (armes élémentaires)
    const conv = Object.fromEntries(ELEMENTS.map(([, en]) => [en, S(`local_weapon_implicit_hidden_%_base_damage_is_${en}`) / 100]));
    const partPhys = Math.max(0, 1 - Object.values(conv).reduce((x, y) => x + y, 0));
    const deg = (type, b, cote) => {
      const brut = type === 'physical' ? partPhys * a[cote] : conv[type] * a[cote];
      const plat = S(`local_${cote === 'min' ? 'minimum' : 'maximum'}_added_${type}_damage`, b) + S(`local_weapon_implicit_hidden_added_${cote === 'min' ? 'minimum' : 'maximum'}_${type}_damage`, b);
      const valeur = brut + plat;
      if (type === 'physical') return arrondi(valeur * (1 + S('local_physical_damage_+%', b) / 100) * (1 + qualite / 100));
      return arrondi(valeur);
    };
    const plage = (type) => {
      const [mn1, mn2] = calc((b) => deg(type, b, 'min'));
      const [mx1, mx2] = calc((b) => deg(type, b, 'max'));
      if (!mx2) return null;
      const f = (x, y) => (x === y ? String(x) : `(${x}-${y})`);
      return `${f(mn1, mn2)}-${f(mx1, mx2)}`;
    };
    const phys = plage('physical');
    if (phys) out.push({ libelle: T.physique, valeur: phys, texte: `${T.physique}: ${phys}` });
    for (const [cle, en] of ELEMENTS) {
      const v = plage(en);
      if (v) out.push({ libelle: T[cle], valeur: v, texte: `${T[cle]}: ${v}`, type: cle });
    }
    const crit = (b) => Math.round((a.critique + S('local_critical_strike_chance', b) / 100) * (1 + S('local_critical_strike_chance_+%', b) / 100) * 100) / 100;
    const [c1, c2] = calc(crit);
    ligne(T.critique, c1, c2, deux, '%');
    const aps = (b) => Math.round(a.attaquesParSeconde * (1 + S('local_attack_speed_+%', b) / 100) * 100) / 100;
    const [v1, v2] = calc(aps);
    ligne(T.attaquesParSeconde, v1, v2, deux);
    if (a.rechargement) {
      const r = (b) => Math.round((a.rechargement / (1 + (S('local_reload_speed_+%', b) + S('local_attack_speed_+%', b)) / 100)) * 100) / 100;
      const [r1, r2] = calc(r);
      ligne(T.rechargement, r2, r1, deux);
    }
  }

  const d = base.defenses;
  if (d) {
    const inc = (b, ...ids) => ids.reduce((s, id) => s + S(id, b), 0);
    const tout = 'local_armour_and_evasion_and_energy_shield_+%';
    const q = 1 + qualite / 100;
    const def = [
      ['armure', 'armure', 'local_base_physical_damage_reduction_rating', ['local_physical_damage_reduction_rating_+%', 'local_armour_and_evasion_+%', 'local_armour_and_energy_shield_+%', tout]],
      ['evasion', 'evasion', 'local_base_evasion_rating', ['local_evasion_rating_+%', 'local_armour_and_evasion_+%', 'local_evasion_and_energy_shield_+%', tout]],
      ['bouclierEnergie', 'bouclierEnergie', 'local_energy_shield', ['local_energy_shield_+%', 'local_armour_and_energy_shield_+%', 'local_evasion_and_energy_shield_+%', tout]],
      ['sauvegarde', 'sauvegarde', 'local_ward', ['local_ward_+%']],
    ];
    for (const [cle, champ, plat, incs] of def) {
      const val = (b) => arrondi(((d[champ] || 0) + S(plat, b)) * (1 + inc(b, ...incs) / 100) * q);
      const [m1, m2] = calc(val);
      if (m2) ligne(T[cle], m1, m2);
    }
  }
  if (base.blocage) {
    const blo = (b) => Math.floor((base.blocage + S('local_additional_block_chance_%', b)) * (1 + S('local_block_chance_+%', b) / 100) + 1e-9);
    const [b1, b2] = calc(blo);
    ligne(T.blocage, b1, b2, String, '%');
  }
  const f = base.flacon;
  if (f) {
    const duree = f.duree ? String(Math.round(f.duree * 100) / 100) : null;
    if (f.vie && duree) out.push({ texte: T.vieSur.replace('{0}', f.vie).replace('{1}', duree) });
    if (f.mana && duree) out.push({ texte: T.manaSur.replace('{0}', f.mana).replace('{1}', duree) });
    if (!f.vie && !f.mana && duree) out.push({ texte: T.dure.replace('{0}', duree) });
    if (f.chargesParUtilisation && f.chargesMax) out.push({ texte: T.consomme.replace('{0}', f.chargesParUtilisation).replace('{1}', f.chargesMax) });
  }
  if (base.esprit) out.push({ texte: `${lang === 'en' ? 'Spirit' : 'Esprit'}: ${base.esprit}` });
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Augmentations (runes, Noyaux d'âme, Idoles…)
// ---------------------------------------------------------------------------------------------------------

/**
 * Effet d'une Augmentation sur une base (première catégorie qui contient la classe de l'objet). cle : « stats », ou « liees » pour
 * ses modificateurs Liés, que certaines Runes rangent dans une autre catégorie que leur effet.
 */
export function effetAugmentation(o, a, base, cle = 'stats') {
  for (const e of a.effets || []) {
    if (cle === 'liees' && !e.liees?.length) continue;
    const c = o.categoriesAug.get(e.categorie);
    if (!c) continue;
    if (c.classes === 'all' || (Array.isArray(c.classes) && c.classes.includes(base.classe))) return e;
  }
  return null;
}

const BIJOUX = ['Amulet', 'Ring', 'Belt'];
// « Cet objet gagne les bonus des objets enchâssés comme s'il s'agissait de… » (boucliers : comme Path of Building)
const COMME = { body_armour: 'Body Armour', boots: 'Boots', gloves: 'Gloves', helmet: 'Helmet', shield: 'Targe' };

/**
 * Ce que les effets d'un objet changent à ses Châsses.
 * @param item objet ou sa description { baseId, uniqueId, variante, implicites, mods }
 * @returns { classe : classe d'objet qui décide de l'effet des Augmentations, aussi : autres classes qui comptent pour les
 *   Noyaux d'âme, seulement : seul type accepté (ou null), bijou, effet : { tous, Rune, SoulCore } % d'Augmentation de l'effet }
 */
export function reglesChasses(o, item) {
  const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
  const base = o.bases.get(u ? u.base : item.baseId);
  const r = { classe: base?.classe, aussi: [], seulement: null, bijou: BIJOUX.includes(base?.classe), effet: { tous: 0, Rune: 0, SoulCore: 0 } };
  const lire = (mod, valeurs) => {
    const vals = valeurs || valeursMax(mod);
    (mod.stats || []).forEach(([id], i) => {
      const comme = /^local_item_benefit_socketable_as_if_(\w+)$/.exec(id)?.[1];
      const aussi = /^local_soul_core_gain_benefits_from_(\w+)_as_well$/.exec(id)?.[1];
      if (COMME[comme]) r.classe = COMME[comme];
      else if (COMME[aussi]) r.aussi.push(COMME[aussi]);
      else if (id === 'local_can_only_socket_soul_cores') r.seulement = 'SoulCore';
      else if (id === 'local_can_only_socket_runes') r.seulement = 'Rune';
      else if (id === 'local_socketed_items_effect_+%') r.effet.tous += vals[i];
      else if (id === 'local_soul_core_effect_+%') r.effet.SoulCore += vals[i];
      else if (id === 'local_rune_effect_+%') r.effet.Rune += vals[i];
    });
  };
  const siennes = [...(item.implicites || []), ...(item.mods || [])];
  if (u) {
    const versions = variantesDe(u, item.variante);
    for (const l of [...(u.implicites || []), ...(u.mods || [])]) if (ligneVisible(l, versions)) lire(l, l.mod && siennes.find((x) => x.id === l.mod)?.valeurs);
    for (const l of modsAjoutes(o, u, item)) lire(o.mods.get(l.id), l.valeurs);
  } else for (const l of siennes) if (o.mods.has(l.id)) lire(o.mods.get(l.id), l.valeurs);
  return r;
}

const reglesDeBase = (o, base) => reglesChasses(o, { baseId: base.id, implicites: (base.implicites || []).map((id) => ({ id })) });

/** Effets d'une Augmentation qui comptent sur un objet (sa classe, plus les autres classes pour les Noyaux d'âme). */
function effetsBruts(o, a, regles, cle) {
  if ((regles.seulement && a.type !== regles.seulement) || (regles.bijou && a.interdite?.bijou)) return [];
  const classes = [regles.classe, ...(a.type === 'SoulCore' ? regles.aussi : [])];
  return [...new Set(classes.map((classe) => effetAugmentation(o, a, { classe }, cle)).filter(Boolean))];
}

/** Stats données par des Augmentations enchâssées, additionnées comme en jeu. brut : sans l'Augmentation de leur effet. */
export function statsRunes(o, augmentations, regles, { brut = false, cle = 'stats' } = {}) {
  const parType = new Map();
  for (const a of augmentations) {
    if (!parType.has(a.type)) parType.set(a.type, {});
    const s = parType.get(a.type);
    for (const e of effetsBruts(o, a, regles, cle)) for (const [id, v] of e[cle] || []) s[id] = (s[id] || 0) + v;
  }
  const out = {};
  for (const [type, s] of parType) {
    const echelle = brut ? 1 : 1 + (regles.effet.tous + (regles.effet[type] || 0)) / 100;
    for (const [id, v] of Object.entries(s)) out[id] = (out[id] || 0) + (echelle === 1 ? v : Math.trunc(v * echelle + Math.sign(v) * 1e-9));
  }
  return out;
}

/** « Les autres Idoles enchâssées dans cet objet obtiennent les bonus de leurs modificateurs Liés » (Idole du Renard). */
const donneLesLies = (o, a, regles) => effetsBruts(o, a, regles).some((e) => e.stats?.some(([id]) => id === 'local_non_fox_idols_gain_additional_socketable_mods'));

/**
 * Augmentations d'un objet dont les modificateurs Liés comptent : toutes si le personnage en gagne les bonus (« Sagesse des
 * Majis »), sinon les autres Idoles de l'objet quand l'une d'elles le permet.
 */
export function augmentationsLiees(o, augmentations, regles, toutes = false) {
  if (toutes) return augmentations;
  return augmentations.some((a) => donneLesLies(o, a, regles)) ? augmentations.filter((a) => a.type === 'Idol' && !donneLesLies(o, a, regles)) : [];
}

/** Stats des modificateurs Liés qui comptent sur un objet, additionnées comme celles des Augmentations. */
export const statsLiees = (o, augmentations, regles, toutes) => statsRunes(o, augmentationsLiees(o, augmentations, regles, toutes), regles, { cle: 'liees' });

/** Modificateurs Liés d'une Augmentation sur cet objet : lignes de texte, ou null si elle n'en a pas. */
export function texteLie(o, a, regles, lang = 'fr') {
  const lignes = decrireStatsObjet(o.statTexts, statsRunes(o, [a], regles, { cle: 'liees' }), { langue: LANGUE[lang] }).lignes.map((x) => x.texte);
  return lignes.length ? lignes : null;
}

/** Le personnage gagne-t-il les bonus de tous ses modificateurs Liés ? (« … des modificateurs Liés sur les Runes et les Idoles ») */
export const profiteDesLies = (build, graph) => build.tree.nodes.some((id) => graph.node(id)?.statsEn?.includes('Gain the benefits of Bonded modifiers on Runes and Idols'));

/** Effet d'une Augmentation sur cet objet, avec ses règles (reglesChasses) : { stats, texte, maison… }, ou null si elle n'y va pas. */
export function effetRune(o, a, regles) {
  const bruts = effetsBruts(o, a, regles);
  if (!bruts.length) return null;
  if (bruts.length === 1 && !regles.effet.tous && !regles.effet[a.type]) return bruts[0];
  const stats = Object.entries(statsRunes(o, [a], regles));
  const texte = Object.fromEntries(['fr', 'en'].map((l) => [l, decrireStatsObjet(o.statTexts, Object.fromEntries(stats), { langue: LANGUE[l] }).lignes.map((x) => x.texte)]));
  return { ...bruts[0], stats: stats.map(([id, v]) => [id, v, v]), texte, maison: bruts.flatMap((e) => e.maison || []) };
}

/** Augmentations qu'on peut enchâsser dans cette base (regles : celles d'un objet précis, voir reglesChasses). */
export function augmentationsPossibles(o, base, { unique = false, corrompu = false, regles = reglesDeBase(o, base) } = {}) {
  return o.augmentationsListe.filter((a) => {
    if (a.interdite?.unique && unique) return false;
    if (a.interdite?.corrompu && corrompu) return false;
    return effetsBruts(o, a, regles).length > 0;
  });
}

/**
 * Augmentations qui donnent exactement cet effet total (le texte copié en jeu n'en donne pas les noms).
 * @param stats { idStat: valeur } ; nb : nombre de Châsses
 * @returns [[id…]] : d'abord celles qui remplissent les Châsses, puis les plus uniformes. Un seul résultat = certain.
 */
export function combinaisonsRunes(o, base, stats, nb, { unique = false, corrompu = false, max = 6, regles = reglesDeBase(o, base) } = {}) {
  const cible = Object.entries(stats).filter(([, v]) => v);
  if (!cible.length || !nb) return [];
  const candidats = [];
  for (const a of augmentationsPossibles(o, base, { unique, corrompu, regles })) {
    const s = effetRune(o, a, regles).stats;
    if (s?.length && s.every(([id, v]) => v && stats[id] && Math.sign(v) === Math.sign(stats[id]) && Math.abs(v) <= Math.abs(stats[id]))) candidats.push([a, s]);
  }
  const out = [];
  const reste = { ...stats };
  const poser = (s, sens) => s.forEach(([id, v]) => { reste[id] = Math.round((reste[id] - sens * v) * 1000) / 1000; });
  const chercher = (de, prises) => {
    if (out.length > 200) return;
    if (cible.every(([id]) => reste[id] === 0)) return void out.push(prises.map((a) => a.id));
    if (prises.length >= nb) return;
    for (let i = de; i < candidats.length; i++) {
      const [a, s] = candidats[i];
      if (a.limite && prises.some((p) => memeLimite(p, a))) continue;
      if (!s.every(([id, v]) => Math.sign(reste[id]) === Math.sign(v) && Math.abs(v) <= Math.abs(reste[id]))) continue;
      poser(s, 1);
      chercher(i, [...prises, a]);
      poser(s, -1);
    }
  };
  chercher(0, []);
  const sortes = (l) => new Set(l).size;
  return out.sort((a, b) => b.length - a.length || sortes(a) - sortes(b)).slice(0, max);
}

/** Deux Augmentations qui comptent pour la même limite (« Limité à : 1 ») : la même, ou deux du même groupe nommé. */
export const memeLimite = (a, b) => a.id === b.id || (!!a.limite?.nom && a.limite.id === b.limite?.id);

/** Lignes des runes enchâssées, additionnées par stat comme dans le texte copié en jeu. */
export function lignesRunes(o, augmentations, regles, lang = 'fr', options) {
  return decrireStatsObjet(o.statTexts, statsRunes(o, augmentations, regles, options), { langue: LANGUE[lang] }).lignes.map((l) => l.texte);
}

// ---------------------------------------------------------------------------------------------------------
// Recherche
// ---------------------------------------------------------------------------------------------------------

/** Base par identifiant ou nom (FR / EN). */
export function trouverBase(o, ref) {
  if (!ref) return null;
  return o.bases.get(ref) || o.basesParNom.get(norm(ref)) || null;
}

/** Unique par identifiant ou nom (FR / EN) ; `base` départage les uniques de même nom (les trois Nuance du Spectre). */
export function trouverUnique(o, ref, base = null) {
  if (!ref) return null;
  const u = o.uniques.get(ref) || o.uniquesParNom.get(norm(ref)) || null;
  const b = u && !o.uniques.has(ref) && trouverBase(o, base);
  return (b && b.id !== u.base && o.uniquesListe.find((x) => x.base === b.id && x.nom.en === u.nom.en)) || u;
}

/** « Attribue Soif de pouvoir » lu dans un objet copié ou importé : la ligne devient un Talent éminent instillé. */
function reconnaitreInstilles(o, item) {
  const instilles = instillesDe(o, item);
  if (instilles.length) item.instilles = instilles;
  else delete item.instilles;
  if (!item.inconnues?.some((l) => talentDeLigne(o, l))) return;
  item.inconnues = item.inconnues.filter((l) => !talentDeLigne(o, l));
  if (!item.inconnues.length) delete item.inconnues;
}

/** Combien de Talents éminents cet objet peut porter (0 : il ne s'instille pas). */
export function instillablesMax(o, item) {
  const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
  const versions = u && variantesDe(u, item.variante);
  const propres = u ? [...(u.implicites || []), ...(u.mods || [])].filter((l) => l.stats?.length && ligneVisible(l, versions)).map((l) => [{ stats: l.stats }, null]) : [];
  return placesInstillation(o.bases.get(item.baseId), (id) => statObjet(o, item, id) + sommeStat(propres, id));
}

/** Somme d'une stat sur les implicites et les affixes d'un objet (valeurs choisies, sinon le haut de la plage). */
function statObjet(o, item, id) {
  const lignes = [...(item.implicites || []), ...(item.mods || [])];
  return sommeStat(lignes.map((l) => [o.mods.get(l.id), l.valeurs]).filter(([m]) => m), id);
}

/**
 * Nombre maximal de préfixes et de suffixes : celui de la rareté, changé par certaines bases (« +1 Modificateur préfixe
 * autorisé » de la Bague du crépuscule…). Bornes de Path of Building (Item:NormaliseAffixes) : 2 par genre sur un objet
 * magique, 6 sur un rare (4 sur un joyau rare).
 */
export function limitesAffixes(o, item) {
  let lim = o.raretes[RARETE_DONNEES[item.rarity]] || { prefixes: 0, suffixes: 0 };
  // un joyau rare a quatre affixes au plus : 2 préfixes et 2 suffixes
  if (item.rarity === 'RARE' && o.bases.get(item.baseId)?.classe === 'Jewel') lim = { prefixes: 2, suffixes: 2 };
  const plafond = lim.prefixes + lim.suffixes;
  const borner = (n, id) => (n ? Math.min(plafond, Math.max(0, n + statObjet(o, item, id))) : 0);
  return { prefixes: borner(lim.prefixes, 'local_maximum_prefixes_allowed_+'), suffixes: borner(lim.suffixes, 'local_maximum_suffixes_allowed_+') };
}

/** Qualité maximale d'un objet (0 : sa base n'en a pas) : 20 %, plus « +20% à la Qualité maximale » de certaines bases. */
export function qualiteMaxObjet(o, item) {
  const base = o.bases.get(item.baseId);
  return base?.qualiteMax ? base.qualiteMax + statObjet(o, item, 'local_maximum_quality_+') : 0;
}

/** Affixes qu'on peut ajouter à un objet : possibles sur la base, familles libres, place selon la rareté. */
export function affixesAjoutables(o, item, { genre = null, niveau = null } = {}) {
  const base = o.bases.get(item.baseId);
  if (!base) return [];
  const pris = new Set();
  const compte = { prefixe: 0, suffixe: 0 };
  for (const l of item.mods || []) {
    const m = o.mods.get(l.id);
    if (!m) continue;
    for (const f of m.familles || []) pris.add(f);
    if (compte[m.genre] !== undefined) compte[m.genre]++;
  }
  const lim = limitesAffixes(o, item);
  const place = { prefixe: compte.prefixe < lim.prefixes, suffixe: compte.suffixe < lim.suffixes };
  const genres = (genre ? [genre] : ['prefixe', 'suffixe']).filter((g) => place[g]);
  return affixesPossibles(base, o.modsListe, { genres, niveau: niveau || undefined, familles: [...pris] });
}

/** Nombre d'affixes par genre et limites de la rareté. */
export function placesAffixes(o, item) {
  const lim = limitesAffixes(o, item);
  const n = { prefixe: 0, suffixe: 0 };
  for (const l of item.mods || []) {
    const g = o.mods.get(l.id)?.genre;
    if (n[g] !== undefined) n[g]++;
  }
  return { prefixes: n.prefixe, suffixes: n.suffixe, maxPrefixes: lim.prefixes, maxSuffixes: lim.suffixes };
}

// ---------------------------------------------------------------------------------------------------------
// Vue au format des listes 0.5 (champs de l'ancien data/items.json) pour la bibliothèque, le glossaire et la recherche
// ---------------------------------------------------------------------------------------------------------

const DEF_ANGLAIS = [['armure', 'Armour'], ['evasion', 'Evasion'], ['bouclierEnergie', 'Energy Shield']];

/** Type de défense d'une base, comme Path of Building (« Armour/Evasion »…). */
export function typeDefense(base) {
  const d = base.defenses || {};
  const t = DEF_ANGLAIS.filter(([k]) => d[k]).map(([, en]) => en);
  return t.length ? t.join('/') : null;
}

/** Bases et uniques au format des anciennes données (listes de la bibliothèque, liens du glossaire). */
export function vueObjets(o) {
  const descBase = (b) => {
    const item = { v: VERSION_OBJET, rarity: 'NORMAL', baseId: b.id, implicites: (b.implicites || []).map((id) => ({ id })), mods: [], runes: [] };
    return [decrireObjet(o, item, 'fr'), decrireObjet(o, item, 'en')];
  };
  const bases = [];
  for (const b of o.basesListe) {
    if (b.cachee) continue;
    const [fr, en] = descBase(b);
    const c = o.classes.get(b.classe);
    bases.push({
      id: b.id,
      name: b.nom.fr,
      nameEn: b.nom.en,
      itemClass: b.classe,
      classFr: fr.classe,
      classEn: en.classe,
      classPluralFr: c?.nom.fr,
      classPluralEn: c?.nom.en,
      slots: emplacementsBase(o, b),
      iconUrl: b.icone || null,
      properties: fr.proprietes.map((p) => p.texte),
      propertiesEn: en.proprietes.map((p) => p.texte),
      requirements: fr.prerequis ? [fr.prerequis] : [`${fr.textes.niveau} 1`],
      requirementsEn: en.prerequis ? [en.prerequis] : [`${en.textes.niveau} 1`],
      implicits: fr.implicites.flatMap((x) => x.lignes),
      implicitsEn: en.implicites.flatMap((x) => x.lignes),
      octroi: b.octroie && (b.octroie.fr.length > 1 ? `${b.octroie.fr.length} aptitudes possibles` : nomOctroi(b.octroie.fr[0])),
      octroiEn: b.octroie && (b.octroie.en.length > 1 ? `${b.octroie.en.length} possible skills` : nomOctroi(b.octroie.en[0])),
      level: b.niveauRequis || 1,
      pob: { subType: typeDefense(b), req: { level: b.niveauRequis || 1 } },
      maison: fr.maison.length ? fr.maison : undefined,
    });
  }
  const uniques = [];
  for (const u of o.uniquesListe) {
    const b = o.bases.get(u.base);
    if (!b) continue;
    const item = { v: VERSION_OBJET, rarity: 'UNIQUE', baseId: b.id, uniqueId: u.id, implicites: [], mods: [], runes: [] };
    const fr = decrireObjet(o, item, 'fr');
    const en = decrireObjet(o, item, 'en');
    const c = o.classes.get(b.classe);
    uniques.push({
      id: u.id,
      name: u.nom.fr,
      nameEn: u.nom.en,
      base: b.nom.fr,
      baseEn: b.nom.en,
      baseId: b.id,
      itemClass: b.classe,
      classFr: fr.classe,
      classEn: en.classe,
      classPluralFr: c?.nom.fr,
      classPluralEn: c?.nom.en,
      slots: emplacementsBase(o, b),
      iconUrl: u.icone || b.icone || null,
      properties: fr.proprietes.map((p) => p.texte),
      propertiesEn: en.proprietes.map((p) => p.texte),
      requirements: [fr.prerequis || `${fr.textes.niveau} 1`],
      requirementsEn: [en.prerequis || `${en.textes.niveau} 1`],
      implicits: fr.implicites.flatMap((x) => x.lignes),
      implicitsEn: en.implicites.flatMap((x) => x.lignes),
      explicits: fr.affixes.flatMap((x) => x.lignes),
      explicitsEn: en.affixes.flatMap((x) => x.lignes),
      level: fr.niveauRequis,
      maison: fr.maison.length ? fr.maison : undefined,
      variantes: u.variantes?.length > 1 ? u.variantes.map((v) => v.fr) : undefined,
      variantesEn: u.variantes?.length > 1 ? u.variantes.map((v) => v.en) : undefined,
      plusieursVersions: nbVariantes(u) > 1 || undefined, // plusieurs versions à la fois : elles se choisissent dans l'éditeur
    });
  }
  const classes = Object.fromEntries(o.classesListe.map((c) => [c.id, [c.id, c.singulier.fr, emplacementsBase(o, { classe: c.id, etiquettes: [] })]]));
  return { classes, bases, uniques };
}
