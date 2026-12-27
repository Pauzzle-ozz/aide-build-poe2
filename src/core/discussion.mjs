// La discussion avec son IA (page Notes) : le joueur écrit son message, l'envoie à son IA, et la réponse revient ici par les outils MCP.
// Une discussion par build : ses annexes et son labo ont la même. Elle reste sur l'appareil, à côté des builds, sous « _discussion-<build principal> » :
//   { messages: [{ id, de: 'moi', texte, le, version: { id, nom } } | { id, de: 'ia', ia, texte, le, annexe? }] }
// Règle : l'IA ne change jamais le build principal. Ce qu'elle change va dans une annexe.
// Sans module Node : navigateur, serveur et outils MCP.
import { estEssai, idVrai } from './essai-id.mjs';
import { ANNEXES_MAX, cleFamille, estAnnexe, nomVersion, numeroLibre } from './versions.mjs';
import { formatEssai, formatSummary } from './textes-build.mjs';
import { newId } from './build-model.mjs';

export const MESSAGE_MAX = 4000;
export const REPONSE_MAX = 12000;
const GARDES = 60;
/** Longueur d'un message prêt à coller : assez pour le build, sans devenir une pièce jointe illisible. */
export const ENVOI_MAX = 20000;
/** Un lien « claude:// » plus long ne s'ouvre pas : Windows et les navigateurs s'arrêtent vers 2 000 caractères. */
export const LIEN_MAX = 1900;

export const fichierDiscussion = (cle) => `_discussion-${cle}`;
const cleDe = (store, id) => cleFamille(store.get(idVrai(id)));

export function lireDiscussion(store, id) {
  const cle = cleDe(store, id);
  let d = null;
  try {
    d = store.disk.read(fichierDiscussion(cle));
  } catch {}
  return { cle, messages: Array.isArray(d?.messages) ? d.messages : [] };
}

function garder(store, cle, messages, nouveau) {
  if (messages.length) store.disk.write(fichierDiscussion(cle), { messages: messages.slice(-GARDES) });
  else store.disk.remove(fichierDiscussion(cle));
  store.emit('discussion', { cle, build: cle, nouveau });
  return { cle, messages: messages.slice(-GARDES) };
}

/** « Principal », « Annexe ii », « Labo », « Labo de l'annexe ii » : d'où l'on écrit. */
function nomDici(store, id, bac) {
  if (id === bac) return 'Bac à sable';
  const vrai = store.get(idVrai(id));
  if (!estEssai(id)) return nomVersion(vrai);
  return estAnnexe(vrai) ? `Labo de l'${nomVersion(vrai).replace('Annexe', 'annexe')}` : 'Labo';
}

/** Ajoute un message. cle : le numéro d'une réponse déjà donnée, qui peut arriver deux fois (cloudflare/relais.mjs). */
export function ecrireMessage(store, id, { texte, de = 'moi', ia, annexe, numero, bac }) {
  const propre = String(texte || '').replace(/\r/g, '').trim();
  if (!propre) throw new Error('Le message est vide.');
  const max = de === 'ia' ? REPONSE_MAX : MESSAGE_MAX;
  if (propre.length > max) throw new Error(`Ce message est trop long : ${propre.length} caractères, ${max} au plus.`);
  const { cle, messages } = lireDiscussion(store, id);
  if (numero && messages.some((m) => m.id === numero)) return { cle, messages };
  const message = { id: numero || newId(), de, texte: propre, le: new Date().toISOString() };
  if (de === 'ia') {
    if (ia) message.ia = String(ia).slice(0, 40);
    const changee = annexe && store.resolveId(annexe);
    if (changee && cleDe(store, changee) === cle && !estEssai(changee)) message.annexe = changee;
  } else message.version = { id, nom: nomDici(store, id, bac) };
  return garder(store, cle, [...messages, message], message);
}

