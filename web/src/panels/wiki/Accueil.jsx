// Accueil du wiki : une grande recherche dans toutes les rubriques à la fois et, tant qu'on ne cherche rien, les rubriques.
import { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { extrait, lire } from '@core/wiki-recherche.mjs';
import { RUBRIQUES, rubriqueParMot } from '../../adresse.js';
import { useLang } from '../../lang.jsx';
import { isTouchInput, useIsMobile } from '../../mobile.js';
import Icone from '../../components/Icone.jsx';
import { chercherWiki, lexiqueDe, nombreDe } from '../../wiki.js';
import Compris from './Compris.jsx';
import Entree, { LienWiki } from './Entree.jsx';
import { VersMonPersonnage } from './MonPersonnage.jsx';
import { VersRechercheIntelligente } from './RechercheIntelligente.jsx';
import { ImageRubrique, useVitrine } from './vitrine.jsx';

const PAR_RUBRIQUE = 6;

function Rubriques({ data, build, ouvrir }) {
  const { lang } = useLang();
  const images = useVitrine(data, build);
  return (
    <div className="wiki-rubriques">
      {RUBRIQUES.map((r) => (
        <LienWiki key={r.mot} rubrique={r.mot} ouvrir={ouvrir} className="wiki-rubrique">
          <ImageRubrique mot={r.mot} images={images} data={data} build={build} />
          <span>
            <span className="nom">{r.nom} <span className="muted small">{nombreDe(data, lang, r.mot).toLocaleString('fr-FR')}</span></span>
            <span className="texte">{r.texte}</span>
          </span>
        </LienWiki>
      ))}
    </div>
  );
}

export default function Accueil({ data, build, perso, q, setQ, ouvrir, chercherDans }) {
  const { lang } = useLang();
  const champ = useRef(null);
  const mobile = useIsMobile();
  const cherche = useDeferredValue(q);
  const resultats = useMemo(() => chercherWiki(data, lang, cherche), [data, lang, cherche]);
  const lexique = lexiqueDe(data, lang);
  const demande = useMemo(() => lire(cherche, lexique), [cherche, lexique]);
  const total = resultats.reduce((a, r) => a + r.resultats.length, 0);
  // prêt à écrire en arrivant ; au doigt, le clavier couvrirait les rubriques
  useEffect(() => {
    if (!mobile && !isTouchInput()) champ.current?.focus({ preventScroll: true });
  }, []);
  const versFiche = (rubrique, id) => ouvrir(rubrique, id, { rubrique: null, id: null, nom: `Résultats pour « ${q.trim()} »` });
  const premier = resultats[0];
  return (
    <div className="wiki-accueil">
      <form
        className="wiki-recherche"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (premier && !mobile && !isTouchInput()) versFiche(premier.id, premier.resultats[0].id);
          else champ.current?.blur(); // au doigt : ranger le clavier pour voir les résultats
        }}
      >
        <Icone nom="loupe" taille={24} />
        <input ref={champ} className="input" type="search" enterKeyHint="search" aria-label="Chercher dans tout le wiki" placeholder={mobile ? 'Chercher partout' : 'Objet, gemme, passif, mot du jeu…'} value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      <p className="wiki-aide muted" role="status">
        {!cherche.trim() ? "En français ou en anglais, par le nom ou par l'effet. Les mots des joueurs et les fautes de frappe passent aussi." : total ? `${total.toLocaleString('fr-FR')} résultat${total > 1 ? 's' : ''}` : `Rien ne correspond à « ${cherche.trim()} ». Essayez avec moins de mots.`}
      </p>
      <Compris data={data} q={cherche} ouvrir={ouvrir} />
      {resultats.length > 1 && (
        <div className="lib-ailleurs" role="group" aria-label="Voir tous les résultats d'une rubrique">
          {resultats.map((r) => <button key={r.id} className="btn small" onClick={() => chercherDans(r.id, q)}>{rubriqueParMot.get(r.id).nom} <span className="muted">{r.resultats.length}</span></button>)}
        </div>
      )}
      {/* rien d'écrit, ou rien de trouvé : des questions peuvent y mener */}
      {(!cherche.trim() || !total) && <VersRechercheIntelligente ouvrir={ouvrir} />}
      {!cherche.trim() ? <><VersMonPersonnage data={data} perso={perso} ouvrir={ouvrir} /><Rubriques data={data} build={build} ouvrir={ouvrir} /></> : (
        resultats.map(({ id, resultats: l }) => (
          <section key={id} className="wiki-groupe">
            <div className="wiki-groupe-tete">
              <h2>{rubriqueParMot.get(id).nom} <span className="muted small">{l.length}</span></h2>
              {l.length > PAR_RUBRIQUE && <button className="btn small ghost" onClick={() => chercherDans(id, q)}>Voir les {l.length}</button>}
            </div>
            <div className={`lib-grid ${id}`}>
              {l.slice(0, PAR_RUBRIQUE).map((it) => <Entree key={it.id} rubrique={id} it={it} data={data} build={build} trouve={extrait(it, demande, lexique)} ouvrir={versFiche} />)}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
