// Outils MCP (src/mcp/tools.mjs) avec les données 1.0 : chaque outil est appelé au moins une fois, dans le même
// processus, sur un stockage de builds en mémoire (test/outils-mcp.mjs : aucun fichier de builds/ n'est touché).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { ouvrirOutils } from './outils-mcp.mjs';

const banc = await ouvrirOutils();
after(() => banc.fermer());
const appeles = new Set();

/** Appelle un outil et vérifie qu'il ne renvoie pas d'erreur. */
async function ok(nom, args = {}) {
  appeles.add(nom);
  const r = await banc.appeler(nom, args);
  assert.equal(r.erreur, false, `${nom} ${JSON.stringify(args)} → ${r.texte.slice(0, 300)}`);
  return r;
}

test('état de l\'outil : version du jeu 1.0', async () => {
  const { json } = await ok('etat_outil');
  assert.equal(json.versionDuJeu, banc.data.tree.jeu.version);
  assert.match(json.versionDuJeu, /^1\./);
});

test('un build complet par les outils (arbre, gemmes, objets, notes, Path of Building)', async () => {
  const cree = (await ok('creer_build', { nom: 'Essai Duelliste', classe: 'Duelliste', ascendance: "Maître d'armes", niveau: 30 })).json;
  assert.equal(cree.classe, 'Duelist');
  assert.ok((await ok('lister_builds')).json.some((b) => b.id === cree.id && b.actif));
  await ok('ouvrir_build', { build: cree.id });

  // Arbre passif
  const cles = (await ok('rechercher_passifs', { recherche: 'Volonté indomptable', type: 'keystone' })).texte;
  assert.match(cles, /Volonté indomptable/);
  await ok('details_passif', { passif: 'Volonté indomptable' });
  await ok('apercu_chemin', { passif: 'Volonté indomptable' });
  await ok('allouer_passifs', { passifs: ['Volonté indomptable'] });
  await ok('allouer_passifs', { passifs: ['Lessons in War'] });
  await ok('choisir_variante', { passif: 'Lessons in War' });
  await ok('choisir_attributs', { attribut: 'Force' });

  // Gemmes
  assert.match((await ok('rechercher_gemmes', { recherche: 'Perforation', type: 'skill' })).texte, /Perforation/);
  await ok('details_gemme', { gemme: 'Perforation' });
  await ok('soutiens_compatibles', { gemme: 'Perforation', limite: 5 });
  const comp = (await ok('ajouter_competence', { gemmes: ['Perforation', 'Brutalité I'] })).json;
  assert.deepEqual(comp.gemmes, ['Perforation', 'Brutalité I']);
  await ok('modifier_competence', { id: comp.id, libelle: 'Attaque principale' });

  // Objets
  await ok('rechercher_objets', { recherche: 'Grinceinture', limite: 2 });
  assert.match((await ok('prix_marche', { objet: 'Cœur de Kaom' })).json.prix, /^13 Orbes du chaos$/);
  await ok('rechercher_objets', { recherche: 'Vie', type: 'affixe', base: 'Tiare kamasienne', limite: 3 });
  await ok('equiper_objet', { emplacement: 'Ceinture', unique: 'La Grinceinture' });

  // Notes et vocabulaire officiel
  const verif = (await ok('verifier_texte', { texte: 'Ce build crit beaucoup et shock les ennemis.' })).texte;
  assert.match(verif, /Électrocution/);
  await ok('ecrire_notes', { texte: "Le Saignement et l'Électrocution infligent des Dégâts." });

  const lu = (await ok('lire_build')).texte;
  for (const attendu of ['Volonté indomptable', 'Perforation', 'Grinceinture']) assert.match(lu, new RegExp(attendu));

  // Path of Building : export puis import du code (aller-retour par les outils)
  const code = (await ok('exporter_pob')).texte.match(/[\w-]{200,}/)?.[0];
  assert.ok(code, 'code PoB dans la réponse');
  await ok('importer_pob', { code_ou_lien: code, nom: 'Retour de PoB' });
  const importe = (await ok('lire_build')).texte;
  for (const attendu of ['Retour de PoB', 'Volonté indomptable', 'Perforation', 'Grinceinture']) assert.match(importe, new RegExp(attendu));

  // Retours en arrière
  await ok('ouvrir_build', { build: cree.id });
  await ok('retirer_objet', { emplacement: 'Ceinture' });
  await ok('retirer_competence', { id: comp.id });
  await ok('retirer_passifs', { passifs: ['Volonté indomptable'] });
  await ok('reinitialiser_arbre');
  await ok('annuler_modifications');
  await ok('modifier_build', { nom: 'Essai renommé', niveau: 40 });
  await ok('valider_modifications');
  const copie = (await ok('dupliquer_build', { nom: 'Copie' })).json;
  assert.ok(copie.id && copie.id !== cree.id, 'la copie a son propre id');
  await ok('supprimer_build', { build: copie.id, confirmer: true });
  assert.ok(!(await ok('lister_builds')).json.some((b) => b.id === copie.id));
});

