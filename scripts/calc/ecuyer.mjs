// L'Écuyer du Chevalier (« Invocation d'écuyer ») pour data/calc/aptitudes.json. Path of Building ne le calcule pas (0.27.0) : ce qu'il est
// et ce que font les ordres qu'on lui donne vient ici des tables du jeu, écrit comme le reste du catalogue (voir aptitudes.lua).
// Si PoB finit par le connaître, construireAptitudes() le signale : ce fichier est alors à retirer.
import { table } from '../data/jeu/index.mjs';

export const ID_ECUYER = 'Squire';
const EFFET = 'SquireCompanionPlayer';
const MONSTRE = 'Metadata/Monsters/Companions/SquirePlayerSummoned';
/**
 * Ses attaques commandées : id du jeu → l'ordre qui les commande, et ses drapeaux. sansBase : le jeu ne donne pas les dégâts de base de ce
 * Bouclier, l'attaque ne se calcule pas.
 */
const ORDRES = {
  LeapSlamSquire: { ordre: 'CommandSquireLeapSlam', drapeaux: { area: true, attack: true, melee: true } },
  ShieldWallSquire: { ordre: 'CommandSquireShieldWall', drapeaux: { area: true, attack: true, melee: true, shieldAttack: true }, sansBase: true },
  WarcrySquire: { ordre: 'CommandSquireWarcry', drapeaux: { area: true, duration: true, warcry: true } },
};

/** Statistiques d'un jeu à chaque niveau : { stat: [valeurs] } ; une valeur qui ne change pas est écrite une seule fois. */
function statsParNiveau(jeu, niveaux, nomStat) {
  const out = {};
  const poser = (stat, i, v) => { (out[stat] ||= Array(niveaux.length).fill(0))[i] = v; };
  niveaux.forEach((n, i) => {
    jeu.ImplicitStats.forEach((s) => poser(nomStat(s), i, 1));
    jeu.ConstantStats.forEach((s, k) => poser(nomStat(s), i, jeu.ConstantStatsValues[k]));
    n.AdditionalStats.forEach((s, k) => poser(nomStat(s), i, n.AdditionalStatsValues[k]));
  });
  return Object.fromEntries(Object.entries(out).map(([k, l]) => [k, l.every((v) => v === l[0]) ? l[0] : l]));
}

/**
 * Ajoute l'Écuyer au catalogue tiré de Path of Building.
 * @param r { types, effets, creatures, carte } ; modifié sur place
 */
