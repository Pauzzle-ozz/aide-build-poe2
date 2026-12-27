// Le labo d'un build, « essai » dans le code (src/core/essai.mjs, build-store.mjs) : une copie rangée avec lui, où rien ne compte tant qu'on ne l'applique pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { BuildStore, SANDBOX_ID } from '../src/core/build-store.mjs';
import { buildRoutes, matchRoute } from '../src/core/build-routes.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { marquerEquipementDuJeu } from '../src/core/equipement.mjs';
import { comparerVersions, estEssai, etatEnFace, idEssai, idVrai } from '../src/core/essai.mjs';
import { ANNEXES_MAX, famille, familles, lireNumero, nomVersion, sigleVersion } from '../src/core/versions.mjs';
import { MonCompte } from '../src/core/mon-compte.mjs';
import { etapesDe, trouverEtape } from '../src/core/etapes.mjs';
import { disqueMemoire } from './outils-mcp.mjs';

const data = loadData();
const { graph } = data;
const [EPEE, HACHE] = data.objets.basesListe.filter((b) => b.classe === 'One Hand Mace' && !b.cachee && !b.runeforgee).map((b) => b.id);
const proche = (b, n = 1) => {
  const d = graph.distances(b);
  return Object.values(graph.nodes).filter((x) => x.type === 'notable' && !x.ascendancy && !x.isQuestReward && d.has(x.id) && !b.tree.nodes.includes(x.id)).sort((x, y) => d.get(x.id) - d.get(y.id) || x.id - y.id)[n - 1].id;
};

/** Un magasin, et de quoi modifier un build comme le font les pages. */
function banc() {
  const disque = disqueMemoire();
  const store = new BuildStore(data, disque);
  const changer = (id, ...ops) => {
    const b = store.working(id);
    for (const op of ops) applyOp(data, b, op);
    return store.commit(b);
  };
  return { disque, store, changer };
}
/** Un build validé, avec un Talent et une arme. */
function depart(options = {}) {
  const x = banc();
  const { id } = x.store.create({ name: 'Mon Titan', class: 'Warrior', ascendancy: 'Titan', level: 60, ...options });
  x.changer(id, { op: 'allocate', nodes: [proche(x.store.get(id))] }, { op: 'equip', slot: 'Weapon 1', base: EPEE }, { op: 'setNotes', notes: 'À garder' });
  x.store.validate(id);
  x.store.setActive(id);
  return { ...x, id, essai: idEssai(id) };
}

test('identifiants : l\'essai et son build se retrouvent l\'un l\'autre', () => {
  assert.equal(idEssai('abc'), 'essai-abc');
  assert.equal(idEssai('essai-abc'), 'essai-abc');
  assert.equal(idVrai('essai-abc'), 'abc');
  assert.equal(idVrai('abc'), 'abc');
  assert.deepEqual([estEssai({ id: 'essai-abc' }), estEssai('abc'), estEssai(null), estEssai({})], [true, false, false, false]);
});

test('l\'essai est une copie : on y change tout, le build ne bouge pas', () => {
  const { store, changer, disque, id, essai } = depart();
  const photo = JSON.stringify(disque.read(id));
  const { build, neuf } = store.ouvrirEssai(id);
  assert.deepEqual([build.id, build.name, neuf, store.state.activeBuildId], [essai, 'Mon Titan (labo)', true, essai]);
  assert.ok(comparerVersions(graph, store.working(id), build).rien);

  const w = changer(essai, { op: 'allocate', nodes: [proche(build, 3)] }, { op: 'unequip', slot: 'Weapon 1' }, { op: 'setLevel', level: 70 });
  assert.equal(w.pending, undefined, 'rien à valider');
  assert.equal(JSON.stringify(disque.read(id)), photo);
  assert.equal(store.hasDraft(id), false);
  assert.equal(store.working(id).level, 60);
  // il n'est pas un build de la liste, qui dit seulement qu'il existe
  assert.deepEqual(store.list().map((b) => [b.id, b.essai]), [[id, true]]);
  assert.equal(store.backup().length, 1);

  // d'un côté à l'autre, sans rien perdre
  assert.equal(store.ouvrir(id).id, id);
  assert.equal(store.state.activeBuildId, id);
  const retour = store.ouvrirEssai(id);
  assert.deepEqual([retour.neuf, retour.build.level], [false, 70]);
  // l'outil rouvert le retrouve
  const apres = new BuildStore(data, disque);
  assert.equal(apres.state.activeBuildId, essai);
  assert.equal(apres.get(essai).level, 70);
});

