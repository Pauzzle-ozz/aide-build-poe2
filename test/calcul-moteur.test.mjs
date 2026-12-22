// Moteur de calcul (src/core/calc/) : drapeaux, base de modificateurs, lecture des lignes et des objets, sur des cas
// écrits à la main. La comparaison à Path of Building est dans calcul-reference.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { ModFlag, KeywordFlag, contient, et, motsClesVrais } from '../src/core/calc/drapeaux.mjs';
import { BaseMods, arrondir, creerMod, mettreAEchelle } from '../src/core/calc/mods.mjs';
import { decouperLigne, modsLigne, traduireLignes } from '../src/core/calc/lignes.mjs';
import { lireObjetCalcul } from '../src/core/calc/objets.mjs';
import { penaliteResistances, rassembler } from '../src/core/calc/personnage.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';

const data = loadData();
const { calcul, builds } = chargerReference(data);
const T = calcul.lignes;

test('drapeaux de plus de 32 bits et mots-clés', () => {
  const arc = ModFlag.Attack + ModFlag.Bow + ModFlag.Weapon2H;
  assert.equal(et(arc, ModFlag.Weapon2H), ModFlag.Weapon2H);
  assert.ok(contient(arc, ModFlag.Attack + ModFlag.Weapon2H));
  assert.ok(!contient(arc, ModFlag.Spell));
  assert.ok(contient(0, undefined), 'un modificateur sans drapeau vaut partout');
  assert.ok(motsClesVrais(KeywordFlag.Fire, KeywordFlag.Fire + KeywordFlag.Cold), 'un seul mot-clé suffit');
  assert.ok(!motsClesVrais(KeywordFlag.Fire, KeywordFlag.Fire + KeywordFlag.Cold + KeywordFlag.MatchAll), 'sauf avec MatchAll');
});

test('les augmentations s’additionnent, les « davantage » se multiplient', () => {
  const m = new BaseMods();
  m.nouveau('Life', 'BASE', 100, 'Base');
  m.nouveau('Life', 'INC', 20, 'Tree:1');
  m.nouveau('Life', 'INC', 30, 'Item:Belt');
  m.nouveau('Life', 'MORE', 10, 'Tree:2');
  m.nouveau('Life', 'MORE', 20, 'Tree:3');
  assert.equal(m.somme('BASE', null, 'Life'), 100);
  assert.equal(m.somme('INC', null, 'Life'), 50);
  assert.equal(m.somme('INC', { source: 'Item' }, 'Life'), 30, 'filtre par origine');
  assert.equal(m.plus(null, 'Life'), 1.32);
  assert.equal(m.multiplicateurDe(null, 'Life').toFixed(2), '1.98');
  assert.deepEqual(m.detail('INC', null, 'Life').map((d) => [d.mod.source, d.valeur]), [['Tree:1', 20], ['Item:Belt', 30]], 'provenance de chaque part');
});

test('conditions, paliers, plafonds communs et valeurs imposées', () => {
  const m = new BaseMods();
  m.nouveau('Damage', 'INC', 40, 'Tree:1', { type: 'Condition', var: 'LowLife' });
  m.nouveau('Damage', 'INC', 5, 'Tree:2', { type: 'Condition', var: 'LowLife', neg: true });
  assert.equal(m.somme('INC', null, 'Damage'), 5);
  m.conditions.LowLife = true;
  assert.equal(m.somme('INC', null, 'Damage'), 40);
  m.acteur.stats.Str = 57;
  m.nouveau('Armour', 'BASE', 3, 'Tree:3', { type: 'PerStat', stat: 'Str', div: 10 });
  assert.equal(m.somme('BASE', null, 'Armour'), 15, '3 par tranche entière de 10 Force');
  m.multiplicateurs.PowerCharge = 5;
  m.nouveau('Speed', 'INC', 4, 'Tree:4', { type: 'Multiplier', var: 'PowerCharge', limit: 3 });
  assert.equal(m.somme('INC', null, 'Speed'), 12);
  for (const s of ['Tree:5', 'Tree:6']) m.nouveau('ColdResist', 'BASE', 8, s, { type: 'Multiplier', var: 'PowerCharge', globalLimit: 50, globalLimitKey: 'essai' });
  assert.equal(m.somme('BASE', null, 'ColdResist'), 50, 'plafond partagé');
  assert.equal(m.impose(null, 'Life'), undefined);
  m.nouveau('Life', 'OVERRIDE', 1, 'Tree:7');
  assert.equal(m.impose(null, 'Life'), 1);
});

