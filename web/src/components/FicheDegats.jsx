// Les morceaux d'une fiche de dégâts, communs aux pages Dégâts et Gemmes : le chiffre, d'où il vient étape par étape, ce que les
// Touches provoquent, ce qui aiderait le plus, et ce que le calcul suppose (l'ennemi, les conditions).
import { useMemo, useState } from 'react';
import ChampNombre from './ChampNombre.jsx';
import GroupeSources from './Sources.jsx';
import { insecables } from './Markdown.jsx';
import { nombre } from '@core/calc/fiche.mjs';
import { essaisAide, gain, hypotheses, mesurer, texteGain } from '@core/calc/fiche-degats.mjs';
import { changerCompteur, changerCondition, COMPTEURS, ENNEMIS, niveauEnnemi, NIVEAU_ENNEMI_MAX, REGLAGES_DEPART } from '@core/calc/hypotheses.mjs';
import { useCalcul } from '../calcul.js';
import { useDegats, useParTranches } from '../degats.js';
import { useLang } from '../lang.jsx';

export const PETIT = 0.05; // en % : en dessous, on dit « aucun effet »
export const Gain = ({ g }) => (g == null ? null : <b className={`degats-gain ${g >= PETIT ? 'gain' : g <= -PETIT ? 'perte' : ''}`}>{texteGain(g)}</b>);
const majuscule = (t) => t[0].toUpperCase() + t.slice(1);

/** Le chiffre, contre qui, et les faits qui le résument (une Touche, la vitesse, le coût…). pourquoi : le bouton qui l'explique ; children : sous le chiffre. */
export function ChiffreDegats({ fiche, ensemble, pourquoi, children }) {
  return (
    <>
      <p className="degats-chiffre"><b>{fiche.chiffre.texte}</b> <span>Dégâts {fiche.chiffre.unite}, <em>valeur théorique</em></span> {pourquoi}</p>
      <p className="muted">{majuscule(`contre ${fiche.contre}`)}{ensemble && `, avec l'Ensemble d'armes n°${ensemble}`}</p>
      {children}
      <dl className="degats-faits">{fiche.faits.map((f) => <div key={f.id}><dt>{f.nom}</dt><dd>{f.texte}</dd></div>)}</dl>
      <Types types={fiche.types} />
    </>
  );
}

/** Ce que le chiffre laisse de côté. */
export function NonComptes({ fiche }) {
  if (!fiche.nonComptes.length) return null;
  return (
    <section>
      <h2>Pas compté dans ce chiffre</h2>
      <ul className="degats-manques">{fiche.nonComptes.map((t) => <li key={t}>{insecables(t)}</li>)}</ul>
    </section>
  );
}

/** Part de chaque type de dégâts dans une Touche. */
function Types({ types }) {
  if (!types.length) return null;
  return (
    <div className="degats-types">
      <div className="degats-types-barre" aria-hidden="true">{types.map((t) => <i key={t.type} className={`ton-${t.ton}`} style={{ flexGrow: t.part }} title={`${t.degats} : ${nombre(t.part * 100)} %`} />)}</div>
      <ul>{types.map((t) => <li key={t.type}><i className={`ton-${t.ton}`} aria-hidden="true" />{t.degats} {nombre(t.part * 100)} %</li>)}</ul>
    </div>
  );
}

