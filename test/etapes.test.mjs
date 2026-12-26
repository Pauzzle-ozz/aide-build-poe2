// Build évolutif (src/core/etapes.mjs, etapes-preparer.mjs) : un seul build, de l'Acte 1 à la fin de jeu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadData } from '../src/server/data.mjs';
import { BuildStore, SANDBOX_ID } from '../src/core/build-store.mjs';
import { applyOp } from '../src/core/ops.mjs';
import { createBuild, diffBuilds, normalizeBuild, summarizeBuild } from '../src/core/build-model.mjs';
import { ajouterEtape, changerEtape, cleBuild, decrireEtapes, ETAPES_MAX, ETAPES_TYPE, estEvolutif, etapesDe, passage, resumeEtapes, supprimerEtape, trouverEtape, vueEtape, zonesEntre } from '../src/core/etapes.mjs';
import { creerEvolutif, gemmePourNiveau, NIVEAUX_GEMME, pointsAscendance, preparerEtapes, versEvolutif, versUnique } from '../src/core/etapes-preparer.mjs';
import { itemLevel, niveauPourGraver } from '../src/core/wiki-filtres.mjs';
import { buildToPobXml, pobXmlToBuild, titreEtape } from '../src/core/pob.mjs';
import { garderBuild, planJeu } from '../src/core/echanges.mjs';
import { LIMITES } from '../src/core/comptes-regles.mjs';
import { buildRoutes, matchRoute } from '../src/core/build-routes.mjs';
import { disqueMemoire } from './outils-mcp.mjs';

const data = loadData();
const { graph } = data;
const op = (b, o) => applyOp(data, b, o);
const copie = (x) => structuredClone(x);
const noms = (b) => etapesDe(b).map((e) => e.nom);
const ouverte = (b) => trouverEtape(b).nom;
const noeuds = (b, nom) => etapesDe(b).find((e) => e.nom === nom).contenu.tree.nodes.length;
/** Les Talents éminents les plus proches du départ. */
const proches = (b, n) => {
  const d = graph.distances(b);
  return Object.values(graph.nodes).filter((x) => x.type === 'notable' && !x.ascendancy && !x.isQuestReward && d.has(x.id)).sort((x, y) => d.get(x.id) - d.get(y.id) || x.id - y.id).slice(0, n).map((x) => x.id);
};
const magasin = () => new BuildStore(data, disqueMemoire());
/** Un personnage de fin de jeu : arbre, ascendance, gemmes et objets. */
function finDeJeu() {
  const b = createBuild({ name: 'Mon Titan', class: 'Warrior', ascendancy: 'Titan', level: 90 });
  for (const id of proches(b, 14)) op(b, { op: 'allocate', nodes: [id] });
  for (const n of Object.values(graph.nodes)) if (n.ascendancy === 'Titan' && n.type === 'notable') try { graph.allocate(b, n.id); } catch {}
  for (const r of data.monde.recompenses) if (r.passif) op(b, { op: 'allocate', nodes: [r.passif] });
  op(b, { op: 'addSkill', gems: ['Rolling Slam'], level: 19 });
  op(b, { op: 'addSkill', gems: ['Hammer of the Gods'], level: 19 });
  op(b, { op: 'equip', slot: 'Weapon 1', base: data.objets.basesListe.filter((x) => x.classe === 'Two Hand Mace' && !x.cachee && !x.runeforgee).sort((x, y) => y.niveauRequis - x.niveauRequis)[0].id });
  op(b, { op: 'equip', slot: 'Body Armour', unique: 'Kaom\'s Heart' });
  return b;
}

test('build unique ou évolutif : le type se choisit à la création', () => {
  const s = magasin();
  const u = s.create({ name: 'Simple', class: 'Monk', level: 30 });
  assert.equal(estEvolutif(s.get(u.id)), false);
  assert.equal('etapes' in s.get(u.id), false);
  assert.throws(() => op(s.working(u.id), { op: 'openStage', etape: 'Acte 2' }), /build unique/);

  const e = s.create({ name: 'Du début à la fin', class: 'Monk', evolutif: true });
  assert.deepEqual(noms(e), ETAPES_TYPE.map((x) => x.nom));
  assert.equal(ouverte(e), 'Acte 1');
  assert.equal(e.level, 15);
  assert.ok(resumeEtapes(e).every((x) => !x.commencee));
  assert.deepEqual(s.list().map((b) => [b.name, b.etapes]).sort(), [['Du début à la fin', 8], ['Simple', undefined]]);
});

