// Le wiki : tout ce que contient le jeu, sans lien avec un build ; un bouton permet d'essayer dans le bac à sable.
// L'endroit où l'on est (accueil, rubrique, fiche) vient de l'adresse : « retour » du navigateur et liens marchent partout.
import { useCallback, useEffect, useRef, useState } from 'react';
import Page from '../../components/Page.jsx';
import { RUBRIQUES, courtId, rubriqueParMot } from '../../adresse.js';
import { useLang } from '../../lang.jsx';
import { useIsMobile } from '../../mobile.js';
import { trouverArticle } from '../../wiki.js';
import Accueil from './Accueil.jsx';
import Rubrique from './Rubrique.jsx';
import { LienWiki } from './Entree.jsx';

/** Téléphone : les rubriques en haut de la page (sur ordinateur, elles sont dans le menu). */
function Onglets({ rubrique, ouvrir }) {
  const ici = useRef(null);
  useEffect(() => {
    ici.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [rubrique]);
  return (
    <nav className="wiki-onglets" aria-label="Rubriques du wiki" ref={ici}>
      {[{ mot: null, nom: 'Recherche' }, ...RUBRIQUES].map((r) => (
        <LienWiki key={r.nom} rubrique={r.mot} ouvrir={ouvrir} className={`btn ${rubrique === r.mot ? 'active' : ''}`} aria-current={rubrique === r.mot ? 'page' : undefined}>{r.nom}</LienWiki>
      ))}
    </nav>
  );
}

/** wiki : { rubrique, id }, d'après l'adresse ; allerWiki(rubrique, id) ; demande : { q }, recherche montrée par Claude */
export default function WikiPanel({ wiki, allerWiki, demande, ...ctx }) {
  const { data, build } = ctx;
  const { rubrique, id } = wiki;
  const { lang } = useLang();
  const mobile = useIsMobile();
  const [cls, setCls] = useState(build.class);
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState({ rubrique: null, q: '' }); // le filtre d'une rubrique ne suit pas dans les autres
  const retours = useRef(new Map()); // fiche -> d'où on l'a ouverte
  const cle = `${rubrique}/${id}`;
  const retour = retours.current.get(cle);

  useEffect(() => {
    if (demande) setRecherche(demande.q);
  }, [demande]);
  useEffect(() => {
    const nom = (id && trouverArticle(data, lang, rubrique, id)?.it.name) || rubriqueParMot.get(rubrique)?.nom;
    document.title = `${nom ? `${nom}, wiki` : 'Wiki'} - Aide Build PoE2`;
  }, [data, lang, rubrique, id]);

  const ouvrir = useCallback((r = null, i = null, depuis = null) => {
    const c = `${r}/${i == null ? null : courtId(i)}`;
    if (depuis) retours.current.set(c, depuis);
    else retours.current.delete(c);
    allerWiki(r, i);
  }, [allerWiki]);
  const revenir = () => {
    retours.current.delete(cle);
    allerWiki(retour.rubrique, retour.id);
  };
  const chercherDans = (r, q, choix) => {
    setFiltre({ rubrique: r, q, choix });
    setCls('all'); // le nombre annoncé compte tous les personnages
    ouvrir(r);
  };
  const outils = mobile && <Onglets rubrique={rubrique} ouvrir={ouvrir} />;
  return (
    <Page titre={rubriqueParMot.get(rubrique)?.nom || 'Wiki'} className={`library ${rubrique ? '' : 'accueil'}`}>
      {!rubrique ? <Accueil data={data} build={build} q={recherche} setQ={setRecherche} ouvrir={ouvrir} chercherDans={chercherDans} outils={outils} /> : (
        <Rubrique
          {...ctx}
          key={rubrique}
          rubrique={rubrique}
          id={id}
          q={filtre.rubrique === rubrique ? filtre.q : ''}
          setQ={(q) => setFiltre({ rubrique, q })}
          choixVoulu={filtre.rubrique === rubrique ? filtre.choix : undefined}
          choixPris={() => setFiltre((f) => (f.choix ? { ...f, choix: undefined } : f))}
          cls={cls}
          setCls={setCls}
          retour={retour}
          ouvrir={ouvrir}
          revenir={revenir}
          // fermer la fiche (téléphone) : retour aux résultats d'où elle vient, sinon à la liste
          fermer={() => (retour && !retour.rubrique ? revenir() : ouvrir(rubrique))}
          chercherDans={chercherDans}
          outils={outils}
        />
      )}
    </Page>
  );
}
