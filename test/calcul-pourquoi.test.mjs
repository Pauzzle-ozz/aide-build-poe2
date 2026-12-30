// « Pourquoi ce chiffre ? » : le texte, et ce que chaque élément du build apporte (src/core/calc/pourquoi.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';
import * as F from '../src/core/calc/fiche-degats.mjs';
import { acteurs, apport, FAMILLES, raconter } from '../src/core/calc/pourquoi.mjs';
import { REGLAGES_DEPART } from '../src/core/calc/hypotheses.mjs';

const data = loadData();
const ref = chargerReference(data);
const { calcul } = ref;
const PRE = 'Metadata/Items/Gems/';
const gemmes = (l) => l.map(([id, level, quality]) => ({ gemId: PRE + id, level, quality, enabled: true }));
const buildDe = (cas) => ({ ...ref.builds.find((b) => b.id === cas.build), skills: [{ id: 's0', enabled: true, gems: gemmes(cas.gemmes) }] });
const cleDe = (cas) => `s0|${cas.effet}|${cas.jeu}`;
const utiles = ref.degats.filter((c) => c.pob.stats?.TotalDPS > 0);
const proche = (a, b, m = 1e-6) => Math.abs(a - b) <= m * Math.max(1, Math.abs(b));

test('le texte explique chaque aptitude, sans trou', () => {
  let vus = 0;
  for (const cas of utiles.filter((_, i) => i % 6 === 0)) {
    const f = F.ficheDegats(buildDe(cas), data, calcul, cleDe(cas));
    if (!f?.etapes.length) continue;
    vus++;
    const l = raconter(f);
    assert.ok(l.length >= 2, cas.id);
    assert.match(l[0], /^Tout part de \*\*[\d\s]/, cas.id);
    for (const p of l) assert.ok(!/undefined|NaN|Infinity|null|false|« »|\*\*\*\*/.test(p), `${cas.id} : ${p}`);
    assert.ok(l.join(' ').split('**').length % 2, `${cas.id} : gras mal fermé`);
  }
  assert.ok(vus > 60);
  assert.deepEqual(raconter({ etapes: [] }), []);
});

test('ce que chacun apporte est le même calcul, refait sans lui', () => {
  const cas = utiles.find((c) => c.effet === 'ArcPlayer' && c.gemmes.length > 1);
  const build = buildDe(cas);
  const avant = JSON.stringify(build);
  const f = F.ficheDegats(build, data, calcul, cleDe(cas));
  const l = acteurs(f, build, data);
  assert.equal(new Set(l.map((a) => a.cle)).size, l.length);
  for (const a of l) assert.ok(a.nom && FAMILLES.some((x) => x.id === a.famille), a.cle);
  // un soutien, un objet, un passif : comme si on les retirait à la main
  const soutien = l.find((a) => a.cle === `gemme:${PRE}${cas.gemmes[1][0]}`);
  const attendu = F.gain(F.mesurer(F.sansGemme(build, 0, 1), data, calcul, f.cle), f.chiffre.valeur);
  assert.ok(proche(apport(f, build, data, calcul, soutien).g, attendu));
  const slots = l.filter((a) => a.famille === 'objets').map((a) => a.slot);
  assert.ok(slots.length > 0 && slots.every((s) => build.items[s]));
  const passifs = l.filter((a) => a.famille === 'passifs');
  assert.equal(new Set(passifs.flatMap((a) => a.ids)).size, passifs.flatMap((a) => a.ids).length, 'aucun passif compté deux fois');
  // retirés ensemble, les passifs comptent autant que l'arbre vide
  const sansArbre = { ...build, tree: { ...build.tree, nodes: build.tree.nodes.filter((id) => !passifs.some((a) => a.ids.includes(id))) } };
  assert.ok(proche(apport(f, build, data, calcul, passifs, {}, false).g, F.gain(F.mesurer(sansArbre, data, calcul, f.cle), f.chiffre.valeur)));
  assert.equal(JSON.stringify(build), avant, 'le build ne change pas');
});

test('niveau et Qualité de la gemme, et ce dont elle ne peut pas se passer', () => {
  const cas = utiles.find((c) => c.effet === 'ArcPlayer');
  const build = buildDe(cas);
  build.skills[0].gems[0] = { ...build.skills[0].gems[0], level: 15, quality: 20 };
  const f = F.ficheDegats(build, data, calcul, cleDe(cas));
  const l = acteurs(f, build, data);
  const niveau = l.find((a) => a.cle === 'gemme:niveau');
  assert.ok(niveau.apart && apport(f, build, data, calcul, niveau).g > 100);
  assert.match(l.find((a) => a.cle === 'gemme:qualite').nom, /20/);
  // une attaque à l'arc, sans son arc
  const arc = utiles.find((c) => c.effet === 'LightningArrowPlayer');
  const sien = buildDe(arc);
  const g = F.ficheDegats(sien, data, calcul, cleDe(arc));
  const arme = acteurs(g, sien, data).find((a) => a.slot === 'Weapon 1');
  assert.deepEqual(apport(g, sien, data, calcul, arme), { indispensable: true });
});

test('les conditions en place du combat comptent aussi', () => {
  const cas = utiles.find((c) => c.effet === 'ArcPlayer');
  const build = buildDe(cas);
  const reglages = { ...REGLAGES_DEPART, conditions: { 'ennemi:Shocked': true } };
  const f = F.ficheDegats(build, data, calcul, cleDe(cas), { reglages });
  const choc = acteurs(f, build, data, { reglages }).find((a) => a.cle === 'situation:condition:ennemi:Shocked');
  assert.ok(choc, 'l’Ennemi Électrocuté est nommé');
  assert.ok(apport(f, build, data, calcul, choc, { reglages }).g > 5);
  assert.ok(!acteurs(F.ficheDegats(build, data, calcul, cleDe(cas)), build, data).some((a) => a.cle === choc.cle));
});
