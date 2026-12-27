// Version en ligne : bouton « Votre IA » du menu et fenêtre pour brancher Claude, ChatGPT ou Gemini sur ses builds.
// Le lien personnel est le même pour toutes, et pour tous les appareils connectés au même compte ; seuls changent l'endroit où le coller et
// celui où ranger le skill. Voir web/src/web/ia.js.
import { useEffect, useState } from 'react';
import { Modal } from './Window.jsx';
import { useDialog } from './Dialog.jsx';

let moduleIA = null;
// uniquement dans la version en ligne (rien de tout cela dans l'interface du serveur local)
const chargerIA = () => (moduleIA ??= import.meta.env.MODE === 'web' ? import('../web/ia.js') : new Promise(() => {}));

/** À l'ouverture du site : l'IA peut s'en servir sans que cette fenêtre ait été ouverte. */
export const demarrerIA = () => chargerIA().then((m) => m.demarrer());

export function useIA() {
  const [st, setSt] = useState(null);
  const [mod, setMod] = useState(null);
  useEffect(() => {
    let off = null;
    let fini = false;
    chargerIA().then((m) => {
      if (fini) return;
      setMod(m);
      off = m.suivre(setSt);
    });
    return () => {
      fini = true;
      off?.();
    };
  }, []);
  return [st, mod];
}

const STATUT = {
  arrete: { texte: 'Aucune IA connectée', point: '' },
  connexion: { texte: 'Connexion en cours…', point: 'wait' },
  pret: { texte: 'Prêt : votre IA peut accéder à vos builds', point: 'on' },
  autrePage: { texte: 'Votre IA travaille sur une autre page ouverte du site', point: 'on' },
  remplace: { texte: 'Votre lien a changé : remplacez-le dans votre IA', point: 'wait' },
};

const NOM = 'aide-build-poe2';
const SKILL = '/expert-build-poe2.zip';
const Lien = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;

export default function BoutonIA({ showToast, aller }) {
  const [st, mod] = useIA();
  const [open, setOpen] = useState(false);
  const statut = !st?.actif ? 'arrete' : st.remplace ? 'remplace' : st.statut;
  return (
    <>
      <button
        className="btn small ia-btn"
        onClick={() => setOpen(true)}
        title={`${STATUT[statut].texte}. Cliquez pour connecter Claude, ChatGPT ou Gemini à vos builds.`}
        aria-label={`Votre IA : ${STATUT[statut].texte}`}
      >
        <span className={`status-dot ${STATUT[statut].point}`} aria-hidden="true" /> ✦<span className="tb-label"> Votre IA</span>
      </button>
      {open && <FenetreIA st={st} mod={mod} statut={statut} onClose={() => setOpen(false)} showToast={showToast} aller={aller} />}
    </>
  );
}

/** Là où l'on se sert de son IA : dit qu'elle n'est pas branchée, et ouvre la fenêtre qui la branche. Rien si tout va bien. */
export function AvisIA({ showToast, aller }) {
  const [st, mod] = useIA();
  const [open, setOpen] = useState(false);
  if (!st || (!open && st.actif && !st.remplace)) return null;
  const statut = !st.actif ? 'arrete' : st.remplace ? 'remplace' : st.statut;
  return (
    <>
      {!(st.actif && !st.remplace) && (
        <div className="avis-ia">
          <span className={`status-dot ${STATUT[statut].point}`} aria-hidden="true" />
          <p>{st.actif ? 'Votre lien a changé : remplacez-le dans votre IA, sinon elle ne pourra ni lire votre build, ni vous répondre ici.' : "Votre IA n'est pas encore branchée à vos builds : sans cela, elle ne peut ni les lire, ni vous répondre ici."}</p>
          <button className="btn principal" onClick={() => setOpen(true)}>Brancher votre IA</button>
        </div>
      )}
      {open && <FenetreIA st={st} mod={mod} statut={statut} onClose={() => setOpen(false)} showToast={showToast} aller={aller} />}
    </>
  );
}

