// Opérations de modification d'un build (utilisées par l'interface ET par Claude via MCP,
// sur le serveur local comme dans le navigateur pour la version en ligne).
// Chaque opération accepte des noms FR ou EN (ou des identifiants).
import { accorderArmes, ensembleDuSlot, newId, nombreEnsembles, nomEmplacement, SLOT_IDS, SLOT_LABEL, slotEnsemble, unlockedSlots, WEAPON_SLOTS } from './build-model.mjs';
import { avecMonstre, nomAvecMonstre } from './monstres.mjs';
import { CHASSES_CORPS, effetTatouage, runesTatouables } from './tatouages.mjs';
import { translateLines } from './items-text.mjs';
import { armesParEnsemble, checkSkills, isSupportGem } from './gems-logic.mjs';
import { norm, matchScore } from './text.mjs';
import { itemFromText } from './pob.mjs';
import { casesEnPlus, restrictionSecondaire } from './combinaisons.mjs';
import { talentDeLigne } from './instillation.mjs';
import { creerObjet, instillablesMax, trouverBase, trouverUnique, emplacementsBase, emplacementDeBase } from './items-model.mjs';
import { lireTexteObjet, modsDepuisLignes } from './items-copie.mjs';
import { equipementVerrouille, slotVerrouille } from './equipement.mjs';
import { estEssai } from './essai-id.mjs';
import { ajouterEtape, changerEtape, estEvolutif, ouvrirEtape, pourChaqueEtape, reprendrePrecedente, supprimerEtape } from './etapes.mjs';
import { gemmePourNiveau, preparerEtapes } from './etapes-preparer.mjs';
import { CLASSE_JOYAU, chasseDuSlot, chassesJoyaux, estSlotJoyau, genreChasse, noeudDuSlot, refusJoyau, slotJoyau } from './joyaux.mjs';

const ATTR_ALIASES = {
  strength: 'Strength', force: 'Strength', str: 'Strength', for: 'Strength',
  dexterity: 'Dexterity', dexterite: 'Dexterity', dex: 'Dexterity',
  intelligence: 'Intelligence', int: 'Intelligence',
};

const SLOT_ALIASES = {
  arme: 'Weapon 1', 'arme principale': 'Weapon 1', 'main principale': 'Weapon 1', weapon: 'Weapon 1',
  'main secondaire': 'Weapon 2', bouclier: 'Weapon 2', offhand: 'Weapon 2', 'arme secondaire': 'Weapon 2', carquois: 'Weapon 2', focaliseur: 'Weapon 2',
  casque: 'Helmet', helmet: 'Helmet', 'armure de torse': 'Body Armour', torse: 'Body Armour', armure: 'Body Armour', body: 'Body Armour',
  gants: 'Gloves', gloves: 'Gloves', bottes: 'Boots', boots: 'Boots', amulette: 'Amulet', amulet: 'Amulet',
  'anneau gauche': 'Ring 1', anneau: 'Ring 1', bague: 'Ring 1', 'bague gauche': 'Ring 1', 'bague 1': 'Ring 1', 'bague droite': 'Ring 2', 'bague 2': 'Ring 2', 'anneau 1': 'Ring 1', ring: 'Ring 1', 'anneau droit': 'Ring 2', 'anneau 2': 'Ring 2',
  ceinture: 'Belt', belt: 'Belt', 'flacon de vie': 'Flask 1', 'flacon 1': 'Flask 1', 'flacon de mana': 'Flask 2', 'flacon 2': 'Flask 2',
  'charme 1': 'Charm 1', charme: 'Charm 1', 'charme 2': 'Charm 2', 'charme 3': 'Charm 3', 'charme 4': 'Charm 4', 'charme 5': 'Charm 5', 'charme 6': 'Charm 6',
  'bague 3': 'Ring 3', 'anneau 3': 'Ring 3', 'troisieme bague': 'Ring 3',
  'arme principale 2': 'Weapon 1 Swap', 'main secondaire 2': 'Weapon 2 Swap', 'arme principale 3': 'Weapon 1 Set 3', 'main secondaire 3': 'Weapon 2 Set 3',
  'arme principale ensemble 2': 'Weapon 1 Swap', 'main secondaire ensemble 2': 'Weapon 2 Swap',
  'arme principale ensemble 3': 'Weapon 1 Set 3', 'main secondaire ensemble 3': 'Weapon 2 Set 3',
  'piece de prospero': "Prospero's Coin 1", 'piece de prospero 1': "Prospero's Coin 1", 'piece de prospero 2': "Prospero's Coin 2",
  'bras transcendant': 'Arm 1', 'jambe transcendante': 'Leg 1',
  "arme de l'ecuyer": 'Squire Weapon 1', "bouclier de l'ecuyer": 'Squire Weapon 2', "armure de l'ecuyer": 'Squire Body Armour',
};

