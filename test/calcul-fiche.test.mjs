// Fiche du personnage (src/core/calc/fiche.mjs) : mots de l'écran du jeu, écarts et provenance des valeurs. Les calculs
// eux-mêmes sont vérifiés dans calcul-stats.test.mjs et calcul-reference.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadData } from '../src/server/data.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { traduireLignes } from '../src/core/calc/lignes.mjs';
import { createBuild } from '../src/core/build-model.mjs';
import { calculerFiche, ecarts, ensembleDe, essaisPassif, ficheDe, LIGNES, LIGNE_PAR_ID, nombre, nonComptes, origines, palierZone, PALIERS_ZONE, textesEcart, texteValeur } from '../src/core/calc/fiche.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';

const data = loadData();
const { graph } = data;
const { calcul } = chargerReference(data);
const reference = JSON.parse(readFileSync(new URL('./fixtures/calc/builds.json', import.meta.url), 'utf8'));
const E = '\u00a0'; // espace insécable
const M = '\u202f'; // espace des milliers

/** Guerrier de niveau donné, avec des opérations de l'outil. */
function guerrier(level, ...ops) {
  const b = createBuild({ class: 'Warrior', level });
  for (const op of ops) applyOp(data, b, op);
  return b;
}
const stats = (b, options) => calculerFiche(b, data, calcul, options).joueur.stats;
const dire = (e) => `${e.texte} ${e.libelle}${e.note ? `, ${e.note}` : ''}`;
const cherche = (f) => Object.values(data.tree.nodes).find(f);

test('nombres écrits à la française', () => {
  assert.equal(nombre(1240), `1${M}240`);
  assert.equal(nombre(-3.456, 1), '−3,5');
  assert.equal(nombre(-0.2), '0', 'jamais « −0 »');
});

test('les libellés viennent de l’écran du jeu et chaque ligne a sa stat dans le moteur', () => {
  const s = stats(reference[4]);
  for (const l of LIGNES) if (!l.montre) assert.equal(typeof s[l.id], 'number', l.id);
  assert.equal(new Set(LIGNES.map((l) => l.id)).size, LIGNES.length, 'une seule ligne par stat');
  const vues = ficheDe(s).flatMap((r) => r.lignes.map((l) => l.ligne.libelle));
  for (const l of ['Vie maximale', 'Mana', 'Esprit', 'Armure', "Score d'Évasion", 'Résistance au feu', "Seuil d'Altération élémentaire"]) assert.ok(vues.includes(l), l);
});

test('une Résistance au-delà du maximum s’écrit comme dans le jeu : « 75 % (112 %) »', () => {
  const l = LIGNE_PAR_ID.get('FireResist');
  assert.equal(texteValeur(l, { FireResist: 75, FireResistTotal: 112, FireResistMax: 75 }), `75${E}% (112${E}%)`);
  assert.equal(texteValeur(l, { FireResist: 40, FireResistTotal: 40, FireResistMax: 75 }), `40${E}%`);
});

test('la zone supposée suit le niveau du personnage, sauf choix', () => {
  assert.deepEqual(PALIERS_ZONE.map((p) => p.penalite), [0, -10, -20, -30, -40, -50, -60].map((x) => x || 0));
  assert.equal(stats(guerrier(10)).FireResist, 0);
  assert.equal(stats(guerrier(20)).FireResist, -10);
  assert.equal(stats(guerrier(90)).FireResist, -60);
  assert.equal(stats(guerrier(20), { zone: 65 }).FireResist, -60);
  assert.equal(palierZone({ level: 50 }).moment, "fin de l'Acte 3, Acte 4");
});

test('poser un passif de Vie : l’écart annoncé est celui qu’on obtient', () => {
  const b = guerrier(30);
  const n = cherche((x) => x.type === 'notable' && !x.ascendancy && x.statsEn?.some((t) => /increased maximum Life$/.test(t)) && graph.findPath(b, x.id, 0));
  const r = essaisPassif(graph, b, n.id);
  assert.equal(r.retirer, false);
  assert.equal(r.nb, graph.findPath(b, n.id, 0).length);
  const avant = stats(b);
  const vie = ecarts(avant, stats(r.essais[0].build)).find((e) => e.id === 'Life');
  assert.ok(vie.delta > 0 && vie.sens === 1);
  assert.deepEqual(b.tree.nodes, [], "l'essai ne touche pas au build");
  applyOp(data, b, { op: 'allocate', nodes: [n.id] });
  assert.equal(stats(b).Life - avant.Life, vie.delta);
  // et le retirer rend la même chose
  const retrait = essaisPassif(graph, b, n.id);
  assert.equal(retrait.retirer, true);
  assert.ok(ecarts(stats(b), stats(retrait.essais[0].build)).find((e) => e.id === 'Life').delta < 0);
});

