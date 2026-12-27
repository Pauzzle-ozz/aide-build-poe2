// La « Recherche intelligente » du wiki (src/core/wiki-questions.mjs, wiki-arbre.mjs, wiki-effets.mjs), sur les données livrées :
// toutes les suites de réponses possibles sont essayées, celles avec « Je ne sais pas » une branche à la fois.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './alias-core.mjs';
import { loadData } from '../src/server/data.mjs';
import { commencer, ecrireChemin, lireChemin, parcourir, PASSE, repondre, VOIR } from '../src/core/wiki-questions.mjs';
import { DEPART, QUESTIONS } from '../src/core/wiki-arbre.mjs';

const { sourceDe } = await import('../web/src/wiki.js');
const { adresseDe, lireAdresse, RECHERCHE, RUBRIQUES } = await import('../web/src/adresse.js');
const data = loadData();
const fr = sourceDe(data, 'fr');
const en = sourceDe(data, 'en');

/** Toutes les suites de réponses ; `voir(etat)` à chaque question et à chaque fin. */
function toutSuivre(source, voir, etat = commencer(source)) {
  voir(etat);
  if (etat.id) for (const o of etat.options) toutSuivre(source, voir, repondre(source, etat, o.id));
}

test('la première question : « je cherche un… », et une issue pour qui ne sait pas', () => {
  const { question, reponses, rubrique, articles } = parcourir(fr);
  assert.equal(question.id, DEPART);
  assert.equal(question.texte, 'Que cherchez-vous ?');
  assert.deepEqual([reponses, rubrique, articles], [[], null, []]);
  assert.equal(question.passe, false); // « Je ne sais pas trop » est déjà une réponse
  const noms = question.options.map((o) => o.nom);
  for (const n of ['Un objet Unique', 'Un affixe', "Un objet d'artisanat", 'Un passif', 'Une gemme', 'Une recette', 'Je ne sais pas trop']) assert.ok(noms.includes(n), n);
});

for (const [lang, source] of [['fr', fr], ['en', en]]) {
  test(`toutes les réponses mènent à des articles, et aucun article n'est oublié (textes du jeu : ${lang})`, () => {
    const vus = new Map(RUBRIQUES.map((r) => [r.mot, new Set()]));
    let fins = 0;
    toutSuivre(source, (e) => {
      const ou = e.chemin.join(' > ');
      if (e.id) {
        assert.ok(e.options.length > 1, `${ou} : une question sans choix`);
        const ids = e.options.map((o) => o.id);
        assert.equal(new Set(ids).size, ids.length, `${ou} : deux réponses au même identifiant`);
        for (const o of e.options) {
          assert.match(o.id, /^[a-z0-9-]+$/i, `${ou} : « ${o.id} » ne tient pas dans une adresse`);
          assert.ok(o.nom, `${ou} > ${o.id} : sans nom`);
          if (o.articles) assert.ok(o.articles.length, `${ou} > ${o.id} : ne mène à rien`);
        }
        return;
      }
      fins++;
      assert.ok(e.articles.length, `${ou} : aucun article`);
      for (const it of e.articles) vus.get(e.rubrique).add(it.id);
    });
    assert.ok(fins > 1000, `${fins} arrivées`);
    for (const { mot } of RUBRIQUES) {
      const oublies = source.articles(mot).filter((it) => !vus.get(mot).has(it.id));
      assert.deepEqual(oublies.map((it) => it.name), [], `${mot} : jamais trouvés`);
    }
  });
}

test('« Je ne sais pas » garde les mêmes articles et pose une autre question, sans fin en impasse', () => {
  for (const { id } of commencer(fr).options) {
    let e = repondre(fr, commencer(fr), id);
    const posees = new Set();
    while (e.id && e.articles) {
      assert.ok(!posees.has(e.id), `${id} : « ${e.id} » posée deux fois`);
      posees.add(e.id);
      const avant = e.articles.length;
      e = repondre(fr, e, PASSE);
      assert.equal(e.articles.length, avant);
      assert.equal(e.reponses.at(-1).nom, 'Je ne sais pas');
    }
    if (e.articles) assert.ok(e.articles.length, id);
  }
});

test('à chaque question, « Voir les articles » montre ceux qui restent', () => {
  const avant = parcourir(fr, ['unique', 'casque']);
  const vu = parcourir(fr, ['unique', 'casque', VOIR]);
  assert.ok(avant.question && !vu.question);
  assert.equal(vu.rubrique, 'uniques');
  assert.deepEqual(vu.articles.map((it) => it.id), avant.articles.map((it) => it.id));
  assert.equal(vu.chemin.at(-1), VOIR);
});

test('un parcours entier : Unique, casque, Armure et Évasion', () => {
  const r = parcourir(fr, ['unique', 'casque', 'armure-evasion']);
  assert.equal(r.question, null);
  assert.deepEqual(r.reponses.map((x) => x.nom), ['Un objet Unique', 'Un casque', 'Armure et Évasion']);
  assert.deepEqual(r.reponses.map((x) => x.avant), [[], ['unique'], ['unique', 'casque']]); // pour changer une réponse
  assert.ok(r.articles.length > 3 && r.articles.every((it) => it.itemClass === 'Helmet'));
  assert.ok(r.articles.some((it) => it.name === 'Grisaille'));
});

test('les réponses tiennent dans l\'adresse, et ce qui n\'existe plus est ignoré', () => {
  const chemin = ['affixe', 'bague', PASSE];
  const adresse = adresseDe('library', null, { rubrique: RECHERCHE.mot, id: ecrireChemin(chemin) });
  const lue = lireAdresse(adresse);
  assert.equal(lue.wiki.rubrique, RECHERCHE.mot);
  assert.deepEqual(lireChemin(lue.wiki.id), chemin);
  assert.deepEqual(lireChemin(null), []);
  assert.equal(ecrireChemin([]), null);

  const r = parcourir(fr, ['unique', 'casque', 'nimporte', 'armure']);
  assert.deepEqual(r.chemin, ['unique', 'casque']);
  assert.equal(r.reponses.length, 2);
  assert.equal(parcourir(fr, ['nimporte']).question.id, DEPART);
});

test('les questions renvoient toutes à une question écrite', () => {
  for (const [id, q] of Object.entries(QUESTIONS)) {
    assert.ok(q.q, `${id} : sans texte`);
    if (q.puis) assert.ok(QUESTIONS[q.puis], `${id} : la suite « ${q.puis} » n'existe pas`);
    if (Array.isArray(q.options)) for (const o of q.options) if (o.vers) assert.ok(QUESTIONS[o.vers], `${id} > ${o.id} : « ${o.vers} » n'existe pas`);
  }
});