test('mise à l’échelle avec les arrondis du jeu', () => {
  assert.equal(mettreAEchelle(creerMod('Life', 'INC', 5), 1.5).v, 7, 'une valeur entière reste entière, arrondie vers zéro');
  assert.equal(mettreAEchelle(creerMod('LifeRegen', 'BASE', 1.5), 1.5).v, 2.2);
  assert.equal(mettreAEchelle(creerMod('Life', 'INC', -5), 1.5).v, -7);
  assert.equal(arrondir(2.5), 3);
  assert.equal(arrondir(-2.5), -2);
  assert.equal(arrondir(1.255, 1), 1.3);
});

test('lignes du jeu : gabarit, valeurs, texte sur plusieurs lignes, ligne inconnue', () => {
  assert.deepEqual(decouperLigne('• 12% increased maximum Life'), { gabarit: '#% increased maximum Life', nombres: ['12'] });
  assert.deepEqual(modsLigne(T, '12% increased maximum Life'), [{ n: 'Life', t: 'INC', v: 12 }]);
  assert.deepEqual(modsLigne(T, '8% reduced maximum Life').map((m) => m.v), [-8]);
  assert.equal(modsLigne(T, 'Ceci n’est pas une ligne du jeu'), null);
  const r = traduireLignes(T, ['12% increased maximum Life', 'Ceci n’est pas une ligne du jeu'], 'Tree:9');
  assert.deepEqual(r.mods, [{ n: 'Life', t: 'INC', v: 12, source: 'Tree:9' }]);
  assert.deepEqual(r.inconnues, ['Ceci n’est pas une ligne du jeu'], 'jamais compté en silence');
  // la table ne doit pas être modifiée par une lecture
  modsLigne(T, '12% increased maximum Life')[0].v = 99;
  assert.equal(modsLigne(T, '12% increased maximum Life')[0].v, 12);
});

test('pénalité de Résistances selon la zone', () => {
  assert.deepEqual([1, 15, 16, 33, 45, 54, 60, 65, 82, undefined].map(penaliteResistances), [0, 0, -10, -20, -30, -40, -50, -60, -60, -60]);
});

test('un effet local reste sur l’objet, les autres vont au personnage', () => {
  const b = builds.find((x) => x.items['Body Armour']?.mods?.some((m) => /^LocalIncreasedPhysicalDamageReductionRating/.test(m.id)));
  const lu = lireObjetCalcul(data, T, b.items['Body Armour'], 'Body Armour', b.level);
  assert.ok(lu.defenses.armure > lu.base.defenses.armure, 'l’Armure ajoutée compte dans celle de l’objet');
  assert.ok(!lu.mods.some((m) => m.n === 'Armour' && !m.g), 'et n’est pas comptée une seconde fois sur le personnage');
});

test('seuls les passifs et les armes de l’Ensemble tenu comptent', () => {
  const b = structuredClone(builds[0]);
  const id = b.tree.nodes.find((n) => data.graph.node(n)?.type === 'normal' && data.graph.node(n).statsEn?.length);
  const compte = (ensemble) => [...rassembler(b, data, calcul, { ensemble }).joueur.mods.mods.values()].flat().some((m) => m.source === `Tree:${id}`);
  assert.ok(compte(1) && compte(2));
  b.tree.weaponSet2 = [id];
  assert.ok(!compte(1) && compte(2));
});

test('un unique qui interdit un emplacement en retire l’objet', () => {
  const b = structuredClone(builds.find((x) => x.items['Body Armour'] && x.items.Helmet));
  b.items.Helmet = { v: 1, rarity: 'UNIQUE', baseEn: 'Rusted Greathelm', name: 'Essai', explicits: ["Can't use Body Armour"] };
  const env = rassembler(b, data, calcul);
  assert.deepEqual(env.desactives, { 'Body Armour': 'Helmet' });
  assert.ok(!env.joueur.objets['Body Armour']);
});
