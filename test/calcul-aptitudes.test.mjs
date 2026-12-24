// Aptitudes et dégâts au Toucher (src/core/calc/aptitudes*.mjs, degats.mjs, couts.mjs) : cas simples, vérifiés à la main.
// La comparaison à Path of Building, aptitude par aptitude, est dans calcul-degats.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { INFO_TYPES, RAISONS, armesDemandees, creerAptitudes, niveauConfere, niveauEffet, peutSoutenir, statsEffet } from '../src/core/calc/aptitudes.mjs';
import { AVANT_DEGATS } from '../src/core/calc/aptitudes-propres.mjs';
import { NON_COMPTES, calculerDegats, chanceToucher } from '../src/core/calc/degats.mjs';
import { ModFlag } from '../src/core/calc/drapeaux.mjs';
import { rassembler } from '../src/core/calc/personnage.mjs';
import { calculer } from '../src/core/calc/stats.mjs';
import { finaliserObjet } from '../src/core/items-model.mjs';
import { calculerCommePob, chargerReference } from '../scripts/calc/comparer.mjs';

const data = loadData();
const { calcul, commePob, builds, pob, catalogue } = chargerReference(data);
const G = 'Metadata/Items/Gems/SkillGem';
const T = catalogue.types;
const env0 = { id: 'essai', class: 'Sorceress', ascendancy: null, level: 40, tree: { nodes: [], attributes: {}, variants: {} }, items: {} };

