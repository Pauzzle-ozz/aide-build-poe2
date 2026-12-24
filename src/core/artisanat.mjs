// Recette d'un objet : ce qu'il faut (orbes, Essences, Présages…) et dans quel ordre, pour arriver à l'objet réglé dans
// l'éditeur. Sans module Node. Données : data/artisanat.json (scripts/data/artisanat.mjs).
//
// Ce que la recette suppose, et d'où ça vient (fichiers du jeu 1.0.1) :
//   - un objet Magique a 1 préfixe et 1 suffixe au plus ; un Orbe d'augmentation remplit donc le côté resté libre ;
//   - le niveau minimal d'un orbe majeur ou parfait retire les Paliers trop bas, pas les affixes eux-mêmes : un affixe
//     dont le meilleur Palier est sous ce niveau peut encore tomber. On prend donc la version la plus forte dont le
//     niveau ne dépasse pas celui de l'affixe visé ;
//   - un objet ne peut avoir qu'un Modificateur d'artisanat (Essence, Alliage, Émotion liquide) et qu'un Modificateur Profané ;
//   - le jeu ne donne pas les chances des affixes : on dit COMBIEN d'affixes différents peuvent tomber, jamais un pourcentage.
import { DOMAINES, affixesPossibles, poidsMod } from './items-logic.mjs';
import { limitesAffixes, qualiteMaxObjet } from './items-model.mjs';

const COTES = ['prefixe', 'suffixe'];
const autreCote = (c) => (c === 'prefixe' ? 'suffixe' : 'prefixe');
const MOT = { prefixe: 'préfixe', suffixe: 'suffixe' };
/** Objets d'artisanat par rôle (identifiants du jeu). « Paire » : la version sénestre (préfixes) et dextre (suffixes). */
const PRESAGES = {
  exalte: { prefixe: 'OmenOnExaltAddPrefixes', suffixe: 'OmenOnExaltAddSuffixes' },
  annulation: { prefixe: 'OmenOnAnnulRemovePrefixes', suffixe: 'OmenOnAnnulRemoveSuffixes' },
  chaos: { prefixe: 'OmenOnChaosPrefix', suffixe: 'OmenOnChaosSuffix' },
  cristallisation: { prefixe: 'OmenOnPerfectEssencePrefix', suffixe: 'OmenOnPerfectEssenceSuffix' },
  necromancie: { prefixe: 'OmenOnAbyssAddPrefixes', suffixe: 'OmenOnAbyssAddSuffixes' },
};
/** Modificateurs Profanés d'une même origine (leur identifiant la nomme) : le Présage qui les garantit. */
const LICHES = { Ulaman: 'OmenOnAbyssGuarenteeLichTypeMod1', Amanamu: 'OmenOnAbyssGuarenteeLichTypeMod2', Kurgal: 'OmenOnAbyssGuarenteeLichTypeMod3' };
const LANCEUR = ['Wand', 'Staff', 'Sceptre'];

/** Version la plus forte d'un orbe (de base, majeur, parfait) qui laisse tomber un modificateur de ce niveau. */
export function versionOrbe(o, nom, niveau) {
  return [3, 2, ''].map((k) => o.artisanat.get(`Currency${nom}${k}`)).find((x) => x && (x.modMin || 0) <= niveau) || null;
}

/** Ce qui garantit un modificateur sur cette base : [{ objet, seul (false : l'un des siens, au hasard) }]. */
export function sourcesGaranties(o, base, idMod) {
  const out = [];
  for (const objet of o.artisanatListe) {
    for (const g of objet.garantit || []) {
      if (g.mods.includes(idMod) && (g.base ? g.base === base.id : g.classes.includes(base.classe))) out.push({ objet, seul: g.mods.length === 1 });
    }
  }
  return out;
}

/** Objet d'artisanat de la même famille d'affixe, à un autre Palier : [{ objet, mod }], du Palier le plus fort au plus faible. */
function garantiesProches(o, base, mod) {
  const out = [];
  for (const objet of o.artisanatListe) {
    if (objet.genre !== 'essence') continue;
    for (const g of objet.garantit || []) {
      if (!g.classes?.includes(base.classe) || g.mods.length > 1) continue;
      const m = o.mods.get(g.mods[0]);
      if (m && m.id !== mod.id && m.groupe === mod.groupe && m.genre === mod.genre) out.push({ objet, mod: m });
    }
  }
  return out.sort((a, b) => b.mod.niveau - a.mod.niveau);
}

