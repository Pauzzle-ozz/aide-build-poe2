// Page Dégâts : le chiffre, ses étapes, ses sources, les hypothèses et les conseils (src/core/calc/fiche-degats.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';
import * as F from '../src/core/calc/fiche-degats.mjs';
import { REGLAGES_DEPART } from '../src/core/calc/hypotheses.mjs';

const data = loadData();
const ref = chargerReference(data);
const { calcul } = ref;
const PRE = 'Metadata/Items/Gems/';
const gemmes = (l) => l.map(([id, level, quality]) => ({ gemId: PRE + id, level, quality, enabled: true }));
const buildDe = (cas) => ({ ...ref.builds.find((b) => b.id === cas.build), skills: [{ id: 's0', enabled: true, gems: gemmes(cas.gemmes) }] });
const utiles = ref.degats.filter((c) => c.pob.stats?.TotalDPS > 0);
const fiche = (cas, options) => F.ficheDegats(buildDe(cas), data, calcul, `s0|${cas.effet}|${cas.jeu}`, options);
const proche = (a, b, m = 1e-6) => Math.abs(a - b) <= m * Math.max(1, Math.abs(b));

test('les étapes mènent de la base au chiffre affiché', () => {
  let vues = 0;
  for (const cas of utiles.filter((_, i) => i % 4 === 0)) {
    const f = fiche(cas);
    if (!f || f.impossible || !f.chiffre.valeur) continue;
    vues++;
    assert.ok(proche(f.etapes.at(-1).valeur, f.chiffre.valeur), `${cas.id} : ${f.etapes.at(-1).valeur} / ${f.chiffre.valeur}`);
    // une étape non montrée ne change presque rien : le produit des facteurs redonne le chiffre
    const produit = f.etapes.reduce((s, e) => s * (e.facteur ?? e.valeur), 1);
    assert.ok(proche(produit, f.chiffre.valeur, 0.02), `${cas.id} : ${produit} / ${f.chiffre.valeur}`);
    for (const e of f.etapes) {
      assert.ok(Number.isFinite(e.valeur), `${cas.id} ${e.id}`);
      for (const g of e.groupes) for (const s of g.sources) assert.ok(s.nom && s.texte && !/undefined|NaN/.test(s.nom + s.texte), `${cas.id} ${e.id} ${JSON.stringify(s)}`);
      for (const n of e.notes) assert.ok(!/undefined|NaN/.test(n), `${cas.id} ${n}`);
    }
    assert.ok(proche(f.types.reduce((s, t) => s + t.part, 0), 1));
  }
  assert.ok(vues > 100);
});

test('un ennemi mieux protégé reçoit moins', () => {
  const cas = utiles.find((c) => c.effet === 'ArcPlayer');
  const contre = (ennemi) => fiche(cas, { reglages: { ...REGLAGES_DEPART, ennemi, niveau: 82 } }).chiffre.valeur;
  assert.ok(proche(contre('boss') / contre('ordinaire'), 0.7, 0.01));
  assert.ok(proche(contre('final') / contre('ordinaire'), 0.5, 0.01));
  assert.match(fiche(cas).contre, /^un Boss de niveau \d+$/);
});

test('les aptitudes du build : une entrée par partie, noms français, les siennes d’abord', () => {
  const cas = utiles.find((c) => c.effet === 'BallLightningPlayer' && c.jeu === 1);
  const build = buildDe(cas);
  const l = F.candidats(build, data, calcul);
  const siennes = l.filter((c) => c.groupe === 's0');
  assert.ok(siennes.length >= 2);
  assert.equal(l[0].groupe, 's0');
  assert.equal(siennes[0].nom, 'Boule de foudre');
  assert.equal(siennes.find((c) => c.cle.endsWith('|1')).partie, 'Infusé de feu');
  assert.equal(new Set(l.map((c) => c.cle)).size, l.length);
  const mesures = new Map(l.map((c) => [c.cle, F.chiffre(F.calculerCle(build, data, calcul, c.cle, { ensemble: c.ensemble })?.r)]));
  const choisi = F.parDefaut(l, mesures);
  assert.ok(choisi.startsWith('s0|'), 'une aptitude du joueur passe avant celles que donnent les objets');
  assert.equal(F.parDefaut([], new Map()), null);
  assert.deepEqual(F.candidats({ ...build, skills: [], items: {} }, data, calcul).filter((c) => c.groupe === 's0'), []);
});

