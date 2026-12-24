// Personnage reçu de Path of Exile (réponse de GET /character/poe2/<nom>) → build de l'outil. Sans dépendance à Node.
//
// Deux provenances, la même réponse :
//  - la connexion directe au compte (src/server/compte-poe.mjs), quand l'outil aura son propre identifiant d'application ;
//  - Path of Building, qui garde telle quelle la dernière réponse reçue (poe_api_response.json, src/server/echanges.mjs).
//
// Format : https://www.pathofexile.com/developer/docs/reference (objets Character et Item), lu le 22/12/2026. Méthode
// de conversion reprise de Path of Building PoE2 (Classes/ImportTab.lua, licence MIT, © 2016 David Gowor). Le champ
// `mods` d'un objet (identifiants du jeu et valeurs tirées) n'est pas documenté : on s'en sert quand il est là et qu'on
// connaît tous ses modificateurs, sinon l'objet se lit d'après son texte, comme un objet copié en jeu.
import { createBuild, newId, nomEmplacement, normalizeBuild, SLOT_IDS, slotEnsemble } from './build-model.mjs';
import { marquerEquipementDuJeu } from './equipement.mjs';
import { creerObjet, lignesMod } from './items-model.mjs';
import { baseSelonProprietes, lireTexteObjet } from './items-copie.mjs';
import { genreChasse, slotJoyau } from './joyaux.mjs';
import { gemmeAMonstre, trouverMonstre } from './monstres.mjs';
import { CHASSES_CORPS, effetTatouage } from './tatouages.mjs';
import { verifierImport } from './pob.mjs';
import { norm } from './text.mjs';

/** Emplacements de Path of Exile (inventoryId) → ceux de l'outil. Flacons, Charmes, joyaux et runes : voir emplacement(). */
const EMPLACEMENTS = {
  Weapon: 'Weapon 1', Offhand: 'Weapon 2', Weapon2: 'Weapon 1 Swap', Offhand2: 'Weapon 2 Swap', Weapon3: 'Weapon 1 Set 3', Offhand3: 'Weapon 2 Set 3',
  Helm: 'Helmet', BodyArmour: 'Body Armour', Gloves: 'Gloves', Boots: 'Boots', Belt: 'Belt',
  Amulet: 'Amulet', Ring: 'Ring 1', Ring2: 'Ring 2', Ring3: 'Ring 3',
  IncursionArmLeft: 'Arm 2', IncursionArmRight: 'Arm 1', IncursionLegLeft: 'Leg 2', IncursionLegRight: 'Leg 1',
  AssassinCoin1: "Prospero's Coin 1", AssassinCoin2: "Prospero's Coin 2",
  // l'Écuyer du Chevalier (noms de la table Inventories du jeu)
  MercenaryCompanionWeapon1: 'Squire Weapon 1', MercenaryCompanionOffhand1: 'Squire Weapon 2', MercenaryCompanionHelm1: 'Squire Helmet',
  MercenaryCompanionBodyArmour1: 'Squire Body Armour', MercenaryCompanionGloves1: 'Squire Gloves', MercenaryCompanionBoots1: 'Squire Boots',
};
const CADRES = { 0: 'Normal', 1: 'Magic', 2: 'Rare', 3: 'Unique', 9: 'Unique', 10: 'Unique', 11: 'Normal', 12: 'Magic', 13: 'Rare', 14: 'Unique' };

/** Texte de l'API sans son marquage : « [Resistances|Fire Resistance] » → « Fire Resistance », tirets ordinaires. */
export const texteApi = (t) =>
  String(t ?? '')
    .replace(/<[^>]+>\{([^}]*)\}/g, '$1')
    .replace(/<<[^>]*>>|<[^>]*>/g, '')
    .replace(/\[([^|\]]+)\]/g, '$1')
    .replace(/\[[^|\]]+\|([^\]]+)\]/g, '$1')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .trim();

/** Le personnage d'une réponse (texte JSON ou objet), ou null : liste de personnages, erreur, fichier incomplet… */
export function personnageDe(reponse) {
  let r = reponse;
  if (typeof r === 'string') {
    try {
      r = JSON.parse(r.replace(/^\uFEFF/, ''));
    } catch {
      return null;
    }
  }
  const c = r?.character ?? r;
  return c && typeof c === 'object' && typeof c.name === 'string' && typeof c.class === 'string' ? c : null;
}

