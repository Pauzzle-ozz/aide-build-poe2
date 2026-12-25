// Contenu de trois rubriques du wiki : « Classes et ascendances », « Zones et Cartes », « Mécaniques », et des monnaies ajoutées à
// « Monnaies et artisanat ». Règles : src/core/monde.mjs.
import { FAMILLES_MECANIQUES, GENRES_ZONES, gainDeZone, genreDeZone, niveauDeZone, recompenses, zonesDeActe } from '@core/monde.mjs';
import { texteSimple } from './library-sections.js';

const autreLangue = (lang) => (lang === 'en' ? 'fr' : 'en');
/** Un texte { fr, en } du monde, sous les noms de champs que lit la recherche. */
const nomme = (nom, lang) => ({ name: nom[lang] || nom.fr, nameEn: nom[autreLangue(lang)] || nom.fr });
const decrit = (texte, lang) => ({ description: texte?.[lang] || '', descriptionEn: texte?.[autreLangue(lang)] || '' });
const pl = (n, mot, plusieurs = `${mot}s`) => `${n} ${n > 1 ? plusieurs : mot}`;

// ---------------------------------------------------------------- Zones et Cartes

/** Ce que la recherche lit d'une zone : ses Boss, ses lieux, ce qu'elle donne. */
const textesDeZone = (z, l) => [...(z.boss || []).map((b) => b[l]), ...(z.lieux || []).map((x) => x.nom[l])];

export function zoneSections(data, lang = 'fr') {
  const m = data.monde;
  if (!m) return [];
  const autre = autreLangue(lang);
  const nodes = data.tree.nodes;
  const article = (z) => {
    const niveau = niveauDeZone(z);
    const boss = [...new Set((z.boss || []).map((b) => b[lang]))];
    const gain = gainDeZone(m, nodes, z.id, lang);
    return {
      id: z.id, genre: 'zone', zone: z, ...nomme(z.nom, lang), ...decrit(z.texte, lang), gain,
      sous: [z.ville && 'Ville', niveau && `Niveau ${niveau}`, boss.length && `Boss : ${boss.join(' ; ')}`].filter(Boolean).join(', ') || genreDeZone(m, z, lang),
      stats: [...textesDeZone(z, lang), gain].filter(Boolean), statsEn: textesDeZone(z, autre),
      tags: [genreDeZone(m, z, lang), z.acte ? `Acte ${z.acte}` : null, gain && 'récompense permanente'].filter(Boolean),
    };
  };
  const actes = m.actes.map((a) => {
    const zones = zonesDeActe(m, a.id);
    const gains = zones.reduce((n, z) => n + recompenses(m, nodes, z.id, lang).length, 0);
    return {
      id: `actes-${a.id}`, depth: 2, title: a.nom[lang],
      items: [
        { id: `acte-${a.id}`, genre: 'acte', acte: a, ...nomme(a.nom, lang), ...decrit(a.texte, lang), sous: `L'acte en entier : ${pl(zones.length, 'zone')}, ${pl(gains, 'récompense permanente', 'récompenses permanentes')}`, stats: [], tags: [`Acte ${a.id}`] },
        ...zones.map(article),
      ],
    };
  });
  const parNom = (x, y) => x.name.localeCompare(y.name, lang);
  const fin = GENRES_ZONES.map(([genre, title, hint]) => ({ id: `zones-${genre}`, depth: 2, title, hint, items: m.zonesListe.filter((z) => z.genre === genre).map(article).sort(parNom) }));
  return [
    { id: 'zones-campagne', depth: 1, title: 'La campagne', hint: "du niveau le plus bas au plus haut ; ce qui améliore votre personnage pour toujours est écrit en vert", items: [] },
    ...actes,
    { id: 'zones-fin', depth: 1, title: 'La fin de jeu', hint: "les Cartes et les lieux de l'Atlas", items: [] },
    ...fin.filter((s) => s.items.length),
  ];
}

// ---------------------------------------------------------------- Mécaniques

