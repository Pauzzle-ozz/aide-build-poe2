// L'équipement d'un personnage importé du jeu : ce qu'il porte vraiment, au dernier import. Il se consulte, il ne se
// modifie pas ; pour essayer d'autres objets, on copie le build dans le bac à sable.
//
// Modèle : build.equipement = { actif: 'jeu', theorique?: { items, armesPartagees? } }. Un build créé dans l'outil, ou importé
// d'un code partagé, n'a pas ce champ : son équipement se modifie directement.
// `theorique` : ce qu'on avait commencé quand l'outil gardait un second équipement à côté du premier. Il n'est plus lu que
// pour être ouvert dans le bac à sable (voir BuildStore.resetSandbox), puis il disparaît du build.

const ranger = (b) => ({ items: b.items || {}, ...(b.armesPartagees?.length ? { armesPartagees: b.armesPartagees } : {}) });
const lisible = (e) => (e?.items && typeof e.items === 'object' ? e : null);
// pareil que celui du jeu : rien n'avait été commencé
const autre = (theorique, jeu) => (lisible(theorique) && JSON.stringify(ranger(theorique)) !== JSON.stringify(ranger(jeu)) ? { theorique } : {});

/** L'équipement de ce build est-il celui du jeu (donc verrouillé) ? */
export const equipementVerrouille = (build) => build?.equipement?.actif === 'jeu';

/** L'équipement théorique commencé avant le bac à sable, ou null. */
export const equipementCommence = (build) => lisible(build?.equipement?.theorique);

/** Personnage qui vient d'être importé du jeu : son équipement devient celui du jeu. (Sans aucun objet, rien à protéger.) */
export function marquerEquipementDuJeu(build) {
  if (Object.keys(build.items || {}).length) build.equipement = { actif: 'jeu' };
  return build;
}

/** Remplace l'équipement du build. */
export function poserEquipement(build, { items, armesPartagees }) {
  build.items = structuredClone(items);
  if (armesPartagees?.length) build.armesPartagees = [...armesPartagees];
  else delete build.armesPartagees;
  return build;
}

/** Remet le champ d'aplomb (build relu du disque). Un personnage importé avant que l'outil protège son équipement est marqué ici. */
export function normaliserEquipement(build) {
  const e = build.equipement;
  delete build.equipement;
  if (build.sandbox) return build; // espace libre
  if (e?.actif === 'theorique' && lisible(e.jeu)) {
    // le théorique était affiché : celui du jeu revient, l'autre est mis de côté
    const theorique = ranger(build);
    poserEquipement(build, e.jeu);
    build.equipement = { actif: 'jeu', ...autre(theorique, e.jeu) };
  } else if (e?.actif === 'jeu') build.equipement = { actif: 'jeu', ...autre(e.theorique, build) };
  // théorique sans équipement du jeu à retrouver : un build ordinaire
  else if (e?.actif !== 'theorique' && build.pob?.personnage) marquerEquipementDuJeu(build);
  return build;
}

/**
 * Personnage réimporté : son équipement est remplacé par celui du nouvel import.
 * @returns champs à poser sur le build : { items, armesPartagees?, equipement? }
 */
export function reimporterEquipement(actuel, importe) {
  const theorique = equipementCommence(actuel);
  return { ...ranger(importe), ...(importe.equipement ? { equipement: { actif: 'jeu', ...(theorique ? { theorique } : {}) } } : {}) };
}
