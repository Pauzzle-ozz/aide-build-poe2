// Construit data/tree.json : l'arbre passif 1.0.
//  - Positions, groupes, orbites, liaisons et drapeaux des nœuds : Path of Building (TreeData/1_0/tree.json),
//    qui a déjà décodé le graphe du jeu.
//  - Noms, effets, textes d'ambiance, classes, ascendances, points de quête : FICHIERS DU JEU (décision D2), en
//    anglais et en français, lus dans l'export de `npm run jeu`. Un nœud de PoB = la rangée de PassiveSkills dont
//    `PassiveSkillGraphId` est son identifiant (de même pour les options par classe, variantes et attributs).
//    Les effets sont rendus avec les descriptions de stats du jeu (passive_skill_stat_descriptions.csd).
//  - Textes pas encore traduits dans le jeu : traductions du projet (maison.mjs). Champ `maison` d'un nœud, d'une
//    option, d'une variante ou d'une ascendance : ['nom', 'effets', 'ambiance', 'quete'] ; `frManquant` : encore en anglais.
import fs from 'node:fs';
import path from 'node:path';
import { POB_DIR } from '../lib/paths.mjs';
import { table, descriptions, metaExport, aEcarter } from './jeu/index.mjs';
import { maison, partiesMaison } from './maison.mjs';
import { nomDeGemme } from './noms-gemmes.mjs';
import { retirerBalises, retirerMarquage } from '../../src/core/stat-format.mjs';

export const VERSION_ARBRE = process.env.POE2_TREE_VERSION || '1_0';
const CSD = 'data/statdescriptions/passive_skill_stat_descriptions.csd';
const VALEURS = ['Stat1Value', 'Stat2Value', 'Stat3Value', 'Stat4Value', 'Stat5Value', 'Stat6Value', 'Stat7Value'];
// Points d'ascendance (PoB, Build.lua : ascMax) ; niveaux 2 à 100 = 99 points de passif.
const POINTS_ASCENDANCE = 8;
const POINTS_NIVEAUX = 99;

const nettoyer = (s) => retirerBalises(retirerMarquage(String(s ?? ''))).trim();
const ambiance = (s) => {
  const t = nettoyer(String(s ?? '').replace(/\\n/g, '\n').replace(/\r/g, ''));
  return t && !/DNT|Lorem/.test(t) ? t : null;
};
/** Champs français (nom, effets, ambiance…) → { maison?: [parties du projet], frManquant?: true } */
const marques = (parties) => {
  const m = partiesMaison(Object.fromEntries(Object.entries(parties).map(([k, t]) => [k, t?.maison])));
  return { ...(m ? { maison: m } : {}), ...(Object.values(parties).some((t) => t?.anglais) ? { frManquant: true } : {}) };
};
const imageAscendance = (nom) => `asc/${nom.replace(/^Classes/, '').replace(/[^A-Za-z0-9]+/g, '_')}.webp`;

