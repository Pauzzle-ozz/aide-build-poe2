// Une page de l'application : son titre, ses actions, son contenu. Elle occupe toute la place à droite du menu.
export default function Page({ titre, actions, className = '', children }) {
  return (
    <section className={`page ${className}`} aria-label={titre}>
      <header className="page-tete">
        <h1>{titre}</h1>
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