test('une étape pas encore commencée reprend celle d\'avant, et la suit', () => {
  const b = creerEvolutif({ class: 'Warrior', ascendancy: 'Titan' });
  const [un, deux] = proches(b, 2);
  op(b, { op: 'allocate', nodes: [un] });
  const debut = b.tree.nodes.length;
  op(b, { op: 'openStage', etape: 'Acte 2' });
  assert.equal(b.level, 32);
  assert.equal(b.tree.nodes.length, debut, "l'Acte 2 part de l'Acte 1");
  assert.deepEqual(resumeEtapes(b).map((e) => e.commencee).slice(0, 3), [true, false, false]);

  // rien n'y a été changé : l'Acte 1 peut encore évoluer, l'Acte 2 le suit
  op(b, { op: 'openStage', etape: 1 });
  op(b, { op: 'allocate', nodes: [deux] });
  assert.equal(noeuds(b, 'Acte 2'), b.tree.nodes.length);
  assert.equal(noeuds(b, 'Fin de jeu'), b.tree.nodes.length);

  // changée, elle vit sa vie ; les suivantes la suivent
  op(b, { op: 'openStage', etape: 'acte 2' });
  op(b, { op: 'addSkill', gems: ['Rolling Slam'] });
  op(b, { op: 'openStage', etape: 'Acte 1' });
  op(b, { op: 'resetTree' });
  assert.equal(b.tree.nodes.length, 0);
  assert.ok(noeuds(b, 'Acte 2') > 0);
  assert.equal(b.skills.length, 0);
  assert.equal(vueEtape(b, trouverEtape(b, 'fin de jeu').id).skills.length, 1);

  // tout reprendre de l'étape d'avant
  op(b, { op: 'copyPreviousStage', etape: 'Acte 2' });
  assert.equal(noeuds(b, 'Acte 2'), 0);
  assert.throws(() => op(b, { op: 'copyPreviousStage', etape: 'Acte 1' }), /première étape/);
});

test('ouvrir une étape n\'est pas une modification ; changer une étape se valide et s\'annule', () => {
  const s = magasin();
  const { id } = s.create({ class: 'Warrior', evolutif: true });
  const date = s.get(id).updatedAt;
  const faire = (...ops) => {
    const b = s.working(id);
    ops.forEach((o) => op(b, o));
    return s.commit(b);
  };
  let w = faire({ op: 'openStage', etape: 'Acte 3' });
  assert.equal(ouverte(w), 'Acte 3');
  assert.ok(!w.pending);
  assert.equal(ouverte(s.get(id)), 'Acte 3');
  assert.equal(s.get(id).updatedAt, date, 'rien à renvoyer au compte');

  w = faire({ op: 'allocate', nodes: [proches(w, 1)[0]] });
  assert.match(w.pendingChanges.join(' ; '), /^Acte 3 : \+\d+ passifs?$/);
  // on regarde ailleurs : la modification reste, à sa place
  w = faire({ op: 'openStage', etape: 'Acte 1' });
  assert.equal(w.tree.nodes.length, 0);
  assert.match(w.pendingChanges.join(' ; '), /^Acte 3 : \+\d+ passifs?$/);
  assert.equal(ouverte(s.get(id)), 'Acte 1');

  s.discard(id);
  assert.equal(noeuds(s.working(id), 'Acte 3'), 0);
  faire({ op: 'openStage', etape: 'Acte 3' }, { op: 'allocate', nodes: [proches(w, 1)[0]] });
  s.validate(id);
  assert.ok(noeuds(s.get(id), 'Acte 3') > 0);
  assert.equal(noeuds(s.get(id), 'Acte 2'), 0);
  assert.notEqual(s.get(id).updatedAt, date);
});

