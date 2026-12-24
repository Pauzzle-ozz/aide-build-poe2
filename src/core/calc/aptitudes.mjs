// Aptitudes du personnage dans le moteur de calcul (S18) : quelle gemme donne quels effets, quels soutiens s'y appliquent,
// et la liste des modificateurs propres à chaque aptitude. Suit Modules/CalcActiveSkill.lua et CalcSetup.lua de Path of
// Building, pour pouvoir comparer nos résultats aux siens. Les dégâts se calculent ensuite (degats.mjs).
//
// Une aptitude : { id, effet, jeu, nom, gemme, niveau, qualite, soutiens, types, drapeaux, donnees, mods, cfg, cfg1, cfg2,
//   effets, impossible }
//   effet     ligne de data/calc/aptitudes.json (« catalogue ») ; jeu : numéro de la partie choisie (Boule de feu : 0 le
//             projectile, 1 l'explosion…)
//   mods      base de modificateurs qui hérite de celle du personnage (BaseMods, parent)
//   donnees   valeurs de l'aptitude elle-même : dégâts d'un sort, temps, recharge… (« SkillData » dans PoB)
//   effets    ce qu'elle donne au personnage ou à l'ennemi : [{ type: 'Buff' | 'Aura' | 'Debuff' | 'Curse'…, nom, mods }]
//   impossible raison pour laquelle elle ne s'utilise pas (RAISONS), ou null
import { ModFlag, KeywordFlag, et, motsClesVrais, ou } from './drapeaux.mjs';
import { BaseMods, arrondir, copier } from './mods.mjs';
import { INFO_ARMES } from './objets.mjs';
import { GEMME_ECUYER } from '../ecuyer.mjs';

export const RAISONS = {
  bouclier: 'Cette Aptitude demande un Bouclier.',
  main1: "L'arme de la Main principale ne convient pas à cette Aptitude.",
  main2: "L'arme de la Main secondaire ne convient pas à cette Aptitude.",
  differentes: 'Cette Aptitude demande deux armes de types différents.',
  interdite: "Un effet de votre personnage empêche d'utiliser cette Aptitude.",
  declencheurs: 'Cette Aptitude est soutenue par plus d’une gemme de déclenchement.',
  // l'Écuyer du Chevalier (ecuyer.mjs)
  ecuyerSansArme: "Votre Écuyer n'a pas d'arme : donnez-lui-en une sur la page Équipement.",
  ecuyerArme: "L'arme de votre Écuyer ne convient pas à cette Aptitude.",
  ecuyerMain2: "L'arme de la Main secondaire de votre Écuyer ne convient pas à cette Aptitude.",
  ecuyerBouclier: 'Votre Écuyer a besoin d’un Bouclier pour cette Aptitude.',
  ecuyerGenre: "Votre Écuyer n'utilise que des Attaques de Mêlée, des Cris de guerre et des Marques.",
};

/** Valeur d'une colonne du catalogue au niveau n° i (une colonne constante est écrite une seule fois). */
const valeur = (colonne, i) => {
  const v = Array.isArray(colonne) ? colonne[i] : colonne;
  return v === false ? undefined : v;
};
const champs = (colonnes, i) => Object.fromEntries(Object.entries(colonnes || {}).map(([k, c]) => [k, valeur(c, i)]).filter(([, v]) => v !== undefined));

/** Niveau existant le plus proche de celui demandé, et son rang dans les colonnes : [niveau, rang]. */
export function niveauEffet(effet, niveau, max) {
  const liste = typeof effet.niveaux === 'number' ? null : effet.niveaux;
  if (!liste) {
    const n = Math.max(1, Math.min(effet.niveaux, niveau));
    return [n, n - 1];
  }
  let suivis = 0;
  while (liste[suivis] === suivis + 1) suivis++;
  let n = niveau;
  if (!liste.includes(n)) n = suivis ? Math.min(suivis, Math.max(1, n)) : Math.max(1, n);
  if (!liste.includes(n) && max) n = max;
  if (!liste.includes(n)) n = liste[0];
  return [n, liste.indexOf(n)];
}

/**
 * Statistiques d'une partie de l'aptitude à un niveau et une Qualité : { stat: valeur }. autre : la Qualité donne aussi son second
 * effet. niveauActeur : niveau de la Créature, dont dépendent les dégâts de ses Sorts.
 */
export function statsEffet(effet, jeu, rang, qualite = 0, autre = false, niveauActeur = null) {
  const out = {};
  if (qualite > 0) for (const [stat, v] of [...(effet.qualite || []), ...((autre && effet.qualiteAutre) || [])]) out[stat] = (out[stat] || 0) + Math.trunc(v * qualite);
  for (const [stat, c] of jeu.stats || []) out[stat] = (out[stat] || 0) + (valeur(c, rang) || 0);
  if (jeu.selonActeur && niveauActeur) {
    const { base, plus, puissance, stats } = jeu.selonActeur;
    const efficacite = base * (1 + plus * (niveauActeur - 1)) * (1 + puissance) ** (niveauActeur - 1);
    for (const [stat, c] of Object.entries(stats)) out[stat] = (out[stat] || 0) + arrondir(efficacite * (valeur(c, rang) || 0));
  }
  return out;
}

/** Numéros de types d'aptitude exigés ou exclus, en notation postfixée (OR, AND, NOT après leurs opérandes). */
function typesConviennent(expression, types, typesCreature, T) {
  const pile = [];
  for (const t of expression) {
    if (t === T.OR || t === T.AND) {
      const autre = pile.pop();
      const i = pile.length - 1;
      if (i >= 0) pile[i] = t === T.OR ? pile[i] || autre : pile[i] && autre;
    } else if (t === T.NOT) pile[pile.length - 1] = !pile[pile.length - 1];
    else pile.push(types.has(t) || !!typesCreature?.has(t));
  }
  return pile.some(Boolean);
}

/** Un effet de soutien s'applique-t-il à cette aptitude ? */
export function peutSoutenir(soutien, apt, T) {
  if (apt.effet.nonSoutenable) return false;
  if (soutien.gemmesSeulement && !apt.gemme?.gem) return false;
  if (soutien.exclut?.length && typesConviennent(soutien.exclut, apt.types, null, T)) return false;
  return !soutien.exige?.length || typesConviennent(soutien.exige, apt.types, soutien.sansTypesCreature ? null : apt.typesCreature, T);
}

