// Petits outils partagés par la page Équipement.
import { useCallback, useEffect, useRef, useState } from 'react';
import { augmentationsLiees, creerObjet, texteLie } from '@core/items-model.mjs';
import { ecarts, ensembleDe } from '@core/calc/fiche.mjs';
import { specDe } from '@core/items-editeur.mjs';
import { nomEmplacement } from '@core/build-model.mjs';
import { useCalcul } from '../../calcul.js';
import { useEnsemble } from '../../ensemble.js';

/** Bord de la colonne survolée : la carte d'un objet s'y colle (elle ne cache pas la liste) et suit la souris en hauteur. */
export const bord = (e, cote = 'left') => e.currentTarget.closest('[data-bord]')?.getBoundingClientRect()[cote] ?? e.clientX;

/** Nom d'une case, Châsses de Joyau comprises : « Casque », « Châsse de Joyau près de « … » ». */
export const nomCase = (data, build, slot) => nomEmplacement(slot, { graph: data.graph, build });

/** Texte dans la langue choisie. */
export const dans = (v, lang) => (v ? (lang === 'en' ? v.en : v.fr ?? v.en) : '');

/** Modificateurs Liés d'une Augmentation, quand ils comptent sur cet objet (lies : le personnage profite de tous). */
export function lignesLiees(o, spec, aug, regles, lies, L, lang) {
  const runes = (spec.runes || []).map((id) => o.augmentations.get(id)).filter(Boolean);
  return augmentationsLiees(o, runes, regles, lies).includes(aug) ? (texteLie(o, aug, regles, lang) || []).map((x) => `${L.lie} ${x}`) : [];
}

/**
 * Objet en cours de modification. Chaque changement va dans le build (en brouillon) sans bouton à valider ; un curseur
 * qu'on fait glisser attend une petite pause. La description affichée ne revient en arrière que si le build refuse le
 * changement, ou si l'objet a changé ailleurs (Claude, « Annuler »).
 * @param envoyer (spec) => vrai si le changement est enregistré
 */
export function useObjet(item, envoyer) {
  const [d, setD] = useState(() => specDe(item));
  const st = useRef({ d, item, envoyer, attente: null, enCours: 0 }).current;
  st.item = item;
  st.envoyer = envoyer;
  const poser = useCallback((spec) => {
    st.d = spec;
    setD(spec);
  }, [st]);
  const partir = useCallback(async () => {
    const a = st.attente;
    if (!a) return;
    clearTimeout(a.t);
    st.attente = null;
    st.enCours++;
    const ok = await st.envoyer(a.spec);
    st.enCours--;
    if (!ok && !st.attente) poser(specDe(st.item));
  }, [st, poser]);
  const changer = useCallback((quoi, { delai = 0 } = {}) => {
    const spec = typeof quoi === 'function' ? quoi(st.d) : { ...st.d, ...quoi };
    poser(spec);
    if (st.attente) clearTimeout(st.attente.t);
    st.attente = { spec, t: setTimeout(partir, delai) };
    if (!delai) partir();
  }, [st, poser, partir]);
  useEffect(() => {
    if (st.attente || st.enCours) return;
    const s = specDe(item);
    if (JSON.stringify(s) !== JSON.stringify(st.d)) poser(s);
  }, [item, st, poser]);
  // case ou page quittée pendant une pause : le changement part quand même
  useEffect(() => () => void partir(), [partir]);
  return [d, changer];
}

/**
 * Ce que chaque essai changerait pour le personnage : Map clé → écarts. Calculé par petits morceaux après l'affichage
 * (~3 ms par essai) ; les anciennes valeurs restent à l'écran jusque-là.
 * @param essais [{ cle, spec }] ; il doit garder la même identité tant que rien ne change
 */
export function useEssais(build, slot, essais) {
  const calcul = useCalcul();
  const { ensemble: tenu } = useEnsemble();
  const [resultats, setResultats] = useState(() => new Map());
  useEffect(() => {
    if (!calcul || !essais?.length) return;
    const ensemble = ensembleDe(slot, tenu);
    const avant = calcul.stats(build, ensemble);
    if (!avant) return;
    const out = new Map();
    let i = 0;
    let t = 0;
    const suite = () => {
      const fin = performance.now() + 12;
      while (i < essais.length && performance.now() < fin) {
        const { cle, spec } = essais[i++];
        try {
          const apres = calcul.stats({ ...build, items: { ...build.items, [slot]: creerObjet(calcul.raw.objets, spec) } }, ensemble);
          if (apres) out.set(cle, ecarts(avant, apres));
        } catch {}
      }
      if (i < essais.length) t = setTimeout(suite, 0);
      else setResultats(out);
    };
    t = setTimeout(suite, 30);
    return () => clearTimeout(t);
  }, [calcul, build, slot, essais, tenu]);
  return resultats;
}
