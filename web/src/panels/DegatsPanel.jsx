// Page « Dégâts » : combien l'aptitude inflige (chiffre théorique), d'où ça vient étape par étape, ce qui aiderait le plus,
// et à côté ce que le calcul suppose : l'ennemi, les conditions, les effets des autres aptitudes. Tout se change ici.
import { Fragment, useMemo } from 'react';
import { nomDePage } from '../adresse.js';
import Page, { Vide } from '../components/Page.jsx';
import { Aide, Alterations, ChiffreDegats, Etapes, Gain, Hypotheses, NonComptes } from '../components/FicheDegats.jsx';
import PourquoiDegats from '../components/PourquoiDegats.jsx';
import { insecables } from '../components/Markdown.jsx';
import { GemIcon } from './SkillsPanel.jsx';
import { nombre } from '@core/calc/fiche.mjs';
import { comparerFiches, unite } from '@core/calc/fiche-degats.mjs';
import { cleBuild } from '@core/etapes.mjs';
import { useCalcul } from '../calcul.js';
import { useDegats, useParTranches } from '../degats.js';
import { useLang } from '../lang.jsx';
import { useEcran, useIsMobile } from '../mobile.js';

/** Les aptitudes du build et leurs dégâts ; en choisir une change toute la page, et le chiffre du bandeau. */
function ListeAptitudes({ build, gemsById }) {
  const etroit = useEcran('(max-width: 1340px)'); // pas de place pour une colonne : une liste à dérouler
  const calcul = useCalcul();
  const d = useDegats();
  const taches = useMemo(() => d.liste.map((c) => ({ cle: c.cle, faire: () => calcul.degats(build, c.cle, d.options) })), [d.liste, calcul, build, d.options]);
  const { mesures } = useParTranches(taches, cleBuild(build));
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
          {!fiche && suivie?.impossible ? (
            <>
              <h2>{d.nomDe(suivie)}</h2>
              <p className="perso-alerte">{insecables(suivie.impossible)}</p>
            </>
          ) : !fiche ? (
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
                <ChiffreDegats
                  fiche={fiche} ensemble={suivie.ensemble !== options.ensemble && suivie.ensemble}
                  pourquoi={<PourquoiDegats fiche={fiche} nom={d.nomDe(suivie)} build={build} options={reglagesFiche} voir={voir} />}
                />
                <button className="btn" onClick={() => d.garderRepere(fiche)} title="Retient cet état : la page montrera ensuite ce que vos changements apportent">{d.repere ? 'Prendre cet état comme repère' : 'Garder comme repère'}</button>
              </header>
              {d.repere && <Comparaison repere={d.repere} fiche={fiche} oublier={() => d.garderRepere(null)} />}
              {fiche.etapes.length > 0 ? <Etapes fiche={fiche} {...voir} /> : <p>Cette aptitude n'inflige pas de dégâts.</p>}
              <Alterations alterations={fiche.alterations} {...voir} />
              {fiche.chiffre.valeur > 0 && <Aide fiche={fiche} build={build} options={reglagesFiche} voirAptitude={voirAptitude} />}
              <NonComptes fiche={fiche} />
            </Fragment>
          )}
        </div>
        {fiche && !fiche.impossible && <Hypotheses fiche={fiche} build={build} options={reglagesFiche} mobile={mobile} />}
      </div>
    );
  }
  return <Page titre={nomDePage('degats', build.id)} className="degats">{contenu}</Page>;
}
