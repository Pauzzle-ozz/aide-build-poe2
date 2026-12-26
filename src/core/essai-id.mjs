// L'identifiant de l'essai d'un build (essai.mjs) : « essai-<identifiant du build> ». Le joueur, lui, le voit sous le nom de « labo ».
const PREFIXE = 'essai-';

/** @param b un build, ou son identifiant */
export const estEssai = (b) => String((typeof b === 'object' ? b?.id : b) ?? '').startsWith(PREFIXE);
export const idEssai = (id) => (estEssai(id) ? id : PREFIXE + id);
/** Le build dont c'est l'essai ; pour un build ordinaire, lui-même. */
export const idVrai = (id) => (estEssai(id) ? id.slice(PREFIXE.length) : id);
