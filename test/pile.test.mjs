// Bouton « retour » du téléphone (web/src/tel/pile.js), sur un faux historique de navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { creerPile } from '../web/src/tel/pile.js';

/** Historique d'un navigateur : une liste de places, et celle où l'on est. */
function navigateur(depart = '#/a') {
  const places = [{ etat: null, adresse: depart }];
  let i = 0;
  let surRetour = () => {};
  const h = {
    adresse: () => places[i].adresse,
    etat: () => places[i].etat,
    pousser: (etat, adresse) => {
      places.splice(++i, Infinity, { etat, adresse });
    },
    remplacer: (etat, adresse) => (places[i] = { etat, adresse }),
    reculer: (n) => {
      if (i - n < 0) return (h.sorti = true);
      i -= n;
      surRetour();
    },
    naviguer: (adresse) => {
      h.pousser(null, adresse);
      surRetour();
    },
  };
  const pile = creerPile(h);
  surRetour = pile.surRetour;
  return { h, pile, retour: () => h.reculer(1), avance: () => { i++; surRetour(); }, get nombre() { return places.length; } };
}
/** Quelque chose qu'on ouvre et qu'on ferme, comme une fiche. */
function fiche(pile, nom, journal) {
  let retirer = null;
  const f = {
    ouverte: false,
    ouvrir: () => { f.ouverte = true; retirer = pile.ouvrir(() => { journal.push(nom); f.fermer(); }); },
    fermer: () => { f.ouverte = false; retirer?.(); retirer = null; },
  };
  return f;
}

test('« retour » ferme ce qui est ouvert, du plus récent au plus ancien, puis change de page', () => {
  const n = navigateur('#/a');
  const journal = [];
  n.pile.aller('#/b');
  const objet = fiche(n.pile, 'objet', journal);
  const affixes = fiche(n.pile, 'affixes', journal);
  objet.ouvrir();
  affixes.ouvrir();
  n.retour();
  assert.deepEqual([journal, n.h.adresse()], [['affixes'], '#/b']);
  n.retour();
  assert.deepEqual([journal, n.h.adresse()], [['affixes', 'objet'], '#/b']);
  n.retour();
  assert.equal(n.h.adresse(), '#/a');
});

test("ce qu'on a fermé à l'écran ne coûte pas un « retour » pour rien", () => {
  const n = navigateur('#/a');
  const journal = [];
  n.pile.aller('#/b');
  const f = fiche(n.pile, 'fiche', journal);
  f.ouvrir();
  f.fermer();
  n.retour();
  assert.deepEqual([journal, n.h.adresse()], [[], '#/a']);
});

test("rouvrir ne remplit pas l'historique", () => {
  const n = navigateur('#/a');
  const f = fiche(n.pile, 'fiche', []);
  for (let i = 0; i < 5; i++) {
    f.ouvrir();
    f.fermer();
  }
  assert.equal(n.nombre, 2);
});

test('changer de page avec une fiche ouverte, puis revenir', () => {
  const n = navigateur('#/a');
  const journal = [];
  const f = fiche(n.pile, 'fiche', journal);
  f.ouvrir();
  f.fermer(); // la page s'en va, sa fiche avec
  n.pile.aller('#/b');
  n.retour();
  assert.equal(n.h.adresse(), '#/a');
  f.ouvrir(); // la page revient, sa fiche aussi : elle reprend sa place
  n.retour();
  assert.deepEqual([journal, f.ouverte, n.h.adresse()], [['fiche'], false, '#/a']);
  assert.ok(!n.h.sorti);
  n.retour();
  assert.ok(n.h.sorti);
});

test('« avance » ne ferme rien et ne saute rien', () => {
  const n = navigateur('#/a');
  const journal = [];
  const f = fiche(n.pile, 'fiche', journal);
  f.ouvrir();
  n.retour();
  n.avance();
  assert.deepEqual([journal, n.h.adresse(), n.h.etat().sous], [['fiche'], '#/a', 1]);
});

test("revenir à la page d'où l'on vient passe par l'historique, même avec des fiches ouvertes entre-temps", () => {
  const n = navigateur('#/liste');
  n.pile.aller('#/fiche');
  const f = fiche(n.pile, 'carte', []);
  f.ouvrir();
  f.fermer();
  n.pile.revenirA('#/liste');
  assert.equal(n.h.adresse(), '#/liste');
  n.retour();
  assert.ok(n.h.sorti, "rien ne s'est ajouté");
});

test("revenir ailleurs que d'où l'on vient y va quand même", () => {
  const n = navigateur('#/build');
  n.pile.aller('#/fiche');
  n.pile.revenirA('#/liste');
  assert.equal(n.h.adresse(), '#/liste');
  n.retour();
  assert.equal(n.h.adresse(), '#/fiche');
});

test("aller à l'adresse où l'on est ne fait rien ; remplacer n'ajoute pas de place", () => {
  const n = navigateur('#/a');
  n.pile.aller('#/a');
  n.pile.aller('#/b', true);
  assert.deepEqual([n.nombre, n.h.adresse()], [1, '#/b']);
});
