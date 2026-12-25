// Les filtres d'une rubrique du wiki : une liste par filtre, où chaque choix dit combien d'articles il laisse.
// Téléphone : rangés derrière un bouton « Filtres », pour laisser la place à la liste.
import { useId, useState } from 'react';
import { ACTES } from '@core/wiki-filtres.mjs';
import Icone from '../../components/Icone.jsx';
import { useIsMobile } from '../../mobile.js';

const PLAGE = 'plage'; // « de tel niveau à tel niveau »

const Option = ({ o }) => <option value={o.id}>{o.nom} ({o.nombre})</option>;

function Liste({ f, valeur, surChoix, plus }) {
  return (
    <select className="input" value={valeur} onChange={(e) => surChoix(e.target.value || null)} aria-label={f.nom} disabled={!f.options.length && valeur === ''}>
      <option value="">{f.plusieurs && f.choisi?.length ? 'Une étiquette de plus' : f.tous}</option>
      {f.groupes
        ? f.groupes.map(([titre, l]) => (titre ? <optgroup key={titre} label={titre}>{l.map((o) => <Option key={o.id} o={o} />)}</optgroup> : l.map((o) => <Option key={o.id} o={o} />)))
        : f.options.map((o) => <Option key={o.id} o={o} />)}
      {plus}
    </select>
  );
}

/** Un acte, ou deux niveaux à écrire. */
function Niveau({ f, choisir }) {
  const libre = f.choisi && typeof f.choisi === 'object' ? f.choisi : null;
  const borne = (cle, texte) => (
    <label>
      {texte} <input className="input" type="number" min="1" max="100" inputMode="numeric" value={libre[cle] ?? ''} onChange={(e) => choisir({ ...libre, [cle]: Math.min(100, Math.max(0, Math.trunc(e.target.valueAsNumber) || 0)) || null })} aria-label={cle === 'de' ? 'Niveau le plus bas' : 'Niveau le plus haut'} />
    </label>
  );
  return (
    <>
      <Liste
        f={f}
        valeur={libre ? PLAGE : f.choisi || ''}
        surChoix={(v) => {
          // on part de l'acte qu'on regardait, pour n'avoir qu'à l'ajuster
          const acte = ACTES.find((a) => a.id === f.choisi);
          choisir(v === PLAGE ? { de: acte?.de || 1, a: acte && acte.a !== Infinity ? acte.a : 100 } : v);
        }}
        plus={<option value={PLAGE}>Choisir les niveaux…</option>}
      />
      {libre && <span className="filtre-plage">{borne('de', 'de')} {borne('a', 'à')}</span>}
    </>
  );
}

export const Effacer = ({ effacer }) => <button className="btn small ghost" onClick={effacer}><Icone nom="croix" taille={14} /> Effacer les filtres</button>;

/** filtres : ce que rend facettes() ; changer({ [id]: valeur }) ; poses : nombre de filtres posés ; total : ce qui reste dans la liste */
export default function Filtres({ filtres, poses, total, changer, effacer }) {
  const mobile = useIsMobile();
  const [ouverts, setOuverts] = useState(false);
  const id = useId();
  if (!filtres.length) return null;
  return (
    <div className="filtres">
      {mobile && (
        <button className={`btn small filtres-bouton ${poses ? 'active' : ''}`} aria-expanded={ouverts} aria-controls={id} onClick={() => setOuverts(!ouverts)}>
          {poses ? `Filtres (${poses})` : 'Filtres'} <span aria-hidden="true">{ouverts ? '▴' : '▾'}</span>
        </button>
      )}
      {(!mobile || ouverts) && (
        <div className="filtres-listes" id={id} role="group" aria-label="Filtres">
          {filtres.map((f) => {
            const choisies = f.plusieurs ? f.choisi || [] : [];
            const pose = f.plusieurs ? choisies.length > 0 : f.choisi != null;
            return (
              <div key={f.id} className={`filtre ${pose ? 'on' : ''} ${choisies.length || (f.plage && typeof f.choisi === 'object' && f.choisi) ? 'large' : ''}`}>
                {choisies.map((v) => (
                  <button key={v} className="btn small filtre-choisie" aria-label={`Retirer ${v}`} onClick={() => changer({ [f.id]: choisies.length > 1 ? choisies.filter((x) => x !== v) : null })}>{v} <Icone nom="croix" taille={13} /></button>
                ))}
                {f.plage ? <Niveau f={f} choisir={(v) => changer({ [f.id]: v })} />
                  : f.plusieurs ? <Liste f={f} valeur="" surChoix={(v) => v && changer({ [f.id]: [...choisies, v] })} />
                    : <Liste f={f} valeur={f.choisi || ''} surChoix={(v) => changer({ [f.id]: v })} />}
              </div>
            );
          })}
          {mobile && (
            <div className="filtres-fin">
              {poses > 0 && <Effacer effacer={effacer} />}
              <button className="btn small principal" onClick={() => setOuverts(false)}>{total ? `Voir ${total > 1 ? `les ${total}` : 'le seul'} élément${total > 1 ? 's' : ''}` : 'Fermer'}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
