// Téléphone : cinq onglets en bas d'écran (Arbre, Équipement, Gemmes, Personnage, Plus) à la place du menu de gauche.
// « Plus » donne les autres pages et la langue des textes du jeu.
import { useEffect, useState } from 'react';
import { PAGES, pageParId } from '../adresse.js';
import { WEB } from '../api.js';
import Icone from './Icone.jsx';
import { LangueBouton } from './Menu.jsx';
import ClaudeButton from './ClaudeConnect.jsx';

const ONGLETS = ['tree', 'items', 'skills', 'stats'];
const PLUS = PAGES.filter((p) => !ONGLETS.includes(p.id) && !p.sous);

export default function MobileNav({ page, aller, showToast }) {
  const [plus, setPlus] = useState(false);
  // le menu se ferme dès qu'une page s'ouvre par un autre chemin (Claude, lien…)
  useEffect(() => setPlus(false), [page]);
  const ouvrir = (id) => {
    setPlus(false);
    aller(id);
  };
  return (
    <>
      {plus && (
        <div className="m-sheet-back" onClick={() => setPlus(false)}>
          <div className="m-sheet" role="dialog" aria-label="Autres pages" onClick={(e) => e.stopPropagation()}>
            <div className="m-sheet-grid">
              {PLUS.map((p) => (
                <button key={p.id} className={`m-tile ${page === p.id ? 'on' : ''}`} aria-current={page === p.id ? 'page' : undefined} onClick={() => ouvrir(p.id)}>
                  <Icone nom={p.icone} taille={24} />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
            <div className="m-sheet-row">
              <span>Langue des textes du jeu</span>
              <LangueBouton />
            </div>
            {WEB && (
              <div className="m-sheet-row">
                <span>Connecter Claude</span>
                <ClaudeButton showToast={showToast} />
              </div>
            )}
          </div>
        </div>
      )}
      <nav className="mobile-nav" aria-label="Pages">
        {ONGLETS.map((id) => {
          const p = pageParId.get(id);
          const on = !plus && page === id;
          return (
            <button key={id} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} data-range-arbre={id === 'tree' ? '' : undefined} onClick={() => ouvrir(id)}>
              <Icone nom={p.icone} />
              <span>{p.court || p.label}</span>
            </button>
          );
        })}
        <button className={plus || !ONGLETS.includes(page) ? 'on' : ''} aria-expanded={plus} aria-haspopup="dialog" onClick={() => setPlus((v) => !v)}>
          <Icone nom="menu" />
          <span>Plus</span>
        </button>
      </nav>
    </>
  );
}
