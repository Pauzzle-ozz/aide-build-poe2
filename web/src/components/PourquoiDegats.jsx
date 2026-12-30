// « Pourquoi ce chiffre ? » : un bouton à côté des dégâts d'une aptitude, et la fenêtre qui les explique. D'abord quelques
// phrases, puis au choix tout ce qui agit dessus (mesuré pour de vrai : le même calcul, refait sans lui) ou le calcul étape par étape.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from './Window.jsx';
import Markdown from './Markdown.jsx';
import { chemin } from './Sources.jsx';
import { Etapes, Gain, PETIT } from './FicheDegats.jsx';
import { texteGain } from '@core/calc/fiche-degats.mjs';
import { acteurs, apport, FAMILLES, raconter } from '@core/calc/pourquoi.mjs';
import { useCalcul } from '../calcul.js';
import { useParTranches } from '../degats.js';
import { useLang } from '../lang.jsx';

const PREMIERS = 5; // par famille ; le reste se déplie

/** @param voir { montrer, voirObjet, voirAptitude } : mener à un passif, un objet ou une gemme */
export default function PourquoiDegats({ fiche, nom, build, options, voir }) {
  const [ouvert, setOuvert] = useState(false);
  if (!fiche.etapes.length) return null;
  return (
    <>
      <button className="btn small" onClick={() => setOuvert(true)}>Pourquoi ce chiffre ?</button>
      {ouvert && createPortal(<Fenetre fiche={fiche} nom={nom} build={build} options={options} voir={voir} fermer={() => setOuvert(false)} />, document.body)}
    </>
  );
}

function Fenetre({ fiche, nom, build, options, voir, fermer }) {
  const [vue, setVue] = useState('agit');
  const texte = useMemo(() => raconter(fiche).join('\n\n'), [fiche]);
  const ref = useRef(null);
  useEffect(() => {
    const avant = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (avant?.isConnected) avant.focus?.({ preventScroll: true });
    };
  }, []);
  // aller voir un passif, un objet ou une gemme ferme la fenêtre
  const pages = Object.fromEntries(Object.entries(voir).map(([k, f]) => [k, typeof f !== 'function' ? f : (...a) => {
    fermer();
    f(...a);
  }]));
  return (
    <Modal title={`Pourquoi ${fiche.chiffre.texte} Dégâts ${fiche.chiffre.unite} ?`} onClose={fermer}>
      <div className="pourquoi degats-fiche" ref={ref} tabIndex={-1}>
        <p className="muted">{nom}, contre {fiche.contre}</p>
        <Markdown text={texte} />
        <div className="segments" role="radiogroup" aria-label="Que voulez-vous voir ?">
          {[['agit', 'Ce qui agit dessus'], ['etapes', 'Étape par étape']].map(([v, mot]) => <button key={v} role="radio" aria-checked={vue === v} onClick={() => setVue(v)}>{mot}</button>)}
        </div>
        {vue === 'agit' ? <CeQuiAgit fiche={fiche} build={build} options={options} pages={pages} /> : <Etapes fiche={fiche} {...pages} build={build} />}
      </div>
    </Modal>
  );
}

const compte = (x) => !!x && (x.indispensable || Math.abs(x.g) >= PETIT);
const poids = (x) => (x.indispensable ? Infinity : Math.abs(x.g));

/** Chaque soutien, objet, passif, aptitude ou condition qui change le chiffre, rangé par famille, le plus fort d'abord. */
function CeQuiAgit({ fiche, build, options, pages }) {
  const { raw, table } = useCalcul();
  const { lang } = useLang();
  const liste = useMemo(() => acteurs(fiche, build, raw, { reglages: options.reglages, lang }), [fiche, build, raw, options, lang]);
  const taches = useMemo(() => {
    const vus = new Map(); // ce que chacun apporte, gardé pour les totaux
    return [
      ...liste.map((a) => ({ cle: a.cle, faire: () => {
        const x = apport(fiche, build, raw, table, a, options);
        vus.set(a.cle, x);
        return x;
      } })),
      ...FAMILLES.map(({ id }) => ({ cle: id, faire: () => {
        const siens = liste.filter((a) => a.famille === id && !a.apart && compte(vus.get(a.cle)) && !vus.get(a.cle).indispensable);
        return siens.length > 1 ? apport(fiche, build, raw, table, siens, options, false) : null;
      } })),
    ];
  }, [liste, fiche, build, raw, table, options]);
  const { mesures } = useParTranches(taches, fiche.cle);
  const familles = FAMILLES.map((f) => ({
    ...f, total: mesures.get(f.id), lignes: liste.filter((a) => a.famille === f.id && compte(mesures.get(a.cle))).map((a) => ({ a, x: mesures.get(a.cle) })).sort((p, q) => poids(q.x) - poids(p.x) || 0),
  })).filter((f) => f.lignes.length);
  const max = Math.max(...familles.flatMap((f) => f.lignes.filter(({ a, x }) => !a.apart && !x.indispensable).map(({ x }) => poids(x))), PETIT);
  if (!mesures.size) return <p className="muted" role="status">Calcul de ce que chacun apporte…</p>;
  return (
    <>
      <p className="muted">Ce que chacun apporte : le même calcul, refait sans lui. Les effets se multiplient entre eux, donc ces parts ne s'additionnent pas. Cliquez sur une ligne pour aller la voir.</p>
      {!familles.length && <p>Rien d'autre dans votre build ne change ce chiffre.</p>}
      {familles.map((f) => <Famille key={f.id} {...f} max={max} pages={pages} build={build} />)}
    </>
  );
}

function Famille({ titre, total, lignes, max, pages, build }) {
  const [tout, setTout] = useState(false);
  const vues = tout ? lignes : lignes.slice(0, PREMIERS);
  const reste = lignes.length - vues.length;
  return (
    <section>
      <h3><span>{titre}</span>{total && !total.indispensable && <span className="pourquoi-total">réunis <Gain g={total.g} /></span>}</h3>
      <ul className="pourquoi-liste">
        {vues.map(({ a, x }) => {
          const [mot, aller] = chemin(a, { ...pages, build });
          const par = x.indispensable ? [] : x.etapes.filter((e) => e.gain == null || Math.abs(e.gain) >= PETIT).slice(0, 3);
          const contenu = (
            <>
              <span className="pourquoi-nom">{a.nom}{a.ids?.length > 1 && <span className="muted"> ×{a.ids.length}</span>}{a.precision && <span className="muted"> {a.precision}</span>}</span>
              {x.indispensable ? <b className="degats-gain gain">indispensable</b> : <Gain g={x.g} />}
              {(x.indispensable || par.length > 0) && <span className="pourquoi-par">{x.indispensable ? "Sans cela, l'aptitude ne marche plus, ou plus de la même façon" : <>Agit sur : {par.map((e) => `${e.titre} ${e.gain == null ? `${e.avant} → ${e.apres}` : texteGain(e.gain)}`).join(', ')}</>}</span>}
              {!x.indispensable && <span className={`degats-barre ${x.g < 0 ? 'perte' : ''}`} aria-hidden="true"><i style={{ width: `${Math.min(100, (poids(x) / max) * 100)}%` }} /></span>}
            </>
          );
          return <li key={a.cle}>{aller ? <button onClick={aller} title={mot}>{contenu}</button> : <div>{contenu}</div>}</li>;
        })}
      </ul>
      {reste > 0 && <button className="btn ghost small" onClick={() => setTout(true)}>Voir {reste > 1 ? `les ${reste} autres` : "l'autre"}</button>}
    </section>
  );
}