export function resolveSlot(slot) {
  if (!slot) throw new Error('Emplacement manquant');
  if (SLOT_IDS.includes(slot)) return slot;
  // « Arme principale (Ensemble d'armes n°2) » ou « … II » → « arme principale ensemble 2 »
  const n = norm(slot).replace(/[()]/g, ' ').replace(/ensemble d'armes/g, 'ensemble').replace(/\bn°\s*/g, '').replace(/\biii\b/g, '3').replace(/\bii\b/g, '2').replace(/\bi\b/g, '1').replace(/\s+/g, ' ').trim();
  const hit = SLOT_IDS.find((s) => norm(s) === n) || SLOT_ALIASES[n] || SLOT_IDS.find((s) => norm(SLOT_LABEL[s]) === n);
  if (!hit) throw new Error(`Emplacement inconnu « ${slot} ». Valides : ${SLOT_IDS.map((s) => `${s} (${SLOT_LABEL[s]})`).join(', ')}`);
  return hit;
}

/**
 * Châsse de Joyau demandée : « Jewel 12345 », « Joyau 12345 », l'identifiant du nœud, « Ring 1 Jewel Socket 1 », ou
 * « joyau » tout court : la première Châsse attribuée et libre où il peut aller. null si ce n'en est pas une.
 */
function resolveChasse(data, build, slot, item = null) {
  const t = String(slot ?? '').trim();
  if (estSlotJoyau(t)) return t;
  const id = Number(/^(?:(?:ch[aâ]sse(?: de joyau)?|joyau|jewel(?: socket)?)\s*(?:n°\s*)?)?(\d+)$/i.exec(t)?.[1]);
  if (id) {
    if (!genreChasse(data.graph.node(id))) throw new Error(`Le nœud ${id} n'est pas une Châsse de Joyau.`);
    return slotJoyau(id);
  }
  if (!/^(joyau|jewel|ch[aâ]sse de joyau|jewel socket)$/i.test(t)) return null;
  const ouvertes = chassesJoyaux(build, data).filter((c) => c.ouverte);
  const libre = ouvertes.find((c) => !c.item && (!item || !refusJoyau(data.objets, c, item)));
  if (!libre) throw new Error(ouvertes.length ? `Aucune Châsse de Joyau libre pour ce joyau. Châsses : ${ouvertes.map((c) => `${c.slot} (${c.item ? c.item.name : 'vide'})`).join(', ')}.` : "Aucune Châsse de Joyau attribuée : attribuez-en une dans l'arbre d'abord.");
  return libre.slot;
}

/** Après un changement de joyau : un unique qui tenait des passifs (Double personnalité…) n'est plus là → ils tombent. */
function verifierArbre(data, build, avant, result) {
  const { graph } = data;
  const etat = (b) => {
    const e = graph._joyaux(b, graph.allocatedSet(b));
    return e ? JSON.stringify([e.departs, [...e.libres]]) : '';
  };
  if (etat({ ...build, items: avant }) === etat(build)) return;
  const { dropped } = graph.sanitize(build);
  if (!dropped.length) return;
  result.dropped = dropped.length;
  (result.warnings ||= []).push(`${dropped.length} passif${dropped.length > 1 ? 's' : ''} retiré${dropped.length > 1 ? 's' : ''} : ils tenaient grâce au joyau remplacé.`);
}

export function resolveClass(data, ref) {
  const n = norm(ref);
  for (const c of data.graph.classes) {
    if (norm(c.id) === n || norm(c.name) === n || norm(c.nameEn) === n) return { cls: c, asc: null };
    for (const a of c.ascendancies) {
      if (norm(a.id) === n || norm(a.name) === n || norm(a.nameEn) === n) return { cls: c, asc: a };
    }
  }
  throw new Error(`Classe ou ascendance inconnue : ${ref}. Classes : ${data.graph.classes.map((c) => `${c.name} (${c.nameEn})`).join(', ')}`);
}

/** Ensemble d'armes demandé : 0 = arbre commun, 1 à 3 (accepte aussi « I », « II », « III », « n°2 »). */
export function resolveWeaponSet(v) {
  if (v === undefined || v === null || v === '' || v === false) return 0;
  const t = String(v).trim().toUpperCase().replace(/^(N°|NO|ENSEMBLE|SET)\s*/, '');
  const m = { 0: 0, 1: 1, 2: 2, 3: 3, I: 1, II: 2, III: 3, COMMUN: 0 }[t];
  if (m === undefined) throw new Error(`Ensemble d'armes inconnu : ${v} (1, 2 ou 3 ; rien = arbre commun).`);
  return m;
}

/** Trouve un nœud de l'arbre par id ou par nom (FR/EN, nom propre à la classe compris), le plus proche du build */
export function resolveNode(data, build, ref, mode = 0) {
  const { graph } = data;
  if (typeof ref === 'number' || /^\d+$/.test(String(ref).trim())) {
    const n = graph.node(Number(ref));
    if (!n) throw new Error(`Nœud inconnu : ${ref}`);
    return n;
  }
  const key = norm(ref);
  // mode 'any' : tout passif attribuable, en commun ou en Ensemble d'armes (recherche, détails)
  const allocatable = (n) => (mode === 'any' ? [0, 1].some((m) => graph.isAllocatable(n, build, graph.modeFor(n, build, m))) : graph.isAllocatable(n, build, graph.modeFor(n, build, mode)));
  const ok = (n) => allocatable(n) && graph.isShown(n, build);
  const labels = (n) => [graph.nodeLabel(n, build, 'fr'), graph.nodeLabel(n, build, 'en')];
  let cands = (data.nodesByName.get(key) || []).filter(ok);
  // le nom affiché pour cette classe d'abord (un nœud commutable change de nom selon la classe)
  const exact = cands.filter((n) => labels(n).some((l) => norm(l) === key));
  if (exact.length) cands = exact;
  if (!cands.length) {
    const all = Object.values(graph.nodes).filter((n) => (n.type !== 'normal' || n.isQuestReward) && ok(n));
    const scored = all.map((n) => [matchScore(ref, ...labels(n)), n]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]);
    if (!scored.length) throw new Error(`Aucun passif nommé « ${ref} » (cherchez avec rechercher_passifs).`);
    const best = scored[0][0];
    cands = scored.filter(([s]) => s === best).map(([, n]) => n);
    const names = new Set(cands.map((n) => graph.nodeLabel(n, build)));
    if (names.size > 1) {
      throw new Error(`« ${ref} » est ambigu : ${[...names].slice(0, 10).join(', ')}. Précisez le nom exact ou l'identifiant.`);
    }
  }
  if (cands.length === 1) return cands[0];
  const dist = graph.distances(build, mode === 'any' ? 0 : mode);
  cands.sort((a, b) => (dist.get(a.id) ?? 1e9) - (dist.get(b.id) ?? 1e9));
  return cands[0];
}

