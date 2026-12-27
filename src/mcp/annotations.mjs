// Ce que fait chaque outil, dit aux IA dans les termes du protocole MCP (« annotations »). ChatGPT, Gemini et Claude s'en servent
// pour savoir quand demander l'accord de l'utilisateur : sans elles, ChatGPT demande une confirmation même pour une recherche.
// Tout outil doit figurer dans une de ces listes (test/ia.test.mjs, qui vérifie aussi que la lecture seule ne change aucun build).

/** Cherche, lit, calcule ou montre : n'enregistre rien. */
const LECTURE = [
  'guide_expert', 'etat_outil', 'ouvrir_interface', 'lister_builds', 'lire_build', 'rechercher_passifs', 'details_passif', 'apercu_chemin',
  'rechercher_gemmes', 'details_gemme', 'soutiens_compatibles', 'rechercher_objets', 'glossaire', 'verifier_texte', 'exporter_pob',
  'naviguer_interface', 'afficher_message', 'prix_marche', 'lire_discussion',
];
/** Change un brouillon, ajoute un build ou en ouvre un autre : rien n'est perdu. */
const ECRITURE = [
  'creer_build', 'ouvrir_build', 'modifier_build', 'etapes_build', 'dupliquer_build', 'allouer_passifs', 'choisir_variante', 'retirer_passifs',
  'choisir_attributs', 'reinitialiser_arbre', 'ajouter_competence', 'modifier_competence', 'retirer_competence', 'equiper_objet',
  'retirer_objet', 'ecrire_notes', 'importer_pob', 'creer_annexe', 'repondre_discussion',
];
/** Efface ou remplace quelque chose sans retour possible. */
const SANS_RETOUR = ['supprimer_build', 'valider_modifications', 'annuler_modifications', 'bac_a_sable', 'labo_build'];
/** Va chercher quelque chose hors de l'outil (lien pobb.in ou poe.ninja, prix de poe.ninja). */
const DEHORS = new Set(['importer_pob', 'prix_marche']);

export const ANNOTATIONS = new Map(
  [[LECTURE, true, false], [ECRITURE, false, false], [SANS_RETOUR, false, true]].flatMap(([noms, readOnlyHint, destructiveHint]) =>
    noms.map((nom) => [nom, { readOnlyHint, destructiveHint, openWorldHint: DEHORS.has(nom) }])),
);
