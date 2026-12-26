// Actions sur les builds (créer, dupliquer, renommer, supprimer, bac à sable, valider…), les mêmes partout :
// bandeau du personnage et page « Mes builds ». Chacune renvoie le build ouvert ensuite, ou null si on a renoncé.
import { api, get, post } from './api.js';
import { useDialog } from './components/Dialog.jsx';
import { bacVide, isSandbox, openSandbox, resetSandbox, saveSandbox, SANDBOX_ID } from './sandbox.js';

export function useActionsBuild({ build, setBuild, refreshList, showToast, doOps }) {
  const dialog = useDialog();
  const essayer = (f) => async (...args) => {
    try {
      return (await f(...args)) ?? null;
    } catch (e) {
      showToast(e.message, 'error');
      return null;
    }
  };
  const ouvert = (b) => {
    setBuild(b);
    refreshList();
    return b;
  };

  return {
    // evolutif : une étape par acte ; sinon un build unique, à ce niveau
    creer: essayer(async ({ name, cls, ascendancy, level, evolutif }) => {
      const b = await post('/api/builds', { name, class: cls, ...(evolutif ? { evolutif: true } : {}) });
      const ops = [];
      if (ascendancy) ops.push({ op: 'setAscendancy', ascendancy });
      if (!evolutif && level && level !== b.level) ops.push({ op: 'setLevel', level });
      if (!ops.length) return ouvert(b);
      await post(`/api/builds/${b.id}/ops`, { ops, source: 'ui' });
      return ouvert(await post(`/api/builds/${b.id}/validate`));
    }),
    dupliquer: essayer(async (b = build) => ouvert(await post(`/api/builds/${b.id}/duplicate`, {}))),
    // d'un type à l'autre : toujours une copie, le build de départ ne change pas
    enEvolutif: essayer(async (b = build) => {
      const r = await post(`/api/builds/${b.id}/evolutif`, {});
      showToast(`« ${r.build.name} » est créé : « ${b.name} » y devient l'étape « ${r.etape} »${r.preparees.length ? ", et celles d'avant sont préparées" : ''}. L'original ne change pas.`);
      return ouvert(r.build);
    }),
    enUnique: essayer(async (etape = null) => {
      const b = await post(`/api/builds/${build.id}/unique`, { etape: etape?.id });
      showToast(`« ${b.name} » est créé comme build unique. Votre build évolutif ne change pas.`);
      return ouvert(b);
    }),
    renommer: essayer(async () => {
      const name = await dialog.prompt('Nouveau nom du build :', build.name, { title: 'Renommer le build', okLabel: 'Renommer' });
      if (!name || name === build.name) return null;
      const r = await doOps({ op: 'rename', name });
      refreshList();
      return r?.build;
    }),
    supprimer: essayer(async (b = build) => {
      if (!(await dialog.confirm(`Supprimer définitivement le build « ${b.name} » ?`, { title: 'Supprimer le build', okLabel: 'Supprimer', danger: true }))) return null;
      const r = await api('DELETE', `/api/builds/${b.id}`);
      const suivant = await get(`/api/builds/${r.activeBuildId}`);
      if (b.id === build.id) setBuild(suivant);
      refreshList();
      showToast(`Build « ${b.name} » supprimé.`);
      return suivant;
    }),

    // --- bac à sable : espace libre, hors des builds enregistrés
    ouvrirBac: essayer(async () => (isSandbox(build) ? build : ouvert(await openSandbox()))),
    // garder : le bac à sable est déjà une copie de ce build, on reprend les essais où ils en étaient
    // commence : la copie porte l'équipement théorique commencé dans ce build avant le bac à sable
    copierEnBac: essayer(async (b = build, { garder, commence } = {}) => {
      const sb = await get(`/api/builds/${SANDBOX_ID}`).catch(() => null);
      if (garder && sb?.copiedFrom === b.id && !bacVide(sb)) return ouvert(await openSandbox());
      if (sb && !bacVide(sb) && !(await dialog.confirm(`Remplacer ce que contient le bac à sable par une copie de « ${b.name} » ?`, { title: 'Bac à sable', okLabel: 'Remplacer', danger: true, detail: "Vos essais actuels seront perdus. Pour les garder, enregistrez-les d'abord comme build." }))) return null;
      const copie = ouvert(await openSandbox({ fromBuild: b.id, commence }));
      showToast(`Copie de « ${b.name} » dans le bac à sable : l'original ne change pas.`);
      return copie;
    }),
    viderBac: essayer(async () => {
      if (!(await dialog.confirm('Vider le bac à sable (arbre, gemmes, équipement, notes) ?', { title: 'Bac à sable', okLabel: 'Vider', danger: true }))) return null;
      return ouvert(await resetSandbox(build.class));
    }),
    enregistrerBac: essayer(async (b = build) => {
      const propose = b.copiedFrom ? b.name.replace(/^Bac à sable \(copie de «\s(.*)\s»\)$/, '$1 (variante)') : 'Nouveau build';
      const name = await dialog.prompt('Nom du nouveau build :', propose, { title: 'Enregistrer comme build', okLabel: 'Enregistrer' });
      if (!name) return null;
      const w = ouvert(await saveSandbox(name));
      showToast(`Build « ${name} » enregistré.`);
      return w;
    }),

    // --- brouillon
    valider: essayer(async () => {
      const b = ouvert(await post(`/api/builds/${build.id}/validate`));
      showToast(`« ${build.name} » est enregistré.`);
      return b;
    }),
    annuler: essayer(async () => {
      const ok = await dialog.confirm(`Annuler toutes les modifications non validées de « ${build.name} » ?`, {
        title: 'Annuler les modifications',
        detail: `Le build revient à sa dernière version validée. Modifications perdues : ${(build.pendingChanges || []).join(', ') || 'toutes'}.`,
        okLabel: 'Annuler les modifications',
        cancelLabel: 'Les garder',
        danger: true,
      });
      if (!ok) return null;
      const b = ouvert(await post(`/api/builds/${build.id}/discard`));
      showToast('Modifications annulées : retour à la version enregistrée.');
      return b;
    }),

    // --- classe : changer de classe coupe l'arbre du nouveau départ
    changerClasse: essayer(async (cls, ascendancy) => {
      if (
        cls !== build.class &&
        build.tree.nodes.length &&
        !(await dialog.confirm('Changer de classe retire les passifs qui ne sont plus reliés au point de départ. Continuer ?', { title: 'Changer de classe', okLabel: 'Changer de classe' }))
      )
        return null;
      return (await doOps([{ op: 'setClass', class: cls }, { op: 'setAscendancy', ascendancy: ascendancy || null }]))?.build;
    }),
  };
}
