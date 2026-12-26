// « Comment le fabriquer » : ce qu'il faut réunir pour arriver à l'objet réglé dans l'éditeur, et dans quel ordre.
// Chaque objet d'artisanat s'ouvre dans le wiki. Calcul : src/core/artisanat.mjs.
import { useMemo } from 'react';
import { img } from '../../api.js';
import { lignesMod, paliersBase } from '@core/items-model.mjs';
import { recette } from '@core/artisanat.mjs';
import { obtention } from '@core/obtention.mjs';
import { cleBuild } from '@core/etapes.mjs';
import Obtention, { useObtention } from '../../components/Obtention.jsx';
import { Lk } from '../../components/Terms.jsx';
import { dans } from './commun.js';

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// La recette d'où l'on est parti voir le wiki : en revenant à l'Équipement, on la retrouve ouverte.
let quittee = null;
export const reprendreRecette = (idBuild, slot) => quittee === `${idBuild}|${slot || ''}`;
export const oublierRecette = () => { quittee = null; };

function Petit({ x, o, lang, voir }) {
  const a = o.artisanat.get(x.id);
  return (
    <button className="recette-puce" onClick={() => voir(x.id)} title={`${dans(a.texte, lang)}\nVoir dans le wiki`}>
      <img src={img(a.icone)} alt="" loading="lazy" />
      <span>{x.nb > 1 ? `${x.nb} × ` : ''}{dans(a.nom, lang)}</span>
      {x.option && <span className="muted">facultatif</span>}
    </button>
  );
}
const Puces = ({ liste, ...reste }) => liste?.length > 0 && <div className="recette-puces">{liste.map((x) => <Petit key={x.id} x={x} {...reste} />)}</div>;

/** Ce qu'une étape vise : les affixes voulus qui peuvent y tomber, et combien d'autres peuvent tomber à leur place. */
function Vise({ e, o, base, lang }) {
  if (!e.vise.length) return null;
  const paliers = paliersBase(o, base);
  const parmi = e.parmi && [e.parmi.prefixe && pluriel(e.parmi.prefixe, 'préfixe'), e.parmi.suffixe && pluriel(e.parmi.suffixe, 'suffixe')].filter(Boolean).join(' et ');
  return (
    <div className="recette-vise">
      <div className="muted">{e.garanti ? 'Vous obtenez :' : e.vise.length > 1 ? "Vous cherchez l'un de ceux-ci :" : 'Vous cherchez :'}</div>
      <ul>
        {e.vise.map((id) => {
          const p = paliers.get(id);
          return <li key={id}>{lignesMod(o, o.mods.get(id), null, lang).join(', ')}{p?.nombre > 1 && <span className="muted"> Palier {p.palier}</span>}</li>;
        })}
      </ul>
      {parmi && <div className="muted">{parmi} {e.parmi.prefixe + (e.parmi.suffixe || 0) > 1 || e.parmi.suffixe > 1 ? 'différents peuvent' : 'peut'} tomber.</div>}
    </div>
  );
}

