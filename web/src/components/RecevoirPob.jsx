// Recevoir un personnage de Path of Building : les boutons à y cliquer, puis l'attente. Page « Importer mon personnage » et fenêtre « Mettre à jour ».
import { WEB } from '../api.js';
import { donnerAcces, TELECHARGER_POB } from '../pob-lien.js';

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
          {!(code && dejaVenu) && <li><Pob>Save</Pob> <span>{dejaVenu ? 'en haut.' : 'en haut, et donnez-lui un nom.'}</span></li>}
        </>
      )}
    </ol>
  );
}

/** Attendre le personnage, ou obtenir de quoi l'attendre (dossier à autoriser, code à coller). attente : ce qui va se passer ; children : à dire en dessous */
export function Retour({ etat, direct, relire, occupe, importerCode, showToast, attente, children }) {
  if (!etat) return <p className="importer-attente"><span className="status-dot wait" aria-hidden="true" /> On cherche Path of Building…</p>;
  if (occupe) return <p className="importer-attente" role="status"><span className="status-dot wait" aria-hidden="true" /> Votre personnage arrive…</p>;
  if (etat.acces === 'oui') {
    return (
      <>
        <p className="importer-attente" role="status"><span className="status-dot wait" aria-hidden="true" /> {attente}</p>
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
  const donner = async () => {
    try {
      if (await donnerAcces(etat.acces)) relire();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  return (
    <>
      <p>
        {etat.acces === 'demander'
          ? 'Votre navigateur vous redemande votre accord pour lire le dossier de Path of Building.'
          : 'La première fois, montrez-nous où Path of Building range vos builds : dans Documents, le dossier « Path of Building (PoE2) ». Nous le lisons seulement, rien n\'est envoyé sur Internet.'}
      </p>
      <div className="row wrap">
        <button className="btn principal" onClick={donner}>{etat.acces === 'demander' ? 'Autoriser la lecture' : 'Choisir le dossier'}</button>
        <Coller importerCode={importerCode} showToast={showToast} discret />
      </div>
    </>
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
