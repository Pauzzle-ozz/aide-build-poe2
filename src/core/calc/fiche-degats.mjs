// Page Dégâts : ce que le moteur a calculé pour une aptitude, dit dans l'ordre où l'on se le demande : combien, d'où ça vient,
// comment faire mieux.
//   - candidats()      les aptitudes du build qui infligent des dégâts au Toucher, partie par partie ;
//   - ficheDegats()    le chiffre, ses étapes et ce qui agit sur chacune ;
//   - hypotheses()     ce que le calcul suppose, et ce que le joueur peut changer ;
//   - essaisAide(), essaisSoutiens()…  des builds ou des réglages à peine changés ; mesurer() en donne le résultat.
// Un calcul prend quelques millisecondes : la page enchaîne les essais par petits groupes, sans jamais se figer.
// Sans module Node : utilisé par le navigateur, et prêt pour les outils MCP.
import { creerAptitudes, RAISONS } from './aptitudes.mjs';
import { cleEffets } from './aptitudes-effets.mjs';
import { calculerDegats, NON_COMPTES, TYPES } from './degats.mjs';
import { lireSource, nombre, nomGemme, signe } from './fiche.mjs';
import { changerCompteur, changerCondition, COMPTEUR_LU, COMPTEURS, CONDITIONS, ENNEMI_PAR_ID, maxCompteur, niveauEnnemi, optionsCalcul, REGLAGES_DEPART } from './hypotheses.mjs';
import { suivreLectures } from './mods.mjs';
import { rassembler } from './personnage.mjs';
import { calculer } from './stats.mjs';
import { nombreEnsembles } from '../build-model.mjs';

const INSECABLE = '\u00a0';
const pct = (v, d = 1) => `${nombre(v, d)}${INSECABLE}%`;
const pctSigne = (v, d = 1) => `${signe(v, d)}${INSECABLE}%`;
const fois = (v) => `×${INSECABLE}${nombre(v, 2)}`;
const moyenne = ([min, max]) => (min + max) / 2;

/** Types de dégâts : nom, ton (couleur de l'interface), et « Dégâts … ». */
export const TYPE_FR = {
  Physical: { nom: 'Physique', ton: 'phys', degats: 'Dégâts physiques' },
  Fire: { nom: 'Feu', ton: 'fire', degats: 'Dégâts de Feu' },
  Cold: { nom: 'Froid', ton: 'cold', degats: 'Dégâts de Froid' },
  Lightning: { nom: 'Foudre', ton: 'light', degats: 'Dégâts de Foudre' },
  Chaos: { nom: 'Chaos', ton: 'chaos', degats: 'Dégâts de Chaos' },
};
const NOM_MOD = { Damage: 'Dégâts', ElementalDamage: 'Dégâts élémentaires', ...Object.fromEntries(TYPES.map((t) => [`${t}Damage`, TYPE_FR[t].degats])) };

// ---------------------------------------------------------------------------------------------------- Calcul

const cleDe = (apt, jeu = apt.jeu) => `${apt.cleGroupe}|${apt.id}|${jeu}`;
const lireCle = (cle) => {
  const [groupe, effet, jeu] = String(cle).split('|');
  return { groupe, effet, jeu: Number(jeu) || 0 };
};

/** Prépare un build : personnage, ennemi, aptitudes. Une seule aptitude se calcule par préparation. */
function monter(build, data, calcul, { ensemble = 1, reglages, mods = [], jeux } = {}) {
  const o = optionsCalcul(reglages, build.level);
  const env = rassembler(build, data, calcul, { ensemble, niveauZone: build.level, ...o, mods: [...o.mods, ...mods] });
  creerAptitudes(env, build, { data, catalogue: calcul.aptitudes, jeux, phases: o.phases, sansEffets: o.sansEffets });
  return env;
}

/** Dégâts d'une aptitude (clé donnée par candidats()) : { env, apt, r } ou null si le build ne l'a plus. */
export function calculerCle(build, data, calcul, cle, options = {}) {
  const { groupe, effet, jeu } = lireCle(cle);
  const i = (build.skills || []).findIndex((s, n) => (s.id ?? String(n)) === groupe);
  const env = monter(build, data, calcul, { ...options, jeux: { [`${i < 0 ? groupe : i}:${effet}`]: jeu } });
  const apt = env.aptitudes.find((a) => a.cleGroupe === groupe && a.id === effet);
  if (!apt) return null;
  env.principale = apt;
  calculer(env);
  return { env, apt, r: calculerDegats(env, apt) };
}

/** Le chiffre à montrer : dégâts par seconde, ou par utilisation quand la cadence n'a pas de sens pour cette aptitude. */
export function chiffre(r) {
  if (!r || r.impossible) return { valeur: 0, parSeconde: true };
  const { stats: s, cadence: c } = r;
  // déclenchée par autre chose, on ne sait pas à quelle fréquence : le chiffre est celui d'une utilisation
  if (s.TotalDPS > 0 && !s.showAverage && !r.nonComptes.includes('declenchement')) return { valeur: s.TotalDPS, parSeconde: true };
  return { valeur: (s.AverageDamage || 0) * (c ? c.multiplicateur * c.quantite : 1), parSeconde: false };
}
/** Le chiffre seul, pour comparer deux états. */
export const mesurer = (build, data, calcul, cle, options) => chiffre(calculerCle(build, data, calcul, cle, options)?.r).valeur;

// ---------------------------------------------------------------------------------------------------- Aptitudes du build

const enFrancais = (catalogue, nom) => (nom ? catalogue.noms?.[nom] || null : null);

/** Nom d'une aptitude et de la partie calculée : « Paume meurtrière », « Onde de choc ». */
function nommer(apt, jeu, catalogue, lang) {
  const gem = apt.gemme?.gem;
  const nomEffet = lang === 'en' ? apt.effet.nom : enFrancais(catalogue, apt.effet.nom);
  const nom = gem ? nomGemme(gem, lang) : nomEffet || 'Aptitude';
  const label = apt.effet.jeux[jeu]?.nom;
  let partie = apt.effet.jeux.length > 1 ? (lang === 'en' ? label : enFrancais(catalogue, label)) : null;
  // effet secondaire d'une gemme (« Rayon de foudre » déclenché par une autre) : son nom compte aussi
  const second = gem && nomEffet && apt.effet.nom !== gem.nameEn && nomEffet !== nom ? nomEffet : null;
  if (partie === nom || partie === second) partie = null;
  return { nom, partie: [second, partie].filter(Boolean).join(', ') || null };
}

