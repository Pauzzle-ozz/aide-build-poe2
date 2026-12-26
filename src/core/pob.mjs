// Conversion au format Path of Building PoE2 (XML <-> build), sans dépendance à Node :
// utilisée par le serveur local et par la version en ligne. La compression des codes
// de partage est faite à part (src/server/pob.mjs, ou le navigateur).
//
// Format de PoB 0.27 (PoE2 1.0), d'après PassiveSpec / SkillsTab / ItemsTab:Save de PoB :
// - <Spec> : classInternalId / ascendancyInternalId (classId = integerId de la classe, ascendClassId = rang de
//   l'ascendance dans PoB), nodes = tous les nœuds alloués (départs compris), <WeaponSet1..3 nodes>,
//   <Overrides><VariantOverride nodeId effectId/><AttributeOverride strNodes dexNodes intNodes/></Overrides>,
//   <Sockets><Socket nodeId itemId/></Sockets> (joyaux de l'arbre : emplacement « Jewel <nodeId> » de l'outil) ;
// - <Gem> : gemId = identifiant de l'objet du jeu (BaseItemTypes), variantId = GemEffects.Id, skillId ; PoB cherche
//   d'abord gemId (et ne regarde skillId que sans gemId) ;
// - <ItemSet weaponSet> et <Slot name itemId> (« Weapon 1 Swap », « Weapon 1 Set 3 », « Charm 4 »…), Châsses de Joyau
//   des équipements comprises (« Ring 1 Jewel Socket 1 », même nom dans l'outil), plus des emplacements que l'outil n'a
//   Runes tatouées de l'Artiste martial : <RuneSlot slotName runeName>.
import { XMLParser } from 'fast-xml-parser';
import { armesEnsemble, createBuild, ensembleDuSlot, newId, nombreEnsembles, nomEmplacement, normalizeBuild, SLOT_IDS, slotEnsemble } from './build-model.mjs';
import { marquerEquipementDuJeu } from './equipement.mjs';
import { chassesJoyaux, estSlotJoyau, genreChasse, noeudDuSlot, slotJoyau } from './joyaux.mjs';
import { parseItemText, itemToPobText, translateLines } from './items-text.mjs';
import { gemmeAMonstre, monstreDe, nomAvecMonstre, normaliserMonstre } from './monstres.mjs';
import { lireTexteObjet } from './items-copie.mjs';
import { finaliserObjet } from './items-model.mjs';
import { allegerEtapes, ETAPES_MAX, ETAPES_TYPE, etapesDe, extraire, vueEtape } from './etapes.mjs';
import { effetTatouage, tatouagesDuBuild } from './tatouages.mjs';
import { norm } from './text.mjs';

export { pobSourceUrl } from './pob-source.mjs';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  textNodeName: '#text',
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: false,
  isArray: (name) => ['Spec', 'SkillSet', 'Skill', 'Gem', 'Item', 'ItemSet', 'Slot', 'AttributeOverride', 'VariantOverride', 'Socket', 'RuneSlot', 'Spectre', 'BeastCompanion'].includes(name),
});

// notre identifiant de gemme = celui de PoB : préfixe + GemEffects.Id (« variantId » des exports)
const PREFIXE_GEMME = 'Metadata/Items/Gems/SkillGem';

/** Gemme d'un <Gem> de PoB : variantId, puis gemId (objet du jeu ou notre identifiant), skillId, nom. */
function gemDePob(g, data) {
  if (g.variantId && data.gemsById.has(PREFIXE_GEMME + g.variantId)) return data.gemsById.get(PREFIXE_GEMME + g.variantId);
  if (g.gemId) {
    const parId = data.gemsById.get(g.gemId);
    if (parId) return parId;
    const parObjet = data.gems.filter((x) => x.itemId === g.gemId);
    if (parObjet.length === 1) return parObjet[0];
    const memeAptitude = parObjet.find((x) => x.skillId === g.skillId);
    if (memeAptitude) return memeAptitude;
  }
  return data.gemsBySkillId.get(g.skillId) || data.gemsByName.get(norm(g.nameSpec)) || null;
}

