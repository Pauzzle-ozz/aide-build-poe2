// « Comment l'obtenir » : les façons d'obtenir un objet du wiki, en phrases prêtes à afficher.
// Données : data/obtention.json (scripts/data/obtention.mjs). Sans module Node : navigateur et outils MCP.
const n = (nb, mot) => `${nb} ${mot}${nb > 1 ? 's' : ''}`;
const liste = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : l[0] || '');
const BRUTES = { aptitude: "Gemme d'aptitude brute", soutien: 'Gemme de soutien brute', esprit: "Gemme d'esprit brute" };
/** Façons d'obtenir qui valent pour presque tout. */
const ORDINAIRES = new Set(['hasard', 'uniqueHasard']);
/** Au-delà, les objets qui donnent une aptitude ne sont plus tous nommés. */
const MAX_LIENS = 8;

/**
 * @param data { objets, graph } : index des objets (indexerObjets10, avec `obtention`) et arbre
 * @param genre 'artisanat' | 'augmentations' | 'gemmes' | 'uniques' | 'bases'
 * @returns null si l'objet n'a pas de fiche, sinon { voies, sert }
 *   voie : { texte, precision?, ordinaire?, joueurs?, suite?: { genre, id } (fiche qui donne les étapes), liens?: [{ genre, id, nom, icone, nombre? }], inscriptions?: [nom], donne?: lien, reste? }
 *     ordinaire : tombe au hasard, comme le reste ; joueurs : relevé par des joueurs, pas écrit par le jeu ; donne : ce qu'on obtient des liens (reforgeage)
 *   sert : lien vers ce que donnent trois exemplaires, 'hasard' (un autre du même genre), ou null
 */
export function obtention({ objets: o, graph }, genre, id, lang = 'fr') {
  const d = o?.obtention;
  if (!d) return null;
  const de = (x) => x?.nom?.[lang] || x?.nom?.fr;
  const index = { artisanat: o.artisanat, augmentations: o.augmentations, bases: o.bases, uniques: o.uniques };
  const lien = (g, i, plus) => {
    const x = index[g].get(i);
    return x ? { genre: g, id: i, nom: de(x), icone: x.icone, ...plus } : null;
  };
  const soi = index[genre] && lien(genre, id);
  if (index[genre] && !soi) return null;
  const base = genre === 'bases' && o.bases.get(id);
  const fiche = d[genre]?.[id] || (base && !base.runeforgee ? { voies: ['hasard'] } : null);
  if (!fiche) return null;

  const phrase = (v) => {
    if (typeof v === 'string') {
      const s = d.sources[v];
      return { texte: s.texte, ...(s.joueurs ? { joueurs: true } : {}), ...(ORDINAIRES.has(v) ? { ordinaire: true } : {}) };
    }
    if (v.reforge) return { texte: "À l'Établi de reforgeage, avec trois exemplaires identiques :", liens: [lien(genre, v.reforge, { nombre: 3 })], donne: { ...soi, nombre: 1 } };
    if (v.inscriptions) {
      const inscriptions = v.inscriptions.map((c) => d.inscriptions[c]);
      const forme = `Forme runique à ${n(inscriptions.length, 'Inscription')}`;
      if (v.parmi) return { texte: `Sur un Vestige de Vérisium : la ${forme} « ${v.parmi} » en donne un au hasard de cette sorte.`, inscriptions };
      const plus = [v.nombre && `en donne ${v.nombre}`, v.niveau && `la donne au niveau ${v.niveau}`].filter(Boolean).join(' et ');
      return { texte: `Sur un Vestige de Vérisium : ${plus ? `la ${forme} ${plus}` : `choisissez la ${forme}`}.`, inscriptions };
    }
    if (v.forge) return { texte: `À l'Enclume de Vérisium, à partir de la base ordinaire, avec ${liste(v.avec.map(([m, nb]) => `${nb.toLocaleString('fr-FR')} ${d.materiaux[m]}`))} :`, liens: [lien('bases', v.forge, { nombre: 1 })].filter(Boolean), donne: { ...soi, nombre: 1 } };
    if (v.forgeUnique) {
      const liens = v.forgeUnique.map((u) => lien('uniques', u)).filter(Boolean);
      return { texte: `À l'Enclume de Vérisium, seulement en runeforgeant ${liens.length > 1 ? "l'un de ces objets Uniques" : 'cet objet Unique'} :`, liens };
    }
    if (v.echange) {
      const carte = v.carte && (v.carte[lang] || v.carte.fr);
      return {
        texte: `En échange secret${carte ? `, dans la Carte « ${carte} »` : ''}, contre ${v.contre.length > 1 ? 'ces objets' : 'cet objet'} :`,
        liens: v.contre.map((u) => lien('uniques', u)),
        donne: soi,
        joueurs: true,
        suite: { genre: 'ameliorations', id: v.echange },
        ...(v.inconnu ? { precision: "Personne n'a encore trouvé où se fait cet échange, et on ne sait pas s'il tombe aussi." } : {}),
      };
    }
    if (v.minerai) return { texte: `À l'Enclume de Vérisium, avec un ${d.materiaux[v.minerai]}.` };
    if (v.detruit) return { texte: d.sources.heritage.texte, liens: [lien('uniques', v.detruit)] };
    if (v.brute) return { texte: `Gravez-la avec une ${BRUTES[v.brute]}${v.niveau > 1 ? ` de niveau ${v.niveau} ou plus` : ''}.` };
    if (v.objets) {
      const liens = v.objets.map((x) => (x.unique ? lien('uniques', x.unique) : lien('bases', x.base))).filter(Boolean);
      return { texte: `Octroyée par ${liens.length > 1 ? 'ces objets' : 'cet objet'} :`, liens: liens.slice(0, MAX_LIENS), ...(liens.length > MAX_LIENS ? { reste: liens.length - MAX_LIENS } : {}) };
    }
    if (v.passifs) {
      const noms = v.passifs.map((p) => graph?.nodes?.[p] || graph?.nodes?.get?.(p)).filter(Boolean).map((p) => {
        const asc = p.ascendancy && graph.ascById[p.ascendancy];
        return `« ${lang === 'en' ? p.nameEn || p.name : p.name} »${asc ? ` (${asc.name})` : ''}`;
      });
      return { texte: noms.length ? `Octroyée par le Talent ${liste([...new Set(noms)])} : elle ne se trouve pas.` : d.sources.ascendance.texte };
    }
    return null;
  };
  return {
    voies: fiche.voies.map(phrase).filter(Boolean),
    sert: fiche.sert === 'hasard' ? 'hasard' : fiche.sert ? lien(genre, fiche.sert) : null,
  };
}

/** Les mêmes façons, en lignes de texte (outils MCP). */
export function obtentionTexte(data, genre, id, lang = 'fr') {
  const r = obtention(data, genre, id, lang);
  if (!r) return [];
  return r.voies.map((v) => {
    const liens = (v.liens || []).map((l) => `${l.nombre ? `${l.nombre} × ` : ''}${l.nom}`);
    return [
      v.texte,
      liens.length ? `${liste(liens)}${v.reste ? ` et ${v.reste} autres` : ''}${v.donne ? ` → ${v.donne.nombre ? `${v.donne.nombre} × ` : ''}${v.donne.nom}` : ''}` : '',
      v.inscriptions ? `(${v.inscriptions.join(', ')})` : '',
      v.precision ? `. ${v.precision}` : '',
      v.joueurs ? '[relevé par des joueurs]' : '',
    ].filter(Boolean).join(' ').replace(/ \. /g, '. ');
  });
}
