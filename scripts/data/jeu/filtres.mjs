// Filtres communs : contenus internes du jeu à ne jamais montrer (« [DNT] », Path of Exile Mobile, zones de test,
// emplacements « Coming Soon », objets de « Playtest »). Le tri des contenus PoE1 se fait domaine par domaine.
//
// Ne PAS retirer ces rangées des tableaux lus : les autres tables y renvoient par numéro de ligne (_i). On filtre
// au moment de lister (ou avec garder(), qui renvoie une copie filtrée et garde le _i de chaque rangée).

const MARQUES = /\[(DNT|DNT-UNUSED|UNUSED)\]/;
const ZONES_DE_TEST = /^(BlackTest|Design|Programming)(_|$)/;
const CHAMPS = ['Id', 'Name', 'Text'];

/**
 * Raison d'écarter une rangée, ou null pour la garder. Tester la rangée ANGLAISE (les marques et identifiants
 * y sont toujours) ; `nomTable` active les règles propres à une table (zones de test de WorldAreas).
 */
export function raisonDEcarter(rangee, nomTable = '') {
  for (const champ of CHAMPS) {
    const v = rangee?.[champ];
    if (typeof v !== 'string') continue;
    const m = v.match(MARQUES);
    if (m) return `[${m[1]}]`;
    if (/^coming soon$/i.test(v.trim())) return 'Coming Soon';
    // « Playtest » avec majuscule ou « playtest_… » : /playtest/i attraperait « ObjectDisplayTest… »
    if (/Playtest/.test(v) || /(^|[_/])playtest/.test(v)) return 'Playtest';
  }
  if (typeof rangee?.Id === 'string') {
    if (rangee.Id.startsWith('PoEM_')) return 'Path of Exile Mobile';
    if (nomTable === 'WorldAreas' && ZONES_DE_TEST.test(rangee.Id)) return 'zone de test';
  }
  return null;
}

export const aEcarter = (rangee, nomTable) => raisonDEcarter(rangee, nomTable) !== null;

/** Copie filtrée d'une table (chaque rangée garde son _i). */
export function garder(rangees, nomTable = '') {
  return rangees.filter((r) => raisonDEcarter(r, nomTable) === null);
}