export default function Recette({ data, build, slot, d, lang, voirFiche, ajouter }) {
  const o = data.objets;
  const base = o.bases.get(d.baseId);
  const sources = useObtention(o);
  const r = useMemo(() => recette(o, d), [o, d, sources]);
  const ouvrir = (genre, id) => {
    quittee = `${cleBuild(build)}|${slot}`;
    voirFiche(genre, id);
  };
  const voir = (id) => ouvrir('artisanat', id);
  const commun = { o, lang, voir };
  /** Où trouver un objet d'artisanat, s'il ne tombe pas partout. */
  const ou = (id) => {
    const v = obtention(data, 'artisanat', id, lang)?.voies[0];
    return v && !v.ordinaire ? v.texte : null;
  };
  // la façon d'obtenir un Unique est dite au-dessus : restent les étapes qui l'améliorent
  const etapes = d.rarity === 'UNIQUE' ? r.etapes.filter((e) => !['base', 'chance'].includes(e.cle)) : r.etapes;
  const vide = d.rarity !== 'UNIQUE' && !d.mods.some((l) => ['prefixe', 'suffixe'].includes(o.mods.get(l.id)?.genre));

  return (
    <div className="recette">
      {d.rarity === 'UNIQUE' && <Obtention data={data} genre="uniques" id={d.uniqueId} voir={ouvrir} sansTitre />}
      {vide && ajouter && (
        <p className="recette-vide">
          Choisissez d'abord les affixes que vous cherchez : la recette se fait toute seule. <button className="btn small" onClick={ajouter}>Choisir des affixes</button>
        </p>
      )}
      {r.alertes.length > 0 && (
        <ul className="aptitude-alertes">
          {r.alertes.map((a, i) => <li key={i}>{a.mod && <b>{lignesMod(o, o.mods.get(a.mod), null, lang).join(', ')} : </b>}{a.texte}</li>)}
        </ul>
      )}

      {(r.depart || r.objets.length > 0) && (
        <section>
          <h3>{r.depart ? "Ce qu'il vous faut" : 'Ce qui peut servir'}</h3>
          {r.depart?.rarete && <p className="muted">Au minimum, si tout réussit du premier coup. Le jeu ne donne pas les chances de chaque affixe : prévoyez-en plusieurs.</p>}
          <ul className="recette-objets">
            {r.depart && (
              <li className="recette-base">
                <img src={img(base.icone)} alt="" />
                <span className="recette-objet-texte">
                  <span className="nom">{dans(base.nom, lang)} <span className="muted">{r.depart.rarete ? 'plusieurs' : '× 1'}</span></span>
                  {r.depart.rarete && <span>{r.depart.rarete === 'Normal' ? 'Objet Normal' : 'Joyau Magique'}{r.depart.niveau > 1 ? `, de niveau d'objet ${r.depart.niveau} ou plus` : ''}</span>}
                </span>
              </li>
            )}
            {r.objets.map((x) => {
              const a = o.artisanat.get(x.id);
              return (
                <li key={x.id}>
                  <button onClick={() => voir(x.id)} title="Voir dans le wiki">
                    <img src={img(a.icone)} alt="" loading="lazy" />
                    <span className="recette-objet-texte">
                      <span className="nom">{dans(a.nom, lang)} <span className="muted">{x.option ? 'facultatif' : x.plusieurs ? 'plusieurs' : `× ${x.nb}`}</span></span>
                      <span>{dans(a.texte, lang)}</span>
                      {ou(x.id) && <span className="muted">{ou(x.id)}</span>}
                      {a.niveau > 1 && <span className="muted">Tombe dans les zones de niveau {a.niveau} et plus</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {etapes.length > 0 && <section>
        <h3>{d.rarity === 'UNIQUE' ? "Ensuite, pour l'améliorer" : 'Dans quel ordre'}</h3>
        <ol className="recette-etapes">
          {etapes.map((e) => (
            <li key={`${e.cle}${e.vise[0] || ''}${e.vise.length}`}>
              <h4>{e.titre}</h4>
              <Puces liste={e.utilise} {...commun} />
              {e.runes && (
                <div className="recette-puces">
                  {e.runes.map((id, i) => <button key={i} className="recette-puce" onClick={() => ouvrir('augmentations', id)} title="Voir dans le wiki"><img src={img(o.augmentations.get(id).icone)} alt="" loading="lazy" /><span>{dans(o.augmentations.get(id).nom, lang)}</span></button>)}
                </div>
              )}
              <p><Lk>{e.texte}</Lk></p>
              <Vise e={e} o={o} base={base} lang={lang} />
            </li>
          ))}
        </ol>
      </section>}

      {r.rattrapage.length > 0 && (
        <section>
          <h3>Si un affixe raté tombe sur l'objet Rare</h3>
          {r.rattrapage.map((x, i) => <div key={i} className="recette-aide"><p><Lk>{x.texte}</Lk></p><Puces liste={x.utilise} {...commun} /></div>)}
        </section>
      )}
      {r.rapide && (
        <section>
          <h3>Plus rapide, moins précis</h3>
          <div className="recette-aide"><p><Lk>{r.rapide.texte}</Lk></p><Puces liste={r.rapide.utilise} {...commun} /></div>
        </section>
      )}
      {r.conseils.length > 0 && (
        <section>
          <h3>Bon à savoir</h3>
          {r.conseils.map((x, i) => (
            <div key={i} className="recette-aide">
              <p><Lk>{x.texte}</Lk></p>
              <Puces liste={x.utilise} {...commun} />
              {x.donne && <Vise e={{ vise: [x.donne], garanti: true }} o={o} base={base} lang={lang} />}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
