// Les versions d'un build : jusqu'à cinq façons de le jouer, rangées ensemble. La version 1 est le build de départ ; les autres viennent d'un
// essai qu'on a gardé (essai.mjs).
//
// Modèle : chaque version est un build enregistré comme les autres (elle se modifie, se valide, voyage avec le compte). Ce qui la rattache :
//   build.versionDe = { build: identifiant de la version 1, n: 2 à 5 (1 si la première a été supprimée), nom?: son nom à elle }
// Le nom complet d'une version se déduit de celui de la version 1 (BuildStore.nommer).
// Sans module Node : navigateur, serveur et outils MCP.
export const VERSIONS_MAX = 5;
export const NOM_VERSION_MAX = 40;

/** Ce que toutes les versions d'un build ont en commun. b : un build, ou sa ligne dans la liste des builds. */
export const cleFamille = (b) => b.versionDe?.build ?? b.id;
export const numeroVersion = (b) => b.versionDe?.n ?? 1;
export const nomVersion = (b) => b.versionDe?.nom || `Version ${numeroVersion(b)}`;
/** Toutes les versions d'un build, dans l'ordre, lui compris. */
export const famille = (builds, b) => builds.filter((x) => cleFamille(x) === cleFamille(b)).sort((x, y) => numeroVersion(x) - numeroVersion(y));
/** Les builds rangés par famille, dans l'ordre de la liste : [{ cle, versions, tete: la première de ses versions }]. */
export function familles(builds) {
  const rangees = new Map();
  for (const b of builds) {
    const cle = cleFamille(b);
    if (!rangees.has(cle)) rangees.set(cle, famille(builds, b));
  }
  return [...rangees].map(([cle, versions]) => ({ cle, versions, tete: versions[0] }));
}
/** Le numéro d'une nouvelle version, ou null s'il n'y a plus de place. */
export const numeroLibre = (versions) => (versions.length >= VERSIONS_MAX ? null : [1, 2, 3, 4, 5].find((n) => !versions.some((v) => numeroVersion(v) === n)));

/** Remet le champ d'aplomb (build relu, reçu d'un compte ou d'une sauvegarde). */
export function normaliserVersion(build) {
  const v = build.versionDe;
  delete build.versionDe;
  if (!v || typeof v !== 'object' || !/^[\w-]+$/.test(v.build) || v.build === build.id) return build;
  const n = Math.round(Number(v.n));
  const nom = String(v.nom || '').trim().slice(0, NOM_VERSION_MAX);
  build.versionDe = { build: v.build, n: n >= 1 && n <= VERSIONS_MAX ? n : 2, ...(nom ? { nom } : {}) };
  return build;
}
