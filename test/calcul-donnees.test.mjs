// Données du moteur de calcul (data/calc/, générées par `npm run donnees -- calcul` avec Path of Building) : à jour avec
// les textes du jeu, et assez complètes. Ces tests n'ont pas besoin de PoB.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { bilanCouverture, collecterLignes, empreinteLignes } from '../scripts/calc/lignes.mjs';
import { LIGNES_MAISON } from '../scripts/calc/lignes-maison.mjs';
import { decouperLigne, modsLigne } from '../src/core/calc/lignes.mjs';

const lire = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `${f}.json`), 'utf8'));
const { provenance, lignes } = lire('calc/lignes');
const base = lire('calc/base');
const collecte = collecterLignes({ tree: lire('tree'), mods: lire('mods'), statTexts: lire('stat-texts'), uniques: lire('uniques'), socketables: lire('socketables'), bases: lire('bases') });

test('la table vient des textes actuels du jeu et de la même version de Path of Building', () => {
  assert.equal(empreinteLignes(collecte), provenance.empreinte, 'les textes ont changé : lancer « npm run donnees -- calcul »');
  assert.equal(provenance.commit, lire('meta').pob.commit, 'Path of Building a changé : lancer « npm run donnees -- calcul »');
});

test('chaque passif donné par une ligne existe ; un Talent éminent tiré au hasard est dit non compté', () => {
  const noms = new Set(Object.values(lire('tree').nodes).map((n) => n.nameEn?.toLowerCase()));
  for (const [g, l] of Object.entries(lignes)) for (const m of Array.isArray(l) ? l : []) {
    if (m.n === 'GrantedPassive' && typeof m.v === 'string') assert.ok(noms.has(m.v), g);
  }
  assert.equal(modsLigne(lignes, 'Allocates a random Notable Passive Skill'), null);
});

test('au moins 85 % des lignes de passifs et 90 % des lignes d’affixes sont comprises', () => {
  const etats = {};
  for (const c of collecte) for (const l of c.groupes[0] || []) etats[l] ??= modsLigne(lignes, l) ? (LIGNES_MAISON[decouperLigne(l).gabarit] ? 'maison' : 'pob') : 'non';
  const b = bilanCouverture({ collecte, etats });
  assert.ok(b.passif.pct >= 85, `passifs : ${b.passif.pct} %`);
  assert.ok(b['affixe possible'].pct >= 90, `affixes : ${b['affixe possible'].pct} %`);
  assert.ok(b.unique.pct >= 80, `uniques : ${b.unique.pct} %`);
  assert.ok(b.augmentation.pct >= 80, `Augmentations : ${b.augmentation.pct} %`);
});

test('chaque modificateur de la table est bien formé', () => {
  // « Flag » (objets interdits) et « CHANCE » (Résistances inversées) : deux cas particuliers de PoB
  const TYPES = new Set(['BASE', 'INC', 'MORE', 'FLAG', 'OVERRIDE', 'LIST', 'MAX', 'Flag', 'CHANCE']);
  const verifier = (m, g) => {
    assert.equal(typeof m.n, 'string', g);
    assert.ok(TYPES.has(m.t), `${g} : type ${m.t}`);
    assert.notEqual(m.v, undefined, g);
    for (const t of m.g || []) assert.equal(typeof t.type, 'string', g);
    if (m.v?.mod) verifier(m.v.mod, g);
  };
  for (const [g, e] of Object.entries(lignes)) for (const l of Array.isArray(e) ? [e] : Object.values(e.c)) for (const m of l) verifier(m, g);
});

test('catalogue des aptitudes : même version de Path of Building, et presque toutes les gemmes de l’outil y sont', () => {
  const { provenance: p, gemmes, effets, types } = lire('calc/aptitudes');
  assert.equal(p.commit, lire('meta').pob.commit, 'Path of Building a changé : lancer « npm run donnees -- calcul »');
  // Path of Building n'a pas encore quelques gemmes du jeu : creerAptitudes() les annonce (env.gemmesInconnues)
  const obtenables = lire('gems').filter((g) => g.obtention !== 'indisponible');
  const inconnues = obtenables.filter((g) => !effets[gemmes[g.id]?.principal]);
  assert.ok(inconnues.length < obtenables.length * 0.03, inconnues.map((g) => g.name).join(', '));
  assert.ok(inconnues.filter((g) => g.obtention === 'taillable').length <= 4);
  for (const [id, g] of Object.entries(gemmes)) for (const e of g.effets) assert.ok(effets[e], `${id} : ${e}`);
  for (const [id, e] of Object.entries(effets)) {
    assert.ok(Array.isArray(e.jeux), id);
    for (const t of e.types || []) assert.ok(Object.values(types).includes(t), `${id} : type ${t}`);
  }
});

test('valeurs de départ du personnage', () => {
  const total = (n) => base.joueur.filter((m) => m.n === n && m.t === 'BASE' && !m.g).reduce((s, m) => s + m.v, 0);
  assert.equal(total('Evasion'), 7);
  for (const e of ['Fire', 'Cold', 'Lightning', 'Chaos']) assert.equal(total(`${e}ResistMax`), 75);
  assert.equal(base.misc.ManaRegenBase, 0.04);
  assert.equal(base.misc.EnergyShieldRechargeBase, 0.125);
  assert.equal(base.personnage.life_per_level, 12);
  assert.equal(base.personnage.mana_per_level, 4);
  for (const t of ['precision', 'evasion', 'armure', 'degats', 'vie']) assert.equal(base.monstres[t].length, 100, t);
});