test('le labo se nomme comme il s\'affiche ; son premier nom, « essai », marche encore', () => {
  const { store, id, essai } = depart();
  assert.throws(() => store.resolveId('labo'), /pas encore ouvert/);
  assert.throws(() => store.resolveId('Mon Titan (labo)'), /pas encore ouvert/);
  store.ouvrirEssai(id);
  for (const nom of ['labo', 'Labo', 'essai', 'Mon Titan (labo)', 'mon titan (LABO)', 'Mon Titan (essai)', essai]) assert.equal(store.resolveId(nom), essai, nom);
  assert.equal(store.resolveId('Mon Titan'), id);
  // un build qui porte ce nom reste trouvé en premier
  const b = store.create({ name: 'Labo', class: 'Monk' });
  assert.equal(store.resolveId('labo'), b.id);
});

test('ce que l\'essai change, dit précisément', () => {
  const { store, changer, id, essai } = depart();
  store.ouvrirEssai(id);
  const [pris] = store.get(id).tree.nodes.filter((n) => graph.node(n).type === 'notable');
  const neuf = proche(store.get(essai), 2);
  changer(essai, { op: 'allocate', nodes: [neuf] }, { op: 'equip', slot: 'Weapon 1', base: HACHE }, { op: 'addSkill', gems: ['Rolling Slam'], level: 5 }, { op: 'setLevel', level: 61 }, { op: 'setNotes', notes: 'Autre' });
  let c = comparerVersions(graph, store.working(id), store.get(essai));
  assert.ok(c.passage.prendre.includes(neuf));
  assert.deepEqual(c.passage.objets.map((o) => [o.slot, o.avant.baseId, o.apres.baseId]), [['Weapon 1', EPEE, HACHE]]);
  assert.equal(c.passage.gemmes.plus.length, 1);
  assert.deepEqual(c.autres, ['niveau 60 à 61', 'notes']);
  assert.equal(c.rien, false);

  store.ouvrirEssai(id, { recommencer: true });
  assert.ok(comparerVersions(graph, store.working(id), store.get(essai)).rien, 'une copie neuve');
  changer(essai, { op: 'deallocate', nodes: [pris] }, { op: 'setAscendancy', ascendancy: null });
  c = comparerVersions(graph, store.working(id), store.get(essai));
  assert.ok(c.passage.rendre.includes(pris));
  assert.equal(c.autres.length, 1);
  assert.match(c.autres[0], /au lieu de Titan/);
});

test('un brouillon en cours est copié ; la comparaison suit le build tel qu\'on le travaille', () => {
  const { store, changer, id, essai } = depart();
  changer(id, { op: 'setLevel', level: 65 });
  assert.equal(store.ouvrirEssai(id).build.level, 65);
  assert.equal(store.vraiAChange(id), false);
  store.validate(id);
  assert.equal(store.vraiAChange(id), false, 'valider ce qui a été copié ne change rien');
  changer(id, { op: 'setLevel', level: 66 });
  assert.equal(store.vraiAChange(id), true);
  store.ouvrirEssai(id, { recommencer: true });
  assert.equal(store.vraiAChange(essai), false);
});

