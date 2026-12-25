// Le monde du jeu dans le wiki : zones, récompenses permanentes, quêtes, mécaniques, monnaies, classes.
// Logique : src/core/monde.mjs ; articles : web/src/wiki-monde.js ; données : data/monde.json (scripts/data/monde.mjs).
import './alias-core.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadData, ROOT } from '../src/server/data.mjs';
import { FAMILLES_MECANIQUES, GENRES_ZONES, gagne, gainDeZone, genreDeZone, niveauDeZone, pointsDeCampagne, recompenses, zoneDeCarte, zonesDeActe } from '../src/core/monde.mjs';
import { facettes, passe } from '../src/core/wiki-filtres.mjs';
import { dossierExport } from '../scripts/data/jeu/index.mjs';

const { articlesDe, contexteDe, chercherWiki, sectionsDe, trouverArticle } = await import('../web/src/wiki.js');
const { RUBRIQUES, courtId } = await import('../web/src/adresse.js');
const data = loadData();
const m = data.monde;
const nodes = data.tree.nodes;
const zone = (fr) => m.zonesListe.find((z) => z.nom.fr === fr);
const NOUVELLES = ['ascendances', 'artisanat', 'zones', 'mecaniques'];

test('data/monde.json est à jour (npm run donnees -- monde)', { skip: !dossierExport({ obligatoire: false }) && 'export du jeu absent (npm run jeu)' }, async () => {
  const lire = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
  const { buildMonde } = await import('../scripts/data/monde.mjs');
  const { _bilan, ...monde } = buildMonde({ glossary: lire('glossary.json'), tree: lire('tree.json'), artisanat: lire('artisanat.json'), socketables: lire('socketables.json'), gems: lire('gems.json'), obtention: lire('obtention.json') });
  assert.deepEqual(lire('monde.json'), JSON.parse(JSON.stringify(monde)));
  assert.deepEqual(_bilan.inconnus || [], []);
});

test('les récompenses permanentes couvrent les passifs de quête et les Points d\'Ensemble d\'armes', () => {
  // chaque récompense de quête de l'arbre est rangée quelque part : campagne ou fin de jeu
  const ranges = new Set([...m.recompenses.map((r) => r.passif).filter(Boolean), ...m.finDeJeu.passifs]);
  const quete = Object.values(nodes).filter((n) => n.isQuestReward && !n.ascendancy && n.type !== 'image');
  assert.deepEqual(quete.filter((n) => !ranges.has(n.id)).map((n) => n.name), []);
  // les fichiers du jeu en donnent 26 : 24 dans la campagne, 2 en fin de jeu (AideZones le dit)
  assert.equal(pointsDeCampagne(m).total, 24);
  assert.equal(data.tree.points.weaponSet, 26);
  for (const r of m.recompenses) {
    assert.ok(m.zones.get(r.zone)?.acte, r.zone);
    for (const lang of ['fr', 'en']) for (const x of recompenses(m, nodes, r.zone, lang)) assert.ok(x.effets.length && x.effets.every(Boolean), `${r.zone} ${lang}`);
    assert.ok(recompenses(m, nodes, r.zone).every((x) => x.faire), `${r.zone} : comment l'avoir ?`);
  }
  assert.equal(gainDeZone(m, nodes, zone('La Clairière').id), '+10% à la Résistance au froid');
  assert.match(gainDeZone(m, nodes, zone('Vallée des Titans').id), / ou /); // une seule des deux
  assert.equal(gainDeZone(m, nodes, zone('Grelbois').id), '');
});

test('zones : chaque lien mène à une zone, une ville ouvre chaque acte', () => {
  const genres = new Set(['campagne', ...GENRES_ZONES.map(([g]) => g)]);
  for (const z of m.zonesListe) {
    assert.ok(z.nom.fr && z.nom.en && genres.has(z.genre), z.id);
    for (const v of z.vers || []) assert.ok(m.zones.get(v), `${z.id} -> ${v}`);
    for (const s of z.sources || []) assert.ok(data.objets.obtention.sources[s], `${z.id} : source ${s}`);
    assert.ok(genreDeZone(m, z), z.id);
  }
  for (const a of m.actes) {
    const [ville, ...autres] = zonesDeActe(m, a.id);
    assert.ok(ville.ville, a.nom.fr);
    assert.equal(niveauDeZone(ville), null);
    assert.ok(autres.length > 5);
  }
});

test('mécaniques : termes, lieux, objets et sources existent tous', () => {
  for (const x of m.mecaniques.values()) {
    assert.ok(FAMILLES_MECANIQUES.some(([f]) => f === x.famille), x.id);
    for (const t of x.termes) assert.ok(data.glossary.entries[t], `${x.id} : terme ${t}`);
    for (const z of x.zones || []) assert.ok(m.zones.get(z), `${x.id} : zone ${z}`);
    for (const c of x.contenus || []) assert.ok(m.contenus[c], `${x.id} : contenu ${c}`);
    for (const i of x.monnaies || []) assert.ok(m.monnaies.get(i) || data.objets.artisanat.get(i), `${x.id} : objet ${i}`);
    for (const s of x.sources || []) assert.ok(data.objets.obtention.sources[s], `${x.id} : source ${s}`);
  }
  assert.equal(m.mecaniques.get('temple').nom.fr, m.groupes.Incursion.fr); // nom officiel
});