/** Textes du jeu : rangées de PassiveSkills rendues en anglais et en français. */
function lecteurDuJeu() {
  const ps = table('PassiveSkills');
  const psFr = table('PassiveSkills', 'French');
  const stats = table('Stats');
  const gemmes = table('SkillGems');
  const chaines = table('ClientStrings');
  const chainesFr = table('ClientStrings', 'French');
  const desc = descriptions();
  const parGraphe = new Map(ps.map((r) => [r.PassiveSkillGraphId, r]));
  const chaineParId = new Map(chaines.map((r) => [r.Id, r._i]));
  const bilan = { rangees: 0, lignesEn: 0, lignesMaison: 0, nomsMaison: 0, lignesFrManquantes: 0, nomsFrManquants: 0, statsCachees: new Set() };

  const chaine = (id, fr) => {
    const i = chaineParId.get(id);
    if (i === undefined) throw new Error(`ClientStrings : « ${id} » introuvable`);
    return (fr ? chainesFr : chaines)[i].Text;
  };
  const remplir = (modele, v) => nettoyer(modele.replace(/\{0\}/g, v));

  function lignes(r, langue) {
    const s = {};
    r.Stats.forEach((k, i) => { s[stats[k].Id] = r[VALEURS[i]] ?? 0; });
    const rendu = desc.decrire(CSD, s, { langue });
    rendu.inconnues.forEach((x) => bilan.statsCachees.add(x));
    if (langue === 'French') maison().noterLignes(rendu.lignes);
    const out = rendu.lignes.map((l) => nettoyer(l.texte)).filter(Boolean);
    return {
      lignes: out,
      maison: rendu.lignes.filter((l) => l.maison).length,
      repli: rendu.lignes.filter((l) => l.repliAnglais).length,
    };
  }

  /** Nom de l'aptitude conférée par un passif (objet gemme) : { en, fr, maison?, anglais? } ou null. */
  const nomAptitude = (r) => (r.GrantedSkill != null ? nomDeGemme(gemmes[r.GrantedSkill]) : null);

  /** Lignes ajoutées par le jeu hors des stats : aptitude conférée, points de passif, points d'ensemble d'armes. */
  function lignesEnPlus(r, fr) {
    const out = [];
    if (r.GrantedSkill != null) {
      const nom = nomAptitude(r)?.[fr ? 'fr' : 'en'];
      if (nom) {
        let t = remplir(chaine('ItemDisplayGrantedSkillNoScaling', fr), nom);
        if (fr) t = t.replace(/\s*:\s*/, ' : ');
        out.push(t);
      }
    }
    if (r.SkillPointsGranted > 0) {
      const id = r.SkillPointsGranted === 1 ? 'PassiveNodeGrantsPassivePoint' : 'PassiveNodeGrantsPassivePoints';
      out.push(remplir(chaine(id, fr), r.SkillPointsGranted));
    }
    if (r.WeaponPointsGranted > 0) {
      const id = r.WeaponPointsGranted === 1 ? 'PassiveNodeGrantsSpecialisationPoint' : 'PassiveNodeGrantsSpecialisationPoints';
      out.push(remplir(chaine(id, fr), r.WeaponPointsGranted));
    }
    return out;
  }

  /** { name, nameEn, stats, statsEn, maison?, frManquant? } d'une rangée de PassiveSkills (par identifiant de graphe). */
  function textes(idGraphe, secours = {}) {
    const r = parGraphe.get(Number(idGraphe));
    if (!r) return null;
    const rf = psFr[r._i];
    bilan.rangees++;
    const en = lignes(r, 'English');
    const fr = lignes(r, 'French');
    const statsEn = [...en.lignes, ...lignesEnPlus(r, false)];
    const statsFr = [...fr.lignes, ...lignesEnPlus(r, true)];
    bilan.lignesEn += statsEn.length;
    const nameEn = nettoyer(r.Name) || secours.name || '';
    // image de fond des Maîtrises : jamais affichée avec un nom
    const nom = secours.isOnlyImage ? { texte: nettoyer(rf?.Name) || nameEn } : maison().choisir('passifs', nameEn, nettoyer(rf?.Name));
    const aptitude = nomAptitude(r);
    const out = { name: nom.texte, nameEn, stats: statsFr, statsEn };
    bilan.lignesMaison += fr.maison;
    bilan.lignesFrManquantes += fr.repli;
    if (nom.maison) bilan.nomsMaison++;
    if (nom.anglais) bilan.nomsFrManquants++;
    out.parties = { nom, effets: { maison: fr.maison > 0 || aptitude?.maison, anglais: fr.repli > 0 || aptitude?.anglais } };
    out.marques = marques(out.parties);
    out.rangee = r;
    out.rangeeFr = rf;
    return out;
  }

  return { textes, parGraphe, bilan, stats, description: (stat) => desc.trouver(CSD, stat) };
}

/** Points de passif donnés par les quêtes (QuestStaticRewards.WeaponPassives, hors Path of Exile Mobile). */
function pointsDeQuetes() {
  const recompenses = table('QuestStaticRewards');
  const drapeaux = table('QuestFlags');
  let total = 0;
  for (const r of recompenses) {
    if (!(r.WeaponPassives > 0)) continue;
    if (r.QuestFlag != null && aEcarter(drapeaux[r.QuestFlag], 'QuestFlags')) continue;
    total += r.WeaponPassives;
  }
  return total;
}

