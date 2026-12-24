// Rassemble tout ce qui agit sur le personnage (moteur de calcul, S12) : valeurs de départ, passifs, objets. Suit
// calcs.initEnv de Path of Building (Modules/CalcSetup.lua). Le calcul des stats se fait ensuite (stats.mjs).
import { BaseMods, creerMod, mettreAEchelle } from './mods.mjs';
import { traduireLignes } from './lignes.mjs';
import { INFO_ARMES, lireObjetCalcul } from './objets.mjs';
import { joyauxCalcul } from './joyaux.mjs';
import { modsDeLEnnemi } from './hypotheses.mjs';
import { armesEnsemble, ensembleDuSlot, SLOT_IDS, slotEnsemble } from '../build-model.mjs';
import { estSlotEcuyer, niveauEcuyer, placeEcuyer, SLOTS_ECUYER } from '../ecuyer.mjs';
import { tatouagesDuBuild } from '../tatouages.mjs';
import { enPoingsDePierre } from '../poings.mjs';

const ATTRIBUTS = { str: 'Str', dex: 'Dex', int: 'Int' };

/**
 * Pénalité de Résistances élémentaires selon le niveau de zone (campagne puis fin de jeu).
 * Voir docs/plan-1.0/recherche/07-mecaniques.md § 2.
 */
export function penaliteResistances(niveauZone) {
  if (niveauZone == null) return -60;
  const paliers = [[65, -60], [60, -50], [54, -40], [45, -30], [33, -20], [16, -10]];
  return paliers.find(([n]) => niveauZone >= n)?.[1] ?? 0;
}

/** Modificateurs d'un passif alloué. */
function modsPassif(noeud, build, graph, table) {
  return traduireLignes(table, graph.nodeStats(noeud, build, 'en'), `Tree:${noeud.id}`);
}

/**
 * Prépare le calcul d'un build.
 * @param data index des données (data-index.mjs)
 * @param calcul { lignes, base } : data/calc/lignes.json et data/calc/base.json
 * @param options { ensemble: 1 à 3, niveauZone, niveauEnnemi, ennemi: 'ordinaire' | 'boss' | 'final' (hypotheses.mjs),
 *   conditions: { nom: vrai }, multiplicateurs: { nom: n }, conditionsEnnemi, multiplicateursEnnemi : états du personnage et de l'ennemi,
 *   mods, modsEnnemi : modificateurs en plus (réglages, essais) }
 * @returns { joueur, ennemi, niveau, ensemble, constantes, nonCompris: [{ source, nom, lignes }], donnes: [passifs donnés par un
 *   objet], cles: noms anglais des Clés de voûte, desactives: { emplacement: celui qui l'interdit } } ; joueur = { mods, stats, objets, niveau }
 * Joyaux : joueur.joyaux = { emplacement: { nom, … } } de ceux qui comptent (joyaux.mjs).
 * joueur.modsCreatures : effets de l'Amulette que « Talisman nécromantique » donne aux Créatures à la place du personnage.
 * objetsEcuyer : ce que porte l'Écuyer du Chevalier, par place (« Weapon 1 »…) ; rien de tout cela n'agit sur le personnage.
 * Pas encore comptés : passifs transformés par un Joyau intemporel, Flacons et Charmes.
 */
