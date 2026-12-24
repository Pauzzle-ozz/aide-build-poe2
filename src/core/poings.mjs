// « Voie du Poing-de-pierre » (Artiste martial) : les Gants équipés deviennent des « Poings de pierre », et chacun de leurs
// Modificateurs explicites devient son équivalent « HandWraps… » dans les données du jeu. L'objet du build ne change pas : ce
// qu'il devient se calcule ici. Le jeu ne dit pas deux choses, supposées : un modificateur sans équivalent (ceux des gants
// uniques) reste tel quel, et une valeur garde sa place dans la plage (au maximum, elle reste au maximum).
// Sans module Node : utilisé partout.
import { finaliserObjet, VERSION_OBJET, variantesDe, ligneVisible } from './items-model.mjs';

const POINGS = 'Metadata/Items/Armours/Gloves/FourGlovesDexIntAscendancy';
const sansReste = (id) => String(id).replace(/_+$/, ''); // le jeu ajoute parfois des « _ » à la fin d'un identifiant

/** Un de ces textes anglais transforme-t-il les Gants ? */
export const donnePoings = (lignes) => lignes.some((l) => /^gloves you equip have their base type transformed to fists of stone/i.test(String(l).trim()));

const tables = new WeakMap();
function equivalents(o) {
  if (!tables.has(o)) tables.set(o, new Map(o.modsListe.filter((m) => m.id.startsWith('HandWraps')).map((m) => [sansReste(m.id.slice(9)), m])));
  return tables.get(o);
}
/** L'équivalent d'un modificateur de Gants sur les Poings de pierre, ou null. */
export const equivalentPoings = (o, id) => equivalents(o).get(sansReste(id)) || null;

/** Les mêmes valeurs, à la même place dans les plages de l'équivalent. */
function transposer(avant, apres, valeurs) {
  if (!valeurs) return undefined;
  const place = ([, min, max] = [], v) => (max === min || !Number.isFinite(v) ? 1 : (v - min) / (max - min));
  return apres.stats.map(([, min, max], i) => {
    const j = i < (avant.stats?.length || 0) ? i : 0;
    return Math.round(min + Math.min(1, Math.max(0, place(avant.stats?.[j], valeurs[j]))) * (max - min));
  });
}

/**
 * Ce que deviennent ces Gants. @returns { item, changes: [{ avant, apres }] (identifiants), gardes: [id] } ou null (pas des
 * Gants de la 1.0, ou déjà des Poings de pierre).
 */
export function enPoingsDePierre(o, item) {
  const base = item?.v === VERSION_OBJET ? o.bases.get(item.baseId) : null;
  const cible = base?.classe === 'Gloves' && !base.id.startsWith(POINGS) ? o.bases.get(base.runeforgee ? `${POINGS}Verisium` : POINGS) : null;
  if (!cible) return null;
  const u = item.uniqueId ? o.uniques.get(item.uniqueId) : null;
  const changes = [];
  const gardes = [];
  const passer = (l) => {
    const [avant, apres] = [o.mods.get(l.id), equivalentPoings(o, l.id)];
    if (!apres || !avant) {
      gardes.push(l.id);
      return l;
    }
    changes.push({ avant: l.id, apres: apres.id });
    const valeurs = transposer(avant, apres, l.valeurs);
    return { ...l, id: apres.id, valeurs };
  };
  const { proprietesCopiees, ...reste } = item; // les défenses du texte copié sont celles d'avant
  if (u) {
    // gants uniques : aucun équivalent connu, leurs modificateurs restent ; seule la base change
    const versions = variantesDe(u, item.variante);
    gardes.push(...u.mods.filter((l) => l.mod && ligneVisible(l, versions)).map((l) => l.mod));
    return { item: finaliserObjet(o, { ...reste, baseId: cible.id }), base: cible, changes, gardes };
  }
  const neuf = { ...reste, baseId: cible.id, implicites: (cible.implicites || []).map((id) => ({ id })), mods: (item.mods || []).map(passer) };
  return { item: finaliserObjet(o, neuf), base: cible, changes, gardes };
}
