// Générateur des objets (scripts/data/items.mjs) contre l'export du jeu et contre Path of Building 0.27.
// Sauté si l'export (npm run jeu) manque ; les comparaisons avec PoB sont sautées si son clone manque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { dossierExport } from '../scripts/data/jeu/index.mjs';
import { ROOT, POB_DATA } from '../scripts/lib/paths.mjs';
import { affixesPossibles } from '../src/core/items-logic.mjs';

const sauter = !dossierExport({ obligatoire: false }) && 'export du jeu absent (npm run jeu)';
const sauterPob = sauter || (!fs.existsSync(path.join(POB_DATA, 'ModItem.lua')) && 'Path of Building absent (sources/PathOfBuilding-PoE2)');
const lire = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));

let resultat = null;
async function genere() {
  if (!resultat) {
    const { buildItems } = await import('../scripts/data/items.mjs');
    resultat = buildItems({ gems: lire('gems.json') });
  }
  return resultat;
}

test('data/bases.json, mods.json, stat-texts.json, socketables.json, uniques.json sont à jour (npm run donnees -- objets)', { skip: sauter }, async () => {
  const r = await genere();
  const json = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(lire('bases.json'), json(r.bases));
  assert.deepEqual(lire('mods.json'), json(r.mods));
  assert.deepEqual(lire('stat-texts.json'), json(r.statTexts));
  assert.deepEqual(lire('socketables.json'), json(r.socketables));
  assert.deepEqual(lire('uniques.json'), json(r.uniques));
  assert.deepEqual(r._bilan.fonctionsInconnues, [], 'fonctions de format toutes connues');
  assert.deepEqual(r._bilan.avertissements, []);
  assert.deepEqual(r._bilan.uniques.sansBase, []);
});

test('data/artisanat.json est à jour (npm run donnees -- objets)', { skip: sauter }, async () => {
  const { buildArtisanat } = await import('../scripts/data/artisanat.mjs');
  assert.deepEqual(lire('artisanat.json'), JSON.parse(JSON.stringify(buildArtisanat())));
});

/** Bases de PoB (Data/Bases/*.lua) : niveau requis, étiquettes, qualité. */
function basesPob() {
  const dir = path.join(POB_DATA, 'Bases');
  const out = new Map();
  for (const f of fs.readdirSync(dir)) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, '');
    for (const m of t.matchAll(/itemBases\["([^"]+)"\] = \{\n([\s\S]*?)\n\}/g)) {
      const c = m[2];
      out.set(m[1], {
        niveau: Number(c.match(/\treq = \{[^}]*level = (\d+)/)?.[1]) || 1,
        etiquettes: [...(c.match(/\ttags = \{([^}]*)\}/)?.[1] || '').matchAll(/(\w+) = true/g)].map((x) => x[1]),
        qualite: Number(c.match(/\tquality = (\d+)/)?.[1]) || null,
      });
    }
  }
  return out;
}

test('bases : niveau requis, étiquettes et qualité maximale identiques à Path of Building', { skip: sauterPob }, () => {
  const pob = basesPob();
  const { bases } = lire('bases.json');
  let comparees = 0;
  // PoB ajoute à toutes les bagues et ceintures les étiquettes de l'Arbre de la genèse (mods façonnés à part)
  const sansGenese = (l) => l.filter((x) => !x.startsWith('genesis_tree_')).sort();
  for (const b of bases) {
    const p = pob.get(b.id);
    if (!p) continue;
    comparees++;
    assert.equal(b.niveauRequis, p.niveau, `${b.nom.en} : niveau requis`);
    assert.deepEqual(sansGenese([...new Set(b.etiquettes)]), sansGenese(p.etiquettes), `${b.nom.en} : étiquettes`);
    assert.equal(b.qualiteMax ?? null, p.qualite, `${b.nom.en} : qualité`);
  }
  assert.ok(comparees >= 1900, `${comparees} bases comparées`);
});

