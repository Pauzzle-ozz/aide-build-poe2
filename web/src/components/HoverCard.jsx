// Infobulles « cartes » (arbre, équipement, gemmes) :
// - elles s'ouvrent quand la souris se pose, et se ferment dès qu'elle quitte l'élément ;
// - la souris passe au travers : elles ne retiennent ni un mouvement, ni un clic. Elles se posent derrière elle, ou au-dessus du
//   talent dans l'arbre, comme en jeu (carte-place.js) ;
// - un clic droit sur l'élément ÉPINGLE sa carte : elle reste ouverte, et ses mots soulignés donnent leur définition ;
// - un clic en dehors (ou Échap) ferme une carte épinglée. Ce premier clic ne fait rien d'autre, pour ne pas
//   allouer un passif ou changer d'objet par mégarde.
// Au doigt (téléphone), il n'y a pas de survol : le navigateur simule un survol à chaque toucher,
// on l'ignore ; les pages ouvrent la carte d'un toucher avec open() (elle s'affiche alors en bas d'écran).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { suivre } from '../carte-place.js';
import { isTouchInput } from '../mobile.js';
import { useRetour } from '../tel/retour.jsx';

const OUVRIR = 90; // la souris se pose : en traversant l'arbre, rien ne s'ouvre
const OUVRIR_COLONNE = 160; // même chose dans une liste, qu'on parcourt plus lentement
const CHANGER = 60; // une carte est déjà ouverte : la suivante la remplace
const FERMER = 40; // juste de quoi passer d'un élément à son voisin sans clignoter
const CALME = 450; // après une fermeture, l'élément qui arrive sous la souris immobile n'ouvre pas sa carte

// sens du mouvement, le même pour toutes les cartes
let route = null;
if (typeof window !== 'undefined') window.addEventListener('mousemove', (e) => { route = suivre(route, e.clientX, e.clientY); }, { capture: true, passive: true });

