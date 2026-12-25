// Affixes du wiki : une famille par effet (préfixe ou suffixe), ses Paliers sur chaque sorte d'objet, et ce qui la donne.
// Sans module Node : navigateur et tests. Règles d'apparition : items-logic.mjs.
import { DOMAINES, affixesPossibles } from './items-logic.mjs';
import { lignesMod } from './items-model.mjs';
import { ORDRE_THEMES, TITRE_THEME, themeDe } from './items-editeur.mjs';
import { GROUPES_CLASSES } from './wiki-filtres.mjs';

/** Sorte d'objet visée (domaine des mods) : l'équipement n'est pas précisé dans l'identifiant. */
const LIEUX = { [DOMAINES.joyau]: 'joyau', [DOMAINES.flacon]: 'flacon', [DOMAINES.piece]: 'piece' };
const GENRES_AFFIXES = ['prefixe', 'suffixe'];

/** Les tirages possibles sur une base, un par origine. */
const TIRAGES = [
  ['naturel', () => ({ genres: GENRES_AFFIXES })],
  ['corruption', () => ({ genres: ['corruption'] })],
  ['profane', () => ({ genres: GENRES_AFFIXES, domaine: DOMAINES.profane })],
  ['sang', () => ({ genres: GENRES_AFFIXES, domaine: DOMAINES.marqueDeSang })],
];

/** « joyau-suffixe-IncreasedCastSpeed » : le même effet se tire à part sur l'équipement, sur un joyau et sur un joyau à rayon. */
export function idFamille(origine, mod) {
  const lieu = mod.passifs ? 'rayon' : LIEUX[mod.domaine];
  return [origine !== 'naturel' && origine, lieu, mod.genre !== 'corruption' && mod.genre, mod.groupe.replace(/\W/g, '')].filter(Boolean).join('-');
}

const parNiveau = (a, b) => b.niveau - a.niveau || a.id.localeCompare(b.id);
const cleDe = (mods) => mods.map((m) => m.id).join();

/** Familles possibles sur une base : Map id → { id, origine, mods } (mods du Palier 1 au dernier). */
function famillesSurBase(o, base) {
  const out = new Map();
  for (const [origine, options] of TIRAGES) {
    for (const m of affixesPossibles(base, o.modsListe, options())) {
      const id = idFamille(origine, m);
      if (!out.has(id)) out.set(id, { id, origine, mods: [] });
      out.get(id).mods.push(m);
    }
  }
  for (const f of out.values()) f.mods.sort(parNiveau);
  return out;
}

/**
 * Bases qui reçoivent les mêmes affixes, tirées une seule fois : [{ classe, bases, familles }].
 * (1 618 bases, mais une centaine de tirages : seules comptent les étiquettes que les affixes regardent.)
 */
function tirages(o) {
  const lues = new Set(o.modsListe.flatMap((m) => [...(m.poids || []), ...(m.poidsGeneration || [])].map(([t]) => t)));
  const out = new Map();
  for (const base of o.basesListe) {
    if (base.cachee) continue;
    const cle = `${base.classe}|${base.domaine}|${base.etiquettes.filter((t) => lues.has(t)).sort().join()}`;
    if (!out.has(cle)) out.set(cle, { classe: base.classe, bases: [], familles: famillesSurBase(o, base) });
    out.get(cle).bases.push(base);
  }
  return [...out.values()];
}

/**
 * Toutes les familles d'affixes : Map id → {
 *   id, origine, genre, groupe, domaine, theme, etiquettes, passifs?, familles (celles du jeu : un seul par objet),
 *   mods : tous, du plus haut niveau au plus bas ;
 *   tables : [{ mods, ou: [{ classe, bases }] }] : une par suite de Paliers différente, la plus longue d'abord }
 */
