// Bac à sable : espace libre qui ne modifie jamais un build enregistré.
import { get, post } from './api.js';
import { SANDBOX_ID } from './adresse.js';

export { SANDBOX_ID };
export const isSandbox = (build) => build?.id === SANDBOX_ID;
/** Rien d'essayé pour l'instant. */
export const bacVide = (b) => !b.tree.nodes.length && !b.skills.length && !Object.keys(b.items).length;

/** Ouvre le bac à sable (tel qu'on l'a laissé), vide, ou rempli avec une copie d'un build (`commence` : voir BuildStore.resetSandbox) */
export async function openSandbox({ fromBuild, commence, reset, cls } = {}) {
  return post('/api/sandbox/open', { fromBuild, commence, reset, class: cls });
}

export async function resetSandbox(cls) {
  return post('/api/sandbox/reset', { class: cls });
}

/** Enregistre le bac à sable comme nouveau build et l'ouvre */
export async function saveSandbox(name) {
  return post('/api/sandbox/save', { name });
}

/** Retour au dernier build ouvert */
export async function leaveSandbox() {
  const r = await post('/api/sandbox/leave', {});
  return get(`/api/builds/${r.activeBuildId}`);
}