/**
 * Aptitudes du build qui infligent des dégâts au Toucher, une entrée par partie. Celles qui ne servent qu'avec un autre Ensemble
 * d'armes sont calculées avec le leur.
 * @returns [{ cle, groupe, gemme, nom, partie, ensemble, impossible (phrase ou null) }]
 */
export function candidats(build, data, calcul, { ensemble = 1, reglages, lang = 'fr' } = {}) {
  const T = calcul.aptitudes.types;
  const vues = new Map();
  const autres = [1, 2, 3].slice(0, nombreEnsembles(build, data.graph)).filter((n) => n !== ensemble);
  for (const n of [ensemble, ...autres]) {
    for (const apt of monter(build, data, calcul, { ensemble: n, reglages }).aptitudes) {
      const d = apt.drapeaux;
      if (!apt.gemme?.gem || apt.cleGroupe === undefined || d.minion || !(d.attack || d.spell || apt.types.has(T.Damage))) continue;
      apt.effet.jeux.forEach((partie, jeu) => {
        const cle = cleDe(apt, jeu);
        const deja = vues.get(cle);
        if (deja && (!deja.impossible || apt.impossible)) return;
        const f = partie.drapeaux || {};
        if (f.hit === false) return;
        vues.set(cle, { cle, groupe: apt.cleGroupe, gemme: apt.gemme.gem.id, ...nommer(apt, jeu, calcul.aptitudes, lang), ensemble: n, impossible: apt.impossible ? RAISONS[apt.impossible] || 'Cette Aptitude ne peut pas être utilisée.' : null });
      });
    }
  }
  // dans l'ordre des aptitudes du build, puis celles que donnent les objets et les passifs
  const rang = new Map((build.skills || []).map((s, i) => [s.id ?? String(i), i]));
  return [...vues.values()].sort((a, b) => (rang.get(a.groupe) ?? 99) - (rang.get(b.groupe) ?? 99));
}

// ---------------------------------------------------------------------------------------------------- Étapes

const SOURCES = {
  'Tree:PointBlank': "Distance de l'Ennemi", 'Tree:FarShot': "Distance de l'Ennemi", 'Keystone:HollowPalm': ['Hollow Palm Technique', 'Technique de la Paume vide'],
  Transfiguration: 'Transfiguration', Barrage: 'Projectiles en rafale', Grenade: 'Grenades qui explosent deux fois', 'Réarmement': 'Périls réarmés', 'Deux armes': 'Frappe avec les deux armes',
  Sceaux: 'Sceaux', 'Répétitions': 'Répétitions', 'Précision': 'Précision en surplus', 'Attaques renforcées': 'Attaques améliorées', 'Boost ancestral': 'Boost ancestral',
  'Faerie Fire': 'Feu féérique', 'Critical Weakness': 'Sensibilité aux critiques', Gem: 'Niveau de la gemme', Config: 'Vos réglages', Essai: 'Essai',
  'Effet:Shock': 'Électrocution', 'Effet:Chill': 'Frigorification', 'Effet:Freeze': 'Gel', 'Effet:ArmourBreak': 'Armure complètement Brisée', 'Effet:SacrificialZeal': 'Zèle sacrificiel',
};

/** Source d'un effet, en mots, avec de quoi y mener : { cle, nom, precision, ids | slot | gemme }. */
function origine(source, cadre) {
  const s = String(source || 'Base');
  const connu = SOURCES[s];
  if (Array.isArray(connu)) {
    const n = cadre.data.nodesByName?.get(connu[0].toLowerCase())?.[0];
    return n ? { cle: `p:${n.id}`, nom: cadre.graph.nodeLabel(n, cadre.build, cadre.lang), ids: [n.id] } : { cle: s, nom: connu[1] };
  }
  if (connu) return { cle: s, nom: connu };
  if (/^Forme:/.test(s)) return { cle: s, nom: 'Métamorphose' };
  const lu = lireSource(s, cadre);
  return lu.cle === 'base' ? { cle: 'base', nom: 'Base de tout personnage' } : lu;
}

/** Réunit des effets par source : [{ source, valeur }] → sources à montrer, la plus forte d'abord. */
function grouper(titre, liste, ecrire, cadre, total) {
  const par = new Map();
  for (const { source, valeur } of liste) {
    const lu = origine(source, cadre);
    const g = par.get(lu.cle);
    if (!g) par.set(lu.cle, { ...lu, valeur, ids: lu.ids && [...lu.ids] });
    else {
      g.valeur += valeur;
      if (lu.ids && !g.ids.includes(lu.ids[0])) g.ids.push(lu.ids[0]);
    }
  }
  const sources = [...par.values()].filter((x) => Math.abs(x.valeur) > 1e-9).sort((a, b) => Math.abs(b.valeur) - Math.abs(a.valeur));
  return sources.length ? { titre, total, sources: sources.map(({ valeur, ...x }) => ({ ...x, nb: x.ids?.length || 1, texte: ecrire(valeur) })) } : null;
}
const augmente = (v) => pctSigne(v, 2);
const davantage = (v) => `${nombre(Math.abs(v), 2)}${INSECABLE}% ${v > 0 ? 'Davantage' : 'de Moins'}`;

/** « 14 passifs, 3 objets, Brutalité I » : qui agit sur une étape, en une ligne. */
function resumer(groupes) {
  const ids = new Set();
  const slots = new Set();
  const autres = new Set();
  for (const g of groupes) for (const s of g.sources) {
    if (s.ids) s.ids.forEach((x) => ids.add(x));
    else if (s.slot) slots.add(s.slot);
    else autres.add(s.nom);
  }
  const mots = [];
  if (ids.size) mots.push(`${ids.size} passif${ids.size > 1 ? 's' : ''}`);
  if (slots.size) mots.push(`${slots.size} objet${slots.size > 1 ? 's' : ''}`);
  const noms = [...autres];
  mots.push(...noms.slice(0, 2));
  if (noms.length > 2) mots.push(`${noms.length - 2} autre${noms.length > 3 ? 's' : ''}`);
  return mots.join(', ');
}

