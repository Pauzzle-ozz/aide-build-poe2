// « Recherche intelligente » : pour qui ne sait pas quoi écrire dans la recherche. Une question à la fois, chacune choisie d'après
// la réponse d'avant, jusqu'aux articles. Les questions : src/core/wiki-arbre.mjs ; le moteur : src/core/wiki-questions.mjs.
// Les réponses données sont dans l'adresse : « retour » du navigateur revient à la question d'avant.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PASSE, VOIR, ecrireChemin, lireChemin, parcourir } from '@core/wiki-questions.mjs';
import { RECHERCHE, rubriqueParMot } from '../../adresse.js';
import { img } from '../../api.js';
import Icone from '../../components/Icone.jsx';
import { useLang } from '../../lang.jsx';
import { sourceDe } from '../../wiki.js';
import Entree, { LienWiki } from './Entree.jsx';
import { ImageRubrique, useVitrine } from './vitrine.jsx';

const PAR_PAGE = 60;
const nombre = (n) => n.toLocaleString('fr-FR');
let vue = { chemin: null, hauteur: 0, montres: PAR_PAGE }; // où l'on en était : on y revient en quittant une fiche

/** Image d'une base de chaque type d'objet : ni la première ni la dernière, une que l'on reconnaît. */
function imagesDesTypes(data) {
  const parType = new Map();
  for (const b of data.items.bases) if (b.iconUrl) parType.set(b.itemClass, [...(parType.get(b.itemClass) || []), b.iconUrl]);
  return new Map([...parType].map(([c, l]) => [c, l[Math.floor(l.length / 2)]]));
}

function Image({ option: o, types, images, data, build }) {
  if (o.portrait) return <span className="ri-image"><img className="portrait-liste" src={`/assets/${o.portrait}`} alt="" loading="lazy" /></span>;
  if (o.classe || o.icone) {
    const adresse = o.icone || types.get(o.classe);
    return <span className="ri-image">{adresse && <img src={img(adresse)} alt="" loading="lazy" />}</span>;
  }
  const mot = o.vignette || o.rubrique;
  return mot ? <ImageRubrique mot={mot} images={images} data={data} build={build} /> : <span className="ri-image" />;
}