test('appliquer : en brouillon, à valider ou annuler ; le nom et les liens du build restent', () => {
  const { store, changer, id, essai } = depart();
  store.noterPob(id, { fichier: 'titan.xml', modifieLe: null });
  store.ouvrirEssai(id);
  assert.equal(store.get(essai).pob, undefined);
  changer(essai, { op: 'setLevel', level: 80 }, { op: 'unequip', slot: 'Weapon 1' });
  const { build, equipementGarde } = store.appliquerEssai(essai);
  assert.deepEqual([build.id, build.name, build.level, build.items['Weapon 1'], build.pob.fichier, equipementGarde], [id, 'Mon Titan', 80, undefined, 'titan.xml', false]);
  assert.deepEqual(build.pendingChanges, ['niveau', 'équipement']);
  assert.equal(store.state.activeBuildId, id);
  assert.equal(store.get(id).level, 60, 'la version enregistrée attend « Valider »');
  assert.equal(build.essaiDepuis, undefined);
  assert.equal(store.discard(id).level, 60);
  assert.equal(store.get(essai).level, 80, 'l\'essai est gardé');
  store.appliquerEssai(id);
  assert.equal(store.validate(id).level, 80);
  assert.ok(comparerVersions(graph, store.working(id), store.get(essai)).rien);
});

test('personnage importé du jeu : son équipement se modifie dans l\'essai, et nulle part ailleurs', () => {
  const { store, changer, id, essai } = depart();
  store.save(marquerEquipementDuJeu({ ...store.get(id), pob: { personnage: 'abc' } }));
  assert.throws(() => changer(id, { op: 'equip', slot: 'Weapon 1', base: HACHE }), /le labo de ce build/);
  store.ouvrirEssai(id);
  assert.equal(store.get(essai).equipement, undefined);
  assert.ok(comparerVersions(graph, store.working(id), store.get(essai)).rien, 'le verrou n\'est pas une différence');
  changer(essai, { op: 'equip', slot: 'Weapon 1', base: HACHE }, { op: 'setLevel', level: 62 });
  assert.equal(store.get(essai).items['Weapon 1'].baseId, HACHE);
  const { build, equipementGarde } = store.appliquerEssai(id);
  assert.deepEqual([build.level, build.items['Weapon 1'].baseId, build.equipement.actif, equipementGarde], [62, EPEE, 'jeu', true]);
  assert.deepEqual(build.pendingChanges, ['niveau']);
  // sans changement d'objet, rien à signaler
  store.ouvrirEssai(id, { recommencer: true });
  changer(essai, { op: 'setLevel', level: 63 });
  assert.equal(store.appliquerEssai(id).equipementGarde, false);
});

test('build évolutif : l\'essai a toutes ses étapes, et les deux montrent la même', () => {
  const { store, changer } = banc();
  const { id } = store.create({ name: 'Du début à la fin', class: 'Warrior', evolutif: true });
  const essai = idEssai(id);
  changer(id, { op: 'equip', slot: 'Weapon 1', base: EPEE }, { op: 'openStage', etape: 'Acte 3' }, { op: 'allocate', nodes: [proche(store.get(id))] });
  store.validate(id);
  const { build } = store.ouvrirEssai(id);
  assert.equal(trouverEtape(build).nom, 'Acte 3');
  assert.equal(etapesDe(build).length, 8);
  assert.ok(comparerVersions(graph, store.working(id), build).rien);

  changer(essai, { op: 'equip', slot: 'Weapon 1', base: HACHE });
  let c = comparerVersions(graph, store.working(id), store.get(essai));
  assert.deepEqual([c.passage.objets.length, c.etapes], [1, []]);
  changer(essai, { op: 'openStage', etape: 'Acte 1' });
  c = comparerVersions(graph, store.working(id), store.get(essai));
  assert.ok(c.passage.rien);
  assert.deepEqual(c.etapes, ['Acte 3 : équipement'], 'le changement est à une autre étape');
  assert.equal(c.rien, false);
  // retour au build : à la même étape, sans créer de modification
  const vrai = store.ouvrir(id);
  assert.deepEqual([trouverEtape(vrai).nom, !!vrai.pending], ['Acte 1', false]);
  assert.equal(store.vraiAChange(id), false, 'changer d\'étape n\'est pas un changement');
  changer(id, { op: 'openStage', etape: 'Acte 2' });
  assert.equal(trouverEtape(store.ouvrirEssai(id).build).nom, 'Acte 2');

  // une étape ajoutée dans l'essai n'a rien en face
  changer(essai, { op: 'addStage', nom: 'Boss', niveau: 85 }, { op: 'openStage', etape: 'Boss' });
  assert.equal(comparerVersions(graph, store.working(id), store.get(essai)).avant, null);
  const { build: w } = store.appliquerEssai(id);
  assert.equal(etapesDe(w).length, 9);
  assert.equal(etapesDe(w).find((e) => e.nom === 'Acte 3').contenu.items['Weapon 1'].baseId, HACHE);
  assert.ok(['Acte 3 : équipement', 'étape « Boss » ajoutée'].every((x) => w.pendingChanges.includes(x)));
});