/** Classe et ascendance : « Witch2 » (identifiant du jeu), « Blood Mage » ou « Witch ». */
function classeDe(graph, nom) {
  const n = norm(nom);
  for (const cls of graph.classes) {
    const asc = cls.ascendancies.find((a) => [a.internalId, a.id, a.nameEn].some((x) => norm(x) === n));
    if (asc) return { cls, asc };
  }
  return { cls: graph.classes.find((c) => [c.id, c.nameEn].some((x) => norm(x) === n)) || null, asc: null };
}

/** Ce qu'on montre d'un personnage avant de l'importer : { nom, niveau, classe, ascendance, ligue }. */
export function resumePersonnage(c, graph) {
  const { cls, asc } = classeDe(graph, c.class);
  return { nom: c.name, niveau: Number(c.level) || 1, classe: cls?.id || null, ascendance: asc?.id || null, ligue: c.league || null };
}

// ------------------------------------------------------------ objets

/** Première valeur d'une propriété : { name: 'Level', values: [['18', 0]] } → « 18 ». */
const valeur = (p) => texteApi(p?.values?.[0]?.[0]);

function emplacement(it, graph) {
  if (it.inventoryId === 'PassiveJewels') {
    const id = graph.tree.jewelSlots?.[it.x];
    return id && genreChasse(graph.node(id)) ? slotJoyau(id) : null;
  }
  if (it.inventoryId === 'Flask') return it.x > 1 ? `Charm ${it.x - 1}` : `Flask ${(it.x || 0) + 1}`;
  return EMPLACEMENTS[it.inventoryId] || null;
}

/** Modificateurs du champ `mods` (non documenté) : [{ groupe, id, stats }]. */
const modsExacts = (it) => Object.entries(it.mods || {}).flatMap(([groupe, liste]) => (Array.isArray(liste) ? liste : []).map((m) => ({ groupe, id: m.id, stats: m.stats || {} })));

/** Ligne { id, valeurs } de notre modèle, ou null si ces stats ne sont pas celles du modificateur que nous connaissons. */
function ligneExacte(m, stats, aptitude = false) {
  if (aptitude) return { id: m.id }; // « Octroie l'Aptitude » : rien à tirer
  const cles = Object.keys(m.stats);
  if (!stats || cles.some((k) => !stats.some(([id]) => id === k))) return null;
  // une stat absente de la réponse vaut 0 ; elle doit alors pouvoir l'être
  if (stats.some(([id, a, b]) => !(id in m.stats) && Math.min(a, b) * Math.max(a, b) > 0)) return null;
  // valeur fixe chez nous, autre dans la réponse (« Attribue … » : le passif choisi) : seul le texte la dit
  if (stats.some(([id, a, b]) => a === b && id in m.stats && Number(m.stats[id]) !== a)) return null;
  return {
    id: m.id,
    ...(stats.some(([, a, b]) => a !== b) ? { valeurs: stats.map(([id]) => Number(m.stats[id]) || 0) } : {}),
    ...(m.groupe === 'fractured' ? { fracture: true } : {}),
    ...(m.groupe === 'desecrated' ? { profane: true } : {}),
  };
}

/** Ligne sans ses nombres ni ses plages, pour comparer deux textes. */
const gabarit = (l) => l.replace(/\(-?[\d.]+--?[\d.]+\)|[\d.]+/g, '#');

/** Bases possibles d'un objet : plusieurs portent parfois le même nom (Two-Stone Ring), leur implicite les départage. */
function basesDe(o, it, nom, implicites) {
  const n = norm(nom);
  const memes = o.basesListe.filter((b) => norm(b.nom.en) === n);
  if (memes.length < 2) return memes;
  const ids = modsExacts(it).filter((m) => m.groupe === 'implicit').map((m) => m.id);
  const lignes = implicites.map(gabarit);
  const octrois = (b) => (b.octroie?.en || []).map(gabarit).filter((l) => lignes.includes(l)).length;
  const texte = (b) => (b.implicites || []).flatMap((id) => o.mods.get(id)?.texte?.en || []).map(gabarit);
  const note = (b) => (ids.length ? (b.implicites || []).filter((id) => ids.includes(id)).length : texte(b).filter((l) => lignes.includes(l)).length) * 10 + octrois(b) * 10 - (b.cachee ? 5 : 0);
  const mieux = Math.max(...memes.map(note));
  return memes.filter((b) => note(b) === mieux);
}

