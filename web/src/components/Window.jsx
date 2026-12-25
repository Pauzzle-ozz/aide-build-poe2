// Fenêtre par-dessus la page : elle ne sert qu'à demander une chose courte (les pages sont dans Page.jsx).
import { useEffect } from 'react';
import Icone from './Icone.jsx';
import { useRetour } from '../tel/retour.jsx';

export function Modal({ title, onClose, children }) {
  useRetour(true, onClose);
  useEffect(() => {
    const k = (e) => {
      // une question ouverte par-dessus (Dialog.jsx) passe d'abord : Échap ne ferme qu'elle
      if (e.key !== 'Escape' || document.querySelector('.dialog-back')) return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="window-title">
          {title}
          <button className="window-close" onClick={onClose} title="Fermer (Échap)" aria-label="Fermer"><Icone nom="croix" taille={18} /></button>
        </div>
        <div className="window-body">{children}</div>
      </div>
    </div>
  );
}
