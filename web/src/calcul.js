// Le moteur de calcul dans l'interface : stats d'un build (gardées en mémoire), et aperçu en cours (ce que
// donnerait le passif ou l'objet pointé), que le bandeau affiche à côté des chiffres.
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { nombreEnsembles } from '@core/build-model.mjs';
import { calculerFiche, valeursEcuyer } from '@core/calc/fiche.mjs';
import { estSlotEcuyer } from '@core/ecuyer.mjs';
import { calculerCle, candidats, chiffre, ficheDegats } from '@core/calc/fiche-degats.mjs';

/** Moteur prêt à servir (creerCalcul), ou null pendant le chargement de ses données. */
export const CalculCtx = createContext(null);
export const useCalcul = () => useContext(CalculCtx);

/** Le build ouvert gagne-t-il les bonus des modificateurs Liés de toutes ses Runes et Idoles ? Les cartes les montrent alors. */
export const LiesCtx = createContext(false);

/**
 * @param raw données du jeu d'origine (jamais la vue anglaise : le moteur lit les deux langues)
 * @param table { lignes, base, aptitudes } (data/calc/*.json)
 */
export function creerCalcul(raw, table) {
  const memoire = new WeakMap(); // build → { ensemble: résultat } ; un build modifié est un nouvel objet
  const env = (build, ensemble = 1) => {
    let r = memoire.get(build);
    if (!r) memoire.set(build, (r = {}));
    if (r[ensemble] === undefined) {
      try {
        r[ensemble] = calculerFiche(build, raw, table, { ensemble });
      } catch (e) {
        console.error('Calcul du personnage impossible', e);
        r[ensemble] = null;
      }
    }
    return r[ensemble];
  };
  const stats = (build, ensemble) => env(build, ensemble)?.joueur.stats || null;
  const degats = creerDegats(raw, table);
  /** Valeurs de celui qui porte l'objet de cet emplacement : le personnage, ou son Écuyer (null : il n'en a pas). */
  const statsPorteur = (build, slot, ensemble = 1) => (estSlotEcuyer(slot)
    ? degats.essai(build, 'ecuyer', { ensemble }, () => valeursEcuyer(build, raw, table, { ensemble }))
    : stats(build, ensemble));
  return { raw, table, env, stats, statsPorteur, ...degats };
}

/** Dégâts des aptitudes, gardés en mémoire comme les valeurs du personnage. options : { ensemble, reglages, lang, mods }. */
function creerDegats(raw, table) {
  const memoire = new WeakMap(); // build → Map(ce qu'on demande → réponse)
  const textes = new WeakMap(); // réglages → leur texte, qui les reconnaît
  const texte = (o) => {
    if (!o) return '';
    let t = textes.get(o);
    if (!t) textes.set(o, (t = JSON.stringify(o)));
    return t;
  };
  const essayer = (repli, faire) => {
    try {
      return faire();
    } catch (e) {
      console.error('Calcul des dégâts impossible', e);
      return repli;
    }
  };
  const garder = (build, demande, repli, faire) => {
    let m = memoire.get(build);
    if (!m) memoire.set(build, (m = new Map()));
    if (!m.has(demande)) m.set(demande, essayer(repli, faire));
    return m.get(demande);
  };
  const cleDe = (quoi, { ensemble = 1, reglages, lang = '', mods }) => `${quoi}|${ensemble}|${lang}|${texte(reglages)}|${texte(mods)}`;

  /** Les aptitudes du build qui infligent des dégâts (voir candidats). */
  const aptitudes = (build, options = {}) => garder(build, cleDe('aptitudes', options), [], () => candidats(build, raw, table, options));
  /**
   * Dégâts d'une aptitude : { valeur, parSeconde, nombre, ensemble, impossible, inconnues }, ou null si le build ne l'a pas. Comme en
   * jeu, une aptitude que l'Ensemble d'armes tenu ne permet pas est utilisée avec un autre.
   */
  const degats = (build, cle, options = {}) => garder(build, cleDe(cle, options), null, () => {
    const { ensemble = 1 } = options;
    let refus = null;
    for (const n of [ensemble, ...[1, 2, 3].slice(0, nombreEnsembles(build, raw.graph)).filter((x) => x !== ensemble)]) {
      const c = calculerCle(build, raw, table, cle, { ...options, ensemble: n });
      if (!c) continue;
      const r = { ...chiffre(c.r), ensemble: n, impossible: !!c.r.impossible, inconnues: (c.env.gemmesInconnues || []).map((x) => x.gemme) };
      if (!r.impossible) return r;
      refus ||= r;
    }
    return refus;
  });
  /** Tout ce que montre la page Dégâts pour une aptitude (voir ficheDegats). Pas gardé : une fiche est lourde. */
  const fiche = (build, cle, options) => essayer(null, () => ficheDegats(build, raw, table, cle, options));
  /** Une réponse gardée avec le build : un essai sur une copie de ce build n'est refait que si le build change. */
  const essai = (build, nom, options, faire) => garder(build, cleDe(`essai|${nom}`, options), null, faire);
  return { aptitudes, degats, fiche, essai };
}

// --- Aperçu : hors de React, pour que survoler un passif ne redessine que le bandeau
let apercu = null; // { cle: ce qu'on pointe, ecarts }
const abonnes = new Set();
const publier = (x) => {
  if (apercu === x) return;
  apercu = x;
  for (const f of abonnes) f();
};
export const useApercu = () => useSyncExternalStore((f) => (abonnes.add(f), () => abonnes.delete(f)), () => apercu);

/** Montre des écarts dans le bandeau tant que le composant est affiché (rien si ecarts est null). */
export function useMontrerApercu(cle, ecarts) {
  useEffect(() => {
    if (!ecarts?.length) return;
    const x = { cle, ecarts };
    publier(x);
    return () => {
      if (apercu === x) publier(null);
    };
  }, [cle, ecarts]);
}
