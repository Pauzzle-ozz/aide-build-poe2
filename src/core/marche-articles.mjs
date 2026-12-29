// Les articles du marché : chaque chose dont on connaît un prix, avec son nom français et sa fiche du wiki.
//
// poe.ninja ne connaît que les noms anglais : on les retrouve dans nos données. Un article vendu à plusieurs niveaux, raretés ou versions
// (Gemme brute, Tablette, Unique runeforgé) en fait plusieurs, de la même `famille`.
// Sans module Node : navigateur, serveur et outils d'IA. Lecture des prix : marche.mjs.
import { norm } from './text.mjs';
import { peuSur, prixUnique, rayonDeType, sansForge } from './marche.mjs';

const court = (id) => String(id).split('/').pop();
/** Un morceau d'adresse : « Runemastered Silk Robe » → « runemastered-silk-robe ». */
const enAdresse = (nom) => nom.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---------------------------------------------------------------- De quoi parle un nom anglais

/** Nom anglais → { rubrique, id, nom, icone } : la fiche du wiki de tout ce qui s'échange (les Uniques à part). */
function fichesParNom(data) {
  const m = new Map();
  const ajouter = (rubrique, liste, lire) => {
    for (const x of liste || []) {
      const f = { rubrique, id: x.id, ...lire(x) };
      const cle = f.nom.en.toLowerCase();
      if (!m.has(cle)) m.set(cle, f);
    }
  };
  const deBase = (x) => ({ nom: x.nom, icone: x.icone });
  ajouter('artisanat', data.objets.artisanatListe, deBase);
  ajouter('artisanat', data.monde?.monnaiesListe, deBase);
  ajouter('augmentations', data.objets.augmentationsListe, deBase);
  ajouter('gemmes', data.gems.filter((g) => g.kind === 'lineage'), (g) => ({ nom: { fr: g.name, en: g.nameEn }, icone: g.iconUrl }));
  return m;
}
const memoire = new WeakMap();
function fiches(data) {
  if (!memoire.has(data)) memoire.set(data, fichesParNom(data));
  return memoire.get(data);
}

/** Ce qu'est l'article d'une adresse que personne ne vend : { rubrique, id, nom, icone }, ou null. */
export const ficheParId = (data, id) => [...fiches(data).values()].find((f) => court(f.id) === id) || null;

const RARETES = { Normal: { fr: 'Normale', en: 'Normal' }, Magic: { fr: 'Magique', en: 'Magic' }, Rare: { fr: 'Rare', en: 'Rare' } };
const NIVEAU = /^(.*) \(Level (\d+)\)$/;

// ---------------------------------------------------------------- Articles

const chiffres = (p) => ({ divins: p.divins, nombre: p.nombre, peuSur: peuSur(p.nombre), semaine: p.semaine });

