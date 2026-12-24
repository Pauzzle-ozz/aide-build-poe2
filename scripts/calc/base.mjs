// Valeurs de départ du moteur (data/calc/base.json) : modificateurs communs à tous les personnages, hypothèses par défaut
// de Path of Building (source « Config »), ennemi type et constantes. Voir scripts/calc/base.lua.
import { court } from './lignes.mjs';
import { lancerPob } from './pob-natif.mjs';

/** Ce que le moteur pose lui-même : attributs de la classe, pénalité de zone, ensemble d'armes, réglages d'aptitudes. */
const ECARTES = /^(Str|Dex|Int|FireResist|ColdResist|LightningResist)$/;

/** Constantes du jeu (GameConstants) dont le moteur se sert. */
const JEU = /^(IgniteChanceMultiplier|ShockChanceMultiplier|ChillEffectMultiplier|(Freeze|Electrocute|HeavyStun|Pin)DamageScale|Freeze(Duration|ThresholdModifier|ModifierDuration)|BaseFlammabilityDuration|CullingStrike\w*Threshold|LightStun\w*|HeavyStun\w*Player)$/;

export function construireBase() {
  const r = lancerPob('base.lua', {});
  const garder = (m) => !(m.source === 'Base' && ECARTES.test(m.name) && !m.tags) && m.source !== 'Weapon Set' && m.name !== 'SkillData' && !(m.name === 'CooldownRecovery' && m.type === 'OVERRIDE');
  const cle = (m) => JSON.stringify([m.n, m.t, m.v, m.source, m.g]);
  const trier = (l) => l.map((m) => ({ ...court(m), source: m.source || 'Base' })).sort((a, b) => (cle(a) < cle(b) ? -1 : 1));
  return {
    joueur: trier(r.joueur.filter(garder)),
    // Précision, Armure et Évasion de l'ennemi dépendent de son niveau : tables « monstres »
    ennemi: trier(r.ennemi.filter((m) => !(['Accuracy', 'Armour', 'Evasion'].includes(m.name) && !m.tags))),
    conditions: r.conditions,
    misc: r.misc,
    personnage: r.personnage,
    critiqueMonstre: r.critiqueMonstre,
    jeu: Object.fromEntries(Object.entries(r.jeu).filter(([k]) => JEU.test(k)).sort()),
    alterations: r.alterations,
    accumulations: r.accumulations,
    sansDegats: r.sansDegats,
    vieTotems: r.vieTotems,
    creature: { ...r.creature, mods: trier(r.creature.mods) }, // mods : valeurs de départ d'une Créature
    bossFinal: r.bossFinal,
    monstres: r.monstres,
  };
}
