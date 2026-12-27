// Les prix du marché dans l'interface : la ligue choisie (la même partout, gardée par ce navigateur) et ses prix, lus la première fois
// qu'une page en a besoin. Règles : src/core/marche.mjs.
import { useEffect, useSyncExternalStore } from 'react';
import { get } from './api.js';

const CLE = 'aide-poe2-ligue';
const DUREE = 10 * 60_000;

const gardee = () => {
  try {
    return localStorage.getItem(CLE);
  } catch {
    return null;
  }
};

// etat : 'attente', 'pret' ou 'erreur' ; table : prix de `ligue` (tablePrix) ; ids : affixes → identifiants du marché officiel
let e = { ligues: null, ligue: null, table: null, ids: null, etat: 'attente' };
let quand = 0;
let enCours = false;
const abonnes = new Set();
const poser = (x) => {
  e = { ...e, ...x };
  for (const f of abonnes) f();
};

async function lirePrix(id) {
  enCours = true;
  poser({ etat: 'attente' });
  try {
    const table = await get(`/api/marche/prix?ligue=${encodeURIComponent(id)}`);
    if (e.ligue?.id !== id) return; // une autre ligue a été choisie entre-temps
    quand = Date.now();
    poser({ table, etat: 'pret' });
  } catch {
    if (e.ligue?.id === id) poser({ etat: 'erreur' });
  } finally {
    if (e.ligue?.id === id) enCours = false;
  }
}

async function demarrer() {
  if (enCours || (e.etat === 'pret' && Date.now() - quand < DUREE)) return;
  enCours = true;
  try {
    if (!e.ligues) {
      const [{ ligues, defaut }, { ids }] = await Promise.all([get('/api/marche/ligues'), get('/data/marche.json')]);
      const voulue = gardee();
      poser({ ligues, ids, ligue: ligues.find((l) => l.id === voulue) || ligues.find((l) => l.id === defaut) });
    }
    await lirePrix(e.ligue.id);
  } catch {
    enCours = false;
    poser({ etat: 'erreur' });
  }
}

export function choisirLigue(id) {
  const ligue = e.ligues?.find((l) => l.id === id);
  if (!ligue || ligue === e.ligue) return;
  try {
    localStorage.setItem(CLE, id);
  } catch {} // le choix vaudra pour cette visite
  poser({ ligue, table: null });
  lirePrix(id);
}
export const reessayerPrix = () => demarrer();

/** Tant qu'un prix est à l'écran, il est relu dès qu'il a dix minutes. */
let minuterie = null;
function abonner(f) {
  abonnes.add(f);
  minuterie ??= setInterval(() => document.visibilityState === 'visible' && demarrer(), 60_000);
  return () => {
    abonnes.delete(f);
    if (!abonnes.size) minuterie = void clearInterval(minuterie);
  };
}

export function useMarche() {
  const etat = useSyncExternalStore(abonner, () => e);
  useEffect(() => void demarrer(), []);
  return etat;
}
