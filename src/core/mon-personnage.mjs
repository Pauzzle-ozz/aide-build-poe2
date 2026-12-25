// « Mon personnage » (wiki) : ce qui va à une classe, une ascendance, une arme et un niveau, acte par acte.
// Tout vient des données du jeu ; ce qui « va » suit les règles du wiki : la famille de gemmes et les attributs de la classe, l'arme choisie.
// Sans module Node : navigateur et tests.
import { emplacementsBase, typeDefense } from './items-model.mjs';
import { armesDesAptitudes, basesConseillees, meilleureBase, seTrouve } from './items-editeur.mjs';
import { restrictionSecondaire } from './combinaisons.mjs';
import { ACTES, niveauPourGraver } from './wiki-filtres.mjs';
import { penaliteResistances } from './calc/personnage.mjs';

// ---------------------------------------------------------------- Ce qui va à une classe

/** Armes associées à chaque classe (arme de départ, famille de gemmes du jeu). Clés : les classes d'objets du jeu (ItemClasses). */
export const CLASS_WEAPONS = {
  Warrior: { weapons: ['One Hand Mace', 'Two Hand Mace'], offhand: ['TowerShield'] },
  Monk: { weapons: ['Warstaff'], offhand: [] },
  Ranger: { weapons: ['Bow'], offhand: ['Quiver'] },
  Mercenary: { weapons: ['Crossbow'], offhand: [] },
  Huntress: { weapons: ['Spear'], offhand: ['Buckler'] },
  Sorceress: { weapons: ['Staff', 'Wand'], offhand: ['Focus'] },
  Witch: { weapons: ['Sceptre', 'Wand'], offhand: ['Focus'] },
  Druid: { weapons: ['Talisman'], offhand: [] },
  Duelist: { weapons: ['One Hand Sword', 'Two Hand Sword'], offhand: [] },
  Shadow: { weapons: ['Dagger', 'TrapTool'], offhand: [] },
};
/** Attributs principaux d'une classe : ceux au-dessus de son minimum de départ. */
export function mainAttrs(cls) {
  const b = cls.base;
  const min = Math.min(b.str, b.dex, b.int);
  return ['str', 'dex', 'int'].filter((k) => b[k] > min);
}
const DEFENSE = { str: 'Armour', dex: 'Evasion', int: 'Energy Shield' };
/** Défenses que la classe privilégie, d'après ses attributs principaux. */
export const classDefences = (cls) => mainAttrs(cls).map((a) => DEFENSE[a]);

/** Armes de main principale qu'on peut choisir : [{ id, nom, sienne }], celles de la classe d'abord. */
export function armesAuChoix({ objets: o }, classe, lang = 'fr') {
  const siennes = CLASS_WEAPONS[classe]?.weapons || [];
  const toutes = [...o.classes.values()].filter((c) => c.inventaire === 'Weapon' && c.id !== 'FishingRod' && o.basesListe.some((b) => b.classe === c.id && seTrouve(b)));
  return [...siennes.map((id) => o.classes.get(id)).filter(Boolean), ...toutes.filter((c) => !siennes.includes(c.id)).sort((a, b) => a.nom[lang].localeCompare(b.nom[lang], lang))]
    .map((c) => ({ id: c.id, nom: c.nom[lang], sienne: siennes.includes(c.id) }));
}

/** L'arme d'un build : celle qu'il porte, sinon celle que ses aptitudes demandent, sinon celle de sa classe. */
export function armeDuBuild({ objets: o, gemsById }, build) {
  const portee = o.bases.get(build.items?.['Weapon 1']?.baseId)?.classe;
  if (portee && o.classes.get(portee)?.inventaire === 'Weapon') return portee;
  return armesDesAptitudes(o, build, gemsById, 'Weapon 1')?.[0] || CLASS_WEAPONS[build.class]?.weapons[0] || null;
}

/**
 * Le personnage dont parle la page : le build ouvert, sauf ce qu'on a changé.
 * @param choix { classe?, ascendance? (null : pas encore), arme?, niveau? } ; ce qui manque suit le build
 * @returns { classe, ascendance, arme, niveau, suit } ; suit : rien n'est changé
 */
