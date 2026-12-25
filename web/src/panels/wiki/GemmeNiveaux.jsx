// Sur la fiche d'une gemme : ce qu'elle fait et coûte à chacun de ses niveaux. Calcul : src/core/gem-niveaux.mjs.
import { useEffect, useState } from 'react';
import { gemmeAuNiveau, niveauPourPersonnage } from '@core/gem-niveaux.mjs';
import { get } from '../../api.js';
import { useLang } from '../../lang.jsx';
import { Lk } from '../../components/Terms.jsx';

let valeurs = null;
let arrivee = null; // un seul téléchargement, à la première gemme ouverte
function useValeurs() {
  const [v, setV] = useState(valeurs);
  useEffect(() => {
    if (v) return;
    let ici = true;
    arrivee ||= get('/data/gem-valeurs.json').then((d) => { valeurs = d; }, (e) => {
      arrivee = null; // la prochaine fiche réessaiera
      throw e;
    });
    arrivee.then(() => ici && setV(valeurs), (e) => console.error('Valeurs des gemmes par niveau introuvables', e));
    return () => { ici = false; };
  }, [v]);
  return v;
}

export default function GemmeNiveaux({ gemme, build }) {
  const v = useValeurs()?.[gemme.id];
  return v ? <Reglette key={gemme.id} v={v} gemme={gemme} build={build} /> : null;
}

function Reglette({ v, gemme, build }) {
  const { lang } = useLang();
  const portee = (build.skills || []).flatMap((s) => s.gems || []).find((g) => g.gemId === gemme.id)?.level;
  const possible = niveauPourPersonnage(v, build.level || 1);
  const depart = Math.min(portee || possible, v.max);
  const [n, setN] = useState(depart);
  const r = gemmeAuNiveau(v, n, lang);
  const borner = (x) => setN(Math.min(v.max, Math.max(1, x)));
  const faits = [
    r.requis != null && ['Niveau de personnage requis', r.requis],
    r.cout.length > 0 && ['Coût', r.cout.join(', ')],
    r.recharge != null && ['Recharge', `${r.recharge} secondes`],
  ].filter(Boolean);
  return (
    <section className="obtention gemme-niveaux">
      <h3>À chaque niveau de la gemme</h3>
      <div className="gemme-niveau">
        <button className="btn carre" aria-label="Un niveau de moins" disabled={n <= 1} onClick={() => borner(n - 1)}>−</button>
        <label>
          <span>Niveau <b>{n}</b><span className="muted"> sur {v.max}</span></span>
          <input type="range" min={1} max={v.max} value={n} onChange={(e) => borner(Number(e.target.value))} />
        </label>
        <button className="btn carre" aria-label="Un niveau de plus" disabled={n >= v.max} onClick={() => borner(n + 1)}>+</button>
      </div>
      {n === depart && <p className="small muted">{portee ? 'Son niveau dans le build ouvert.' : `Le plus haut pour un personnage de niveau ${build.level || 1}, comme le build ouvert.`}</p>}
      <dl className="gemme-faits">
        {faits.map(([nom, valeur]) => <div key={nom}><dt>{nom}</dt><dd>{valeur}</dd></div>)}
      </dl>
      {r.blocs.map((b) => (
        <div key={b.titre || ''} className="gemme-lignes">
          {b.titre && <h4>{b.titre}</h4>}
          {b.lignes.map((l) => <p key={l}><Lk>{l}</Lk></p>)}
        </div>
      ))}
      <p className="small muted">Seulement ce qui change d'un niveau à l'autre, sans Qualité ni bonus du personnage.</p>
    </section>
  );
}
