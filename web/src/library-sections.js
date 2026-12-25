// Rangement du wiki par personnage (classe) : sections hiérarchiques pour
// les passifs, gemmes, uniques et bases. Les éléments communs à toutes les classes sont en bas.
import { classFamilies, obtainable } from './gem-classes.js';
import { lignesMod } from '@core/items-model.mjs';

const isSupport = (g) => g.kind === 'support' || g.kind === 'lineage';

// Palier de gemme -> niveau de personnage requis pour la graver (tableau officiel des paliers)
export const TIER_LEVEL = { 0: 1, 1: 1, 2: 3, 3: 6, 4: 10, 5: 14, 6: 18, 7: 22, 8: 26, 9: 31, 10: 36, 11: 41, 12: 46, 13: 52, 14: 58, 15: 64, 16: 66, 17: 72, 18: 78, 19: 84, 20: 90 };

// Armes associées à chaque classe (arme de départ / famille de gemmes du jeu).
// Les clés sont les classes d'objets du jeu 1.0 (ItemClasses) : Warstaff = Bâton de combat, TowerShield = Pavois…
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
// seconde main qui protège : on garde celles de la défense de la classe
const SHIELDS = new Set(['TowerShield', 'CrestShield', 'Targe', 'Buckler']);

const DEF_BY_ATTR = { str: 'Armour', dex: 'Evasion', int: 'Energy Shield' };
const DEF_FR = { Armour: 'Armure', Evasion: 'Évasion', 'Energy Shield': 'Bouclier d\'énergie' };
const ARMOUR_SLOTS = [
  ['Helmet', 'Casques'],
  ['Body Armour', 'Armures de torse'],
  ['Gloves', 'Gants'],
  ['Boots', 'Bottes'],
];
const COMMON_GROUPS = [
  ['Amulet', 'Amulettes'],
  ['Ring', 'Bagues'],
  ['Belt', 'Ceintures'],
  ['Jewel', 'Joyaux'],
  ['LifeFlask', 'Flacons de Vie'],
  ['ManaFlask', 'Flacons de Mana'],
  ['UtilityFlask', 'Charmes'],
];
// titre d'un groupe : le pluriel officiel de la classe d'objet (ItemClasses), sinon le nom accordé
export const groupTitle = (it, cls) => it.classPluralFr || plural(it.classFr || cls);

export function mainAttrs(cls) {
  const b = cls.base;
  const min = Math.min(b.str, b.dex, b.int);
  return ['str', 'dex', 'int'].filter((k) => b[k] > min);
}

/** Défenses que la classe privilégie (d'après ses attributs principaux) */
export function classDefences(cls) {
  return mainAttrs(cls).map((a) => DEF_BY_ATTR[a]);
}

export function defenceLabel(subType) {
  if (!subType) return null;
  return subType.split('/').map((d) => DEF_FR[d] || d).join(' / ');
}

export function itemLevel(it) {
  const m = (it.requirements?.[0] || '').match(/Niveau (\d+)/);
  return m ? Number(m[1]) : 1;
}

