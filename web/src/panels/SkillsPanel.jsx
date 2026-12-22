import { useMemo, useState } from 'react';
import Page from '../components/Page.jsx';
import { GemTooltip } from '../components/Tooltips.jsx';
import { useHoverCard } from '../components/HoverCard.jsx';

// la carte d'une gemme se colle au bord droit de sa colonne (elle ne cache plus la liste) et suit la souris en hauteur
const panelEdge = (e) => e.currentTarget.closest('[data-bord]')?.getBoundingClientRect().right ?? e.clientX;
import { img } from '../api.js';
import { canSupportInGroup, checkSkills, equippedWeaponClasses, supportRequirements } from '@core/gems-logic.mjs';
import { classFilters, gemMatchesClass, classRank, obtainable, allFamilies } from '../gem-classes.js';
import { isTouchInput, useIsMobile } from '../mobile.js';
import { pressable } from '../a11y.js';

/** Au doigt, toucher une gemme ouvre sa carte (sauf sur les champs et boutons de la ligne) */
const tapOpens = (e) => isTouchInput() && !e.target.closest('button, input, select, textarea');

const KIND_FR = { skill: "Gemme d'aptitude", support: 'Gemme de soutien', spirit: "Gemme d'Esprit", meta: 'Gemme Méta', lineage: 'Soutien de Lignage' };
const ATTR_FR = { str: 'For', dex: 'Dex', int: 'Int' };

/** Ligne d'une gemme dans les listes : palier, Catégorie (soutiens) ou famille, mots-clés */
function gemSub(g) {
  const parts = [];
  if (g.tier) parts.push(`Palier ${g.tier}`);
  if (g.kind === 'support' || g.kind === 'lineage') {
    if (g.supportCategories?.length) parts.push(`Catégorie : ${g.supportCategories.map((c) => c.name).join(', ')}`);
    if (g.weaponRestrictionsFr) parts.push(g.weaponRestrictionsFr);
  } else if (g.category) parts.push(g.category);
  parts.push(g.tags.join(', '));
  return parts.filter(Boolean).join(' · ');
}

export function GemIcon({ gem, support }) {
  return <span className={`gem-icon ${support ? 'support' : ''}`} style={{ backgroundImage: gem?.iconUrl ? `url(${img(gem.iconUrl)})` : undefined }} />;
}

