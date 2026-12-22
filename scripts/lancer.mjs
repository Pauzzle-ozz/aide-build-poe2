// Lancement en un clic (lancer.bat) : remet l'interface à jour, puis démarre l'outil et ouvre le navigateur.
// L'outil tourne peut-être déjà, démarré par Claude ou par une autre fenêtre. À jour, on ouvre seulement le navigateur.
// Resté sur une version plus ancienne, on le remplace : sinon l'interface neuve lui demanderait ce qu'il ne sait pas faire.
import path from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { arreterOutil, outilEnCours } from './lib/outil-en-cours.mjs';
import { startServer, openBrowser, PORT } from '../src/server/index.mjs';

const url = `http://localhost:${PORT}`;
const ouvrir = process.argv.includes('--sans-navigateur') ? () => {} : openBrowser;

console.log("Mise à jour de l'interface...");
const { build } = await import('vite');
await build({ configFile: path.join(ROOT, 'vite.config.mjs'), logLevel: 'warn' });

async function demarrer(essais = 3) {
  const etat = await outilEnCours(PORT);
  if (etat === 'ajour') {
    console.log(`L'outil tourne déjà : ouverture de ${url}`);
    ouvrir(url);
    setTimeout(() => process.exit(0), 2000);
    return;
  }
  if (etat === 'autre') throw new Error(`Un autre programme utilise déjà le port ${PORT}. Fermez-le, puis relancez.`);
  if (etat === 'ancien') {
    console.log("Une ancienne version de l'outil tournait encore : elle est remplacée.");
    if (!(await arreterOutil(PORT))) throw new Error("L'ancienne version de l'outil n'a pas pu être arrêtée. Redémarrez l'ordinateur, puis relancez.");
  }
  try {
    await startServer();
  } catch (e) {
    // Claude a pu redémarrer l'outil entre-temps : on regarde de nouveau
    if (e.code === 'EADDRINUSE' && essais > 1) return demarrer(essais - 1);
    throw e;
  }
  ouvrir(url);
  console.log("Fermez cette fenêtre pour arrêter l'outil.");
}

try {
  await demarrer();
} catch (e) {
  console.error(e.message || e);
  process.exit(1);
}
