// Un texte qu'on lit d'abord, en entier, et qu'on change en le demandant : conseils d'une étape, rôle d'une aptitude.
import { useState } from 'react';
import Markdown from './Markdown.jsx';

/**
 * titre : au-dessus du texte ; nom : pour les lecteurs d'écran ; texte : '' s'il n'y en a pas encore ; ecrire : le bouton qui propose d'en
 * mettre un ; exemple : dans le champ vide ; enregistrer(texte) → faux si ça n'a pas marché.
 */
export default function TexteModifiable({ titre, nom, texte, ecrire, exemple, max = 4000, rangs = 6, enregistrer, className = '' }) {
  const [saisie, setSaisie] = useState(null); // null : lecture
  const finir = async () => {
    const t = saisie.trim();
    if (t !== texte.trim() && !(await enregistrer(t))) return;
    setSaisie(null);
  };
  return (
    <section className={`texte-modifiable ${className}`}>
      <h3>{titre} {saisie == null && texte && <button className="btn small" aria-label={`Modifier : ${nom}`} onClick={() => setSaisie(texte)}>Modifier</button>}</h3>
      {saisie != null ? (
        <div data-saisie="">
          <textarea className="input" rows={rangs} aria-label={nom} placeholder={exemple} value={saisie} maxLength={max} onChange={(e) => setSaisie(e.target.value)} autoFocus />
          <div className="row"><button className="btn small principal" onClick={finir}>Terminer</button><button className="btn small ghost" onClick={() => setSaisie(null)}>Annuler</button></div>
        </div>
      ) : texte ? <Markdown text={texte} /> : <button className="btn small" onClick={() => setSaisie('')}>{ecrire}</button>}
    </section>
  );
}
