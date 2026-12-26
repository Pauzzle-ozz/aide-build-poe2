// Recevoir un personnage de Path of Building : les boutons à y cliquer, puis l'attente. Page « Importer mon personnage » et fenêtre « Mettre à jour ».
import { useEffect, useState } from 'react';
import { WEB } from '../api.js';
import { donnerAcces, TELECHARGER_POB } from '../pob-lien.js';
import Icone from './Icone.jsx';

export function ilYA(date) {
  const min = Math.round((Date.now() - Date.parse(date)) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const jour = new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const heure = new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return jour === new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) ? `aujourd'hui à ${heure}` : `le ${jour}`;
}

/** Bouton de Path of Building, dessiné comme là-bas : c'est lui qu'on cherche des yeux. */
export const Pob = ({ children }) => <span className="pob-bouton">{children}</span>;

/** Ouvrir le programme, ou le télécharger. ouverture : null, « occupe », « ouvert », « deja », « absent » ; absent : on sait qu'il manque */
export function OuvrirPob({ etat, ouverture, ouvrir, principal = true }) {
  const absent = etat?.installe === false;
  return (
    <>
      <div className="row wrap">
        {absent ? (
          <a className="btn principal" href={TELECHARGER_POB} target="_blank" rel="noreferrer">Télécharger Path of Building</a>
        ) : (
          <button className={`btn ${principal ? 'principal' : ''}`} onClick={ouvrir} disabled={ouverture === 'occupe' || !etat}>{ouverture === 'occupe' ? 'Ouverture…' : 'Ouvrir Path of Building'}</button>
        )}
        {WEB && <a className="btn ghost" href={TELECHARGER_POB} target="_blank" rel="noreferrer">Le télécharger</a>}
      </div>
      <p className="muted" role="status">
        {etat?.erreur}
        {absent && "Nous ne l'avons pas trouvé sur cet ordinateur. Installez-le puis revenez ici. S'il est déjà installé, ouvrez-le vous-même : la suite est la même."}
        {ouverture === 'ouvert' && "Il s'ouvre dans sa propre fenêtre. La première fois, il peut prendre quelques secondes."}
        {ouverture === 'deja' && 'Il était déjà ouvert : passez sur sa fenêtre, dans la barre des tâches.'}
        {WEB && !ouverture && 'Il est déjà ouvert ? Passez plutôt sur sa fenêtre : ce bouton en ouvrirait un second.'}
        {!absent && ouverture === 'absent' && "Rien ne s'est ouvert ? Path of Building n'est peut-être pas installé : téléchargez-le, puis réessayez."}
      </p>
    </>
  );
}

/** Les boutons à cliquer là-bas. direct : l'outil voit le personnage dès que Path of Building l'a reçu, sans « Save » ; code : on le copiera */
export function ClicsPob({ direct, code = false, dejaVenu = false }) {
  return (
    <ol className="pob-clics">
      <li><Pob>Import/Export Build</Pob> <span>en haut à gauche.</span></li>
      <li>
        {dejaVenu ? (
          <span><Pob>Start</Pob>, puis choisissez votre personnage dans la liste. S'il le redemande, <Pob>Authorize with Path of Exile</Pob> d'abord.</span>
        ) : (
          <><Pob>Authorize with Path of Exile</Pob> <span>la première fois : votre navigateur s'ouvre, connectez-vous. Les fois suivantes, <Pob>Start</Pob>. Choisissez ensuite votre personnage dans la liste.</span></>
        )}
      </li>
      {direct ? (
        <li><Pob>Passive Tree and Jewels</Pob> <span>: votre personnage entier arrive ici, avec ses gemmes et son équipement.</span></li>
      ) : (
        <>
          <li><Pob>Passive Tree and Jewels</Pob> <span>puis</span> <Pob>Items and Skills</Pob></li>
          {code ? (
            <li><Pob>Generate</Pob> <span>puis</span> <Pob>Copy</Pob></li>
          ) : (
            <li><Pob>Save</Pob> <span>en haut{dejaVenu ? '' : ', et donnez-lui un nom'}. <b>C'est ce clic qui l'envoie ici</b> : sans lui, le site ne voit rien.</span></li>
          )}
        </>
      )}
    </ol>
  );
}