export function useHoverCard() {
  const [card, setCard] = useState(null); // { key, payload, x, y, dock, ancre, el, route, locked }
  const st = useRef({ card: null, attente: null, hideT: 0, showT: 0, swallowUntil: 0, calme: 0, el: null });
  st.current.card = card;

  const clearTimers = () => {
    clearTimeout(st.current.hideT);
    clearTimeout(st.current.showT);
    st.current.attente = null;
  };

  // opts.dock = 'right' | 'left' : carte collée au bord d'une colonne (x = bord), qui suit la souris en hauteur
  // opts.ancre = { x, y, r, zone } : talent de l'arbre (centre et rayon à l'écran) ; la carte se pose au-dessus et ne suit pas la souris
  // opts.el = élément survolé : s'il disparaît (liste filtrée, gemme choisie), sa carte se ferme ; un clic droit dessus l'épingle
  const show = useCallback((key, payload, x, y, opts = {}) => {
    const s = st.current;
    const c = s.card;
    if (c?.locked || isTouchInput() || Date.now() < s.calme) return;
    clearTimers();
    if (c && c.key === key) {
      // la même carte, dont le talent a bougé (arbre glissé, zoom) : elle le suit
      if (c.payload !== payload || opts.ancre) setCard((p) => (p && p.key === key ? { ...p, payload, ancre: opts.ancre || null } : p));
      return;
    }
    s.attente = { key, payload, x, y, dock: opts.dock || null, ancre: opts.ancre || null, el: opts.el || null, locked: false };
    s.showT = setTimeout(() => {
      const next = s.attente;
      s.attente = null;
      if (next && !s.card?.locked) setCard({ ...next, route });
    }, c ? CHANGER : opts.dock ? OUVRIR_COLONNE : OUVRIR);
  }, []);

  // la carte suit la souris tant qu'on reste sur l'élément survolé
  const follow = useCallback((key, x, y) => {
    const s = st.current;
    if (s.attente?.key === key) Object.assign(s.attente, { x, y });
    const c = s.card;
    if (!c || c.locked || c.key !== key || (c.x === x && c.y === y)) return;
    setCard((p) => (p && p.key === key && !p.locked ? { ...p, x, y } : p));
  }, []);

  const hide = useCallback(() => {
    const s = st.current;
    clearTimers();
    if (!s.card || s.card.locked) return;
    s.hideT = setTimeout(() => {
      if (!s.card?.locked) setCard(null);
    }, FERMER);
  }, []);

  const close = useCallback(() => {
    clearTimers();
    st.current.calme = Date.now() + CALME;
    setCard(null);
  }, []);

  // ouverture directe, carte épinglée (toucher sur un téléphone, clic droit à la souris)
  const open = useCallback((key, payload, x = 0, y = 0, opts = {}) => {
    clearTimers();
    setCard({ key, payload, x, y, dock: opts.dock || null, ancre: opts.ancre || null, el: opts.el || null, route, locked: true });
  }, []);

  // élément survolé retiré de la page : la souris ne le « quitte » jamais, on ferme sa carte nous-mêmes
  useEffect(() => {
    if (!card?.el || card.locked) return;
    const t = setInterval(() => {
      if (!card.el.isConnected) close();
    }, 150);
    return () => clearInterval(t);
  }, [card, close]);

  // page quittée : sa carte se ferme avec elle
  useEffect(() => close, [close]);

  // Clic en dehors d'une carte épinglée : on la ferme et on « avale » ce clic (mousedown -> mouseup -> click)
  useEffect(() => {
    const s = st.current;
    const inside = (t) => (s.el && s.el.contains(t)) || t?.closest?.('.term-popup');
    const down = (e) => {
      if (!s.card?.locked || inside(e.target)) return;
      s.swallowUntil = Date.now() + 700;
      e.stopPropagation();
      e.preventDefault();
      close();
    };
    const swallow = (e) => {
      if (Date.now() < s.swallowUntil) {
        e.stopPropagation();
        e.preventDefault();
        if (e.type === 'click') s.swallowUntil = 0;
        return true;
      }
      return false;
    };
    const menu = (e) => {
      if (swallow(e) || isTouchInput()) return;
      // clic droit sur l'élément survolé, même si sa carte n'a pas encore eu le temps de s'ouvrir
      const c = s.attente || s.card;
      if (!c?.el?.contains(e.target) || c.locked) return;
      e.preventDefault();
      clearTimers();
      setCard({ ...c, route: c.route || route, locked: true });
    };
    const key = (e) => {
      if (e.key === 'Escape' && s.card?.locked) {
        e.stopPropagation();
        e.preventDefault();
        close();
      }
    };
    window.addEventListener('mousedown', down, true);
    window.addEventListener('mouseup', swallow, true);
    window.addEventListener('click', swallow, true);
    window.addEventListener('contextmenu', menu, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('mousedown', down, true);
      window.removeEventListener('mouseup', swallow, true);
      window.removeEventListener('click', swallow, true);
      window.removeEventListener('contextmenu', menu, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [close]);

  useRetour(card?.locked, close);

  // Propriétés à passer à l'infobulle affichée
  const cardProps = useMemo(
    () => card && { locked: card.locked, dock: card.dock, ancre: card.ancre, route: card.route, setEl: (el) => (st.current.el = el), onClose: close },
    [card, close],
  );

  return { card, show, open, follow, hide, close, cardProps };
}

/**
 * Habillage commun : bouton de fermeture + ce que fait le clic droit. Pas de consigne sur un talent de l'arbre : sa carte est
 * celle du jeu, et l'arbre dit lui-même ce que fait le clic droit.
 */
export function CardChrome({ card }) {
  if (!card) return null;
  if (!card.locked) return card.ancre ? null : <div className="card-hint">Clic droit : garder cette carte ouverte et lire ses mots soulignés</div>;
  return (
    <>
      <button className="card-x" title="Fermer (Échap)" aria-label="Fermer la carte" onClick={card.onClose}>
        ✕
      </button>
      <div className="card-hint locked">
        {isTouchInput()
          ? 'Touchez un mot souligné pour sa définition. Touchez en dehors ou ✕ pour fermer.'
          : 'Carte épinglée. Cliquez sur un mot souligné pour sa définition, en dehors pour fermer.'}
      </div>
    </>
  );
}
