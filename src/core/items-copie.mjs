// Lecture d'un objet copié en jeu (Ctrl+C, client 1.0 français ou anglais, avec ou sans en-têtes d'affixes)
// ou d'un texte d'objet de Path of Building : on retrouve la base, les modificateurs du jeu (identifiants), leurs
// valeurs, le Palier, les runes… pour enregistrer l'objet EN STRUCTURE (voir items-model.mjs).
// Format du texte copié relevé sur un vrai objet : docs/plan-1.0/recherche/06-objets.md § 7.
//
// Sans module Node : serveur local, navigateur (version en ligne), outils MCP.
import { affixesPossibles, nomAccorde, decrireStatsObjet, DOMAINES } from './items-logic.mjs';
import { LANGUE, trouverBase, trouverUnique, lignesMod, creerObjet, finaliserObjet, effetRune, decrireObjet, paliersBase, combinaisonsRunes, ligneVisible, nbVariantes, octroiDeBase, reglesChasses, variantesDe } from './items-model.mjs';
import { talentDeLigne } from './instillation.mjs';
import { norm } from './text.mjs';

const pick = (v, lang) => (v ? (lang === 'en' ? v.en : (lang === 'client' && v.client) || (v.fr ?? v.en)) : null);
/** Textes à essayer pour reconnaître une ligne : le client français affiche en anglais ce qu'il n'a pas traduit
 *  ('client') ; un texte sorti de l'outil a les traductions du projet ('fr'). */
const lectures = (lang) => (lang === 'fr' ? ['client', 'fr'] : [lang]);

// --- Nombres et « squelettes » de lignes -------------------------------------------------------------------

const PLAGE = /[+-]?\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;
const NOMBRE = /[+-]?\d+(?:\.\d+)?/g;

/** Retire les plages du palier écrites après chaque valeur dans la copie détaillée : « 99(85-109)% » → « 99% ». */
export const sansPlagesCopiees = (t) => String(t).replace(/(\d)\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, '$1');

/** Ligne sans ses nombres (ni plages) : sert à retrouver le modificateur. */
export const squelette = (t) => String(t).replace(PLAGE, '#').replace(NOMBRE, '#').replace(/\s+/g, ' ').trim().toLowerCase();

const nombres = (t) => (String(t).replace(PLAGE, '#').match(NOMBRE) || []).map(Number);
const memesNombres = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9);

/**
 * Valeurs des stats d'un mod qui donnent exactement ces lignes (inverse de l'affichage, fonctions de format
 * comprises : ‱, par minute → par seconde…). null si aucune valeur de la plage ne convient.
 */
export function valeursDepuisLignes(o, mod, lignes, lang) {
  const cible = nombres(lignes.join('\n'));
  const sq = lignes.map(squelette).join('\n');
  const rendu = (vals) => lignesMod(o, mod, vals, lang);
  const ok = (vals) => {
    const r = rendu(vals);
    return memesNombres(nombres(r.join('\n')), cible) && r.map(squelette).join('\n') === sq;
  };
  const vals = mod.stats.map(([, a, b]) => Math.min(a, b));
  if (ok(vals)) return vals;
  const libres = mod.stats.filter(([, a, b]) => a !== b).length;
  for (let i = 0; i < mod.stats.length; i++) {
    const min = Math.min(mod.stats[i][1], mod.stats[i][2]);
    const max = Math.max(mod.stats[i][1], mod.stats[i][2]);
    if (min === max) continue;
    const avec = (v) => vals.map((x, j) => (j === i ? v : x));
    // de part et d'autre de zéro, le texte change (« Augmentation » / « Réduction ») ; à zéro, il n'y en a plus
    const plages = [[Math.max(min, 1), max], [min, Math.min(max, -1)]].filter(([a, b]) => a <= b);
    let essaye = false;
    let trouve = null;
    for (const [lo, hi] of min > 0 || max < 0 ? [[min, max]] : plages) {
      const nLo = nombres(rendu(avec(lo)).join('\n'));
      const nHi = nombres(rendu(avec(hi)).join('\n'));
      const k = nLo.length === nHi.length ? (lo === hi ? cible.findIndex((x, j) => x === nLo[j]) : nLo.findIndex((x, j) => x !== nHi[j])) : -1;
      if (k < 0 || k >= cible.length) continue;
      essaye = true;
      const monte = nHi[k] > nLo[k];
      const f = (v) => nombres(rendu(avec(v)).join('\n'))[k];
      // plus petite valeur dont l'affichage atteint la cible (affichage monotone, paliers d'arrondi)
      let a = lo;
      let b = hi;
      while (a < b) {
        const m = Math.floor((a + b) / 2);
        if (monte ? f(m) >= cible[k] : f(m) <= cible[k]) b = m;
        else a = m + 1;
      }
      if (Math.abs(f(a) - cible[k]) > 1e-9 || (libres === 1 && !ok(avec(a)))) continue;
      trouve = a;
      break;
    }
    if (trouve != null) vals[i] = trouve;
    else if (essaye) return null;
  }
  return ok(vals) ? vals : null;
}