/** Libellé d'une compétence que PoB marque comme conférée (source « Tree:<nœud> » ou « Item:… »). */
function origine(source, graph) {
  if (!source) return '';
  const m = /^Tree:(\d+)/.exec(source);
  if (m) {
    const n = graph.node(Number(m[1]));
    return n ? `Conférée par « ${n.name} »` : 'Conférée par un passif';
  }
  return 'Conférée par un objet';
}

function asText(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  return v['#text'] ?? '';
}

export function pobXmlToBuild(xml, data, { name, evolutif } = {}) {
  const doc = parser.parse(xml);
  const root = doc.PathOfBuilding2 || doc.PathOfBuilding;
  if (!root) throw new Error('Code PoB invalide (élément racine absent).');
  const { graph } = data;
  const b = createBuild({ name: name || 'Build importé' });
  const warnings = [];

  const B = root.Build || {};
  b.level = Number(B.level) || 1;

  const treeEl = root.Tree || {};
  const specs = treeEl.Spec || [];
  const spec = specs[(Number(treeEl.activeSpec) || 1) - 1] || specs[0] || {};
  const skillsEl = root.Skills || {};
  const sets = skillsEl.SkillSet || [];
  const set = sets.find((s) => String(s.id) === String(skillsEl.activeSkillSet)) || sets[0] || skillsEl;
  const itemsEl = root.Items || {};
  const itemSets = itemsEl.ItemSet || [];
  const iset = itemSets.find((s) => String(s.id) === String(itemsEl.activeItemSet)) || itemSets[0];
  let cls = graph.classes.find((c) => c.integerId === Number(spec.classInternalId)) || graph.classes.find((c) => c.id === B.className);
  if (!cls) {
    warnings.push(`Classe inconnue (${B.className}), Guerrier utilisée par défaut.`);
    cls = graph.classes.find((c) => c.id === 'Warrior') || graph.classes[0];
  }
  b.class = cls.id;
  const asc = cls.ascendancies.find((a) => a.internalId === spec.ascendancyInternalId) || cls.ascendancies.find((a) => a.id === B.ascendClassName);
  b.ascendancy = asc ? asc.id : null;
  // plusieurs configurations (« Loadouts ») : le nom de l'arbre est celui de l'une d'elles, pas celui du build
  const jeux = evolutif === false ? [] : configurations(specs, sets, itemSets);
  if (spec.title && jeux.length < 2) b.name = name || spec.title;
  if (spec.treeVersion && spec.treeVersion !== graph.tree.version) warnings.push(`Arbre exporté en version ${spec.treeVersion}, outil en version ${graph.tree.version}.`);

  const lire = (cible, parties, dire) => lireConfiguration(root, data, cible, parties, dire);
  lire(b, { spec, set, iset }, warnings);
  // codes de couleur de PoB (^7, ^xRRGGBB) retirés des notes
  b.notes = asText(root.Notes).replace(/\^x[0-9a-f]{6}|\^\d/gi, '').trim();

  // une configuration par étape de la progression : un build évolutif, ouvert sur celle qui l'était dans Path of Building
  if (jeux.length > 1) {
    const vus = new Set(warnings);
    b.etapes = jeux.slice(0, ETAPES_MAX).map((j) => {
      const { nom, niveau } = titreEtape(j.spec.title);
      const e = { id: newId(), nom };
      if (j.spec === spec && j.set === set && j.iset === iset) b.etape = e.id;
      const vue = { class: b.class, ascendancy: b.ascendancy, level: b.level, tree: createBuild().tree, skills: [], items: {} };
      const dire = [];
      lire(vue, j, dire);
      for (const w of dire) if (!vus.has(w)) vus.add(w) && warnings.push(`${nom} : ${w}`);
      return { ...e, niveau: niveau || niveauPourPoints(graph, vue), contenu: extraire(vue) };
    });
    // celle qui est ouverte garde le niveau écrit par Path of Building, sauf si son nom en dit un autre
    const ouverte = b.etapes.find((e) => e.id === b.etape);
    if (ouverte) b.level = titreEtape(spec.title).niveau || b.level;
    else b.etape = b.etapes.at(-1).id;
    if (jeux.length > ETAPES_MAX) warnings.push(`Seules les ${ETAPES_MAX} premières configurations sur ${jeux.length} ont été reprises.`);
  }
  const build = allegerEtapes(normalizeBuild(b));
  // Path of Building note l'empreinte du personnage qu'il a reçu du jeu : c'est alors son vrai équipement
  if (/^[0-9a-f]{40}$/i.test(String(root.Import?.lastCharacterHash ?? ''))) marquerEquipementDuJeu(build);
  return { build, warnings };
}

