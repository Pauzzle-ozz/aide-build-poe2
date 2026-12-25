// Uniques à améliorer (src/core/ameliorations.mjs) et recettes de Délire (src/core/instillation.mjs), sur les données livrées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { ETATS, PORTER, ameliorationTexte, ameliorationsDe, apercuForge, coutDe, familleDe, insigneDe, marcheForge, objetDe, titreFacon } from '../src/core/ameliorations.mjs';
import { emotionSimple, emotionsDe, recetteVa } from '../src/core/instillation.mjs';
import { obtention, obtentionTexte } from '../src/core/obtention.mjs';

const data = loadData();
const o = data.objets;
const { facons, forges } = o.ameliorations;

test('chaque façon est complète : objets connus, et étapes ou explication', () => {
  assert.equal(new Set(facons.map((f) => f.id)).size, facons.length);
  for (const f of facons) {
    assert.ok(ETATS[f.etat], f.id);
    for (const e of [...f.entrees, f.donne].filter(Boolean)) assert.ok(objetDe(o, e).nom, f.id);
    for (const e of f.entrees) assert.ok(o.uniques.has(e.id), `${f.id} : ${e.id}`);
    assert.ok(titreFacon(o, f) && !/undefined/.test(titreFacon(o, f)), f.id);
    if (f.etat === 'sur') {
      assert.ok(PORTER[f.porter] && f.precision && f.etapes.length > 1 && f.prend, f.id);
      assert.ok(f.carte?.fr || f.lieu, `${f.id} : on ne sait pas où aller`);
    } else assert.ok(f.texte, f.id);
    if (f.artisanat) assert.ok(o.artisanat.has(f.artisanat), f.id);
  }
});

test("les échanges connus : la Carte, et ce qu'il faut équiper", () => {
  const f = Object.fromEntries(facons.map((x) => [x.id, x]));
  assert.deepEqual([f['le-domptage'].carte.fr, f['le-domptage'].porter, f['le-domptage'].entrees.length], ['Crêtes azmériennes', 'inventaire', 3]);
  assert.deepEqual([f.makoto.carte.fr, f.makoto.porter], ['Sanctuaire silencieux', 'equipe']);
  assert.equal(f['volonte-d-hinekora'].carte.fr, 'Doline');
});

test("Enclume de Vérisium : chaque étape a son coût, son savoir et un résultat qui n'est pas la base de départ", () => {
  let etapes = 0;
  for (const [id, liste] of Object.entries(forges)) {
    assert.ok(o.uniques.has(id), id);
    liste.forEach((e, i) => {
      etapes++;
      assert.ok(coutDe(o, e).every((c) => c.nom && c.icone && c.nombre > 0), id);
      assert.ok(insigneDe(o, e) >= 1, `${id} : pas d'insigne`);
      assert.ok(o.ameliorations.savoirs[e.savoir], id);
      const { avant, versions } = apercuForge(o, id, e);
      assert.ok(avant && versions.length === e.vers.length && versions.every((v) => v.nom && v.id !== e.de), id);
      if (i) assert.ok(liste[i - 1].vers.includes(e.de), `${id} : la deuxième étape ne suit pas la première`);
      assert.equal(marcheForge(o, e).length, 4);
    });
  }
  assert.ok(etapes >= Object.keys(forges).length);
});

test('aperçu : valeurs qui changent, et lignes gagnées ou perdues', () => {
  const { versions } = apercuForge(o, 'Brynhands_Mark', forges.Brynhands_Mark[0]);
  assert.deepEqual([versions.length, versions[0].niveau.avant, versions[0].niveau.apres], [1, 1, 38]);
  assert.ok(versions[0].valeurs.some((v) => v.nom === 'Dégâts Physiques' && v.avant !== v.apres));
  // un Unique kalguurien : plusieurs versions, toutes différentes
  const svalinn = apercuForge(o, 'Svalinn', forges.Svalinn[0]).versions;
  assert.equal(svalinn.length, 4);
  assert.equal(new Set(svalinn.map((v) => JSON.stringify([v.valeurs, v.gagne]))).size, 4);
});

test('un Unique sait comment on l\'améliore, et comment on l\'obtient par échange', () => {
  const lame = ameliorationsDe(o, 'Hiltless');
  assert.deepEqual([lame.facons.map((f) => f.id), !!lame.forge], [['makoto'], true]);
  assert.equal(ameliorationsDe(o, 'Temporalis')?.facons.length ?? 0, 0);
  assert.match(ameliorationTexte(o, 'Hiltless').join('\n'), /Sanctuaire silencieux.*équipé/);
  assert.match(ameliorationTexte(o, 'Strugglescream')[0], /notes de version du jeu/);
  const voie = obtention(data, 'uniques', 'Makoto').voies.find((v) => v.suite);
  assert.deepEqual([voie.suite.id, voie.liens[0].id, voie.donne.id], ['makoto', 'Hiltless', 'Makoto']);
  for (const f of facons.filter((x) => x.genre === 'echange' && x.donne)) assert.ok(!/undefined|null/.test(obtentionTexte(data, 'uniques', f.donne.id).join(' ')), f.id);
});

test("familles d'objets : armure, arme ou bijou", () => {
  for (const [classe, famille] of [['Body Armour', 'armures'], ['TowerShield', 'armures'], ['Quiver', 'armures'], ['Bow', 'armes'], ['Dagger', 'armes'], ['Ring', 'bijoux'], ['Belt', 'bijoux']]) assert.equal(familleDe(classe), famille);
  // aucune arme oubliée : tout ce qui se forge et inflige des dégâts est rangé dans les armes
  for (const id of Object.keys(forges)) {
    const b = o.bases.get(o.uniques.get(id).base);
    if (b.arme || b.degats) assert.equal(familleDe(b.classe), 'armes', id);
  }
});

test('Délire : treize émotions, et les recettes que permettent celles qu\'on a', () => {
  const emotions = emotionsDe(o);
  assert.equal(emotions.length, 13);
  assert.ok(emotions.every((e) => e.nom.startsWith(e.court) && e.icone));
  assert.equal(emotionSimple('EndgameDistilledEmotionTimeLost2'), 'EndgameDistilledEmotion2');
  const [a, b] = emotions.map((e) => e.id);
  const tous = [...o.instillables.values()];
  const avec = (choisies, seules) => tous.filter((t) => recetteVa(t, choisies, seules));
  assert.equal(avec([], true).length, tous.length);
  const contient = avec([a, b], false), seules = avec([a, b], true);
  assert.ok(contient.length && contient.every((t) => [a, b].every((x) => t.emotions.some((e) => e.id === x))));
  assert.ok(seules.length && seules.every((t) => t.emotions.every((e) => [a, b].includes(e.id))));
  // les Talents éminents absents de l'arbre : l'instillation est la seule façon de les avoir
  assert.equal(tous.filter((t) => !data.tree.nodes[t.id].links?.length).length, 18);
});
