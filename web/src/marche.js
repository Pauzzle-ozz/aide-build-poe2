// Les prix du marché dans l'interface : la ligue choisie (la même partout, gardée par ce navigateur) et ses prix, lus la première fois
// qu'une page en a besoin. Deux lectures : les Uniques (`table`), et tout le reste (`bourse`), plus long, seulement pour qui le demande.
// Règles : src/core/marche.mjs, src/core/marche-articles.mjs.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { articlesDuMarche } from '@core/marche-articles.mjs';
import { get } from './api.js';
import { useLang } from './lang.jsx';

const CLE = 'aide-poe2-ligue';
/** poe.ninja publie de nouveaux prix toutes les dix minutes ; on ne redemande pas deux fois en deux minutes. */
const DUREE = 10 * 60_000;
const REPIT = 2 * 60_000;

const gardee = () => {
  try {
    return localStorage.getItem(CLE);
  } catch {
    return null;
  }
};

// etat, etatBourse : 'attente', 'pret' ou 'erreur' ; table, bourse : prix de `ligue` (tablePrix, tableBourse) ; ids : affixes → identifiants
// du marché officiel ; noms : nom français des Uniques sans fiche
let e = { ligues: null, ligue: null, table: null, bourse: null, ids: null, noms: null, etat: 'attente', etatBourse: 'attente' };
const abonnes = new Set();
const poser = (x) => {
  e = { ...e, ...x };
  for (const f of abonnes) f();
};

/** Une lecture : son adresse, où va ce qu'elle donne, et ce qui dit où elle en est. */
const lecture = (chemin, ou, etat) => ({ chemin, ou, etat, enCours: null, quand: 0, voulue: false });
const TABLE = lecture('prix', 'table', 'etat');
const BOURSE = lecture('bourse', 'bourse', 'etatBourse');
const LECTURES = [TABLE, BOURSE];

// une lecture dont une partie n'a pas répondu se refait dès que possible
const aJour = (l) => e[l.etat] === 'pret' && (Date.now() - l.quand < REPIT || (e[l.ou].complet && Date.now() - Date.parse(e[l.ou].lu) < DUREE));

async function lire(l) {
  const { id } = e.ligue;
  if (l.enCours === id || aJour(l)) return;
  l.enCours = id;
  poser({ [l.etat]: 'attente' });
  try {
    const lu = await get(`/api/marche/${l.chemin}?ligue=${encodeURIComponent(id)}`);
    if (e.ligue.id !== id) return; // une autre ligue a été choisie entre-temps
    l.quand = Date.now();
    poser({ [l.ou]: lu, [l.etat]: 'pret' });
  } catch {
    if (e.ligue.id === id) poser({ [l.etat]: 'erreur' });
  } finally {
    if (l.enCours === id) l.enCours = null;
  }
}

let ouverture = null;
/** La liste des ligues, et celle qu'on regarde. */
async function ouvrir() {
  const [{ ligues, defaut }, { ids, noms }] = await Promise.all([get('/api/marche/ligues'), get('/data/marche.json')]);
  const voulue = gardee();
  poser({ ligues, ids, noms, ligue: ligues.find((l) => l.id === voulue) || ligues.find((l) => l.id === defaut) });
}

async function demarrer() {
  try {
    if (!e.ligues) await (ouverture ??= ouvrir());
  } catch {
    return poser(Object.fromEntries(LECTURES.map((l) => [l.etat, 'erreur'])));
  } finally {
    ouverture = null;
  }
  for (const l of LECTURES) if (l.voulue) lire(l);
}

export function choisirLigue(id) {
  const ligue = e.ligues?.find((l) => l.id === id);
  if (!ligue || ligue === e.ligue) return;
  try {
    localStorage.setItem(CLE, id);
  } catch {} // le choix vaudra pour cette visite
  poser({ ligue, table: null, bourse: null, etat: 'attente', etatBourse: 'attente' });
  demarrer();
}
export const reessayerPrix = () => demarrer();

/** Tant qu'un prix est à l'écran, il est relu dès que poe.ninja en a un nouveau. */
let minuterie = null;
function abonner(f) {
  abonnes.add(f);
  minuterie ??= setInterval(() => document.visibilityState === 'visible' && demarrer(), 60_000);
  return () => {
    abonnes.delete(f);
    if (!abonnes.size) minuterie = void clearInterval(minuterie);
  };
}

/** bourse : lire aussi tout ce qui n'est pas un Unique. */
export function useMarche({ bourse = false } = {}) {
  const etat = useSyncExternalStore(abonner, () => e);
  useEffect(() => {
    TABLE.voulue = true;
    if (bourse) BOURSE.voulue = true;
    demarrer();
  }, [bourse]);
  return etat;
}

/** Tous les articles du marché de la ligue choisie, et où en est leur lecture. bourse : false, les Uniques seulement. */
export function useArticles({ bourse: avec = true } = {}) {
  const m = useMarche({ bourse: avec });
  const { raw } = useLang(); // les noms anglais de poe.ninja se cherchent dans les données d'origine
  const { table, bourse, noms } = m;
  const articles = useMemo(() => (noms ? articlesDuMarche({ data: raw, table, bourse, noms }) : []), [raw, table, bourse, noms]);
  // l'une des deux lectures suffit pour commencer ; le cours des monnaies est dans les deux
  const prets = [table, bourse].filter(Boolean);
  return {
    ...m,
    articles,
    cours: table?.cours.divine ? table.cours : bourse?.cours || {},
    lu: prets.map((t) => t.lu).sort()[0] || null,
    entier: !!table && !!bourse,
    enPanne: [m.etat, m.etatBourse].includes('erreur'),
  };
}
