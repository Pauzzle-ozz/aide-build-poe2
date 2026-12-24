// Banc des dégâts (S18) : chaque aptitude du jeu, et chacune de ses parties, sur un build de référence qui tient la bonne
// arme, avec cinq gemmes de soutien tirées au sort (toujours les mêmes). Résultats de Path of Building figés dans
// test/fixtures/calc/degats.json par `npm run donnees -- calcul`, comparés par test/calcul-degats.test.mjs.
// `node scripts/calc/banc-degats.mjs [filtre]` affiche les écarts un par un.
import { pathToFileURL } from 'node:url';
import { monstresPour } from '../../src/core/monstres.mjs';
import { buildToPobXml } from '../../src/core/pob.mjs';
import { armesDemandees, creerAptitudes } from '../../src/core/calc/aptitudes.mjs';
import { calculerDegats } from '../../src/core/calc/degats.mjs';
import { savoirsCreature } from '../../src/core/calc/creatures.mjs';
import { DECLENCHEES } from '../../src/core/calc/declenchements.mjs';
import { COMPTEURS, COMPTEUR_LU, CONDITIONS, changerCompteur, changerCondition, optionsCalcul, reglagesPob } from '../../src/core/calc/hypotheses.mjs';
import { penaliteResistances, rassembler } from '../../src/core/calc/personnage.mjs';
import { suivreLectures } from '../../src/core/calc/mods.mjs';
import { calculer } from '../../src/core/calc/stats.mjs';
import { PREFIXE_REGLES } from './builds-reference.mjs';
import { lancerPobEnParts } from './pob-natif.mjs';

const TYPES = ['Physical', 'Lightning', 'Cold', 'Fire', 'Chaos'];
const PAR_MAIN = ['AverageDamage', 'Speed', 'CritChance', 'HitChance', ...TYPES.map((t) => `${t}HitAverage`)];
const DOTS = TYPES.map((t) => `${t}Dot`);
const ALTERATIONS = [
  ...['Bleed', 'Poison', 'Ignite'].flatMap((a) => [`${a}DPS`, `${a}ChancePerHit`, `${a}Duration`]), 'ShockChance', 'ShockDuration', 'ShockEffectMod', 'ChillDuration', 'ChillEffectMod',
  'FreezeBuildupAvg', 'ElectrocuteBuildupAvg', 'HeavyStunBuildupAvg', 'PinBuildupAvg',
];
const DUREE = [...DOTS, 'TotalDot', 'DecayDPS', 'BurningGroundDPS', 'CausticGroundDPS', 'TotalDotDPS', 'CullPercent', 'CombinedDPS'];
const POSE = ['TrapThrowingSpeed', 'TrapCooldown', 'MineLayingSpeed', 'TotemPlacementSpeed', 'ActiveTotemLimit', 'TotemLife'];
export const STATS_DEGATS = ['AverageHit', 'TotalDPS', 'CritMultiplier', 'Cooldown', 'Duration', 'ProjectileCount', 'ManaCost', 'LifeCost', 'WardCost', 'ManaPerSecondCost', ...PAR_MAIN, ...ALTERATIONS, ...DUREE, ...POSE];
const PREFIXE = 'Metadata/Items/Gems/';

