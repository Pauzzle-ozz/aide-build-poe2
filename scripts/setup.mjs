// Installation pour travailler sur les données : récupère Path of Building PoE2, extrait les images, régénère
// les données 1.0 (seulement si le jeu a été exporté avec « npm run jeu ») et construit l'interface.
// Inutile pour se servir de l'outil : les images et les données sont déjà dans le dépôt (lancer.bat suffit).
//   npm run setup             -> tout
//   npm run setup -- --update -> met d'abord à jour PoB (git pull)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, POB_DIR } from './lib/paths.mjs';
import { dossierExport } from './data/jeu/index.mjs';

const update = process.argv.includes('--update');
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 15)) {
  console.error(`Node.js ${process.versions.node} détecté : la version 22.15 ou plus récente est nécessaire (décompression zstd).`);
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT, shell: false, ...opts });
  if (r.status !== 0) {
    console.error(`Échec : ${cmd} ${args.join(' ')}`);
    process.exit(r.status || 1);
  }
}

if (!fs.existsSync(path.join(POB_DIR, 'src', 'TreeData'))) {
  fs.mkdirSync(path.dirname(POB_DIR), { recursive: true });
  run('git', ['clone', '--depth', '1', 'https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git', POB_DIR]);
} else if (update) {
  run('git', ['-C', POB_DIR, 'pull', '--depth', '1']);
}

run(process.execPath, [path.join(ROOT, 'scripts', 'extract-assets.mjs')]);
let exportDuJeu = true;
try {
  dossierExport();
} catch {
  exportDuJeu = false;
}
if (exportDuJeu) run(process.execPath, [path.join(ROOT, 'scripts', 'donnees.mjs')]);
else console.log('\nPas d\'export du jeu : les données du dépôt (data/) sont gardées. Pour les régénérer : npm run jeu, puis npm run donnees.');
run('npx', ['vite', 'build', '--config', 'vite.config.mjs'], { shell: process.platform === 'win32' });
console.log('\nInstallation terminée ! Lancez "npm start" puis ouvrez http://localhost:4747');
