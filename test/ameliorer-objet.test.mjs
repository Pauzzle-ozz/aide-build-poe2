// « Améliorer cet objet » et « Bien l'utiliser » (src/core/ameliorer-objet.mjs), sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { loadData } from '../src/server/data.mjs';
import { makeGlossary } from '../src/core/glossary.mjs';
import { MESSAGES_REFUS, aViser, ameliorer, ameliorerAugmentation, ameliorerGemme, chassesDe, niveauxDe, qualiteDe, usageDe } from '../src/core/ameliorer-objet.mjs';
import { ouvrirOutils } from './outils-mcp.mjs';

const data = loadData();
const o = data.objets;
const bases = o.basesListe.filter((b) => !b.cachee);
const base = (fr) => bases.find((b) => b.nom.fr === fr);
const unique = (fr) => o.uniquesListe.find((u) => u.nom.fr === fr);
const outil = (id) => o.artisanat.get(id) || data.monde.monnaies.get(id);
const lignes = (r, etat) => r.utilisables[etat].flatMap((g) => g.lignes);
const cles = (r, etat) => lignes(r, etat).map((l) => l.cle);

/** [nom, base, Unique ou null, résultat] de tout le wiki. */
const tous = [
  ...bases.map((b) => [b.nom.fr, b, null, ameliorer(data, b)]),
  ...o.uniquesListe.map((u) => [u.nom.fr, o.bases.get(u.base), u, ameliorer(data, o.bases.get(u.base), { unique: u.id })]),
];

test('chaque base et chaque Unique a sa rubrique, ou dit pourquoi rien ne va dessus', () => {
  assert.ok(tous.length > 2000);
  for (const [nom, , , r] of tous) {
    if (r.note) { assert.equal(r.sorte, null, nom); continue; }
    assert.ok(r.ordre.length && r.refus.length && r.astuces.length && r.etats.length, nom);
    assert.equal(new Set(r.ordre.map((e) => e.titre)).size, r.ordre.length, `${nom} : deux étapes du même nom`);
    for (const id of [...r.ordre.flatMap((e) => e.outils), ...Object.values(r.utilisables).flat().flatMap((g) => g.lignes.flatMap((l) => l.outils))]) assert.ok(outil(id), `${nom} : ${id} inconnu`);
    for (const e of r.etats) for (const l of lignes(r, e.id)) assert.ok(l.effet && l.fois && (l.outils.length === 1 || l.titre || /\d$/.test(l.outils[1])), `${nom} : ${l.cle}`);
  }
});

test("Orbe d'artificier : une Châsse à une main, deux au torse et à deux mains, aucune sur un bijou", () => {
  const n = (fr) => chassesDe(o, base(fr)).orbes;
  assert.deepEqual(['Sceptre cliquetant', 'Tenue austère', 'Grand arc', 'Amulette azure', 'Rubis', 'Charme de dégel'].map(n), [1, 2, 2, 0, 0, 0]);
  for (const b of bases) {
    const c = chassesDe(o, b);
    assert.ok(c.orbes <= 2 && c.nombre >= c.orbes, b.nom.fr);
    if (['Helmet', 'Gloves', 'Boots', 'Sceptre', 'Wand', 'Focus'].includes(b.classe) && !c.fixe) assert.equal(c.orbes, 1, b.nom.fr);
  }
  // le cas qui a donné l'idée : ni la Qualité ni la Rareté n'ajoutent de Châsse
  const r = ameliorer(data, base('Sceptre cliquetant'));
  assert.match(r.refus[0].texte, /s'arrête à 1 Châsse.*Monter la Qualité n'en ajoute pas/s);
  for (const etat of ['normal', 'magique', 'rare']) assert.equal(lignes(r, etat).find((l) => l.cle === 'artificier').fois, '1 fois');
  assert.ok(!cles(r, 'corrompu').includes('artificier') && !cles(r, 'corrompu').includes('qualite'));
  assert.ok(cles(r, 'corrompu').includes('enchasser'), 'un objet Corrompu garde ses Châsses');
});

test('Qualité : la bonne monnaie, et les bases qui dépassent 20%', () => {
  const q = (fr) => qualiteDe(o, base(fr));
  assert.deepEqual(['Sceptre cliquetant', 'Tenue austère', 'Grand arc'].map((x) => [q(x).max, q(x).outil]), [[20, 'CurrencyMagicQuality'], [20, 'CurrencyArmourQuality'], [40, 'CurrencyWeaponQuality']]);
  assert.ok(q('Amulette azure').catalyseurs.length > 5 && !q('Amulette azure').outil);
  const torse = q('Tenue austère').lignes;
  assert.ok(torse.length && torse.every((l) => Number(l.apres) > Number(l.avant)));
});

test("niveau de l'objet : le plus haut Palier de la base, et rien à attendre d'un joyau", () => {
  const n = niveauxDe(o, base('Sceptre cliquetant'));
  assert.equal(n.max, n.lignes[0].niveau);
  assert.ok(n.max > 75 && n.lignes.flatMap((l) => l.familles).length + n.reste.nombre === n.total);
  assert.equal(niveauxDe(o, base('Rubis')).max, 1);
});

