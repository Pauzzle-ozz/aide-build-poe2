// Français (S10) : tout est affiché en français ; ce que le jeu n'a pas traduit l'est par le projet
// (scripts/data/traductions-maison.json) et c'est signalé (`maison`). Voir scripts/data/maison.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { creerMaison, partiesMaison, FICHIER_MAISON } from '../scripts/data/maison.mjs';
import { resumeCouverture, rapportCouverture } from '../scripts/data/couverture-fr.mjs';
import { decrireDescription } from '../src/core/stat-format.mjs';
import { TreeGraph } from '../src/core/tree-logic.mjs';

const lire = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `${f}.json`), 'utf8'));
const dico = JSON.parse(fs.readFileSync(FICHIER_MAISON, 'utf8'));
const tree = lire('tree');
const gems = lire('gems');
const { bases } = lire('bases');
const { mods } = lire('mods');
const { augmentations } = lire('socketables');
const { uniques } = lire('uniques');
const { entries } = lire('glossary');
const statTexts = lire('stat-texts');

test('dictionnaire : valeurs, liens du glossaire et retours à la ligne gardés, rien de vide ni d\'identique', () => {
  const trier = (t, re) => [...t.matchAll(re)].map((m) => m[1] ?? m[0]).sort();
  for (const [domaine, o] of Object.entries(dico.maison)) {
    for (const [en, fr] of Object.entries(o)) {
      const ou = `${domaine} : ${en.slice(0, 80)}`;
      assert.ok(fr?.trim(), `${ou} : vide`);
      assert.notEqual(fr, en, `${ou} : identique à l'anglais (à ranger dans « identique »)`);
      assert.ok(!/DNT|UNUSED|TODO/.test(fr), `${ou} : marque interne`);
      assert.deepEqual([...new Set(trier(fr, /\{(\d*)[^{}]*\}/g))], [...new Set(trier(en, /\{(\d*)[^{}]*\}/g))], `${ou} : valeurs {0}`);
      if (domaine === 'stats') assert.equal(fr.split('\\n').length, en.split('\\n').length, `${ou} : lignes`);
      assert.equal((fr.match(/\[/g) || []).length, (fr.match(/\]/g) || []).length, `${ou} : crochets`);
      // « [Id] » seul afficherait l'identifiant anglais, sauf si c'est le même mot en français
      for (const [, id] of fr.matchAll(/\[([^\]|]+)\]/g)) assert.ok(/^(Rage|Combo|Poison|Totem|Aura|Chaos)$/i.test(id), `${ou} : lien sans texte [${id}]`);
    }
  }
});

/** Tous les textes affichés en français : [où, français, anglais]. */
function* textesAffiches() {
  const liste = (ou, fr, en) => (fr || []).map((t, i) => [ou, t, en?.[i]]);
  for (const n of Object.values(tree.nodes)) {
    if (n.type === 'image') continue;
    for (const v of [n, ...(n.options || []), ...(n.variants || []), ...Object.values(n.classOptions || {})]) {
      yield [`passif ${n.id}`, v.name, v.nameEn];
      yield* liste(`passif ${n.id}`, v.stats, v.statsEn);
    }
    yield [`ambiance ${n.id}`, n.flavour, n.flavourEn];
    yield [`quête ${n.id}`, n.quest?.name, n.quest?.nameEn];
  }
  for (const g of gems) {
    yield [`gemme ${g.nameEn}`, g.name, g.nameEn];
    yield [`gemme ${g.nameEn}`, g.description, g.descriptionEn];
    yield [`gemme ${g.nameEn}`, g.flavour, g.flavourEn];
    const [f, e] = [g.tooltip, g.tooltipEn];
    for (const [k, s] of f.sets.entries()) {
      yield [`gemme ${g.nameEn}`, s.title, e.sets[k]?.title];
      yield* liste(`gemme ${g.nameEn}`, s.lines, e.sets[k]?.lines);
    }
    yield* liste(`gemme ${g.nameEn}`, f.quality?.lines, e.quality?.lines);
    for (const c of g.supportCategories || []) yield [`catégorie`, c.name, c.nameEn];
  }
  const objet = (x) => [x.id, x.nom.fr, x.nom.en];
  for (const b of bases) { yield objet(b); yield* liste(b.id, b.octroie?.fr, b.octroie?.en); }
  for (const m of mods) {
    if (m.genre === 'prefixe' || m.genre === 'suffixe') yield objet(m);
    yield* liste(m.id, m.texte.fr, m.texte.en);
  }
  for (const a of augmentations) {
    yield objet(a);
    yield [a.id, a.description?.fr, a.description?.en];
    for (const e of a.effets) { yield* liste(a.id, e.texte.fr, e.texte.en); yield* liste(a.id, e.texteLie?.fr, e.texteLie?.en); }
  }
  for (const u of uniques) {
    yield objet(u);
    for (const v of [...(u.variantes || []), u.ligue, u.source, u.rayon].filter(Boolean)) yield [u.id, v.fr, v.en];
    for (const l of [...u.implicites, ...u.mods]) yield* liste(u.id, l.texte.fr, l.texte.en);
  }
  for (const [k, e] of Object.entries(entries)) { yield [`terme ${k}`, e.t, e.tEn]; yield [`terme ${k}`, e.d, e.dEn]; }
}

