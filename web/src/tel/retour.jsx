// Téléphone : ce qui s'ouvre par-dessus une page, et comment on en revient.
import { useEffect, useLayoutEffect, useRef } from 'react';
import Icone from '../components/Icone.jsx';
import { useIsMobile } from '../mobile.js';
import { pile } from './pile.js';

/** Tant que `ouvert`, le bouton « retour » du téléphone appelle `fermer` au lieu de changer de page. */
export function useRetour(ouvert, fermer) {
  const mobile = useIsMobile();
  const f = useRef(fermer);
  f.current = fermer;
  const actif = mobile && !!ouvert;
  useEffect(() => (actif ? pile.ouvrir(() => f.current?.()) : undefined), [actif]);
}

let sousEcrans = 0;
const marquer = (n) => {
  sousEcrans += n;
  document.documentElement.classList.toggle('sous-ecran', sousEcrans > 0);
};

/**
 * Barre en haut d'un écran ouvert depuis un autre : où l'on revient, puis (facultatif) son titre et ses boutons.
 * Tant qu'elle est là, le nom du build et les onglets des pages lui laissent la place.
 */
export function TeteSous({ mot, revenir, titre, children }) {
  useLayoutEffect(() => {
    marquer(1);
    return () => marquer(-1);
  }, []);
  return (
    <div className="tete-sous">
      <button className="tete-sous-retour" aria-label={`Revenir : ${mot}`} onClick={revenir}><Icone nom="retour" /> <span>{mot}</span></button>
      {titre && <h1>{titre}</h1>}
      {children}
    </div>
  );
}

/** Feuille qui prend tout l'écran au-dessus de la barre du bas : filtres, build, sommaire. pied : bouton toujours visible */
export function Feuille({ titre, fermer, pied, className = '', children }) {
  const ref = useRef(null);
  useRetour(true, fermer);
  useEffect(() => {
    const avant = document.activeElement;
    ref.current?.focus();
    const touche = (e) => {
      if (e.key !== 'Escape' || document.querySelector('.modal-back')) return;
      e.stopPropagation();
      fermer();
    };
    window.addEventListener('keydown', touche, true);
    return () => {
      window.removeEventListener('keydown', touche, true);
      if (avant?.isConnected) avant.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className={`feuille ${className}`} role="dialog" aria-modal="true" aria-label={titre} ref={ref} tabIndex={-1}>
      <div className="feuille-tete">
        <h2>{titre}</h2>
        <button className="feuille-fermer" aria-label="Fermer" onClick={fermer}><Icone nom="croix" /></button>
      </div>
      <div className="feuille-corps">{children}</div>
      {pied && <div className="feuille-pied">{pied}</div>}
    </div>
  );
}