/** Variante d'un nœud à variantes : identifiant d'effet, numéro (1, 2…) ou nom FR / EN. */
export function resolveVariant(node, ref) {
  const list = node.variants || [];
  if (!list.length) throw new Error(`« ${node.name} » n'a pas de variantes.`);
  const choix = () => list.map((v, i) => `${i + 1}. ${v.name}${v.nameEn && v.nameEn !== v.name ? ` (${v.nameEn})` : ''} [${v.effectId}]`).join(' ; ');
  const s = String(ref ?? '').trim();
  if (/^\d+$/.test(s)) {
    const byId = list.find((v) => v.effectId === Number(s));
    if (byId) return byId;
    if (Number(s) >= 1 && Number(s) <= list.length) return list[Number(s) - 1];
  }
  const key = norm(s);
  const hit =
    list.find((v) => norm(v.name) === key || norm(v.nameEn) === key) ||
    list
      .map((v) => [matchScore(s, v.name, v.nameEn, ...(v.stats || []), ...(v.statsEn || [])), v])
      .filter(([x]) => x > 0)
      .sort((a, b) => b[0] - a[0])[0]?.[1];
  if (!hit) throw new Error(`Variante « ${ref} » inconnue pour « ${node.name} ». Choix : ${choix()}`);
  return hit;
}

/** Avertissements sur les gemmes du build (armes équipées comprises). */
export function skillWarnings(data, build) {
  return checkSkills(build, data.gemsById, { weapons: armesParEnsemble(build, data.basesByName), copiesLignage: unlockedSlots(build, data.graph).copiesLignage });
}

export function resolveGem(data, ref) {
  if (data.gemsById.has(ref)) return data.gemsById.get(ref);
  const g = data.gemsByName.get(norm(ref));
  if (g) return g;
  const scored = data.gems
    .map((x) => [matchScore(ref, x.name, x.nameEn), x])
    .filter(([s]) => s > 0)
    .sort((a, b) => b[0] - a[0] || (a[1].obtention === 'indisponible') - (b[1].obtention === 'indisponible'));
  if (!scored.length) throw new Error(`Gemme inconnue : ${ref}`);
  return scored[0][1];
}

function nodeInfo(graph, build, id) {
  const n = graph.node(id);
  if (!n) return { id };
  const out = { id: n.id, name: graph.nodeLabel(n, build), type: n.type };
  const set = graph.modeOf(build, n.id);
  if (set) out.weaponSet = set;
  return out;
}

/** Ensembles d'armes d'une aptitude ([1, 3], « 2 »…) : null = tous ceux du personnage. */
function resolveEnsembles(graph, build, v) {
  const nb = nombreEnsembles(build, graph);
  const liste = [...new Set([].concat(v ?? []).map(resolveWeaponSet))].filter(Boolean).sort();
  const absent = liste.find((n) => n > nb);
  if (absent) throw new Error(`Ce personnage n'a pas d'Ensemble d'armes n°${absent} (le n°3 vient de « Maître polyvalent », Maître d'armes).`);
  return liste.length && liste.length < nb ? liste : null;
}

