// Deux pages : « Se connecter », pour qui a déjà un profil, et « Créer un profil » (un pseudo et un mot de passe). Toutes deux ramènent à
// l'accueil. Une fois connecté, elles laissent la place à « Votre compte » (pageDuCompte, adresse.js).
import { useState } from 'react';
import Page from '../components/Page.jsx';
import { Formulaire, MotDePasse } from '../components/FormulaireCompte.jsx';

const s = (n) => (n > 1 ? 's' : '');

function Pseudo({ valeur, changer, aide }) {
  return (
    <label className="champ">
      <span>Pseudo</span>
      <input className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={40} value={valeur} onChange={(e) => changer(e.target.value)} />
      {aide && <span className="muted">{aide}</span>}
    </label>
  );
}

/** Les builds déjà sur cet appareil (n) ne se perdent pas : on le dit avant. */
const Rejoindront = ({ n }) => n > 0 && <p className="muted">{n > 1 ? `Les ${n} builds de cet appareil rejoindront votre compte.` : 'Le build de cet appareil rejoindra votre compte.'}</p>;

export function ConnexionPanel({ compte, ici, entrer, showToast, aller, retour }) {
  return (
    <Page titre="Se connecter" className="compte entree" libre retour={retour}>
      {compte && <Connexion compte={compte} ici={ici} entrer={entrer} showToast={showToast} />}
      <p className="entree-autre">Pas encore de profil ? <button type="button" className="lien" onClick={() => aller('profil')}>Créer un profil</button></p>
    </Page>
  );
}

function Connexion({ compte, ici, entrer, showToast }) {
  const [pseudo, setPseudo] = useState(compte.pseudo || compte.dernier || '');
  const [mdp, setMdp] = useState('');
  return (
    <>
      <p className="compte-intro">
        {compte.expire
          ? "Vous n'êtes plus connecté sur cet appareil : le mot de passe a changé, le compte a été supprimé, ou cela fait plus d'un an. Vos builds d'ici n'ont pas bougé."
          : 'Retrouvez ici les builds enregistrés sur vos autres appareils.'}
      </p>
      <Formulaire
        bouton="Se connecter"
        attente="Connexion…"
        envoyer={async () => {
          const e = await entrer('entrer', { pseudo, motDePasse: mdp });
          setPseudo(e.pseudo);
          setMdp('');
          showToast(`Bonjour ${e.pseudo}. ${e.nombre ? `${e.nombre} build${s(e.nombre)} dans votre compte.` : 'Votre compte est encore vide.'}`);
        }}
      >
        <Pseudo valeur={pseudo} changer={setPseudo} />
        <MotDePasse label="Mot de passe" valeur={mdp} changer={setMdp} />
        {!compte.expire && <Rejoindront n={ici} />}
      </Formulaire>
    </>
  );
}

export function ProfilPanel({ ici, entrer, showToast, aller, retour }) {
  const [pseudo, setPseudo] = useState('');
  const [mdp, setMdp] = useState('');
  return (
    <Page titre="Créer un profil" className="compte entree" libre retour={retour}>
      <p className="compte-intro">Un pseudo et un mot de passe suffisent, sans adresse mail. Vos builds enregistrés vous suivent ensuite sur votre ordinateur et votre téléphone.</p>
      <Formulaire
        bouton="Créer mon profil"
        attente="Création…"
        envoyer={async () => {
          const e = await entrer('creer', { pseudo, motDePasse: mdp });
          setPseudo('');
          setMdp('');
          showToast(`Votre profil « ${e.pseudo} » est créé.`);
        }}
      >
        <Pseudo valeur={pseudo} changer={setPseudo} aide="De 3 à 20 lettres ou chiffres, avec « - » et « _ » si vous voulez." />
        <MotDePasse label="Mot de passe" valeur={mdp} changer={setMdp} nouveau aide="8 caractères au moins." />
        <p className="compte-note">
          <b>Notez-le bien.</b> Sans adresse mail, personne ne peut vous rendre un mot de passe oublié. Prenez-en un qui ne sert nulle part ailleurs, surtout pas celui de votre compte Path of Exile.
        </p>
        <Rejoindront n={ici} />
      </Formulaire>
      <p className="entree-autre">Vous en avez déjà un ? <button type="button" className="lien" onClick={() => aller('connexion')}>Se connecter</button></p>
    </Page>
  );
}
