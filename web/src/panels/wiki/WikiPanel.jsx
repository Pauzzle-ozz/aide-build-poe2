// Le wiki : tout ce que contient le jeu, sans lien avec un build ; un bouton permet d'essayer dans le bac à sable.
// L'endroit où l'on est (accueil, rubrique, fiche) vient de l'adresse : « retour » du navigateur et liens marchent partout.
import { useCallback, useEffect, useRef, useState } from 'react';
import Page from '../../components/Page.jsx';
import { adresseDe, courtId, estPageWiki, MON_PERSONNAGE, rubriqueParMot } from '../../adresse.js';
import { useLang } from '../../lang.jsx';
import { useIsMobile } from '../../mobile.js';
import { pile } from '../../tel/pile.js';
import WikiTel from '../../tel/WikiTel.jsx';
import { trouverArticle } from '../../wiki.js';
import Accueil from './Accueil.jsx';
import MonPersonnage, { useMonPersonnage } from './MonPersonnage.jsx';
import RechercheIntelligente from './RechercheIntelligente.jsx';
import Rubrique from './Rubrique.jsx';

/**
 * wiki : { rubrique, id }, d'après l'adresse ; allerWiki(rubrique, id) ; demande : { q }, recherche montrée par Claude ;
 * origineDe(cle) : la page de l'outil d'où l'on a ouvert cette fiche, { nom, revenir }
 */
export default function WikiPanel({ wiki, allerWiki, demande, origineDe, ...ctx }) {
  const { data, build } = ctx;
  const { rubrique, id } = wiki;
  const { lang } = useLang();
  const mobile = useIsMobile();
  const [perso, changerPerso, reprendrePerso] = useMonPersonnage(data, build);
  // téléphone : tout le monde d'abord, le personnage est un filtre qu'on voit posé
  const [cls, setCls] = useState(mobile ? 'all' : perso.classe);
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState({ rubrique: null, q: '' }); // le filtre d'une rubrique ne suit pas dans les autres
  const retours = useRef(new Map()); // fiche -> d'où on l'a ouverte dans le wiki
  const cle = `${rubrique}/${id}`;
  const depuis = retours.current.get(cle);

  useEffect(() => {
    if (demande) setRecherche(demande.q);
  }, [demande]);
  useEffect(() => {
    const nom = (id && !estPageWiki(rubrique) && trouverArticle(data, lang, rubrique, id)?.it.name) || rubriqueParMot.get(rubrique)?.nom;
    document.title = `${nom ? `${nom}, wiki` : 'Wiki'} - Aide Build PoE2`;
  }, [data, lang, rubrique, id]);

  const ouvrir = useCallback((r = null, i = null, d = null) => {
    const c = `${r}/${i == null ? null : courtId(i)}`;
    if (d) retours.current.set(c, d);
    else retours.current.delete(c);
    allerWiki(r, i);
  }, [allerWiki]);
  const revenir = () => {
    retours.current.delete(cle);
    if (mobile) pile.revenirA(adresseDe('library', null, depuis));
    else allerWiki(depuis.rubrique, depuis.id);
  };
  const chercherDans = (r, q, choix, classe = 'all') => { // tous les personnages : le nombre annoncé les compte tous
    setFiltre({ rubrique: r, q, choix });
    setCls(classe);
    ouvrir(r);
  };
  const dansRubrique = {
    rubrique,
    id,
    q: filtre.rubrique === rubrique ? filtre.q : '',
    setQ: (q) => setFiltre({ rubrique, q }),
    choixVoulu: filtre.rubrique === rubrique ? filtre.choix : undefined,
    choixPris: () => setFiltre((f) => (f.choix ? { ...f, choix: undefined } : f)),
    cls,
    setCls,
    ouvrir,
    chercherDans,
  };
  const monPersonnage = { perso, changer: changerPerso, reprendre: reprendrePerso, ouvrir, chercherDans };
  if (mobile) {
    return (
      <WikiTel
        {...ctx}
        {...dansRubrique}
        monPersonnage={monPersonnage}
        recherche={recherche}
        setRecherche={setRecherche}
        depuis={depuis}
        retour={depuis ? { nom: depuis.nom, revenir } : origineDe(cle)}
        versListe={() => pile.revenirA(adresseDe('library', null, { rubrique }))}
        versAccueil={() => pile.revenirA(adresseDe('library'))}
      />
    );
  }
  return (
    <Page titre={rubriqueParMot.get(rubrique)?.nom || 'Wiki'} className={`library ${rubrique && !estPageWiki(rubrique) ? '' : 'accueil'}`}>
      {rubrique === MON_PERSONNAGE.mot ? <MonPersonnage {...ctx} {...monPersonnage} />
        : estPageWiki(rubrique) ? <RechercheIntelligente data={data} build={build} chemin={id} ouvrir={ouvrir} /> : !rubrique ? <Accueil data={data} build={build} perso={perso} q={recherche} setQ={setRecherche} ouvrir={ouvrir} chercherDans={chercherDans} />
        : <Rubrique {...ctx} key={rubrique} {...dansRubrique} depuis={depuis} retour={depuis ? { nom: depuis.nom, revenir } : origineDe(cle)} />}
    </Page>
  );
}
