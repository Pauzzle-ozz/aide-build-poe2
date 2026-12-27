// Les versions d'un build, rangées ensemble : le build principal, et jusqu'à cinq annexes numérotées i, ii, iii, iv, v. Une annexe est une copie
// qu'on change sans toucher au principal ; elle vient d'un essai qu'on a gardé (essai.mjs), ou d'une copie demandée tout de suite.
//
// Modèle : chaque version est un build enregistré comme les autres (elle se modifie, se valide, voyage avec le compte). Ce qui la rattache :
//   build.versionDe = { build: identifiant du principal, n: 2 à 6 pour les annexes i à v, nom?: son nom à elle }
// Le nom complet d'une annexe se déduit de celui du principal (BuildStore.nommer).
// Sans module Node : navigateur, serveur et outils MCP.
export const ANNEXES = ['i', 'ii', 'iii', 'iv', 'v'];
export const ANNEXES_MAX = ANNEXES.length;
const NUMEROS = ANNEXES.map((_, i) => i + 2);
export const NOM_VERSION_MAX = 40;

/** Ce que toutes les versions d'un build ont en commun. b : un build, ou sa ligne dans la liste des builds. */
export const cleFamille = (b) => b.versionDe?.build ?? b.id;
export const numeroVersion = (b) => b.versionDe?.n ?? 1;
export const estAnnexe = (b) => numeroVersion(b) > 1;
/** Ce qu'on lit sur son bouton : « Principal », « ii ». */
export const sigleVersion = (b) => (estAnnexe(b) ? ANNEXES[numeroVersion(b) - 2] : 'Principal');
/** « Principal », « Annexe ii », « Annexe ii : Plus de Vie ». */
export const nomVersion = (b) => (estAnnexe(b) ? `Annexe ${sigleVersion(b)}${b.versionDe.nom ? ` : ${b.versionDe.nom}` : ''}` : 'Principal');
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
/** Le numéro d'une nouvelle annexe, ou null s'il n'y a plus de place. */
export const numeroLibre = (versions) => NUMEROS.find((n) => !versions.some((v) => numeroVersion(v) === n)) ?? null;
/** Le numéro de la version que quelqu'un a écrite : « principal », « annexe ii », « annexe 2 », « ii » ; null si ce n'en est pas une. */
export function lireNumero(texte) {
  const t = String(texte).trim().toLowerCase();
  if (/^((le )?build |version )?principale?$/.test(t)) return 1;
  const m = /^(?:l'|l’)?(annexe )?([iv]+|\d)$/.exec(t);
  if (!m) return null;
  const rang = /\d/.test(m[2]) ? (m[1] ? Number(m[2]) : 0) : ANNEXES.indexOf(m[2]) + 1;
  return rang >= 1 && rang <= ANNEXES_MAX ? rang + 1 : null;
}

/** Remet le champ d'aplomb (build relu, reçu d'un compte ou d'une sauvegarde). */
export function normaliserVersion(build) {
  const v = build.versionDe;
  delete build.versionDe;
  if (!v || typeof v !== 'object' || !/^[\w-]+$/.test(v.build) || v.build === build.id) return build;
  const n = Math.round(Number(v.n));
  const nom = String(v.nom || '').trim().slice(0, NOM_VERSION_MAX);
  build.versionDe = { build: v.build, n: n === 1 || NUMEROS.includes(n) ? n : 2, ...(nom ? { nom } : {}) };
  return build;
}