test('build évolutif importé du jeu : chaque étape verrouillée garde son équipement', () => {
  const { store, changer } = banc();
  const { id } = store.create({ name: 'Importé', class: 'Warrior', evolutif: true });
  changer(id, { op: 'equip', slot: 'Weapon 1', base: EPEE });
  store.validate(id);
  store.save(marquerEquipementDuJeu(store.get(id)));
  changer(id, { op: 'openStage', etape: 'Acte 2' });
  const { build } = store.ouvrirEssai(id);
  assert.ok(etapesDe(build).every((e) => !e.contenu.equipement));
  changer(idEssai(id), { op: 'openStage', etape: 'Acte 1' }, { op: 'equip', slot: 'Weapon 1', base: HACHE }, { op: 'openStage', etape: 'Acte 4' }, { op: 'setLevel', level: 54 });
  const { build: w, equipementGarde } = store.appliquerEssai(id);
  assert.equal(equipementGarde, true);
  const acte1 = etapesDe(w).find((e) => e.nom === 'Acte 1').contenu;
  assert.deepEqual([acte1.items['Weapon 1'].baseId, acte1.equipement.actif, w.level], [EPEE, 'jeu', 54]);
});

test('jeter l\'essai, ou supprimer son build', () => {
  const { store, disque, id, essai } = depart();
  store.ouvrirEssai(id);
  assert.equal(store.jeterEssai(id).id, id);
  assert.deepEqual([store.state.activeBuildId, store.exists(essai), store.list()[0].essai], [id, false, undefined]);
  assert.throws(() => store.jeterEssai(id), /rien dans son labo/);
  store.ouvrirEssai(id);
  store.remove(id);
  assert.equal(store.state.activeBuildId, SANDBOX_ID);
  assert.ok(!disque.names().some((n) => /essai/.test(n)));
  // le bac à sable garde sa place : au retour, on retrouve l'essai qu'on regardait
  const b = store.create({ name: 'B', class: 'Monk' });
  store.ouvrirEssai(b.id);
  store.setActive(SANDBOX_ID);
  assert.equal(store.leaveSandbox(), idEssai(b.id));
  store.setActive(SANDBOX_ID);
  store.jeterEssai(b.id);
  assert.equal(store.state.activeBuildId, SANDBOX_ID, 'on reste où l\'on est');
  assert.equal(store.leaveSandbox(), b.id);
  assert.throws(() => store.ouvrirEssai(SANDBOX_ID), /espace libre/);
});

test('build changé depuis la copie : l\'essai le dit, et on peut en repartir', () => {
  const { store, changer, id, essai } = depart();
  assert.equal(store.ouvrirEssai(id).aChange, false);
  changer(essai, { op: 'setLevel', level: 70 });
  assert.equal(store.ouvrirEssai(id).aChange, false, "changer l'essai n'est pas changer le build");
  changer(id, { op: 'setLevel', level: 65 });
  const r = store.ouvrirEssai(id);
  assert.deepEqual([r.aChange, r.build.level], [true, 70]);
  const neuf = store.ouvrirEssai(id, { recommencer: true });
  assert.deepEqual([neuf.aChange, neuf.neuf, neuf.build.level], [false, true, 65]);
});