/** chemin : les réponses, telles que les écrit l'adresse ; ouvrir(rubrique, id, retour) */
export default function RechercheIntelligente({ data, build, chemin: adresse, ouvrir }) {
  const { lang } = useLang();
  const r = useMemo(() => parcourir(sourceDe(data, lang), lireChemin(adresse)), [data, lang, adresse]);
  const { reponses, question, articles, rubrique, chemin } = r;
  const images = useVitrine(data, build);
  const types = useMemo(() => imagesDesTypes(data), [data]);
  const page = useRef(null);
  const titre = useRef(null);
  const [montres, setMontres] = useState(vue.chemin === adresse ? vue.montres : PAR_PAGE);
  const montresRef = useRef(montres);
  montresRef.current = montres;
  const premiere = useRef(true);

  useLayoutEffect(() => {
    const corps = page.current.closest('.page-corps');
    corps.scrollTop = vue.chemin === adresse ? vue.hauteur : 0;
    return () => { vue = { chemin: adresse, hauteur: corps.scrollTop, montres: montresRef.current }; };
  }, [adresse]);
  useEffect(() => {
    if (premiere.current) {
      premiere.current = false;
      return;
    }
    setMontres(PAR_PAGE);
    titre.current?.focus({ preventScroll: true }); // la réponse choisie a disparu : on lit la suite
  }, [adresse]);

  const versFiche = useCallback((ru, id) => ouvrir(ru, id, { rubrique: RECHERCHE.mot, id: adresse, nom: RECHERCHE.nom }), [ouvrir, adresse]);
  const vers = (suite, reste) => <LienWiki rubrique={RECHERCHE.mot} id={ecrireChemin(suite)} ouvrir={ouvrir} {...reste} />;
  const lettres = question?.options.some((o) => o.lettre);
  const illustree = question?.options.some((o) => o.vignette || o.rubrique || o.classe || o.portrait || o.icone); // sans image, une réponse reste alignée sur les autres

  return (
    <div className="ri" ref={page}>
      {reponses.length > 0 && (
        <nav className="ri-reponses" aria-label="Vos réponses">
          {reponses.map((x) => <span key={x.avant.length}>{vers(x.avant, { className: 'btn small', 'aria-label': `${x.question} ${x.nom}. Changer cette réponse`, title: `${x.question} Cliquez pour changer cette réponse.`, children: x.nom })}</span>)}
          {vers([], { className: 'btn small ghost', children: <><Icone nom="annuler" taille={16} /> Recommencer</> })}
        </nav>
      )}

      {question ? (
        <>
          <h2 ref={titre} tabIndex={-1}>{question.texte}</h2>
          {(question.aide || !reponses.length) && <p className="ri-aide muted">{question.aide || 'Choisissez une réponse : la question suivante en dépend, jusqu\'aux bons articles.'}</p>}
          <div className={`ri-options ${lettres ? 'lettres' : ''}`}>
            {question.options.map((o) => (
              <span key={o.id}>
                {vers([...chemin, o.id], {
                  className: 'ri-option',
                  'aria-label': `${o.nom}${o.aide ? `, ${o.aide}` : ''}${o.nombre ? `, ${nombre(o.nombre)} article${o.nombre > 1 ? 's' : ''}` : ''}`,
                  children: (
                    <>
                      {illustree && <Image option={o} types={types} images={images} data={data} build={build} />}
                      <span className="ri-texte">
                        <span className="nom">{o.nom}</span>
                        {o.aide && <span className="texte">{o.aide}</span>}
                      </span>
                      {o.nombre != null && <span className="ri-nombre muted">{nombre(o.nombre)}</span>}
                    </>
                  ),
                })}
              </span>
            ))}
          </div>
          {question.passe && (
            <div className="ri-pied">
              {vers([...chemin, PASSE], { className: 'btn', children: 'Je ne sais pas' })}
              {vers([...chemin, VOIR], { className: 'btn ghost', children: `Voir les ${nombre(articles.length)} articles` })}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="ri-tete">
            <h2 ref={titre} tabIndex={-1}>{articles.length > 1 ? `${nombre(articles.length)} articles trouvés` : 'Un article trouvé'}</h2>
            {chemin.at(-1) === VOIR ? vers(chemin.slice(0, -1), { className: 'btn small', children: 'Continuer les questions' }) : null}
          </div>
          <div className={`lib-grid ${rubrique}`}>
            {articles.slice(0, montres).map((it) => <Entree key={it.id} rubrique={rubrique} it={it} data={data} build={build} ouvrir={versFiche} />)}
          </div>
          {articles.length > montres && <button className="btn ri-plus" onClick={() => setMontres(montres + PAR_PAGE)}>En montrer {nombre(Math.min(PAR_PAGE, articles.length - montres))} de plus</button>}
          <p className="ri-aide muted">
            Ce n'est pas ce que vous cherchiez ? Changez une réponse ci-dessus, ou voyez <LienWiki rubrique={rubrique} ouvrir={ouvrir} className="lien">toute la rubrique {rubriqueParMot.get(rubrique).nom}</LienWiki>.
          </p>
        </>
      )}
    </div>
  );
}

/** Sur l'accueil du wiki, sous la recherche. */
export const VersRechercheIntelligente = ({ ouvrir }) => (
  <LienWiki rubrique={RECHERCHE.mot} ouvrir={ouvrir} className="wiki-perso ri-entree">
    <span className="ri-entree-image"><Icone nom={RECHERCHE.icone} taille={40} /></span>
    <span>
      <span className="nom">{RECHERCHE.nom}</span>
      <span className="qui">{RECHERCHE.texte}</span>
    </span>
    <Icone nom="deplier" taille={20} />
  </LienWiki>
);