export function applyOp(data, build, op) {
  const result = appliquer(data, build, op);
  // armes verrouillées à tous les Ensembles d'armes : elles suivent le changement qui vient d'être fait
  accorderArmes(build, data.graph, result.slot);
  return result;
}

// emplacement demandé, sans se plaindre s'il est mal écrit : l'opération elle-même le dira
const slotDemande = (slot) => {
  try {
    return resolveSlot(slot);
  } catch {
    return null;
  }
};
// ce qui change les objets portés
const SUR_LES_OBJETS = new Set(['equip', 'unequip', 'lockWeapon', 'tattooRune']);

function appliquer(data, build, op) {
  const { graph } = data;
  const result = {};
  if (SUR_LES_OBJETS.has(op.op) && equipementVerrouille(build) && (op.op === 'tattooRune' || slotVerrouille(build, slotDemande(op.slot)))) {
    throw new Error("L'équipement de ce personnage vient du jeu : il ne se modifie pas. Pour essayer d'autres objets, ouvrez l'essai de ce build.");
  }
  switch (op.op) {
    case 'rename':
      if (estEssai(build)) throw new Error("Un essai porte le nom de son build : c'est lui qu'il faut renommer.");
      // une autre version que la première : c'est son nom à elle qui change (« Version 2 »)
      if (build.versionDe) build.versionDe = { ...build.versionDe, nom: String(op.name || '').trim() };
      else build.name = String(op.name || build.name).slice(0, 120);
      break;
    case 'setLevel':
      if (estEvolutif(build)) changerEtape(build, null, { niveau: op.level });
      else build.level = Math.max(1, Math.min(100, Number(op.level) || 1));
      break;
    case 'setClass': {
      const { cls, asc } = resolveClass(data, op.class);
      build.class = cls.id;
      if (asc) build.ascendancy = asc.id;
      else if (op.ascendancy !== undefined) build.ascendancy = null;
      if (op.ascendancy) {
        const r = resolveClass(data, op.ascendancy);
        if (r.cls.id !== cls.id || !r.asc) throw new Error(`L'ascendance ${op.ascendancy} n'appartient pas à ${cls.name}.`);
        build.ascendancy = r.asc.id;
      } else if (!asc && build.ascendancy && graph.ascById[build.ascendancy]?.classId !== cls.id) {
        build.ascendancy = null;
      }
      result.dropped = nettoyerArbres(graph, build);
      break;
    }
    case 'setAscendancy': {
      if (!op.ascendancy) build.ascendancy = null;
      else {
        const { cls, asc } = resolveClass(data, op.ascendancy);
        if (!asc) throw new Error(`${op.ascendancy} n'est pas une ascendance.`);
        build.class = cls.id;
        build.ascendancy = asc.id;
      }
      result.dropped = nettoyerArbres(graph, build);
      break;
    }
    case 'allocate': {
      // weaponSet : absent ou 0 = arbre commun ; 1 à 3 = Points de Talent de cet Ensemble d'armes
      const mode = resolveWeaponSet(op.weaponSet ?? op.mode);
      const refs = Array.isArray(op.nodes) ? op.nodes : [op.node ?? op.nodes];
      result.added = [];
      result.errors = [];
      for (const ref of refs) {
        try {
          const n = resolveNode(data, build, ref, mode);
          // debloquer : passif caché, avec tous ceux qu'il faut prendre avant lui
          const r = op.debloquer ? graph.debloquer(build, n.id, { mode }) : graph.allocate(build, n.id, { mode });
          if (n.isMultipleChoiceVariant && op.variant != null) graph.chooseVariant(build, n.id, resolveVariant(n, op.variant).effectId);
          result.added.push({
            target: nodeInfo(graph, build, n.id),
            path: r.added.map((id) => nodeInfo(graph, build, id)),
            weaponSet: r.mode,
            removed: r.removed.map((id) => nodeInfo(graph, build, id)),
          });
          if (n.isAttribute && op.attribute) build.tree.attributes[n.id] = ATTR_ALIASES[norm(op.attribute)] || op.attribute;
        } catch (e) {
          result.errors.push(String(e.message));
        }
      }
      if (!result.added.length && result.errors.length) throw new Error(result.errors.join(' | '));
      break;
    }
    case 'deallocate': {
      const refs = Array.isArray(op.nodes) ? op.nodes : [op.node ?? op.nodes];
      result.removed = [];
      for (const ref of refs) {
        const id = /^\d+$/.test(String(ref)) ? Number(ref) : resolveAllocatedByName(data, build, ref);
        const r = graph.deallocate(build, id);
        result.removed.push(...r.removed.map((x) => nodeInfo(graph, build, x)));
      }
      break;
    }
    case 'resetTree':
      build.tree.nodes = [];
      build.tree.attributes = {};
      build.tree.variants = {};
      build.tree.weaponSet1 = [];
      build.tree.weaponSet2 = [];
      build.tree.weaponSet3 = [];
      break;
    case 'chooseVariant': {
      // variante d'un nœud à variantes déjà alloué (Maître d'armes, Acolyte de Chayula, récompenses de quête…)
      const n = resolveAllocated(data, build, op.node);
      const v = resolveVariant(n, op.variant);
      const r = graph.chooseVariant(build, n.id, v.effectId);
      result.node = nodeInfo(graph, build, n.id);
      result.variant = { effectId: v.effectId, name: v.name, nameEn: v.nameEn, stats: v.stats };
      result.removed = r.removed.map((id) => nodeInfo(graph, build, id));
      break;
    }
    case 'setAttribute': {
      const n = /^\d+$/.test(String(op.node)) ? graph.node(Number(op.node)) : null;
      if (!n?.isAttribute) throw new Error(`Le nœud ${op.node} n'est pas un nœud d'attribut.`);
      const attr = ATTR_ALIASES[norm(op.attribute)];
      if (!attr) throw new Error('Attribut attendu : Force, Dextérité ou Intelligence');
      build.tree.attributes[n.id] = attr;
      break;
    }
    case 'setAllAttributes': {
      const attr = ATTR_ALIASES[norm(op.attribute)];
      if (!attr) throw new Error('Attribut attendu : Force, Dextérité ou Intelligence');
      let count = 0;
      for (const id of build.tree.nodes) {
        const n = graph.node(id);
        if (n?.isAttribute && (op.overwrite || !build.tree.attributes[id])) {
          build.tree.attributes[id] = attr;
          count++;
        }
      }
      result.count = count;
      break;
    }
    case 'addSkill': {
      const refs = op.gems || [];
      if (!refs.length) throw new Error('Indiquez au moins une gemme.');
      const gems = refs.map((r) => {
        const ref = typeof r === 'string' ? { name: r } : r;
        const gd = resolveGem(data, ref.gemId || ref.name);
        // d'un build évolutif, le niveau que la gemme peut avoir à cette étape
        const max = estEvolutif(build) && !isSupportGem(gd) ? Math.min(gd.maxLevel ?? 20, gemmePourNiveau(build.level)) : gd.maxLevel ?? 20;
        const g = { gemId: gd.id, level: ref.level ?? op.level ?? max, quality: ref.quality ?? 0, enabled: true };
        return ref.monstre ? avecMonstre(data, g, ref.monstre) : g;
      });
      const group = { id: newId(), label: op.label || '', enabled: op.enabled !== false, gems };
      const ensembles = resolveEnsembles(graph, build, op.ensembles);
      if (ensembles) group.ensembles = ensembles;
      build.skills.push(group);
      result.skill = group;
      result.gems = gems.map((g) => nomAvecMonstre(data, g) || data.gemsById.get(g.gemId)?.name);
      result.warnings = skillWarnings(data, build).filter((w) => w.skill === build.skills.length - 1 || w.duplicate || w.lineage || w.kalguuran).map((w) => w.text);
      break;
    }
    case 'updateSkill': {
      const s = build.skills.find((x) => x.id === op.skillId) || build.skills[Number(op.index)];
      if (!s) throw new Error(`Groupe de gemmes introuvable : ${op.skillId ?? op.index}`);
      if (op.label !== undefined) s.label = op.label;
      if (op.enabled !== undefined) s.enabled = !!op.enabled;
      if (op.ensembles !== undefined) {
        const ensembles = resolveEnsembles(graph, build, op.ensembles);
        if (ensembles) s.ensembles = ensembles;
        else delete s.ensembles;
      }
      if (op.gems) {
        s.gems = op.gems.map((r) => {
          const ref = typeof r === 'string' ? { name: r } : r;
          const gd = resolveGem(data, ref.gemId || ref.name);
          const g = { gemId: gd.id, level: ref.level ?? gd.maxLevel ?? 20, quality: ref.quality ?? 0, enabled: ref.enabled !== false };
          return ref.monstre ? avecMonstre(data, g, ref.monstre) : g;
        });
      }
      result.skill = s;
      result.warnings = skillWarnings(data, build).map((w) => w.text);
      break;
    }
    case 'chooseMonster': {
      // monstre capturé par « Adjonction spectrale » ou « Domptage de bête » : { skillId, gem: rang (0), monster: nom ou identifiant ; absent : la gemme se vide }
      const s = build.skills.find((x) => x.id === op.skillId) || build.skills[Number(op.index)];
      const rang = op.gem || 0;
      if (!s?.gems[rang]) throw new Error(`Groupe de gemmes introuvable : ${op.skillId ?? op.index}`);
      s.gems[rang] = avecMonstre(data, s.gems[rang], op.monster);
      result.skill = s;
      result.gem = nomAvecMonstre(data, s.gems[rang]) || data.gemsById.get(s.gems[rang].gemId)?.name;
      break;
    }
    case 'moveSkill': {
      const i = build.skills.findIndex((x) => x.id === op.skillId);
      const j = Math.max(0, Math.min(build.skills.length - 1, i + (op.delta || 0)));
      if (i >= 0) build.skills.splice(j, 0, build.skills.splice(i, 1)[0]);
      break;
    }
    case 'removeSkill': {
      const before = build.skills.length;
      build.skills = build.skills.filter((x, i) => x.id !== op.skillId && String(i) !== String(op.index));
      if (build.skills.length === before) throw new Error('Groupe de gemmes introuvable');
      break;
    }
    case 'equip': {
      const warnings = [];
      const avant = { ...build.items };
      let slot = resolveChasse(data, build, op.slot, data.objets && /^(joyau|jewel)$/i.test(String(op.slot).trim()) ? makeItem(data, op) : null) || resolveSlot(op.slot);
      const item = makeItem(data, op, { slot, warnings, build });
      build.items[slot] = item;
      result.item = item;
      result.slot = slot;
      if (warnings.length) result.warnings = warnings;
      if (noeudDuSlot(slot)) verifierArbre(data, build, avant, result);
      break;
    }
    case 'unequip': {
      const slot = resolveChasse(data, build, op.slot) || resolveSlot(op.slot);
      const avant = { ...build.items };
      delete build.items[slot];
      result.slot = slot;
      if (noeudDuSlot(slot)) verifierArbre(data, build, avant, result);
      break;
    }
    case 'lockWeapon': {
      // une même arme dans tous les Ensembles d'armes (« Verrouiller à tous les Ensembles d'Armes » en jeu), ou chacun la sienne
      const slot = resolveSlot(op.slot);
      if (!ensembleDuSlot(slot)) throw new Error('Seule une arme, ou ce que tient la main secondaire, se verrouille à tous les Ensembles d\'armes.');
      const main = slotEnsemble(slot, 1);
      const autres = (build.armesPartagees || []).filter((s) => s !== main);
      if (op.lock === false) build.armesPartagees = autres;
      else {
        if (!build.items[slot]) throw new Error('Équipez d\'abord une arme dans cet emplacement.');
        result.remplaces = WEAPON_SLOTS.filter((s) => s !== slot && slotEnsemble(s, 1) === main && build.items[s] && !build.armesPartagees?.includes(main))
          .map((s) => build.items[s].name || SLOT_LABEL[s]);
        build.armesPartagees = [...autres, main].sort();
      }
      result.slot = slot;
      break;
    }
    case 'tattooRune': {
      // Artiste martial : { socket: une Châsse de CHASSES_CORPS, rune: nom ou identifiant ; absente : la Châsse se vide }
      const id = norm(op.socket || '');
      const chasse = CHASSES_CORPS.find((c) => norm(c.id) === id || norm(c.nom) === id);
      if (!chasse) throw new Error(`Châsse inconnue « ${op.socket} ». Valides : ${CHASSES_CORPS.map((c) => `${c.id} (${c.nom})`).join(', ')}`);
      const suite = { ...build.tatouages };
      delete suite[chasse.id];
      if (op.rune) {
        const n = norm(op.rune);
        const aug = data.objets.augmentations.get(op.rune) || data.objets.augmentationsListe.find((a) => norm(a.nom.fr) === n || norm(a.nom.en) === n);
        if (!aug) throw new Error(`Rune inconnue : ${op.rune}`);
        if (!effetTatouage(data.objets, aug, chasse.id)) throw new Error(`« ${aug.nom.fr} » ne se tatoue pas dans cette Châsse (${chasse.nom}).`);
        if (!runesTatouables(data.objets, build, chasse.id).some((r) => r.aug === aug)) throw new Error(`« ${aug.nom.fr} » est limitée à ${aug.limite.nombre} : elle est déjà tatouée ailleurs.`);
        suite[chasse.id] = aug.id;
        result.rune = aug.nom.fr;
        if (!unlockedSlots(build, graph).tatouages) result.warnings = ['Ce personnage ne peut pas se tatouer de Runes pour l\'instant : il faut le passif « Méridiens runiques » de l\'Artiste martial.'];
      }
      if (Object.keys(suite).length) build.tatouages = suite;
      else delete build.tatouages;
      result.socket = chasse.id;
      break;
    }
    case 'setNotes':
      build.notes = op.append ? `${build.notes || ''}${build.notes ? '\n\n' : ''}${op.notes}` : String(op.notes ?? '');
      break;
    // ---------- Étapes d'un build évolutif (etapes.mjs)
    case 'openStage':
      result.etape = nomme(ouvrirEtape(build, op.etape));
      break;
    case 'addStage':
      result.etape = nomme(ajouterEtape(build, op));
      if (op.ouvrir) ouvrirEtape(build, result.etape.id);
      break;
    case 'updateStage':
      result.etape = nomme(changerEtape(build, op.etape, op));
      break;
    case 'removeStage':
      Object.assign(result, supprimerEtape(build, op.etape));
      break;
    case 'copyPreviousStage':
      Object.assign(result, reprendrePrecedente(build, op.etape));
      break;
    case 'prepareStages':
      result.preparees = preparerEtapes(data, build, { depuis: op.depuis, ecraser: !!op.ecraser });
      break;
    default:
      throw new Error(`Opération inconnue : ${op.op}`);
  }
  return result;
}