function FenetreIA({ st, mod, statut, onClose, showToast, aller }) {
  const [ia, setIa] = useState(() => mod?.iaChoisie() || 'claude');
  const [occupe, setOccupe] = useState(false);
  const { compte, expire } = st || {};
  const lien = st?.jeton && mod ? mod.lienMcp(st.jeton) : '';
  const copier = (texte, quoi) =>
    navigator.clipboard.writeText(texte).then(
      () => showToast(`${quoi} !`),
      () => showToast('Copie impossible : sélectionnez le texte et copiez-le à la main.', 'error'),
    );
  const aCopier = (texte, nom, quoi) => (
    <div className="row" style={{ gap: 6 }}>
      <input className={`input grow ${quoi === 'Commande copiée' ? 'code' : ''}`} aria-label={nom} readOnly value={texte} onFocus={(e) => e.target.select()} />
      <button className="btn small" onClick={() => copier(texte, quoi)}>Copier</button>
    </div>
  );
  const commande = (texte) => aCopier(texte, 'Commande à copier', 'Commande copiée');
  /** Avec un compte, ces actions passent par le site : elles prennent un instant et peuvent échouer. */
  const agir = async (action, dit) => {
    setOccupe(true);
    try {
      await action();
      if (dit) showToast(dit);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setOccupe(false);
    }
  };
  const versCompte = () => {
    onClose();
    aller('compte');
  };
  const dialog = useDialog();
  const changerLien = async () => {
    const ok = await dialog.confirm("Créer un nouveau lien ? L'ancien ne fonctionnera plus : il faudra le remplacer dans votre IA.", {
      title: 'Nouveau lien',
      okLabel: 'Créer un nouveau lien',
      danger: true,
    });
    if (ok) agir(mod.changerLien, 'Nouveau lien créé : remplacez-le dans votre IA.');
  };
  const { Brancher, Skill } = GUIDES[ia];
  return (
    <Modal title="Connecter votre IA" onClose={onClose}>
      <div className="ia-connect">
        <p>
          Claude, ChatGPT ou Gemini peut <b>créer et modifier vos builds avec vous</b> : votre IA cherche les passifs, les gemmes et l'équipement, écrit les
          notes, et vous voyez tout changer en direct sur cette page.
        </p>
        {compte ? (
          <p>
            Votre lien est celui de votre compte <b>{compte}</b> : <b>un seul pour tous vos appareils</b>, où que vous soyez connecté.
          </p>
        ) : expire ? (
          <p>
            Vous n'êtes plus connecté à votre compte : votre IA ne peut plus rien faire sur cet appareil.{' '}
            <button className="btn small" onClick={versCompte}>Se reconnecter</button>
          </p>
        ) : (
          <p>
            Sans compte, ce lien ne vaut que pour ce navigateur. Avec un compte, un seul lien sert sur tous vos appareils.{' '}
            <button className="btn small" onClick={versCompte}>Se connecter ou créer un compte</button>
          </p>
        )}

        {expire ? null : !st?.actif ? (
          <div className="row" style={{ justifyContent: 'center', margin: '14px 0' }}>
            <button className="btn validate" disabled={!mod || occupe} onClick={() => agir(mod.activer)}>
              {occupe ? 'Un instant…' : 'Activer la connexion'}
            </button>
          </div>
        ) : (
          <>
            <div className="row" style={{ gap: 8, margin: '8px 0 12px' }}>
              <span className={`status-dot ${STATUT[statut].point}`} />
              <span role="status">{STATUT[statut].texte}.</span>
            </div>
            {st.remplace && (
              <p className="compte-note">
                Vous aviez donné à votre IA le lien de ce navigateur. Votre compte a déjà le sien : l'ancien ne sert plus, <b>remplacez-le par celui-ci</b> dans votre IA.{' '}
                <button className="btn small" onClick={() => mod.signalerRemplace(false)}>C'est fait</button>
              </p>
            )}

            <div className="section-title">1. Copiez votre lien personnel</div>
            {aCopier(lien, 'Votre lien personnel', 'Lien copié')}
            <p className="small muted">
              Le même pour toutes les IA. Gardez-le pour vous : tant que le site est ouvert, il permet de lire et modifier vos builds.
            </p>

            <div className="section-title">2. Ajoutez-le dans votre IA</div>
            <div className="segments" role="radiogroup" aria-label="Votre IA">
              {Object.entries(GUIDES).map(([id, g]) => (
                <button key={id} role="radio" aria-checked={ia === id} onClick={() => { setIa(id); mod.choisirIA(id); }}>{g.nom}</button>
              ))}
            </div>
            <Brancher lien={lien} commande={commande} />

            <div className="section-title">3. Parlez-lui</div>
            <p>
              Par exemple : « Crée-moi un build de Moine pour débuter, du niveau 1 à 30, et explique-moi les passifs dans les notes. »
              <br />
              {compte ? (
                <>
                  <b>Gardez le site ouvert sur l'un de vos appareils</b> pendant que votre IA travaille. S'il est ouvert sur plusieurs, elle travaille sur la
                  page que vous avez regardée en dernier.
                </>
              ) : (
                <><b>Gardez cette page ouverte</b> pendant que votre IA travaille : c'est elle qui détient vos builds.</>
              )}
            </p>
            {st.derniereAction && (
              <p className="small muted">Dernière action de votre IA : {new Date(st.derniereAction).toLocaleTimeString('fr-FR')}.</p>
            )}

            <div className="section-title">4. Le skill « Expert build », si vous voulez</div>
            <p>
              C'est la méthode d'un expert : synergies, calcul des dégâts, défenses, progression du niveau 1 aux cartes. Avec votre lien, votre IA la
              consulte déjà : <b>rien à installer</b>. Ajoutez le skill seulement pour qu'elle la garde aussi dans vos autres conversations.
            </p>
            <a className="btn small" href={SKILL} download>Télécharger le skill (.zip)</a>
            <Skill />

            <div className="row wrap" style={{ gap: 6, justifyContent: 'flex-end', marginTop: 10 }}>
              <button className="btn small" disabled={occupe} onClick={changerLien} title="Si vous avez partagé votre lien par erreur">Changer de lien</button>
              <button className="btn small danger" disabled={occupe} onClick={() => agir(mod.desactiver)}>{compte ? 'Désactiver sur tous mes appareils' : 'Désactiver'}</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Dossier de skills que l'application ChatGPT, Codex et Antigravity lisent toutes les trois. */
const DossierCommun = () => (
  <>
    <p>
      Décompressez le fichier, puis mettez le dossier <code>expert-build-poe2</code> dans <code>.agents\skills</code>, lui-même dans votre dossier
      personnel :
    </p>
    <ul>
      <li>
        Windows : collez <code>%USERPROFILE%</code> dans la barre d'adresse de l'Explorateur. Vous y êtes : créez <code>.agents</code>, puis <code>skills</code>{' '}
        dedans, s'ils manquent.
      </li>
      <li>Mac et Linux : <code>~/.agents/skills</code>.</li>
    </ul>
  </>
);

const GUIDES = {
  claude: {
    nom: 'Claude',
    Brancher: ({ lien, commande }) => (
      <>
        <p>
          Sur <Lien href="https://claude.ai">claude.ai</Lien> ou dans l'application Claude : ouvrez les réglages, rubrique <b>Connecteurs</b>, puis{' '}
          <b>Ajouter un connecteur personnalisé</b>. Nom : <i>Aide Build PoE2</i>, adresse : votre lien. Les comptes gratuits ont droit à un connecteur
          personnalisé.
        </p>
        <p className="small muted">Avec Claude Code, dans un terminal :</p>
        {commande(`claude mcp add --transport http ${NOM} ${lien}`)}
      </>
    ),
    Skill: () => (
      <>
        <p>
          Puis, sur <Lien href="https://claude.ai/customize/skills">claude.ai/customize/skills</Lien> : bouton « + », importez le fichier tel quel (sans le
          décompresser) et activez le skill.
        </p>
        <p className="small muted">
          L'import dépend de votre abonnement Claude (exécution de code activée). Claude Code : décompressez le fichier dans le dossier <code>~/.claude/skills</code>.
        </p>
      </>
    ),
  },
  chatgpt: {
    nom: 'ChatGPT',
    Brancher: ({ lien, commande }) => (
      <>
        <p><b>Avec l'application ChatGPT, sur un ordinateur</b> (le plus simple ; un compte gratuit suffit, avec un usage limité) :</p>
        <ol>
          <li>Ouvrez les réglages (<b>Settings</b>), rubrique <b>MCP servers</b>, puis <b>Add server</b>.</li>
          <li>Nom : <i>{NOM}</i>. Choisissez <b>Streamable HTTP</b> et collez votre lien.</li>
          <li>Enregistrez, cliquez sur <b>Restart</b>, puis parlez-lui dans <b>Codex</b>, inclus dans l'application.</li>
        </ol>
        <p>
          <b>Sur le site</b> : ouvrez <Lien href="https://chatgpt.com/plugins">chatgpt.com/plugins</Lien>, bouton « + », <b>Add custom MCP server</b>. Collez
          votre lien et choisissez <b>No authentication</b>. OpenAI ne le garantit qu'aux abonnements Business, Enterprise et Edu : si le bouton n'y est
          pas, passez par l'application. L'ajout ne se fait pas depuis un téléphone.
        </p>
        <p className="small muted">Avec Codex, dans un terminal :</p>
        {commande(`codex mcp add ${NOM} --url ${lien}`)}
      </>
    ),
    Skill: () => (
      <>
        <DossierCommun />
        <p className="small muted">
          Sur le site ChatGPT (abonnements Business, Enterprise et Edu) : <b>Plugins</b>, onglet <b>Skills</b>, <b>Add</b>, puis « Upload from your computer ».
        </p>
      </>
    ),
  },
  gemini: {
    nom: 'Gemini',
    Brancher: ({ lien, commande }) => (
      <>
        <p>
          <b>Avec Antigravity</b>, l'application de Google où travaille Gemini (<Lien href="https://antigravity.google">antigravity.google</Lien>, gratuite, sur un
          ordinateur, à partir de 18 ans) :
        </p>
        <ol>
          <li>Ouvrez <b>Plugins</b>, <b>Installed</b>, <b>MCP Servers</b>, puis « + » et <b>+ Custom</b>.</li>
          <li>Collez votre lien dans <b>Server URL</b>, puis <b>Continue</b> et <b>Add</b>.</li>
        </ol>
        <p className="small muted">
          Pas de « MCP Servers » ? Dans Settings, General, mettez <b>Interface Layout</b> sur « Software Engineering ».
        </p>
        <p>
          <b>L'application Gemini</b> (gemini.google.com) sait aussi ajouter un outil par son lien, mais Google ne le permet pour l'instant qu'aux États-Unis et en anglais.
        </p>
        <p className="small muted">Avec Antigravity CLI, dans un terminal :</p>
        {commande(`agy mcp add ${NOM} ${lien}`)}
      </>
    ),
    Skill: DossierCommun,
  },
};
