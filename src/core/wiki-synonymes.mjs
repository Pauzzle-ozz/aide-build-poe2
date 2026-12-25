// Mots de joueurs, abréviations et anglais courant -> terme officiel du jeu, pour la recherche du wiki.
// Le glossaire du jeu fournit déjà ses propres équivalences (« shock » -> Électrocution) : ne sont ici que celles qui lui manquent.
// test/wiki-recherche.test.mjs vérifie que chaque terme et chaque nom cité existe dans les données.

/** [terme officiel, mots des joueurs (séparés par des virgules), autres textes du jeu à chercher aussi]. */
export const SYNONYMES = [
  // coups et effets
  ['Touche critique', 'crit, crits, critical, criticals, coup critique, coups critiques'],
  ['Électrocution', 'choc, chocs'],
  ['Embrasement', 'enflammer, enflamme, enflammement'],
  ['Frigorification', 'refroidir'],
  ['Saignement', 'bleed, bleeds, hemorragie, saigner'],
  ["Zone d'effet", 'aoe, area of effect, area, degats de zone'],
  ['Drain de Vie', 'vol de vie, lifesteal, life steal, vampirisme'],
  ['Drain de Mana', 'vol de mana'],
  ['Effet bénéfique', 'buff, buffs'],
  ['Effet néfaste', 'debuff, debuffs'],
  ['Déclenchement', 'proc, procs'],
  ['Pénétration', 'pen, penetration, penetrate, penetrates'],
  ['Dégâts', 'dps, dmg, damage'],
  ['Dégâts sur la Durée', 'dot, dots, damage over time'],
  ['Hébétement', 'dazed'],
  // défenses et ressources
  ['Vie', 'life, hp, pv, points de vie, sante, health'],
  ["Bouclier d'énergie", 'es, bouclier magique'],
  ['Roulade', 'dodge, dodge roll, dodging, roulades'],
  ['Résistance', 'res, resist, resists, resi'],
  ['Régénération', 'regen'],
  // vitesses et temps
  ['Vitesse de Déplacement', 'ms, movespeed, move speed, movement speed, vitesse de course'],
  ["Vitesse d'Attaque", 'attack speed, atk speed'],
  ["Vitesse d'Incantation", 'cast speed, vitesse de sort, vitesse de lancement'],
  ['Temps de Recharge', 'cd, cdr, cooldown, cooldowns, temps de refroidissement', 'vitesse de recharge, cooldown'],
  // aptitudes et passifs
  ['Aptitude', 'skill, skills, competence, competences'],
  ['Gemme de soutien', 'support, supports, gemme de support, gemmes de support, support gem, support gems'],
  ['Talent charnière', 'keystone, keystones, cle de voute, cles de voute, clef de voute, clefs de voute'],
  ['Talent éminent', 'notable, notables, passif majeur'],
  ['Talent mineur', 'petit passif, petits passifs'],
  ['Créature', 'minion, minions, serviteur, serviteurs, sbire, sbires, pet, pets, familier, familiers, invocateur, summoner'],
  ['Malédiction', 'hex, hexes'],
  ['Charge de pouvoir', 'power charge, power charges'],
  ['Charge de frénésie', 'frenzy charge, frenzy charges'],
  ["Charge d'endurance", 'endurance charge, endurance charges'],
  ['Ascendance', 'ascendancy, ascendancies, sous-classe'],
  // objets : la classe d'objet se cherche aussi par son nom anglais
  ['Casque', 'heaume, heaumes, helm, helms, chapeau'],
  ['Armure de torse', 'plastron, plastrons, cuirasse, chest, chestplate, torse', 'body armour'],
  ['Bottes', 'chaussures, bottines, jambieres'],
  ['Gants', 'gantelets, gauntlets'],
  ['Bague', 'anneau, anneaux'],
  ['Amulette', 'collier, colliers, pendentif, pendentifs'],
  ['Flacon', 'potion, potions, fiole, fioles'],
  ['Châsse', 'socket, sockets, socketed, sertissage'],
  ['Boucliers', 'bouclier, shield, shields', 'pavois, targe, ecu, bocle'],
  ['Pierre de téléportation', 'waystone, waystones'],
  ['Émotion liquide', 'liquid emotion, distilled emotion, oil, oils, huile, huiles, delirium'],
  ['Instillation', 'anoint, anoints, anointment, anointed, onction, enduire'],
];

/** Abréviations de noms propres : le nom anglais d'un passif ou d'un Unique, que les joueurs citent par ses initiales. */
export const ABREVIATIONS = {
  ci: 'Chaos Inoculation',
  mom: 'Mind Over Matter',
  eb: 'Eldritch Battery',
  rt: 'Resolute Technique',
  hh: 'Headhunter',
};
