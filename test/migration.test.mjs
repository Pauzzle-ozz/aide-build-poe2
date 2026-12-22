// Migration des builds 0.5 vers la 1.0 (S9) : src/core/migration.mjs, src/core/build-store.mjs.
// Builds 0.5 de test : test/fixtures/builds-0.5/ (fabriqués avec le code et les données de l'outil 0.5, toutes les
// classes) et les 4 builds « Moine Foudre » des évals du skill (copies 0.5 dans test/fixtures/builds-0.5/evals/ ; leurs
// versions migrées sont dans .claude/skills/expert-build-poe2/evals/builds/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadData, ROOT } from '../src/server/data.mjs';
import { BuildStore } from '../src/core/build-store.mjs';
import { createBuild } from '../src/core/build-model.mjs';
import { estBuild05, migrerBuild, resumerMigration, signatureEffet, texteObjet05 } from '../src/core/migration.mjs';
import { disqueMemoire, ouvrirOutils } from './outils-mcp.mjs';

const data = loadData();
const g = data.graph;
const DOSSIER = path.join(ROOT, 'test', 'fixtures', 'builds-0.5');
const fixtures = fs.readdirSync(DOSSIER).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(DOSSIER, f), 'utf8')));
const moine = (id) => JSON.parse(fs.readFileSync(path.join(DOSSIER, 'evals', `${id}.json`), 'utf8'));

test('instantané 0.5 : chargé avec les données, nœuds, gemmes et renommages', () => {
  const m = data.migration05;
  assert.ok(m, 'data/migration-0.5.json absent : npm run donnees -- migration');
  assert.equal(m.version, '0.5');
  assert.ok(Object.keys(m.noeuds).length > 4400);
  assert.ok(Object.keys(m.gemmes).length > 900);
  assert.equal(m.basesRenommees['Armoured Vest'], 'Adorned Coat');
  assert.equal(m.uniquesRenommes.Kingsguard, 'The Biting Gale');
  // chaque gemme de remplacement existe en 1.0
  for (const id of Object.values(m.gemmesRemplacees)) assert.ok(data.gemsById.has(id), id);
});

test('signature des effets : ordre des lignes et puces sans importance, nombres et mots comptent', () => {
  assert.equal(signatureEffet(['10% increased Damage', '+5 to Strength']), signatureEffet(['+5 to Strength', '• 10% increased Damage']));
  assert.notEqual(signatureEffet(['10% increased Damage']), signatureEffet(['12% increased Damage']));
  assert.notEqual(signatureEffet(['10% increased Damage']), signatureEffet(['10% reduced Damage']));
});

test('reconnaître un build 0.5', () => {
  assert.equal(estBuild05(fixtures[0]), true);
  assert.equal(estBuild05(createBuild()), false); // arbre avec variants
  assert.equal(estBuild05({ ...fixtures[0], versionJeu: '1.0.0c' }), false);
  assert.equal(estBuild05(null), false);
  // bac à sable de l'outil 0.5 (relevé sur cette machine)
  assert.equal(estBuild05({ id: 'bac-a-sable', class: 'Monk', tree: { nodes: [], attributes: {}, weaponSet1: [], weaponSet2: [] }, skills: [], items: {}, sandbox: true }), true);
});

test('chaque build 0.5 de test se migre sans erreur en un build 1.0 valide', () => {
  for (const raw of [...fixtures, ...['34mdk7ubhqtg', 'd9druh09hqs5', 'qjvmjdsghqt4', 'yi28ec8fhqsr'].map(moine)]) {
    const b = migrerBuild(raw, data);
    const m = b.migration;
    const nom = raw.name;
    assert.equal(m.erreurs, undefined, `${nom} : ${m.erreurs}`);
    assert.equal(b.versionJeu, data.tree.jeu.version);
    assert.equal(estBuild05(b), false);
    assert.deepEqual(m.original, raw, `${nom} : original 0.5 gardé tel quel`);
    // arbre : rien d'orphelin, rien d'inconnu
    const copie = structuredClone(b);
    assert.deepEqual(g.sanitize(copie).dropped, [], `${nom} : arbre migré cohérent`);
    for (const id of b.tree.nodes) assert.ok(g.node(id), `${nom} : passif ${id}`);
    // un passif « remplacé » ne reste que comme passage
    const passages = new Set(m.arbre.passages.map((x) => x.id));
    for (const x of m.arbre.remplaces) assert.ok(!b.tree.nodes.includes(x.id), `${nom} : ${x.nom} retiré`);
    for (const id of passages) assert.ok(b.tree.nodes.includes(id));
    // reconstruction des chemins mesurée : pas plus de points qu'en 0.5 (+ 3 au plus)
    assert.ok(m.arbre.passifs.apres <= m.arbre.passifs.avant + 3, `${nom} : ${m.arbre.passifs.avant} → ${m.arbre.passifs.apres}`);
    assert.equal(m.arbre.passifs.apres, g.pointsUsed(b).passive);
    // gemmes : toutes connues en 1.0
    for (const s of b.skills) for (const gem of s.gems) assert.ok(data.gemsById.has(gem.gemId), `${nom} : gemme ${gem.gemId}`);
    // objets : 1.0 en structure, sauf ceux dont la base n'existe plus (gardés en texte et signalés)
    for (const [slot, it] of Object.entries(b.items)) {
      const r = m.objets.find((o) => o.emplacement === slot);
      assert.ok(r, `${nom} : ${slot} dans le rapport`);
      if (r.etat === 'converti') {
        assert.equal(it.v, 2, `${nom} : ${slot}`);
        assert.ok(data.objets.bases.has(it.baseId));
      } else assert.equal(it.v, undefined);
    }
    const resume = resumerMigration(m);
    assert.ok(resume.lignes.length >= 1);
    assert.equal(JSON.stringify(resume).includes('original'), false);
  }
});

