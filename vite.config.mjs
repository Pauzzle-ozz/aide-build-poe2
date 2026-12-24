import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { guillemets, ponctuation } from './scripts/typographie.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const API = `http://127.0.0.1:${process.env.POE2_PORT || 4747}`;

/** Les textes de l'interface gardent leurs « guillemets » et leur ponctuation sur la ligne du mot (scripts/typographie.mjs). */
const typographie = {
  name: 'espaces-insecables',
  enforce: 'pre',
  transform(code, id) {
    const dossier = /[\\/](web[\\/]src|src[\\/]core)[\\/][^?]*\.(jsx?|mjs)$/.exec(id)?.[1];
    if (!dossier) return null;
    // src/core compare aussi des textes copiés du jeu (« Rareté : … ») : sa ponctuation ne change pas
    return { code: dossier.startsWith('web') ? ponctuation(guillemets(code)) : guillemets(code), map: null };
  },
};

/** Version en ligne : les données du jeu (data/*.json, data/calc/*.json) et le skill à télécharger sont publiés avec l'interface */
function copyGameData(outDir) {
  return {
    name: 'copier-donnees-du-jeu',
    apply: 'build',
    async writeBundle() {
      for (const dossier of ['data', 'data/calc']) {
        const src = path.join(ROOT, dossier);
        const dest = path.join(outDir, dossier);
        fs.mkdirSync(dest, { recursive: true });
        for (const f of fs.readdirSync(src)) if (f.endsWith('.json')) fs.copyFileSync(path.join(src, f), path.join(dest, f));
      }
      const { creerZipSkill } = await import('./scripts/skill-zip.mjs');
      fs.writeFileSync(path.join(outDir, 'expert-build-poe2.zip'), creerZipSkill());
    },
  };
}

// npm run build      -> web/dist      : interface du serveur local (npm start, Claude via MCP)
// npm run build:web  -> web/dist-web  : version en ligne (Cloudflare Pages), builds gardés dans le navigateur
export default defineConfig(({ mode }) => {
  const web = mode === 'web';
  const outDir = path.join(ROOT, 'web', web ? 'dist-web' : 'dist');
  return {
    root: path.join(ROOT, 'web'),
    plugins: [typographie, react(), web && copyGameData(outDir)].filter(Boolean),
    resolve: { alias: { '@core': path.join(ROOT, 'src', 'core') } },
    server: {
      port: 5173,
      fs: { allow: [ROOT] },
      proxy: {
        '/api': API,
        '/data': API,
        '/img': API,
        '/ws': { target: API.replace('http', 'ws'), ws: true },
      },
    },
    build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  };
});
