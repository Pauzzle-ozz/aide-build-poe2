import { useEffect, useMemo, useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import { ItemTooltip } from '../components/Tooltips.jsx';
import { MarqueNonOfficiel } from '../components/NonOfficiel.jsx';
import { useHoverCard } from '../components/HoverCard.jsx';
import { EffetObjet } from '../components/Ecarts.jsx';
import { useIsMobile } from '../mobile.js';
import { pressable } from '../a11y.js';
import { useLang } from '../lang.jsx';
import { SLOT_LABEL, unlockedSlots, slotShown } from '@core/build-model.mjs';
import { creerObjet, lignesMod, affixesAjoutables, placesAffixes, paliersBase, augmentationsPossibles, effetAugmentation, valeursMax, baseVaDans, VERSION_OBJET } from '@core/items-model.mjs';
import { lireTexteObjet } from '@core/items-copie.mjs';
import { nomAccorde } from '@core/items-logic.mjs';
import { img } from '../api.js';

// la carte d'un objet se colle au bord de sa colonne (à droite de l'inventaire, à gauche des listes) et suit la souris en hauteur
const panelEdge = (e, cote = 'left') => e.currentTarget.closest('[data-bord]')?.getBoundingClientRect()[cote] ?? e.clientX;

// Disposition façon inventaire du jeu (colonne, ligne, largeur, hauteur). Les armes suivent l'Ensemble d'armes choisi.
const LAYOUT = {
  Helmet: [4, 1, 2, 2],
  Amulet: [6, 2, 1, 1],
  'Ring 1': [3, 3, 1, 1],
  'Body Armour': [4, 3, 2, 3],
  'Ring 2': [6, 3, 1, 1],
  'Ring 3': [6, 4, 1, 1],
  Gloves: [1, 5, 2, 2],
  Belt: [4, 6, 2, 1],
  Boots: [7, 5, 2, 2],
  "Prospero's Coin 1": [3, 6, 1, 1],
  "Prospero's Coin 2": [6, 6, 1, 1],
  'Flask 1': [2, 7, 1, 2],
  'Charm 1': [4, 7, 1, 1],
  'Charm 2': [5, 7, 1, 1],
  'Charm 3': [6, 7, 1, 1],
  'Charm 4': [4, 8, 1, 1],
  'Charm 5': [5, 8, 1, 1],
  'Charm 6': [6, 8, 1, 1],
  'Flask 2': [7, 7, 1, 2],
};
const SETS = [
  { id: 0, label: 'I', slots: ['Weapon 1', 'Weapon 2'] },
  { id: 1, label: 'II', slots: ['Weapon 1 Swap', 'Weapon 2 Swap'] },
  { id: 2, label: 'III', slots: ['Weapon 1 Set 3', 'Weapon 2 Set 3'] },
];
const WEAPON_POS = [[1, 1, 2, 4], [7, 1, 2, 4]];
const SPECIAL = ['Arm 1', 'Arm 2', 'Leg 1', 'Leg 2'];
const setOf = (slot) => SETS.findIndex((s) => s.slots.includes(slot));

const RAR = { UNIQUE: 'unique', RARE: 'rare', MAGIC: 'magic', NORMAL: '' };
const GENRE = { prefixe: 'Préfixe', suffixe: 'Suffixe' };
const RARETE_FR = { NORMAL: 'Normal', MAGIC: 'Magique', RARE: 'Rare' };
const LIMITES = { NORMAL: 0, MAGIC: 1, RARE: 3 };
const pick = (v, lang) => (v ? (lang === 'en' ? v.en : v.fr ?? v.en) : '');

/** Avertissements renvoyés par l'opération (lignes non reconnues…) */
const warningsOf = (r) => (r?.results || []).flatMap((x) => x?.warnings || []);

export default function ItemsPanel({ data, build, doOps, selectedSlot, setSelectedSlot, showToast }) {
  const hc = useHoverCard();
  const { lang } = useLang();
  const [picker, setPicker] = useState(null); // { slot, tab, draft }
  const [set, setSet] = useState(0);
  const [special, setSpecial] = useState(false);
  const unlocked = useMemo(() => unlockedSlots(build, data.graph), [build, data.graph]);
  const shown = (id) => slotShown(id, build, unlocked, { special });
  const slot = selectedSlot && SLOT_LABEL[selectedSlot] ? selectedSlot : null;
  const item = slot ? build.items[slot] : null;
  const sets = SETS.filter((s) => s.id < 2 || s.slots.some(shown));
  // téléphone : le détail de l'emplacement choisi est sous l'inventaire, on l'amène à l'écran
  const mobile = useIsMobile();
  const detailRef = useRef(null);
  useEffect(() => {
    if (mobile && (slot || picker)) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [slot, picker, mobile]);
  // emplacement choisi ailleurs (outil MCP, lien) : on montre son Ensemble d'armes / les membres transcendants
  useEffect(() => {
    const k = setOf(slot);
    if (k >= 0) setSet(k);
    if (SPECIAL.includes(slot)) setSpecial(true);
  }, [slot]);

  const choose = (id) => {
    setSelectedSlot(id);
    setPicker(build.items[id] ? null : { slot: id, tab: 'unique' });
  };
  const cell = (id, [c, r, w, h]) => {
    const it = build.items[id];
    return (
      <div
        key={id}
        {...pressable(() => choose(id), { 'aria-label': `${SLOT_LABEL[id]}${it ? ` : ${it.name}` : ' (vide)'}`, 'aria-pressed': slot === id })}
        className={`slot ${it ? RAR[it.rarity] || '' : ''} ${slot === id ? 'selected' : ''}`}
        style={{ gridColumn: `${c} / span ${w}`, gridRow: `${r} / span ${h}` }}
        onMouseEnter={(e) => it && hc.show(id, it, panelEdge(e, 'right'), e.clientY, { dock: 'right', el: e.currentTarget })}
        onMouseMove={(e) => it && hc.follow(id, panelEdge(e, 'right'), e.clientY)}
        onMouseLeave={hc.hide}
      >
        {it?.iconUrl ? <img src={img(it.iconUrl)} alt="" loading="lazy" /> : it ? <span className="itemname">{it.name}</span> : null}
        {!it && <span className="label">{SLOT_LABEL[id].replace(/ \(Ensemble d'armes I+\)$/, '')}</span>}
      </div>
    );
  };
  const editable = item?.v === VERSION_OBJET && item.rarity !== 'UNIQUE' && data.objets?.bases.has(item.baseId);
  const uniqueVariantes = item?.v === VERSION_OBJET && item.uniqueId ? data.objets?.uniques.get(item.uniqueId)?.variantes : null;

  return (
    <Page titre="Équipement" className="equipement">
      <div className="equipement-colonnes">
      <div data-bord="">
      <div className="row wrap set-tabs" role="tablist" aria-label="Ensemble d'armes affiché">
        <span className="muted small">Ensemble d'armes</span>
        {sets.map((s) => (
          <button key={s.id} role="tab" aria-selected={set === s.id} className={`btn small ${set === s.id ? 'active' : ''}`} onClick={() => setSet(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="equip-grid inv">
        {SETS[set].slots.map((id, i) => cell(id, WEAPON_POS[i]))}
        {Object.entries(LAYOUT).filter(([id]) => shown(id)).map(([id, pos]) => cell(id, pos))}
      </div>
      <div className="row wrap" style={{ marginTop: 6, justifyContent: 'space-between' }}>
        <span className="muted small">Bague 3, Ensemble d'armes III, Charmes 4 à 6 et Pièces de Prospéro apparaissent quand un passif ou un objet les débloque.</span>
        <button className={`btn small ghost ${special ? 'active' : ''}`} aria-pressed={special} onClick={() => setSpecial(!special)}>
          Membres transcendants
        </button>
      </div>
      {special && (
        <div className="equip-grid inv special-grid">
          {SPECIAL.map((id, i) => cell(id, [1 + i * 2, 1, 2, 2]))}
        </div>
      )}
      {hc.card && build.items[hc.card.key] && <ItemTooltip key={hc.card.key} item={build.items[hc.card.key]} x={hc.card.x} y={hc.card.y} card={hc.cardProps} buildItem effet={<EffetObjet build={build} slot={hc.card.key} />} />}

      </div>
      <div className="equipement-detail" data-bord="" ref={detailRef}>
      {slot && (
        <>
          <div className="section-title">{SLOT_LABEL[slot]}</div>
          {item ? (
            <>
              <ItemTooltip item={item} floating={false} showEn buildItem details effet={<EffetObjet build={build} slot={slot} />} />
              {uniqueVariantes?.length > 1 && (
                <div className="row" style={{ marginTop: 8 }}>
                  <span className="muted small">Variante</span>
                  <select
                    className="input grow"
                    value={item.variante || 1}
                    onChange={(e) => doOps({ op: 'equip', slot, item: { ...specDe(item), variante: Number(e.target.value) } })}
                  >
                    {uniqueVariantes.map((v, i) => (
                      <option key={i} value={i + 1}>{pick(v, lang)}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="row" style={{ marginTop: 8, justifyContent: 'center' }}>
                <button className="btn small" onClick={() => setPicker({ slot, tab: 'unique' })}>Changer</button>
                {editable && <button className="btn small" onClick={() => setPicker({ slot, tab: 'creer', draft: specDe(item) })}>Modifier</button>}
                <button className="btn small danger" onClick={() => doOps({ op: 'unequip', slot })}>Retirer</button>
              </div>
            </>
          ) : (
            !picker && <div className="empty">Cette case est vide. Cliquez dessus pour choisir un objet.</div>
          )}
        </>
      )}
      {picker && (
        <ItemPicker key={`${picker.slot}-${picker.tab}-${picker.draft ? 'm' : ''}`} data={data} build={build} {...picker} doOps={doOps} onDone={() => setPicker(null)} showToast={showToast} />
      )}
      {!slot && <p className="muted small" style={{ marginTop: 12 }}>Cliquez sur un emplacement pour équiper un objet unique, créer un objet rare ou coller un objet copié depuis le jeu (Ctrl+C sur l'objet).</p>}
      </div>
      </div>
    </Page>
  );
}

/** Objet équipé -> description modifiable (les propriétés copiées du jeu sont recalculées) */
function specDe(item) {
  const keys = ['baseId', 'uniqueId', 'variante', 'rarity', 'nom', 'niveauObjet', 'qualite', 'chasses', 'implicites', 'mods', 'runes', 'corrompu', 'fissure', 'sanctifie', 'reflete', 'inconnues'];
  const s = Object.fromEntries(keys.filter((k) => item[k] != null).map((k) => [k, structuredClone(item[k])]));
  if (!item.runes?.length && item.statsRunes) {
    s.statsRunes = item.statsRunes;
    s.lignesRunes = item.lignesRunes;
  }
  return s;
}

function ItemPicker({ data, build, slot, tab: tab0, draft, doOps, onDone, showToast }) {
  const [tab, setTab] = useState(tab0 || 'unique');
  const o = data.objets;
  const equip = async (op) => {
    const r = await doOps({ op: 'equip', slot, ...op });
    if (!r) return;
    const w = warningsOf(r);
    if (w.length) showToast?.(w.join(' · '), 'info');
    onDone();
  };
  return (
    <div data-saisie={tab === 'unique' ? undefined : ''}>
      <div className="section-title">{draft ? "Modifier l'objet" : 'Choisir un objet'}</div>
      <div className="row wrap" style={{ marginBottom: 8 }}>
        {!draft && (
          <>
            <button className={`btn small ${tab === 'unique' ? 'active' : ''}`} onClick={() => setTab('unique')}>Uniques</button>
            <button className={`btn small ${tab === 'creer' ? 'active' : ''}`} onClick={() => setTab('creer')}>Objet rare / magique</button>
            <button className={`btn small ${tab === 'coller' ? 'active' : ''}`} onClick={() => setTab('coller')}>Coller depuis le jeu</button>
          </>
        )}
        <div className="grow" />
        <button className="btn small ghost" onClick={onDone}>Annuler</button>
      </div>
      {tab === 'coller' ? (
        <PasteTab o={o} build={build} slot={slot} equip={equip} />
      ) : tab === 'creer' ? (
        <CreateTab data={data} build={build} slot={slot} draft={draft} equip={equip} />
      ) : (
        <UniqueTab data={data} build={build} slot={slot} equip={equip} />
      )}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ Uniques

function UniqueTab({ data, build, slot, equip }) {
  const [q, setQ] = useState('');
  const [variantes, setVariantes] = useState(null); // unique à variantes dont on choisit la version
  const hc = useHoverCard();
  const mobile = useIsMobile(); // pas de clavier qui surgit tout seul sur téléphone
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return data.items.uniques
      .filter((it) => it.slots?.includes(slot))
      .filter((it) => !n || it.name.toLowerCase().includes(n) || it.nameEn.toLowerCase().includes(n) || (it.base || '').toLowerCase().includes(n) || (it.explicits || []).some((m) => m.toLowerCase().includes(n)))
      .sort((a, b) => (a.level || 0) - (b.level || 0) || a.name.localeCompare(b.name, 'fr'))
      .slice(0, 150);
  }, [q, slot, data]);
  const card = (it) => ({ ...it, rarity: 'UNIQUE', implicitsFr: it.implicits, explicitsFr: it.explicits });
  const pickUnique = (it) => (it.variantes?.length > 1 ? setVariantes(it) : equip({ unique: it.id }));

  if (variantes) {
    return (
      <div>
        <div className="muted small" style={{ marginBottom: 6 }}>« {variantes.name} » existe en plusieurs versions : choisissez la vôtre.</div>
        <div className="result-list">
          {variantes.variantes.map((v, i) => (
            <div key={i} className="result" {...pressable(() => equip({ unique: variantes.id, variante: i + 1 }))}>
              <div className="title">{v}</div>
            </div>
          ))}
        </div>
        <button className="btn small ghost" style={{ marginTop: 6 }} onClick={() => setVariantes(null)}>← Autre unique</button>
      </div>
    );
  }
  return (
    <>
      <input className="input" style={{ width: '100%' }} placeholder="Rechercher un unique (nom ou effet)…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={!mobile} />
      <div className="result-list" style={{ marginTop: 6 }}>
        {list.length === 0 && <div className="empty">Aucun unique pour cet emplacement.</div>}
        {list.map((it) => (
          <div
            key={it.id}
            className="result"
            {...pressable(() => pickUnique(it))}
            onMouseEnter={(e) => hc.show(it.id, card(it), panelEdge(e), e.clientY, { dock: 'left', el: e.currentTarget })}
            onMouseMove={(e) => hc.follow(it.id, panelEdge(e), e.clientY)}
            onMouseLeave={hc.hide}
          >
            {it.iconUrl && <img className="thumb" src={img(it.iconUrl)} alt="" loading="lazy" />}
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="title" style={{ color: '#cf8a4a' }}>{it.name}</div>
              <div className="sub">{it.base} {it.requirements?.[0] ? `· ${it.requirements[0]}` : ''}{it.variantes ? ` · ${it.variantes.length} variantes` : ''}</div>
            </div>
            {mobile && (
              <button
                className="btn small ghost info-btn"
                aria-label={`Voir la carte de ${it.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  hc.open(it.id, card(it));
                }}
              >
                Voir
              </button>
            )}
          </div>
        ))}
      </div>
      {hc.card && (
        <ItemTooltip key={hc.card.key} item={hc.card.payload} x={hc.card.x} y={hc.card.y} card={hc.cardProps} effet={<EffetObjet build={build} slot={slot} spec={{ uniqueId: hc.card.key }} note={hc.card.payload.variantes?.length > 1 ? 'Calculé avec sa première version.' : null} />} />
      )}
    </>
  );
}

// ------------------------------------------------------------------------------------------------ Coller

function PasteTab({ o, build, slot, equip }) {
  const [text, setText] = useState('');
  const lu = useMemo(() => {
    if (!text.trim() || !o) return null;
    try {
      const r = lireTexteObjet(o, text);
      const base = o.bases.get(r.objet.baseId);
      return { ...r, va: base ? baseVaDans(o, base, slot) : false };
    } catch (e) {
      return { erreur: e.message };
    }
  }, [text, o, slot]);
  return (
    <>
      <textarea
        className="input code-box"
        placeholder={"Survolez l'objet en jeu, faites Ctrl+C puis collez ici (Ctrl+V).\nAvec Ctrl+Alt+C, le jeu ajoute le nom et le Palier de chaque affixe.\nLe texte d'un objet de Path of Building marche aussi."}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {lu?.erreur && <div className="empty" style={{ color: '#d97a6a' }}>{lu.erreur}</div>}
      {lu?.objet && (
        <>
          <div className="section-title">Aperçu</div>
          <ItemTooltip item={lu.objet} floating={false} details effet={lu.va && <EffetObjet build={build} slot={slot} item={lu.objet} />} />
          {[...lu.avertissements, ...(lu.inconnues.length ? [`Lignes non reconnues (gardées telles quelles, sans effet dans les calculs) : ${lu.inconnues.join(' | ')}`] : [])].map((w, i) => (
            <div key={i} className="muted small" style={{ marginTop: 4 }}>⚠ {w}</div>
          ))}
          {!lu.va && <div className="muted small" style={{ marginTop: 4, color: '#d97a6a' }}>Cet objet ne va pas dans l'emplacement « {SLOT_LABEL[slot]} ».</div>}
        </>
      )}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
        <button className="btn" disabled={!lu?.objet || !lu.va} onClick={() => equip({ text })}>Équiper</button>
      </div>
    </>
  );
}

// ------------------------------------------------------------------------------------------------ Créer / modifier

function CreateTab({ data, build, slot, draft, equip }) {
  const o = data.objets;
  const [d, setD] = useState(draft || null);
  if (!d) return <BaseChoice data={data} slot={slot} onPick={(b) => setD(brouillon(o, b))} />;
  return <ItemEditor o={o} build={build} slot={slot} d={d} setD={setD} onBack={draft ? null : () => setD(null)} onEquip={() => equip({ item: d })} />;
}

/** Nouvel objet rare sur une base : implicites de la base, sans affixe */
function brouillon(o, baseRow) {
  const b = o.bases.get(baseRow.id);
  return { baseId: b.id, rarity: 'RARE', implicites: (b.implicites || []).map((id) => ({ id })), mods: [], runes: [] };
}

function BaseChoice({ data, slot, onPick }) {
  const [q, setQ] = useState('');
  const [cls, setCls] = useState('');
  const hc = useHoverCard();
  const mobile = useIsMobile();
  const all = useMemo(() => data.items.bases.filter((it) => it.slots?.includes(slot)), [data, slot]);
  const classes = useMemo(() => [...new Map(all.map((b) => [b.itemClass, b.classPluralFr || b.classFr])).entries()], [all]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return all
      .filter((it) => !cls || it.itemClass === cls)
      .filter((it) => !n || it.name.toLowerCase().includes(n) || it.nameEn.toLowerCase().includes(n) || (it.implicits || []).some((m) => m.toLowerCase().includes(n)))
      .sort((a, b) => (a.level || 0) - (b.level || 0) || a.name.localeCompare(b.name, 'fr'))
      .slice(0, 200);
  }, [all, q, cls]);
  return (
    <>
      <div className="row">
        <input className="input grow" style={{ minWidth: 0 }} placeholder="Rechercher une base…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={!mobile} />
        {classes.length > 1 && (
          <select className="input" value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Type d'objet">
            <option value="">Tous les types</option>
            {classes.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        )}
      </div>
      <div className="result-list" style={{ marginTop: 6 }}>
        {list.length === 0 && <div className="empty">Aucune base pour cet emplacement.</div>}
        {list.map((it) => (
          <div
            key={it.id}
            className="result"
            {...pressable(() => onPick(it))}
            onMouseEnter={(e) => hc.show(it.id, { ...it, rarity: 'NORMAL' }, panelEdge(e), e.clientY, { dock: 'left', el: e.currentTarget })}
            onMouseMove={(e) => hc.follow(it.id, panelEdge(e), e.clientY)}
            onMouseLeave={hc.hide}
          >
            {it.iconUrl && <img className="thumb" src={img(it.iconUrl)} alt="" loading="lazy" />}
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="title">{it.name}</div>
              <div className="sub">{it.classFr} · {it.requirements?.[0]}</div>
            </div>
            {mobile && (
              <button
                className="btn small ghost info-btn"
                aria-label={`Voir la carte de ${it.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  hc.open(it.id, { ...it, rarity: 'NORMAL' });
                }}
              >
                Voir
              </button>
            )}
          </div>
        ))}
      </div>
      {hc.card && <ItemTooltip key={hc.card.key} item={hc.card.payload} x={hc.card.x} y={hc.card.y} card={hc.cardProps} />}
    </>
  );
}

function ItemEditor({ o, build, slot, d, setD, onBack, onEquip }) {
  const { lang } = useLang();
  const base = o.bases.get(d.baseId);
  const [ajout, setAjout] = useState(null); // 'prefixe' | 'suffixe'
  const apercu = useMemo(() => {
    try {
      return creerObjet(o, d);
    } catch (e) {
      return { erreur: e.message };
    }
  }, [o, d]);
  const pal = useMemo(() => paliersBase(o, base), [o, base]);
  // paliers d'une même famille d'affixe sur cette base (1 = le plus fort)
  const groupes = useMemo(() => {
    const g = new Map();
    for (const [id, p] of pal) {
      const m = o.mods.get(id);
      const k = `${m.genre}|${m.groupe}`;
      if (!g.has(k)) g.set(k, []);
      g.get(k)[p.palier - 1] = m;
    }
    return g;
  }, [o, pal]);
  const places = placesAffixes(o, d);
  const runesPossibles = useMemo(() => augmentationsPossibles(o, base, { corrompu: !!d.corrompu }), [o, base, d.corrompu]);
  const set = (patch) => setD({ ...d, ...patch });
  const setRarete = (rarity) => {
    // on garde les premiers affixes qui tiennent dans la nouvelle rareté
    const n = { prefixe: 0, suffixe: 0 };
    const mods = d.mods.filter((l) => {
      const g = o.mods.get(l.id)?.genre;
      if (n[g] === undefined) return true;
      return ++n[g] <= LIMITES[rarity];
    });
    setD({ ...d, rarity, mods, nom: rarity === 'RARE' ? d.nom : undefined });
  };
  const ligne = (liste, i, patch) => {
    const copie = d[liste].map((l, j) => (j === i ? { ...l, ...patch } : l));
    if (!patch) copie.splice(i, 1);
    set({ [liste]: copie });
  };
  const nbChasses = Math.max(d.chasses || 0, d.runes?.length || 0);

  return (
    <div className="item-editor">
      {apercu.erreur ? <div className="empty">{apercu.erreur}</div> : <ItemTooltip item={apercu} floating={false} details effet={<EffetObjet build={build} slot={slot} item={apercu} />} />}

      <div className="row wrap" style={{ marginTop: 8 }}>
        <select className="input" value={d.rarity} onChange={(e) => setRarete(e.target.value)} aria-label="Rareté">
          {Object.entries(RARETE_FR).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        {d.rarity === 'RARE' && (
          <input className="input grow" style={{ minWidth: 0 }} placeholder="Nom de l'objet (ex : Fléau des Tempêtes)" value={d.nom || ''} onChange={(e) => set({ nom: e.target.value || undefined })} />
        )}
      </div>
      <div className="row wrap" style={{ marginTop: 6 }}>
        <label className="muted small">
          Niveau de l'objet{' '}
          <input className="input" type="number" min="1" max="100" style={{ width: 64 }} placeholder="tous" value={d.niveauObjet ?? ''} onChange={(e) => set({ niveauObjet: e.target.value ? Number(e.target.value) : undefined })} />
        </label>
        {base.qualiteMax > 0 && (
          <label className="muted small">
            Qualité{' '}
            <input className="input" type="number" min="0" max={base.qualiteMax} style={{ width: 56 }} value={d.qualite ?? 0} onChange={(e) => set({ qualite: Math.min(base.qualiteMax, Math.max(0, Number(e.target.value) || 0)) || undefined })} />
          </label>
        )}
        <label className="muted small">
          <input type="checkbox" checked={!!d.corrompu} onChange={(e) => set({ corrompu: e.target.checked || undefined })} /> Corrompu
        </label>
      </div>

      {d.implicites?.length > 0 && <div className="section-title">Modificateurs implicites</div>}
      {(d.implicites || []).map((l, i) => (
        <AffixRow key={`i${i}`} o={o} l={l} lang={lang} onChange={(p) => ligne('implicites', i, p)} />
      ))}

      <div className="section-title">
        Affixes — {places.prefixes}/{places.maxPrefixes} préfixes, {places.suffixes}/{places.maxSuffixes} suffixes
      </div>
      {d.mods.length === 0 && <div className="muted small">Aucun affixe pour l'instant.</div>}
      {d.mods.map((l, i) => (
        <AffixRow key={`${l.id}-${i}`} o={o} l={l} lang={lang} genreBase={base.genre} pal={pal} groupes={groupes} niveau={d.niveauObjet} onChange={(p) => ligne('mods', i, p)} removable />
      ))}
      <div className="row wrap" style={{ marginTop: 6 }}>
        {['prefixe', 'suffixe'].map((g) => {
          const plein = g === 'prefixe' ? places.prefixes >= places.maxPrefixes : places.suffixes >= places.maxSuffixes;
          return (
            <button key={g} className={`btn small ${ajout === g ? 'active' : ''}`} disabled={plein} onClick={() => setAjout(ajout === g ? null : g)}>
              + {GENRE[g]}
            </button>
          );
        })}
      </div>
      {ajout && (
        <AffixChoice
          o={o}
          d={d}
          genre={ajout}
          lang={lang}
          pal={pal}
          onPick={(m) => {
            set({ mods: [...d.mods, { id: m.id, valeurs: valeursMax(m) }] });
            setAjout(null);
          }}
        />
      )}

      {base.chassesMax > 0 && (
        <>
          <div className="section-title">Châsses et runes</div>
          <div className="row wrap">
            <label className="muted small">
              Châsses{' '}
              <select className="input" value={nbChasses} onChange={(e) => { const n = Number(e.target.value); set({ chasses: n || undefined, runes: (d.runes || []).slice(0, n) }); }}>
                {Array.from({ length: base.chassesMax + 1 }, (_, n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          {Array.from({ length: nbChasses }, (_, i) => (
            <select
              key={i}
              className="input"
              style={{ width: '100%', marginTop: 4 }}
              value={d.runes?.[i] || ''}
              aria-label={`Châsse ${i + 1}`}
              onChange={(e) => {
                const runes = [...(d.runes || [])];
                runes[i] = e.target.value;
                set({ runes: runes.filter(Boolean), statsRunes: undefined, lignesRunes: undefined });
              }}
            >
              <option value="">Châsse {i + 1} : vide</option>
              {runesPossibles.map((a) => (
                <option key={a.id} value={a.id}>
                  {pick(a.nom, lang)} — {pick(effetAugmentation(o, a, base)?.texte, lang)?.join(' ; ')}
                </option>
              ))}
            </select>
          ))}
          {d.statsRunes && !d.runes?.length && <div className="muted small">Runes du texte copié : on ne connaît que leur effet total (gardé tel quel).</div>}
        </>
      )}

      <div className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}>
        {onBack ? <button className="btn small ghost" onClick={onBack}>← Autre base</button> : <span />}
        <button className="btn" disabled={!!apercu.erreur} onClick={onEquip}>Équiper</button>
      </div>
    </div>
  );
}

/** Une ligne d'affixe : texte (dans la langue choisie), Palier modifiable, curseur par valeur */
function AffixRow({ o, l, lang, genreBase, pal, groupes, niveau, onChange, removable }) {
  const mod = o.mods.get(l.id);
  if (!mod) return null;
  const vals = l.valeurs || valeursMax(mod);
  const p = pal?.get(mod.id);
  const tiers = p ? (groupes.get(`${mod.genre}|${mod.groupe}`) || []).map((m, i) => [m, i + 1]).filter(([m]) => m && (!niveau || m.niveau <= niveau || m.id === mod.id)) : [];
  // nom de l'affixe accordé au genre de la base (« Virile » sur une Tiare), comme en jeu
  const nom = mod.nom ? (lang === 'en' ? mod.nom.en : nomAccorde(mod.nom.fr, genreBase)) : null;
  return (
    <div className="affix-edit">
      <div className="row" style={{ gap: 6 }}>
        <div className="grow" style={{ minWidth: 0 }}>
          {lignesMod(o, mod, l.valeurs, lang).map((t, i) => (
            <div key={i} className="affix-text">{t}</div>
          ))}
          <div className="muted small">
            {GENRE[mod.genre] || 'Implicite'}
            {nom ? ` « ${nom} »` : ''} · niveau {mod.niveau} <MarqueNonOfficiel si={mod.maison} />
          </div>
        </div>
        {tiers.length > 1 && (
          <select
            className="input"
            aria-label="Palier"
            value={mod.id}
            onChange={(e) => {
              const m = o.mods.get(e.target.value);
              onChange({ id: m.id, valeurs: valeursMax(m) });
            }}
          >
            {tiers.map(([m, n]) => (
              <option key={m.id} value={m.id}>Palier {n}{m.niveau ? ` (niv. ${m.niveau})` : ''}</option>
            ))}
          </select>
        )}
        {removable && (
          <button className="btn small ghost danger" aria-label="Retirer cet affixe" onClick={() => onChange(null)}>✕</button>
        )}
      </div>
      {mod.stats.map(([sid, a, b], i) => {
        const min = Math.min(a, b);
        const max = Math.max(a, b);
        if (min === max) return null;
        return (
          <input
            key={sid}
            type="range"
            className="affix-range"
            min={min}
            max={max}
            step="1"
            value={vals[i]}
            aria-label={`Valeur ${i + 1} (${min} à ${max})`}
            onChange={(e) => onChange({ valeurs: vals.map((v, j) => (j === i ? Number(e.target.value) : v)) })}
          />
        );
      })}
    </div>
  );
}

/** Choix d'un affixe à ajouter : un par famille (le plus haut Palier permis par le niveau de l'objet) */
function AffixChoice({ o, d, genre, lang, pal, onPick }) {
  const [q, setQ] = useState('');
  const groupes = useMemo(() => {
    const g = new Map();
    for (const m of affixesAjoutables(o, d, { genre, niveau: d.niveauObjet })) {
      const k = m.groupe;
      const best = g.get(k);
      if (!best || m.niveau > best.niveau) g.set(k, m);
    }
    return [...g.values()].map((m) => ({ m, texte: lignesMod(o, m, null, lang), p: pal.get(m.id) }));
  }, [o, d, genre, lang, pal]);
  const n = q.trim().toLowerCase();
  const list = groupes.filter((x) => !n || x.texte.join(' ').toLowerCase().includes(n) || (x.m.etiquettes || []).some((e) => pick(o.etiquettes[e], lang).toLowerCase().includes(n)));
  return (
    <div className="gem-picker">
      <input className="input" style={{ width: '100%' }} placeholder={`Rechercher un ${GENRE[genre].toLowerCase()} (ex : vie, feu, vitesse)…`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="result-list gem-picker-list" style={{ marginTop: 6 }}>
        {list.length === 0 && <div className="empty">Aucun {GENRE[genre].toLowerCase()} disponible.</div>}
        {list.map(({ m, texte, p }) => (
          <div key={m.id} className="result" {...pressable(() => onPick(m))}>
            <div className="grow" style={{ minWidth: 0 }}>
              {texte.map((t, i) => (
                <div key={i} className="affix-text">{t}</div>
              ))}
              <div className="sub">
                {p ? `Palier ${p.palier} sur ${p.nombre}` : ''} · niveau {m.niveau} <MarqueNonOfficiel si={m.maison?.includes('effets')} />
                {(m.etiquettes || []).map((e) => (
                  <span key={e} className="tag">{pick(o.etiquettes[e], lang) || e}</span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
