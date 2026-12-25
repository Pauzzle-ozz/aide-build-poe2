// Version en ligne : bouton « Votre IA » du menu et fenêtre pour brancher Claude, ChatGPT ou Gemini sur ses builds.
// Le lien personnel est le même pour toutes ; seuls changent l'endroit où le coller et celui où ranger le skill. Voir web/src/web/ia.js.
import { useEffect, useState } from 'react';
import { Modal } from './Window.jsx';
import { useDialog } from './Dialog.jsx';

let moduleIA = null;
// uniquement dans la version en ligne (rien de tout cela dans l'interface du serveur local)
const chargerIA = () => (moduleIA ??= import.meta.env.MODE === 'web' ? import('../web/ia.js') : new Promise(() => {}));

function useIA() {
  const [st, setSt] = useState(null);
  const [mod, setMod] = useState(null);
  useEffect(() => {
    let off = null;
    let fini = false;
    chargerIA().then((m) => {
      if (fini) return;
      m.demarrer();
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
  autreOnglet: { texte: 'Votre IA est reliée à un autre onglet de ce site', point: 'wait' },
};

const NOM = 'aide-build-poe2';
const SKILL = '/expert-build-poe2.zip';
const Lien = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;

export default function BoutonIA({ showToast }) {
  const [st, mod] = useIA();
  const [open, setOpen] = useState(false);
  const statut = st?.actif ? st.statut : 'arrete';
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
      {open && <FenetreIA st={st} mod={mod} statut={statut} onClose={() => setOpen(false)} showToast={showToast} />}
    </>
  );
}

function FenetreIA({ st, mod, statut, onClose, showToast }) {
  const [ia, setIa] = useState(() => mod?.iaChoisie() || 'claude');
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
  const dialog = useDialog();
  const changerLien = async () => {
    const ok = await dialog.confirm("Créer un nouveau lien ? L'ancien ne fonctionnera plus : il faudra le remplacer dans votre IA.", {
      title: 'Nouveau lien',
      okLabel: 'Créer un nouveau lien',
      danger: true,
    });
    if (!ok) return;
    mod.changerLien();
    showToast('Nouveau lien créé : remplacez-le dans votre IA.');
  };
  const { Brancher, Skill } = GUIDES[ia];
  return (
    <Modal title="Connecter votre IA" onClose={onClose}>
      <div className="ia-connect">
        <p>
          Claude, ChatGPT ou Gemini peut <b>créer et modifier vos builds avec vous</b> : votre IA cherche les passifs, les gemmes et l'équipement, écrit les
          notes, et vous voyez tout changer en direct sur cette page. Vos builds restent dans ce navigateur.
        </p>

        {!st?.actif ? (
          <div className="row" style={{ justifyContent: 'center', margin: '14px 0' }}>
            <button className="btn validate" disabled={!mod} onClick={() => mod.activer()}>
              Activer la connexion
            </button>
          </div>
        ) : (
          <>
            <div className="row" style={{ gap: 8, margin: '8px 0 12px' }}>
              <span className={`status-dot ${STATUT[statut].point}`} />
              <span>{STATUT[statut].texte}</span>
              {statut === 'autreOnglet' && (
                <button className="btn small" onClick={() => mod.utiliserCetOnglet()}>Utiliser cet onglet</button>
              )}
            </div>

            <div className="section-title">1. Copiez votre lien personnel</div>
            {aCopier(lien, 'Votre lien personnel', 'Lien copié')}
            <p className="small muted">
              Le même pour toutes les IA. Gardez-le pour vous : tant que cette page est ouverte, il permet de lire et modifier vos builds.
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
              <b>Gardez cette page ouverte</b> pendant que votre IA travaille : c'est elle qui détient vos builds.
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
              <button className="btn small" onClick={changerLien} title="Si vous avez partagé votre lien par erreur">Changer de lien</button>
              <button className="btn small danger" onClick={() => mod.desactiver()}>Désactiver</button>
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
