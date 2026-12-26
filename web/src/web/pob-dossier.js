// Version en ligne : lire les builds que Path of Building enregistre sur l'ordinateur du visiteur. Un site ne voit
// aucun fichier de lui-même : le visiteur choisit le dossier une fois, le navigateur s'en souvient (IndexedDB), et
// seule la lecture est demandée. Chrome, Edge et Opera savent le faire ; ailleurs, on passe par un code ou un fichier.
import { nomDeFichier, resumePob } from '@core/echanges.mjs';

const TAILLE_MAX = 4 * 1024 * 1024;
const NB_MAX = 400;
export const dossierPossible = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

// ------------------------------------------------------------ le dossier choisi, gardé d'une visite à l'autre
function base() {
  return new Promise((ok, non) => {
    const r = indexedDB.open('aide-build-poe2', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('dossiers');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => non(r.error);
  });
}
async function ranger(mode, f) {
  const db = await base();
  try {
    return await new Promise((ok, non) => {
      const r = f(db.transaction('dossiers', mode).objectStore('dossiers'));
      r.onsuccess = () => ok(r.result);
      r.onerror = () => non(r.error);
    });
  } finally {
    db.close();
  }
}

let dossier; // undefined : pas encore cherché ; null : aucun
async function dossierChoisi() {
  if (dossier === undefined) dossier = dossierPossible ? await ranger('readonly', (s) => s.get('pob')).then((d) => d || null, () => null) : null;
  return dossier;
}

/** Fenêtre du navigateur pour choisir le dossier de Path of Building. false : le visiteur a renoncé. */
export async function choisirDossier() {
  try {
    dossier = await window.showDirectoryPicker({ id: 'pob2', mode: 'read', startIn: 'documents' });
  } catch (e) {
    if (e.name === 'AbortError') return false;
    throw new Error("Le navigateur n'a pas pu ouvrir ce dossier.");
  }
  await ranger('readwrite', (s) => s.put(dossier, 'pob')).catch(() => {});
  return true;
}

/** Nouvelle visite : le navigateur redemande parfois l'accord. À appeler sur un clic. */
export async function autoriserDossier() {
  const d = await dossierChoisi();
  return !!d && (await d.requestPermission({ mode: 'read' })) === 'granted';
}

// ------------------------------------------------------------ lecture
async function* fichiers(d, sous = '', profondeur = 0) {
  for await (const e of d.values()) {
    const rel = sous ? `${sous}/${e.name}` : e.name;
    if (e.kind === 'directory' && profondeur < 4) yield* fichiers(e, rel, profondeur + 1);
    else if (e.kind === 'file' && /\.xml$/i.test(e.name) && e.name !== 'Settings.xml') yield [rel, e];
  }
}

const resumes = new Map(); // fichier → { cle, resume } : relu seulement s'il a changé
async function lister(d, graph) {
  // dossier de Path of Building choisi en entier : les builds sont dans « Builds »
  const builds = await d.getDirectoryHandle('Builds').catch(() => d);
  const out = [];
  for await (const [rel, h] of fichiers(builds)) {
    if (out.length >= NB_MAX) break;
    try {
      const f = await h.getFile();
      if (f.size > TAILLE_MAX) continue;
      const cle = `${f.lastModified}:${f.size}`;
      let r = resumes.get(rel);
      if (r?.cle !== cle) resumes.set(rel, (r = { cle, resume: resumePob(await f.text(), graph) }));
      if (r.resume) out.push({ fichier: rel, nom: nomDeFichier(rel) || rel.replace(/\.xml$/i, ''), modifieLe: new Date(f.lastModified).toISOString(), taille: f.size, ...r.resume, h });
    } catch {}
  }
  return out.sort((a, b) => b.modifieLe.localeCompare(a.modifieLe));
}

/** acces : « oui », « demander » (dossier connu, accord à redonner), « choisir », ou « impossible ». */
export async function etatDossier(graph) {
  if (!dossierPossible) return { acces: 'impossible', builds: [] };
  const d = await dossierChoisi();
  if (!d) return { acces: 'choisir', builds: [] };
  if ((await d.queryPermission({ mode: 'read' })) !== 'granted') return { acces: 'demander', dossier: d.name, builds: [] };
  try {
    const builds = (await lister(d, graph)).map(({ h, ...b }) => b);
    // rien qui ressemble au dossier de Path of Building : on attendrait pour rien
    const douteux = !builds.length && !/^builds$|path of building/i.test(d.name) && !(await d.getDirectoryHandle('Builds').then(() => true, () => false));
    return { acces: 'oui', dossier: d.name, builds, ...(douteux ? { douteux } : {}) };
  } catch {
    return { acces: 'choisir', dossier: d.name, builds: [] }; // dossier déplacé ou supprimé
  }
}

export async function lireFichier(fichier, graph) {
  const d = await dossierChoisi();
  const b = d && (await lister(d, graph)).find((x) => x.fichier === fichier);
  if (!b) throw new Error(`Path of Building n'a pas (ou plus) de build « ${nomDeFichier(fichier) || 'sans nom'} ».`);
  const { h, ...reste } = b;
  return { ...reste, xml: await (await h.getFile()).text() };
}

/** Ouvre Path of Building par son lien « pob2: ». Renvoie false si rien ne s'est ouvert (la page a gardé la main). */
export function ouvrirPob() {
  return new Promise((ok) => {
    let parti = false;
    const quitte = () => (parti = true);
    window.addEventListener('blur', quitte, { once: true });
    const a = document.createElement('a');
    a.href = 'pob2://ouvrir';
    a.click();
    setTimeout(() => {
      window.removeEventListener('blur', quitte);
      ok(parti || document.visibilityState === 'hidden');
    }, 2500);
  });
}
