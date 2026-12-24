// Les monstres qu'un Spectre ou un Compagnon peut être (data/monstres.json) : leur nom, où les trouver et l'Esprit qu'ils
// réservent. Path of Building en donne la liste (aptitudes.lua), les fichiers du jeu les noms français. Leurs statistiques et leurs
// attaques sont avec celles des autres Créatures, dans data/calc/aptitudes.json.
import { table } from '../data/jeu/index.mjs';

/** Endroits que Path of Building nomme à sa façon : { anglais: français }. */
const LIEUX_MAISON = { 'Found in Maps': 'Cartes' };

/** Attaques de monstres : le jeu ne montre pas leurs noms, Path of Building les garde en anglais. Traduits par le projet. */
export const ATTAQUES_MAISON = {
  'Basic Attack (Fire)': 'Attaque de base (Feu)', 'Basic Attack (Cold)': 'Attaque de base (Froid)', 'Basic Attack (Lightning)': 'Attaque de base (Foudre)', 'Basic Spell': 'Sort de base', 'Basic Spell (Fire)': 'Sort de base (Feu)',
  'Basic Spell (Cold)': 'Sort de base (Froid)', 'Basic Spell (Lightning)': 'Sort de base (Foudre)', 'Basic Spell (Physical)': 'Sort de base (Physique)', 'Basic Spell (Chaos)': 'Sort de base (Chaos)',
  'Spike Burst': 'Salve de piquants', 'Spike Shrapnel': 'Éclats de piquants', 'Spike Nova': 'Nova de piquants', 'Spike Mortar': 'Mortier de piquants', 'Empowered Punch': 'Coup de poing renforcé', 'Empowered Slam': 'Fracas renforcé',
  'Empowered Headbutt': 'Coup de tête renforcé', Headbutt: 'Coup de tête', 'Head Slam': 'Fracas de la tête', 'Big Slam': 'Grand fracas', 'Overhead Slam': 'Fracas par le haut', 'Pillar Slam': 'Fracas de pilier', 'Tail Slam': 'Fracas de queue',
  'Tail Whip': 'Coup de fouet de queue', 'Tail Swipe': 'Balayage de queue', Swipe: 'Balayage', 'Left Cleave': 'Fendoir gauche', 'Right Cleave': 'Fendoir droit', 'Stab Attack': "Coup d'estoc", 'Sword Barrage': "Déluge d'épées", Dive: 'Plongeon',
  Stomp: 'Piétinement', Smite: 'Châtiment', 'Charge Impact': 'Impact de charge', 'Leap Attach': 'Bond agrippant', 'Enraged Leap Slam': 'Fracas bondissant enragé', 'Enraged Kick': 'Coup de pied enragé', 'Charged Sunder': 'Fracture chargée',
  'Ground Slash': 'Entaille du sol', 'Lightning Ground Slash': 'Entaille du sol foudroyante', Fissure: 'Fissure', 'Fissure Explosion': 'Explosion de la fissure',
  'Sonic Projectile': 'Projectile sonique', 'Sonic Pulse': 'Impulsion sonique', 'Web Projectile': 'Projectile de toile', 'Web Impact': 'Impact de toile', 'Web Ground': 'Sol de toile', Laser: 'Rayon', 'Ground Laser': 'Rayon au sol',
  'Pyramid Beam': 'Rayon de pyramide', 'Beam Impact': 'Impact du rayon', 'Omega Beam': 'Rayon oméga', 'Ice Beam': 'Rayon de glace', Vomit: 'Vomissement', 'Vomit Ground': 'Sol de vomi', 'Vomit Impact': 'Impact du vomissement',
  'Blood Spit': 'Crachat de sang', 'Blood Spit Impact': 'Impact du crachat de sang', 'Blood Spray': 'Jet de sang', 'Blood Spray Impact': 'Impact du jet de sang', 'Blood Projectile': 'Projectile de sang', 'Boiling Blood': 'Sang bouillant',
  'Goop Ball': 'Boule visqueuse', 'Goop Ball Impact': 'Impact de la boule visqueuse', 'Goop Explosion': 'Explosion visqueuse', 'Large Goop Ball': 'Grande boule visqueuse', 'Acid Spit': "Crachat d'acide", Spit: 'Crachat', 'Poison Spray': 'Jet de poison',
  'Sulphur Gas': 'Gaz de soufre', Pustule: 'Pustule', 'Pus Ground': 'Sol de pus', 'Caustic Ground': 'Sol caustique', 'Burning Ground': 'Sol enflammé', Firehose: 'Jet de feu', Flamethrower: 'Lance-flammes', 'Napalm Cannon': 'Canon à napalm',
  'Lightning Nova': 'Nova de foudre', 'Lightning Blast': 'Déflagration de foudre', 'Lightning Storm': 'Tempête de foudre', 'Spark Nova': "Nova d'étincelles", Zap: 'Décharge', 'Shock Rifle': 'Fusil électrique', Railgun: 'Canon électromagnétique',
  'Rail Gun': 'Canon électromagnétique', 'Rail Shot': 'Tir électromagnétique', Cannon: 'Canon', 'Bolt Impact': "Impact de l'éclair", 'Grenade Explosion': 'Explosion de la grenade', 'Rune Blast': 'Déflagration runique', 'Volatile Mote': 'Particule volatile',
  'Artillery Impact': "Impact d'artillerie", 'Mass Mortar': 'Mortier multiple', 'Triple Mortar': 'Triple mortier', 'Death Mortar': 'Mortier de la mort', 'Death Explosion': 'Explosion à la mort', 'Orb Charge': "Charge de l'orbe",
  'Orb Explosion': "Explosion de l'orbe", 'Orb Donut Explosion': "Explosion en anneau de l'orbe", Snowball: 'Boule de neige', 'Snowball Impact': 'Impact de la boule de neige', 'Ice Projectile': 'Projectile de glace', 'Rock Throw': 'Jet de rocher',
  'Sling Rock': 'Pierre de fronde', 'Skull Throw': 'Jet de crâne', 'Blow Dart': 'Fléchette de sarbacane', 'Large Ball Spit': 'Crachat de grosse boule', 'Small Ball Spit': 'Crachat de petite boule', 'Large Ball Impact': 'Impact de la grosse boule',
  'Small Ball Impact': 'Impact de la petite boule', 'Large Ball Flame Geyser': 'Geyser de flammes de la grosse boule', 'Summon Maggots': "Invocation d'asticots", 'Summon Minions': 'Invocation de Créatures', 'Raise Bugs': "Réveil d'insectes", Banner: 'Bannière',
};

