// Les fichiers de l'interface importent « @core/… » (alias de Vite, vite.config.mjs) : le même alias pour les tests qui les lisent.
import { registerHooks } from 'node:module';

const CORE = new URL('../src/core/', import.meta.url);
registerHooks({
  resolve: (nom, contexte, suite) => suite(nom.startsWith('@core/') ? new URL(nom.slice(6), CORE).href : nom, contexte),
});
