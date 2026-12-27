// Le wiki sur téléphone : un écran à la fois. L'accueil cherche partout et mène aux rubriques ; une rubrique est une liste sous
// sa recherche ; une fiche prend tout l'écran, et la flèche ramène d'où l'on vient. La liste reste dessous, là où on l'a laissée.
import { useEffect, useRef, useState } from 'react';
import { emotionsDe } from '@core/instillation.mjs';
import { ecrireChemin, lireChemin } from '@core/wiki-questions.mjs';
import { adresseDe, MON_PERSONNAGE, RECHERCHE, rubriqueParMot } from '../adresse.js';
import { useLang } from '../lang.jsx';
import Icone from '../components/Icone.jsx';
import Accueil from '../panels/wiki/Accueil.jsx';
import Compris from '../panels/wiki/Compris.jsx';
import { Palette } from '../panels/wiki/Delire.jsx';
import MonPersonnage from '../panels/wiki/MonPersonnage.jsx';
import RechercheIntelligente from '../panels/wiki/RechercheIntelligente.jsx';
import Fiche from '../panels/wiki/Fiche.jsx';
import { Effacer, filtresPoses, ListesFiltres } from '../panels/wiki/Filtres.jsx';
import { AIDES, Ailleurs, Manque, Sections, Sommaire } from '../panels/wiki/Rubrique.jsx';
import { TOUT, useRubrique } from '../panels/wiki/rubrique-etat.js';
import { pile } from './pile.js';
import { Feuille, TeteSous } from './retour.jsx';

/** La flèche ramène à la question d'avant ; à la première, à l'accueil du wiki. */
function RechercheTel({ data, build, id, ouvrir, versAccueil }) {
  const chemin = lireChemin(id);
  const avant = () => pile.revenirA(adresseDe('library', null, { rubrique: RECHERCHE.mot, id: ecrireChemin(chemin.slice(0, -1)) }));
  return (
    <>
      <TeteSous mot={chemin.length ? 'Avant' : 'Wiki'} revenir={chemin.length ? avant : versAccueil} titre={RECHERCHE.nom} />
      <div className="page-corps"><RechercheIntelligente data={data} build={build} chemin={id} ouvrir={ouvrir} /></div>
    </>
  );
}

export default function WikiTel({ rubrique, recherche, setRecherche, monPersonnage, ...p }) {
  return (
    <section className="page library wiki-tel" aria-label={rubriqueParMot.get(rubrique)?.nom || 'Wiki'}>
      {rubrique === MON_PERSONNAGE.mot ? (
        <>
          <TeteSous mot="Wiki" revenir={p.versAccueil} titre={MON_PERSONNAGE.nom} />
          <div className="page-corps"><MonPersonnage data={p.data} build={p.build} montrer={p.montrer} nouveauBuild={p.nouveauBuild} {...monPersonnage} /></div>
        </>
      ) : rubrique === RECHERCHE.mot ? <RechercheTel data={p.data} build={p.build} id={p.id} ouvrir={p.ouvrir} versAccueil={p.versAccueil} /> : rubrique ? <RubriqueTel key={rubrique} rubrique={rubrique} {...p} /> : (
        <div className="page-corps">
          <h1 className="cache-lecteur">Wiki</h1>
          <Accueil data={p.data} build={p.build} perso={monPersonnage.perso} q={recherche} setQ={setRecherche} ouvrir={p.ouvrir} chercherDans={p.chercherDans} />
        </div>
      )}
    </section>
  );
}