/** Un texte par langue ; en français seulement si le jeu le traduit. */
const deuxLangues = (en, fr) => (fr && fr !== en ? { fr, en } : { fr: en, en });

/** « Backwash (Map) », « The Drowned City (Act 3) » → le nom de la zone dans les deux langues, et son acte. */
function traduireLieu(lieu, zones) {
  if (LIEUX_MAISON[lieu]) return deuxLangues('Maps', LIEUX_MAISON[lieu]);
  const [, nom, quoi = ''] = lieu.match(/^(.*?)(?: \(([^()]+)\))?$/);
  const etage = quoi.match(/^Floor (\d+)$/)?.[1];
  const acte = quoi.match(/^Act (\d+)$/)?.[1];
  const suffixe = (carte, a, e) => (acte ? ` (${a} ${acte})` : etage ? ` (${e} ${etage})` : quoi === 'Map' ? ` (${carte})` : '');
  return { fr: (zones.get(nom) || nom) + suffixe('carte', 'acte', 'étage'), en: nom + suffixe('map', 'act', 'floor') };
}

/** @param creatures { id: Créature } des monstres (aptitudes.lua) ; @returns [{ id, nom, categorie, esprit, espritCompagnon, lieux, conseille }] */
export function listerMonstres(creatures) {
  const varietes = new Map();
  const nomsFr = table('MonsterVarieties', 'French');
  table('MonsterVarieties').forEach((l, i) => varietes.set(l.Id, nomsFr[i]?.Name?.trim()));
  const zones = new Map();
  const zonesFr = table('WorldAreas', 'French');
  table('WorldAreas').forEach((l, i) => {
    if (l.Name && !zones.has(l.Name) && zonesFr[i]?.Name) zones.set(l.Name, zonesFr[i].Name.trim());
  });
  return Object.entries(creatures)
    .map(([id, c]) => ({
      id, nom: deuxLangues(c.nom, varietes.get(id)), categorie: c.categorie, esprit: c.esprit, espritCompagnon: c.espritCompagnon,
      ...(c.lieux?.length ? { lieux: c.lieux.filter((l) => !/^Design \(/.test(l)).map((l) => traduireLieu(l, zones)) } : {}), ...(c.conseille ? { conseille: c.conseille } : {}),
    }))
    .sort((a, b) => a.nom.fr.localeCompare(b.nom.fr, 'fr') || (a.id < b.id ? -1 : 1));
}
