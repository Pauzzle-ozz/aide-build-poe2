// Échanges avec Path of Building PoE2 et avec le Planificateur de Build du jeu, sans dépendance à Node : partagé par
// le serveur local (src/server/echanges.mjs, qui lit et écrit les dossiers) et par la version en ligne.
//
// Path of Building → outil : un build enregistré par PoB est un fichier XML ; resumePob() en lit l'en-tête (liste des
// personnages), garderBuild() remet un personnage réimporté dans le build qu'on avait déjà.
//
// Outil → jeu : planJeu() écrit un fichier « .build » (JSON, format officiel « version 1, expérimental » :
// https://www.pathofexile.com/developer/docs/game#buildplanner). Le jeu lit ceux du dossier
// Documents/My Games/Path of Exile 2/BuildPlanner et les montre comme un guide. Tout y est désigné par les
// identifiants du jeu : passifs = PassiveSkills.Id (stringId), gemmes = BaseItemTypes.Id (itemId), ascendance =
// Ascendancy.Id (internalId), emplacements = Inventories.Id.
import { itemLines } from './build-model.mjs';
import { reimporterEquipement } from './equipement.mjs';
import { estEvolutif, etapesDe, ouvrirEtape, vueEtape } from './etapes.mjs';
import { chassesJoyaux, estSlotJoyau, noeudDuSlot, slotJoyau } from './joyaux.mjs';

/** Nom que PoB donne à un build qui n'en a pas (le second : PoB ouvert depuis le site par un lien « pob2: »). */
const SANS_NOM = /^(unnamed build|imported build|download information not found)$/i;

const attribut = (balise, nom) => new RegExp(`\\s${nom}="([^"]*)"`).exec(balise)?.[1] ?? '';

/** Nom du personnage d'après le nom du fichier (« Dossier/Mon perso.xml » → « Mon perso »), ou null s'il n'en dit rien. */
export function nomDeFichier(fichier) {
  const nom = String(fichier || '').split(/[\\/]/).pop().replace(/\.xml$/i, '').trim();
  return nom && !SANS_NOM.test(nom) ? nom : null;
}

/**
 * Ce qu'un fichier de PoB dit de lui-même, sans l'importer : { complet, niveau, classe, ascendance } (identifiants de
 * l'arbre), ou null si ce n'est pas un build de PoB PoE2. complet = le fichier est écrit jusqu'au bout.
 */
export function resumePob(xml, graph) {
  const s = String(xml || '');
  if (!/<PathOfBuilding2[\s>]/.test(s.slice(0, 2000))) return null;
  const build = /<Build\s[^>]*>/.exec(s)?.[0] || '';
  // empreinte (SHA-1) du nom du personnage importé dans ce build de PoB
  const personnage = attribut(/<Import\s[^>]*>/.exec(s)?.[0] || '', 'lastCharacterHash');
  const nomClasse = attribut(build, 'className');
  const nomAsc = attribut(build, 'ascendClassName');
  const cls = graph?.classes.find((c) => c.id === nomClasse || c.nameEn === nomClasse) || null;
  const asc = cls?.ascendancies.find((a) => a.id === nomAsc || a.nameEn === nomAsc) || null;
  return {
    complet: /<\/PathOfBuilding2>\s*$/.test(s),
    niveau: Number(attribut(build, 'level')) || 1,
    classe: cls?.id || null,
    ascendance: asc?.id || null,
    ...(/^[0-9a-f]{40}$/i.test(personnage) ? { personnage: personnage.toLowerCase() } : {}),
  };
}

/** Deux personnages différents : le même nom de fichier (celui que Path of Building propose à tous) ne les relie pas. */
const autrePerso = (a, b) => !!a.personnage && !!b.personnage && a.personnage !== b.personnage;

/** Nom d'un personnage importé : celui du fichier, sinon « Titan niveau 42 ». */
export function nomImporte(fichier, build, graph) {
  const nom = nomDeFichier(fichier);
  if (nom) return nom;
  const qui = (build.ascendancy && graph.ascById[build.ascendancy]?.name) || graph.classById[build.class]?.name || 'Personnage';
  return `${qui} niveau ${build.level}`;
}