export function rassembler(build, data, calcul, options = {}) {
  const { graph } = data;
  const { lignes: table, base } = calcul;
  const niveau = Math.max(1, Math.min(100, build.level || 1));
  const ensemble = options.ensemble || 1;
  const nonCompris = [];
  const joueur = { stats: {}, objets: {}, niveau };
  const mods = (joueur.mods = new BaseMods(joueur));
  const ennemi = { stats: {}, niveau: Math.min(base.misc.MaxEnemyLevel, options.niveauEnnemi || niveau), joueur, estEnnemi: true };
  ennemi.mods = new BaseMods(ennemi);
  joueur.ennemi = ennemi;
  joueur.joueur = joueur;
  ennemi.ennemi = joueur;

  // --- valeurs de départ
  mods.multiplicateurs.Level = niveau;
  Object.assign(mods.conditions, base.conditions);
  Object.assign(ennemi.mods.conditions, base.conditions);
  // supposées vraies au départ (« en Forme démoniaque »), sauf si le joueur dit le contraire
  const refusees = new Set(Object.entries(options.conditions || {}).filter(([, v]) => v === false).map(([k]) => `Condition:${k}`));
  mods.ajouterListe(refusees.size ? base.joueur.filter((m) => !refusees.has(m.n)) : base.joueur);
  ennemi.mods.ajouterListe(base.ennemi);
  const classe = graph.classById[build.class];
  for (const [k, nom] of Object.entries(ATTRIBUTS)) mods.nouveau(nom, 'BASE', classe?.base?.[k] ?? 7, 'Base');
  for (const e of ['Fire', 'Cold', 'Lightning']) mods.nouveau(`${e}Resist`, 'BASE', penaliteResistances(options.niveauZone), 'Base');
  mods.nouveau(`Condition:WeaponSet${ensemble}`, 'FLAG', true, 'Base');
  // départ de classe (« si relié au départ de… ») : le sien, et ceux que donnent certains passifs
  for (const id of graph.startNodes(build)) for (const c of graph.node(id)?.classesStart || []) mods.conditions[`ConnectedTo${graph.classById[c]?.nameEn || c}Start`] = true;
  // --- l'ennemi choisi et l'état du combat
  const vise = modsDeLEnnemi(options.ennemi);
  ennemi.final = vise.final;
  ennemi.genre = options.ennemi || 'ordinaire';
  ennemi.mods.ajouterListe(vise.ennemi);
  mods.ajouterListe(vise.modsJoueur || []);
  ennemi.mods.ajouterListe(options.modsEnnemi || []);
  Object.assign(ennemi.mods.conditions, vise.conditions, options.conditionsEnnemi);
  Object.assign(ennemi.mods.multiplicateurs, options.multiplicateursEnnemi);
  Object.assign(mods.conditions, options.conditions);
  Object.assign(mods.multiplicateurs, vise.joueur, options.multiplicateurs);
  mods.ajouterListe(options.mods || []);

  // --- passifs actifs : communs, et ceux de l'Ensemble d'armes tenu
  const modes = graph.modes(build);
  const passifs = [];
  for (const id of build.tree.nodes) {
    const n = graph.node(id);
    const m = modes.get(id) || 0;
    if (!n || (m && m !== ensemble)) continue;
    const r = modsPassif(n, build, graph, table);
    if (r.inconnues.length) nonCompris.push({ source: `Tree:${id}`, nom: graph.nodeLabel(n, build), lignes: r.inconnues });
    passifs.push({ n, mods: r.mods });
  }
  const modsArbre = new BaseMods(joueur);
  for (const p of passifs) modsArbre.ajouterListe(p.mods);

  // --- objets de l'ensemble tenu
  const tenus = armesEnsemble(ensemble);
  const lies = modsArbre.drapeau(null, 'CanUseBonded');
  for (const slot of SLOT_IDS) {
    const it = build.items[slot];
    if (!it || estSlotEcuyer(slot) || (ensembleDuSlot(slot) && !tenus.includes(slot))) continue;
    if (slot === 'Ring 3' && !modsArbre.drapeau(null, 'AdditionalRingSlot')) continue;
    if (slot.startsWith('Prospero') && !modsArbre.drapeau(null, 'EnableProsperosCoins')) continue;
    const place = slotEnsemble(slot, 1);
    const poings = slot === 'Gloves' && modsArbre.drapeau(null, 'GlovesAreFistsOfStone') ? enPoingsDePierre(data.objets, it)?.item : null;
    const lu = lireObjetCalcul(data, table, poings || it, place, niveau, { lies });
    if (slot === 'Gloves' && modsArbre.drapeau(null, 'IgnoreGloveAttributeRequirements')) delete lu.prerequis;
    if (lu.inconnues.length) nonCompris.push({ source: `Item:${place}`, nom: lu.nom, lignes: lu.inconnues });
    joueur.objets[place] = lu;
  }
  const objetsEcuyer = equipementEcuyer(build, data, table, niveau, nonCompris);
  // Runes tatouées sur le corps (Artiste martial) : leurs effets, sans objet autour
  if (modsArbre.drapeau(null, 'SocketRunesOnCharacter')) for (const { chasse, aug, effet } of tatouagesDuBuild(build, data.objets)) {
    const lu = traduireLignes(table, effet.texte.en, `Rune:${chasse.id}`);
    mods.ajouterListe(lu.mods);
    if (lu.inconnues.length) nonCompris.push({ source: `Rune:${chasse.id}`, nom: aug.nom.fr, lignes: lu.inconnues });
  }
  // « Can't use Body Armour », « Can't use other Rings » : l'objet reste équipé dans l'outil mais ne compte plus
  const desactives = {};
  for (const [place, lu] of Object.entries(joueur.objets)) {
    if (desactives[place]) continue;
    for (const m of lu.mods) for (const t of m.g || []) if (t.type === 'DisablesItem' && t.slotName !== place && joueur.objets[t.slotName]) desactives[t.slotName] = place;
  }
  for (const place in desactives) delete joueur.objets[place];
  refletDesBagues(joueur.objets);
  // effet augmenté de certains objets
  const echelleObjet = (lu) => {
    if (lu.type === 'Wand') return modsArbre.multiplicateurDe(null, 'EffectOfBonusesFromWand');
    if (lu.type === 'Focus') return modsArbre.multiplicateurDe(null, 'EffectOfBonusesFromFocus');
    if (lu.type === 'Quiver') return 1 + modsArbre.somme('INC', null, 'EffectOfBonusesFromQuiver') / 100;
    if (lu.type === 'Amulet') return 1 + modsArbre.somme('INC', null, 'EffectOfBonusesFromAmulet') / 100;
    return 1;
  };
  const sansEsprit = modsArbre.drapeau(null, 'CannotGainSpiritFromEquipment');
  // « Tous les bonus de l'Amulette Équipée s'appliquent à vos Créatures plutôt qu'à vous » ; l'aptitude qu'elle octroie reste la vôtre
  const talisman = passifs.some((p) => p.n.nameEn === 'Necromantic Talisman');
  joueur.modsCreatures = [];
  const M = mods.multiplicateurs;
  const compter = (nom, n = 1) => { M[nom] = (M[nom] || 0) + n; };
  for (const [place, lu] of Object.entries(joueur.objets)) {
    // Flacons et Charmes : leurs effets ne valent que pendant l'utilisation
    if (lu.type === 'Flask') continue;
    if (lu.type === 'Charm') { compter('EquippedCharm'); continue; }
    const echelle = echelleObjet(lu);
    for (const m of lu.mods) {
      if (sansEsprit && m.n === 'Spirit' && m.t === 'BASE') continue;
      const donner = talisman && lu.type === 'Amulet' && m.n !== 'ExtraSkill' ? (x) => joueur.modsCreatures.push(x) : (x) => mods.ajouter(x);
      donner(m);
      // « x % d'Augmentation de l'effet » : la part en plus s'ajoute à part, comme dans PoB
      if (echelle !== 1) donner({ ...mettreAEchelle(m, echelle - 1), source: m.source });
    }
    if (lu.esprit && !sansEsprit) mods.nouveau('Spirit', 'BASE', lu.esprit, `Item:${place}`);
    const rarete = { UNIQUE: 'UniqueItem', RARE: 'RareItem', MAGIC: 'MagicItem' }[lu.rarete] || 'NormalItem';
    compter(rarete);
    mods.conditions[`${rarete}In${place}`] = true;
    compter(lu.corrompu ? 'CorruptedItem' : 'NonCorruptedItem');
    compter(`${lu.type.replace(/ /g, '').replace(/.+Hand(?=[A-Z])/, '')}Item`);
    const enchasses = build.items[slotEnsemble(place, ensemble)]?.runes || [];
    M[`RunesSocketedIn${place}`] = enchasses.length;
    if (enchasses.length) compter('RunesSocketedIn', enchasses.length);
    for (const id of enchasses) {
      const type = data.objets.augmentations.get(id)?.type;
      if (type) compter(type === 'Idol' ? 'IdolsInEquipment' : 'NonIdolAugmentsInEquipment');
    }
    // les Affinités comptent les objets qui portent au moins un affixe de leur étiquette
    for (const e of lu.etiquettes || []) compter(`AffinityItem${e}`);
    for (const e of lu.resistances) compter(`${e}ResistModItem`);
  }

  // --- joyaux : comme un objet, sans compter parmi les objets équipés
  const portes = new Set(Object.keys(joueur.objets).map((place) => slotEnsemble(place, ensemble)));
  const joyaux = joyauxCalcul(build, data, table, { niveau, modsArbre, portes });
  joueur.joyaux = {};
  joueur.rayons = joyaux.liste.filter((j) => j.rayon); // joyaux à rayon : leur Châsse et les passifs qu'ils touchent
  for (const j of joyaux.liste) {
    joueur.joyaux[j.slot] = j.lu;
    if (j.lu.inconnues.length) nonCompris.push({ source: `Item:${j.slot}`, nom: j.lu.nom, lignes: j.lu.inconnues });
    for (const m of j.lu.mods) if (!(sansEsprit && m.n === 'Spirit' && m.t === 'BASE')) mods.ajouter(mettreAEchelle(m, j.echelle));
    // « par Nuance du Spectre »
    if (j.stats.number_of_stackable_unique_jewels) compter('GrandSpectrum');
  }

  // --- passifs, avec les effets qui en augmentent d'autres
  M.AllocatedNotable = passifs.filter((p) => p.n.type === 'notable').length;
  // Forgeron de Kitava : Talents éminents qui agissent sur l'Armure corporelle
  M.AllocatedConnectedNotable = passifs.filter((p) => p.n.type === 'notable' && graph.nodeStats(p.n, build, 'en')[0]?.startsWith('Body Armour grants')).length;
  const petits = passifs.reduce((s, p) => s + p.mods.reduce((t, m) => t + (m.n === 'SmallPassiveSkillEffect' && m.t === 'INC' ? m.v : 0), 0), 0);
  const cles = new Set();
  const donnes = [];
  for (const p of passifs) {
    const joyau = joyaux.surPassif(p.n);
    let liste = joyau ? [...p.mods, ...joyau.mods.map(([m, echelle]) => mettreAEchelle(m, echelle))] : p.mods;
    const effet = liste.filter((m) => m.n === 'PassiveSkillEffect' && m.t === 'INC').reduce((s, m) => s + m.v, 0);
    if (effet) liste = liste.map((m) => mettreAEchelle(m, 1 + effet / 100));
    // Talents Mineurs renforcés partout, et par un joyau autour de lui (Mineurs ou éminents)
    const mineur = p.n.type === 'normal' && !p.n.isQuestReward && !p.n.isAttribute && !graph.ascendancyOf(p.n, build);
    const plus = (mineur ? petits : 0) + (joyau?.effet || 0);
    if (plus) liste = liste.map((m) => mettreAEchelle(m, 1 + plus / 100));
    if (p.n.type === 'keystone') cles.add(p.n.nameEn);
    mods.ajouterListe(liste);
  }
  // passifs et clés de voûte donnés par un objet ou un autre passif
  const parNom = (nom, types) => (data.nodesByName?.get(nom.toLowerCase()) || []).find((n) => types.includes(n.type));
  const donner = (n, source) => {
    if (!n || cles.has(n.nameEn) || build.tree.nodes.includes(n.id)) return;
    cles.add(n.nameEn);
    donnes.push({ id: n.id, source });
    const r = modsPassif(n, build, graph, table);
    if (r.inconnues.length) nonCompris.push({ source, nom: n.name, lignes: r.inconnues });
    mods.ajouterListe(r.mods.map((m) => ({ ...m, source })));
  };
  for (const { valeur, mod } of mods.detail('LIST', null, 'GrantedPassive')) donner(parNom(String(valeur), ['notable', 'keystone']), mod.source);
  // Talents éminents instillés sur l'amulette : sans effet s'ils sont déjà attribués dans l'arbre
  for (const [place, lu] of Object.entries(joueur.objets)) for (const id of lu.instilles || []) donner(graph.node(id), `Item:${place}`);
  for (const { valeur, mod } of mods.detail('LIST', null, 'Keystone')) donner(parNom(String(valeur), ['keystone']), mod.source);

  effetDesBagues(joueur);
  conditionsEquipement(joueur);
  // Clé de voûte donnée aux Créatures (« Vos Créatures ont … »)
  const modsDeCle = (nom) => {
    const n = parNom(String(nom), ['keystone']);
    return n ? modsPassif(n, build, graph, table).mods : [];
  };
  // refaire : le même personnage, à neuf, pour calculer une autre de ses aptitudes (declenchements.mjs)
  return { joueur, ennemi, niveau, ensemble, objetsDuJeu: data.objets, objetsEcuyer, nonCompris, donnes, cles, desactives, modsDeCle, constantes: base, refaire: () => rassembler(build, data, calcul, options) };
}