/** Effets { valeur, mod } sans doublon : le même effet joue souvent sur les deux mains et sur plusieurs types. */
function uniques(listes) {
  const vus = new Map();
  for (const l of listes) for (const x of l || []) if (typeof x.valeur === 'number' && !vus.has(x.mod)) vus.set(x.mod, x);
  return [...vus.values()].map(({ valeur, mod }) => ({ valeur, mod, source: mod.source }));
}

/** Les mêmes effets, un groupe par nom (« Dégâts », « Dégâts de Feu »…). */
function parNom(liste, titreDe, ecrire, cadre, totalDe) {
  const noms = new Map();
  for (const x of liste) {
    const t = titreDe(x.mod.n);
    if (!noms.has(t)) noms.set(t, []);
    noms.get(t).push(x);
  }
  return [...noms].map(([t, l]) => grouper(t, l, ecrire, cadre, totalDe(l))).filter(Boolean);
}
const somme = (l) => l.reduce((s, x) => s + x.valeur, 0);
const produit = (l) => l.reduce((s, x) => s * (1 + x.valeur / 100), 1);

/** Dégâts moyens d'un coup avant l'ennemi, coups chanceux compris. */
const avantEnnemi = (x) => {
  if (!x?.inflige) return 0;
  const [min, max] = x.inflige;
  const c = x.chanceux || 0;
  return ((min + max) / 2) * (1 - c) + ((min + 2 * max) / 3) * c;
};

/** Valeur des dégâts d'une main après chaque étape. La dernière est exactement le résultat du moteur. */
function paliers({ stats: s, etapes: e }, r) {
  const types = TYPES.filter((t) => e.types[t]);
  const par = (f) => types.reduce((x, t) => x + f(t), 0);
  const c = s.CritChance / 100;
  const { cadence } = r;
  const v = {};
  // les types que l'aptitude convertit entièrement comptent dans sa base
  const donne = TYPES.filter((t) => e.types[t] || TYPES.some((x) => e.types[x] && e.conversion.table[t].vers[x] > 0));
  v.base = donne.reduce((x, t) => x + moyenne(e.base[t].propre) * e.base[t].facteur, 0);
  v.ajouts = donne.reduce((x, t) => x + moyenne(e.base[t].total), 0);
  v.conversion = par((t) => moyenne(e.conversion.apres[t]));
  v.augmentation = par((t) => moyenne(e.conversion.apres[t]) * (1 + (e.types[t].ordinaire?.augmentation || 0) / 100));
  v.davantage = par((t) => (e.types[t].ordinaire?.avant ? moyenne(e.types[t].ordinaire.avant) : moyenne(e.conversion.apres[t])));
  v.speciaux = par((t) => avantEnnemi(e.types[t].ordinaire));
  v.critique = par((t) => avantEnnemi(e.types[t].ordinaire) * (1 - c) + avantEnnemi(e.types[t].critique) * c);
  const cadenceUtile = chiffre(r).parSeconde ? cadence.parSeconde : 1;
  v.vitesse = v.critique * cadenceUtile;
  v.autres = v.vitesse * s.DpsMultiplier * cadence.quantite;
  v.toucher = (v.autres * s.HitChance) / 100;
  v.ennemi = (s.AverageDamage || 0) * cadenceUtile * s.DpsMultiplier * cadence.quantite;
  // dégâts fixes, qu'aucun effet ne change : tout est dans la base
  if (!v.base && !v.ajouts && v.speciaux) for (const k of ['base', 'ajouts', 'conversion', 'augmentation', 'davantage']) v[k] = v.speciaux;
  // rien ne vient de l'arme ni de l'aptitude (Épines) : on part de ce qui s'ajoute
  if (!v.base) v.base = v.ajouts || v.conversion;
  return v;
}

const plageTexte = ([min, max]) => (Math.round(min) === Math.round(max) ? nombre(min) : `${nombre(min)} à ${nombre(max)}`);
const parType = (f) => TYPES.map((t) => [t, f(t)]).filter(([, x]) => x && (x[0] || x[1])).map(([t, x]) => `${plageTexte(x)} ${TYPE_FR[t].nom}`).join(', ');

const conversionsDe = (de, quoi) => {
  const e = de !== 'Physical' && de !== 'Chaos';
  const noms = ['', ...(quoi === 'gain' ? [''] : []), `${de}`, ...(e ? ['Elemental'] : []), ...(de !== 'Chaos' ? ['NonChaos'] : [])];
  return [...new Set(noms)];
};
const NOMS_CONVERSION = {
  conversion: (de, vers) => conversionsDe(de).flatMap((p) => [`${p}DamageConvertTo${vers}`, `Skill${p}DamageConvertTo${vers}`]),
  gain: (de, vers) => conversionsDe(de, 'gain').flatMap((p) => [`${p}DamageAs${vers}`, `${p}DamageGainAs${vers}`, `Skill${p}DamageGainAs${vers}`]),
};