test('la clé d’une aptitude suit son groupe quand on le déplace, et une clé périmée ne casse rien', () => {
  const cas = utiles.find((c) => c.effet === 'ArcPlayer');
  const build = buildDe(cas);
  const deplace = { ...build, skills: [{ id: 'autre', enabled: true, gems: [] }, ...build.skills] };
  assert.equal(F.mesurer(deplace, data, calcul, 's0|ArcPlayer|0'), F.mesurer(build, data, calcul, 's0|ArcPlayer|0'));
  assert.equal(F.ficheDegats(build, data, calcul, 'parti|ArcPlayer|0'), null);
  assert.equal(F.mesurer(build, data, calcul, 'parti|ArcPlayer|0'), 0);
});

test('une aptitude inutilisable dit pourquoi', () => {
  const cas = ref.degats.find((c) => c.pob.impossible);
  const nu = { ...buildDe(utiles.find((c) => c.effet === 'ThunderousLeapPlayer') || utiles[0]), items: {} };
  const l = F.candidats(nu, data, calcul).filter((c) => c.impossible);
  assert.ok(cas || l.length);
  for (const c of l) {
    assert.match(c.impossible, /\.$/);
    const f = F.ficheDegats(nu, data, calcul, c.cle);
    assert.equal(f.impossible, c.impossible);
    assert.deepEqual(F.hypotheses(f, REGLAGES_DEPART), []);
    assert.deepEqual(F.essaisAide(f, nu), []);
  }
});

test('les hypothèses proposées : celles que le build regarde, avec leur essai', () => {
  const cas = ref.reglages.find((c) => c.id.endsWith('+LowLife'));
  const build = buildDe(cas);
  const cle = `s0|${cas.effet}|${cas.jeu}`;
  const depart = { ...REGLAGES_DEPART, ennemi: 'ordinaire' };
  const f = F.ficheDegats(build, data, calcul, cle, { reglages: depart });
  const h = F.hypotheses(f, depart).find((x) => x.cle === 'LowLife');
  assert.ok(h && !h.actif && h.duBuild);
  assert.notEqual(F.mesurer(build, data, calcul, cle, { reglages: h.essai }), f.chiffre.valeur);
  // une fois cochée, elle reste dans la liste pour qu'on puisse la décocher
  const g = F.ficheDegats(build, data, calcul, cle, { reglages: h.essai });
  const apres = F.hypotheses(g, h.essai).find((x) => x.cle === 'LowLife');
  assert.ok(apres.actif);
  assert.equal(F.mesurer(build, data, calcul, cle, { reglages: apres.essai }), f.chiffre.valeur);
});

test('ne plus compter une autre aptitude du build', () => {
  // une Malédiction qui baisse la Résistance de l'ennemi
  const cas = utiles.find((c) => c.effet === 'ArcPlayer');
  const malediction = data.gems.find((g) => g.nameEn === 'Elemental Weakness');
  const base = buildDe(cas);
  const build = { ...base, skills: [...base.skills, { id: 's1', enabled: true, gems: [{ gemId: malediction.id, level: 10, quality: 0, enabled: true }] }] };
  const cle = 's0|ArcPlayer|0';
  const f = F.ficheDegats(build, data, calcul, cle);
  const seul = F.mesurer(base, data, calcul, cle);
  assert.ok(f.chiffre.valeur > seul * 1.05);
  const h = F.hypotheses(f, REGLAGES_DEPART).find((x) => x.genre === 'aptitude' && x.gemme === malediction.id);
  assert.ok(h?.actif);
  assert.ok(proche(F.mesurer(build, data, calcul, cle, { reglages: h.essai }), seul));
  const g = F.ficheDegats(build, data, calcul, cle, { reglages: h.essai });
  assert.equal(F.hypotheses(g, h.essai).find((x) => x.gemme === malediction.id)?.actif, false);
  assert.ok(f.etapes.at(-1).groupes.some((x) => x.sources.some((s) => s.gemme === malediction.id)), 'la Malédiction est nommée dans les défenses de l’Ennemi');
});

