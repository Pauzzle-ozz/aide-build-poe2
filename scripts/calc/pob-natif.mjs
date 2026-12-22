// Path of Building sans fenêtre : sert à fabriquer la table « texte → modificateurs » (scripts/calc/lignes.mjs) et les
// résultats de référence du banc de comparaison (scripts/calc/reference.mjs). Jamais appelé par l'application.
//
// PoB fournit son propre LuaJIT (runtime/lua51.dll, dialecte modifié : un Lua ordinaire ne lit pas ses fichiers) ; il
// suffit de Python 3 sous Windows pour le piloter. Les échanges se font par fichiers (entrée et sortie en JSON).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { POB_DIR } from '../lib/paths.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));

function python() {
  for (const [cmd, ...args] of [['python'], ['py', '-3'], ['python3']]) {
    const r = spawnSync(cmd, [...args, '-c', 'import sys; print(sys.version_info[0])'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === '3') return [cmd, ...args];
  }
  throw new Error('Python 3 est introuvable : il sert à faire tourner Path of Building (npm run donnees -- calcul).');
}

/** Lance un script Lua dans PoB : le script lit `entree` (JSON) dans arg[1] et écrit son résultat dans arg[2] ;
 *  arg[3] = ce dossier (commun.lua). */
export function lancerPob(script, entree) {
  if (!fs.existsSync(path.join(POB_DIR, 'runtime', 'lua51.dll'))) throw new Error('Path of Building est absent (sources/PathOfBuilding-PoE2) : lancez « npm run setup ».');
  if (process.platform !== 'win32') throw new Error('Path of Building ne se lance ici que sous Windows (il fournit un LuaJIT pour Windows).');
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'pob-'));
  try {
    const [e, s] = [path.join(dossier, 'entree.json'), path.join(dossier, 'sortie.json')];
    fs.writeFileSync(e, JSON.stringify(entree));
    const [cmd, ...args] = python();
    const r = spawnSync(cmd, [...args, '-I', path.join(ICI, 'pob.py'), POB_DIR, path.join(ICI, script), e, s, ICI], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0 || !fs.existsSync(s)) throw new Error(`Path of Building a échoué (${script}) :\n${r.stderr || r.stdout}`);
    return JSON.parse(fs.readFileSync(s, 'utf8'));
  } finally {
    fs.rmSync(dossier, { recursive: true, force: true });
  }
}
