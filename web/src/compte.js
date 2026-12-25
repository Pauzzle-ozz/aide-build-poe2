// Compte du site, côté interface : son état, et le moment d'échanger avec lui (à l'ouverture, au retour sur la page, avant de la
// quitter). Le reste est dans src/core/mon-compte.mjs.
import { useCallback, useEffect, useRef, useState } from 'react';
import { get, post } from './api.js';

const REPOS = 20_000; // pas deux fois de suite en changeant d'onglet
const RONDE = 120_000; // page restée affichée : un autre appareil a pu changer quelque chose

export function useCompte(showToast) {
  const [compte, setCompte] = useState(null); // null tant qu'on ne sait pas
  const dernier = useRef(null);
  const recevoir = useCallback(({ doubles, ...etat }) => {
    dernier.current = etat;
    setCompte(etat);
    if (doubles?.length) showToast(`Changé aussi sur un autre appareil : les deux versions sont gardées. À part : ${doubles.map((n) => `« ${n} »`).join(', ')}.`);
  }, [showToast]);

  useEffect(() => {
    let fait = 0;
    const synchro = () => {
      fait = Date.now();
      post('/api/mon-compte/synchro').then(recevoir, () => {});
    };
    const pret = () => dernier.current?.pseudo && !dernier.current.expire;
    get('/api/mon-compte').then((e) => {
      recevoir(e);
      if (pret()) synchro();
    }, () => {});
    const vue = () => {
      if (!pret()) return;
      if (document.visibilityState === 'hidden' ? dernier.current.attente : Date.now() - fait > REPOS) synchro();
    };
    const retour = () => pret() && synchro();
    const ronde = setInterval(() => document.visibilityState === 'visible' && retour(), RONDE);
    document.addEventListener('visibilitychange', vue);
    window.addEventListener('online', retour);
    return () => {
      clearInterval(ronde);
      document.removeEventListener('visibilitychange', vue);
      window.removeEventListener('online', retour);
    };
  }, []);

  return { compte, recevoirCompte: recevoir };
}

const s = (n) => (n > 1 ? 's' : '');
/** Où en est le compte, en quelques mots. */
export function resumeCompte(c) {
  if (c.expire) return 'Reconnectez-vous pour retrouver vos builds';
  if (c.enCours) return 'Mise à jour…';
  if (c.erreur) return `${c.attente ? `${c.attente} changement${s(c.attente)} en attente` : 'Pas à jour'} : le site ne répond pas`;
  return `${c.nombre} build${s(c.nombre)} dans votre compte${c.attente ? `, ${c.attente} changement${s(c.attente)} à envoyer` : ', tout est à jour'}`;
}