/**
 * Build déjà importé de ce personnage, ou null. depuis : { fichier } (build enregistré par PoB) et / ou { personnage }
 * (empreinte du nom). Deux builds de PoB du même personnage restent deux builds ici : l'empreinte seule ne relie un
 * fichier qu'à un build qui ne vient d'aucun autre.
 */
export function buildLie(builds, depuis) {
  const parFichier = depuis.fichier && builds.find((b) => b.pob?.fichier === depuis.fichier && !autrePerso(b.pob, depuis));
  if (parFichier || !depuis.personnage) return parFichier || null;
  const memes = builds.filter((b) => b.pob?.personnage === depuis.personnage);
  return memes.find((b) => !b.pob.fichier) || (!depuis.fichier && memes[0]) || null;
}

/** Le personnage reçu directement est préféré au même, enregistré ensuite dans Path of Building : il n'a pas ses arrondis. */
const MEME_IMPORT = 30 * 60 * 1000;

/**
 * Le personnage d'un build (pob : son lien) tel que Path of Building l'a en dernier, ou null.
 * @param liste personnages de Path of Building : { fichier?, personnage?, modifieLe, complet }
 * @param large accepter aussi ce personnage enregistré là-bas dans un autre build : le joueur vient de le faire pour celui-ci
 */
export function sourceDe(liste, pob, { large = false } = {}) {
  if (!pob) return null;
  const memePerso = (b) => !!pob.personnage && b.personnage === pob.personnage && (large || !b.fichier || !pob.fichier);
  const siens = liste.filter((b) => b.complet && ((!!pob.fichier && b.fichier === pob.fichier && !autrePerso(pob, b)) || memePerso(b))).sort((a, b) => b.modifieLe.localeCompare(a.modifieLe));
  const direct = siens.find((b) => !b.fichier);
  return (direct && Date.parse(siens[0].modifieLe) - Date.parse(direct.modifieLe) <= MEME_IMPORT ? direct : siens[0]) || null;
}

/** Path of Building a-t-il reçu ce personnage depuis la dernière mise à jour du build ? */
export const plusRecent = (source, pob) => !!source && !(pob?.modifieLe >= source.modifieLe);

/** Les groupes de gemmes importés, avec l'identifiant et le libellé de ceux qu'on avait déjà. */
function garderGemmes(actuelles, importees) {
  const libres = [...(actuelles || [])];
  const prendre = (test) => {
    const i = libres.findIndex(test);
    return i < 0 ? null : libres.splice(i, 1)[0];
  };
  const gemmes = (s) => JSON.stringify(s.gems.map((g) => g.gemId));
  // d'abord les groupes identiques, puis ceux qui ont la même aptitude
  const deja = importees.map((s) => prendre((x) => gemmes(x) === gemmes(s)));
  return importees.map((s, i) => {
    const avant = deja[i] || prendre((x) => x.gems[0]?.gemId === s.gems[0]?.gemId);
    if (!avant) return s;
    // l'Ensemble d'armes réservé à une aptitude : celui de l'import, sinon celui choisi dans l'outil
    const ensembles = s.ensembles || avant.ensembles;
    return { ...s, id: avant.id, label: s.label || avant.label || '', ...(ensembles ? { ensembles } : {}) };
  });
}

/** Les étapes importées reprennent l'identifiant et le conseil de celles du même nom ; la même reste ouverte. */
function garderEtapes(actuel, importe) {
  const b = structuredClone(importe);
  const siennes = etapesDe(actuel);
  const pris = new Set();
  for (const e of b.etapes) {
    const avant = siennes.find((x) => x.nom === e.nom && !pris.has(x.id));
    if (!avant) continue;
    pris.add(avant.id);
    if (b.etape === e.id) {
      b.etape = avant.id;
      b.skills = garderGemmes(avant.contenu.skills, b.skills);
    }
    e.id = avant.id;
    if (!e.note && avant.note) e.note = avant.note;
    if (e.contenu) e.contenu.skills = garderGemmes(avant.contenu.skills, e.contenu.skills || []);
  }
  if (pris.has(actuel.etape)) ouvrirEtape(b, actuel.etape);
  return b;
}

