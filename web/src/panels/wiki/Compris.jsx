// Ce que la recherche a compris : une faute corrigée, ou le nom qu'un mot de joueur porte dans le jeu.
import { Fragment, useMemo } from 'react';
import { lire } from '@core/wiki-recherche.mjs';
import { useLang } from '../../lang.jsx';
import { lexiqueDe } from '../../wiki.js';
import { LienWiki } from './Entree.jsx';

export default function Compris({ data, q, ouvrir }) {
  const { lang } = useLang();
  const notes = useMemo(() => (q.trim() ? lire(q, lexiqueDe(data, lang)).notes : []), [data, lang, q]);
  if (!notes.length) return null;
  return (
    <p className="wiki-compris" role="status">
      {notes.map((n, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {n.genre === 'correction' ? <>« {n.saisi} » est introuvable : voici « {n.mot} ».</> : (
            <>Dans le jeu, « {n.saisi} » se dit {n.slug ? <LienWiki className="lien" rubrique="glossaire" id={n.slug} ouvrir={ouvrir}>{n.terme}</LienWiki> : <b>{n.terme}</b>}.</>
          )}
        </Fragment>
      ))}
    </p>
  );
}
