// Page « Votre compte » : un pseudo et un mot de passe, pour retrouver ses builds enregistrés sur tous ses appareils.
import { useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import Icone from '../components/Icone.jsx';
import { useDialog } from '../components/Dialog.jsx';
import { post, WEB } from '../api.js';
import { resumeCompte } from '../compte.js';

const s = (n) => (n > 1 ? 's' : '');
const SITE = 'aide-build-poe2.pages.dev';
const RAISONS = {
  taille: 'il est trop gros. Raccourcissez ses notes.',
  nombre: 'votre compte est plein. Supprimez-y un build.',
  place: 'votre compte est plein. Supprimez-y un build.',
  illisible: "il n'a pas pu être lu.",
};

export default function ComptePanel({ compte, recevoirCompte, showToast, aller, retour }) {
  return (
    <Page titre="Votre compte" className="compte" libre retour={retour}>
      {compte && (compte.pseudo && !compte.expire
        ? <Connecte compte={compte} recevoir={recevoirCompte} showToast={showToast} />
        : <Entree compte={compte} recevoir={recevoirCompte} showToast={showToast} aller={aller} />)}
    </Page>
  );
}

/** Champ de mot de passe, avec de quoi vérifier ce qu'on tape. */
function MotDePasse({ label, valeur, changer, nouveau, aide }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="champ">
      <span>{label}</span>
      <span className="compte-mdp">
        <input className="input" type={visible ? 'text' : 'password'} autoComplete={nouveau ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false} required value={valeur} onChange={(e) => changer(e.target.value)} />
        <button type="button" className="btn" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Cacher' : 'Voir'}</button>
      </span>
      {aide && <span className="muted">{aide}</span>}
    </label>
  );
}

/** Un formulaire qui dit son erreur sous ses champs. envoyer() lève une erreur à montrer. */
function Formulaire({ bouton, attente = 'Un instant…', envoyer, danger, children }) {
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState(null);
  return (
    <form
      data-saisie=""
      onSubmit={async (e) => {
        e.preventDefault();
        if (occupe) return;
        setOccupe(true);
        setErreur(null);
        try {
          await envoyer();
        } catch (x) {
          setErreur(x.message);
        } finally {
          setOccupe(false);
        }
      }}
    >
      {children}
      {erreur && <p className="compte-erreur" role="alert">{erreur}</p>}
      <button type="submit" className={`btn ${danger ? 'danger' : 'principal'}`} disabled={occupe}>{occupe ? attente : bouton}</button>
    </form>
  );
}

function Entree({ compte, recevoir, showToast, aller }) {
  const [creer, setCreer] = useState(false);
  const [pseudo, setPseudo] = useState(compte.pseudo || compte.dernier || '');
  const [mdp, setMdp] = useState('');
  const { ici } = compte;
  const envoyer = async () => {
    const e = await post(`/api/mon-compte/${creer ? 'creer' : 'entrer'}`, { pseudo, motDePasse: mdp });
    recevoir(e);
    showToast(creer ? `Votre compte « ${e.pseudo} » est créé.` : `Bonjour ${e.pseudo}. ${e.nombre ? `${e.nombre} build${s(e.nombre)} dans votre compte.` : 'Votre compte est encore vide.'}`);
    if (e.nombre) aller('builds');
  };
  return (
    <>
      {compte.expire
        ? <p className="compte-intro">Vous n'êtes plus connecté sur cet appareil : le mot de passe a changé, le compte a été supprimé, ou cela fait plus d'un an. Vos builds d'ici n'ont pas bougé.</p>
        : <p className="compte-intro">Un pseudo et un mot de passe suffisent, sans adresse mail. Vos builds enregistrés vous suivent ensuite sur votre ordinateur et votre téléphone.</p>}
      <div className="segments" role="radiogroup" aria-label="Avez-vous déjà un compte ?">
        <button type="button" role="radio" aria-checked={!creer} onClick={() => setCreer(false)}>Se connecter</button>
        <button type="button" role="radio" aria-checked={creer} onClick={() => setCreer(true)}>Créer un compte</button>
      </div>
      <Formulaire key={creer} bouton={creer ? 'Créer mon compte' : 'Se connecter'} attente={creer ? 'Création…' : 'Connexion…'} envoyer={envoyer}>
        <label className="champ">
          <span>Pseudo</span>
          <input className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={40} value={pseudo} onChange={(e) => setPseudo(e.target.value)} />
          {creer && <span className="muted">De 3 à 20 lettres ou chiffres, avec « - » et « _ » si vous voulez.</span>}
        </label>
        <MotDePasse label="Mot de passe" valeur={mdp} changer={setMdp} nouveau={creer} aide={creer ? '8 caractères au moins.' : null} />
        {creer && (
          <p className="compte-note">
            <b>Notez-le bien.</b> Sans adresse mail, personne ne peut vous rendre un mot de passe oublié. Prenez-en un qui ne sert nulle part ailleurs, surtout pas celui de votre compte Path of Exile.
          </p>
        )}
        {ici > 0 && !compte.expire && <p className="muted">{ici > 1 ? `Les ${ici} builds de cet appareil rejoindront votre compte.` : 'Le build de cet appareil rejoindra votre compte.'}</p>}
      </Formulaire>
    </>
  );
}

