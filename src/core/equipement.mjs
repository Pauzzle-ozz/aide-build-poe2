// Les deux équipements d'un personnage importé du jeu :
// - celui du jeu : ce que le personnage porte vraiment, au dernier import. Il se consulte, il ne se modifie pas ;
// - le théorique : une copie qu'on change librement, pour chercher mieux.
//
// Modèle : build.items (et build.armesPartagees) est toujours l'équipement ACTIF, celui que tout le reste de l'outil lit.
// build.equipement = { actif: 'jeu' | 'theorique', jeu?: { items, armesPartagees? }, theorique?: { … } } range l'autre :
// `jeu` n'existe que si le théorique est actif, et `theorique` que s'il a été commencé et que celui du jeu est actif.
// Un build créé dans l'outil, ou importé d'un code partagé, n'a pas ce champ : son équipement se modifie directement.

const ranger = (b) => ({ items: b.items || {}, ...(b.armesPartagees?.length ? { armesPartagees: b.armesPartagees } : {}) });

/** 'jeu', 'theorique', ou null pour un build qui n'a qu'un équipement. */
export const equipementActif = (build) => build?.equipement?.actif || null;

/** L'équipement affiché est-il celui du jeu (donc verrouillé) ? */
export const equipementVerrouille = (build) => equipementActif(build) === 'jeu';

/** Personnage qui vient d'être importé du jeu : son équipement devient celui du jeu. (Sans aucun objet, rien à protéger.) */
export function marquerEquipementDuJeu(build) {
  if (Object.keys(build.items || {}).length) build.equipement = { actif: 'jeu' };
  return build;
}

/** Remet le champ d'aplomb (build relu du disque). Un personnage importé avant que l'outil sache les séparer est marqué ici. */
export function normaliserEquipement(build) {
  const e = build.equipement;
  if (!e || !['jeu', 'theorique'].includes(e.actif)) {
    delete build.equipement;
    if (build.pob?.personnage && !build.sandbox) marquerEquipementDuJeu(build);
    return build;
  }
  const autre = e.actif === 'jeu' ? 'theorique' : 'jeu';
  const range = e[autre]?.items && typeof e[autre].items === 'object' ? e[autre] : null;
  // théorique actif sans équipement du jeu à retrouver : un build ordinaire
  if (!range && autre === 'jeu') delete build.equipement;
  else build.equipement = { actif: e.actif, ...(range ? { [autre]: range } : {}) };
  return build;
}

/**
 * Passe d'un équipement à l'autre. La première fois, le théorique est une copie de celui du jeu.
 * recopier : repart de l'équipement du jeu (ce que contenait le théorique est perdu).
 */
export function choisirEquipement(build, lequel, { recopier = false } = {}) {
  const actif = equipementActif(build);
  if (!actif) throw new Error("Ce build n'a qu'un équipement : il se modifie directement. L'équipement du jeu n'existe que pour un personnage importé.");
  if (!['jeu', 'theorique'].includes(lequel)) throw new Error('Équipement attendu : « jeu » ou « theorique ».');
  const poser = ({ items, armesPartagees }) => {
    build.items = structuredClone(items);
    if (armesPartagees?.length) build.armesPartagees = [...armesPartagees];
    else delete build.armesPartagees;
  };
  if (lequel === 'theorique') {
    const jeu = actif === 'jeu' ? ranger(build) : build.equipement.jeu;
    if (recopier) poser(jeu);
    else if (actif === 'jeu') poser(build.equipement.theorique || jeu);
    build.equipement = { actif: 'theorique', jeu };
  } else if (actif === 'theorique') {
    const theorique = ranger(build);
    poser(build.equipement.jeu);
    build.equipement = { actif: 'jeu', theorique };
  }
  return build;
}

/** Le même build avec l'équipement demandé (copie légère, pour comparer), ou null s'il n'existe pas encore. */
export function avecEquipement(build, lequel) {
  if (equipementActif(build) === lequel) return build;
  const autre = build?.equipement?.[lequel];
  if (!autre) return null;
  const { armesPartagees, ...reste } = build;
  return { ...reste, ...autre };
}

/**
 * Personnage réimporté : son équipement du jeu est remplacé et redevient l'actif ; le théorique, s'il existe, est gardé.
 * @returns champs à poser sur le build : { items, armesPartagees?, equipement? }
 */
export function reimporterEquipement(actuel, importe) {
  const jeu = ranger(importe);
  if (!importe.equipement) return jeu;
  const theorique = equipementActif(actuel) === 'theorique' ? ranger(actuel) : actuel.equipement?.theorique;
  return { ...jeu, equipement: { actif: 'jeu', ...(theorique ? { theorique } : {}) } };
}