test('« Ce qui aiderait le plus » : chaque petit bonus est essayé pour de vrai', () => {
  const cas = utiles.find((c) => c.effet === 'ArcPlayer');
  const build = buildDe(cas);
  const cle = 's0|ArcPlayer|0';
  const f = F.ficheDegats(build, data, calcul, cle);
  const essais = F.essaisAide(f, build);
  const gains = Object.fromEntries(essais.map((e) => [e.id, F.gain(f.chiffre.valeur, F.mesurer(e.build || build, data, calcul, cle, { mods: e.mods }))]));
  assert.ok(gains.degats > 0 && gains.degats <= 10.01);
  assert.ok(gains.niveau > 0);
  assert.ok(proche(gains.penetration, (0.8 / 0.7 - 1) * 100, 0.02));
  assert.ok(!('precision' in gains), 'un Sort ne rate pas');
  assert.equal(build.skills[0].gems[0].level, cas.gemmes[0][1], 'le build du joueur ne change pas');
});

test('ce qu’apporte un soutien, et la comparaison de deux états', () => {
  const cas = utiles.find((c) => c.effet === 'ArcPlayer');
  const build = { ...buildDe(cas), skills: [{ id: 's0', enabled: true, gems: gemmes(cas.gemmes.slice(0, 1)) }] };
  const cle = 's0|ArcPlayer|0';
  const soutien = data.gems.find((g) => g.nameEn === 'Controlled Destruction') || data.gems.find((g) => g.nameEn === 'Lightning Attunement I');
  const avec = F.avecSoutien(build, 0, soutien.id);
  assert.equal(avec.skills[0].gems.length, 2);
  assert.equal(build.skills[0].gems.length, 1);
  assert.deepEqual(F.sansGemme(avec, 0, 1).skills[0].gems, build.skills[0].gems);
  const [a, b] = [build, avec].map((x) => F.ficheDegats(x, data, calcul, cle));
  assert.ok(b.chiffre.valeur > a.chiffre.valeur);
  const c = F.comparerFiches(a, b);
  assert.ok(c.gain > 0 && c.etapes.length > 0);
  assert.deepEqual(F.comparerFiches(a, a).etapes, []);
  const e = F.ecartDegats(a.chiffre.valeur, b.chiffre.valeur, a.nom);
  assert.equal(e.sens, 1);
  assert.match(e.texte, /^\+\d/);
  assert.equal(F.ecartDegats(100, 100.2), null);
  assert.match(e.pourcent, /^\+[\d,]+\u00a0%$/); // le bandeau n'a la place que du pourcentage
  assert.equal(F.ecartDegats(0, 50).pourcent, null, 'rien à comparer : le nombre seul');
  assert.deepEqual(c.etapes.filter((x) => x.avant === x.apres), []);
  assert.equal(F.texteGain(0.01), 'aucun effet');
});

test('dix essais tiennent en un instant', () => {
  const cas = utiles.find((c) => c.effet === 'ArcPlayer');
  const build = buildDe(cas);
  F.mesurer(build, data, calcul, 's0|ArcPlayer|0');
  const t = performance.now();
  for (let i = 0; i < 10; i++) F.mesurer(build, data, calcul, 's0|ArcPlayer|0');
  assert.ok(performance.now() - t < 600);
});
