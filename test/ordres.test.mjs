// Ordres : les attaques qu'une ascendance permet de commander à une Créature (djinns du Disciple de Varashta, Écuyer). La
// Créature frappe, et c'est la gemme qui l'appelle qui porte les soutiens (src/core/ordres.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { createBuild } from '../src/core/build-model.mjs';
import { canSupport, checkSkills } from '../src/core/gems-logic.mjs';
import { ordresDuBuild, rangDuMaitre } from '../src/core/ordres.mjs';
import { aptitudesOctroyees } from '../src/core/calc/octroyees.mjs';
import { candidats, ficheDegats, mesurer } from '../src/core/calc/fiche-degats.mjs';
import { calculerFiche } from '../src/core/calc/fiche.mjs';
import { partiesSavoir } from '../src/core/calc/creatures.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';

const data = loadData();
const { calcul } = chargerReference(data);
const parNom = (nom) => data.gems.find((g) => g.nameEn === nom);
const RUZHAN = parNom('Ruzhan, the Blazing Sword') || data.gems.find((g) => g.id.endsWith('SummonFireDjinn'));
const MANOEUVRE = parNom("Ruzhan's Gambit");
const noeud = (nom) => data.graph.nodesList?.find((n) => n.nameEn === nom)?.id ?? [...data.nodesByName.get(nom.toLowerCase())][0].id;
const soutien = data.gems.find((g) => g.kind === 'support' && canSupport(g, RUZHAN) && /Fire (Attunement|Infusion|Mastery)|Minion Mastery|Brutality|Exigenc/.test(g.nameEn));
const djinn = (soutiens = [], extra = {}) => {
  const b = createBuild({ name: 'Varashta', class: 'Sorceress', ascendancy: 'Disciple of Varashta', level: 60 });
  b.tree.nodes.push(noeud("Ruzhan's Gambit"));
  b.skills = [{ id: 'maitre', label: '', enabled: true, gems: [{ gemId: RUZHAN.id, level: 15, quality: 0, enabled: true }, ...soutiens.map((g) => ({ gemId: g.id, level: 1, quality: 0, enabled: true }))], ...extra }];
  return b;
};

test('un ordre sait quelle gemme appelle sa Créature, et ne prend aucun soutien', () => {
  const ordres = data.gems.filter((g) => g.ordreDe);
  assert.ok(ordres.length >= 11);
  for (const o of ordres) {
    assert.ok(data.gemsById.get(o.ordreDe), o.nameEn);
    assert.equal(o.cannotBeSupported, true, o.nameEn);
    assert.ok(!data.gems.some((g) => g.kind === 'support' && canSupport(g, o)), o.nameEn);
  }
  assert.equal(MANOEUVRE.ordreDe, RUZHAN.id);
});

test("l'ordre du passif apparaît sans être enregistré, avec ses dégâts, partie par partie", () => {
  const b = djinn();
  const [o] = ordresDuBuild(b, data);
  assert.equal(o.gem, MANOEUVRE);
  const env = calculerFiche(b, data, calcul);
  const { complet, liste } = aptitudesOctroyees(b, { data, envs: { 1: env } });
  const c = liste.find((x) => x.gemId === MANOEUVRE.id);
  assert.ok(c?.sansSoutiens);
  assert.equal(rangDuMaitre(complet, MANOEUVRE), 0);
  const siens = candidats(b, data, calcul).filter((x) => x.groupe === o.groupe);
  assert.deepEqual(siens.map((x) => x.partie), ['Projectile', 'Tornade'], 'la Rune ne blesse pas : elle n’est pas proposée');
  for (const x of siens) {
    assert.equal(x.nom, 'Manœuvre de Ruzhan');
    assert.equal(x.par, RUZHAN.id);
    assert.ok(mesurer(b, data, calcul, x.cle) > 0, x.partie);
  }
  // la Tornade frappe plusieurs fois pendant sa Durée
  const [projectile, tornade] = siens.map((x) => ficheDegats(b, data, calcul, x.cle));
  assert.ok(tornade.etapes.some((e) => e.groupes.some((g) => g.sources.some((s) => /Touches répétées/.test(s.nom)))));
  assert.ok(!projectile.etapes.some((e) => e.groupes.some((g) => g.sources.some((s) => /Touches répétées/.test(s.nom)))));
  assert.ok(tornade.nonComptes.some((t) => /8 Runes/.test(t)));
  assert.ok(projectile.nonComptes.some((t) => /entre deux ordres/.test(t)));
});

test('les soutiens de la Créature changent les dégâts de ses ordres', () => {
  assert.ok(soutien, 'un soutien pour l’essai');
  const cle = (b) => candidats(b, data, calcul).find((x) => x.gemme === MANOEUVRE.id).cle;
  const sans = djinn();
  const avec = djinn([soutien]);
  assert.equal(cle(sans), cle(avec));
  assert.notEqual(mesurer(sans, data, calcul, cle(sans)), mesurer(avec, data, calcul, cle(avec)), soutien.nameEn);
});

test('sans sa Créature, un ordre dit laquelle il lui faut', () => {
  for (const b of [djinn([], { enabled: false }), { ...djinn(), skills: [] }]) {
    const c = candidats(b, data, calcul).filter((x) => x.gemme === MANOEUVRE.id);
    assert.equal(c.length, 1);
    assert.match(c[0].impossible, /Ruzhan, l'Épée ardente/);
  }
});

test('un soutien mis sur un ordre est signalé', () => {
  const b = djinn();
  b.skills.push({ id: 'ordre', label: '', enabled: true, gems: [{ gemId: MANOEUVRE.id, level: 1, quality: 0, enabled: true }, { gemId: soutien.id, level: 1, quality: 0, enabled: true }] });
  assert.ok(checkSkills(b, data.gemsById).some((w) => w.skill === 1 && w.gem === 1 && w.incompatible));
});

test("les parties d'une attaque de Créature : ni cachées, ni sans dégâts", () => {
  const { effets, creatures } = calcul.aptitudes;
  for (const c of Object.values(creatures)) for (const s of c.savoirs) {
    const e = effets[s];
    if (!e) continue;
    const p = partiesSavoir(e);
    assert.ok(p.length >= 1 && p.every((i) => e.jeux[i]), s);
    if (e.jeux.length > 1) assert.ok(p.every((i) => e.jeux[i].nom !== 'Hidden'), s);
  }
  assert.deepEqual(partiesSavoir(effets.FireRuneFireDjinn), [0, 2]);
});
