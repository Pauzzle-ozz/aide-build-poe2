// L'essai d'un build, que l'interface et l'IA appellent son « labo » : une copie rangée avec lui, où l'on change tout ce qu'on veut sans qu'il bouge. On passe de l'un à l'autre, on les
// compare ; un essai réussi devient une nouvelle version du build (versions.mjs), ou remplace celle dont il vient.
//
// Modèle : l'essai du build « abc » est le build « essai-abc » (BuildStore le range à part, hors de la liste des builds). C'est un build
// comme un autre pour le reste de l'outil ; il se modifie sans brouillon, et son équipement n'est jamais verrouillé.
// Sans module Node : navigateur, serveur et outils MCP.
import { diffContenu } from './build-model.mjs';
import { equipementVerrouille, reimporterEquipement } from './equipement.mjs';
import { diffEtapes, estEvolutif, etapesDe, extraire, passage, trouverEtape, vueEtape } from './etapes.mjs';
import { idEssai } from './essai-id.mjs';

export { estEssai, idEssai, idVrai } from './essai-id.mjs';

/** Une copie du build, prête à devenir son essai : l'équipement du jeu s'y modifie. */
export function copierPourEssai(vrai) {
  const { pending, pendingChanges, migration, pob, equipement, versionDe, ...b } = structuredClone(vrai);
  for (const e of b.etapes || []) if (e.contenu) delete e.contenu.equipement;
  return { ...b, id: idEssai(vrai.id) };
}

/** Pour savoir si un build a changé : tout ce qui se joue, quelle que soit l'étape ouverte. */
export function empreinteBuild(build) {
  const b = copierPourEssai(build);
  const etats = estEvolutif(b) ? etapesDe(b).map((e) => [e.id, e.nom, e.niveau, e.note, extraire(e.contenu)]) : [[b.level, extraire(b)]];
  const texte = JSON.stringify([b.class, b.ascendancy || null, b.notes || '', etats]);
  let h = 5381;
  for (let i = 0; i < texte.length; i++) h = ((h * 33) ^ texte.charCodeAt(i)) >>> 0;
  return `${texte.length}-${h.toString(36)}`;
}

const REGLAGES = {
  attributs: 'choix des attributs',
  "Ensembles d'armes": "passifs rangés autrement entre les Ensembles d'armes",
  variantes: 'variantes de Talents',
  gemmes: 'réglages des gemmes (niveau, Qualité, place des soutiens)',
  'équipement': "réglages de l'équipement (Qualité, tatouages, armes verrouillées)",
};

/** Le build d'en face, à l'étape ouverte dans `essai` ; null s'il ne l'a pas. */
export const etatEnFace = (vrai, essai) => {
  if (!estEvolutif(essai) || !estEvolutif(vrai) || vrai.etape === essai.etape) return vrai;
  return vrai.etapes.some((e) => e.id === essai.etape) ? vueEtape(vrai, essai.etape) : null;
};

/**
 * Ce que `essai` change par rapport à `vrai` : un essai et son build, ou deux versions. D'un build évolutif, à l'étape ouverte dans `essai`.
 * @returns { avant: le build tel qu'on le compare (null : il n'a pas cette étape), apres, passage (etapes.mjs),
 *   autres: [ce que le passage ne dit pas], etapes: [ce qui change aux autres étapes], rien }
 */
export function comparerVersions(graph, vrai, essai) {
  const base = copierPourEssai(vrai);
  const evolutif = estEvolutif(essai) && estEvolutif(base);
  const apres = evolutif ? vueEtape(essai, essai.etape) : essai;
  const avant = etatEnFace(base, essai);
  const p = passage(graph, essai, avant && { contenu: extraire(avant) }, { contenu: extraire(apres) });
  // d'où vient l'équipement (importé du jeu ou non) n'est pas une différence : ni d'un côté, ni de l'autre
  const nu = copierPourEssai(essai);
  const sansOrigine = ({ equipement, ...x }) => x;
  const dits = new Set([
    ...(p.objets.length ? ['équipement'] : []),
    ...(p.gemmes.plus.length || p.gemmes.moins.length || p.gemmes.montent.length || p.gemmes.soutiens.plus.length || p.gemmes.soutiens.moins.length ? ['gemmes'] : []),
  ]);
  const nomPerso = (b) => (b.ascendancy && graph.ascById[b.ascendancy]?.name) || graph.classById[b.class]?.name || b.class;
  const autres = [
    nomPerso(base) !== nomPerso(essai) && `${nomPerso(essai)} au lieu de ${nomPerso(base)}`,
    avant && avant.level !== apres.level && `niveau ${avant.level} à ${apres.level}`,
    ...(avant ? diffContenu(sansOrigine(avant), sansOrigine(apres)).filter((x) => REGLAGES[x] && !dits.has(x)).map((x) => REGLAGES[x]) : []),
    (base.notes || '') !== (essai.notes || '') && 'notes',
  ].filter(Boolean);
  const ici = evolutif && `${trouverEtape(essai).nom} : `;
  const etapes = evolutif ? diffEtapes(base, nu).filter((t) => !t.startsWith(ici)) : [];
  return { avant, apres, passage: p, autres, etapes, rien: p.rien && !autres.length && !etapes.length };
}

