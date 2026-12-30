// « Pourquoi ce chiffre ? » : explique les dégâts d'une aptitude à partir de sa fiche (fiche-degats.mjs).
//   - raconter()  quelques phrases : d'où part le calcul, ce qui le fait monter, ce qui le fait baisser ;
//   - acteurs()   tout ce qui peut agir dessus dans le build : gemme et soutiens, objets, passifs, autres aptitudes, situation du combat ;
//   - apport()    ce que l'un d'eux (ou plusieurs ensemble) change vraiment : le même calcul, refait sans lui.
// Sans module Node : utilisé par le navigateur.
import { comparerFiches, ficheDegats, gain, hypotheses, rythme } from './fiche-degats.mjs';
import { lireSource, nombre, nomGemme } from './fiche.mjs';
import { armesEnsemble, ensembleDuSlot, slotEnsemble } from '../build-model.mjs';
import { estSlotEcuyer } from '../ecuyer.mjs';

const INSECABLE = '\u00a0';
const pct = (v) => `${nombre(v, v < 10 ? 1 : 0)}${INSECABLE}%`;
const enumerer = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : l[0] || '');

// ---------------------------------------------------------------------------------------------------- Le texte

/** Les étapes qui multiplient le chiffre, telles qu'on les nomme dans une phrase. */
const MULTIPLIE = {
  ajouts: 'les Dégâts ajoutés', conversion: 'la Conversion et les Dégâts rajoutés', augmentation: "l'Augmentation des Dégâts", davantage: 'les effets « Davantage » et « de Moins »',
  speciaux: 'les coups renforcés', critique: 'les Touches critiques', autres: 'les coups supplémentaires', toucher: 'les Attaques qui ratent', cumuls: 'les utilisations qui se cumulent',
};

const BAISSE = /^[-\u2212]|de Moins$/;
/**
 * « 12 passifs, 3 objets et « Brutalité I » » : qui fait monter une étape, ou baisser si `baisse` ('' : seulement ce que tout
 * personnage a).
 */
function quiAgit(etape, baisse) {
  const ids = new Set();
  const slots = new Set();
  const noms = new Set();
  for (const g of etape.groupes) for (const s of g.sources) {
    if (BAISSE.test(s.texte) !== baisse) continue;
    if (s.ids) s.ids.forEach((x) => ids.add(x));
    else if (s.slot) slots.add(s.slot);
    else if (s.cle !== 'base' && s.cle !== 'Config') noms.add(s.nom);
  }
  const autres = [...noms];
  return enumerer([
    ids.size && `${ids.size} passif${ids.size > 1 ? 's' : ''}`,
    slots.size && `${slots.size} objet${slots.size > 1 ? 's' : ''}`,
    ...autres.slice(0, 2).map((n) => `« ${n} »`),
    autres.length > 2 && `${autres.length - 2} autre${autres.length > 3 ? 's' : ''} effet${autres.length > 3 ? 's' : ''}`,
  ].filter(Boolean));
}

