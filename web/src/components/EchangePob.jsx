// Sortir un build de l'outil : « Envoyer dans le jeu » (Planificateur de Build) et « Exporter vers Path of Building ».
// L'entrée est une page : panels/ImportPanel.jsx.
import { useEffect, useState } from 'react';
import { etapesDe } from '@core/etapes.mjs';
import { get, post, WEB } from '../api.js';
import { Modal } from './Window.jsx';

const DOSSIER_JEU = 'Documents\\My Games\\Path of Exile 2\\BuildPlanner';

function telecharger(nom, contenu) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenu], { type: 'application/octet-stream' }));
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Un build évolutif part en entier, ou une seule de ses étapes : on choisit d'abord. */
export function JeuModal({ onClose, build, showToast }) {
  const [etapes, setEtapes] = useState(null); // null tant qu'on ne les a pas lues (la liste « Mes builds » n'en donne que le nombre)
  const [voulue, setVoulue] = useState(null); // étape seule
  const [envoi, setEnvoi] = useState(!build.etapes && {}); // { etape? } une fois choisi
  useEffect(() => {
    if (build.etapes) get(`/api/builds/${build.id}`).then((b) => setEtapes(etapesDe(b)), (e) => { showToast(e.message, 'error'); onClose(); });
  }, [build.id]);
  if (envoi) return <EnvoiJeu onClose={onClose} build={build} showToast={showToast} etape={envoi.etape} />;
  const choisie = etapes?.find((e) => e.id === voulue) || etapes?.find((e) => e.ouverte);
  return (
    <Modal title="Envoyer dans le jeu" onClose={onClose}>
      <h3>Tout le build</h3>
      <p>Un seul fichier avec toutes les étapes. Le Planificateur du jeu sait à quel niveau chaque chose commence et finit.</p>
      <button className="btn principal" disabled={!etapes} onClick={() => setEnvoi({})}>Envoyer toutes les étapes</button>
      <h3>Ou une seule étape</h3>
      <div className="row wrap">
        <select className="input" aria-label="Étape à envoyer" value={choisie?.id || ''} onChange={(e) => setVoulue(e.target.value)}>
          {(etapes || []).map((e) => <option key={e.id} value={e.id}>{e.nom}, niveau {e.niveau}</option>)}
        </select>
        <button className="btn" disabled={!choisie} onClick={() => setEnvoi({ etape: choisie })}>Envoyer cette étape</button>
      </div>
    </Modal>
  );
}

/** Outil local : le fichier est déposé dans le dossier du jeu. Site : il est téléchargé, avec l'endroit où le mettre. */
function EnvoiJeu({ onClose, build, showToast, etape }) {
  const [r, setR] = useState(null); // { fichier, avertissements, place, erreur, contenu }
  useEffect(() => {
    let fini = false;
    (async () => {
      const adresse = `/api/builds/${build.id}/jeu${etape ? `?etape=${encodeURIComponent(etape.id)}` : ''}`;
      const plan = await get(adresse);
      if (WEB) return { ...plan, place: false };
      try {
        return { ...plan, ...(await post(adresse)), place: true };
      } catch (e) {
        return { ...plan, place: false, erreur: e.message };
      }
    })().then((x) => !fini && setR(x), (e) => {
      showToast(e.message, 'error');
      onClose();
    });
    return () => (fini = true);
  }, [build.id]);
  if (!r) return <Modal title="Envoyer dans le jeu" onClose={onClose}><p role="status">Préparation du build…</p></Modal>;
  return (
    <Modal title={r.place ? 'Votre build est dans le jeu' : 'Envoyer dans le jeu'} onClose={onClose}>
      {r.erreur && <p>{r.erreur}</p>}
      {!r.place && (
        <>
          <p>Téléchargez le fichier, puis placez-le dans ce dossier de votre ordinateur :</p>
          <p className="row wrap">
            <code className="chemin">{DOSSIER_JEU}</code>
            <button className="btn small" onClick={() => navigator.clipboard.writeText(`%USERPROFILE%\\${DOSSIER_JEU}`).then(() => showToast("Copié. Collez-le dans la barre d'adresse de l'Explorateur de fichiers."), () => showToast('Copie impossible : sélectionnez le texte et copiez-le à la main.', 'error'))}>Copier</button>
          </p>
        </>
      )}
      <p>En jeu, ouvrez l'arbre passif et choisissez « {build.name}{etape ? `, ${etape.nom}` : ''} » dans le <b>Planificateur de Build</b>. Il vous montre les passifs, les gemmes et l'équipement à viser. Il ne place aucun point à votre place.</p>
      {r.avertissements.length > 0 && (
        <ul className="jeu-notes">
          {r.avertissements.map((a) => <li key={a}>{a}</li>)}
        </ul>
      )}
      <div className="dialog-actions">
        {r.place ? (
          <button className="btn principal" onClick={onClose}>Fermer</button>
        ) : (
          <button className="btn principal" onClick={() => telecharger(r.fichier, r.contenu)}>Télécharger le fichier</button>
        )}
      </div>
    </Modal>
  );
}

export function ExportModal({ onClose, build, showToast }) {
  const [code, setCode] = useState('');
  useEffect(() => {
    get(`/api/builds/${build.id}/pob`).then((r) => setCode(r.code)).catch((e) => showToast(e.message, 'error'));
  }, [build.id]);
  return (
    <Modal title="Exporter vers Path of Building" onClose={onClose}>
      {build.etapes && <p>Chaque étape devient une configuration à son nom, à choisir dans Path of Building.</p>}
      <label className="champ">
        <span>Copiez ce code, puis dans Path of Building PoE2 : <i>Import/Export Build</i>, <i>Import from code</i>.</span>
        <textarea className="input code-box" readOnly value={code} onFocus={(e) => e.target.select()} />
      </label>
      <div className="dialog-actions">
        <button className="btn principal" disabled={!code} onClick={() => navigator.clipboard.writeText(code).then(() => showToast('Code copié.'), () => showToast('Copie impossible : sélectionnez le texte et copiez-le à la main.', 'error'))}>Copier le code</button>
      </div>
    </Modal>
  );
}
