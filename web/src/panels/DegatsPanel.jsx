// Page « Dégâts » : combien l'aptitude inflige (chiffre théorique), d'où ça vient étape par étape, ce qui aiderait le plus,
// et à côté ce que le calcul suppose : l'ennemi, les conditions, les effets des autres aptitudes. Tout se change ici.
import { Fragment, useMemo, useState } from 'react';
import Page, { Vide } from '../components/Page.jsx';
import ChampNombre from '../components/ChampNombre.jsx';
import GroupeSources from '../components/Sources.jsx';
import { insecables } from '../components/Markdown.jsx';
import { GemIcon } from './SkillsPanel.jsx';
import { nombre } from '@core/calc/fiche.mjs';
import { comparerFiches, essaisAide, gain, hypotheses, mesurer, texteGain, unite } from '@core/calc/fiche-degats.mjs';
import { changerCompteur, changerCondition, COMPTEURS, ENNEMIS, niveauEnnemi, NIVEAU_ENNEMI_MAX, REGLAGES_DEPART } from '@core/calc/hypotheses.mjs';
import { useCalcul } from '../calcul.js';
import { useDegats, useParTranches } from '../degats.js';
import { useLang } from '../lang.jsx';
import { useEcran, useIsMobile } from '../mobile.js';

const PETIT = 0.05; // en % : en dessous, on dit « aucun effet »
const Gain = ({ g }) => (g == null ? null : <b className={`degats-gain ${g >= PETIT ? 'gain' : g <= -PETIT ? 'perte' : ''}`}>{texteGain(g)}</b>);
const majuscule = (t) => t[0].toUpperCase() + t.slice(1);