/** Les configurations (« Loadouts ») d'un build de PoB : même titre pour l'arbre, les gemmes et l'équipement, comme dans PoB (Build.lua). */
function configurations(specs, sets, itemSets) {
  if (specs.length < 2) return [];
  const de = (liste, titre) => (liste.length === 1 ? liste[0] : liste.find((x) => (x.title || 'Default') === titre));
  return specs.map((spec) => ({ spec, set: de(sets, spec.title || 'Default'), iset: de(itemSets, spec.title || 'Default') })).filter((j) => j.set && j.iset);
}

const ROMAINS = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
/** « Acte 3 - niveau 45 » → { nom: 'Acte 3', niveau: 45 } ; « Act 2 » → niveau de la fin de cet acte ; niveau null si le titre n'en dit rien. */
export function titreEtape(titre) {
  const t = String(titre || '').replace(/\{[\w,]+\}/g, '').replace(/\^x[0-9a-f]{6}|\^\d/gi, '').trim();
  const dit = /[\s,(-]*\b(?:niveau|niv\.?|level|lvl|lv)\s*\.?\s*(\d{1,3})\)?/i.exec(t);
  const acte = /\bacte?\s*([1-6]|vi|iv|v|i{1,3})\b/i.exec(t)?.[1];
  const numero = acte && (Number(acte) || ROMAINS[acte.toLowerCase()]);
  const nom = (dit ? t.replace(dit[0], '').trim() : t) || (dit ? `Niveau ${dit[1]}` : 'Étape');
  return { nom, niveau: dit ? Math.min(100, Math.max(1, Number(dit[1]))) : numero ? ETAPES_TYPE[numero - 1].niveau : null };
}

/** Le plus bas niveau qui paie les passifs de cet arbre. */
function niveauPourPoints(graph, vue) {
  const { passive } = graph.pointsUsed(vue);
  for (let n = 1; n < 100; n++) if (graph.pointsAvailable(vue, n).passive >= passive) return n;
  return 100;
}

