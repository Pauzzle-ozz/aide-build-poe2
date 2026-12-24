// Règles rares du moteur : modificateurs Liés des Runes et des Idoles, Talisman nécromantique, Prérequis convertis, bonus « par
// Gemme de soutien Reliée », Malédiction portée par un objet. Les builds « regles-… » du banc les comparent à Path of Building.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadData } from '../src/server/data.mjs';
import { createBuild, normalizeBuild } from '../src/core/build-model.mjs';
import { attributsDemandes, creerObjet, decrireObjet, profiteDesLies } from '../src/core/items-model.mjs';
import { lireTexteObjet } from '../src/core/items-copie.mjs';
import { rassembler } from '../src/core/calc/personnage.mjs';
import { calculerFiche } from '../src/core/calc/fiche.mjs';
import { candidats, ficheDegats } from '../src/core/calc/fiche-degats.mjs';
import { coupsEnnemi } from '../src/core/calc/stats.mjs';

const data = loadData();
const o = data.objets;
const lire = (f) => JSON.parse(fs.readFileSync(new URL(`../data/calc/${f}.json`, import.meta.url), 'utf8'));
const calcul = { lignes: lire('lignes').lignes, base: lire('base'), aptitudes: lire('aptitudes') };

const passif = (en) => Object.values(data.graph.tree.nodes).find((n) => n.nameEn === en).id;
const aug = (en) => o.augmentationsListe.find((a) => a.nom.en === en).id;
const base = (classe, f = () => true) => o.basesListe.find((b) => b.classe === classe && !b.cachee && (b.niveauRequis || 1) <= 60 && f(b));
const objet = (classe, { runes = [], mods = [], f } = {}) => creerObjet(o, { baseId: base(classe, f).id, rarity: 'RARE', nom: 'Essai', niveauObjet: 80, mods, runes, chasses: runes.length });
const build = (classe, { ascendancy = null, passifs = [], items = {}, skills = [] } = {}) => {
  const b = createBuild({ name: 'Essai', class: classe, ascendancy, level: 80 });
  b.tree.nodes.push(...passifs.map(passif));
  Object.assign(b.items, items);
  b.skills = skills;
  return b;
};
const stats = (b) => calculerFiche(b, data, calcul).joueur.stats;

test('Chamane : les modificateurs Liés des Runes comptent avec « Sagesse des Majis », et seulement avec elle', () => {
  const gants = objet('Gloves', { runes: [aug('Body Rune')] });
  const sans = build('Druid', { ascendancy: 'Shaman', items: { Gloves: gants } });
  const avec = build('Druid', { ascendancy: 'Shaman', passifs: ['Wisdom of the Maji'], items: { Gloves: gants } });
  assert.equal(profiteDesLies(sans, data.graph), false);
  assert.equal(profiteDesLies(avec, data.graph), true);
  assert.equal(stats(avec).Life - stats(sans).Life, 20);
  assert.equal(stats(avec).Mana - stats(sans).Mana, 20);
  assert.deepEqual(decrireObjet(o, gants, 'fr').liees, []);
  assert.deepEqual(decrireObjet(o, gants, 'fr', { lies: true }).liees, ['+20 de Vie maximale', '+20 de Mana maximal']);
});

test('une Rune dont le modificateur Lié est rangé dans une autre catégorie que son effet', () => {
  const casque = objet('Helmet', { runes: [aug('Lesser Resolve Rune')] });
  assert.deepEqual(decrireObjet(o, casque, 'en', { lies: true }).liees, ['+20 to maximum Life', '+20 to maximum Mana']);
});

test('Idole du Renard : les autres Idoles de l’objet gagnent leurs modificateurs Liés, pas elle ni les Runes', () => {
  const plastron = objet('Body Armour', { runes: [aug('Fox Idol'), aug('Rabbit Idol'), aug('Body Rune')] });
  assert.deepEqual(decrireObjet(o, plastron, 'en').liees, ['10% increased Quantity of Gold Dropped by Slain Enemies']);
  // sans l'Idole du Renard, rien
  assert.deepEqual(decrireObjet(o, objet('Body Armour', { runes: [aug('Rabbit Idol')] }), 'en').liees, []);
});

