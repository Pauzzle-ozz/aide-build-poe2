// Où poser l'infobulle au survol : derrière la souris, jamais du côté où elle va.
// Sans module du navigateur : essayé par les tests.

const DEMI_TOUR = 36; // pixels parcourus dans l'autre sens avant de changer de côté (une main qui tremble ne compte pas)
const ECART = 18; // entre la souris et la carte
const MARGE = 8; // avec le bord de l'écran

/** Un axe : `vers` est le sens du mouvement (1 : droite ou bas), `bout` le point le plus loin atteint dans ce sens. */
function axe({ vers, bout }, p) {
  if ((p - bout) * vers >= 0) return { vers, bout: p };
  return Math.abs(p - bout) > DEMI_TOUR ? { vers: -vers, bout: p } : { vers, bout };
}

/** Suit la souris : à appeler à chaque mouvement, avec ce que rendait l'appel d'avant (null au début). */
export function suivre(route, x, y) {
  if (!route) return { h: { vers: -1, bout: x }, v: { vers: -1, bout: y } };
  return { h: axe(route.h, x), v: axe(route.v, y) };
}

const borner = (p, taille, ecran) => Math.max(MARGE, Math.min(p, ecran - taille - MARGE));
/** Une carte déjà posée, dont la taille a changé : elle ne bouge que pour rester dans l'écran. */
export const garder = ({ left, top }, w, h, ecran) => ({ left: borner(left, w, ecran.w), top: borner(top, h, ecran.h) });

/**
 * @param x, y la souris ; w, h la taille de la carte ; ecran { w, h } ; route : voir suivre()
 * @param dock 'right' | 'left' : carte collée au bord d'une colonne (x = ce bord), à la hauteur de la souris
 */
export function placer({ x, y, w, h, ecran, dock, route }) {
  if (dock) {
    const left = dock === 'right' ? x + 10 : x - w - 10;
    return { left: borner(left, w, ecran.w), top: borner(y - 28, h, ecran.h) };
  }
  const adroite = x + ECART;
  const agauche = x - w - ECART;
  const tient = { droite: adroite + w <= ecran.w - MARGE, gauche: agauche >= MARGE };
  const voulu = route?.h.vers > 0 ? 'gauche' : 'droite'; // la souris va à droite : la carte reste à gauche
  const autre = voulu === 'gauche' ? 'droite' : 'gauche';
  const cote = tient[voulu] || !tient[autre] ? voulu : autre;
  // elle descend : la carte s'étend vers le haut ; elle monte : vers le bas
  const top = route?.v.vers > 0 ? y + ECART - h : y - ECART;
  return { left: borner(cote === 'droite' ? adroite : agauche, w, ecran.w), top: borner(top, h, ecran.h) };
}