// ---------------------------------------------------------------- Thèmes des passifs
export const THEMES = [
  ['all', 'Tous les thèmes'],
  ['Foudre', /foudre|électrocut|foudroi/i],
  ['Feu', /\bfeu\b|embras|inflammab/i],
  ['Froid', /froid|gel\b|gèle|frigorif/i],
  ['Chaos', /chaos|poison|empoison/i],
  ['Physique', /physique|saignement|hémorragie/i],
  ['Critique', /critique/i],
  ['Attaque', /attaque|mêlée|bâton|arme/i],
  ['Sort', /\bsorts?\b|incantation/i],
  ['Créatures et compagnons', /créature|compagnon|totem/i],
  ['Vie', /\bvie\b/i],
  ['Mana', /mana/i],
  ['Bouclier d\'énergie', /bouclier d'énergie/i],
  ['Évasion', /évasion|déviation/i],
  ['Armure', /\barmure\b/i],
  ['Résistances', /résistance/i],
  ['Charges', /charges? de (pouvoir|frénésie|endurance)/i],
  ['Attributs', /force|dextérité|intelligence|attribut/i],
  ['Esprit', /esprit/i],
];
export function matchTheme(node, theme) {
  if (!theme || theme === 'all') return true;
  const re = THEMES.find(([k]) => k === theme)?.[1];
  return re ? re.test(`${node.name} ${node.stats.join(' ')}`) : true;
}

// ---------------------------------------------------------------- Sections
// Une section : { id, title, hint?, common?, depth (1 = titre, 2 = sous-titre), items: [] }

export function passiveSections(data, classId, { theme, dist }) {
  const { tree, graph } = data;
  const out = [];
  // les récompenses de quête n'ont aucune liaison (gratuites, au centre de l'arbre) : gardées quand même
  const nodes = Object.values(tree.nodes).filter((n) => n.type !== 'image' && n.type !== 'classStart' && (n.links?.length || n.isQuestReward) && matchTheme(n, theme));
  const classes = classId === 'all' ? graph.classes : [graph.classById[classId]];
  for (const c of classes) {
    for (const a of c.ascendancies) {
      const asc = nodes.filter((n) => n.ascendancy === a.id && n.type !== 'ascendancyStart');
      if (!asc.length) continue;
      out.push({ id: `asc-${a.id}`, depth: 1, title: `Ascendance : ${a.name}`, hint: classId === 'all' ? c.name : 'propre à votre classe', items: [] });
      out.push({ id: `asc-${a.id}-n`, depth: 2, title: 'Notables d\'ascendance', items: asc.filter((n) => n.type === 'notable').sort(byName) });
      out.push({ id: `asc-${a.id}-p`, depth: 2, title: 'Petits passifs d\'ascendance', items: asc.filter((n) => n.type !== 'notable').sort(byName) });
    }
  }
  const main = nodes.filter((n) => !n.ascendancy && n.type !== 'ascendancyStart' && !n.isQuestReward);
  const quetes = nodes.filter((n) => n.isQuestReward && !n.ascendancy);
  const d = (n) => dist?.get(n.id) ?? 999;
  const near = classId === 'all' ? null : graph.classById[classId]?.name;
  out.push({
    id: 'main',
    depth: 1,
    common: true,
    title: 'Arbre passif commun à toutes les classes',
    hint: near ? `trié par distance depuis le départ : ${near}` : 'trié par nom',
    items: [],
  });
  const sortMain = (a, b) => (near ? d(a) - d(b) : 0) || byName(a, b);
  out.push({ id: 'main-k', depth: 2, common: true, title: 'Clés de voûte', items: main.filter((n) => n.type === 'keystone').sort(sortMain) });
  const notables = main.filter((n) => n.type === 'notable');
  if (near) {
    const bands = [
      ['main-n1', "Notables tout proches (jusqu'à 15 points)", 0, 15],
      ['main-n2', 'Notables proches (16 à 20 points)', 16, 20],
      ['main-n3', 'Notables à mi-distance (21 à 26 points)', 21, 26],
      ['main-n4', 'Notables éloignés (27 à 32 points)', 27, 32],
      ['main-n5', 'Notables très éloignés (plus de 32 points)', 33, 9999],
    ];
    for (const [id, title, lo, hi] of bands) {
      out.push({ id, depth: 2, common: true, title, items: notables.filter((n) => d(n) >= lo && d(n) <= hi).sort(sortMain) });
    }
  } else {
    out.push({ id: 'main-n', depth: 2, common: true, title: 'Notables', items: notables.sort(sortMain) });
  }
  out.push({ id: 'main-q', depth: 2, common: true, title: 'Récompenses de quête', hint: 'gratuites, à prendre au centre de l\'arbre', items: quetes.sort(byName) });
  out.push({ id: 'main-j', depth: 2, common: true, title: 'Châsses de joyau', items: main.filter((n) => n.type === 'jewel').sort(sortMain) });
  out.push({ id: 'main-s', depth: 2, common: true, title: 'Petits passifs', hint: 'regroupés par effet', items: dedupeSmall(main.filter((n) => n.type === 'normal').sort(sortMain)) });
  return out;
}

// Les petits passifs se répètent des centaines de fois : on n'en garde qu'un par effet (le plus proche)
function dedupeSmall(list) {
  const seen = new Map();
  for (const n of list) {
    const k = `${n.name}|${n.stats.join('|')}`;
    if (!seen.has(k)) seen.set(k, { ...n, copies: 1, ids: [n.id] });
    else {
      seen.get(k).copies++;
      seen.get(k).ids.push(n.id);
    }
  }
  return [...seen.values()];
}

export function gemSections(data, classId) {
  const { graph } = data;
  const gems = data.gems.filter(obtainable);
  const fams = classFamilies(data.gems);
  const out = [];
  const shown = new Set();
  const byTier = (list, label, idBase, { common, hint } = {}) => {
    const tiers = [...new Set(list.map((g) => g.tier ?? 0))].sort((a, b) => a - b);
    for (const t of tiers) {
      const items = list.filter((g) => (g.tier ?? 0) === t).sort(byName);
      items.forEach((g) => shown.add(g.id));
      const lvl = TIER_LEVEL[t];
      out.push({
        id: `${idBase}-t${t}`,
        depth: 2,
        common,
        groupe: label,
        title: t === 0 ? 'De base' : `Palier ${t}`,
        hint: [t === 0 ? 'toujours disponibles' : lvl ? `à graver dès le niveau ${lvl}` : '', hint].filter(Boolean).join(', '),
        items,
      });
    }
  };
  const ofFamily = (g, classIds) => (g.families || []).some((f) => classIds.includes(f.classId));
  const classes = classId === 'all' ? graph.classes : [graph.classById[classId]];
  for (const c of classes) {
    const fam = (fams.get(c.id) || []).join(' / ');
    const own = gems.filter((g) => !isSupport(g) && !g.grantedBy && ofFamily(g, [c.id]));
    out.push({ id: `fam-${c.id}`, depth: 1, title: fam ? `Famille « ${fam} »` : c.name, hint: `gemmes de la classe ${c.name}`, items: [] });
    byTier(own.filter((g) => g.kind === 'skill'), "Gemmes d'aptitude", `fam-${c.id}-skill`);
    byTier(own.filter((g) => g.kind === 'spirit'), "Gemmes d'Esprit", `fam-${c.id}-spirit`);
    const meta = own.filter((g) => g.kind === 'meta');
    meta.forEach((g) => shown.add(g.id));
    if (meta.length) out.push({ id: `fam-${c.id}-meta`, depth: 2, title: 'Gemmes Méta', items: meta.sort(byTierName) });
    for (const a of c.ascendancies) {
      const asc = gems.filter((g) => g.grantedBy === a.id);
      asc.forEach((g) => shown.add(g.id));
      if (asc.length) out.push({ id: `fam-${c.id}-asc-${a.id}`, depth: 2, title: `Conférées par l'ascendance ${a.name}`, items: asc.sort(byName) });
    }
    byTier(gems.filter((g) => g.kind === 'support' && ofFamily(g, [c.id])), 'Soutiens de la famille', `fam-${c.id}-sup`, { hint: 'utilisables par toutes les classes' });
  }
  out.push({ id: 'common', depth: 1, common: true, title: 'Gemmes communes à toutes les classes', hint: 'soutiens, Lignages et aptitudes conférées par des objets', items: [] });
  // les gemmes kalguuriennes à part : elles ne se gravent pas (soutiens : limite selon le niveau)
  const kal = gems.filter((g) => g.obtention === 'kalguurienne' && !shown.has(g.id));
  kal.forEach((g) => shown.add(g.id));
  // les soutiens des autres familles (ou sans classe), une section par famille, comme l'Artisanat de gemmes
  const restSup = gems.filter((g) => g.kind === 'support' && !shown.has(g.id));
  const famSections = new Map();
  for (const g of restSup) {
    const f = g.families?.[0];
    const key = f ? f.name : '';
    if (!famSections.has(key)) famSections.set(key, { f, items: [] });
    famSections.get(key).items.push(g);
  }
  for (const [key, { f, items }] of [...famSections.entries()].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || a[0].localeCompare(b[0], 'fr'))) {
    const cls = f?.classId && graph.classById[f.classId];
    out.push({
      id: `sup-${key || 'autres'}`,
      depth: 2,
      common: true,
      title: key ? `Soutiens de la famille « ${key} »` : 'Autres soutiens',
      hint: cls ? `famille de la classe ${cls.name}` : key ? 'famille sans classe jouable' : '',
      items: items.sort(byTierName),
    });
  }
  if (kal.length) out.push({ id: 'kalguur', depth: 2, common: true, title: 'Gemmes kalguuriennes', hint: 'ne se gravent pas : elles viennent des Vestiges de Vérisium ; soutiens limités selon le niveau du personnage', items: kal.sort(byName) });
  out.push({ id: 'lineage', depth: 2, common: true, title: 'Soutiens de Lignage', hint: 'trouvés en jeu, un seul exemplaire par personnage', items: gems.filter((g) => g.kind === 'lineage').sort(byName) });
  out.push({
    id: 'other',
    depth: 2,
    common: true,
    title: 'Autres aptitudes communes',
    hint: 'conférées par des objets ou des effets',
    items: gems.filter((g) => !isSupport(g) && !shown.has(g.id) && !g.grantedBy && !(g.families || []).some((f) => f.classId)).sort(byName),
  });
  return out;
}