/** La gemme est-elle de ce genre ? (« Level of all Fire Skills » : genre « fire ») */
function gemmeEstDuGenre(gem, genre, corrompue) {
  const e = gem.tagIds || [];
  const a = (x) => e.includes(x);
  const nom = (gem.nameEn || '').toLowerCase();
  if (genre === 'all') return true;
  if (genre === 'corrupted') return !!corrompue;
  if (genre === 'elemental') return a('fire') || a('cold') || a('lightning');
  if (genre === 'aoe') return a('area');
  if (genre === 'trap or mine') return a('trap') || a('mine');
  if (['active skill', 'grants_active_skill', 'skill'].includes(genre)) return a('grants_active_skill') && !a('support');
  if (genre === 'non-vaal') return !a('vaal');
  return genre === nom || genre === nom.replace(/^vaal /, '') || a(genre);
}

/** « +X au Niveau de toutes les Aptitudes de… » : niveau et Qualité donnés à une gemme par le personnage. */
export function bonusGemme(mods, gem, { corrompue = false, slotName } = {}) {
  const out = { level: 0, quality: 0, detail: [] };
  const exigences = { reqStr: gem.req?.str || 0, reqDex: gem.req?.dex || 0, reqInt: gem.req?.int || 0 };
  for (const { valeur: v, mod } of mods.detail('LIST', { slotName }, 'GemProperty')) {
    const genres = v.keywordList || [v.keyword];
    if (!genres.every((g) => gemmeEstDuGenre(gem, g, corrompue))) continue;
    if (v.gemRequirements && !Object.entries(v.gemRequirements).every(([k, n]) => exigences[k] > n)) continue;
    if (!(v.key in out)) continue;
    out[v.key] += v.value;
    out.detail.push({ cle: v.key, valeur: v.value, mod });
  }
  return out;
}

const estGlobal = (e) => (e.groupe || [e]).some((m) => m.g?.some((t) => t.type === 'GlobalEffect'));

/** Modificateur du catalogue avec la valeur de la statistique. */
function avecValeur(modele, v, source) {
  const m = { ...modele, source };
  if (modele.g) m.g = modele.g.map((t) => ({ ...t }));
  if (modele.v && typeof modele.v === 'object') m.v = modele.v.mod ? { ...modele.v, mod: { ...modele.v.mod, v, source } } : { ...modele.v, value: v };
  else m.v = modele.t === 'FLAG' ? true : v;
  return m;
}

/** Ajoute à `mods` les modificateurs d'un effet (aptitude ou soutien) ; jeuChoisi : seulement cette partie, et les effets globaux des autres. */
function fusionner(mods, { effet, rang, qualite, autre, niveauActeur }, carte, jeuChoisi = null, statsEnPlus = []) {
  const source = `Skill:${effet.id}`;
  const vus = new Set();
  const facteur = (x) => {
    const echelle = x.echelle || (x.groupe || x.g || []).find((t) => t.scalar)?.scalar;
    return echelle ? 1 + mods.somme('BASE', null, `Multiplier:${echelle}`) / 100 : 1;
  };
  const partie = (jeu, globauxSeuls) => {
    const stats = statsEffet(effet, jeu, rang, qualite, autre, niveauActeur);
    for (const s of statsEnPlus) stats[s.key] = (stats[s.key] || 0) + s.value;
    for (const [stat, x] of Object.entries(stats)) {
      const e = jeu.carte?.[stat] || carte[stat];
      if (!e) continue;
      for (const m of e.m) {
        const global = estGlobal(m);
        if (global && !globauxSeuls) vus.add(stat);
        if (globauxSeuls && (!global || vus.has(stat))) continue;
        if (m.groupe) for (const g of m.groupe) mods.ajouter(avecValeur(g, m.v ?? (x * (m.mult ?? 1) * facteur(g)) / (m.div ?? 1) + (m.base ?? 0), source));
        else mods.ajouter(avecValeur(m, e.v ?? (x * (e.mult ?? 1) * facteur(m)) / (e.div ?? 1) + (e.base ?? 0), source));
      }
    }
    for (const m of jeu.mods || []) if (!globauxSeuls || estGlobal(m)) mods.ajouter({ ...m, source });
  };
  if (!jeuChoisi) for (const j of effet.jeux) partie(j, false);
  else {
    partie(jeuChoisi, false);
    for (const j of effet.jeux) if (j !== jeuChoisi) partie(j, true);
  }
}

// --- armes tenues, telles que les voit une aptitude

/** Type d'arme de PoB : le Bâton de combat s'y appelle « Quarterstaff ». */
const typeArme = (t) => (t === 'Warstaff' ? 'Quarterstaff' : t);
/** Armes demandées par un effet. Les boucliers n'y sont pas : l'aptitude dit elle-même qu'elle en veut un (RequiresShield). */
export const armesDemandees = (effet) => {
  const l = effet.armes?.filter((t) => t !== 'Targe' && t !== 'Buckler');
  return l?.length ? l : null;
};
/** Drapeau, une main, mêlée : par type d'arme de PoB (« None » : mains nues). */
export const INFO_TYPES = { ...Object.fromEntries(Object.entries(INFO_ARMES).filter(([t]) => t !== 'Staff' && t !== 'Sceptre').map(([t, i]) => [typeArme(t), i])), None: ['Unarmed', true, true] };
const TYPES_DEGATS = ['Physical', 'Lightning', 'Cold', 'Fire', 'Chaos'];

export function donneesArme(lu, main) {
  const a = lu?.arme;
  if (!a) return null;
  const out = { type: typeArme(a.type), AttackRate: a.attaquesParSeconde, CritChance: a.critique, ReloadTime: a.rechargement, source: `Item:Weapon ${main}` };
  for (const t of TYPES_DEGATS) if (a.degats[t]) [out[`${t}Min`], out[`${t}Max`]] = a.degats[t];
  for (const m of lu.mods) if (m.n === 'WeaponData' && m.t === 'LIST') out[m.v.key] = m.v.value;
  return out;
}

/** Armes des deux mains : { 1, 2 }, mains nues comprises (joueur.armes). */
export function armesTenues(env, catalogue, classe) {
  const { joueur } = env;
  const { objets, mods } = joueur;
  const nues = () => ({ ...(catalogue.mainsNues[classe] || catalogue.mainsNues.Warrior), source: 'Base' });
  // baguette, bâton, sceptre : rien pour frapper, mais une aptitude peut demander de les tenir
  const a1 = donneesArme(objets['Weapon 1'], 1) || { ...nues(), tenue: objets['Weapon 1']?.type };
  let a2 = null;
  if (a1.countsAsDualWielding) a2 = donneesArme(objets['Weapon 1'], 2);
  else if (objets['Weapon 2']) a2 = donneesArme(objets['Weapon 2'], 2);
  else if (!objets['Weapon 1']) {
    if (env.cles.has('Hollow Palm Technique')) {
      a2 = nues();
      a1.commeSi = { Quarterstaff: true };
      a2.commeSi = { Quarterstaff: true };
      mods.conditions.HollowPalm = true;
    }
    if (mods.drapeau(null, 'CanAttackAsOneHandMaceUnarmed')) a1.commeSi = { ...a1.commeSi, 'One Hand Mace': true };
    if (mods.drapeau(null, 'UseFacebreakerItemDamage')) {
      a1.brisevisage = {};
      for (const t of TYPES_DEGATS) a1.brisevisage[t] = [mods.somme('BASE', null, `Facebreaker${t}Min`), mods.somme('BASE', null, `Facebreaker${t}Max`)];
    }
  }
  joueur.armes = { 1: a1, 2: a2 || {} };
  return joueur.armes;
}

