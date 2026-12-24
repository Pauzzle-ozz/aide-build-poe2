// Survie (src/core/calc/survie.mjs) : cas simples, vérifiés à la main. La comparaison à Path of Building, build par build, est
// dans calcul-reference.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { creerAptitudes } from '../src/core/calc/aptitudes.mjs';
import { rassembler } from '../src/core/calc/personnage.mjs';
import { calculer } from '../src/core/calc/stats.mjs';
import { survie } from '../src/core/calc/survie.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';

const data = loadData();
const { calcul, catalogue } = chargerReference(data);
const TYPES = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'];

/** Guerrier de niveau 60 tout nu, avec ces modificateurs : [[nom, type, valeur], …]. */
function essai(mods = [], skills = []) {
  const b = { id: 'essai', class: 'Warrior', ascendancy: null, level: 60, tree: { nodes: [], attributes: {}, variants: {} }, items: {}, skills };
  const env = rassembler(b, data, calcul, { ensemble: 1 });
  // rien d'autre que la Vie : pas de Mana ni d'Évasion qui changent les coups reçus, et une zone sans pénalité
  for (const m of [['Evasion', 'MORE', -100], ...TYPES.slice(1).map((t) => `${t}Resist`).filter((n) => !mods.some((m) => m[0] === n)).map((n) => [n, 'OVERRIDE', 0]), ...mods]) env.joueur.mods.nouveau(m[0], m[1], m[2], 'Essai');
  if (skills.length) creerAptitudes(env, b, { data, catalogue });
  calculer(env);
  return { s: env.joueur.stats, v: survie(env) };
}
const environ = (a, b, quoi) => assert.ok(Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.005), `${quoi || ''} ${a} au lieu de ${b}`);

test('sans rien pour se protéger, la plus grosse Touche encaissée est la Vie', () => {
  const { s, v } = essai();
  for (const t of TYPES) environ(v[`${t}MaximumHitTaken`], s.LifeUnreserved, t);
  environ(v.TotalEHP, s.LifeUnreserved / 1.015, 'l’Ennemi a 5 % de chances d’infliger 30 % de dégâts en plus');
});

test('une Résistance de 75 % quadruple la Touche encaissée ; 100 % rend Immunisé', () => {
  const { s, v } = essai([['FireResist', 'OVERRIDE', 75], ['ColdResistMax', 'OVERRIDE', 100], ['ColdResist', 'OVERRIDE', 100]]);
  environ(v.FireMaximumHitTaken, s.LifeUnreserved * 4);
  environ(v.LightningMaximumHitTaken, s.LifeUnreserved);
  assert.equal(v.ColdMaximumHitTaken, Infinity);
});

test('l’Armure protège des dégâts physiques, et d’autant moins que le coup est gros', () => {
  const nu = essai().v.PhysicalMaximumHitTaken;
  const petit = essai([['Armour', 'BASE', 2000]]).v.PhysicalMaximumHitTaken;
  const grand = essai([['Armour', 'BASE', 20000]]).v.PhysicalMaximumHitTaken;
  assert.ok(petit > nu * 1.05 && grand > petit);
  assert.ok(grand / nu < 1 + (petit / nu - 1) * 10, 'dix fois plus d’Armure ne protège pas dix fois mieux');
});

test('le Bouclier d’énergie s’ajoute à la Vie, et les dégâts de Chaos le vident deux fois plus vite', () => {
  const { s, v } = essai([['EnergyShield', 'BASE', 400]]);
  assert.ok(s.EnergyShield > 0);
  environ(v.FireMaximumHitTaken, s.LifeUnreserved + s.EnergyShield);
  environ(v.ChaosMaximumHitTaken, s.LifeUnreserved + s.EnergyShield / 2);
});

test('le Blocage augmente les dégâts qu’il faut pour tuer, pas la plus grosse Touche', () => {
  const [a, b] = [essai().v, essai([['BlockChance', 'BASE', 50]]).v];
  environ(b.FireMaximumHitTaken, a.FireMaximumHitTaken);
  assert.ok(b.TotalEHP >= a.TotalEHP);
});

test('un Compagnon qui prend une part des dégâts protège le personnage', () => {
  const loyaute = [['TakenFromCompanionBeforeYou', 'BASE', 10]];
  const seul = essai(loyaute);
  environ(seul.v.FireMaximumHitTaken, seul.s.LifeUnreserved, 'sans Compagnon, rien');
  const rhoa = [{ enabled: true, gems: [{ gemId: 'Metadata/Items/Gems/SkillGemRhoaMount', level: 15, quality: 0, enabled: true }] }];
  const accompagne = essai(loyaute, rhoa);
  // 10 % des dégâts vont au Compagnon, qui a plus de Vie qu'il n'en faut pour les encaisser
  environ(accompagne.v.FireMaximumHitTaken, accompagne.s.LifeUnreserved / 0.9, 'avec un Compagnon');
});
