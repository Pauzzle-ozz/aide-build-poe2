// Page « Personnage » : les valeurs calculées, dans les rubriques et avec les mots de l'écran du jeu. Un clic sur une
// valeur montre d'où elle vient. Ce que le calcul suppose, et ce qu'il ne compte pas, est dit sur la page.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { MON_PERSONNAGE, nomDePage } from '../adresse.js';
import Page from '../components/Page.jsx';
import { slotEnsemble, summarizeBuild } from '@core/build-model.mjs';
import { autresEnsembles, ficheDe, LIGNE_PAR_ID, nonComptes, origines, texteValeur } from '@core/calc/fiche.mjs';
import { useCalcul } from '../calcul.js';
import { useDegats } from '../degats.js';
import { useEnsemble } from '../ensemble.js';
import ChoixEnsemble from '../components/ChoixEnsemble.jsx';
import { Ecart } from '../components/Ecarts.jsx';
import GroupeSources from '../components/Sources.jsx';
import { insecables } from '../components/Markdown.jsx';
import { weaponSetLabel } from '../tree-style.js';
import { useLang } from '../lang.jsx';
import { useTerms } from '../components/Terms.jsx';
import { useIsMobile } from '../mobile.js';
import { pressable } from '../a11y.js';

/** Ce que les valeurs prennent en compte : le personnage tel qu'il est dans le build, rien d'autre. */
function PriseEnCompte({ build, graph, voirFiche }) {
  const classe = graph.classById[build.class]?.name;
  const asc = build.ascendancy && graph.ascById[build.ascendancy]?.name;
  const { passive, ascendancy } = graph.pointsUsed(build);
  const compte = (n, un, plusieurs) => n > 0 && `${n} ${n > 1 ? plusieurs : un}`;
  const parts = [
    compte(passive, 'passif', 'passifs'),
    compte(ascendancy, "passif d'ascendance", "passifs d'ascendance"),
    compte(Object.keys(build.items).length, 'objet', 'objets'),
    compte(build.skills.filter((s) => s.enabled !== false).length, 'aptitude', 'aptitudes'),
  ].filter(Boolean);
  return (
    <p className="perso-compte">
      Calculé sur votre personnage tel qu'il est : <b>{classe}{asc ? `, ${asc}` : ''}, niveau {build.level}</b>
      {parts.length > 0 && <> avec {parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0]}</>}.{' '}
      <button className="lien" onClick={() => voirFiche(MON_PERSONNAGE.mot)}>Ce qui lui va à ce niveau, dans le wiki</button>
    </p>
  );
}

const ECARTS_VUS = { ordinateur: 12, telephone: 5 };

/** Ce que le personnage gagne et perd en passant à chacun de ses autres Ensembles d'armes. */
function AutresEnsembles({ build, graph, mobile, voirObjet }) {
  const calcul = useCalcul();
  const degats = useDegats();
  const { ensemble, plusieurs, choisir } = useEnsemble();
  const autres = useMemo(() => {
    if (!plusieurs || !calcul) return [];
    return autresEnsembles(build, graph, ensemble, (n) => calcul.stats(build, n)).map((x) => ({ ...x, liste: [degats?.ecart(build, build, { ensemble, vers: x.n }), ...x.liste].filter(Boolean) }));
  }, [calcul, degats, build, graph, ensemble, plusieurs]);
  if (!autres.length) return null;
  const max = mobile ? ECARTS_VUS.telephone : ECARTS_VUS.ordinateur;
  return (
    <section className="perso-ensembles" aria-label="Ensembles d'armes">
      {mobile && <ChoixEnsemble build={build} />}
      {autres.map(({ n, sansArme, liste }) => (
        <p key={n}>
          {sansArme ? (
            <>L'{weaponSetLabel(n)} n'a pas d'arme : le jeu refuse d'y passer. <button className="lien" onClick={() => voirObjet(slotEnsemble('Weapon 1', n))}>Lui en donner une</button></>
          ) : (
            <>
              En passant à l'<button className="lien" onClick={() => choisir(n)}>{weaponSetLabel(n)}</button> :{' '}
              {liste.slice(0, max).map((e, i) => <Fragment key={e.id}>{i > 0 && ', '}<span className="perso-ecart"><Ecart e={e} /></span></Fragment>)}
              {liste.length > max && <span className="muted"> et {liste.length - max} autres valeurs</span>}
              {!liste.length && 'aucune valeur de cette page ne change'}.
            </>
          )}
        </p>
      ))}
    </section>
  );
}