export function personnageChoisi(data, build, choix = {}) {
  const c = choix || {};
  const classe = data.graph.classById[c.classe] ? c.classe : build.class;
  const sien = classe === build.class;
  const asc = c.ascendance !== undefined ? c.ascendance : sien ? build.ascendancy : null;
  const armes = armesAuChoix(data, classe).map((a) => a.id);
  const arme = [c.arme, sien ? armeDuBuild(data, build) : null, armes[0]].find((a) => armes.includes(a));
  const niveau = Math.min(100, Math.max(1, Math.round(Number(c.niveau) || build.level || 1)));
  const ascendance = data.graph.classById[classe].ascendancies.some((a) => a.id === asc) ? asc : null;
  return { classe, ascendance, arme, niveau, suit: !['classe', 'ascendance', 'arme', 'niveau'].some((k) => c[k] !== undefined) };
}

// ---------------------------------------------------------------- Le moment du jeu

/** L'acte (ou les Cartes) d'un personnage de ce niveau : { id, nom, de, a, texte, numero, penalite } ; numero : null pour les Cartes. */
export function moment(niveau) {
  const i = ACTES.findIndex((a) => niveau >= a.de && niveau <= a.a);
  const a = ACTES[i];
  return { ...a, numero: a.a === Infinity ? null : i + 1, penalite: penaliteResistances(niveau) };
}
const dansActe = (acte) => (n) => n >= acte.de && n <= acte.a;

// ---------------------------------------------------------------- Gemmes

const estSoutien = (g) => g.kind === 'support' || g.kind === 'lineage';
/** Aptitude qui se grave et que ce personnage peut utiliser : avec son arme, ou sans arme et de la famille de sa classe. */
export const gemmeVa = (g, { classe, arme }) => g.obtention === 'taillable' && !estSoutien(g)
  && (g.weaponClasses?.length ? g.weaponClasses.includes(arme) : (g.families || []).some((f) => f.classId === classe));

const parNiveauPuisNom = (a, b) => a.niveau - b.niveau || a.it.name.localeCompare(b.it.name, 'fr');

/** @returns { arrivent: [{ it, niveau }] (celles de l'acte), possibles (nombre à ce niveau), total, palierSoutien, soutienSuivant } */
export function gemmesPour(data, perso) {
  const acte = moment(perso.niveau);
  const siennes = data.gems.filter((g) => gemmeVa(g, perso)).map((it) => ({ it, niveau: niveauPourGraver(it) }));
  const paliers = [...new Set(data.gems.filter((g) => g.kind === 'support' && g.obtention === 'taillable').map((g) => g.tier))].sort((a, b) => a - b).map((tier) => ({ palier: tier, niveau: niveauPourGraver({ kind: 'support', tier }) }));
  return {
    arrivent: siennes.filter((x) => dansActe(acte)(x.niveau)).sort(parNiveauPuisNom),
    possibles: siennes.filter((x) => x.niveau <= perso.niveau).length,
    total: siennes.length,
    palierSoutien: paliers.findLast((p) => p.niveau <= perso.niveau),
    soutienSuivant: paliers.find((p) => p.niveau > perso.niveau) || null,
  };
}

// ---------------------------------------------------------------- Équipement

const BOUCLIERS = ['TowerShield', 'CrestShield', 'Targe', 'Buckler', 'Focus'];
/** Ce que la seconde main peut tenir à côté de cette arme, parmi ce qui va à la classe. */
function secondeMain(o, { classe, arme }) {
  if (arme === 'Bow') return ['Quiver'];
  const reste = restrictionSecondaire(o.basesListe.find((b) => b.classe === arme && seTrouve(b)));
  if (reste) return reste.seulement ? [reste.seulement] : [];
  return [...new Set([...(CLASS_WEAPONS[classe]?.offhand || []).filter((c) => c !== 'Quiver'), ...BOUCLIERS])];
}
const vaDefense = (base, defenses) => {
  const t = typeDefense(base)?.split('/');
  return !t || t.every((d) => defenses.includes(d));
};

/** Une pièce d'armure sans aucune défense (les habits de départ) n'est pas un équipement à conseiller. */
const PIECES = ['Helmet', 'Body Armour', 'Gloves', 'Boots'];
const protege = (b) => !PIECES.includes(b.classe) || !!typeDefense(b);

/**
 * Les meilleures bases que ce personnage peut porter, par emplacement, et la prochaine à guetter.
 * @returns [{ id, classes, bases: [base], suivante: base | null }] ; les bijoux et la ceinture n'y sont pas (leur base compte par son effet)
 */