export function mecaniqueSections(data, lang = 'fr') {
  const m = data.monde;
  if (!m) return [];
  const autre = autreLangue(lang);
  const mots = data.glossary.entries;
  const article = (x) => {
    const termes = x.termes.map((t) => mots[t]).filter(Boolean);
    const principal = !x.nom && termes[0];
    const contenus = (x.contenus || []).map((c) => m.contenus[c]).filter(Boolean);
    return {
      id: x.id, genre: 'mecanique', mecanique: x, iconUrl: x.icone,
      ...(principal ? { name: principal.t, nameEn: principal.tEn || principal.t } : nomme(x.nom, lang)),
      description: texteSimple(termes[0]?.d), descriptionEn: texteSimple(termes[0]?.dEn),
      stats: [...termes.slice(principal ? 1 : 0).map((t) => t.t), ...contenus.map((c) => c.nom[lang])],
      statsEn: [...termes.slice(principal ? 1 : 0).map((t) => t.tEn), ...contenus.map((c) => c.nom[autre])].filter(Boolean),
      tags: [],
    };
  };
  return [
    { id: 'mec', depth: 1, title: 'Les mécaniques du jeu', hint: "ce qu'on rencontre dans les zones et sur l'Atlas, et ce qu'on y gagne", items: [] },
    ...FAMILLES_MECANIQUES.map(([famille, title, hint]) => ({ id: `mec-${famille}`, depth: 2, title, hint, items: [...m.mecaniques.values()].filter((x) => x.famille === famille).map(article) })),
  ];
}

// ---------------------------------------------------------------- Classes et ascendances

export function classeSections(data, lang = 'fr') {
  const passifs = new Map(); // ascendance -> ses Talents éminents
  for (const n of Object.values(data.tree.nodes)) if (n.ascendancy && n.type === 'notable') passifs.set(n.ascendancy, [...(passifs.get(n.ascendancy) || []), n]);
  const ascendance = (c, a) => {
    const talents = passifs.get(a.id) || [];
    return {
      id: a.id, genre: 'ascendance', classe: c.id, name: a.name, nameEn: a.nameEn, portrait: a.background?.image, description: a.flavour || '', descriptionEn: a.flavourEn || '',
      stats: talents.map((n) => n.name), statsEn: talents.map((n) => n.nameEn).filter(Boolean), tags: [c.name, 'ascendance'],
    };
  };
  return [
    { id: 'cla', depth: 1, title: 'Classes et ascendances', hint: "la classe se choisit en créant le personnage, l'ascendance pendant la campagne", items: [] },
    ...data.graph.classes.map((c) => ({
      id: `cla-${c.id}`, depth: 2, title: c.name,
      items: [
        { id: c.id, genre: 'classe', name: c.name, nameEn: c.nameEn, portrait: c.background?.image, ...decrit(data.monde?.classes[c.id]?.texte, lang), sous: `Classe, avec ${pl(c.ascendancies.length, 'ascendance')} au choix`, stats: [], tags: ['classe'] },
        ...c.ascendancies.map((a) => ascendance(c, a)),
      ],
    })),
  ];
}

// ---------------------------------------------------------------- Monnaies (à la suite des objets d'artisanat)

/** [groupe du jeu, titre (sinon son nom dans le jeu), précision]. */
const GROUPES = [
  ['Currency'],
  ['Shards', null, 'réunis en nombre, ils deviennent un orbe'],
  ['UncutGems', null, 'on y grave la gemme de son choix'],
  ['cartes', 'Pierres de téléportation et Tablettes', "ouvrir une Carte, et changer ce qu'on y trouve"],
  ['epreuves', "Entrées des Épreuves d'Ascendance"],
  ['FragmentsUltimatum'],
  ['Fragments', null, 'ouvrent le combat contre un grand Boss'],
  ['FragmentsVaultKey', null, 'ouvrent la Chambre forte du Reliquaire'],
  ['Breach'],
  ['Delirium'],
  ['Ritual', 'Rituel et autres Présages', "les Présages qui n'agissent pas sur la fabrication"],
  ['Expedition'],
  ['Abyss'],
  ['Incursion'],
  ['Conquerors', null, 'la ligue en cours'],
];

export function monnaieSections(data, lang = 'fr') {
  const m = data.monde;
  if (!m) return [];
  const autre = autreLangue(lang);
  const article = (x) => ({
    id: x.id, genre: 'monnaie', monnaie: x, ...nomme(x.nom, lang), iconUrl: x.icone, ...decrit(x.texte, lang),
    stats: [x.usage?.[lang]].filter(Boolean), statsEn: [x.usage?.[autre]].filter(Boolean), tags: [],
  });
  return [
    { id: 'mon', depth: 1, title: 'Monnaies, clés et objets de fin de jeu', hint: 'ce qui ne sert pas à fabriquer un objet', items: [] },
    ...GROUPES.map(([groupe, title, hint]) => ({ id: `mon-${groupe}`, depth: 2, title: title || m.groupes[groupe][lang], hint, items: m.monnaiesListe.filter((x) => x.groupe === groupe).map(article) })),
  ];
}