/** Objets de l'Écuyer, lus à son niveau ; leurs effets portent le nom de ses emplacements à lui (« Item:Squire Helmet »). */
function equipementEcuyer(build, data, table, niveau, nonCompris) {
  const out = {};
  for (const slot of SLOTS_ECUYER) {
    if (!build.items[slot]) continue;
    const place = placeEcuyer(slot);
    const lu = lireObjetCalcul(data, table, build.items[slot], place, niveauEcuyer(niveau));
    const source = `Item:${slot}`;
    if (lu.inconnues.length) nonCompris.push({ source, nom: lu.nom, lignes: lu.inconnues });
    out[place] = { ...lu, mods: lu.mods.map((m) => (m.source === `Item:${place}` ? { ...m, source } : m)) };
  }
  return out;
}

/** « Reflète la Bague opposée » (Toucher de Kalandra) : la Bague prend les effets de celle de l'autre main. */
function refletDesBagues(objets) {
  const reflete = (lu) => lu?.lignes.includes('Reflects opposite Ring');
  for (const [place, autre] of [['Ring 1', 'Ring 2'], ['Ring 2', 'Ring 1']]) {
    const lu = objets[place];
    if (!reflete(lu)) continue;
    const modele = objets[autre];
    lu.mods = modele && !reflete(modele) ? modele.mods.map((m) => ({ ...m, source: `Item:${place}` })) : [];
  }
}