test('passif d’attribut : un essai par attribut ; passif hors d’atteinte : rien', () => {
  const b = guerrier(30);
  const attribut = cherche((x) => x.isAttribute && graph.findPath(b, x.id, 0)?.length);
  const r = essaisPassif(graph, b, attribut.id);
  assert.deepEqual(r.essais.map((x) => x.nom), ['Force', 'Dextérité', 'Intelligence']);
  const force = ecarts(stats(b), stats(r.essais[0].build));
  assert.ok(force.some((e) => e.id === 'Str' && e.delta >= 5), 'la Force monte');
  assert.ok(force.findIndex((e) => e.id === 'Life') < force.findIndex((e) => e.id === 'StunThreshold'), 'le principal avant ce qui en découle');
  const autre = cherche((x) => x.ascendancy && x.type === 'notable' && !graph.classById.Warrior.ascendancies.some((a) => a.id === x.ascendancy));
  assert.equal(essaisPassif(graph, b, autre.id), null);
});

test('écarts : ce qui dépasse le maximum n’est pas annoncé comme un gain', () => {
  const base = { FireResist: 75, FireResistTotal: 80, FireResistMax: 75 };
  const s = { ...stats(guerrier(60)), ...base };
  assert.deepEqual(ecarts(s, { ...s, FireResistTotal: 92 }).map((e) => [dire(e), e.sens]), [[`+12${E}% Résistance au feu, au-delà du maximum`, 0]]);
  const plein = ecarts({ ...s, FireResist: 70, FireResistTotal: 70 }, { ...s, FireResistTotal: 90 });
  assert.deepEqual(plein.map(dire), [`+5${E}% Résistance au feu`, `+15${E}% Résistance au feu, au-delà du maximum`]);
  const max = ecarts(s, { ...s, FireResist: 78, FireResistTotal: 80, FireResistMax: 78 });
  assert.deepEqual(max.map(dire), [`+3${E}% Résistance au feu`, `+3${E}% Résistance au feu maximale`]);
  const delai = ecarts({ ...s, EnergyShieldRecharge: 5, EnergyShieldRechargeDelay: 4 }, { ...s, EnergyShieldRecharge: 5, EnergyShieldRechargeDelay: 3.2 });
  assert.deepEqual(delai.map((e) => [e.texte, e.sens]), [[`−0,8${E}s`, 1]], 'un délai plus court est un gain');
  assert.deepEqual(ecarts(s, s), []);
  // les deux valeurs comparées, telles que la page Comparer les écrit
  const cotes = (apres) => ecarts(s, apres).map((e) => textesEcart(e, s, apres));
  assert.deepEqual(cotes({ ...s, Life: s.Life + 100 }).slice(0, 1), [[nombre(s.Life), nombre(s.Life + 100)]]);
  assert.deepEqual(cotes({ ...s, FireResistTotal: 92 }), [[`80${E}%`, `92${E}%`]]);
  assert.deepEqual(cotes({ ...s, FireResist: 78, FireResistTotal: 80, FireResistMax: 78 })[1], [`75${E}%`, `78${E}%`]);
});

test('D’où ça vient : les parts redonnent le total, et le calcul écrit n’apparaît que s’il est juste', () => {
  let formules = 0;
  for (const b of reference) {
    const env = calculerFiche(b, data, calcul);
    const s = env.joueur.stats;
    for (const { lignes } of ficheDe(s)) for (const { ligne } of lignes) {
      const o = origines(env, ligne, { graph, build: b });
      if (o.formule) formules++;
      for (const g of o.groupes) for (const x of g.sources) assert.ok(x.nom && x.texte && !/undefined|NaN/.test(x.nom + x.texte), `${b.id} ${ligne.id}`);
      if (ligne.element && o.groupes.length === 1 && o.groupes[0].id === 'ajouts') {
        const total = o.groupes[0].sources.reduce((t, x) => t + x.valeur, 0);
        assert.ok(Math.abs(total - s[ligne.total]) < 1, `${b.id} ${ligne.id} : ${total} au lieu de ${s[ligne.total]}`);
      }
    }
  }
  assert.ok(formules > 100);
  const env = calculerFiche(reference[12], data, calcul);
  const vie = origines(env, LIGNE_PAR_ID.get('Life'), { graph, build: reference[12] });
  const noms = vie.groupes[0].sources.map((x) => x.nom);
  assert.ok(noms.includes('Force') && noms.includes(`Base au niveau ${reference[12].level}`));
  const armure = origines(env, LIGNE_PAR_ID.get('Armour'), { graph, build: reference[12] });
  const passifs = armure.groupes.find((g) => g.id === 'augmentations').sources[0];
  assert.equal(passifs.nb, passifs.ids.length, 'les passifs du même nom sont regroupés, tous retrouvables');
});