export default function SkillsPanel({ data, build, doOps }) {
  const hc = useHoverCard();
  const [picker, setPicker] = useState(null); // { mode: 'new' } | { mode: 'support', skillId }
  const hov = (key, gem, level) => ({
    onMouseEnter: (e) => gem && hc.show(key, { gem, level }, panelEdge(e), e.clientY, { dock: 'right' }),
    onMouseMove: (e) => hc.follow(key, panelEdge(e), e.clientY),
    onMouseLeave: hc.hide,
    onClick: (e) => gem && tapOpens(e) && hc.open(key, { gem, level }),
  });

  const warnings = checkSkills(build, data.gemsById, { weapons: equippedWeaponClasses(build, data.basesByName) });
  const sreq = supportRequirements(build, data.gemsById);
  const sreqText = ['str', 'dex', 'int'].filter((k) => sreq[k] > 0).map((k) => `${sreq[k]} ${ATTR_FR[k]}`).join(', ');
  const warnFor = (si, gi) => warnings.filter((w) => w.skill === si && w.gem === gi);
  const updateGems = (s, gems) => doOps({ op: 'updateSkill', skillId: s.id, gems: gems.map((g) => ({ gemId: g.gemId, level: g.level, quality: g.quality, enabled: g.enabled })) });

  return (
    <Page titre="Gemmes" className="gemmes">
      <div data-bord="">
      {build.skills.length === 0 && !picker && (
        <div className="empty">Aucune compétence. Ajoutez une gemme d'aptitude, puis ses gemmes de soutien.</div>
      )}
      {build.skills.map((s, si) => {
        const main = s.gems[0];
        const supports = s.gems.slice(1);
        return (
          <div key={s.id} className={`skill-group ${s.enabled === false ? 'disabled' : ''}`}>
            <div className="head">
              <input
                className="input grow small"
                placeholder={`Compétence ${si + 1} (libellé)`}
                defaultValue={s.label}
                onBlur={(e) => e.target.value !== (s.label || '') && doOps({ op: 'updateSkill', skillId: s.id, label: e.target.value })}
              />
              <button className="btn small ghost" title="Monter" aria-label="Monter la compétence" onClick={() => doOps({ op: 'moveSkill', skillId: s.id, delta: -1 })}>▲</button>
              <button className="btn small ghost" title="Descendre" aria-label="Descendre la compétence" onClick={() => doOps({ op: 'moveSkill', skillId: s.id, delta: 1 })}>▼</button>
              <button className="btn small ghost" title={s.enabled === false ? 'Activer' : 'Désactiver'} aria-label={s.enabled === false ? 'Activer la compétence' : 'Désactiver la compétence'} onClick={() => doOps({ op: 'updateSkill', skillId: s.id, enabled: s.enabled === false })}>{s.enabled === false ? '○' : '●'}</button>
              <button className="btn small danger ghost" title="Supprimer" aria-label="Supprimer la compétence" onClick={() => doOps({ op: 'removeSkill', skillId: s.id })}>✕</button>
            </div>
            {s.gems.map((g, gi) => {
              const gd = data.gemsById.get(g.gemId);
              const isSupport = gi > 0;
              const ws = warnFor(si, gi);
              return (
                <div key={gi} className={`gem-chip ${isSupport ? 'support' : ''} ${g.enabled === false ? 'off' : ''} ${ws.length ? 'warn' : ''}`} title={ws.map((w) => w.text).join(' · ')} {...hov(`${s.id}:${gi}`, gd, g.level)}>
                  <GemIcon gem={gd} support={isSupport} />
                  <span className={`gname gem-${gd?.color || 'none'}`}>{gd?.name || g.gemId}{ws.length > 0 && <span className="warn-badge"> ⚠</span>}</span>
                  <span className="small muted">niv.</span>
                  <input
                    className="input small gem-level"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={40}
                    aria-label={`Niveau de ${gd?.name || 'la gemme'}`}
                    value={g.level}
                    onChange={(e) => updateGems(s, s.gems.map((x, i) => (i === gi ? { ...x, level: Number(e.target.value) } : x)))}
                  />
                  <button className="btn small ghost" title={g.enabled === false ? 'Activer' : 'Désactiver'} aria-label={g.enabled === false ? 'Activer la gemme' : 'Désactiver la gemme'} onClick={() => updateGems(s, s.gems.map((x, i) => (i === gi ? { ...x, enabled: x.enabled === false } : x)))}>{g.enabled === false ? '○' : '●'}</button>
                  <button className="btn small ghost" title="Retirer" aria-label="Retirer la gemme" onClick={() => (s.gems.length === 1 ? doOps({ op: 'removeSkill', skillId: s.id }) : updateGems(s, s.gems.filter((_, i) => i !== gi)))}>✕</button>
                </div>
              );
            })}
            <div className="row" style={{ marginTop: 4, marginLeft: 26 }}>
              <button className="btn small" disabled={supports.length >= 5} onClick={() => setPicker({ mode: 'support', skillId: s.id })}>
                + Soutien ({supports.length}/5)
              </button>
              {main && <span className="small muted">{KIND_FR[data.gemsById.get(main.gemId)?.kind] || ''}</span>}
            </div>
            {warnFor(si, -1).length === 0 && warnings.filter((w) => w.skill === si).map((w, i) => (
              <div key={i} className="gem-warning">⚠ {w.text}</div>
            ))}
            {picker?.skillId === s.id && (
              <GemPicker data={data} buildClass={build.class} kind="support" active={data.gemsById.get(main?.gemId)} others={supports.filter((g) => g.enabled !== false).map((g) => data.gemsById.get(g.gemId)).filter(Boolean)} exclude={s.gems.map((g) => g.gemId)} onPick={(gd) => { updateGems(s, [...s.gems, { gemId: gd.id, level: gd.maxLevel || 20, quality: 0, enabled: true }]); setPicker(null); }} onCancel={() => setPicker(null)} />
            )}
          </div>
        );
      })}
      {warnings.filter((w) => w.skill === -1).map((w, i) => (
        <div key={`b${i}`} className="gem-warning">⚠ {w.text}</div>
      ))}
      {sreqText && (
        <div className="small muted" style={{ margin: '4px 0 8px' }} title="Chaque Gemme de soutien enchâssée ajoute un Prérequis d'Attributs cumulatif, généralement de cinq points">
          Prérequis de gemme de soutien : {sreqText}
        </div>
      )}
      {picker?.mode === 'new' ? (
        <GemPicker data={data} buildClass={build.class} kind="skill" onPick={(gd) => { doOps({ op: 'addSkill', gems: [gd.id] }); setPicker(null); }} onCancel={() => setPicker(null)} />
      ) : (
        <button className="btn" onClick={() => setPicker({ mode: 'new' })}>+ Ajouter une compétence</button>
      )}
      {hc.card?.payload?.gem && <GemTooltip key={hc.card.key} gem={data.gemsById.get(hc.card.payload.gem.id) || hc.card.payload.gem} level={hc.card.payload.level} x={hc.card.x} y={hc.card.y} card={hc.cardProps} />}
      </div>
    </Page>
  );
}