test('Talisman nécromantique : l’Amulette agit sur les Créatures, plus sur le personnage', () => {
  const vie = o.modsListe.find((m) => m.stats?.length === 1 && m.stats[0][0] === 'base_maximum_life' && m.genre === 'prefixe' && m.niveau <= 60);
  const amulette = objet('Amulet', { mods: [{ id: vie.id, valeurs: [60] }], f: (b) => !b.aptitudes?.length });
  const skills = [{ id: 'g', label: '', enabled: true, gems: [{ gemId: 'Metadata/Items/Gems/SkillGemSkeletalWarrior', level: 10, quality: 0, enabled: true }] }];
  const faire = (passifs, items) => build('Witch', { passifs, items, skills });
  const [nu, porte, donne] = [faire([], {}), faire([], { Amulet: amulette }), faire(['Necromantic Talisman'], { Amulet: amulette })];
  assert.ok(stats(porte).Life > stats(nu).Life);
  assert.equal(stats(donne).Life, stats(nu).Life);
  assert.ok(rassembler(donne, data, calcul).joueur.modsCreatures.some((m) => m.n === 'Life' && m.v === 60));
  const vieCreature = (b) => {
    return ficheDegats(b, data, calcul, candidats(b, data, calcul)[0].cle).r.creature.vie;
  };
  assert.ok(vieCreature(donne) > vieCreature(nu));
  assert.equal(vieCreature(porte), vieCreature(nu));
});

test('Prérequis convertis, augmentés ou supprimés', () => {
  // valeurs de Path of Building : Bottes 34 de Force et 34 de Dextérité, 40 % convertis en Force
  assert.deepEqual(attributsDemandes({ for: 34, dex: 34 }, { converti: { for: 40 } }), { for: 47, dex: 20, int: 0 });
  assert.deepEqual(attributsDemandes({ for: 50 }, { plat: { int: 100 }, inc: { for: -15 } }), { for: 42, dex: 0, int: 100 });
  assert.deepEqual(attributsDemandes({ for: 50 }, { sans: true }), { for: 0, dex: 0, int: 0 });
  // la conversion ne dépasse jamais le total
  assert.deepEqual(attributsDemandes({ for: 40, dex: 40 }, { converti: { for: 160 } }), { for: 80, dex: 0, int: 0 });
  // la carte et le moteur disent la même chose
  const bottes = objet('Boots', { runes: [aug('Soul Core of Atmohua')], f: (b) => b.attributs?.for && b.attributs?.dex });
  const lu = rassembler(build('Warrior', { items: { Boots: bottes } }), data, calcul).joueur.objets.Boots.prerequis;
  const { attributsRequis } = decrireObjet(o, bottes, 'fr');
  assert.deepEqual([lu.Str, lu.Dex], [attributsRequis.for, attributsRequis.dex]);
  assert.ok(lu.Str > lu.Dex);
});

test('« Efficience intégrée » compte toutes les Gemmes de soutien Reliées, même celles qui n’agissent pas sur l’aptitude', () => {
  const soutien = (couleur) => data.gems.find((g) => { const e = calcul.aptitudes.effets[calcul.aptitudes.gemmes[g.id]?.principal]; return e?.soutien && !e.cache && e.couleur === couleur && e.exclut !== undefined; }) || data.gems.find((g) => calcul.aptitudes.effets[calcul.aptitudes.gemmes[g.id]?.principal]?.couleur === couleur && calcul.aptitudes.effets[calcul.aptitudes.gemmes[g.id].principal].soutien);
  const gem = (gemId, level = 1) => ({ gemId, level, quality: 0, enabled: true });
  // une gemme de soutien de Créatures ne peut pas agir sur Boule de feu : seul le bonus de l'ascendance change le critique
  const minion = 'Metadata/Items/Gems/SkillGemMinionInstabilitySupport';
  const couleur = calcul.aptitudes.effets[calcul.aptitudes.gemmes[minion].principal].couleur;
  assert.ok([1, 2, 3].includes(couleur) && soutien(couleur));
  const faire = (gems) => build('Mercenary', { ascendancy: 'Gemling Legionnaire', passifs: ['Integrated Efficiency'], skills: [{ id: 'g', label: '', enabled: true, gems: [gem('Metadata/Items/Gems/SkillGemFireball', 10), ...gems] }] });
  const valeur = (b) => candidats(b, data, calcul).map((c) => ficheDegats(b, data, calcul, c.cle)).map((f) => [f.r.stats.CritChance, f.r.stats.Speed, f.r.stats.AverageHit][[3, 2, 1].indexOf(couleur)])[0];
  assert.ok(valeur(faire([gem(minion)])) > valeur(faire([])));
});

