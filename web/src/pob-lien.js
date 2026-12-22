// Lien avec Path of Building, le même pour l'outil local (le serveur lit les dossiers de l'ordinateur) et pour le
// site (le navigateur lit un dossier choisi par le visiteur, voir web/pob-dossier.js).
import { useCallback, useEffect, useRef, useState } from 'react';
import { get, post, WEB } from './api.js';

export const TELECHARGER_POB = 'https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest';

const enLigne = () => import('./web/pob-dossier.js');

/** { installe (null : on ne sait pas), acces, dossier, builds, jeu } */
async function lireEtat(graph, encore) {
  if (import.meta.env.MODE === 'web') return { installe: null, jeu: false, ...(await (await enLigne()).etatDossier(graph)) };
  return { acces: 'oui', ...(await get(`/api/pob/etat${encore ? '?encore=1' : ''}`)) };
}
export async function lirePob(fichier, graph) {
  if (import.meta.env.MODE === 'web') return (await enLigne()).lireFichier(fichier, graph);
  return get(`/api/pob/fichier?f=${encodeURIComponent(fichier)}`);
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

// Un personnage enregistré après ce moment est celui qu'on attend. Gardé quand on change de page un instant.
let depuis = 0;
const OUBLI = 30 * 60 * 1000;

/**
 * Surveille les builds de Path of Building tant que la page est ouverte : toutes les 2 secondes, et dès qu'on revient
 * sur l'onglet. onArrive(build) est appelé une fois par enregistrement, quand le fichier est complet et ne bouge plus.
 */
export function useSurveillance(graph, onArrive) {
  const [etat, setEtat] = useState(null);
  const arrive = useRef(onArrive);
  arrive.current = onArrive;
  const actif = useRef(true);
  const vu = useRef(new Map());
  const enCours = useRef(false);

  const relire = useCallback(async ({ encore = false } = {}) => {
    if (enCours.current) return;
    enCours.current = true;
    try {
      const e = await lireEtat(graph, encore);
      if (!actif.current) return;
      setEtat((avant) => (JSON.stringify(avant) === JSON.stringify(e) ? avant : e));
      const pret = e.builds.find((b) => b.complet && Date.parse(b.modifieLe) > depuis && vu.current.get(b.fichier) === `${b.modifieLe}:${b.taille}`);
      vu.current = new Map(e.builds.map((b) => [b.fichier, `${b.modifieLe}:${b.taille}`]));
      if (pret) {
        depuis = Math.max(depuis, Date.parse(pret.modifieLe));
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
    if (Date.now() - depuis > OUBLI) depuis = Date.now();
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
