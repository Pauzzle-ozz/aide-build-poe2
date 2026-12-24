// Téléphone : cinq onglets en bas d'écran (Arbre, Équipement, Gemmes, Personnage, Plus) à la place du menu de gauche.
// « Plus » donne les trois espaces (votre build, le bac à sable, le wiki), les autres pages et la langue des textes du jeu.
import { useEffect, useState } from 'react';
import { ESPACES, espaceDe, nomDePage, PAGES, pageParId, SANDBOX_ID } from '../adresse.js';
import { WEB } from '../api.js';
import Icone from './Icone.jsx';
import { LangueBouton } from './Menu.jsx';
import ClaudeButton from './ClaudeConnect.jsx';

const ONGLETS = ['tree', 'items', 'skills', 'stats'];
const PLUS = PAGES.filter((p) => !ONGLETS.includes(p.id) && !p.sous && p.id !== 'library');

export default function MobileNav({ page, build, aller, allerEspace, showToast }) {
  const [plus, setPlus] = useState(false);
  // le menu se ferme dès qu'une page s'ouvre par un autre chemin (Claude, lien…)
  useEffect(() => setPlus(false), [page, build.id]);
  const ouvrir = (id) => {
    setPlus(false);
    aller(id);
  };
  const bac = build.id === SANDBOX_ID;
  const espace = espaceDe(page, build.id);
  return (
    <>
      {plus && (
        <div className="m-sheet-back" onClick={() => setPlus(false)}>
          <div className="m-sheet" role="dialog" aria-label="Autres pages" onClick={(e) => e.stopPropagation()}>
            <div className="m-espaces" role="group" aria-label="Espaces">
              {ESPACES.map((e) => (
                <button key={e.id} className={`m-espace ${e.id} ${espace === e.id ? 'on' : ''}`} aria-current={espace === e.id || undefined} onClick={() => { setPlus(false); allerEspace(e.id); }}>
                  <Icone nom={e.icone} taille={26} />
                  <span>{e.nom}</span>
                </button>
              ))}
            </div>
            <div className="m-sheet-grid">
              {PLUS.filter((p) => !bac || p.id !== 'builds').map((p) => (
                <button key={p.id} className={`m-tile ${page === p.id ? 'on' : ''}`} aria-current={page === p.id ? 'page' : undefined} onClick={() => ouvrir(p.id)}>
                  <Icone nom={p.icone} taille={24} />
                  <span>{nomDePage(p.id, build.id)}</span>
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
      <nav className={`mobile-nav ${bac ? 'bac' : ''}`} aria-label={bac ? 'Pages du bac à sable' : 'Pages'}>
        {ONGLETS.map((id) => {
          const p = pageParId.get(id);
          const on = !plus && page === id;
          return (
            <button key={id} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} aria-label={nomDePage(id, build.id)} data-range-arbre={id === 'tree' ? '' : undefined} onClick={() => ouvrir(id)}>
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
