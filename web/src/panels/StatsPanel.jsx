import { useMemo } from 'react';
import Page from '../components/Page.jsx';
import { summarizeBuild } from '@core/build-model.mjs';
import { useLang } from '../lang.jsx';
import { useTerms } from '../components/Terms.jsx';
import { pressable } from '../a11y.js';

export default function StatsPanel({ data, build, montrer }) {
  // résumé calculé sur les données d'origine, dans la langue choisie (bouton FR / EN de la barre du haut)
  const { lang, raw } = useLang();
  const terms = useTerms();
  const link = (t, k) => (terms ? terms.linkify(t, k) : t);
  const s = useMemo(() => summarizeBuild(build, { graph: (raw || data).graph, gemsById: (raw || data).gemsById, basesByName: (raw || data).basesByName, lang }), [build, data, raw, lang]);
  const show = (id) => montrer([id]);
  const cls = data.graph.classById[build.class];
  const unassigned = build.tree.nodes.filter((id) => data.graph.node(id)?.isAttribute && !build.tree.attributes?.[id]);
  return (
    <Page titre="Personnage" className="etroite">
      <div className="stat-grid">
        <div className="stat-box str"><div className="v">{s.attributes?.str}</div><div className="k">{link('Force', 'f')}</div></div>
        <div className="stat-box dex"><div className="v">{s.attributes?.dex}</div><div className="k">{link('Dextérité', 'd')}</div></div>
        <div className="stat-box int"><div className="v">{s.attributes?.int}</div><div className="k">{link('Intelligence', 'i')}</div></div>
      </div>
      <p className="muted">
        Attributs de départ de la classe : {cls?.base.str} / {cls?.base.dex} / {cls?.base.int}
      </p>
      {unassigned.length > 0 && (
        <button className="btn" onClick={() => montrer(unassigned, { zoom: 0.06 })}>
          {unassigned.length > 1 ? `${unassigned.length} passifs d'attribut n'ont pas d'attribut choisi : les voir` : "1 passif d'attribut n'a pas d'attribut choisi : le voir"}
        </button>
      )}
      <div className="kv" style={{ marginTop: 8 }}>
        <span className="k">Points de passif</span><span>{s.points.passiveUsed} / {s.points.passiveAvailableAtLevel} (niv. {build.level}) — max {s.points.passiveMax}</span>
        <span className="k">Points d'ascendance</span><span>{s.points.ascendancyUsed} / {s.points.ascendancyMax}</span>
        <span className="k">Compétences</span><span>{s.skills.length} groupe(s) de gemmes</span>
        <span className="k">Équipement</span><span>{s.items.length} objet(s)</span>
      </div>

      {s.keystones.length > 0 && (
        <>
          <div className="section-title">Clés de voûte</div>
          {s.keystones.map((k) => (
            <div key={k.id} style={{ marginBottom: 6, cursor: 'pointer' }} {...pressable(() => show(k.id), { title: "Voir dans l'arbre" })}>
              <div style={{ color: 'var(--gold-2)' }}>{k.name}</div>
              {k.stats.map((t, i) => <div key={i} className="mod small">{link(t, `k${k.id}-${i}`)}</div>)}
            </div>
          ))}
        </>
      )}
      {s.ascendancyNodes.length > 0 && (
        <>
          <div className="section-title">Ascendance</div>
          {s.ascendancyNodes.map((k) => (
            <div key={k.id} style={{ marginBottom: 6, cursor: 'pointer' }} {...pressable(() => show(k.id), { title: "Voir dans l'arbre" })}>
              <div style={{ color: 'var(--gold-2)' }}>{k.name}</div>
              {k.stats.map((t, i) => <div key={i} className="mod small">{link(t, `a${k.id}-${i}`)}</div>)}
            </div>
          ))}
        </>
      )}
      {s.notables.length > 0 && (
        <>
          <div className="section-title">Notables ({s.notables.length})</div>
          <div className="row wrap">
            {s.notables.map((k) => (
              <span key={k.id} className="tag" style={{ cursor: 'pointer', color: 'var(--text)', borderColor: 'var(--line-2)' }} {...pressable(() => show(k.id), { title: k.stats.join('\n') })}>
                {k.name}
              </span>
            ))}
          </div>
        </>
      )}
      <div className="section-title">Bonus de l'arbre passif</div>
      {s.passiveStats.length ? <div className="stat-lines">{s.passiveStats.map((l, i) => <div key={i}>{link(l, `ps${i}`)}</div>)}</div> : <div className="empty">Aucun passif alloué.</div>}
      {s.itemStats.length > 0 && (
        <>
          <div className="section-title">Bonus de l'équipement</div>
          <div className="stat-lines">{s.itemStats.map((l, i) => <div key={i}>{link(l, `is${i}`)}</div>)}</div>
        </>
      )}
      <p className="small muted" style={{ marginTop: 14 }}>
        Les totaux additionnent les lignes identiques. Pour les dégâts / défenses calculés, exportez le build vers Path of Building (menu du build → Exporter PoB).
      </p>
    </Page>
  );
}
