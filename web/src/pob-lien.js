// Lien avec Path of Building, le même pour l'outil local (le serveur lit les dossiers de l'ordinateur) et pour le
// site (le navigateur lit un dossier choisi par le visiteur, voir web/pob-dossier.js).
import { useCallback, useEffect, useRef, useState } from 'react';
import { get, post, WEB } from './api.js';

export const TELECHARGER_POB = 'https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest';

const enLigne = () => import('./web/pob-dossier.js');

/** Un personnage de la liste : un build enregistré par Path of Building (fichier), ou celui qu'il vient de recevoir (direct). */
const cleDe = (b) => b.fichier || 'recu';

/** { installe (null : on ne sait pas), acces, dossier, builds, jeu } */
export async function etatPob(graph, encore) {
  if (import.meta.env.MODE === 'web') return { installe: null, jeu: false, ...(await (await enLigne()).etatDossier(graph)) };
  const { recu, ...e } = await get(`/api/pob/etat${encore ? '?encore=1' : ''}`);
  return { acces: 'oui', ...e, builds: recu ? [{ ...recu, direct: true }, ...e.builds] : e.builds };
}
async function lirePob(fichier, graph) {
  if (import.meta.env.MODE === 'web') return (await enLigne()).lireFichier(fichier, graph);
  return get(`/api/pob/fichier?f=${encodeURIComponent(fichier)}`);
}
/** Importe un personnage de la liste, ou du compte Path of Exile ; dans : identifiant du build à mettre à jour. */
export async function importerPersonnage(b, { graph, dans }) {
  if (b.fichier) {
    const { xml, fichier, personnage, modifieLe } = await lirePob(b.fichier, graph);
    return post('/api/pob/import', { code: xml, fichier, personnage, modifieLe, dans });
  }
  const r = await post('/api/personnage/import', { ...(await get(b.direct ? '/api/pob/personnage' : `/api/compte/personnage?nom=${encodeURIComponent(b.nom)}`)), dans });
  if (b.contenu) dernierRecu = b.contenu;
  return r;
}
/** Ouvre le programme : « ouvert », « deja » (sa fenêtre était déjà là) ou « absent ». */
export async function ouvrirPob() {
  if (import.meta.env.MODE === 'web') return (await (await enLigne()).ouvrirPob()) ? 'ouvert' : 'absent';
  const r = await post('/api/pob/ouvrir');
  return !r.installe ? 'absent' : r.dejaOuvert ? 'deja' : 'ouvert';
}
export async function donnerAcces(acces) {
  const m = await enLigne();
  return acces === 'demander' ? m.autoriserDossier() : m.choisirDossier();
}

// Un personnage enregistré après ce moment est celui qu'on attend. Gardé quand on change de page un instant, ou qu'on la recharge.
const CLE_DEPUIS = 'aide-build-poe2-pob:depuis';
let depuis = 0;
try {
  depuis = Number(sessionStorage.getItem(CLE_DEPUIS)) || 0;
} catch {}
const attendreDepuis = (t) => {
  depuis = t;
  try {
    sessionStorage.setItem(CLE_DEPUIS, String(t));
  } catch {}
};
let dernierRecu = null;
const OUBLI = 30 * 60 * 1000;

/**
 * Surveille les personnages de Path of Building tant que la page est ouverte : toutes les 2 secondes, et dès qu'on revient
 * sur l'onglet. onArrive(build) est appelé une fois par enregistrement, quand le fichier est complet et ne bouge plus.
 */
export function useSurveillance(graph, onArrive) {
  const [etat, setEtat] = useState(null);
  const arrive = useRef(onArrive);
  arrive.current = onArrive;
  const actif = useRef(true);
  const ouverte = useRef(0);
  const vu = useRef(new Map());
  const enCours = useRef(false);

  const relire = useCallback(async ({ encore = false } = {}) => {
    if (enCours.current) return;
    enCours.current = true;
    try {
      const e = await etatPob(graph, encore);
      if (!actif.current) return;
      setEtat((avant) => (JSON.stringify(avant) === JSON.stringify(e) ? avant : e));
      const direct = e.builds.find((b) => b.direct);
      const pret = e.builds.find((b) => {
        const date = Date.parse(b.modifieLe);
        if (!b.complet || date <= depuis || vu.current.get(cleDe(b)) !== `${b.modifieLe}:${b.taille}`) return false;
        // le même personnage, enregistré en plus dans Path of Building : on l'a déjà, sans arrondis
        if (!b.direct) return !direct || b.personnage !== direct.personnage || date - Date.parse(direct.modifieLe) > OUBLI;
        // reçu une seconde fois sans changement pendant qu'on était sur une autre page (deux boutons de suite là-bas)
        return b.contenu !== dernierRecu || date > ouverte.current;
      });
      vu.current = new Map(e.builds.map((b) => [cleDe(b), `${b.modifieLe}:${b.taille}`]));
      if (pret) {
        attendreDepuis(Math.max(depuis, Date.parse(pret.modifieLe)));
        await arrive.current(pret);
      }
    } catch (e) {
      if (actif.current) setEtat((avant) => avant || { installe: null, acces: WEB ? 'impossible' : 'oui', builds: [], erreur: e.message });
    } finally {
      enCours.current = false;
    }
  }, [graph]);

  useEffect(() => {
    actif.current = true;
    ouverte.current = Date.now();
    if (Date.now() - depuis > OUBLI) attendreDepuis(Date.now());
    relire({ encore: true });
    const t = setInterval(relire, 2000);
    const retour = () => document.visibilityState === 'visible' && relire({ encore: true });
    window.addEventListener('focus', retour);
    document.addEventListener('visibilitychange', retour);
    return () => {
      actif.current = false;
      clearInterval(t);
      window.removeEventListener('focus', retour);
      document.removeEventListener('visibilitychange', retour);
    };
  }, [relire]);

  return [etat, relire];
}