test('Ensembles d\'armes : objets, aptitudes, lecture et affichage', async () => {
  await ok('creer_build', { nom: 'Essai ensembles', classe: 'Moine', niveau: 40 });
  await ok('equiper_objet', { emplacement: 'Arme principale', base: 'Bâton de combat enveloppé' });
  await ok('equiper_objet', { emplacement: "Arme principale (Ensemble d'armes n°2)", base: 'Arc sommaire' });
  const comp = (await ok('ajouter_competence', { gemmes: ['Flèche de foudre'], ensembles: [2] })).json;
  let lu = (await ok('lire_build')).texte;
  assert.match(lu, /Flèche de foudre.*seulement avec l'Ensemble d'armes n°2/);
  assert.match(lu, /ci-dessous : avec l'Ensemble d'armes n°1/);
  assert.match((await ok('lire_build', { ensemble: 2 })).texte, /ci-dessous : avec l'Ensemble d'armes n°2/);
  await ok('modifier_competence', { id: comp.id, ensembles: [] });
  // la même arme partout, puis de nouveau une par ensemble
  const partout = (await ok('equiper_objet', { emplacement: 'Arme principale', base: 'Bâton de combat long', tous_les_ensembles: true })).json;
  assert.deepEqual(partout.remplaceAussi, ['Arc sommaire']);
  lu = (await ok('lire_build')).texte;
  assert.doesNotMatch(lu, /seulement avec/);
  assert.match(lu, /Verrouillé à tous les Ensembles d'armes.*arme principale/);
  assert.equal(lu.match(/Bâton de combat long \[/g).length, 2);
  await ok('equiper_objet', { emplacement: "Arme principale (Ensemble d'armes n°2)", base: 'Arc court', tous_les_ensembles: false });
  lu = (await ok('lire_build')).texte;
  assert.match(lu, /Bâton de combat long \[/, 'le n°1 garde son arme');
  assert.match(lu, /Arc court \[/);
  assert.doesNotMatch(lu, /Verrouillé/);
  await ok('naviguer_interface', { panneau: 'stats', ensemble: 2 });
  assert.equal(banc.commandes.at(-1).ensemble, 2);
  await ok('annuler_modifications');
});

test('glossaire : termes officiels du jeu, en français et en anglais', async () => {
  const shock = (await ok('glossaire', { recherche: 'shock' })).json;
  assert.equal(shock[0].terme, 'Électrocution');
  assert.equal(shock[0].termeAnglais, 'Shock');
  const fr = (await ok('glossaire', { recherche: 'Électrocution' })).json;
  assert.ok(fr.some((e) => e.terme === 'Électrocution'));
});

test('bac à sable, interface et messages', async () => {
  await ok('bac_a_sable', { action: 'ouvrir' });
  await ok('naviguer_interface', { panneau: 'arbre', centrer_sur: 'Volonté indomptable' });
  await ok('afficher_message', { texte: 'Bonjour', titre: 'Essai' });
  await ok('bac_a_sable', { action: 'quitter' });
  assert.ok(banc.commandes.length >= 2, 'commandes envoyées à l\'interface');
});

test('labo d\'un build par les outils : on améliore une copie, le vrai build ne bouge pas', async () => {
  const cree = (await ok('creer_build', { nom: 'Essai Moine', classe: 'Moine', niveau: 40 })).json;
  await ok('ajouter_competence', { gemmes: ['Étincelle'] });
  await ok('valider_modifications');
  const photo = JSON.stringify(banc.store.get(cree.id));
  assert.ok((await banc.appeler('labo_build', { action: 'comparer' })).erreur, "pas encore de labo");
  const essai = (await ok('labo_build', { action: 'ouvrir' })).json;
  assert.equal(essai.nom, 'Essai Moine (labo)');
  assert.match((await ok('labo_build', { action: 'comparer' })).texte, /encore pareil/);

  // les autres outils agissent dans le labo
  await ok('allouer_passifs', { passifs: ['Volonté indomptable'] });
  await ok('equiper_objet', { emplacement: 'Ceinture', unique: 'La Grinceinture' });
  await ok('modifier_build', { niveau: 45 });
  assert.match((await ok('lire_build')).texte, /LABO du build « Essai Moine »/);
  const c = (await ok('labo_build', { action: 'comparer' })).texte;
  assert.match(c, /Personnage : .*Vie/);
  assert.match(c, /Passifs à prendre : .*Volonté indomptable/);
  assert.match(c, /Équipement : Ceinture : La Grinceinture/);
  assert.match(c, /Aussi : niveau 40 à 45/);
  assert.equal(JSON.stringify(banc.store.get(cree.id)), photo, 'le build enregistré n\'a pas bougé');
  assert.equal(banc.store.hasDraft(cree.id), false, 'ni son brouillon');
  assert.ok((await ok('lister_builds')).json.find((b) => b.id === cree.id).laboActif);
  assert.ok((await banc.appeler('valider_modifications')).erreur, 'un labo ne se valide pas');
  assert.ok((await banc.appeler('modifier_build', { nom: 'Autre' })).erreur, 'il porte le nom de son build');
  await ok('naviguer_interface', { panneau: 'comparer' });
  assert.equal(banc.commandes.at(-1).panel, 'comparer');

  assert.match((await ok('labo_build', { action: 'quitter' })).texte, /Retour au build « Essai Moine »/);
  assert.doesNotMatch((await ok('lire_build')).texte, /Volonté indomptable/);
  assert.match((await ok('labo_build', { action: 'ouvrir' })).texte, /Labo déjà commencé/);
  assert.match((await ok('lire_build', { build: 'Essai Moine (labo)' })).texte, /Volonté indomptable/);
  const copie = (await ok('labo_build', { action: 'enregistrer' })).json;
  assert.equal(copie.nom, 'Essai Moine (Annexe i)');
  assert.match((await ok('lire_build')).texte, /VERSIONS de ce build : Principal \[id \w+\], Annexe i \[id \w+\] \(celle-ci\)/);
  assert.match((await ok('labo_build', { action: 'comparer' })).texte, /« Essai Moine \(Annexe i\) » comparé à « Essai Moine »[\s\S]*La Grinceinture/);
  assert.match((await ok('labo_build', { action: 'comparer', build: 'principal', avec: 'annexe i' })).texte, /Équipement : Ceinture : rien/);

  // la discussion : il écrit depuis le principal, l'IA lit tout, travaille dans une annexe et répond
  await ok('ouvrir_build', { build: 'Principal' });
  assert.match((await ok('lire_discussion')).texte, /Aucun message/);
  await banc.api('POST', '/api/builds/active/discussion', { texte: 'Et si je prenais plus de Vie ?' });
  const lue = (await ok('lire_discussion', { build: cree.id })).texte;
  assert.match(lue, /depuis : Principal, .*\]\nEt si je prenais plus de Vie \?/);
  assert.match(lue, new RegExp(`Ne modifie jamais mon build principal.*creer_annexe, build : ${cree.id}`));
  assert.match(lue, /« Essai Moine \(Annexe i\) » comparé à « Essai Moine »[\s\S]*La Grinceinture[\s\S]*# Essai Moine[\s\S]*## Compétences/);
  const annexe = (await ok('creer_annexe', { build: cree.id, nom: 'Plus de Vie' })).json;
  assert.equal(annexe.nom, 'Essai Moine (Annexe ii : Plus de Vie)');
  await ok('modifier_build', { niveau: 41 });
  await ok('valider_modifications');
  assert.match((await ok('repondre_discussion', { build: cree.id, texte: '**Oui** : la Vie compte plus que la crit.', annexe: annexe.id })).json.message, /page Notes/);
  const { messages } = await banc.api('GET', '/api/builds/active/discussion');
  assert.deepEqual(messages.map((m) => [m.de, m.annexe]), [['moi', undefined], ['ia', annexe.id]]);
  assert.equal(JSON.stringify(banc.store.get(cree.id)), photo, 'le principal n\'a pas bougé');

  // le labo encore, appliqué cette fois au build lui-même
  await ok('ouvrir_build', { build: 'Principal' });
  await ok('labo_build', { action: 'ouvrir' });
  await ok('allouer_passifs', { passifs: ['Volonté indomptable'] });

  assert.match((await ok('labo_build', { action: 'appliquer', build: 'Essai Moine' })).texte, /en brouillon : .*passif/);
  assert.equal(JSON.stringify(banc.store.get(cree.id)), photo, 'tant que rien n\'est validé');
  await ok('annuler_modifications');
  await ok('labo_build', { action: 'recommencer' });
  assert.match((await ok('labo_build', { action: 'comparer' })).texte, /encore pareil/);
  assert.match((await ok('labo_build', { action: 'supprimer' })).texte, /n'a pas changé/);
  assert.equal((await ok('etat_outil')).json.buildActif.id, cree.id);
});

test('un build évolutif par les outils : un seul build, de l\'Acte 1 à la fin de jeu', async () => {
  const cree = (await ok('creer_build', { nom: 'Essai évolutif', classe: 'Titan', type: 'evolutif' })).json;
  assert.equal(cree.type, 'evolutif');
  assert.equal(cree.etapes.length, 8);
  await ok('ajouter_competence', { gemmes: ['Rolling Slam'] });
  await ok('naviguer_interface', { panneau: 'etapes' });
  assert.match(JSON.stringify(banc.commandes.at(-1)), /etapes/);
  await ok('etapes_build', { action: 'ouvrir', etape: 'Acte 2' });
  const lu = (await ok('lire_build')).texte;
  assert.match(lu, /BUILD ÉVOLUTIF, étape « Acte 2 »/);
  assert.match(lu, /Niveau 32/);
  assert.match(lu, /\(niv 5\)/, "l'aptitude de l'Acte 1, au niveau qu'elle y avait");
  await ok('allouer_passifs', { passifs: ['Volonté indomptable'] });
  await ok('etapes_build', { action: 'modifier', conseils: 'Cherchez une masse à deux mains.' });
  const liste = (await ok('etapes_build', { action: 'lister' })).texte;
  assert.match(liste, /## Acte 2, jusqu'au niveau 32 .*OUVERTE/);
  assert.match(liste, /Passifs à prendre : .*Volonté indomptable/);
  assert.match(liste, /Conseils écrits : Cherchez une masse/);
  assert.match(liste, /Récompenses de quête à ne pas rater : .*Esprit/);
  // lire une étape sans l'ouvrir
  assert.match((await ok('lire_build', { etape: 'Acte 1' })).texte, /étape « Acte 1 »[\s\S]*Niveau 15/);
  await ok('etapes_build', { action: 'ajouter', nom: 'Boss', niveau: 85 });
  await ok('etapes_build', { action: 'reprendre', etape: 'Boss' });
  await ok('etapes_build', { action: 'supprimer', etape: 'Boss' });
  await ok('etapes_build', { action: 'ouvrir', etape: 'Fin de jeu' });
  assert.match((await ok('etapes_build', { action: 'preparer', refaire: true })).texte, /Étapes préparées : Acte 1, .*point de départ/);
  const seule = (await ok('etapes_build', { action: 'extraire', etape: 'Acte 3' })).json;
  assert.equal(seule.nom, 'Essai évolutif, Acte 3');
  assert.match((await banc.appeler('etapes_build', { action: 'lister' })).texte, /build unique/);
  const copie = (await ok('etapes_build', { action: 'convertir', nom: 'Copie évolutive' })).json;
  assert.equal(copie.etapeDeDepart, 'Acte 3');
  assert.deepEqual(copie.preparees, ['Acte 1', 'Acte 2']);
  assert.equal((await ok('lister_builds')).json.find((b) => b.nom === 'Copie évolutive' || b.name === 'Copie évolutive').etapes, 8);
});

test('chaque outil MCP a été essayé', async () => {
  const outils = (await banc.client.listTools()).tools.map((t) => t.name);
  const oublies = outils.filter((n) => !appeles.has(n) && n !== 'guide_expert');
  assert.deepEqual(oublies, []);
});
