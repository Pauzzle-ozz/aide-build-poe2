// Éditeur d'objets (page Équipement) : ce qu'on peut faire d'un objet, et ce qui irait bien dans une case vide.
// Un objet en cours de modification est une description simple (specDe) : { baseId, rarity, niveauObjet, qualite,
// implicites, mods: [{ id, valeurs }], runes… }, celle que creerObjet accepte. Rien n'est modifié sur place : chaque
// fonction rend une nouvelle description.
// Sans module Node : utilisé par le navigateur, et prêt pour les outils MCP.
import { affixesAjoutables, augmentationsPossibles, emplacementsBase, limitesAffixes, paliersBase, placesAffixes, qualiteMaxObjet, typeDefense, valeursMax } from './items-model.mjs';

const RARETE_BASE = { NORMAL: 'normal', MAGIC: 'magic', RARE: 'rare' };
export const RARETES_FABRICABLES = Object.keys(RARETE_BASE);
export const NIVEAU_OBJET_MAX = 100;

const CHAMPS = ['baseId', 'uniqueId', 'variante', 'rarity', 'nom', 'niveauObjet', 'qualite', 'chasses', 'implicites', 'mods', 'runes', 'corrompu', 'fissure', 'sanctifie', 'reflete', 'inconnues'];

/** Objet équipé → description modifiable (les propriétés copiées du jeu sont recalculées). */
export function specDe(item) {
  const s = Object.fromEntries(CHAMPS.filter((k) => item[k] != null).map((k) => [k, structuredClone(item[k])]));
  s.mods ||= [];
  if (!item.runes?.length && item.statsRunes) {
    s.statsRunes = item.statsRunes;
    s.lignesRunes = item.lignesRunes;
  }
  return s;
}

// ---------------------------------------------------------------------------------------------- Base et rareté

/** Raretés qu'une base peut avoir ici (un Flacon n'est jamais rare), dans l'ordre. */
export const raretesDeBase = (base) => (base?.raretes ? RARETES_FABRICABLES.filter((r) => base.raretes.includes(RARETE_BASE[r])) : ['NORMAL']);

/** Nouvel objet sur une base : la plus haute rareté possible, sans affixe, du niveau du personnage. */
export function nouvelObjet(base, { niveau = 1 } = {}) {
  return {
    baseId: base.id,
    rarity: raretesDeBase(base).at(-1) || 'NORMAL',
    niveauObjet: Math.min(NIVEAU_OBJET_MAX, Math.max(1, base.niveau || 1, niveau)),
    implicites: (base.implicites || []).map((id) => ({ id })),
    mods: [],
    runes: [],
  };
}

/** Garde les premiers affixes qui tiennent dans les limites de l'objet. */
function tenirDansLesLimites(o, spec) {
  const lim = limitesAffixes(o, spec);
  const n = { prefixe: 0, suffixe: 0 };
  const mods = spec.mods.filter((l) => {
    const g = o.mods.get(l.id)?.genre;
    return n[g] === undefined || ++n[g] <= (g === 'prefixe' ? lim.prefixes : lim.suffixes);
  });
  return { ...spec, mods };
}

/** Change la rareté : les affixes en trop s'en vont, le nom choisi aussi si l'objet n'est plus rare. */
export function changerRarete(o, spec, rarity) {
  return tenirDansLesLimites(o, { ...spec, rarity, nom: rarity === 'RARE' ? spec.nom : undefined });
}

/** Même affixe sur une autre base : le même mod, sinon le Palier du même niveau dans la même famille ; null s'il n'y va pas. */
function affixeSurBase(o, base, ligne) {
  const mod = o.mods.get(ligne.id);
  if (!mod) return null;
  if (mod.domaine !== base.domaine || !['prefixe', 'suffixe'].includes(mod.genre)) return ligne; // Profané, corruption…
  const pal = paliersBase(o, base);
  if (pal.has(mod.id)) return ligne;
  const famille = famillesAffixes(o, base).get(`${mod.genre}|${mod.groupe}`);
  const autre = famille?.find((m) => m.niveau <= mod.niveau) || famille?.at(-1);
  return autre ? { ...ligne, id: autre.id, valeurs: valeursMax(autre) } : null;
}