test('passifs : gardés, effet modifié, remplacés, disparus, réservés à une autre ascendance', () => {
  const b = migrerBuild(moine('34mdk7ubhqtg'), data);
  const a = b.migration.arbre;
  // « Arrêt du cœur » (Heartstopping) n'existe plus en 1.0
  assert.ok(a.retires.some((x) => x.nom === 'Arrêt du cœur'));
  // « Je suis le Tonnerre… » (Évocateur) garde son nom mais change d'effet ; avant / après en français
  const tonnerre = a.modifies.find((x) => x.nom === 'Je suis le Tonnerre…');
  assert.ok(tonnerre?.avant?.length && tonnerre.apres.length);
  assert.notDeepEqual(tonnerre.avant, tonnerre.apres);
  // la Châsse de Joyau déplacée n'est pas reliée par un long détour
  assert.ok(a.ajoutes.length <= 5, `${a.ajoutes.length} ajoutés`);
  assert.ok(a.passifs.apres <= a.passifs.avant);
  // passifs de l'Oracle pris par l'outil 0.5 sur un Titan : retirés, avec la raison
  const titan = migrerBuild(fixtures.find((x) => x.ascendancy === 'Titan'), data).migration.arbre;
  const reserves = titan.nonRelies.filter((x) => x.raison === 'reserve');
  assert.ok(reserves.length && reserves.every((x) => x.ascendance === 'Oracle'));
});

test('gemmes : renommées signalées, supprimées remplacées par leur successeur, plus taillables signalées', () => {
  const b = migrerBuild(moine('yi28ec8fhqsr'), data);
  const gm = b.migration.gemmes;
  const pen = gm.find((x) => x.etat === 'remplacee');
  assert.equal(pen.avant, 'Pénétration de la foudre');
  assert.equal(pen.apres, 'Pénétration élémentaire');
  assert.ok(b.skills.some((s) => s.gems.some((x) => x.gemId === 'Metadata/Items/Gems/SkillGemElementalPenetrationSupport')));
  assert.ok(gm.some((x) => x.etat === 'renommee' && x.avant === 'Étincelles améliorées I' && x.apres === 'Étincelles chargées'));
  const fin = migrerBuild(moine('34mdk7ubhqtg'), data).migration.gemmes;
  assert.ok(fin.some((x) => x.etat === 'plusObtenable' && x.avant === 'Critiques névralgiques'));
  // une même gemme dans 3 groupes : une seule ligne dans le résumé
  const lignes = resumerMigration(migrerBuild(moine('34mdk7ubhqtg'), data).migration).lignes.filter((l) => l.includes('Critiques névralgiques'));
  assert.equal(lignes.length, 1);
});

test('objets : texte 0.5 relu en objet 1.0, valeurs ramenées dans les plages, uniques sans doublons', () => {
  // rare (texte français) : 330 dépasse le meilleur Palier de la 1.0 (328) → ramené ; implicite de la base repris
  const fin = migrerBuild(moine('34mdk7ubhqtg'), data);
  const arme = fin.items['Weapon 1'];
  assert.equal(arme.v, 2);
  assert.equal(arme.base, 'Bâton de combat fulminant');
  assert.ok(arme.explicitsFr.includes('Ajoute 15 à 328 Dégâts de Foudre'));
  assert.ok(!arme.inconnues);
  assert.deepEqual(arme.implicites.map((x) => x.id), ['QuarterstaffImplicitBaseLightningDamage3']);
  assert.ok(fin.migration.objets[0].valeursRamenees.length === 1);
  // unique 0.5 (plages « (6—9) » en tiret long) : unique 1.0, aucune ligne recopiée en double
  const matsya = migrerBuild(moine('yi28ec8fhqsr'), data).items['Weapon 1'];
  assert.equal(matsya.uniqueId && matsya.name, 'Matsya');
  assert.ok(!matsya.inconnues);
  const lignes = matsya.explicitsFr;
  assert.equal(new Set(lignes).size, lignes.length);
  // base renommée en 1.0 (Path of Building) : « Armoured Vest » → « Adorned Coat »
  const ancien = { rarity: 'RARE', name: 'Voile du Cataclysme', nameEn: 'Doom Veil', base: 'Gilet armuré', baseEn: 'Armoured Vest', explicits: ['+85 to maximum Life'], explicitsFr: ['+85 de Vie maximale'], implicits: [], implicitsFr: [] };
  const { texte } = texteObjet05(ancien, data.migration05);
  assert.match(texte, /Adorned Coat/);
  const b = migrerBuild({ ...fixtures[0], items: { 'Body Armour': ancien } }, data);
  const o = b.migration.objets[0];
  assert.equal(o.etat, 'converti');
  assert.equal(b.items['Body Armour'].baseEn, 'Adorned Coat');
  assert.equal(o.baseRenommee[0], 'Gilet armuré');
  // base inconnue : objet gardé en texte
  const inconnu = migrerBuild({ ...fixtures[0], items: { Helmet: { rarity: 'RARE', name: 'X', nameEn: 'X', base: 'Casque imaginaire', baseEn: 'Imaginary Helm', explicits: [], explicitsFr: ['+10 de Vie maximale'] } } }, data);
  assert.equal(inconnu.migration.objets[0].etat, 'garde');
  assert.equal(inconnu.items.Helmet.base, 'Casque imaginaire');
});