test('tout est en français : aucun texte identique à l\'anglais sans être déclaré, aucun mot-outil anglais', () => {
  const identiques = new Set(Object.values(dico.identique).flat());
  // noms traduits par le même mot dans le jeu (genre français renseigné) : « Claymore »
  for (const b of [...bases, ...augmentations]) if (b.genre || !b.maison) identiques.add(b.nom.en);
  const ANGLAIS = /\b(the|and|your|you|with|when|while|to|from|skills|damage|increased|reduced|enemies|have|has|are|is|this|that)\b/i;
  const restes = [];
  let n = 0;
  for (const [ou, fr, en] of textesAffiches()) {
    if (!en) continue;
    n++;
    assert.ok(fr, `${ou} : « ${en} » sans français`);
    const nu = fr.replace(/<[^>]*>/g, '');
    if (/[a-z]{2}/i.test(en) && fr === en && !identiques.has(en) && /[a-z]{3,} [a-z]{3,}/i.test(en) && !/^(Octroie|Grants)/.test(en)) restes.push(`${ou} : ${en}`);
    else if (ANGLAIS.test(nu) && !identiques.has(en)) restes.push(`${ou} : ${nu.slice(0, 120)}`);
  }
  assert.ok(n > 40000, `${n} textes`);
  assert.deepEqual([...new Set(restes)].slice(0, 20), []);
  const marques = [...Object.values(tree.nodes), ...gems, ...bases, ...mods, ...augmentations, ...uniques, ...Object.values(entries)].filter((x) => x.frManquant);
  assert.deepEqual(marques.map((x) => x.id ?? x.t), []);
});

test('chaque texte du projet est signalé, et seulement ceux-là', () => {
  const maison = (d) => new Set(Object.values(dico.maison[d] || {}));
  const noms = { passifs: maison('passifs'), gemmes: maison('gemmes'), objets: maison('objets') };
  for (const n of Object.values(tree.nodes)) {
    if (n.type === 'image') continue;
    for (const v of [n, ...(n.variants || []), ...(n.options || [])]) {
      if (dico.maison.passifs[v.nameEn] === v.name) assert.ok(v.maison?.includes('nom'), `${n.id} ${v.name}`);
      if (v.maison?.includes('nom')) assert.ok(noms.passifs.has(v.name), `${n.id} ${v.name}`);
    }
    if (n.flavourEn && dico.maison.ambiance[n.flavourEn] === n.flavour) assert.ok(n.maison.includes('ambiance'), n.name);
  }
  for (const g of gems) assert.equal(!!g.maison?.includes('nom'), dico.maison.gemmes[g.nameEn] === g.name, g.name);
  for (const b of bases) assert.equal(!!b.maison, dico.maison.objets[b.nom.en] === b.nom.fr, b.nom.fr);
  // une ligne d'effet du projet garde aussi le texte affiché par le client
  for (const m of mods) assert.equal(!!m.maison?.includes('effets'), !!m.texte.client, m.id);
  for (const u of uniques) {
    const lignes = [...u.implicites, ...u.mods];
    assert.equal(!!u.maison?.includes('effets'), lignes.some((l) => l.maison), u.id);
    for (const l of lignes) assert.equal(!!l.maison, !!l.texte.client, u.id);
  }
  assert.ok(statTexts.descriptions.every((d) => d.langues.French), 'descriptions envoyées au navigateur : toutes en français');
});

