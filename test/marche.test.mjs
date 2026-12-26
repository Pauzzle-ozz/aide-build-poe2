// Prix du marché (src/core/marche.mjs, marche-routes.mjs) : ligues, prix des Uniques, recherche toute prête. Aucun test ne va sur Internet.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { adressePrix, environ, lienMarche, ligueParDefaut, listeLigues, modeleLigne, montant, prixEquipement, prixUnique, tablePrix, trouverLigue, TYPES_PRIX } from '../src/core/marche.mjs';
import { marcheRoutes } from '../src/core/marche-routes.mjs';
import { matchRoute } from '../src/core/build-routes.mjs';
import { lireIdsMarche } from '../src/server/marche.mjs';
import { fauxPrix, ouvrirOutils } from './outils-mcp.mjs';

const ids = lireIdsMarche();
const ligues = listeLigues(['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore', 'Early Access', 'HC Early Access']);
const requete = (lien) => JSON.parse(new URL(lien).searchParams.get('q'));

let banc;
before(async () => void (banc = await ouvrirOutils()));
after(() => banc.fermer());

test('ligues : en cours, permanentes, terminées, chacune une fois', () => {
  assert.equal(new Set(ligues.map((l) => l.id)).size, ligues.length);
  const groupe = (g) => ligues.filter((l) => l.groupe === g).map((l) => l.nom);
  assert.deepEqual(groupe('enCours'), ['Conquerors of Wraeclast', 'Conquerors of Wraeclast (Hardcore)']);
  assert.deepEqual(groupe('permanente'), ['Standard', 'Hardcore', 'Early Access', 'Early Access (Hardcore)']);
  assert.ok(groupe('finie').includes('Fate of the Vaal') && groupe('finie').includes('Runes of Aldur (Hardcore)'));
  assert.deepEqual(ligues.filter((l) => l.officiel).map((l) => l.id), ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore']);
  assert.equal(ligueParDefaut(ligues), 'Conquerors of Wraeclast');
  // sans réponse de poe.ninja, la liste existe quand même
  assert.deepEqual(listeLigues(null), ligues);
  // une nouvelle ligue arrive : elle passe devant, l'actuelle devient une ligue terminée
  const apres = listeLigues(['Nouvelle ligue', 'HC Nouvelle ligue', 'Standard', 'Hardcore']);
  assert.equal(ligueParDefaut(apres), 'Nouvelle ligue');
  assert.equal(apres.find((l) => l.id === 'Conquerors of Wraeclast').groupe, 'finie');
});

test('une ligue se retrouve comme on l\'écrit', () => {
  for (const [dit, id] of [['standard', 'Standard'], ['hardcore', 'Hardcore'], ['fate of the vaal', 'Fate of the Vaal'], ['HC Fate of the Vaal', 'HC Fate of the Vaal'], ['Fate of the Vaal hardcore', 'HC Fate of the Vaal'], ['Conquerors', 'Conquerors of Wraeclast'], ['', 'Conquerors of Wraeclast']]) assert.equal(trouverLigue(ligues, dit).id, id, dit);
  assert.throws(() => trouverLigue(ligues, 'Perandus'), /Ligue inconnue/);
});

test('adresses lues : la liste des ligues et six types d\'Uniques, rien d\'autre', () => {
  assert.match(adressePrix({ type: 'ligues' }), /^https:\/\/poe\.ninja\//);
  for (const type of TYPES_PRIX) assert.match(adressePrix({ type, ligue: 'HC Early Access' }), /league=HC%20Early%20Access&type=Unique/);
  for (const d of [{}, { type: 'Currency', ligue: 'Standard' }, { type: 'UniqueWeapons' }, { type: 'UniqueWeapons', ligue: 'x&type=y' }, { type: 'UniqueWeapons', ligue: 'a'.repeat(80) }]) assert.equal(adressePrix(d), null);
});

test('prix : la même monnaie partout, et la bonne version de l\'Unique', async () => {
  const lire = async (ligue) => tablePrix(await Promise.all(TYPES_PRIX.map((type) => fauxPrix({ type, ligue }))));
  const t = await lire('Conquerors of Wraeclast');
  assert.equal(t.exaltes, 300);
  assert.equal(prixUnique(t, 'Mjölner', 'Torment Club').divins, 0.2);
  assert.equal(prixUnique(t, 'Mjölner', 'Runemastered Torment Club').divins, 2.9);
  assert.equal(prixUnique(t, 'Mjölner', 'Runeforged Torment Club').base, 'Torment Club', 'version sans annonce : celle de départ');
  assert.equal(prixUnique(t, 'Mageblood', 'Utility Belt').peuSur, true);
  assert.equal(prixUnique(t, 'Inconnu', 'X'), null);
  assert.equal(prixUnique(null, 'Mjölner', 'X'), null);
  // petite ligue où tout se compte en Orbes exaltés
  const hc = await lire('HC Conquerors of Wraeclast');
  assert.ok(Math.abs(prixUnique(hc, 'Mjölner', 'Torment Club').divins - 0.2) < 1e-9);
  assert.ok(Math.abs(hc.exaltes - 100) < 1e-9);
  assert.deepEqual(await lire('Standard'), { exaltes: null, lignes: {} });
});

test('montants : la monnaie que les joueurs emploient à ce prix-là', () => {
  assert.deepEqual([[440, 300], [3.52, 300], [1, 300], [0.5, 300], [0.0034, 300], [0.001, 300]].map(([d, e]) => montant(d, e)), ['440 Orbes divins', '3,5 Orbes divins', '1 Orbe divin', '150 Orbes exaltés', '1 Orbe exalté', "moins d'un Orbe exalté"]);
  assert.equal(environ(3.52, 300), 'environ 3,5 Orbes divins');
  assert.equal(environ(0.001, 300), "moins d'un Orbe exalté");
});

test('recherche officielle : un Unique par son nom, un Rare par ses affixes', () => {
  const [enCours] = ligues;
  const u = lienMarche({ rarity: 'UNIQUE', nameEn: "Kaom's Heart", baseEn: 'Conqueror Plate' }, enCours, ids);
  assert.ok(u.startsWith('https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast?q='));
  assert.deepEqual([requete(u).query.name, requete(u).query.type], ["Kaom's Heart", 'Conqueror Plate']);

  const rare = { rarity: 'RARE', classe: 'Ring', baseEn: 'Sapphire Ring', explicits: ['+100 to maximum Life', '+40% to Fire Resistance', '+30% to Cold Resistance', 'Adds 10 to 20 Fire Damage to Attacks', 'Ligne que personne ne connaît 12'] };
  const { query } = requete(lienMarche(rare, enCours, ids));
  assert.equal(query.type, undefined, 'la base importe peu : on cherche une bague');
  assert.equal(query.filters.type_filters.filters.category.option, 'accessory.ring');
  assert.equal(query.stats[0].type, 'count');
  assert.equal(query.stats[0].value.min, 3, 'la plupart des affixes, pas tous');
  assert.deepEqual(query.stats[0].filters.map((f) => f.value.min), [80, 32, 24, 12]);
  assert.ok(query.stats[0].filters.every((f) => /^explicit\.stat_\d+$/.test(f.id)));

  // sur une armure, l'Armure est « locale » ; sur une bague, non
  const armure = (classe) => requete(lienMarche({ rarity: 'MAGIC', classe, baseEn: 'X', explicits: ['50% increased Armour'] }, enCours, ids)).query.stats[0].filters[0].id;
  assert.equal(armure('Body Armour'), `explicit.stat_${ids['#% increased armour (local)']}`);
  assert.equal(armure('Ring'), `explicit.stat_${ids['#% increased armour']}`);
  assert.notEqual(armure('Body Armour'), armure('Ring'));
  // sans affixe : la base
  assert.equal(requete(lienMarche({ rarity: 'NORMAL', classe: 'Ring', baseEn: 'Sapphire Ring', explicits: [] }, enCours, ids)).query.type, 'Sapphire Ring');
  // le marché officiel n'a pas les ligues terminées
  assert.equal(lienMarche(rare, ligues.find((l) => l.groupe === 'finie'), ids), null);
});

test('la table du marché reconnaît les affixes courants', () => {
  const { data } = banc;
  const possibles = data.objets.modsListe.filter((m) => m.possible && m.domaine === 1 && ['prefixe', 'suffixe'].includes(m.genre));
  const lignes = possibles.flatMap((m) => m.texte.en);
  const connues = lignes.filter((l) => ids[modeleLigne(l)] || ids[`${modeleLigne(l)} (local)`]);
  assert.ok(lignes.length > 1000);
  assert.ok(connues.length / lignes.length > 0.95, `${connues.length} sur ${lignes.length}`);
});

test('équipement : somme des Uniques, les autres comptés à part', () => {
  const t = { exaltes: 300, lignes: { A: [['B', 2, 50]], C: [['D', 0.5, 50]] } };
  const u = (nameEn, baseEn) => ({ rarity: 'UNIQUE', nameEn, baseEn });
  const r = prixEquipement(t, { Helmet: u('C', 'D'), Belt: u('A', 'B'), Gloves: u('Z', 'Z'), 'Ring 1': { rarity: 'RARE' }, Boots: null });
  assert.equal(r.divins, 2.5);
  assert.deepEqual(r.objets.map((x) => x.slot), ['Belt', 'Helmet', 'Gloves']);
  assert.deepEqual([r.sansPrix, r.autres], [1, 1]);
});

test('source en panne : l\'ancien prix sert encore, sinon un message clair', async () => {
  let panne = false;
  let lectures = 0;
  const lire = async (d) => { lectures++; if (panne) throw new Error('coupé'); return fauxPrix(d); };
  const routes = marcheRoutes({ store: banc.store, data: banc.data, lire, lireIds: lireIdsMarche });
  const prix = (ligue) => { const h = matchRoute(routes, 'GET', '/api/marche/prix'); return h.handler({ params: {}, query: { ligue }, body: {} }); };
  await Promise.all([prix(), prix(), prix()]);
  assert.equal(lectures, 1 + TYPES_PRIX.length, 'demandée trois fois, lue une seule');
  panne = true;
  assert.equal((await prix()).exaltes, 300);
  await assert.rejects(prix('Fate of the Vaal'), /ne répondent pas/);
  panne = false;
  assert.equal((await prix('Fate of the Vaal')).exaltes, 300, 'on réessaie ensuite');
});

test('outil d\'IA : un Unique, un équipement, une ligue sans prix', async () => {
  const lire = async (args) => { const r = await banc.appeler('prix_marche', args); assert.equal(r.erreur, false, r.texte); return r.json; };
  const kaom = await lire({ objet: 'Cœur de Kaom' });
  assert.deepEqual([kaom.ligue, kaom.prix, kaom.annonces], ['Conquerors of Wraeclast', 'environ 150 Orbes exaltés', 280]);
  assert.match(kaom.rechercheOfficielle, /^https:\/\/pathofexile2\.com\/trade/);
  assert.match((await lire({ objet: "Kaom's Heart", ligue: 'Fate of the Vaal' })).ligueFinie, /terminée/);
  assert.match((await lire({ objet: "Kaom's Heart", ligue: 'Standard' })).sansPrix, /Aucun prix publié/);
  assert.ok((await banc.appeler('prix_marche', { objet: 'Objet inventé' })).erreur);

  await banc.appeler('creer_build', { nom: 'Prix', classe: 'Titan', type: 'evolutif' });
  await banc.appeler('etapes_build', { action: 'ouvrir', etape: 'Fin de jeu' });
  await banc.appeler('equiper_objet', { emplacement: 'Body Armour', unique: "Kaom's Heart" });
  await banc.appeler('equiper_objet', { emplacement: 'Ring 1', base: 'Bague de saphir', rarete: 'RARE', mods: ['+100 to maximum Life'] });
  const b = await lire({});
  assert.deepEqual([b.etape, b.totalDesUniques], ['Fin de jeu', 'environ 150 Orbes exaltés']);
  assert.match(JSON.stringify(b.objets), /dépend des affixes/);
  assert.equal((await lire({ etape: 'Acte 1' })).totalDesUniques, 'aucun Unique équipé');
});