test('étapes ajoutées, renommées, déplacées, supprimées : rien ne se perd', () => {
  const b = creerEvolutif({ class: 'Warrior' });
  op(b, { op: 'allocate', nodes: [proches(b, 1)[0]] });
  const n = b.tree.nodes.length;
  op(b, { op: 'addStage', nom: 'Avant le Boss', niveau: 40, note: 'Résistance au feu à 75 %' });
  assert.deepEqual(noms(b).slice(1, 4), ['Acte 2', 'Avant le Boss', 'Acte 3'], 'rangées par niveau');
  op(b, { op: 'updateStage', etape: 'Avant le Boss', nom: 'Boss', niveau: 50 });
  assert.deepEqual(noms(b).slice(2, 5), ['Acte 3', 'Boss', 'Acte 4']);
  assert.equal(trouverEtape(b, 'niveau 50').note, 'Résistance au feu à 75 %');
  // l'Acte 1 disparaît alors que tout le suivait : l'Acte 2 garde le contenu
  op(b, { op: 'removeStage', etape: 'Acte 1' });
  assert.equal(ouverte(b), 'Acte 2');
  assert.equal(b.tree.nodes.length, n);
  assert.equal(noeuds(b, 'Fin de jeu'), n);
  // changer le niveau de l'étape ouverte la déplace, avec son contenu
  op(b, { op: 'setLevel', level: 95 });
  assert.equal(noms(b).at(-1), 'Acte 2');
  assert.equal(b.tree.nodes.length, n);
  assert.equal(noeuds(b, 'Acte 3'), n, "l'Acte 3 suivait l'Acte 2 : il garde ce qu'il montrait");
  while (b.etapes.length > 1) supprimerEtape(b);
  assert.throws(() => supprimerEtape(b), /au moins une étape/);
  while (b.etapes.length < ETAPES_MAX) ajouterEtape(b, { niveau: 20 });
  assert.throws(() => ajouterEtape(b, { niveau: 20 }), /au plus/);
  assert.throws(() => changerEtape(b, 'Acte 9', {}), /Étape inconnue/);
});

test('changer de classe ou d\'ascendance vaut pour toutes les étapes', () => {
  const { build: b } = versEvolutif(data, finDeJeu());
  assert.ok(noeuds(b, 'Acte 3') > 20);
  const r = op(b, { op: 'setClass', class: 'Sorceress' });
  assert.ok(r.dropped > 100, 'compte toutes les étapes');
  for (const e of etapesDe(b)) {
    const v = vueEtape(b, e.id);
    assert.equal(v.class, 'Sorceress');
    assert.equal(graph.sanitize(copie(v)).dropped.length, 0, e.nom);
  }
});

test('préparer les étapes : ce qu\'on peut avoir à ce niveau, sans jamais rendre un passif', () => {
  const unique = finDeJeu();
  const avant = JSON.stringify(unique);
  const { build: b, faites, etape } = versEvolutif(data, unique);
  assert.equal(JSON.stringify(unique), avant, "l'original ne change pas");
  assert.notEqual(b.id, unique.id);
  assert.equal(etape, 'Fin de jeu');
  assert.equal(faites.length, 7);
  let passifs = new Set();
  for (const e of etapesDe(b)) {
    const v = vueEtape(b, e.id);
    const [u, d] = [graph.pointsUsed(v), graph.pointsAvailable(v)];
    if (e.nom !== 'Fin de jeu') {
      assert.ok(u.passive <= d.passive, `${e.nom} : ${u.passive} passifs sur ${d.passive}`);
      assert.ok(u.ascendancy <= pointsAscendance(e.niveau), `${e.nom} : ascendance`);
      for (const s of v.skills) {
        const g = data.gemsById.get(s.gems[0].gemId);
        assert.ok(niveauPourGraver(g) <= e.niveau && s.gems[0].level <= gemmePourNiveau(e.niveau), `${e.nom} : ${g.name}`);
      }
      for (const it of Object.values(v.items)) assert.ok(itemLevel(it) <= e.niveau, `${e.nom} : ${it.name}`);
    }
    assert.equal(graph.sanitize(copie(v)).dropped.length, 0, `${e.nom} : arbre relié`);
    const ici = new Set(v.tree.nodes);
    for (const id of passifs) assert.ok(ici.has(id), `${e.nom} : ${graph.node(id).name} était déjà pris`);
    passifs = ici;
  }
  // l'arbre avance vraiment : les points de l'Acte 1 sont dépensés
  const un = vueEtape(b, trouverEtape(b, 'Acte 1').id);
  assert.equal(graph.pointsUsed(un).passive, Math.min(graph.pointsAvailable(un).passive, graph.pointsUsed(unique).passive));
  assert.ok(un.items['Weapon 1'], "une arme de son niveau, du même genre");
  assert.equal(un.items['Weapon 1'].itemClass, unique.items['Weapon 1'].itemClass);
  // l'étape de départ est intacte
  const fin = vueEtape(b, trouverEtape(b, 'Fin de jeu').id);
  assert.deepEqual([fin.level, new Set(fin.tree.nodes), fin.skills, fin.items], [90, new Set(unique.tree.nodes), unique.skills, unique.items]);
});

