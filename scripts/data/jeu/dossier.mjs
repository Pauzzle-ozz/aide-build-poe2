// Dossier du jeu installé (Steam) et version : buildid Steam + libellé du client (« 1.0.0c »).
// Voir docs/plan-1.0/recherche/01-fichiers-du-jeu.md § Procédure.
import fs from 'node:fs';
import path from 'node:path';

export const STEAM_APPID = 2694490;
const STEAM_DEFAUT = 'C:/Program Files (x86)/Steam';
const NOM_DOSSIER = 'Path of Exile 2';

/** Champs utiles d'un appmanifest Steam (format VDF texte). */
export function lireManifeste(texte) {
  const champ = (nom) => texte.match(new RegExp(`"${nom}"\\s+"([^"]*)"`, 'i'))?.[1] ?? null;
  const nombre = (nom) => (champ(nom) == null ? null : Number(champ(nom)));
  return {
    buildid: champ('buildid'),
    buildCible: champ('TargetBuildID'),
    misAJourLe: nombre('LastUpdated'), // secondes depuis 1970
    dossier: champ('installdir'),
  };
}

/** Dernière ligne « User agent: … poe2_production/tags/1.0.0c » du journal du client, avec sa date. */
export function lireLibelleClient(texte) {
  let trouve = null;
  for (const m of texte.matchAll(/^(\d{4})\/(\d\d)\/(\d\d) (\d\d):(\d\d):(\d\d)[^\n]*User agent:[^\n]*?\/tags\/([\w.\-]+)/gm)) {
    const [, a, mo, j, h, mi, s, libelle] = m;
    trouve = { libelle, date: new Date(+a, +mo - 1, +j, +h, +mi, +s) }; // heure locale de la machine
  }
  return trouve;
}

/** Dossiers des bibliothèques Steam (libraryfolders.vdf). */
export function lireBibliotheques(texte) {
  return [...texte.matchAll(/"path"\s+"([^"]+)"/g)].map((m) => m[1].replace(/\\\\/g, '/'));
}

const estJeuSteam = (d) => fs.existsSync(path.join(d, 'Bundles2', '_.index.bin'));

/**
 * Trouve le jeu : variable POE2_DIR, sinon l'installation Steam (bibliothèque par défaut puis les autres).
 * @returns { dossier, steamapps (dossier contenant l'appmanifest, ou null), source }
 */
export function trouverJeu() {
  const env = process.env.POE2_DIR;
  if (env) {
    if (!estJeuSteam(env)) {
      throw new Error(
        `POE2_DIR = « ${env} » : Bundles2/_.index.bin introuvable. Seule l'installation Steam est prise en charge ` +
          '(le client autonome, avec Content.ggpk, ne l\'est pas).',
      );
    }
    const steamapps = path.resolve(env, '..', '..');
    const aManifeste = fs.existsSync(path.join(steamapps, `appmanifest_${STEAM_APPID}.acf`));
    return { dossier: env, steamapps: aManifeste ? steamapps : null, source: 'POE2_DIR' };
  }
  const steam = process.env.STEAM_DIR || STEAM_DEFAUT;
  const bibliotheques = [steam];
  try {
    bibliotheques.push(...lireBibliotheques(fs.readFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8')));
  } catch { /* pas de libraryfolders.vdf : seulement le dossier par défaut */ }
  for (const b of bibliotheques) {
    const steamapps = path.join(b, 'steamapps');
    const dossier = path.join(steamapps, 'common', NOM_DOSSIER);
    if (estJeuSteam(dossier)) return { dossier, steamapps, source: 'steam' };
  }
  throw new Error(
    'Path of Exile 2 (Steam) introuvable. Indiquez son dossier avec la variable POE2_DIR, par exemple :\n' +
      '  $env:POE2_DIR = "D:\\SteamLibrary\\steamapps\\common\\Path of Exile 2"; npm run jeu',
  );
}

/**
 * Version du jeu installé.
 * @param jeu résultat de trouverJeu()
 * @param precedente meta.json de l'export précédent (pour reprendre son libellé si le build n'a pas changé)
 * @returns { version (nom du dossier d'export), libelle, buildid, buildCible, majEnAttente, sourceLibelle }
 */
export function versionJeu(jeu, precedente = null) {
  let manifeste = null;
  if (jeu.steamapps) {
    try {
      manifeste = lireManifeste(fs.readFileSync(path.join(jeu.steamapps, `appmanifest_${STEAM_APPID}.acf`), 'utf8'));
    } catch { /* manifeste illisible */ }
  }
  let client = null;
  try {
    const journal = path.join(jeu.dossier, 'logs', 'LatestClient.txt');
    const taille = fs.statSync(journal).size;
    const fd = fs.openSync(journal, 'r');
    const n = Math.min(taille, 8 * 1024 * 1024); // la fin suffit : le journal peut grossir
    const tampon = Buffer.alloc(n);
    fs.readSync(fd, tampon, 0, n, taille - n);
    fs.closeSync(fd);
    client = lireLibelleClient(tampon.toString('utf8'));
  } catch { /* jeu jamais lancé : pas de journal */ }

  const buildid = manifeste?.buildid ?? null;
  let libelle = null;
  let sourceLibelle = null;
  // le libellé du journal ne vaut que si le jeu a été lancé depuis la dernière mise à jour Steam
  if (client && (!manifeste?.misAJourLe || client.date.getTime() >= manifeste.misAJourLe * 1000)) {
    libelle = client.libelle;
    sourceLibelle = 'journal du client';
  } else if (precedente?.libelle && buildid && precedente.buildid === buildid) {
    libelle = precedente.libelle;
    sourceLibelle = 'export précédent (même build)';
  }
  const version = libelle || (buildid ? `build${buildid}` : null);
  if (!version) throw new Error('Version du jeu inconnue : ni appmanifest Steam ni journal du client (lancez le jeu une fois).');
  return {
    version,
    libelle,
    buildid,
    buildCible: manifeste?.buildCible ?? null,
    majEnAttente: !!(manifeste?.buildCible && buildid && manifeste.buildCible !== buildid),
    sourceLibelle,
  };
}
