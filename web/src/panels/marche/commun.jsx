// Ce que la liste du marché, sa fiche et le wiki ont en commun : lien vers un prix, image d'un objet ou d'une monnaie, courbe de la semaine.
import { img } from '../../api.js';
import { adresseDe } from '../../adresse.js';
import Icone from '../../components/Icone.jsx';
import { useLang } from '../../lang.jsx';

/** Lien vers un prix : clic simple dans l'outil, clic avec Ctrl dans un autre onglet. */
export function LienMarche({ id, aller, children, ...reste }) {
  return (
    <a
      {...reste}
      href={adresseDe('marche', null, id)}
      onClick={(e) => {
        e.stopPropagation(); // dans un tableau, toute la ligne se clique
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // autre onglet, autre fenêtre : au navigateur
        e.preventDefault();
        aller(id);
      }}
    >
      {children}
    </a>
  );
}

export const ImageArticle = ({ a }) => (
  <span className="marche-image">{a.icone ? <img src={img(a.icone)} alt="" loading="lazy" /> : <Icone nom={a.unique ? 'unique' : 'balance'} />}</span>
);

const ORBES = { divine: 'CurrencyModValues', chaos: 'CurrencyRerollRare', exalted: 'CurrencyAddModToRare' };
export function IconeMonnaie({ id }) {
  const { raw } = useLang();
  const icone = raw.objets.artisanat.get(ORBES[id])?.icone;
  return icone ? <img className="icone-monnaie" src={img(icone)} alt="" /> : null;
}

/** Points d'une courbe dans un cadre : [[x, y] ou null si ce jour n'a pas de prix]. */
export function pointsDe(courbe, largeur, hauteur, bord) {
  const connus = courbe.filter((v) => v !== null);
  const [min, max] = [Math.min(...connus), Math.max(...connus)];
  const y = (v) => (max === min ? hauteur / 2 : bord + ((max - v) / (max - min)) * (hauteur - 2 * bord));
  return courbe.map((v, i) => (v === null ? null : [bord + (i / (courbe.length - 1)) * (largeur - 2 * bord), y(v)]));
}
export const traceDe = (points) => points.filter(Boolean).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** La semaine en petit, à côté de son pourcentage. */
export function Courbe({ semaine }) {
  const points = pointsDe(semaine.courbe, 64, 22, 3);
  const [x, y] = points.findLast(Boolean);
  return (
    <svg className="marche-courbe" viewBox="0 0 64 22" width="64" height="22" aria-hidden="true">
      <path d={traceDe(points)} />
      <circle cx={x} cy={y} r="2.2" />
    </svg>
  );
}
