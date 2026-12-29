// Prix du marché (src/core/marche.mjs, marche-routes.mjs) : ligues, prix des Uniques, recherche toute prête. Aucun test ne va sur Internet.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { aChercher, adresseMarche, adressePrix, autresMonnaies, coursDivin, ligueParDefaut, listeLigues, modeleLigne, MONNAIES, montant, pourcent, precis, prixEquipement, prixUnique, RAYONS, rayonDeType, tableBourse, tablePrix, tendanceEnClair, troisPrix, trouverLigue, TYPE_COURS, TYPES_BOURSE, TYPES_PRIX } from '../src/core/marche.mjs';
import { articleParId, articlesDuMarche, autresVersions, ficheParId, seVend } from '../src/core/marche-articles.mjs';
import { marcheRoutes } from '../src/core/marche-routes.mjs';
import { matchRoute } from '../src/core/build-routes.mjs';
import { lireIdsMarche, lireNomsMarche } from '../src/server/marche.mjs';
import { handleMarche } from '../cloudflare/handlers.mjs';
import { fauxPrix, ouvrirOutils } from './outils-mcp.mjs';

const ids = lireIdsMarche();
const ligues = listeLigues(['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore', 'Early Access', 'HC Early Access']);
const TYPES = [TYPE_COURS, ...TYPES_PRIX];
const COURS = { divine: 1, chaos: 1 / 25, exalted: 1 / 300, aug: 1 / 1500 };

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