/**
 * Personnage réimporté dans un build existant : l'arbre, les gemmes, l'équipement et le niveau viennent du nouvel
 * import ; l'identité (id, nom, date) et les notes restent. Les groupes de gemmes gardent leur identifiant et leur
 * libellé quand on les reconnaît : réimporter un personnage qui n'a pas changé ne modifie rien.
 * D'un build évolutif à l'autre, toutes les étapes sont reprises ; un personnage seul met à jour l'étape ouverte.
 */
export function garderBuild(actuel, recu) {
  const evolutif = estEvolutif(actuel) && estEvolutif(recu);
  const importe = evolutif ? garderEtapes(actuel, recu) : recu;
  const { pending, pendingChanges, armesPartagees, tatouages, equipement, ...garde } = actuel;
  return {
    ...garde,
    class: importe.class,
    ascendancy: importe.ascendancy,
    level: importe.level,
    tree: importe.tree,
    skills: garderGemmes(actuel.skills, importe.skills),
    ...(evolutif ? { etapes: importe.etapes, etape: importe.etape } : {}),
    ...reimporterEquipement(actuel, importe),
    notes: actuel.notes || importe.notes,
  };
}

// ------------------------------------------------------------ Planificateur de Build du jeu

/** Emplacement de l'outil → [Inventories.Id, colonne] (Flacons et Charmes partagent le même inventaire). */
export const EMPLACEMENTS_JEU = {
  'Weapon 1': ['Weapon1', 0], 'Weapon 2': ['Offhand1', 0],
  Helmet: ['Helm1', 0], 'Body Armour': ['BodyArmour1', 0], Gloves: ['Gloves1', 0], Boots: ['Boots1', 0],
  Belt: ['Belt1', 0], Amulet: ['Amulet1', 0], 'Ring 1': ['Ring1', 0], 'Ring 2': ['Ring2', 0], 'Ring 3': ['Ring3', 0],
  'Flask 1': ['Flask1', 0], 'Flask 2': ['Flask1', 1],
  'Charm 1': ['Flask1', 2], 'Charm 2': ['Flask1', 3], 'Charm 3': ['Flask1', 4],
  'Charm 4': ['Flask1', 5], 'Charm 5': ['Flask1', 6], 'Charm 6': ['Flask1', 7],
  'Weapon 1 Swap': ['Weapon2', 0], 'Weapon 2 Swap': ['Offhand2', 0],
  'Weapon 1 Set 3': ['Weapon3', 0], 'Weapon 2 Set 3': ['Offhand3', 0],
};

/** Signature des fichiers écrits par l'outil (« author ») : eux seuls peuvent être remplacés. */
export const AUTEUR_JEU = 'Aide Build PoE2';

const COULEUR = { NORMAL: '200, 200, 200', MAGIC: '136, 136, 255', RARE: '255, 255, 119', UNIQUE: '175, 96, 37' };
const ATTRIBUT_FR = { Strength: 'Force', Dexterity: 'Dextérité', Intelligence: 'Intelligence' };
// les accolades délimitent les balises du jeu : elles n'ont pas leur place dans un texte
const texte = (s) => String(s ?? '').replace(/[{}]/g, '');
const estMeta = (g) => g.kind === 'meta' || (g.tagIds || []).includes('meta');
const estSoutien = (g) => g.kind === 'support' || g.kind === 'lineage';

/** Nom de fichier accepté par Windows, avec l'extension du jeu. */
export function fichierJeu(nom) {
  let s = String(nom || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)) s = `_${s}`;
  return `${s || 'Build'}.build`;
}

