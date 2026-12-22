// L'outil déjà en route sur cet ordinateur : est-il là, est-il à jour, et comment l'arrêter pour le remplacer.
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT } from '../../src/server/data.mjs';
import { versionCode } from '../../src/server/version.mjs';

const executer = promisify(execFile);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const meme = (a, b) => path.resolve(String(a)).toLowerCase() === path.resolve(String(b)).toLowerCase();

/** « libre » (rien sur ce port), « autre » (un autre programme), « ancien » ou « ajour ». */
export async function outilEnCours(port, { root = ROOT, version = versionCode() } = {}) {
  let r;
  try {
    r = await fetch(`http://127.0.0.1:${port}/api/state`, { signal: AbortSignal.timeout(4000) });
  } catch (e) {
    return e.name === 'TimeoutError' ? 'autre' : 'libre';
  }
  const etat = await r.json().catch(() => null);
  if (!r.ok || !etat?.root || !etat.treeVersion) return 'autre';
  return etat.version === version && meme(etat.root, root) ? 'ajour' : 'ancien';
}

async function programmeDuPort(port) {
  if (process.platform === 'win32') {
    const script = `$c = Get-NetTCPConnection -State Listen -LocalPort ${Number(port)} -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { $p = Get-Process -Id $c.OwningProcess; "$($p.Id) $($p.ProcessName)" }`;
    const { stdout } = await executer('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 20000 });
    const m = /^(\d+) (.+)$/.exec(stdout.trim());
    return m && { pid: Number(m[1]), nom: m[2] };
  }
  const { stdout } = await executer('lsof', ['-nP', `-iTCP:${Number(port)}`, '-sTCP:LISTEN', '-Fpc']);
  const pid = /^p(\d+)$/m.exec(stdout)?.[1];
  return pid && { pid: Number(pid), nom: /^c(.+)$/m.exec(stdout)?.[1] || '' };
}

/**
 * Arrête l'outil qui répond sur ce port. Sans risque pour les builds : chaque changement est écrit tout de suite sur le
 * disque. À n'appeler qu'après outilEnCours() === 'ancien' ; un programme qui n'est pas Node n'est jamais arrêté.
 */
export async function arreterOutil(port) {
  const p = await programmeDuPort(port).catch(() => null);
  if (!p || !/^node/i.test(p.nom) || p.pid === process.pid) return false;
  try {
    process.kill(p.pid);
  } catch {
    return false;
  }
  for (let i = 0; i < 40; i++) {
    if ((await outilEnCours(port)) === 'libre') return true;
    await attendre(150);
  }
  return false;
}
