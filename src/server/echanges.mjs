// Outil local : lien direct avec Path of Building PoE2 et avec le Planificateur de Build du jeu.
//  - trouver Path of Building sur l'ordinateur, l'ouvrir, lire les personnages qu'il enregistre ;
//  - déposer un build dans le dossier que le jeu lit (Documents/My Games/Path of Exile 2/BuildPlanner).
// Le format des fichiers est dans src/core/echanges.mjs. Rien d'autre que ces deux dossiers n'est lu ni écrit, et
// aucun fichier du jeu lui-même n'est touché.
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { AUTEUR_JEU, nomDeFichier, planJeu, resumePob } from '../core/echanges.mjs';
import { personnageDe, resumePersonnage } from '../core/personnage-poe.mjs';

const executer = promisify(execFile);

export const TAILLE_MAX = 4 * 1024 * 1024; // un build de PoB pèse quelques centaines de Ko au plus
const NB_MAX = 400;
/** Empreinte du nom d'un personnage, la même que celle de Path of Building (lastCharacterHash). */
export const empreinteNom = (nom) => crypto.createHash('sha1').update(String(nom)).digest('hex');
/** Dernière réponse de Path of Exile, gardée telle quelle par PoB à côté de son programme (Classes/PoEAPI.lua). */
const REPONSE_POB = 'poe_api_response.json';
const EXE = /^path(\{space\}| )of(\{space\}| )building.*poe2.*\.exe$/i;

// ------------------------------------------------------------ Windows : où est Documents, où est Path of Building
// Guillemets simples seulement (le script passe en argument). La réponse est en base64 : la console n'est pas en UTF-8.
const CHERCHER = `
$ErrorActionPreference = 'SilentlyContinue'
$pistes = @()
foreach ($r in 'HKCU:', 'HKLM:') {
  $pistes += (Get-ItemProperty ($r + '\\Software\\Classes\\pob2\\shell\\open\\command')).'(default)'
  foreach ($d in '\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*', '\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*') {
    Get-ItemProperty ($r + $d) | Where-Object { $_.DisplayName -like 'Path of Building*PoE2*' } | ForEach-Object { $pistes += $_.DisplayIcon; $pistes += $_.InstallLocation }
  }
}
$sh = New-Object -ComObject WScript.Shell
$menus = @([Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('CommonPrograms'), [Environment]::GetFolderPath('Desktop'))
Get-ChildItem $menus -Recurse -Depth 2 -Filter 'Path of Building*.lnk' | ForEach-Object { $pistes += $sh.CreateShortcut($_.FullName).TargetPath }
$pistes += (Join-Path $env:APPDATA 'Path of Building Community (PoE2)')
$r = @{ documents = [Environment]::GetFolderPath('MyDocuments'); pistes = @($pistes | Where-Object { $_ } | ForEach-Object { [string]$_ }) }
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json $r -Compress)))
`;
const ACTIVER = `
$p = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $env:AIDE_POB_EXE -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if ($p) { [void](New-Object -ComObject WScript.Shell).AppActivate($p.Id); 'oui' } else { 'non' }
`;

async function powershell(script, env = {}) {
  const { stdout } = await executer('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, ...env }, windowsHide: true, timeout: 20000 });
  return stdout.trim();
}

/** Programme désigné par une piste (commande du registre, dossier d'installation, raccourci), ou null. */
export function exeDePiste(piste) {
  const s = String(piste || '').trim();
  const cite = /^"([^"]+)"/.exec(s)?.[1] || /^(.*?\.exe)/i.exec(s)?.[1] || s;
  try {
    if (/\.exe$/i.test(cite)) return EXE.test(path.basename(cite)) && fs.existsSync(cite) ? cite : null;
    const nom = fs.readdirSync(cite).find((f) => EXE.test(f));
    return nom ? path.join(cite, nom) : null;
  } catch {
    return null;
  }
}

async function chercherWindows() {
  const r = JSON.parse(Buffer.from(await powershell(CHERCHER), 'base64').toString('utf8'));
  return { documents: r.documents || null, exe: (r.pistes || []).map(exeDePiste).find(Boolean) || null };
}

async function lancerWindows(exe) {
  if ((await powershell(ACTIVER, { AIDE_POB_EXE: exe }).catch(() => 'non')) === 'oui') return { dejaOuvert: true };
  await new Promise((ok, non) => {
    const p = spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore' });
    p.once('error', non);
    p.once('spawn', ok);
    p.unref();
  });
  return { dejaOuvert: false };
}