/** Nombre d'affixes différents (sans compter leurs Paliers) qui peuvent tomber de chaque côté : { prefixe, suffixe }. */
function compter(o, base, { niveau, familles, cotes }) {
  const n = {};
  for (const genre of cotes) n[genre] = new Set(affixesPossibles(base, o.modsListe, { genres: [genre], niveau, familles }).map((m) => m.groupe)).size;
  return n;
}

/**
 * Recette d'un objet.
 * @param spec objet de l'éditeur (items-editeur.mjs → specDe)
 * @returns {{
 *   depart?: { rarete, niveau }               l'exemplaire de la base d'où partir (null : n'importe lequel)
 *   objets: { id, nb, option?, plusieurs? }[] ce qu'il faut réunir, au minimum (tout réussi du premier coup)
 *   etapes: { cle, titre, texte, utilise: { id, option? }[], runes?, vise: idMod[], parmi?: { prefixe?, suffixe? } }[]
 *   rattrapage: { texte, utilise }[]          que faire quand un affixe non voulu tombe
 *   rapide: { texte, utilise } | null         méthode plus courte et moins précise
 *   conseils: { texte, utilise }[]
 *   alertes: { texte, mod? }[]                ce que l'artisanat ne permet pas
 * }}
 */
export function recette(o, spec) {
  const base = o.bases.get(spec.baseId);
  const r = { objets: [], etapes: [], rattrapage: [], rapide: null, conseils: [], alertes: [] };
  if (!base) return r;
  const existe = (l) => l.filter((x) => x && o.artisanat.has(x.id));
  const etape = (cle, titre, texte, { utilise = [], vise = [], ...reste } = {}) => r.etapes.push({ cle, titre, texte, utilise: existe(utilise), vise: vise.map((m) => m.id), ...reste });
  const u = (id, option) => (id ? { id, ...(option ? { option: true } : {}) } : null);

  const joyau = base.classe === 'Jewel';
  const unique = spec.rarity === 'UNIQUE';
  if (unique) etapesUnique(o, spec, base, etape, u);
  else etapesAffixes(o, spec, base, { r, etape, u, joyau, existe });
  etapesFinales(o, spec, base, { r, etape, u, joyau, unique, existe });

  // ce qu'il faut réunir, dans l'ordre où on s'en sert
  const total = new Map();
  for (const e of r.etapes) {
    for (const x of e.utilise) {
      const vu = total.get(x.id) || { id: x.id, nb: 0, option: true };
      vu.nb += x.nb || 1;
      if (!x.option) vu.option = false;
      if (x.plusieurs) vu.plusieurs = true;
      total.set(x.id, vu);
    }
  }
  r.objets = [...total.values()].map(({ option, ...x }) => (option ? { ...x, option } : x));
  return r;
}

function etapesUnique(o, spec, base, etape, u) {
  etape('base', 'Trouvez cet Unique', "Un Unique ne se fabrique pas affixe par affixe : il tombe tout fait, ou s'achète à un autre joueur.");
  // un Unique qui a sa source à lui (un Boss, une ligue…) ne sort pas d'un Orbe de chance
  const voies = o.obtention?.uniques[spec.uniqueId]?.voies;
  if (base.raretes?.includes('normal') && !base.cachee && (!voies || voies.includes('chance'))) {
    etape('chance', 'Ou tentez votre chance', "Sur la même base en Normal, cet orbe peut donner un Unique ou détruire l'objet. Avec le Présage, l'objet n'est pas détruit. Rien ne garantit que ce sera celui-ci.", { utilise: [u('CurrencyUpgradeRandomly', true), u('OmenOnChanceNotDestroy', true)], option: true });
  }
}