/** Retire un message et les réponses qu'il a reçues ; sans message : toute la discussion. */
export function retirerMessages(store, id, message) {
  const { cle, messages } = lireDiscussion(store, id);
  if (!message) return garder(store, cle, []);
  const i = messages.findIndex((m) => m.id === message);
  if (i < 0) return { cle, messages };
  let j = i + 1;
  while (j < messages.length && messages[j].de === 'ia') j++;
  return garder(store, cle, [...messages.slice(0, i), ...messages.slice(j)]);
}

/** Les messages par échange : { question, reponses }, le plus récent d'abord. Une réponse sans question ouvre un échange à elle. */
export function echanges(messages) {
  const out = [];
  for (const m of messages) {
    if (m.de === 'moi' || !out.length) out.push({ question: m.de === 'moi' ? m : null, reponses: m.de === 'moi' ? [] : [m] });
    else out.at(-1).reponses.push(m);
  }
  return out.reverse();
}

/** Ce que l'IA a le droit de changer, selon l'endroit d'où l'on écrit. */
export function consigne(store, id, bac) {
  if (id === bac) return 'Je suis dans le bac à sable, un personnage libre : tu peux y changer ce que tu veux.';
  const plein = !numeroLibre(store.versions(id));
  const versions = store.versions(id).filter(estAnnexe).map((v) => nomVersion(v));
  const complet = `Ne modifie rien pour l'instant : mon build a déjà ses ${ANNEXES_MAX} annexes (${versions.join(', ')}). Dis-moi laquelle je pourrais supprimer.`;
  if (estEssai(id)) {
    return plein ? complet : `Ne modifie ni mon build principal, ni mon labo. Si tu changes quelque chose, crée d'abord une annexe à partir du labo (creer_annexe, build : ${id}), travaille dedans, puis valide-la quand elle est finie.`;
  }
  const b = store.get(id);
  if (estAnnexe(b)) return `Si tu changes quelque chose, fais-le dans cette ${nomVersion(b).replace('Annexe', 'annexe')} (build : ${id}), sans valider : c'est moi qui validerai. Ne modifie ni mon build principal, ni mes autres annexes.`;
  return plein ? complet : `Ne modifie jamais mon build principal. Si tu changes quelque chose, crée d'abord une annexe (creer_annexe, build : ${id}), travaille dedans, puis valide-la quand elle est finie.`;
}

/**
 * Tout ce que l'IA doit savoir du build d'où l'on écrit : d'abord ce qui le sépare du build principal, ou de ses annexes (c'est la question),
 * puis ce qu'il contient.
 * resumer(id), comparer(id, avec) : les textes du build (build-routes.mjs).
 */
export async function contexte(store, id, { resumer, comparer, bac }) {
  const ecarts = [];
  if (id !== bac) {
    const vrai = idVrai(id);
    const principal = store.enFace(vrai);
    const paires = estEssai(id) ? [[id, vrai], ...(principal ? [[vrai, principal]] : [])] : principal ? [[id, principal]] : store.versions(id).filter((v) => v.id !== id && estAnnexe(v)).map((v) => [v.id, id]);
    for (const [a, avec] of paires) ecarts.push(formatEssai(await comparer(a, avec)));
  }
  return { id, nom: store.working(id).name, depuis: nomDici(store, id, bac), consigne: consigne(store, id, bac), copie: [...ecarts, formatSummary(await resumer(id))].join('\n\n') };
}

/** Le message complet, à coller dans son IA. lieu : l'adresse de l'outil ; c : le contexte ci-dessus. */
export function messageComplet({ texte, lieu, c }) {
  const tete = [
    `Voici un message à propos de mon build Path of Exile 2 « ${c.nom} », écrit dans la page Notes de l'outil Aide Build PoE2 (${lieu}).`,
    `MON MESSAGE\n${texte.trim()}`,
    [
      'CE QUE J\'ATTENDS DE TOI',
      `1. Avec tes outils Aide Build PoE2 (${lieu}), lis d'abord la discussion : lire_discussion, build : ${c.id}. Tu y trouves ce message, mon build tel qu'il est maintenant et ce qui sépare mes versions.`,
      `2. ${c.consigne}`,
      `3. Termine par repondre_discussion (build : ${c.id}) : ta réponse s'affichera dans ma page Notes.`,
      "Si tes outils ne trouvent pas mon site ouvert, sers-toi de la copie ci-dessous, réponds quand même avec repondre_discussion (je lirai ta réponse en revenant sur le site), et dis-moi de rouvrir le site avant de changer quelque chose.",
    ].join('\n'),
    'COPIE DE MON BUILD\n',
  ].join('\n\n');
  const place = Math.max(0, ENVOI_MAX - tete.length);
  return tete + (c.copie.length > place ? `${c.copie.slice(0, place).replace(/\n[^\n]*$/, '')}\n(copie raccourcie : la suite est dans lire_discussion)` : c.copie);
}