/**
 * Change la base en gardant tout ce qui peut l'être.
 * @returns { spec, retires: [identifiants des affixes qui n'existent pas sur la nouvelle base ou n'y tiennent plus] }
 */
export function changerBase(o, spec, base) {
  const raretes = raretesDeBase(base);
  const suite = {
    ...spec,
    baseId: base.id,
    rarity: raretes.includes(spec.rarity) ? spec.rarity : raretes.at(-1) || 'NORMAL',
    implicites: (base.implicites || []).map((id) => ({ id })),
    niveauObjet: spec.niveauObjet ? Math.max(spec.niveauObjet, base.niveau || 1) : spec.niveauObjet,
  };
  const gardes = new Map(spec.mods.map((l) => [l.id, affixeSurBase(o, base, l)]));
  const place = tenirDansLesLimites(o, { ...suite, mods: spec.mods.map((l) => gardes.get(l.id)).filter(Boolean) });
  const restent = new Set(place.mods.map((l) => l.id));
  place.qualite = Math.min(spec.qualite || 0, qualiteMaxObjet(o, place)) || undefined;
  place.chasses = Math.min(spec.chasses || 0, base.chassesMax || 0) || undefined;
  const possibles = new Set(augmentationsPossibles(o, base, { corrompu: !!spec.corrompu }).map((a) => a.id));
  place.runes = (spec.runes || []).filter((id) => possibles.has(id)).slice(0, base.chassesMax || 0);
  // l'effet total de runes inconnues ne vaut que pour la base du texte copié
  delete place.statsRunes;
  delete place.lignesRunes;
  return { spec: place, retires: spec.mods.map((l) => l.id).filter((id) => !gardes.get(id) || !restent.has(gardes.get(id).id)) };
}

// ---------------------------------------------------------------------------------------------- Affixes

/** Affixes possibles sur une base, rangés par famille : Map « genre|groupe » → mods, du Palier 1 (le plus fort) au dernier. */
export function famillesAffixes(o, base) {
  const g = new Map();
  for (const [id, p] of paliersBase(o, base)) {
    const m = o.mods.get(id);
    const k = `${m.genre}|${m.groupe}`;
    if (!g.has(k)) g.set(k, []);
    g.get(k)[p.palier - 1] = m;
  }
  return g;
}

// Rubriques de la liste des affixes, d'après les étiquettes du jeu : la première qui convient
const THEMES = [
  { id: 'resistances', titre: 'Résistances', etiquettes: ['resistance'] },
  { id: 'attributs', titre: 'Attributs', etiquettes: ['attribute'] },
  { id: 'aptitudes', titre: 'Aptitudes et Créatures', etiquettes: ['gem', 'minion', 'aura', 'curse', 'charm'] },
  { id: 'degats', titre: 'Dégâts, vitesse et précision', etiquettes: ['damage', 'attack', 'caster', 'speed', 'critical', 'ailment', 'physical', 'elemental'] },
  { id: 'defenses', titre: 'Vie, Mana et défenses', etiquettes: ['life', 'mana', 'energy_shield', 'armour', 'evasion'] },
];
const ORDRE_THEMES = ['utiles', 'defenses', 'resistances', 'attributs', 'degats', 'aptitudes', 'autres'];
export const TITRE_THEME = { utiles: 'Utile à votre personnage', autres: 'Autres', ...Object.fromEntries(THEMES.map((t) => [t.id, t.titre])) };
const themeDe = (mod) => THEMES.find((t) => t.etiquettes.some((e) => mod.etiquettes?.includes(e)))?.id || 'autres';

