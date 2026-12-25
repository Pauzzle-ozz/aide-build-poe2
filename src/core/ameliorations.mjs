// Les objets Uniques qu'on peut améliorer : échanges secrets dans une Carte, Enclume de Vérisium, et quelques autres façons.
// Données : data/ameliorations.json (scripts/data/ameliorations.mjs). Sans module Node : navigateur et outils MCP.
import { VERSION_OBJET, decrireObjet } from './items-model.mjs';

/** Ce qu'il faut avoir débloqué pour qu'une recette de l'Enclume marche. joueurs : relevé par des joueurs, pas écrit par le jeu. */
const savoirTexte = (cle, savoirs, lang) => (cle === 'acte3'
  ? { texte: "Terminez la quête « Le Chercheur de Runes » de Farrow, dans l'Acte 3 : l'Enclume accepte alors les armes et les Pièces d'armure Uniques." }
  : { texte: `Débloquez la recette « ${savoirs[cle].nom[lang] || savoirs[cle].nom.fr} ». Elle se trouve dans les zones souterraines des Grandes Expéditions, que l'on ouvre avec un Journal de bord : fouillez-les jusqu'à l'annonce « Recette de Runeforgeage débloquée ».`, joueurs: true });

/** Où l'objet doit être, en un mot et en une phrase. */
export const PORTER = {
  equipe: { mot: 'Équipé', court: "L'objet doit être équipé" },
  inventaire: { mot: "Dans l'inventaire", court: "Dans l'inventaire : pas besoin de l'équiper" },
  soi: { mot: 'Sur vous', court: "Sur vous, mais on ne sait pas si l'inventaire suffit" },
};
export const ETATS = {
  sur: { mot: 'Étapes connues' },
  inconnu: { mot: 'Pas encore trouvé' },
  inactif: { mot: 'Pas encore activé' },
};
/** Classes d'objet de chaque famille de recettes. */
const ARMES = new Set(['Two Hand Sword', 'One Hand Sword', 'One Hand Mace', 'Two Hand Mace', 'Spear', 'Warstaff', 'Bow', 'Crossbow', 'Talisman', 'Dagger', 'Wand', 'Staff', 'Sceptre']);
const BIJOUX = new Set(['Amulet', 'Ring', 'Belt']);
export const familleDe = (classe) => (ARMES.has(classe) ? 'armes' : BIJOUX.has(classe) ? 'bijoux' : 'armures');

const nomDe = (x, lang) => x?.nom?.[lang] || x?.nom?.fr;

/** Les façons d'améliorer cet Unique : { facons: échanges et autres où il sert, forge: ses étapes à l'Enclume ou null } ; null s'il n'y en a pas. */
export function ameliorationsDe(o, id) {
  const d = o?.ameliorations;
  if (!d) return null;
  const facons = d.facons.filter((f) => f.entrees.some((e) => e.id === id));
  const forge = d.forges[id] || null;
  return facons.length || forge ? { facons, forge } : null;
}

/** L'objet d'une façon (entrée ou résultat), prêt à afficher : { id?, nom, icone }. */
export function objetDe(o, x, lang = 'fr') {
  const u = x.id && o.uniques.get(x.id);
  return u ? { id: u.id, nom: nomDe(u, lang), icone: u.icone || o.bases.get(u.base)?.icone } : { nom: nomDe(x, lang), icone: x.icone };
}

/** Titre d'une façon : ce qu'on obtient, ou ce qu'on échange quand on ne sait pas contre quoi. */
export function titreFacon(o, f, lang = 'fr') {
  if (f.titre) return f.titre;
  if (f.donne) return objetDe(o, f.donne, lang).nom;
  const noms = f.entrees.map((e) => objetDe(o, e, lang).nom);
  return noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0];
}

/** Ce que l'Enclume demande : [{ id, nom, icone, nombre }]. */
export const coutDe = (o, etape, lang = 'fr') => etape.avec.map(([id, nombre]) => {
  const m = o.ameliorations.materiaux[id];
  return { id, nombre, nom: nomDe(m, lang), icone: m.icone, ...(m.zone ? { zone: m.zone } : {}) };
});
/** L'insigne kalguurien que demande une étape : 1 (Medved) à 4 (Olroth). */
export const insigneDe = (o, etape) => Math.max(0, ...etape.avec.map(([id]) => o.ameliorations.materiaux[id].insigne || 0));

/** Un Unique posé sur une base, décrit comme son infobulle. */
const surBase = (o, id, base, lang) => {
  const b = o.bases.get(base);
  return decrireObjet(o, { v: VERSION_OBJET, rarity: 'UNIQUE', baseId: base, uniqueId: id, implicites: (b?.implicites || []).map((x) => ({ id: x })), mods: [], runes: [] }, lang);
};
/** « Armure : (435-580) » -> ['Armure', '(435-580)'] */
const couper = (texte) => {
  const i = texte.indexOf(':');
  return i < 0 ? [texte.trim(), ''] : [texte.slice(0, i).trim(), texte.slice(i + 1).trim()];
};

