// Menu de gauche (ordinateur) : une icône et un mot par page, la miniature de l'arbre, puis l'aide, la langue et Claude.
import { useEffect, useState } from 'react';
import { PAGES, pageParId } from '../adresse.js';
import { WEB } from '../api.js';
import { useLang } from '../lang.jsx';
import Icone from './Icone.jsx';
import MiniArbre from './MiniArbre.jsx';
import ClaudeButton from './ClaudeConnect.jsx';

const CLE = 'aide-poe2-menu-replie';
const lire = () => {
  try {
    return localStorage.getItem(CLE);
  } catch {
    return null;
  }
};
const ETROIT = '(max-width: 1120px)';

export function LangueBouton() {
  const { lang, setLang } = useLang();
  return (
    <div className="lang-toggle" role="group" aria-label="Langue des textes du jeu" title="Langue des textes du jeu : passifs, gemmes, objets, définitions. L'interface reste en français.">
      <button className={lang === 'fr' ? 'on' : ''} aria-pressed={lang === 'fr'} onClick={() => setLang('fr')}>FR</button>
      <button className={lang === 'en' ? 'on' : ''} aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
    </div>
  );
}

export default function Menu({ page, aller, data, build, connected, showToast }) {
  // replié par choix, ou tout seul sur un écran étroit tant qu'on n'a rien choisi
  const [choix, setChoix] = useState(lire);
  const [etroit, setEtroit] = useState(() => window.matchMedia(ETROIT).matches);
  useEffect(() => {
    const mq = window.matchMedia(ETROIT);
    const on = () => setEtroit(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const replie = choix == null ? etroit : choix === '1';
  const basculer = () => {
    const v = replie ? '0' : '1';
    setChoix(v);
    try {
      localStorage.setItem(CLE, v);
    } catch {}
  };

  const ici = pageParId.get(page)?.sous || page;
  const entree = (p) => (
    <button
      key={p.id}
      className={`menu-entree ${ici === p.id ? 'on' : ''}`}
      aria-current={page === p.id ? 'page' : undefined}
      aria-label={p.label}
      title={replie ? p.label : `Raccourci : ${p.touche}`}
      onClick={() => aller(p.id)}
    >
      <Icone nom={p.icone} />
      <span className="menu-mot">{p.label}</span>
    </button>
  );
  const duBuild = PAGES.filter((p) => !p.libre && !p.sous);
  const par = (id) => PAGES.find((p) => p.id === id);

  return (
    <nav className={`menu ${replie ? 'replie' : ''}`} aria-label="Pages">
      <div className="menu-tete">
        <span className="menu-marque">Aide Build PoE2</span>
        <button className="menu-pli" onClick={basculer} aria-expanded={!replie} aria-label={replie ? 'Déplier le menu' : 'Replier le menu'} title={replie ? 'Déplier le menu' : 'Replier le menu'}>
          <Icone nom={replie ? 'deplier' : 'replier'} taille={18} />
        </button>
      </div>
      <div className="menu-groupe">
        {entree(par('builds'))}
      </div>
      <div className="menu-groupe">{duBuild.map(entree)}</div>
      <div className="menu-groupe">{entree(par('library'))}</div>
      <div className="menu-vide" />
      <button
        className={`mini-arbre ${page === 'tree' ? 'on' : ''}`}
        data-range-arbre=""
        aria-label={page === 'tree' ? 'Arbre passif (page ouverte)' : "Revenir à l'arbre passif"}
        title={page === 'tree' ? undefined : "Revenir à l'arbre passif, là où vous l'avez laissé"}
        onClick={() => aller('tree')}
      >
        <MiniArbre tree={data.tree} graph={data.graph} build={build} taille={replie ? 44 : 148} />
      </button>
      <div className="menu-groupe">{entree(par('help'))}</div>
      <div className="menu-pied">
        <LangueBouton />
        {WEB ? (
          <ClaudeButton showToast={showToast} />
        ) : (
          <span className="menu-direct" title={connected ? "Synchronisé en temps réel : Claude peut piloter l'interface" : 'Connexion au serveur perdue'}>
            <span className={`status-dot ${connected ? 'on' : ''}`} /> <span className="menu-mot">{connected ? 'En direct' : 'Hors ligne'}</span>
          </span>
        )}
      </div>
    </nav>
  );
}