/**
 * Affixes qu'on peut encore ajouter à l'objet, un par famille : le plus haut Palier permis par son niveau.
 * @param utiles groupes d'affixes à montrer d'abord (aChercher)
 * @returns [{ theme, titre, affixes: [{ mod, palier, nombre }] }]
 */
export function choixAffixes(o, spec, genre, { utiles = [] } = {}) {
  const base = o.bases.get(spec.baseId);
  const pal = paliersBase(o, base);
  const meilleurs = new Map();
  for (const m of affixesAjoutables(o, spec, { genre, niveau: spec.niveauObjet })) {
    const vu = meilleurs.get(m.groupe);
    if (!vu || m.niveau > vu.niveau) meilleurs.set(m.groupe, m);
  }
  const par = new Map();
  for (const mod of meilleurs.values()) {
    const theme = utiles.includes(mod.groupe) ? 'utiles' : themeDe(mod);
    if (!par.has(theme)) par.set(theme, []);
    par.get(theme).push({ mod, ...pal.get(mod.id) });
  }
  par.get('utiles')?.sort((a, b) => utiles.indexOf(a.mod.groupe) - utiles.indexOf(b.mod.groupe));
  return ORDRE_THEMES.filter((t) => par.has(t)).map((t) => ({ theme: t, titre: TITRE_THEME[t], affixes: par.get(t) }));
}

/** Ajoute un affixe, au plus haut de ses valeurs. */
export const ajouterAffixe = (spec, mod) => ({ ...spec, mods: [...spec.mods, { id: mod.id, valeurs: valeursMax(mod) }] });

/** Même affixe à un autre Palier : une valeur au milieu de sa plage reste au milieu de la nouvelle. */
export function changerPalier(o, ligne, mod) {
  const avant = o.mods.get(ligne.id);
  const haut = valeursMax(mod);
  if (!ligne.valeurs || avant?.stats?.length !== mod.stats?.length) return { ...ligne, id: mod.id, valeurs: haut };
  const valeurs = mod.stats.map(([, min, max], i) => {
    const [, a, b] = avant.stats[i];
    return a === b ? haut[i] : Math.round(min + ((ligne.valeurs[i] - a) / (b - a)) * (max - min));
  });
  return { ...ligne, id: mod.id, valeurs };
}

/** Niveau d'objet qu'il faudrait pour ses affixes, s'il ne l'a pas (null : tout va bien). */
export function niveauManquant(o, spec) {
  if (!spec.niveauObjet) return null;
  const besoin = Math.max(0, ...spec.mods.map((l) => o.mods.get(l.id)).filter((m) => ['prefixe', 'suffixe'].includes(m?.genre)).map((m) => m.niveau));
  return besoin > spec.niveauObjet ? besoin : null;
}

/** Affixes en trop pour la rareté (objet importé, base changée ailleurs) : { prefixes, suffixes } au-delà de la limite. */
export function affixesEnTrop(o, spec) {
  const p = placesAffixes(o, spec);
  return { prefixes: Math.max(0, p.prefixes - p.maxPrefixes), suffixes: Math.max(0, p.suffixes - p.maxSuffixes) };
}

// ---------------------------------------------------------------------------------------------- Personnage

const ATTRIBUTS = { for: 'Str', dex: 'Dex', int: 'Int' };

/**
 * Ce qui manque au personnage pour porter un objet.
 * @param description decrireObjet() ; stats : celles du moteur de calcul (null : attributs non vérifiés)
 * @returns [{ genre: 'niveau' | 'for' | 'dex' | 'int', requis, actuel }]
 */
export function prerequisManquants(description, { niveau = 1, stats = null } = {}) {
  const out = [];
  if (description.niveauRequis > niveau) out.push({ genre: 'niveau', requis: description.niveauRequis, actuel: niveau });
  if (stats) for (const [k, requis] of Object.entries(description.attributsRequis || {})) if (requis > stats[ATTRIBUTS[k]]) out.push({ genre: k, requis, actuel: stats[ATTRIBUTS[k]] });
  return out;
}