/** Mods d'objet de PoB (Data/ModItem.lua) : { id: { genre, poids: [[étiquette, poids]] } }. */
function modsPob() {
  const out = new Map();
  for (const m of fs.readFileSync(path.join(POB_DATA, 'ModItem.lua'), 'utf8').matchAll(/^\t\["([^"]+)"\] = \{ type = "(Prefix|Suffix)",(.*)\},?\r?$/gm)) {
    const liste = (k) => (m[3].match(new RegExp(`${k} = \\{([^}]*)\\}`))?.[1] || '').split(',').map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    const cles = liste('weightKey');
    const vals = liste('weightVal').map(Number);
    out.set(m[1], { genre: m[2] === 'Prefix' ? 'prefixe' : 'suffixe', poids: cles.map((c, i) => [c, vals[i]]) });
  }
  return out;
}

test('affixes possibles identiques à Path of Building (base la plus haute de chaque classe d\'équipement)', { skip: sauterPob }, () => {
  const pob = modsPob();
  const pobBases = basesPob();
  const { bases } = lire('bases.json');
  const { mods } = lire('mods.json');
  const parClasse = new Map();
  for (const b of bases) {
    if (b.cachee || b.domaine !== 1 || b.runeforgee) continue;
    const deja = parClasse.get(b.classe);
    if (!deja || b.niveau > deja.niveau) parClasse.set(b.classe, b);
  }
  let comparees = 0;
  for (const b of parClasse.values()) {
    // PoB ajoute aux bagues et ceintures les étiquettes de l'Arbre de la genèse (mods façonnés à part) : on les retire
    const etiquettesPob = new Set(pobBases.get(b.id).etiquettes.filter((e) => !e.startsWith('genesis_tree_')));
    const attendu = [...pob]
      .filter(([, m]) => (m.poids.find(([c]) => etiquettesPob.has(c))?.[1] ?? 0) > 0)
      .map(([id]) => id)
      .sort();
    // « Marionnettiste » des Sceptres : l'étiquette du jeu était mal écrite en 1.0.0c, corrigée en 1.0.1 (pas encore dans PoB)
    const obtenu = affixesPossibles(b, mods).map((m) => m.id).filter((id) => pob.has(id) || !/^PuppetMasterChance\d$/.test(id)).sort();
    assert.deepEqual(obtenu, attendu, `${b.nom.en} (${b.classe})`);
    comparees++;
  }
  assert.ok(comparees >= 25, `${comparees} classes comparées`);
});

test('uniques : texte anglais identique à Path of Building pour au moins 97 % (version actuelle)', { skip: sauterPob }, async () => {
  const { lireBlocs, lireLigne } = await import('../scripts/data/uniques.mjs');
  const { uniques } = lire('uniques.json');
  const { bases } = lire('bases.json');
  const nomsBases = new Set(bases.map((b) => b.nom.en));
  const ENTETE = /^(Version|Variant|League|Source|Selected [A-Za-z ]+|Has Alt [A-Za-z ]+|Limited to|Radius|Sockets|LevelReq|Base Type Id|Crafted|Allow Duplicate Variants|Implicits): |^Requires Level \d+/;
  const pob = new Map();
  const dir = path.join(POB_DATA, 'Uniques');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.lua'))) {
    for (const L of lireBlocs(fs.readFileSync(path.join(dir, f), 'utf8'))) {
      const versions = L.filter((l) => l.startsWith('Version: ')).length;
      const variantes = L.filter((l) => l.startsWith('Variant: ')).map((l) => l.slice(9));
      const anciennes = new Set(variantes.map((v, i) => (/\(Pre \d|^Pre \d/i.test(v) ? i + 1 : 0)).filter(Boolean));
      const lignes = [];
      let entete = false;
      for (let k = 1; k < L.length; k++) {
        if (ENTETE.test(L[k])) { entete = true; continue; }
        const { balises, reste } = lireLigne(L[k]);
        if (versions && balises.version && !balises.version.includes(versions)) continue;
        if (balises.variant && variantes.length && balises.variant.every((n) => anciennes.has(n))) continue;
        if (k === 1 || (!entete && !lignes.length && nomsBases.has(reste))) continue; // base(s)
        lignes.push(reste);
      }
      if (!pob.has(L[0])) pob.set(L[0], []);
      pob.get(L[0]).push(lignes.join('\n'));
    }
  }
  let identiques = 0;
  for (const u of uniques) {
    const nous = [...u.implicites, ...u.mods].flatMap((l) => l.texte.en).join('\n');
    if ((pob.get(u.nom.en) || []).includes(nous)) identiques++;
  }
  assert.ok(identiques / uniques.length >= 0.97, `${identiques} / ${uniques.length}`);
});