const ARMES_UNE_MAIN = ['Claw', 'Dagger', 'One Hand Axe', 'One Hand Mace', 'One Hand Sword', 'Spear'];
/** [drapeaux de l'arme ou null si elle ne convient pas, info ou null si la main est vide] */
function drapeauxArme(arme, listes, etiquettes) {
  const info = INFO_TYPES[arme.type];
  if (!info) return [null, null];
  if (arme.cannotUseGemTag && etiquettes.has(arme.cannotUseGemTag)) return [null, info];
  for (const l of listes) {
    if (l.includes(arme.type) || l.includes(arme.tenue)) continue;
    if (arme.countsAsAll1H && ARMES_UNE_MAIN.some((t) => l.includes(t))) continue;
    if (arme.commeSi && listes.some((x) => x.some((t) => arme.commeSi[t]))) continue;
    return [null, info];
  }
  let f = arme.countsAsAll1H ? ou(ModFlag.Axe, ModFlag.Claw, ModFlag.Dagger, ModFlag.Mace, ModFlag.Sword, ModFlag.Spear) : ModFlag[info[0]];
  if (arme.type !== 'None') f = ou(f, ModFlag.Weapon, info[1] ? ModFlag.Weapon1H : ModFlag.Weapon2H, info[2] ? ModFlag.WeaponMelee : ModFlag.WeaponRanged);
  return [f, info];
}

// --- création des aptitudes d'un build

/** Le meilleur de deux soutiens semblables l'emporte (même effet, ou même catégorie : le dernier). */
function ajouterSoutien(liste, s) {
  let ajouter = true;
  for (let i = 0; i < liste.length; i++) {
    const autre = liste[i];
    if (s.effet.id === autre.effet.id) {
      if (s.niveau > autre.niveau || (s.niveau === autre.niveau && s.qualite > autre.qualite)) liste[i] = s;
      ajouter = false;
      break;
    }
    if (s.effet.familles && autre.effet.familles) {
      if (s.effet.familles.some((f) => autre.effet.familles.includes(f))) {
        ajouter = false;
        liste[i] = s;
      }
    } else if (s.effet.versionPlus === autre.effet.id) {
      ajouter = false;
      liste[i] = s;
    } else if (autre.effet.versionPlus === s.effet.id) ajouter = false;
  }
  if (ajouter) liste.push(s);
}

/**
 * Crée une aptitude active avec les soutiens de son groupe. invocation : pour l'aptitude d'une Créature, celle qui l'a appelée ;
 * c'est elle que les gemmes soutiennent.
 */
function creerAptitude(effet, instance, soutiens, { catalogue, groupe, jeu = 0, invocation = null }) {
  const T = catalogue.types;
  const partie = effet.jeux[jeu] || effet.jeux[0];
  const apt = {
    id: effet.id, effet, jeu: effet.jeux.indexOf(partie), partie, nom: effet.nom, groupe, gemme: instance, niveau: instance.niveau, qualite: instance.qualite,
    types: new Set(effet.types || []), typesCreature: new Set(effet.typesCreature || []), drapeaux: { ...(partie.drapeaux || {}) }, donnees: {}, effets: [], impossible: null,
  };
  const d = apt.drapeaux;
  if (d.hit === undefined) d.hit = apt.types.has(T.Attack) || apt.types.has(T.Damage) || apt.types.has(T.Projectile);
  if (invocation) {
    apt.invocation = invocation;
    apt.soutiens = soutiens.filter((s) => !s.effet.declencheur && !s.effet.gemmesSeulement && peutSoutenir(s.effet, invocation, T));
    apt.soutiensListe = apt.soutiensGemme = soutiens;
    for (const s of apt.soutiens) for (const t of s.effet.ajoute || []) apt.types.add(t);
    return apt;
  }
  // les types ajoutés par un soutien peuvent en rendre un autre compatible : on recommence tant que la liste grandit
  const restants = new Set(soutiens);
  for (let encore = true; encore;) {
    encore = false;
    for (const s of restants) {
      if (!peutSoutenir(s.effet, apt, T)) continue;
      restants.delete(s);
      encore = true;
      for (const t of s.effet.ajoute || []) apt.types.add(t);
    }
  }
  apt.soutiens = soutiens.filter((s) => peutSoutenir(s.effet, apt, T));
  apt.soutiensListe = soutiens;
  for (const s of apt.soutiens) for (const k of Object.keys(s.effet.ajouteDrapeaux || {})) d[k] = true;
  return apt;
}

