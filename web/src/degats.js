// Les dégâts dans l'interface : l'aptitude dont on suit les dégâts (la même dans le bandeau, dans les cartes et sur la page
// Dégâts), ce que le calcul suppose pour ce build, et l'état gardé comme repère. Tout est propre à chaque build, et commun à ses versions et
// à leurs essais : on les compare sur la même aptitude, dans la même situation.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ecartDegats, parDefaut } from '@core/calc/fiche-degats.mjs';
import { REGLAGES_DEPART } from '@core/calc/hypotheses.mjs';
import { GEMME_ECUYER } from '@core/ecuyer.mjs';

const CLE = 'aide-poe2-degats';
const NB_BUILDS = 30; // builds dont on se souvient, les derniers réglés

export const DegatsCtx = createContext(null);
export const useDegats = () => useContext(DegatsCtx);

const lire = () => {
  try {
    const v = JSON.parse(localStorage.getItem(CLE));
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};

const VIDE = new Map();
const TRANCHE = 12; // ms de calcul d'affilée : la page reste fluide entre deux tranches
/**
 * Enchaîne des calculs par petites tranches, sans figer la page.
 * @param taches [{ cle, faire }], ou null : rien à calculer ; une nouvelle liste recommence tout
 * @param sujet ce dont parlent ces calculs : tant qu'il ne change pas, les anciens résultats restent affichés en attendant
 * @returns { mesures: Map(cle → résultat), fini }
 */
export function useParTranches(taches, sujet) {
  const [etat, setEtat] = useState({ mesures: VIDE, taches: null, sujet: null });
  useEffect(() => {
    if (!taches) return;
    const mesures = new Map();
    let i = 0;
    let attente;
    const tranche = () => {
      const fin = performance.now() + TRANCHE;
      while (i < taches.length && performance.now() < fin) {
        const t = taches[i++];
        mesures.set(t.cle, t.faire());
      }
      if (i < taches.length) attente = setTimeout(tranche, 0);
      else setEtat({ mesures, taches, sujet });
    };
    attente = setTimeout(tranche, 60); // ce qui vient de changer s'affiche d'abord ; un curseur qu'on glisse ne relance pas tout
    return () => clearTimeout(attente);
  }, [taches, sujet]);
  const bon = taches && etat.sujet === sujet;
  return { mesures: bon ? etat.mesures : VIDE, fini: !!bon && etat.taches === taches };
}

/** À appeler une seule fois, dans App : sa réponse est la valeur de DegatsCtx. id : ce que le build a en commun avec ses versions (versions.js). */
export function useChoixDegats(build, calcul, ensemble, lang, id) {
  const [garde, setGarde] = useState(lire); // id du build → { cle: choisie, auto: { signature, cle }, reglages }
  const [repere, setRepere] = useState(null); // { build, fiche } : l'état auquel on se compare
  const mien = garde[id];
  const changer = useCallback((champs) => {
    setGarde((g) => {
      const { [id]: ancien, ...autres } = g;
      const suite = Object.fromEntries([...Object.entries(autres).slice(1 - NB_BUILDS), [id, { ...ancien, ...champs }]]);
      try {
        localStorage.setItem(CLE, JSON.stringify(suite));
      } catch {}
      return suite;
    });
  }, [id]);

  const reglages = useMemo(() => ({ ...REGLAGES_DEPART, ...mien?.reglages }), [mien?.reglages]);
  const liste = useMemo(() => (build && calcul ? calcul.aptitudes(build, { ensemble, reglages, lang }) : null), [build, calcul, ensemble, reglages, lang]);

  // aptitude montrée si le joueur n'a rien choisi : celle qui inflige le plus, cherchée quand les aptitudes du build changent
  const signature = liste?.map((c) => c.cle + (c.impossible ? '!' : '')).join(' ');
  const choisie = liste?.find((c) => c.cle === mien?.cle);
  const auto = mien?.auto;
  const aChercher = !!liste && !choisie && auto?.signature !== signature;
  const taches = useMemo(
    () => (aChercher ? liste.filter((c) => !c.impossible).map((c) => ({ cle: c.cle, faire: () => calcul.degats(build, c.cle, { ensemble, reglages }) })) : null),
    [aChercher, signature, calcul, build?.id],
  );
  const recherche = useParTranches(taches, `${build?.id} ${signature}`);
  useEffect(() => {
    if (recherche.fini) changer({ auto: { signature, cle: parDefaut(liste, recherche.mesures) } });
  }, [recherche.fini]);
  const suivie = choisie || liste?.find((c) => c.cle === auto?.cle) || null;
  const cle = suivie?.cle || null;

  return useMemo(() => {
    const options = { ensemble, reglages };
    const de = (b, quoi = cle, n = ensemble) => (calcul && quoi ? calcul.degats(b, quoi, n === ensemble ? options : { ...options, ensemble: n }) : null);
    /** Celle des aptitudes de l'Écuyer à montrer : celle qu'on suit si c'est la sienne, sinon celle qui inflige le plus. */
    const deLEcuyer = (b = build) => {
      const siennes = (b === build ? liste || [] : calcul?.aptitudes(b, options) || []).filter((c) => c.par === GEMME_ECUYER && !c.impossible);
      if (!siennes.length) return null;
      const cleForte = siennes.some((c) => c.cle === cle) ? cle : parDefaut(siennes, new Map(siennes.map((c) => [c.cle, de(b, c.cle)])));
      return siennes.find((c) => c.cle === cleForte) || null;
    };
    const nomDe = (c) => c && [c.nom, c.partie].filter(Boolean).join(', ');
    return {
      liste, suivie, cle, reglages, options, de, nomDe, deLEcuyer,
      attente: aChercher,
      regler: (r) => changer({ reglages: r }),
      choisir: (c) => changer({ cle: c }),
      /** Aptitude à montrer pour un groupe de gemmes : celle qu'on suit si elle en est, sinon celle qui inflige le plus. */
      duGroupe(groupe) {
        if (suivie?.groupe === groupe) return suivie;
        const siennes = liste?.filter((c) => c.groupe === groupe && !c.impossible) || [];
        const forte = siennes.length && parDefaut(siennes, new Map(siennes.map((c) => [c.cle, de(build, c.cle)])));
        return siennes.find((c) => c.cle === forte) || null;
      },
      /** Écart de dégâts entre deux états du build (ou deux Ensembles d'armes), à mettre en tête des autres écarts, ou null. */
      ecart(avant, apres, { ensemble: n = ensemble, vers = n, aptitude = suivie } = {}) {
        if (!aptitude) return null;
        const a = de(avant, aptitude.cle, n);
        const b = de(apres, aptitude.cle, vers);
        if (a?.valeur && b?.valeur && a.parSeconde !== b.parSeconde) return null;
        const e = ecartDegats(a?.valeur || 0, b?.valeur || 0, nomDe(aptitude));
        return e && { ...e, id: aptitude === suivie ? 'degats' : `degats:${aptitude.cle}` };
      },
      repere: repere && repere.build === id ? repere.fiche : null,
      garderRepere: (fiche) => setRepere(fiche && { build: id, fiche }),
    };
  }, [calcul, build, ensemble, reglages, liste, suivie, cle, aChercher, changer, repere, id]);
}