export function basesPour({ objets: o, graph }, perso) {
  const defenses = classDefences(graph.classById[perso.classe]);
  const cases = [['arme', [perso.arme], 2], ['seconde', secondeMain(o, perso), 2], ...PIECES.map((c) => [c, [c], 3]), ['LifeFlask', ['LifeFlask'], 1], ['ManaFlask', ['ManaFlask'], 1]];
  return cases.filter(([, classes]) => classes.length).map(([id, classes, max]) => {
    const bases = basesConseillees(o, null, { niveau: perso.niveau, classes, defenses, libre: true, max, va: (b) => emplacementsBase(o, b).length > 0 && protege(b) });
    const apres = o.basesListe.filter((b) => classes.includes(b.classe) && seTrouve(b) && protege(b) && vaDefense(b, defenses) && (b.niveauRequis || 1) > perso.niveau);
    const seuil = Math.min(...apres.map((b) => b.niveauRequis));
    return { id, classes, bases, suivante: apres.filter((b) => b.niveauRequis === seuil).sort(meilleureBase)[0] || null };
  }).filter((c) => c.bases.length || c.suivante);
}

const COMMUNS = ['Amulet', 'Ring', 'Belt', 'Jewel', 'LifeFlask', 'ManaFlask', 'UtilityFlask'];
/** Uniques qui vont à ce personnage et se portent dès cet acte : [{ it, niveau }], l'arme d'abord, puis l'armure et le reste. */
export function uniquesPour({ objets: o, items, graph }, perso) {
  const defenses = classDefences(graph.classById[perso.classe]);
  const ordre = [[perso.arme], secondeMain(o, perso), PIECES, COMMUNS];
  const rang = (u) => ordre.findIndex((l) => l.includes(u.itemClass));
  const dedans = dansActe(moment(perso.niveau));
  return items.uniques
    .filter((u) => rang(u) >= 0 && dedans(u.level || 1) && vaDefense(o.bases.get(u.baseId) || {}, defenses))
    .map((it) => ({ it, niveau: it.level || 1 }))
    .sort((a, b) => rang(a.it) - rang(b.it) || parNiveauPuisNom(a, b));
}

// ---------------------------------------------------------------- Talents

/** Les mots qui désignent chaque arme dans les effets anglais des Talents (la langue de référence du jeu). */
const MOTS_ARMES = {
  Claw: /\bclaws?\b/i, Dagger: /\bdaggers?\b/i, Flail: /\bflails?\b/i, Spear: /\bspears?\b/i, Wand: /\bwands?\b/i, Sceptre: /\bsceptres?\b/i,
  Bow: /\bbows?\b/i, Crossbow: /\b(crossbows?|bolts?)\b/i, Staff: /\b(staff|staves)\b/i, Warstaff: /\bquarterst(aves|aff)\b/i,
  Talisman: /\b(talismans?|shapeshift\w*)\b/i, TrapTool: /\btraps?\b/i,
  ...Object.fromEntries([['Sword', 'swords?'], ['Axe', 'axes?'], ['Mace', 'maces?']].flatMap(([c, mot]) => [[`One Hand ${c}`, new RegExp(`\\b${mot}\\b`, 'i')], [`Two Hand ${c}`, new RegExp(`\\b${mot}\\b`, 'i')]])),
};
const PROCHES = 8;

/**
 * @returns { ascendance: [Talent éminent], arme: [{ it, points }], proches: [{ it, points }] }
 *   points : distance depuis le départ de la classe ; proches : les Talents éminents les plus proches, sans ceux de l'arme
 */
export function talentsPour({ tree, graph }, perso, lang = 'fr') {
  const nodes = Object.values(tree.nodes);
  const nom = (a, b) => a.name.localeCompare(b.name, lang);
  const dist = graph.distances({ class: perso.classe, ascendancy: null, tree: { nodes: [] } });
  const loin = (a, b) => a.points - b.points || nom(a.it, b.it);
  const eminents = nodes.filter((n) => n.type === 'notable' && !n.ascendancy && !n.isQuestReward && dist.has(n.id)).map((it) => ({ it, points: dist.get(it.id) })).sort(loin);
  const mots = MOTS_ARMES[perso.arme];
  const parle = ({ it }) => !!mots && (lang === 'en' ? it.stats : it.statsEn || []).some((s) => mots.test(s));
  return {
    ascendance: perso.ascendance ? graph.talentsAscendance(perso.ascendance).filter((n) => n.type === 'notable').sort(nom) : [],
    arme: eminents.filter(parle),
    proches: eminents.filter((x) => !parle(x)).slice(0, PROCHES),
  };
}