const essai = () => creerMaison({
  maison: { passifs: { 'Lessons in War': 'Leçons de guerre' }, stats: { 'Gain {0} Rage': 'Gagnez {0} de Rage', 'Extra gore': 'Plus de sang' } },
  officiel: { passifs: { Devastation: 'Dévastation' } },
  identique: { passifs: ['Shrapnel'] },
});

test('le français du jeu passe avant le dictionnaire ; chaque source est reconnue et comptée', () => {
  const m = essai();
  assert.deepEqual(m.choisir('passifs', 'Lessons in War', 'Leçons martiales'), { texte: 'Leçons martiales' });
  assert.deepEqual(m.choisir('passifs', 'Lessons in War', 'Lessons in War'), { texte: 'Leçons de guerre', maison: true });
  assert.deepEqual(m.choisir('passifs', 'Devastation', ''), { texte: 'Dévastation' });
  assert.deepEqual(m.choisir('passifs', 'Shrapnel', 'Shrapnel'), { texte: 'Shrapnel' });
  assert.deepEqual(m.choisir('objets', 'Claymore', 'Claymore', { identique: true }), { texte: 'Claymore' });
  assert.deepEqual(m.choisir('passifs', 'New Notable', ''), { texte: 'New Notable', anglais: true });
  assert.deepEqual(m.choisir('passifs', '+5%', '+5%'), { texte: '+5%' });
  const r = m.rapport();
  assert.deepEqual(r.domaines.passifs, { officiel: 1, reprise: 1, identique: 1, maison: 1, manquant: 1 });
  assert.deepEqual(r.manquants, { passifs: ['New Notable'] });
  assert.deepEqual(r.inutiles, { 'maison/stats': ['Gain {0} Rage', 'Extra gore'] });
  assert.match(resumeCouverture(r).join('\n'), /66,7 % en français officiel, 1 traduits par le projet, 1 encore en anglais[\s\S]*New Notable/);
  assert.match(rapportCouverture(r, { version: 'x', buildid: '1' }), /\| Noms des passifs et des ascendances \| 5 \| 3 \(60,0 %\) \| 1 \| 1 \|/);
  assert.deepEqual(partiesMaison({ nom: true, effets: false }), ['nom']);
  assert.equal(partiesMaison({ nom: undefined }), undefined);
});

test('descriptions de stats : variantes du projet ajoutées, texte du client sur demande', () => {
  const m = essai();
  const v = (texte, conditions = ['#']) => ({ conditions, texte });
  const fichier = { descriptions: [
    { stats: ['rage'], langues: { English: [v('Gain {0} Rage', ['1|#']), v('Lose {0} Rage', ['#|-1'])] } },
    { stats: ['gore'], langues: { English: [v('Extra gore')], French: [v('Extra gore')] } },
    { stats: ['autre'], langues: { English: [v('Other')] } },
  ] };
  m.completerDescriptions(fichier);
  const [rage, gore, autre] = fichier.descriptions;
  const rendre = (d, x, o) => { const r = decrireDescription(d, [x], { langue: 'French', ...o }); return [r.lignes[0], r.maison, r.repliAnglais]; };
  assert.deepEqual(rendre(rage, 3), ['Gagnez 3 de Rage', true, false]);
  assert.deepEqual(rendre(rage, 3, { client: true }), ['Gain 3 Rage', false, true]);
  assert.deepEqual(rendre(rage, -3), ['Lose -3 Rage', false, true], 'variante sans traduction : anglais, signalé');
  assert.deepEqual(rendre(gore, 1), ['Plus de sang', true, false]);
  assert.deepEqual(rendre(autre, 1), ['Other', false, true]);
  assert.deepEqual(m.rapport().inutiles['maison/stats'], undefined);
});

test('arbre : parties signalées selon ce qui s\'affiche (variante, option de classe)', () => {
  const g = new TreeGraph(tree);
  const n = Object.values(tree.nodes).find((x) => x.nameEn === 'Lessons in War');
  const build = { class: 'Duelist', ascendancy: 'Master at Arms', tree: { nodes: [n.id], variants: {} } };
  assert.deepEqual(g.maisonDe(n, build), ['nom', 'effets', 'ambiance']);
  const v = n.variants[0];
  build.tree.variants[n.id] = v.effectId;
  assert.deepEqual(g.maisonDe(n, build), [...(v.maison || []), 'ambiance']);
  const officiel = Object.values(tree.nodes).find((x) => x.nameEn === 'Path of the Sorceress');
  assert.deepEqual(g.maisonDe(officiel, build), []);
});
