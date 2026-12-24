// « Comment l'obtenir » (src/core/obtention.mjs), sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { obtention, obtentionTexte } from '../src/core/obtention.mjs';
import { recette } from '../src/core/artisanat.mjs';
import { searchRoutes } from '../src/core/search-routes.mjs';

const data = loadData();
const o = data.objets;
const parNom = (index, fr) => [...index.values()].find((x) => x.nom.fr === fr);
const voies = (genre, id) => obtention(data, genre, id).voies;
const texte = (genre, id) => obtentionTexte(data, genre, id).join('\n');

test('chaque objet du wiki dit comment l\'obtenir, sans lien perdu', () => {
  const listes = { artisanat: o.artisanat, augmentations: o.augmentations, uniques: o.uniques, bases: o.bases };
  const verifier = (genre, id) => {
    const r = obtention(data, genre, id);
    assert.ok(r?.voies.length, `${genre} ${id} : aucune façon`);
    for (const v of r.voies) {
      assert.ok(v.texte && !/undefined|null|\[object/.test(v.texte), `${genre} ${id} : ${v.texte}`);
      if (v.liens) assert.ok(v.liens.length && v.liens.every((l) => l?.nom), `${genre} ${id} : lien perdu`);
      if (v.inscriptions) assert.ok(v.inscriptions.length && v.inscriptions.every(Boolean), `${genre} ${id} : Inscription inconnue`);
    }
  };
  // les bases cachées ne sont pas dans le wiki
  for (const [genre, index] of Object.entries(listes)) for (const x of index.values()) if (!x.cachee) verifier(genre, x.id);
  for (const g of data.gems) verifier('gemmes', g.id);
});

test('émotions liquides : trois exemplaires donnent la suivante', () => {
  const ire = parNom(o.artisanat, 'Ire liquide diluée');
  const culpabilite = parNom(o.artisanat, 'Culpabilité liquide diluée');
  assert.equal(obtention(data, 'artisanat', ire.id).sert.id, culpabilite.id);
  const v = voies('artisanat', culpabilite.id).find((x) => x.donne);
  assert.deepEqual([v.liens[0].id, v.liens[0].nombre, v.donne.id], [ire.id, 3, culpabilite.id]);
  // la première ne se fabrique pas ; la chaîne avance toujours et se termine
  assert.ok(!voies('artisanat', ire.id).some((x) => x.donne));
  const vues = [];
  for (let x = ire.id; x; x = obtention(data, 'artisanat', x).sert?.id) {
    assert.ok(!vues.includes(x), 'la chaîne tourne en rond');
    vues.push(x);
  }
  assert.ok(vues.length >= 10, `${vues.length} émotions dans la chaîne`);
});

test('objet qui tombe partout : une seule phrase, dite « ordinaire »', () => {
  const [v, ...autres] = voies('artisanat', parNom(o.artisanat, 'Orbe du chaos').id);
  assert.ok(v.ordinaire && /au hasard/.test(v.texte));
  assert.ok(!autres.some((x) => x.ordinaire));
  const base = o.basesListe.find((b) => !data.objets.obtention.bases[b.id] && !b.runeforgee);
  assert.ok(voies('bases', base.id)[0].ordinaire);
});

test('ce que des joueurs ont relevé est signalé, ce que dit le jeu ne l\'est pas', () => {
  assert.ok(voies('uniques', 'Temporalis')[0].joueurs);
  assert.match(texte('uniques', 'Temporalis'), /Zarokh.*\[relevé par des joueurs\]/);
  assert.ok(!voies('artisanat', parNom(o.artisanat, 'Culpabilité liquide diluée').id).some((v) => v.joueurs));
});

test('gemmes : gravée, de Lignage, donnée par un objet', () => {
  const gemme = (en) => data.gems.find((g) => g.nameEn === en).id;
  assert.match(texte('gemmes', gemme('Spark')), /Gravez-la avec une Gemme d'aptitude brute/);
  assert.match(texte('gemmes', gemme("Zarokh's Revolt")), /Zarokh/);
  for (const g of data.gems.filter((x) => x.kind === 'lineage')) assert.doesNotMatch(texte('gemmes', g.id), /Gravez-la/, g.name);
});

test('base runeforgée : à l\'Enclume, depuis la base ordinaire', () => {
  const [id] = Object.entries(o.obtention.bases).find(([, f]) => f.voies.some((v) => v.forge));
  const v = voies('bases', id).find((x) => x.donne);
  assert.match(v.texte, /Enclume de Vérisium/);
  assert.equal(v.donne.id, id);
  assert.notEqual(v.liens[0].id, id);
  // certaines n'existent que pour un Unique runeforgé
  assert.match(texte('bases', parNom(o.bases, 'Habillement runeforgé').id), /seulement en runeforgeant .*Tabula Rasa/);
});

test('héritage d\'un Unique : dit quel Unique détruire', () => {
  const v = voies('augmentations', parNom(o.augmentations, 'Héritage de « Ombrenard »').id);
  assert.equal(v.length, 1);
  assert.equal(v[0].liens[0].nom, 'Ombrenard');
});

test('recette d\'un Unique : l\'Orbe de chance n\'est proposé que s\'il peut le donner', () => {
  const cles = (id) => recette(o, { baseId: o.uniques.get(id).base, rarity: 'UNIQUE', uniqueId: id, mods: [] }).etapes.map((e) => e.cle);
  const ombrenard = [...o.uniques.values()].find((u) => u.nom.fr === 'Ombrenard').id;
  assert.deepEqual(cles(ombrenard).slice(0, 2), ['base', 'chance']);
  assert.ok(!cles('Temporalis').includes('chance'));
});

test('outils de Claude : objets d\'artisanat, uniques et gemmes disent comment les obtenir', async () => {
  const routes = searchRoutes({ data });
  const appeler = (chemin, query, params) => routes.find(([, c]) => c === chemin)[2]({ query, params });
  const [e] = await appeler('/api/search/items', { q: 'Culpabilité liquide diluée', kind: 'artisanat', limit: 1 });
  assert.match(e.commentObtenir.join(' '), /3 × Ire liquide diluée → 1 × Culpabilité liquide diluée/);
  assert.equal(e.troisExemplairesDonnent, 'Cupidité liquide diluée');
  const [u] = await appeler('/api/search/items', { q: 'Temporalis', limit: 1 });
  assert.match(u.commentObtenir[0], /Zarokh/);
  assert.ok((await appeler('/api/gems/:ref', {}, { ref: 'Étincelle' })).commentObtenir.length);
});
