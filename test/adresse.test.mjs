// Adresses des pages (web/src/adresse.js) : retour, avance et rechargement du navigateur reposent dessus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './alias-core.mjs';
import { SANDBOX_ID as ID_DU_COEUR } from '../src/core/build-store.mjs';
import { loadData } from '../src/server/data.mjs';

const { ACCUEIL_WIKI, ESPACES, MON_PERSONNAGE, PAGES, PAGES_BUILD, RUBRIQUES, SANDBOX_ID, adresseDe, courtId, espaceDe, estConnecte, lireAdresse, nomDePage, pageDArrivee, pageDuCompte, pagesDuBuild } = await import('../web/src/adresse.js');

test('chaque page a une adresse qui se relit à l\'identique', () => {
  for (const id of ['abc123', 'essai-abc123', SANDBOX_ID]) {
    for (const p of PAGES) {
      const a = adresseDe(p.id, id);
      assert.deepEqual(lireAdresse(a), { page: p.id, buildId: p.libre ? null : id, ...(p.id === 'library' ? { wiki: ACCUEIL_WIKI } : p.id === 'marche' ? { marche: null } : {}) }, a);
    }
  }
  assert.equal(new Set(PAGES.map((p) => p.mot)).size, PAGES.length);
  const touches = PAGES.map((p) => p.touche).filter(Boolean); // une page du téléphone n'a pas de touche
  assert.equal(new Set(touches).size, touches.length);
});

test('le labo d\'un build a la même adresse que lui, au mot près', () => {
  assert.equal(adresseDe('items', 'abc'), '#/build/abc/equipement');
  assert.equal(adresseDe('items', 'essai-abc'), '#/labo/abc/equipement');
  assert.deepEqual(lireAdresse('#/labo/abc/equipement'), { page: 'items', buildId: 'essai-abc' });
  assert.deepEqual(lireAdresse('#/labo/abc'), { page: 'tree', buildId: 'essai-abc' });
  assert.deepEqual(lireAdresse('#/build/essai-abc/equipement'), { page: 'items', buildId: 'essai-abc' }, 'son ancienne adresse');
});

test('adresses incomplètes, anciennes ou inconnues', () => {
  assert.equal(lireAdresse(''), null);
  assert.equal(lireAdresse('#/'), null);
  assert.equal(lireAdresse('#/nimporte'), null);
  assert.equal(lireAdresse('#/build/x/aide'), null); // une page sans build ne se lit pas comme une page de build
  assert.equal(lireAdresse('#/build/%E0%A4%A/arbre'), null);
  assert.equal(adresseDe('inconnue', 'x'), '#/mes-builds');
  // le bac à sable avait l'adresse d'un build, et le wiki s'appelait la bibliothèque
  assert.deepEqual(lireAdresse('#/build/bac-a-sable'), { page: 'tree', buildId: SANDBOX_ID });
  assert.deepEqual(lireAdresse('#/bac-a-sable'), { page: 'tree', buildId: SANDBOX_ID });
  assert.deepEqual(lireAdresse('#/bibliotheque'), { page: 'library', buildId: null, wiki: ACCUEIL_WIKI });
});

test('wiki : une adresse par rubrique et par fiche', () => {
  const lire = (a) => lireAdresse(a).wiki;
  assert.equal(adresseDe('library', 'x', ACCUEIL_WIKI), '#/wiki');
  for (const { mot } of [MON_PERSONNAGE, ...RUBRIQUES]) {
    assert.equal(adresseDe('library', 'x', { rubrique: mot, id: null }), `#/wiki/${mot}`);
    assert.deepEqual(lire(`#/wiki/${mot}`), { rubrique: mot, id: null });
  }
  const gemme = adresseDe('library', null, { rubrique: 'gemmes', id: 'Metadata/Items/Gems/SkillGemSpark' });
  assert.equal(gemme, '#/wiki/gemmes/SkillGemSpark');
  assert.deepEqual(lire(gemme), { rubrique: 'gemmes', id: 'SkillGemSpark' });
  assert.deepEqual(lire(adresseDe('library', null, { rubrique: 'uniques', id: 'Mjölner' })), { rubrique: 'uniques', id: 'Mjölner' });
  assert.deepEqual(lire(adresseDe('library', null, { rubrique: 'passifs', id: 3843 })), { rubrique: 'passifs', id: '3843' });
  // rubrique inconnue ou adresse abîmée : on reste dans le wiki
  assert.deepEqual(lire('#/wiki/nimporte/quoi'), ACCUEIL_WIKI);
  assert.deepEqual(lire('#/wiki/gemmes/%E0%A4%A'), { rubrique: 'gemmes', id: null });
});

test('wiki : l\'identifiant court suffit à reconnaître un article dans sa rubrique', () => {
  const { gems, items, objets } = loadData();
  for (const liste of [gems, items.uniques, items.bases, objets.artisanatListe, objets.augmentationsListe]) {
    assert.equal(new Set(liste.map((x) => courtId(x.id))).size, liste.length);
  }
});

