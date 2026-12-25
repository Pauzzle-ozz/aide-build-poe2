// Ponts entre une fiche du wiki et le build ouvert : où irait cet objet, cette gemme, cette Rune ou ce Talent, ce qu'il remplacerait, et
// l'opération (ops.mjs) qui le fait. Rien n'est changé ici : la page montre ces choix et lance l'opération choisie.
// Sans module Node : navigateur et tests.
import { slotShown, unlockedSlots, nombreEnsembles, ensembleDuSlot } from './build-model.mjs';
import { estSlotEcuyer } from './ecuyer.mjs';
import { slotVerrouille } from './equipement.mjs';
import { MAX_SUPPORTS, isSupportGem, peutEnchasser, peutSoutenirGroupe, supportFamilies } from './gems-logic.mjs';
import { chassesMaxObjet, chassesObjet, nouvelObjet, poserRune, specDe } from './items-editeur.mjs';
import { augmentationsPossibles, emplacementsBase, instillablesMax, memeLimite, reglesChasses } from './items-model.mjs';
import { CLASSE_JOYAU, chassesJoyaux, estSlotJoyau, refusJoyau } from './joyaux.mjs';

// ---------------------------------------------------------------- Équipement

/** Les emplacements de ce build où va cette base : ceux qu'il a, sans ceux d'un Ensemble d'armes ou d'un Écuyer qu'il n'a pas. */
function emplacementsDuBuild(data, build, base) {
  const debloques = unlockedSlots(build, data.graph);
  return emplacementsBase(data.objets, base).filter((slot) => ensembleDuSlot(slot) <= nombreEnsembles(build, data.graph) && slotShown(slot, build, debloques));
}

/**
 * Où équiper un Unique ou une base.
 * @param quoi { unique } ou { base } : identifiants
 * @returns [{ slot, porte (il y est déjà), remplace (objet qui s'y trouve) ou null, verrouille, op }] ; un joyau n'a qu'une ligne : la première
 *   Châsse libre, ou slot null s'il n'y en a pas
 */
export function pourObjet(data, build, { unique, base: baseId }) {
  const o = data.objets;
  const base = o.bases.get(baseId || o.uniques.get(unique)?.base);
  if (!base) return [];
  const quoi = unique ? { unique } : { item: nouvelObjet(base, { niveau: build.level || 1 }) };
  const ligne = (slot, item) => ({ slot, porte: !!item && (unique ? item.uniqueId === unique : item.baseId === base.id && item.rarity !== 'UNIQUE'), remplace: item || null, verrouille: slotVerrouille(build, slot), op: { op: 'equip', slot, ...quoi } });
  if (base.classe !== CLASSE_JOYAU) return emplacementsDuBuild(data, build, base).map((slot) => ligne(slot, build.items[slot]));
  const chasses = chassesJoyaux(build, data).filter((c) => c.ouverte);
  const la = chasses.find((c) => c.item && ligne(c.slot, c.item).porte);
  if (la) return [ligne(la.slot, la.item)];
  const essai = { baseId: base.id, uniqueId: unique, rarity: unique ? 'UNIQUE' : 'RARE', mods: [], implicites: [] };
  const libre = chasses.find((c) => !c.item && !refusJoyau(o, c, essai));
  return [libre ? ligne(libre.slot, null) : { slot: null, porte: false, remplace: null, verrouille: false, op: null, chasses: chasses.length }];
}

/**
 * Les objets équipés qui acceptent cette Augmentation.
 * @returns [{ slot, item, nombre (de fois qu'il l'a déjà), vides (Châsses vides ; 0 : il faut d'abord lui en ajouter une), limite (sa limite est atteinte), verrouille, op ou null }]
 */
export function pourAugmentation(data, build, aug) {
  const o = data.objets;
  const debloques = unlockedSlots(build, data.graph);
  return Object.entries(build.items || {}).flatMap(([slot, item]) => {
    const base = !estSlotJoyau(slot) && slotShown(slot, build, debloques) && o.bases.get(item?.baseId);
    if (!base) return [];
    const spec = specDe(item);
    const max = chassesMaxObjet(o, spec);
    const regles = reglesChasses(o, spec);
    if (!max || !augmentationsPossibles(o, base, { unique: !!spec.uniqueId, corrompu: !!spec.corrompu, regles }).some((a) => a.id === aug.id)) return [];
    const runes = spec.runes || [];
    const nombre = runes.filter((id) => id === aug.id).length;
    const limite = !!aug.limite && runes.filter((id) => memeLimite(aug, o.augmentations.get(id) || {})).length >= (aug.limite.nombre || 1);
    const vides = Math.max(0, chassesObjet(o, spec) - runes.length);
    return [{ slot, item, nombre, vides, limite, verrouille: slotVerrouille(build, slot), op: runes.length < max && !limite ? { op: 'equip', slot, item: poserRune(spec, runes.length, aug.id) } : null }];
  });
}

/**
 * Les objets équipés qui reçoivent un Talent éminent par instillation (une amulette, le plus souvent).
 * @returns [{ slot, item, porte, remplace (identifiant du Talent qui laisse sa place) ou null, verrouille, op ou null }]
 */
