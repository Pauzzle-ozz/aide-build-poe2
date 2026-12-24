// Classement des gemmes par classe, d'après les familles de l'Artisanat de gemmes du jeu
// (SkillCraftingData : une famille par classe de départ, noms français officiels lus dans les données).
// Les soutiens ont aussi une famille, mais restent utilisables par toutes les classes.

import { gemmeAMonstre } from '@core/monstres.mjs';

const COLOR_ATTR = { str: 'Force', dex: 'Dextérité', int: 'Intelligence' };
const isSupport = (g) => g?.kind === 'support' || g?.kind === 'lineage';

const cache = new WeakMap();
/** Familles de chaque classe, lues dans les gemmes : Map classId -> [noms FR] */
export function classFamilies(gems) {
  let m = cache.get(gems);
  if (!m) {
    m = new Map();
    for (const g of gems) {
      for (const f of g.families || []) {
        if (!f.classId) continue;
        if (!m.has(f.classId)) m.set(f.classId, []);
        if (!m.get(f.classId).includes(f.name)) m.get(f.classId).push(f.name);
      }
    }
    cache.set(gems, m);
  }
  return m;
}

/** Toutes les familles (avec ou sans classe), dans l'ordre où elles apparaissent : [{ name, classId }] */
export function allFamilies(gems) {
  const seen = new Map();
  for (const g of gems) for (const f of g.families || []) if (!seen.has(f.name)) seen.set(f.name, { name: f.name, classId: f.classId });
  return [...seen.values()];
}

/** Gemme d'une famille liée à cette classe (ou classée pour elle : ascendance) */
export function gemOfClass(gem, classId) {
  return (gem.classes || ['common']).includes(classId) || (gem.families || []).some((f) => f.classId === classId);
}

/** Gemme qui peut encore être obtenue (les gemmes retirées du jeu ne servent qu'aux anciens builds) */
export const obtainable = (g) => g.obtention !== 'indisponible';

/** Attributs principaux d'une classe (ceux au-dessus du minimum de base) */
function mainAttrs(cls) {
  const b = cls.base;
  const min = Math.min(b.str, b.dex, b.int);
  return ['str', 'dex', 'int'].filter((k) => b[k] > min);
}

export function classFilters(graph, gems) {
  const fams = classFamilies(gems);
  return [
    { id: 'all', label: 'Toutes les classes' },
    ...graph.classes.map((c) => ({ id: c.id, label: `${c.name}${fams.get(c.id)?.length ? ` (${fams.get(c.id).join(' / ')})` : ''}` })),
    { id: 'common', label: 'Communes à toutes les classes' },
  ];
}

export function gemMatchesClass(gem, classId) {
  if (!classId || classId === 'all') return true;
  return classId === 'common' ? (gem.classes || ['common']).includes('common') : gemOfClass(gem, classId);
}

const familyText = (gem, graph) =>
  (gem.families || []).map((f) => `« ${f.name} »${f.classId && graph.classById[f.classId] ? ` (${graph.classById[f.classId].name})` : ''}`).join(', ');

/** Libellé lisible : « Famille « Épée » — classe associée : Duelliste », « Soutien … », « Ascendance : … » */
export function gemClassLabel(gem, graph) {
  const cl = gem.classes || ['common'];
  if (isSupport(gem)) {
    const color = COLOR_ATTR[gem.color];
    const aff = graph.classes.filter((c) => mainAttrs(c).includes(gem.color)).map((c) => c.name);
    const fam = familyText(gem, graph);
    return `${gem.kind === 'lineage' ? 'Soutien de Lignage' : 'Soutien'} utilisable par toutes les classes${fam ? `, famille ${fam}` : ''}${color ? `, couleur ${color}${aff.length ? ` (affinité : ${aff.join(', ')})` : ''}` : ''}`;
  }
  if (gem.grantedBy) return `${gem.category} (${graph.classById[cl[0]]?.name || ''}), conférée par l'ascendance`;
  if (gem.families?.length) {
    const classes = [...new Set(gem.families.map((f) => graph.classById[f.classId]?.name).filter(Boolean))];
    return `Famille ${gem.families.map((f) => `« ${f.name} »`).join(', ')}${classes.length ? `, classe associée : ${classes.join(', ')}` : ''}`;
  }
  if (gem.obtention === 'objet' || gem.category === 'Conférée par un objet') return 'Aptitude conférée par un objet (toutes classes)';
  if (gem.obtention === 'kalguurienne') return 'Gemme kalguurienne (ne se grave pas), commune à toutes les classes';
  if (gemmeAMonstre(gem.id)) return 'Commune à toutes les classes';
  if (gem.obtention === 'indisponible') return 'Ne se grave plus (retirée du jeu ou obtention inconnue)';
  return 'Commune à toutes les classes';
}

/** Ordre d'affichage : classe du build d'abord */
export function classRank(gem, classId) {
  if (classId && gemOfClass(gem, classId)) return 0;
  if ((gem.classes || ['common']).includes('common')) return 1;
  return 2;
}