const nomme = ({ id, nom, niveau }) => ({ id, nom, niveau });

/** La classe ou l'ascendance a changé : retire des arbres (de toutes les étapes) ce qui ne tient plus. @returns le nombre de passifs tombés */
const nettoyerArbres = (graph, build) => pourChaqueEtape(build, (b) => graph.sanitize(b).dropped.length).reduce((a, b) => a + b, 0);

function resolveAllocatedByName(data, build, ref) {
  const key = norm(ref);
  const { graph } = data;
  const hit = build.tree.nodes
    .map((id) => graph.node(id))
    .find((n) => n && [n.name, n.nameEn, graph.nodeLabel(n, build, 'fr'), graph.nodeLabel(n, build, 'en')].some((l) => norm(l) === key));
  if (!hit) throw new Error(`Aucun passif alloué nommé « ${ref} »`);
  return hit.id;
}

/** Nœud alloué (par id ou par nom). */
function resolveAllocated(data, build, ref) {
  const id = /^\d+$/.test(String(ref).trim()) ? Number(ref) : resolveAllocatedByName(data, build, ref);
  const n = data.graph.node(id);
  if (!n) throw new Error(`Nœud inconnu : ${ref}`);
  if (!build.tree.nodes.includes(n.id)) throw new Error(`« ${data.graph.nodeLabel(n, build)} » n'est pas alloué.`);
  return n;
}