/** Tirage toujours identique pour une même graine (mulberry32). */
function hasard(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Builds où l'on tire les cas : un seul Ensemble d'armes, sans ceux des règles particulières, qui ont leurs propres cas. */
const pourLeTirage = (builds) => builds.filter((b) => !b.ensemble && !b.id.startsWith(PREFIXE_REGLES));
const desRegles = (builds) => builds.filter((b) => b.id.startsWith(PREFIXE_REGLES));

/** Les cas du banc : [{ id, build, effet, jeu, gemmes: [[gemme, niveau, Qualité]] }]. */
export function fabriquerCas(data, catalogue, builds) {
  const T = catalogue.types;
  const seuls = pourLeTirage(builds);
  const arme = (b) => {
    const it = b.items['Weapon 1'];
    const classe = it && data.objets.bases.get(it.baseId || data.objets.uniques.get(it.uniqueId)?.base)?.classe;
    return classe === 'Warstaff' ? 'Quarterstaff' : classe; // comme PoB
  };
  const effetsDe = (gem) => catalogue.gemmes[gem.id]?.effets.map((id) => [id, catalogue.effets[id]]) || [];
  const estSoutien = (gem) => !!catalogue.effets[catalogue.gemmes[gem.id]?.principal]?.soutien;
  const soutiens = data.gems.filter((g) => estSoutien(g) && !catalogue.effets[catalogue.gemmes[g.id].principal].cache);
  const cas = [];
  let graine = 77;
  for (const g of data.gems) {
    for (const [effet, e] of effetsDe(g)) {
      if (!e || e.soutien || e.cacheListe || !e.jeux[0]) continue;
      const f = e.jeux[0].drapeaux || {};
      if (!f.attack && !f.spell && !e.types?.includes(T.Damage)) continue;
      const alea = hasard(++graine);
      const choisir = (l) => l[Math.floor(alea() * l.length)];
      const armes = armesDemandees(e);
      const possibles = seuls.filter((b) => !armes || armes.includes(arme(b)));
      if (!possibles.length) continue;
      e.jeux.forEach((_, jeu) => {
        const court = (id) => id.replace(PREFIXE, '');
        const gemmes = [estSoutien(g) ? [court(g.id), 1, 0] : [court(g.id), 14 + Math.floor(alea() * 7), Math.floor(alea() * 21)]];
        for (let i = 0; i < 5; i++) gemmes.push([court(choisir(soutiens).id), 1, 0]);
        cas.push({ id: `${effet}${jeu ? `#${jeu}` : ''}@${court(g.id)}`, build: choisir(possibles).id, effet, jeu, gemmes });
      });
    }
  }
  // règles particulières (modificateurs Liés, soutiens Reliés…) : quelques-unes de ces aptitudes sur chacun de leurs builds
  const tires = [...cas];
  desRegles(builds).forEach((b, i) => {
    const alea = hasard(2300 + i);
    const possibles = tires.filter((c) => { const armes = armesDemandees(catalogue.effets[c.effet]); return c.jeu === 0 && (armes ? armes.includes(arme(b)) : alea() < 0.2); });
    for (let n = 0; n < 6 && possibles.length; n++) {
      const [c] = possibles.splice(Math.floor(alea() * possibles.length), 1);
      cas.push({ ...c, id: `${c.id}/${b.id}`, build: b.id });
    }
  });
  // « Poing de guerre » n'agit que sur les coups au sol : le tirage ne les réunit presque jamais
  const auSol = tires.filter((c) => c.jeu === 0 && catalogue.effets[c.effet].types?.includes(T.Slam));
  for (const [i, c] of auSol.slice(0, 3).entries()) cas.push({ ...c, id: `${c.id}/poing`, gemmes: [c.gemmes[0], [`SkillGemFistOfWarSupport${['', 'Two', 'Three'][i]}`, 1, 0]] });
  return cas;
}

export function buildDuCas(cas, builds) {
  const b = builds.find((x) => x.id === cas.build);
  const groupe = (gemmes) => ({ label: '', enabled: true, gems: gemmes.map(([id, level, quality, monstre]) => ({ gemId: PREFIXE + id, level, quality, enabled: true, ...(monstre ? { monstre } : {}) })) });
  return { ...b, skills: [groupe(cas.gemmes), ...(cas.avec || []).map(groupe)] };
}

/** Sorts simples, un par élément : ils déclenchent les autres. */
const SOURCES = {
  sorts: ['FireballPlayer', 'SparkPlayer', 'IceNovaPlayer', 'ArcPlayer', 'EssenceDrainPlayer', 'CometPlayer', 'FrostWallPlayer', 'BoneCagePlayer'],
  maudire: ['DespairPlayer', 'EnfeeblePlayer', 'FlammabilityPlayer'],
};

/**
 * Cas où plusieurs aptitudes du build comptent : méta-gemmes, aptitudes déclenchées par une autre, Cris de guerre.
 * @returns comme fabriquerCas(), avec avec: [les autres groupes de gemmes]
 */
export function fabriquerCasLies(data, catalogue, builds) {
  const T = catalogue.types;
  const seuls = pourLeTirage(builds);
  const court = (id) => id.replace(PREFIXE, '');
  const gemmeDe = (effet) => {
    const g = data.gems.find((x) => catalogue.gemmes[x.id]?.effets.includes(effet) && !/Royale|Unique/.test(x.id));
    return g && court(g.id);
  };
  const classeDe = (it) => it && data.objets.bases.get(it.baseId || data.objets.uniques.get(it.uniqueId)?.base)?.classe;
  const armeDe = (b) => {
    const classe = classeDe(b.items['Weapon 1']);
    return classe === 'Warstaff' ? 'Quarterstaff' : classe;
  };
  // une attaque pour l'arme de ce build : la première de la liste des gemmes qui la demande
  const attaques = data.gems.map((g) => [g, catalogue.effets[catalogue.gemmes[g.id]?.principal]]).filter(([, e]) => e && !e.soutien && e.jeux[0]?.drapeaux?.attack && !e.types.includes(T.Triggered) && !e.types.includes(T.Totem) && !e.types.includes(T.Channel) && !e.types.includes(T.SummonsTotem));
  const attaqueDe = (b, i, garder = () => true) => {
    const l = attaques.filter(([, e]) => (armesDemandees(e) || []).includes(armeDe(b)) && garder(e));
    return l.length ? court(l[i % l.length][0].id) : null;
  };
  const alea = hasard(2020);
  const choisir = (l) => l[Math.floor(alea() * l.length)];
  const melee = (e) => e.types.includes(T.Melee);
  const aLaMelee = seuls.filter((b) => attaqueDe(b, 0, melee));
  const deSort = SOURCES.sorts.map(gemmeDe).filter(Boolean);
  const sortDe = (motif) => data.gems.filter((g) => g.tagIds.includes(motif) && deSort.includes(court(g.id))).map((g) => court(g.id));
  const cas = [];
  const poser = (nom, build, effet, gemmes, avec, jeu = 0, reglages) => cas.push({ id: `${nom}:${effet}${jeu ? `#${jeu}` : ''}/${build.id}`, build: build.id, effet, jeu, ...(reglages ? { reglages } : {}), gemmes: gemmes.map((g) => (Array.isArray(g) ? g : [g, 18, 10])), avec: avec.map((l) => l.map((g) => (Array.isArray(g) ? g : [g, 18, 10]))) });
  const effetDe = (gemme) => catalogue.gemmes[PREFIXE + gemme].principal;
  const soutien = (effet) => { const g = gemmeDe(effet); return g && [g, 1, 0]; };

  // --- méta-gemmes
  const metas = [
    ['SupportMetaCastOnCritPlayer', deSort, 5], ['SupportMetaCastFireSpellOnHitPlayer', sortDe('fire'), 3, melee], ['SupportMetaCastLightningSpellOnHitPlayer', sortDe('lightning'), 3, melee],
    ['SupportMetaCastOnElementalAilmentPlayer', deSort, 5], ['SupportElementalInvocationPlayer', deSort, 4], ['SupportMetaCastOnBlockPlayer', deSort, 2], ['SupportMetaCastOnDodgePlayer', deSort, 2], ['SupportMetaCastOnCharmUsePlayer', deSort, 1],
  ];
  for (const [effet, sorts, combien, genre] of metas) {
    const g = data.gems.find((x) => catalogue.gemmes[x.id]?.effets.includes(effet));
    for (let i = 0; g && sorts.length && i < combien; i++) {
      const b = choisir(genre ? aLaMelee : seuls);
      const declenche = sorts[i % sorts.length];
      const source = [attaqueDe(b, i * 5 + 1, genre) || choisir(deSort), choisir(deSort)];
      const autre = i % 2 ? [sorts[(i + 1) % sorts.length]] : [];
      poser('meta', b, effetDe(declenche), [court(g.id), declenche, ...autre], source.map((x) => [x]));
    }
  }
  // une attaque à deux armes qui gèle, puis déclenche : les deux mains comptent
  const deuxArmes = seuls.filter((b) => b.items['Weapon 2'] && classeDe(b.items['Weapon 1']) === classeDe(b.items['Weapon 2']));
  for (const b of deuxArmes) poser('deux armes', b, effetDe('SkillGemComet'), ['SkillGemCastOnElementalAilment', 'SkillGemComet'], [[attaqueDe(b, 1, melee), ['SkillGemAddedColdDamageSupport', 1, 0], ['SkillGemFreezeSupport', 1, 0]]]);
  // --- déclenchées par l'aptitude que soutient leur gemme, ou par n'importe quelle autre
  for (const effet of [...DECLENCHEES, 'PlagueBearerNovaPlayer']) {
    const e = catalogue.effets[effet];
    const g = data.gems.find((x) => catalogue.gemmes[x.id]?.effets.includes(effet));
    if (!g || !e) continue;
    const parSoutien = !!catalogue.effets[catalogue.gemmes[g.id].principal]?.soutien;
    for (const genre of ['attaque', 'sort']) {
      const b = choisir(genre === 'attaque' ? aLaMelee : seuls);
      const s = genre === 'attaque' ? attaqueDe(b, cas.length) : choisir(parSoutien && /Hex|DoomBlast|Frog/.test(effet) ? SOURCES.maudire.map(gemmeDe).filter(Boolean) : deSort);
      if (!s) continue;
      const jeu = cas.length % e.jeux.length;
      if (parSoutien) poser('soutien', b, effet, [s, [court(g.id), 1, 0]], [], jeu);
      else poser('autre', b, effet, [court(g.id)], [[s]], jeu);
    }
  }
  // --- Cris de guerre
  const cris = ['InfernalCryPlayer', 'SeismicCryPlayer', 'AncestralCryPlayer', 'IntimidatingCryPlayer', 'RallyingCryPlayer'].map(gemmeDe).filter(Boolean);
  for (const c of cris) {
    for (let i = 0; i < (/Infernal/.test(c) ? 6 : 2); i++) {
      const b = choisir(aLaMelee);
      const a = attaqueDe(b, cas.length, melee);
      const partie = Math.max(0, catalogue.effets[effetDe(a)].jeux.findIndex((x) => x.niveaux?.baseMultiplier));
      poser(`cri ${c.replace('SkillGem', '')}`, b, effetDe(a), [a, ...(i % 2 ? [soutien('SupportFistOfWarPlayer')].filter(Boolean) : [])], [[[c, 6 + i * 3, i * 5]]], partie, i % 3 ? { ennemi: 'boss', conditions: {}, compteurs: {} } : undefined);
    }
  }
  const vus = new Set();
  return cas.filter((c) => !vus.has(c.id) && vus.add(c.id));
}

/** Statistiques comparées pour une Créature. */
export const STATS_CREATURE = ['Life', 'Armour', 'Evasion', 'FireResist', 'ChaosResist', 'EnergyShield', 'BlockChance', ...STATS_DEGATS.filter((n) => !/Cost$|Totem|Trap|Mine/.test(n))];

/** Cas des Créatures : chacune de celles qu'appelle une gemme, avec chacune de ses aptitudes et des soutiens tirés au sort. */
export function fabriquerCasCreatures(data, catalogue, builds) {
  const T = catalogue.types;
  const seuls = pourLeTirage(builds);
  const alea = hasard(1414);
  const choisir = (l) => l[Math.floor(alea() * l.length)];
  const court = (id) => id.replace(PREFIXE, '');
  const principal = (g) => catalogue.effets[catalogue.gemmes[g.id]?.principal];
  const soutiens = data.gems.filter((g) => principal(g)?.soutien && !principal(g).cache);
  const pourCreatures = soutiens.filter((g) => /minion/i.test(JSON.stringify(principal(g).jeux.map((j) => j.stats?.map(([s]) => s)))) || principal(g).exige?.some((t) => t === T.Minion || t === T.CreatesMinion));
  const armes = seuls.filter((b) => b.items['Weapon 1'] && !/Bow|Wand|Staff|Sceptre/.test(data.objets.bases.get(b.items['Weapon 1'].baseId)?.classe || 'Bow'));
  const cas = [];
  for (const g of data.gems) for (const effet of catalogue.gemmes[g.id]?.effets || []) {
    const e = catalogue.effets[effet];
    if (!e?.listeCreatures || e.soutien || e.cacheListe) continue;
    const parSoutien = !!principal(g)?.soutien;
    for (const creature of e.listeCreatures) {
      if (!catalogue.creatures[creature] || creature === 'MistRaven') continue; // les corbeaux font planter Path of Building 0.28
      const { savoirs } = catalogue.creatures[creature];
      savoirs.forEach((savoir, i) => {
        const b = choisir(e.equipementCreature ? armes : seuls);
        const gemmes = [parSoutien ? [court(g.id), 1, 0] : [court(g.id), 10 + Math.floor(alea() * 11), Math.floor(alea() * 21)]];
        for (let n = 0; n < (i ? 2 : 4); n++) gemmes.push([court(choisir(n % 2 ? soutiens : pourCreatures).id), 1, 0]);
        cas.push({ id: `${effet}@${court(g.id)}/${creature}:${savoir}`, build: b.id, effet, jeu: 0, gemmes, creature, savoir: i + 1 });
      });
    }
  }
  // monstres capturés (Spectres et Compagnons) : un tirage parmi ceux du jeu, avec une attaque au hasard
  for (const [gemme, effet, combien] of [['SkillGemSummonSpectre', 'SummonSpectrePlayer', 45], ['SkillGemSummonBeast', 'SummonBeastPlayer', 30]]) {
    const possibles = monstresPour(data, PREFIXE + gemme).filter((m) => catalogue.creatures[m.id].savoirs.length);
    for (let n = 0; n < combien; n++) {
      const [monstre] = possibles.splice(Math.floor(alea() * possibles.length), 1);
      const { savoirs } = catalogue.creatures[monstre.id];
      const i = Math.floor(alea() * savoirs.length);
      const gemmes = [[gemme, 10 + Math.floor(alea() * 11), Math.floor(alea() * 21), monstre.id]];
      for (let k = 0; k < n % 4; k++) gemmes.push([court(choisir(k % 2 ? soutiens : pourCreatures).id), 1, 0]);
      cas.push({ id: `${effet}/${monstre.id}:${savoirs[i]}`, build: choisir(seuls).id, effet, jeu: 0, gemmes, creature: monstre.id, savoir: i + 1 });
    }
  }
  // « Talisman nécromantique » : l'Amulette agit sur les Créatures
  const talisman = desRegles(builds).find((b) => b.class === 'Witch');
  if (talisman) for (const c of cas.filter((x) => !catalogue.effets[x.effet].equipementCreature && x.savoir === 1).slice(0, 8)) cas.push({ ...c, id: `${c.id}/${talisman.id}`, build: talisman.id });
  // aptitudes qu'un soutien donne aux Créatures : elles viennent après les leurs
  for (const [soutien, savoir] of [['SkillGemMinionInstabilitySupport', 'MinionInstability'], ['SkillGemInfernalLegionSupport', 'InfernalLegion']]) {
    const [effet, creature] = ['SummonSkeletalWarriorsPlayer', 'RaisedSkeletonWarriors'];
    cas.push({ id: `${effet}+${soutien}/${creature}:${savoir}`, build: seuls[12].id, effet, jeu: 0, gemmes: [['SkillGemSkeletalWarrior', 18, 20], [soutien, 1, 0]], creature, savoir: catalogue.creatures[creature].savoirs.length + 1 });
  }
  // l'Écuyer n'attaque qu'avec les objets qu'il porte : il a son propre banc (ecuyer.mjs)
  return cas.filter((c) => c.creature !== 'Squire');
}

/** Notre calcul d'un cas. */
export function calculerCas(cas, { data, commePob, catalogue, builds }, niveau) {
  const b = buildDuCas(cas, builds);
  const o = cas.reglages ? optionsCalcul(cas.reglages, b.level) : { niveauEnnemi: niveau };
  const env = rassembler(b, data, commePob, { ensemble: 1, niveauZone: b.level, ...o });
  creerAptitudes(env, b, { data, catalogue, jeux: { [`0:${cas.effet}`]: cas.jeu } });
  const apt = env.aptitudes.find((a) => a.id === cas.effet);
  if (!apt) return { env };
  env.principale = apt;
  calculer(env);
  const savoir = cas.creature && savoirsCreature(env, apt, cas.creature)[cas.savoir - 1];
  return { env, apt, r: calculerDegats(env, apt, savoir ? { creature: { id: cas.creature, savoir } } : {}) };
}

/**
 * Les réglages de la page Dégâts (hypotheses.mjs) : chacun sur une aptitude dont il change les dégâts (une aptitude au hasard
 * s'il n'en touche aucune du banc), et chaque ennemi sur une trentaine d'aptitudes.
 */
export function fabriquerCasReglages(degats, ref) {
  const alea = hasard(1912);
  const utiles = degats.filter((c) => c.pob.stats?.TotalDPS > 0 && !DECLENCHEES.includes(c.effet) && !c.build.startsWith(PREFIXE_REGLES));
  const melange = utiles.map((c) => [alea(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  const out = [];
  const sansEffet = []; // réglages qui ne changent les dégâts d'aucune aptitude du banc
  const ajouter = (c, nom, reglages) => out.push({ id: `${c.id}+${nom}`, build: c.build, effet: c.effet, jeu: c.jeu, gemmes: c.gemmes, reglages });
  const total = (c, reglages) => calculerCas({ ...c, reglages }, ref).r?.stats?.TotalDPS || 0;
  const depart = { ennemi: 'ordinaire', conditions: {}, compteurs: {} };
  const reglages = [
    ...Object.entries(CONDITIONS).filter(([, x]) => x.pob).map(([cle, x]) => [cle, changerCondition(depart, cle, !x.depart)]),
    ...Object.entries(COMPTEURS).filter(([, x]) => x.pob).map(([cle, x]) => [cle, changerCompteur(depart, cle, typeof x.max === 'string' ? 2 : cle === 'enemyDistance' ? 6 : x.depart ? 4 : x.essai || Math.min(x.max, 3))]),
  ];
  // d'abord ce que chaque aptitude regarde : un réglage qu'elle ne lit pas n'y change rien
  const lectures = new Map(melange.map((c) => {
    const { resultat, conditions, compteurs } = suivreLectures(() => total(c, depart));
    return [c, { sans: resultat, lu: new Set([...conditions.keys(), ...[...compteurs.keys()].map((k) => COMPTEUR_LU.get(k))]) }];
  }));
  for (const [cle, r] of reglages) {
    let trouves = 0;
    const noms = [cle, ...(CONDITIONS[cle]?.aussi || [])];
    for (const c of melange) {
      const { sans, lu } = lectures.get(c);
      if (!noms.some((n) => lu.has(n)) || Math.abs(total(c, r) - sans) <= 1e-6 * sans) continue;
      ajouter(c, cle, r);
      if (++trouves === 2) break;
    }
    if (!trouves) {
      sansEffet.push(cle);
      ajouter(melange[Math.floor(alea() * melange.length)], cle, r);
    }
  }
  melange.slice(0, 60).forEach((c, i) => ajouter(c, i % 2 ? 'boss' : 'final', { ennemi: i % 2 ? 'boss' : 'final', ...(i % 5 ? {} : { niveau: 84 }) }));
  return { cas: out, sansEffet };
}

/** Fait calculer tous les cas par Path of Building. Ceux qu'il ne crée pas sont laissés de côté. */
export async function construireDegats(data, catalogue, builds, cas = fabriquerCas(data, catalogue, builds)) {
  const pob = await lancerPobEnParts('degats.lua', {
    stats: [...new Set([...STATS_DEGATS, ...STATS_CREATURE])], detail: false,
    builds: cas.map((c) => {
      const b = buildDuCas(c, builds);
      return { id: c.id, xml: buildToPobXml(b, data, {}), penalite: penaliteResistances(b.level), ensemble: 1, groupe: 1, effet: c.effet, jeu: c.jeu + 1, creature: c.creature, savoir: c.savoir, ...(c.reglages ? { config: reglagesPob(c.reglages) } : {}) };
    }),
  });
  const seulement = (o) => Object.fromEntries(STATS_DEGATS.map((n) => [n, o[n]]));
  const net = (o) => o && Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && v !== 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, Number(v.toPrecision(7))]));
  return cas.filter((c) => !pob[c.id].absente).map((c) => {
    const p = pob[c.id];
    const main = (o) => o && Object.fromEntries(Object.entries(net(o)).filter(([k]) => PAR_MAIN.includes(k)));
    return { ...c, ennemi: p.ennemi, pob: p.impossible ? { impossible: true } : p.creature ? { creature: net(p.creature) } : { stats: net(seulement(p.stats)), ...(p.principale ? { principale: main(p.principale) } : {}), ...(p.secondaire ? { secondaire: main(p.secondaire) } : {}) } };
  });
}

/** Écarts connus et voulus : { cause, vaut(calcul), stats écartées de la comparaison }. */
export const ECARTS_VOULUS = {
  deuxMains: { cause: 'deux armes : PoB garde la valeur de la seconde main, nous la moyenne des deux', vaut: ({ r }) => r.mains.length > 1, stats: ALTERATIONS.filter((n) => /ChancePerHit$|BuildupAvg$|Duration$/.test(n)) },
  declencheur: { cause: 'l’attaque à deux armes qui déclenche gèle : PoB ne compte que la seconde main', vaut: ({ env, r }) => r.declenchement?.genre === 'alteration' && [...env.sources.values()].some((x) => x.apt.id === r.declenchement.source?.id && x.r.mains.length > 1 && x.r.stats.FreezeBuildupAvg), stats: ['Speed', 'TotalDPS', 'CombinedDPS', 'ManaPerSecondCost'] },
  cumuls: { cause: 'deux armes et Poison qui se cumule : PoB montre la main la plus faible, puis compte la moyenne dans son total', vaut: ({ r }) => r.mains.length > 1 && r.stats.PoisonStacked, stats: ['PoisonDPS'] },
  recharge: { cause: 'Attaque sans temps d’utilisation : PoB oublie sa Recharge en comptant les altérations déjà posées', vaut: ({ r, apt }) => apt.drapeaux.attack && r.stats.Cooldown && !r.stats.Speed, stats: ['IgniteDPS', 'PoisonDPS', 'BleedDPS', 'TotalDotDPS', 'CombinedDPS'] },
  bifurcation: { cause: 'deux armes et Touches critiques dédoublées : PoB donne aussi à la seconde main le bonus de la première', vaut: ({ r, apt }) => r.mains.length > 1 && apt.mods.drapeau(apt.cfg, 'BifurcateCrit'), stats: ['IgniteDPS', 'TotalDotDPS'] },
  temporaire: { cause: 'aptitude ajoutée par un soutien : PoB lit les étiquettes du soutien, et oublie que ces Créatures sont temporaires', vaut: ({ apt, cas, effets }) => !!cas.creature && !!apt.cfg.baseFlags.duration && !!effets[apt.gemme?.cat?.principal]?.soutien, stats: ['limite'] },
  boost: { cause: 'Boost ancestral (« Poing de guerre ») : PoB calcule la part des coups renforcés mais oublie de l’appliquer aux Attaques', vaut: ({ apt, T }) => apt.types.has(T.Slam) && !!apt.drapeaux.attack && (apt.mods.somme('BASE', apt.cfg, 'FistOfWarCooldown') > 0 || apt.mods.drapeau(apt.cfg, 'AncestralEmpowerment')), stats: STATS_DEGATS.filter((n) => !/Cost$|^Cooldown$|^CritMultiplier$|Count$/.test(n)) },
  conferee: { cause: 'le build porte l’objet qui donne l’aptitude : nous prenons le niveau de l’objet, PoB celui du cas', vaut: ({ apt }) => !!apt.gemme?.conferee, stats: [...STATS_DEGATS, 'Life', 'Armour', 'Evasion', 'niveau'] },
};

const proche = (a, b) => Math.abs((a || 0) - (b || 0)) <= Math.max(0.011, Math.abs(b || 0) * 0.01);

/** Compare un cas : { ecarts: [{ cle, nous, pob }], voulus: [noms des écarts voulus qui ont servi], r } */
export function comparerCas(cas, ref) {
  const { catalogue } = ref;
  const { apt, r, env } = calculerCas(cas, ref, cas.ennemi);
  if (!apt) return { ecarts: [{ cle: 'aptitude', nous: 'absente', pob: 'présente' }], voulus: [], r: null };
  if (env.ennemi.niveau !== cas.ennemi) return { ecarts: [{ cle: "niveau de l'ennemi", nous: env.ennemi.niveau, pob: cas.ennemi }], voulus: [], r };
  if (r.impossible || cas.pob.impossible) return { ecarts: !!r.impossible === !!cas.pob.impossible ? [] : [{ cle: 'utilisable', nous: r.impossible || 'oui', pob: cas.pob.impossible ? 'non' : 'oui' }], voulus: [], r };
  const regles = Object.entries(ECARTS_VOULUS).filter(([, e]) => e.vaut({ env, apt, r, cas, T: catalogue.types, effets: catalogue.effets }));
  const ecarts = [];
  const voulus = new Set();
  const comparer = (nous, pob, noms, prefixe = '') => {
    for (const n of noms) {
      if (proche(nous?.[n], pob[n])) continue;
      const regle = regles.find(([, e]) => e.stats.includes(n));
      if (regle) voulus.add(regle[0]);
      else ecarts.push({ cle: prefixe + n, nous: nous?.[n], pob: pob[n] || 0 });
    }
  };
  if (cas.creature) {
    if (!r.creature) return { ecarts: [{ cle: 'Créature', nous: 'absente', pob: 'présente' }], voulus: [], r };
    const { qui: c, r: savoir } = r.creature;
    const nous = { ...c.stats, ...savoir.stats, niveau: c.niveau, limite: c.limite, parUtilisation: c.parUtilisation };
    comparer(nous, cas.pob.creature, ['niveau', 'limite', 'parUtilisation', ...STATS_CREATURE.filter((n) => !savoir.mains.some((x) => x.main) || !/HitAverage$|^AverageHit$/.test(n))]);
    return { ecarts, voulus: [...voulus], r };
  }
  const deMain = r.mains.some((x) => x.main);
  comparer(r.stats, cas.pob.stats, deMain ? STATS_DEGATS.filter((n) => !/HitAverage$|^AverageHit$/.test(n)) : STATS_DEGATS);
  for (const main of ['principale', 'secondaire']) if (cas.pob[main]) comparer(r.mains.find((x) => x.main === main)?.stats, cas.pob[main], PAR_MAIN, `${main} `);
  return { ecarts, voulus: [...voulus], r };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { loadData } = await import('../../src/server/data.mjs');
  const { chargerReference } = await import('./comparer.mjs');
  const data = loadData();
  const ref = { data, ...chargerReference(data) };
  const filtre = new RegExp(process.argv[2] || '');
  const cas = [...ref.degats, ...ref.reglages].filter((c) => filtre.test(c.id));
  let justes = 0;
  for (const c of cas) {
    const { ecarts, voulus } = comparerCas(c, ref);
    if (!ecarts.length) justes++;
    if (ecarts.length || (voulus.length && process.argv[2])) console.log(`${c.id} (${c.build})${voulus.map((v) => ` [${v}]`).join('')}\n${ecarts.map((e) => `  ${e.cle} : nous ${e.nous} / PoB ${e.pob}`).join('\n')}`);
  }
  console.log(`${justes} aptitudes justes sur ${cas.length}`);
}