test('préparer ne refait pas une étape déjà commencée, sauf si on le demande', () => {
  const b = creerEvolutif({ class: 'Warrior', ascendancy: 'Titan' });
  assert.throws(() => preparerEtapes(data, b), /est vide/);
  op(b, { op: 'addSkill', gems: ['Rolling Slam'] });
  op(b, { op: 'openStage', etape: 'Fin de jeu' });
  const f = finDeJeu();
  Object.assign(b, { tree: f.tree, skills: f.skills, items: f.items });
  const r = op(b, { op: 'prepareStages' });
  assert.deepEqual(r.preparees.map((e) => e.nom), ETAPES_TYPE.slice(1, 7).map((e) => e.nom));
  assert.equal(noeuds(b, 'Acte 1'), 0);
  assert.equal(op(b, { op: 'prepareStages', ecraser: true }).preparees.length, 7);
  assert.ok(noeuds(b, 'Acte 1') > 0);
});

test('d\'un type à l\'autre, c\'est toujours une copie', () => {
  const f = finDeJeu();
  const { build: b } = versEvolutif(data, f, { nom: 'Titan complet' });
  changerEtape(b, 'Acte 2', { note: 'Prenez une masse à deux mains.' });
  const etat = JSON.stringify(b);
  const u = versUnique(b, 'Acte 2');
  assert.equal(JSON.stringify(b), etat);
  assert.equal(estEvolutif(u), false);
  assert.equal(u.name, 'Titan complet, Acte 2');
  assert.equal(u.level, 32);
  assert.match(u.notes, /masse à deux mains/);
  assert.equal(diffBuilds(normalizeBuild(copie(u)), u).length, 0);
});

test('stockage : bac à sable, sauvegarde, compte, personnage réimporté', () => {
  const s = magasin();
  const b = s.add(versEvolutif(data, finDeJeu()).build);
  op(b, { op: 'openStage', etape: 'Acte 4' });
  s.commit(b);
  s.resetSandbox({ fromBuild: b.id });
  const bac = s.get(SANDBOX_ID);
  assert.equal(estEvolutif(bac), false);
  assert.equal(bac.level, 53);
  assert.match(bac.name, /Acte 4/);

  const autre = magasin();
  assert.deepEqual(autre.restore(copie(s.backup())), { added: 1, skipped: 0 });
  assert.equal(diffBuilds(autre.get(b.id), s.get(b.id)).length, 0);
  assert.equal(ouverte(autre.get(b.id)), 'Acte 4');
  autre.poser(copie(s.get(b.id)));
  assert.equal(etapesDe(autre.get(b.id)).length, 8);
  assert.ok(JSON.stringify(s.get(b.id)).length < LIMITES.octetsParBuild);

  // un personnage réimporté remplit l'étape ouverte ; les autres ne bougent pas
  const importe = { ...finDeJeu(), level: 55 };
  const r = normalizeBuild(garderBuild(s.working(b.id), importe));
  assert.equal(trouverEtape(r).niveau, 55);
  assert.equal(noeuds(r, 'Acte 1'), noeuds(b, 'Acte 1'));
});

test('étapes abîmées (fichier modifié à la main) : remises d\'aplomb', () => {
  const b = normalizeBuild({ ...createBuild({ level: 20 }), etapes: [{ nom: 'A', niveau: 10, contenu: { tree: { nodes: ['1', 1] } } }, null, { id: 'x', niveau: 'zut' }, { id: 'x', nom: 'C', niveau: 400 }], etape: 'rien' });
  assert.equal(b.etapes.length, 3);
  assert.equal(new Set(b.etapes.map((e) => e.id)).size, 3);
  assert.ok(b.etapes.some((e) => e.id === b.etape));
  assert.ok(b.etapes.every((e) => e.niveau >= 1 && e.niveau <= 100 && e.nom));
  assert.doesNotThrow(() => decrireEtapes(data, b));
  for (const etapes of [[], [null], 'x', null]) assert.equal('etapes' in normalizeBuild({ ...createBuild(), etapes }), false);
});

