// Dossier et version du jeu (scripts/data/jeu/dossier.mjs) : lecture des fichiers Steam et du journal du client,
// sur de faux dossiers temporaires.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lireManifeste, lireLibelleClient, lireBibliotheques, versionJeu } from '../scripts/data/jeu/dossier.mjs';

const manifeste = (buildid, cible, misAJourLe) => `"AppState"
{
	"appid"		"2694490"
	"installdir"		"Path of Exile 2"
	"LastUpdated"		"${misAJourLe}"
	"buildid"		"${buildid}"
	"TargetBuildID"		"${cible}"
}`;
const journal = (date, libelle) =>
  `${date} 2723984 a1e49116 [INFO Client 33916] [HTTP2] User agent: PoE poe2_production/tags/${libelle} Windows x64\n`;

test('appmanifest Steam', () => {
  assert.deepEqual(lireManifeste(manifeste('27491293', '27491293', 1797598195)), {
    buildid: '27491293', buildCible: '27491293', misAJourLe: 1797598195, dossier: 'Path of Exile 2',
  });
});

test('journal du client : dernière ligne « User agent »', () => {
  const r = lireLibelleClient(journal('2026/12/01 10:00:00', '1.0.0b') + 'autre ligne\n' + journal('2026/12/21 12:33:22', '1.0.0c'));
  assert.equal(r.libelle, '1.0.0c');
  assert.equal(r.date.getFullYear(), 2026);
  assert.equal(r.date.getHours(), 12);
  assert.equal(lireLibelleClient('rien'), null);
});

test('bibliothèques Steam', () => {
  const vdf = '"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"C:\\\\Program Files (x86)\\\\Steam"\n\t}\n\t"1"\n\t{\n\t\t"path"\t\t"D:\\\\SteamLibrary"\n\t}\n}';
  assert.deepEqual(lireBibliotheques(vdf), ['C:/Program Files (x86)/Steam', 'D:/SteamLibrary']);
});

function fauxJeu({ buildid = '100', cible = '100', misAJourLe, log }) {
  const racine = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-'));
  const steamapps = path.join(racine, 'steamapps');
  const dossier = path.join(steamapps, 'common', 'Path of Exile 2');
  fs.mkdirSync(path.join(dossier, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(steamapps, 'appmanifest_2694490.acf'), manifeste(buildid, cible, misAJourLe));
  if (log) fs.writeFileSync(path.join(dossier, 'logs', 'LatestClient.txt'), log);
  return { jeu: { dossier, steamapps }, nettoyer: () => fs.rmSync(racine, { recursive: true, force: true }) };
}
const secondes = (y, mo, j) => Math.floor(new Date(y, mo - 1, j).getTime() / 1000);

test('version : libellé du journal si le jeu a été lancé après la mise à jour', () => {
  const f = fauxJeu({ misAJourLe: secondes(2026, 12, 18), log: journal('2026/12/21 12:33:22', '1.0.0c') });
  try {
    const v = versionJeu(f.jeu);
    assert.equal(v.version, '1.0.0c');
    assert.equal(v.buildid, '100');
    assert.equal(v.majEnAttente, false);
  } finally { f.nettoyer(); }
});

test('version : journal plus ancien que la mise à jour → build Steam (ou libellé de l\'export précédent)', () => {
  const f = fauxJeu({ buildid: '200', cible: '201', misAJourLe: secondes(2026, 12, 22), log: journal('2026/12/21 12:33:22', '1.0.0c') });
  try {
    const v = versionJeu(f.jeu);
    assert.equal(v.version, 'build200');
    assert.equal(v.libelle, null);
    assert.equal(v.majEnAttente, true);
    assert.equal(versionJeu(f.jeu, { buildid: '200', libelle: '1.0.1' }).version, '1.0.1');
    assert.equal(versionJeu(f.jeu, { buildid: '199', libelle: '1.0.0c' }).version, 'build200');
  } finally { f.nettoyer(); }
});