export function pourInstillation(data, build, talent) {
  const o = data.objets;
  if (!o.instillables.has(talent)) return [];
  return Object.entries(build.items || {}).flatMap(([slot, item]) => {
    if (!o.bases.get(item?.baseId) || estSlotEcuyer(slot)) return [];
    const spec = specDe(item);
    const max = instillablesMax(o, spec);
    if (!max || spec.corrompu) return [];
    const mis = spec.instilles || [];
    const porte = mis.includes(talent);
    const remplace = !porte && mis.length >= max ? mis.at(-1) : null;
    return [{ slot, item, porte, remplace, verrouille: slotVerrouille(build, slot), op: porte ? null : { op: 'equip', slot, item: { ...spec, instilles: [...mis.filter((id) => id !== remplace), talent] } } }];
  });
}

// ---------------------------------------------------------------- Gemmes

const enGemmes = (gems) => gems.map((g) => ({ gemId: g.gemId, level: g.level, quality: g.quality, enabled: g.enabled, ...(g.monstre ? { monstre: g.monstre } : {}) }));

/** L'opération qui donne ces gemmes à une aptitude ; `enregistre` : le build tel qu'il est écrit, sans les aptitudes que donne son équipement. */
function changerGemmes(enregistre, s, gems) {
  if (enregistre.skills.includes(s)) return { op: 'updateSkill', skillId: s.id, gems: enGemmes(gems) };
  return { op: 'addSkill', gems: enGemmes(gems), enabled: s.enabled !== false, ...(s.ensembles ? { ensembles: s.ensembles } : {}) };
}
const neuve = (g) => ({ gemId: g.id, level: g.maxLevel || 1, quality: 0, enabled: true });

/**
 * Les aptitudes du build que ce soutien peut modifier.
 * @param complet le build, avec les aptitudes que donne son équipement (calc/octroyees.mjs) ; par défaut, le build lui-même
 * @returns [{ id (de l'aptitude), gem, porte, remplace (soutien de la même Catégorie, qui laisse sa place) ou null, plein, ailleurs (Lignage déjà
 *   enchâssé sur une autre aptitude), op ou null }]
 */
export function pourSoutien(data, build, soutien, complet = build) {
  const de = (g) => data.gemsById.get(g?.gemId);
  const familles = supportFamilies(soutien);
  const avec = complet.skills.filter((s) => s.gems.some((g) => g.gemId === soutien.id));
  const copies = soutien.kind === 'lineage' ? unlockedSlots(build, data.graph).copiesLignage : Infinity;
  return complet.skills.flatMap((s) => {
    const gem = de(s.gems[0]);
    // un ordre donné à une Créature prend les soutiens de la gemme qui l'appelle ; il n'a pas de Châsses à lui
    if (!gem || isSupportGem(gem) || gem.cannotBeSupported || gem.ordreDe) return [];
    const porte = s.gems.some((g) => g.gemId === soutien.id);
    const rang = porte ? -1 : s.gems.findIndex((g, i) => i > 0 && isSupportGem(de(g)) && supportFamilies(de(g)).some((f) => familles.includes(f)));
    const autres = s.gems.slice(1).filter((g, i) => i + 1 !== rang && g.enabled !== false).map(de).filter(Boolean);
    if (!porte && !peutSoutenirGroupe(soutien, [gem, ...autres])) return [];
    const plein = !porte && rang < 0 && s.gems.length > MAX_SUPPORTS;
    const ailleurs = !porte && avec.length >= copies;
    const gems = rang > 0 ? s.gems.map((g, i) => (i === rang ? neuve(soutien) : g)) : [...s.gems, neuve(soutien)];
    return [{ id: s.id, gem, porte, remplace: rang > 0 ? de(s.gems[rang]) : null, plein, ailleurs, op: porte || plein || ailleurs ? null : changerGemmes(build, s, gems) }];
  });
}

/**
 * Une aptitude : est-elle déjà dans le build, et quelles Gemmes Méta du build peuvent la porter ?
 * @returns { siennes: [identifiants], porteuses: [{ id, gem, porte, plein, op ou null }], op (l'ajouter) }
 */
export function pourAptitude(data, build, gemme, complet = build) {
  const porteuses = complet.skills.flatMap((s) => {
    const gem = data.gemsById.get(s.gems[0]?.gemId);
    if (!gem?.enchasse || !['taillable', 'kalguurienne'].includes(gemme.obtention) || !peutEnchasser(gem, gemme)) return [];
    const porte = s.gems.slice(1).some((g) => g.gemId === gemme.id);
    const plein = !porte && s.gems.length > MAX_SUPPORTS;
    return [{ id: s.id, gem, porte, plein, op: porte || plein ? null : changerGemmes(build, s, [...s.gems, neuve(gemme)]) }];
  });
  return { siennes: complet.skills.filter((s) => s.gems[0]?.gemId === gemme.id).map((s) => s.id), porteuses, op: { op: 'addSkill', gems: [gemme.id] } };
}

// ---------------------------------------------------------------- Classe et ascendance

/**
 * Une ascendance, pour ce build.
 * @returns { sienne, classe (elle va à sa classe), perdus (passifs de l'ascendance actuelle qui s'en iraient), op ou null }
 */
export function pourAscendance(data, build, id) {
  const { graph } = data;
  const classe = graph.ascById[id]?.classId === build.class;
  const sienne = classe && build.ascendancy === id;
  if (!classe || sienne) return { sienne, classe, perdus: 0, op: null };
  const avant = build.tree.nodes.length;
  const essai = structuredClone({ ...build, ascendancy: id });
  graph.sanitize(essai);
  return { sienne, classe, perdus: Math.max(0, avant - essai.tree.nodes.length), op: { op: 'setAscendancy', ascendancy: id } };
}
