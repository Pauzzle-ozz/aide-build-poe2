// « Mon personnage » (src/core/mon-personnage.mjs) et le moment où chaque objet commence à tomber, sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { dossierExport, table } from '../scripts/data/jeu/index.mjs';
import { CLASS_WEAPONS, armesAuChoix, basesPour, classDefences, gemmesPour, moment, personnageChoisi, talentsPour, uniquesPour } from '../src/core/mon-personnage.mjs';
import { typeDefense } from '../src/core/items-model.mjs';
import { premierEndroit } from '../src/core/monde.mjs';
import { aPartirDe, obtention, obtentionTexte } from '../src/core/obtention.mjs';
import { ACTES, CHUTES_BRUTES, niveauPourGraver } from '../src/core/wiki-filtres.mjs';

const data = loadData();
const { graph, objets: o } = data;
const NIVEAUX = [1, 15, 16, 33, 46, 54, 61, 65, 84, 100];
const tous = graph.classes.flatMap((c) => NIVEAUX.map((niveau) => personnageChoisi(data, { class: c.id, level: niveau })));

test('le personnage suit le build ouvert, sauf ce qu\'on a changé', () => {
  const build = { class: 'Mercenary', ascendancy: graph.classById.Mercenary.ascendancies[0].id, level: 40, items: {}, skills: [] };
  const suivi = personnageChoisi(data, build);
  assert.deepEqual(suivi, { classe: 'Mercenary', ascendance: build.ascendancy, arme: 'Crossbow', niveau: 40, suit: true });
  assert.deepEqual(personnageChoisi(data, build, { niveau: 12 }), { ...suivi, niveau: 12, suit: false });
  assert.equal(personnageChoisi(data, build, { ascendance: null }).ascendance, null); // « Pas encore choisie »
  // une autre classe n'a ni l'ascendance ni l'arme du build
  const autre = personnageChoisi(data, build, { classe: 'Ranger' });
  assert.deepEqual([autre.ascendance, autre.arme, autre.niveau], [null, 'Bow', 40]);
  // l'arme portée passe avant celle de la classe ; un choix gardé d'une ancienne version ne casse rien
  const arc = o.basesListe.find((b) => b.classe === 'Bow' && !b.cachee);
  assert.equal(personnageChoisi(data, { ...build, items: { 'Weapon 1': { baseId: arc.id } } }).arme, 'Bow');
  assert.deepEqual(personnageChoisi(data, build, { classe: 'Templar', arme: 'Lance', ascendance: 'x', niveau: 900 }), { ...suivi, ascendance: null, niveau: 100, suit: false });
});

test('chaque classe a ses armes en tête, nommées, et aucune n\'est proposée sans base à trouver', () => {
  assert.deepEqual(Object.keys(CLASS_WEAPONS).sort(), graph.classes.map((c) => c.id).sort());
  for (const c of graph.classes) {
    const armes = armesAuChoix(data, c.id);
    assert.deepEqual(armes.filter((a) => a.sienne).map((a) => a.id), CLASS_WEAPONS[c.id].weapons);
    assert.ok(armes.every((a) => a.nom) && !armes.some((a) => a.id === 'FishingRod'));
  }
});

test('le moment du jeu : chaque niveau est dans un acte ou dans les Cartes', () => {
  for (let n = 1; n <= 100; n++) {
    const m = moment(n);
    assert.ok(n >= m.de && n <= m.a);
    assert.equal(m.numero === null, n >= 65);
    assert.ok(m.penalite <= 0 && m.penalite >= -60);
  }
  assert.deepEqual([moment(15).numero, moment(16).numero, moment(64).numero], [1, 2, 6]);
});

test('gemmes : celles de l\'acte arrivent dans l\'acte, et vont à l\'arme ou à la classe', () => {
  for (const p of tous) {
    const g = gemmesPour(data, p);
    const acte = moment(p.niveau);
    assert.ok(g.total > 20 && g.possibles > 0 && g.possibles <= g.total, p.classe);
    for (const { it, niveau } of g.arrivent) {
      assert.equal(niveau, niveauPourGraver(it));
      assert.ok(niveau >= acte.de && niveau <= acte.a, it.name);
      assert.ok(!it.weaponClasses?.length || it.weaponClasses.includes(p.arme), it.name);
      assert.ok(it.kind !== 'support' && it.kind !== 'lineage');
    }
    assert.ok(g.palierSoutien.niveau <= p.niveau && (!g.soutienSuivant || g.soutienSuivant.niveau > p.niveau));
  }
  // toutes les gemmes de la classe arrivent une fois, d'un acte à l'autre
  const p = personnageChoisi(data, { class: 'Sorceress', level: 1 });
  assert.equal(ACTES.reduce((s, a) => s + gemmesPour(data, { ...p, niveau: a.de }).arrivent.length, 0), gemmesPour(data, p).total);
});