/** Aptitudes d'un groupe de gemmes (une aptitude et ses soutiens). */
export function aptitudesDuGroupe(env, groupe, indice, { data, catalogue, jeux }) {
  const { mods } = env.joueur;
  const soutiens = [];
  const instances = [];
  for (const g of groupe.gems) {
    if (g.enabled === false) continue;
    const gem = data.gemsById.get(g.gemId);
    const cat = catalogue.gemmes[g.gemId];
    if (!gem) continue;
    if (!cat) {
      // un ordre se calcule avec la Créature qui l'exécute (voir ordres.mjs)
      if (!gem.ordreDe) env.gemmesInconnues.push({ gemme: g.gemId, nom: gem.name });
      continue;
    }
    const bonus = bonusGemme(mods, gem, { slotName: groupe.emplacement });
    const inst = { gem, cat, monstre: g.monstre, conferee: g.conferee, etiquettes: new Set(gem.tagIds), nom: gem.name, base: { niveau: g.level ?? 1, qualite: g.quality ?? 0 }, bonus, niveau: (g.level ?? 1) + bonus.level, qualite: (g.quality ?? 0) + bonus.quality };
    instances.push(inst);
    // l'effet de soutien principal d'abord, puis les autres
    for (const id of [cat.principal, ...cat.effets.filter((x) => x !== cat.principal)]) {
      const effet = catalogue.effets[id];
      if (!effet?.soutien) continue;
      const [niveau, rang] = niveauEffet(effet, inst.niveau, cat.max);
      ajouterSoutien(soutiens, { effet, niveau, rang, qualite: inst.qualite, autre: env.qualiteAutre, instance: inst });
    }
  }
  const out = [];
  for (const inst of instances) {
    for (const id of inst.cat.effets) {
      const effet = catalogue.effets[id];
      if (!effet || effet.soutien || effet.cacheListe || !effet.jeux[0]) continue;
      out.push(creerAptitude(effet, inst, soutiens, { catalogue, groupe: indice, jeu: jeux?.[`${indice}:${id}`] || 0 }));
    }
  }
  // un soutien qui convient à l'un des effets d'une gemme compte pour le niveau de toute la gemme
  for (const a of out) a.soutiensGemme = soutiens.filter((s) => out.some((x) => x.gemme === a.gemme && x.soutiens.includes(s)));
  // soutien qui donne une aptitude en version Attaque et en version Sort : celle des aptitudes soutenues, sinon la première
  const contextes = new Map();
  for (const a of out) {
    if (a.effet.contexte) continue;
    for (const s of a.soutiens) {
      const c = contextes.get(s.instance) || {};
      contextes.set(s.instance, { attack: c.attack || a.types.has(catalogue.types.Attack), spell: c.spell || a.types.has(catalogue.types.Spell) });
    }
  }
  const vus = new Set();
  return out.filter((a) => {
    if (!a.effet.contexte) return true;
    const c = contextes.get(a.gemme);
    const garder = c && (c.attack || c.spell) ? c[a.effet.contexte] : !vus.has(a.gemme);
    vus.add(a.gemme);
    return garder;
  });
}

// --- aptitudes conférées : par un passif, un objet, ou l'arme tenue (son attaque de base)

/** Attributs qu'une gemme demande à ce niveau (0 : elle n'en demande pas). */
function attributDemande(niveauRequis, part) {
  if (!part) return 0;
  const n = Math.round((5 + (niveauRequis - 3) * 1.7) * (part / 100) ** 0.9) + 4;
  return n < 8 ? 0 : n;
}

/** Niveau d'une aptitude conférée : le plus haut que permettent le niveau du personnage et, pour un objet, ses attributs. */
export function niveauConfere(effet, max, niveauPerso, exigences = null, attributs = null) {
  for (let l = max; l >= 1; l--) {
    const [n, rang] = niveauEffet(effet, l);
    if (n !== l) continue;
    const requis = valeur(effet.parNiveau?.levelRequirement, rang);
    if (requis === undefined || requis > niveauPerso) continue;
    if (exigences && !['Str', 'Dex', 'Int'].every((a) => attributDemande(requis, exigences[a.toLowerCase()] || 0) <= attributs[a])) continue;
    return l;
  }
  return Array.isArray(effet.niveaux) ? Math.min(...effet.niveaux) : 1;
}

const BOUCLIERS = ['Buckler', 'Targe', 'CrestShield', 'TowerShield'];
/** Gemme de chaque effet principal du catalogue : { effectId: gemId } */
const gemmesParEffet = new WeakMap();
function gemmeDeLEffet(catalogue, id) {
  if (!gemmesParEffet.has(catalogue)) gemmesParEffet.set(catalogue, new Map(Object.entries(catalogue.gemmes).map(([gemId, g]) => [g.principal, gemId])));
  return gemmesParEffet.get(catalogue).get(id);
}

/** Groupes de gemmes que le personnage reçoit sans les enchâsser : [{ gemId, effet, niveau, source, emplacement, … }] */
export function aptitudesConferees(env, build, { data, catalogue }) {
  const { joueur } = env;
  const { mods, objets } = joueur;
  const out = [];
  // attaques de base : celles de l'arme de la Main principale, puis celle du Bouclier
  const deBase = new Set(['ParrySwordTwoHandPlayer']);
  for (const paires of Object.values(catalogue.attaquesDeBase)) for (const l of Object.values(paires)) for (const g of l) deBase.add(catalogue.gemmes[g]?.principal);
  const classe = (place) => (objets[place]?.arme || BOUCLIERS.includes(objets[place]?.classe) ? objets[place].classe : 'Unarmed');
  const paires = catalogue.attaquesDeBase[classe('Weapon 1')] || {};
  const confere = (place) => objets[place]?.mods.some((m) => m.n === 'ExtraSkill');
  const armes = [['Weapon 1', paires[classe('Weapon 2')] || paires.Any || []], ['Weapon 2', (confere('Weapon 2') && catalogue.attaquesDeBase.Any[classe('Weapon 2')]) || []]];
  for (const [emplacement, gemmes] of armes) {
    for (const gemId of gemmes) {
      const effet = catalogue.effets[catalogue.gemmes[gemId]?.principal];
      if (effet) out.push({ gemId, effet: effet.id, niveau: niveauConfere(effet, catalogue.gemmes[gemId].max, build.level), source: `Item:${emplacement}`, emplacement, deBase: true });
    }
  }
  const attributs = Object.fromEntries(['Str', 'Dex', 'Int'].map((a) => [a, Math.max(Math.round(mods.somme('BASE', null, a) * mods.multiplicateurDe(null, a)), 0)]));
  for (const { valeur: v, mod } of mods.detail('LIST', null, 'ExtraSkill')) {
    const [genre, place] = String(mod.source).split(':');
    const deLArbre = genre === 'Tree';
    const gemId = catalogue.gemmes[v.gemId] ? v.gemId : gemmeDeLEffet(catalogue, v.skillId);
    const effet = catalogue.effets[catalogue.gemmes[gemId]?.principal];
    if (!effet || (/^Weapon/.test(place || '') && deBase.has(effet.id))) continue;
    const { max } = catalogue.gemmes[gemId];
    out.push({
      gemId, effet: effet.id, source: mod.source, emplacement: deLArbre ? undefined : place,
      niveau: deLArbre ? niveauConfere(effet, max, build.level) : niveauConfere(effet, v.level || 1, build.level, data.gemsById.get(gemId)?.req || {}, attributs),
      sansSoutiens: v.noSupports || !!data.gemsById.get(gemId)?.cannotBeSupported, declenchee: v.triggered, chance: v.triggerChance, sansReservation: !deLArbre && catalogue.sansReservation?.includes(objets[place]?.base?.id),
    });
  }
  return out;
}

const sansEspaces = (nom) => nom.replace(/\s+/g, '');