/** Un article de la Bourse : son nom français, sa fiche, et ce qui le distingue des autres du même nom. */
function article(data, x, noms) {
  const [, sansNiveau, niveau] = x.en.match(NIVEAU) || [null, x.en, null];
  const f = fiches(data).get(sansNiveau.toLowerCase());
  const rarete = x.rarete && RARETES[x.rarete];
  const precision = niveau ? { fr: `niveau ${niveau}`, en: `level ${niveau}` } : rarete || null;
  // sans fiche : le même genre d'identifiant qu'un Unique du wiki (« The_Grand_Project »)
  const famille = f ? court(f.id) : sansNiveau.replace(/'/g, '').replace(/[^A-Za-z0-9]+/g, '_');
  const unique = x.type.startsWith('Unique');
  return {
    id: precision ? `${famille}-${niveau || enAdresse(x.rarete)}` : famille,
    famille,
    rayon: rayonDeType.get(x.type).mot,
    type: x.type,
    nom: f?.nom || { fr: noms[sansNiveau] || sansNiveau, en: sansNiveau },
    ...(precision ? { precision } : {}),
    ...(niveau ? { niveau: Number(niveau) } : {}),
    ...(f ? { icone: f.icone, wiki: { rubrique: f.rubrique, id: f.id } } : { icone: fiches(data).get(x.base?.toLowerCase())?.icone }),
    ...(unique ? { unique, base: fiches(data).get(x.base?.toLowerCase())?.nom } : {}),
    ...chiffres(x),
  };
}

const TYPE_DE_CLASSE = { Amulet: 'UniqueAccessories', Ring: 'UniqueAccessories', Belt: 'UniqueAccessories', Jewel: 'UniqueJewels', LifeFlask: 'UniqueFlasks', ManaFlask: 'UniqueFlasks', UtilityFlask: 'UniqueCharms' };
const typeDUnique = (inventaire, classe) => TYPE_DE_CLASSE[classe] || (inventaire === 'Weapon' ? 'UniqueWeapons' : 'UniqueArmours');

/** Les Uniques du wiki, avec ou sans prix, chacun suivi de ses versions runeforgées ; puis ceux qui se vendent sans avoir de fiche. */
function uniques(data, table, noms) {
  const o = data.objets;
  const out = [];
  const pris = new Set();
  const base = (en) => o.basesParNom.get(norm(en))?.nom || { fr: en, en };
  for (const u of o.uniquesListe) {
    const la = o.bases.get(u.base);
    const p = prixUnique(table, u.nom.en, la?.nom.en);
    const id = court(u.id);
    const commun = { famille: id, rayon: 'uniques', type: typeDUnique(o.classes.get(u.classe)?.inventaire, u.classe), nom: u.nom, icone: u.icone, wiki: { rubrique: 'uniques', id: u.id }, unique: true };
    // plusieurs Uniques ont le même nom (Grand Spectre) : prixUnique se rabat sur une autre base, qui est à un autre
    const autre = p && o.uniquesListe.some((x) => x !== u && x.nom.en === u.nom.en && o.bases.get(x.base)?.nom.en === sansForge(p.base));
    const sien = p && !autre ? p : null;
    out.push({ ...commun, id, base: la?.nom, ...(sien ? chiffres({ ...sien, nombre: sien.annonces }) : { divins: null }) });
    if (!sien) continue;
    pris.add(`${u.nom.en}/${sien.base}`);
    for (const [b, divins, annonces, semaine] of table.lignes[u.nom.en]) {
      if (b === sien.base || sansForge(b) !== sansForge(sien.base)) continue;
      pris.add(`${u.nom.en}/${b}`);
      out.push({ ...commun, id: `${id}-${enAdresse(b)}`, base: base(b), precision: base(b), secondaire: true, ...chiffres({ divins, nombre: annonces, semaine }) });
    }
  }
  for (const [en, lignes] of Object.entries(table?.lignes || {})) {
    for (const [b, divins, annonces, semaine] of lignes) {
      if (pris.has(`${en}/${b}`)) continue;
      const u = o.uniquesParNom.get(norm(en));
      const laBase = o.basesParNom.get(norm(b));
      const famille = u ? court(u.id) : en.replace(/'/g, '').replace(/[^A-Za-z0-9]+/g, '_');
      out.push({
        id: `${famille}-${enAdresse(b)}`, famille, rayon: 'uniques', type: typeDUnique(o.classes.get(laBase?.classe)?.inventaire, laBase?.classe),
        nom: u?.nom || { fr: noms[en] || en, en }, precision: base(b), base: base(b), unique: true,
        ...(u ? { icone: u.icone, wiki: { rubrique: 'uniques', id: u.id } } : { icone: laBase?.icone }),
        ...(sansForge(b) !== b ? { secondaire: true } : {}),
        ...chiffres({ divins, nombre: annonces, semaine }),
      });
    }
  }
  return out;
}

/**
 * Tous les articles du marché dans une ligue.
 * @param data les données d'origine, pas la vue anglaise de l'interface (web/src/lang.jsx), qui échange les noms des gemmes
 * @param table tablePrix, ou null @param bourse tableBourse, ou null @param noms nom français des Uniques sans fiche (data/marche.json)
 * @returns [{ id, famille, rayon, type, nom: { fr, en }, precision?, base?, icone?, wiki?: { rubrique, id }, unique?, secondaire?: version à ne
 *   montrer qu'avec les autres de sa famille, divins: null sans prix connu, nombre, peuSur, semaine }]
 */
export function articlesDuMarche({ data, table, bourse, noms = {} }) {
  const deLaBourse = (bourse?.articles || []).map((x) => article(data, x, noms));
  return [...deLaBourse, ...(table ? uniques(data, table, noms) : [])];
}

/** L'article d'une adresse, ou celui d'une fiche du wiki : s'il se vend à plusieurs niveaux, le plus cher. */
export const articleParId = (articles, id) => articles.find((a) => a.id === id)
  || articles.filter((a) => a.famille === id && !a.secondaire).sort((a, b) => (b.divins || 0) - (a.divins || 0))[0] || null;
/** Les autres niveaux, raretés ou versions d'un article, dans l'ordre où on les compare. */
export const autresVersions = (articles, a) => articles.filter((x) => x.famille === a.famille && x !== a)
  .sort((x, y) => (y.niveau || 0) - (x.niveau || 0) || (y.divins || 0) - (x.divins || 0));

/** Cette fiche du wiki a-t-elle un prix à chercher au marché ? */
export const seVend = (rubrique, it) => rubrique === 'uniques' || rubrique === 'augmentations' || rubrique === 'artisanat' || rubrique === 'bases'
  || (rubrique === 'delire' && it.genre !== 'talent') || (rubrique === 'gemmes' && it.kind === 'lineage');

/** Les articles que quelqu'un nomme, en français ou en anglais : ce nom exactement, sinon ceux qui en ont tous les mots. */
export function articlesNommes(articles, texte) {
  const t = norm(texte);
  if (!t) return { exacts: [], proches: [] };
  const complet = (a, l) => norm(`${a.nom[l]}${a.precision ? ` ${a.precision[l]}` : ''}`);
  const simple = t.replace(/[(),:]/g, ' ').replace(/\s+/g, ' ').trim();
  const precis = articles.filter((a) => ['fr', 'en'].some((l) => complet(a, l) === simple));
  const exacts = precis.length ? precis : articles.filter((a) => ['fr', 'en'].some((l) => norm(a.nom[l]) === t));
  const mots = simple.split(' ');
  return { exacts, proches: exacts.length ? [] : articles.filter((a) => !a.secondaire && ['fr', 'en'].some((l) => mots.every((m) => complet(a, l).includes(m)))) };
}