/** Les affixes, de la base Normale à l'objet complet. */
function etapesAffixes(o, spec, base, { r, etape, u, joyau, existe }) {
  const lignes = (spec.mods || []).map((l) => o.mods.get(l.id)).filter((m) => COTES.includes(m?.genre));
  const naturel = (m) => m.domaine === base.domaine && poidsMod(m, base.etiquettes) > 0;
  const parNiveau = (l) => [...l].sort((a, b) => b.niveau - a.niveau || a.id.localeCompare(b.id));

  const profanes = lignes.filter((m) => m.domaine === DOMAINES.profane);
  const speciaux = lignes.filter((m) => m.domaine !== DOMAINES.profane && !naturel(m));
  const naturels = parNiveau(lignes.filter((m) => m.domaine !== DOMAINES.profane && naturel(m)));
  const rare = spec.rarity === 'RARE';
  const magique = spec.rarity === 'MAGIC';
  const lim = limitesAffixes(o, spec);
  const max = { prefixe: lim.prefixes, suffixe: lim.suffixes };

  // le modificateur garanti (un seul par objet) : d'abord ceux qu'on ne peut pas obtenir autrement
  let garanti = null;
  for (const m of speciaux) {
    const source = sourcesGaranties(o, base, m.id).sort((a, b) => b.seul - a.seul)[0];
    if (!source) r.alertes.push({ mod: m.id, texte: "Aucun objet d'artisanat ne donne ce modificateur sur cette base : il faut trouver un objet qui l'a déjà." });
    else if (!rare) r.alertes.push({ mod: m.id, texte: 'Ce modificateur ne se pose que sur un objet Rare.' });
    else if (garanti) r.alertes.push({ mod: m.id, texte: "Un objet ne peut avoir qu'un seul Modificateur d'artisanat : celui-ci s'ajoute à un autre déjà choisi." });
    else garanti = { mod: m, ...source };
  }
  if (profanes.length && !rare) r.alertes.push({ mod: profanes[0].id, texte: 'Ce modificateur ne se pose que sur un objet Rare.' });
  for (const m of profanes.slice(1)) r.alertes.push({ mod: m.id, texte: "Un objet ne peut avoir qu'un seul Modificateur Profané." });
  if (rare && !garanti) {
    // à défaut, l'affixe le plus difficile qu'une Essence garantit au Palier voulu (joyau : une Émotion liquide)
    for (const m of naturels) {
      const source = sourcesGaranties(o, base, m.id).find((x) => x.seul && ['essence', 'emotion'].includes(x.objet.genre));
      if (!source) continue;
      garanti = { mod: m, ...source };
      break;
    }
  }

  // --- la base
  const niveau = Math.max(1, ...lignes.map((m) => m.niveau));
  const niveauObjet = Math.max(niveau, spec.niveauObjet || 0);
  const depart = joyau || !base.raretes?.includes('normal') ? 'Magique' : 'Normal';
  const enNormal = spec.rarity === 'NORMAL' || !lignes.length;
  etape(
    'base',
    enNormal ? 'Trouvez la base' : `Partez d'un objet ${depart} de cette base`,
    enNormal ? "N'importe quel exemplaire de cette base convient."
      : `${niveau > 1 ? `Son niveau d'objet doit être de ${niveau} au moins, sinon certains de vos affixes ne peuvent pas tomber. Il dépend du niveau de la zone où l'objet tombe. ` : ''}Gardez-en plusieurs : ${depart === 'Normal' ? 'une base Normale coûte peu' : 'un joyau Magique coûte peu'}, et le hasard décide de la suite.`,
  );
  r.depart = { rarete: enNormal ? null : depart, niveau: enNormal ? null : niveau };
  if (enNormal) return;

  // --- objet Magique : un affixe de chaque côté, les plus difficiles d'abord
  const aFaire = naturels.filter((m) => m !== garanti?.mod);
  const obtenus = [];
  const familles = () => obtenus.flatMap((m) => m.familles || []);
  const pris = (c) => obtenus.filter((m) => m.genre === c).length;
  const parmi = (cotes) => compter(o, base, { niveau: niveauObjet, familles: familles(), cotes });
  const obtenir = (m) => { obtenus.push(m); aFaire.splice(aFaire.indexOf(m), 1); };

  const premier = aFaire[0];
  if (premier) {
    const vise = [...aFaire];
    if (depart === 'Normal') {
      etape('transmutation', 'Un premier affixe', `L'objet devient Magique avec un affixe au hasard. ${vise.length > 1 ? "L'un de ceux-ci suffit" : 'Il vous faut celui-ci'} : sinon, recommencez sur une autre base Normale.`, {
        utilise: [u(versionOrbe(o, 'UpgradeToMagic', premier.niveau)?.id)], vise, parmi: parmi(COTES),
      });
    } else {
      etape('magique', 'Un premier affixe', `Choisissez un joyau Magique qui a déjà ${vise.length > 1 ? "l'un de ceux-ci" : 'celui-ci'}.`, { vise, parmi: parmi(COTES) });
    }
    obtenir(premier);
    const cote = autreCote(premier.genre);
    const second = aFaire.find((m) => m.genre === cote);
    if (second && max[cote]) {
      etape('augmentation', 'Un second affixe', `Cet orbe remplit le côté resté libre : un ${MOT[cote]} si vous avez obtenu un ${MOT[premier.genre]}. S'il ne convient pas, reprenez une autre base : c'est moins cher que de corriger un objet Rare.`, {
        utilise: [u(versionOrbe(o, 'AddModToMagic', second.niveau)?.id)], vise: aFaire.filter((m) => m.genre === cote), parmi: parmi([cote]),
      });
      obtenir(second);
    }
  }
  if (!rare) return;

  // --- objet Rare
  const essence = garanti?.objet.genre === 'essence';
  if (!premier) etape('magique', "Rendez l'objet Magique", "N'importe quel affixe convient : il servira seulement à passer à l'étape suivante.", { utilise: depart === 'Normal' ? [u('CurrencyUpgradeToMagic')] : [] });
  if (essence) {
    etape('essence', 'Un affixe garanti', "L'objet devient Rare et reçoit cet affixe à coup sûr, sans perdre les autres.", { utilise: [u(garanti.objet.id)], vise: [garanti.mod], garanti: true });
    obtenus.push(garanti.mod);
  } else {
    const suivant = aFaire[0];
    const libres = COTES.filter((c) => pris(c) < max[c]);
    etape('royal', "Rendez l'objet Rare", `Il garde ses affixes et en reçoit un de plus, au hasard.${garanti ? " S'il ne convient pas, ce n'est pas grave : l'étape suivante en retire un." : ''}`, {
      utilise: [u(versionOrbe(o, 'UpgradeMagicToRare', suivant?.niveau || 0)?.id)], vise: [...aFaire], parmi: suivant && parmi(libres),
    });
    // l'affixe garanti prend la place d'un raté : on n'en compte donc pas un de bon ici
    if (suivant && !garanti) obtenir(suivant);
  }
  if (garanti && !essence) {
    const presages = garanti.objet.genre === 'emotion' ? [] : [u(PRESAGES.cristallisation.prefixe, true), u(PRESAGES.cristallisation.suffixe, true)];
    etape(
      'garanti',
      garanti.seul ? 'Un affixe garanti' : 'Un affixe garanti, parmi quelques-uns',
      `Un modificateur au hasard est retiré, puis celui-ci est ajouté. Faites-le maintenant, tant que l'objet a un affixe raté à perdre.${presages.length ? ' Un Présage choisit le côté qui perd un affixe : sénestre pour les préfixes, dextre pour les suffixes.' : ''}`,
      { utilise: [u(garanti.objet.id), ...presages], vise: [garanti.mod], garanti: garanti.seul },
    );
    obtenus.push(garanti.mod);
  }
  if (profanes.length) {
    const m = profanes[0];
    const os = osPour(o, base, m, niveauObjet);
    if (!os) r.alertes.push({ mod: m.id, texte: 'Cette base ne peut pas être Profanée.' });
    else {
      const liche = Object.keys(LICHES).find((n) => m.id.includes(n));
      const permis = o.classes.get(base.classe)?.inventaire === 'Weapon' || ['Ring', 'Amulet'].includes(base.classe);
      etape('profane', 'Le Modificateur Profané', "L'os ajoute un modificateur caché. Au Puits des Âmes, vous le révélez et choisissez parmi ceux proposés. Faites-le tant qu'il reste une place, sinon l'objet perd un modificateur au hasard.", {
        utilise: [u(os.id), u(PRESAGES.necromancie[m.genre], true), liche && permis ? u(LICHES[liche], true) : null, u('OmenOnAbyssRerollOptions', true)], vise: [m],
      });
      obtenus.push(m);
    }
  }
  while (aFaire.length) {
    const m = aFaire.find((x) => pris(x.genre) < max[x.genre]);
    if (!m) break;
    const autre = autreCote(m.genre);
    const autreLibre = pris(autre) < max[autre];
    etape('exalte', `Un ${MOT[m.genre]} de plus`, autreLibre ? `Cet orbe ajoute un affixe au hasard. Avec le Présage, ce sera forcément un ${MOT[m.genre]}.` : `Cet orbe ajoute un affixe au hasard. Il ne reste de la place que pour un ${MOT[m.genre]}.`, {
      utilise: [u(versionOrbe(o, 'AddModToRare', m.niveau)?.id), autreLibre ? u(PRESAGES.exalte[m.genre], true) : null], vise: aFaire.filter((x) => x.genre === m.genre), parmi: parmi([m.genre]),
    });
    obtenir(m);
  }

  // --- quand le hasard ne suit pas
  const plusDur = Math.max(1, ...naturels.map((m) => m.niveau));
  r.rattrapage.push({ texte: 'Retirer un affixe raté : cet orbe en enlève un au hasard. Le Présage limite la perte aux préfixes (sénestre) ou aux suffixes (dextre). Reprenez ensuite à un Orbe exalté.', utilise: existe([u('CurrencyRemoveMod'), u(PRESAGES.annulation.prefixe), u(PRESAGES.annulation.suffixe)]) });
  r.rattrapage.push({ texte: "Ou le remplacer d'un coup : un affixe au hasard part, un autre arrive.", utilise: existe([u(versionOrbe(o, 'RerollRare', plusDur)?.id), u(PRESAGES.chaos.prefixe), u(PRESAGES.chaos.suffixe)]) });
  if (lignes.length >= 4 && !joyau) r.rattrapage.push({ texte: 'Protéger un bon affixe : à partir de 4 modificateurs, cet orbe en Fissure un au hasard : il ne partira plus.', utilise: existe([u('CurrencyFractureRare')]) });
  if (naturels.length) r.rapide = { texte: `L'objet devient Rare avec 4 affixes au hasard${joyau ? '' : ', puis chaque Orbe exalté en ajoute un'}. Utile en campagne, quand deux ou trois bons affixes suffisent.`, utilise: existe([u('CurrencyUpgradeToRare'), joyau ? null : u('CurrencyAddModToRare')]) };

  if (r.etapes.some((e) => e.utilise.some((x) => o.artisanat.get(x.id).genre === 'orbe' && /\d$/.test(x.id)))) {
    r.conseils.push({ texte: "Les orbes majeurs et parfaits évitent les Paliers trop bas. Leur version de base fonctionne aussi et se trouve plus tôt, mais des Paliers plus faibles peuvent tomber.", utilise: [] });
  }

  // une Essence donne le même affixe à un autre Palier : plus sûr, mais moins fort (ou plus)
  if (!garanti) {
    for (const m of naturels) {
      const [proche] = garantiesProches(o, base, m);
      if (!proche) continue;
      r.conseils.push({ texte: 'Plus sûr : cette Essence garantit le même affixe, à un autre Palier. Elle prend la place de l\'Orbe royal.', utilise: existe([u(proche.objet.id)]), vise: m.id, donne: proche.mod.id });
      break;
    }
  }
}