/** Mots-clés d'une aptitude tirés de ses types. */
const MOTS_PAR_TYPE = [['Aura', 'Aura'], ['AppliesCurse', 'Curse'], ['Warcry', 'Warcry'], ['Movement', 'Movement'], ['Vaal', 'Vaal'], ['Lightning', 'Lightning'], ['Cold', 'Cold'], ['Fire', 'Fire'], ['Chaos', 'Chaos'], ['Physical', 'Physical']];

/** Construit la liste des modificateurs d'une aptitude (buildActiveSkillModList de PoB). */
export function construireMods(env, apt, catalogue, toutes) {
  const T = catalogue.types;
  const { joueur } = env;
  const { effet, types, drapeaux: d } = apt;
  const { armes } = joueur;
  const { invocation } = apt;
  // ses propres résultats (Projectiles, Durée…) passent avant les stats du personnage, sans les toucher
  const acteur = Object.assign(Object.create(joueur), { stats: Object.create(joueur.stats) });
  const mods = (apt.mods = new BaseMods(acteur, joueur.mods));
  const etiquettes = apt.gemme?.etiquettes || new Set();
  const refuser = (raison) => { apt.impossible ||= raison; };

  // aptitude donnée par un soutien : elle prend le niveau de celle qu'il soutient
  let herite = null;
  if (apt.gemme?.gem && catalogue.effets[apt.gemme.cat.principal]?.soutien) {
    const source = toutes.find((a) => a !== apt && a.groupe === apt.groupe && !catalogue.effets[a.gemme?.cat?.principal]?.soutien && a.soutiens.some((s) => s.instance === apt.gemme));
    if (source) {
      herite = Math.max(source.niveau, 1);
      apt.niveau = herite;
      apt.donnees.inheritsGemLevel = true;
    }
  }

  if ((types.has(T.RequiresShield) || d.shieldAttack) && !invocation && joueur.objets['Weapon 2']?.type !== 'Shield') refuser('bouclier');
  let [f1, f2] = [0, 0];
  const grenadeArme = !invocation && types.has(T.Grenade) && types.has(T.Attack) && mods.drapeau(null, 'GrenadesUseMainHandMartialWeapon');
  if (d.shieldAttack) d.weapon2Attack = true;
  else {
    const listes = [!grenadeArme && armesDemandees(effet), ...apt.soutiens.map((s) => armesDemandees(s.effet))].filter(Boolean);
    let [d1, i1] = drapeauxArme(armes[1], listes, etiquettes);
    if (invocation && d1 == null) [d1, i1] = [ModFlag.Unarmed, INFO_TYPES.None]; // une Créature se passe de l'arme demandée
    const sansArme = grenadeArme && !joueur.objets['Weapon 1']?.arme;
    if (d1 != null && !sansArme) {
      if (d.attack || d.dotFromAttack) {
        f1 = d.unarmed ? ModFlag.Unarmed : d1;
        d.weapon1Attack = true;
        if (i1[2] && d.melee) delete d.projectile;
        else if (!i1[2] && d.projectile) delete d.melee;
      }
    } else if (sansArme || types.has(T.DualWieldOnly) || types.has(T.MainHandOnly) || d.forceMainHand || i1) refuser('main1');
    // (jamais pour une Créature : son arme convient toujours)
    if (!grenadeArme && !types.has(T.MainHandOnly) && !d.forceMainHand) {
      const [d2, i2] = drapeauxArme(armes[2], listes, etiquettes);
      if (d2 != null) {
        if (types.has(T.DualWieldRequiresDifferentTypes) && armes[1].type === armes[2].type) refuser('differentes');
        else if (d.attack || d.dotFromAttack) {
          f2 = d.unarmed ? ModFlag.Unarmed : d2;
          d.weapon2Attack = true;
        }
      } else if (!invocation && (types.has(T.DualWieldOnly) || i2)) refuser('main2');
    }
    if (d.attack) d.bothWeaponAttack = !!(d.weapon1Attack && d.weapon2Attack);
  }

  // Sols en feu et autres Sorts qui n'embrasent que par leurs flammes
  if (d.fakeHit) apt.alterationSansTouche = 'Ignite';
  const rang = () => niveauEffet(effet, apt.niveau, apt.gemme?.cat?.max);
  [apt.niveau, apt.rang] = rang();
  for (const [stat, v] of Object.entries(statsEffet(effet, apt.partie, apt.rang, apt.qualite, env.qualiteAutre))) {
    const e = v !== 0 && (apt.partie.carte?.[stat] || catalogue.carte[stat]);
    if (e?.drapeau) d[e.drapeau] = true;
    if (e?.alteration) {
      d.fakeHit = true;
      apt.alterationSansTouche = e.alteration;
    }
  }

  let fl = d.hit ? ModFlag.Hit : 0;
  if (d.attack || d.nonWeaponAttack) fl = ou(fl, ModFlag.Attack);
  else if (d.thorns) fl = ou(fl, ModFlag.Thorns);
  else fl = ou(fl, ModFlag.Cast, d.spell ? ModFlag.Spell : 0);
  if (d.melee) fl = ou(fl, ModFlag.Melee);
  else if (d.projectile) {
    fl = ou(fl, ModFlag.Projectile);
    d.chaining = true;
  }
  if (d.area) fl = ou(fl, ModFlag.Area);

  let k = d.hit ? KeywordFlag.Hit : 0;
  for (const [t, mot] of MOTS_PAR_TYPE) if (types.has(T[t])) k = ou(k, KeywordFlag[mot]);
  if (d.weapon1Attack && et(f1, ModFlag.Bow)) k = ou(k, KeywordFlag.Bow);
  if (d.brand) k = ou(k, KeywordFlag.Brand);
  if (d.arrow) k = ou(k, KeywordFlag.Arrow);
  if (d.totem) k = ou(k, KeywordFlag.Totem);
  else if (d.trap) k = ou(k, KeywordFlag.Trap);
  else if (d.mine) k = ou(k, KeywordFlag.Mine);
  else if (!types.has(T.Triggered)) d.selfCast = true;
  if (types.has(T.ThrowsTrap) || types.has(T.TriggeredByTrap)) k = ou(k, KeywordFlag.Trap);
  if (types.has(T.Attack)) k = ou(k, KeywordFlag.Attack);
  if (types.has(T.Spell) && !d.cast) k = ou(k, KeywordFlag.Spell);

  const nom = effet.nom.replace(/^Vaal /, '');
  const cfg = (apt.cfg = {
    flags: ou(fl, f1), keywordFlags: k, skillName: nom, skillId: effet.id, skillTypes: types, skillCond: {}, gemTags: etiquettes,
    baseFlags: catalogue.effets[apt.gemme?.cat?.principal]?.jeux[0]?.drapeaux || apt.effet.jeux[0].drapeaux || {},
    skillDist: env.distance, summonSkillName: invocation?.effet.nom,
  });
  if (d.weapon1Attack) apt.cfg1 = { ...cfg, flags: ou(fl, f1), skillCond: Object.assign(Object.create(cfg.skillCond), { MainHandAttack: true }) };
  if (d.weapon2Attack) apt.cfg2 = { ...cfg, flags: ou(fl, f2), skillCond: Object.assign(Object.create(cfg.skillCond), { OffHandAttack: true }) };

  if (mods.drapeau(cfg, 'DisableSkill') && !mods.drapeau(cfg, 'EnableSkill')) refuser('interdite');
  apt.niveauDonnees = { ...champs(effet.parNiveau, apt.rang), ...champs(apt.partie.niveaux, apt.rang) };
  if (apt.impossible) {
    apt.drapeaux = { disable: true };
    return;
  }

  // --- Totem : son niveau est celui de la gemme qui l'invoque (l'aptitude, ou le soutien qui la confie à un Totem)
  if (d.totem) {
    const soutien = !types.has(T.SummonsTotem) && !effet.types?.includes(T.UsedByTotem) && apt.soutiens.find((s) => s.effet.ajoute?.includes(T.UsedByTotem));
    const parent = soutien ? soutien.instance : types.has(T.SummonsTotem) ? null : apt.gemme;
    const invoque = catalogue.effets[parent?.cat?.principal] || soutien?.effet || effet;
    apt.totem = { niveau: catalogue.niveauxCreatures[(soutien ? soutien.niveau : apt.niveau) - 1] || 1, genre: effet.totem || invoque.totem || (effet.couleur === 2 || effet.couleur === 3 ? effet.couleur : 1) };
  }

  // --- soutiens
  let declencheur = null;
  for (const s of apt.soutiens) {
    fusionner(mods, s, catalogue.carte);
    if (s.effet.id === 'SupportMetaTotemSpellTotemPlayer') {
      const invoque = catalogue.effets[s.instance?.cat?.principal];
      const totems = invoque && statsEffet(invoque, invoque.jeux[0], s.rang, s.qualite, env.qualiteAutre).base_number_of_totems_allowed;
      if (totems) mods.nouveau('ActiveTotemLimit', 'BASE', totems, `Skill:${invoque.id}`);
    }
    const n = champs(s.effet.parNiveau, s.rang);
    const source = `Skill:${s.effet.id}`;
    if (n.manaMultiplier) mods.nouveau('SupportManaMultiplier', 'MORE', n.manaMultiplier, source);
    if (n.reservationMultiplier) mods.nouveau('ReservationMultiplier', 'MORE', n.reservationMultiplier, source);
    if (n.manaReservationPercent) apt.donnees.manaReservationPercent = n.manaReservationPercent;
    if (n.spiritReservationFlat) mods.nouveau('ExtraSpirit', 'BASE', n.spiritReservationFlat, source);
    if (n.cooldown) mods.nouveau('CooldownRecovery', 'BASE', n.cooldown, source);
    if (s.effet.declencheur) {
      if (declencheur) refuser('declencheurs');
      else declencheur = s;
    }
    if (!s.effet.cache) mods.nouveau('Multiplier:SupportCount', 'BASE', 1, source);
    if (n.storedUses) apt.donnees.storedUses = n.storedUses;
  }
  apt.declencheur = declencheur;

  // --- niveau et Qualité donnés par les soutiens (« +1 au Niveau des Aptitudes soutenues »)
  const base = apt.gemme?.base || { niveau: apt.niveau, qualite: apt.qualite };
  mods.nouveau('GemLevel', 'BASE', herite || base.niveau, 'Gem');
  if (base.qualite) mods.nouveau('GemQuality', 'BASE', base.qualite, 'Gem');
  if (apt.gemme?.gem && !etiquettes.has('support')) {
    const propres = new BaseMods(joueur, joueur.mods);
    for (const s of apt.soutiensGemme) fusionner(propres, s, catalogue.carte);
    propres.nouveau('Multiplier:SupportCount', 'BASE', apt.soutiensGemme.filter((s) => !s.effet.cache).length, 'Gem');
    for (const { valeur: v, mod } of propres.detail('LIST', { skillName: apt.gemme.gem.nameEn, gemTags: etiquettes }, 'SupportedGemProperty')) {
      if (v.keyword !== 'grants_active_skill') continue;
      if (v.key === 'level') apt.niveau += v.value;
      else if (v.key === 'quality') apt.qualite += v.value;
      mods.nouveau(v.key === 'level' ? 'GemSupportLevel' : 'GemSupportQuality', 'BASE', v.value, mod.source);
    }
  }
  for (const b of apt.gemme?.bonus?.detail || []) mods.nouveau(b.cle === 'level' ? 'GemGlobalLevel' : 'GemGlobalQuality', 'BASE', b.valeur, b.mod.source);

  // --- l'aptitude elle-même
  [apt.niveau, apt.rang] = rang();
  fusionner(mods, { effet, rang: apt.rang, qualite: apt.qualite, autre: env.qualiteAutre, niveauActeur: invocation && joueur.niveau }, catalogue.carte, apt.partie, mods.liste(cfg, 'ExtraSkillStat'));
  const n = (apt.niveauDonnees = { ...champs(effet.parNiveau, apt.rang), ...champs(apt.partie.niveaux, apt.rang) });
  if (apt.gemme?.conferee?.sansReservation) for (const k of Object.keys(n)) if (/Reservation(Flat|Percent)$/.test(k)) n[k] = 0;
  if (apt.gemme?.conferee?.declenchee) apt.donnees.triggered = true;
  const source = `Skill:${effet.id}`;
  if (n.reservationMultiplier) mods.nouveau('ReservationMultiplier', 'MORE', n.reservationMultiplier, source);
  apt.donnees.CritChance = n.critChance;
  if (n.damageMultiplier) mods.nouveau('Damage', 'MORE', n.damageMultiplier, source, ModFlag.Attack);
  for (const c of ['attackTime', 'attackSpeedMultiplier', 'additionalAttackTime', 'cooldown', 'storedUses']) if (n[c]) apt.donnees[c] = n[c];

  apt.modsEnPlus = mods.liste(cfg, 'ExtraSkillMod').map((v) => ({ ...copier(v.mod), source: v.mod.source || source }));
  mods.ajouterListe(apt.modsEnPlus);
  modsDesAttaquesRenforcees(mods, cfg);

  // --- phases (« Empyrée » : 1 à n)
  const cle = sansEspaces(effet.nom);
  const parProjectile = mods.somme('BASE', cfg, 'MaxStagesPerAdditionalProjectile');
  if (parProjectile) {
    const enPlus = mods.somme('BASE', cfg, 'ProjectileCount') * mods.plus(cfg, 'ProjectileCount') - 1;
    mods.nouveau(`Multiplier:${cle}MaxStages`, 'BASE', Math.floor(enPlus * parProjectile), source);
  }
  const maxPhases = mods.somme('BASE', cfg, `Multiplier:${cle}MaxStages`);
  if (maxPhases > 0) {
    d.multiStage = true;
    const phases = Math.max(env.phases?.[effet.id] || 1, 1 + mods.somme('BASE', cfg, `Multiplier:${cle}MinimumStage`));
    apt.phases = { max: maxPhases, choisies: Math.min(maxPhases, phases) };
    mods.nouveau(`Multiplier:${cle}Stage`, 'BASE', Math.min(maxPhases, phases), 'Base');
    mods.nouveau(`Multiplier:${cle}StageAfterFirst`, 'BASE', Math.min(maxPhases - 1, phases - 1), 'Base');
  }

  // --- Technique de la paume creuse : dégâts physiques selon le niveau de la gemme
  if (joueur.mods.conditions.HollowPalm && !(mods.drapeau(null, 'UseFacebreakerItemDamage') && effet.armes?.includes('One Hand Mace')) && (effet.armes?.includes('Quarterstaff') || mods.drapeau(cfg, 'UseHollowPalmDamage'))) {
    const [min, max] = catalogue.paume[apt.niveau - 1] || catalogue.paume[0];
    mods.nouveau('PhysicalMin', 'BASE', min, 'Keystone:HollowPalm', ModFlag.Attack);
    mods.nouveau('PhysicalMax', 'BASE', max, 'Keystone:HollowPalm', ModFlag.Attack);
  }

  // --- valeurs de l'aptitude
  for (const v of joueur.mods.liste(cfg, 'SkillData')) apt.donnees[v.key] = v.value;
  for (const v of mods.liste(cfg, 'SkillData')) apt.donnees[v.key] = v.value;
  separerEffetsGlobaux(apt);
}

