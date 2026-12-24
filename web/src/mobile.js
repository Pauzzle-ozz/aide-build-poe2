// Téléphone / tablette : mise en page « mobile » et type de pointeur (doigt ou souris).
import { useEffect, useState } from 'react';

// Même requête que dans styles/*.css (@media) : écran étroit, ou téléphone tenu à l'horizontale
export const MOBILE_MQ = '(max-width: 820px), (pointer: coarse) and (max-height: 520px)';

const lire = (requete) => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(requete) : null);

/** true tant que l'écran répond à cette requête CSS */
export function useEcran(requete) {
  const [oui, setOui] = useState(() => !!lire(requete)?.matches);
  useEffect(() => {
    const mq = lire(requete);
    if (!mq) return;
    const on = () => setOui(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [requete]);
  return oui;
}

/** true quand l'interface passe en mise en page mobile (barre d'onglets en bas) */
export const useIsMobile = () => useEcran(MOBILE_MQ);

// Dernier pointeur utilisé : après un toucher, le navigateur simule des évènements souris
// (survol, clic) qu'il faut ignorer pour les infobulles prévues pour la souris.
let lastType = 'mouse';
let installed = false;
export function installPointerTracking() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const set = (e) => {
    const t = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    if (t === lastType) return;
    lastType = t;
    document.documentElement.dataset.pointer = t;
  };
  window.addEventListener('pointerdown', set, true);
  window.addEventListener('pointermove', set, true);
}

/** true si la dernière interaction s'est faite au doigt (ou au stylet) */
export const isTouchInput = () => lastType === 'touch';