/** Lit un arbre, un jeu de gemmes et un jeu d'objets de Path of Building dans `b` (classe et ascendance déjà connues). */
function lireConfiguration(root, data, b, { spec, set, iset }, warnings) {
  const { graph } = data;
  const B = root.Build || {};
  // --- Arbre
  const ids = String(spec.nodes || '').split(',').map(Number).filter(Boolean);
  const modes = new Map();
  for (const m of [1, 2, 3]) {
    const list = String(spec[`WeaponSet${m}`]?.nodes || '').split(',').map(Number).filter(Boolean);
    b.tree[`weaponSet${m}`] = list;
    for (const id of list) modes.set(id, m);
  }
  const inconnus = ids.filter((id) => !graph.node(id));
  b.tree.nodes = ids.filter((id) => graph.isAllocatable(graph.node(id), b, modes.get(id) || 0));
  const ov = spec.Overrides?.AttributeOverride?.[0];
  if (ov) {
    for (const [k, attr] of [['strNodes', 'Strength'], ['dexNodes', 'Dexterity'], ['intNodes', 'Intelligence']]) {
      for (const id of String(ov[k] || '').split(',').map(Number).filter(Boolean)) b.tree.attributes[id] = attr;
    }
  }
  for (const v of spec.Overrides?.VariantOverride || []) {
    const id = Number(v.nodeId);
    if (id && v.effectId != null && v.effectId !== '') b.tree.variants[id] = Number(v.effectId);
  }

  // --- Gemmes
  const skillList = set?.Skill || [];
  const reserves = [];
  for (const s of skillList) {
    const gems = [];
    for (const g of s.Gem || []) {
      const gd = gemDePob(g, data);
      if (!gd) {
        warnings.push(`Gemme inconnue ignorée : ${g.nameSpec || g.gemId}`);
        continue;
      }
      const gem = { gemId: gd.id, level: Number(g.level) || 20, quality: Number(g.quality) || 0, enabled: g.enabled !== 'false' };
      // monstre capturé : celui de la gemme, sinon le premier de la liste de Path of Building, qu'il prend lui-même
      const sorte = gemmeAMonstre(gd.id);
      if (sorte) gem.monstre = [g.skillMinion, B[sorte.genre === 'spectre' ? 'Spectre' : 'BeastCompanion']?.[0]?.id].find((id) => data.monstres?.has(id));
      normaliserMonstre(gem);
      gems.push(gem);
    }
    if (!gems.length) continue;
    const groupe = { id: newId(), label: s.label || origine(s.source, graph), enabled: s.enabled !== 'false', gems };
    // set1 à set3 : Ensembles d'armes de l'aptitude (absent = tous ; sans set3, écrit avant qu'il existe)
    const utilise = [1, 2, 3].filter((n) => (n === 3 && s.set3 === undefined ? s.set1 !== 'false' && s.set2 !== 'false' : s[`set${n}`] !== 'false'));
    reserves.push([groupe, utilise]);
    b.skills.push(groupe);
  }

  // --- Objets
  const itemById = {};
  for (const it of root.Items?.Item || []) itemById[it.id] = it;
  const horsOutil = [];
  // joyaux de l'arbre, puis équipement
  const joyaux = (spec.Sockets?.Socket || []).map((x) => ({ name: slotJoyau(x.nodeId), itemId: x.itemId }));
  for (const slot of [...joyaux, ...(iset?.Slot || [])]) {
    if (!Number(slot.itemId)) continue;
    const raw = itemById[slot.itemId];
    if (!raw) continue;
    if (!SLOT_IDS.includes(slot.name) && !(noeudDuSlot(slot.name) ? genreChasse(graph.node(noeudDuSlot(slot.name))) : estSlotJoyau(slot.name))) {
      horsOutil.push(slot.name);
      continue;
    }
    const lu = lireObjet(asText(raw), data, { variant: raw.variant, variantAlt: raw.variantAlt, variantAlt2: raw.variantAlt2, variantAlt3: raw.variantAlt3 });
    b.items[slot.name] = lu.objet;
    if (lu.inconnues?.length) warnings.push(`${nomEmplacement(slot.name, { graph, build: b })} : ${lu.inconnues.length} ligne(s) non reconnue(s), gardée(s) telle(s) quelle(s) (${lu.inconnues.slice(0, 2).join(' ; ')}${lu.inconnues.length > 2 ? '…' : ''}).`);
  }
  if (horsOutil.length) warnings.push(`${horsOutil.length} objet(s) ignoré(s), emplacement pas encore géré par l'outil : ${horsOutil.join(', ')}.`);
  verifierImport(b, data, { inconnus, warnings });
  const nb = nombreEnsembles(b, graph);
  for (const [groupe, utilise] of reserves) {
    const ici = utilise.filter((n) => n <= nb);
    if (ici.length && ici.length < nb) groupe.ensembles = ici;
  }
  // le même objet dans tous les ensembles : une arme verrouillée, pas des copies
  const parSlot = Object.fromEntries((iset?.Slot || []).map((s) => [s.name, Number(s.itemId) || 0]));
  const partagees = armesEnsemble(1).filter((s) => parSlot[s] && b.items[s] && [2, 3].slice(0, nb - 1).every((n) => parSlot[slotEnsemble(s, n)] === parSlot[s]));
  if (partagees.length) b.armesPartagees = partagees;
  const runes = (iset?.RuneSlot || []).filter((r) => r.runeName && r.runeName !== 'None');
  const refusees = [];
  for (const { slotName, runeName } of runes) {
    const aug = data.objets?.augmentationsListe.find((a) => norm(a.nom.en) === norm(runeName));
    if (effetTatouage(data.objets, aug, slotName)) (b.tatouages ||= {})[slotName] = aug.id;
    else refusees.push(`${slotName} : ${runeName}`);
  }
  if (refusees.length) warnings.push(`Rune(s) tatouée(s) ignorée(s), inconnue(s) de l'outil : ${refusees.join(', ')}.`);
}