/** Le mod a-t-il des valeurs à retrouver (au moins une plage) ? */
const aDesPlages = (mod) => (mod.stats || []).some(([, a, b]) => a !== b);

/** Index « squelette de la 1re ligne » → mods, par langue (construit une fois). */
function indexSquelettes(o, lang) {
  if (!o._squelettes[lang]) {
    const idx = new Map();
    for (const m of o.modsListe) {
      const t = pick(m.texte, lang);
      if (!t?.length) continue;
      const k = squelette(t[0]);
      if (!idx.has(k)) idx.set(k, []);
      idx.get(k).push(m);
    }
    o._squelettes[lang] = idx;
  }
  return o._squelettes[lang];
}

/** Rang de préférence des mods pour une base (affixes possibles d'abord, puis Profanés, corruption, essences…). */
function rangsBase(o, base, corrompu) {
  const rang = new Map();
  const ajoute = (liste, r) => liste.forEach((m) => { if (!rang.has(m.id)) rang.set(m.id, r); });
  ajoute((base.implicites || []).map((id) => o.mods.get(id)).filter(Boolean), 0);
  ajoute(affixesPossibles(base, o.modsListe), 1);
  ajoute(affixesPossibles(base, o.modsListe, { domaine: DOMAINES.profane }), 2);
  if (corrompu) ajoute(affixesPossibles(base, o.modsListe, { genres: ['corruption'] }), 2);
  ajoute(affixesPossibles(base, o.modsListe, { genres: ['corruption'] }), 3);
  ajoute(affixesPossibles(base, o.modsListe, { domaine: DOMAINES.marqueDeSang }), 3);
  return rang;
}

/**
 * Cherche le mod qui affiche ces lignes. contexte = { genre, nom, palier } (en-tête de la copie détaillée).
 * Renvoie { mod, valeurs } ou null.
 */
function associer(o, lignes, langue, options) {
  for (const lang of lectures(langue)) {
    const r = associerDans(o, lignes, lang, options);
    if (r) return r;
  }
  return null;
}
function associerDans(o, lignes, lang, { base, rangs, contexte = {}, section, paliers, familles }) {
  const sq = lignes.map(squelette);
  const cands = (indexSquelettes(o, lang).get(sq[0]) || []).filter((m) => {
    const t = pick(m.texte, lang);
    return t.length === lignes.length && t.every((l, i) => squelette(l) === sq[i]);
  });
  if (!cands.length) return null;
  // le client ne connaît pas le genre d'une base qu'il n'a pas traduite : il prend celui par défaut
  const genre = lang === 'client' && base.maison ? null : base.genre;
  const nomDe = (m) => (m.nom ? (lang === 'en' || (lang === 'client' && m.maison?.includes('nom')) ? m.nom.en : nomAccorde(m.nom.fr, genre)) : null);
  const score = (m) => {
    let s = (rangs.get(m.id) ?? 9) * 10;
    if (section === 'implicite') s -= m.genre === 'implicite' ? 5 : 0;
    else if (m.genre === 'implicite') s += 50;
    if (contexte.genre && m.genre === contexte.genre) s -= 3;
    if (contexte.nom && nomDe(m) === contexte.nom) s -= 20;
    if (contexte.palier && paliers.get(m.id)?.palier === contexte.palier) s -= 5;
    // une famille d'affixe déjà prise sur l'objet : ce mod ne peut pas y être une deuxième fois
    if (familles && m.genre !== 'implicite' && (m.familles || []).some((f) => familles.has(f))) s += 100;
    return s;
  };
  for (const m of cands.sort((a, b) => score(a) - score(b))) {
    if (!aDesPlages(m)) {
      if (memesNombres(nombres(pick(m.texte, lang).join('\n')), nombres(lignes.join('\n')))) return { mod: m, valeurs: null };
      continue;
    }
    // encore « à tirer » (« +(20-30) de Vie maximale », comme l'outil l'écrit sans valeur choisie) : la plage dit le Palier
    if (lignes.some((l) => /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/.test(l))) {
      if (lignesMod(o, m, null, lang).join('\n') === lignes.join('\n')) return { mod: m, valeurs: null };
      continue;
    }
    const v = valeursDepuisLignes(o, m, lignes, lang);
    if (v) return { mod: m, valeurs: v };
  }
  return null;
}

