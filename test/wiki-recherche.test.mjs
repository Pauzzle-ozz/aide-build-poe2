// Recherche du wiki (src/core/wiki-recherche.mjs), sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { chercher, correspond, extrait, faireLexique, lire, noter, rangerSections } from '../src/core/wiki-recherche.mjs';
import { ABREVIATIONS, SYNONYMES } from '../src/core/wiki-synonymes.mjs';

const { gems, items, tree } = loadData();
const passifs = Object.values(tree.nodes).filter((n) => n.name && n.stats);
const RUBRIQUES = [{ id: 'passifs', articles: passifs }, { id: 'gemmes', articles: gems }, { id: 'uniques', articles: items.uniques }];
const trouver = (q) => chercher(RUBRIQUES, q);

test('le nom exact passe devant, et sa rubrique aussi', () => {
  for (const [q, rubrique] of [['Étincelle', 'gemmes'], ['Temporalis', 'uniques']]) {
    const [r] = trouver(q);
    assert.deepEqual([r.id, r.resultats[0].name], [rubrique, q]);
  }
});

test('sans accents ni majuscules, en français comme en anglais', () => {
  const premier = (q) => trouver(q)[0].resultats[0].name;
  for (const q of ['etincelle', 'ÉTINCELLE', '  étincelle ', 'spark']) assert.equal(premier(q), 'Étincelle', q);
  assert.ok(correspond({ name: "Cœur d'acier", stats: [] }, 'coeur acier'));
  // un effet se cherche aussi dans l'autre langue
  assert.ok(correspond({ name: 'X', stats: ['10% de Vie maximale'], statsEn: ['10% maximum Life'] }, 'maximum life'));
});

test('tous les mots doivent y être ; un nom compte plus qu\'un effet', () => {
  const articles = [
    { name: 'Rempart', stats: ['Dégâts de Feu'] },
    { name: 'Sceau de feu', stats: [] },
    { name: 'Feu', stats: [] },
    { name: 'Glace', stats: ['Dégâts de Froid'] },
  ];
  const noms = (q) => (chercher([{ id: 'x', articles }], q)[0]?.resultats || []).map((a) => a.name);
  assert.deepEqual(noms('feu'), ['Feu', 'Sceau de feu', 'Rempart']);
  assert.deepEqual(noms('degats feu'), ['Rempart']);
  assert.deepEqual(noms('feu froid'), []);
});

test('rien à chercher : aucun résultat, et le filtre laisse tout passer', () => {
  assert.deepEqual(trouver('  '), []);
  assert.ok(correspond(gems[0], ''));
  assert.deepEqual(trouver('zzzzqqq'), []);
});

const o = loadData().objets;
const glossaire = loadData().glossary;
const termes = Object.entries(glossaire.entries).map(([id, e]) => ({ id, name: e.t, nameEn: e.tEn, description: e.d }));
const objets = o.artisanatListe.map((a) => ({ id: a.id, name: a.nom.fr, nameEn: a.nom.en, description: a.texte.fr }));
const TOUT = [...RUBRIQUES, { id: 'bases', articles: items.bases }, { id: 'artisanat', articles: objets }, { id: 'glossaire', articles: termes }];
const tous = TOUT.flatMap((r) => r.articles);
const lexique = faireLexique({ glossaire, articles: () => tous });
const comprendre = (q) => chercher(TOUT, q, lexique);
const premierDe = (q, rubrique) => comprendre(q).find((r) => r.id === rubrique)?.resultats[0].name;
const notes = (q) => lire(q, lexique).notes.map((n) => n.mot || n.terme);

test('les mots des joueurs mènent au terme officiel, en anglais comme en français', () => {
  for (const [q, terme] of [['shock', 'Électrocution'], ['choc', 'Électrocution'], ['stun', 'Étourdissement'], ['shield', 'Boucliers']]) {
    assert.equal(premierDe(q, 'glossaire'), terme, q);
    assert.deepEqual(notes(q), [terme], q);
  }
  assert.equal(premierDe('ci', 'passifs'), 'Inoculation du Chaos');
  assert.equal(premierDe('hh', 'uniques'), 'Chasseur de têtes');
  assert.ok(comprendre('vol de vie').find((r) => r.id === 'passifs').resultats.length > 10);
  // « électrocution », en français, n'est pas l'anglais « electrocution » (Foudroiement) ; rien à expliquer
  assert.equal(premierDe('electrocution', 'glossaire'), 'Électrocution');
  assert.deepEqual(notes('électrocution'), []);
});