/** Ce qui change, en peu de mots : « niveau 53 à 56 », « 3 passifs pris », « 2 objets changés »… c : résultat de comparerVersions. */
export function resumerChangements({ passage: p, autres, etapes }) {
  const n = (x, un, plusieurs) => x > 0 && `${x} ${x > 1 ? plusieurs : un}`;
  const { plus, moins, montent, soutiens } = p.gemmes;
  return [
    ...autres.filter((x) => x !== 'notes' && !Object.values(REGLAGES).includes(x)),
    n(p.prendre.length + p.ascendance.length + p.quete.length, 'passif pris', 'passifs pris'),
    n(p.rendre.length, 'passif rendu', 'passifs rendus'),
    n(plus.length + soutiens.plus.length, 'gemme ajoutée', 'gemmes ajoutées'),
    n(moins.length + soutiens.moins.length, 'gemme retirée', 'gemmes retirées'),
    n(montent.length, 'gemme à un autre niveau', 'gemmes à un autre niveau'),
    n(p.objets.length, 'objet changé', 'objets changés'),
    ...autres.filter((x) => Object.values(REGLAGES).includes(x)),
    n(new Set(etapes.map((t) => t.split(' : ')[0])).size, 'autre étape changée', 'autres étapes changées'),
  ].filter(Boolean);
}

const poser = (contenu, champs) => {
  for (const k of ['items', 'armesPartagees', 'tatouages', 'equipement']) {
    if (champs[k] === undefined) delete contenu[k];
    else contenu[k] = structuredClone(champs[k]);
  }
};
const photo = (items) => JSON.stringify(Object.entries(items || {}).sort(([a], [b]) => (a < b ? -1 : 1)));
/** L'équipement du jeu reste celui du jeu ; ce que l'import ne donne pas (l'Écuyer) vient de l'essai. */
const remettreEquipement = (contenu, jeu) => poser(contenu, { ...reimporterEquipement(contenu, jeu), equipement: jeu.equipement });

/**
 * Le build, avec ce que contient son essai. Il garde son nom, son lien avec le jeu et l'équipement importé du jeu.
 * @returns { build, equipementGarde: vrai si l'équipement du jeu est resté à la place de celui de l'essai }
 */
export function appliquerEssai(vrai, essai) {
  const { pending, pendingChanges, updatedAt, essaiDepuis, ...contenu } = structuredClone(essai);
  const b = { ...contenu, id: vrai.id, name: vrai.name, createdAt: vrai.createdAt };
  for (const k of ['pob', 'migration', 'versionJeu', 'versionDe']) if (vrai[k] !== undefined) b[k] = structuredClone(vrai[k]);
  let equipementGarde = false;
  const garder = (sien, jeu) => {
    const voulu = photo(sien.items);
    remettreEquipement(sien, jeu);
    if (photo(sien.items) !== voulu) equipementGarde = true;
  };
  if (!estEvolutif(vrai)) {
    if (equipementVerrouille(vrai)) garder(b, vrai);
  } else {
    const dansLEssai = new Map(etapesDe(essai).map((e) => [e.id, e]));
    for (const e of etapesDe(vrai)) {
      if (!equipementVerrouille(e.contenu) || !dansLEssai.has(e.id)) continue;
      if (e.id === b.etape) garder(b, e.contenu);
      else {
        const x = b.etapes.find((y) => y.id === e.id);
        x.contenu ||= extraire(structuredClone(dansLEssai.get(e.id).contenu));
        garder(x.contenu, e.contenu);
      }
    }
  }
  return { build: b, equipementGarde };
}
