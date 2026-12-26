// Les étapes d'un build évolutif, toujours à portée au-dessus de ses pages : où l'on en est, et passer d'une étape à l'autre.
// Ce qu'on voit sur toutes les pages (arbre, gemmes, équipement, valeurs) est celui de l'étape ouverte.
import { useEffect, useMemo, useRef } from 'react';
import { resumeEtapes } from '@core/etapes.mjs';
import Icone from './Icone.jsx';

const useEtapes = (build) => useMemo(() => resumeEtapes(build), [build]);
const etat = (e, i) => (e.commencee ? '' : i ? ", à commencer : elle reprend l'étape d'avant" : ', à commencer');

/** Ordinateur : toutes les étapes sur une ligne, sous le bandeau. */
export function BarreEtapes({ build, doOps }) {
  const etapes = useEtapes(build);
  const ici = useRef(null);
  const rang = etapes.findIndex((e) => e.ouverte);
  useEffect(() => {
    ici.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [build.etape]);
  return (
    <nav className="barre-etapes" aria-label="Étapes du build">
      <ol>
        {etapes.map((e, i) => (
          <li key={e.id} className={`${i <= rang ? 'passee' : ''} ${e.commencee ? '' : 'vierge'}`}>
            <button
              ref={e.ouverte ? ici : undefined}
              aria-current={e.ouverte ? 'step' : undefined}
              title={`${e.nom}, niveau ${e.niveau}${etat(e, i)}`}
              onClick={() => !e.ouverte && doOps({ op: 'openStage', etape: e.id })}
            >
              <span className="barre-etapes-nom">{e.nom}</span> <span className="barre-etapes-niveau">{e.niveau}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Téléphone : l'étape ouverte, celle d'avant et celle d'après ; toucher son nom mène à la page « Vos étapes ». */
export function EtapeTel({ build, doOps, page, aller }) {
  const etapes = useEtapes(build);
  const i = etapes.findIndex((e) => e.ouverte);
  const vers = (e, mot, icone) => (
    <button className={`etape-tel-pas ${icone}`} disabled={!e} aria-label={e ? `${mot} : ${e.nom}` : mot} onClick={() => doOps({ op: 'openStage', etape: e.id })}><Icone nom={icone} taille={22} /></button>
  );
  return (
    <div className="etape-tel" role="group" aria-label="Étape du build">
      {vers(etapes[i - 1], "Étape d'avant", 'gauche')}
      <button className={`etape-tel-nom ${page === 'etapes' ? 'on' : ''}`} aria-current={page === 'etapes' ? 'page' : undefined} onClick={() => aller('etapes')}>
        <Icone nom="paliers" taille={18} />
        <b>{etapes[i].nom}</b>
        <span className="muted">étape {i + 1} sur {etapes.length}</span>
      </button>
      {vers(etapes[i + 1], 'Étape suivante', 'droite')}
    </div>
  );
}
