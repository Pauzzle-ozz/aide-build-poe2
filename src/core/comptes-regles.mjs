// Compte du site (pseudo + mot de passe) : règles communes à l'interface, à l'outil local et au Worker (cloudflare/comptes.mjs).
//
// Le mot de passe ne quitte jamais l'appareil. On en tire une clé par un calcul volontairement long (PBKDF2, 600 000 tours,
// comme le conseille l'OWASP), différente pour chaque pseudo ; c'est elle qui est envoyée, et le serveur n'en garde qu'une
// empreinte salée. Le calcul long se fait ici et non sur le serveur : la formule gratuite de Cloudflare compte le temps de calcul.

export const PSEUDO_MIN = 3;
export const PSEUDO_MAX = 20;
export const MDP_MIN = 8;
export const MDP_MAX = 200;
const TOURS = 600_000;

/** Limites d'un compte : un build pèse ≈ 20 Ko, un build évolutif bien rempli ≈ 200 Ko (chaque étape a son arbre et son équipement). */
export const LIMITES = { builds: 200, octetsParBuild: 900_000, octets: 12_000_000 };
/** Taille des builds envoyés en une fois. */
export const OCTETS_PAR_ENVOI = 1_500_000;

/** Un même pseudo s'écrit de plusieurs façons (« Kami », « kami ») : une seule compte. */
export const clePseudo = (pseudo) => String(pseudo ?? '').normalize('NFKC').trim().toLowerCase();

/** Ce qui ne va pas dans ce pseudo, ou null. */
export function defautPseudo(pseudo) {
  const p = String(pseudo ?? '').normalize('NFKC').trim();
  const n = [...p].length;
  if (!n) return 'Choisissez un pseudo.';
  if (n < PSEUDO_MIN) return `Le pseudo est trop court : ${PSEUDO_MIN} caractères au moins.`;
  if (n > PSEUDO_MAX) return `Le pseudo est trop long : ${PSEUDO_MAX} caractères au plus.`;
  if (!/^[\p{L}\p{N}_-]+$/u.test(p)) return 'Le pseudo ne prend que des lettres, des chiffres, « - » et « _ ».';
  return null;
}

/** Ce qui ne va pas dans ce mot de passe, ou null. */
export function defautMotDePasse(mdp, pseudo) {
  const n = [...String(mdp ?? '')].length;
  if (!n) return 'Choisissez un mot de passe.';
  if (n < MDP_MIN) return `Le mot de passe est trop court : ${MDP_MIN} caractères au moins.`;
  if (n > MDP_MAX) return `Le mot de passe est trop long : ${MDP_MAX} caractères au plus.`;
  if (clePseudo(mdp) === clePseudo(pseudo)) return 'Le mot de passe ne peut pas être votre pseudo.';
  return null;
}

export const hexa = (octets) => [...new Uint8Array(octets)].map((x) => x.toString(16).padStart(2, '0')).join('');
const texte = (s) => new TextEncoder().encode(s);

/** La clé envoyée au serveur à la place du mot de passe (64 caractères). */
export async function cleDuMotDePasse(pseudo, mdp) {
  const base = await crypto.subtle.importKey('raw', texte(String(mdp).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hexa(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: texte(`aide-build-poe2:${clePseudo(pseudo)}`), iterations: TOURS }, base, 256));
}

export const empreinte = async (s) => hexa(await crypto.subtle.digest('SHA-256', texte(s)));
