// Envoyer un message à son IA depuis l'outil (page Notes, « Écrire à l'IA »). Aucune IA ne laisse un site lui parler à la place du joueur :
// l'outil prépare le message, le copie, et ouvre l'IA ; c'est lui qui l'envoie.
import { WEB } from './api.js';

/** appli : lien qui ouvre l'application de l'ordinateur sur une nouvelle conversation, message déjà écrit ; site : où le coller. */
export const IAS = {
  claude: { nom: 'Claude', appli: (texte) => `claude://claude.ai/new?q=${encodeURIComponent(texte)}`, site: 'https://claude.ai/new' },
  chatgpt: { nom: 'ChatGPT', site: 'https://chatgpt.com/' },
  gemini: { nom: 'Gemini' },
};

const CLE = 'aide-build-poe2-envoi';
/** Où s'ouvre l'IA sur un ordinateur : 'appli' ou 'site'. L'outil installé ne se branche que sur l'application. */
export function lieuChoisi(ia) {
  if (!ia.appli) return ia.site && WEB ? 'site' : null;
  if (!WEB) return 'appli';
  try {
    return localStorage.getItem(CLE) === 'site' ? 'site' : 'appli';
  } catch {
    return 'appli';
  }
}
export function choisirLieu(lieu) {
  try {
    localStorage.setItem(CLE, lieu);
  } catch {}
}

/** Ouvre un lien d'application sans quitter la page (dans un cadre caché : si l'application manque, rien ne change à l'écran). */
export function ouvrirAppli(lien) {
  const cadre = document.createElement('iframe');
  cadre.style.display = 'none';
  cadre.src = lien;
  document.body.append(cadre);
  setTimeout(() => cadre.remove(), 5000);
}