const lignesDe = (liste) => (liste || []).flatMap((m) => {
  const drapeaux = typeof m === 'object' ? m.flags || {} : {};
  const marque = drapeaux.fractured ? ' (fractured)' : drapeaux.desecrated ? ' (desecrated)' : '';
  return texteApi(typeof m === 'object' ? m.description : m).split('\n').filter(Boolean).map((l) => l + marque);
});

/**
 * Un objet de la réponse → { objet, inconnues, avertissements }, ou null si sa base n'existe pas chez nous.
 * On écrit le texte que donnerait une copie en jeu, on le lit, puis on remplace ce qui a été reconnu d'après le texte
 * par les identifiants exacts quand la réponse les donne.
 */
export function objetDeApi(o, it) {
  const implicites = lignesDe(it.implicitMods);
  const nomBase = texteApi(it.baseType || it.typeLine).replace(/^Superior /, '');
  const octrois = (it.grantedSkills || []).map((g) => `${texteApi(g.name)}: ${valeur(g)}`);
  const bases = basesDe(o, it, nomBase, [...implicites, ...octrois]);
  const base = bases[0];
  if (!base) return null;
  const rarete = it.rarity || CADRES[it.frameType] || 'Normal';
  const nom = texteApi(it.name);
  // aptitudes octroyées : celles qui viennent avec la base ou l'unique (bouclier, lance…) ne s'écrivent pas ; celle d'un bâton ou
  // d'une amulette, si : elle peut changer d'un exemplaire à l'autre
  const deLaBase = (base.implicites || []).filter((id) => o.mods.get(id)?.aptitude);
  const connues = [...((rarete === 'Unique' && base.octroie?.en) || []), ...deLaBase.flatMap((id) => o.mods.get(id).texte?.en || [])].map(gabarit);
  const gabarits = (base.octroie?.en || []).map(gabarit);
  const deBase = octrois.filter((l) => gabarits.includes(gabarit(l)));
  const octroyees = octrois.filter((l) => !connues.includes(gabarit(l)) && !deBase.includes(l));
  const exacts = modsExacts(it);
  const affixes = exacts.filter((m) => m.groupe !== 'enchant');
  // objet unique : ses lignes viennent de l'unique lui-même, les identifiants ne servent qu'aux valeurs tirées
  const lignes = rarete === 'Unique' || !affixes.length ? [] : affixes.map((m) => ligneExacte(m, o.mods.get(m.id)?.stats, !!o.mods.get(m.id)?.aptitude));
  // plus de lignes écrites que n'en donnent les identifiants : il en manque
  const nbLignes = implicites.length + lignesDe(it.explicitMods).length;
  const sur = lignes.length > 0 && lignes.every(Boolean) && lignes.reduce((s, l) => s + lignesMod(o, o.mods.get(l.id), l.valeurs, 'en').length, 0) >= nbLignes;

  const chasses = (it.sockets || []).map((s) => (s.type === 'jewel' ? 'J' : 'S'));
  const enchasses = (it.socketedItems || []).filter((s) => !estJoyau(o, s)).map((s) => texteApi(s.baseType || s.typeLine));
  const runesConnues = enchasses.length > 0 && enchasses.every((n) => o.augParNom.has(norm(n)));
  const qualite = /\d+/.exec(valeur((it.properties || []).find((p) => /^Quality/.test(texteApi(p.name)))))?.[0];
  const bloc = (...l) => (l.flat().filter(Boolean).length ? ['--------', ...l.flat().filter(Boolean)] : []);
  const texte = [
    `Rarity: ${rarete}`,
    ...(nom && rarete !== 'Normal' && rarete !== 'Magic' ? [nom] : []),
    base.nom.en,
    ...bloc(qualite && `Quality: +${qualite}%`),
    ...bloc(chasses.length && `Sockets: ${chasses.join(' ')}`),
    ...bloc(it.ilvl > 0 && `Item Level: ${it.ilvl}`),
    ...bloc(runesConnues ? enchasses.map((n) => `Rune: ${n}`) : lignesDe(it.runeMods).map((l) => `${l} (rune)`)),
    ...bloc(lignesDe(it.enchantMods).map((l) => `${l} (enchant)`)),
    ...bloc(sur ? [] : implicites.map((l) => `${l} (implicit)`)),
    ...bloc(deBase.filter((l) => !connues.includes(gabarit(l)))),
    ...bloc(sur ? [] : [...octroyees, ...lignesDe(it.explicitMods)]),
    ...bloc(it.identified === false && 'Unidentified'),
    ...bloc(it.corrupted && 'Corrupted', (it.mirrored || it.duplicated) && 'Mirrored', it.sanctified && 'Sanctified', it.fractured && 'Fractured Item'),
  ].join('\n');
  const lu = lireTexteObjet(o, texte);
  const x = lu.objet;
  const unique = x.uniqueId ? o.uniques.get(x.uniqueId) : null;
  const spec = { ...x, ...(unique ? {} : { baseId: base.id }) };
  if (sur) {
    const de = (implicite) => lignes.filter((_, i) => (affixes[i].groupe === 'implicit') === implicite);
    // implicite sans texte (rayon d'un joyau…) : gardé de la lecture du texte
    spec.implicites = [...de(true), ...(x.implicites || []).filter((l) => !de(true).some((d) => d.id === l.id) && !o.mods.get(l.id)?.texte?.en?.length)];
    spec.mods = [...de(false), ...(x.mods || [])];
  } else if (unique) {
    const valeurs = (liste, propres) => {
      const sures = exacts.map((m) => ligneExacte(m, propres.find((p) => p.mod === m.id && p.stats?.length)?.stats)).filter((l) => l?.valeurs);
      return [...(liste || []).filter((l) => !sures.some((s) => s.id === l.id)), ...sures];
    };
    spec.implicites = valeurs(x.implicites, unique.implicites || []);
    spec.mods = valeurs(x.mods, unique.mods || []);
  }
  if (!unique) spec.baseId = baseSelonProprietes(o, bases, spec, (it.properties || []).map((p) => `${texteApi(p.name)}: ${valeur(p)}`), 'en').id;
  if (!unique) spec.implicites = [...deLaBase.filter((id) => !spec.implicites.some((l) => l.id === id)).map((id) => ({ id })), ...spec.implicites];
  return { objet: creerObjet(o, spec), inconnues: lu.inconnues, avertissements: lu.avertissements };
}