/**
 * Ce qu'une étape de l'Enclume change sur l'Unique, comme l'aperçu du jeu.
 * @returns { avant, versions: [{ id, nom, niveau: { nom, avant, apres } | null, valeurs: [{ nom, avant, apres }], gagne: [ligne], perd: [ligne] }] }
 *   avant : nom de la base de départ ; plusieurs versions : l'une d'elles, tirée au hasard ; valeurs : seulement celles qui changent
 */
export function apercuForge(o, id, etape, lang = 'fr') {
  const lire = (base) => {
    const d = surBase(o, id, base, lang);
    return { motNiveau: d.textes.niveau, niveau: o.bases.get(base).niveauRequis || 1, valeurs: new Map(d.proprietes.map((p) => couper(p.texte))), lignes: d.implicites.flatMap((x) => x.lignes) };
  };
  const a = lire(etape.de);
  const versions = etape.vers.map((v) => {
    const b = lire(v);
    const noms = [...new Set([...a.valeurs.keys(), ...b.valeurs.keys()])];
    return {
      id: v,
      nom: nomDe(o.bases.get(v), lang),
      niveau: b.niveau !== a.niveau ? { nom: a.motNiveau, avant: a.niveau, apres: b.niveau } : null,
      valeurs: noms.map((nom) => ({ nom, avant: a.valeurs.get(nom) || null, apres: b.valeurs.get(nom) || null })).filter((x) => x.avant !== x.apres),
      gagne: b.lignes.filter((l) => !a.lignes.includes(l)),
      perd: a.lignes.filter((l) => !b.lignes.includes(l)),
    };
  });
  return { avant: nomDe(o.bases.get(etape.de), lang), versions };
}

/** Ce qu'une version change, en une phrase : « Armure (435-580) → (300-400), Niveau 45 → 65, … ». */
export const versionTexte = (v) => [
  ...v.valeurs.map((x) => `${x.nom} ${x.avant || 'aucune'} → ${x.apres || 'aucune'}`),
  ...(v.niveau ? [`${v.niveau.nom} ${v.niveau.avant} → ${v.niveau.apres}`] : []),
  ...v.gagne,
  ...v.perd.map((l) => `sans « ${l} »`),
].join(', ');

/** Les étapes à l'Enclume, de la recette à débloquer jusqu'au résultat : [{ texte, joueurs? }]. */
export function marcheForge(o, etape, lang = 'fr') {
  return [
    savoirTexte(etape.savoir, o.ameliorations.savoirs, lang),
    { texte: `Réunissez ${coutDe(o, etape, lang).map((c) => `${c.nombre.toLocaleString('fr-FR')} ${c.nom}`).join(', ').replace(/, ([^,]*)$/, ' et $1')}.` },
    { texte: "Allez à l'Enclume de Vérisium : au Campement de la Clairière, à Marcheroi ou dans votre Repaire." },
    { texte: "Posez l'objet dans la fenêtre de gauche. Celle de droite montre le résultat ; cliquez sur « Forger »." },
  ];
}

/** Toutes les façons d'améliorer un Unique, en lignes de texte (outils MCP). */
export function ameliorationTexte(o, id, lang = 'fr') {
  const a = ameliorationsDe(o, id);
  if (!a) return [];
  const facons = a.facons.map((f) => {
    const recu = f.donne && f.donne.id !== id ? ` contre ${objetDe(o, f.donne, lang).nom}` : '';
    const ou = f.carte ? `, dans la Carte « ${f.carte[lang] || f.carte.fr} »` : f.lieu ? ` (${f.lieu})` : '';
    const quoi = f.genre === 'echange' ? `Échange secret${recu}${ou}` : `${titreFacon(o, f, lang)}${ou}`;
    return `${quoi}. ${f.etat === 'sur' ? `${PORTER[f.porter].court}. ${f.etapes.join(' ')} ${f.prend}` : f.texte} [${f.source === 'studio' ? 'notes de version du jeu' : 'relevé par des joueurs'}]`;
  });
  const forge = (a.forge || []).map((e) => {
    const p = apercuForge(o, id, e, lang);
    const cout = coutDe(o, e, lang).map((c) => `${c.nombre} × ${c.nom}`).join(' + ');
    return `À l'Enclume de Vérisium (objet posé dans la fenêtre, pas équipé) : ${p.avant} → ${p.versions[0].nom}, avec ${cout}${p.versions.length > 1 ? `. Une version au hasard parmi ${p.versions.length}` : ''} : ${p.versions.map(versionTexte).join(' | ')}. ${savoirTexte(e.savoir, o.ameliorations.savoirs, lang).texte}`;
  });
  return [...facons, ...forge];
}
