// Le moteur de calcul dans l'interface : stats d'un build (gardées en mémoire), zone supposée, et aperçu en cours (ce que
// donnerait le passif ou l'objet pointé), que le bandeau affiche à côté des chiffres.
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { calculerFiche } from '@core/calc/fiche.mjs';

/** Moteur prêt à servir (creerCalcul), ou null pendant le chargement de ses données. */
export const CalculCtx = createContext(null);
export const useCalcul = () => useContext(CalculCtx);

/**
 * @param raw données du jeu d'origine (jamais la vue anglaise : le moteur lit les deux langues)
 * @param table { lignes, base, aptitudes } (data/calc/*.json)
 * @param zone niveau de zone choisi, ou null : celui du personnage
 */
export function creerCalcul(raw, table, zone) {
  const memoire = new WeakMap(); // build → { ensemble: résultat } ; un build modifié est un nouvel objet
  const env = (build, ensemble = 1) => {
    let r = memoire.get(build);
    if (!r) memoire.set(build, (r = {}));
    if (r[ensemble] === undefined) {
      try {
        r[ensemble] = calculerFiche(build, raw, table, { ensemble, zone });
      } catch (e) {
        console.error('Calcul du personnage impossible', e);
        r[ensemble] = null;
      }
    }
    return r[ensemble];
  };
  return { raw, zone, env, stats: (build, ensemble) => env(build, ensemble)?.joueur.stats || null };
}

const CLE_ZONE = 'aide-poe2-zone';
export function lireZone() {
  try {
    return Number(localStorage.getItem(CLE_ZONE)) || null;
  } catch {
    return null;
  }
}
export function garderZone(zone) {
  try {
    if (zone) localStorage.setItem(CLE_ZONE, String(zone));
    else localStorage.removeItem(CLE_ZONE);
  } catch {}
}

// --- Aperçu : hors de React, pour que survoler un passif ne redessine que le bandeau
let apercu = null; // { cle: ce qu'on pointe, ecarts }
const abonnes = new Set();
const publier = (x) => {
  if (apercu === x) return;
  apercu = x;
  for (const f of abonnes) f();
};
export const useApercu = () => useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), () => apercu);

/** Montre des écarts dans le bandeau tant que le composant est affiché (rien si ecarts est null). */
export function useMontrerApercu(cle, ecarts) {
  useEffect(() => {
    if (!ecarts?.length) return;
    const x = { cle, ecarts };
    publier(x);
    return () => {
      if (apercu === x) publier(null);
    };
  }, [cle, ecarts]);
}