test('ce qui n’est pas compté est nommé, en français', () => {
  const b = reference.find((x) => x.id === 'ref-02');
  const { lignes, manques } = nonComptes(calculerFiche(b, data, calcul), { graph, objets: data.objets, build: b });
  assert.ok(lignes.length >= 3);
  const objet = lignes.find((x) => x.slot === 'Helmet');
  assert.match(objet.textes[0], /Vie/, 'le texte français de l’objet');
  assert.ok(lignes.filter((x) => x.ids).every((x) => x.textes.every((t) => !/^You |increased/.test(t))));
  assert.deepEqual(manques, []);
  const avec = guerrier(20, { op: 'equip', slot: 'Flask 1', base: 'Flacon de Vie' });
  avec.tree.nodes = [cherche((x) => x.isAttribute).id];
  const n = nonComptes(calculerFiche(avec, data, calcul), { graph, objets: data.objets, build: avec });
  assert.match(n.manques[0], /Flacons/);
  assert.deepEqual(n.lignes, [], "un passif d'attribut sans choix n'est pas une ligne inconnue");
});

test('un effet d’objet écrit sur deux lignes est reconnu', () => {
  const r = traduireLignes(calcul.lignes, ['Increases and Reductions to Movement Speed also', ' apply to Energy Shield Recharge Rate'], 'Essai');
  assert.deepEqual(r.inconnues, []);
  assert.equal(r.mods.length, 1);
});

test('Ensemble d’armes d’un emplacement', () => {
  assert.deepEqual(['Helmet', 'Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Set 3'].map((x) => ensembleDe(x)), [1, 1, 1, 2, 3]);
  assert.deepEqual(['Helmet', 'Weapon 1', 'Weapon 1 Swap'].map((x) => ensembleDe(x, 2)), [2, 1, 2], 'ce qui n’est pas une arme se voit avec l’ensemble tenu');
});

test('aptitudes persistantes : bonus permanents, Esprit réservé, et d’où ils viennent', () => {
  const b = createBuild({ class: 'Sorceress', level: 60 });
  const esprit = Object.values(data.tree.nodes).filter((n) => n.isQuestReward && n.statsEn?.some((t) => /to Spirit/.test(t))).map((n) => n.id);
  b.tree.nodes = esprit;
  const sans = stats(b);
  assert.ok(sans.Spirit >= 40);
  applyOp(data, b, { op: 'addSkill', gems: ['Time of Need', 'Clarity I'] });
  const env = calculerFiche(b, data, calcul);
  const s = env.joueur.stats;
  assert.equal(s.SpiritUnreserved, s.Spirit - 40, '30 pour l’aptitude, 10 pour son soutien');
  const e = ecarts(sans, s);
  assert.deepEqual(e.filter((x) => /Esprit/.test(x.libelle)).map(dire), ['−40 Esprit Non Réservé'], 'le total ne bouge pas : une seule ligne');
  assert.ok(e.find((x) => x.id === 'ManaRegenRecovery').delta > 0);
  const ctx = { graph, build: b };
  const reserve = origines(env, LIGNE_PAR_ID.get('SpiritUnreserved'), ctx).groupes[0];
  assert.deepEqual([reserve.titre, reserve.sources.map((x) => [x.nom, x.texte])], ['Réservé par vos aptitudes', [['Moment de détresse', '40']]]);
  assert.ok(origines(env, LIGNE_PAR_ID.get('ManaRegenRecovery'), ctx).groupes.some((g) => g.sources.some((x) => x.nom === 'Clarté I')));
  assert.ok(nonComptes(env, { graph, objets: data.objets, gemmes: data.gemsById, build: b }).manques.some((m) => /effets temporaires/.test(m)));
  // un objet qui donne de l'Esprit n'est annoncé qu'une fois
  const plus = structuredClone(b);
  plus.tree.nodes = esprit.slice(1);
  assert.deepEqual(ecarts(s, stats(plus)).filter((x) => /Esprit/.test(x.libelle)).map((x) => x.id), ['Spirit']);
});