/**
 * Crée un objet 1.0 (en structure) : objet déjà construit (op.item, éditeur d'objets), texte copié en jeu ou de
 * Path of Building (op.text), unique (op.unique, par nom ou identifiant), ou base + affixes (op.base, op.mods :
 * identifiants de mods du jeu, { id, valeurs } ou lignes de texte FR / EN). Vérifie que l'objet va dans l'emplacement.
 */
export function makeItem(data, op, { slot = null, warnings = [], build = null } = {}) {
  const o = data.objets;
  if (!o) return makeItemAncien(data, op);
  let item;
  if (op.item) item = creerObjet(o, op.item);
  else if (op.text) {
    const r = lireTexteObjet(o, op.text, { variante: op.variante });
    item = r.objet;
    warnings.push(...r.avertissements);
    if (r.inconnues.length) warnings.push(`Lignes non reconnues (gardées telles quelles) : ${r.inconnues.join(' | ')}`);
  } else if (op.unique) {
    const u = trouverUnique(o, op.unique, op.base) || bestNamed(o.uniquesListe, op.unique, 'Unique inconnu');
    item = creerObjet(o, { uniqueId: u.id, variante: op.variante });
  } else {
    const base = trouverBase(o, op.base) || (op.base ? bestNamed(o.basesListe.filter((b) => !b.cachee), op.base, "Objet de base inconnu") : null);
    if (!base) throw new Error("Indiquez un unique, une base ou un texte d'objet.");
    const instilles = [];
    const lignes = (liste, section) => {
      const ids = [];
      const textes = [];
      for (const m of liste || []) {
        if (m && typeof m === 'object') ids.push({ id: m.id, valeurs: m.valeurs ?? m.values });
        else if (o.mods.has(m)) ids.push({ id: m });
        else if (instillablesMax(o, { baseId: base.id }) && talentDeLigne(o, m)) instilles.push(talentDeLigne(o, m).id);
        else textes.push(String(m));
      }
      const r = textes.length ? modsDepuisLignes(o, base, textes, { section }) : { mods: [], inconnues: [] };
      if (r.inconnues.length) warnings.push(`Modificateurs non reconnus (gardés tels quels) : ${r.inconnues.join(' | ')}`);
      return { mods: [...ids, ...r.mods], inconnues: r.inconnues };
    };
    const mods = lignes(op.mods || op.explicits, 'mod');
    const implicites = op.implicits ? lignes(op.implicits, 'implicite') : null;
    item = creerObjet(o, {
      baseId: base.id,
      rarity: op.rarity,
      nom: op.name,
      niveauObjet: op.itemLevel ?? op.niveauObjet,
      qualite: op.quality ?? op.qualite,
      implicites: implicites ? implicites.mods : undefined,
      mods: mods.mods,
      runes: (op.runes || []).map((r) => o.augmentations.get(r)?.id || o.augParNom.get(norm(r))?.id).filter(Boolean),
      inconnues: [...mods.inconnues, ...(implicites?.inconnues || [])],
      corrompu: op.corrupted,
      instilles,
    });
  }
  const base = o.bases.get(item.baseId);
  if (slot && (estSlotJoyau(slot) || base?.classe === CLASSE_JOYAU)) {
    if (!estSlotJoyau(slot)) throw new Error(`« ${item.name} » va dans une Châsse de Joyau, pas dans l'emplacement « ${SLOT_LABEL[slot] || slot} ».`);
    const c = build && chasseDuSlot(build, data, slot);
    const refus = refusJoyau(o, c || { genre: 'arbre' }, item);
    if (refus) throw new Error(refus);
    if (c && !c.ouverte) warnings.push(`« ${nomEmplacement(slot, { graph: data.graph, build })} » n'est pas attribuée dans l'arbre : ce joyau ne compte pas encore.`);
  } else if (slot) {
    const permis = build && data.graph ? unlockedSlots(build, data.graph) : {};
    const ok = [...emplacementsBase(o, base), ...casesEnPlus(base, permis)];
    if (!ok.includes(slot) && !ok.map(emplacementDeBase).includes(emplacementDeBase(slot))) {
      throw new Error(`« ${item.name} » (${item.classFr}) ne va pas dans l'emplacement « ${SLOT_LABEL[slot] || slot} ». Emplacements possibles : ${ok.map((s) => SLOT_LABEL[s] || s).join(', ') || 'aucun'}.`);
    }
    const principale = /^Weapon 2/.test(slot) ? build?.items?.[slot.replace('Weapon 2', 'Weapon 1')] : null;
    const reste = principale && restrictionSecondaire(o.bases.get(principale.baseId), permis);
    if (reste && (base.classe !== reste.seulement || (reste.sansUnique && item.uniqueId))) warnings.push(`« ${principale.name} » se tient à deux mains${reste.seulement ? `, et vos passifs ne permettent d'y ajouter qu'un objet de type ${o.classes.get(reste.seulement).singulier.fr}${reste.sansUnique ? ' non Unique' : ''}` : ''} : le jeu n'acceptera pas « ${item.name} » avec.`);
  }
  return item;
}

