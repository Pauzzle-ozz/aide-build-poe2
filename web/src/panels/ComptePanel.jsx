// Page « Votre compte », une fois connecté : où en sont ses builds, se déconnecter, changer de mot de passe, supprimer le compte.
// Se connecter et créer son profil ont leurs pages : ConnexionPanel.jsx.
import { useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import Icone from '../components/Icone.jsx';
import { Formulaire, MotDePasse } from '../components/FormulaireCompte.jsx';
import { useDialog } from '../components/Dialog.jsx';
import { post, WEB } from '../api.js';
import { estConnecte } from '../adresse.js';
import { resumeCompte } from '../compte.js';

const s = (n) => (n > 1 ? 's' : '');
const SITE = 'aide-build-poe2.pages.dev';
const RAISONS = {
  taille: 'il est trop gros. Raccourcissez ses notes.',
  nombre: 'votre compte est plein. Supprimez-y un build.',
  place: 'votre compte est plein. Supprimez-y un build.',
  illisible: "il n'a pas pu être lu.",
};

export default function ComptePanel({ compte, recevoirCompte, showToast, retour }) {
  return (
    <Page titre="Votre compte" className="compte" libre retour={retour}>
      {estConnecte(compte) && <Connecte compte={compte} recevoir={recevoirCompte} showToast={showToast} />}
    </Page>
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
        Vos builds enregistrés y sont. Les modifications que vous n'avez pas validées, les labos et le bac à sable restent sur l'appareil où vous les avez faits.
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
