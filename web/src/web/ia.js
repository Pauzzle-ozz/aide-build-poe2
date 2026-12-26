// Version en ligne : connexion d'une IA (Claude, ChatGPT, Gemini…) à cette page du site.
//
// Le visiteur ajoute dans son IA un lien personnel secret, https://<site>/mcp/<jeton> (serveur MCP, sans autre connexion).
//   - connecté à son compte : le lien est celui du compte, le même sur tous ses appareils. Il n'est pas gardé ici : la page le
//     demande à chaque fois (EspaceCompte.lien, cloudflare/comptes.mjs), et ne l'a donc plus une fois déconnectée ;
//   - sans compte : le lien est propre à ce navigateur, rangé dans sa mémoire. Le compte le reprend à la connexion s'il n'en a pas.
// Quand l'IA utilise un outil, le Worker Cloudflare transmet la demande par un WebSocket (/relais/<jeton>) à la page que le
// visiteur a regardée en dernier (cloudflare/relais.mjs) ; elle l'exécute sur les builds de ce navigateur (backend.js, mêmes
// routes que le serveur local) et renvoie la réponse. L'IA ne voit donc que ce qu'elle demande, et jamais le compte du site.
import { clePseudo } from '@core/comptes-regles.mjs';
import { CHEMIN as MON_COMPTE } from '@core/mon-compte.mjs';
import { request, subscribe } from './backend.js';

const CLE = 'aide-build-poe2-claude:'; // nom d'origine, gardé : les liens déjà donnés sont rangés là
const lire = (k) => {
  try {
    return localStorage.getItem(CLE + k);
  } catch {
    return null;
  }
};
const ecrire = (k, v) => {
  try {
    if (v == null) localStorage.removeItem(CLE + k);
    else localStorage.setItem(CLE + k, v);
  } catch {}
};
function nouveauJeton() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Lien à ajouter dans son IA */
export const lienMcp = (jeton) => `${location.origin}/mcp/${jeton}`;

// compte : pseudo si le lien est celui d'un compte ; expire : il faut se reconnecter au compte
// statut : 'arrete' | 'connexion' | 'pret' | 'autrePage'
// remplace : ce navigateur avait donné un autre lien que celui du compte, il ne sert plus
let etat = { compte: null, expire: false, actif: false, statut: 'arrete', jeton: null, remplace: !!lire('remplace'), derniereAction: null };
const abonnes = new Set();
function maj(p) {
  etat = { ...etat, ...p };
  for (const fn of abonnes) fn(etat);
}
export function suivre(fn) {
  abonnes.add(fn);
  fn(etat);
  return () => abonnes.delete(fn);
}

/** IA dont la fenêtre montre les étapes : la dernière choisie ici */
export const iaChoisie = () => lire('ia');
export const choisirIA = (id) => ecrire('ia', id);

const visible = () => document.visibilityState === 'visible';
let ws = null;
let essais = 0;
let reprise = null;
let battement = null;
let demande = 0; // une demande de lien plus récente remplace les autres
let demandeLe = 0;
let vueLe = 0; // dernière fois que le visiteur a regardé cette page

function fermer() {
  const s = ws;
  ws = null;
  clearInterval(battement);
  clearTimeout(reprise);
  try {
    s?.close();
  } catch {}
}

function reessayer() {
  clearTimeout(reprise);
  maj({ statut: 'connexion' });
  reprise = setTimeout(relier, Math.min(30000, 1000 * 2 ** essais++));
}

/** Le lien qui vaut ici, celui du compte ou celui de ce navigateur. agir : lire, activer, desactiver, changer. */
async function demanderLien(agir) {
  const actif = lire('actif') === '1';
  let jeton = lire('jeton');
  if (etat.compte) {
    const ici = actif || agir === 'activer' ? jeton : null;
    const l = await request('POST', `${MON_COMPTE}/lien`, { agir, ...(ici ? { jeton: ici } : {}) });
    if (l && ici) {
      // repris par le compte, ou remplacé par le sien : ce navigateur n'a plus de lien à lui
      ecrire('jeton', null);
      ecrire('actif', null);
      if (l.jeton !== ici) signalerRemplace(true);
    }
    return l || { jeton: null, actif: false };
  }
  if (agir === 'changer' || (agir === 'activer' && !jeton)) ecrire('jeton', (jeton = nouveauJeton()));
  if (agir === 'activer') ecrire('actif', '1');
  if (agir === 'desactiver') ecrire('actif', null);
  return { jeton, actif: !!jeton && lire('actif') === '1' };
}

