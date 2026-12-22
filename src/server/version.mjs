// Version du code qui tourne. Le serveur la calcule à son démarrage et la donne dans /api/state ; lancer.bat la compare
// à celle des fichiers du moment. L'outil démarré par Claude reste en arrière-plan : après une mise à jour, l'interface
// serait neuve et le serveur ancien (« Erreur HTTP 404 » sur tout ce qui vient d'être ajouté).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT } from './data.mjs';

/** Empreinte de ce que le serveur charge au démarrage : son code (src/) et les données du jeu (data/*.json). */
export function versionCode(root = ROOT) {
  const h = crypto.createHash('sha1');
  const noter = (dossier, extension, recursif) => {
    if (!fs.existsSync(dossier)) return;
    for (const e of fs.readdirSync(dossier, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const f = path.join(dossier, e.name);
      if (e.isDirectory()) {
        if (recursif) noter(f, extension, true);
      } else if (e.name.endsWith(extension)) {
        const st = fs.statSync(f);
        h.update(`${path.relative(root, f)}:${st.size}:${Math.round(st.mtimeMs)}\n`);
      }
    }
  };
  noter(path.join(root, 'src'), '.mjs', true);
  noter(path.join(root, 'data'), '.json', false);
  return h.digest('hex').slice(0, 16);
}