/** Magicienne de niveau 40 sans rien d'autre que ces groupes de gemmes : [[id, niveau, Qualité], …] par groupe. */
function lancer(groupes, { avant, ...plus } = {}) {
  const b = { ...env0, ...plus, skills: groupes.map((g) => ({ enabled: true, gems: g.map(([id, level = 1, quality = 0]) => ({ gemId: G + id, level, quality, enabled: true })) })) };
  for (const { gems } of b.skills) for (const g of gems) assert.ok(data.gemsById.get(g.gemId), g.gemId);
  const env = rassembler(b, data, calcul, { ensemble: 1 });
  creerAptitudes(env, b, { data, catalogue });
  env.principale = env.aptitudes.find((a) => a.groupe === 0);
  avant?.(env);
  calculer(env);
  return { env, r: env.principale && calculerDegats(env, env.principale) };
}
const environ = (a, b, quoi) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${quoi || ''} ${a} au lieu de ${b}`);

test('un sort seul : base, Touche critique, vitesse et coût', () => {
  const { r } = lancer([[['Fireball', 10]]]);
  // Boule de feu de niveau 10 : 66 à 99 dégâts de feu, 7 % de chances de Touche critique (+100 % de dégâts), 1,2 s
  environ(r.stats.AverageHit, 82.5 * 1.07);
  environ(r.stats.Speed, 1 / 1.2);
  environ(r.stats.TotalDPS, (82.5 * 1.07) / 1.2);
  assert.equal(r.stats.ManaCost, 35);
  environ(r.stats.ManaPerSecondCost, 35 / 1.2);
  assert.equal(r.aptitude.id, 'FireballPlayer');
});

test('chaque étape du calcul est gardée, et mène au total', () => {
  const { r } = lancer([[['Fireball', 10]]]);
  const [{ etapes }] = r.mains;
  assert.deepEqual(Object.keys(etapes).sort(), ['alterations', 'base', 'conversion', 'critique', 'multiplicateurs', 'total', 'toucher', 'types', 'vitesse'].sort());
  assert.deepEqual(etapes.base.Fire.total, [66, 99]);
  assert.equal(etapes.critique.chance, 7);
  assert.equal(etapes.types.Fire.ordinaire.moyenne, 82.5);
  assert.equal(etapes.types.Fire.critique.moyenne, 165);
  environ(etapes.total.ordinaire * 0.93 + etapes.total.critique * 0.07, etapes.total.moyenne);
  environ(etapes.total.moyenne * r.cadence.parSeconde * r.cadence.multiplicateur * r.cadence.quantite, r.stats.TotalDPS);
  assert.deepEqual(r.couts.ManaCost.total, 35);
  assert.deepEqual(r.nonComptes, [], 'un sort ordinaire est compté en entier');
  const spectre = lancer([[['SummonSpectre', 10]]]).r;
  assert.ok(spectre.nonComptes.length && spectre.nonComptes.every((k) => NON_COMPTES[k]), 'ce qui n’est pas compté est dit');
});

test('les gemmes de soutien : gain de dégâts, davantage, vitesse, et leur supplément de coût', () => {
  const feu = lancer([[['Fireball', 10], ['AddedFireDamageSupport']]]).r;
  // 25 % des dégâts gagnés sous forme de dégâts de feu : 82,5 à 123,75, que le jeu arrondit à 83 à 124
  environ(feu.stats.AverageHit, 103.5 * 1.07);
  const destruction = lancer([[['Fireball', 10], ['ControlledDestructionSupport']]]).r;
  assert.equal(destruction.stats.CritChance, 0, 'ne peut plus être critique');
  // 30 % de dégâts en plus : 85,8 à 128,7, soit 86 à 129
  environ(destruction.stats.AverageHit, 107.5);
  assert.equal(destruction.mains[0].etapes.types.Fire.ordinaire.detail.davantage[0].mod.source, 'Skill:SupportControlledDestructionPlayer', 'on sait d’où vient chaque part');
  assert.ok(destruction.stats.ManaCost >= 35);
  const vite = lancer([[['Fireball', 10], ['RapidCastingSupport']]]).r;
  environ(vite.stats.Speed, 1.15 / 1.2);
  assert.deepEqual(vite.aptitude.soutiens.map((s) => s.gemme), [`${G}RapidCastingSupport`]);
});

test('Résistance de l’ennemi, Exposition puis pénétration', () => {
  const { r } = lancer([[['Fireball', 10]]], {
    avant({ joueur, ennemi }) {
      ennemi.mods.nouveau('FireResist', 'BASE', 40, 'Essai');
      ennemi.mods.nouveau('FireExposure', 'BASE', 20, 'Essai');
      joueur.mods.nouveau('FirePenetration', 'BASE', 15, 'Essai');
    },
  });
  // 40 % − 20 % d'Exposition = 20 %, puis 15 % pénétrés : il reste 5 %
  environ(r.stats.AverageHit, 82.5 * 1.07 * 0.95);
  const { ennemi } = r.mains[0].etapes.types.Fire.ordinaire;
  assert.deepEqual([ennemi.resistance, ennemi.penetration, ennemi.effective], [20, 15, 5]);
  const trop = lancer([[['Fireball', 10]]], { avant({ joueur, ennemi: e }) { e.mods.nouveau('FireResist', 'BASE', 10, 'Essai'); joueur.mods.nouveau('FirePenetration', 'BASE', 50, 'Essai'); } }).r;
  environ(trop.stats.AverageHit, 82.5 * 1.07, 'la pénétration ne descend pas sous 0 %');
});

test('conversion : les dégâts transformés profitent des bonus de leur nouveau type', () => {
  const { r } = lancer([[['Fireball', 10]]], {
    avant({ joueur }) {
      joueur.mods.nouveau('FireDamageConvertToCold', 'BASE', 50, 'Essai');
      joueur.mods.nouveau('ColdDamage', 'INC', 100, 'Essai');
    },
  });
  const { types } = r.mains[0].etapes;
  // la moitié de 66 à 99, soit 33 à 49,5 ; doublée en dégâts de froid ; arrondie à la fin seulement
  environ(types.Fire.ordinaire.moyenne, (33 + 50) / 2);
  environ(types.Cold.ordinaire.moyenne, (66 + 99) / 2);
});

test('Précision : chance de toucher, jamais sous 5 % ni au-dessus de 100 %', () => {
  assert.equal(chanceToucher(0, 100), 100);
  assert.equal(chanceToucher(1000, 100), 31, '125 / (100 + 300)');
  assert.equal(chanceToucher(1e6, 1), 5);
});

test('niveau d’une aptitude : borné, et selon le personnage quand elle est conférée', () => {
  const barriere = catalogue.effets.VirtuousBarrierPlayer;
  assert.deepEqual(niveauEffet(barriere, 99), [40, 39]);
  assert.deepEqual(niveauEffet(barriere, 0), [1, 0]);
  assert.equal(niveauConfere(barriere, 20, 1), 1);
  assert.equal(niveauConfere(barriere, 20, 84), 19, 'niveau 84 requis pour la gemme de niveau 19');
  assert.equal(niveauConfere(barriere, 20, 100), 20, 'pas plus que le maximum de la gemme');
  assert.ok(niveauConfere(barriere, 20, 100, { int: 100 }, { Str: 0, Dex: 0, Int: 30 }) < 10, 'un objet demande aussi les Attributs');
  const boule = catalogue.effets.FireballPlayer;
  assert.equal(statsEffet(boule, boule.jeux[0], 9).spell_minimum_base_fire_damage, 66);
});

test('une gemme de soutien ne s’applique qu’aux aptitudes qui lui conviennent', () => {
  const { env } = lancer([[['Fireball', 10]]]);
  const boule = env.principale;
  const soutien = (id) => catalogue.effets[catalogue.gemmes[G + id].principal];
  assert.ok(peutSoutenir(soutien('ControlledDestructionSupport'), boule, T));
  assert.ok(!peutSoutenir(soutien('ElementalArmamentSupport'), boule, T), 'réservée aux Attaques');
});

test('aptitudes persistantes : l’Esprit qu’elles réservent et ce qu’elles donnent', () => {
  // Moment de détresse (30) soutenu par Clarté I (10) : la Régénération de Mana augmente de 30 %
  const avant = ({ joueur }) => joueur.mods.nouveau('Spirit', 'BASE', 100, 'Essai');
  const { env } = lancer([[['TimeOfNeed', 5], ['ClaritySupport']]], { avant });
  const sans = lancer([], { avant }).env;
  assert.equal(env.joueur.stats.SpiritReserved, 40);
  assert.equal(env.joueur.stats.SpiritUnreserved, 60);
  assert.equal(sans.joueur.stats.SpiritUnreserved, 100);
  assert.equal(env.joueur.stats.ManaRegen, Math.round(sans.joueur.stats.ManaRegen * 1.3 * 10) / 10);
  assert.deepEqual(env.effetsAptitudes.filter((e) => e.type === 'Buff').map((e) => [e.aptitude, e.cible]), [['TimeOfNeedPlayer', 'joueur']]);
});

test('une aptitude inutilisable le dit, sans chiffres', () => {
  const { r } = lancer([[['LightningArrow', 10]]]);
  assert.match(RAISONS[r.impossible], /Main principale/);
  assert.deepEqual([r.stats, r.mains], [{}, []]);
});

test('Barrière vertueuse : 3 Particules de chaque Attribut, plus celles des aptitudes', () => {
  const b = builds.find((x) => x.id === 'ref-22');
  const particules = (skills) => {
    const { multiplicateurs: m } = calculerCommePob({ ...b, skills }, data, commePob, pob[b.id], catalogue).joueur.mods;
    return [m.StrengthMoteSkillCount, m.DexterityMoteSkillCount, m.IntelligenceMoteSkillCount];
  };
  assert.deepEqual(particules([]), [3, 3, 3]);
  assert.deepEqual(particules([{ enabled: true, gems: [{ gemId: `${G}Fireball`, level: 1, quality: 0, enabled: true }] }]), [3, 3, 5], 'un seul Attribut demandé : elle compte double');
});

test('chaque règle propre à une aptitude est écrite', () => {
  const propres = Object.values(catalogue.effets).filter((e) => e.propre).map((e) => e.id);
  assert.ok(propres.length > 10);
  assert.deepEqual(propres.filter((id) => !AVANT_DEGATS[id]), []);
  assert.deepEqual(Object.keys(AVANT_DEGATS).filter((id) => !propres.includes(id)), [], 'règles qui ne servent plus');
});

test('un unique octroie son aptitude à lui, même si une autre gemme porte le même nom', () => {
  const octroyees = (uniqueId, slot, variante) => {
    const b = { ...env0, items: { [slot]: finaliserObjet(data.objets, { v: 2, rarity: 'UNIQUE', uniqueId, baseId: data.objets.uniques.get(uniqueId).base, ...(variante ? { variante } : {}), implicites: [], mods: [], runes: [] }) }, skills: [] };
    const env = rassembler(b, data, calcul, { ensemble: 1 });
    creerAptitudes(env, b, { data, catalogue });
    return env.conferees.map((c) => c.gemId.split('/').pop());
  };
  assert.ok(octroyees('Byrnabas', 'Belt', 1).includes('SkillGemByrnabasTornadoLightning'));
  assert.ok(octroyees('Byrnabas', 'Belt', 2).includes('SkillGemByrnabasTornadoCold'));
  assert.ok(octroyees('Corpsewade', 'Boots').includes('SkillGemCorpsewadeCorpseCloud'));
  assert.ok(octroyees('Choir_of_the_Storm', 'Amulet').includes('SkillGemUniqueBreachLightningBolt'));
  // ses Hérauts à lui n'ont pas encore de calcul : ceux du même nom les remplacent
  const herauts = octroyees('The_Coming_Calamity', 'Body Armour');
  for (const x of ['Ash', 'Ice', 'Thunder']) assert.ok(herauts.includes(`SkillGemHeraldOf${x}`), x);
});

test('calculer ne modifie ni le build ni le catalogue', () => {
  const b = builds.find((x) => x.id === 'ref-22');
  const avant = JSON.stringify(b) + JSON.stringify(catalogue).length;
  calculerCommePob(b, data, commePob, pob[b.id], catalogue);
  assert.equal(JSON.stringify(b) + JSON.stringify(catalogue).length, avant);
});

test('chaque arme demandée par une aptitude est un type connu du moteur', () => {
  // Path of Building renomme parfois ses types : sans ce test, les aptitudes concernées ne seraient plus jamais utilisables
  const demandees = new Set(Object.values(catalogue.effets).flatMap((e) => armesDemandees(e) || []));
  assert.deepEqual([...demandees].filter((t) => !INFO_TYPES[t] && t !== 'Staff'), []);
  for (const [t, [drapeau]] of Object.entries(INFO_TYPES)) assert.ok(ModFlag[drapeau], t);
  assert.ok(demandees.has('Quarterstaff'));
});

test('un soutien qui convient à un seul effet d’une gemme augmente le niveau de toute la gemme', () => {
  const niveaux = (...soutiens) => Object.fromEntries(lancer([[['Apocalypse', 10], ...soutiens]]).env.aptitudes.filter((a) => a.groupe === 0).map((a) => [a.id, a.niveau]));
  const seul = niveaux();
  const avec = niveaux(['LightningMasterySupport']);
  assert.ok(Object.keys(seul).length > 2);
  for (const id in seul) assert.deepEqual([seul[id], avec[id]], [10, 11], id);
});