test('une aptitude temporaire ne change pas la page Personnage ; une aptitude inutilisable est dite', () => {
  const b = guerrier(40);
  const avant = stats(b);
  applyOp(data, b, { op: 'addSkill', gems: ['Fireball'] });
  assert.deepEqual(ecarts(avant, stats(b)), []);
  applyOp(data, b, { op: 'addSkill', gems: ['Herald of Ash'] });
  const env = calculerFiche(b, data, calcul);
  assert.equal(env.joueur.stats.SpiritUnreserved, env.joueur.stats.Spirit, 'inutilisable sans arme : elle ne réserve rien');
  assert.ok(nonComptes(env, { graph, objets: data.objets, gemmes: data.gemsById, build: b }).manques.some((m) => /Héraut de la cendre.*ne peut pas s'activer/.test(m)));
});

test('plus d’Esprit réservé que le personnage n’en a : il est dit combien il en manque', () => {
  const b = createBuild({ class: 'Sorceress', level: 60 });
  applyOp(data, b, { op: 'addSkill', gems: ['Time of Need'] });
  const env = calculerFiche(b, data, calcul);
  const o = origines(env, LIGNE_PAR_ID.get('SpiritUnreserved'), { graph, build: b });
  assert.match(o.phrase, /Il manque 30 Esprit/);
});

test('« Ce que vous encaissez » : la Touche qui tue, ce qui protège, et « Immunisé »', () => {
  const b = reference.find((x) => x.level > 80 && !x.ensemble);
  const env = calculerFiche(b, data, calcul);
  const s = env.joueur.stats;
  const { lignes } = ficheDe(s).find((r) => r.id === 'survie');
  assert.deepEqual(lignes.map((l) => l.ligne.id), ['TotalEHP', ...['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'].map((t) => `${t}MaximumHitTaken`)]);
  const feu = origines(env, LIGNE_PAR_ID.get('FireMaximumHitTaken'), { graph, build: b });
  assert.match(feu.phrase, /Une seule Touche de Feu/);
  assert.ok(feu.groupes.some((g) => g.sources.some((x) => x.nom === 'Résistance au feu')));
  const l = LIGNE_PAR_ID.get('ChaosMaximumHitTaken');
  assert.equal(texteValeur(l, { ...s, ChaosMaximumHitTaken: Infinity }), 'Immunisé');
  assert.match(origines({ ...env, joueur: { ...env.joueur, stats: { ...s, ChaosMaximumHitTaken: Infinity } } }, l, { graph, build: b }).phrase, /ne peut pas vous tuer/);
  assert.ok(ecarts(s, { ...s, TotalEHP: s.TotalEHP * 1.2 }).some((e) => e.id === 'TotalEHP' && e.sens === 1));
  assert.deepEqual(ecarts(s, { ...s, TotalEHP: Infinity }).filter((e) => /NaN|Infinity/.test(e.texte)), [], 'une valeur sans limite ne casse pas l’écart');
});

test('une valeur imposée par un objet est expliquée ; les Héritages de mage portent leur nom du jeu', () => {
  const b = structuredClone(reference.find((x) => x.level > 60 && !x.ensemble));
  b.items.Helmet = { v: 1, rarity: 'UNIQUE', baseEn: 'Rusted Greathelm', name: 'Essai', explicits: ['You have no Elemental Resistances'] };
  const env = calculerFiche(b, data, calcul);
  const { groupes } = origines(env, LIGNE_PAR_ID.get('FireResist'), { graph, build: b });
  assert.deepEqual(groupes.map((g) => [g.id, g.total, g.sources[0].slot]), [['impose', `0${E}%`, 'Helmet']]);
  const mage = reference.find((x) => Object.values(x.items).some((i) => i.uniqueId && data.objets.uniques.get(i.uniqueId)?.nom.en === 'Mageblood'));
  const noms = LIGNES.flatMap((l) => origines(calculerFiche(mage, data, calcul), l, { graph, build: mage }).groupes).flatMap((g) => g.sources.map((x) => x.nom));
  const heritages = noms.filter((n) => /^Héritage/.test(n));
  assert.ok(heritages.length > 0);
  const jeu = new Set(Object.values(data.glossary.entries).map((x) => x.t));
  for (const n of heritages) assert.ok(jeu.has(n), n);
  assert.ok(!noms.some((n) => /Legacy/.test(n)));
});
