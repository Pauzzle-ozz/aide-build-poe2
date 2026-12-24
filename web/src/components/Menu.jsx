// Menu de gauche (ordinateur) : les trois espaces (votre build, le bac à sable, le wiki), les pages de celui qu'on regarde, la
// miniature de l'arbre, puis l'aide, la langue et Claude.
import { useEffect, useState } from 'react';
import { ESPACES, espaceDe, nomDePage, PAGES_BUILD, pageParId, SANDBOX_ID } from '../adresse.js';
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

export default function Menu({ page, aller, allerEspace, data, build, connected, showToast }) {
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
  const espace = espaceDe(page, build.id);
  // depuis le wiki ou l'aide, les pages du build ouvert restent à portée
  const deplie = espace === 'build' || espace === 'bac' ? espace : build.id === SANDBOX_ID ? 'bac' : 'build';
  const entree = (p, nom, ouvrir) => (
    <button
      key={p.id}
      className={`menu-entree ${ici === p.id ? 'on' : ''}`}
      aria-current={page === p.id ? 'page' : undefined}
      aria-label={nom}
      title={replie ? nom : `Raccourci : ${p.touche}`}
      onClick={ouvrir}
    >
      <Icone nom={p.icone} />
      <span className="menu-mot">{nom}</span>
    </button>
  );
  const pages = { build: [pageParId.get('builds'), ...PAGES_BUILD], bac: PAGES_BUILD };

  return (
    <nav className={`menu ${replie ? 'replie' : ''}`} aria-label="Pages">
      <div className="menu-tete">
        <span className="menu-marque">Aide Build PoE2</span>
        <button className="menu-pli" onClick={basculer} aria-expanded={!replie} aria-label={replie ? 'Déplier le menu' : 'Replier le menu'} title={replie ? 'Déplier le menu' : 'Replier le menu'}>
          <Icone nom={replie ? 'deplier' : 'replier'} taille={18} />
        </button>
      </div>
      {ESPACES.map((e) => {
        const liste = deplie === e.id && pages[e.id];
        return (
          <div key={e.id} className={`menu-espace ${e.id} ${espace === e.id ? 'ici' : ''}`}>
            <button className="menu-espace-tete" aria-expanded={pages[e.id] ? !!liste : undefined} aria-current={e.id === 'wiki' && espace === 'wiki' ? 'page' : undefined} aria-label={e.nom} title={replie ? e.nom : undefined} onClick={() => allerEspace(e.id)}>
              <Icone nom={e.icone} />
              <span className="menu-mot">{e.nom}</span>
            </button>
            {liste && <div className="menu-pages">{liste.map((p) => entree(p, nomDePage(p.id, e.id === 'bac' ? SANDBOX_ID : null), () => allerEspace(e.id, p.id)))}</div>}
          </div>
        );
      })}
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
      <div className="menu-groupe">{entree(pageParId.get('help'), 'Aide', () => aller('help'))}</div>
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