const estJoyau = (o, it) => o.basesParNom.get(norm(texteApi(it.baseType || it.typeLine)))?.classe === 'Jewel';

// ------------------------------------------------------------ gemmes

const RANGS = ['taillable', 'lignage', 'kalguurienne', 'ascendance', 'objet', 'indisponible'];
const index = new WeakMap();
/** Gemmes par nom anglais, soutiens et aptitudes à part (Crater est les deux), la gemme qu'on taille en premier. */
function gemmesParNom(data) {
  if (!index.has(data)) {
    const m = new Map();
    for (const g of [...data.gems].sort((a, b) => RANGS.indexOf(a.obtention) - RANGS.indexOf(b.obtention))) {
      const cle = `${g.kind === 'support' || g.kind === 'lineage' ? 'soutien' : 'aptitude'}:${norm(g.nameEn)}`;
      if (!m.has(cle)) m.set(cle, []);
      m.get(cle).push(g);
    }
    index.set(data, m);
  }
  return index.get(data);
}

/** Niveau de la gemme elle-même : la réponse donne d'abord le niveau total, puis le détail « 18 Levels from Gem ». */
function niveauGemme(props) {
  const i = props.findIndex((p) => texteApi(p.name) === 'Level');
  if (i < 0) return null;
  const deLaGemme = /(\d+) Levels? from Gem/.exec(valeur(props[i + 1]))?.[1];
  return Number(deLaGemme || /\d+/.exec(valeur(props[i]))?.[0]) || null;
}

/**
 * Attaque de base ou parade : une gemme par sorte d'arme, toutes du même nom (« Mace Strike »). Celles que donnent les
 * armes du personnage, dans l'ordre de ses Ensembles d'armes.
 */