/** Aptitude d'une Créature, appelée par l'aptitude invocation du personnage. env.joueur est alors la Créature (creatures.mjs). */
export function creerSavoir(env, effet, niveau, invocation, jeu = 0) {
  const { catalogue } = env;
  const instance = { niveau, qualite: 0, base: { niveau, qualite: 0 }, etiquettes: new Set(), cat: null };
  const apt = creerAptitude(effet, instance, invocation.soutiens, { catalogue, groupe: invocation.groupe, invocation, jeu });
  construireMods(env, apt, catalogue, []);
  Object.assign(apt.drapeaux, { minion: true, minionSkill: true, haveMinion: true });
  return apt;
}

/** « Les Attaques renforcées ont aussi… » : l'effet suit les conditions de celui qui renforce. */
function modsDesAttaquesRenforcees(mods, cfg) {
  const renforce = mods.mods.get('Empowered')?.[0];
  if (!renforce) return;
  for (const v of mods.liste(cfg, 'ExtraEmpowerMod')) {
    const m = v.mod;
    if (et(m.f || 0, renforce.f || 0) !== (m.f || 0) || !motsClesVrais(renforce.f || 0, m.k)) continue;
    const g = (renforce.g || []).map((t) => (t.type === 'GlobalEffect' ? { ...t, unscalable: v.unscalable } : { ...t }));
    mods.ajouter({ ...copier(m), g: [...(m.g || []), ...g] });
  }
}