export function famillesAffixesWiki(o) {
  if (o._famillesWiki) return o._famillesWiki;
  const out = new Map();
  const poser = (id, origine, mods, classe, bases) => {
    const m = mods[0];
    if (!out.has(id)) out.set(id, { id, origine, genre: m.genre, groupe: m.groupe, domaine: m.domaine, passifs: m.passifs, theme: themeDe(m), tables: new Map() });
    const { tables } = out.get(id);
    const cle = cleDe(mods);
    if (!tables.has(cle)) tables.set(cle, { mods, ou: new Map() });
    const { ou } = tables.get(cle);
    if (!ou.has(classe)) ou.set(classe, { classe, bases: [] });
    ou.get(classe).bases.push(...bases);
  };
  for (const t of tirages(o)) for (const f of t.familles.values()) poser(f.id, f.origine, f.mods, t.classe, t.bases);

  // ce que seul un objet d'artisanat pose : aucune base ne peut le recevoir au hasard
  const naturels = new Set([...out.values()].flatMap((f) => [...f.tables.values()].flatMap((t) => t.mods.map((m) => m.id))));
  for (const a of o.artisanatListe) {
    for (const g of a.garantit || []) {
      for (const id of g.mods) {
        const m = o.mods.get(id);
        if (!m || naturels.has(id)) continue;
        const cibles = g.base ? [[o.bases.get(g.base)?.classe, [o.bases.get(g.base)]]] : g.classes.map((c) => [c, basesDeClasse(o, c)]);
        for (const [classe, bases] of cibles) poser(idFamille('artisanat', m), 'artisanat', [m], classe, bases.filter(Boolean));
      }
    }
  }

  for (const f of out.values()) {
    f.tables = [...f.tables.values()]
      .map((t) => ({ mods: t.mods, ou: [...t.ou.values()].map((x) => ({ ...x, bases: [...new Set(x.bases)] })) }))
      .sort((a, b) => b.mods.length - a.mods.length || nbBases(b) - nbBases(a));
    f.mods = [...new Set(f.tables.flatMap((t) => t.mods))].sort(parNiveau);
    f.familles = [...new Set(f.mods.flatMap((m) => m.familles || []))];
    f.etiquettes = f.mods[0].etiquettes || [];
  }
  o._famillesWiki = out;
  return out;
}
/** Bases proposées d'un type d'objet. */
function basesDeClasse(o, classe) {
  if (!o._basesParClasse) {
    o._basesParClasse = new Map();
    for (const b of o.basesListe) if (!b.cachee) o._basesParClasse.set(b.classe, [...(o._basesParClasse.get(b.classe) || []), b]);
  }
  return o._basesParClasse.get(classe) || [];
}
const nbBases = (t) => t.ou.reduce((n, x) => n + x.bases.length, 0);

/** Lignes d'un effet avec sa plage entière, du plus faible Palier au plus fort : « +(10-214) de Vie maximale ». */
export function etendue(o, mods, lang = 'fr') {
  const [fort] = mods;
  const memes = mods.length > 1 && fort.stats?.length && mods.every((m) => m.stats?.length === fort.stats.length && m.stats.every(([id], i) => id === fort.stats[i][0]));
  if (!memes) return lignesMod(o, fort, null, lang);
  const bornes = fort.stats.map((_, i) => {
    const min = Math.min(...mods.map((m) => m.stats[i][1]));
    const max = Math.max(...mods.map((m) => m.stats[i][2]));
    return min === max ? min : { min, max };
  });
  const lignes = lignesMod(o, fort, bornes, lang);
  // « un Carreau supplémentaire » puis « 2 Carreaux » : la plage n'a pas de phrase à elle, on montre le plus fort
  return lignes.some((l) => /\d-\d/.test(l)) ? lignes : lignesMod(o, fort, null, lang);
}

/**
 * Affixes possibles sur une base, pour sa fiche : [{ origine, genre, nombre, themes: [{ id, titre, familles: [{ id, mods, atteints }] }] }].
 * @param niveau niveau de l'objet : `atteints` compte les Paliers qui peuvent tomber, les familles sans aucun sont laissées de côté
 */
