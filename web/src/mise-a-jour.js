// Mettre à jour le build d'un personnage importé du jeu, d'un clic : si Path of Building vient de le recevoir, on le prend tout de suite ;
// sinon une fenêtre (components/MiseAJour.jsx) ouvre Path of Building et attend. Path of Exile ne donne pas les personnages directement :
// voir src/server/compte-poe.mjs.
import { useCallback, useEffect, useRef, useState } from 'react';
import { plusRecent, sourceDe } from '@core/echanges.mjs';
import { comparerVersions, estEssai, resumerChangements } from '@core/essai.mjs';
import { get, post } from './api.js';
import { useDialog } from './components/Dialog.jsx';
import { donnerAcces, etatPob, importerPersonnage } from './pob-lien.js';
import { isSandbox } from './sandbox.js';

/** Reçu depuis moins longtemps que ça, c'est le personnage tel qu'il est : on ne demande rien. */
const FRAIS = 10 * 60 * 1000;

/**
 * À appeler une seule fois, dans App. actif : faux sur téléphone, qui n'a pas Path of Building.
 * @returns { actif, possible: le build ouvert vient du jeu, neuve: ce que Path of Building a de plus récent (ou null), lancer(build), fenetre: { cible, source }
 *   ou null, fermer(), prendre(source, cible), prendreCode(code, cible) }
 */
export function useMiseAJour({ graph, build, setBuild, refreshList, showToast, prevenir, aFini, actif }) {
  const dialog = useDialog();
  const [neuve, setNeuve] = useState(null); // { id: le build, source }
  const [fenetre, setFenetre] = useState(null);
  const occupe = useRef(false);
  const possible = !!(actif && build?.pob && !isSandbox(build) && !estEssai(build));

  // le bouton s'allume quand Path of Building a mieux : on regarde en ouvrant le build, et quand on revient sur la page
  useEffect(() => {
    if (!possible) return;
    let la = true;
    const { id, pob } = build;
    const voir = async () => {
      if (document.visibilityState !== 'visible') return;
      const e = await etatPob(graph).catch(() => null);
      const source = e && sourceDe(e.builds, pob);
      if (la) setNeuve(plusRecent(source, pob) ? { id, source } : null);
    };
    voir();
    window.addEventListener('focus', voir);
    document.addEventListener('visibilitychange', voir);
    return () => {
      la = false;
      window.removeEventListener('focus', voir);
      document.removeEventListener('visibilitychange', voir);
    };
  }, [possible, graph, build?.id, build?.pob?.modifieLe]);

  /** Range le personnage dans son build, en brouillon, et dit ce qui a changé. @returns vrai si c'est fait */
  const ranger = async (importer, cible) => {
    if (occupe.current) return false;
    occupe.current = true;
    try {
      const avant = await get(`/api/builds/${cible.id}`);
      if (avant.pending && !(await dialog.confirm(`« ${avant.name} » a des modifications que vous n'avez pas validées. Les remplacer par votre personnage ?`, { title: 'Mettre à jour', okLabel: 'Remplacer', cancelLabel: 'Les garder', danger: true, detail: `Modifications perdues : ${(avant.pendingChanges || []).join(', ')}.` }))) return false;
      const r = await importer();
      setBuild(r.build);
      refreshList();
      setFenetre(null);
      const dit = resumerChangements(comparerVersions(graph, avant, r.build));
      showToast(dit.length ? `« ${r.build.name} » est mis à jour : ${dit.join(', ')}.${r.build.pending ? ' « Valider » pour le garder.' : ''}` : `« ${r.build.name} » est déjà à jour.`);
      if (r.warnings.length) prevenir(`Mise à jour de « ${r.build.name} »`, `Quelques éléments n'ont pas pu être repris :\n\n${r.warnings.map((w) => `- ${w}`).join('\n')}`);
      aFini();
      return true;
    } catch (e) {
      showToast(e.message, 'error');
      return false;
    } finally {
      occupe.current = false;
    }
  };
  const prendre = (source, cible) => ranger(() => importerPersonnage(source, { graph, dans: cible.id }), cible);
  const prendreCode = (code, cible) => ranger(() => post('/api/pob/import', { code, mien: true, dans: cible.id }), cible);

  const lancer = async (cible = build) => {
    let e = await etatPob(graph).catch(() => null);
    // le navigateur redemande parfois son accord : c'est le moment, on vient de cliquer
    if (e?.acces === 'demander' && (await donnerAcces('demander').catch(() => false))) e = await etatPob(graph).catch(() => null);
    const source = (e && sourceDe(e.builds, cible.pob)) || null;
    if (plusRecent(source, cible.pob) && Date.now() - Date.parse(source.modifieLe) < FRAIS) return prendre(source, cible);
    setFenetre({ cible, source });
  };
  const fermer = useCallback(() => setFenetre(null), []);

  return { actif, possible, neuve: possible && neuve?.id === build.id ? neuve.source : null, lancer, fenetre, fermer, prendre, prendreCode };
}