function itemSections(list, data, classId, { kind }) {
  const { graph } = data;
  const out = [];
  const isBase = kind === 'base';
  const sortItems = (a, b) => itemLevel(a) - itemLevel(b) || byName(a, b);
  const sub = (it) => (isBase ? it.pob?.subType : data.baseSubType.get(it.baseEn)) || null;
  const used = new Set();
  const take = (items) => {
    items.forEach((i) => used.add(i.id));
    return items.sort(sortItems);
  };
  const classes = classId === 'all' ? [] : [graph.classById[classId]];
  for (const c of classes) {
    const cw = CLASS_WEAPONS[c.id] || { weapons: [], offhand: [] };
    const defs = classDefences(c);
    const fits = (it) => {
      const s = sub(it);
      if (!s) return false;
      const parts = s.split('/');
      return parts.length < 3 && parts.every((p) => defs.includes(p));
    };
    out.push({ id: 'class-weapons', depth: 1, title: `Armes de la classe : ${c.name}`, hint: classFamilies(data.gems).get(c.id) ? `famille « ${classFamilies(data.gems).get(c.id).join(' / ')} »` : '', items: [] });
    for (const w of [...cw.weapons, ...cw.offhand]) {
      const items = take(list.filter((it) => it.itemClass === w && (!SHIELDS.has(w) || fits(it) || !sub(it))));
      if (items.length) out.push({ id: `cw-${w}`, depth: 2, title: groupTitle(items[0], w), items });
    }
    const defLabel = defs.map((d) => DEF_FR[d]).join(' / ');
    out.push({ id: 'class-armour', depth: 1, title: `Armures adaptées : ${defLabel}`, hint: `d'après les attributs principaux de la classe (${mainAttrs(c).map((a) => ({ str: 'Force', dex: 'Dextérité', int: 'Intelligence' })[a]).join(', ')})`, items: [] });
    // un sous-groupe par type de défense : pur d'abord, puis hybride (ex. Évasion, Bouclier d'énergie, Évasion / Bouclier d'énergie)
    const subOrder = [...defs.map((d) => d), defs.length > 1 ? defs.join('/') : null].filter(Boolean);
    for (const [slot, label] of ARMOUR_SLOTS) {
      for (const st of subOrder) {
        const items = take(list.filter((it) => it.itemClass === slot && fits(it) && normSub(sub(it)) === normSub(st)));
        if (items.length) out.push({ id: `ca-${slot}-${st}`, depth: 2, groupe: label, title: defenceLabel(st), items });
      }
    }
  }
  out.push({ id: 'common', depth: 1, common: true, title: classId === 'all' ? 'Tous les objets' : 'Objets communs à toutes les classes', items: [] });
  for (const [cls, label] of COMMON_GROUPS) {
    const items = take(list.filter((it) => it.itemClass === cls));
    if (items.length) out.push({ id: `cm-${cls}`, depth: 2, common: true, title: label, items });
  }
  const hybrid = take(list.filter((it) => !used.has(it.id) && ARMOUR_SLOTS.some(([s]) => s === it.itemClass) && (sub(it) || '').split('/').length === 3));
  if (hybrid.length) out.push({ id: 'cm-hybrid', depth: 2, common: true, title: 'Armures hybrides (Armure / Évasion / Bouclier d\'énergie)', items: hybrid });
  // tout le reste : autres armes et autres armures, par type
  const rest = list.filter((it) => !used.has(it.id));
  const byClass = new Map();
  for (const it of rest) {
    if (!byClass.has(it.itemClass)) byClass.set(it.itemClass, []);
    byClass.get(it.itemClass).push(it);
  }
  const ARM = new Set(['Helmet', 'Body Armour', 'Gloves', 'Boots', 'TowerShield', 'CrestShield', 'Targe', 'Buckler', 'Focus', 'Quiver']);
  const groups = [...byClass.entries()].sort((a, b) => (ARM.has(a[0]) - ARM.has(b[0])) || a[0].localeCompare(b[0]));
  if (groups.length) {
    out.push({ id: 'others', depth: 1, common: true, title: classId === 'all' ? 'Armes et armures' : 'Autres armes et armures', hint: classId === 'all' ? '' : 'utilisables par tous, mais plutôt faites pour d\'autres classes', items: [] });
    for (const [cls, items] of groups) {
      out.push({ id: `ot-${cls}`, depth: 2, common: true, title: groupTitle(items[0], cls), items: items.sort(sortItems) });
    }
  }
  return out;
}