/** Associe une suite de lignes sans en-têtes : essaie d'abord les mods de plusieurs lignes (hybrides). */
function associerSuite(o, lignes, lang, ctx) {
  const sortie = [];
  const inconnues = [];
  let i = 0;
  while (i < lignes.length) {
    let trouve = null;
    for (let n = Math.min(4, lignes.length - i); n >= 1 && !trouve; n--) {
      const morceau = lignes.slice(i, i + n);
      // un mod de plusieurs lignes ne mélange pas implicites et affixes, ni deux blocs de la copie
      if (morceau.some((l) => l.section !== morceau[0].section || l.bloc !== morceau[0].bloc)) continue;
      const r = associer(o, morceau.map((l) => l.texte), lang, { ...ctx, contexte: lignes[i].contexte || ctx.contexte, section: lignes[i].section });
      if (r) trouve = { ...r, n };
    }
    if (trouve) {
      prendreFamilles(ctx, trouve.mod);
      sortie.push({ ...trouve, ligne: lignes[i] });
      i += trouve.n;
    } else {
      inconnues.push(lignes[i]);
      i++;
    }
  }
  return { sortie, inconnues };
}

/** Retient les familles d'un affixe reconnu (ctx.familles), pour ne pas en reprendre une deuxième fois. */
function prendreFamilles(ctx, mod) {
  if (!ctx.familles || mod.genre === 'implicite') return;
  for (const f of mod.familles || []) ctx.familles.add(f);
}

// --- Lignes d'uniques ----------------------------------------------------------------------------------------