/** Les aptitudes du build et leurs dégâts ; en choisir une change toute la page, et le chiffre du bandeau. */
function ListeAptitudes({ build, gemsById }) {
  const etroit = useEcran('(max-width: 1340px)'); // pas de place pour une colonne : une liste à dérouler
  const calcul = useCalcul();
  const d = useDegats();
  const taches = useMemo(() => d.liste.map((c) => ({ cle: c.cle, faire: () => calcul.degats(build, c.cle, d.options) })), [d.liste, calcul, build, d.options]);
  const { mesures } = useParTranches(taches, build.id);
  const chiffre = (c) => {
    const m = mesures.get(c.cle);
    if (c.impossible) return c.inconnue ? 'pas calculé' : 'inutilisable';
    return m ? `${nombre(m.valeur)}${m.parSeconde && !m.nombre ? '' : ` ${unite(m).replace(/^par seconde(, | et )?/, '')}`}` : '…';
  };
  // ce qui n'inflige rien (une Malédiction, une posture…) n'a pas sa place ici
  const vues = d.liste.filter((c) => c.cle === d.cle || c.impossible || !mesures.has(c.cle) || mesures.get(c.cle)?.valeur > 0);
  if (etroit) {
    return (
      <select className="input degats-choix" aria-label="Aptitude" value={d.cle || ''} onChange={(e) => d.choisir(e.target.value)}>
        {!d.cle && <option value="">Choisir une aptitude</option>}
        {vues.map((c) => <option key={c.cle} value={c.cle}>{d.nomDe(c)} : {chiffre(c)}</option>)}
      </select>
    );
  }
  return (
    <div className="degats-aptitudes" role="group" aria-label="Aptitudes">
      {vues.map((c, i) => {
        const suite = c.partie && vues[i - 1]?.groupe === c.groupe && vues[i - 1].nom === c.nom;
        return (
          <button key={c.cle} className={`ligne-aptitude ${c.cle === d.cle ? 'on' : ''} ${c.impossible ? 'off' : ''}`} aria-pressed={c.cle === d.cle} title={c.impossible || undefined} onClick={() => d.choisir(c.cle)}>
            {suite ? <span className="degats-suite" aria-hidden="true" /> : <GemIcon gem={gemsById.get(c.gemme)} />}
            <span className="ligne-aptitude-texte">
              {!suite && <span className={`gem-${gemsById.get(c.gemme)?.color || 'none'}`}>{c.nom}</span>}
              {c.partie && <span className="muted ligne-aptitude-sous">{c.partie}</span>}
              <span className="degats-liste-chiffre">{chiffre(c)}</span>
            </span>
          </button>
        );
      })}
    </div>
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
function Alterations({ alterations: { liste, faibles }, ...voir }) {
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
function Etapes({ fiche, ...voir }) {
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

/** « Ce qui aiderait le plus » : le même calcul, relancé avec un petit bonus de chaque sorte. */
function Aide({ fiche, build, options, voirAptitude }) {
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
      {groupe && <button className="btn" onClick={() => voirAptitude(groupe.id)}>Comparer les soutiens possibles</button>}
    </section>
  );
}

/** Deux états côte à côte : celui qu'on a gardé, et celui d'aujourd'hui. */
function Comparaison({ repere, fiche, oublier }) {
  const c = useMemo(() => comparerFiches(repere, fiche), [repere, fiche]);
  const nom = (f) => `${[f.nom, f.partie].filter(Boolean).join(', ')}, contre ${f.contre}`;
  const pareil = !c.etapes.length && nom(repere) === nom(fiche);
  return (
    <section className="degats-comparaison" aria-live="polite">
      <h2>Comparé à votre repère</h2>
      {pareil ? (
        <p>Rien n'a changé pour l'instant. Modifiez un passif, un objet, un soutien ou une condition : la différence s'affichera ici.</p>
      ) : (
        <>
          <p className="degats-comparaison-total">{c.avant.texte} → <b>{c.apres.texte}</b> <Gain g={c.gain} /></p>
          {c.gain == null && <p className="muted">L'un est {c.avant.unite}, l'autre {c.apres.unite} : les deux chiffres ne se comparent pas directement.</p>}
          {nom(repere) !== nom(fiche) && <p className="muted">Repère : {nom(repere)}. Maintenant : {nom(fiche)}.</p>}
          <ul>{c.etapes.map((e) => <li key={e.id}><span>{e.titre}</span> <span className="muted">{e.avant} → {e.apres}</span> <Gain g={e.gain} /></li>)}</ul>
        </>
      )}
      <button className="btn ghost small" onClick={oublier}>Oublier ce repère</button>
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
function Hypotheses({ fiche, build, options, mobile }) {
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

export default function DegatsPanel({ data, build, aller, montrer, voirObjet, voirAptitude, calculAbsent }) {
  const { lang } = useLang();
  const mobile = useIsMobile();
  const calcul = useCalcul();
  const d = useDegats();
  const { suivie, options } = d;
  const reglagesFiche = useMemo(() => suivie && { ...options, ensemble: suivie.ensemble, lang }, [suivie, options, lang]);
  const fiche = useMemo(() => (calcul && suivie ? calcul.fiche(build, suivie.cle, reglagesFiche) : null), [calcul, build, suivie, reglagesFiche]);
  const voir = { build, montrer, voirObjet, voirAptitude };

  let contenu;
  if (!calcul) contenu = <p className={calculAbsent ? 'perso-alerte' : 'muted'} role="status">{calculAbsent ? 'Les données de calcul ne se chargent pas : rechargez la page. Le reste de l’outil marche normalement.' : 'Calcul des dégâts…'}</p>;
  else if (!d.liste?.length || (!suivie && !d.attente && !d.liste.some((c) => c.impossible))) {
    // rien qui inflige des dégâts : pas de liste à proposer. (Ce qu'on ne sait pas calculer, lui, y reste nommé.)
    contenu = (
      <Vide titre="Aucune aptitude à calculer" action={<button className="btn principal" onClick={() => aller('skills')}>Choisir une aptitude</button>}>
        Ajoutez à votre build une gemme qui inflige des dégâts : cette page dira combien, d'où ça vient, et comment faire mieux.
      </Vide>
    );
  } else {
    contenu = (
      <div className="degats-colonnes">
        <ListeAptitudes build={build} gemsById={data.gemsById} />
        <div className="degats-principal">
          {!fiche ? (
            <p className="muted" role="status">{d.attente ? 'Calcul des dégâts…' : "Aucune aptitude de ce build n'inflige de dégâts que l'on sache calculer."}</p>
          ) : fiche.impossible ? (
            <>
              <h2>{d.nomDe(suivie)}</h2>
              <p className="perso-alerte">{insecables(fiche.impossible)}</p>
            </>
          ) : (
            <Fragment key={fiche.cle}>
              <header className="degats-tete">
                <h2>{d.nomDe(suivie)}</h2>
                <p className="degats-chiffre"><b>{fiche.chiffre.texte}</b> <span>Dégâts {fiche.chiffre.unite}, <em>valeur théorique</em></span></p>
                <p className="muted">{majuscule(`contre ${fiche.contre}`)}{suivie.ensemble !== options.ensemble && `, avec l'Ensemble d'armes n°${suivie.ensemble}`}</p>
                <dl className="degats-faits">{fiche.faits.map((f) => <div key={f.id}><dt>{f.nom}</dt><dd>{f.texte}</dd></div>)}</dl>
                <Types types={fiche.types} />
                <button className="btn" onClick={() => d.garderRepere(fiche)} title="Retient cet état : la page montrera ensuite ce que vos changements apportent">{d.repere ? 'Prendre cet état comme repère' : 'Garder comme repère'}</button>
              </header>
              {d.repere && <Comparaison repere={d.repere} fiche={fiche} oublier={() => d.garderRepere(null)} />}
              {fiche.etapes.length > 0 ? <Etapes fiche={fiche} {...voir} /> : <p>Cette aptitude n'inflige pas de dégâts.</p>}
              <Alterations alterations={fiche.alterations} {...voir} />
              {fiche.chiffre.valeur > 0 && <Aide fiche={fiche} build={build} options={reglagesFiche} voirAptitude={voirAptitude} />}
              {fiche.nonComptes.length > 0 && (
                <section>
                  <h2>Pas compté dans ce chiffre</h2>
                  <ul className="degats-manques">{fiche.nonComptes.map((t) => <li key={t}>{insecables(t)}</li>)}</ul>
                </section>
              )}
            </Fragment>
          )}
        </div>
        {fiche && !fiche.impossible && <Hypotheses fiche={fiche} build={build} options={reglagesFiche} mobile={mobile} />}
      </div>
    );
  }
  return <Page titre="Dégâts" className="degats">{contenu}</Page>;
}
