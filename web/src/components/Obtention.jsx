// « Comment l'obtenir » : les façons d'obtenir un objet, avec les objets qu'il faut réunir. Cliquer sur l'un d'eux ouvre
// sa fiche. Phrases : src/core/obtention.mjs.
import { obtention } from '@core/obtention.mjs';
import { img } from '../api.js';
import { useLang } from '../lang.jsx';
import { Lk } from './Terms.jsx';

function Puce({ l, voir }) {
  const contenu = (
    <>
      {l.icone && <img src={img(l.icone)} alt="" loading="lazy" />}
      <span>{l.nombre ? `${l.nombre} × ` : ''}{l.nom}</span>
    </>
  );
  return voir ? <button className="recette-puce" onClick={() => voir(l.genre, l.id)} title="Voir sa fiche">{contenu}</button> : <span className="recette-puce">{contenu}</span>;
}

/** genre et id : comme obtention() ; voir(genre, id) ouvre une fiche (sans lui, rien n'est cliquable) ; sansTitre : le titre est déjà affiché au-dessus. */
export default function Obtention({ data, genre, id, voir, sansTitre, titre: Titre = 'h3' }) {
  const { lang } = useLang();
  const r = obtention(data, genre, id, lang);
  if (!r?.voies.length) return null;
  return (
    <section className="obtention">
      {!sansTitre && <Titre>Comment l'obtenir</Titre>}
      <ul>
        {r.voies.map((v, i) => (
          <li key={i}>
            <p><Lk>{v.texte}</Lk>{v.joueurs && <span className="muted"> (relevé par des joueurs)</span>}</p>
            {v.liens?.length > 0 && (
              <div className="recette-puces">
                {v.liens.map((l) => <Puce key={l.id} l={l} voir={voir} />)}
                {v.reste > 0 && <span className="muted">et {v.reste} autres</span>}
                {v.donne && <><span className="obtention-donne" aria-label="donnent">→</span><Puce l={v.donne} /></>}
              </div>
            )}
            {v.inscriptions && <p className="muted">{v.inscriptions.join(', ')}</p>}
          </li>
        ))}
      </ul>
      {r.sert && (
        <>
          <Titre>Ce qu'on en fait à l'Établi de reforgeage</Titre>
          {r.sert === 'hasard' ? <p>Trois exemplaires identiques en donnent un autre au hasard, du même genre.</p> : (
            <>
              <p>Trois exemplaires identiques donnent :</p>
              <div className="recette-puces"><Puce l={{ ...r.sert, nombre: 1 }} voir={voir} /></div>
            </>
          )}
        </>
      )}
    </section>
  );
}