function texteObjet(it) {
  const nom = texte(it.name || it.base);
  const base = it.base && it.base !== it.name ? `\n${texte(it.base)}` : '';
  return [`<rgb(${COULEUR[it.rarity] || COULEUR.NORMAL})>{<b>{${nom}}${base}}`, ...itemLines(it, 'fr').map(texte)].join('\n');
}

/**
 * Le build au format du Planificateur de Build du jeu : { fichier, contenu, avertissements }.
 * avertissements : ce que le format du jeu ne sait pas montrer (méta-gemmes, 3e Ensemble d'armes…).
 * Un build évolutif part avec toutes ses étapes, chaque chose avec les niveaux où elle sert (« level_interval ») ; avec `etape`
 * (identifiant), cette étape seule.
 */
export function planJeu(build, data, { etape = null } = {}) {
  const { graph } = data;
  const etapes = etapesDe(build);
  const seule = etapes.find((e) => e.id === etape);
  const nom = seule ? `${build.name}, ${seule.nom}` : build.name;
  const vues = !etapes.length ? [build] : seule ? [vueEtape(build, seule.id)] : etapes.map((e) => vueEtape(build, e.id));
  const parties = vues.map((v) => partiesJeu(v, data));
  const cls = graph.classById[build.class];
  const asc = build.ascendancy ? graph.ascById[build.ascendancy] : null;
  const debut = parties.length > 1 ? `${asc?.name || cls?.name}, du niveau 1 au niveau ${vues.at(-1).level}.` : `${asc?.name || cls?.name}, niveau ${vues[0].level}.`;
  const metas = parties.flatMap((p, i) => (p.notes.length ? [parties.length > 1 ? `Méta-gemmes, ${etapes[i].nom} :` : 'Méta-gemmes :', ...p.notes] : []));
  const bornes = vues.map((v, i) => [i ? vues[i - 1].level + 1 : 0, i === vues.length - 1 ? 100 : v.level]);
  const reunir = (cle) => (parties.length > 1 ? parNiveaux(parties.map((p) => p[cle]), bornes) : parties[0][cle]);
  const plan = {
    name: texte(nom) || 'Build',
    author: AUTEUR_JEU,
    description: texte([debut, ...metas].join('\n')),
    ...(asc?.internalId ? { ascendancy: asc.internalId } : {}),
    passives: reunir('passives'),
    skills: reunir('skills'),
    inventory_slots: reunir('inventory_slots'),
  };
  return { fichier: fichierJeu(nom), contenu: `${JSON.stringify(plan, null, 2)}\n`, avertissements: [...new Set(parties.flatMap((p) => p.avertissements))] };
}

/** Les mêmes choses à plusieurs étapes de suite ne sont écrites qu'une fois, avec les niveaux où elles servent ([de, à], bornes comprises). */
function parNiveaux(listes, bornes) {
  const lignes = new Map(); // contenu -> [{ entree, de, a (numéros d'étapes) }]
  listes.forEach((liste, i) => {
    if (bornes[i][0] > bornes[i][1]) return; // deux étapes du même niveau : la dernière compte
    const vus = new Map();
    for (const entree of liste) {
      const brut = JSON.stringify(entree);
      vus.set(brut, (vus.get(brut) || 0) + 1);
      const cle = `${vus.get(brut)} ${brut}`;
      const suite = lignes.get(cle)?.at(-1);
      if (suite && suite.a + 1 === i) suite.a = i;
      else lignes.set(cle, [...(lignes.get(cle) || []), { entree, de: i, a: i }]);
    }
  });
  return [...lignes.values()].flat().map(({ entree, de, a }) => (de === 0 && a === listes.length - 1 ? entree : { id: entree.id, level_interval: [bornes[de][0], bornes[a][1]], ...entree }));
}