test('équipement : portable à ce niveau, aux défenses de la classe, et la suite vient après', () => {
  for (const p of tous) {
    const defenses = classDefences(graph.classById[p.classe]);
    const cases = basesPour(data, p);
    for (const id of ['arme', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'LifeFlask', 'ManaFlask']) assert.ok(cases.some((c) => c.id === id), `${p.classe} ${p.niveau} : ${id}`);
    for (const c of cases) {
      for (const b of c.bases) {
        assert.ok((b.niveauRequis || 1) <= p.niveau && c.classes.includes(b.classe) && !b.cachee && !b.runeforgee, b.nom.fr);
        if (['Helmet', 'Body Armour', 'Gloves', 'Boots'].includes(c.id)) assert.ok(typeDefense(b)?.split('/').every((d) => defenses.includes(d)), `${p.classe} : ${b.nom.fr}`);
      }
      if (c.suivante) assert.ok(c.suivante.niveauRequis > p.niveau, c.suivante.nom.fr);
    }
  }
  const seconde = (classe, arme) => basesPour(data, { classe, arme, niveau: 40 }).find((c) => c.id === 'seconde')?.classes;
  assert.deepEqual(seconde('Ranger', 'Bow'), ['Quiver']);
  assert.equal(seconde('Mercenary', 'Two Hand Mace'), undefined); // deux mains : rien d'autre
});

test('Uniques et Talents : ce qui se porte dès cet acte, ce qui est près de la classe', () => {
  for (const p of tous) {
    const acte = moment(p.niveau);
    for (const { it, niveau } of uniquesPour(data, p)) assert.ok(niveau >= acte.de && niveau <= acte.a, it.name);
    const t = talentsPour(data, p);
    assert.equal(t.proches.length, 8);
    assert.ok(t.proches.every((x, i) => x.points > 0 && (!i || x.points >= t.proches[i - 1].points)));
    assert.equal(t.arme.some((x) => t.proches.includes(x)), false);
  }
  // les Talents éminents qui nomment l'arme ; l'arbre n'en a aucun pour les Bâtons, les Baguettes et les Sceptres
  const nomment = (arme) => talentsPour(data, { classe: 'Mercenary', arme, niveau: 1 }).arme;
  for (const arme of ['Crossbow', 'Warstaff', 'Spear', 'Talisman', 'One Hand Mace']) assert.ok(nomment(arme).length > 1, arme);
  assert.ok(nomment('Crossbow').every((x) => /arbalète|carreau/i.test(x.it.stats.join(' '))));
  const c = graph.classById.Witch;
  for (const a of c.ascendancies) assert.ok(talentsPour(data, { classe: 'Witch', arme: 'Wand', ascendance: a.id, niveau: 50 }).ascendance.length > 3, a.name);
});

test('l\'endroit où un objet commence à tomber : un acte, puis les Cartes', () => {
  const m = data.monde;
  assert.equal(aPartirDe(m, 1).texte, 'dès le début de la campagne');
  for (const a of ACTES.filter((x) => x.a !== Infinity)) {
    const e = premierEndroit(m, Math.max(2, a.de));
    assert.equal(e.zone.acte, e.acte);
    assert.ok(e.zone.niveau >= a.de && e.acte >= Number(a.id.slice(-1)), a.nom);
  }
  assert.equal(aPartirDe(m, 33).texte, "à partir des zones de niveau 33 (Acte III)");
  assert.equal(premierEndroit(m, 65).palier, 1);
  assert.equal(aPartirDe(m, 79).texte, 'à partir des Cartes de Palier 15 (zones de niveau 79)');
  assert.deepEqual(premierEndroit(m, 82), { niveau: 82 }); // au-delà du Palier 16
  // une base le dit, un objet qui ne tombe pas au hasard non
  const heaume = o.basesListe.find((b) => b.classe === 'Helmet' && b.niveau === 45 && !b.cachee && !b.runeforgee) || o.basesListe.find((b) => b.classe === 'Helmet' && b.niveau > 40 && !b.cachee && !b.runeforgee);
  const r = obtention(data, 'bases', heaume.id);
  assert.match(r.tombe.texte, new RegExp(`^Elle tombe à partir .* niveau ${heaume.niveau}\\b`));
  assert.ok(obtentionTexte(data, 'bases', heaume.id).includes(r.tombe.texte));
  const forge = o.basesListe.find((b) => b.runeforgee);
  assert.equal(obtention(data, 'bases', forge.id).tombe, null);
});

const EXPORT = dossierExport({ obligatoire: false });
test('les chutes des gemmes brutes et les Paliers des Cartes sont ceux du jeu', { skip: !EXPORT && 'export du jeu absent (npm run jeu)' }, () => {
  const niveaux = new Map(table('BaseItemTypes').map((b) => [b.Name, b.DropLevel]));
  for (const [sorte, nom] of [['aptitude', 'Skill'], ['esprit', 'Spirit'], ['soutien', 'Support']]) {
    CHUTES_BRUTES[sorte].forEach((n, i) => n != null && assert.equal(niveaux.get(`Uncut ${nom} Gem (Level ${i + 1})`), n, `${sorte} ${i + 1}`));
  }
  for (const t of table('MapTiers')) assert.equal(t.Level, 64 + t.Tier);
});