export const uniqueSections = (data, classId) => itemSections(data.items.uniques, data, classId, { kind: 'unique' });
export const baseSections = (data, classId) => itemSections(data.items.bases, data, classId, { kind: 'base' });

const normSub = (s) => String(s || '').split('/').sort().join('/');

function plural(fr) {
  if (/s$|x$/.test(fr.split(' ')[0])) return fr;
  return fr
    .split(' ')
    .map((w, i) => (i === 0 ? (/au$/.test(w) ? `${w}x` : `${w}s`) : w))
    .join(' ');
}
function byName(a, b) {
  return a.name.localeCompare(b.name, 'fr');
}
function byTierName(a, b) {
  return (a.tier ?? 0) - (b.tier ?? 0) || byName(a, b);
}

// ---------------------------------------------------------------- Glossaire
const texteSimple = (html) => String(html || '').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const initiale = (t) => {
  const c = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^[Œœ]/, 'O').replace(/^[Ææ]/, 'A').charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};

/** Glossaire officiel du jeu (data/glossary.json, table KeywordPopups), rangé par lettre. */
const ARTISANAT = [
  ['orbe', 'Orbes', "changer la Rareté d'un objet et ses affixes"],
  ['essence', 'Essences', 'font passer un objet Magique en Rare, avec un affixe garanti'],
  ['essenceParfaite', 'Essences parfaites', "remplacent un affixe d'un objet Rare par un affixe garanti"],
  ['essenceCorrompue', 'Essences corrompues', "remplacent un affixe d'un objet Rare par un affixe garanti"],
  ['alliage', 'Alliages', "remplacent un affixe d'un objet Rare par un affixe garanti"],
  ['presage', 'Présages', 'actifs dans votre inventaire, ils changent ce que fait le prochain orbe'],
  ['os', 'Profanation', 'ajoute un Modificateur Profané, à révéler au Puits des Âmes'],
  ['qualite', 'Qualité et Châsses'],
  ['catalyseur', 'Catalyseurs', 'la Qualité des bagues, des amulettes et des joyaux'],
  ['emotion', 'Émotions liquides', "remplacent un affixe d'un joyau Rare par un affixe garanti"],
  ['flux', 'Flux', 'changent le type d\'une Résistance'],
  ['vaal', 'Objets corrompus', 'dernières améliorations, souvent risquées'],
  ['gemme', "Gemmes d'aptitude"],
];
/** Ce qu'un objet d'artisanat garantit, selon l'objet sur lequel on l'utilise : [{ sur, effets: [texte], hasard }]. */
export const garantiesDe = (o, it, lang = 'fr') => (it.garantit || []).map((g) => ({
  sur: g.sur?.[lang] || o.bases.get(g.base)?.nom[lang],
  hasard: g.mods.length > 1, // l'un d'eux
  effets: g.mods.map((id) => lignesMod(o, o.mods.get(id), null, lang).join(', ')),
}));
/** Objets d'artisanat (orbes, Essences, Présages…), communs à toutes les classes. */
export function artisanatSections(data, lang = 'fr') {
  const o = data.objets;
  const autre = lang === 'en' ? 'fr' : 'en';
  const texteMod = (id) => (o.mods.has(id) ? lignesMod(o, o.mods.get(id), null, lang).join(', ') : '');
  const items = (o?.artisanatListe || []).map((a) => ({
    ...a, name: a.nom[lang], nameEn: a.nom[autre], iconUrl: a.icone, description: a.texte[lang],
    stats: (a.garantit || []).flatMap((g) => g.mods.map(texteMod)),
  }));
  return [
    { id: 'art', depth: 1, title: "Objets d'artisanat", hint: 'ce qui sert à fabriquer et à améliorer un objet, communs à toutes les classes', items: [] },
    ...ARTISANAT.map(([genre, title, hint]) => ({ id: `art-${genre}`, depth: 2, title, hint, items: items.filter((x) => x.genre === genre) })),
  ];
}