function partiesJeu(build, data) {
  const { graph, gemsById } = data;
  const avertissements = [];
  const notes = [];

  const modes = graph.modes(build);
  const joyaux = new Map(data.objets ? chassesJoyaux(build, data).filter((c) => c.actif).map((c) => [c.slot, c.item]) : []);
  let ensemble3 = 0;
  const passives = [];
  for (const id of build.tree.nodes) {
    const n = graph.node(id);
    if (!n?.stringId) continue;
    const mode = modes.get(id) || 0;
    const dire = [];
    const attr = ATTRIBUT_FR[build.tree.attributes?.[id]];
    if (attr) dire.push(`Choisir : ${attr}`);
    const variante = graph.variantOf(n, build);
    if (variante) dire.push(`Choisir : ${variante.name}`);
    if (mode === 3) {
      ensemble3++;
      dire.push("Ensemble d'armes n°3");
    }
    const p = { id: n.stringId };
    if (mode === 1 || mode === 2) p.weapon_set = mode;
    // le Planificateur n'a pas d'emplacement pour les joyaux : on décrit celui d'une Châsse sur la Châsse
    const joyau = joyaux.get(slotJoyau(id));
    if (dire.length || joyau) p.additional_text = [...dire.map(texte), ...(joyau ? [texteObjet(joyau)] : [])].join('\n');
    passives.push(p);
  }
  if (ensemble3) avertissements.push(`Les ${ensemble3} passifs de l'Ensemble d'armes n°3 sont marqués par une note : le Planificateur ne connaît que les n°1 et n°2.`);

  const skills = [];
  const metas = [];
  for (const s of build.skills) {
    if (s.enabled === false) continue;
    const gems = s.gems.filter((g) => g.enabled !== false).map((g) => ({ g, d: gemsById.get(g.gemId) })).filter((x) => x.d);
    const meta = gems.find((x) => estMeta(x.d));
    const soutiens = gems.filter((x) => estSoutien(x.d)).map((x) => x.d.itemId || x.d.id);
    const actives = gems.filter((x) => !estSoutien(x.d) && !estMeta(x.d));
    if (meta) {
      metas.push(meta.d.name);
      const noms = gems.filter((x) => estSoutien(x.d)).map((x) => x.d.name);
      notes.push(`${meta.d.name} (niveau ${meta.g.level ?? 20})${actives.length ? `, avec ${actives.map((x) => x.d.name).join(' et ')}` : ''}${noms.length ? `. Soutiens : ${noms.join(', ')}` : ''}.`);
    }
    actives.forEach(({ g, d }, i) => {
      const dire = [`Niveau ${g.level ?? 20}${g.quality ? `, Qualité ${g.quality} %` : ''}`];
      if (meta) dire.push(`Dans la Méta-gemme ${meta.d.name}`);
      else if (s.label) dire.push(s.label);
      const a = { id: d.itemId || d.id, additional_text: texte(dire.join('\n')) };
      // les Soutiens d'une Méta-gemme sont dits dans la description : ils ne sont pas forcément sur l'aptitude
      if (!meta && i === 0 && soutiens.length) a.support_skills = soutiens;
      skills.push(a);
    });
  }
  if (metas.length) {
    const noms = [...new Set(metas)];
    avertissements.push(`Le jeu n'affiche pas encore les Méta-gemmes : ${noms.join(', ')}. ${noms.length > 1 ? 'Elles sont décrites' : 'Elle est décrite'} dans la description du build.`);
  }

  const inventory_slots = [];
  const sansPlace = [];
  for (const [slot, it] of Object.entries(build.items || {})) {
    // joyau de l'arbre : décrit sur sa Châsse ; s'il ne compte pas, on n'en parle pas
    if (estSlotJoyau(slot) && (!joyaux.has(slot) || build.tree.nodes.includes(noeudDuSlot(slot)))) continue;
    const place = EMPLACEMENTS_JEU[slot];
    if (!place) sansPlace.push(it.name || slot);
    else inventory_slots.push({ inventory_id: place[0], slot_x: place[1], slot_y: 0, additional_text: texteObjet(it) });
  }
  if (sansPlace.length) avertissements.push(`Sans emplacement dans le Planificateur : ${sansPlace.join(', ')}.`);

  return { passives, skills, inventory_slots, notes, avertissements };
}
