// Pages de l'application et leur adresse (partie « # » de l'URL) :
//   #/build/<id>/<page>     pages d'un build (arbre, équipement, gemmes, personnage, dégâts, notes)
//   #/bac-a-sable/<page>    les mêmes pages, dans le bac à sable
//   #/<page>                pages sans build (mes builds, wiki, aide)
// Les builds sont enregistrés dans ce navigateur (ou ce serveur local) : une adresse ne partage pas un build.
// `votre` : nom de la page quand elle montre votre build ; `label` : son nom ailleurs (bac à sable, bouton…).
// `sous` : page ouverte depuis une autre, absente des menus (c'est l'autre qui y reste allumée).
// Les identifiants (`id`) sont ceux qu'utilisent aussi les outils de Claude (messages « ui »).
export const SANDBOX_ID = 'bac-a-sable';

export const PAGES = [
  { id: 'builds', mot: 'mes-builds', label: 'Mes builds', icone: 'builds', touche: 'M', libre: true },
  { id: 'tree', mot: 'arbre', label: 'Arbre passif', votre: 'Votre arbre passif', court: 'Arbre', icone: 'tree', touche: 'P' },
  { id: 'items', mot: 'equipement', label: 'Équipement', votre: 'Votre équipement', icone: 'armour', touche: 'I' },
  { id: 'skills', mot: 'gemmes', label: 'Gemmes', votre: 'Vos gemmes', icone: 'gem', touche: 'G' },
  { id: 'stats', mot: 'personnage', label: 'Personnage', votre: 'Votre personnage', icone: 'char', touche: 'C' },
  { id: 'degats', mot: 'degats', label: 'Dégâts', votre: 'Vos dégâts', icone: 'degats', touche: 'D' },
  { id: 'notes', mot: 'notes', label: 'Notes', votre: 'Vos notes', icone: 'notes', touche: 'N' },
  { id: 'library', mot: 'wiki', label: 'Wiki', icone: 'book', touche: 'W', libre: true },
  { id: 'help', mot: 'aide', label: 'Aide', icone: 'help', touche: 'H', libre: true },
  { id: 'import', mot: 'importer', label: 'Importer mon personnage', libre: true, sous: 'builds' },
];
export const pageParId = new Map(PAGES.map((p) => [p.id, p]));
/** Les pages d'un build : les mêmes pour le vôtre et dans le bac à sable. */
export const PAGES_BUILD = PAGES.filter((p) => !p.libre);
const parMot = new Map([...PAGES.map((p) => [p.mot, p]), ['bibliotheque', pageParId.get('library')]]);

/** Les trois espaces de l'outil : votre build, le bac à sable (essais sans conséquence) et le wiki du jeu. */
export const ESPACES = [
  { id: 'build', nom: 'Votre build', icone: 'votre' },
  { id: 'bac', nom: 'Bac à sable', icone: 'fiole' },
  { id: 'wiki', nom: 'Wiki', icone: 'book' },
];

/** Espace d'une page, pour le build ouvert ; null pour l'aide, qui n'est d'aucun. */
export function espaceDe(page, buildId) {
  if (page === 'library') return 'wiki';
  if (page === 'help') return null;
  if (pageParId.get(page)?.libre) return 'build'; // mes builds, importer
  return buildId === SANDBOX_ID ? 'bac' : 'build';
}

/** Nom d'une page : « Votre équipement » pour votre build, « Équipement » dans le bac à sable. */
export const nomDePage = (id, buildId) => {
  const p = pageParId.get(id);
  return (buildId !== SANDBOX_ID && p.votre) || p.label;
};

/** Adresse d'une page, pour le build donné. */
export function adresseDe(page, buildId) {
  const p = pageParId.get(page);
  if (!p) return '#/mes-builds';
  if (p.libre || !buildId) return `#/${p.mot}`;
  return buildId === SANDBOX_ID ? `#/${SANDBOX_ID}/${p.mot}` : `#/build/${encodeURIComponent(buildId)}/${p.mot}`;
}

/** Adresse → { page, buildId } ; null si elle ne désigne aucune page connue. */
export function lireAdresse(hash) {
  const parts = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === SANDBOX_ID) parts.unshift('build');
  if (!parts.length) return null;
  if (parts[0] === 'build' && parts[1]) {
    let buildId;
    try {
      buildId = decodeURIComponent(parts[1]);
    } catch {
      return null;
    }
    const p = parMot.get(parts[2] || 'arbre');
    return p && !p.libre ? { page: p.id, buildId } : null;
  }
  const p = parMot.get(parts[0]);
  return p ? { page: p.id, buildId: null } : null;
}