const memesParametres = (a, b) => a.n === b.n && a.t === b.t && (a.f || 0) === (b.f || 0) && (a.k || 0) === (b.k || 0) && a.source === b.source && JSON.stringify(a.g || []) === JSON.stringify(b.g || []);

/** Sort de l'aptitude ce qu'elle donne au personnage, aux alliés ou à l'ennemi (étiquette GlobalEffect) : apt.effets. */
function separerEffetsGlobaux(apt) {
  const { mods, cfg, effet } = apt;
  for (const [nom, liste] of mods.mods) {
    const gardes = [];
    for (const m of liste) {
      const t = m.g?.find((x) => x.type === 'GlobalEffect');
      if (!t) { gardes.push(m); continue; }
      if (t.modCond && !mods.condition(t.modCond, cfg)) continue;
      if (!t.effectType) { gardes.push(m); continue; }
      const nomEffet = t.effectName || effet.nom;
      let e = apt.effets.find((x) => x.type === t.effectType && x.nom === nomEffet);
      if (!e) {
        e = {
          type: t.effectType, nom: nomEffet, pourTotem: t.allowTotemBuff, condition: t.effectCond, conditionEnnemi: t.effectEnemyCond,
          cumul: t.effectStackVar, cumulMax: t.effectStackLimit, cumulMaxVar: t.effectStackLimitVar, pasPourJoueur: t.applyNotPlayer,
          pourCreatures: t.applyMinions, allies: t.remnant && mods.drapeau(cfg, 'RemnantsAffectAllies'), mods: [],
        };
        if (m.source === `Skill:${effet.id}`) {
          e.deLAptitude = true;
          e.pasPourJoueur ||= apt.donnees.buffNotPlayer;
          e.pourCreatures ||= apt.donnees.buffMinions;
          e.pourTotem = apt.donnees.allowTotemBuff;
        }
        apt.effets.push(e);
      }
      const deja = (m.t === 'BASE' || m.t === 'INC') && e.mods.findIndex((x) => memesParametres(m, x));
      if (typeof deja === 'number' && deja >= 0) e.mods[deja] = { ...e.mods[deja], v: e.mods[deja].v + m.v };
      else e.mods.push(m);
    }
    if (gardes.length !== liste.length) {
      if (gardes.length) mods.mods.set(nom, gardes);
      else mods.mods.delete(nom);
    }
  }
}

/** Un groupe de gemmes sert-il dans cet Ensemble d'armes ? */
const utilisable = (groupe, ensemble) => !groupe.ensembles?.length || groupe.ensembles.includes(ensemble);

/**
 * Aptitudes du build, prêtes à calculer (env.aptitudes).
 * @param options { data, catalogue: data/calc/aptitudes.json, jeux: { '<groupe>:<effet>': partie }, phases: { effet: n } }
 */
