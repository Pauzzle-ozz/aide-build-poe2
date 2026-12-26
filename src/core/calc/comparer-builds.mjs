// Deux états d'un build comparés en chiffres : les valeurs du personnage et les dégâts de chaque aptitude. Pour l'IA, qui n'a pas les
// pages Personnage et Dégâts sous les yeux.
// Sans module Node : navigateur, serveur et outils MCP.
import { calculerFiche, ecarts, nombre } from './fiche.mjs';
import { candidats, degatsAptitude, gain, texteGain, unite } from './fiche-degats.mjs';

const APTITUDES_MAX = 8;

/**
 * @param table { lignes, base, aptitudes } (data/calc/*.json)
 * @returns { valeurs: [« +12 Vie »], degats: [« Étincelle : 1 200 à 1 500 par seconde (+25 %) »] } : seulement ce qui change
 */
export function comparerValeurs(data, table, avant, apres, { ensemble = 1 } = {}) {
  const [a, b] = [avant, apres].map((x) => calculerFiche(x, data, table, { ensemble }).joueur.stats);
  const valeurs = ecarts(a, b).map((e) => `${e.texte} ${e.libelle}${e.note ? `, ${e.note}` : ''}`);
  const aptitudes = new Map([avant, apres].flatMap((x) => candidats(x, data, table, { ensemble })).filter((c) => !c.impossible && !c.inconnue).map((c) => [c.cle, c]));
  const degats = [...aptitudes.values()]
    .map((c) => ({ c, de: degatsAptitude(avant, data, table, c.cle, { ensemble }), a: degatsAptitude(apres, data, table, c.cle, { ensemble }) }))
    .sort((x, y) => Math.max(y.de?.valeur || 0, y.a?.valeur || 0) - Math.max(x.de?.valeur || 0, x.a?.valeur || 0))
    .slice(0, APTITUDES_MAX)
    .filter(({ de, a: vers }) => Math.round(de?.valeur || 0) !== Math.round(vers?.valeur || 0))
    .map(({ c, de, a: vers }) => {
      const nom = [c.nom, c.partie].filter(Boolean).join(', ');
      if (!de?.valeur) return `${nom} : ${nombre(vers.valeur)} ${unite(vers)}, nouvelle`;
      if (!vers?.valeur) return `${nom} : ${nombre(de.valeur)} ${unite(de)}, n'y est plus`;
      const meme = de.parSeconde === vers.parSeconde;
      return `${nom} : ${nombre(de.valeur)}${meme ? '' : ` ${unite(de)}`} à ${nombre(vers.valeur)} ${unite(vers)}${meme ? ` (${texteGain(gain(de.valeur, vers.valeur))})` : ''}`;
    });
  return { valeurs, degats };
}
