// Textes que le client français n'a pas encore traduits (décision D2) : le jeu les affiche en anglais, l'outil les
// affiche en français avec les traductions du projet, TOUJOURS signalées (« Traduction non officielle »).
//
// Dictionnaire : scripts/data/traductions-maison.json. La clé est le texte ANGLAIS EXACT du jeu, par domaine : quand
// une mise à jour du jeu change un texte ou le traduit enfin, l'entrée ne sert plus et le rapport de couverture
// (`npm run donnees`) la signale. Trois parties :
//   maison    { domaine: { anglais: français } }  traduction du projet (signalée dans l'interface)
//   officiel  { domaine: { anglais: français } }  français officiel du même texte, trouvé dans une autre table du jeu
//   identique { domaine: [anglais] }              même mot dans les deux langues (« Rage », nom propre…)
// Domaines : passifs, quetes, ambiance, gemmes, descriptions, categories, titres, objets, prefixes, suffixes,
// uniques, rayons, termes, definitions, et stats (gabarits des fichiers .csd, avec leurs « {0} » et « [Id|texte] »).
//
// Le français officiel passe toujours avant : une traduction du projet ne remplace jamais un texte du jeu.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/paths.mjs';

export const FICHIER_MAISON = path.join(ROOT, 'scripts', 'data', 'traductions-maison.json');

const cleDe = (t) => String(t ?? '').replace(/\r/g, '');
const aDesMots = (t) => /[a-z]{2}/i.test(String(t).replace(/\{[^}]*\}/g, ''));

export function creerMaison(dico) {
  const lire = (partie, d) => (partie === 'identique' ? new Set(dico.identique?.[d] || []) : new Map(Object.entries(dico[partie]?.[d] || {})));
  const cache = new Map();
  const partie = (nom, d) => {
    const k = `${nom}/${d}`;
    if (!cache.has(k)) cache.set(k, lire(nom, d));
    return cache.get(k);
  };
  // bilan : domaine -> source -> textes anglais (chaque texte est compté une fois)
  const bilan = new Map();
  const noter = (d, source, en) => {
    if (!bilan.has(d)) bilan.set(d, { officiel: new Set(), reprise: new Set(), identique: new Set(), maison: new Set(), manquant: new Set() });
    bilan.get(d)[source].add(en);
  };
  const gabaritsVus = new Set();

  /**
   * Texte français à afficher.
   * @param domaine domaine du dictionnaire (ou liste : le premier qui connaît le texte)
   * @param en texte anglais (clé), fr texte français du jeu (vide ou identique à l'anglais = pas traduit)
   * @param options identique : le jeu a bien traduit ce texte par le même mot (ex. nom avec un genre français)
   * @returns { texte, maison?: true (traduction du projet), anglais?: true (toujours en anglais) }
   */
  function choisir(domaine, en, fr, { identique = false } = {}) {
    const cle = cleDe(en);
    const domaines = Array.isArray(domaine) ? domaine : [domaine];
    const d0 = domaines[0];
    if (!cle.trim()) return { texte: fr || '' };
    if (fr && cleDe(fr) !== cle) {
      noter(d0, 'officiel', cle);
      return { texte: fr };
    }
    if (!aDesMots(cle)) return { texte: fr || cle };
    for (const d of domaines) {
      const repris = partie('officiel', d).get(cle);
      if (repris) {
        noter(d, 'reprise', cle);
        return { texte: repris };
      }
      const traduit = partie('maison', d).get(cle);
      if (traduit) {
        noter(d, 'maison', cle);
        return { texte: traduit, maison: true };
      }
      if (identique || partie('identique', d).has(cle)) {
        noter(d, 'identique', cle);
        return { texte: cle };
      }
    }
    noter(d0, 'manquant', cle);
    return { texte: cle, anglais: true };
  }

  /**
   * Descriptions de stats (fichier .csd lu par lireCsd) : quand le jeu n'a pas de français, ajoute les variantes du
   * projet, marquées `maison` (ou `anglais` s'il manque encore une traduction). Mêmes conditions et mêmes fonctions
   * de format que l'anglais : seul le texte change.
   */
  function completerDescriptions(fichier) {
    const stats = partie('maison', 'stats');
    const identiques = partie('identique', 'stats');
    for (const description of fichier.descriptions) {
      const en = description.langues.English || [];
      const fr = description.langues.French;
      if (!fr) {
        if (!en.some((v) => stats.has(v.texte))) continue;
        description.langues.French = en.map((v) => {
          const t = stats.get(v.texte);
          if (t) gabaritsVus.add(v.texte);
          return t ? { ...v, texte: t, maison: true } : aDesMots(v.texte) ? { ...v, anglais: true } : v;
        });
        continue;
      }
      // français « officiel » resté en anglais (rare)
      const anglais = new Set(en.map((v) => v.texte));
      for (const v of fr) {
        if (!anglais.has(v.texte) || !aDesMots(v.texte)) continue;
        const t = stats.get(v.texte);
        if (!t) {
          if (!identiques.has(v.texte)) v.anglais = true;
          continue;
        }
        gabaritsVus.add(v.texte);
        v.texte = t;
        v.maison = true;
      }
    }
    return fichier;
  }

  /** Compte des lignes de stats rendues en français (résultat de decrireStats). */
  function noterLignes(lignes) {
    for (const l of lignes) {
      if (!aDesMots(l.texte)) continue;
      noter('stats', l.maison ? 'maison' : l.repliAnglais ? 'manquant' : 'officiel', l.repliAnglais ? l.texte : l.stats.join(' '));
    }
    return lignes;
  }

  /** Rapport : par domaine, nombre de textes par source, textes encore en anglais, entrées qui ne servent plus. */
  function rapport() {
    const domaines = {};
    const manquants = {};
    const inutiles = {};
    for (const [d, b] of [...bilan].sort(([a], [b2]) => a.localeCompare(b2))) {
      domaines[d] = Object.fromEntries(Object.entries(b).map(([k, s]) => [k, s.size]));
      if (b.manquant.size) manquants[d] = [...b.manquant].sort();
    }
    for (const [nom, source] of [['maison', 'maison'], ['officiel', 'reprise'], ['identique', 'identique']]) {
      for (const d of Object.keys(dico[nom] || {})) {
        const cles = [...partie(nom, d).keys()];
        const servis = d === 'stats' ? gabaritsVus : bilan.get(d)?.[source] ?? new Set();
        const morts = cles.filter((k) => !servis.has(k));
        if (morts.length) inutiles[`${nom}/${d}`] = morts;
      }
    }
    return { domaines, manquants, inutiles };
  }

  return { choisir, completerDescriptions, noterLignes, rapport };
}

let unique = null;
/** Le dictionnaire du projet (lu une fois) ; un seul bilan pour tous les générateurs d'une même commande. */
export function maison() {
  unique ||= creerMaison(JSON.parse(fs.readFileSync(FICHIER_MAISON, 'utf8')));
  return unique;
}

/** Liste des parties non officielles d'un élément (« nom », « effets »…), ou undefined s'il n'y en a pas. */
export function partiesMaison(parties) {
  const l = Object.entries(parties).filter(([, v]) => v).map(([k]) => k);
  return l.length ? l : undefined;
}