const RESISTANCES = [['Fire', 'FireResistance'], ['Cold', 'ColdResistance'], ['Lightning', 'LightningResistance'], ['Chaos', 'ChaosResistance']];
/** Résistance qui manque pour atteindre le maximum : { FireResistance: 130… } (les éléments au maximum n'y sont pas). */
export function resistancesManquantes(stats) {
  if (!stats) return {};
  return Object.fromEntries(RESISTANCES.map(([e, g]) => [g, Math.round((stats[`${e}ResistMax`] ?? 75) - (stats[`${e}Resist`] ?? 0))]).filter(([, v]) => v > 0));
}

/**
 * Familles d'affixes à chercher d'abord sur cette base : la Vie, la Vitesse de Déplacement, puis les Résistances qui
 * manquent (les éléments avant le chaos, la plus basse d'abord). Rien de tel sur une arme : ses dégâts ne sont pas calculés.
 * @returns [{ groupe, mod (le plus fort que le niveau permet), manque }]
 */
export function aChercher(o, base, { niveau = NIVEAU_OBJET_MAX, stats = null } = {}) {
  const manque = resistancesManquantes(stats);
  const resistances = Object.keys(manque).sort((a, b) => (a === 'ChaosResistance') - (b === 'ChaosResistance') || manque[b] - manque[a]);
  const vie = stats?.ChaosInoculation ? [] : ['IncreasedLife'];
  const familles = famillesAffixes(o, base);
  return [...vie, 'MovementVelocity', ...resistances].flatMap((groupe) => {
    const mods = familles.get(`prefixe|${groupe}`) || familles.get(`suffixe|${groupe}`);
    const mod = mods?.find((m) => m.niveau <= niveau);
    return mod ? [{ groupe, mod, manque: manque[groupe] ?? null }] : [];
  });
}

// ---------------------------------------------------------------------------------------------- Bases conseillées

const defenseTotale = (b) => Object.values(b.defenses || {}).reduce((s, v) => s + (v || 0), 0);
const degatsBase = (b) => (b.arme ? ((b.arme.min + b.arme.max) / 2) * b.arme.attaquesParSeconde : 0);
const meilleure = (a, b) => (b.niveauRequis || 1) - (a.niveauRequis || 1) || degatsBase(b) - degatsBase(a) || defenseTotale(b) - defenseTotale(a);

/** Objets de récompense qu'on ne trouve pas en jouant (« Visage en or »…). */
const introuvable = (b) => b.etiquettes.includes('not_for_sale') || /Demigod/.test(b.id);

/** L'implicite d'un bijou comble-t-il un manque ? Résistances qui manquent (chacune compte), puis Vie. */
function utiliteImplicite(o, base, manque) {
  let n = 0;
  for (const id of base.implicites || []) {
    for (const [stat, , max] of o.mods.get(id)?.stats || []) {
      if (/^(base_)?maximum_life/.test(stat)) n += 1;
      // moins de préfixes ou de suffixes : à choisir en connaissance de cause, donc proposé après les autres
      if (/^local_maximum_(prefixes|suffixes)_allowed_/.test(stat)) n -= 1;
      const m = /^(?:base_)?(.*)_damage_resistance_%$/.exec(stat);
      const elements = stat === 'base_resist_all_elements_%' ? ['fire', 'cold', 'lightning'] : m ? m[1].split('_and_') : [];
      for (const e of elements) if (manque[`${e[0].toUpperCase()}${e.slice(1)}Resistance`]) n += Math.max(1, max);
    }
  }
  return n;
}

