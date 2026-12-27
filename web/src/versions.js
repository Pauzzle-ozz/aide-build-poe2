// Les versions d'un build et leurs labos (les « essais » de src/core/essai.mjs), vus de l'interface : lesquels montrer ensemble, et à quoi comparer celui qu'on regarde.
// Règles : src/core/versions.mjs et src/core/essai.mjs.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { comparerVersions, estEssai, etatEnFace, idVrai } from '@core/essai.mjs';
import { cleFamille, estAnnexe, famille, sigleVersion } from '@core/versions.mjs';
import { get } from './api.js';
import { isSandbox } from './sandbox.js';

/**
 * @param builds la liste des builds enregistrés
 * @returns { versions, lui: la version ouverte (dans un essai, celle dont il vient), essai: on est dans un essai, aEssai: elle en a un } ;
 *   lui est null dans le bac à sable
 */
export function versionsDe(build, builds) {
  const essai = estEssai(build);
  const lui = (!isSandbox(build) && builds.find((b) => b.id === idVrai(build.id))) || null;
  return { versions: lui ? famille(builds, lui) : [], lui, essai, aEssai: essai || !!lui?.essai };
}

/** Ce que ce build, ses versions et leurs essais ont en commun : l'aptitude qu'on suit, l'Ensemble d'armes tenu… */
export const soucheDe = (build, builds) => {
  const { lui } = versionsDe(build, builds);
  return lui ? cleFamille(lui) : idVrai(build.id);
};

/** Dans une phrase : « le build principal », « l'annexe ii ». */
export const nomDeFace = (v) => (estAnnexe(v) ? `l'annexe ${sigleVersion(v)}` : 'le build principal');
/** « du build principal », « de l'annexe ii ». */
export const deFace = (v) => (estAnnexe(v) ? `de ${nomDeFace(v)}` : 'du build principal');

/** Le nom du build en haut de l'écran : sans celui de la version, que le menu dit déjà. */
export function nomEnTete(build, builds) {
  const { versions, lui, essai } = versionsDe(build, builds);
  const premiere = versions[0];
  if (!premiere || premiere.versionDe || (premiere === lui && !essai)) return build.name;
  return essai ? `${premiere.name} (labo)` : premiere.name;
}

/** Les versions auxquelles on peut comparer ce build ; d'abord celle qu'on propose : le build d'un essai, sinon le principal. */
export function facesDe(build, builds) {
  const { versions, lui, essai } = versionsDe(build, builds);
  const autres = versions.filter((v) => v !== lui);
  return essai && lui ? [lui, ...autres] : autres;
}

/**
 * Le build d'en face, tenu à jour. À appeler une seule fois, dans App.
 * @returns { enFace, recevoirFace } ; enFace : null si ce build n'a rien en face, sinon { id, faces: les choix possibles, face: le build d'en face
 *   (null : il arrive), avant: ce build à l'étape qu'on regarde (null : il ne l'a pas), diff: ce qui change (comparerVersions), choisir: (id) => se
 *   comparer à une autre version } ; recevoirFace(build) : un build vient de changer, c'est peut-être lui
 */
export function useEnFace(build, builds, graph) {
  const [choix, setChoix] = useState(null); // { pour: le build ouvert, id }
  const [face, setFace] = useState(null);
  const faces = useMemo(() => (build ? facesDe(build, builds) : []), [build?.id, builds]);
  const id = (choix?.pour === build?.id && faces.some((v) => v.id === choix.id) && choix.id) || faces[0]?.id || null;
  const idRef = useRef(null);
  idRef.current = id;
  useEffect(() => {
    if (!id) return;
    get(`/api/builds/${id}`).then((b) => b.id === idRef.current && setFace(b), () => {});
  }, [id]);
  const bonne = id && face?.id === id ? face : null;
  const avant = useMemo(() => (bonne && build ? etatEnFace(bonne, build) : null), [bonne, build?.id, build?.etape]);
  const diff = useMemo(() => (bonne && build && graph ? comparerVersions(graph, bonne, build) : null), [bonne, build, graph]);
  const pour = build?.id;
  const recevoirFace = useCallback((b) => b.id === idRef.current && setFace(b), []);
  const enFace = useMemo(() => (id ? { id, faces, face: bonne, avant, diff, choisir: (autre) => setChoix({ pour, id: autre }) } : null), [id, faces, bonne, avant, diff, pour]);
  return { enFace, recevoirFace };
}
