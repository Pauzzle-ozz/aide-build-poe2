// Choix de l'Ensemble d'armes tenu, le même dans le bandeau et sur les pages. En pointer un autre montre dans le bandeau
// ce qu'il changerait ; le choisir change toutes les valeurs.
import { useMemo, useState } from 'react';
import { ecarts } from '@core/calc/fiche.mjs';
import { useCalcul, useMontrerApercu } from '../calcul.js';
import { useEnsemble } from '../ensemble.js';
import { WEAPON_SET_COLOR, weaponSetLabel } from '../tree-style.js';

function Apercu({ build, n }) {
  const calcul = useCalcul();
  const { ensemble } = useEnsemble();
  const liste = useMemo(() => {
    const ici = calcul?.stats(build, ensemble);
    const la = ici && calcul.stats(build, n);
    return la ? ecarts(ici, la) : null;
  }, [calcul, build, ensemble, n]);
  useMontrerApercu(`ensemble:${n}`, liste);
  return null;
}

/** Pastille de la couleur de l'ensemble, suivie de son numéro. */
export const NumeroEnsemble = ({ n }) => (
  <>
    <i className="set-dot" style={{ '--set': WEAPON_SET_COLOR[n] }} aria-hidden="true" /> n°{n}
  </>
);

export default function ChoixEnsemble({ build }) {
  const { ensemble, nb, choisir } = useEnsemble();
  const [pointe, setPointe] = useState(null);
  return (
    <div className="ensembles">
      <span className="ensembles-mot" aria-hidden="true">Ensemble d'armes</span>
      <div className="segments" role="radiogroup" aria-label="Ensemble d'armes tenu">
        {[1, 2, 3].slice(0, nb).map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={n === ensemble}
            aria-label={weaponSetLabel(n)}
            title={n === ensemble ? `Toutes les valeurs sont celles de l'${weaponSetLabel(n)}` : `Voir votre personnage avec l'${weaponSetLabel(n)}`}
            onMouseEnter={() => setPointe(n)}
            onMouseLeave={() => setPointe(null)}
            onClick={() => choisir(n)}
          >
            <NumeroEnsemble n={n} />
          </button>
        ))}
      </div>
      {pointe && pointe !== ensemble && <Apercu build={build} n={pointe} />}
    </div>
  );
}