// ------------------------------------------------------------ dossiers
const existe = (p) => {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
};
const xml = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Dossier où PoB enregistre les builds : « Builds » dans son dossier, ou celui choisi dans ses options (Settings.xml). */
export function dossierDesBuilds({ documents, exe }) {
  const maisons = [documents && path.join(documents, 'Path of Building (PoE2)'), exe && path.dirname(exe)].filter(Boolean);
  for (const maison of maisons) {
    try {
      const reglages = fs.readFileSync(path.join(maison, 'Settings.xml'), 'utf8');
      const choisi = /<Misc\b[^>]*?\sbuildPath="([^"]+)"/.exec(reglages)?.[1];
      if (choisi && existe(xml(choisi))) return path.normalize(xml(choisi));
    } catch {}
    if (existe(path.join(maison, 'Builds'))) return path.join(maison, 'Builds');
  }
  return null;
}

function* fichiersXml(dossier, sous = '', profondeur = 0) {
  let entrees = [];
  try {
    entrees = fs.readdirSync(path.join(dossier, sous), { withFileTypes: true });
  } catch {}
  for (const e of entrees) {
    const rel = sous ? `${sous}/${e.name}` : e.name;
    if (e.isDirectory() && profondeur < 4) yield* fichiersXml(dossier, rel, profondeur + 1);
    else if (e.isFile() && /\.xml$/i.test(e.name) && e.name !== 'Settings.xml') yield rel;
  }
}

/**
 * @param graph     arbre (pour nommer les classes)
 * @param chercher  () => { documents, exe } — remplacé dans les tests
 * @param lancer    (exe) => { dejaOuvert }
 */
export function creerEchanges({ graph, chercher, lancer } = {}) {
  const windows = process.platform === 'win32';
  chercher ??= windows ? chercherWindows : async () => ({ documents: path.join(os.homedir(), 'Documents'), exe: null });
  lancer ??= windows ? lancerWindows : async () => ({ dejaOuvert: false });
  let connu = null;
  let enCours = null;
  /** Dossier Documents et programme. Path of Building peut être installé pendant qu'on attend : on recherche tant qu'il manque. */
  async function lieux({ encore = false } = {}) {
    if (connu && (!encore || (connu.exe && existe(connu.exe)))) return connu;
    enCours ??= chercher()
      .catch(() => ({ documents: path.join(os.homedir(), 'Documents'), exe: null }))
      .then((r) => (connu = r))
      .finally(() => (enCours = null));
    return enCours;
  }

  const resumes = new Map(); // chemin → { cle, resume } : un fichier n'est relu que s'il a changé
  function lister(base) {
    const out = [];
    for (const fichier of fichiersXml(base)) {
      if (out.length >= NB_MAX) break;
      const chemin = path.join(base, fichier);
      try {
        const st = fs.statSync(chemin);
        if (st.size > TAILLE_MAX) continue;
        const cle = `${st.mtimeMs}:${st.size}`;
        let r = resumes.get(chemin);
        if (r?.cle !== cle) resumes.set(chemin, (r = { cle, resume: resumePob(fs.readFileSync(chemin, 'utf8'), graph) }));
        if (r.resume) out.push({ fichier, nom: nomDeFichier(fichier) || fichier.replace(/\.xml$/i, ''), modifieLe: new Date(st.mtimeMs).toISOString(), taille: st.size, ...r.resume });
      } catch {}
    }
    return out.sort((a, b) => b.modifieLe.localeCompare(a.modifieLe));
  }

  // Personnage que PoB vient de recevoir : pas besoin de l'y enregistrer. PoB y écrit aussi ses autres réponses (liste
  // des personnages…) : seul un personnage compte.
  let recu = { cle: null, valeur: null };
  function personnageRecu(exe) {
    if (!exe) return null;
    try {
      const chemin = path.join(path.dirname(exe), REPONSE_POB);
      const st = fs.statSync(chemin);
      const cle = `${chemin}:${st.mtimeMs}:${st.size}`;
      if (recu.cle !== cle) {
        const texte = st.size <= TAILLE_MAX ? fs.readFileSync(chemin, 'utf8') : '';
        const c = personnageDe(texte);
        const complet = c && (c.passives || c.equipment);
        recu = { cle, valeur: complet ? { resume: { ...resumePersonnage(c, graph), personnage: empreinteNom(c.name), modifieLe: new Date(st.mtimeMs).toISOString(), taille: st.size, contenu: empreinteNom(texte), complet: true }, personnage: c } : null };
      }
      return recu.valeur;
    } catch {
      return null;
    }
  }

  const jeuDe = (documents) => (documents ? path.join(documents, 'My Games', 'Path of Exile 2') : null);

  return {
    /** Où en est-on : Path of Building trouvé ? jeu trouvé ? personnages enregistrés, du plus récent au plus ancien. */
    async etat({ encore = false } = {}) {
      const l = await lieux({ encore });
      const base = dossierDesBuilds(l);
      const direct = personnageRecu(l.exe);
      return { installe: !!l.exe, dossier: base, builds: base ? lister(base) : [], jeu: existe(jeuDe(l.documents) || ''), ...(direct ? { recu: direct.resume } : {}) };
    },

    async ouvrir() {
      const l = await lieux({ encore: true });
      if (!l.exe) return { installe: false };
      return { installe: true, ...(await lancer(l.exe)) };
    },

    /** Contenu d'un build de PoB. Seuls les fichiers de la liste se lisent : aucun autre chemin n'est accepté. */
    async lire(fichier) {
      const base = dossierDesBuilds(await lieux());
      const f = base && lister(base).find((x) => x.fichier === fichier);
      if (!f) throw new Error(`Path of Building n'a pas (ou plus) de build « ${nomDeFichier(fichier) || 'sans nom'} ».`);
      return { ...f, xml: fs.readFileSync(path.join(base, f.fichier), 'utf8') };
    },

    /** Le personnage que PoB vient de recevoir de Path of Exile. */
    async personnage() {
      const r = personnageRecu((await lieux()).exe);
      if (!r) throw new Error("Path of Building n'a pas (ou plus) de personnage reçu de Path of Exile.");
      return { personnage: r.personnage, empreinte: r.resume.personnage, modifieLe: r.resume.modifieLe };
    },

    /** Dépose le build dans le dossier du Planificateur du jeu ; un fichier qui n'est pas à nous n'est jamais remplacé. */
    async envoyerAuJeu(build, data, { etape = null } = {}) {
      const { documents } = await lieux();
      const jeu = jeuDe(documents);
      if (!existe(jeu || '')) throw new Error("Le dossier de Path of Exile 2 n'a pas été trouvé sur cet ordinateur. Lancez le jeu une première fois, ou téléchargez le fichier du build.");
      const dossier = path.join(jeu, 'BuildPlanner');
      fs.mkdirSync(dossier, { recursive: true });
      const { fichier, contenu, avertissements } = planJeu(build, data, { etape });
      const aNous = (f) => {
        try {
          return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')).author === AUTEUR_JEU;
        } catch {
          return false;
        }
      };
      let nom = fichier;
      for (let i = 2; existe(path.join(dossier, nom)) && !aNous(path.join(dossier, nom)); i++) nom = fichier.replace(/\.build$/, ` (${i}).build`);
      const cible = path.join(dossier, nom);
      const remplace = existe(cible);
      // écrit à côté puis renommé : le jeu, qui surveille ce dossier, ne lit jamais un fichier à moitié écrit
      const brouillon = path.join(dossier, `.${process.pid}-${Date.now()}.tmp`);
      try {
        fs.writeFileSync(brouillon, contenu, 'utf8');
        fs.renameSync(brouillon, cible);
      } finally {
        fs.rmSync(brouillon, { force: true });
      }
      return { fichier: nom, remplace, avertissements };
    },
  };
}