/** Augmentations (Runes, Noyaux d'âme, Idoles…), par famille : [id, titre, précision, fin de l'identifiant du jeu ou type]. */
const AUGMENTATIONS = [
  ['mineure', 'Runes mineures', '', /^Rune.*Lesser$/],
  ['parfaite', 'Runes parfaites', '', /^Rune.*Perfect$/],
  ['majeure', 'Runes majeures', '', /^Rune(?!Special).*Greater$/],
  ['sauvegarde', 'Runes de Sauvegarde', '', /^RuneWardSpecial/],
  ['heritage', "Runes d'Héritage", "un objet Unique détruit par un Héritage d'Aldur", /^RuneOlrothsLegacy/],
  ['aldur', "Runes d'Aldur", '', /^Rune(Convert|Warping|Upgrade)/],
  ['antique', 'Runes antiques', '', /^RuneOfTheAncients/],
  ['nommee', 'Runes nommées', '', /^RuneSpecial/],
  ['normale', 'Runes', '', /^Rune/],
  ['emergente', 'Runes émergentes et sculptures', '', /^(Emergent|Carved)/],
  ['noyau', "Noyaux d'âme", '', /^(SoulCore|ThesisOf)/],
  ['idole', 'Idoles', '', /^(Talisman|Idol)/],
  ['autre', 'Regards abyssaux et autres', '', /./],
];
const ORDRE_AUGMENTATIONS = ['mineure', 'normale', 'majeure', 'parfaite', 'nommee', 'sauvegarde', 'antique', 'aldur', 'heritage', 'emergente', 'noyau', 'idole', 'autre'];
/** Runes, Noyaux d'âme et Idoles, à enchâsser dans l'équipement : communs à toutes les classes. */
export function augmentationSections(data, lang = 'fr') {
  const o = data.objets;
  const autre = lang === 'en' ? 'fr' : 'en';
  const parFamille = new Map(AUGMENTATIONS.map(([id]) => [id, []]));
  for (const a of o?.augmentationsListe || []) {
    const court = a.id.split('/').pop();
    parFamille.get(AUGMENTATIONS.find(([, , , re]) => re.test(court))[0]).push({
      ...a, name: a.nom[lang], nameEn: a.nom[autre], iconUrl: a.icone, description: '',
      stats: a.effets.flatMap((e) => [...(e.texte?.[lang] || []), ...(e.texteLie?.[lang] || [])]),
    });
  }
  return [
    { id: 'aug', depth: 1, title: 'Augmentations', hint: "les Runes, les Noyaux d'âme et les Idoles, à enchâsser dans les Châsses de l'équipement", items: [] },
    ...ORDRE_AUGMENTATIONS.map((id) => AUGMENTATIONS.find((x) => x[0] === id)).map(([id, title, hint]) => ({ id: `aug-${id}`, depth: 2, title, hint, items: parFamille.get(id) })),
  ];
}

export function glossarySections(data) {
  const termes = Object.entries(data.glossary?.entries || {})
    .map(([id, e]) => ({ id, name: e.t, nameEn: e.tEn, d: e.d, maison: e.maison, frManquant: e.frManquant, description: texteSimple(e.d) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  const out = [{ id: 'glo', depth: 1, title: 'Glossaire officiel du jeu', hint: 'les mots soulignés dans les infobulles du jeu, avec leur définition', items: [] }];
  const parLettre = new Map();
  for (const t of termes) {
    const l = initiale(t.name);
    if (!parLettre.has(l)) parLettre.set(l, []);
    parLettre.get(l).push(t);
  }
  for (const [l, items] of [...parLettre].sort((a, b) => a[0].localeCompare(b[0]))) out.push({ id: `glo-${l}`, depth: 2, title: l, items });
  return out;
}