/** Pourquoi ce chiffre, en quelques paragraphes (**gras** pour ce qui compte). [] : rien à expliquer. */
export function raconter(fiche) {
  const { etapes, types, chiffre, contre, r } = fiche;
  if (!etapes.length) return [];
  const par = new Map(etapes.map((e) => [e.id, e]));
  const avant = (id) => etapes[etapes.findIndex((e) => e.id === id) - 1];
  const touches = r.stats.AverageDamage > 0;
  const out = [];

  // --- d'où l'on part
  const base = etapes[0];
  const sources = new Map(base.groupes.flatMap((g) => g.sources).filter((s) => s.cle !== 'base').map((s) => [s.nom, s]));
  const donneurs = [...sources.values()].slice(0, 3).map((s) => (s.nom === 'Mains nues' ? 'vos mains nues' : `« ${s.nom} »${/^niveau/.test(s.precision || '') ? ` (${s.precision})` : ''}`));
  const depart = [`Tout part de **${nombre(base.valeur)} dégâts ${touches ? 'par Touche' : 'par seconde'}**${donneurs.length ? `, la base que donne${donneurs.length > 1 ? 'nt' : ''} ${enumerer(donneurs)}` : ''}.`];
  const [principal] = types;
  if (principal?.part >= 0.995) depart.push(`Ce sont uniquement des ${principal.degats} : les bonus d'un autre type de dégâts ne l'aident pas.`);
  else if (principal?.part >= 0.5) depart.push(`Au final, ce sont surtout des ${principal.degats} (${pct(principal.part * 100)}).`);
  else if (principal) depart.push(`Au final, elle mélange plusieurs types de dégâts : ${enumerer(types.filter((t) => t.part >= 0.05).map((t) => `${t.nom} (${pct(t.part * 100)})`))}.`);
  out.push(depart.join(' '));

  // --- ce qui le fait monter, ce qui le fait baisser
  const dire = (e, baisse) => {
    const qui = quiAgit(e, baisse);
    return `**${MULTIPLIE[e.id]}** (${e.texte})${qui && `, ${baisse ? 'à cause de' : 'grâce à'} ${qui}`}`;
  };
  const multiplie = etapes.slice(1).filter((e) => MULTIPLIE[e.id] && !e.ajoute);
  const forts = multiplie.filter((e) => e.facteur >= 1.1).sort((a, b) => b.facteur - a.facteur).slice(0, 3);
  const faibles = multiplie.filter((e) => e.facteur <= 0.95).sort((a, b) => a.facteur - b.facteur).slice(0, 2);
  const effets = [forts.length
    ? `Ce qui fait le plus monter le chiffre : ${forts.map((e) => dire(e, false)).join(' ; puis ')}.`
    : "Presque rien dans votre build ne fait monter le chiffre pour l'instant : c'est pour cela qu'il reste proche de sa base."];
  if (faibles.length) effets.push(`Ce qui le fait baisser : ${faibles.map((e) => dire(e, true)).join(' ; et ')}.`);
  out.push(effets.join(' '));
  if (par.get('augmentation')?.facteur >= 2) out.push("Vos Augmentations s'additionnent entre elles : plus vous en avez, moins la suivante compte. À valeur égale, un « Davantage » rapporte plus, car il multiplie tout le reste.");

  // --- de la Touche au chiffre affiché : cadence, nombre, ennemi, durée
  const fin = [];
  const vitesse = par.get('vitesse');
  if (vitesse) {
    const passage = `${nombre(avant('vitesse').valeur)} dégâts par Touche deviennent ${nombre(vitesse.valeur)} par seconde`;
    if (r.declenchement && vitesse.notes[0]) fin.push(`${vitesse.notes[0]} Ainsi, ${passage}.`);
    else fin.push(`L'Aptitude part **${rythme(r.cadence.parSeconde)}** : ${passage}.`);
  }
  const ennemi = par.get('ennemi');
  if (ennemi?.facteur <= 0.995) fin.push(`En face, ${contre} en retire **${pct((1 - ennemi.facteur) * 100)}** avec ses défenses.`);
  else if (ennemi?.facteur >= 1.005) fin.push(`En face, ${contre} en subit même **${pct((ennemi.facteur - 1) * 100)} de plus** : il est affaibli.`);
  if (par.has('nombre')) fin.push(`Le chiffre additionne vos **${nombre(par.get('nombre').facteur)} ${chiffre.nombre.genre}s**.`);
  const duree = par.get('duree');
  if (duree) {
    const quoi = duree.resume || (duree.titre === 'Dégâts sur la durée' ? '' : duree.titre);
    fin.push(`S'y ajoutent **${nombre(duree.valeur - (avant('duree')?.valeur || 0))} dégâts par seconde** sur la durée${quoi && ` (${quoi})`}.`);
  }
  if (par.has('mort')) fin.push(`Tuer l'Ennemi avant la fin de sa Vie compte pour ${pct((par.get('mort').facteur - 1) * 100)} de plus.`);
  if (fin.length) out.push(fin.join(' '));
  return out;
}

// ---------------------------------------------------------------------------------------------------- Tout ce qui agit

export const FAMILLES = [
  { id: 'gemme', titre: 'La gemme et ses soutiens' },
  { id: 'objets', titre: 'Votre équipement' },
  { id: 'passifs', titre: 'Vos passifs' },
  { id: 'aptitudes', titre: 'Vos autres aptitudes' },
  { id: 'situation', titre: 'La situation du combat' },
];

const PASSIFS = new Set(['normal', 'notable', 'keystone']); // une Châsse de joyau compte par son joyau, rangé avec les objets

/**
 * Tout ce qui peut agir sur les dégâts de cette fiche : chacun sait donner le build (ou les réglages) sans lui.
 * @param options { reglages, lang }
 * @returns [{ cle, famille, nom, precision, ids | slot | aptitude: où le voir, sans(build), reglages, apart: vrai s'il ne se
 *   retire pas (le niveau de la gemme, une condition) et ne compte donc pas dans le total de sa famille }]
 */