export function creerAptitudes(env, build, { data, catalogue, jeux, phases, sansEffets }) {
  const { joueur } = env;
  env.copier = () => {
    const e = env.refaire();
    creerAptitudes(e, build, { data, catalogue, jeux, phases, sansEffets });
    return e;
  };
  if (sansEffets?.length) env.sansEffets = new Set(sansEffets);
  // le fichier range les effets par id, sans le répéter dans chacun
  if (!catalogue.effets.MeleeUnarmedPlayer.id) for (const [id, e] of Object.entries(catalogue.effets)) e.id = id;
  env.phases = phases;
  env.catalogue = catalogue;
  env.outils = { data };
  env.gemmesInconnues = [];
  env.qualiteAutre = joueur.mods.drapeau(null, 'GemlingQuality'); // la Qualité des gemmes donne aussi son second effet
  env.distance = joueur.mods.somme('BASE', null, 'Multiplier:enemyDistance') || undefined;
  env.classe = data.graph.classById[build.class]?.nameEn;
  armesTenues(env, catalogue, env.classe);
  const toutes = [];
  // Particules de la Barrière vertueuse : « 3 plus le nombre d'Aptitudes que vous possédez qui nécessitent cet Attribut »
  const compte = { Str: 3, Dex: 3, Int: 3 };
  const couleurs = [0, 0, 0, 0];
  // les aptitudes conférées ont leur propre groupe ; si le joueur l'a déjà écrit (pour y mettre des soutiens), c'est le sien
  const groupes = (build.skills || []).map((groupe, i) => [groupe, i]);
  const pris = new Set();
  env.conferees = aptitudesConferees(env, build, { data, catalogue });
  for (const c of env.conferees) {
    const gemme = { gemId: c.gemId, level: c.niveau, quality: 0, enabled: true, conferee: c };
    const i = groupes.findIndex(([g], n) => !pris.has(n) && g.gems[0]?.gemId === c.gemId && utilisable(g, env.ensemble));
    if (i >= 0) {
      pris.add(i);
      const [g, indice] = groupes[i];
      groupes[i] = [{ ...g, emplacement: c.emplacement, gems: [gemme, ...(c.sansSoutiens ? [] : g.gems.slice(1))] }, indice];
    } else {
      pris.add(groupes.length);
      groupes.push([{ gems: [gemme], emplacement: c.emplacement, conferee: true }, `${c.source}:${c.effet}`]);
    }
  }
  groupes.forEach(([entier, i]) => {
    if (entier.enabled === false || !utilisable(entier, env.ensemble)) return;
    // les aptitudes enchâssées dans la gemme de l'Écuyer sont les siennes, pas celles du personnage (ecuyer.mjs)
    const aLui = entier.gems[0]?.gemId === GEMME_ECUYER;
    const groupe = aLui ? { ...entier, gems: entier.gems.filter((g, k) => !k || catalogue.effets[catalogue.gemmes[g.gemId]?.principal]?.soutien) } : entier;
    const l = aptitudesDuGroupe(env, groupe, i, { data, catalogue, jeux });
    for (const a of l) a.cleGroupe = groupe.id ?? String(i); // ne change pas quand le joueur range ses groupes
    if (aLui) for (const a of l) a.groupeEcuyer = entier;
    toutes.push(...l);
    for (const inst of new Set(l.map((a) => a.gemme))) {
      if (inst.conferee) continue;
      const req = ['Str', 'Dex', 'Int'].filter((a) => inst.gem.req?.[a.toLowerCase()] > 0);
      for (const a of req) compte[a] += req.length === 1 ? 2 : 1;
    }
    for (const g of groupe.gems) {
      const e = catalogue.effets[catalogue.gemmes[g.gemId]?.principal];
      if (g.enabled !== false && e?.soutien && !e.cache) couleurs[e.couleur] = (couleurs[e.couleur] || 0) + 1;
    }
  });
  const M = joueur.mods.multiplicateurs;
  M.StrengthMoteSkillCount = compte.Str;
  M.DexterityMoteSkillCount = compte.Dex;
  M.IntelligenceMoteSkillCount = compte.Int;
  for (const [i, c] of [[1, 'Red'], [2, 'Green'], [3, 'Blue']]) M[`${c}SupportGems`] = (M[`${c}SupportGems`] || 0) + couleurs[i];
  // « si la majorité de vos Gemmes de soutien sont rouges », « si les rouges sont les plus nombreuses »
  const C = joueur.mods.conditions;
  const plus = Math.max(...couleurs.slice(1));
  for (const [i, c] of [[1, 'Red'], [2, 'Green'], [3, 'Blue']]) {
    if (couleurs[i] && couleurs[i] === plus) C[`MostNumerous${c}SocketedSupports`] = true;
    if (couleurs.every((n, j) => j === 0 || j === i || n < couleurs[i])) C[`Majority${c}SocketedSupports`] = true;
  }
  if (!toutes.length) toutes.push(creerAptitude(catalogue.effets.MeleeUnarmedPlayer, { niveau: 1, qualite: 0, base: { niveau: 1, qualite: 0 }, etiquettes: new Set(), cat: null }, [], { catalogue, groupe: -1 }));
  // celles que donne un soutien dépendent des autres : en dernier
  const deSoutien = (a) => !!catalogue.effets[a.gemme?.cat?.principal]?.soutien;
  for (const a of [...toutes.filter((x) => !deSoutien(x)), ...toutes.filter(deSoutien)]) construireMods(env, a, catalogue, toutes);
  env.aptitudes = toutes;
  const T = catalogue.types;
  const genres = (t) => new Set(toutes.filter((a) => a.types.has(t)).map((a) => a.id)).size;
  M.AmmoTypes = genres(T.CrossbowAmmoSkill);
  M.GrenadeTypes = genres(T.Grenade);
  const persistantes = toutes.filter((a) => a.types.has(T.Minion) && a.types.has(T.Persistent));
  M.PersistentMinionTypes = new Set(persistantes.map((a) => a.id)).size;
  M.PersistentUndeadMinionTypes = new Set(persistantes.filter((a) => a.types.has(T.CreatesUndeadMinion)).map((a) => a.id)).size;
  if (toutes.some((a) => a.types.has(T.CreatesCompanion))) C.HaveCompanion = true;
  // ce que l'on suppose faute de réglage, comme Path of Building : le Compagnon est là, les flammes sont ramassées
  env.hypotheses = [];
  if (C.HaveCompanion && C.CompanionInPresence === undefined) {
    C.CompanionInPresence = true;
    env.hypotheses.push({ cle: 'CompanionInPresence', valeur: true });
  }
  if (M.PurpleFlamesCount === undefined && toutes.some((a) => a.id === 'IntoTheBreachPlayer')) {
    M.PurpleFlamesCount = 10;
    env.hypotheses.push({ cle: 'PurpleFlamesCount', valeur: 10 });
  }
  return toutes;
}
