// Une page de l'application : son titre, ses actions, son contenu. Elle occupe toute la place à droite du menu.
import { useIsMobile } from '../mobile.js';
import { TeteSous } from '../tel/retour.jsx';

/**
 * libre : page sans build (Mes builds, Aide…). Sur téléphone, les pages d'un build n'écrivent pas leur titre : l'onglet allumé le dit.
 * retour : { nom, revenir }, la page d'où l'on vient (téléphone)
 */
export default function Page({ titre, actions, className = '', libre, retour, children }) {
  const mobile = useIsMobile();
  const muette = mobile && !libre;
  return (
    <section className={`page ${className}`} aria-label={titre}>
      {mobile && retour && <TeteSous mot={retour.nom} revenir={retour.revenir} />}
      <header className={`page-tete ${muette ? 'muette' : ''} ${muette && !actions ? 'cache-lecteur' : ''}`}>
        <h1 className={muette ? 'cache-lecteur' : undefined}>{titre}</h1>
        {actions && <div className="page-actions">{actions}</div>}
      </header>
      <div className="page-corps">{children}</div>
    </section>
  );
}

/** Page vide ou partie vide : ce qu'on peut y faire, et le bouton pour commencer. */
export function Vide({ titre, children, action }) {
  return (
    <div className="vide">
      {titre && <p className="vide-titre">{titre}</p>}
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