test('ce qu\'on gagne : l\'inverse de « Comment l\'obtenir »', () => {
  const g = gagne(data, m.mecaniques.get('breche').sources);
  assert.ok(g.length > 1);
  for (const { genre, objets } of g) {
    for (const x of objets) {
      assert.ok(x.nom && x.sources.every((s) => data.objets.obtention[genre][x.id].voies.includes(s)), `${genre} ${x.id}`);
    }
    assert.equal(new Set(objets.map((x) => x.id)).size, objets.length);
  }
  assert.deepEqual(gagne(data, []), []);
});

test('wiki : chaque article a un nom, une fiche à son adresse, et des sections pleines', () => {
  for (const lang of ['fr', 'en']) {
    const vue = lang === 'fr' ? data : { ...data }; // les caches vont par vue
    for (const rubrique of NOUVELLES) {
      const ids = new Set();
      for (const s of sectionsDe(vue, lang, rubrique, 'all')) {
        if (s.depth === 2) assert.ok(s.items.length && s.title, `${rubrique} ${s.id}`);
        for (const it of s.items) {
          assert.ok(it.name && it.name !== 'undefined', `${rubrique} ${it.id}`);
          assert.ok(!ids.has(courtId(it.id)), `${rubrique} : ${it.id} en double`);
          ids.add(courtId(it.id));
          assert.equal(trouverArticle(vue, lang, rubrique, courtId(it.id)).it.id, it.id);
          assert.ok(it.stats.every((x) => typeof x === 'string'), it.id);
        }
      }
      assert.equal(articlesDe(vue, lang, rubrique).size, ids.size);
    }
  }
});

test('wiki : la recherche trouve zones, Boss, mécaniques, ascendances et monnaies', () => {
  const premier = (q, rubrique) => chercherWiki(data, 'fr', q).find((r) => r.id === rubrique)?.resultats[0]?.name;
  assert.equal(premier('Meunier boursouflé', 'zones'), 'La Bordure de la rivière');
  assert.equal(premier('citadelle de fer', 'zones'), 'La Citadelle de fer');
  assert.equal(premier('breach', 'mecaniques'), 'Brèche');
  assert.equal(premier('stormweaver', 'ascendances'), 'Tisseuse d\'orages');
  assert.equal(premier('pierre de téléportation', 'artisanat'), 'Pierre de téléportation');
  // les mots des joueurs mènent au nom officiel
  assert.match(chercherWiki(data, 'fr', 'keystone').find((r) => r.id === 'passifs').resultats[0].type, /keystone/);
});

test('wiki : les filtres des zones et des mécaniques annoncent le bon nombre', () => {
  const ctx = contexteDe(data, 'fr');
  for (const rubrique of ['zones', 'mecaniques']) {
    const articles = [...articlesDe(data, 'fr', rubrique).values()].map((a) => a.it);
    for (const f of facettes(articles, rubrique, {}, ctx)) {
      for (const x of f.options) {
        assert.equal(articles.filter((it) => passe(it, rubrique, { [f.id]: x.id }, ctx)).length, x.nombre, `${f.nom} : ${x.nom}`);
        assert.ok(x.nombre > 0 && x.nom);
      }
    }
  }
  const zones = [...articlesDe(data, 'fr', 'zones').values()].map((a) => a.it);
  assert.equal(zones.filter((it) => passe(it, 'zones', { gain: 'permanent' }, ctx)).length, m.recompensesDe.size);
});

test('chaque rubrique de l\'adresse a un contenu', () => {
  for (const { mot } of RUBRIQUES) assert.ok(articlesDe(data, 'fr', mot).size > 0, mot);
});

test('chaque échange secret dont la Carte est connue mène à la fiche de cette Carte', () => {
  const avecCarte = data.objets.ameliorations.facons.filter((f) => f.carte);
  assert.equal(avecCarte.length, 3);
  for (const f of avecCarte) {
    const z = zoneDeCarte(m, f.carte);
    assert.ok(z, f.carte.fr);
    assert.equal(trouverArticle(data, 'fr', 'zones', courtId(z.id)).it.zone, z);
  }
  assert.equal(zoneDeCarte(m, null), null);
});

test('wiki : une ascendance qui reprend l\'arbre d\'une autre montre ses propres Talents', () => {
  const { graph } = data;
  for (const c of graph.classes) for (const a of c.ascendancies) assert.ok(graph.talentsAscendance(a.id).filter((n) => n.type === 'notable').length > 3, a.name);
  const noms = (id) => graph.talentsAscendance(id).map((n) => n.name);
  assert.ok(noms('Abyssal Lich').includes("Puits de l'Umbra") && !noms('Lich').includes("Puits de l'Umbra"));
  // la recherche trouve ces Talents, et la ligne montrée dit lequel
  const passifs = chercherWiki(data, 'fr', "puits de l'umbra").find((r) => r.id === 'passifs').resultats;
  assert.equal(passifs[0].name, 'Conduit nécromantique');
  assert.deepEqual(graph.versionsDe(passifs[0]).map((v) => [v.qui, v.name]), [['Liche abyssale', "Puits de l'Umbra"]]);
  // sur l'arbre commun aussi, un Talent peut changer selon la classe
  assert.ok(Object.values(data.tree.nodes).some((n) => !n.ascendancy && graph.versionsDe(n).some((v) => !v.ascendance)));
});
