// Affixes et liens entre les fiches du wiki (src/core/wiki-affixes.mjs, wiki-fiches.mjs), sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import './alias-core.mjs';
import { augmentationsPossibles, lignesMod, paliersBase } from '../src/core/items-model.mjs';
import { affixesDeBase, defenseDe, etendue, exclusifs, famillesAffixesWiki, famillesDeGarantie, garantiesDeFamille, nomsDesObjets, osDeFamille } from '../src/core/wiki-affixes.mjs';
import { augmentationsDeBase, forgesDeBase, parEmplacement, uniquesDeBase } from '../src/core/wiki-fiches.mjs';
import { FILTRES } from '../src/core/wiki-filtres.mjs';

const { courtId, adresseDe, lireAdresse } = await import('../web/src/adresse.js');
const { objets: o } = loadData();
const familles = famillesAffixesWiki(o);
const base = (nom) => o.basesListe.find((b) => b.nom.fr === nom && !b.cachee);
const texte = (id, lang) => etendue(o, familles.get(id).mods, lang).join(' / ');
const tableDe = (f, b) => f.tables.find((t) => t.ou.some((x) => x.bases.includes(b)));

test('sur chaque base, les Paliers de la fiche sont ceux du jeu', () => {
  const vues = new Set();
  for (const b of o.basesListe) {
    const cle = `${b.classe}|${[...b.etiquettes].sort().join()}`;
    if (b.cachee || vues.has(cle)) continue;
    vues.add(cle);
    const attendus = paliersBase(o, b);
    let nb = 0;
    for (const f of familles.values()) {
      if (f.origine !== 'naturel') continue;
      const t = tableDe(f, b);
      if (!t) continue;
      t.mods.forEach((m, i) => assert.deepEqual(attendus.get(m.id), { palier: i + 1, nombre: t.mods.length }, `${b.nom.fr} : ${m.id}`));
      nb += t.mods.length;
    }
    assert.equal(nb, attendus.size, b.nom.fr);
  }
  assert.ok(vues.size > 100);
});

test('Vie maximale : une plage entière, et ses Paliers sur chaque sorte d\'objet', () => {
  assert.equal(texte('prefixe-IncreasedLife'), '+(10-250) de Vie maximale');
  assert.equal(texte('prefixe-IncreasedLife', 'en'), '+(10-250) to maximum Life');
  const t = tableDe(familles.get('prefixe-IncreasedLife'), base('Tiare kamasienne'));
  assert.equal(t.mods.length, 10);
  assert.deepEqual([t.mods[0].niveau, ...lignesMod(o, t.mods[0])], [65, '+(160-179) de Vie maximale']);
  assert.deepEqual([t.mods.at(-1).niveau, ...lignesMod(o, t.mods.at(-1))], [1, '+(10-19) de Vie maximale']);
  assert.deepEqual(nomsDesObjets(o, t.ou).map((x) => x.nom), ['Casques', 'Ceintures']);
});

test('un effet dont la phrase change avec le nombre montre son meilleur Palier', () => {
  assert.equal(texte('suffixe-AdditionalAmmo'), 'Charge 2 Carreaux supplémentaires');
});

test('chaque famille a un texte dans les deux langues, et une adresse à elle', () => {
  const adresses = new Set();
  for (const [id, f] of familles) {
    for (const lang of ['fr', 'en']) assert.ok(texte(id, lang).length > 3, `${id} ${lang}`);
    assert.equal(courtId(id), id);
    const a = adresseDe('library', null, { rubrique: 'affixes', id });
    assert.deepEqual(lireAdresse(a).wiki, { rubrique: 'affixes', id });
    adresses.add(a);
    // un seul effet par famille : sans quoi une plage commune n'aurait pas de sens
    assert.equal(new Set(f.mods.map((m) => m.genre)).size, 1, id);
    assert.ok(f.tables.length && f.tables.every((t) => t.mods.length && t.ou.every((x) => x.bases.length)), id);
  }
  assert.equal(adresses.size, familles.size);
});

test('fiche d\'une base : ce que la recherche avait relevé sur la Tiare kamasienne', () => {
  const b = base('Tiare kamasienne');
  const nombres = Object.fromEntries(affixesDeBase(o, b).map((g) => [g.id, g.themes.reduce((n, t) => n + t.familles.length, 0)]));
  assert.deepEqual(nombres, { prefixe: 8, suffixe: 12, corruption: 9, profane: 12, sang: 3 });
  assert.equal(affixesDeBase(o, b).find((g) => g.id === 'prefixe').nombre, 8);
});

