import { useEffect, useMemo, useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import { PassiveTooltip, ItemTooltip, GemTooltip, ArtisanatTooltip } from '../components/Tooltips.jsx';
import PassiveIcon from '../components/PassiveIcon.jsx';
import { NonOfficiel } from '../components/NonOfficiel.jsx';
import Obtention from '../components/Obtention.jsx';
import { GemIcon } from './SkillsPanel.jsx';
import Icone from '../components/Icone.jsx';
import { isSandbox } from '../sandbox.js';
import { nouvelObjet } from '@core/items-editeur.mjs';
import { equipementVerrouille } from '@core/equipement.mjs';
import { img } from '../api.js';
import { gemClassLabel } from '../gem-classes.js';
import { SLOT_LABEL, ensembleDuSlot, nombreEnsembles } from '@core/build-model.mjs';
import { pressable } from '../a11y.js';
import { passiveSections, gemSections, uniqueSections, baseSections, glossarySections, artisanatSections, augmentationSections, THEMES, itemLevel, defenceLabel } from '../library-sections.js';
import { useLang } from '../lang.jsx';
import { lignesMod } from '@core/items-model.mjs';

const TABS = [
  ['passives', 'Passifs'],
  ['gems', 'Gemmes'],
  ['uniques', 'Uniques'],
  ['bases', 'Bases'],
  ['artisanat', 'Artisanat'],
  ['augmentations', 'Augmentations'],
  ['glossary', 'Glossaire'],
];
/** Onglets sans choix de personnage : la même chose pour tous. */
const COMMUNS = ['artisanat', 'augmentations', 'glossary'];
/** Onglet -> genre d'objet dans « Comment l'obtenir » (src/core/obtention.mjs). */
const GENRE = { artisanat: 'artisanat', augmentations: 'augmentations', gems: 'gemmes', uniques: 'uniques', bases: 'bases' };
const TYPE_FR = { notable: 'Notable', keystone: 'Clé de voûte', normal: 'Petit passif', jewel: 'Châsse de joyau' };
const KIND_FR = { skill: 'Aptitude', support: 'Soutien', spirit: 'Esprit', meta: 'Méta', lineage: 'Lignage' };
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe');

/** Le wiki : tout ce que contient le jeu, sans lien avec un build ; un bouton permet d'essayer dans le bac à sable. */
export default function LibraryPanel({ data, build, doOps, aller, montrer, query, essayerEnBac }) {
  const { graph } = data;
  const [cls, setCls] = useState(build.class);
  const [tab, setTab] = useState('gems');
  const { lang } = useLang();
  const [q, setQ] = useState('');
  const [theme, setTheme] = useState('all');
  const [sel, setSel] = useState(null);
  const [closed, setClosed] = useState({});
  const listRef = useRef(null);

  useEffect(() => {
    if (query?.q) {
      setQ(query.q);
      setCls('all');
    }
  }, [query]);
  useEffect(() => {
    setSel(null);
    listRef.current?.scrollTo(0, 0);
  }, [cls, tab]);
  const lib = useMemo(() => ({ ...data, baseSubType: new Map(data.items.bases.map((b) => [b.nameEn, b.pob?.subType])) }), [data]);
  const dist = useMemo(() => (cls === 'all' ? null : graph.distances({ class: cls, ascendancy: null, tree: { nodes: [] } })), [cls, graph]);

  const sectionsDe = (onglet, classe) => {
    if (onglet === 'passives') return passiveSections(lib, classe, { theme, dist });
    if (onglet === 'gems') return gemSections(lib, classe);
    if (onglet === 'uniques') return uniqueSections(lib, classe);
    if (onglet === 'glossary') return glossarySections(lib);
    if (onglet === 'artisanat') return artisanatSections(lib, lang);
    if (onglet === 'augmentations') return augmentationSections(lib, lang);
    return baseSections(lib, classe);
  };
  /** Ouvre la fiche d'un autre objet. retour : la fiche d'où l'on vient, pour y revenir. */
  const ouvrirFiche = (genre, id, retour = null) => {
    const onglet = Object.keys(GENRE).find((t) => GENRE[t] === genre);
    const contient = (s) => s.items.some((x) => x.id === id);
    let classe = cls;
    let sec = sectionsDe(onglet, cls).find(contient);
    if (!sec) sec = sectionsDe(onglet, (classe = 'all')).find(contient);
    if (sec) montrerFiche({ it: sec.items.find((x) => x.id === id), sec, retour }, onglet, classe);
  };
  const montrerFiche = (fiche, onglet, classe) => {
    setQ('');
    setCls(classe);
    setTab(onglet);
    setClosed((c) => ({ ...c, [fiche.sec?.id]: false }));
    // changer d'onglet ferme la fiche ouverte : la nouvelle s'ouvre juste après
    setTimeout(() => {
      setSel(fiche);
      document.getElementById(`lib-${fiche.sec?.id}`)?.scrollIntoView({ block: 'start' });
    });
  };
  // ouvert depuis une recette ou une autre page : la fiche de cet objet
  useEffect(() => {
    if (query?.fiche) ouvrirFiche(query.fiche.genre, query.fiche.id);
  }, [query]);

  const sections = useMemo(() => {
    let secs = sectionsDe(tab, cls);
    const n = norm(q.trim());
    if (n) {
      const hay = (it) =>
        norm([it.name, it.nameEn, it.base, it.classFr, it.category, ...(it.stats || []), ...(it.tags || []), ...(it.explicits || []), ...(it.implicits || []), it.description].join(' '));
      secs = secs.map((s) => ({ ...s, items: s.items.filter((it) => n.split(' ').every((w) => hay(it).includes(w))) }));
    }
    // masquer les sections vides (et les titres sans contenu)
    const out = [];
    for (let i = 0; i < secs.length; i++) {
      const s = secs[i];
      if (s.depth === 1) {
        let total = 0;
        for (let j = i + 1; j < secs.length && secs[j].depth !== 1; j++) total += secs[j].items.length;
        if (total) out.push({ ...s, total });
      } else if (s.items.length) out.push(s);
    }
    return out;
  }, [tab, cls, q, theme, lib, dist, lang]);

  const total = sections.filter((s) => s.depth === 2).reduce((a, s) => a + s.items.length, 0);
  const firstCommon = sections.find((s) => s.common)?.id;
  const goTo = (id) => {
    setClosed((c) => ({ ...c, [id]: false }));
    document.getElementById(`lib-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const showInTree = (node) => {
    const ids = node.ids || [node.id];
    montrer(ids, { zoom: ids.length > 1 ? 0.03 : undefined });
  };

  return (
    <Page titre="Wiki" className="library">
      {/* Choix du personnage (inutile pour l'artisanat et le glossaire, communs à tous) */}
      {!COMMUNS.includes(tab) && <div className="lib-classes">
        <span className="lib-label">Personnage</span>
        {graph.classes.map((c) => (
          <button key={c.id} className={`lib-class ${cls === c.id ? 'on' : ''}`} onClick={() => setCls(c.id)} title={`${c.name} : ${c.ascendancies.map((a) => a.name).join(', ')}`}>
            <span className="portrait" style={{ backgroundImage: c.background ? `url(/assets/${c.background.image})` : undefined }} />
            <span className="nm">{c.name}</span>
            {c.id === build.class && <span className="mine">{isSandbox(build) ? 'bac à sable' : 'votre build'}</span>}
          </button>
        ))}
        <button className={`lib-class all ${cls === 'all' ? 'on' : ''}`} onClick={() => setCls('all')}>
          <span className="portrait">✦</span>
          <span className="nm">Toutes</span>
        </button>
      </div>}

      <div className="row wrap" style={{ margin: '8px 0', gap: 6 }}>
        {TABS.map(([id, label]) => (
          <button
            key={id}
            className={`btn ${tab === id ? 'active' : ''}`}
            // la fiche ouverte appartient à l'onglet quitté : la fermer dans le même rendu
            onClick={() => {
              setSel(null);
              setTab(id);
            }}
          >
            {label}
          </button>
        ))}
        <input className="input grow" style={{ minWidth: 180 }} aria-label="Filtrer le wiki" placeholder="Filtrer (nom, effet, mot-clé…)" value={q} onChange={(e) => setQ(e.target.value)} />
        {tab === 'passives' && (
          <select className="input" value={theme} onChange={(e) => setTheme(e.target.value)} title="Thème des passifs">
            {THEMES.map(([k]) => <option key={k} value={k}>{k === 'all' ? 'Tous les thèmes' : k}</option>)}
          </select>
        )}
        <span className="small muted">{total} élément{total > 1 ? 's' : ''}</span>
      </div>

      <div className="lib-body">
        {/* Sommaire */}
        <nav className="lib-nav">
          {sections.map((s, i) => {
            if (s.depth === 1) {
              return (
                <div key={s.id}>
                  {s.id === firstCommon && <div className="lib-nav-sep">Communs à toutes les classes</div>}
                  <div className={`lib-nav-h ${s.common ? 'common' : ''}`} {...pressable(() => goTo(s.id))}>
                    {s.title} <span className="cnt">({s.total})</span>
                  </div>
                </div>
              );
            }
            // intertitre quand le groupe change (« Gemmes d'aptitude », « Gemmes d'esprit », « Soutiens rouges »…)
            const group = s.groupe;
            const prev = sections[i - 1];
            const prevGroup = prev?.depth === 2 ? prev.groupe : null;
            return (
              <div key={s.id}>
                {group && group !== prevGroup && <div className="lib-nav-g">{group}</div>}
                <div className={`lib-nav-i ${group ? 'sub' : ''}`} {...pressable(() => goTo(s.id))}>
                  {s.title} <span className="cnt">({s.items.length})</span>
                </div>
              </div>
            );
          })}
          {!sections.length && <div className="empty">Rien ne correspond.</div>}
        </nav>

        {/* Liste rangée */}
        <div className="lib-list" ref={listRef}>
          {sections.map((s) =>
            s.depth === 1 ? (
              <div key={s.id} id={`lib-${s.id}`} className={`lib-h1 ${s.common ? 'common' : ''}`}>
                {s.id === firstCommon && cls !== 'all' && <div className="lib-common-banner">Éléments communs à toutes les classes</div>}
                <div className="t">{s.title}</div>
                {s.hint && <div className="h">{s.hint}</div>}
              </div>
            ) : (
              <div key={s.id} id={`lib-${s.id}`} className="lib-sec">
                <div className="lib-h2" {...pressable(() => setClosed((c) => ({ ...c, [s.id]: !c[s.id] })), { 'aria-expanded': !closed[s.id] })}>
                  <span className="arrow" aria-hidden="true">{closed[s.id] ? '▸' : '▾'}</span> {s.groupe ? `${s.groupe} : ${s.title[0].toLowerCase()}${s.title.slice(1)}` : s.title}
                  <span className="cnt">({s.items.length})</span>
                  {s.hint && <span className="h">{s.hint}</span>}
                </div>
                {!closed[s.id] && (
                  <div className={`lib-grid ${tab}`}>
                    {s.items.map((it) => (
                      <Entry key={`${s.id}-${it.id}`} tab={tab} it={it} graph={graph} build={build} sprites={data.sprites} dist={dist} on={sel?.it?.id === it.id} onClick={() => setSel({ it, sec: s })} />
                    ))}
                  </div>
                )}
              </div>
            ),
          )}
        </div>

        {/* Détails (sur téléphone : fiche en bas de l'écran, par-dessus la liste) */}
        <div className={`lib-detail ${sel ? 'open' : ''}`}>
          {sel && (
            <button className="sheet-close lib-detail-close" aria-label="Fermer la fiche" onClick={() => setSel(null)}>
              ✕
            </button>
          )}
          {!sel ? (
            <div className="empty">
              Choisissez un élément.
              <p className="small">
                {COMMUNS.includes(tab) ? '' : <>Le personnage choisi en haut range tout : d'abord ce qui est propre à la classe (ascendances, famille de gemmes, armes et armures adaptées), puis, en bas, ce qui est commun à toutes les classes.</>}
              </p>
            </div>
          ) : (
            <>
            {sel.retour && <button className="btn ghost small lib-retour" onClick={() => montrerFiche(sel.retour.sel, sel.retour.tab, cls)}><Icone nom="retour" taille={18} /> {sel.retour.sel.it.name}</button>}
            <Detail tab={tab} sel={sel} voir={(genre, id) => ouvrirFiche(genre, id, { sel, tab })} data={data} build={build} cls={cls} dist={dist} doOps={doOps} openPanel={aller} essayerEnBac={essayerEnBac} montrer={montrer} showInTree={showInTree} lib={lib} selectTerm={(id) => {
              const it = sections.flatMap((x) => x.items).find((x) => x.id === id) || glossarySections(lib).flatMap((x) => x.items).find((x) => x.id === id);
              if (it) setSel({ it, sec: null });
            }} />
            </>
          )}
        </div>
      </div>
    </Page>
  );
}

function Entry({ tab, it, graph, build, sprites, dist, on, onClick }) {
  if (tab === 'passives') {
    const d = dist?.get(it.id);
    return (
      <div className={`lib-entry ${on ? 'on' : ''} t-${it.type}`} {...pressable(onClick, { 'aria-pressed': on })}>
        <PassiveIcon node={it} graph={graph} build={build} sprites={sprites} taille={38} />
        <div style={{ minWidth: 0 }}>
          <div className="title">
            {it.name}
            {it.copies > 1 && <span className="muted small"> ×{it.copies}</span>}
          </div>
          <div className="sub">{it.stats.slice(0, 2).join(', ') || TYPE_FR[it.type]}</div>
        </div>
        {d != null && !it.ascendancy && <span className="pts">{d} pt{d > 1 ? 's' : ''}</span>}
      </div>
    );
  }
  if (tab === 'glossary') {
    return (
      <div className={`lib-entry ${on ? 'on' : ''}`} {...pressable(onClick, { 'aria-pressed': on })}>
        <div style={{ minWidth: 0 }}>
          <div className="title">{it.name}</div>
          <div className="sub">{it.description}</div>
        </div>
      </div>
    );
  }
  if (tab === 'gems') {
    return (
      <div className={`lib-entry ${on ? 'on' : ''}`} {...pressable(onClick, { 'aria-pressed': on })}>
        <GemIcon gem={it} support={it.kind === 'support' || it.kind === 'lineage'} />
        <div style={{ minWidth: 0 }}>
          <div className={`title gem-${it.color}`}>{it.name}</div>
          <div className="sub">{it.tags.slice(0, 4).join(', ')}</div>
        </div>
      </div>
    );
  }
  if (tab === 'artisanat' || tab === 'augmentations') {
    return (
      <div className={`lib-entry ${on ? 'on' : ''}`} {...pressable(onClick, { 'aria-pressed': on })}>
        <img className="thumb" src={img(it.iconUrl)} alt="" loading="lazy" />
        <div style={{ minWidth: 0 }}>
          <div className="title">{it.name}</div>
          <div className="sub">{[...new Set(it.stats)].slice(0, 2).join(', ') || it.description}</div>
        </div>
      </div>
    );
  }
  const unique = tab === 'uniques';
  return (
    <div className={`lib-entry ${on ? 'on' : ''}`} {...pressable(onClick, { 'aria-pressed': on })}>
      {it.iconUrl && <img className="thumb" src={img(it.iconUrl)} alt="" loading="lazy" />}
      <div style={{ minWidth: 0 }}>
        <div className="title" style={{ color: unique ? '#cf8a4a' : undefined }}>{it.name}</div>
        <div className="sub">
          {unique ? it.base : defenceLabel(it.pob?.subType) || it.classFr}, niveau {itemLevel(it)}
        </div>
      </div>
    </div>
  );
}

function Detail({ tab, sel, data, build, cls, dist, doOps, openPanel, essayerEnBac, montrer, showInTree, lib, selectTerm, voir }) {
  const { graph } = data;
  const { L, lang } = useLang();
  const it = sel.it;
  const comment = GENRE[tab] && <Obtention data={data} genre={GENRE[tab]} id={it.id} voir={voir} />;
  const bac = isSandbox(build);
  const enBac = (ops, vers) => <button className="btn small" onClick={() => essayerEnBac({ ops, vers, copie: false })}><Icone nom="fiole" taille={16} /> Essayer dans le bac à sable</button>;
  if (tab === 'glossary') {
    return (
      <div className="kw-pop">
        <div className="kw-title">{it.name}</div>
        {it.nameEn && it.nameEn !== it.name && <div className="kw-other">{L.other} : {it.nameEn}</div>}
        <div
          className="kw-def"
          onClick={(ev) => {
            const k = ev.target.closest?.('.kw')?.dataset?.k;
            if (k) selectTerm(k);
          }}
          dangerouslySetInnerHTML={{ __html: it.d }}
        />
        <NonOfficiel maison={it.maison} anglais={it.frManquant} />
        <div className="kw-foot">{it.maison?.includes('definition') ? 'Définition du jeu, traduite par le projet' : 'Définition officielle du jeu'}{it.d.includes('class="kw"') ? '. Cliquez sur un mot souligné pour sa définition.' : ''}</div>
      </div>
    );
  }
  if (tab === 'passives') {
    const sameClass = cls === build.class || cls === 'all';
    const cache = !build.tree.nodes.includes(it.id) && !!graph.raisonCache(build, it.id);
    const canAlloc = !cache && sameClass && !build.tree.nodes.includes(it.id) && graph.isAllocatable(it, build);
    const d = dist?.get(it.id);
    return (
      <>
        <div className="lib-where">{it.ascendancy ? `Ascendance ${graph.ascById[it.ascendancy]?.name} (${graph.classById[graph.ascById[it.ascendancy]?.classId]?.name})` : it.isQuestReward ? `Récompense de quête${it.quest?.name ? ` : ${it.quest.name}` : ''}` : `Arbre commun${d != null ? `, à ${d} point${d > 1 ? 's' : ''} du départ` : ''}`}{it.copies > 1 ? `, présent ${it.copies} fois` : ''}</div>
        <div className="lib-image"><PassiveIcon node={it} graph={graph} build={build} sprites={data.sprites} taille={112} cadre /></div>
        <PassiveTooltip node={it} graph={graph} build={build} floating={false} />
        <div className="row wrap" style={{ marginTop: 8, justifyContent: 'center' }}>
          {cache && <button className="btn small" onClick={() => montrer([it.id], { deblocage: true })}>Comment le débloquer</button>}
          <button className="btn small" onClick={() => showInTree(it)}>{it.copies > 1 ? `Voir les ${it.copies} dans l'arbre` : "Voir dans l'arbre"}</button>
          {canAlloc && <button className="btn small" onClick={() => doOps({ op: 'allocate', nodes: [it.id] })}>Allouer (avec chemin)</button>}
        </div>
        {!sameClass && <p className="small muted" style={{ textAlign: 'center' }}>Le build ouvert est un {graph.classById[build.class]?.name} : allocation possible seulement pour sa classe.</p>}
      </>
    );
  }
  if (tab === 'artisanat') {
    const o = data.objets;
    const donne = (it.garantit || []).map((g) => ({
      sur: `${g.sur?.[lang] || o.bases.get(g.base)?.nom[lang]}${g.mods.length > 1 ? " (l'un de ceux-ci, au hasard)" : ''}`,
      effets: g.mods.map((id) => lignesMod(o, o.mods.get(id), null, lang).join(', ')),
    }));
    const conditions = [
      it.modMin && `Le modificateur ajouté est au moins de niveau ${it.modMin} : ses Paliers les plus faibles ne tombent pas.`,
      it.objetMax && `Seulement sur un objet de niveau ${it.objetMax} ou moins.`,
      it.niveau > 1 && `Tombe dans les zones de niveau ${it.niveau} et plus.`,
    ].filter(Boolean);
    return (
      <>
        <div className="lib-where">{sel.sec?.title || "Objet d'artisanat"}</div>
        {it.iconUrl && <div className="lib-image"><img className="artisanat" src={img(it.iconUrl)} alt="" /></div>}
        <ArtisanatTooltip objet={it} donne={donne} conditions={conditions} />
        {comment}
        <p className="small muted" style={{ textAlign: 'center' }}>Pour savoir quand l'utiliser : dans le bac à sable, page Équipement, choisissez un objet et ses affixes, puis « Comment le fabriquer ».</p>
      </>
    );
  }
  if (tab === 'augmentations') {
    const o = data.objets;
    const donne = it.effets.map((e) => ({
      sur: o.categoriesAug.get(e.categorie)?.nom[lang] || e.categorie,
      effets: [...(e.texte?.[lang] || []), ...(e.texteLie?.[lang] || []).map((t) => `${L.lie} ${t}`)],
    }));
    const conditions = [
      it.niveau > 1 && `Demande le niveau ${it.niveau}.`,
      it.limite && `Limitée à ${it.limite.nombre || 1}.`,
      it.liee && 'Ne se retire plus une fois enchâssée.',
    ].filter(Boolean);
    return (
      <>
        <div className="lib-where">{o.typesAug.find((t) => t.id === it.type)?.nom[lang]}</div>
        {it.iconUrl && <div className="lib-image"><img className="artisanat" src={img(it.iconUrl)} alt="" /></div>}
        <ArtisanatTooltip objet={it} donne={donne} conditions={conditions} />
        {comment}
      </>
    );
  }
  if (tab === 'gems') {
    return (
      <>
        <div className="lib-where">{gemClassLabel(it, graph)}{it.tier ? `, Palier ${it.tier}` : ''}</div>
        {it.iconUrl && <div className="lib-image"><img className="gemme" src={img(it.iconUrl)} alt="" /></div>}
        <GemTooltip gem={it} floating={false} />
        {comment}
        {it.kind !== 'support' && it.kind !== 'lineage' && (
          <div className="row wrap" style={{ marginTop: 8, justifyContent: 'center' }}>
            {enBac([{ op: 'addSkill', gems: [it.id] }], 'skills')}
            {!bac && <button className="btn small" onClick={() => { doOps({ op: 'addSkill', gems: [it.id] }); openPanel('skills'); }}>Ajouter à votre build</button>}
          </div>
        )}
        {(it.kind === 'support' || it.kind === 'lineage') && <p className="small muted" style={{ textAlign: 'center' }}>Elle s'ajoute depuis la page Gemmes, sous l'aptitude à soutenir : seuls les soutiens compatibles avec chaque aptitude y sont proposés.</p>}
      </>
    );
  }
  const unique = tab === 'uniques';
  const sub = unique ? lib.baseSubType.get(it.baseEn) : it.pob?.subType;
  return (
    <>
      <div className="lib-where">
        {it.classFr}
        {sub ? `, défense : ${defenceLabel(sub)}` : ''}, niveau {itemLevel(it)}
      </div>
      {it.iconUrl && <div className="lib-image"><img src={img(it.iconUrl)} alt="" /></div>}
      <ItemTooltip item={unique ? { ...it, rarity: 'UNIQUE', implicitsFr: it.implicits, explicitsFr: it.explicits } : { ...it, rarity: 'NORMAL' }} floating={false} showEn />
      {comment}
      {unique && (
        <div className="row wrap" style={{ marginTop: 8, justifyContent: 'center' }}>
          {!bac && enBac([{ op: 'equip', slot: it.itemClass === 'Jewel' ? 'joyau' : it.slots[0], unique: it.id }], 'items')}
          {!equipementVerrouille(build) && it.itemClass === 'Jewel' && <button className="btn small" onClick={async () => (await doOps({ op: 'equip', slot: 'joyau', unique: it.id })) && openPanel('items')}>Enchâsser dans une Châsse libre</button>}
          {!equipementVerrouille(build) && it.slots.filter((slot) => ensembleDuSlot(slot) <= nombreEnsembles(build, graph)).map((slot) => (
            <button key={slot} className="btn small" onClick={() => { doOps({ op: 'equip', slot, unique: it.id }); openPanel('items'); }}>{bac ? 'Équiper' : 'Équiper sur votre build'} : {SLOT_LABEL[slot] || slot}</button>
          ))}
        </div>
      )}
      {!unique && (it.slots?.length > 0 || it.itemClass === 'Jewel') && (
        <div className="row wrap" style={{ marginTop: 8, justifyContent: 'center' }}>
          <button className="btn small" onClick={() => essayerEnBac({ ops: [{ op: 'equip', slot: it.itemClass === 'Jewel' ? 'joyau' : it.slots[0], item: nouvelObjet(data.objets.bases.get(it.id), { niveau: 100 }) }], copie: false })}><Icone nom="fiole" taille={16} /> Le fabriquer dans le bac à sable</button>
        </div>
      )}
    </>
  );
}