/**
 * Ces routes ouvrent un programme et écrivent sur l'ordinateur : un site visité dans le même navigateur ne doit pas
 * pouvoir les appeler. On n'accepte que l'interface de l'outil lui-même (adresse et origine locales).
 */
export function localSeulement(req, res, next) {
  const local = (h) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(h);
  const origine = req.headers.origin;
  let ok = local(req.headers.host || '') && !/^(cross-site|same-site)$/.test(req.headers['sec-fetch-site'] || '');
  if (ok && origine) {
    try {
      ok = local(new URL(origine).host);
    } catch {
      ok = false;
    }
  }
  if (ok) return next();
  res.status(403).json({ error: "Cette action n'est possible que depuis l'outil lui-même." });
}

/** Routes de l'outil local ; `wrap` renvoie la réponse en JSON et les erreurs en 400 (src/server/app.mjs). */
export function routesEchanges(app, { echanges, store, data, wrap }) {
  app.get('/api/pob/etat', localSeulement, wrap((req) => echanges.etat({ encore: req.query.encore === '1' })));
  app.get('/api/pob/fichier', localSeulement, wrap((req) => echanges.lire(String(req.query.f || ''))));
  app.get('/api/pob/personnage', localSeulement, wrap(() => echanges.personnage()));
  app.post('/api/pob/ouvrir', localSeulement, wrap(() => echanges.ouvrir()));
  app.post('/api/builds/:id/jeu', localSeulement, wrap((req) => echanges.envoyerAuJeu(store.resolve(req.params.id === 'active' ? null : req.params.id), data, { etape: req.query.etape || null })));
}