/**
 * Rayons des châsses de joyau : PassiveJewelRadii (Radius, et anneau RingInnerRadius / RingOuterRadius des joyaux
 * à anneau), multipliés par la constante PassiveTreeJewelDistanceMultiplier (GameConstants) pour passer en
 * distances de l'arbre, comme PoB. Noms : ClientStrings « JewelRadius<Id> » (anglais et français du jeu).
 */
function rayonsDesJoyaux() {
  const constante = table('GameConstants').find((r) => r.Id === 'PassiveTreeJewelDistanceMultiplier');
  if (!constante) throw new Error('GameConstants : PassiveTreeJewelDistanceMultiplier introuvable');
  const mult = constante.Value / (constante.Divisor || 1);
  const chaines = table('ClientStrings');
  const chainesFr = table('ClientStrings', 'French');
  const parId = new Map(chaines.map((r) => [r.Id, r._i]));
  const arrondi = (v) => Math.round(v * mult * 100) / 100;
  return table('PassiveJewelRadii').map((r) => {
    const i = parId.get(`JewelRadius${r.ID}`);
    const nameEn = i !== undefined ? nettoyer(chaines[i].Text) : r.ID;
    return {
      id: r.ID,
      name: maison().choisir('rayons', nameEn, i !== undefined ? nettoyer(chainesFr[i]?.Text) : '').texte,
      nameEn,
      radius: arrondi(r.Radius),
      ring: [arrondi(r.RingInnerRadius), arrondi(r.RingOuterRadius)],
    };
  });
}

/**
 * Châsses de joyau de l'arbre dans l'ordre du jeu (PassiveJewelSlots) : un personnage reçu de Path of Exile donne la
 * place d'un joyau par son rang dans cette liste, pas par le passif (src/core/personnage-poe.mjs).
 */
function rangsDesChasses() {
  const ps = table('PassiveSkills');
  return table('PassiveJewelSlots').map((r) => ps[r.Slot]?.PassiveSkillGraphId ?? 0);
}

