// Les valeurs du personnage dans le bandeau : dégâts, réserves et Résistances, avec l'écart de ce qu'on pointe (ou de ce qu'on
// vient de changer) sous chaque chiffre. Dans un labo, l'écart avec son build y reste. La place de l'écart est réservée : rien ne bouge.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ecarts as comparer, LIGNE_PAR_ID, nombre, RESISTANCES_FICHE, texteValeur } from '@core/calc/fiche.mjs';
import { ecartDegats, unite } from '@core/calc/fiche-degats.mjs';
import { useApercu, useCalcul } from '../calcul.js';
import { useDegats } from '../degats.js';
import { useEnsemble } from '../ensemble.js';
import { cleBuild } from '@core/etapes.mjs';
import { useComparer } from './Ecarts.jsx';

const DUREE = 5000; // un changement qu'on vient de faire reste annoncé quelques secondes
const RESERVES = ['Life', 'EnergyShield', 'Mana'].map((id) => LIGNE_PAR_ID.get(id));
const COURT = { Life: 'Vie', EnergyShield: 'Bouclier', Mana: 'Mana' };
const TON = { 1: 'gain', 0: '', '-1': 'perte' };

/** Écarts à montrer : le changement qui vient d'être fait, puis ce qu'on pointe. */
function useEcarts(build, stats, degats) {
  const apercu = useApercu();
  const cle = cleBuild(build); // une autre étape n'est pas un changement qu'on vient de faire
  const avant = useRef({ id: cle, stats, degats });
  const dernierPointe = useRef(null);
  const [recents, setRecents] = useState(null);
  useEffect(() => {
    const p = avant.current;
    avant.current = { id: cle, stats, degats };
    if (p.id !== cle) return setRecents(null);
    // le même build revient parfois deux fois (réponse, puis temps réel) : sans écart, on garde l'annonce en cours
    const liste = p.stats && stats && p.stats !== stats ? comparer(p.stats, stats) : [];
    // une autre aptitude ou d'autres conditions : le chiffre change sans que le build y soit pour rien
    if (p.degats && degats && p.degats.sujet === degats.sujet) liste.unshift(...[ecartDegats(p.degats.valeur, degats.valeur)].filter(Boolean));
    if (liste.length) setRecents({ liste });
  }, [cle, stats, degats]);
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

/** avant : dans un labo, le build auquel il se compare ; null ailleurs */
export default function Valeurs({ build, expliquer, avant = null, resume = false }) {
  const calcul = useCalcul();
  const { ensemble } = useEnsemble();
  const stats = calcul?.stats(build, ensemble) || null;
  const suivi = useDegats();
  const d = !resume && suivi?.de(build);
  const [valeurDegats, parSeconde] = [d?.valeur || 0, d?.parSeconde !== false];
  const sujet = suivi && `${suivi.cle}|${parSeconde}|${JSON.stringify(suivi.reglages)}`;
  const degats = useMemo(() => (d ? { valeur: valeurDegats, sujet } : null), [!d, valeurDegats, sujet]);
  const { liste: passagers, recents } = useEcarts(build, stats, degats);
  const comparerA = useComparer();
  const duLabo = useMemo(() => (avant && comparerA && comparerA(avant, build, ensemble)) || null, [comparerA, avant, build, ensemble]);
  const liste = duLabo && (recents || !passagers.length) ? duLabo : passagers;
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
        {e && <span className={`valeur-ecart ${TON[e.sens]}`}>{ligne.id === 'degats' ? e.pourcent || e.texte : e.texte}</span>}
      </button>
    );
  };
  return (
    <div className="valeurs" role="group" aria-label="Valeurs du personnage">
      {degats && (
        <>
          {valeur({ id: 'degats' }, 'Dégâts', nombre(valeurDegats), `${suivi.nomDe(suivi.suivie)}, dégâts théoriques ${unite(d)}`)}
          <span className="valeurs-trait" />
        </>
      )}
      {RESERVES.filter((l) => l.id !== 'EnergyShield' || stats.EnergyShield > 0 || ecartDe('EnergyShield')).map((l) => valeur(l, COURT[l.id], texteValeur(l, stats), l.libelle))}
      <span className="valeurs-trait" />
      {RESISTANCES_FICHE.map((l) => valeur(l, l.court, texteValeur(l, { ...stats, [l.total]: stats[l.id] }), `${l.libelle} ${texteValeur(l, stats)}`))}
      {/* le changement fait est dit aux lecteurs d'écran ; les aperçus au survol, non */}
      <span className="cache-lecteur" role="status">{recents?.filter((e) => e.principale).map((e) => `${e.texte} ${e.libelle}`).join(', ')}</span>
    </div>
  );
}
