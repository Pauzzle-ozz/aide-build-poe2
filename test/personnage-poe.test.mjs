// Personnage envoyé par Path of Exile → build (src/core/personnage-poe.mjs). Aucun réseau : les réponses sont écrites
// par reponse-poe.mjs à partir des builds de référence, puis relues.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadData } from '../src/server/data.mjs';
import { chargerReference } from '../scripts/calc/comparer.mjs';
import { calculerFiche } from '../src/core/calc/fiche.mjs';
import { personnageDe, personnageVersBuild, resumePersonnage, texteApi } from '../src/core/personnage-poe.mjs';
import { createBuild, newId, normalizeBuild } from '../src/core/build-model.mjs';
import { lireTexteObjet } from '../src/core/items-copie.mjs';
import { creerObjet } from '../src/core/items-model.mjs';
import { objetTire, reponsePoe } from './reponse-poe.mjs';

const data = loadData();
const o = data.objets;
const { calcul, builds } = chargerReference(data);
const convertir = (reponse) => personnageVersBuild(JSON.stringify(reponse), data);
const chiffres = (b) => {
  const r = calculerFiche(b, data, calcul, { ensemble: b.ensemble || 1 });
  return Object.fromEntries(Object.entries(r.stats || r).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean').map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v]));
};
const trie = (l) => [...(l || [])].sort((a, b) => a - b);

for (const [mode, identifiants] of [['identifiants des modificateurs', true], ['textes seulement (champs documentés)', false]]) {
  test(`les ${builds.length} builds de référence reviennent entiers : ${mode}`, () => {
    for (const b of builds) {
      const { build: c, warnings } = convertir(reponsePoe(b, data, { identifiants }));
      assert.deepEqual(warnings, [], b.id);
      for (const k of ['class', 'ascendancy', 'level']) assert.equal(c[k], b[k], `${b.id} ${k}`);
      for (const k of ['nodes', 'weaponSet1', 'weaponSet2', 'weaponSet3']) assert.deepEqual(trie(c.tree[k]), trie(b.tree[k]), `${b.id} ${k}`);
      assert.deepEqual(c.tree.attributes, b.tree.attributes, b.id);
      assert.deepEqual(c.tree.variants, b.tree.variants, b.id);
      assert.deepEqual(c.skills.map((s) => s.gems.map((g) => [g.gemId, g.level, g.quality])), b.skills.map((s) => s.gems.map((g) => [g.gemId, g.level, g.quality])), b.id);
      assert.deepEqual(Object.keys(c.items).sort(), Object.keys(b.items).sort(), b.id);
      for (const [slot, brut] of Object.entries(b.items)) {
        const attendu = objetTire(o, brut);
        const recu = c.items[slot];
        const ou = `${b.id} ${slot} ${attendu.nameEn}`;
        for (const k of ['rarity', 'baseId', 'uniqueId', 'nameEn']) assert.equal(recu[k] ?? null, attendu[k] ?? null, `${ou} ${k}`);
        for (const k of ['qualite', 'chasses']) assert.equal(recu[k] || 0, attendu[k] || 0, `${ou} ${k}`);
        for (const k of ['implicits', 'explicits', 'socketed', 'runes']) assert.deepEqual([...(recu[k] || [])].sort(), [...(attendu[k] || [])].sort(), `${ou} ${k}`);
        // « Voix » est toujours Corrompue en jeu : la lecture le sait, le build de référence ne le disait pas
        if (attendu.nameEn !== 'Voices') assert.equal(!!recu.corrompu, !!attendu.corrompu, `${ou} corrompu`);
      }
      assert.deepEqual(chiffres({ ...b, ...c, id: b.id }), chiffres(b), `${b.id} : mêmes valeurs calculées`);
    }
  });
}

// les builds de référence n'ont ni gemmes, ni Flacons
const soutien = (g) => g.kind === 'support' || g.kind === 'lineage';
const groupe = (...gems) => ({ id: newId(), label: '', enabled: true, gems: gems.map((g) => ({ level: 1, quality: 0, enabled: true, ...g })) });

test('gemmes : chacune est reconnue par son nom, avec son niveau et sa Qualité', () => {
  const b = normalizeBuild(createBuild({ name: 'Gemmes', class: 'Witch', level: 90 }));
  const arme = (g) => /SkillGem(PlayerDefault|Parry)/.test(g.id);
  const aptitudes = data.gems.filter((g) => !soutien(g) && !arme(g));
  b.skills = aptitudes.map((g, i) => groupe({ gemId: g.id, level: 1 + (i % 20), quality: i % 21 }));
  data.gems.filter(soutien).forEach((g, i) => b.skills[i % aptitudes.length].gems.push({ gemId: g.id, level: 1, quality: 0, enabled: true }));
  const { build: c, warnings } = convertir(reponsePoe(b, data));
  assert.deepEqual(warnings, []);
  assert.equal(c.skills.length, b.skills.length);
  b.skills.forEach((s, i) => s.gems.forEach((g, j) => {
    const attendue = data.gemsById.get(g.gemId);
    const recue = c.skills[i].gems[j];
    assert.deepEqual([recue.level, recue.quality], [g.level, g.quality], attendue.nameEn);
    // quelques aptitudes données par un objet ou une ascendance portent le nom d'une autre gemme
    if (['taillable', 'lignage', 'kalguurienne'].includes(attendue.obtention)) assert.equal(recue.gemId, g.gemId, attendue.nameEn);
    else assert.equal(data.gemsById.get(recue.gemId).nameEn, attendue.nameEn);
  }));
});

test('attaque de base : celle de l\'arme tenue, et seulement si elle a un soutien', () => {
  const gemme = (fin) => data.gems.find((g) => g.id.endsWith(`/${fin}`)).id;
  const base = (classe) => [...o.bases.values()].find((x) => x.classe === classe && !x.cachee).id;
  const s = data.gems.find((g) => g.kind === 'support' && g.obtention === 'taillable').id;
  const b = normalizeBuild(createBuild({ name: 'Arme', class: 'Warrior', level: 20 }));
  b.items['Weapon 1'] = creerObjet(o, { rarity: 'NORMAL', baseId: base('Two Hand Mace'), implicites: [], mods: [] });
  b.skills = [groupe({ gemId: gemme('SkillGemPlayerDefault2HMace') }, { gemId: s })];
  assert.deepEqual(convertir(reponsePoe(b, data)).build.skills.map((x) => x.gems.map((g) => g.gemId)), [[gemme('SkillGemPlayerDefault2HMace'), s]]);
  b.skills = [groupe({ gemId: gemme('SkillGemPlayerDefault2HMace') })];
  assert.deepEqual(convertir(reponsePoe(b, data)).build.skills, []);
});

test('Flacons et Charmes : chacun à sa place', () => {
  const b = normalizeBuild(createBuild({ name: 'Flacons', class: 'Witch', level: 60 }));
  const de = (classe) => [...o.bases.values()].filter((x) => x.classe === classe && !x.cachee);
  const objet = (base) => creerObjet(o, { rarity: 'NORMAL', baseId: base.id, qualite: 12, implicites: [], mods: [] });
  b.items = { 'Flask 1': objet(de('LifeFlask').at(-1)), 'Flask 2': objet(de('ManaFlask').at(-1)), 'Charm 1': objet(de('UtilityFlask')[0]), 'Charm 3': objet(de('UtilityFlask').at(-1)) };
  const { build: c, warnings } = convertir(reponsePoe(b, data));
  assert.deepEqual(warnings, []);
  assert.deepEqual(Object.fromEntries(Object.entries(c.items).map(([s, i]) => [s, [i.baseId, i.qualite]])), Object.fromEntries(Object.entries(b.items).map(([s, i]) => [s, [i.baseId, 12]])));
});

test('textes de Path of Exile : marquage retiré, tirets ordinaires', () => {
  assert.equal(texteApi('+39% to [Resistances|Fire Resistance]'), '+39% to Fire Resistance');
  assert.equal(texteApi('20% increased [Armour]'), '20% increased Armour');
  assert.equal(texteApi('<unique>{Mageblood}'), 'Mageblood');
  assert.equal(texteApi('Adds 1\u201310 to 5'), 'Adds 1-10 to 5');
  assert.equal(texteApi(null), '');
});

test('seul un personnage entier est accepté, avec un message qui dit pourquoi', () => {
  const r = reponsePoe(builds[0], data);
  assert.equal(personnageDe(JSON.stringify(r)).name, builds[0].name);
  for (const non of ['', '{"character":', '{"characters":[]}', '{"error":{"code":1}}', '[]', 'null', '{"character":null}']) assert.equal(personnageDe(non), null, non);
  assert.throws(() => personnageVersBuild('{"error":{"code":8}}', data), /pas un personnage/);
  assert.throws(() => personnageVersBuild({ name: 'X', class: 'Witch' }, data), /que le nom/);
  assert.throws(() => personnageVersBuild({ ...r.character, class: 'Scion' }, data), /Classe inconnue.*Scion/);
});

test('classe : nom de la classe, nom ou identifiant de l\'ascendance', () => {
  for (const cls of data.graph.classes) {
    const lu = (nom) => resumePersonnage({ name: 'X', class: nom, level: 3 }, data.graph);
    assert.deepEqual(lu(cls.nameEn), { nom: 'X', niveau: 3, classe: cls.id, ascendance: null, ligue: null });
    for (const a of cls.ascendancies) for (const nom of [a.nameEn, a.internalId]) assert.deepEqual([lu(nom).classe, lu(nom).ascendance], [cls.id, a.id], nom);
  }
});

test('ce que l\'outil ne connaît pas est signalé, le reste est importé', () => {
  const [g1, g2] = data.gems.filter((g) => g.kind === 'skill' && g.obtention === 'taillable');
  const b = { ...builds[0], skills: [groupe({ gemId: g1.id }), groupe({ gemId: g2.id })] };
  const r = reponsePoe(b, data);
  const c = r.character;
  c.skills[0].typeLine = c.skills[0].baseType = 'Gemme du futur';
  c.passives.hashes.push(999999);
  const perdu = c.equipment[0];
  perdu.typeLine = perdu.baseType = 'Base du futur';
  const { build, warnings } = convertir(r);
  assert.equal(build.skills.length, 1);
  const tout = warnings.join('\n');
  for (const attendu of [/Gemme du futur/, /Base du futur/, /1 nœud/]) assert.match(tout, attendu);
  // une ligne inconnue sur un objet : gardée et signalée
  const r2 = reponsePoe(b, data, { identifiants: false });
  const objet = r2.character.equipment.find((x) => x.rarity === 'Rare' && x.explicitMods);
  objet.explicitMods.push({ description: '12% increased Something Entirely New' });
  assert.match(convertir(r2).warnings.join('\n'), /Something Entirely New/);
});

// ------------------------------------------------------------ lecture des objets, améliorée pour ces réponses
test('objet unique : valeur négative, nulle ou qui change le mot de la ligne', () => {
  const tireDe = (cond) => {
    for (const u of o.uniques.values()) {
      if (u.variantes?.length > 1) continue;
      const l = (u.mods || []).find((x) => x.mod && !x.aptitude && x.texte?.en?.length === 1 && x.stats?.length === 1 && cond(x.stats[0]));
      if (l) return { u, l };
    }
    return null;
  };
  const deux = tireDe(([, a, b]) => Math.min(a, b) < 0 && Math.max(a, b) > 0);
  assert.ok(deux, 'un unique dont une valeur va du négatif au positif');
  const [, a, b] = deux.l.stats[0];
  for (const v of [Math.min(a, b), Math.max(a, b)]) {
    const u = deux.u;
    const base = objetTire(o, { rarity: 'UNIQUE', uniqueId: u.id, baseId: u.baseId, implicites: [], mods: [{ id: deux.l.mod, valeurs: [v] }] });
    const texte = ['Rarity: Unique', u.nom.en, base.baseEn || o.bases.get(base.baseId).nom.en, '--------', ...base.implicits.map((x) => `${x} (implicit)`), '--------', ...base.explicits].join('\n');
    const lu = lireTexteObjet(o, texte).objet;
    assert.deepEqual(lu.mods.find((m) => m.id === deux.l.mod)?.valeurs, [v], `${u.nom.en} ${v}`);
  }
});

test('objet de Path of Building : « Implicits: N » compte aussi les lignes des Runes', () => {
  const b = builds.find((x) => Object.values(x.items).some((i) => i.rarity === 'RARE' && i.explicits.length > 2));
  const objet = Object.values(b.items).find((i) => i.rarity === 'RARE' && i.explicits.length > 2);
  const base = o.bases.get(objet.baseId);
  const texte = ['Rarity: RARE', 'Essai', base.nom.en, `Implicits: ${objet.implicits.length + 1}`, '{enchant}{rune}+20 to Spirit', ...objet.implicits, ...objet.explicits].join('\n');
  const lu = lireTexteObjet(o, texte).objet;
  assert.equal(lu.implicits.length, objet.implicits.length, 'aucun affixe pris pour un implicite');
});
