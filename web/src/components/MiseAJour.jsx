// Fenêtre « Mettre à jour » d'un personnage importé : Path of Building s'ouvre, on y demande le personnage, et son build se met à jour ici tout seul.
import { useEffect, useRef, useState } from 'react';
import { plusRecent, sourceDe } from '@core/echanges.mjs';
import { WEB } from '../api.js';
import { ouvrirPob, useSurveillance } from '../pob-lien.js';
import { ClicsPob, Dossier, ilYA, OuvrirPob, Retour } from './RecevoirPob.jsx';
import { Modal } from './Window.jsx';

export default function MiseAJour({ graph, maj, showToast }) {
  const { cible, source } = maj.fenetre;
  const [ouverture, setOuverture] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const [autre, setAutre] = useState(null); // un autre personnage est arrivé
  const faire = (f) => async (...a) => {
    setOccupe(true);
    try {
      return await f(...a);
    } finally {
      setOccupe(false);
    }
  };
  const prendre = faire((b) => maj.prendre(b, cible));
  const [etat, relire] = useSurveillance(graph, (b) => {
    if (!plusRecent(b, cible.pob)) return;
    if (sourceDe([b], cible.pob, { large: true })) return prendre(b);
    setAutre(b);
  });

  const ouvrir = async () => {
    setOuverture('occupe');
    try {
      setOuverture(await ouvrirPob());
    } catch (e) {
      setOuverture('absent');
      showToast(e.message, 'error');
    }
  };
  // l'outil de l'ordinateur ouvre le programme lui-même ; un site doit attendre un clic
  const lance = useRef(false);
  useEffect(() => {
    if (WEB || lance.current) return;
    lance.current = true;
    ouvrir();
  }, []);

  const neuf = plusRecent(source, cible.pob);
  const direct = !WEB && etat?.installe !== false;
  const aRelier = etat?.acces === 'choisir' || etat?.acces === 'demander'; // site : sans ce dossier, rien ne peut arriver
  const qui = autre && [graph.ascById[autre.ascendance]?.name || graph.classById[autre.classe]?.name, `niveau ${autre.niveau}`].filter(Boolean).join(', ');
  return (
    <Modal title={`Mettre à jour « ${cible.name} »`} onClose={maj.fermer}>
      <div className="maj">
        {neuf && (
          <div className="maj-connu">
            <p>Path of Building a déjà une version plus récente, reçue <b>{ilYA(source.modifieLe)}</b>.</p>
            <button className="btn" disabled={occupe} onClick={() => prendre(source)}>Prendre celle-ci</button>
          </div>
        )}
        <p>Path of Exile donne votre personnage à Path of Building, pas directement à cet outil. Pour l'avoir tel qu'il est maintenant :</p>
        {(aRelier || etat?.douteux) && <Dossier etat={etat} relire={relire} showToast={showToast} />}
        <OuvrirPob etat={etat} ouverture={ouverture} ouvrir={ouvrir} principal={!ouverture && !aRelier} />
        <ClicsPob direct={direct} code={etat?.acces === 'impossible'} dejaVenu />
        {!aRelier && <Retour etat={etat} direct={direct} relire={relire} occupe={occupe} importerCode={faire((code) => maj.prendreCode(code, cible))} showToast={showToast} attente="On attend votre personnage. Ce build se mettra à jour tout seul." />}
        {source && !neuf && !autre && !occupe && <p className="muted">Dernière version reçue : {ilYA(source.modifieLe)}. <button className="lien" onClick={() => prendre(source)}>La reprendre</button></p>}
        {autre && !occupe && <p role="alert" className="maj-autre">Path of Building vient de recevoir un autre personnage ({qui}) : ce build n'a pas changé. Choisissez le bon dans sa liste, ou importez l'autre depuis « Mes builds ».</p>}
      </div>
    </Modal>
  );
}
