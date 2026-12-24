// Aptitudes et soutiens du moteur de calcul (data/calc/aptitudes.json), tirés de Path of Building par aptitudes.lua.
import { table } from '../data/jeu/index.mjs';
import { ajouterEcuyer, nomsDesOrdres } from './ecuyer.mjs';
import { ATTAQUES_MAISON, listerMonstres } from './monstres.mjs';
import { lancerPob } from './pob-natif.mjs';

const net = (x) => (typeof x === 'number' ? Number(x.toPrecision(12)) : x);
const trier = (x) => {
  if (Array.isArray(x)) return x.map(trier);
  if (!x || typeof x !== 'object') return net(x);
  return Object.fromEntries(Object.keys(x).sort().map((k) => [k, trier(x[k])]));
};

/** Noms de parties et d'effets que le client français affiche encore en anglais ou ne montre pas, traduits par le projet. */
const PARTIES_MAISON = {
  Ambushing: 'Embuscade', Anvil: 'Enclume', Blades: 'Lames', 'Blood Ground': 'Sol de sang', 'Blood Wave': 'Vague de sang', 'Blood-Enhanced': 'Amélioré par le sang',
  'Charged Blades': 'Lames chargées', 'Crushing Vacuum': 'Vide écrasant', 'Enhanced Blades': 'Lames améliorées', 'Gas Explosion': 'Explosion de gaz', Hands: 'Mains',
  'Large Squall': 'Grande bourrasque', 'Mini Grenades': 'Mini-Grenades', 'Readied Spin': 'Tournoiement préparé', 'Sand-Enhanced': 'Amélioré par le sable', 'Small Squall': 'Petite bourrasque', Trap: 'Piège',
  'Ballista Bolt': 'Trait de baliste', "Death's Dagger": 'Dague de la mort', 'Brinerot Arc': 'Arc de Brinerot', 'Charged Bolts': 'Traits chargés', Shade: 'Ombre', 'Cloud of Vipers': 'Nuage de vipères',
  'Living Bolt (Attack)': 'Éclair vivant (Attaque)', 'Living Bolt (Spell)': 'Éclair vivant (Sort)', 'Molten Eruption': 'Éruption en fusion', 'Redblade Flare': 'Brasier de la Lame rouge', Spiritfire: 'Feu spirituel',
  // aptitudes de Créatures
  'Mace Slam': 'Fracas de masse', 'Spear Dash': 'Ruée à la lance', 'Quarterstaff Sweep': 'Balayage au bâton de combat', 'Talisman Rake': 'Râtissage au talisman', 'Cold Spell': 'Sort de Froid', 'Heal Buff': 'Soin',
  'Projectile Spell': 'Sort à Projectile', 'Minion Instability': 'Créatures instables', 'Infernal Legion': 'Légion infernale', Attack: 'Attaque', Bite: 'Morsure',
  Stormhunt: 'Traque de la tempête', Stormshroud: 'Voile de la tempête', Thorns: 'Épines', 'Catalysing Discharge': 'Décharge catalytique', 'Catalysing Discharge ()': 'Décharge catalytique', 'Volatile Sparks': 'Étincelles volatiles',
  'Coursing Current': 'Courant déferlant', 'Fan the Flames': 'Attisement des flammes', 'Mana Flare': 'Embrasement de Mana', 'Shocking Rift': 'Faille électrisante', 'Static Shocks': 'Décharges statiques',
};

/** Noms français des parties d'une aptitude (« Explosion », « Onde de choc »…), de ses effets secondaires et des Créatures : { anglais: français }. */
export function nomsFrancais(effets, creatures = {}) {
  const out = {};
  const voulus = new Set([...Object.values(effets).flatMap((e) => (e.soutien ? [] : [e.nom, ...(e.jeux || []).map((j) => j.nom)])), ...Object.values(creatures).map((c) => c.nom)].filter(Boolean));
  for (const [t, colonne] of [['GrantedEffectLabels', 'Text'], ['ActiveSkills', 'DisplayedName'], ['MonsterVarieties', 'Name']]) {
    const fr = table(t, 'French');
    table(t).forEach((l, i) => {
      const en = l[colonne];
      if (voulus.has(en) && !(en in out) && fr[i]?.[colonne]) out[en] = fr[i][colonne].trim();
    });
  }
  const maison = { ...ATTAQUES_MAISON, ...PARTIES_MAISON };
  for (const en of voulus) if (maison[en] && (out[en] || en) === en) out[en] = maison[en];
  return out;
}

/** @returns { aptitudes: data/calc/aptitudes.json, monstres: data/monstres.json } */
export function construireAptitudes() {
  const { monstres, ...r } = lancerPob('aptitudes.lua', {});
  ajouterEcuyer(r);
  const liste = listerMonstres(monstres.creatures);
  // ce que la liste dit déjà n'est pas répété avec leurs statistiques, sauf l'Esprit, dont le calcul a besoin
  for (const c of Object.values(monstres.creatures)) for (const k of ['categorie', 'lieux', 'conseille']) delete c[k];
  for (const quoi of ['creatures', 'effets', 'carte']) Object.assign(r[quoi], monstres[quoi]);
  return { aptitudes: trier({ ...r, noms: { ...nomsFrancais(r.effets, r.creatures), ...nomsDesOrdres(r) } }), monstres: liste };
}
