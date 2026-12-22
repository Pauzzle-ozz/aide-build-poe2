// Stats du personnage (src/core/calc/stats.mjs) sur des cas écrits à la main, avec les valeurs attendues calculées à part.
// La comparaison à Path of Building, sur des builds entiers, est dans calcul-reference.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { traduireLignes } from '../src/core/calc/lignes.mjs';
import { rassembler } from '../src/core/calc/personnage.mjs';
import { calculer, chanceDeviation, chanceToucherMonstre, reductionArmure } from '../src/core/calc/stats.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';

const data = loadData();
const { calcul } = chargerReference(data);

/** Guerrier sans passif ni objet, auquel on ajoute des lignes du jeu (en anglais) ou des objets. */
function perso(lignes = [], { level = 1, items = {}, reservations, ...options } = {}) {
  const b = { class: 'Warrior', ascendancy: null, level, tree: { nodes: [], weaponSet1: [], weaponSet2: [], attributes: {} }, items, skills: [] };
  const env = rassembler(b, data, calcul, { niveauZone: 1, ...options });
  const r = traduireLignes(calcul.lignes, lignes, 'Essai');
  assert.deepEqual(r.inconnues, [], 'lignes connues du moteur');
  env.joueur.mods.ajouterListe(r.mods);
  env.reservations = reservations;
  return calculer(env);
}
const proche = (a, b) => assert.ok(Math.abs(a - b) < 0.05, `${a} au lieu de ${b}`);

test('personnage nu : Vie, Mana et Précision viennent du niveau et des Attributs', () => {
  const s = perso();
  assert.deepEqual([s.Str, s.Dex, s.Int], [15, 7, 7]);
  assert.equal(s.Life, 16 + 12 * 1 + 2 * 15);
  assert.equal(s.Mana, 30 + 4 * 1 + 2 * 7);
  assert.equal(s.Accuracy, 6 * 7, '6 par point de Dextérité');
  const h = perso([], { level: 90 });
  assert.equal(h.Life, 16 + 12 * 90 + 2 * 15);
  assert.equal(h.Mana, 30 + 4 * 90 + 2 * 7);
  proche(h.ManaRegen, 0.04 * h.Mana);
});

test('ajouts, Augmentations et effets « davantage » s’appliquent dans cet ordre', () => {
  const s = perso(['+100 to maximum Life', '20% increased maximum Life', '30% increased maximum Life']);
  assert.equal(s.Life, (58 + 100) * 1.5);
  assert.equal(perso(['+10 to Strength']).Life, 58 + 20, 'la Force donne 2 de Vie par point');
});

test('Résistances : pénalité de zone, plafond, dépassement', () => {
  assert.equal(perso([], { niveauZone: 65 }).FireResist, -60);
  assert.equal(perso([], { niveauZone: 65 }).ChaosResist, 0, 'la pénalité ne touche pas la Résistance au Chaos');
  const s = perso(['+90% to all Elemental Resistances', '+2% to Maximum Fire Resistance'], { niveauZone: 16 });
  assert.deepEqual([s.FireResist, s.FireResistOverCap], [77, 3]);
  assert.deepEqual([s.ColdResist, s.ColdResistTotal, s.ColdResistOverCap], [75, 80, 5]);
  assert.equal(perso(['+30% to Maximum Fire Resistance', '+200% to Fire Resistance']).FireResist, 90, 'jamais plus de 90 %');
});

test('Inoculation du Chaos : 1 de Vie, et l’Étourdissement garde la Vie d’avant', () => {
  const s = perso(data.graph.node(56349).statsEn);
  assert.equal(s.ChaosInoculation, true);
  assert.equal(s.Life, 1);
  assert.equal(s.StunThreshold, 58);
  const reserve = perso(data.graph.node(56349).statsEn, { reservations: [{ reserve: 'Life', pourcent: 50 }] });
  assert.equal(reserve.Life, 1);
});

test('défenses : effets globaux, conversion de l’Évasion en Armure, Réserves de défenses', () => {
  const s = perso(['+1000 to Armour', '+500 to Evasion Rating', '50% increased Armour']);
  assert.equal(s.Armour, 1500);
  assert.equal(s.Evasion, 507);
  const fer = perso(['+1000 to Armour', '+493 to Evasion Rating', 'Converts all Evasion Rating to Armour']);
  assert.equal(fer.Evasion, 0);
  assert.equal(fer.Armour, 1500);
});

test('formules du jeu : toucher, Déviation, Armure', () => {
  assert.equal(chanceToucherMonstre(0, 500), 100);
  assert.equal(chanceToucherMonstre(2000, 500), 53, '1 − 0,95 × 2000 / (2000 + 4 × 500)');
  assert.equal(chanceToucherMonstre(1e9, 500), 5, 'jamais moins de 5 %');
  assert.equal(chanceDeviation(0, 500), 0);
  assert.equal(chanceDeviation(1e9, 500), 95, 'plafond');
  assert.equal(reductionArmure(1000, 100), 50, 'Armure 10 fois plus forte que le coup : la moitié');
  assert.equal(reductionArmure(1000, 1000), 9, 'bien moins efficace contre un gros coup');
  assert.equal(reductionArmure(0, 0), 0);
});

