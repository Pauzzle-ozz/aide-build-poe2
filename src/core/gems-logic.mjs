// Règles des gemmes (1.0) : compatibilité soutien ↔ aptitude comme Path of Building (CalcTools.lua :
// canGrantedEffectSupportActiveSkill, doesTypeExpressionMatch ; CalcActiveSkill.lua : types ajoutés par les
// soutiens), et limites d'enchâssement du jeu (textes du client, voir docs/plan-1.0/recherche/05-gemmes.md § 2.7).
// Pas de module Node ici : ce fichier sert aussi au navigateur.
import { norm } from './text.mjs';
import { GEMME_ECUYER, SLOTS_ECUYER } from './ecuyer.mjs';

export const isSupportGem = (g) => g?.kind === 'support' || g?.kind === 'lineage';

/**
 * Expression de types en notation polonaise inverse (types, AND, OR, NOT) : vraie si une valeur de la pile
 * est vraie à la fin. Un type compte s'il est dans `types` (ou dans `minionTypes`, quand on les donne).
 */
export function matchExpr(expr, types, minionTypes = null) {
  const stack = [];
  for (const t of expr) {
    if (t === 'OR') {
      const o = stack.pop();
      stack[stack.length - 1] = stack[stack.length - 1] || o;
    } else if (t === 'AND') {
      const o = stack.pop();
      stack[stack.length - 1] = stack[stack.length - 1] && o;
    } else if (t === 'NOT') {
      stack[stack.length - 1] = !stack[stack.length - 1];
    } else {
      stack.push(types.has(t) || !!minionTypes?.has(t));
    }
  }
  return stack.some(Boolean);
}

/**
 * Le soutien `support` peut-il modifier l'aptitude `active` ?
 * - exclusions : testées sur les types de l'aptitude seulement ;
 * - types requis : types de l'aptitude + types de ses Créatures (sauf soutien « ignoreMinionTypes ») ;
 * - `addedTypes` : types ajoutés par les autres soutiens du groupe (voir effectiveTypes).
 */
export function canSupport(support, active, { addedTypes = null } = {}) {
  if (!support || !active || !isSupportGem(support)) return false;
  if (isSupportGem(active)) return false;
  if (active.cannotBeSupported) return false;
  const types = new Set(active.skillTypes || []);
  for (const t of addedTypes || []) types.add(t);
  const minions = support.ignoreMinionTypes ? null : new Set([...(active.minionSkillTypes || []), ...(active.addedMinionTypes || [])]);
  if (support.excludeSkillTypes?.length && matchExpr(support.excludeSkillTypes, types)) return false;
  if (!support.requireSkillTypes?.length) return true;
  return matchExpr(support.requireSkillTypes, types, minions);
}

/**
 * Types de l'aptitude une fois ajoutés ceux des soutiens compatibles du groupe, quel que soit leur ordre
 * (PoB : une passe, puis on reprend les soutiens refusés jusqu'à ce que plus rien ne change).
 * @returns { types: Set, accepted: Set(gemmes de soutien compatibles) }
 */
export function effectiveTypes(active, supports) {
  const added = new Set();
  const accepted = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const s of supports) {
      if (!s || accepted.has(s) || !canSupport(s, active, { addedTypes: added })) continue;
      accepted.add(s);
      changed = true;
      for (const t of s.addedSkillTypes || []) added.add(t);
    }
  }
  return { types: new Set([...(active?.skillTypes || []), ...added]), added, accepted };
}

/** Ce soutien peut-il modifier l'aptitude, compte tenu des autres soutiens déjà dans le groupe ? */
export function canSupportInGroup(support, active, others = []) {
  const { added } = effectiveTypes(active, others.filter((g) => g && g !== support));
  return canSupport(support, active, { addedTypes: added });
}

/**
 * Cette aptitude s'enchâsse-t-elle dans cette Gemme Méta (« Incantation sur Coup critique », « Invocation d'écuyer »…) ? La gemme
 * dit elle-même ce qu'elle accepte (data/gems.json, `enchasse` : types exigés et exclus). Les types des Créatures ne comptent pas :
 * un Zombie frappe au corps à corps, mais l'invoquer n'est pas une Attaque de Mêlée.
 */
export function peutEnchasser(meta, gem) {
  if (!meta?.enchasse || !gem || isSupportGem(gem) || gem.id === meta.id || gem.cannotBeSupported) return false;
  const types = new Set(gem.skillTypes || []);
  const { exige, exclut } = meta.enchasse;
  return !(exclut.length && matchExpr(exclut, types)) && (!exige.length || matchExpr(exige, types));
}