export function ajouterEcuyer(r) {
  if (r.effets[EFFET].listeCreatures?.length) throw new Error('Path of Building connaît désormais l\'Écuyer : retirer scripts/calc/ecuyer.mjs et comparer les résultats.');
  const [effets, jeux, parNiveau, jeuxParNiveau, stats, aptitudes, genres, monstres, typesMonstres] = [
    'GrantedEffects', 'GrantedEffectStatSets', 'GrantedEffectsPerLevel', 'GrantedEffectStatSetsPerLevel', 'Stats', 'ActiveSkills', 'ActiveSkillType', 'MonsterVarieties', 'MonsterTypes',
  ].map((t) => table(t));
  const nomStat = (i) => stats[i].Id;
  const lire = (id) => {
    const i = effets.findIndex((e) => e.Id === id);
    const e = effets[i];
    const niveaux = jeuxParNiveau.filter((l) => l.StatSet === e.StatSet).sort((a, b) => a.GemLevel - b.GemLevel);
    return { e, niveaux, couts: parNiveau.filter((l) => l.GrantedEffect === i).sort((a, b) => a.Level - b.Level), stats: statsParNiveau(jeux[e.StatSet], niveaux, nomStat) };
  };

  // --- lui : un monstre, avec les règles que donne sa gemme
  const m = monstres.find((x) => x.Id === MONSTRE);
  const genre = typesMonstres[m.MonsterType];
  const regles = lire(EFFET).stats;
  const regle = (stat) => {
    if (regles[stat] === undefined) throw new Error(`Écuyer : la règle « ${stat} » a disparu de sa gemme.`);
    return regles[stat];
  };
  if (genre.Armour || genre.Evasion || genre.EnergyShieldFromLife) throw new Error('Écuyer : il a maintenant ses propres défenses.');
  r.creatures[ID_ECUYER] = {
    nom: m.Name, vie: m.LifeMultiplier / 100, degats: m.DamageMultiplier / 100, ecart: genre.DamageSpread / 100, temps: m.AttackSpeed / 1000, critique: 5, portee: m.MaximumAttackDistance,
    fixe: genre.BaseDamageIgnoresAttackSpeed || undefined, resistances: [0, 0, 0, 0], savoirs: Object.keys(ORDRES).filter((id) => !ORDRES[id].sansBase),
    // un niveau de moins que le personnage ; ses attributs ; ce que lui apporte chaque gemme enchâssée et chaque Aptitude différente utilisée
    ecuyer: {
      attributs: regle('additional_all_attributes'), parGemme: regle('mercenary_companion_attributes_per_socketed_gem_of_attribute'),
      parAptitude: regle('dynamic_minion_skills_used_in_8_seconds_damage_+%_final'), degatsSubis: regle('active_skill_minion_damage_taken_+%_final'),
      resistances: regle('minion_elemental_resistance_30%') && 30, sansDegats: Object.keys(ORDRES).filter((id) => ORDRES[id].sansBase),
    },
  };
  regle('mercenary_companion_level_equals_player_level_minus_1');
  r.effets[EFFET].listeCreatures = [ID_ECUYER];

  // --- les attaques qu'on lui commande
  const objetsDuJeu = table('BaseItemTypes');
  const gemmes = table('SkillGems');
  const effetsDeGemme = table('GemEffects');
  const nomDeLOrdre = (id) => objetsDuJeu[gemmes.find((g) => g.GemEffects.some((x) => effetsDeGemme[x].Id === id)).BaseItemType].Name;
  const requis = r.effets[EFFET].parNiveau.levelRequirement;
  for (const [id, { ordre, drapeaux }] of Object.entries(ORDRES)) {
    const { e, niveaux, couts, stats: s } = lire(id);
    const colonne = (f) => { const l = niveaux.map((n, i) => f(n, couts[i])); return l.every((v) => v === l[0]) ? l[0] || undefined : l; };
    // comme les autres aptitudes, on ne garde que les statistiques que le moteur sait lire
    const modele = { WarcrySquire: 'InfernalCryPlayer' }[id];
    const propres = modele ? r.effets[modele].jeux[0].carte : undefined;
    r.effets[id] = {
      cache: true, deCreature: true, couleur: 1, nom: nomDeLOrdre(ordre), temps: e.CastTime / 1000, niveaux: niveaux.length,
      types: aptitudes[e.ActiveSkill].ActiveSkillTypes.map((t) => r.types[genres[t].Id]).filter(Boolean).sort((a, b) => a - b),
      ...(modele ? { effetGlobal: r.effets[modele].effetGlobal } : {}),
      parNiveau: JSON.parse(JSON.stringify({
        levelRequirement: requis, baseMultiplier: drapeaux.attack ? colonne((n) => 1 + n.BaseMultiplier / 10000) : undefined, critChance: colonne((n) => n.AttackCritChance / 100),
        additionalAttackTime: colonne((_, c) => c._c23 / 1000), cooldown: colonne((_, c) => c.Cooldown / 1000), storedUses: colonne((_, c) => c.StoredUses),
      })),
      jeux: [{ drapeaux, nom: aptitudes[e.ActiveSkill].DisplayedName, ...(propres ? { carte: propres } : {}), stats: Object.entries(s).filter(([stat]) => r.carte[stat] || propres?.[stat]) }],
    };
  }
}

/** Noms français des ordres (ceux de leurs gemmes) : { anglais: français }. */
export function nomsDesOrdres(r) {
  const voulus = new Set(Object.keys(ORDRES).map((id) => r.effets[id].nom));
  const [en, fr] = [table('BaseItemTypes'), table('BaseItemTypes', 'French')];
  return Object.fromEntries(en.flatMap((b, i) => (voulus.has(b.Name) && fr[i]?.Name ? [[b.Name, fr[i].Name]] : [])));
}
