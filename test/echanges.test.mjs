// Échanges avec Path of Building et avec le Planificateur de Build du jeu : src/core/echanges.mjs, les routes
// partagées et les routes de l'outil local (src/server/echanges.mjs). Dossiers temporaires seulement : ni Path of
// Building, ni le jeu, ni builds/ de cet ordinateur ne sont lus ou modifiés.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { loadData } from '../src/server/data.mjs';
import { buildToPobXml, encodePobCode } from '../src/server/pob.mjs';
import { createApp } from '../src/server/app.mjs';
import { creerEchanges, dossierDesBuilds, empreinteNom, exeDePiste } from '../src/server/echanges.mjs';
import { AUTEUR_JEU, EMPLACEMENTS_JEU, buildLie, fichierJeu, nomDeFichier, planJeu, resumePob } from '../src/core/echanges.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { createBuild, normalizeBuild, SLOTS } from '../src/core/build-model.mjs';
import { disqueMemoire } from './outils-mcp.mjs';
import { reponsePoe } from './reponse-poe.mjs';

const data = loadData();
const g = data.graph;
const parNom = (en) => Object.values(g.tree.nodes).find((x) => x.nameEn === en);
const gemme = (en) => data.gems.find((x) => x.nameEn === en && !x.id.includes('Unique'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aide-echanges-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function duelliste({ level = 60 } = {}) {
  const b = normalizeBuild(createBuild({ name: 'Lame', class: 'Duelist', ascendancy: 'Master at Arms', level }));
  applyOp(data, b, { op: 'allocate', nodes: ['Manifold Master'] });
  applyOp(data, b, { op: 'allocate', nodes: ['Lessons in War'], variant: 2 });
  applyOp(data, b, { op: 'allocate', nodes: ['Weapon Mastery: Malice'], weaponSet: 3 });
  // une notable hors de l'ascendance : le chemin passe par des nœuds d'attribut
  const depart = b.tree.nodes.length;
  const notable = Object.values(g.tree.nodes).filter((n) => n.type === 'notable' && !n.ascendancy).find((n) => {
    const essai = structuredClone(b);
    applyOp(data, essai, { op: 'allocate', nodes: [n.id] });
    return essai.tree.nodes.length - depart > 4 && essai.tree.nodes.some((id) => g.node(id).isAttribute);
  });
  applyOp(data, b, { op: 'allocate', nodes: [notable.id] });
  applyOp(data, b, { op: 'setAllAttributes', attribute: 'Force' });
  applyOp(data, b, { op: 'addSkill', gems: ['Perforation', { gemId: gemme('Brink I').id }], label: 'Attaque' });
  applyOp(data, b, { op: 'equip', slot: 'Ceinture', unique: 'La Grinceinture' });
  return b;
}

/** Faux ordinateur : dossier Documents, Path of Building (programme vide), jeu installé ou non. */
function ordinateur(nom, { jeu = true, pob = true } = {}) {
  const documents = path.join(tmp, nom, 'Documents');
  const builds = path.join(documents, 'Path of Building (PoE2)', 'Builds');
  const programme = path.join(tmp, nom, 'PoB', 'Path of Building-PoE2.exe');
  fs.mkdirSync(pob ? builds : documents, { recursive: true });
  if (jeu) fs.mkdirSync(path.join(documents, 'My Games', 'Path of Exile 2'), { recursive: true });
  if (pob) {
    fs.mkdirSync(path.dirname(programme), { recursive: true });
    fs.writeFileSync(programme, '');
  }
  const lances = [];
  const echanges = creerEchanges({ graph: g, chercher: async () => ({ documents, exe: pob ? programme : null }), lancer: async (exe) => (lances.push(exe), { dejaOuvert: false }) });
  return { documents, builds, programme, lances, echanges, planner: path.join(documents, 'My Games', 'Path of Exile 2', 'BuildPlanner') };
}

async function outil(echanges) {
  const { app, store } = await createApp({ disque: disqueMemoire(), echanges });
  const serveur = http.createServer(app);
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const { port } = serveur.address();
  // http.request plutôt que fetch : il faut pouvoir écrire n'importe quels en-têtes Host et Origin
  const appel = (methode, url, corps, entetes = {}) =>
    new Promise((ok, non) => {
      const r = http.request({ host: '127.0.0.1', port, method: methode, path: url, headers: { ...(corps ? { 'Content-Type': 'application/json' } : {}), ...entetes } }, (res) => {
        let s = '';
        res.setEncoding('utf8').on('data', (d) => (s += d)).on('end', () => ok({ statut: res.statusCode, corps: JSON.parse(s || '{}') }));
      });
      r.on('error', non);
      r.end(corps ? JSON.stringify(corps) : undefined);
    });
  return { appel, store, port, fermer: () => new Promise((ok) => serveur.close(ok)) };
}

// ------------------------------------------------------------ lire Path of Building
test('en-tête d\'un build de Path of Building : classe, ascendance, niveau, fichier écrit en entier', () => {
  const xml = buildToPobXml(duelliste(), data);
  assert.deepEqual(resumePob(xml, g), { complet: true, niveau: 60, classe: 'Duelist', ascendance: 'Master at Arms' });
  assert.equal(resumePob(xml.slice(0, -30), g).complet, false, 'fichier en cours d\'écriture');
  assert.equal(resumePob('<PathOfBuilding><Build/></PathOfBuilding>', g), null, 'build de PoE1');
  assert.equal(resumePob('autre chose', g), null);
  assert.equal(nomDeFichier('Ligue/Ma Lame.xml'), 'Ma Lame');
  assert.equal(nomDeFichier('Unnamed build.xml'), null);
  assert.equal(nomDeFichier('Download information not found.xml'), null, 'nom donné par PoB quand le site l\'ouvre');
});

test('dossier des builds de PoB : celui par défaut, ou celui choisi dans ses options', () => {
  const o = ordinateur('dossiers');
  assert.equal(dossierDesBuilds({ documents: o.documents, exe: null }), o.builds);
  const autre = path.join(tmp, 'dossiers', 'Mes & builds');
  fs.mkdirSync(autre);
  fs.writeFileSync(path.join(o.documents, 'Path of Building (PoE2)', 'Settings.xml'), `<PathOfBuilding2>\n<Misc theme="x" buildPath="${autre.replace(/&/g, '&amp;')}/" betaTest="false"/>\n</PathOfBuilding2>`);
  assert.equal(path.resolve(dossierDesBuilds({ documents: o.documents, exe: null })), autre);
  assert.equal(dossierDesBuilds({ documents: path.join(tmp, 'rien'), exe: null }), null);
});

test('programme trouvé depuis le registre, un dossier ou un raccourci ; jamais un autre programme', () => {
  const { programme } = ordinateur('programme');
  assert.equal(exeDePiste(`"${programme}" "%1"`), programme);
  assert.equal(exeDePiste(programme), programme);
  assert.equal(exeDePiste(path.dirname(programme)), programme);
  assert.equal(exeDePiste(process.execPath), null, 'un autre programme');
  assert.equal(exeDePiste(path.join(tmp, 'absent', 'Path of Building-PoE2.exe')), null);
  assert.equal(exeDePiste(''), null);
});

test('outil local : la liste des personnages, puis l\'import, puis la mise à jour', async () => {
  const o = ordinateur('import');
  const t = await outil(o.echanges);
  try {
    assert.deepEqual((await t.appel('GET', '/api/pob/etat')).corps, { installe: true, dossier: o.builds, builds: [], jeu: true });
    assert.deepEqual((await t.appel('POST', '/api/pob/ouvrir')).corps, { installe: true, dejaOuvert: false });
    assert.deepEqual(o.lances, [o.programme]);

    fs.mkdirSync(path.join(o.builds, 'Ligue'));
    const fichier = path.join(o.builds, 'Ligue', 'Épée du Nord.xml');
    fs.writeFileSync(fichier, buildToPobXml(duelliste(), data));
    fs.writeFileSync(path.join(o.builds, 'notes.xml'), '<autre/>');
    const { builds } = (await t.appel('GET', '/api/pob/etat')).corps;
    assert.deepEqual(builds.map((b) => [b.fichier, b.nom, b.niveau, b.ascendance, b.complet]), [['Ligue/Épée du Nord.xml', 'Épée du Nord', 60, 'Master at Arms', true]]);

    const lire = async () => (await t.appel('GET', `/api/pob/fichier?f=${encodeURIComponent('Ligue/Épée du Nord.xml')}`)).corps;
    const lu = await lire();
    const r = (await t.appel('POST', '/api/pob/import', { code: lu.xml, fichier: lu.fichier, modifieLe: lu.modifieLe })).corps;
    assert.equal(r.build.name, 'Épée du Nord');
    assert.deepEqual(r.build.pob, { fichier: 'Ligue/Épée du Nord.xml', modifieLe: lu.modifieLe });
    const id = r.build.id;
    assert.equal(t.store.state.activeBuildId, id);
    assert.deepEqual((await t.appel('GET', '/api/builds')).corps.find((b) => b.id === id).pob, r.build.pob);

    // rien n'a changé dans PoB : aucun brouillon, même après avoir renommé et annoté le build ici
    await t.appel('POST', `/api/builds/${id}/ops`, { ops: [{ op: 'rename', name: 'Ma Lame' }, { op: 'setNotes', notes: 'À moi' }] });
    await t.appel('POST', `/api/builds/${id}/validate`);
    const pareil = (await t.appel('POST', '/api/pob/import', { code: lu.xml, fichier: lu.fichier, modifieLe: lu.modifieLe, dans: id })).corps.build;
    assert.equal(pareil.id, id);
    assert.ok(!pareil.pending, `réimport identique : ${pareil.pendingChanges}`);

    // le personnage a progressé : mise à jour en brouillon, le nom et les notes restent
    const b = duelliste({ level: 71 });
    applyOp(data, b, { op: 'addSkill', gems: ['Arc électrique'] });
    fs.writeFileSync(fichier, buildToPobXml(b, data));
    const lu2 = await lire();
    const maj = (await t.appel('POST', '/api/pob/import', { code: lu2.xml, fichier: lu2.fichier, modifieLe: lu2.modifieLe, dans: id })).corps.build;
    assert.deepEqual([maj.id, maj.name, maj.notes, maj.level], [id, 'Ma Lame', 'À moi', 71]);
    assert.deepEqual(maj.pendingChanges, ['niveau', 'gemmes']);
    assert.equal(maj.skills[0].id, r.build.skills[0].id, 'groupe de gemmes reconnu');
    assert.equal(maj.pob.modifieLe, lu2.modifieLe);
    assert.equal((await t.appel('GET', '/api/builds')).corps.length, 1, 'aucun doublon');

    // une copie n'est plus reliée à Path of Building
    const copie = (await t.appel('POST', `/api/builds/${id}/duplicate`)).corps;
    assert.equal(copie.pob, undefined);
    assert.equal((await t.appel('POST', '/api/sandbox/open', { fromBuild: id })).corps.pob, undefined);
  } finally {
    await t.fermer();
  }
});

test('personnage que Path of Building vient de recevoir : importé sans y être enregistré', async () => {
  const o = ordinateur('recu');
  const { appel, store, fermer } = await outil(o.echanges);
  const reponse = path.join(path.dirname(o.programme), 'poe_api_response.json');
  const ecrire = (r) => fs.writeFileSync(reponse, typeof r === 'string' ? r : JSON.stringify(r));
  const recu = async () => (await appel('GET', '/api/pob/etat')).corps.recu;
  const lame = duelliste();
  try {
    assert.equal(await recu(), undefined, 'aucune réponse gardée');
    // ses autres réponses, ou un fichier à moitié écrit : rien à importer
    for (const autre of ['', '{"characters":[{"name":"Lame","class":"Duelist2"}]}', '{"error":{"code":1}}', { character: { name: 'Lame', class: 'Duelist' } }, JSON.stringify(reponsePoe(lame, data)).slice(0, -40)]) {
      ecrire(autre);
      assert.equal(await recu(), undefined);
    }
    assert.equal((await appel('GET', '/api/pob/personnage')).statut, 400);

    ecrire(reponsePoe(lame, data));
    const r = await recu();
    assert.deepEqual([r.nom, r.niveau, r.classe, r.ascendance, r.ligue, r.personnage, r.complet], ['Lame', 60, 'Duelist', 'Master at Arms', 'Standard', empreinteNom('Lame'), true]);
    const lu = (await appel('GET', '/api/pob/personnage')).corps;
    const un = (await appel('POST', '/api/personnage/import', lu)).corps;
    assert.deepEqual(un.warnings, []);
    assert.equal(un.build.name, 'Lame');
    assert.deepEqual([...un.build.tree.nodes].sort(), [...lame.tree.nodes].sort());
    assert.deepEqual(un.build.tree.weaponSet3, lame.tree.weaponSet3);
    assert.deepEqual(un.build.tree.variants, lame.tree.variants);
    assert.equal(un.build.items.Belt.uniqueId, lame.items.Belt.uniqueId);

    // enregistré ensuite dans Path of Building : c'est le même personnage, son empreinte y est
    const pobXml = buildToPobXml(lame, data).replace('</PathOfBuilding2>', `<Import lastAccountHash="a" lastCharacterHash="${empreinteNom('Lame')}" exportParty="false"/></PathOfBuilding2>`);
    fs.writeFileSync(path.join(o.builds, 'Lame.xml'), pobXml);
    const enregistre = (await appel('GET', '/api/pob/etat')).corps.builds[0];
    assert.equal(enregistre.personnage, r.personnage);
    assert.equal(buildLie(store.list(), enregistre)?.id, un.build.id);
    const { xml, ...f } = (await appel('GET', '/api/pob/fichier?f=Lame.xml')).corps;
    const deux = (await appel('POST', '/api/pob/import', { code: xml, fichier: f.fichier, personnage: f.personnage, modifieLe: f.modifieLe, dans: un.build.id })).corps;
    assert.equal(deux.build.id, un.build.id);
    assert.deepEqual(store.get(un.build.id).pob, { fichier: 'Lame.xml', personnage: r.personnage, modifieLe: f.modifieLe });
    assert.equal(store.list().filter((b) => b.name === 'Lame').length, 1);

    for (const h of [{ Origin: 'https://exemple.com' }, { 'Sec-Fetch-Site': 'cross-site' }]) assert.equal((await appel('GET', '/api/pob/personnage', null, h)).statut, 403);
  } finally {
    await fermer();
  }
});

test('build déjà importé d\'un personnage : par son fichier d\'abord, puis par son empreinte', () => {
  const b = (id, pob) => ({ id, ...(pob ? { pob } : {}) });
  const id = (builds, depuis) => buildLie(builds, depuis)?.id ?? null;
  const liste = [b('main'), b('A', { fichier: 'A.xml', personnage: 'x' }), b('B', { fichier: 'B.xml', personnage: 'x' })];
  assert.equal(id(liste, { fichier: 'B.xml', personnage: 'x' }), 'B');
  assert.equal(id(liste, { fichier: 'C.xml', personnage: 'x' }), null, 'un autre build de Path of Building reste un autre build');
  assert.equal(id(liste, { personnage: 'x' }), 'A');
  assert.equal(id([...liste, b('direct', { personnage: 'x' })], { personnage: 'x' }), 'direct');
  assert.equal(id([...liste, b('direct', { personnage: 'x' })], { fichier: 'C.xml', personnage: 'x' }), 'direct');
  assert.equal(id(liste, { personnage: 'y' }), null);
  assert.equal(id(liste, { fichier: 'Z.xml' }), null);
});

test('un code collé s\'importe toujours comme avant, et peut mettre à jour un build', async () => {
  const t = await outil(ordinateur('code').echanges);
  try {
    const code = encodePobCode(buildToPobXml(duelliste(), data));
    const r = (await t.appel('POST', '/api/pob/import', { code })).corps.build;
    assert.deepEqual([r.name, r.pob], ['Lame', undefined]);
    const maj = (await t.appel('POST', '/api/pob/import', { code, dans: r.id })).corps.build;
    assert.deepEqual([maj.id, !!maj.pending], [r.id, false]);
    assert.equal((await t.appel('POST', '/api/pob/import', { code: buildToPobXml(duelliste(), data), fichier: 'Unnamed build.xml' })).corps.build.name, "Maître d'armes niveau 60");
  } finally {
    await t.fermer();
  }
});

test('seuls les fichiers de la liste se lisent : pas de sortie du dossier', async () => {
  const o = ordinateur('chemins');
  fs.writeFileSync(path.join(o.documents, 'secret.xml'), buildToPobXml(duelliste(), data));
  const t = await outil(o.echanges);
  try {
    for (const f of ['../../secret.xml', '..\\..\\secret.xml', path.join(o.documents, 'secret.xml'), 'absent.xml', '']) {
      const r = await t.appel('GET', `/api/pob/fichier?f=${encodeURIComponent(f)}`);
      assert.equal(r.statut, 400, f);
      assert.match(r.corps.error, /Path of Building n'a pas/);
    }
  } finally {
    await t.fermer();
  }
});

test('un site visité dans le même navigateur ne peut ni ouvrir de programme ni écrire de fichier', async () => {
  const o = ordinateur('origine');
  const t = await outil(o.echanges);
  try {
    const id = t.store.add(duelliste()).id;
    const refuses = [{ Origin: 'https://exemple.test' }, { Host: 'exemple.test' }, { Origin: 'null' }, { 'Sec-Fetch-Site': 'cross-site' }];
    for (const e of refuses) {
      for (const [m, u] of [['GET', '/api/pob/etat'], ['GET', '/api/pob/fichier?f=x.xml'], ['POST', '/api/pob/ouvrir'], ['POST', `/api/builds/${id}/jeu`]]) {
        assert.equal((await t.appel(m, u, undefined, e)).statut, 403, `${m} ${u} ${JSON.stringify(e)}`);
      }
    }
    assert.deepEqual(o.lances, []);
    assert.ok(!fs.existsSync(o.planner));
    assert.equal((await t.appel('GET', '/api/pob/etat', undefined, { Origin: `http://localhost:${t.port}`, 'Sec-Fetch-Site': 'same-origin' })).statut, 200);
  } finally {
    await t.fermer();
  }
});

test('Path of Building absent : rien n\'est lancé, et il est retrouvé dès qu\'il est installé', async () => {
  const o = ordinateur('absent', { pob: false });
  const programme = path.join(tmp, 'absent', 'Path of Building-PoE2.exe');
  let recherches = 0;
  const e = creerEchanges({ graph: g, chercher: async () => (recherches++, { documents: o.documents, exe: exeDePiste(programme) }), lancer: async () => ({ dejaOuvert: true }) });
  assert.deepEqual(await e.etat(), { installe: false, dossier: null, builds: [], jeu: true });
  assert.deepEqual(await e.ouvrir(), { installe: false });
  await e.etat();
  assert.equal(recherches, 2, 'la relecture régulière ne relance pas la recherche');
  fs.writeFileSync(programme, '');
  assert.equal((await e.etat({ encore: true })).installe, true);
  assert.deepEqual(await e.ouvrir(), { installe: true, dejaOuvert: true });
  assert.equal(recherches, 3, 'trouvé une fois pour toutes');
});

// ------------------------------------------------------------ Planificateur de Build du jeu
const CHAMPS = {
  plan: ['name', 'author', 'description', 'ascendancy', 'passives', 'skills', 'inventory_slots'],
  passif: ['id', 'weapon_set', 'additional_text'],
  aptitude: ['id', 'additional_text', 'support_skills'],
  objet: ['inventory_id', 'slot_x', 'slot_y', 'additional_text'],
};
const seulement = (o, champs) => assert.deepEqual(Object.keys(o).filter((k) => !champs.includes(k)), []);

test('fichier .build : identifiants du jeu, Ensembles d\'armes, choix écrits en note', () => {
  const b = duelliste();
  const { fichier, contenu, avertissements } = planJeu(b, data);
  assert.equal(fichier, 'Lame.build');
  const p = JSON.parse(contenu);
  seulement(p, CHAMPS.plan);
  assert.deepEqual([p.name, p.author, p.ascendancy], ['Lame', AUTEUR_JEU, g.ascById['Master at Arms'].internalId]);
  assert.match(p.description, /^Maître d'armes, niveau 60\./);
  for (const x of p.passives) seulement(x, CHAMPS.passif);
  assert.equal(p.passives.length, b.tree.nodes.length);
  assert.ok(p.passives.every((x) => x.id && !/^\d+$/.test(x.id)), 'identifiants PassiveSkills.Id');

  const de = (en) => p.passives.find((x) => x.id === parNom(en).stringId);
  assert.match(de('Lessons in War').additional_text, /^Choisir : /);
  // le format ne connaît que les Ensembles I et II : le troisième est dit en note
  assert.equal(de('Weapon Mastery: Malice').weapon_set, undefined);
  assert.equal(de('Weapon Mastery: Malice').additional_text, "Ensemble d'armes n°3");
  assert.ok(avertissements.some((a) => /Ensemble d'armes n°3/.test(a)));
  assert.ok(p.passives.some((x) => x.additional_text === 'Choisir : Force'));

  assert.equal(p.skills.length, 1);
  seulement(p.skills[0], CHAMPS.aptitude);
  const perforation = data.gemsById.get(b.skills[0].gems[0].gemId);
  assert.equal(p.skills[0].id, perforation.itemId || perforation.id);
  assert.deepEqual(p.skills[0].support_skills, [gemme('Brink I').itemId]);
  assert.equal(p.skills[0].additional_text, 'Niveau 20\nAttaque');

  assert.equal(p.inventory_slots.length, 1);
  seulement(p.inventory_slots[0], CHAMPS.objet);
  assert.equal(p.inventory_slots[0].inventory_id, 'Belt1');
  assert.match(p.inventory_slots[0].additional_text, /^<rgb\(175, 96, 37\)>\{<b>\{La Grinceinture\}/);
});

test('fichier .build : méta-gemmes décrites, gemmes et groupes désactivés laissés de côté', () => {
  const b = normalizeBuild(createBuild({ name: 'Orages {test}', class: 'Sorceress', level: 80 }));
  const meta = data.gems.find((x) => x.kind === 'meta' && x.obtention === 'taillable');
  const sorts = data.gems.filter((x) => x.kind === 'skill' && x.obtention === 'taillable').slice(0, 2);
  const soutien = data.gems.find((x) => x.kind === 'support' && x.obtention === 'taillable');
  const gem = (d, plus = {}) => ({ gemId: d.id, level: 20, quality: 0, enabled: true, ...plus });
  b.skills = [
    { id: 'a', label: '', enabled: true, gems: [gem(meta), gem(sorts[0]), gem(soutien)] },
    { id: 'b', label: '', enabled: true, gems: [gem(sorts[1], { level: 12, quality: 10 }), gem(soutien, { enabled: false })] },
    { id: 'c', label: '', enabled: false, gems: [gem(sorts[1])] },
  ];
  const { contenu, avertissements } = planJeu(b, data);
  const p = JSON.parse(contenu);
  assert.equal(p.name, 'Orages test');
  assert.equal(p.ascendancy, undefined);
  assert.deepEqual(p.skills.map((s) => s.id), [sorts[0], sorts[1]].map((x) => x.itemId || x.id));
  assert.match(p.skills[0].additional_text, new RegExp(`Méta-gemme ${meta.name}`));
  assert.deepEqual([p.skills[1].additional_text, p.skills[1].support_skills], ['Niveau 12, Qualité 10 %', undefined]);
  assert.ok(p.description.includes(meta.name) && p.description.includes(soutien.name));
  assert.match(avertissements[0], /n'affiche pas encore les Méta-gemmes/);
});

test('chaque emplacement de l\'outil est placé dans le jeu, ou signalé', () => {
  const sans = SLOTS.map((s) => s.id).filter((id) => !EMPLACEMENTS_JEU[id]);
  // le Planificateur du jeu ne connaît ni les membres transcendants, ni les Pièces, ni l'équipement de l'Écuyer
  assert.deepEqual(sans, ['Arm 1', 'Arm 2', 'Leg 1', 'Leg 2', "Prospero's Coin 1", "Prospero's Coin 2", 'Squire Weapon 1', 'Squire Weapon 2', 'Squire Helmet', 'Squire Body Armour', 'Squire Gloves', 'Squire Boots']);
  const places = Object.values(EMPLACEMENTS_JEU).map((x) => x.join(':'));
  assert.equal(new Set(places).size, places.length, 'deux emplacements au même endroit');
});

test('nom de fichier accepté par Windows', () => {
  assert.equal(fichierJeu('Feu / glace : « test » ?'), 'Feu - glace - « test » -.build');
  assert.equal(fichierJeu('CON'), '_CON.build');
  assert.equal(fichierJeu('fin. . '), 'fin.build');
  assert.equal(fichierJeu(''), 'Build.build');
  assert.ok(fichierJeu('x'.repeat(300)).length <= 90);
});

test('« Envoyer dans le jeu » : écrit dans le dossier du Planificateur, sans écraser un fichier qui n\'est pas à nous', async () => {
  const o = ordinateur('jeu');
  const t = await outil(o.echanges);
  try {
    const id = t.store.add(duelliste()).id;
    const envoyer = () => t.appel('POST', `/api/builds/${id}/jeu`);
    assert.deepEqual([(await envoyer()).corps.fichier, fs.readdirSync(o.planner)], ['Lame.build', ['Lame.build']]);
    assert.equal(JSON.parse(fs.readFileSync(path.join(o.planner, 'Lame.build'), 'utf8')).author, AUTEUR_JEU);
    assert.equal((await envoyer()).corps.remplace, true, 'le nôtre est remplacé');
    assert.deepEqual(fs.readdirSync(o.planner), ['Lame.build']);

    const autre = JSON.stringify({ name: 'Lame', author: 'Quelqu\'un', passives: [] });
    fs.writeFileSync(path.join(o.planner, 'Lame.build'), autre);
    assert.equal((await envoyer()).corps.fichier, 'Lame (2).build');
    assert.equal((await envoyer()).corps.fichier, 'Lame (2).build');
    assert.equal(fs.readFileSync(path.join(o.planner, 'Lame.build'), 'utf8'), autre);
    assert.deepEqual(fs.readdirSync(o.planner).sort(), ['Lame (2).build', 'Lame.build']);
  } finally {
    await t.fermer();
  }
  const sansJeu = ordinateur('sans-jeu', { jeu: false });
  await assert.rejects(sansJeu.echanges.envoyerAuJeu(duelliste(), data), /Path of Exile 2 n'a pas été trouvé/);
  assert.ok(!fs.existsSync(path.join(sansJeu.documents, 'My Games')));
});
