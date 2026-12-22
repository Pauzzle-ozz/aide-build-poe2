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

test('chaque outil MCP a été essayé', async () => {
  const outils = (await banc.client.listTools()).tools.map((t) => t.name);
  const oublies = outils.filter((n) => !appeles.has(n) && n !== 'guide_expert');
  assert.deepEqual(oublies, []);
});