test('marché : une adresse par rayon et par objet', () => {
  assert.equal(adresseDe('marche', 'x'), '#/marche');
  assert.equal(adresseDe('marche', null, 'essences'), '#/marche/essences');
  assert.equal(adresseDe('marche', null, 'Metadata/Items/Currency/CurrencyModValues'), '#/marche/CurrencyModValues');
  for (const lieu of ['essences', 'Temporalis', 'SkillGemUncut-20', 'Mjölner']) assert.deepEqual(lireAdresse(adresseDe('marche', null, lieu)), { page: 'marche', buildId: null, marche: lieu });
  assert.equal(lireAdresse('#/marche/%E0%A4%A').page, 'marche', 'adresse abîmée : on reste au marché');
});

test('quatre espaces : votre build, le bac à sable, le wiki, le marché', () => {
  assert.equal(SANDBOX_ID, ID_DU_COEUR);
  const vus = new Set(PAGES.flatMap((p) => [espaceDe(p.id, 'abc'), espaceDe(p.id, SANDBOX_ID)]).filter(Boolean));
  assert.deepEqual([...vus].sort(), ESPACES.map((e) => e.id).sort());
  for (const p of PAGES_BUILD) {
    assert.deepEqual([espaceDe(p.id, 'abc'), espaceDe(p.id, SANDBOX_ID)], ['build', 'bac'], p.id);
    if (!p.compare && !p.sous) assert.match(nomDePage(p.id, 'abc'), /^Vo(tre|s) /);
    assert.equal(nomDePage(p.id, 'essai-abc'), nomDePage(p.id, SANDBOX_ID), "un labo n'est pas « votre » build");
    assert.equal(espaceDe(p.id, 'essai-abc'), 'build', 'il est rangé avec lui');
    assert.doesNotMatch(nomDePage(p.id, SANDBOX_ID), /^Vo(tre|s) /);
  }
  assert.equal(espaceDe('builds', SANDBOX_ID), 'build');
  // « Écrire à l'IA » est un côté de la page Notes : elle a son adresse, le menu ne montre que Notes
  assert.deepEqual(PAGES_BUILD.filter((p) => p.sous).map((p) => [p.id, p.sous]), [['discussion', 'notes']]);
  assert.ok(!pagesDuBuild({ etapes: [] }, true).some((p) => p.sous));
  // la comparaison n'est au menu que d'un build qui a de quoi se comparer
  assert.deepEqual([true, false].map((oui) => pagesDuBuild({}, oui).some((p) => p.id === 'comparer')), [true, false]);
  assert.equal(nomDePage('library', 'abc'), 'Wiki');
});

test('chaque visite commence par l\'accueil, sauf si l\'adresse mène à une page qu\'un lien peut ouvrir', () => {
  const arrivee = (hash, visite) => pageDArrivee(lireAdresse(hash), visite);
  for (const hash of ['', '#/', '#/nimporte', '#/accueil', '#/mes-builds', '#/compte', '#/importer', '#/build/abc/arbre', '#/labo/abc/gemmes', '#/bac-a-sable/equipement']) {
    assert.equal(arrivee(hash, true), 'accueil', hash);
  }
  for (const [hash, page] of [['#/wiki/gemmes/SkillGemSpark', 'library'], ['#/marche/Temporalis', 'marche'], ['#/aide', 'help'], ['#/connexion', 'connexion'], ['#/creer-un-profil', 'profil']]) {
    assert.equal(arrivee(hash, true), page, hash);
  }
  // page rechargée : on reste où l'on était ; sans adresse, c'est encore l'accueil
  assert.equal(arrivee('#/build/abc/arbre', false), 'tree');
  assert.equal(arrivee('#/mes-builds', false), 'builds');
  assert.equal(arrivee('', false), 'accueil');
});

test('se connecter, créer un profil et « Votre compte » se remplacent selon qu\'on est connecté', () => {
  const dehors = { pseudo: null, dernier: 'Kami' };
  const dedans = { pseudo: 'Kami', expire: false };
  const expire = { pseudo: 'Kami', expire: true };
  assert.deepEqual([null, dehors, expire, dedans].map(estConnecte), [false, false, false, true]);
  const pages = (compte) => ['connexion', 'profil', 'compte', 'accueil', 'tree', null].map((p) => pageDuCompte(p, compte));
  assert.deepEqual(pages(dedans), ['compte', 'compte', 'compte', 'accueil', 'tree', null]);
  for (const c of [dehors, expire]) assert.deepEqual(pages(c), ['connexion', 'profil', 'connexion', 'accueil', 'tree', null]);
  assert.deepEqual(pages(null), ['connexion', 'profil', 'compte', 'accueil', 'tree', null], 'on ne sait pas encore : rien ne bouge');
});
