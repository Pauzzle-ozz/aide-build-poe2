// Une rubrique du wiki sur ordinateur : son sommaire, sa liste rangée, et la fiche de l'article choisi. (Téléphone : tel/WikiTel.jsx.)
import { extrait } from '@core/wiki-recherche.mjs';
import { rubriqueParMot } from '../../adresse.js';
import { pressable } from '../../a11y.js';
import { isSandbox } from '../../sandbox.js';
import Icone from '../../components/Icone.jsx';
import { estArticle } from '../../wiki.js';
import { AideAmeliorer } from './Ameliorer.jsx';
import Compris from './Compris.jsx';
import { AideDelire, Palette } from './Delire.jsx';
import Entree from './Entree.jsx';
import Fiche from './Fiche.jsx';
import Filtres, { Effacer } from './Filtres.jsx';
import { AideZones } from './Monde.jsx';
import { TOUT, useRubrique } from './rubrique-etat.js';

/** À lire avant de choisir un article. */
export const AIDES = { delire: AideDelire, ameliorations: AideAmeliorer, zones: AideZones };

function Classes({ data, build, cls, setCls }) {
  return (
    <div className="lib-classes" role="group" aria-label="Personnage">
      {data.graph.classes.map((c) => (
        <button key={c.id} className={`lib-class ${cls === c.id ? 'on' : ''}`} aria-pressed={cls === c.id} onClick={() => setCls(c.id)} title={`${c.name} : ${c.ascendancies.map((a) => a.name).join(', ')}`}>
          <span className="portrait" style={{ backgroundImage: c.background ? `url(/assets/${c.background.image})` : undefined }} />
          <span className="nm">{c.name}</span>
          {c.id === build.class && <span className="mine">{isSandbox(build) ? 'bac à sable' : 'votre build'}</span>}
        </button>
      ))}
      <button className={`lib-class all ${cls === 'all' ? 'on' : ''}`} aria-pressed={cls === 'all'} onClick={() => setCls('all')}>
        <span className="portrait">✦</span>
        <span className="nm">Toutes</span>
      </button>
    </div>
  );
}

export function Sommaire({ sections, premierCommun, allerA }) {
  return (
    <nav className="lib-nav" aria-label="Sommaire">
      {sections.map((s, i) => {
        if (s.depth === 1) {
          return (
            <div key={s.id}>
              {s.id === premierCommun && <div className="lib-nav-sep">Communs à toutes les classes</div>}
              <div className="lib-nav-h" {...pressable(() => allerA(s.id))}>{s.title} <span className="cnt">({s.total})</span></div>
            </div>
          );
        }
        // intertitre quand le groupe change (« Gemmes d'aptitude », « Gemmes d'esprit », « Soutiens rouges »…)
        const avant = sections[i - 1];
        return (
          <div key={s.id}>
            {s.groupe && s.groupe !== (avant?.depth === 2 ? avant.groupe : null) && <div className="lib-nav-g">{s.groupe}</div>}
            <div className={`lib-nav-i ${s.groupe ? 'sub' : ''}`} {...pressable(() => allerA(s.id))}>{s.title} <span className="cnt">({s.items.length})</span></div>
          </div>
        );
      })}
    </nav>
  );
}

/** Les sections de la liste, avec leurs articles ; un clic sur un titre plie sa section. */
export function Sections({ r, rubrique, id, data, build, cls, ouvrir }) {
  const { sections, premierCommun, plies, plier, dist, demande, lexique } = r;
  return sections.map((s) =>
    s.depth === 1 ? (
      <div key={s.id} id={`lib-${s.id}`} className="lib-h1">
        {s.id === premierCommun && cls !== 'all' && <div className="lib-common-banner">Éléments communs à toutes les classes</div>}
        <div className="t">{s.title}</div>
        {s.hint && <div className="h">{s.hint}</div>}
      </div>
    ) : (
      <div key={s.id} id={`lib-${s.id}`} className="lib-sec">
        <div className="lib-h2" {...pressable(() => plier(s.id), { 'aria-expanded': !plies[s.id] })}>
          <span className="arrow" aria-hidden="true">{plies[s.id] ? '▸' : '▾'}</span> {s.groupe ? `${s.groupe} : ${s.title[0].toLowerCase()}${s.title.slice(1)}` : s.title}
          <span className="cnt">({s.items.length})</span>
          {s.hint && <span className="h">{s.hint}</span>}
        </div>
        {!plies[s.id] && (
          <div className={`lib-grid ${rubrique}`}>
            {s.items.map((it) => <Entree key={it.id} rubrique={rubrique} it={it} data={data} build={build} points={rubrique === 'passifs' ? dist?.get(it.id) : undefined} trouve={extrait(it, demande, lexique)} on={!!id && estArticle(it, id)} ouvrir={ouvrir} />)}
          </div>
        )}
      </div>
    ),
  );
}