export async function buildTree() {
  const fichierPob = path.join(POB_DIR, 'src', 'TreeData', VERSION_ARBRE, 'tree.json');
  const pob = JSON.parse(fs.readFileSync(fichierPob, 'utf8'));
  const jeu = lecteurDuJeu();
  const { orbitRadii, skillsPerOrbit, orbitAnglesByOrbit } = pob.constants;
  const avertissements = [];

  // --- Classes et ascendances (noms et textes du jeu : Characters, Ascendancy)
  const personnages = table('Characters');
  const personnagesFr = table('Characters', 'French');
  const ascendances = table('Ascendancy');
  const ascendancesFr = table('Ascendancy', 'French');
  const classes = pob.classes.map((c, pobIndex) => {
    const p = personnages.find((x) => x.Name === c.name);
    if (!p) avertissements.push(`classe « ${c.name} » absente de Characters`);
    return {
      id: c.name,
      integerId: c.integerId,
      // position dans l'arbre de PoB (classId des exports PoB) ; l'ordre de la liste est celui du jeu
      pobIndex,
      ordreJeu: p ? p._i : 99,
      name: (p && nettoyer(personnagesFr[p._i]?.Name)) || c.name,
      nameEn: c.name,
      base: p ? { str: p.BaseStrength, dex: p.BaseDexterity, int: p.BaseIntelligence } : { str: c.base_str, dex: c.base_dex, int: c.base_int },
      background: c.background
        ? { image: imageAscendance(c.background.image), x: c.background.x, y: c.background.y, width: c.background.width, height: c.background.height }
        : null,
      ascendancies: c.ascendancies.map((a, idx) => {
        const r = ascendances.find((x) => x.Id === a.internalId);
        if (!r) avertissements.push(`ascendance « ${a.id} » (${a.internalId}) absente de Ascendancy`);
        const rf = r ? ascendancesFr[r._i] : null;
        const nameEn = nettoyer(r?.Name) || a.name;
        const flavourEn = ambiance(r?.FlavourText);
        const nom = maison().choisir('passifs', nameEn, nettoyer(rf?.Name));
        const texteAmbiance = maison().choisir('ambiance', flavourEn, ambiance(rf?.FlavourText));
        return {
          id: a.id,
          index: idx + 1,
          internalId: a.internalId,
          name: nom.texte,
          nameEn,
          flavour: texteAmbiance.texte || null,
          flavourEn,
          ...marques({ nom, ambiance: texteAmbiance }),
          background: a.background
            ? { image: imageAscendance(a.background.image), x: a.background.x, y: a.background.y, width: a.background.width, height: a.background.height }
            : null,
        };
      }),
    };
  });
  // ordre du jeu : celui de la table Characters
  classes.sort((a, b) => a.ordreJeu - b.ordreJeu);
  for (const c of classes) delete c.ordreJeu;

  // --- Rayons des châsses de joyau (PassiveJewelRadii, noms officiels dans ClientStrings « JewelRadius… »)
  const jewelRadii = rayonsDesJoyaux();

  // --- Groupes (index PoB à partir de 0 => id de groupe = index + 1)
  const groups = {};
  pob.groups.forEach((g, i) => {
    if (g) groups[i + 1] = { x: g.x, y: g.y, orbits: g.orbits, nodes: g.nodes };
  });

  // --- Nœuds
  const nodes = {};
  const pointDeDepart = []; // [nœud, entier de classe] : résolus quand tous les départs sont connus
  for (const [id, n] of Object.entries(pob.nodes)) {
    const g = groups[n.group];
    if (!g) continue;
    const angle = orbitAnglesByOrbit[n.orbit][n.orbitIndex];
    const r = orbitRadii[n.orbit];
    const x = g.x + Math.sin(angle) * r;
    const y = g.y - Math.cos(angle) * r;
    let type = 'normal';
    if (n.classesStart) type = 'classStart';
    else if (n.isAscendancyStart) type = 'ascendancyStart';
    else if (n.isOnlyImage) type = 'image';
    else if (n.isJewelSocket) type = 'jewel';
    else if (n.isKeystone) type = 'keystone';
    else if (n.isNotable) type = 'notable';

    const t = jeu.textes(id, n);
    if (!t) avertissements.push(`nœud ${id} « ${n.name} » absent de PassiveSkills : textes de PoB`);
    const node = {
      id: Number(id),
      stringId: t?.rangee.Id || n.stringId,
      name: t?.name ?? n.name,
      nameEn: t?.nameEn ?? n.name,
      type,
      stats: t?.stats ?? n.stats ?? [],
      statsEn: t?.statsEn ?? n.stats ?? [],
      icon: n.icon,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      group: n.group,
      orbit: n.orbit,
      links: [],
    };
    const parties = { ...(t?.parties || {}) };
    if (n.ascendancyName) node.ascendancy = n.ascendancyName;
    if (n.classesStart) node.classesStart = n.classesStart;
    if (n.nodeOverlay) node.overlay = n.nodeOverlay;
    if (n.unlockConstraint) node.unlockConstraint = n.unlockConstraint;
    for (const k of ['isMultipleChoice', 'isMultipleChoiceOption', 'isFreeAllocate', 'isQuestReward', 'isOnlyWeaponSet', 'isHideConnection', 'containJewelSocket']) {
      if (n[k]) node[k] = true;
    }
    const flavourEn = ambiance(t?.rangee.FlavourText) || ambiance(Array.isArray(n.flavourText) ? n.flavourText.join('\n') : n.flavourText);
    if (flavourEn) {
      parties.ambiance = maison().choisir('ambiance', flavourEn, ambiance(t?.rangeeFr?.FlavourText));
      node.flavour = parties.ambiance.texte;
      node.flavourEn = flavourEn;
    }

    if (t) {
      const r0 = t.rangee;
      if (r0.SkillPointsGranted > 0) node.grantsPoints = r0.SkillPointsGranted;
      if (r0.WeaponPointsGranted > 0) node.weaponPoints = r0.WeaponPointsGranted;
      const idsStats = r0.Stats.map((k) => jeu.stats[k].Id);
      if (idsStats.includes('enable_third_weapon_set')) node.extraWeaponSet = true;
      const iDepart = idsStats.indexOf('display_can_take_character_start_point');
      if (iDepart >= 0) pointDeDepart.push([node, r0[VALEURS[iDepart]]]);
      if (r0.GrantedSkill != null) {
        const b = table('SkillGems')[r0.GrantedSkill]?.BaseItemType;
        if (b != null) node.grantedSkill = table('BaseItemTypes')[b].Id;
      }
      // Récompense de quête : texte de la quête (colonne sans nom dans le schéma, la dernière de la table)
      if (n.isQuestReward) {
        const en = nettoyer(r0._c75);
        if (en) {
          parties.quete = maison().choisir('quetes', en, nettoyer(t.rangeeFr?._c75));
          node.quest = { name: parties.quete.texte, nameEn: en };
        }
      }
    }
    Object.assign(node, marques(parties));

    // Nœud d'attribut : choix Force / Dextérité / Intelligence (et options débloquées par d'autres nœuds)
    if (n.isAttribute) {
      node.isAttribute = true;
      node.options = (n.options || []).map((o) => {
        const to = jeu.textes(o.id, o);
        const opt = {
          id: o.id,
          attr: o.name,
          name: to?.name ?? o.name,
          nameEn: to?.nameEn ?? o.name,
          stats: to?.stats ?? o.stats,
          statsEn: to?.statsEn ?? o.stats,
          icon: o.icon,
          ...to?.marques,
        };
        if (o.unlockedBy) opt.unlockedBy = o.unlockedBy;
        return opt;
      });
    }
    // Nœud à variantes : on choisit une option (effectId), qui peut révéler d'autres nœuds
    if (n.isMultipleChoiceVariant) {
      node.isMultipleChoiceVariant = true;
      node.variants = (n.options || []).map((o) => {
        const to = jeu.textes(o.effectId, o);
        const v = {
          effectId: o.effectId,
          name: to?.name ?? o.name,
          nameEn: to?.nameEn ?? o.name,
          stats: to?.stats ?? o.stats,
          statsEn: to?.statsEn ?? o.stats,
          icon: o.icon,
          ...to?.marques,
        };
        return v;
      });
    }
    if (n.variantRequirement) node.variantRequirement = { ...n.variantRequirement };
    // Nœud commutable : effet propre à une classe ou à une ascendance (clé = id de classe ou d'ascendance)
    if (n.isSwitchable) {
      node.classOptions = {};
      for (const [cle, o] of Object.entries(n.options || {})) {
        const to = o.id ? jeu.textes(o.id, o) : null;
        const opt = {};
        if (to) Object.assign(opt, { name: to.name, nameEn: to.nameEn, stats: to.stats, statsEn: to.statsEn }, to.marques);
        if (o.icon) opt.icon = o.icon;
        if (o.ascendancyName) opt.ascendancy = o.ascendancyName;
        if (o.nodeOverlay) opt.overlay = o.nodeOverlay;
        node.classOptions[cle] = opt;
      }
    }
    nodes[id] = node;
  }

  // --- Liens (graphe non orienté) et segments à dessiner
  const edges = [];
  const seen = new Set();
  for (const [id, n] of Object.entries(pob.nodes)) {
    const a = nodes[id];
    if (!a) continue;
    for (const c of n.connections || []) {
      const b = nodes[c.id];
      if (!b || b.id === a.id) continue;
      if (a.type === 'image' || b.type === 'image') continue;
      const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
      if (!a.links.includes(b.id)) a.links.push(b.id);
      if (!b.links.includes(a.id)) b.links.push(a.id);
      if (seen.has(key)) continue;
      seen.add(key);
      // pas de trait entre ascendances différentes, depuis le départ de classe, ni vers un nœud à liaison cachée
      if ((a.ascendancy || null) !== (b.ascendancy || null)) continue;
      if (a.classesStart || b.classesStart) continue;
      if (a.isHideConnection || b.isHideConnection) continue;
      edges.push(buildEdge(a, b, c.orbit, pob, groups));
    }
  }

  // --- Départs de classe et d'ascendance
  const tous = Object.values(nodes);
  for (const c of classes) {
    const start = tous.find((n) => n.classesStart?.includes(c.id));
    if (start) c.startNode = start.id;
    for (const a of c.ascendancies) {
      // la Liche abyssale part du départ de la Liche (nœud commutable)
      const s = tous.find((n) => n.type === 'ascendancyStart' && (n.ascendancy === a.id || n.classOptions?.[a.id]?.ascendancy === a.id));
      if (s) a.startNode = s.id;
      else avertissements.push(`ascendance « ${a.id} » sans nœud de départ`);
    }
  }
  // « Peut attribuer des passifs depuis le point de départ de … » : la valeur numérote les points de départ
  // (1 = Guerrier, 3 = Magicienne…) ; la correspondance est celle des textes de la stat dans le jeu.
  const departParValeur = new Map();
  for (const v of jeu.description('display_can_take_character_start_point')?.langues.English || []) {
    const nom = v.texte.match(/from the (.+?)'s starting point/)?.[1];
    const start = nom && tous.find((n) => n.classesStart?.includes(nom));
    if (start && /^\d+$/.test(v.conditions[0])) departParValeur.set(Number(v.conditions[0]), start.id);
  }
  for (const [node, valeur] of pointDeDepart) {
    const s = departParValeur.get(valeur);
    if (s) node.alternateStart = s;
    else avertissements.push(`nœud ${node.id} : point de départ ${valeur} inconnu`);
  }

  const quetes = pointsDeQuetes();
  const meta = metaExport();
  const tree = {
    version: VERSION_ARBRE,
    jeu: { version: meta.libelle || meta.version, buildid: meta.buildid },
    bounds: { minX: pob.min_x, minY: pob.min_y, maxX: pob.max_x, maxY: pob.max_y },
    // passive = niveaux + quêtes ; weaponSet = Points de Talent d'Ensemble d'armes des quêtes (somme brute de
    // QuestStaticRewards, à confirmer en jeu : 4 de ces quêtes portent encore « Interlude » dans leur nom)
    points: { passive: POINTS_NIVEAUX + quetes, ascendancy: POINTS_ASCENDANCE, weaponSet: quetes, quests: quetes },
    constants: { orbitRadii, skillsPerOrbit },
    jewelRadii,
    jewelSlots: rangsDesChasses(),
    nodeOverlay: pob.nodeOverlay,
    classes,
    groups,
    nodes,
    edges,
  };
  const b = jeu.bilan;
  tree._bilan = {
    noeuds: tous.length,
    rangeesLues: b.rangees,
    nomsMaison: b.nomsMaison,
    lignesMaison: b.lignesMaison,
    nomsFrManquants: b.nomsFrManquants,
    lignesFrManquantes: b.lignesFrManquantes,
    statsCachees: b.statsCachees.size,
    avertissements,
  };
  return tree;
}

function buildEdge(a, b, orbit, pob, groups) {
  const R = pob.constants.orbitRadii;
  const line = { a: a.id, b: b.id };
  let cx, cy, r;
  if (orbit && R[Math.abs(orbit)]) {
    r = R[Math.abs(orbit)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= r * 2 || dist === 0) return line;
    const perp = Math.sqrt(r * r - (dist * dist) / 4) * (orbit > 0 ? 1 : -1);
    cx = a.x + dx / 2 + perp * (dy / dist);
    cy = a.y + dy / 2 - perp * (dx / dist);
  } else if (a.group === b.group && a.orbit === b.orbit && a.orbit > 0) {
    const g = groups[a.group];
    cx = g.x;
    cy = g.y;
    r = R[a.orbit];
  } else {
    return line;
  }
  // arc le plus court entre les deux angles (repère canvas)
  let a1 = Math.atan2(a.y - cy, a.x - cx);
  let a2 = Math.atan2(b.y - cy, b.x - cx);
  let d = a2 - a1;
  while (d <= -Math.PI) d += 2 * Math.PI;
  while (d > Math.PI) d -= 2 * Math.PI;
  const round = (v) => Math.round(v * 1000) / 1000;
  line.arc = [round(cx), round(cy), r, round(a1), round(a1 + d)];
  return line;
}