/** Os de Profanation : le plus fort qui convient à la classe, au niveau de l'objet et à celui du modificateur. */
function osPour(o, base, mod, niveauObjet) {
  return o.artisanatListe
    .filter((x) => x.genre === 'os' && x.id !== 'AbyssalBenchTicketBreach' && x.classes?.includes(base.classe) && (!x.objetMax || niveauObjet <= x.objetMax) && (x.modMin || 0) <= mod.niveau)
    .sort((a, b) => (b.modMin || 0) - (a.modMin || 0) || (b.objetMax || 0) - (a.objetMax || 0))[0];
}

/** Valeurs, qualité, Châsses et corruption : quand les affixes sont bons. */
function etapesFinales(o, spec, base, { r, etape, u, joyau, unique, existe }) {
  const varie = (m) => (m?.stats || []).some(([, a, b]) => a !== b);
  const mods = [...(spec.mods || []), ...(spec.implicites || [])].map((l) => o.mods.get(l.id)).filter((m) => m && m.genre !== 'corruption');
  const plages = unique ? (o.uniques.get(spec.uniqueId)?.mods || []).some(varie) : mods.some(varie);
  if (plages) etape('valeurs', 'De meilleures valeurs', "Cet orbe relance au hasard les valeurs de l'objet, dans leurs plages. À garder pour un objet déjà réussi.", { utilise: [u('CurrencyModValues', true)], option: true });

  const qualiteMax = qualiteMaxObjet(o, spec);
  if (qualiteMax > 0) {
    const genre = o.classes.get(base.classe)?.inventaire;
    const id = base.defenses || ['TowerShield', 'CrestShield', 'Targe', 'Buckler', 'Focus'].includes(base.classe) ? 'CurrencyArmourQuality'
      : LANCEUR.includes(base.classe) ? 'CurrencyMagicQuality' : /Flask$/.test(base.classe) ? 'CurrencyFlaskQuality' : genre === 'Weapon' ? 'CurrencyWeaponQuality' : null;
    if (id) etape('qualite', `Qualité ${spec.qualite || qualiteMax} %`, 'Il en faut plusieurs pour monter la Qualité.', { utilise: [{ id, plusieurs: true }] });
  } else if (['Ring', 'Amulet', 'Jewel'].includes(base.classe) && mods.length) {
    const catalyseur = meilleurCatalyseur(o, mods, joyau);
    if (catalyseur) r.conseils.push({ texte: "Pour aller plus loin : ce Catalyseur renforce une partie de vos affixes. L'outil ne compte pas encore ce bonus.", utilise: existe([u(catalyseur.id)]) });
  }

  const chasses = Math.max(spec.chasses || 0, spec.runes?.length || 0);
  const naturelles = base.chassesMax ? base.chasses?.split(' ').length || 0 : 0; // sans celles de la corruption
  if (chasses > 0 && !unique && naturelles > 0) {
    const aAjouter = Math.min(chasses, naturelles);
    etape('chasses', aAjouter > 1 ? `${aAjouter} Châsses d'Augmentation` : "Une Châsse d'Augmentation", `Chaque orbe ajoute une Châsse. ${aAjouter > 1 ? "Il en faut moins si l'objet en a déjà." : "Inutile si l'objet en a déjà une."}`, { utilise: [{ id: 'CurrencyAddEquipmentSocket', nb: aAjouter }] });
    if (chasses > naturelles) r.alertes.push({ texte: `L'Orbe d'artificier s'arrête à ${naturelles} Châsse${naturelles > 1 ? 's' : ''} sur cette base. Une de plus ne peut venir que de la corruption, au hasard.` });
  }
  const runes = (spec.runes || []).filter((id) => o.augmentations.has(id));
  if (runes.length) etape('runes', runes.length > 1 ? 'Placez vos Augmentations' : 'Placez votre Augmentation', 'Une Augmentation placée ne se récupère pas : elle peut seulement être remplacée.', { runes });

  if (spec.corrompu) {
    etape('corruption', 'La corruption, en tout dernier', "Le résultat est imprévisible : l'effet voulu n'est pas garanti, et l'objet peut changer. Une fois Corrompu, il ne peut presque plus être modifié.", {
      utilise: [u('CurrencyCorrupt')], vise: (spec.mods || []).map((l) => o.mods.get(l.id)).filter((m) => m?.genre === 'corruption'),
    });
  }
}

/** Catalyseur dont le type touche le plus de modificateurs de l'objet. */
function meilleurCatalyseur(o, mods, joyau) {
  let choix = null;
  let mieux = 0;
  for (const c of o.artisanatListe) {
    if (c.genre !== 'catalyseur' || /JewelQuality/.test(c.id) !== joyau) continue;
    const n = mods.filter((m) => c.etiquettes.some((e) => m.etiquettes?.includes(e))).length;
    if (n > mieux) [choix, mieux] = [c, n];
  }
  return choix;
}
