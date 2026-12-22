// Construit data/glossary.json depuis les fichiers du jeu (S7) : le glossaire officiel (table KeywordPopups, les
// mots soulignés dans les infobulles du jeu), en anglais et en français, avec les liens entre définitions.
//
// Format (inchangé depuis la 0.5, lu par l'interface, la recherche et le skill expert) :
//   entries : { <Id du jeu> : { t, d, tEn, dEn, maison?, frManquant? } }  — maison = parties traduites par le projet
//             (['nom', 'definition'], voir maison.mjs), frManquant = encore en anglais ; d / dEn = HTML : texte, <br>, et les liens
//             <span class="kw" data-k="<Id>">texte</span> (écrits « [Id|texte] » dans le jeu) ;
//   forms   : { <forme française en minuscules> : Id }  — toutes les façons dont le jeu écrit un terme dans ses textes
//             français (« électrocuté », « Électrocutez »…), relevées dans ses liens « [Id|texte] » ;
//   formsEn : idem pour les textes anglais.
// Les formes viennent de toutes les tables exportées et de toutes les descriptions de stats (.csd) : ce sont
// exactement les mots que le jeu souligne.
import fs from 'node:fs';
import path from 'node:path';
import { table, dossierExport } from './jeu/index.mjs';
import { decoderCsd } from './jeu/csd.mjs';
import { maison, partiesMaison } from './maison.mjs';
import { retirerMarquage } from '../../src/core/stat-format.mjs';

// formes trop générales pour être soulignées partout (reprises de la 0.5)
const SKIP_FORMS = new Set(['niveau', 'niveaux', 'objet', 'objets', 'le', 'la', 'les', 'de', 'des', 'sur', 'arme', 'armes',
  'level', 'levels', 'item', 'items', 'weapon', 'weapons', 'the', 'of', 'on', 'and', 'for',
  // mots courants que le jeu ne souligne que dans un contexte précis : hors contexte, ils induiraient en erreur
  'rayon', 'gagnez', 'gagnent', 'gagne', 'perdez', 'perd', 'perdue', 'tuer', 'pouvoir', 'supplémentaire', 'infligez',
  'coup', 'coups', 'lié', 'charger', 'revient', 'reviennent', 'revenir',
  'extra', 'lose', 'fully', 'broken', 'load', 'struck', 'normal']);

// Abréviations internes du jeu (terme sans définition, ex. « Str ») : le mot est souligné en jeu mais renvoie au
// terme complet.
const ALIAS = {
  Str: 'Strength',
  Dex: 'Dexterity',
  Int: 'Intelligence',
  StrDex: 'Attributes',
  StrInt: 'Attributes',
  DexInt: 'Attributes',
  StrDexInt: 'Attributes',
  OneHanded: 'One-Handed',
  TwoHanded: 'Two-Handed',
};