test('un essai ne devient jamais un build par accident', () => {
  const { store, id, essai } = depart();
  store.ouvrirEssai(id);
  assert.throws(() => store.validate(essai), /rien à valider/);
  assert.throws(() => store.discard(essai), /rien à valider/);
  // copie gardée comme nouveau build : un identifiant à elle, sans trace de l'essai
  const copie = store.add({ ...store.get(essai), id: undefined, name: 'Gardé' });
  assert.ok(!estEssai(copie));
  assert.equal(store.get(copie.id).essaiDepuis, undefined);
  // un fichier de sauvegarde qui contiendrait un essai
  const r = store.restore([store.get(essai)]);
  assert.equal(r.added, 1);
  assert.ok(store.list().every((b) => !estEssai(b.id)));
});

test('les routes : par l\'identifiant du build ou de l\'essai', async () => {
  const { store, id, essai } = depart();
  const routes = buildRoutes({ store, data, pob: {} });
  const api = async (method, url, body = {}) => {
    const u = new URL(url, 'http://x');
    const { handler, params } = matchRoute(routes, method, u.pathname);
    return JSON.parse(JSON.stringify(await handler({ params, query: Object.fromEntries(u.searchParams), body })));
  };
  assert.equal((await api('POST', '/api/builds/active/essai')).neuf, true);
  assert.deepEqual([(await api('GET', '/api/state')).inEssai, (await api('GET', '/api/builds/active')).id], [true, essai]);
  await api('POST', `/api/builds/${essai}/ops`, { ops: [{ op: 'setLevel', level: 75 }] });
  const c = await api('GET', '/api/builds/active/comparer');
  assert.deepEqual([c.rien, c.essai, c.avec, c.autres], [false, true, 'Mon Titan', ['niveau 60 à 75']]);
  assert.ok(c.valeurs.some((x) => /Vie/.test(x)), c.valeurs.join());
  assert.equal((await api('GET', `/api/builds/${essai}/summary`)).essaiDe, 'Mon Titan');
  assert.equal((await api('POST', `/api/builds/${id}/activate`)).activeBuildId, id);
  assert.equal((await api('POST', `/api/builds/${id}/essai/appliquer`)).build.level, 75);
  assert.equal((await api('DELETE', `/api/builds/${id}/essai`)).id, id);
  await assert.rejects(api('GET', `/api/builds/${id}/comparer`), /ni labo ouvert, ni annexe/);
});

/** Garde un essai qui change le niveau, comme nouvelle annexe. */
const version = ({ store, changer }, id, level, nom) => {
  store.ouvrirEssai(id);
  changer(idEssai(id), { op: 'setLevel', level });
  return store.garderVersion(id, { nom });
};

test('annexes : un essai gardé s\'ajoute au build, sans rien remplacer, cinq au plus en plus du principal', () => {
  const x = depart();
  const { store, disque, id, essai } = x;
  const photo = JSON.stringify(disque.read(id));
  const v2 = version(x, id, 70);
  assert.deepEqual([v2.name, v2.level, v2.versionDe, !!v2.pending], ['Mon Titan (Annexe i)', 70, { build: id, n: 2 }, false]);
  assert.deepEqual([store.state.activeBuildId, store.exists(essai)], [v2.id, false], 'elle est ouverte, et l\'essai est devenu elle');
  assert.equal(JSON.stringify(disque.read(id)), photo);

  // une annexe tirée d'une autre annexe est de la même famille
  const v3 = version(x, v2.id, 80, 'Plus de Vie');
  assert.deepEqual([v3.name, v3.versionDe], ['Mon Titan (Annexe ii : Plus de Vie)', { build: id, n: 3, nom: 'Plus de Vie' }]);
  for (const niveau of [90, 91, 92]) version(x, id, niveau);
  assert.deepEqual(store.versions(v3.id).map(nomVersion), ['Principal', 'Annexe i', 'Annexe ii : Plus de Vie', 'Annexe iii', 'Annexe iv', 'Annexe v']);
  assert.deepEqual(store.versions(v3.id).map(sigleVersion), ['Principal', 'i', 'ii', 'iii', 'iv', 'v']);
  assert.equal(store.versions(id).length, ANNEXES_MAX + 1);
  assert.throws(() => version(x, id, 93), /déjà 5 annexes/);
  assert.equal(store.get(essai).level, 93, "l'essai refusé n'est pas perdu");
  assert.throws(() => store.creerAnnexe(id), /déjà 5 annexes/);
  // une place se libère : la nouvelle prend le numéro libre
  store.remove(v2.id);
  assert.equal(store.garderVersion(id).name, 'Mon Titan (Annexe i)');
});

