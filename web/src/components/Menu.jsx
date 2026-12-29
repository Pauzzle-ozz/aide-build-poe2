// Menu de gauche (ordinateur) : l'accueil, les quatre espaces (votre build, le bac à sable, le wiki, le marché), les pages, rubriques ou rayons de celui qu'on regarde, avec le
// nom du build ouvert et le bouton de son labo, la miniature de l'arbre, puis l'aide, la langue et la connexion à son IA.
import { useEffect, useState } from 'react';
import { ESPACES, espaceDe, nomDePage, PAGES_WIKI, estConnecte, pageParId, pagesDuBuild, RUBRIQUES, SANDBOX_ID } from '../adresse.js';
import { estEssai } from '@core/essai-id.mjs';
import { RAYONS } from '@core/marche.mjs';
import { WEB } from '../api.js';
import { useLang } from '../lang.jsx';
import Icone from './Icone.jsx';
import BuildOuvert from './BuildOuvert.jsx';
import MiniArbre from './MiniArbre.jsx';
import BoutonIA from './ConnecterIA.jsx';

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

/** rayon : celui que montre le marché ; null pendant une recherche, qui les parcourt tous. */
export default function Menu({ page, wiki, allerWiki, rayon, allerMarche, aller, allerEspace, data, build, builds, actions, switchBuild, comparable, connected, showToast, compte }) {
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
  // depuis l'aide, les pages du build ouvert restent à portée
  const deplie = espace || (build.id === SANDBOX_ID ? 'bac' : 'build');
  const entree = (p, nom, ouvrir) => (
    <button
      key={p.id}
      className={`menu-entree ${ici === p.id ? 'on' : ''}`}
      aria-current={page === p.id ? 'page' : undefined}
      aria-label={nom}
      title={replie ? nom : p.touche && `Raccourci : ${p.touche}`}
      onClick={ouvrir}
    >
      <Icone nom={p.icone} />
      <span className="menu-mot">{nom}</span>
    </button>
  );
  const pageDe = (p, espaceId) => entree(p, nomDePage(p.id, espaceId === 'bac' ? SANDBOX_ID : build.id === SANDBOX_ID ? null : build.id), () => allerEspace(espaceId, p.id));
  const rubrique = (r, ouverte, ouvrir) => (
    <button key={r.mot} className={`menu-entree ${ouverte === r.mot ? 'on' : ''}`} aria-current={ouverte === r.mot ? 'page' : undefined} aria-label={r.nom} title={replie ? r.nom : undefined} onClick={() => ouvrir(r.mot)}>
      <Icone nom={r.icone} />
      <span className="menu-mot">{r.court || r.nom}</span>
    </button>
  );
  const pages = {
    build: () => (
      <>
        {pageDe(pageParId.get('builds'), 'build')}
        <BuildOuvert build={build} builds={builds} actions={actions} switchBuild={switchBuild} replie={replie} />
        {pagesDuBuild(build, comparable).map((p) => pageDe(p, 'build'))}
      </>
    ),
    bac: () => pagesDuBuild(build).map((p) => pageDe(p, 'bac')),
    wiki: () => [...PAGES_WIKI, ...RUBRIQUES].map((r) => rubrique(r, wiki.rubrique, allerWiki)),
    marche: () => RAYONS.map((r) => rubrique(r, rayon, allerMarche)),
  };

  return (
    <nav className={`menu ${replie ? 'replie' : ''}`} aria-label="Pages">
      <div className="menu-tete">
        {entree(pageParId.get('accueil'), 'Accueil', () => aller('accueil'))}
        <button className="menu-pli" onClick={basculer} aria-expanded={!replie} aria-label={replie ? 'Déplier le menu' : 'Replier le menu'} title={replie ? 'Déplier le menu' : 'Replier le menu'}>
          <Icone nom={replie ? 'deplier' : 'replier'} taille={18} />
        </button>
      </div>
      {ESPACES.map((e) => {
        const ouvert = deplie === e.id;
        const accueil = e.id === 'wiki' && espace === 'wiki' && !wiki.rubrique;
        return (
          <div key={e.id} className={`menu-espace ${e.id} ${espace === e.id ? 'ici' : ''} ${accueil ? 'accueil' : ''} ${e.id === 'build' && estEssai(build) ? 'labo' : ''}`}>
            <button className="menu-espace-tete" aria-expanded={ouvert} aria-current={accueil ? 'page' : undefined} aria-label={e.nom} title={replie ? e.nom : undefined} onClick={() => allerEspace(e.id)}>
              <Icone nom={e.icone} />
              <span className="menu-mot">{e.nom}</span>
            </button>
            {ouvert && <div className="menu-pages">{pages[e.id]()}</div>}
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
      <div className="menu-groupe">
        {entree(pageParId.get('compte'), estConnecte(compte) ? compte.pseudo : 'Se connecter', () => aller('compte'))}
        {entree(pageParId.get('help'), 'Aide', () => aller('help'))}
      </div>
      <div className="menu-pied">
        <LangueBouton />
        {WEB ? (
          <BoutonIA showToast={showToast} aller={aller} />
        ) : (
          <span className="menu-direct" title={connected ? "Synchronisé en temps réel : votre IA peut piloter l'interface" : 'Connexion au serveur perdue'}>
            <span className={`status-dot ${connected ? 'on' : ''}`} /> <span className="menu-mot">{connected ? 'En direct' : 'Hors ligne'}</span>
          </span>
        )}
      </div>
    </nav>
  );
}