test('adresses lues : la liste des ligues et les types d\'objets du marché, rien d\'autre', () => {
  assert.match(adressePrix({ type: 'ligues' }), /^https:\/\/poe\.ninja\//);
  for (const type of TYPES_PRIX) assert.match(adressePrix({ type, ligue: 'HC Early Access' }), /league=HC%20Early%20Access&type=Unique/);
  assert.match(adressePrix({ type: TYPE_COURS, ligue: 'Standard' }), /exchange\/current\/overview\?league=Standard&type=Currency$/);
  assert.match(adressePrix({ type: 'Runes', ligue: 'Standard' }), /exchange\/current\/overview\?league=Standard&type=Runes$/);
  assert.match(adressePrix({ type: 'PrecursorTablets', ligue: 'Standard' }), /stash\/current\/item\/overview/);
  for (const d of [{}, { type: 'Builds', ligue: 'Standard' }, { type: 'Runes' }, { type: 'UniqueWeapons' }, { type: 'UniqueWeapons', ligue: 'x&type=y' }, { type: 'UniqueWeapons', ligue: 'a'.repeat(80) }]) assert.equal(adressePrix(d), null);
});

test('prix : la même monnaie partout, et la bonne version de l\'Unique', async () => {
  const lire = async (ligue) => tablePrix(await Promise.all(TYPES.map((type) => fauxPrix({ type, ligue }))));
  const t = await lire('Conquerors of Wraeclast');
  const proche = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} au lieu de ${b}`);
  for (const [id, v] of Object.entries({ divine: 1, chaos: 0.04, exalted: 1 / 300, annul: 0.38, aug: 0.0007 })) proche(t.cours[id], v);
  assert.equal(t.cours.scrap, undefined, 'pas une monnaie de vente');
  assert.equal(prixUnique(t, 'Mjölner', 'Torment Club').divins, 0.2);
  assert.equal(prixUnique(t, 'Mjölner', 'Runemastered Torment Club').divins, 2.9);
  assert.equal(prixUnique(t, 'Mjölner', 'Runeforged Torment Club').base, 'Torment Club', 'version sans annonce : celle de départ');
  assert.equal(prixUnique(t, 'Mageblood', 'Utility Belt').peuSur, true);
  assert.equal(prixUnique(t, 'Inconnu', 'X'), null);
  assert.equal(prixUnique(null, 'Mjölner', 'X'), null);
  // petite ligue où tout se compte en Orbes exaltés
  const hc = await lire('HC Conquerors of Wraeclast');
  proche(prixUnique(hc, 'Mjölner', 'Torment Club').divins, 0.2);
  for (const [id, v] of Object.entries({ divine: 1, exalted: 0.01, chaos: 0.1, aug: 0.0007 })) proche(hc.cours[id], v);
  assert.deepEqual(await lire('Standard'), { cours: {}, lignes: {} });
});

test('montants : la monnaie que les joueurs emploient à ce prix-là, et toutes les autres', () => {
  assert.deepEqual([440, 3.52, 1, 0.5, 0.04, 0.02, 0.0034, 0.002, 0.0001].map((d) => montant(d, COURS)), ['440 Orbes divins', '3,5 Orbes divins', '1 Orbe divin', '13 Orbes du chaos', '1 Orbe du chaos', '6 Orbes exaltés', '1 Orbe exalté', "3 Orbes d'augmentation", "moins d'un Orbe d'augmentation"]);
  // une ligue où l'Orbe exalté vaut plus que l'Orbe du chaos : l'ordre suit les cours
  assert.equal(montant(0.5, { divine: 1, exalted: 0.2, chaos: 0.01 }), '2,5 Orbes exaltés');
  assert.equal(montant(0.5, { divine: 1 }), '0,5 Orbe divin', 'sans autre cours');
  assert.equal(montant(2, undefined), '2 Orbes divins');
  assert.deepEqual(autresMonnaies(0.5, { ...COURS, annul: 0.38, mirror: 2300 }).map((m) => [m.texte, m.usuelle]), [['0,5 Orbe divin', true], ["1,3 Orbe d'annulation", false], ['150 Orbes exaltés', true], ["750 Orbes d'augmentation", true]]);
  assert.equal(coursDivin(COURS), '25 Orbes du chaos, 300 Orbes exaltés');
  assert.equal(coursDivin({}), null);
});

test('monnaies : leurs noms sont ceux du jeu', () => {
  const duJeu = new Set([...banc.data.objets.artisanat.values()].map((a) => a.nom.fr));
  for (const [nom] of Object.values(MONNAIES)) assert.ok(duJeu.has(nom), nom);
});

test('marché officiel : un Unique par son nom anglais, un Rare par sa base et ses affixes', () => {
  const [enCours] = ligues;
  assert.equal(adresseMarche(enCours), 'https://pathofexile2.com/trade/search/poe2/Conquerors%20of%20Wraeclast');
  assert.equal(adresseMarche(ligues.find((l) => l.groupe === 'finie')), null, "le marché officiel n'a pas les ligues terminées");
  assert.deepEqual(aChercher({ rarity: 'UNIQUE', nameEn: "Kaom's Heart", baseEn: 'Conqueror Plate' }, null), { nom: "Kaom's Heart", unique: true, affixes: [] });

  const rare = { rarity: 'RARE', classe: 'Ring', baseEn: 'Sapphire Ring', explicits: ['+100 to maximum Life', '+40% to Fire Resistance', 'Adds 10 to 20 Fire Damage to Attacks', 'Ligne que personne ne connaît 12'] };
  assert.deepEqual(aChercher(rare, ids), { nom: 'Sapphire Ring', unique: false, affixes: [
    { texte: '# to maximum Life', min: 80 }, { texte: '#% to Fire Resistance', min: 32 }, { texte: 'Adds # to # Fire Damage to Attacks', min: 12 },
  ] });

  // sur une armure, l'Armure est « locale » ; sur une bague, non
  const armure = (classe) => aChercher({ rarity: 'MAGIC', classe, baseEn: 'X', explicits: ['50% increased Armour'] }, ids).affixes[0].texte;
  assert.equal(armure('Body Armour'), '#% increased Armour (Local)');
  assert.equal(armure('Ring'), '#% increased Armour');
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
  const t = { cours: COURS, lignes: { A: [['B', 2, 50]], C: [['D', 0.5, 50]] } };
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
  const routes = marcheRoutes({ store: banc.store, data: banc.data, lire, lireIds: lireIdsMarche, lireNoms: lireNomsMarche });
  const prix = (ligue) => { const h = matchRoute(routes, 'GET', '/api/marche/prix'); return h.handler({ params: {}, query: { ligue }, body: {} }); };
  await Promise.all([prix(), prix(), prix()]);
  assert.equal(lectures, 1 + TYPES.length, 'demandée trois fois, lue une seule');
  panne = true;
  assert.equal((await prix()).cours.annul, 0.38);
  await assert.rejects(prix('Fate of the Vaal'), /ne répondent pas/);
  panne = false;
  assert.equal((await prix('Fate of the Vaal')).cours.annul, 0.38, 'on réessaie ensuite');
});

test('outil d\'IA : un Unique, un équipement, une ligue sans prix', async () => {
  const lire = async (args) => { const r = await banc.appeler('prix_marche', args); assert.equal(r.erreur, false, r.texte); return r.json; };
  const kaom = await lire({ objet: 'Cœur de Kaom' });
  assert.deepEqual([kaom.ligue, kaom.prix, kaom.annonces], ['Conquerors of Wraeclast', '13 Orbes du chaos', 280]);
  assert.deepEqual([kaom.aChercher, kaom.unOrbeDivin], ["Kaom's Heart", '25 Orbes du chaos, 300 Orbes exaltés']);
  assert.ok(kaom.autresMonnaies.includes('150 Orbes exaltés'));
  assert.match(kaom.marcheOfficiel, /^https:\/\/pathofexile2\.com\/trade/);
  assert.match((await lire({ objet: "Kaom's Heart", ligue: 'Fate of the Vaal' })).ligueFinie, /terminée/);
  assert.match((await lire({ objet: "Kaom's Heart", ligue: 'Standard' })).sansPrix, /Aucun prix publié/);
  assert.ok((await banc.appeler('prix_marche', { objet: 'Objet inventé' })).erreur);

  await banc.appeler('creer_build', { nom: 'Prix', classe: 'Titan', type: 'evolutif' });
  await banc.appeler('etapes_build', { action: 'ouvrir', etape: 'Fin de jeu' });
  await banc.appeler('equiper_objet', { emplacement: 'Body Armour', unique: "Kaom's Heart" });
  await banc.appeler('equiper_objet', { emplacement: 'Ring 1', base: 'Bague de saphir', rarete: 'RARE', mods: ['+100 to maximum Life'] });
  const b = await lire({});
  assert.deepEqual([b.etape, b.totalDesUniques], ['Fin de jeu', '13 Orbes du chaos']);
  assert.match(JSON.stringify(b.objets), /dépend des affixes/);
  assert.deepEqual(b.objets.find((o) => o.rarete === 'RARE').affixesAChercher, ['# to maximum Life (au moins 80)']);
  assert.equal((await lire({ etape: 'Acte 1' })).totalDesUniques, 'aucun Unique équipé');
});

// ---------------------------------------------------------------- L'espace « Marché »

const lireBourse = async (ligue = 'Conquerors of Wraeclast') => tableBourse(await Promise.all(TYPES_BOURSE.map(async (type) => ({ type, reponse: await fauxPrix({ type, ligue }) }))));
const lesArticles = async () => articlesDuMarche({
  data: banc.data, noms: lireNomsMarche(), bourse: await lireBourse(),
  table: tablePrix(await Promise.all(TYPES.map((type) => fauxPrix({ type, ligue: 'Conquerors of Wraeclast' })))),
});

test('rayons : chaque type une seule fois, des mots qui ne se confondent pas avec un objet', () => {
  const types = RAYONS.flatMap((r) => r.types.map(([t]) => t));
  assert.equal(new Set(types).size, types.length);
  assert.equal(rayonDeType.size, types.length);
  assert.deepEqual([...TYPES_BOURSE, ...TYPES_PRIX].sort(), [...types].sort());
  for (const { mot } of RAYONS) assert.match(mot, /^[a-z]+$/);
});

test('articles : un nom français, une fiche du wiki, un identifiant à lui, qui a toujours une majuscule ou un tiret bas', async () => {
  const articles = await lesArticles();
  assert.equal(new Set(articles.map((a) => a.id)).size, articles.length);
  for (const a of articles) assert.match(a.id, /[A-Z_]/, a.id);
  const parNom = (fr) => articles.filter((a) => a.nom.fr === fr);
  const [divin] = parNom('Orbe divin');
  assert.deepEqual([divin.rayon, divin.wiki.rubrique, divin.divins, divin.semaine], ['monnaies', 'artisanat', 1, { tendance: -40, courbe: [5, -20, -40], repere: undefined }]);
  assert.equal(parNom('Orbe divin').length, 1);
  assert.equal(articles.find((a) => a.nom.en === 'Omen of Whittling').peuSur, true, 'quatre ventes');

  // un Unique du wiki sans prix y est aussi, une base runomaîtrisée est une version de son Unique
  const mjolner = articles.filter((a) => a.nom.en === 'Mjölner');
  assert.deepEqual(mjolner.map((a) => [a.divins, !!a.secondaire]), [[0.2, false], [2.9, true]]);
  assert.deepEqual(autresVersions(articles, mjolner[0]), [mjolner[1]]);
  assert.ok(articles.some((a) => a.unique && a.divins === null));
  // vendue sans avoir de fiche : son nom français vient de la table du marché
  const tablette = articles.find((a) => a.nom.en === 'Season of the Hunt');
  assert.deepEqual([tablette.nom.fr, tablette.rayon, tablette.wiki], ['Saison de la chasse', 'tablettes', undefined]);
});

test('niveaux et raretés : autant d\'articles, d\'une même famille ; la fiche du wiki mène au plus cher', async () => {
  const articles = await lesArticles();
  const gemme = articles.find((a) => a.nom.en === 'Uncut Skill Gem' && a.niveau === 20);
  assert.equal(gemme.precision.fr, 'niveau 20');
  assert.equal(gemme.id, `${gemme.famille}-20`);
  assert.deepEqual(autresVersions(articles, gemme).map((a) => a.niveau), [19]);
  assert.equal(articleParId(articles, gemme.famille), gemme);
  assert.equal(articleParId(articles, `${gemme.famille}-19`).niveau, 19);
  assert.equal(articleParId(articles, 'Inconnu'), null);
  assert.deepEqual(articles.filter((a) => a.nom.en === 'Breach Tablet').map((a) => a.precision.fr), ['Normale', 'Magique', 'Rare']);
  // personne ne la vend, mais elle a une fiche
  assert.equal(ficheParId(banc.data, 'CurrencyIdentification').rubrique, 'artisanat');
  assert.equal(ficheParId(banc.data, 'Inconnu'), null);
  assert.deepEqual([seVend('gemmes', { kind: 'lineage' }), seVend('gemmes', { kind: 'active' }), seVend('passifs', {})], [true, false, false]);
});

test('trois prix : divin, chaos, exalté, et celui dans lequel l\'objet se vend', () => {
  assert.deepEqual(troisPrix(0.5, COURS).map((p) => [p.valeur, p.nom, p.usuelle]), [['0,5', 'Orbe divin', false], ['12,5', 'Orbes du chaos', true], ['150', 'Orbes exaltés', false]]);
  assert.deepEqual(troisPrix(2, { divine: 1 }).map((p) => p.valeur), ['2', null, null]);
  assert.deepEqual([3137, 16.74, 0.5, 0.0027, 0.00001].map(precis), ['3\u202f137', '16,7', '0,5', '0,0027', 'moins de 0,0001']);
  assert.equal(pourcent(-8.4), '−8\u00a0%');
  assert.equal(tendanceEnClair({ tendance: 67, repere: 'divine' }), '+67\u00a0% en 7 jours, compté en Orbes divins');
});

test('une réponse arrivée en partie se dit, et la Bourse a sa route', async () => {
  const lire = async (d) => { if (d.type === 'Runes') throw new Error('coupé'); return fauxPrix(d); };
  const routes = marcheRoutes({ store: banc.store, data: banc.data, lire, lireIds: lireIdsMarche, lireNoms: lireNomsMarche });
  const r = await matchRoute(routes, 'GET', '/api/marche/bourse').handler({ params: {}, query: {}, body: {} });
  assert.equal(r.complet, false);
  assert.ok(r.articles.some((a) => a.en === 'Divine Orb') && Number.isFinite(Date.parse(r.lu)));
});

test('outil d\'IA : une monnaie, un objet à plusieurs niveaux, une base, un nom approché', async () => {
  const lire = async (objet) => (await banc.appeler('prix_marche', { objet })).json;
  assert.deepEqual([(await lire('Orbe divin')).objet, (await lire('Orbe divin')).prix], ['Orbe divin', '1 Orbe divin']);
  assert.equal((await lire("Gemme d'aptitude brute")).objets.length, 2);
  assert.equal((await lire("Gemme d'aptitude brute (niveau 20)")).prix, '3,5 Orbes divins');
  assert.match((await lire('Bague de saphir')).prix, /dépend des affixes/);
  const proches = await lire('gemme brute niveau 19');
  assert.match(proches.aucunObjetDeCeNom, /plus proches/);
  assert.deepEqual(proches.objets.map((o) => o.objet), ["Gemme d'aptitude brute (niveau 19)"]);
});

test('en ligne : une réponse se garde jusqu\'aux prix suivants, avec l\'heure où elle a été faite', async () => {
  const [avantFetch, avantCaches] = [globalThis.fetch, globalThis.caches];
  const garde = new Map();
  let age = 480;
  globalThis.fetch = async () => new Response('{}', { headers: { age: String(age) } });
  globalThis.caches = { default: { match: async (k) => garde.get(k.url)?.clone(), put: async (k, r) => void garde.set(k.url, r) } };
  try {
    const demander = (type) => handleMarche(new Request(`https://site.test/marche?type=${type}&ligue=Standard`), () => {});
    const r = await demander('Runes');
    assert.match(r.headers.get('cache-control'), /max-age=120$/);
    assert.ok(Math.abs(Date.now() - Date.parse(r.headers.get('x-prix-du')) - 480_000) < 5000);
    age = 3000;
    assert.match((await demander('Essences')).headers.get('cache-control'), /max-age=60$/, 'toujours un peu');
    assert.equal((await demander('Builds')).status, 400);
  } finally {
    globalThis.fetch = avantFetch;
    globalThis.caches = avantCaches;
  }
});