export function acteurs(fiche, build, data, { reglages, lang = 'fr' } = {}) {
  const { env, apt, lui, savoir } = fiche;
  const { graph } = data;
  const cadre = { env, graph, data, build, lang };
  const out = [];
  const poser = (famille, cle, x) => out.push({ famille, cle: `${famille}:${cle}`, ...x });

  // --- la gemme, sa Qualité et ses soutiens
  const rang = (build.skills || []).findIndex((g, n) => (g.id ?? String(n)) === apt.cleGroupe);
  const groupe = build.skills?.[rang];
  const avecGemmes = (f) => (b) => ({ ...b, skills: b.skills.map((g, n) => (n === rang ? { ...g, gems: f(g.gems) } : g)) });
  if (groupe) {
    const j = groupe.gems.findIndex((g) => g.gemId === fiche.gemme);
    const sienne = groupe.gems[j];
    if (sienne && !(lui ? savoir : apt).gemme?.conferee) {
      const mettre = (champs) => avecGemmes((l) => l.map((g) => (g.gemId === sienne.gemId ? { ...g, ...champs } : g)));
      if (sienne.level > 1) poser('gemme', 'niveau', { nom: `Niveau ${sienne.level} de la gemme`, precision: 'comparé au niveau 1', apart: true, sans: mettre({ level: 1 }) });
      if (sienne.quality > 0) poser('gemme', 'qualite', { nom: `Qualité de ${nombre(sienne.quality)}${INSECABLE}% de la gemme`, sans: mettre({ quality: 0 }) });
    }
    groupe.gems.forEach((g, k) => {
      const gem = data.gemsById.get(g.gemId);
      // par son nom et non par son rang : on peut ainsi en retirer plusieurs d'affilée (et un soutien importé deux fois n'a qu'une ligne)
      const premier = groupe.gems.findIndex((x, n) => n && n !== j && x.gemId === g.gemId && x.enabled !== false) === k;
      if (premier && gem) poser('gemme', g.gemId, { nom: nomGemme(gem, lang), aptitude: apt.cleGroupe, sans: avecGemmes((l) => l.filter((x) => x.gemId !== g.gemId)) });
    });
  }

  // --- objets et joyaux de l'Ensemble tenu, Runes tatouées
  const tenus = armesEnsemble(env.ensemble);
  for (const [slot, it] of Object.entries(build.items || {})) {
    if (!it || (estSlotEcuyer(slot) ? !lui : ensembleDuSlot(slot) && !tenus.includes(slot))) continue;
    const { nom, precision } = lireSource(`Item:${slotEnsemble(slot, 1)}`, cadre);
    poser('objets', slot, { nom, precision, slot, sans: (b) => ({ ...b, items: Object.fromEntries(Object.entries(b.items).filter(([s]) => s !== slot)) }) });
  }
  for (const [chasse, id] of Object.entries(build.tatouages || {})) {
    if (!id) continue;
    const { nom, precision } = lireSource(`Rune:${chasse}`, cadre);
    poser('objets', `rune:${chasse}`, { nom, precision, slot: chasse, sans: (b) => ({ ...b, tatouages: Object.fromEntries(Object.entries(b.tatouages).filter(([c]) => c !== chasse)) }) });
  }

  // --- passifs : ceux du même nom ensemble
  const modes = graph.modes(build);
  const parNom = new Map();
  for (const id of build.tree?.nodes || []) {
    const n = graph.node(id);
    const m = modes.get(id) || 0;
    if (!n || !PASSIFS.has(n.type) || (m && m !== env.ensemble)) continue;
    const nom = graph.nodeLabel(n, build, lang);
    if (!parNom.has(nom)) parNom.set(nom, []);
    parNom.get(nom).push(id);
  }
  for (const [nom, ids] of parNom) poser('passifs', ids[0], { nom, ids, sans: (b) => ({ ...b, tree: { ...b.tree, nodes: b.tree.nodes.filter((x) => !ids.includes(x)) } }) });

  // --- autres aptitudes du build (auras, Malédictions, celle qui la déclenche…)
  (build.skills || []).forEach((g, n) => {
    const gem = data.gemsById.get(g.gems?.[0]?.gemId);
    if (n === rang || !gem || g.enabled === false) return;
    poser('aptitudes', g.id ?? n, { nom: nomGemme(gem, lang), aptitude: g.id ?? String(n), sans: (b) => ({ ...b, skills: b.skills.map((x, k) => (k === n ? { ...x, enabled: false } : x)) }) });
  });

  // --- ce que le calcul suppose du combat, et qui est en place
  for (const h of hypotheses(fiche, reglages, { lang })) {
    if (h.genre === 'aptitude' || h.cle === 'enemyDistance' || !(h.actif ?? h.valeur > h.min)) continue;
    poser('situation', `${h.genre}:${h.cle}`, { nom: h.texte, precision: h.genre === 'condition' ? null : nombre(h.valeur), apart: true, reglages: h.essai });
  }
  return out;
}

/**
 * Ce qu'un ou plusieurs acteurs apportent ensemble : le même calcul, refait sans eux.
 * @param options celles de la fiche ; detail : faux pour le gain seul
 * @returns { indispensable: true } (sans lui l'aptitude ne marche plus, ou plus de la même façon), ou
 *   { g: gain en %, delta, etapes: les étapes du calcul sur lesquelles il agit (comparerFiches), la plus forte d'abord }
 */
export function apport(fiche, build, data, calcul, qui, options = {}, detail = true) {
  const liste = [qui].flat();
  const sans = ficheDegats(liste.reduce((b, a) => (a.sans ? a.sans(b) : b), build), data, calcul, fiche.cle, { ...options, reglages: liste.find((a) => a.reglages)?.reglages || options.reglages, etapes: detail });
  const [x, y] = [sans?.chiffre, fiche.chiffre];
  if (!sans || sans.impossible || !(x.valeur > 0) || x.parSeconde !== y.parSeconde) return { indispensable: true };
  return { g: gain(x.valeur, y.valeur), delta: y.valeur - x.valeur, etapes: detail ? comparerFiches(sans, fiche).etapes : [] };
}

