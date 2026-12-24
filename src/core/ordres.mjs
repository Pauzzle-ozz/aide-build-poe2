// Les ordres : des aptitudes que donne une ascendance (Disciple de Varashta, Chevalier) pour faire agir une Créature déjà
// appelée, un djinn ou l'Écuyer. L'ordre n'a pas de châsse : c'est la gemme de la Créature qui porte les soutiens, et c'est la
// Créature qui frappe. Dans data/gems.json, `ordreDe` donne la gemme qui l'appelle.
// Sans module Node : utilisé par le navigateur et par les outils MCP.
import { GEMME_ECUYER } from './ecuyer.mjs';

const memoire = new WeakMap();
/** Gemmes d'ordre du jeu, par nom anglais (celui que portent le passif et l'attaque de la Créature). */
export function ordresDuJeu({ gemsById }) {
  if (!memoire.has(gemsById)) memoire.set(gemsById, new Map([...gemsById.values()].filter((g) => g.ordreDe).map((g) => [g.nameEn, g])));
  return memoire.get(gemsById);
}

/** Gemmes d'ordre que donnent les passifs pris : [{ gem, noeud }]. Ceux de l'Écuyer viennent avec lui : aucun passif ne les nomme. */
export function ordresDesPassifs(build, data) {
  const out = [];
  for (const id of build.tree?.nodes || []) {
    const n = data.graph.node(id);
    for (const s of n?.ascendancy ? n.statsEn || [] : []) {
      const nom = s.match(/^Grants Skill: (.+)$/)?.[1];
      const gem = nom && ordresDuJeu(data).get(nom);
      if (gem) out.push({ gem, noeud: n.id });
      if (nom && nom === data.gemsById.get(GEMME_ECUYER)?.nameEn) for (const o of ordresDuJeu(data).values()) if (o.ordreDe === GEMME_ECUYER) out.push({ gem: o, noeud: n.id });
    }
  }
  return out;
}

/** Identifiant du groupe d'un ordre que le build n'a pas enregistré (comme les autres aptitudes octroyées : source, puis aptitude). */
export const idOrdre = ({ gem, noeud }) => `Tree:${noeud}:${gem.skillId}`;

/**
 * Tous les ordres dont dispose le personnage : ceux qu'il a enregistrés, puis ceux que donnent ses passifs.
 * @returns [{ groupe: identifiant, gem, actif }]
 */
export function ordresDuBuild(build, data) {
  const out = [];
  (build.skills || []).forEach((s, i) => {
    const gem = data.gemsById.get(s.gems?.[0]?.gemId);
    if (gem?.ordreDe) out.push({ groupe: s.id ?? String(i), gem, actif: s.enabled !== false });
  });
  for (const o of ordresDesPassifs(build, data)) if (!out.some((x) => x.gem === o.gem)) out.push({ groupe: idOrdre(o), gem: o.gem, actif: true });
  return out;
}

/** Aptitude du build qui appelle la Créature de cet ordre (rang dans build.skills), ou -1. */
export const rangDuMaitre = (build, ordre) => (ordre?.ordreDe ? build.skills.findIndex((s) => s.gems?.[0]?.gemId === ordre.ordreDe) : -1);