test('Bouclier d’énergie : Recharge par seconde et délai', () => {
  const s = perso(['+800 to maximum Energy Shield']);
  assert.equal(s.EnergyShield, 800);
  proche(s.EnergyShieldRecharge, 800 * calcul.base.misc.EnergyShieldRechargeBase);
  assert.equal(s.EnergyShieldRechargeDelay, 4);
  assert.equal(perso(['+800 to maximum Energy Shield', '100% increased Energy Shield Recharge Rate']).EnergyShieldRecharge, 2 * s.EnergyShieldRecharge);
  assert.equal(perso(['100% faster start of Energy Shield Recharge']).EnergyShieldRechargeDelay, 2);
});

test('régénération de Vie : valeur fixe, part de la Vie maximale, Augmentation', () => {
  const s = perso(['+42 to maximum Life', '10 Life Regeneration per second', 'Regenerate 2% of maximum Life per second', '50% increased Life Regeneration rate']);
  assert.equal(s.Life, 100);
  proche(s.LifeRegen, (10 + 2) * 1.5);
});

test('Réservation : ce qui reste, et la Vie basse', () => {
  const s = perso(['+100 to Spirit'], { reservations: [{ reserve: 'Spirit', fixe: 30 }, { reserve: 'Spirit', pourcent: 10 }, { reserve: 'Life', pourcent: 70 }] });
  assert.deepEqual([s.Spirit, s.SpiritReserved, s.SpiritUnreserved], [100, 40, 60]);
  assert.equal(s.LifeUnreserved, 58 - Math.ceil(58 * 0.7));
});

test('Blocage : bouclier, Augmentation, plafond', () => {
  const bases = [...data.objets.bases.values()].filter((x) => x.blocage);
  const base = bases.find((x) => x.defenses);
  const sansArmure = bases.find((x) => !x.defenses);
  assert.equal(perso([], { items: { 'Weapon 2': { v: 1, rarity: 'NORMAL', baseEn: sansArmure.nom.en, name: 'Essai', explicits: [] } } }).BlockChance, sansArmure.blocage, 'un bouclier sans Armure bloque aussi');
  const items = { 'Weapon 2': { v: 1, rarity: 'NORMAL', baseEn: base.nom.en, name: base.nom.fr, explicits: [] } };
  assert.equal(perso([], { items }).BlockChance, base.blocage);
  assert.equal(perso(['20% increased Block chance'], { items }).BlockChance, Math.round(base.blocage * 1.2));
  const max = perso(['+90% to Block chance'], { items });
  assert.equal(max.BlockChance, max.BlockChanceMax);
});

test('la Précision écrite sur une arme ne vaut que pour elle, celle d’un anneau vaut partout', () => {
  const arme = [...data.objets.bases.values()].find((x) => x.classe === 'One Hand Mace');
  const objet = (nom) => ({ v: 1, rarity: 'RARE', baseEn: nom, name: 'Essai', explicits: ['+100 to Accuracy Rating'] });
  assert.equal(perso([], { items: { 'Weapon 1': objet(arme.nom.en) } }).Accuracy, 42);
  assert.equal(perso([], { items: { 'Ring 1': objet('Iron Ring') } }).Accuracy, 142);
});

test('Bague plus efficace : ses effets comptent davantage, ceux des autres objets non', () => {
  const objet = (nom) => ({ v: 1, rarity: 'RARE', baseEn: nom, name: 'Essai', explicits: ['+50 to maximum Life'] });
  const items = { 'Ring 1': objet('Iron Ring'), 'Ring 2': objet('Iron Ring'), Amulet: { v: 1, rarity: 'UNIQUE', baseEn: 'Crimson Amulet', name: 'Essai', implicits: [], explicits: ['20% increased bonuses gained from left Equipped Ring'] } };
  assert.equal(perso([], { items }).Life, 58 + 50 * 1.2 + 50);
});

test('compteurs d’équipement : Idoles, autres Augmentations, défenses du casque', () => {
  const o = data.objets;
  const idole = [...o.augmentations.values()].find((x) => x.type === 'Idol');
  const rune = [...o.augmentations.values()].find((x) => x.type === 'Rune');
  const casque = [...o.bases.values()].find((x) => x.classe === 'Helmet' && x.defenses?.armure && !x.defenses.evasion);
  const b = { class: 'Warrior', level: 1, tree: { nodes: [], weaponSet1: [], weaponSet2: [], attributes: {} }, skills: [], items: { Helmet: { v: 2, baseId: casque.id, rarity: 'RARE', runes: [idole.id, rune.id, rune.id], mods: [], implicites: [] } } };
  const env = rassembler(b, data, calcul, { niveauZone: 1 });
  assert.equal(env.joueur.mods.multiplicateurs.IdolsInEquipment, 1);
  assert.equal(env.joueur.mods.multiplicateurs.NonIdolAugmentsInEquipment, 2);
  assert.equal(env.joueur.mods.conditions.HelmetArmourHigherThanEvasion, true);
  const s = calculer(env);
  assert.ok(s['ArmourOnHelmet'] >= casque.defenses.armure);
  assert.equal(s.ArmourOnAllArmourItems, s.ArmourOnHelmet);
});

test('un ennemi Aveuglé touche moins souvent', () => {
  const lignes = ['+2000 to Evasion Rating'];
  const normal = perso(lignes, { level: 50, niveauEnnemi: 50 });
  const aveugle = perso([...lignes, 'Enemies in your Presence are Blinded'], { level: 50, niveauEnnemi: 50 });
  assert.equal(aveugle.EnemyAccuracy, Math.round(normal.EnemyAccuracy * 0.8));
  assert.ok(aveugle.EvadeChance > normal.EvadeChance);
});