function attaquesDesArmes(b, objets) {
  const sortes = [];
  for (const n of [1, 2, 3]) {
    const classe = (s) => objets.bases.get(b.items[slotEnsemble(s, n)]?.baseId)?.classe || null;
    const main = classe('Weapon 1');
    const autre = classe('Weapon 2');
    const [, mains, arme] = /^(One|Two) Hand (Mace|Sword|Axe)$/.exec(main || '') || [];
    const bouclier = /^(TowerShield|Targe|CrestShield|Buckler)$/.test(autre || '');
    if (!main && !autre) continue;
    if (arme) sortes.push(mains === 'Two' ? `2H${arme}` : autre === main ? `${arme}${arme}` : arme === 'Sword' && bouclier ? 'SwordShield' : `1H${arme}`);
    else if (main === 'Dagger' || main === 'Claw') sortes.push(autre === main ? `${main}${main}` : main);
    else if (main === 'Spear') sortes.push(autre ? 'SpearOffHand' : 'Spear');
    if (bouclier) sortes.push('Parry');
    else if (main === 'Dagger') sortes.push('ParryDagger');
    else if (arme === 'Sword') sortes.push(mains === 'Two' ? 'ParrySwordTwoHand' : 'ParrySword');
  }
  return [...sortes, '1HMace'].map((s) => (s.startsWith('Parry') ? `SkillGem${s}` : `SkillGemPlayerDefault${s}`));
}

/** { monstre } d'une gemme « Spectre: … » ou « Companion: … » : son nom, et l'Esprit réservé (« 42 [Spirit] », « 42.3% [Spirit] ») quand plusieurs monstres le portent. */
function monstreCapture(data, gem, it) {
  const nom = /^(?:Spectre|Companion): (.+)$/.exec(texteApi(it.typeLine || it.baseType))?.[1];
  if (!nom || !gemmeAMonstre(gem.id)) return {};
  const esprit = parseFloat(valeur((it.properties || []).find((x) => texteApi(x.name) === 'Reservation')));
  const m = trouverMonstre(data, gem.id, nom, Number.isNaN(esprit) ? null : esprit);
  return m ? { monstre: m.id } : {};
}

function trouverGemme(data, it, attaques) {
  let nom = texteApi(it.typeLine || it.baseType);
  if (/^Spectre:/.test(nom)) nom = 'Spectre';
  const memes = gemmesParNom(data).get(`${it.support ? 'soutien' : 'aptitude'}:${norm(nom)}`)
    || (/^Spectre$/.test(nom) && [data.gemsById.get('Metadata/Items/Gems/SkillGemSummonSpectre')].filter(Boolean))
    || (/^Companion:/.test(nom) && [data.gemsById.get('Metadata/Items/Gems/SkillGemSummonBeast')].filter(Boolean))
    || [];
  if (memes.length < 2 || memes[0].obtention !== 'indisponible') return memes[0] || null;
  // attaques de base : chacune ne sert qu'une fois (une par Ensemble d'armes)
  const i = attaques.findIndex((a) => memes.some((g) => g.id.endsWith(`/${a}`)));
  if (i < 0) return memes[0];
  const [suffixe] = attaques[i] === 'SkillGemPlayerDefault1HMace' ? [attaques[i]] : attaques.splice(i, 1);
  return memes.find((g) => g.id.endsWith(`/${suffixe}`));
}

// ------------------------------------------------------------ personnage

/**
 * Réponse de Path of Exile → { build, warnings }. Lève une erreur si ce n'est pas un personnage de Path of Exile 2.
 * L'Ensemble d'armes réservé à une aptitude n'est pas dans la réponse : garderBuild() garde celui choisi dans l'outil.
 */