/** Une vraie gemme, qu'on tient dans son inventaire : l'aptitude que donne un objet ou une ascendance ne s'enchâsse nulle part. */
const seTient = (g) => g.obtention === 'taillable' || g.obtention === 'kalguurienne';
/** Les aptitudes à proposer pour cette Gemme Méta. */
export const enchassables = (meta, gems) => gems.filter((g) => seTient(g) && peutEnchasser(meta, g));

/**
 * Tout ce qui va avec une gemme, parmi celles qu'on peut obtenir : { soutiens, aptitudes (enchâssées dedans), porteuses (Gemmes Méta
 * où elle s'enchâsse) } pour une aptitude, { soutenues } pour un soutien.
 */
export function relationsGemme(gem, gems) {
  const enJeu = gems.filter((g) => g.obtention !== 'indisponible');
  const soutenable = (g) => !g.cannotBeSupported && !g.ordreDe;
  if (isSupportGem(gem)) return { soutenues: enJeu.filter((g) => !isSupportGem(g) && soutenable(g) && canSupport(gem, g)) };
  return {
    soutiens: soutenable(gem) ? enJeu.filter((g) => isSupportGem(g) && canSupport(g, gem)) : [],
    aptitudes: gem.enchasse ? enchassables(gem, gems) : [],
    porteuses: seTient(gem) ? enJeu.filter((g) => peutEnchasser(g, gem)) : [],
  };
}

/** Aptitudes d'un groupe de gemmes que des soutiens peuvent modifier : la première, puis celles que porte la Gemme Méta. */
export const aptitudesDuGroupe = ([active, ...autres]) => (active && !isSupportGem(active) ? [active, ...autres.filter((g) => peutEnchasser(active, g))] : []);

/**
 * Ce soutien sert-il à une aptitude du groupe ? gems : les gemmes du groupe, l'aptitude d'abord. Les aptitudes enchâssées ont en plus
 * les types que leur donne la Gemme Méta.
 */
export function peutSoutenirGroupe(support, gems) {
  const [active, ...autres] = gems;
  const soutiens = autres.filter((g) => isSupportGem(g) && g !== support);
  return aptitudesDuGroupe(gems).some((a) => canSupportInGroup(support, a === active ? a : { ...a, skillTypes: [...(a.skillTypes || []), ...active.enchasse.ajoute] }, soutiens));
}

/** Catégories d'une gemme de soutien (« Une gemme par Catégorie de soutien et par aptitude »). */
export function supportFamilies(gem) {
  if (Array.isArray(gem?.gemFamily)) return gem.gemFamily;
  return [String(gem?.nameEn || '').replace(/\s+(I|II|III|IV|V)$/, '')];
}

// Limite de Gemmes de soutien kalguuriennes selon le niveau du personnage (table du jeu
// KalguuranSupportGemLimitPerLevel ; un test vérifie qu'elle n'a pas changé).
export const KALGUURAN_LIMIT = [[1, 1], [17, 2], [33, 3], [45, 4], [65, 5], [80, 6]];
export const kalguuranLimit = (level) => KALGUURAN_LIMIT.filter(([l]) => (level || 1) >= l).pop()?.[1] ?? 0;

/** Nombre de soutiens au plus par aptitude : 5 châsses (2 de base, 3 à 5 avec les Orbes de joaillier). */
export const MAX_SUPPORTS = 5;

// Classes d'objets de l'outil 0.5 (PoB) → classes du jeu (ItemClasses.Id), en attendant les objets 1.0 (S5)
const ITEM_CLASS_ALIAS = { Quarterstaff: 'Warstaff', Shield: 'TowerShield', Trap: 'TrapTool' };

const ARMES = { 1: ['Weapon 1', 'Weapon 2'], 2: ['Weapon 1 Swap', 'Weapon 2 Swap'], 3: ['Weapon 1 Set 3', 'Weapon 2 Set 3'] };

/** Classes des armes de chaque Ensemble d'armes : { 1: ['Warstaff'], 2: [], 3: [] }. */
export const armesParEnsemble = (build, basesByName) => Object.fromEntries([1, 2, 3].map((n) => [n, equippedWeaponClasses(build, basesByName, ARMES[n])]));

/**
 * Avec quels Ensembles d'armes une aptitude s'utilise. Comme en jeu, elle peut servir avec tous, sauf ceux dont les armes ne
 * lui conviennent pas ; le joueur peut la réserver à certains (skill.ensembles).
 * @param armes { 1: classes, 2: classes, 3: classes } (armesParEnsemble)
 * @param nb nombre d'ensembles du personnage
 * @returns [{ n, choisi, possible, raison: null | 'vide' (aucune arme : le jeu n'y passe pas) | 'arme' (aucune ne convient) }]
 */