/**
 * Fin d'un import, une fois les objets en place : l'arbre se vérifie avec les joyaux (certains uniques attribuent des
 * passifs sans lien, ou depuis un autre départ), et ce qui n'a pas pu être repris est signalé.
 * inconnus : passifs que l'arbre ne connaît pas. Partagé avec personnage-poe.mjs.
 */
export function verifierImport(b, data, { inconnus = [], warnings }) {
  const { graph } = data;
  const { dropped } = graph.sanitize(b);
  const perdus = new Set([...inconnus, ...dropped]);
  if (perdus.size) warnings.push(`${perdus.size} nœud(s) de l'arbre non reconnus ou déconnectés ont été ignorés (version d'arbre différente ?).`);
  if (data.objets) for (const c of chassesJoyaux(b, data)) if (c.item && !c.actif) warnings.push(`${nomEmplacement(c.slot, { graph, build: b })} : « ${c.item.name} » ne compte pas. ${c.raison}`);
}

/**
 * Construit un objet de notre modèle à partir d'un texte (copie du jeu ou Path of Building) : objet 1.0 en
 * structure quand la base est reconnue, sinon ancien modèle (lignes de texte traduites).
 */
export function itemFromText(text, data, opts = {}) {
  return lireObjet(text, data, opts).objet;
}

/** Comme itemFromText, avec les lignes non reconnues (objet 1.0) : { objet, inconnues }. */
function lireObjet(text, data, opts = {}) {
  if (data.objets) {
    try {
      const r = lireTexteObjet(data.objets, text, { variante: opts.variant ? [opts.variant, opts.variantAlt, opts.variantAlt2, opts.variantAlt3].filter(Boolean) : null });
      return { objet: r.objet, inconnues: r.inconnues || [] };
    } catch {
      // base inconnue (objet d'une ancienne version…) : lecture en lignes de texte ci-dessous
    }
  }
  return { objet: ancienObjet(text, data, opts), inconnues: [] };
}