export function affixesDeBase(o, base, { niveau = null } = {}) {
  o._affixesBase ||= new Map();
  if (!o._affixesBase.has(base.id)) o._affixesBase.set(base.id, [...famillesSurBase(o, base).values()]);
  const groupes = new Map();
  for (const f of o._affixesBase.get(base.id)) {
    const atteints = f.mods.filter((m) => !niveau || m.niveau <= niveau);
    if (!atteints.length) continue;
    const [m] = f.mods;
    const cle = GENRES_AFFIXES.includes(m.genre) && f.origine === 'naturel' ? m.genre : f.origine;
    if (!groupes.has(cle)) groupes.set(cle, { id: cle, origine: f.origine, genre: m.genre, nombre: 0, themes: new Map() });
    const g = groupes.get(cle);
    g.nombre++;
    const theme = themeDe(m);
    if (!g.themes.has(theme)) g.themes.set(theme, []);
    g.themes.get(theme).push({ id: f.id, genre: m.genre, mods: f.mods, atteints });
  }
  return ['prefixe', 'suffixe', 'corruption', 'profane', 'sang'].filter((id) => groupes.has(id)).map((id) => {
    const g = groupes.get(id);
    return { ...g, themes: ORDRE_THEMES.filter((t) => g.themes.has(t)).map((t) => ({ id: t, titre: TITRE_THEME[t], familles: g.themes.get(t) })) };
  });
}

// ---------------------------------------------------------------- Sur quels objets

const DEFENSES = [['str', 'Armure'], ['dex', 'Évasion'], ['int', "Bouclier d'énergie"]];
/** Défenses d'une pièce d'armure, d'après ses étiquettes : « Armure / Évasion » ; null pour un autre objet. */
export function defenseDe(base) {
  const t = base.etiquettes.find((e) => /^(str_|dex_|int_)+armour$/.test(e));
  if (!t) return null;
  return DEFENSES.filter(([a]) => t.split('_').includes(a)).map(([, nom]) => nom).join(' / ');
}
const PEU = 3;
const LISIBLE = 8;
const liste = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : l[0] || '');
const nomsDe = (bases, lang) => {
  const ordinaires = bases.filter((b) => !b.runeforgee);
  return [...new Set((ordinaires.length ? ordinaires : bases).map((b) => b.nom[lang] || b.nom.fr))];
};

/** Lesquels, quand l'affixe ne va pas sur toute la classe : « avec Évasion », « Armure seule », « sauf Couronne en or » ; null : tous. */
export function precisionDe(o, { classe, bases }, lang = 'fr') {
  const toutes = basesDeClasse(o, classe);
  if (bases.length >= toutes.length) return null;
  const ici = new Set(bases);
  const autres = nomsDe(toutes.filter((b) => !ici.has(b)), lang);
  if (autres.length <= PEU && autres.length < nomsDe(bases, lang).length) return `sauf ${liste(autres)}`;
  // toutes les bases d'une même défense : on nomme la défense
  const defenses = [...new Set(bases.map(defenseDe).filter(Boolean))].filter((d) => toutes.every((b) => defenseDe(b) !== d || ici.has(b)));
  const reste = nomsDe(bases.filter((b) => !defenses.includes(defenseDe(b))), lang);
  const noms = [...enClair(defenses, [...new Set(toutes.map(defenseDe).filter(Boolean))]), ...reste];
  return noms.length <= LISIBLE ? noms.join(', ') : `${nomsDe(bases, lang).length} bases sur ${nomsDe(toutes, lang).length}`;
}
/** Défenses en peu de mots : « avec Évasion » quand toutes celles qui en ont conviennent, « Évasion seule » sinon. */
function enClair(defenses, existantes) {
  if (existantes.length > 1 && existantes.every((d) => defenses.includes(d))) return ['toutes celles à défense'];
  for (const [, nom] of DEFENSES) {
    const avec = existantes.filter((d) => d.split(' / ').includes(nom));
    if (avec.length > 1 && avec.length === defenses.length && avec.every((d) => defenses.includes(d))) return [`avec ${nom}`];
  }
  const nb = (d) => d.split(' / ').length;
  return [...defenses].sort((a, b) => nb(a) - nb(b)).map((d) => (nb(d) === 1 ? `${d} seul${/^B/.test(d) ? '' : 'e'}` : nb(d) === 2 ? d : 'les trois défenses'));
}