const LIEN = /\[([^\]|[]+)(?:\|([^\][]*))?\]/g;
/** Lignes internes du jeu (« Test », textes marqués [DNT] : à ne pas traduire, pas encore publiés). */
export const aEcarter = (r) => r.Id === 'Test' || /\[DNT/.test(`${r.Term} ${r.Definition}`);
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Texte d'une définition du jeu → HTML de l'outil (liens vers les autres termes, retours à la ligne). */
function versHtml(texte, cible) {
  let t = retirerMarquage(String(texte || '')).replace(/<<[^<>]*>>/g, '');
  t = escapeHtml(t.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim());
  t = t.replace(LIEN, (tout, id, txt) => {
    const k = cible(id);
    const vu = txt ?? id;
    return k ? `<span class="kw" data-k="${escapeHtml(k)}">${vu}</span>` : vu;
  });
  return t.replace(/\n{3,}/g, '\n\n').replace(/\n/g, '<br>');
}

/** Toutes les chaînes « [Id|texte] » d'un texte. */
function* liens(texte) {
  for (const m of texte.matchAll(LIEN)) yield [m[1], m[2]];
}

// part minimale des emplois d'un mot où le jeu le souligne, pour une forme qui ne ressemble pas à son terme
const PART_MINIMALE = 0.2;

/** Appelle lire(langue, texte) pour chaque table exportée qui contient des liens et chaque ligne de description de
 * stats (.csd). */
function parcourirTextes(dossier, lire, sources = { tables: 0, csd: 0 }) {
  for (const [langue, sous] of [['en', 'English'], ['fr', 'French']]) {
    const rep = path.join(dossier, 'tables', sous);
    for (const f of fs.readdirSync(rep)) {
      if (!f.endsWith('.json')) continue;
      const txt = fs.readFileSync(path.join(rep, f), 'utf8');
      if (!txt.includes('|')) continue; // aucune table sans lien vers le glossaire
      sources.tables++;
      lire(langue, txt);
    }
  }
  const fichiersCsd = [];
  const parcourir = (rep) => {
    for (const f of fs.readdirSync(rep, { withFileTypes: true })) {
      if (f.isDirectory()) parcourir(path.join(rep, f.name));
      else if (f.name.endsWith('.csd')) fichiersCsd.push(path.join(rep, f.name));
    }
  };
  const repCsd = path.join(dossier, 'fichiers', 'data', 'statdescriptions');
  if (fs.existsSync(repCsd)) parcourir(repCsd);
  for (const f of fichiersCsd) {
    sources.csd++;
    let langue = 'en';
    for (const ligne of decoderCsd(fs.readFileSync(f)).split(/\r?\n/)) {
      const l = ligne.trim();
      if (l.startsWith('description')) langue = 'en';
      else if (l.startsWith('lang ')) langue = /"French"/.test(l) ? 'fr' : null;
      else if (langue && l.includes('"')) lire(langue, l);
    }
  }
  return sources;
}

export function buildGlossary() {
  const dossier = dossierExport();
  const en = table('KeywordPopups');
  const fr = table('KeywordPopups', 'French');
  const bases = table('BaseItemTypes');
  const basesFr = table('BaseItemTypes', 'French');
  const monnaies = table('CurrencyItems');
  const monnaiesFr = table('CurrencyItems', 'French');
  const refObjets = table('KeywordPopupItemReference');
  const monnaieDe = new Map(monnaies.map((c) => [c.BaseItemType, c]));
  const bilan = { lignes: en.length, ecartees: 0, objetsSansDescription: 0, refAffixes: 0, sansDefinition: 0, maison: 0, frManquant: 0, liensSansCible: new Map() };

  // 1. Termes : définition écrite, ou objet de référence (monnaies : nom et description de l'objet)
  const brut = new Map(); // Id -> { t, d, tEn, dEn }
  for (const r of en) {
    const f = fr[r._i] || r;
    if (aEcarter(r)) { bilan.ecartees++; continue; }
    if (r.ModReference != null) { bilan.refAffixes++; continue; } // affixes de l'Arbre de la genèse, non repris (S5)
    if (r.ItemReference != null) {
      const ref = refObjets[r.ItemReference];
      const c = ref && monnaieDe.get(ref.BaseItemType);
      if (!c?.Description) { bilan.objetsSansDescription++; continue; }
      brut.set(r.Id, {
        tEn: bases[ref.BaseItemType].Name,
        t: basesFr[ref.BaseItemType]?.Name,
        dEn: c.Description,
        d: monnaiesFr?.[c._i]?.Description,
      });
      continue;
    }
    if (!r.Term || !r.Definition) { bilan.sansDefinition++; continue; } // abréviations (ALIAS) et lignes vides
    brut.set(r.Id, { tEn: r.Term, t: f.Term, dEn: r.Definition, d: f.Definition });
  }

  // 2. Cible d'un lien : identifiant exact, abréviation, ou même identifiant aux espaces et à la casse près
  // (« Presence » écrit « Presence  », « Débuff », « Hits » pour Hit, « passive_keystone_mind_over_matter »)
  const cle = (k) => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^passive_keystone_/, '').replace(/[\s_-]+/g, '');
  const parCle = new Map([...brut.keys()].map((k) => [cle(k), k]));
  const cible = (id) => {
    const k = ALIAS[id] || id;
    if (brut.has(k)) return k;
    const c = cle(k);
    return parCle.get(c) || (c.endsWith('s') && parCle.get(c.slice(0, -1))) || null;
  };
  const noterSansCible = (texte) => {
    for (const [id] of liens(texte)) if (!cible(id)) bilan.liensSansCible.set(id, (bilan.liensSansCible.get(id) || 0) + 1);
  };

  const entries = {};
  for (const [id, e] of brut) {
    const terme = maison().choisir('termes', retirerMarquage(e.tEn).trim(), retirerMarquage(String(e.t || '')).trim());
    const definition = maison().choisir('definitions', e.dEn, e.d);
    noterSansCible(e.dEn);
    noterSansCible(definition.texte);
    const m = partiesMaison({ nom: terme.maison, definition: definition.maison });
    const sansFr = terme.anglais || definition.anglais;
    if (m) bilan.maison++;
    if (sansFr) bilan.frManquant++;
    entries[id] = {
      t: terme.texte,
      d: versHtml(definition.texte, cible),
      tEn: retirerMarquage(e.tEn).trim(),
      dEn: versHtml(e.dEn, cible),
      ...(m ? { maison: m } : {}),
      ...(sansFr ? { frManquant: true } : {}),
    };
  }

  // 3. Formes : chaque « [Id|texte] » des textes du jeu (tables et descriptions de stats), par langue
  const compte = { fr: new Map(), en: new Map() }; // forme -> Map(Id -> n)
  const ajouter = (langue, forme, idBrut) => {
    const id = cible(idBrut);
    const f = String(forme || '').trim().toLowerCase();
    if (!id || f.length < 3 || /^\d/.test(f) || SKIP_FORMS.has(f) || /[{}<>%]/.test(f)) return;
    const c = compte[langue];
    if (!c.has(f)) c.set(f, new Map());
    c.get(f).set(id, (c.get(f).get(id) || 0) + 1);
  };
  const lireTexte = (langue, texte) => {
    for (const [id, txt] of liens(texte)) {
      // « [Id] » sans texte affiche l'identifiant : un mot anglais, compté seulement dans les textes anglais
      if (txt === undefined) { if (langue === 'en') ajouter('en', id, id); }
      else ajouter(langue, txt, id);
    }
  };
  // le titre d'un terme est toujours une de ses formes (poids fort)
  for (const [id, e] of Object.entries(entries)) {
    for (let i = 0; i < 3; i++) {
      ajouter('fr', e.t, id);
      ajouter('en', e.tEn, id);
    }
  }
  const sources = { tables: 0, csd: 0 };
  parcourirTextes(dossier, (langue, texte) => lireTexte(langue, texte), sources);

  // 4. Choix de la cible de chaque forme :
  // - une forme identique au titre d'un terme renvoie toujours à ce terme (« drain » -> Drain, pas Drain de Vie) ;
  // - un mot isolé d'un titre composé n'est pas gardé (« vie » seul ne doit pas ouvrir « Drain de Vie ») ;
  // - sinon, le terme le plus souvent lié à cette forme dans les textes du jeu ;
  // - une forme doit ressembler au terme (un mot qui commence comme un mot de son titre, ou de son identifiant) :
  //   le jeu lie parfois un mot courant à un terme (« [Hit|toujours] »), à ne pas souligner partout ;
  // - dans les textes français, les mots anglais restés non traduits (« minions », « shocks ») sont écartés : ils
  //   restent reconnus comme formes anglaises.
  const sansAccents = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const racines = (s) => sansAccents(String(s || '')).replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^a-z]+/).filter((w) => w.length >= 3);
  const racinesDe = new Map(Object.entries(entries).map(([id, e]) => [id, [...racines(e.t), ...racines(e.tEn), ...racines(id.replace(/([a-z])([A-Z])/g, '$1 $2'))]]));
  const ressemble = (f, id) => {
    const r = racinesDe.get(id);
    return racines(f).some((w) => r.some((t) => {
      const n = Math.min(4, w.length, t.length);
      return w.slice(0, n) === t.slice(0, n);
    }));
  };
  const ecartees = { fr: [], en: [] };
  // nombre d'emplois (soulignés ou non) des formes d'un seul mot qui ne ressemblent pas à leur terme
  const emploisDe = { fr: new Map(), en: new Map() };
  for (const langue of ['fr', 'en']) {
    for (const [f, m] of compte[langue]) {
      if (/\s/.test(f)) continue; // plusieurs mots : expression précise, gardée
      const id = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
      if (!ressemble(f, id)) emploisDe[langue].set(f, 0);
    }
  }
  parcourirTextes(dossier, (langue, texte) => {
    const e = emploisDe[langue];
    for (const mot of texte.matchAll(/[\p{L}'’\/-]+/gu)) {
      const w = mot[0].toLowerCase().replace(/^[ldsnmtj]['’]/, '');
      if (e.has(w)) e.set(w, e.get(w) + 1);
      else if (e.has(mot[0].toLowerCase())) e.set(mot[0].toLowerCase(), e.get(mot[0].toLowerCase()) + 1);
    }
  });
  for (const langue of ['fr', 'en']) for (const [f, n] of emploisDe[langue]) if (!n) emploisDe[langue].delete(f);
  const choisir = (c, cleTitre, langue) => {
    const parTitre = new Map();
    for (const [id, e] of Object.entries(entries)) if (e[cleTitre] && !parTitre.has(e[cleTitre].toLowerCase())) parTitre.set(e[cleTitre].toLowerCase(), id);
    const out = {};
    for (const [f, m] of [...c].sort((a, b) => a[0].localeCompare(b[0]))) {
      if (parTitre.has(f)) {
        out[f] = parTitre.get(f);
        continue;
      }
      const id = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      const mots = String(entries[id][cleTitre] || '').toLowerCase().split(/[\s'’-]+/);
      if (mots.length > 1 && (mots.includes(f) || mots.includes(`${f}s`) || mots.includes(f.replace(/s$/, '')))) continue; // pluriel compris
      if (langue === 'fr' && compte.en.get(f)?.has(id) && entries[id].tEn.toLowerCase() !== entries[id].t.toLowerCase()) { ecartees.fr.push(`${f} (anglais)`); continue; }
      if (!/\s/.test(f) && !ressemble(f, id)) {
        // mot courant que le jeu ne souligne qu'en passant : écarté (« toujours » : 2 fois sur 1 260)
        const n = m.get(id);
        const emplois = emploisDe[langue].get(f);
        if (emplois == null || n / Math.max(1, emplois) < PART_MINIMALE) { ecartees[langue].push(`${f} → ${id}`); continue; }
      }
      out[f] = id;
    }
    return out;
  };
  const forms = choisir(compte.fr, 't', 'fr');
  const formsEn = choisir(compte.en, 'tEn', 'en');
  // la Garde nocturne (Nightguard) n'a pas de terme à elle : sans cela, elle renverrait à la Garde, une autre mécanique
  if (entries.EmbraceTheNight) {
    forms['garde nocturne'] ??= 'EmbraceTheNight';
    formsEn.nightguard ??= 'EmbraceTheNight';
  }
  bilan.formesEcartees = ecartees;

  return {
    entries,
    forms,
    formsEn,
    _bilan: { ...bilan, termes: Object.keys(entries).length, formes: Object.keys(forms).length, formesEn: Object.keys(formsEn).length, sources, liensSansCible: [...bilan.liensSansCible] },
  };
}