test('fiche d\'une base : le niveau de l\'objet limite les Paliers', () => {
  const b = base('Tiare kamasienne');
  const vie = (niveau) => affixesDeBase(o, b, { niveau })[0].themes.flatMap((t) => t.familles).find((f) => f.id === 'prefixe-IncreasedLife');
  assert.equal(vie(null).atteints.length, 10);
  assert.equal(vie(40).atteints.length, 6);
  assert.equal(etendue(o, vie(40).atteints).join(), '+(10-99) de Vie maximale');
  assert.equal(vie(40).mods.length, 10); // la table montre toujours tous les Paliers
  // les Modificateurs Profanés demandent un objet de niveau 65
  assert.ok(!affixesDeBase(o, b, { niveau: 20 }).some((g) => g.id === 'profane'));
});

test('sur quels objets : la défense, l\'exception, ou l\'emplacement entier', () => {
  const noms = (id) => familles.get(id).tables.flatMap((t) => nomsDesObjets(o, t.ou).map((x) => (x.precision ? `${x.nom} (${x.precision})` : x.nom)));
  assert.ok(noms('suffixe-FireResistance').includes("Pièces d'armure"));
  assert.ok(noms('prefixe-LocalPhysicalDamageReductionRating').includes('Casques (Armure seule, les trois défenses)'));
  assert.ok(noms('prefixe-LocalPhysicalDamagePercent').includes('Dagues (sauf Lame éthérée)'));
  assert.equal(defenseDe(base('Tiare kamasienne')), "Bouclier d'énergie");
  assert.equal(defenseDe(base('Rubis')), null);
});

test('objets d\'artisanat et affixes se renvoient l\'un à l\'autre', () => {
  const essence = o.artisanatListe.find((a) => a.id === 'CurrencyLesserEssenceLife');
  assert.deepEqual(famillesDeGarantie(o, essence).map((f) => f.id), ['prefixe-IncreasedLife']);
  const vie = garantiesDeFamille(o, familles.get('prefixe-IncreasedLife'));
  assert.equal(vie[0].objet.nom.fr, 'Essence du Corps majeure');
  assert.equal(new Set(vie.map((g) => g.objet.id)).size, vie.length);
  assert.ok(vie.some((g) => g.objet === essence && g.effets.length === 2));
  for (const a of o.artisanatListe) {
    if (!a.garantit?.length) continue;
    const f = famillesDeGarantie(o, a);
    assert.ok(f.length, a.nom.fr);
    for (const x of f) assert.ok(garantiesDeFamille(o, x).some((g) => g.objet === a), `${a.nom.fr} : ${x.id}`);
  }
  // ce qui ne vient que de l'artisanat dit toujours de quoi
  for (const f of familles.values()) if (f.origine === 'artisanat') assert.ok(garantiesDeFamille(o, f).length, f.id);
});

test('« pas en même temps que » marche dans les deux sens', () => {
  const armure = familles.get('prefixe-LocalPhysicalDamageReductionRating');
  const evasion = familles.get('prefixe-LocalEvasionRating');
  assert.ok(exclusifs(o, armure).includes(evasion));
  for (const f of [...familles.values()].slice(0, 200)) for (const x of exclusifs(o, f)) assert.ok(exclusifs(o, x).includes(f), `${f.id} / ${x.id}`);
});

test('chaque Modificateur Profané nomme au moins un os qui peut le donner', () => {
  for (const f of familles.values()) if (f.origine === 'profane') assert.ok(osDeFamille(o, f).length, f.id);
});

test('base et Uniques : chaque Unique se retrouve sur la fiche de sa base', () => {
  for (const u of o.uniquesListe) assert.ok(uniquesDeBase(o, u.base).includes(u), u.nom.fr);
  const niveaux = uniquesDeBase(o, base('Rubis').id).map((u) => u.niveauRequis || 0);
  assert.deepEqual(niveaux, [...niveaux].sort((a, b) => a - b));
});

test('Enclume de Vérisium : une base mène à ses versions runeforgées', () => {
  const versions = forgesDeBase(o, base('Tiare kamasienne').id);
  assert.deepEqual(versions.map((b) => b.nom.fr), ['Tiare kamasienne runeforgée']);
  assert.deepEqual(forgesDeBase(o, versions[0].id), []);
});

test('Augmentations : le compte de la fiche est celui de la liste filtrée qu\'elle ouvre', () => {
  const filtre = FILTRES.augmentations.find((f) => f.id === 'pour');
  const ctx = { categories: o.categoriesAug };
  for (const nom of ['Tiare kamasienne', 'Arc de fanatique', 'Rubis']) {
    const b = base(nom);
    const n = augmentationsDeBase(o, b).reduce((a, t) => a + t.nombre, 0);
    assert.equal(n, augmentationsPossibles(o, b).length);
    assert.equal(n, o.augmentationsListe.filter((a) => filtre.valeurs(a, ctx).includes(b.classe)).length, nom);
  }
});

test('types d\'objets rangés par emplacement', () => {
  assert.deepEqual(parEmplacement(['Boots', 'Bow', 'Helmet']), [{ titre: 'Armes à deux mains', classes: ['Bow'] }, { titre: "Pièces d'armure", classes: ['Helmet', 'Boots'] }]);
});