export function GemPicker({ data, kind, active, others = [], exclude = [], onPick, onCancel, buildClass }) {
  const [q, setQ] = useState('');
  const [k, setK] = useState(kind);
  const [cls, setCls] = useState(kind === 'support' ? 'all' : buildClass || 'all');
  const [color, setColor] = useState('all');
  const [fam, setFam] = useState('all');
  const families = useMemo(() => allFamilies(data.gems.filter((g) => g.kind === 'support')), [data]);
  // Catégories déjà prises dans le groupe : une seule gemme par Catégorie de soutien et par aptitude
  const taken = useMemo(() => new Set(others.flatMap((g) => (g.supportCategories || []).map((c) => c.id))), [others]);
  const hc = useHoverCard();
  const mobile = useIsMobile();
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return data.gems
      .filter((g) => (k === 'support' ? g.kind === 'support' || g.kind === 'lineage' : k === 'any' ? true : g.kind !== 'support' && g.kind !== 'lineage'))
      .filter(obtainable)
      .filter((g) => !exclude.includes(g.id))
      .filter((g) => k !== 'support' || !active || canSupportInGroup(g, active, others))
      .filter((g) => k === 'support' || gemMatchesClass(g, cls))
      .filter((g) => k !== 'support' || color === 'all' || g.color === color)
      .filter((g) => k !== 'support' || fam === 'all' || (g.families || []).some((f) => f.name === fam))
      .filter((g) => !n || g.name.toLowerCase().includes(n) || g.nameEn.toLowerCase().includes(n) || g.tags.some((t) => t.toLowerCase().includes(n)) || (g.description || '').toLowerCase().includes(n))
      .sort((a, b) => (k === 'support' ? (a.tier ?? 0) - (b.tier ?? 0) : classRank(a, buildClass) - classRank(b, buildClass) || (a.tier ?? 99) - (b.tier ?? 99)))
      .slice(0, 200);
  }, [q, k, data, exclude, active, others, cls, color, fam, buildClass]);
  return (
    <div className="gem-picker">
      <div className="row wrap" style={{ marginBottom: 6 }}>
        <input className="input grow" style={{ minWidth: 180 }} autoFocus={!mobile} placeholder={k === 'support' ? 'Rechercher un soutien (nom, mot-clé, effet)…' : 'Rechercher une gemme (nom, mot-clé)…'} value={q} onChange={(e) => setQ(e.target.value)} />
        {kind !== 'support' && (
          <>
            <select className="input" value={cls} onChange={(e) => setCls(e.target.value)} title="Classe associée (catégories officielles du jeu)">
              {classFilters(data.graph, data.gems).map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
            <select className="input" value={k} onChange={(e) => setK(e.target.value)}>
              <option value="skill">Aptitudes et esprit</option>
              <option value="any">Toutes</option>
            </select>
          </>
        )}
        {kind === 'support' && (
          <select className="input" value={color} onChange={(e) => setColor(e.target.value)} title="Les soutiens sont communs à toutes les classes ; leur couleur indique l'attribut demandé">
            <option value="all">Toutes couleurs</option>
            <option value="str">Force (rouges)</option>
            <option value="dex">Dextérité (vertes)</option>
            <option value="int">Intelligence (bleues)</option>
          </select>
        )}
        {kind === 'support' && families.length > 0 && (
          <select className="input" value={fam} onChange={(e) => setFam(e.target.value)} title="Famille de l'Artisanat de gemmes (les soutiens restent utilisables par toutes les classes)">
            <option value="all">Toutes les familles</option>
            {families.map((f) => <option key={f.name} value={f.name}>{f.name}{f.classId && data.graph.classById[f.classId] ? ` (${data.graph.classById[f.classId].name})` : ''}</option>)}
          </select>
        )}
        <button className="btn small ghost" onClick={onCancel}>Annuler</button>
      </div>
      {k === 'support' && active && <div className="small muted" style={{ marginBottom: 4 }}>Les soutiens sont communs à toutes les classes. Seuls ceux qui peuvent modifier « {active.name} » sont proposés (types d'aptitude du jeu, avec les soutiens déjà enchâssés). Une seule gemme par Catégorie de soutien sur une aptitude.</div>}
      <div className="result-list gem-picker-list">
        {list.map((g) => (
          <div
            key={g.id}
            className="result"
            {...pressable(() => onPick(g))}
            onMouseEnter={(e) => hc.show(g.id, g, panelEdge(e), e.clientY, { dock: 'right' })}
            onMouseMove={(e) => hc.follow(g.id, panelEdge(e), e.clientY)}
            onMouseLeave={hc.hide}
          >
            <GemIcon gem={g} support={g.kind === 'support' || g.kind === 'lineage'} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className={`title gem-${g.color}`}>{g.name}{(g.supportCategories || []).some((c) => taken.has(c.id)) && <span className="warn-badge" title="Une gemme de cette Catégorie est déjà enchâssée sur cette aptitude"> ⚠ Catégorie déjà prise</span>}</div>
              <div className="sub">{gemSub(g)}</div>
            </div>
            {mobile && (
              <button
                className="btn small ghost info-btn"
                aria-label={`Voir la carte de ${g.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  hc.open(g.id, g);
                }}
              >
                Voir
              </button>
            )}
          </div>
        ))}
        {list.length === 0 && <div className="empty">Aucune gemme trouvée.</div>}
      </div>
      {hc.card && <GemTooltip key={hc.card.key} gem={data.gemsById.get(hc.card.key) || hc.card.payload} x={hc.card.x} y={hc.card.y} card={hc.cardProps} />}
    </div>
  );
}
