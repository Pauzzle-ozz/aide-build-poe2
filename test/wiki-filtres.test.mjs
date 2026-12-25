// Filtres du wiki (src/core/wiki-filtres.mjs), sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { ACTES, FILTRES, GROUPES_CLASSES, facettes, filtrerSections, itemLevel, nombreFiltres, passe, themesDe } from '../src/core/wiki-filtres.mjs';

const { gems, items, tree, objets: o } = loadData();
const classes = new Map(items.bases.map((b) => [b.itemClass, b.classPluralFr]));
const ctx = { lang: 'fr', classes, categories: o.categoriesAug };
const ARTICLES = {
  passifs: Object.values(tree.nodes).filter((n) => n.name && n.stats && ['keystone', 'notable', 'normal', 'jewel'].includes(n.type)),
  gemmes: gems.filter((g) => g.obtention !== 'indisponible'),
  uniques: items.uniques,
  bases: items.bases,
  artisanat: o.artisanatListe,
  augmentations: o.augmentationsListe,
};
const options = (rubrique, choix = {}) => new Map(facettes(ARTICLES[rubrique], rubrique, choix, ctx).map((f) => [f.id, new Map(f.options.map((x) => [x.id, x]))]));

test('chaque choix proposé laisse exactement le nombre annoncé, même par-dessus un autre filtre', () => {
  const poses = { gemmes: { etiquettes: ['Sort'] }, uniques: { niveau: 'acte2' }, bases: { attribut: 'str' }, augmentations: { pour: 'Boots' }, passifs: { theme: 'Feu' }, artisanat: {} };
  for (const [rubrique, articles] of Object.entries(ARTICLES)) {
    for (const choix of [{}, poses[rubrique]]) {
      for (const f of facettes(articles, rubrique, choix, ctx)) {
        for (const x of f.options) {
          const avec = { ...choix, [f.id]: f.plusieurs ? [...(choix[f.id] || []), x.id] : x.id };
          assert.equal(articles.filter((it) => passe(it, rubrique, avec, ctx)).length, x.nombre, `${rubrique}, ${f.nom} : ${x.nom}`);
          assert.ok(x.nombre > 0 && x.nom && x.nom !== 'undefined', `${rubrique}, ${f.nom} : ${x.id}`);
        }
      }
    }
  }
});

test('les types d\'objets sont tous rangés par emplacement, et portent leur nom français', () => {
  const ranges = GROUPES_CLASSES.flatMap(([, , , l]) => l);
  assert.deepEqual([...classes.keys()].filter((c) => !ranges.includes(c)), []);
  assert.equal(new Set(ranges).size, ranges.length);
  // une ou deux mains : comme le dit le jeu
  const deux = GROUPES_CLASSES.find(([id]) => id === 'deux-mains')[3];
  for (const b of o.bases.values()) if (ranges.includes(b.classe)) assert.equal(b.etiquettes.includes('twohand'), deux.includes(b.classe), b.classe);
  assert.equal(options('uniques').get('type').get('Helmet').nom, 'Casques');
});

test('niveau : les actes se suivent sans trou ; de tant à tant ; un objet sans niveau connu reste dehors', () => {
  for (let i = 1; i < ACTES.length; i++) assert.equal(ACTES[i].de, ACTES[i - 1].a + 1);
  const entre = ARTICLES.uniques.filter((it) => passe(it, 'uniques', { niveau: { de: 16, a: 20 } }, ctx));
  assert.ok(entre.length && entre.every((it) => itemLevel(it) >= 16 && itemLevel(it) <= 20));
  assert.equal(ARTICLES.uniques.filter((it) => passe(it, 'uniques', { niveau: { de: 80, a: null } }, ctx)).every((it) => itemLevel(it) >= 80), true);
  const octroyee = gems.find((g) => g.obtention === 'objet');
  assert.equal(passe(octroyee, 'gemmes', { niveau: 'acte1' }, ctx), false);
  assert.equal(itemLevel({ requirements: ['Level 27, 33 Str'] }), 27);
});

test('attributs requis, dans les deux langues', () => {
  const lame = items.uniques.find((u) => u.id === 'Hiltless');
  assert.ok(passe(lame, 'uniques', { attribut: 'str+dex' }, ctx));
  assert.ok(passe({ ...lame, requirements: lame.requirementsEn }, 'uniques', { attribut: 'str+dex' }, ctx));
  assert.equal(passe(lame, 'uniques', { attribut: 'str' }, ctx), false);
});

test('étiquettes : elles s\'ajoutent, et la liste ne propose plus celles qui sont choisies', () => {
  const choix = { etiquettes: ['Sort', 'Foudre'] };
  const l = ARTICLES.gemmes.filter((g) => passe(g, 'gemmes', choix, ctx));
  assert.ok(l.length && l.every((g) => g.tags.includes('Sort') && g.tags.includes('Foudre')));
  const f = options('gemmes', choix).get('etiquettes');
  assert.ok(!f.has('Sort') && !f.has('Foudre') && f.size > 3);
  assert.equal(nombreFiltres('gemmes', choix), 1);
  assert.equal(nombreFiltres('gemmes', { etiquettes: null, niveau: { de: null, a: null }, arme: null }), 0);
});

test('thèmes : lus dans le texte français, même en anglais ; « charme » n\'est pas une arme', () => {
  const n = ARTICLES.passifs.find((x) => x.nameEn === 'Avatar of Fire');
  const en = { ...n, name: n.nameEn, nameEn: n.name, stats: n.statsEn, statsEn: n.stats };
  assert.ok(themesDe(n).includes('Feu'));
  assert.deepEqual(themesDe(en, 'en'), themesDe(n));
  assert.deepEqual(themesDe({ name: 'Durée des charmes', stats: [] }), []);
  assert.deepEqual(themesDe({ name: 'Aura renforcée', stats: [] }), []);
});

test('une Rune filtrée par objet montre son effet sur cet objet seulement', () => {
  const rune = o.augmentationsListe.find((a) => a.id.endsWith('/RuneFireLesser'));
  const it = { ...rune, name: rune.nom.fr, stats: ['tout'] };
  const sections = [{ id: 'a', depth: 1, items: [] }, { id: 'b', depth: 2, items: [it] }];
  assert.equal(filtrerSections(sections, 'augmentations', {}, ctx), sections);
  const [, s] = filtrerSections(sections, 'augmentations', { pour: 'Helmet' }, ctx);
  assert.match(s.items[0].stats.join(' '), /Résistance au feu/);
  assert.doesNotMatch(s.items[0].stats.join(' '), /Ajoute/);
  assert.equal(filtrerSections(sections, 'augmentations', { pour: 'Quiver' }, ctx)[1].items.length, 0);
});

test('toutes les rubriques ont leurs filtres, sans deux fois le même', () => {
  for (const [r, l] of Object.entries(FILTRES)) assert.equal(new Set(l.map((f) => f.id)).size, l.length, r);
});
