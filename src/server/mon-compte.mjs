// Outil local : le même compte que sur le site en ligne, pour avoir les mêmes builds des deux côtés.
// Le navigateur du site garde sa connexion dans un témoin (« cookie ») ; ici, c'est builds/_connexion.json, jamais commité.
import { ErreurCompte, HORS_LIGNE, MonCompte } from '../core/mon-compte.mjs';

const SITE = process.env.POE2_SITE || 'https://aide-build-poe2.pages.dev';
const CONNEXION = '_connexion';

export function envoyerAuSite(disque, site = SITE) {
  return async (action, corps) => {
    const temoin = disque.read(CONNEXION)?.temoin;
    let r;
    try {
      r = await fetch(`${site}/comptes/${action}`, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', ...(temoin ? { Cookie: temoin } : {}) },
        body: JSON.stringify(corps),
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      throw new ErreurCompte(0, HORS_LIGNE);
    }
    const j = await r.json().catch(() => null); // une page au lieu d'une réponse : ce site n'a pas encore de comptes
    const pose = j && r.headers.getSetCookie().find((c) => c.startsWith('compte='));
    if (pose) {
      const valeur = pose.split(';')[0];
      if (valeur === 'compte=') disque.remove(CONNEXION);
      else disque.write(CONNEXION, { temoin: valeur });
    }
    if (!r.ok || !j) throw new ErreurCompte(j ? r.status : 0, j?.error || 'Les comptes ne répondent pas pour le moment. Réessayez dans quelques minutes.');
    return j;
  };
}

export const creerMonCompte = ({ store, envoyer, prevenir }) => new MonCompte({ store, prevenir, envoyer: envoyer || envoyerAuSite(store.disk) });