export function ensemblesAptitude(skill, gem, armes, nb = 2) {
  const armee = [1, 2, 3].some((n) => armes[n]?.length);
  const reserves = (skill.ensembles || []).filter((n) => n <= nb);
  return [1, 2, 3].slice(0, nb).map((n) => {
    const ici = armes[n] || [];
    let raison = null;
    if (armee && !ici.length) raison = 'vide';
    else if (armee && gem?.weaponClasses?.length && !ici.some((c) => gem.weaponClasses.includes(c))) raison = 'arme';
    return { n, choisi: !reserves.length || reserves.includes(n), possible: !raison, raison };
  });
}

/**
 * Classes des armes équipées (deux mains de chaque ensemble d'armes), si on les connaît. La main secondaire compte :
 * des aptitudes exigent un Bouclier (Charge au bouclier…) ou une Dague en main secondaire.
 */
export function equippedWeaponClasses(build, basesByName, slots = [...ARMES[1], ...ARMES[2], ...ARMES[3]]) {
  const out = [];
  for (const slot of slots) {
    const it = build?.items?.[slot];
    if (!it) continue;
    // objet 1.0 : classe du jeu enregistrée avec l'objet
    let cls = it.classe || it.itemClass || null;
    if (!cls && basesByName) {
      for (const n of [it.baseEn, it.base]) {
        const b = n && basesByName.get(norm(n));
        if (b) {
          cls = b.itemClass;
          break;
        }
      }
    }
    if (cls) out.push(ITEM_CLASS_ALIAS[cls] || cls);
  }
  return out;
}

/** Classes des armes que tient l'Écuyer du Chevalier : ce sont elles qui comptent pour les aptitudes enchâssées dans sa gemme. */
export const armesDeLEcuyer = (build, basesByName) => equippedWeaponClasses(build, basesByName, SLOTS_ECUYER.slice(0, 2));

/** Prérequis cumulés des Gemmes de soutien enchâssées (« généralement d'une valeur de cinq » par soutien). */
export function supportRequirements(build, gemsById) {
  const req = { str: 0, dex: 0, int: 0 };
  for (const s of build.skills || []) {
    if (s.enabled === false) continue;
    for (const g of s.gems.slice(1)) {
      if (g.enabled === false) continue;
      const gd = gemsById.get(g.gemId);
      if (!isSupportGem(gd)) continue;
      const n = gd.supportAttribute ?? 5;
      for (const k of ['str', 'dex', 'int']) if (gd.req?.[k] > 0) req[k] += n;
    }
  }
  return req;
}

/**
 * Analyse les groupes de gemmes d'un build. Avertissements { skill, gem, text, … } :
 * - 1re gemme qui n'est pas une aptitude, soutien qui ne peut modifier aucune aptitude du groupe (types, arme) ;
 * - aptitude enchâssée dans une gemme qui ne la prend pas ;
 * - deux soutiens de la même Catégorie sur une aptitude (règle du jeu, par aptitude et non par personnage) ;
 * - plus de 5 soutiens ; un soutien de Lignage enchâssé deux fois dans le build ;
 * - trop de soutiens kalguuriens pour le niveau ; aptitude ou soutien qui exige une autre arme.
 * @param options level (niveau du personnage, défaut build.level), weapons (classes d'armes équipées : la liste de
 *   equippedWeaponClasses, ou celles de chaque ensemble d'armesParEnsemble ; sans elles, pas de contrôle d'arme),
 *   copiesLignage (copies permises d'un même soutien de Lignage, chacune sur une aptitude différente : unlockedSlots)
 */