/**
 * « x % d'Augmentation des bonus conférés par les Bagues équipées » : la part en plus s'ajoute à part, une fois les effets
 * semblables de la Bague additionnés (l'arrondi se fait sur le total, comme dans PoB).
 */
function effetDesBagues({ objets, mods }) {
  for (const place of ['Ring 1', 'Ring 2', 'Ring 3']) {
    const effet = mods.somme('INC', null, `EffectOfBonusesFrom${place}`) / 100;
    if (effet <= 0 || !objets[place]) continue;
    const groupes = new Map();
    for (const m of objets[place].mods) {
      const nombre = typeof m.v === 'number' && (m.t === 'BASE' || m.t === 'INC');
      const cle = nombre ? JSON.stringify([m.n, m.t, m.f, m.k, m.g]) : m;
      const deja = groupes.get(cle);
      if (deja) deja.v += m.v;
      else groupes.set(cle, { ...m });
    }
    for (const m of groupes.values()) mods.ajouter({ ...mettreAEchelle(m, effet), source: m.source });
  }
}

/** Conditions tirées de l'équipement : arme tenue, bouclier, deux armes… (doActorAttribsConditions de PoB). */
export function conditionsEquipement(joueur) {
  const { objets, mods } = joueur;
  const c = mods.conditions;
  const [a1, a2] = [objets['Weapon 1'], objets['Weapon 2']];
  if (a2?.type === 'Shield') c.UsingShield = true;
  else if (a2?.type === 'Focus') c.UsingFocus = true;
  else if (!a2) c.OffHandIsEmpty = true;
  const armes = [a1, a2].filter((x) => x && INFO_ARMES[x.type]);
  if (!a1) {
    c.Unarmed = true;
    if (!a2 && !objets.Gloves) c.Unencumbered = true;
  }
  for (const x of armes) {
    const [drapeau, uneMain, melee] = INFO_ARMES[x.type];
    c[`Using${drapeau}`] = true;
    if (!x.arme) continue; // baguettes, bâtons de sorts, sceptres : pas des armes martiales
    c.UsingMartialWeapon = true;
    if (melee) c.UsingMeleeWeapon = true;
    c[uneMain ? 'UsingOneHandedWeapon' : 'UsingTwoHandedWeapon'] = true;
  }
  for (const p of ['Helmet', 'Body Armour', 'Gloves', 'Boots']) if (objets[p]) c[`Using${p}`] = true;
  const casque = objets.Helmet?.defenses;
  c.HelmetArmourHigherThanEvasion = (casque?.armure || 0) > (casque?.evasion || 0);
  c.HelmetEvasionHigherThanArmour = (casque?.evasion || 0) > (casque?.armure || 0);
  if (a1?.arme && a2?.arme) {
    c.DualWielding = true;
    if (a1.type === 'Claw' && a2.type === 'Claw') c.DualWieldingClaws = true;
    if (a1.type === 'Dagger' && a2.type === 'Dagger') c.DualWieldingDaggers = true;
    if (a1.type !== a2.type && INFO_ARMES[a1.type][1] && INFO_ARMES[a2.type][1]) c.WieldingDifferentWeaponTypes = true;
  }
}
