// Le bouton « retour » du téléphone ferme d'abord ce qui est ouvert (fiche d'un passif, objet, filtres…), et ne change de
// page qu'ensuite. Chaque chose ouverte prend une place dans l'historique, sur la même adresse.
//   état d'une place : { avant : adresse d'où l'on vient, sous : nombre de choses ouvertes }
// Fermer à l'écran ne recule pas dans l'historique (cela pourrait défaire une page qui s'ouvre au même moment) : la place
// reste, elle resservira, et « retour » la passe sans s'y arrêter.
export function creerPile(h) {
  const ouverts = [];
  const ici = () => ({ adresse: h.adresse(), sous: h.etat()?.sous || 0 });
  let dernier = ici();
  const noter = () => (dernier = ici());
  return {
    /** Aller à une adresse. remplacer : sans garder celle d'où l'on vient */
    aller(adresse, remplacer) {
      if (h.adresse() === adresse) return;
      if (remplacer) h.remplacer(null, adresse);
      else h.pousser({ avant: h.adresse() }, adresse);
      noter();
    },
    /** Quelque chose s'ouvre par-dessus la page ; fermer() : ce que fera « retour ». Rend de quoi dire qu'il est fermé. */
    ouvrir(fermer) {
      const o = { fermer };
      ouverts.push(o);
      if (ici().sous < ouverts.length) {
        h.pousser({ ...h.etat(), sous: ouverts.length }, h.adresse());
        noter();
      }
      return () => {
        const i = ouverts.indexOf(o);
        if (i >= 0) ouverts.splice(i, 1);
      };
    },
    /** À chaque « retour » ou « avance » du navigateur. */
    surRetour() {
      const avant = dernier;
      const { adresse, sous } = noter();
      if (adresse !== avant.adresse) return; // une autre page : ce qui était ouvert s'en va avec l'ancienne
      let ferme = false;
      while (ouverts.length > sous) {
        ferme = true;
        ouverts.pop().fermer();
      }
      if (!ferme && sous < avant.sous) h.reculer(1);
    },
    /** Revenir à une adresse : par l'historique si on en vient, sinon en y allant. */
    revenirA(adresse) {
      if (h.etat()?.avant === adresse) h.reculer(1 + ici().sous);
      else h.naviguer(adresse);
    },
    get taille() {
      return ouverts.length;
    },
  };
}

const navigateur = {
  adresse: () => window.location.hash,
  etat: () => window.history.state,
  pousser: (etat, adresse) => window.history.pushState(etat, '', adresse),
  remplacer: (etat, adresse) => window.history.replaceState(etat, '', adresse),
  reculer: (n) => window.history.go(-n),
  naviguer: (adresse) => (window.location.hash = adresse), // déclenche « popstate » : l'application suit
};
export const pile = typeof window === 'undefined' ? null : creerPile(navigateur);
if (pile) window.addEventListener('popstate', () => pile.surRetour());