export function checkSkills(build, gemsById, { level = build.level, weapons = null, copiesLignage = 1 } = {}) {
  const warnings = [];
  const lineage = new Map(); // gemId -> [groupes]
  let kalguuran = 0;
  const toutes = Array.isArray(weapons) ? weapons : Object.values(weapons || {}).flat();
  const convient = (armes, classes) => !toutes.length || !classes?.length || armes.some((w) => classes.includes(w));

  build.skills.forEach((s, si) => {
    const deLEcuyer = s.gems[0]?.gemId === GEMME_ECUYER;
    // aptitude réservée à certains Ensembles d'armes : seules leurs armes comptent
    const reserves = !Array.isArray(weapons) && s.ensembles?.length ? s.ensembles : null;
    const armes = deLEcuyer ? armesDeLEcuyer(build) : reserves ? reserves.flatMap((n) => weapons?.[n] || []) : toutes;
    const fitsWeapon = (classes) => (deLEcuyer ? !armes.length || !classes?.length || armes.some((w) => classes.includes(w)) : convient(armes, classes));
    const ailleurs = (classes) => (reserves && !deLEcuyer && convient(toutes, classes) ? ` Elle est réservée à l'Ensemble d'armes ${reserves.map((n) => `n°${n}`).join(' et ')}, qui n'en a pas.` : '');
    const active = gemsById.get(s.gems[0]?.gemId);
    if (active && isSupportGem(active)) {
      warnings.push({ skill: si, gem: 0, text: `« ${active.name} » est une gemme de soutien : la première gemme d'un groupe doit être une aptitude.` });
    }
    if (active && !isSupportGem(active) && !fitsWeapon(active.weaponClasses)) {
      warnings.push({ skill: si, gem: 0, text: `« ${active.name} » demande une de ces armes : ${active.weaponRequirementsFr}.${ailleurs(active.weaponClasses)}`, weapon: true });
    }
    const groupe = [active, ...s.gems.slice(1).map((g) => (g.enabled === false ? null : gemsById.get(g.gemId))).filter(Boolean)];
    if (s.gems.length - 1 > MAX_SUPPORTS) {
      warnings.push({ skill: si, gem: -1, text: `${s.gems.length - 1} gemmes ${active?.enchasse ? `enchâssées dans « ${active.name} »` : 'de soutien sur une aptitude'} : ${MAX_SUPPORTS} au plus (2 châsses de base, jusqu'à 5 avec les Orbes de joaillier).`, tooMany: true });
    }
    const seen = new Map(); // Catégorie -> nom du soutien, propre à ce groupe
    s.gems.slice(1).forEach((g, j) => {
      const sup = gemsById.get(g.gemId);
      if (!sup) return;
      if (!isSupportGem(sup)) {
        if (!active?.enchasse) warnings.push({ skill: si, gem: j + 1, text: `« ${sup.name} » n'est pas une gemme de soutien.` });
        else if (!peutEnchasser(active, sup)) warnings.push({ skill: si, gem: j + 1, text: `« ${sup.name} » ne va pas dans « ${active.name} » : cette gemme ne prend pas ce genre d'aptitude.`, incompatible: true });
        else if (!fitsWeapon(sup.weaponClasses)) warnings.push({ skill: si, gem: j + 1, text: `« ${sup.name} » demande une de ces armes${deLEcuyer ? ' à votre Écuyer' : ''} : ${sup.weaponRequirementsFr}.${ailleurs(sup.weaponClasses)}`, weapon: true });
        return;
      }
      if (g.enabled !== false && s.enabled !== false) {
        if (sup.kind === 'lineage') {
          if (!lineage.has(sup.id)) lineage.set(sup.id, []);
          lineage.get(sup.id).push({ skill: si, gem: j + 1 });
        }
        if (sup.kalguuran) kalguuran++;
      }
      if (active && !isSupportGem(active) && !peutSoutenirGroupe(sup, groupe)) {
        warnings.push({ skill: si, gem: j + 1, text: `« ${sup.name} » ne peut pas modifier « ${active.name} »${aptitudesDuGroupe(groupe).length > 1 ? ', ni les aptitudes que cette gemme porte' : ''}.`, incompatible: true });
      } else if (sup.weaponRestrictions?.length && !fitsWeapon(sup.weaponRestrictions)) {
        warnings.push({ skill: si, gem: j + 1, text: `« ${sup.name} » ne fonctionne qu'avec : ${sup.weaponRestrictionsFr}.${ailleurs(sup.weaponRestrictions)}`, weapon: true });
      }
      for (const fam of supportFamilies(sup)) {
        const prev = seen.get(fam);
        if (prev) {
          warnings.push({
            skill: si,
            gem: j + 1,
            text: `« ${sup.name} » est de la même Catégorie que « ${prev} » dans ce groupe : les Gemmes de soutien de la même Catégorie ne peuvent pas être enchâssées simultanément dans la même aptitude.`,
            duplicate: true,
          });
        } else seen.set(fam, sup.name);
      }
    });
  });

  for (const [id, uses] of lineage) {
    const name = gemsById.get(id)?.name;
    const vues = new Set();
    for (const u of uses) {
      if (vues.size < copiesLignage && !vues.has(u.skill)) {
        vues.add(u.skill);
        continue;
      }
      warnings.push({ ...u, text: `« ${name} » : vous ne pouvez Enchâsser ${copiesLignage > 1 ? `que ${copiesLignage} copies d'une même Gemme de soutien de Lignage, chacune sur une aptitude différente` : "qu'une seule copie d'une même Gemme de soutien de Lignage à travers l'ensemble de vos Aptitudes"}.`, lineage: true });
    }
  }
  const limit = kalguuranLimit(level);
  if (kalguuran > limit) {
    warnings.push({ skill: -1, gem: -1, text: `${kalguuran} Gemmes de soutien kalguuriennes : le niveau ${level || 1} en permet ${limit} (le nombre de Gemmes de soutien kalguuriennes que vous pouvez utiliser est limité par le niveau de votre personnage).`, kalguuran: true });
  }
  return warnings;
}