/** Construit les étapes : [{ id, titre, valeur, facteur, texte, resume, groupes, notes }]. */
function construireEtapes({ env, apt, r }, cadre) {
  const { mains, cadence } = r;
  const E = env.ennemi.mods;
  const valeurs = mains.map((x) => paliers(x, r));
  const reunir = (k) => valeurs.reduce((s, v) => s + v[k], 0) / (mains.length === 2 && !cadence.deuxMainsEnsemble ? 2 : 1);
  const attaque = !!apt.drapeaux.attack;
  const armes = !!mains[0].main;
  const actifs = TYPES.filter((t) => mains.some((x) => x.etapes.types[t]));
  const detailDegats = (quoi, crit) => mains.flatMap((x) => actifs.map((t) => x.etapes.types[t]?.[crit ? 'critique' : 'ordinaire']?.detail?.[quoi]));
  const cfgs = [...new Set([apt.cfg, ...(attaque ? [apt.cfg1, apt.cfg2] : [])].filter(Boolean))];
  const lire = (base, type, ...noms) => uniques(cfgs.map((cfg) => base.detail(type, cfg, ...noms)));
  const out = [];
  const poser = (id, titre, reste) => {
    const valeur = reunir(id);
    const avant = out.length ? out[out.length - 1].valeur : null;
    const facteur = avant ? valeur / avant : 1;
    const groupes = (reste.groupes || []).filter(Boolean);
    // une étape qui ne change rien et que rien n'explique n'est pas montrée (le jeu arrondit au passage)
    if (out.length && Math.abs(facteur - 1) < (groupes.length ? 5e-4 : 5e-3) && !reste.toujours) return;
    out.push({ id, titre, valeur, facteur: out.length ? facteur : null, texte: out.length ? fois(facteur) : nombre(valeur), resume: reste.resume ?? resumer(groupes), groupes, notes: (reste.notes || []).filter(Boolean) });
  };
  const lien = (x) => origine(x, cadre);

  // --- base
  const nomGem = nommer(apt, apt.jeu, cadre.calcul.aptitudes, cadre.lang).nom;
  const niveau = `niveau ${apt.niveau}`;
  const gemme = { cle: 'aptitude', nom: nomGem, precision: niveau, gemme: apt.gemme?.gem?.id, nb: 1 };
  const base = [];
  if (armes) {
    const sources = mains.map((x) => {
      const place = x.main === 'secondaire' ? 'Weapon 2' : 'Weapon 1';
      const lu = env.joueur.objets[place] ? lien(`Item:${place}`) : { cle: x.main, nom: 'Mains nues' };
      return { ...lu, nb: 1, texte: parType((t) => x.etapes.base[t].propre) };
    }).filter((x) => x.texte);
    if (sources.length) base.push({ titre: "Dégâts de l'arme", sources });
    base.push({ titre: "Dégâts d'Attaque de l'Aptitude", sources: [{ ...gemme, texte: pct(Math.max(...TYPES.map((t) => mains[0].etapes.base[t].facteur)) * 100) }] });
  } else base.push({ titre: "Dégâts de l'Aptitude", sources: [{ ...gemme, texte: parType((t) => mains[0].etapes.base[t].propre.map((x) => x * mains[0].etapes.base[t].facteur)) }].filter((x) => x.texte) });
  poser('base', armes ? "Base de l'arme et de l'Aptitude" : "Base de l'Aptitude", {
    groupes: base.filter((g) => g.sources.length), notes: [mains.length === 2 && (cadence.deuxMainsEnsemble ? 'Vos deux mains frappent ensemble : leurs dégâts s’additionnent.' : 'Vos deux mains frappent chacune leur tour : le chiffre est la moyenne des deux.')],
    resume: base.flatMap((g) => g.sources.map((s) => s.nom)).filter((x, i, l) => l.indexOf(x) === i).join(', '),
  });

  // --- dégâts ajoutés : minimum et maximum d'un même effet vont ensemble
  const ajouts = new Map();
  for (const { mod, valeur } of uniques(mains.flatMap((x) => TYPES.map((t) => x.etapes.base[t].detail)))) {
    const [, t, borne] = mod.n.match(/^(\w+?)(Min|Max)$/) || [];
    if (!t) continue;
    const lu = lien(mod.source);
    const cle = `${lu.cle}|${t}`;
    if (!ajouts.has(cle)) ajouts.set(cle, { ...lu, t, Min: 0, Max: 0, ids: lu.ids && [...lu.ids] });
    const a = ajouts.get(cle);
    a[borne] += valeur;
    if (lu.ids && !a.ids.includes(lu.ids[0])) a.ids.push(lu.ids[0]);
  }
  const listeAjouts = [...ajouts.values()].sort((a, b) => b.Min + b.Max - a.Min - a.Max).map(({ t, Min, Max, ...x }) => ({ ...x, cle: `${x.cle}|${t}`, nb: x.ids?.length || 1, texte: `${plageTexte([Min, Max])} ${TYPE_FR[t]?.nom || t}` }));
  const groupeAjouts = listeAjouts.length ? { titre: 'Dégâts ajoutés au Toucher', sources: listeAjouts } : null;
  if (groupeAjouts && !out[0].groupes.length) {
    out[0].groupes = [groupeAjouts];
    out[0].resume = resumer([groupeAjouts]);
  }
  poser('ajouts', 'Dégâts ajoutés', { groupes: [groupeAjouts], notes: [mains[0].etapes.base.Physical.facteur !== 1 && listeAjouts.length > 0 && `L'Aptitude en garde ${pct(mains[0].etapes.base.Physical.facteur * 100)}, comme pour la base.`] });

  // --- conversion et dégâts rajoutés sous une autre forme
  const { table, gains } = mains[0].etapes.conversion;
  const notesConversion = [];
  const effetsConversion = [];
  const effetsGain = [];
  for (const de of TYPES) for (const vers of TYPES) {
    if (de !== vers && table[de].vers[vers] > 0 && mains.some((x) => x.etapes.base[de].total[1])) {
      notesConversion.push(`${pct(table[de].vers[vers] * 100)} des ${TYPE_FR[de].degats} deviennent des ${TYPE_FR[vers].degats}.`);
      effetsConversion.push(lire(apt.mods, 'BASE', ...NOMS_CONVERSION.conversion(de, vers)));
    }
    if (gains[de][vers] > 0 && mains.some((x) => x.etapes.base[de].total[1])) effetsGain.push(lire(apt.mods, 'BASE', ...NOMS_CONVERSION.gain(de, vers)));
  }
  poser('conversion', 'Conversion et Dégâts rajoutés', {
    toujours: notesConversion.length > 0, notes: notesConversion,
    groupes: [
      grouper('Conversion', uniques(effetsConversion), (v) => pct(v), cadre),
      ...parNom(uniques(effetsGain), (n) => `Rajoutés sous forme de ${TYPE_FR[TYPES.find((t) => n.endsWith(t))]?.degats || 'Dégâts'}`, (v) => pct(v), cadre, (l) => pct(somme(l))),
    ],
  });

  // --- augmentations, puis davantage
  const titreDegats = (n) => NOM_MOD[n] || 'Dégâts';
  const incs = uniques(detailDegats('augmentation'));
  const mores = uniques(detailDegats('davantage'));
  const cleMods = new Set([...incs, ...mores].map((x) => x.mod));
  poser('augmentation', 'Augmentation des Dégâts', { groupes: parNom(incs, titreDegats, augmente, cadre, (l) => augmente(somme(l))), notes: ["Toutes les Augmentations s'additionnent entre elles, puis s'appliquent en une fois."] });
  poser('davantage', 'Davantage de Dégâts', { groupes: parNom(mores, titreDegats, davantage, cadre, (l) => fois(produit(l))), notes: ['Chaque « Davantage » multiplie le résultat à part.'] });

  // --- coups spéciaux
  const notes = [];
  for (const { stats: s } of mains.slice(0, 1)) {
    if (s.DoubleDamageChance) notes.push(`${pct(s.DoubleDamageChance)} de chances d'infliger le Double des Dégâts.`);
    if (s.TripleDamageChance) notes.push(`${pct(s.TripleDamageChance)} de chances d'infliger le Triple des Dégâts.`);
  }
  const chanceux = Math.max(0, ...actifs.map((t) => mains[0].etapes.types[t]?.ordinaire?.chanceux || 0));
  if (chanceux) notes.push(`${chanceux < 1 ? `${pct(chanceux * 100)} de vos dégâts` : 'Vos dégâts'} sont Chanceux : le jeu tire deux fois et garde le meilleur.`);
  poser('speciaux', 'Coups renforcés', { groupes: [
    grouper('Double et Triple des Dégâts', lire(apt.mods, 'BASE', 'DoubleDamageChance', 'TripleDamageChance'), (v) => pct(v), cadre),
    grouper('Boost ancestral', lire(apt.mods, 'BASE', 'FistOfWarCooldown', 'AncestralCallCooldown', 'AncestralBoostMoreDamage').filter((x) => x.mod.n === 'AncestralBoostMoreDamage'), davantage, cadre),
  ], notes });

  // --- Touches critiques
  const crits = mains.map((x) => x.etapes.critique);
  const s0 = mains[0].stats;
  const critDetail = (quoi, k) => uniques(crits.map((c) => c[quoi]?.[k]));
  const seulementCrit = (k) => uniques(detailDegats(k, true)).filter((x) => !cleMods.has(x.mod));
  poser('critique', 'Touches critiques', { groupes: [
    grouper('Chances de Touche critique', critDetail('detail', 'ajouts'), (v) => pctSigne(v, 2), cadre),
    grouper('Augmentation des chances', critDetail('detail', 'augmentation'), augmente, cadre, augmente(somme(critDetail('detail', 'augmentation')))),
    grouper('Davantage de chances', critDetail('detail', 'davantage'), davantage, cadre),
    grouper('Bonus de Dégâts critiques', critDetail('detailBonus', 'ajouts'), (v) => pctSigne(v, 0), cadre),
    grouper('Augmentation du Bonus', critDetail('detailBonus', 'augmentation'), augmente, cadre, augmente(somme(critDetail('detailBonus', 'augmentation')))),
    grouper('Davantage de Bonus', critDetail('detailBonus', 'davantage'), davantage, cadre),
    grouper('Dégâts des Touches critiques', seulementCrit('augmentation'), augmente, cadre),
    grouper('Davantage de Dégâts des Touches critiques', seulementCrit('davantage'), davantage, cadre),
  ], notes: [
    crits[0].base ? `Base ${pct(crits[0].base, 2)}, ${pct(s0.CritChance)} au final, pour ${pct((s0.CritMultiplier - 1) * 100, 0)} de dégâts en plus à chaque Touche critique.` : null,
    crits.some((c) => c.inevitables) && 'Vos Touches critiques sont inévitables : le coup est retenté jusqu’à être critique, avec un bonus de plus en plus faible.',
  ] });

  // --- vitesse
  const v = mains.map((x) => x.etapes.vitesse);
  const vDetail = (k) => uniques(v.map((x) => x.detail?.[k]));
  if (chiffre(r).parSeconde) {
    poser('vitesse', attaque ? "Vitesse d'Attaque" : "Vitesse d'incantation", { toujours: true, groupes: [
      grouper('Augmentation', vDetail('augmentation'), augmente, cadre, augmente(somme(vDetail('augmentation')))),
      grouper('Davantage et Moins', vDetail('davantage'), davantage, cadre, fois(produit(vDetail('davantage')))),
    ], notes: [
      v[0].base && `Base : ${nombre(v[0].base, 2)} par seconde. Au final : ${nombre(cadence.parSeconde, 2)}.`,
      v[0].recharge && `La Recharge est de ${nombre(v[0].recharge, 2)} s : elle peut limiter la vitesse.`,
      v[0].carreaux && Number.isFinite(v[0].carreaux) && `${nombre(v[0].carreaux, 1)} tirs à ${nombre(v[0].tir, 2)} par seconde, puis ${nombre(v[0].rechargement, 2)} s de rechargement.`,
      v[0].action && `Vitesse d'action : ${pct(v[0].action * 100, 0)}.`,
    ] });
  }

  // --- multiplicateurs de cadence, toucher, ennemi
  const repliques = lire(apt.mods, 'BASE', 'AftershockChance');
  poser('autres', 'Coups supplémentaires', { groupes: [
    grouper('Davantage de coups', uniques([cadence.detail.augmentation, cadence.detail.davantage]), davantage, cadre),
    s0.AftershockEffect > 1 && grouper('Chances de Réplique', repliques, (x) => pct(x), cadre),
  ], notes: [cadence.quantite > 1 && `${nombre(cadence.quantite)} touches à la fois.`] });
  const t = mains.map((x) => x.etapes.toucher);
  const tDetail = (k) => uniques(t.map((x) => x.detail?.[k]));
  poser('toucher', 'Chances de Toucher', { groupes: [
    grouper('Précision', tDetail('ajouts'), (x) => signe(x, 0), cadre),
    grouper('Augmentation de la Précision', tDetail('augmentation'), augmente, cadre, augmente(somme(tDetail('augmentation')))),
    grouper('Davantage de Précision', tDetail('davantage'), davantage, cadre),
  ], notes: [t[0].evasion !== undefined && `Précision ${nombre(t[0].effective)} contre ${nombre(t[0].evasion)} d'Évasion : ${pct(s0.HitChance)} de chances de Toucher.`, t[0].facteurDistance < 1 && `La distance vous en retire ${pct((1 - t[0].facteurDistance) * 100, 0)}.`] });
  const recus = actifs.map((x) => [x, mains.map((m) => m.etapes.types[x]?.ordinaire?.ennemi).find(Boolean)]).filter(([, x]) => x);
  const subis = recus.flatMap(([x]) => [lire(E, 'INC', 'DamageTaken', `${x}DamageTaken`, ...(TYPE_FR[x].ton !== 'phys' && x !== 'Chaos' ? ['ElementalDamageTaken'] : []))]);
  const subisPlus = recus.flatMap(([x]) => [lire(E, 'MORE', 'DamageTaken', `${x}DamageTaken`)]);
  const elem = (x) => x !== 'Physical' && x !== 'Chaos';
  const surResistance = recus.flatMap(([x]) => (x === 'Physical' ? [] : [lire(E, 'BASE', `${x}Resist`, ...(elem(x) ? ['ElementalResist'] : [])).filter((y) => y.source !== 'Config')]));
  const penetration = recus.flatMap(([x]) => (x === 'Physical' ? [] : [lire(apt.mods, 'BASE', `${x}Penetration`, ...(elem(x) ? ['ElementalPenetration'] : []))]));
  poser('ennemi', "Défenses de l'Ennemi", { toujours: true, resume: cadre.contre, groupes: [
    grouper("Résistances de l'Ennemi", uniques(surResistance), (x) => pctSigne(x), cadre),
    grouper('Pénétration', uniques(penetration), (x) => pct(x), cadre),
    grouper('Dégâts subis par l’Ennemi', uniques(subis), augmente, cadre),
    grouper('Davantage de Dégâts subis', uniques(subisPlus), davantage, cadre),
  ], notes: [...recus.map(([x, y]) => {
    if (x === 'Physical') return y.armure ? `Physique : ${nombre(y.armure)} d'Armure, soit ${pct(y.effective)} de Réduction.` : null;
    const suite = y.penetration ? `, ${pct(y.effective)} après Pénétration` : '';
    return y.ignoree ? `${TYPE_FR[x].nom} : Résistance ignorée.` : `${TYPE_FR[x].nom} : ${pct(y.resistance)} de Résistance${suite}.`;
  }), s0.CritChance > 0 && recus.some(([x, y]) => !y.ignoree && mains.some((m) => m.etapes.types[x]?.critique?.ennemi?.ignoree)) && 'Vos Touches critiques ignorent la Résistance.'] });
  return out;
}