test('chaque synonyme mène à un terme et à des textes qui existent dans le jeu', () => {
  for (const [terme, mots, plus = ''] of SYNONYMES) {
    for (const t of [terme, ...plus.split(',').filter(Boolean)]) {
      const r = lire(t);
      assert.ok(tous.some((it) => noter(it, r).n), `introuvable : ${t}`);
    }
    for (const m of mots.split(',')) assert.ok(comprendre(m).length, `rien pour : ${m}`);
  }
  for (const [court, nom] of Object.entries(ABREVIATIONS)) assert.equal(tous.find((it) => it.nameEn === nom)?.name, lire(court, lexique).notes[0].terme, court);
});

test('fautes de frappe : corrigées quand le mot n\'existe pas, et on le dit', () => {
  for (const [q, mot] of [['etinsele', 'étincelle'], ['arbalette', 'arbalète'], ['embrazement', 'embrasement'], ['mageblod', 'mageblood'], ['headhuner', 'headhunter']]) assert.deepEqual(notes(q), [mot], q);
  assert.equal(premierDe('etinsele', 'gemmes'), 'Étincelle');
  assert.deepEqual(notes('shok'), ['shock', 'Électrocution']);
  assert.deepEqual(notes('feux'), []); // un pluriel n'est pas une faute
  assert.deepEqual(notes('etin'), []); // un mot pas fini non plus
  assert.deepEqual(notes('zzzzqqq'), []);
  assert.deepEqual(comprendre('zzzzqqq'), []);
});

test('un mot court se cherche au début d\'un mot, et une abréviation toute seule', () => {
  assert.equal(correspond({ name: 'Grimoire' }, 'ire'), false);
  assert.ok(correspond({ name: 'Ire de Tacati' }, 'ire'));
  assert.ok(correspond({ name: 'Paratonnerre' }, 'tonnerre'));
  assert.equal(correspond({ name: 'Essence' }, 'es', lexique), false);
  assert.ok(correspond({ name: "Bouclier d'énergie" }, 'es', lexique));
  assert.equal(correspond({ name: 'X', statsEn: ['to the target'] }, 'shield', lexique), false); // « targe » n'est pas « target »
});

test('les effets détaillés d\'une gemme se cherchent, et la ligne trouvée se montre', () => {
  const g = gems.find((x) => /SkillGemSpark$/.test(x.id));
  assert.ok(correspond(g, 'erratique'));
  const r = lire('durée du projectile');
  assert.equal(extrait(g, r).replace(/\s/g, ' '), 'Durée du projectile : 2 secondes');
  assert.equal(extrait(g, lire('étincelle')), null); // trouvée par son nom
});

test('dans une rubrique : ce qui porte le mot dans son nom d\'abord, puis le rangement habituel, sans titre vide', () => {
  const a = { id: 1, name: 'Feu', stats: [] };
  const b = { id: 2, name: 'Rempart', stats: ['Dégâts de Feu'] };
  const c = { id: 3, name: 'Glace', stats: [] };
  const sections = [{ id: 't1', depth: 1, title: 'Un', items: [] }, { id: 's1', depth: 2, items: [a, b] }, { id: 's2', depth: 2, items: [b] }, { id: 't2', depth: 1, title: 'Deux', items: [] }, { id: 's3', depth: 2, items: [c] }];
  const vu = rangerSections(sections, 'feu').map((s) => [s.id, s.total ?? s.items.map((x) => x.id)]);
  assert.deepEqual(vu, [['par-nom', 1], ['par-nom-liste', [1]], ['t1', 1], ['s1', [2]], ['s2', [2]]]);
  assert.deepEqual(rangerSections(sections, '').map((s) => s.id), ['t1', 's1', 's2', 't2', 's3']);
});

test('en anglais, le terme montré est l\'anglais du jeu', () => {
  const entries = Object.fromEntries(Object.entries(glossaire.entries).map(([k, e]) => [k, e.tEn ? { t: e.tEn, tEn: e.t, d: e.d } : e]));
  const en = faireLexique({ glossaire: { ...glossaire, entries }, articles: () => tous, lang: 'en' });
  assert.deepEqual(lire('crit', en).notes.map((n) => n.terme), ['Critical Hits']);
  assert.deepEqual(lire('shock', en).notes, []);
});
