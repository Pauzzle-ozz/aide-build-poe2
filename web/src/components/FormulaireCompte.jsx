// Formulaires du compte (se connecter, créer un profil, changer de mot de passe…) : le champ de mot de passe, et l'erreur sous les champs.
import { useState } from 'react';

/** Champ de mot de passe, avec de quoi vérifier ce qu'on tape. */
export function MotDePasse({ label, valeur, changer, nouveau, aide }) {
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
export function Formulaire({ bouton, attente = 'Un instant…', envoyer, danger, children }) {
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