test('annexe créée tout de suite : une copie du build avec son brouillon, ou de son labo, qui reste', () => {
  const { store, disque, changer, id, essai } = depart();
  changer(id, { op: 'setLevel', level: 61 });
  const photo = JSON.stringify([disque.read(id), disque.read(`_brouillon-${id}`)]);
  const a = store.creerAnnexe(id, { nom: ' Plus de Vie ' });
  assert.deepEqual([a.name, a.level, !!a.pending, store.state.activeBuildId], ['Mon Titan (Annexe i : Plus de Vie)', 61, false, a.id]);
  store.ouvrirEssai(id);
  changer(essai, { op: 'setLevel', level: 75 });
  const b = store.creerAnnexe(essai);
  assert.deepEqual([b.level, b.versionDe, b.essaiDepuis], [75, { build: id, n: 3 }, undefined]);
  assert.equal(store.get(essai).level, 75, 'le labo reste');
  assert.equal(JSON.stringify([disque.read(id), disque.read(`_brouillon-${id}`)]), photo);
  assert.throws(() => store.creerAnnexe(SANDBOX_ID), /bac à sable/);
});

test('annexe d\'un personnage importé : son équipement s\'y change', () => {
  const { store, changer, id } = depart();
  store.save(marquerEquipementDuJeu({ ...store.get(id), pob: { personnage: 'abc' } }));
  const a = store.creerAnnexe(id);
  assert.deepEqual([a.pob, a.equipement], [undefined, undefined]);
  assert.equal(changer(a.id, { op: 'equip', slot: 'Weapon 1', base: HACHE }).items['Weapon 1'].baseId, HACHE);
});

test('le numéro d\'une annexe, comme on l\'écrit', () => {
  const lus = { principal: 1, Principale: 1, 'build principal': 1, 'annexe i': 2, 'Annexe 1': 2, "l'annexe iv": 5, ii: 3, V: 6, 'annexe vi': null, 'annexe 6': null, 'annexe 0': null, 2: null, iiii: null, vie: null, titan: null };
  for (const [texte, n] of Object.entries(lus)) assert.equal(lireNumero(texte), n, texte);
});

test('annexes : chacune se modifie, se valide et s\'essaie de son côté', () => {
  const x = depart();
  const { store, changer, id } = x;
  const v2 = version(x, id, 70);
  assert.deepEqual(changer(v2.id, { op: 'setLevel', level: 71 }).pendingChanges, ['niveau']);
  assert.equal(store.validate(v2.id).level, 71);
  assert.equal(store.working(id).level, 60);
  assert.equal(store.ouvrirEssai(v2.id).build.name, 'Mon Titan (Annexe i) (labo)');
  assert.equal(store.get(idEssai(v2.id)).versionDe, undefined);
  changer(idEssai(v2.id), { op: 'setLevel', level: 75 });
  const { build } = store.appliquerEssai(v2.id);
  assert.deepEqual([build.id, build.level, build.versionDe.n, build.pendingChanges], [v2.id, 75, 2, ['niveau']]);
  // à quoi chacune se compare
  assert.deepEqual([store.enFace(idEssai(v2.id)), store.enFace(v2.id), store.enFace(id)], [v2.id, id, null]);
  assert.deepEqual(comparerVersions(graph, store.working(id), store.working(v2.id)).autres, ['niveau 60 à 75']);
});