function Connecte({ compte, recevoir, showToast }) {
  const dialog = useDialog();
  const quand = compte.le && new Date(compte.le);
  const heure = quand && `${quand.toDateString() === new Date().toDateString() ? 'à' : `le ${quand.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à`} ${quand.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  const sortir = async (retirer) => {
    if (retirer && !(await dialog.confirm('Retirer vos builds de cet appareil ? Ils restent dans votre compte : vous les retrouverez en vous reconnectant.', { okLabel: 'Se déconnecter et retirer' }))) return;
    try {
      const e = await post('/api/mon-compte/sortir', { retirer });
      recevoir(e);
      showToast(e.restes ? `Déconnecté. ${e.restes} build${s(e.restes)} pas encore à jour dans votre compte ${e.restes > 1 ? 'restent' : 'reste'} ici.` : 'Déconnecté.');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  return (
    <>
      <div className="compte-qui">
        <Icone nom="compte" taille={40} />
        <div>
          <h2>{compte.pseudo}</h2>
          <p role="status">{resumeCompte(compte)}{!compte.enCours && !compte.erreur && heure ? ` (vérifié ${heure})` : ''}.</p>
        </div>
        <button className="btn" disabled={compte.enCours} onClick={async () => recevoir(await post('/api/mon-compte/synchro'))}>Mettre à jour maintenant</button>
      </div>
      {compte.refus.length > 0 && (
        <ul className="compte-refus">
          {compte.refus.map((r) => <li key={r.id}>« {r.nom} » n'est que sur cet appareil : {RAISONS[r.raison]}</li>)}
        </ul>
      )}
      <p>
        {WEB ? 'Sur un autre appareil, ouvrez ce site et connectez-vous avec le même pseudo.' : <>Sur votre téléphone ou un autre ordinateur, ouvrez <b>{SITE}</b> et connectez-vous avec le même pseudo.</>}{' '}
        Vos builds enregistrés y sont. Les modifications que vous n'avez pas validées, les essais et le bac à sable restent sur l'appareil où vous les avez faits.
      </p>
      <p>Un build changé sur deux appareils à la fois est gardé en double : rien n'est écrasé.</p>
      {WEB && <p>Le lien de votre IA (bouton « Votre IA » du menu) est celui de votre compte : le même sur tous les appareils où vous êtes connecté.</p>}

      <h2>Se déconnecter</h2>
      <div className="row wrap">
        <button className="btn" onClick={() => sortir(false)}>Se déconnecter</button>
        <button className="btn ghost" onClick={() => sortir(true)}>Se déconnecter et retirer mes builds d'ici</button>
      </div>
      <p className="muted">Sur un ordinateur partagé, choisissez le second.</p>

      <h2>Réglages du compte</h2>
      <Changer pseudo={compte.pseudo} showToast={showToast} recevoir={recevoir} />
      <Supprimer showToast={showToast} recevoir={recevoir} />
    </>
  );
}

function Changer({ pseudo, showToast, recevoir }) {
  const pli = useRef(null);
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  return (
    <details ref={pli}>
      <summary>Changer de mot de passe</summary>
      <Formulaire
        bouton="Changer de mot de passe"
        envoyer={async () => {
          recevoir(await post('/api/mon-compte/mot-de-passe', { actuel, nouveau }));
          setActuel('');
          setNouveau('');
          pli.current.open = false;
          showToast('Mot de passe changé. Vos autres appareils devront se reconnecter.');
        }}
      >
        <input type="text" autoComplete="username" value={pseudo} readOnly hidden />
        <MotDePasse label="Mot de passe actuel" valeur={actuel} changer={setActuel} />
        <MotDePasse label="Nouveau mot de passe" valeur={nouveau} changer={setNouveau} nouveau aide="8 caractères au moins. Vos autres appareils devront se reconnecter." />
        {WEB && <p className="muted">Le lien de votre IA reste le même. Si quelqu'un a pu le voir, changez-le aussi : bouton « Votre IA » du menu, puis « Changer de lien ».</p>}
      </Formulaire>
    </details>
  );
}

function Supprimer({ showToast, recevoir }) {
  const [mdp, setMdp] = useState('');
  return (
    <details>
      <summary>Supprimer mon compte</summary>
      <Formulaire
        danger
        bouton="Supprimer mon compte"
        envoyer={async () => {
          recevoir(await post('/api/mon-compte/supprimer', { motDePasse: mdp }));
          showToast('Votre compte est supprimé. Les builds de cet appareil sont toujours là.');
        }}
      >
        <p>Votre pseudo, les builds de votre compte et le lien de votre IA sont effacés du site, sans retour possible. Les builds de cet appareil restent ici.</p>
        <MotDePasse label="Mot de passe" valeur={mdp} changer={setMdp} />
      </Formulaire>
    </details>
  );
}