test('un objet peut maudire le personnage, et l’ennemi rajouter des dégâts de Chaos', () => {
  const nu = build('Witch');
  const maudit = build('Witch', { items: { Belt: creerObjet(o, { uniqueId: 'Cowards_Legacy' }) } });
  assert.equal(stats(maudit).ChaosResist, stats(nu).ChaosResist - 30);
  const env = calculerFiche(nu, data, calcul);
  const avant = coupsEnnemi(env).subis;
  env.ennemi.mods.nouveau('DamageGainAsChaos', 'BASE', 10, 'Essai');
  const apres = coupsEnnemi(env).subis;
  assert.ok(Math.abs(apres.Chaos - avant.Chaos - avant.Physical * 0.1) < 1e-6);
  assert.equal(apres.Fire, avant.Fire);
});

test('les lignes « Bonded: … » d’un objet de Path of Building ne passent pas pour un effet de ses Runes', () => {
  const b = base('Gloves');
  const texte = ['Rarity: RARE', 'Test Grip', b.nom.en, 'Item Level: 80', 'Sockets: S', 'Rune: Body Rune', 'Implicits: 2', '{enchant}{rune}+40 to maximum Life', '{enchant}{rune}Bonded: +20 to maximum Life', '+30 to maximum Mana'].join('\n');
  const { objet: lu, inconnues } = lireTexteObjet(o, texte);
  assert.deepEqual(inconnues, []);
  assert.deepEqual(lu.runes, [aug('Body Rune')]);
  assert.deepEqual(decrireObjet(o, lu, 'en').liees, []);
});

test('« Poing de guerre » : 30% de dégâts de plus sur la part des coups au sol qu’il renforce (Path of Building l’oublie)', () => {
  const arme = objet('One Hand Mace');
  const gem = (id, level) => ({ gemId: `Metadata/Items/Gems/${id}`, level, quality: 0, enabled: true });
  const faire = (soutiens) => {
    const b = build('Warrior', { items: { 'Weapon 1': arme }, skills: [{ id: 'g', label: '', enabled: true, gems: [gem('SkillGemEarthquake', 10), ...soutiens.map((s) => gem(s, 1))] }] });
    return ficheDegats(b, data, calcul, candidats(b, data, calcul)[0].cle).r;
  };
  const [nu, avec] = [faire([]), faire(['SkillGemFistOfWarSupport'])];
  const part = Math.min(1 / nu.stats.Speed / 6, 1);
  const rapport = avec.mains[0].stats.PhysicalHitAverage / nu.mains[0].stats.PhysicalHitAverage;
  // la marge : l'Armure de l'ennemi réduit un peu moins un coup plus gros
  assert.ok(part > 0.05 && Math.abs(rapport - (1 + 0.3 * part)) < 0.02, `${rapport} / ${1 + 0.3 * part}`);
});

test('« Équilibre de la Mórrígan » : les Compagnons reçoivent 60% des dégâts de l’arme, pour leurs Attaques seulement', () => {
  const lance = objet('Spear');
  const skills = [{ id: 'g', label: '', enabled: true, gems: [{ gemId: 'Metadata/Items/Gems/SkillGemAzmerianWolf', level: 10, quality: 0, enabled: true }] }];
  const faire = (passifs, items) => build('Huntress', { ascendancy: 'Spirit Walker', passifs, items, skills });
  const coup = (b) => {
    const cle = candidats(b, data, calcul).find((c) => /WolfPackleaderLungeBite/.test(c.cle)).cle;
    return ficheDegats(b, data, calcul, cle).r.stats.AverageHit;
  };
  const passifs = ["The Mórrigan's Balance"];
  assert.ok(coup(faire(passifs, { 'Weapon 1': lance })) > coup(faire([], { 'Weapon 1': lance })));
  // sans arme, il n'y a rien à donner
  assert.equal(coup(faire(passifs, {})), coup(faire([], {})));
});

test('un build importé avant la 1.0.1 perd à l’ouverture les lignes techniques de Path of Building, et rien d’autre', () => {
  const gants = { ...objet('Gloves', { runes: [aug('Body Rune')] }) };
  const technique = ['Base Type Id: Metadata/Items/Armours/Gloves/FourGlovesStr5Endgame', 'Bonded: +20 to maximum Life'];
  const ligne = 'Has a strange smell';
  const b = build('Witch', { items: { Gloves: { ...gants, inconnues: [...technique, ligne], explicitsFr: [...gants.explicitsFr, ...technique, ligne] }, Boots: { ...objet('Boots'), inconnues: technique } } });
  const lu = normalizeBuild(JSON.parse(JSON.stringify(b)));
  assert.deepEqual(lu.items.Gloves, { ...gants, inconnues: [ligne], explicitsFr: [...gants.explicitsFr, ligne] });
  assert.equal('inconnues' in lu.items.Boots, false);
  assert.deepEqual(normalizeBuild(JSON.parse(JSON.stringify(lu))), lu);
});