/** Rien ne correspond, ou d'autres personnages ont des réponses que le choix en cours cache. */
export function Manque({ r, setCls }) {
  const { sections, poses, effacer, chezTous, total } = r;
  return (
    <>
      {!sections.length && (
        <div className="empty">
          Rien ne correspond dans cette rubrique{poses ? ' avec ces filtres' : ''}.
          {poses > 0 && <p><Effacer effacer={effacer} /></p>}
        </div>
      )}
      {chezTous > total && (
        <p className="lib-autres">
          {chezTous - total === 1 ? '1 autre réponse appartient à un autre personnage.' : `${chezTous - total} autres réponses appartiennent à d'autres personnages.`}{' '}
          <button className="btn small" onClick={() => setCls('all')}>Voir pour toutes les classes</button>
        </p>
      )}
    </>
  );
}

/** Les autres rubriques où la recherche trouve quelque chose. */
export const Ailleurs = ({ r, q, chercherDans }) => r.ailleurs.length > 0 && (
  <div className="lib-ailleurs">
    <span className="muted">Aussi dans :</span>
    {r.ailleurs.map((x) => <button key={x.id} className="btn small" onClick={() => chercherDans(x.id, q)}>{rubriqueParMot.get(x.id).nom} <span className="muted">{x.resultats.length}</span></button>)}
  </div>
);

/**
 * id : article dont l'adresse ouvre la fiche ; q : filtre de la rubrique ; depuis : la fiche d'où l'on vient, { rubrique, id, nom }
 * retour : où ramène le bouton, { nom, revenir } : cette fiche, ou la page de l'outil d'où l'on a ouvert le wiki
 * ouvrir(rubrique, id, retour) : aller à une fiche ; chercherDans(rubrique, q, choix) : aller à une rubrique déjà filtrée
 */
export default function Rubrique({ rubrique, id, q, setQ, choixVoulu, choixPris, cls, setCls, depuis, retour, ouvrir, chercherDans, ...ctx }) {
  const { data, build } = ctx;
  const { nom } = rubriqueParMot.get(rubrique);
  const r = useRubrique({ data, rubrique, id, q, setQ, choixVoulu, choixPris, cls, setCls });
  const { choix, changer, effacer, commune, total, article } = r;
  const Aide = AIDES[rubrique];
  return (
    <>
      {!commune && <Classes data={data} build={build} cls={cls} setCls={setCls} />}
      <div className="lib-filtre">
        <input className="input" type="search" aria-label={`Chercher dans : ${nom}`} placeholder="Chercher : nom, effet, mot-clé…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="small muted" role="status">{total} élément{total > 1 ? 's' : ''}</span>
        {r.poses > 0 && <Effacer effacer={effacer} />}
      </div>
      <Compris data={data} q={r.cherche} ouvrir={ouvrir} />
      <Filtres filtres={r.filtres} changer={changer} />
      {rubrique === 'delire' && <Palette o={data.objets} choisies={choix.emotions} seules={choix.seules} changer={changer} />}
      <Ailleurs r={r} q={q} chercherDans={chercherDans} />

      <div className="lib-body">
        <Sommaire sections={r.sections} premierCommun={r.premierCommun} allerA={r.allerA} />

        <div className="lib-list" ref={r.liste}>
          <Manque r={r} setCls={setCls} />
          <Sections r={r} rubrique={rubrique} id={id} data={data} build={build} cls={cls} ouvrir={ouvrir} />
        </div>

        <div className="lib-detail">
          {id && retour && <button className="btn ghost small lib-retour" onClick={retour.revenir}><Icone nom="retour" taille={18} /> {retour.nom}</button>}
          {article ? (
            <Fiche {...ctx} rubrique={rubrique} article={article} cls={cls} dist={r.dist} chercherDans={chercherDans} depuis={depuis} classe={rubrique === 'affixes' ? choix.type : null} choisirEmotions={rubrique === 'delire' ? (emotions) => { changer({ ...TOUT, emotions }); setQ(''); } : undefined} voir={(ru, i) => ouvrir(ru, i, { rubrique, id, nom: article.it.name })} />
          ) : id ? (
            <div className="empty">Cette fiche n'existe pas, ou plus, dans le jeu.</div>
          ) : Aide ? <Aide data={data} build={build} voir={(ru, i) => ouvrir(ru, i, { rubrique, id: null, nom })} montrer={ctx.montrer} /> : (
            <div className="empty">
              Choisissez un élément.
              {!commune && <p className="small">Le personnage choisi en haut range tout : d'abord ce qui est propre à la classe (ascendances, famille de gemmes, armes et armures adaptées), puis, en bas, ce qui est commun à toutes les classes.</p>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
