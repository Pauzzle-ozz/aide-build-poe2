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

export function pobXmlToBuild(xml, data, { name } = {}) {
  const doc = parser.parse(xml);
  const root = doc.PathOfBuilding2 || doc.PathOfBuilding;
  if (!root) throw new Error('Code PoB invalide (élément racine absent).');
  const { graph } = data;
  const b = createBuild({ name: name || 'Build importé' });
  const warnings = [];

  const B = root.Build || {};
  b.level = Number(B.level) || 1;

  // --- Arbre
  const treeEl = root.Tree || {};
  const specs = treeEl.Spec || [];
  const spec = specs[(Number(treeEl.activeSpec) || 1) - 1] || specs[0] || {};
  let cls = graph.classes.find((c) => c.integerId === Number(spec.classInternalId)) || graph.classes.find((c) => c.id === B.className);
  if (!cls) {
    warnings.push(`Classe inconnue (${B.className}), Guerrier utilisée par défaut.`);
    cls = graph.classes.find((c) => c.id === 'Warrior') || graph.classes[0];
  }
  b.class = cls.id;
  const asc = cls.ascendancies.find((a) => a.internalId === spec.ascendancyInternalId) || cls.ascendancies.find((a) => a.id === B.ascendClassName);
  b.ascendancy = asc ? asc.id : null;
  if (spec.title) b.name = name || spec.title;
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
  if (spec.treeVersion && spec.treeVersion !== graph.tree.version) warnings.push(`Arbre exporté en version ${spec.treeVersion}, outil en version ${graph.tree.version}.`);

  // --- Gemmes
  const skillsEl = root.Skills || {};
  const sets = skillsEl.SkillSet || [];
  const set = sets.find((s) => String(s.id) === String(skillsEl.activeSkillSet)) || sets[0];
  const skillList = set ? set.Skill || [] : skillsEl.Skill || [];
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
  const itemsEl = root.Items || {};
  const itemById = {};
  for (const it of itemsEl.Item || []) itemById[it.id] = it;
  const itemSets = itemsEl.ItemSet || [];
  const iset = itemSets.find((s) => String(s.id) === String(itemsEl.activeItemSet)) || itemSets[0];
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
  // codes de couleur de PoB (^7, ^xRRGGBB) retirés des notes
  b.notes = asText(root.Notes).replace(/\^x[0-9a-f]{6}|\^\d/gi, '').trim();
  const build = normalizeBuild(b);
  // Path of Building note l'empreinte du personnage qu'il a reçu du jeu : c'est alors son vrai équipement
  if (/^[0-9a-f]{40}$/i.test(String(root.Import?.lastCharacterHash ?? ''))) marquerEquipementDuJeu(build);
  return { build, warnings };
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
  const nodes = [...graph.startNodes(build), ...build.tree.nodes];
  const attrs = { Strength: [], Dexterity: [], Intelligence: [] };
  for (const [id, a] of Object.entries(build.tree.attributes || {})) if (attrs[a] && build.tree.nodes.includes(Number(id))) attrs[a].push(id);

  // monstres des Spectres et des Compagnons : Path of Building en tient aussi la liste
  const captures = [...new Map(build.skills.flatMap((s) => s.gems).filter((g) => monstreDe(data, g))
    .map((g) => [gemmeAMonstre(g.gemId).genre === 'spectre' ? 'Spectre' : 'BeastCompanion', g.monstre]).map((x) => [x.join(), x])).values()];

  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8"?>');
  out.push('<PathOfBuilding2>');
  out.push(`  <Build level="${build.level}" targetVersion="0_1" className="${esc(cls?.id)}" ascendClassName="${esc(asc?.id || 'None')}" mainSocketGroup="1" viewMode="TREE" characterLevelAutoMode="false"${captures.length ? '>' : '/>'}`);
  if (captures.length) {
    for (const [el, id] of captures) out.push(`    <${el} id="${esc(id)}"/>`);
    out.push('  </Build>');
  }
  out.push(`  <Tree activeSpec="1">`);
  out.push(`    <Spec title="${esc(build.name)}" treeVersion="${graph.tree.version}" classId="${cls?.integerId ?? 0}" ascendClassId="${ascIndex}" classInternalId="${cls?.integerId ?? 0}" ascendancyInternalId="${esc(asc?.internalId || '')}" secondaryAscendClassId="0" nodes="${nodes.join(',')}" masteryEffects="">`);
  if (build.tree.weaponSet1?.length) out.push(`      <WeaponSet1 nodes="${build.tree.weaponSet1.join(',')}"/>`);
  if (build.tree.weaponSet2?.length) out.push(`      <WeaponSet2 nodes="${build.tree.weaponSet2.join(',')}"/>`);
  if (build.tree.weaponSet3?.length) out.push(`      <WeaponSet3 nodes="${build.tree.weaponSet3.join(',')}"/>`);
  // les objets sont numérotés ici, dans l'ordre où ils sont écrits plus bas
  const numeros = new Map([...SLOT_IDS, ...Object.keys(build.items).filter(estSlotJoyau)].filter((s) => build.items[s]).map((s, i) => [s, i + 1]));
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
  out.push('  </Tree>');
  out.push('  <Skills activeSkillSet="1" defaultGemLevel="normalMaximum" defaultGemQuality="0">');
  out.push('    <SkillSet id="1">');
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
  out.push('  </Skills>');
  out.push(`  <Items activeItemSet="1" weaponSet="${ensemble}">`);
  const slots = [];
  const ecrits = new Set();
  for (const [slot, n] of numeros) {
    // textes refaits : ceux enregistrés avec le build datent parfois d'une ancienne version de l'outil
    if (!ecrits.has(n)) out.push(`    <Item id="${n}">${esc(itemToPobText(data.objets ? finaliserObjet(data.objets, { ...build.items[slot] }) : build.items[slot]))}</Item>`);
    ecrits.add(n);
    // les joyaux de l'arbre sont dans <Sockets>
    if (!noeudDuSlot(slot)) slots.push(`      <Slot name="${esc(slot)}" itemId="${n}"/>`);
  }
  out.push(`    <ItemSet id="1" title="Default" weaponSet="${ensemble}">`);
  out.push(...slots);
  if (data.objets) for (const { chasse, aug } of tatouagesDuBuild(build, data.objets)) out.push(`      <RuneSlot slotName="${esc(chasse.id)}" runeName="${esc(aug.nom.en)}"/>`);
  out.push('    </ItemSet>');
  out.push('  </Items>');
  out.push(`  <Notes>${esc(build.notes || '')}</Notes>`);
  out.push('</PathOfBuilding2>');
  return out.join('\n');
}
