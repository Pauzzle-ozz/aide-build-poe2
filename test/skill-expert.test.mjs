// Skill expert-build-poe2 en 1.0 : fiches générées à jour, mêmes fichiers dans le guide local (src/mcp/guide.mjs)
// et dans le Worker en ligne (cloudflare/skill.mjs), une fiche par classe, plus de valeur 0.5 connue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/paths.mjs';
import { FICHIERS, SKILL_DIR } from '../src/mcp/guide.mjs';
import { genererFiches, dossierFiches } from '../.claude/skills/expert-build-poe2/scripts/generer_references.mjs';
import { loadData } from '../src/server/data.mjs';
import { resolveGem } from '../src/core/ops.mjs';
import { ouvrirOutils } from './outils-mcp.mjs';

const lf = (s) => String(s).replace(/\r\n/g, '\n');
const lireSkill = (rel) => lf(fs.readFileSync(path.join(ROOT, SKILL_DIR, rel), 'utf8'));
const tree = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'tree.json'), 'utf8'));

test('les fiches générées (ascendances, clés de voûte) correspondent à data/tree.json', () => {
  const fiches = genererFiches();
  assert.ok(Object.keys(fiches).length >= 12);
  for (const [rel, contenu] of Object.entries(fiches)) {
    const disque = path.join(dossierFiches, rel);
    assert.ok(fs.existsSync(disque), `${rel} absent : node ${SKILL_DIR}/scripts/generer_references.mjs`);
    assert.equal(lf(fs.readFileSync(disque, 'utf8')), lf(contenu), `${rel} périmé : relancer generer_references.mjs`);
    assert.ok(contenu.includes(`(jeu ${tree.jeu.version})`), `${rel} : version du jeu dans l'en-tête`);
  }
});

test('une fiche d\'ascendance par classe, servie par le guide local et par le Worker', () => {
  assert.equal(tree.classes.length, 10);
  for (const { id } of tree.classes) {
    assert.ok(FICHIERS.includes(`references/ascendances/${id.toLowerCase()}.md`), `fiche de ${id} absente de FICHIERS`);
  }
  for (const f of FICHIERS) assert.ok(fs.existsSync(path.join(ROOT, SKILL_DIR, f)), f);
  const worker = fs.readFileSync(path.join(ROOT, 'cloudflare', 'skill.mjs'), 'utf8');
  const cles = [...worker.matchAll(/^\s*'([^']+\.md)':/gm)].map((m) => m[1]).sort();
  assert.deepEqual(cles, [...FICHIERS].sort(), 'cloudflare/skill.mjs doit embarquer les mêmes fichiers que FICHIERS');
});

test('plus de valeur ni de consigne 0.5 connue dans le skill', () => {
  const PERIMES = [
    'npm run setup -- --update', // mise à jour 0.5 : en 1.0, npm run jeu puis npm run donnees
    '24 en fin de campagne', // Points de Talent d'Ensemble d'armes : 26 en 1.0
    '100 en fin de campagne', // Esprit : 110 en 1.0
    '~155', // prérequis d'une gemme de niveau 20 : 157
    'Armement élémentaire I et III', // Armement élémentaire III n'existe pas
    'Égide runique', // n'existe pas en 1.0
    'Chasseresse : …', // particularité des textes poe2db 0.5
    'arbre 0.5',
  ];
  const fichiers = ['SKILL.md', ...fs.readdirSync(dossierFiches).filter((f) => f.endsWith('.md')).map((f) => `references/${f}`)];
  for (const f of fichiers) {
    const texte = lireSkill(f);
    for (const p of PERIMES) assert.ok(!texte.includes(p), `${f} contient encore « ${p} »`);
  }
  // chaque référence écrite à la main dit pour quelle version elle a été relue
  for (const f of fichiers.filter((x) => x.startsWith('references/') && x !== 'references/cles-de-voute.md')) {
    assert.match(lireSkill(f).split('\n').slice(0, 12).join('\n'), /1\.0/, `${f} : version 1.0 non indiquée en tête`);
  }
});

test('un nom de gemme en double désigne d\'abord la gemme qu\'on taille', () => {
  const data = loadData();
  for (const nom of ['Étincelle', 'Spark', 'Cratère', 'Drain de mana']) {
    assert.equal(resolveGem(data, nom).obtention, 'taillable', nom);
  }
});

test('guide_expert donne les fiches du Duelliste et de l\'Ombre', async () => {
  const { appeler, fermer } = await ouvrirOutils({ lireGuide: (f) => fs.readFileSync(path.join(ROOT, SKILL_DIR, f), 'utf8') });
  try {
    for (const [classe, attendu] of [['Duelliste', 'Maître d\'armes'], ['Ombre', 'Infiltrateur'], ['Chevalier', 'Chevalier']]) {
      const r = await appeler('guide_expert', { sujet: 'ascendance', classe });
      assert.ok(!r.erreur, `${classe} : ${r.texte}`);
      assert.ok(r.texte.includes(attendu), `${classe} : fiche sans « ${attendu} »`);
    }
  } finally {
    await fermer();
  }
});