// ---------------------------------------------------------------------------------------------------- Fiche

/**
 * Tout ce que montre la page pour une aptitude.
 * @param options { ensemble, reglages, lang, etapes: faux pour le chiffre et les faits seulement }
 * @returns null (l'aptitude n'est plus dans le build), ou
 *   { cle, nom, partie, gemme, impossible, chiffre: { valeur, parSeconde, texte }, faits, types, etapes, nonComptes, contre, lectures, env, apt, r }
 */
export function ficheDegats(build, data, calcul, cle, options = {}) {
  const { lang = 'fr', etapes = true } = options;
  const lu = suivreLectures(() => calculerCle(build, data, calcul, cle, options));
  if (!lu.resultat) return null;
  const { env, apt, r } = lu.resultat;
  const reglages = { ...REGLAGES_DEPART, ...options.reglages };
  const c = chiffre(r);
  const ennemi = ENNEMI_PAR_ID.get(reglages.ennemi);
  const contre = `${ennemi.contre} de niveau ${niveauEnnemi(reglages, build.level)}`;
  const cadre = { env, graph: data.graph, data, build, calcul, lang, contre };
  const out = {
    cle, ...nommer(apt, apt.jeu, calcul.aptitudes, lang), gemme: apt.gemme?.gem?.id || null, impossible: r.impossible ? RAISONS[r.impossible] || 'Cette Aptitude ne peut pas être utilisée.' : null,
    chiffre: { ...c, texte: nombre(c.valeur) }, contre, lectures: { conditions: lu.conditions, compteurs: lu.compteurs }, env, apt, r, faits: [], types: [], etapes: [], nonComptes: [],
  };
  if (r.impossible || !r.mains.length) return out;
  const { stats: s, mains } = r;
  const attaque = !!apt.drapeaux.attack;
  const plage = mains.reduce(([a, b], x) => [Math.min(a, x.stats.TotalMin), Math.max(b, x.stats.TotalMax)], [Infinity, 0]);
  out.faits = [
    c.valeur > 0 && { id: 'touche', nom: 'Une Touche', texte: plageTexte(plage) },
    s.CritChance > 0 && { id: 'critique', nom: 'Touche critique', texte: `${pct(s.CritChance)}, ${pctSigne((s.CritMultiplier - 1) * 100, 0)} de dégâts` },
    c.parSeconde && r.cadence.parSeconde > 0 && { id: 'vitesse', nom: attaque ? 'Attaques par seconde' : 'Utilisations par seconde', texte: nombre(r.cadence.parSeconde, 2) },
    attaque && s.HitChance < 100 && { id: 'toucher', nom: 'Chances de Toucher', texte: pct(s.HitChance) },
    s.Cooldown > 0 && { id: 'recharge', nom: 'Recharge', texte: `${nombre(s.Cooldown, 2)}${INSECABLE}s` },
    s.ProjectileCount > 1 && { id: 'projectiles', nom: 'Projectiles', texte: nombre(s.ProjectileCount) },
    s.ManaCost > 0 && { id: 'mana', nom: 'Coût', texte: `${nombre(s.ManaCost)} Mana` },
  ].filter(Boolean);
  const recu = TYPES.map((t) => [t, mains.reduce((x, m) => x + (m.etapes.types[t]?.ordinaire?.moyenne || 0), 0)]).filter(([, v]) => v > 0);
  const total = recu.reduce((x, [, v]) => x + v, 0);
  out.types = recu.sort((a, b) => b[1] - a[1]).map(([t, v]) => ({ type: t, ...TYPE_FR[t], part: v / total }));
  if (etapes && c.valeur > 0) out.etapes = construireEtapes({ env, apt, r }, cadre);
  out.nonComptes = r.nonComptes.map((k) => NON_COMPTES[k]).filter(Boolean);
  if (s.ProjectileCount > 1) out.nonComptes.push("Plusieurs Projectiles qui touchent le même Ennemi : le chiffre en compte un seul");
  for (const x of env.gemmesInconnues || []) {
    const gem = data.gemsById.get(x.gemme);
    if (gem) out.nonComptes.push(`« ${nomGemme(gem, lang)} » : cette gemme n'est pas encore dans le calcul`);
  }
  if (env.nonCompris.length) out.nonComptes.push('Les lignes de passifs et d’objets que le calcul ne comprend pas encore : la page Personnage les nomme');
  return out;
}