/** Ce que les Touches infligent en plus : altérations, et jauges qui se remplissent. Une ligne s'ouvre sur ce qui agit sur elle. */
export function Alterations({ alterations: { liste, faibles }, ...voir }) {
  const [ouverte, setOuverte] = useState(null);
  if (!liste.length) return null;
  return (
    <section>
      <h2>Ce que vos Touches provoquent</h2>
      <ul className="degats-alterations">
        {liste.map((a) => {
          const on = ouverte === a.id;
          return (
            <li key={a.id} className={on ? 'on' : ''}>
              <button className="degats-alteration" aria-expanded={on} onClick={() => setOuverte(on ? null : a.id)}>
                <span className={a.ton ? `ton-${a.ton}` : ''}>{a.nom}</span>
                <span className="degats-alteration-texte">{majuscule(a.texte)}</span>
                <span className="muted">{a.jauge ? '' : a.chance >= 99.95 ? 'à chaque Touche' : `${nombre(a.chance, 1)} % des Touches`}</span>
              </button>
              {on && (
                <div className="degats-etape-detail provenance">
                  {a.notes.map((n) => <p key={n}>{insecables(n)}</p>)}
                  {a.groupes.map((g) => <GroupeSources key={g.titre} groupe={g} {...voir} />)}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {faibles.length > 0 && <p className="muted">Trop faible contre cet Ennemi pour compter : {faibles.join(', ')}.</p>}
    </section>
  );
}

/** « D'où ça vient » : la valeur après chaque étape ; une étape s'ouvre sur ce qui agit sur elle. */
export function Etapes({ fiche, ...voir }) {
  const [ouverte, setOuverte] = useState(null);
  const { etapes } = fiche;
  const max = Math.max(...etapes.map((e) => e.valeur));
  return (
    <section>
      <h2>D'où ça vient</h2>
      <p className="muted">Le calcul part de la base, puis chaque étape multiplie le résultat (×) ou s'y ajoute (+). Cliquez sur une étape pour voir ce qui y participe.</p>
      <ol className="degats-etapes">
        {etapes.map((e, i) => {
          const on = ouverte === e.id;
          const avant = etapes[i - 1];
          return (
            <li key={e.id} className={on ? 'on' : ''}>
              <button className="degats-etape" aria-expanded={on} onClick={() => setOuverte(on ? null : e.id)}>
                <span className="degats-etape-titre">{e.titre}{e.resume && <span className="muted">{e.resume}</span>}</span>
                <span className="degats-etape-facteur">{i > 0 && e.texte}</span>
                <b className="degats-etape-valeur">{nombre(e.valeur)}</b>
                <span className="degats-barre" aria-hidden="true"><i style={{ width: `${(e.valeur / max) * 100}%` }} /></span>
              </button>
              {on && (
                <div className="degats-etape-detail provenance">
                  {e.notes.map((n) => <p key={n}>{insecables(n)}</p>)}
                  {e.groupes.map((g) => <GroupeSources key={g.titre} groupe={g} {...voir} />)}
                  {!e.notes.length && !e.groupes.length && <p className="muted">Rien dans votre build ne joue sur cette étape.</p>}
                  {avant && <p className="provenance-calcul"><span className="muted">Calcul :</span> {nombre(avant.valeur, avant.valeur < 100 ? 1 : 0)} {e.texte} = {nombre(e.valeur, e.valeur < 100 ? 1 : 0)}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** « Ce qui aiderait le plus » : le même calcul, relancé avec un petit bonus de chaque sorte. voirAptitude : mène à ses soutiens (facultatif). */
export function Aide({ fiche, build, options, voirAptitude }) {
  const { raw, table } = useCalcul();
  const taches = useMemo(() => essaisAide(fiche, build).map((x) => ({ cle: x.id, faire: () => ({ texte: x.texte, g: gain(fiche.chiffre.valeur, mesurer(x.build || build, raw, table, fiche.cle, { ...options, mods: x.mods })) }) })), [fiche, build, options, raw, table]);
  const { mesures } = useParTranches(taches, fiche.cle);
  const lignes = [...mesures].map(([id, x]) => ({ id, ...x })).filter((x) => x.g >= PETIT).sort((a, b) => b.g - a.g);
  const max = lignes[0]?.g;
  const groupe = build.skills.find((s) => s.id === fiche.cle.split('|')[0]);
  return (
    <section>
      <h2>Ce qui aiderait le plus</h2>
      <p className="muted">Ce que vous gagneriez avec chacun de ces bonus, tout le reste étant égal. Cherchez les premiers sur vos passifs et vos objets.</p>
      {!lignes.length && <p className="muted" role="status">{mesures.size ? 'Aucun de ces bonus ne change le chiffre.' : 'Calcul…'}</p>}
      <ol className="degats-aide">
        {lignes.map((x) => (
          <li key={x.id}>
            <span>{x.texte}</span>
            <Gain g={x.g} />
            <span className="degats-barre" aria-hidden="true"><i style={{ width: `${(x.g / max) * 100}%` }} /></span>
          </li>
        ))}
      </ol>
      {groupe && voirAptitude && <button className="btn" onClick={() => voirAptitude(groupe.id)}>Comparer les soutiens possibles</button>}
    </section>
  );
}

function Reglage({ h, g, regler, reglages }) {
  const effet = <Gain g={g} />;
  if (h.genre === 'condition' || h.genre === 'aptitude') {
    return (
      <label className="degats-reglage">
        <input type="checkbox" checked={h.actif} onChange={() => regler(h.genre === 'condition' ? changerCondition(reglages, h.cle, !h.actif) : h.essai)} />
        <span>{h.texte}</span>
        {effet}
      </label>
    );
  }
  const changer = (n) => regler(h.genre === 'phases' ? { ...reglages, phases: { ...reglages.phases, [h.cle]: n } } : changerCompteur(reglages, h.cle, n));
  // le gain compare la valeur en place à une autre : on dit laquelle
  const autre = h.genre === 'phases' ? h.essai.phases[h.cle] : h.essai.compteurs[h.cle] ?? COMPTEURS[h.cle].depart ?? 0;
  return (
    <label className="degats-reglage compteur">
      <span>{h.texte}</span>
      {g != null && <span className="degats-gain">{effet} <span className="muted">{h.valeur > h.min ? `au lieu de ${nombre(autre)}` : `avec ${nombre(autre)}`}</span></span>}
      <span className="degats-curseur">
        <input type="range" min={h.min} max={h.max} step={h.pas || 1} value={h.valeur} onChange={(e) => changer(Number(e.target.value))} />
        <output>{nombre(h.valeur)} <span className="muted">sur {nombre(h.max)}</span></output>
      </span>
    </label>
  );
}

const estRegle = (r) => r.ennemi !== REGLAGES_DEPART.ennemi || r.niveau || r.sansEffets.length > 0 || [r.conditions, r.compteurs, r.phases].some((x) => Object.keys(x).length > 0);

/** Ce que le calcul suppose. Seul ce qui change le chiffre est proposé ; ce dont votre build parle vient d'abord. */
export function Hypotheses({ fiche, build, options, mobile }) {
  const { raw, table } = useCalcul();
  const { lang } = useLang();
  const { reglages, regler } = useDegats();
  const liste = useMemo(() => hypotheses(fiche, reglages, { lang }), [fiche, reglages, lang]);
  // ce qui est en place : ce qu'il apporte ; le reste : ce qu'il apporterait
  const taches = useMemo(() => liste.map((h) => ({
    cle: h.genre + h.cle,
    faire: () => {
      const [actuel, essai] = [fiche.chiffre.valeur, mesurer(build, raw, table, fiche.cle, { ...options, reglages: h.essai })];
      return h.actif ?? h.valeur > h.min ? gain(essai, actuel) : gain(actuel, essai);
    },
  })), [liste, build, raw, table, fiche, options]);
  const { mesures } = useParTranches(taches, fiche.cle);
  const lignes = liste
    .map((h) => ({ h, g: mesures.get(h.genre + h.cle), regle: h.genre === 'condition' ? h.cle in reglages.conditions : h.genre === 'compteur' && h.cle in reglages.compteurs }))
    .filter((x) => x.regle || Math.abs(x.g ?? 0) >= PETIT);
  const montrer = (l) => l.map(({ h, g }) => <Reglage key={h.genre + h.cle} h={h} g={g} regler={regler} reglages={reglages} />);
  const autresAptitudes = lignes.filter((x) => x.h.genre === 'aptitude');
  const vos = lignes.filter((x) => x.h.genre !== 'aptitude' && (x.h.duBuild || x.regle));
  const autres = lignes.filter((x) => x.h.genre !== 'aptitude' && !x.h.duBuild && !x.regle);
  const nb = lignes.filter((x) => x.regle).length;
  const conditions = (
    <>
      {!mesures.size && liste.length > 0 && <p className="muted" role="status">Recherche des conditions qui comptent…</p>}
      {vos.length > 0 && (
        <>
          <h3>Vos conditions</h3>
          <p className="muted">Votre build en parle, et elles changent le chiffre. Cochez celles que vous remplissez en combat.</p>
          {montrer(vos)}
        </>
      )}
      {autresAptitudes.length > 0 && (
        <>
          <h3>Vos autres aptitudes</h3>
          <p className="muted">Leurs effets sont comptés comme actifs.</p>
          {montrer(autresAptitudes)}
        </>
      )}
      {autres.length > 0 && (
        <details>
          <summary>Autres situations qui changeraient le chiffre ({autres.length})</summary>
          {montrer(autres)}
        </details>
      )}
      {estRegle(reglages) && <button className="btn ghost small" onClick={() => regler(REGLAGES_DEPART)}>Tout remettre au départ</button>}
    </>
  );
  return (
    <aside className="degats-hypotheses" aria-label="Ce que le calcul suppose">
      <h2>Ce que le calcul suppose</h2>
      <div className="degats-ennemi">
        <label>Contre <select className="input" value={reglages.ennemi} onChange={(e) => regler({ ...reglages, ennemi: e.target.value, niveau: null })}>{ENNEMIS.map((e) => <option key={e.id} value={e.id}>{e.contre}</option>)}</select></label>
        <label>de niveau <ChampNombre value={niveauEnnemi(reglages, build.level)} min={1} max={NIVEAU_ENNEMI_MAX} aria-label="Niveau de l'ennemi" onChange={(niveau) => regler({ ...reglages, niveau })} /></label>
      </div>
      {mobile ? <details className="degats-conditions"><summary>Modifier les conditions{nb > 0 && ` (${nb} en place)`}</summary>{conditions}</details> : conditions}
    </aside>
  );
}