test('stockage : un build 0.5 est migré à sa première lecture, une seule fois, et réenregistré', () => {
  const disque = disqueMemoire();
  const raw = moine('qjvmjdsghqt4');
  disque.write(raw.id, raw);
  const store = new BuildStore(data, disque);
  const liste = store.list();
  assert.equal(liste[0].migration.depuis, '0.5');
  assert.equal(liste[0].migration.vu, false);
  const enregistre = disque.read(raw.id);
  assert.equal(enregistre.versionJeu, data.tree.jeu.version);
  const le = enregistre.migration.le;
  // lectures suivantes : pas de nouvelle migration
  const b = store.get(raw.id);
  assert.equal(b.migration.le, le);
  assert.equal(store.working(raw.id).pending, undefined);
  // « J'ai compris » : noté, rapport gardé
  store.markMigrationSeen(raw.id);
  assert.equal(disque.read(raw.id).migration.vu, true);
  assert.equal(store.list()[0].migration.vu, true);
  // une modification part dans le brouillon avec le rapport ; valider le garde
  store.commit({ ...store.get(raw.id), name: 'Renommé' });
  assert.equal(store.working(raw.id).migration.vu, true);
  assert.equal(store.validate(raw.id).migration.depuis, '0.5');
  // une copie (dupliquer) ne reprend pas le rapport
  const copie = store.add({ ...store.get(raw.id), id: undefined, name: 'Copie' });
  assert.equal(copie.migration, undefined);
  assert.equal(copie.versionJeu, data.tree.jeu.version);
  // un build neuf a sa version et n'est jamais pris pour un build 0.5
  const neuf = store.create({ name: 'Neuf', class: 'Monk' });
  assert.equal(disque.read(neuf.id).versionJeu, data.tree.jeu.version);
  assert.equal(estBuild05(disque.read(neuf.id)), false);
});

test('stockage : brouillon 0.5, bac à sable 0.5 et sauvegarde 0.5 restaurée sont migrés', () => {
  const disque = disqueMemoire();
  const raw = fixtures[1];
  disque.write(raw.id, raw);
  disque.write(`_brouillon-${raw.id}`, { ...raw, name: `${raw.name} (brouillon)` });
  disque.write('_bac-a-sable', { ...fixtures[2], id: 'bac-a-sable', sandbox: true });
  disque.write('_etat', { activeBuildId: 'bac-a-sable', lastBuildId: raw.id });
  const store = new BuildStore(data, disque);
  const w = store.working(raw.id);
  assert.equal(w.pending, true);
  assert.equal(w.migration.depuis, '0.5');
  assert.ok(!w.pendingChanges.includes('passifs') && w.pendingChanges.includes('nom'), w.pendingChanges.join(', '));
  const sb = store.get('bac-a-sable');
  assert.equal(sb.migration.depuis, '0.5');
  assert.equal(sb.sandbox, true);
  // sauvegarde de l'outil 0.5 : migrée ; la restaurer deux fois n'ajoute rien de plus
  const r1 = store.restore([fixtures[3]]);
  assert.deepEqual(r1, { added: 1, skipped: 0 });
  assert.equal(disque.read(fixtures[3].id).migration.depuis, '0.5');
  assert.deepEqual(store.restore([fixtures[3]]), { added: 0, skipped: 1 });
});

test('Claude : lire_build donne le rapport de migration', async () => {
  const disque = disqueMemoire();
  const raw = moine('34mdk7ubhqtg');
  disque.write(raw.id, raw);
  const { appeler, fermer } = await ouvrirOutils({ disque });
  try {
    const r = await appeler('lire_build', { build: raw.id });
    assert.equal(r.erreur, false, r.texte);
    assert.match(r.texte, /BUILD MIGRÉ de la 0\.5 vers la 1\.0/);
    assert.match(r.texte, /Arrêt du cœur/);
    assert.match(r.texte, /pas encore lu/);
  } finally {
    await fermer();
  }
});