test('ce qui change d\'une étape à l\'autre, en clair', () => {
  const { build: b } = versEvolutif(data, finDeJeu());
  const { etapes } = decrireEtapes(data, b);
  assert.equal(etapes.length, 8);
  assert.ok(etapes[0].aPrendre.talents.length + etapes[0].aPrendre.autresPassifs > 0);
  assert.ok(etapes.slice(0, 7).every((e) => !e.aRendre.talents.length && !e.aRendre.autresPassifs));
  assert.deepEqual(etapes[0].aPrendre.ascendance, []);
  assert.ok(etapes[1].aPrendre.ascendance.length);
  assert.ok(etapes[0].recompensesDeQuete.some((r) => /Esprit/.test(r)));
  assert.ok(etapes.some((e) => e.equipement.some((o) => /torse/i.test(o.emplacement) && /Kaom/.test(o.apres))));
  assert.deepEqual(decrireEtapes(data, createBuild()), { evolutif: false, etapes: [] });
  assert.ok(summarizeBuild(vueEtape(b, etapes[2].id), { graph, gemsById: data.gemsById, objets: data.objets }).level === 45);
});

test('Path of Building : une configuration par étape, à l\'aller et au retour', () => {
  const { build: b } = versEvolutif(data, finDeJeu());
  op(b, { op: 'openStage', etape: 'Acte 3' });
  const { build: r, warnings } = pobXmlToBuild(buildToPobXml(b, data), data, { name: b.name });
  assert.deepEqual(warnings, []);
  assert.equal(ouverte(r), 'Acte 3');
  assert.deepEqual(etapesDe(r).map((e) => [e.nom, e.niveau]), etapesDe(b).map((e) => [e.nom, e.niveau]));
  etapesDe(r).forEach((e, i) => {
    const o = etapesDe(b)[i].contenu;
    assert.deepEqual(new Set(e.contenu.tree.nodes), new Set(o.tree.nodes), e.nom);
    assert.deepEqual(e.contenu.skills.map((s) => s.gems.map((g) => [g.gemId, g.level])), o.skills.map((s) => s.gems.map((g) => [g.gemId, g.level])));
    assert.deepEqual(Object.keys(e.contenu.items).sort(), Object.keys(o.items).sort());
  });
  // un build unique n'écrit toujours qu'une configuration
  assert.equal((buildToPobXml(finDeJeu(), data).match(/<Spec /g) || []).length, 1);
  assert.deepEqual(['Acte 3 - niveau 45', 'Act 2', 'Lvl 70 Mapping', 'Boss {1}', ''].map(titreEtape), [
    { nom: 'Acte 3', niveau: 45 }, { nom: 'Act 2', niveau: 32 }, { nom: 'Mapping', niveau: 70 }, { nom: 'Boss', niveau: null }, { nom: 'Étape', niveau: null },
  ]);
});

test('envoi dans le jeu : chaque chose avec les niveaux où elle sert', () => {
  const { build: b } = versEvolutif(data, finDeJeu());
  const plan = JSON.parse(planJeu(b, data).contenu);
  const tous = [...plan.passives, ...plan.skills, ...plan.inventory_slots];
  const avec = tous.filter((x) => x.level_interval);
  assert.ok(avec.length > 10);
  assert.ok(avec.every(({ level_interval: [de, a] }) => de <= a && de >= 0 && a <= 100));
  // à n'importe quel niveau, on retrouve l'étape de ce niveau, et rien d'autre
  for (const e of etapesDe(b)) {
    const la = plan.passives.filter((p) => !p.level_interval || (p.level_interval[0] <= e.niveau && e.niveau <= p.level_interval[1])).map((p) => p.id);
    assert.deepEqual(la.sort(), e.contenu.tree.nodes.map((id) => graph.node(id).stringId).filter(Boolean).sort(), e.nom);
  }
  const seule = planJeu(b, data, { etape: trouverEtape(b, 'Acte 2').id });
  assert.match(seule.fichier, /Acte 2\.build$/);
  assert.ok(!seule.contenu.includes('level_interval'));
  assert.ok(!planJeu(finDeJeu(), data).contenu.includes('level_interval'));
});

test('niveau de gemme à chaque niveau de personnage : celui des fichiers du jeu', () => {
  const valeurs = Object.values(JSON.parse(fs.readFileSync(new URL('../data/gem-valeurs.json', import.meta.url), 'utf8')));
  const communs = valeurs.filter((v) => v.niveau?.length >= 20);
  assert.ok(communs.length > 500);
  assert.ok(communs.every((v) => v.niveau.slice(0, 20).join() === NIVEAUX_GEMME.join()));
  assert.deepEqual([1, 15, 45, 92].map(gemmePourNiveau), [1, 5, 11, 20]);
});