function associerUnique(o, u, lignes, langue, versions) {
  const dispo = [...(u.implicites || []).map((l) => ['implicite', l]), ...(u.mods || []).map((l) => ['mod', l])]
    .filter(([, l]) => ligneVisible(l, versions));
  const pris = new Set();
  const sortie = [];
  const inconnues = [];
  let suite = []; // fin d'une ligne d'unique écrite sur plusieurs lignes (« … containing Corrupted Magic Jewels »)
  for (const [i, ligne] of lignes.entries()) {
    const sq = squelette(ligne.texte);
    if (suite[0] === sq) {
      suite.shift();
      continue;
    }
    suite = [];
    let trouve = null;
    const possibles = lectures(langue).flatMap((x) => dispo.map(([type, l]) => [type, l, x])).filter(([, l, lang]) => !pris.has(l) && (pick(l.texte, lang) || []).some((x) => squelette(x) === sq));
    // valeurs fixes identiques d'abord (« Attribue 3 châsses » : une variante par nombre)
    const exact = ([, l, lang]) => pick(l.texte, lang).some((x) => squelette(x) === sq && memesNombres(nombres(x), nombres(ligne.texte)));
    for (const [type, l, lang] of [...possibles.filter(exact), ...possibles.filter((p) => !exact(p))]) {
      const t = pick(l.texte, lang);
      const k = t.findIndex((x) => squelette(x) === sq);
      // ligne encore « à tirer » (plage de valeurs, comme dans le texte d'unique exporté par l'outil) : valeurs de l'unique
      if (t.length === 1 && /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/.test(ligne.texte)) trouve = { type, l, valeurs: null, ligne };
      else if ((t.length === 1 || k === 0) && l.stats?.length && l.stats.some(([, a, b]) => a !== b) && !l.aptitude) {
        const v = valeursDepuisLignes(o, { stats: l.stats }, lignes.slice(i, i + t.length).map((x) => x.texte), lang);
        if (!v) continue;
        trouve = { type, l, valeurs: v, ligne };
      } else trouve = { type, l, valeurs: null, ligne, autre: !exact([type, l, lang]) && !/\(/.test(t[k]) };
      suite = t.slice(k + 1).map(squelette);
      break;
    }
    // texte qui change avec la valeur (« 1 Charm Slot », « 2 Charm Slots » ; « Augmentation », « Réduction ») : on essaie
    // les lignes de l'unique qui se tirent, une par une
    for (const lang of trouve ? [] : lectures(langue)) {
      for (const [type, l] of dispo) {
        if (trouve || pris.has(l) || l.aptitude || pick(l.texte, lang)?.length !== 1 || !l.stats?.some(([, a, b]) => a !== b)) continue;
        const v = valeursDepuisLignes(o, { stats: l.stats }, [ligne.texte], lang);
        if (v) trouve = { type, l, valeurs: v, ligne };
      }
    }
    if (trouve) {
      // une ligne d'unique de plusieurs lignes (aptitude octroyée…) : on la prend une fois
      pris.add(trouve.l);
      sortie.push(trouve);
    } else inconnues.push(ligne);
  }
  return { sortie, inconnues };
}

/** Versions d'un unique d'après les lignes du texte copié en jeu, qui n'en donne pas le nom ([] : rien ne les distingue). */
function versionsDuTexte(o, u, lignes, langue) {
  const dansPlage = (x) => !x.autre && (!x.valeurs || x.valeurs.every((v, i) => v >= Math.min(x.l.stats[i][1], x.l.stats[i][2]) && v <= Math.max(x.l.stats[i][1], x.l.stats[i][2])));
  const lire = (versions) => associerUnique(o, u, lignes, langue, versions).sortie;
  if (nbVariantes(u) > 1) return [...new Set(lire(null).flatMap((x) => (x.l.variantes?.length === 1 ? x.l.variantes : [])))];
  const notes = u.variantes.map((_, i) => lire([i + 1]).reduce((s, x) => s + (dansPlage(x) ? 2 : 1), 0));
  const mieux = Math.max(...notes);
  return Math.min(...notes) === mieux ? [] : [notes.indexOf(mieux) + 1];
}

// --- Lecture du texte ------------------------------------------------------------------------------------------

const RARETE = { normal: 'NORMAL', magique: 'MAGIC', magic: 'MAGIC', rare: 'RARE', unique: 'UNIQUE' };
const MARQUES = /\s*\((augmented|rune|implicit|enchant|crafted|desecrated|fractured|lightning|fire|cold|chaos|physical|unmet)\)\s*$/i;
const ENTETES_POB = /^(Unique ID|Base Type Id|Item Level|Quality|Sockets|LevelReq|Radius|Limited to|Item Class|Rarity|Rune|Selected Variant|Selected Alt Variant|Has Alt Variant|Variant|League|Source|Prefix|Suffix|Crafted|Note|Implicits|Catalyst|Talisman Tier|Charm Slots|Armour|Evasion|Evasion Rating|Energy Shield|Ward|Spirit|Block chance|Stack Size|(Armour|Evasion|EnergyShield|Ward)BasePercentile)\s*:/i;

function lireEnTete(t) {
  const m = /^\{\s*(.*?)\s*\}$/.exec(t);
  if (!m) return null;
  const c = m[1];
  const genre = /Préfixe|Prefix/i.test(c) ? 'prefixe' : /Suffixe|Suffix/i.test(c) ? 'suffixe' : /Implicit/i.test(c) ? 'implicite' : /unique/i.test(c) ? 'unique' : null;
  return {
    genre,
    nom: (/[«"]\s*(.+?)\s*[»"]/.exec(c) || [])[1] || null,
    palier: Number((/\((?:Palier|Tier)\s*:\s*(\d+)\)/i.exec(c) || [])[1]) || null,
    profane: /Profané|Desecrated/i.test(c),
    fracture: /Fissuré|Fractured/i.test(c),
    corrompu: /Corrompu|Corrupted/i.test(c),
  };
}

/** Langue du texte : français si l'en-tête ou les libellés sont ceux du client français. */
function langueDu(lignes) {
  return lignes.some((l) => /^(Classe d'objet|Rareté)\s*:/i.test(l)) ? 'fr' : 'en';
}

/** Les libellés des propriétés (Qualité, Dégâts Physiques…) dans une langue. */
function libellesProprietes(o, lang) {
  const T = o.libelles[LANGUE[lang]].textes;
  return ['qualite', 'physique', 'elementaire', 'chaos', 'feu', 'froid', 'foudre', 'critique', 'attaquesParSeconde', 'rechargement', 'allonge', 'blocage', 'armure', 'evasion', 'bouclierEnergie', 'sauvegarde']
    .map((k) => T[k]).concat(lang === 'en' ? ['Spirit'] : ['Esprit']);
}

/**
 * Plusieurs bases portent le même nom (« Bocle orné » : 124 ou 148 d'Évasion). Celle dont les propriétés calculées
 * (Évasion, Armure…) retrouvent le mieux celles de l'objet, la première à égalité.
 */
export function baseSelonProprietes(o, candidates, spec, proprietes, lang) {
  if (candidates.length < 2 || !proprietes.length) return candidates[0];
  const lues = new Set(proprietes.map(norm));
  const notes = candidates.map((b) => decrireObjet(o, creerObjet(o, { ...spec, baseId: b.id }), lang).proprietes.filter((p) => lues.has(norm(p.texte))).length);
  return candidates[notes.indexOf(Math.max(...notes))];
}

/**
 * « Octroie l'Aptitude : Niveau 12 Trait de chaos » dans un texte d'objet : la base du même nom qui l'octroie et sa gemme,
 * { base, aptitude, squelette }, ou null.
 */
function octroiDuTexte(o, base, lignes) {
  if (!base.octroie) return null;
  const lus = new Set(lignes.map((l) => squelette(sansPlagesCopiees(l.replace(/^(\{[^}]*\})+/, '').replace(MARQUES, '')))));
  const memes = o.basesListe.filter((b) => b !== base && b.octroie && b.nom.en === base.nom.en && b.classe === base.classe);
  for (const b of [base, ...memes]) {
    for (const [i, aptitude] of b.aptitudes.entries()) {
      const trouve = [b.octroie.fr[i], b.octroie.en[i]].map(squelette).find((x) => lus.has(x));
      if (trouve) return { base: b, aptitude, squelette: trouve };
    }
  }
  return null;
}

/**
 * Lit un texte d'objet (copie du jeu ou Path of Building) et renvoie l'objet 1.0 en structure.
 * @returns { objet, langue, inconnues: [lignes non reconnues], avertissements }
 * Lève une erreur si la base n'est pas reconnue.
 */
export function lireTexteObjet(o, texte, { variante = null } = {}) {
  const brutes = String(texte).replace(/\r/g, '').split('\n').map((l) => l.trim());
  const lang = langueDu(brutes);
  const T = o.libelles[LANGUE[lang]].textes;
  const avertissements = [];

  // lignes non vides avec leur numéro de bloc (blocs séparés par « -------- »)
  const lignes = [];
  let bloc = 0;
  for (const l of brutes) {
    if (/^-{4,}$/.test(l)) bloc++;
    else if (l) lignes.push({ t: l, bloc });
  }

  // en-tête : classe d'objet, rareté, puis nom (et base pour un rare ou un unique)
  let classeTexte = null;
  let rarete = null;
  const noms = [];
  let k = 0;
  for (; k < lignes.length && lignes[k].bloc === lignes[0].bloc; k++) {
    const l = lignes[k].t;
    const c = /^(?:Classe d'objet|Item Class)\s*:\s*(.+)$/i.exec(l);
    const r = /^(?:Rareté|Rarity)\s*:\s*(\S+)/i.exec(l);
    if (c) classeTexte = c[1];
    else if (r) rarete = RARETE[norm(r[1])] || 'RARE';
    else if (noms.length < (rarete === 'RARE' || rarete === 'UNIQUE' ? 2 : 1)) noms.push(l);
    else break;
  }
  rarete ||= 'RARE';
  const corps = lignes.slice(k);

  // classe d'objet (libellé du client)
  const classe = classeTexte ? o.classesListe.find((c) => [c.nom.fr, c.nom.en, c.singulier.fr, c.singulier.en].some((n) => norm(n) === norm(classeTexte))) : null;

  // base et unique (Path of Building écrit l'identifiant de la base : il départage celles qui portent le même nom)
  let u = null;
  let base = null;
  const parId = o.bases.get(corps.map((l) => /^Base Type Id\s*:\s*(Metadata\S+)$/i.exec(l.t)?.[1]).find(Boolean));
  if (rarete === 'UNIQUE') {
    u = trouverUnique(o, noms[0], noms[1]);
    base = u ? o.bases.get(u.base) : trouverBase(o, noms[1]);
    if (!u) avertissements.push(`Unique inconnu : « ${noms[0]} » (enregistré comme objet rare).`);
  } else base = parId || (rarete === 'RARE' && (trouverBase(o, noms[1]) || trouverBase(o, noms[0]))) || null;
  if (!base) {
    // objet magique ou normal : son nom contient celui de la base (« Tiare kamasienne Féconde du Phoque »)
    const ligne = norm(noms.join(' '));
    let meilleure = null;
    for (const b of o.basesListe) {
      if (classe && b.classe !== classe.id) continue;
      for (const n of [b.nom.fr, b.nom.en]) {
        const kn = norm(n);
        if (!kn || !ligne.includes(kn)) continue;
        if (!meilleure || kn.length > meilleure[0].length || (kn.length === meilleure[0].length && meilleure[1].cachee && !b.cachee)) meilleure = [kn, b];
      }
    }
    base = meilleure?.[1] || null;
  }
  if (!base) throw new Error(`Base d'objet non reconnue dans « ${noms.join(' / ') || String(texte).slice(0, 60)} ».`);
  if (rarete === 'UNIQUE' && !u) rarete = 'RARE';
  // aptitude de la base : elle dit laquelle est tombée quand plusieurs sont possibles (Amulette prophétique), et départage les
  // bases de même nom (les quatre « Sceptre sanctuaire »)
  const octroi = u ? null : octroiDuTexte(o, base, corps.map((l) => l.t));
  if (octroi) base = octroi.base;

  const spec = { rarity: rarete, baseId: base.id };
  if (u) spec.uniqueId = u.id;
  if (octroi) spec.octroi = octroi.aptitude;
  if (rarete === 'RARE' && noms[0] && ![base.nom.fr, base.nom.en].some((n) => norm(n) === norm(noms[0]))) spec.nom = noms[0];

  // corps : propriétés, niveau, châsses, en-têtes d'affixes, lignes de mods, runes, états
  const props = new Set(libellesProprietes(o, lang).map(norm));
  const emplois = [T.emploiJoyau, T.emploiFlacon, T.emploiCharme].map(norm); // mode d'emploi en bas de l'objet
  const flacons = new Set(['vieSur', 'manaSur', 'dure', 'consomme', 'charges'].map((c) => squelette(T[c].replace(/\{\d\}/g, '0'))));
  const proprietes = [];
  const entetes = []; // mêmes lignes en anglais, que Path of Building écrit aussi : elles départagent deux bases du même nom
  const lignesMods = [];
  const lignesRunes = [];
  const runes = [];
  let section = null;
  let contexte = {};
  let entete = 0;
  let implicitesPoB = null;
  let versions = [variante ?? []].flat().map(Number);
  for (const { t: l0, bloc: ib } of corps) {
    let l = l0;
    const e = lireEnTete(l);
    if (e) {
      section = e.genre === 'implicite' ? 'implicite' : 'mod';
      contexte = e;
      entete++;
      continue;
    }
    let m;
    if ((m = /^(?:Qualité|Quality)\s*:\s*\+?(\d+)/i.exec(l))) { spec.qualite = Number(m[1]); continue; }
    if ((m = /^(?:Niveau de l'objet|Item Level)\s*:\s*(\d+)/i.exec(l))) { spec.niveauObjet = Number(m[1]); continue; }
    if ((m = /^(?:Châsses|Sockets)\s*:\s*(.*)$/i.exec(l))) {
      // « J » : Châsse de Joyau, donnée par l'unique lui-même
      const c = m[1].match(/\S+/g) || [];
      const n = c.filter((x) => x !== 'J').length;
      if (n || !c.length) spec.chasses = n;
      continue;
    }
    if (/^(?:Prérequis|Requires|Requirements|LevelReq)\b/i.test(l)) continue;
    if ((m = /^Rune\s*:\s*(.+)$/i.exec(l))) { const a = o.augParNom.get(norm(m[1])); if (a) runes.push(a.id); continue; }
    if ((m = /^Selected (?:Alt )?Variant[^:]*:\s*(\d+)/i.exec(l))) { versions = [...new Set([...versions, Number(m[1])])]; continue; }
    if ((m = /^Implicits\s*:\s*(\d+)/i.exec(l))) { implicitesPoB = Number(m[1]); section = 'mod'; continue; }
    if (/^(Corrompu|Corrupted)$/i.test(l)) { spec.corrompu = true; continue; }
    if (/^(Reflété|Mirrored)$/i.test(l)) { spec.reflete = true; continue; }
    if (/^(Sanctifié|Sanctified)$/i.test(l)) { spec.sanctifie = true; continue; }
    if (/^(Non identifié|Unidentified)$/i.test(l)) { spec.nonIdentifie = true; continue; }
    if (/^(Objet fissuré|Fractured Item)$/i.test(l)) { spec.fissure = true; continue; }
    if (ENTETES_POB.test(l)) entetes.push(l.replace(MARQUES, '').trim());
    if (/^(Note|Commentaire)\s*:/i.test(l) || ENTETES_POB.test(l)) continue;
    const lib = /^([^:]+?)\s*:\s*(.+)$/.exec(l);
    if (lib && [T.rayon, T.limite].some((x) => norm(x) === norm(lib[1]))) continue; // donnés par le joyau lui-même
    if (lib && props.has(norm(lib[1]))) { proprietes.push(l.replace(MARQUES, '').replace(MARQUES, '').trim()); continue; }
    if (l.length > 15 && emplois.some((x) => x.includes(norm(l)))) continue;
    if (flacons.has(squelette(l)) || /^(Contient actuellement|Currently has)\b/i.test(l)) { proprietes.push(l); continue; }
    // balises de Path of Building en tête de ligne : {crafted}{fractured}{variant:1,2}{range:0.5}{tags:…}
    const balises = {};
    l = l.replace(/^(\{[^}]*\})+/, (tout) => {
      for (const [, cle, v] of tout.matchAll(/\{([a-z]+)(?::([^}]*))?\}/gi)) balises[cle.toLowerCase()] = v ?? true;
      return '';
    }).trim();
    // « Implicits: 5 » de Path of Building compte aussi les lignes des Runes et de la corruption, écrites avant les implicites
    const comptee = implicitesPoB > 0;
    if (comptee) implicitesPoB--;
    if (balises.variant && versions.length && !String(balises.variant).split(',').some((v) => versions.includes(Number(v)))) continue;
    const marque = (MARQUES.exec(l) || [])[1]?.toLowerCase() || null;
    const t = sansPlagesCopiees(l.replace(MARQUES, '').replace(MARQUES, '').trim());
    if (!t) continue;
    if (octroi && squelette(t) === octroi.squelette) continue;
    // Talent éminent instillé (« Attribue Soif de pouvoir »)
    const instille = base.classe === 'Amulet' || marque === 'enchant' || balises.enchant ? talentDeLigne(o, t) : null;
    if (instille) {
      (spec.instilles ||= []).push(instille.id);
      continue;
    }
    if (marque === 'rune' || balises.rune) {
      // « Bonded: … » : modificateur Lié, donné par la Rune elle-même et compté seulement si le personnage en profite
      if (!/^(Bonded|Liée?s?)\s*:/i.test(t)) lignesRunes.push(t);
      continue;
    }
    const sec = marque === 'implicit' || balises.implicit || (comptee && !balises.enchant) ? 'implicite' : section || 'mod';
    lignesMods.push({
      texte: t,
      section: sec,
      contexte,
      entete: section ? entete : 0,
      bloc: ib,
      fracture: !!contexte.fracture || marque === 'fractured' || !!balises.fractured,
      profane: !!contexte.profane || marque === 'desecrated' || !!balises.desecrated,
      plagePoB: balises.range != null ? Number(balises.range) : null,
    });
  }
  if (runes.length) spec.runes = runes;

  // texte de PoB : plages « (50-70) » avec la position du jet {range:0.5}
  for (const l of lignesMods) {
    if (l.plagePoB == null) continue;
    l.texte = l.texte.replace(PLAGE, (tout, a, b) => {
      const v = Number(a) + (Number(b) - Number(a)) * l.plagePoB;
      const dec = Math.max((a.split('.')[1] || '').length, (b.split('.')[1] || '').length);
      return (tout.startsWith('+') && v >= 0 ? '+' : tout.startsWith('-') ? '-' : '') + (dec ? v.toFixed(dec) : String(Math.round(v)));
    });
  }

  const inconnues = [];
  const implicites = [];
  const mods = [];
  if (u) {
    if (u.variantes?.length > 1) {
      if (!versions.length) versions = versionsDuTexte(o, u, lignesMods, lang);
      if (versions.length) spec.variante = versions;
    }
    const visibles = variantesDe(u, spec.variante);
    const r = associerUnique(o, u, lignesMods, lang, visibles);
    for (const x of r.sortie) if (x.valeurs && x.l.mod) (x.type === 'implicite' ? implicites : mods).push({ id: x.l.mod, valeurs: x.valeurs });
    // valeur tirée à zéro (« +(0-80) de Vie maximale ») : le jeu n'écrit pas la ligne
    const lues = new Set(r.sortie.map((x) => x.l));
    if (r.sortie.length && !r.inconnues.length && !spec.nonIdentifie && (visibles || !(u.variantes?.length > 1))) {
      for (const l of u.mods || []) {
        if (!l.mod || l.aptitude || lues.has(l) || !ligneVisible(l, visibles) || !l.stats?.length) continue;
        if (l.stats.every(([, a, b]) => a !== b && Math.min(a, b) <= 0 && Math.max(a, b) >= 0)) mods.push({ id: l.mod, valeurs: l.stats.map(() => 0) });
      }
    }
    // texte d'ambiance de l'unique : les blocs après la dernière ligne reconnue
    const dernier = Math.max(-1, ...r.sortie.map((x) => x.ligne.bloc));
    // objet corrompu : une ligne en plus de celles de l'unique peut être son effet de corruption
    const corruptions = spec.corrompu ? new Map(affixesPossibles(base, o.modsListe, { genres: ['corruption'] }).map((m) => [m.id, 0])) : null;
    for (const l of r.inconnues) {
      const c = corruptions && !mods.some((x) => corruptions.has(x.id)) && associer(o, [l.texte], lang, { base, rangs: corruptions, contexte: {}, section: 'mod', paliers: new Map(), familles: new Set() });
      if (c && corruptions.has(c.mod.id)) mods.push({ id: c.mod.id, ...(c.valeurs ? { valeurs: c.valeurs } : {}) });
      else if (l.bloc <= dernier) inconnues.push(l.texte);
    }
  } else {
    const ctx = { base, rangs: rangsBase(o, base, spec.corrompu), paliers: paliersBase(o, base), familles: new Set() };
    // copie détaillée : chaque en-tête regroupe les lignes de son affixe ; sans en-tête, les lignes qui se suivent
    // (associerSuite reconnaît alors les affixes hybrides de plusieurs lignes)
    const groupes = [];
    for (const l of lignesMods) {
      const g = groupes[groupes.length - 1];
      if (g && g.entete === l.entete) g.lignes.push(l);
      else groupes.push({ entete: l.entete, lignes: [l] });
    }
    const resultat = [];
    for (const g of groupes) {
      const r = g.entete ? associer(o, g.lignes.map((l) => l.texte), lang, { ...ctx, contexte: g.lignes[0].contexte, section: g.lignes[0].section }) : null;
      if (r) {
        prendreFamilles(ctx, r.mod);
        resultat.push({ ...r, ligne: g.lignes[0] });
      } else {
        const s = associerSuite(o, g.lignes, lang, ctx);
        resultat.push(...s.sortie);
        inconnues.push(...s.inconnues.map((l) => l.texte));
      }
    }
    for (const r of resultat) {
      const ligne = { id: r.mod.id };
      if (r.valeurs) ligne.valeurs = r.valeurs;
      if (r.ligne.fracture) ligne.fracture = true;
      if (r.ligne.profane) ligne.profane = true;
      const implicite = r.ligne.section === 'implicite' || (r.mod.genre === 'implicite' && (base.implicites || []).includes(r.mod.id));
      (implicite ? implicites : mods).push(ligne);
    }
  }
  // implicite sans texte (rayon d'un joyau perdu dans le temps) : il ne peut pas figurer dans la copie
  if (!u) for (const id of base.implicites || []) if (!implicites.some((x) => x.id === id) && !o.mods.get(id)?.texte?.en?.length) implicites.push({ id });
  spec.implicites = implicites;
  spec.mods = mods;

  // runes : lignes additionnées « (rune) » → stats des runes (les runes elles-mêmes ne sont pas nommées)
  if (!runes.length && lignesRunes.length) {
    const regles = reglesChasses(o, spec);
    const stats = statsDesLignesRunes(o, regles, lignesRunes, lang);
    // une seule façon d'obtenir cet effet : on connaît les runes ; sinon l'éditeur propose les possibilités
    const runesSures = stats ? combinaisonsRunes(o, base, stats, spec.chasses || base.chassesMax || 0, { unique: !!u, corrompu: !!spec.corrompu, max: 2, regles }) : [];
    if (runesSures.length === 1) spec.runes = runesSures[0];
    else if (stats) spec.statsRunes = stats;
    else spec.lignesRunes = { [lang]: lignesRunes };
  }
  if (inconnues.length) spec.inconnues = inconnues;
  if (!u && !parId) {
    const memes = o.basesListe.filter((b) => b !== base && !base.octroie && b.nom.en === base.nom.en && b.classe === base.classe && !b.cachee && String(b.implicites) === String(base.implicites));
    spec.baseId = baseSelonProprietes(o, [base, ...memes], spec, [...proprietes, ...entetes], lang).id;
  }

  const objet = creerObjet(o, spec);
  // propriétés copiées (Dégâts Physiques…) : gardées seulement si notre calcul ne les retrouve pas
  const calcule = new Set((decrireObjet(o, objet, lang)?.proprietes || []).map((p) => norm(p.texte)));
  const aGarder = proprietes.filter((p) => !flacons.has(squelette(p)) && !/^(Contient actuellement|Currently has)\b/i.test(p));
  if (aGarder.length && !aGarder.every((p) => calcule.has(norm(p)))) {
    finaliserAvecCopie(o, objet, { [lang]: proprietes });
    avertissements.push("Propriétés reprises du texte copié (le calcul de l'outil donne d'autres valeurs).");
  }
  return { objet, langue: lang, inconnues, avertissements };
}

function finaliserAvecCopie(o, objet, proprietesCopiees) {
  objet.proprietesCopiees = proprietesCopiees;
  finaliserObjet(o, objet);
}

/** Stats des runes depuis leurs lignes additionnées : la stat se retrouve par le texte des Augmentations. */
function statsDesLignesRunes(o, regles, lignes, lang) {
  const parSquelette = new Map();
  for (const a of o.augmentationsListe) {
    const e = effetRune(o, a, regles);
    if (!e || e.stats.length !== 1) continue;
    for (const x of lectures(lang)) {
      const t = pick(e.texte, x)?.[0];
      if (t && !parSquelette.has(squelette(t))) parSquelette.set(squelette(t), [e.stats[0][0], x]);
    }
  }
  const stats = {};
  for (const l of lignes) {
    const [id, x] = parSquelette.get(squelette(l)) || [];
    if (!id) return null;
    const v = valeursDepuisLignes(o, { stats: [[id, 1, 100000]] }, [l], x) || valeursDepuisLignes(o, { stats: [[id, -100000, -1]] }, [l], x);
    if (!v) return null;
    stats[id] = (stats[id] || 0) + v[0];
  }
  const rendu = decrireStatsObjet(o.statTexts, stats, { langue: LANGUE[lang] }).lignes.map((x) => x.texte);
  return rendu.length === lignes.length ? stats : null;
}

/**
 * Affixes à partir de lignes de texte (FR ou EN, avec ou sans plages) pour une base : sert à « Claude, mets-moi
 * +80 de Vie maximale » et aux anciens objets. Renvoie { mods: [{ id, valeurs }], inconnues: [lignes] }.
 */
export function modsDepuisLignes(o, base, lignes, { section = 'mod' } = {}) {
  const ctx = { base, rangs: rangsBase(o, base, false), paliers: paliersBase(o, base), familles: new Set() };
  let reste = lignes.map((brute) => ({ brute, texte: sansPlagesCopiees(String(brute).replace(MARQUES, '').trim()), section, bloc: 0 }));
  const trouves = [];
  for (const lang of ['fr', 'en']) {
    if (!reste.length) break;
    const s = associerSuite(o, reste, lang, ctx);
    trouves.push(...s.sortie);
    reste = s.inconnues;
  }
  const ordre = new Map(lignes.map((l, i) => [l, i]));
  trouves.sort((a, b) => ordre.get(a.ligne.brute) - ordre.get(b.ligne.brute));
  return {
    mods: trouves.map((r) => (r.valeurs ? { id: r.mod.id, valeurs: r.valeurs } : { id: r.mod.id })),
    inconnues: reste.map((l) => l.brute),
  };
}
