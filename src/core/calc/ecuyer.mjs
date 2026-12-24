// L'Écuyer du Chevalier dans le moteur de calcul : une Créature (creatures.mjs) qui porte ses propres armes et armures, et qui utilise les
// aptitudes enchâssées dans sa gemme. Path of Building ne le calcule pas : les règles viennent de sa gemme et des tables du jeu
// (scripts/calc/ecuyer.mjs). Ce que le jeu ne dit pas, et que l'on suppose :
//   - son arme inflige ses dégâts comme dans la main d'un personnage (le jeu ne réduit que ses dégâts à mains nues) ;
//   - il utilise tour à tour toutes les aptitudes enchâssées qui lui conviennent (« 20% Davantage de Dégâts pour chaque Aptitude différente »).
import { aptitudesDuGroupe, armesTenues, construireMods, creerSavoir } from './aptitudes.mjs';
import { conditionsEquipement } from './personnage.mjs';
import { ARMES_ECUYER, GEMME_ECUYER, slotEcuyer } from '../ecuyer.mjs';
import { peutEnchasser } from '../gems-logic.mjs';

export const ID_ECUYER = 'Squire';
/** Raison dite pour lui plutôt que pour le personnage (RAISONS de aptitudes.mjs). */
const POUR_LUI = { main1: 'ecuyerArme', main2: 'ecuyerMain2', bouclier: 'ecuyerBouclier', differentes: 'differentes', interdite: 'interdite', declencheurs: 'declencheurs' };

/** « +25 à chaque Attribut par Gemme Enchâssée qui requiert cet Attribut ; bonus doublé pour les Gemmes qui ne requièrent qu'un seul Attribut ». */
function attributsDesGemmes(groupe, gemsById, parGemme) {
  const out = { Str: 0, Dex: 0, Int: 0 };
  for (const g of groupe.gems) {
    const req = gemsById.get(g.gemId)?.req;
    if (g.enabled === false || !req) continue;
    const requis = ['Str', 'Dex', 'Int'].filter((a) => req[a.toLowerCase()] > 0);
    for (const a of requis) out[a] += parGemme * (requis.length === 1 ? 2 : 1);
  }
  return out;
}

/** Lui donne ses attributs, son équipement et ses règles. c : la Créature appelée ; env : celui du personnage ; apt : « Invocation d'écuyer ». */
export function equiperEcuyer(env, apt, c) {
  const { ecuyer: regles } = env.catalogue.creatures[ID_ECUYER];
  const { mods: m } = c;
  const source = `Skill:${apt.id}`;
  c.ecuyer = true;
  c.objets = { ...env.objetsEcuyer };
  // « Vous ne pouvez pas utiliser d'Aptitudes octroyées par l'Équipement »
  for (const lu of Object.values(c.objets)) m.ajouterListe(lu.mods.filter((x) => x.n !== 'ExtraSkill'));
  const deBase = regles.attributs[apt.rang ?? 0] ?? regles.attributs.at(-1);
  const gemmes = attributsDesGemmes(apt.groupeEcuyer, env.outils.data.gemsById, regles.parGemme);
  for (const a of ['Str', 'Dex', 'Int']) m.nouveau(a, 'BASE', deBase + (apt.qualite || 0) + gemmes[a], source);
  m.nouveau('ElementalResist', 'BASE', regles.resistances, source);
  // « Les Augmentations et Réductions affectant la Vie maximale de l'Écuyer s'appliquent à la place à sa Robustesse »
  const vie = m.mods.get('Life');
  if (vie) m.mods.set('Life', vie.filter((x) => x.t !== 'INC'));
  // « 20% Davantage de Dégâts pour chaque Aptitude différente utilisée au cours des 8 dernières secondes »
  m.nouveau('Damage', 'MORE', regles.parAptitude, source, 0, 0, { type: 'Multiplier', var: 'SquireSkillsUsed', actor: 'parent' });
  conditionsEquipement(c);
}

/** Pourquoi il ne peut pas utiliser cette aptitude (clé de RAISONS), ou null. */
function empechement(a, c, liste, gemsById) {
  // l'effet principal de la gemme décide pour les autres (l'explosion du « Cri infernal »)
  const principale = liste.find((x) => x.gemme === a.gemme && x.id === a.gemme.cat.principal) || a;
  if (!peutEnchasser(gemsById.get(GEMME_ECUYER), gemsById.get(principale.gemme.gem.id))) return 'ecuyerGenre';
  if (a.drapeaux.attack || a.impossible === 'main1') {
    if (!c.objets['Weapon 1']) return 'ecuyerSansArme';
    if (!ARMES_ECUYER.includes(c.objets['Weapon 1'].classe)) return 'ecuyerArme';
  }
  return a.impossible ? POUR_LUI[a.impossible] || a.impossible : null;
}

/**
 * Ses aptitudes : celles qu'on a enchâssées dans sa gemme, puis celles qu'on lui commande (ordre : id de l'effet).
 * @param lui son « env » (creatures.mjs, preparer) ; jeux : { '<effet>': partie à calculer }
 */
export function aptitudesEcuyer(env, lui, apt, jeux = {}) {
  const { catalogue, outils: { data } } = env;
  const c = lui.joueur;
  lui.cles = new Set();
  lui.phases = env.phases;
  const nues = c.armes;
  const armes = armesTenues(lui, catalogue, 'Warrior');
  for (const [n, a] of Object.entries(armes)) if (a?.source === `Item:Weapon ${n}`) a.source = `Item:${slotEcuyer(`Weapon ${n}`)}`;
  if (!c.objets['Weapon 1']) armes[1] = nues[1];
  const liste = aptitudesDuGroupe(lui, apt.groupeEcuyer, apt.groupe, { data, catalogue, jeux: Object.fromEntries(Object.entries(jeux).map(([id, j]) => [`${apt.groupe}:${id}`, j])) })
    .filter((a) => a.gemme.gem.id !== GEMME_ECUYER);
  for (const a of liste) {
    a.cleGroupe = apt.cleGroupe;
    construireMods(lui, a, catalogue, liste);
    const raison = empechement(a, c, liste, data.gemsById);
    if (raison) {
      a.impossible = raison;
      a.drapeaux = { ...a.drapeaux, disable: true };
    }
  }
  for (const id of catalogue.creatures[ID_ECUYER].savoirs) {
    const a = creerSavoir(lui, catalogue.effets[id], apt.niveau, apt, jeux[id] || 0);
    if (a.drapeaux.attack && !c.objets['Weapon 1']) a.impossible = 'ecuyerSansArme';
    liste.push(Object.assign(a, { ordre: id, cleGroupe: apt.cleGroupe }));
  }
  return liste;
}

/** Combien d'aptitudes on peut lui commander (Repositionnement rapide, Rempart renforcé, Cri fervent). */
export const ordresDeLEcuyer = ({ catalogue }) => {
  const d = catalogue.creatures[ID_ECUYER];
  return d.savoirs.length + d.ecuyer.sansDegats.length;
};

/** Aptitudes enchâssées qu'il peut utiliser, sans compter deux fois la même : c'est ce que suppose « Aptitudes différentes utilisées ». */
export const nombreAptitudes = (liste) => new Set(liste.filter((a) => !a.ordre && !a.impossible && !a.donnees.triggered).map((a) => a.gemme.gem.id)).size;
