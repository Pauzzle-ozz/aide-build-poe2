// Les valeurs du personnage dans le bandeau : réserves et Résistances, avec l'écart de ce qu'on pointe (ou de ce qu'on
// vient de changer) sous chaque chiffre. La place de l'écart est réservée : rien ne bouge quand il apparaît.
import { useEffect, useRef, useState } from 'react';
import { ecarts as comparer, LIGNE_PAR_ID, RESISTANCES_FICHE, texteValeur } from '@core/calc/fiche.mjs';
import { useApercu, useCalcul } from '../calcul.js';
import { useEnsemble } from '../ensemble.js';

const DUREE = 5000; // un changement qu'on vient de faire reste annoncé quelques secondes
const RESERVES = ['Life', 'EnergyShield', 'Mana'].map((id) => LIGNE_PAR_ID.get(id));
const COURT = { Life: 'Vie', EnergyShield: 'Bouclier', Mana: 'Mana' };
const TON = { 1: 'gain', 0: '', '-1': 'perte' };

/** Écarts à montrer : le changement qui vient d'être fait, puis ce qu'on pointe. */
function useEcarts(build, stats) {
  const apercu = useApercu();
  const avant = useRef({ id: build.id, stats });
  const dernierPointe = useRef(null);
  const [recents, setRecents] = useState(null);
  useEffect(() => {
    const p = avant.current;
    avant.current = { id: build.id, stats };
    if (p.id !== build.id) return setRecents(null);
    // le même build revient parfois deux fois (réponse, puis temps réel) : sans écart, on garde l'annonce en cours
    const liste = p.stats && stats && p.stats !== stats ? comparer(p.stats, stats) : [];
    if (liste.length) setRecents({ liste });
  }, [build.id, stats]);
  useEffect(() => {
    if (!recents) return;
    const t = setTimeout(() => setRecents(null), DUREE);
    return () => clearTimeout(t);
  }, [recents]);
  // on pointe autre chose : son aperçu prend la place (le passif qu'on vient de prendre, lui, ne chasse pas son annonce)
  useEffect(() => {
    if (!apercu || apercu.cle === dernierPointe.current) return;
    dernierPointe.current = apercu.cle;
    setRecents(null);
  }, [apercu]);
  return { liste: recents?.liste || apercu?.ecarts || [], recents: recents?.liste };
}

export default function Valeurs({ build, expliquer, resume = false }) {
  const calcul = useCalcul();
  const { ensemble } = useEnsemble();
  const stats = calcul?.stats(build, ensemble) || null;
  const { liste, recents } = useEcarts(build, stats);
  if (!stats) return null;
  const ecartDe = (id) => liste.find((e) => e.id === id);
  if (resume) {
    const e = ecartDe('Life');
    return (
      <>
        Vie {texteValeur(LIGNE_PAR_ID.get('Life'), stats)}{e && <b className={TON[e.sens]}> {e.texte}</b>},{' '}
      </>
    );
  }
  const valeur = (ligne, mot, texte, titre) => {
    const e = ecartDe(ligne.id);
    return (
      <button key={ligne.id} className={`valeur ${ligne.ton ? `ton-${ligne.ton}` : ''}`} onClick={() => expliquer(ligne.id)} title={`${titre} : voir d'où ça vient`}>
        <span className="valeur-mot">{mot}</span>
        <b>{texte}</b>
        {e && <span className={`valeur-ecart ${TON[e.sens]}`}>{e.texte}</span>}
      </button>
    );
  };
  return (
    <div className="valeurs" role="group" aria-label="Valeurs du personnage">
      {RESERVES.filter((l) => l.id !== 'EnergyShield' || stats.EnergyShield > 0 || ecartDe('EnergyShield')).map((l) => valeur(l, COURT[l.id], texteValeur(l, stats), l.libelle))}
      <span className="valeurs-trait" />
      {RESISTANCES_FICHE.map((l) => valeur(l, l.court, texteValeur(l, { ...stats, [l.total]: stats[l.id] }), `${l.libelle} ${texteValeur(l, stats)}`))}
      {/* le changement fait est dit aux lecteurs d'écran ; les aperçus au survol, non */}
      <span className="cache-lecteur" role="status">{recents?.filter((e) => e.principale).map((e) => `${e.texte} ${e.libelle}`).join(', ')}</span>
    </div>
  );
}
