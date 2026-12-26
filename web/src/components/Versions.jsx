// Les versions d'un build et son essai, côte à côte au-dessus de ses pages : on passe de l'un à l'autre d'un clic, sans changer de page.
// La barre n'apparaît que s'il y a de quoi choisir ; sinon, un seul bouton « Essayer » (BoutonEssayer) ouvre une copie du build.
import { useEffect, useMemo, useRef } from 'react';
import { idEssai } from '@core/essai-id.mjs';
import { nomVersion } from '@core/versions.mjs';
import { useEnsemble } from '../ensemble.js';
import { nomOnglet, versionsDe } from '../versions.js';
import { isSandbox } from '../sandbox.js';
import { Ecart, useComparer } from './Ecarts.jsx';
import Icone from './Icone.jsx';

const EXPLIQUE = "Une copie rangée avec ce build : essayez-y ce que vous voulez, il ne change pas";

/** Y a-t-il de quoi passer de l'un à l'autre ? */
export const aDesOnglets = (build, builds) => {
  const { versions, aEssai } = versionsDe(build, builds);
  return versions.length > 1 || aEssai;
};

/** Le bouton qui commence l'essai d'un build : là où il n'y a pas encore d'onglets. */
export function BoutonEssayer({ build, builds, actions, className = 'btn' }) {
  if (isSandbox(build) || aDesOnglets(build, builds)) return null;
  return (
    <button className={`${className} bouton-essayer`} title={EXPLIQUE} onClick={() => actions.ouvrirEssai()}>
      <Icone nom="fiole" taille={18} /> <span>Essayer</span>
    </button>
  );
}

/** Ce que gagne ou perd celui qu'on regarde, en quelques chiffres. */
function Resume({ build, enFace, nom }) {
  const comparer = useComparer();
  const { ensemble } = useEnsemble();
  const { avant, diff } = enFace;
  const liste = useMemo(() => (comparer && avant && comparer(avant, build, ensemble)) || null, [comparer, avant, build, ensemble]);
  if (!diff) return null;
  if (diff.rien) return <p className="versions-resume muted">Encore pareil à {nom}</p>;
  if (!liste) return null;
  const vus = liste.filter((e) => e.principale);
  return (
    <p className="versions-resume">
      <span className="muted">Comparé à {nom} :</span>
      {vus.map((e) => <span key={e.id} className="versions-ecart"><Ecart e={e} libelle={e.id === 'degats' ? 'Dégâts' : undefined} /></span>)}
      {!vus.length && <span>mêmes valeurs</span>}
    </p>
  );
}

export default function Versions({ build, builds, page, enFace, switchBuild, aller, actions, mobile }) {
  const { versions, lui, essai, aEssai } = versionsDe(build, builds);
  const ici = useRef(null);
  useEffect(() => {
    ici.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [build.id]);
  if (!aDesOnglets(build, builds)) return null;
  const plusieurs = versions.length > 1;
  const face = enFace?.faces.find((v) => v.id === enFace.id);
  return (
    <div className={`versions ${mobile ? 'tel' : ''}`}>
      <nav className="versions-onglets" aria-label={plusieurs ? 'Versions du build' : 'Votre build et son essai'}>
        {versions.map((v) => {
          const ouverte = !essai && v.id === lui.id;
          return (
            <button key={v.id} ref={ouverte ? ici : undefined} aria-current={ouverte ? 'true' : undefined} title={v.pending ? 'Des changements ne sont pas validés' : undefined} onClick={() => !ouverte && switchBuild(v.id)}>
              {nomOnglet(v, versions)}
              {v.pending && <><i className="pending-dot" aria-hidden="true" /><span className="cache-lecteur">, non validé</span></>}
              {v.essai && v.id !== lui.id && <><Icone nom="fiole" taille={15} /><span className="cache-lecteur">, a un essai</span></>}
            </button>
          );
        })}
        {aEssai ? (
          <button ref={essai ? ici : undefined} className="essai" aria-current={essai ? 'true' : undefined} title={EXPLIQUE} onClick={() => !essai && switchBuild(idEssai(lui.id))}>
            <Icone nom="fiole" taille={17} /> Essai{plusieurs && ` (${nomVersion(lui)})`}
          </button>
        ) : (
          <button className="essai" title={EXPLIQUE} onClick={() => actions.ouvrirEssai()}><Icone nom="fiole" taille={17} /> Essayer</button>
        )}
      </nav>
      {!mobile && face && (essai || versions[0].id !== lui.id) && <Resume build={build} enFace={enFace} nom={plusieurs ? `« ${nomVersion(face)} »` : 'votre build'} />}
      {enFace && page !== 'comparer' && (
        <button className="btn small versions-comparer" onClick={() => aller('comparer')}><Icone nom="comparer" taille={17} /> <span>Comparer</span></button>
      )}
    </div>
  );
}