/** Jauge d'une Résistance : vide à 0 %, pleine à son maximum. */
function Jauge({ ligne, stats }) {
  const max = stats[ligne.max];
  const part = Math.max(0, Math.min(1, stats[ligne.id] / max));
  return <span className={`jauge ton-${ligne.ton}`} aria-hidden="true"><i style={{ transform: `scaleX(${part})` }} /></span>;
}

function Rubrique({ r, stats, choisie, choisir, detail }) {
  return (
    <section className={`perso-rubrique rubrique-${r.id}`}>
      <h2>{r.titre}</h2>
      {r.lignes.map(({ ligne, texte }) => {
        const ouverte = choisie === ligne.id;
        return (
          <Fragment key={ligne.id}>
            <button className={`perso-ligne ${ouverte ? 'on' : ''}`} aria-expanded={ouverte} data-ligne={ligne.id} onClick={() => choisir(ligne.id)}>
              <span className="perso-mot">{ligne.libelle}</span>
              <b className={ligne.ton ? `ton-${ligne.ton}` : ''}>{texte}</b>
              {ligne.element && <Jauge ligne={ligne} stats={stats} />}
            </button>
            {ouverte && detail}
          </Fragment>
        );
      })}
    </section>
  );
}

/** « D'où ça vient » : les parts d'une valeur, de la plus grosse à la plus petite. */
function Provenance({ env, ligne, raw, build, lang, ...voir }) {
  const o = useMemo(() => origines(env, ligne, { graph: raw.graph, build, lang }), [env, ligne, raw, build, lang]);
  return (
    <div className="provenance">
      <h2>{ligne.libelle}</h2>
      <div className={`provenance-valeur ${ligne.ton ? `ton-${ligne.ton}` : ''}`}>{texteValeur(ligne, env.joueur.stats)}</div>
      {o.phrase && <p>{insecables(o.phrase)}</p>}
      {o.groupes.map((g) => <GroupeSources key={g.id} groupe={g} build={build} {...voir} />)}
      {o.formule && <p className="provenance-calcul"><span className="muted">Calcul :</span> {o.formule}</p>}
      {o.autre && <p className="muted">D'autres règles jouent aussi (conversion, plafond, effet propre à une pièce) : ces parts ne suffisent pas à refaire le total.</p>}
      {!o.groupes.length && !o.phrase && <p className="muted">Rien dans votre build ne change cette valeur pour l'instant.</p>}
    </div>
  );
}

function PasCompte({ env, raw, build, lang, montrer, voirObjet }) {
  const { lignes, manques } = useMemo(() => nonComptes(env, { graph: raw.graph, objets: raw.objets, gemmes: raw.gemsById, build, lang }), [env, raw, build, lang]);
  if (!lignes.length && !manques.length) return null;
  return (
    <section className="perso-manques">
      <h2>Pas encore compté</h2>
      <p>Ces effets sont bien dans votre build, mais les valeurs ci-dessus n'en tiennent pas compte.</p>
      {manques.length > 0 && <ul>{manques.map((m) => <li key={m}>{insecables(m)}</li>)}</ul>}
      {lignes.length > 0 && (
        <details>
          <summary>{lignes.length > 1 ? `${lignes.length} passifs ou objets ont un effet que le calcul ne connaît pas` : "1 passif ou objet a un effet que le calcul ne connaît pas"}</summary>
          <ul className="perso-inconnus">
            {lignes.map((l, i) => (
              <li key={`${l.cle}-${i}`}>
                <button className="lien" onClick={() => (l.ids ? montrer(l.ids) : voirObjet(l.slot))}>{l.nom}</button>
                {l.textes.map((t) => <div key={t} className="mod">{t}</div>)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export default function StatsPanel({ data, build, montrer, voirObjet, voirAptitude, voirFiche, valeur, calculAbsent }) {
  const { lang, raw } = useLang();
  const terms = useTerms();
  const link = (t, k) => (terms ? terms.linkify(t, k) : t);
  const mobile = useIsMobile();
  const calcul = useCalcul();
  const { ensemble } = useEnsemble();
  const env = calcul?.env(build, ensemble);
  const [choisie, setChoisie] = useState(null);
  const corps = useRef(null);
  const s = useMemo(() => summarizeBuild(build, { graph: (raw || data).graph, gemsById: (raw || data).gemsById, basesByName: (raw || data).basesByName, objets: (raw || data).objets, lang, ensemble }), [build, data, raw, lang, ensemble]);
  const sansChoix = build.tree.nodes.filter((id) => data.graph.node(id)?.isAttribute && !build.tree.attributes?.[id]);
  // valeur demandée depuis le bandeau : on l'ouvre et on l'amène à l'écran
  useEffect(() => {
    if (!valeur) return;
    setChoisie(valeur.id);
    requestAnimationFrame(() => corps.current?.querySelector(`[data-ligne="${valeur.id}"]`)?.scrollIntoView({ block: 'center' }));
  }, [valeur]);

  const stats = env?.joueur.stats;
  const rubriques = stats ? ficheDe(stats) : [];
  const montree = (id) => rubriques.some((r) => r.lignes.some((l) => l.ligne.id === id));
  // ordinateur : une provenance est toujours affichée à droite ; téléphone : sous la ligne touchée, et une seconde touche la referme
  const ouverte = montree(choisie) ? choisie : mobile || !stats ? null : 'Life';
  const choisir = (id) => setChoisie(mobile && ouverte === id ? null : id);
  const voir = { env, raw: calcul?.raw, build, lang, montrer, voirObjet, voirAptitude };
  const provenance = ouverte && <Provenance {...voir} ligne={LIGNE_PAR_ID.get(ouverte)} />;

  return (
    <Page titre={nomDePage('stats', build.id)} className="personnage">
      <div ref={corps}>
        {sansChoix.length > 0 && (
          <p className="perso-alerte">
            {sansChoix.length > 1 ? `${sansChoix.length} passifs d'attribut attendent votre choix (Force, Dextérité ou Intelligence) : ils ne comptent pas.` : "1 passif d'attribut attend votre choix (Force, Dextérité ou Intelligence) : il ne compte pas."}{' '}
            <button className="btn small" onClick={() => montrer(sansChoix, { zoom: 0.06 })}>{sansChoix.length > 1 ? 'Les voir' : 'Le voir'}</button>
          </p>
        )}
        {stats && !mobile && <PriseEnCompte build={build} graph={calcul.raw.graph} voirFiche={voirFiche} />}
        {stats && <AutresEnsembles build={build} graph={calcul.raw.graph} mobile={mobile} voirObjet={voirObjet} />}
        {stats ? (
          <div className="perso-colonnes">
            <div className="perso-fiche">
              {rubriques.map((r) => <Rubrique key={r.id} r={r} stats={stats} choisie={ouverte} choisir={choisir} detail={mobile && provenance} />)}
            </div>
            {!mobile && <aside className="perso-detail" aria-label="D'où ça vient" aria-live="polite">{provenance}</aside>}
          </div>
        ) : calcul === null && !calculAbsent ? (
          <p className="muted" role="status">Calcul des valeurs…</p>
        ) : (
          <p className="perso-alerte">{calculAbsent ? 'Les données de calcul ne se chargent pas : rechargez la page. Le reste de l’outil marche normalement.' : 'Les valeurs de ce build ne peuvent pas être calculées. Le reste de l’outil marche normalement.'}</p>
        )}
        {stats && mobile && <PriseEnCompte build={build} graph={calcul.raw.graph} voirFiche={voirFiche} />}
        {stats && <PasCompte {...voir} />}

        <div className="perso-arbre">
          {[['Talents charnières', s.keystones], ['Ascendance', s.ascendancyNodes]].map(([titre, liste]) => liste.length > 0 && (
            <section key={titre}>
              <h2>{titre}</h2>
              {liste.map((k) => (
                <div key={k.id} className="perso-passif">
                  <button className="lien" onClick={() => montrer([k.id])} title="Voir dans l'arbre">{k.name}</button>
                  {k.stats.map((t, i) => <div key={i} className="mod">{link(t, `k${k.id}-${i}`)}</div>)}
                </div>
              ))}
            </section>
          ))}
          {s.notables.length > 0 && (
            <section>
              <h2>Talents éminents ({s.notables.length})</h2>
              <div className="row wrap">
                {s.notables.map((k) => (
                  <span key={k.id} className="tag cliquable" {...pressable(() => montrer([k.id]), { title: k.stats.join('\n') })}>{k.name}</span>
                ))}
              </div>
            </section>
          )}
        </div>
        {[["Toutes les lignes de l'arbre passif, additionnées", s.passiveStats], ["Toutes les lignes de l'équipement, additionnées", s.itemStats]].map(([titre, liste]) => liste.length > 0 && (
          <details key={titre} className="perso-lignes">
            <summary>{titre}</summary>
            {liste.map((l, i) => <div key={i} className="mod">{link(l, `${titre[21]}${i}`)}</div>)}
          </details>
        ))}
      </div>
    </Page>
  );
}