/** Nom d'un type d'objet au pluriel ; « Armures de torse », comme dans le reste du wiki : « Armure » est aussi une défense. */
export const nomClasse = (o, classe, lang = 'fr') => (classe === 'Body Armour' && lang !== 'en' ? 'Armures de torse' : o.classes.get(classe)?.nom[lang] || classe);

/**
 * Les objets d'une table, en peu de mots : [{ nom, precision, classes }]. Un emplacement entier est nommé d'un coup (« Pièces d'armure »).
 */
export function nomsDesObjets(o, ou, lang = 'fr') {
  const entieres = new Map(ou.map((x) => [x.classe, precisionDe(o, x, lang)]));
  const out = [];
  const vues = new Set();
  for (const [, titre, , classes] of GROUPES_CLASSES) {
    const connues = classes.filter((c) => c !== 'FishingRod' && o.classes.has(c));
    if (connues.length > 1 && titre !== 'Autres objets' && connues.every((c) => entieres.has(c) && !entieres.get(c))) {
      out.push({ nom: titre, precision: null, classes: connues });
      connues.forEach((c) => vues.add(c));
    }
    for (const c of classes) {
      if (!entieres.has(c) || vues.has(c)) continue;
      vues.add(c);
      out.push({ nom: nomClasse(o, c, lang), precision: entieres.get(c), classes: [c] });
    }
  }
  return out;
}

// ---------------------------------------------------------------- D'où ça vient, et avec quoi ça ne va pas

/** Objets d'artisanat qui posent un affixe de cette famille à coup sûr : [{ objet, effets: [{ sur, mods, hasard }] }], le plus fort d'abord. */
export function garantiesDeFamille(o, famille, lang = 'fr') {
  const ids = new Set(famille.mods.map((m) => m.id));
  const parForce = (a, b) => b.mods[0].niveau - a.mods[0].niveau;
  return o.artisanatListe
    .map((objet) => ({
      objet,
      effets: (objet.garantit || [])
        .map((g) => ({ sur: g.sur?.[lang] || o.bases.get(g.base)?.nom[lang] || '', mods: g.mods.filter((id) => ids.has(id)).map((id) => o.mods.get(id)), total: g.mods.length }))
        .filter((e) => e.mods.length)
        .map(({ total, ...e }) => ({ ...e, hasard: total > e.mods.length }))
        .sort(parForce),
    }))
    .filter((x) => x.effets.length)
    .sort((a, b) => parForce(a.effets[0], b.effets[0]));
}

/** Familles des affixes que pose un objet d'artisanat. */
export function famillesDeGarantie(o, objet) {
  const ids = new Set((objet.garantit || []).flatMap((g) => g.mods));
  return ids.size ? [...famillesAffixesWiki(o).values()].filter((f) => ['naturel', 'artisanat'].includes(f.origine) && f.mods.some((m) => ids.has(m.id))) : [];
}

/** Affixes qu'un même objet ne peut pas porter en plus de celui-ci (même famille du jeu), parmi ceux qui vont sur les mêmes bases. */
export function exclusifs(o, famille) {
  if (!GENRES_AFFIXES.includes(famille.genre)) return [];
  const bases = new Set(famille.tables.flatMap((t) => t.ou.flatMap((x) => x.bases)));
  return [...famillesAffixesWiki(o).values()].filter(
    (f) => f !== famille && GENRES_AFFIXES.includes(f.genre) && f.familles.some((x) => famille.familles.includes(x)) && f.tables.some((t) => t.ou.some((x) => x.bases.some((b) => bases.has(b)))),
  );
}

/** Os qui peuvent poser cet affixe Profané : ils vont sur l'un de ses objets, et sur un objet d'assez haut niveau. */
export const osDeFamille = (o, famille) => {
  const classes = new Set(famille.tables.flatMap((t) => t.ou.map((x) => x.classe)));
  const niveau = famille.mods.at(-1).niveau;
  return o.artisanatListe.filter((a) => a.genre === 'os' && a.id !== 'AbyssalBenchTicketBreach' && a.classes?.some((c) => classes.has(c)) && (!a.objetMax || a.objetMax >= niveau) && (a.modMin || 0) <= famille.mods[0].niveau);
};
