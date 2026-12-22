// L'Ensemble d'armes tenu (n°1, n°2, et n°3 pour le Maître d'armes) : un seul choix pour toutes les pages. Les valeurs
// affichées, l'arme montrée dans l'équipement et les effets annoncés au survol sont ceux de cet ensemble.
import { createContext, useContext, useMemo, useState } from 'react';
import { nombreEnsembles, plusieursEnsembles } from '@core/build-model.mjs';

/**
 * { ensemble : celui qu'on tient, nb : combien ce personnage en a, plusieurs : le build se sert d'un autre que le n°1,
 *   choisir : (n) => le tenir }
 */
export const EnsembleCtx = createContext({ ensemble: 1, nb: 2, plusieurs: false, choisir: () => {} });
export const useEnsemble = () => useContext(EnsembleCtx);

/** Le choix vaut pour le build ouvert : un autre build repart du n°1, comme un troisième ensemble qu'on n'a plus. */
export function useChoixEnsemble(build, graph) {
  const [choix, setChoix] = useState(null); // { build, n }
  const nb = build && graph ? nombreEnsembles(build, graph) : 2;
  const plusieurs = !!build && plusieursEnsembles(build);
  const ensemble = choix && choix.build === build?.id && choix.n <= nb ? choix.n : 1;
  const id = build?.id;
  return useMemo(() => ({ ensemble, nb, plusieurs, choisir: (n) => setChoix({ build: id, n }) }), [ensemble, nb, plusieurs, id]);
}