/** retour : { nom, revenir }, d'où l'on a ouvert la fiche (absent : la liste) ; versListe() */
function RubriqueTel({ rubrique, id, q, setQ, choixVoulu, choixPris, cls, setCls, retour, depuis, ouvrir, versListe, versAccueil, chercherDans, ...ctx }) {
  const { data, build } = ctx;
  const { nom } = rubriqueParMot.get(rubrique);
  const r = useRubrique({ data, rubrique, id, q, setQ, choixVoulu, choixPris, cls, setCls });
  const { choix, changer, article, total, filtres } = r;
  const [feuille, setFeuille] = useState(null); // null, 'filtres', 'sommaire' ou 'emotions'
  const fermer = () => setFeuille(null);
  const fiche = useRef(null);
  useEffect(() => {
    fiche.current?.scrollTo(0, 0);
  }, [id]);
  const Aide = AIDES[rubrique];
  const classe = !r.commune && cls !== 'all' && data.graph.classById[cls];
  const { lang } = useLang();
  const emotions = rubrique === 'delire' ? emotionsDe(data.objets, lang).filter((e) => choix.emotions.includes(e.id)) : [];
  const nbFiltres = r.poses + (classe ? 1 : 0);
  const poses = [
    ...(classe ? [{ cle: 'classe', nom: classe.name, retirer: () => setCls('all') }] : []),
    ...emotions.map((e) => ({ cle: e.id, nom: e.court, retirer: () => changer({ emotions: choix.emotions.filter((x) => x !== e.id) }) })),
    ...filtresPoses(filtres).map((f) => ({ ...f, retirer: () => changer(f.sans) })),
  ];
  const effacer = () => {
    r.effacer();
    setCls('all');
  };
  const voir = (pied) => <button className="btn principal" onClick={fermer}>{total ? `Voir ${total > 1 ? `les ${total.toLocaleString('fr-FR')} éléments` : 'le seul élément'}` : pied}</button>;
  return (
    <>
      <div className="wiki-liste" inert={!!id}>
        <TeteSous mot="Wiki" revenir={versAccueil} titre={nom}><span className="muted tete-nombre" role="status">{total.toLocaleString('fr-FR')}</span></TeteSous>
        <div className="wiki-outils">
          <form role="search" onSubmit={(e) => { e.preventDefault(); document.activeElement?.blur(); }}>
            <Icone nom="loupe" taille={18} />
            <input className="input" type="search" enterKeyHint="search" aria-label={`Chercher dans : ${nom}`} placeholder="Nom, effet, mot-clé…" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          {(filtres.length > 0 || !r.commune) && <button className={`btn carre ${nbFiltres ? 'active' : ''}`} aria-label={nbFiltres ? `Filtres (${nbFiltres})` : 'Filtres'} onClick={() => setFeuille('filtres')}><Icone nom="filtre" /></button>}
          {r.sections.length > 3 && <button className="btn carre" aria-label="Sommaire" onClick={() => setFeuille('sommaire')}><Icone nom="sommaire" /></button>}
        </div>
        <div className="page-corps" ref={r.liste}>
          {rubrique === 'delire' && <button className="btn wiki-emotions" onClick={() => setFeuille('emotions')}><Icone nom="goutte" /> {emotions.length ? 'Changer mes émotions' : 'Choisir les émotions que vous avez'}</button>}
          {poses.length > 0 && (
            <div className="wiki-poses" role="group" aria-label="Filtres posés">
              {poses.map((x) => <button key={x.cle} className="btn filtre-choisie" aria-label={`Retirer ${x.nom}`} onClick={x.retirer}>{x.nom} <Icone nom="croix" taille={14} /></button>)}
            </div>
          )}
          <Compris data={data} q={r.cherche} ouvrir={ouvrir} />
          <Ailleurs r={r} q={q} chercherDans={chercherDans} />
          {Aide && <details className="lib-aide"><summary>{rubrique === 'zones' ? 'À ne pas rater pendant la campagne' : 'Comment faire'}</summary><Aide data={data} build={build} voir={ouvrir} montrer={ctx.montrer} /></details>}
          {/* le personnage est un filtre posé sous les yeux : on ne parle des autres que si on cherche un mot */}
          <Manque r={r.cherche.trim() ? r : { ...r, chezTous: 0 }} setCls={setCls} />
          <Sections r={r} rubrique={rubrique} id={id} data={data} build={build} cls={cls} ouvrir={ouvrir} />
        </div>
      </div>

      {id && (
        <div className="wiki-fiche" ref={fiche}>
          <TeteSous mot={retour?.nom || nom} revenir={retour?.revenir || versListe} />
          <div className="wiki-fiche-corps">
            {article ? (
              <Fiche
                {...ctx}
                rubrique={rubrique}
                article={article}
                cls={cls}
                dist={r.dist}
                chercherDans={chercherDans}
                depuis={depuis}
                classe={rubrique === 'affixes' ? choix.type : null}
                choisirEmotions={rubrique === 'delire' ? (e) => { changer({ ...TOUT, emotions: e }); setQ(''); versListe(); } : undefined}
                voir={(ru, i) => ouvrir(ru, i, { rubrique, id, nom: article.it.name })}
              />
            ) : <p className="empty">Cette fiche n'existe pas, ou plus, dans le jeu.</p>}
          </div>
        </div>
      )}

      {feuille === 'filtres' && (
        <Feuille titre="Filtres" fermer={fermer} className="feuille-filtres" pied={<>{nbFiltres > 0 && <Effacer effacer={effacer} />}{voir('Fermer')}</>}>
          {!r.commune && (
            <label className={`filtre ${classe ? 'on' : ''}`}>
              <span className="filtre-nom">Personnage</span>
              <select className="input" value={cls} onChange={(e) => setCls(e.target.value)}>
                <option value="all">Toutes les classes</option>
                {data.graph.classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.id === build.class ? ' (votre personnage)' : ''}</option>)}
              </select>
            </label>
          )}
          <ListesFiltres filtres={filtres} changer={changer} nommees />
        </Feuille>
      )}
      {feuille === 'sommaire' && (
        <Feuille titre={nom} fermer={fermer}>
          <Sommaire sections={r.sections} premierCommun={r.premierCommun} allerA={(s) => { fermer(); requestAnimationFrame(() => r.allerA(s)); }} />
        </Feuille>
      )}
      {feuille === 'emotions' && (
        <Feuille titre="Vos émotions" fermer={fermer} className="feuille-emotions" pied={voir('Fermer')}>
          <Palette o={data.objets} choisies={choix.emotions} seules={choix.seules} changer={changer} />
        </Feuille>
      )}
    </>
  );
}
