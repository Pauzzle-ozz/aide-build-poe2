// Les Runes tatouées de l'Artiste martial (« Méridiens runiques ») : cinq Châsses de Rune sur le corps, une de Casque, deux d'Armure
// corporelle, une de Gants, une de Bottes. Une Rune y donne ce qu'elle donnerait enchâssée dans cette pièce d'armure.
// Modèle : build.tatouages = { 'Helmet Rune #1': identifiant de la Rune… } (noms des Châsses de Path of Building).
// Sans module Node : utilisé partout.
import { effetAugmentation, memeLimite } from './items-model.mjs';

/** Dans l'ordre du jeu : c'est aussi leur colonne dans la réponse de l'API. */
export const CHASSES_CORPS = [
  { id: 'Helmet Rune #1', classe: 'Helmet', nom: 'Casque' },
  { id: 'Body Armour Rune #1', classe: 'Body Armour', nom: 'Armure corporelle, 1re Châsse' },
  { id: 'Body Armour Rune #2', classe: 'Body Armour', nom: 'Armure corporelle, 2e Châsse' },
  { id: 'Gloves Rune #1', classe: 'Gloves', nom: 'Gants' },
  { id: 'Boots Rune #1', classe: 'Boots', nom: 'Bottes' },
];
const PAR_ID = new Map(CHASSES_CORPS.map((c) => [c.id, c]));
export const chasseCorps = (id) => PAR_ID.get(id) || null;

/** Un de ces textes anglais donne-t-il des Châsses de Rune sur le corps ? */
export const donneTatouages = (lignes) => lignes.some((l) => /^can tattoo runes onto your body/i.test(String(l).trim()));

/** Effet d'une Rune tatouée dans cette Châsse, ou null si le jeu ne l'y accepte pas. */
export const effetTatouage = (o, aug, id) => (aug?.type === 'Rune' && aug.chakra && !aug.liee && chasseCorps(id) ? effetAugmentation(o, aug, { classe: chasseCorps(id).classe }) : null);

/** Les Runes du build qui comptent : [{ chasse, aug, effet }]. */
export function tatouagesDuBuild(build, o) {
  return CHASSES_CORPS.map((chasse) => {
    const aug = o?.augmentations.get(build.tatouages?.[chasse.id]);
    const effet = effetTatouage(o, aug, chasse.id);
    return effet && { chasse, aug, effet };
  }).filter(Boolean);
}

/** Runes qu'on peut tatouer dans cette Châsse, à côté de celles des autres (une Rune limitée ne se met qu'une fois) : [{ aug, effet }]. */
export function runesTatouables(o, build, id) {
  const autres = tatouagesDuBuild(build, o).filter((t) => t.chasse.id !== id).map((t) => t.aug);
  return o.augmentationsListe
    .map((aug) => ({ aug, effet: effetTatouage(o, aug, id) }))
    .filter(({ aug, effet }) => effet && (!aug.limite || autres.filter((b) => memeLimite(aug, b)).length < aug.limite.nombre));
}