/** Le même en court, pour un lien : l'IA lit le reste avec ses outils. */
export function messageCourt({ texte, lieu, c }) {
  const faire = (t) =>
    `Avec tes outils Aide Build PoE2 (${lieu}) : lis mon message et mon build avec lire_discussion (build : ${c.id}), puis réponds avec repondre_discussion.\n\nMon message : ${t}`;
  const tient = (t) => encodeURIComponent(faire(t)).length <= LIEN_MAX;
  const entier = texte.trim();
  if (tient(entier)) return faire(entier);
  let mots = entier.split(/\s+/);
  while (mots.length && !tient(`${mots.join(' ')}… (la suite est dans la discussion)`)) mots = mots.slice(0, Math.max(0, mots.length - 5));
  return faire(`${mots.join(' ')}… (la suite est dans la discussion)`);
}

const quand = (iso) => iso.slice(0, 16).replace('T', ' ');
/** Pour l'IA : les derniers messages, ce qu'elle doit faire, et le build. */
export function formatDiscussion({ messages, c }) {
  const L = [`# Discussion à propos du build « ${c.nom} »`];
  if (!messages.length) L.push("(Aucun message : l'utilisateur n'a encore rien écrit dans la page Notes, « Écrire à l'IA ».)");
  for (const m of messages.slice(-10)) {
    L.push(`\n[${m.de === 'moi' ? `L'utilisateur, depuis : ${m.version?.nom || 'le build'}` : m.ia || 'IA'}, ${quand(m.le)}]\n${m.texte}`);
  }
  L.push(
    "\n## À faire",
    "- Réponds au dernier message de l'utilisateur, à partir de son build réel (ci-dessous) : compare ce qu'il a changé, ou ce qu'il propose, avec son build principal. Applique la méthode de guide_expert.",
    `- Sa consigne : « ${c.consigne} »`,
    `- Termine par repondre_discussion (build : ${c.id}), avec « annexe » si tu en as créé ou changé une.`,
    `\n## Son build, d'où il écrit (${c.depuis})\n`,
    c.copie,
  );
  return L.join('\n');
}

/** Routes, partagées par le serveur local et la version en ligne. */
export function discussionRoutes({ store, resumer, comparer, bac }) {
  const id = (req) => store.resolveId(req.params.id === 'active' ? null : req.params.id);
  const outils = { resumer, comparer, bac };
  return [
    ['get', '/api/builds/:id/discussion', (req) => lireDiscussion(store, id(req))],
    ['post', '/api/builds/:id/discussion', (req) => {
      const { texte, de, ia, annexe, numero } = req.body || {};
      return ecrireMessage(store, id(req), { texte, de: de === 'ia' ? 'ia' : 'moi', ia, annexe, numero, bac });
    }],
    ['delete', '/api/builds/:id/discussion', (req) => retirerMessages(store, id(req), req.query?.message)],
    // le build raconté à l'IA ; derniere=1 : celui d'où vient le dernier message, s'il existe encore
    ['get', '/api/builds/:id/discussion/contexte', async (req) => {
      let ici = id(req);
      const { messages } = lireDiscussion(store, ici);
      if (req.query?.derniere) {
        const de = messages.findLast((m) => m.de === 'moi')?.version?.id;
        if (de && store.exists(de)) ici = de;
      }
      return { ...(await contexte(store, ici, outils)), messages };
    }],
  ];
}