// ---------------------------------------------------------------------------------------------------- Hypothèses

/** Ce qui peut changer les dégâts de n'importe quel build, même si aucun de ses effets n'en parle. */
const TOUJOURS_UTILES = ['ennemi:Shocked', 'ennemi:ArmourFullyBroken', 'Onslaught', 'ArcaneSurge'];

/**
 * Réglages à proposer pour cette aptitude, avec l'essai qui dit s'ils comptent.
 * @returns [{ genre: 'condition' | 'compteur' | 'phases' | 'aptitude', cle, texte, actif | valeur, max, min, pas, duBuild, essai: réglages }]
 */
export function hypotheses(fiche, reglages, { lang = 'fr' } = {}) {
  const r = { ...REGLAGES_DEPART, ...reglages };
  const { env, apt, lectures, impossible } = fiche;
  if (impossible) return [];
  const out = [];
  const stats = env.joueur.stats;
  if (apt.phases?.max > 1) {
    const { max, choisies } = apt.phases;
    out.push({ genre: 'phases', cle: apt.id, texte: 'Paliers de l’Aptitude', valeur: choisies, min: 1, max, duBuild: true, essai: { ...r, phases: { ...r.phases, [apt.id]: choisies === max ? 1 : max } } });
  }
  // --- ce qui se compte
  const compteurs = new Map();
  for (const [nom, duBuild] of lectures.compteurs) {
    const cle = COMPTEUR_LU.get(nom);
    if (cle) compteurs.set(cle, compteurs.get(cle) || duBuild);
  }
  for (const cle of ['PowerCharges', 'FrenzyCharges', 'EnduranceCharges']) if (!compteurs.has(cle)) compteurs.set(cle, false);
  if (stats.MaximumRage > 0 && env.joueur.mods.condition('CanGainRage')) compteurs.set('RageStack', true);
  for (const cle of Object.keys(r.compteurs)) if (COMPTEURS[cle] && !compteurs.has(cle)) compteurs.set(cle, false);
  for (const [cle, duBuild] of compteurs) {
    const x = COMPTEURS[cle];
    const max = maxCompteur(x, stats);
    if (!(max > 0)) continue;
    const valeur = r.compteurs[cle] ?? x.depart ?? 0;
    const autre = valeur ? (x.min ?? 0) : Math.min(max, x.essai || max);
    out.push({ genre: 'compteur', cle, texte: x.texte, valeur, min: x.min ?? 0, max, pas: x.pas || 1, duBuild, essai: changerCompteur(r, cle, cle === 'enemyDistance' ? (valeur > 5 ? 2 : 7) : autre) });
  }
  // --- ce qui est vrai ou non
  const conditions = new Map();
  for (const [cle, duBuild] of lectures.conditions) if (CONDITIONS[cle]) conditions.set(cle, duBuild);
  for (const cle of [...TOUJOURS_UTILES, ...Object.keys(r.conditions)]) if (CONDITIONS[cle] && !conditions.has(cle)) conditions.set(cle, false);
  for (const [cle, duBuild] of conditions) {
    const x = CONDITIONS[cle];
    const actif = r.conditions[cle] ?? !!x.depart;
    // déjà vrai grâce au build ou à l'ennemi choisi (« Aveuglé » par une Malédiction…) : rien à régler
    const [mods, nom] = cle.startsWith('ennemi:') ? [env.ennemi.mods, cle.slice(7)] : [env.joueur.mods, cle];
    if (!actif && mods.condition(nom)) continue;
    out.push({ genre: 'condition', cle, texte: x.texte, actif, duBuild, essai: changerCondition(r, cle, !actif) });
  }
  // --- effets des autres aptitudes du build
  const coupees = new Set(r.sansEffets);
  const vues = new Set();
  for (const a of env.aptitudes) {
    const cle = cleEffets(a);
    if (a === apt || !a.gemme?.gem || vues.has(cle) || !(coupees.has(cle) || env.effetsAptitudes.some((e) => e.cle === cle))) continue;
    vues.add(cle);
    const actif = !coupees.has(cle);
    out.push({ genre: 'aptitude', cle, texte: nomGemme(a.gemme.gem, lang), gemme: a.gemme.gem.id, actif, duBuild: true, essai: { ...r, sansEffets: actif ? [...coupees, cle] : [...coupees].filter((x) => x !== cle) } });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- Ce qui aiderait le plus

const essai = (n, t, v, reste) => ({ n, t, v, source: 'Essai', ...reste });

/** Petits bonus à essayer : [{ id, texte, mods }] ou { id, texte, build }. */
export function essaisAide(fiche, build) {
  const { apt, r, impossible, types } = fiche;
  if (impossible || !(fiche.chiffre.valeur > 0)) return [];
  const attaque = !!apt.drapeaux.attack;
  const { stats: s } = r;
  const principal = types[0];
  const out = [
    { id: 'degats', texte: "10 % d'Augmentation des Dégâts", mods: [essai('Damage', 'INC', 10)] },
    fiche.chiffre.parSeconde && { id: 'vitesse', texte: attaque ? "10 % d'Augmentation de la Vitesse d'Attaque" : "10 % d'Augmentation de la Vitesse d'incantation", mods: [essai('Speed', 'INC', 10)] },
    s.CritChance > 0 && s.CritChance < 100 && { id: 'critique', texte: "10 % d'Augmentation des chances de Touche critique", mods: [essai('CritChance', 'INC', 10)] },
    s.CritChance > 0 && { id: 'bonus', texte: "10 % d'Augmentation du Bonus de Dégâts critiques", mods: [essai('CritMultiplier', 'INC', 10)] },
    attaque && s.HitChance < 100 && { id: 'precision', texte: "10 % d'Augmentation de la Précision", mods: [essai('Accuracy', 'INC', 10)] },
    principal && { id: 'rajout', texte: `10 % des Dégâts rajoutés sous forme de ${principal.degats}`, mods: [essai(`DamageGainAs${principal.type}`, 'BASE', 10)] },
    principal && principal.type !== 'Physical' && principal.type !== 'Chaos' && { id: 'penetration', texte: `Pénétration de 10 % de la Résistance ${{ Fire: 'au Feu', Cold: 'au Froid', Lightning: 'à la Foudre' }[principal.type]}`, mods: [essai(`${principal.type}Penetration`, 'BASE', 10)] },
  ];
  const i = (build.skills || []).findIndex((g, n) => (g.id ?? String(n)) === apt.cleGroupe);
  const j = i < 0 ? -1 : build.skills[i].gems.findIndex((g) => g.gemId === fiche.gemme);
  if (j >= 0 && !apt.gemme.conferee) out.push({ id: 'niveau', texte: "+1 au Niveau de l'Aptitude", build: { ...build, skills: build.skills.map((g, n) => (n !== i ? g : { ...g, gems: g.gems.map((x, k) => (k !== j ? x : { ...x, level: (x.level ?? 1) + 1 })) })) } });
  return out.filter(Boolean);
}

// ---------------------------------------------------------------------------------------------------- Gemmes de soutien

const avecGemmes = (build, i, f) => ({ ...build, skills: build.skills.map((g, n) => (n !== i ? g : { ...g, gems: f(g.gems) })) });
/** Le build avec une gemme de soutien en plus dans le groupe i (à la place de l'emplacement `place` s'il est donné). */
export const avecSoutien = (build, i, gemId, place = null) => avecGemmes(build, i, (gems) => {
  const g = { gemId, level: 1, quality: 0, enabled: true };
  return place != null && gems[place] ? gems.map((x, k) => (k === place ? g : x)) : [...gems, g];
});
/** Le build sans la gemme n° k du groupe i. */
export const sansGemme = (build, i, k) => avecGemmes(build, i, (gems) => gems.filter((_, n) => n !== k));

/**
 * Aptitude à montrer d'abord : celle du joueur qui inflige le plus de dégâts par seconde (à défaut, par utilisation).
 * @param liste candidats() ; mesures : Map(cle → { valeur, parSeconde })
 */
export function parDefaut(liste, mesures) {
  const note = (c) => {
    const m = mesures.get(c.cle);
    if (!m?.valeur) return 0;
    return m.valeur * (m.parSeconde ? 1e6 : 1) * (/^(Item|Tree|Skill):/.test(c.groupe) ? 1e-9 : 1);
  };
  return liste.filter((c) => note(c) > 0).sort((a, b) => note(b) - note(a))[0]?.cle || null;
}

/** Gain en % d'un essai, null s'il n'y a rien à comparer. */
export const gain = (avant, apres) => (avant > 0 ? (apres / avant - 1) * 100 : null);
/** « +4,1 % », ou « aucun effet ». */
export const texteGain = (g) => (g == null ? '' : Math.abs(g) < 0.05 ? 'aucun effet' : pctSigne(g, Math.abs(g) < 10 ? 1 : 0));

// ---------------------------------------------------------------------------------------------------- Comparer

/**
 * Deux fiches côte à côte : ce que chaque étape multiplie dans l'une et dans l'autre.
 * @returns { avant, apres, gain, etapes: [{ id, titre, avant, apres, gain }] } : les étapes qui changent, la plus forte d'abord
 */
export function comparerFiches(a, b) {
  const [ea, eb] = [a, b].map((f) => new Map(f.etapes.map((e) => [e.id, e])));
  const facteur = (e, base) => (e ? e.facteur ?? e.valeur : base ? 0 : 1);
  const etapes = [...new Set([...eb.keys(), ...ea.keys()])].map((id) => {
    const [x, y] = [facteur(ea.get(id), id === 'base'), facteur(eb.get(id), id === 'base')];
    return { id, titre: (eb.get(id) || ea.get(id)).titre, avant: id === 'base' ? nombre(x) : fois(x), apres: id === 'base' ? nombre(y) : fois(y), gain: gain(x, y) };
  }).filter((e) => e.avant !== e.apres).sort((x, y) => Math.abs(y.gain ?? 1e9) - Math.abs(x.gain ?? 1e9));
  return { avant: a.chiffre, apres: b.chiffre, gain: a.chiffre.parSeconde === b.chiffre.parSeconde ? gain(a.chiffre.valeur, b.chiffre.valeur) : null, etapes };
}

/** Écart de dégâts à mettre en tête des autres (« +120 (+4,1 %) Dégâts »), ou null. pourcent : le même, sans le nombre. */
export function ecartDegats(avant, apres, nom) {
  const delta = Math.round(apres) - Math.round(avant);
  if (!delta) return null;
  const g = gain(avant, apres);
  return { id: 'degats', principale: true, libelle: `Dégâts${nom ? ` (${nom})` : ''}`, delta, texte: `${signe(delta)}${g == null ? '' : ` (${texteGain(g)})`}`, pourcent: g == null ? null : texteGain(g), sens: Math.sign(delta) };
}