function ancienObjet(text, data, opts) {
  const p = parseItemText(text, opts);
  const item = { rarity: p.rarity, nameEn: p.name, baseEn: p.base, implicits: p.implicits, explicits: p.explicits, quality: p.quality, corrupted: p.corrupted };
  const u = p.rarity === 'UNIQUE' ? data.uniquesByName.get(norm(p.name)) : null;
  const base = data.basesByName.get(norm(p.base)) || (u && data.basesByName.get(norm(u.base)));
  item.name = u ? u.name : p.rarity === 'RARE' ? p.name : base?.name || p.name;
  item.base = base?.name || u?.base || p.base;
  if (u) {
    item.uniqueId = u.id;
    item.iconUrl = u.iconUrl;
  } else if (base) {
    item.baseId = base.id;
    item.iconUrl = base.iconUrl;
  }
  item.implicitsFr = translateLines(p.implicits, data.translations);
  item.explicitsFr = translateLines(p.explicits, data.translations);
  return item;
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** @param options { ensemble : Ensemble d'armes tenu à l'ouverture dans PoB } */
export function buildToPobXml(build, data, { ensemble = 1 } = {}) {
  const { graph } = data;
  const cls = graph.classById[build.class];
  const asc = build.ascendancy ? graph.ascById[build.ascendancy] : null;
  // PoB 0.27 range les classes par integerId et les ascendances dans son ordre (index de tree.json)
  const ascIndex = asc ? asc.index ?? cls.ascendancies.findIndex((a) => a.id === asc.id) + 1 : 0;
  // build évolutif : une configuration (« Loadout ») par étape, que PoB reconnaît à leur titre commun
  const etapes = etapesDe(build).map((e) => ({ titre: `${e.nom} - niveau ${e.niveau}`, ouverte: e.ouverte, vue: vueEtape(build, e.id) }));
  if (!etapes.length) etapes.push({ titre: null, ouverte: true, vue: build });
  const active = etapes.findIndex((e) => e.ouverte) + 1;

  // monstres des Spectres et des Compagnons : Path of Building en tient aussi la liste
  const captures = [...new Map(etapes.flatMap((e) => e.vue.skills).flatMap((s) => s.gems).filter((g) => monstreDe(data, g))
    .map((g) => [gemmeAMonstre(g.gemId).genre === 'spectre' ? 'Spectre' : 'BeastCompanion', g.monstre]).map((x) => [x.join(), x])).values()];

  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push('<PathOfBuilding2>');
  out.push(`  <Build level="${build.level}" targetVersion="0_1" className="${esc(cls?.id)}" ascendClassName="${esc(asc?.id || 'None')}" mainSocketGroup="1" viewMode="TREE" characterLevelAutoMode="false"${captures.length ? '>' : '/>'}`);
  if (captures.length) {
    for (const [el, id] of captures) out.push(`    <${el} id="${esc(id)}"/>`);
    out.push('  </Build>');
  }
  const arbres = [];
  const jeuxGemmes = [];
  const objets = [];
  const jeuxObjets = [];
  let dernier = 0; // numéro du dernier objet écrit
  etapes.forEach(({ titre, vue }, i) => {
    const r = ecrireConfiguration(vue, data, { titre, id: i + 1, cls, asc, ascIndex, ensemble, dernier });
    arbres.push(...r.arbre);
    jeuxGemmes.push(...r.gemmes);
    objets.push(...r.objets);
    jeuxObjets.push(...r.equipement);
    dernier = r.dernier;
  });
  out.push(`  <Tree activeSpec="${active}">`, ...arbres, '  </Tree>');
  out.push(`  <Skills activeSkillSet="${active}" defaultGemLevel="normalMaximum" defaultGemQuality="0">`, ...jeuxGemmes, '  </Skills>');
  out.push(`  <Items activeItemSet="${active}" weaponSet="${ensemble}">`, ...objets, ...jeuxObjets, '  </Items>');
  out.push(`  <Notes>${esc([build.notes, ...etapesDe(build).filter((e) => e.note).map((e) => `${e.nom}\n${e.note}`)].filter(Boolean).join('\n\n'))}</Notes>`);
  out.push('</PathOfBuilding2>');
  return out.join('\n');
}

/** Un arbre, un jeu de gemmes et un jeu d'objets au format de Path of Building. dernier : numéro du dernier objet déjà écrit. */
function ecrireConfiguration(build, data, { titre, id, cls, asc, ascIndex, ensemble, dernier }) {
  const { graph } = data;
  const nodes = [...graph.startNodes(build), ...build.tree.nodes];
  const attrs = { Strength: [], Dexterity: [], Intelligence: [] };
  for (const [n, a] of Object.entries(build.tree.attributes || {})) if (attrs[a] && build.tree.nodes.includes(Number(n))) attrs[a].push(n);
  const commun = titre ? ` title="${esc(titre)}"` : '';
  let out = [];
  const arbre = out;
  out.push(`    <Spec title="${esc(titre || build.name)}" treeVersion="${graph.tree.version}" classId="${cls?.integerId ?? 0}" ascendClassId="${ascIndex}" classInternalId="${cls?.integerId ?? 0}" ascendancyInternalId="${esc(asc?.internalId || '')}" secondaryAscendClassId="0" nodes="${nodes.join(',')}" masteryEffects="">`);
  if (build.tree.weaponSet1?.length) out.push(`      <WeaponSet1 nodes="${build.tree.weaponSet1.join(',')}"/>`);
  if (build.tree.weaponSet2?.length) out.push(`      <WeaponSet2 nodes="${build.tree.weaponSet2.join(',')}"/>`);
  if (build.tree.weaponSet3?.length) out.push(`      <WeaponSet3 nodes="${build.tree.weaponSet3.join(',')}"/>`);
  // les objets sont numérotés ici, dans l'ordre où ils sont écrits plus bas
  const numeros = new Map([...SLOT_IDS, ...Object.keys(build.items).filter(estSlotJoyau)].filter((s) => build.items[s]).map((s, i) => [s, dernier + i + 1]));
  // une arme verrouillée à tous les Ensembles d'armes est un seul objet, dans plusieurs emplacements
  for (const s of numeros.keys()) if (ensembleDuSlot(s) > 1 && build.armesPartagees?.includes(slotEnsemble(s, 1)) && numeros.has(slotEnsemble(s, 1))) numeros.set(s, numeros.get(slotEnsemble(s, 1)));
  const joyaux = [...numeros].filter(([s]) => noeudDuSlot(s));
  out.push(joyaux.length ? '      <Sockets>' : '      <Sockets/>');
  for (const [s, n] of joyaux) out.push(`        <Socket nodeId="${noeudDuSlot(s)}" itemId="${n}"/>`);
  if (joyaux.length) out.push('      </Sockets>');
  out.push('      <Overrides>');
  for (const [id, effectId] of Object.entries(build.tree.variants || {})) {
    if (build.tree.nodes.includes(Number(id)) && effectId != null) out.push(`        <VariantOverride nodeId="${id}" effectId="${effectId}"/>`);
  }
  out.push(`        <AttributeOverride strNodes="${attrs.Strength.join(',')}" dexNodes="${attrs.Dexterity.join(',')}" intNodes="${attrs.Intelligence.join(',')}"/>`);
  out.push('      </Overrides>');
  out.push('    </Spec>');
  const gemmes = (out = []);
  out.push(`    <SkillSet id="${id}"${commun}>`);
  for (const s of build.skills) {
    const sets = s.ensembles?.length ? [1, 2, 3].map((n) => ` set${n}="${s.ensembles.includes(n)}"`).join('') : '';
    out.push(`      <Skill enabled="${s.enabled !== false}" includeInFullDPS="false" label="${esc(s.label || '')}" mainActiveSkill="1" mainActiveSkillCalcs="1"${sets}>`);
    for (const g of s.gems) {
      const gd = data.gemsById.get(g.gemId);
      if (!gd) continue;
      const monstre = monstreDe(data, g);
      const nom = nomAvecMonstre(data, g, 'en') || gd.nameEn;
      out.push(`        <Gem nameSpec="${esc(nom)}"${monstre ? ` skillMinion="${esc(monstre.id)}" skillMinionCalcs="${esc(monstre.id)}"` : ''} skillId="${esc(gd.skillId)}" gemId="${esc(gd.itemId || gd.id)}" variantId="${esc(gd.id.replace(PREFIXE_GEMME, ''))}" level="${g.level ?? 20}" quality="${g.quality ?? 0}" enabled="${g.enabled !== false}" enableGlobal1="true" enableGlobal2="true" count="1"/>`);
    }
    out.push('      </Skill>');
  }
  out.push('    </SkillSet>');
  const objets = (out = []);
  const slots = [];
  const ecrits = new Set();
  for (const [slot, n] of numeros) {
    // textes refaits : ceux enregistrés avec le build datent parfois d'une ancienne version de l'outil
    if (!ecrits.has(n)) out.push(`    <Item id="${n}">${esc(itemToPobText(data.objets ? finaliserObjet(data.objets, { ...build.items[slot] }) : build.items[slot]))}</Item>`);
    ecrits.add(n);
    // les joyaux de l'arbre sont dans <Sockets>
    if (!noeudDuSlot(slot)) slots.push(`      <Slot name="${esc(slot)}" itemId="${n}"/>`);
  }
  const equipement = (out = []);
  out.push(`    <ItemSet id="${id}"${commun || ' title="Default"'} weaponSet="${ensemble}">`);
  out.push(...slots);
  if (data.objets) for (const { chasse, aug } of tatouagesDuBuild(build, data.objets)) out.push(`      <RuneSlot slotName="${esc(chasse.id)}" runeName="${esc(aug.nom.en)}"/>`);
  out.push('    </ItemSet>');
  return { arbre, gemmes, objets, equipement, dernier: Math.max(dernier, ...numeros.values()) };
}