/**
 * Bases à proposer pour une case : ce que le personnage peut porter maintenant.
 *   armures et boucliers : la meilleure de chaque sorte de défense voulue ;
 *   armes : les meilleures de chaque type d'arme voulu ;
 *   Flacons : les trois meilleurs ; bijoux, ceintures, Charmes : d'abord ceux dont l'implicite comble un manque.
 * Les bases runeforgées et les objets de récompense n'y sont pas (on ne les trouve pas en jouant).
 * @param options niveau, stats (moteur, ou null), classes (classes d'objets voulues, ou null : toutes),
 *   defenses (['Armour', 'Evasion', 'Energy Shield'] voulues, ou null)
 * @returns bases, dans l'ordre à montrer
 */
export function basesConseillees(o, slot, { niveau = 1, stats = null, classes = null, defenses = null, max = 8 } = {}) {
  const voulue = (b) => {
    const t = typeDefense(b)?.split('/');
    return !t || !defenses?.length || t.every((d) => defenses.includes(d));
  };
  const portable = (b) => !stats || Object.entries(b.attributs || {}).every(([k, v]) => !v || v <= stats[ATTRIBUTS[k]]);
  const niveauOk = o.basesListe.filter((b) => !b.cachee && !b.runeforgee && !introuvable(b) && (b.niveauRequis || 1) <= niveau && (!classes || classes.includes(b.classe)) && voulue(b) && emplacementsBase(o, b).includes(slot));
  let liste = niveauOk.filter(portable);
  if (!liste.length) liste = niveauOk; // attributs trop bas pour tout : on propose quand même, la page dit ce qui manque
  const groupes = new Map();
  for (const b of liste) {
    const cle = b.defenses || b.arme || b.flacon?.vie || b.flacon?.mana || b.classe === 'Quiver' ? `${b.classe}|${typeDefense(b) || ''}` : 'bijoux';
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(b);
  }
  const manque = resistancesManquantes(stats);
  const rangs = [...groupes.entries()].map(([cle, bases]) => {
    if (cle !== 'bijoux') return bases.sort(meilleure);
    const u = new Map(bases.map((b) => [b, utiliteImplicite(o, b, manque)]));
    return bases.sort((a, b) => u.get(b) - u.get(a) || meilleure(a, b));
  });
  // la meilleure de chaque groupe, puis la suivante de chacun… (une seule par sorte de défense)
  const out = [];
  const parGroupe = [...groupes.keys()].map((k) => (k === 'bijoux' ? max : k.split('|')[1] ? 1 : groupes.size > 1 ? 2 : 3));
  for (let i = 0; i < max && out.length < max; i++) rangs.forEach((bases, g) => i < parGroupe[g] && bases[i] && out.length < max && out.push(bases[i]));
  return out;
}

/**
 * Types d'armes (ou de boucliers, selon la case) que toutes les aptitudes du build acceptent.
 * @returns classes d'objets, ou null si rien de précis n'est exigé (ou si les aptitudes ne s'accordent pas)
 */
export function armesDesAptitudes(o, build, gemsById, slot) {
  const ici = (c) => {
    const classe = o.classes.get(c);
    if (!classe) return false; // « Unarmed », « Thrown Shield » : pas des objets
    return /^Weapon 2/.test(slot) ? classe.inventaire === 'Offhand' : classe.inventaire === 'Weapon';
  };
  let classes = null;
  for (const s of build.skills || []) {
    if (s.enabled === false) continue;
    const exige = (gemsById.get(s.gems?.[0]?.gemId)?.weaponClasses || []).filter(ici);
    if (exige.length) classes = classes ? classes.filter((c) => exige.includes(c)) : exige;
  }
  return classes?.length && classes.length <= 4 ? classes : null;
}

/** L'arme principale tient-elle déjà les deux mains ? (un arc laisse sa place au Carquois) */
export function deuxMains(o, build, slot) {
  if (!/^Weapon 2/.test(slot)) return null;
  const arme = build.items?.[slot.replace('Weapon 2', 'Weapon 1')];
  const base = arme && o.bases.get(arme.baseId);
  return base?.etiquettes.includes('twohand') && base.classe !== 'Bow' ? arme : null;
}
