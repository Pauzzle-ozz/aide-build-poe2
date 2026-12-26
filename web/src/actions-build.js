// Actions sur les builds (créer, dupliquer, renommer, supprimer, essai, versions, bac à sable, valider…), les mêmes partout :
// bandeau du personnage, pages « Mes builds » et « Comparer ». Chacune renvoie le build ouvert ensuite, ou null si on a renoncé.
import { api, get, post } from './api.js';
import { useDialog } from './components/Dialog.jsx';
import { bacVide, isSandbox, openSandbox, resetSandbox, saveSandbox, SANDBOX_ID } from './sandbox.js';
import { estEvolutif } from '@core/etapes.mjs';
import { empreinteBuild, estEssai, idVrai } from '@core/essai.mjs';
import { famille, NOM_VERSION_MAX, nomVersion, numeroLibre, VERSIONS_MAX } from '@core/versions.mjs';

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
      if (build.versionDe) {
        const nom = await dialog.prompt('Nom de cette version :', nomVersion(build), { title: 'Renommer la version', okLabel: 'Renommer', max: NOM_VERSION_MAX, detail: 'Le nom du build, lui, se change depuis sa première version.' });
        if (!nom || nom === nomVersion(build)) return null;
        const r = await doOps({ op: 'rename', name: nom });
        refreshList();
        return r?.build;
      }
      const name = await dialog.prompt('Nouveau nom du build :', build.name, { title: 'Renommer le build', okLabel: 'Renommer' });
      if (!name || name === build.name) return null;
      const r = await doOps({ op: 'rename', name });
      refreshList();
      return r?.build;
    }),
    // tout : le build et ses autres versions ; sinon, cette version seulement
    supprimer: essayer(async (b = build, { tout = false } = {}) => {
      const versions = famille(await get('/api/builds'), b);
      const plusieurs = versions.length > 1;
      const parti = tout ? versions : [b];
      const ok = await dialog.confirm(
        tout && plusieurs ? `Supprimer définitivement « ${versions[0].name} » et ses ${versions.length} versions ?` : `Supprimer définitivement ${plusieurs ? 'cette version' : 'le build'}, « ${b.name} » ?`,
        { title: plusieurs && !tout ? 'Supprimer la version' : 'Supprimer le build', okLabel: 'Supprimer', danger: true, detail: [plusieurs && !tout && 'Les autres versions ne changent pas.', parti.some((v) => v.essai) && "Son essai est supprimé avec."].filter(Boolean).join(' ') },
      );
      if (!ok) return null;
      let r;
      for (const v of parti.toReversed()) r = await api('DELETE', `/api/builds/${v.id}`);
      const suivant = await get(`/api/builds/${r.activeBuildId}`);
      if (parti.some((v) => v.id === idVrai(build.id))) setBuild(suivant);
      refreshList();
      showToast(`« ${tout ? versions[0].name : b.name} » est supprimé.`);
      return suivant;
    }),

    // --- essai : une copie rangée avec le build, où rien ne compte
    ouvrirEssai: essayer(async (b = build) => {
      const r = await post(`/api/builds/${b.id}/essai`, {});
      const nom = (await get(`/api/builds/${idVrai(b.id)}`)).name;
      if (r.neuf) showToast(`Voici une copie de « ${nom} ». Essayez ce que vous voulez : l'original ne change pas.`);
      else if (r.aChange) showToast(`Voici votre essai. « ${nom} » a changé depuis : « Repartir du build », dans la page Comparer, en refait une copie.`);
      return ouvert(r.build);
    }),
    /** L'essai devient une nouvelle version du build. */
    garderVersion: essayer(async () => {
      const liste = await get('/api/builds');
      const versions = famille(liste, liste.find((b) => b.id === idVrai(build.id)));
      const n = numeroLibre(versions);
      if (!n) throw new Error(`Ce build a déjà ${VERSIONS_MAX} versions, le maximum. Supprimez-en une, ou remplacez-en une par cet essai (page Comparer).`);
      const nom = await dialog.prompt('Nom de cette version :', `Version ${n}`, { title: 'Enregistrer comme nouvelle version', okLabel: 'Enregistrer', max: NOM_VERSION_MAX, detail: `Elle s'ajoute à côté ${versions.length > 1 ? 'des autres, qui ne changent pas' : 'du build, qui ne change pas'}. Cinq versions au plus.` });
      if (!nom) return null;
      const b = await post(`/api/builds/${build.id}/essai/version`, { nom });
      showToast(`« ${nomVersion(b)} » est enregistrée, et ouverte.`);
      return ouvert(b);
    }),
    /** Le build prend ce que contient l'essai : un brouillon, à valider ou à annuler. */
    appliquerEssai: essayer(async () => {
      const vrai = await get(`/api/builds/${idVrai(build.id)}`);
      const change = build.essaiDepuis && empreinteBuild(vrai) !== build.essaiDepuis;
      const importe = vrai.pob?.personnage || vrai.equipement;
      const detail = [
        change && `« ${vrai.name} » a changé depuis le début de cet essai : ces changements-là seront remplacés aussi.`,
        importe && "L'équipement importé du jeu reste celui de votre personnage.",
        'Rien n\'est enregistré avant « Valider » : vous pourrez encore annuler.',
      ].filter(Boolean).join(' ');
      if (!(await dialog.confirm(`Remplacer ce que contient « ${vrai.name} » par cet essai ?`, { title: 'Remplacer le build', okLabel: 'Remplacer', danger: !!change, detail }))) return null;
      const r = await post(`/api/builds/${build.id}/essai/appliquer`, {});
      showToast(`« ${vrai.name} » reprend votre essai${r.equipementGarde ? ", sauf l'équipement importé du jeu" : ''}. ${r.build.pending ? 'Vérifiez, puis « Valider » ou « Annuler ».' : ''}`.trim());
      return ouvert(r.build);
    }),
    recommencerEssai: essayer(async () => {
      if (!(await dialog.confirm('Repartir du build, et perdre ce que vous avez changé dans cet essai ?', { title: "Recommencer l'essai", okLabel: 'Repartir du build', danger: true, detail: "Pour garder l'essai actuel, enregistrez-le d'abord comme nouvelle version." }))) return null;
      const r = await post(`/api/builds/${build.id}/essai`, { recommencer: true });
      showToast("L'essai est de nouveau pareil au build.");
      return ouvert(r.build);
    }),
    jeterEssai: essayer(async () => {
      if (!(await dialog.confirm('Supprimer cet essai ?', { title: "Supprimer l'essai", okLabel: 'Supprimer', danger: true, detail: 'Votre build ne change pas.' }))) return null;
      const b = ouvert(await api('DELETE', `/api/builds/${build.id}/essai`));
      showToast(`Essai supprimé : vous revoilà sur « ${b.name} ».`);
      return b;
    }),

    // --- bac à sable : espace libre, hors des builds enregistrés
    ouvrirBac: essayer(async () => (isSandbox(build) ? build : ouvert(await openSandbox()))),
    // commence : la copie porte l'équipement théorique commencé dans ce build avant le bac à sable
    copierEnBac: essayer(async (b = build, { commence } = {}) => {
      const sb = await get(`/api/builds/${SANDBOX_ID}`).catch(() => null);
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

/**
 * Ce qu'on peut faire du build ouvert, pour le menu de son nom (ordinateur) et sa feuille (téléphone).
 * @param versions les versions de ce build ; vide : bac à sable où rien n'est essayé ; echanger('jeu' | 'export') ouvre la fenêtre d'échange
 * @returns [{ mot, faire, danger?, titre? }]
 */
export function menuDuBuild({ build, versions, actions, vide, aller, echanger }) {
  const jeu = { mot: 'Envoyer dans le jeu', faire: () => echanger('jeu') };
  const pob = { mot: 'Exporter vers PoB', faire: () => echanger('export') };
  const etape = estEvolutif(build) && { mot: 'Copier cette étape comme build unique', faire: () => actions.enUnique() };
  if (isSandbox(build)) return [!vide && { mot: 'Vider le bac à sable', faire: actions.viderBac }, jeu, pob].filter(Boolean);
  if (estEssai(build)) {
    return [
      { mot: 'Enregistrer comme nouvelle version', faire: actions.garderVersion },
      { mot: versions.length > 1 ? 'Remplacer la version par cet essai' : 'Remplacer le build par cet essai', faire: actions.appliquerEssai, titre: 'À valider ensuite : vous pourrez encore annuler' },
      { mot: 'Repartir du build', faire: actions.recommencerEssai, titre: "L'essai redevient une copie du build" },
      jeu,
      pob,
      { mot: "Supprimer l'essai", faire: actions.jeterEssai, danger: true },
    ];
  }
  return [
    { mot: 'Essayer des changements', faire: () => actions.ouvrirEssai(), titre: 'Dans une copie rangée avec ce build : il ne change pas' },
    { mot: versions.length > 1 && build.versionDe ? 'Renommer cette version' : 'Renommer', faire: actions.renommer },
    { mot: 'Dupliquer', faire: () => actions.dupliquer(), titre: 'Un autre build, à part' },
    etape || { mot: 'En faire un build évolutif', faire: async () => (await actions.enEvolutif()) && aller('etapes'), titre: 'Une copie, avec une étape par acte : ce build ne change pas' },
    jeu,
    { mot: build.pob ? 'Mettre à jour mon personnage' : 'Importer mon personnage', faire: () => aller('import') },
    pob,
    { mot: versions.length > 1 ? 'Supprimer cette version' : 'Supprimer', faire: () => actions.supprimer(), danger: true },
  ];
}