/** Site : le dossier où Path of Building enregistre, à montrer une fois. À faire avant d'aller là-bas : ensuite, le personnage arrive tout seul. */
export function Dossier({ etat, relire, showToast, children }) {
  if (!etat) return <p className="importer-attente"><span className="status-dot wait" aria-hidden="true" /> Un instant…</p>;
  const donner = async (acces) => {
    try {
      if (await donnerAcces(acces)) relire();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  if (etat.acces === 'oui') {
    return (
      <>
        <p className="importer-relie"><Icone nom="valide" taille={18} /> <span>Le dossier « {etat.dossier} » est relié. <button className="lien" onClick={() => donner('choisir')}>En choisir un autre</button></span></p>
        {etat.douteux && <p role="alert" className="maj-autre">Ce dossier ne ressemble pas à celui de Path of Building. Choisissez « Path of Building (PoE2) », dans Documents.</p>}
      </>
    );
  }
  return (
    <>
      <p>
        {etat.acces === 'demander'
          ? 'Votre navigateur vous redemande votre accord pour lire le dossier de Path of Building.'
          : 'Montrez-nous une fois où Path of Building range vos builds : dans Documents, le dossier « Path of Building (PoE2) ». Nous le lisons seulement, rien n\'est envoyé sur Internet.'}
      </p>
      <div className="row wrap">
        <button className="btn principal" onClick={() => donner(etat.acces)}>{etat.acces === 'demander' ? 'Autoriser la lecture' : 'Choisir le dossier'}</button>
        {children}
      </div>
    </>
  );
}

/** Vrai quand on revient sur la page après être allé ailleurs, et que rien n'est arrivé depuis : il manque un clic là-bas. */
function useRetourVide() {
  const [vide, setVide] = useState(false);
  useEffect(() => {
    let parti = 0;
    let t = null;
    const part = () => {
      parti = Date.now();
      clearTimeout(t);
    };
    const revient = () => {
      if (!parti || Date.now() - parti < 4000) return;
      parti = 0;
      clearTimeout(t);
      t = setTimeout(() => setVide(true), 5000); // le temps de voir un fichier arriver, et de s'assurer qu'il est complet
    };
    window.addEventListener('blur', part);
    window.addEventListener('focus', revient);
    return () => {
      clearTimeout(t);
      window.removeEventListener('blur', part);
      window.removeEventListener('focus', revient);
    };
  }, []);
  return vide;
}

/** Attendre le personnage, ou obtenir de quoi l'attendre (dossier à autoriser, code à coller). attente : ce qui va se passer ; children : à dire en dessous */
export function Retour({ etat, direct, relire, occupe, importerCode, showToast, attente, children }) {
  const vide = useRetourVide();
  if (!etat) return <p className="importer-attente"><span className="status-dot wait" aria-hidden="true" /> On cherche Path of Building…</p>;
  if (occupe) return <p className="importer-attente" role="status"><span className="status-dot wait" aria-hidden="true" /> Votre personnage arrive…</p>;
  if (etat.acces === 'oui') {
    return (
      <>
        <p className="importer-attente" role="status"><span className="status-dot wait" aria-hidden="true" /> {attente}</p>
        {!direct && vide && (
          <p role="alert" className="maj-autre">
            Rien de nouveau dans le dossier « {etat.dossier} ». Dans Path of Building, cliquez sur <Pob>Save</Pob>, en haut : un site ne peut pas voir votre personnage avant.
          </p>
        )}
        {direct && <p className="muted">Rien n'arrive ? Dans Path of Building, cliquez aussi sur <Pob>Items and Skills</Pob>, puis sur <Pob>Save</Pob> en haut.</p>}
        {children}
      </>
    );
  }
  if (etat.acces === 'impossible') {
    return (
      <>
        <p>Ce navigateur ne laisse pas un site lire un dossier. Dans Path of Building, cliquez sur <Pob>Generate</Pob> puis <Pob>Copy</Pob>, et revenez coller le code :</p>
        <Coller importerCode={importerCode} showToast={showToast} />
        <p className="muted">Avec Chrome ou Edge, votre personnage arrive tout seul.</p>
      </>
    );
  }
  return (
    <Dossier etat={etat} relire={relire} showToast={showToast}>
      <Coller importerCode={importerCode} showToast={showToast} discret />
    </Dossier>
  );
}

/** Colle le code que le joueur vient de copier pour son propre personnage. */
function Coller({ importerCode, showToast, discret }) {
  const coller = async () => {
    let code = '';
    try {
      code = (await navigator.clipboard.readText()).trim();
    } catch {
      return showToast('Votre navigateur refuse la lecture du presse-papiers. Collez le code dans la page « Importer mon personnage », sous « Autre façon ».', 'error');
    }
    if (!code) return showToast('Rien à coller : dans Path of Building, cliquez sur Generate puis Copy.', 'error');
    importerCode(code);
  };
  return <button className={`btn ${discret ? 'ghost' : 'principal'}`} onClick={coller}>{discret ? 'Coller un code plutôt' : 'Coller le code'}</button>;
}