export function personnageVersBuild(reponse, data) {
  const { graph, objets: o } = data;
  const c = personnageDe(reponse);
  if (!c) throw new Error("Ceci n'est pas un personnage envoyé par Path of Exile.");
  if (!c.passives && !c.equipment && !c.skills) throw new Error(`Path of Exile n'a donné que le nom de « ${c.name} », sans son arbre ni son équipement.`);
  const { cls, asc } = classeDe(graph, c.class);
  if (!cls) throw new Error(`Classe inconnue de l'outil : « ${c.class} ». Est-ce un personnage de Path of Exile 2 ?`);
  const warnings = [];
  const b = createBuild({ name: c.name, class: cls.id, ascendancy: asc?.id || null, level: Number(c.level) || 1 });

  // --- Arbre : passifs communs, passifs d'Ensemble d'armes, choix (attributs, variantes)
  const p = c.passives || {};
  const modes = new Map();
  for (const n of [1, 2, 3]) {
    b.tree[`weaponSet${n}`] = (p.specialisations?.[`set${n}`] || []).map(Number);
    for (const id of b.tree[`weaponSet${n}`]) modes.set(id, n);
  }
  const ids = [...new Set([...(p.hashes || []).map(Number), ...modes.keys()])];
  b.tree.nodes = ids.filter((id) => graph.isAllocatable(graph.node(id), b, modes.get(id) || 0));
  for (const [id, choix] of Object.entries(p.skill_overrides || {})) {
    const n = graph.node(Number(id));
    const nom = norm(texteApi(choix?.name));
    if (!n || !nom) continue;
    const attribut = n.isAttribute && (n.options || []).find((x) => norm(x.nameEn) === nom);
    const variante = (n.variants || []).find((x) => norm(x.nameEn) === nom);
    if (attribut) b.tree.attributes[n.id] = attribut.attr;
    else if (variante) b.tree.variants[n.id] = variante.effectId;
  }

  // --- Objets : équipement, joyaux de l'arbre, joyaux enchâssés dans un objet
  const ignores = [];
  const runesIgnorees = [];
  const poser = (it, slot) => {
    const nom = [texteApi(it.name), texteApi(it.typeLine || it.baseType)].filter(Boolean).join(', ');
    if (!slot) return ignores.push(nom);
    const lu = objetDeApi(o, it);
    if (!lu) return ignores.push(nom);
    b.items[slot] = lu.objet;
    const ou = nomEmplacement(slot, { graph, build: b });
    if (lu.inconnues.length) warnings.push(`${ou} : ${lu.inconnues.length} ligne(s) non reconnue(s), gardée(s) telle(s) quelle(s) (${lu.inconnues.slice(0, 2).join(' ; ')}${lu.inconnues.length > 2 ? '…' : ''}).`);
    let rang = 0;
    const rangs = (it.sockets || []).map((s) => (s.type === 'jewel' ? ++rang : 0));
    for (const j of it.socketedItems || []) if (estJoyau(o, j)) poser(j, `${slot} Jewel Socket ${rangs[j.socket] || 1}`);
  };
  for (const it of [...(c.equipment || []), ...(c.jewels || [])]) {
    if (it.inventoryId === 'Chakra') {
      // Artiste martial : les Runes tatouées, une par colonne
      const chasse = CHASSES_CORPS[it.x || 0];
      const nom = texteApi(it.baseType || it.typeLine);
      const aug = o.augmentationsListe.find((a) => norm(a.nom.en) === norm(nom));
      if (chasse && effetTatouage(o, aug, chasse.id)) (b.tatouages ||= {})[chasse.id] = aug.id;
      else runesIgnorees.push(nom);
    }
    else {
      const slot = emplacement(it, graph);
      poser(it, slot && (it.inventoryId === 'PassiveJewels' || SLOT_IDS.includes(slot)) ? slot : null);
    }
  }
  if (ignores.length) warnings.push(`${ignores.length} objet(s) ignoré(s), base ou emplacement que l'outil ne connaît pas : ${ignores.join(' ; ')}.`);
  if (runesIgnorees.length) warnings.push(`Rune(s) tatouée(s) ignorée(s), inconnue(s) de l'outil : ${runesIgnorees.join(', ')}.`);

  // --- Gemmes
  const attaques = attaquesDesArmes(b, o);
  const inconnues = [];
  for (const s of c.skills || []) {
    const gems = [];
    for (const it of [s, ...(s.socketedItems || [])]) {
      const g = trouverGemme(data, it, attaques);
      const props = it.properties || [];
      if (g) gems.push({ gemId: g.id, level: niveauGemme(props) || 1, quality: Number(/\d+/.exec(valeur(props.find((x) => texteApi(x.name) === 'Quality')))?.[0]) || 0, enabled: true, ...monstreCapture(data, g, it) });
      else inconnues.push(texteApi(it.typeLine || it.baseType));
      if (!g && it === s) break; // sans son aptitude, un soutien n'a plus de sens
    }
    if (!gems.length) continue;
    const gd = data.gemsById.get(gems[0].gemId);
    // l'attaque de base ou la parade que donne toute arme n'apprend rien sans soutien
    if (/SkillGem(PlayerDefault|Parry)/.test(gd.id) && gems.length === 1) continue;
    b.skills.push({ id: newId(), label: { objet: 'Conférée par un objet', ascendance: 'Conférée par un passif' }[gd.obtention] || '', enabled: true, gems });
  }
  if (inconnues.length) warnings.push(`${inconnues.length} gemme(s) que l'outil ne connaît pas, ignorée(s) : ${[...new Set(inconnues)].join(', ')}.`);

  verifierImport(b, data, { inconnus: ids.filter((id) => !graph.node(id)), warnings });
  return { build: marquerEquipementDuJeu(normalizeBuild(b)), warnings };
}