test('chaque orbe va sur la bonne Rareté', () => {
  const r = ameliorer(data, base('Tenue austère'));
  const ou = (cle) => r.etats.map((e) => e.id).filter((e) => cles(r, e).includes(cle));
  assert.deepEqual(ou('transmutation'), ['normal']);
  assert.deepEqual(ou('augmentation'), ['magique']);
  assert.deepEqual(ou('royal'), ['magique']);
  assert.deepEqual(ou('exalte'), ['rare']);
  assert.deepEqual(ou('chaos'), ['rare']);
  assert.deepEqual(ou('annulation'), ['magique', 'rare']);
  const charme = ameliorer(data, base('Charme de dégel'));
  assert.ok(!charme.etats.some((e) => e.id === 'rare') && !cles(charme, 'magique').includes('royal'), 'un Charme ne devient jamais Rare');
  const u = ameliorer(data, o.bases.get(unique('Visage de Chaos').base), { unique: unique('Visage de Chaos').id });
  assert.ok(!cles(u, 'unique').some((c) => ['exalte', 'chaos', 'annulation', 'royal'].includes(c)), 'les affixes d\'un Unique sont fixes');
  assert.ok(!cles(ameliorer(data, o.bases.get(unique('Tabula Rasa').base), { unique: unique('Tabula Rasa').id }), 'unique').includes('divin'), 'rien ne varie sur Tabula Rasa');
});

test('affixes à chercher : ils existent sur la base, en français et en anglais', () => {
  for (const b of bases) for (const f of aViser(o, b)) assert.ok(o.modsListe && f.id && f.texte[0] && !/undefined/.test(f.texte.join()), b.nom.fr);
  const en = aViser(o, base('Amulette azure'), 'en').flatMap((f) => f.texte).join(' ');
  assert.match(en, /to Fire, Cold or Lightning Resistance/);
  assert.doesNotMatch(en, /[éèêà]/);
});

test("mode d'emploi : chaque monnaie d'artisanat et chaque Présage en a un", () => {
  const sans = o.artisanatListe.filter((a) => !usageDe(a)).map((a) => a.nom.fr);
  assert.deepEqual(sans, []);
  for (const a of [...o.artisanatListe, ...data.monde.monnaiesListe]) {
    const u = usageDe(a);
    if (u) for (const t of [u.sur, u.fois, u.pourquoi, ...u.refus, ...u.conseils]) assert.ok(typeof t === 'string' && t && !/undefined|function/.test(t), a.nom.fr);
  }
  assert.equal(usageDe(outil('CurrencyAddEquipmentSocket')).fois, "1 ou 2 fois, selon l'objet");
  assert.match(usageDe(outil('AbyssalBenchTicketWeaponLow')).refus.join(' '), /niveau 65 ou plus/);
});

test('gemmes et Augmentations : ce qui se monte, et ce que le jeu refuse', () => {
  const g = (nom) => data.gems.find((x) => x.name === nom || x.nameEn === nom);
  assert.deepEqual(ameliorerGemme(data, g('Arc')).map((p) => p.id), ['niveau', 'qualite', 'chasses', 'corruption']);
  for (const x of data.gems) {
    const points = ameliorerGemme(data, x);
    if (x.kind === 'support' || x.kind === 'lineage') assert.deepEqual(points.map((p) => p.id), ['soutien'], x.name);
    for (const p of points) assert.ok(p.titre && p.texte && !/undefined/.test(p.texte), x.name);
  }
  for (const a of o.augmentations.values()) assert.ok(ameliorerAugmentation(o, a).length >= 3, a.nom.fr);
});

const FR = path.join(ROOT, 'sources/jeu-1.0.1/tables/French/ClientStrings.json');
test('les refus sont mot pour mot ceux du jeu, dans les deux langues', { skip: !fs.existsSync(FR) && 'tables du jeu absentes' }, () => {
  const lire = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const en = new Map(lire(FR.replace('French', 'English')).map((x) => [x.Id, x.Text]));
  const fr = lire(FR);
  for (const [message, anglais] of Object.entries(MESSAGES_REFUS)) assert.ok(fr.some((x) => x.Text === message && en.get(x.Id) === anglais), message);
  for (const [nom, , , r] of tous) for (const x of r.refus || []) for (const m of x.message.split(' / ')) assert.ok(MESSAGES_REFUS[m], `${nom} : ${m}`);
});

test('aucun jargon dans les textes', () => {
  const g = makeGlossary(data);
  assert.equal(g.check('un crit').aCorriger.length, 1, 'le vérificateur marche');
  const textes = new Set();
  for (const [, , , r] of tous) if (!r.note) for (const x of [...r.ordre, ...r.refus, ...r.astuces]) textes.add(x.texte);
  for (const a of o.artisanatListe) { const u = usageDe(a); [u.sur, u.pourquoi, ...u.refus, ...u.conseils].forEach((t) => textes.add(t)); }
  for (const x of data.gems) ameliorerGemme(data, x).forEach((p) => textes.add(p.texte));
  for (const t of textes) {
    assert.deepEqual(g.check(t).aCorriger, [], t);
    assert.doesNotMatch(t, /—|\.\.|  | ,/, t);
  }
});

test("l'IA reçoit la même chose, pour l'objet cherché par son nom", async () => {
  const { appeler, fermer } = await ouvrirOutils();
  const [sceptre, autre] = (await appeler('rechercher_objets', { type: 'base', recherche: 'Sceptre cliquetant', limite: 2 })).json;
  assert.equal(sceptre.artisanatDeCetObjet.orbesDArtificier, 1);
  assert.ok(!autre?.artisanatDeCetObjet);
  const [orbe] = (await appeler('rechercher_objets', { type: 'artisanat', recherche: "Orbe d'artificier", limite: 1 })).json;
  assert.match(orbe.bienLUtiliser.combienDeFois, /^1 ou 2 fois/);
  await fermer?.();
});