test('une étape remplie à la main garde ses passifs dans celles qu\'on prépare après elle', () => {
  const { build: b } = versEvolutif(data, finDeJeu());
  const fin = vueEtape(b, trouverEtape(b, 'Fin de jeu').id);
  // l'Acte 1 choisi à la main : la branche du Talent éminent voulu le plus loin que ses points permettent
  op(b, { op: 'openStage', etape: 'Acte 1' });
  op(b, { op: 'resetTree' });
  const d = graph.distances(b);
  const but = fin.tree.nodes.filter((id) => graph.node(id).type === 'notable' && !graph.node(id).ascendancy && !graph.node(id).isQuestReward && d.get(id) <= 12).sort((x, y) => d.get(y) - d.get(x))[0];
  assert.ok(but);
  op(b, { op: 'allocate', nodes: [but] });
  const main = b.tree.nodes.filter((id) => fin.tree.nodes.includes(id));
  op(b, { op: 'openStage', etape: 'Fin de jeu' });
  for (const e of b.etapes) if (!['Acte 1', 'Fin de jeu'].includes(e.nom)) delete e.contenu;
  const r = op(b, { op: 'prepareStages' });
  assert.ok(!r.preparees.some((e) => e.nom === 'Acte 1'));
  const deux = new Set(vueEtape(b, trouverEtape(b, 'Acte 2').id).tree.nodes);
  assert.ok(main.length > 1 && main.every((id) => deux.has(id)));
});

test('d\'une étape à l\'autre : récompenses de quête à part, zones du bon niveau, une clé par étape', () => {
  const { build: b } = versEvolutif(data, finDeJeu());
  const l = etapesDe(b);
  const vus = l.map((e, i) => passage(graph, b, l[i - 1] || null, e));
  assert.ok(vus.some((p) => p.quete.length));
  for (const p of vus) {
    assert.ok(p.quete.every((id) => graph.node(id).isQuestReward));
    assert.ok(p.prendre.every((id) => !graph.node(id).isQuestReward));
    assert.equal(p.rien, false);
  }
  assert.equal(passage(graph, b, l[0], l[0]).rien, true);

  const zones = zonesEntre(data.monde, 15, 32);
  assert.ok(zones.length && zones.every((z) => z.niveau > 15 && z.niveau <= 32));
  assert.deepEqual(zonesEntre(null, 1, 100), []);

  const cles = l.map((e) => (op(b, { op: 'openStage', etape: e.id }), cleBuild(b)));
  assert.equal(new Set(cles).size, l.length);
  const u = createBuild();
  assert.equal(cleBuild(u), u.id);
});

test('routes : un changement envoyé après une pause va à l\'étape où il a été fait', async () => {
  const store = magasin();
  const routes = buildRoutes({ store, data, pob: null, extraState: () => ({}) });
  const api = (methode, chemin, body = {}, query = {}) => {
    const hit = matchRoute(routes, methode, chemin);
    return hit.handler({ params: hit.params, query, body });
  };
  const { build: e } = versEvolutif(data, finDeJeu());
  const { id } = store.add(e);
  const [un, deux] = ['Acte 1', 'Acte 2'].map((n) => trouverEtape(e, n).id);
  await api('POST', `/api/builds/${id}/ops`, { ops: [{ op: 'openStage', etape: deux }] });
  const r = await api('POST', `/api/builds/${id}/ops`, { ops: [{ op: 'resetTree' }], etape: un });
  assert.equal(r.build.etape, deux, "l'étape ouverte le reste");
  assert.equal(noeuds(r.build, 'Acte 1'), 0);
  assert.ok(noeuds(r.build, 'Acte 2') > 0);
  // l'étape a été supprimée entre-temps : rien ne change ailleurs
  const avant = JSON.stringify(store.working(id));
  assert.deepEqual((await api('POST', `/api/builds/${id}/ops`, { ops: [{ op: 'resetTree' }], etape: 'disparue' })).results, []);
  assert.equal(JSON.stringify(store.working(id)), avant);

  const seule = await api('GET', `/api/builds/${id}/jeu`, {}, { etape: deux });
  assert.match(seule.fichier, /Acte 2\.build$/);
  assert.ok((await api('GET', `/api/builds/${id}/jeu`)).contenu.includes('level_interval'));
});
