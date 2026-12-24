// Banc des dégâts (S18) : chaque aptitude du jeu, et chacune de ses parties, sur un build de référence qui tient la bonne
// arme, avec cinq gemmes de soutien tirées au sort (toujours les mêmes). Résultats de Path of Building figés dans
// test/fixtures/calc/degats.json par `npm run donnees -- calcul`, comparés par test/calcul-degats.test.mjs.
// `node scripts/calc/banc-degats.mjs [filtre]` affiche les écarts un par un.
import { pathToFileURL } from 'node:url';
import { buildToPobXml } from '../../src/core/pob.mjs';
import { armesDemandees, creerAptitudes } from '../../src/core/calc/aptitudes.mjs';
import { calculerDegats } from '../../src/core/calc/degats.mjs';
import { COMPTEURS, COMPTEUR_LU, CONDITIONS, changerCompteur, changerCondition, optionsCalcul, reglagesPob } from '../../src/core/calc/hypotheses.mjs';
import { penaliteResistances, rassembler } from '../../src/core/calc/personnage.mjs';
import { suivreLectures } from '../../src/core/calc/mods.mjs';
import { calculer } from '../../src/core/calc/stats.mjs';
import { lancerPobEnParts } from './pob-natif.mjs';

const TYPES = ['Physical', 'Lightning', 'Cold', 'Fire', 'Chaos'];
const PAR_MAIN = ['AverageDamage', 'Speed', 'CritChance', 'HitChance', ...TYPES.map((t) => `${t}HitAverage`)];
export const STATS_DEGATS = ['AverageHit', 'TotalDPS', 'CritMultiplier', 'Cooldown', 'Duration', 'ProjectileCount', 'ManaCost', 'LifeCost', 'WardCost', 'ManaPerSecondCost', ...PAR_MAIN];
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

/** Les cas du banc : [{ id, build, effet, jeu, gemmes: [[gemme, niveau, Qualité]] }]. */
export function fabriquerCas(data, catalogue, builds) {
  const T = catalogue.types;
  const seuls = builds.filter((b) => !b.ensemble); // un seul Ensemble d'armes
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
  return cas;
}

function buildDuCas(cas, builds) {
  const b = builds.find((x) => x.id === cas.build);
  return { ...b, skills: [{ label: '', enabled: true, gems: cas.gemmes.map(([id, level, quality]) => ({ gemId: PREFIXE + id, level, quality, enabled: true })) }] };
}

/** Notre calcul d'un cas. */
function calculerCas(cas, { data, commePob, catalogue, builds }, niveau) {
  const b = buildDuCas(cas, builds);
  const o = cas.reglages ? optionsCalcul(cas.reglages, b.level) : { niveauEnnemi: niveau };
  const env = rassembler(b, data, commePob, { ensemble: 1, niveauZone: b.level, ...o });
  creerAptitudes(env, b, { data, catalogue, jeux: { [`0:${cas.effet}`]: cas.jeu } });
  const apt = env.aptitudes.find((a) => a.id === cas.effet);
  if (!apt) return { env };
  env.principale = apt;
  calculer(env);
  return { env, apt, r: calculerDegats(env, apt) };
}

/**
 * Les réglages de la page Dégâts (hypotheses.mjs) : chacun sur une aptitude dont il change les dégâts (une aptitude au hasard
 * s'il n'en touche aucune du banc), et chaque ennemi sur une trentaine d'aptitudes.
 */
export function fabriquerCasReglages(degats, ref) {
  const alea = hasard(1912);
  const utiles = degats.filter((c) => c.pob.stats?.TotalDPS > 0 && !DECLENCHEES.includes(c.effet));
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
    stats: STATS_DEGATS, detail: false,
    builds: cas.map((c) => {
      const b = buildDuCas(c, builds);
      return { id: c.id, xml: buildToPobXml(b, data, {}), penalite: penaliteResistances(b.level), ensemble: 1, groupe: 1, effet: c.effet, jeu: c.jeu + 1, ...(c.reglages ? { config: reglagesPob(c.reglages) } : {}) };
    }),
  });
  const net = (o) => o && Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && v !== 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, Number(v.toPrecision(7))]));
  return cas.filter((c) => !pob[c.id].absente).map((c) => {
    const p = pob[c.id];
    const main = (o) => o && Object.fromEntries(Object.entries(net(o)).filter(([k]) => PAR_MAIN.includes(k)));
    return { ...c, ennemi: p.ennemi, pob: p.impossible ? { impossible: true } : { stats: net(p.stats), ...(p.principale ? { principale: main(p.principale) } : {}), ...(p.secondaire ? { secondaire: main(p.secondaire) } : {}) } };
  });
}

/** Aptitudes données par un autre effet : leur vitesse de déclenchement se calcule en S20. */
const DECLENCHEES = ['HollowResonancePlayer', 'PlagueBearerNovaPlayer', 'ElementalExpressionTriggeredPlayer', 'UniqueBreachLightningBoltPlayer', 'UniqueEarthboundTriggeredSparkPlayer', 'TriggeredElementalDischargePlayer', 'UniqueDuskVigilTriggeredBlazingClusterPlayer', 'RainOfBladesTriggeredPlayer'];
const PAR_SECONDE = ['Speed', 'TotalDPS', 'ManaPerSecondCost'];
/** Écarts connus et voulus : { cause, vaut(calcul), stats écartées de la comparaison }. */
export const ECARTS_VOULUS = {
  declenchement: { cause: 'vitesse des aptitudes déclenchées : session S20', vaut: ({ apt }) => DECLENCHEES.includes(apt.id), stats: PAR_SECONDE },
  pose: { cause: 'vitesse de pose des Totems et des Pièges : session S20', vaut: ({ apt }) => apt.drapeaux.totem || apt.drapeaux.trap || apt.drapeaux.mine, stats: ['ManaPerSecondCost'] },
  conferee: { cause: 'le build porte l’objet qui donne l’aptitude : nous prenons le niveau de l’objet, PoB celui du cas', vaut: ({ apt }) => !!apt.gemme?.conferee, stats: STATS_DEGATS },
};

const proche = (a, b) => Math.abs((a || 0) - (b || 0)) <= Math.max(0.011, Math.abs(b || 0) * 0.01);

/** Compare un cas : { ecarts: [{ cle, nous, pob }], voulus: [noms des écarts voulus qui ont servi], r } */
export function comparerCas(cas, ref) {
  const { catalogue } = ref;
  const { apt, r, env } = calculerCas(cas, ref, cas.ennemi);
  if (!apt) return { ecarts: [{ cle: 'aptitude', nous: 'absente', pob: 'présente' }], voulus: [], r: null };
  if (env.ennemi.niveau !== cas.ennemi) return { ecarts: [{ cle: "niveau de l'ennemi", nous: env.ennemi.niveau, pob: cas.ennemi }], voulus: [], r };
  if (r.impossible || cas.pob.impossible) return { ecarts: !!r.impossible === !!cas.pob.impossible ? [] : [{ cle: 'utilisable', nous: r.impossible || 'oui', pob: cas.pob.impossible ? 'non' : 'oui' }], voulus: [], r };
  const regles = Object.entries(ECARTS_VOULUS).filter(([, e]) => e.vaut({ apt, r, cas, T: catalogue.types }));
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
