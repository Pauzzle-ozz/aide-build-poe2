// Aptitudes que le personnage reçoit sans les enchâsser : celle de sa baguette, de son bâton ou de son sceptre, d'un objet
// unique, d'un passif… La page Gemmes les montre avec les autres : on peut leur ajouter des soutiens, ou les couper.
//
// Tant que le joueur n'y a pas touché, le build ne les enregistre pas : buildComplet leur donne un groupe provisoire, dont
// l'identifiant est celui que le calcul leur donne déjà (creerAptitudes). Une fois modifiée, l'aptitude devient un groupe du
// build comme un autre ; le calcul reconnaît que c'est l'aptitude octroyée à sa gemme, et suit le niveau de l'objet.
// Sans module Node : utilisé par le navigateur, et prêt pour les outils MCP.
import { lireSource } from './fiche.mjs';

/** Gemmes qu'on ne trouve pas : seul un objet ou un passif les donne. */
const DONNEES = ['objet', 'ascendance'];

/**
 * @param envs { 1: env, 2: env… } : le calcul (calculerFiche) pour chaque Ensemble d'armes utilisable
 * @returns { liste, complet, perdues }
 *   liste : [{ id, gemId, niveau, source: { nom, precision, slot, ids }, sansSoutiens, ensembles, groupe }] ; ensembles : ceux qui
 *     la donnent s'ils ne la donnent pas tous, sinon null ; groupe : celui du build que le joueur a modifié, ou null ;
 *   complet : le build avec un groupe provisoire pour chaque aptitude sans groupe ;
 *   perdues : identifiants des groupes dont l'aptitude ne vient que d'un objet ou d'un passif, et que rien ne donne plus.
 */
export function aptitudesOctroyees(build, { data, envs, lang = 'fr' }) {
  const numeros = Object.keys(envs).map(Number).filter((n) => envs[n]);
  const parId = new Map();
  const donnees = new Set();
  for (const n of numeros) {
    const env = envs[n];
    for (const c of env.conferees || []) {
      donnees.add(c.gemId);
      if (c.deBase) continue; // l'attaque de base de l'arme, la parade : elles vont de soi
      const id = `${c.source}:${c.effet}`;
      const deja = parId.get(id);
      if (deja) deja.ici.push(n);
      else parId.set(id, { id, gemId: c.gemId, niveau: c.niveau, sansSoutiens: !!c.sansSoutiens, source: lireSource(c.source, { graph: data.graph, build, lang, env }), ici: [n] });
    }
    for (const x of env.gemmesInconnues || []) donnees.add(x.gemme);
  }
  const pris = new Set();
  const liste = [...parId.values()].map(({ ici, ...c }) => {
    const groupe = build.skills.find((s) => !pris.has(s) && s.gems[0]?.gemId === c.gemId) || null;
    if (groupe) pris.add(groupe);
    return { ...c, ensembles: ici.length < numeros.length ? ici : null, groupe };
  });
  const provisoires = liste.filter((c) => !c.groupe).map((c) => ({
    id: c.id, label: '', enabled: true, gems: [{ gemId: c.gemId, level: c.niveau, quality: 0, enabled: true }], ...(c.ensembles ? { ensembles: c.ensembles } : {}),
  }));
  const perdues = numeros.length ? build.skills.filter((s) => DONNEES.includes(data.gemsById.get(s.gems[0]?.gemId)?.obtention) && !donnees.has(s.gems[0].gemId)).map((s) => s.id) : [];
  return { liste, complet: provisoires.length ? { ...build, skills: [...build.skills, ...provisoires] } : build, perdues };
}