/** (Re)prend le lien et s'y relie. Lève une erreur si une action du visiteur n'a pas pu se faire. */
async function relier(agir = 'lire') {
  const n = ++demande;
  demandeLe = Date.now();
  let l;
  try {
    l = await demanderLien(agir);
  } catch (e) {
    // pas de réponse : on garde la connexion ouverte, s'il y en a une
    if (n === demande && !ws) reessayer();
    if (agir !== 'lire') throw e;
    return;
  }
  if (n !== demande) return;
  fermer();
  maj(l);
  if (l.actif) ouvrir();
  else maj({ statut: 'arrete' });
}

function ouvrir() {
  maj({ statut: 'connexion' });
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const s = new WebSocket(`${proto}://${location.host}/relais/${etat.jeton}`);
  ws = s;
  s.onopen = () => {
    essais = 0;
    maj({ statut: 'pret' });
    direVue();
    // garde la connexion ouverte (Cloudflare répond « pong » sans réveiller le relais)
    battement = setInterval(() => {
      try {
        s.send('ping');
      } catch {}
    }, 30000);
  };
  s.onmessage = async (e) => {
    if (e.data === 'pong') return;
    let m;
    try {
      m = JSON.parse(e.data);
    } catch {
      return;
    }
    if (typeof m?.active === 'boolean' && ws === s) return maj({ statut: m.active ? 'pret' : 'autrePage' });
    if (m?.id == null) return;
    let reponse = { id: m.id, ok: true };
    if (!m.sonde) {
      try {
        if (!String(m.url || '').startsWith('/api/') || String(m.url).startsWith(MON_COMPTE)) throw new Error('Demande refusée.');
        reponse.result = await request(m.method, m.url, m.body ?? undefined);
      } catch (err) {
        reponse = { id: m.id, ok: false, error: String(err?.message || err) };
      }
      maj({ derniereAction: Date.now() });
    }
    try {
      s.send(JSON.stringify(reponse));
    } catch {}
  };
  s.onclose = () => {
    if (ws !== s) return; // fermeture voulue (changement de lien, désactivation)
    ws = null;
    clearInterval(battement);
    // le lien a pu être changé ou coupé depuis un autre appareil : reessayer() le redemande
    reessayer();
  };
}

// ------------------------------------------------------------ la page que le visiteur regarde
function direVue() {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ vue: visible() ? 0 : Date.now() - vueLe }));
}
function regardee() {
  vueLe = Date.now();
  if (ws) return direVue();
  // coupée pendant la veille : tout de suite ; lien activé depuis sur un autre appareil : de temps en temps
  const attente = etat.statut === 'connexion' ? 1000 : etat.compte ? 20000 : Infinity;
  if (Date.now() - demandeLe > attente) relier();
}

/** Au chargement de la page : se relie si la connexion est active, dans le compte ou dans ce navigateur. */
let demarre = false;
export function demarrer() {
  if (demarre) return;
  demarre = true;
  let connu = false;
  const suivreCompte = (e) => {
    const compte = (e?.pseudo && !e.expire && e.pseudo) || null;
    const change = !connu || clePseudo(compte) !== clePseudo(etat.compte);
    connu = true;
    if (!change) {
      if (etat.expire !== !!e?.expire) maj({ expire: !!e?.expire });
      return;
    }
    fermer();
    essais = 0;
    maj({ compte, expire: !!e?.expire, jeton: null, actif: false, statut: 'arrete' });
    relier();
  };
  subscribe((m) => m.type === 'compte' && suivreCompte(m.etat)).catch(() => {});
  request('GET', MON_COMPTE).then(suivreCompte, () => {});

  vueLe = visible() ? Date.now() : 0;
  document.addEventListener('visibilitychange', () => {
    if (visible()) regardee();
    else vueLe = Date.now();
  });
  window.addEventListener('focus', regardee);
  // deux appareils allumés côte à côte : toucher celui-ci suffit
  for (const geste of ['pointerdown', 'keydown']) window.addEventListener(geste, () => etat.statut === 'autrePage' && regardee(), true);
  // lien de ce navigateur changé dans un autre onglet
  window.addEventListener('storage', (e) => {
    if (e.key === `${CLE}remplace`) maj({ remplace: !!e.newValue });
    else if (!etat.compte && (e.key === `${CLE}jeton` || e.key === `${CLE}actif`)) relier();
  });
}

export const activer = () => relier('activer');
export const desactiver = () => relier('desactiver');
/** Nouveau lien : l'ancien ne fonctionne plus (il faut le remplacer dans son IA) */
export const changerLien = () => relier('changer');

/** Le visiteur est prévenu que son ancien lien ne sert plus, jusqu'à ce qu'il dise l'avoir remplacé. */
export function signalerRemplace(oui) {
  ecrire('remplace', oui ? '1' : null);
  maj({ remplace: oui });
}