function bestNamed(list, q, err) {
  const s = list.map((x) => [matchScore(q, x.nom.fr, x.nom.en), x]).filter(([v]) => v > 0).sort((a, b) => b[0] - a[0]);
  if (!s.length) throw new Error(`${err} : ${q}`);
  return s[0][1];
}

/** Ancien modèle (lignes de texte) : seulement sans les données d'objets 1.0. */
function makeItemAncien(data, op) {
  if (op.text) return itemFromText(op.text, data);
  if (op.unique) {
    const u = data.uniquesById.get(op.unique) || data.uniquesByName.get(norm(op.unique)) || bestUnique(data, op.unique);
    return {
      rarity: 'UNIQUE',
      uniqueId: u.id,
      name: u.name,
      nameEn: u.nameEn,
      base: u.base,
      baseEn: u.baseEn,
      iconUrl: u.iconUrl,
      implicitsFr: u.implicits,
      explicitsFr: u.explicits,
      implicits: [],
      explicits: [],
      requirements: u.requirements,
    };
  }
  const base = op.base ? data.basesById.get(op.base) || data.basesByName.get(norm(op.base)) || bestBase(data, op.base) : null;
  if (!base && !op.name) throw new Error('Indiquez un unique, une base ou un texte d\'objet.');
  const mods = op.mods || op.explicits || [];
  const implicits = op.implicits || [];
  const rarity = String(op.rarity || (mods.length > 2 ? 'RARE' : mods.length ? 'MAGIC' : 'NORMAL')).toUpperCase();
  const looksEn = (l) => /\b(increased|to|maximum|damage|reduced|adds|chance|more|per)\b/i.test(l);
  const fr = (lines) => lines.map((l) => (looksEn(l) ? translateLines([l], data.translations)[0] : l));
  return {
    rarity,
    name: op.name || base?.name || 'Objet',
    nameEn: op.nameEn || op.name || base?.nameEn,
    base: base?.name || op.base || '',
    baseEn: base?.nameEn || op.base || '',
    baseId: base?.id,
    iconUrl: base?.iconUrl,
    properties: base?.properties,
    implicitsFr: fr(implicits.length ? implicits : base?.implicits || []),
    implicits: implicits.filter(looksEn),
    explicitsFr: fr(mods),
    explicits: mods.filter(looksEn),
  };
}

function bestUnique(data, q) {
  const s = data.items.uniques.map((u) => [matchScore(q, u.name, u.nameEn), u]).filter(([x]) => x > 0).sort((a, b) => b[0] - a[0]);
  if (!s.length) throw new Error(`Unique inconnu : ${q}`);
  return s[0][1];
}

function bestBase(data, q) {
  const s = data.items.bases.map((u) => [matchScore(q, u.name, u.nameEn), u]).filter(([x]) => x > 0).sort((a, b) => b[0] - a[0]);
  if (!s.length) throw new Error(`Objet de base inconnu : ${q}`);
  return s[0][1];
}