test('annexes : leur nom suit celui du build ; chacune peut avoir le sien', () => {
  const x = depart();
  const { store, changer, id } = x;
  const v2 = version(x, id, 70);
  changer(id, { op: 'rename', name: 'Séisme' });
  assert.equal(store.get(v2.id).name, 'Mon Titan (Annexe i)', 'pas encore validé');
  store.validate(id);
  assert.equal(store.get(v2.id).name, 'Séisme (Annexe i)');
  assert.equal(store.list().find((b) => b.id === v2.id).name, 'Séisme (Annexe i)');
  const w = changer(v2.id, { op: 'rename', name: 'Tout en dégâts' });
  assert.deepEqual([w.name, w.pendingChanges], ['Séisme (Annexe i : Tout en dégâts)', ['nom']]);
  store.validate(v2.id);
  assert.equal(store.resolveId('Séisme'), id);
  assert.equal(store.resolveId('Séisme (Annexe i : Tout en dégâts)'), v2.id);
  store.setActive(v2.id);
  assert.deepEqual([store.resolveId('principal'), store.resolveId('Annexe i'), store.resolveId('annexe 1'), store.resolveId('i')], [id, v2.id, v2.id, v2.id]);
  assert.throws(() => store.resolveId('annexe iii'), /pas d'annexe iii/);
  // la première supprimée : les autres restent ensemble, avec leur nom
  const v3 = version(x, v2.id, 80);
  store.remove(id);
  assert.deepEqual(store.versions(v3.id).map((v) => v.name), ['Séisme (Annexe i : Tout en dégâts)', 'Séisme (Annexe ii)']);
  assert.equal(store.enFace(v3.id), null);
  assert.throws(() => store.resolveId('principal'), /plus de version principale/);
});

test('annexes : rangées ensemble dans la liste ; en supprimer une en ouvre une autre', () => {
  const x = depart();
  const { store, id } = x;
  const autre = store.create({ name: 'Autre', class: 'Monk' }).id;
  const v2 = version(x, id, 70);
  const v3 = version(x, id, 80);
  const rangees = familles(store.list());
  assert.deepEqual(rangees.map((f) => [f.cle, f.tete.id]).sort(), [[id, id], [autre, autre]].sort());
  assert.deepEqual(rangees.find((f) => f.cle === id).versions.map((v) => v.id), [id, v2.id, v3.id]);
  store.setActive(v3.id);
  store.remove(v3.id);
  assert.equal(store.state.activeBuildId, id);
  store.setActive(v2.id);
  store.remove(id);
  assert.equal(store.state.activeBuildId, v2.id, 'celle qui est ouverte reste ouverte');
  assert.deepEqual(familles(store.list()).find((f) => f.cle === id).tete.id, v2.id);
});

test('annexes d\'un personnage importé : le principal reste celui du jeu, les annexes sont libres', () => {
  const x = depart();
  const { store, changer, id } = x;
  store.save(marquerEquipementDuJeu({ ...store.get(id), pob: { personnage: 'abc' } }));
  store.ouvrirEssai(id);
  changer(idEssai(id), { op: 'equip', slot: 'Weapon 1', base: HACHE });
  const v2 = store.garderVersion(id);
  assert.deepEqual([v2.pob, v2.equipement, v2.items['Weapon 1'].baseId], [undefined, undefined, HACHE]);
  assert.deepEqual([store.get(id).equipement.actif, store.get(id).items['Weapon 1'].baseId], ['jeu', EPEE]);
});

test('build évolutif : en face, la même étape, ou rien si elle n\'y est pas', () => {
  const { store } = banc();
  const { id } = store.create({ name: 'Du début à la fin', class: 'Warrior', evolutif: true });
  const vrai = store.get(id);
  const [e1, e2] = etapesDe(vrai);
  assert.equal(etatEnFace(vrai, { ...vrai }), vrai);
  assert.equal(etatEnFace({ ...vrai, etape: e1.id }, { ...vrai, etape: e2.id }).level, e2.niveau);
  assert.equal(etatEnFace(vrai, { ...vrai, etape: 'ailleurs' }), null);
  const unique = store.create({ name: 'Seul', class: 'Warrior' });
  assert.equal(etatEnFace(unique, { ...vrai }), unique);
});

test('versions d\'un build évolutif : la même étape reste ouverte de l\'une à l\'autre', () => {
  const { store, changer } = banc();
  const { id } = store.create({ name: 'Du début à la fin', class: 'Warrior', evolutif: true });
  store.setActive(id);
  store.ouvrirEssai(id);
  changer(idEssai(id), { op: 'openStage', etape: 'Acte 3' }, { op: 'equip', slot: 'Weapon 1', base: HACHE });
  const v2 = store.garderVersion(id);
  assert.equal(trouverEtape(v2).nom, 'Acte 3');
  const v1 = store.ouvrir(id);
  assert.deepEqual([trouverEtape(v1).nom, !!v1.pending], ['Acte 3', false]);
  changer(id, { op: 'openStage', etape: 'Acte 5' });
  assert.equal(trouverEtape(store.ouvrir(v2.id)).nom, 'Acte 5');
});

test('une copie d\'une version est un build à part ; une sauvegarde garde les versions ensemble', () => {
  const x = depart();
  const { store, id } = x;
  const v2 = version(x, id, 70);
  const copie = store.add({ ...store.get(v2.id), id: undefined, name: 'À part' });
  assert.deepEqual([copie.name, copie.versionDe, store.versions(copie.id).length], ['À part', undefined, 1]);
  store.resetSandbox({ fromBuild: v2.id });
  assert.equal(store.get(SANDBOX_ID).versionDe, undefined);

  const ailleurs = banc().store;
  assert.equal(ailleurs.restore(store.backup()).added, 3);
  assert.deepEqual(ailleurs.versions(id).map((v) => v.name), ['Mon Titan', 'Mon Titan (Annexe i)']);
  // changée depuis : la version de la sauvegarde s'ajoute à part, la famille ne grossit pas
  x.changer(v2.id, { op: 'setLevel', level: 72 });
  const avant = store.backup().map((b) => (b.id === v2.id ? { ...b, updatedAt: '2020-01-01T00:00:00.000Z' } : b));
  store.restore(avant);
  assert.equal(store.versions(id).length, 2);
  assert.ok(store.list().some((b) => b.name === 'Mon Titan (Annexe i) (sauvegarde)'));
});

test('compte du site : les versions voyagent, l\'essai reste sur l\'appareil', async () => {
  const x = depart();
  const { store, id } = x;
  version(x, id, 70);
  store.ouvrirEssai(id);
  const envois = [];
  const envoyer = async (action, corps) => {
    if (action !== 'synchro') return { pseudo: 'Kami' };
    envois.push(...corps.envois.map((e) => e.build));
    return { rev: 2, nombre: 2, pris: Object.fromEntries(corps.envois.map((e, i) => [e.build.id, i + 1])), refus: {}, changements: [] };
  };
  await new MonCompte({ store, envoyer }).entrer({ pseudo: 'Kami', motDePasse: 'une phrase de passe' });
  assert.deepEqual(envois.map((b) => b.name).sort(), ['Mon Titan', 'Mon Titan (Annexe i)']);
  // reçues sur un autre appareil, dans n'importe quel ordre
  const ailleurs = banc().store;
  for (const b of envois.reverse()) ailleurs.poser(b);
  assert.deepEqual(famille(ailleurs.list(), { id }).map((v) => v.name), ['Mon Titan', 'Mon Titan (Annexe i)']);
});
