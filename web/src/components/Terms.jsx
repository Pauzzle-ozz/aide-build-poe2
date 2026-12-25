// Mots soulignés comme dans le jeu : termes du glossaire officiel (définition au survol)
// et noms de gemmes / passifs / uniques (infobulle du jeu + lien vers le wiki ou l'arbre).
// Les deux langues sont reconnues (notes en français, infobulles en anglais avec le bouton FR / EN) ;
// la définition s'affiche dans la langue choisie, avec le terme dans l'autre langue.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PassiveTooltip, GemTooltip, ItemTooltip } from './Tooltips.jsx';
import { NonOfficiel } from './NonOfficiel.jsx';
import { useLang } from '../lang.jsx';
import { isTouchInput } from '../mobile.js';
import { useRetour } from '../tel/retour.jsx';

const OUVRIR = 140; // la souris se pose sur le mot : en traversant un texte, rien ne s'ouvre
const FERMER = 60;
const DANS_UN_BOUTON = 'button, a, [role="button"]'; // là, un clic sur le mot reste un clic sur le bouton

const Ctx = createContext(null);
export const TermsCtx = Ctx;
export const useTerms = () => useContext(Ctx);

/** Texte avec les termes du jeu soulignés, selon le contexte le plus proche (notes, carte, définition…) */
export function Lk({ children }) {
  const t = useContext(Ctx);
  return t && typeof children === 'string' ? t.linkify(children) : children;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const B = '(?<![\\p{L}\\p{N}])';
const A = '(?![\\p{L}\\p{N}])';
// noms anglais de gemmes qui sont aussi des mots français (« Rend accessible… », « Invocation de Molosse infernal »)
const MOTS_FRANCAIS = new Set(['Invocation', 'Rend', 'Requiem']);
// « Augmentation » est aussi le nom des objets à enchâsser (runes, noyaux) : dans « 12 % d'Augmentation de… », ce serait
// la mauvaise définition. On ne le souligne que dans les tournures qui parlent de ces objets.
const TOURNURES = { augment: ["châsse d'augmentation", "châsses d'augmentation", 'augmentation enchâssée', 'augmentations enchâssées'] };

function buildIndex(data) {
  // termes du glossaire (insensibles à la casse), formes françaises prioritaires
  const forms = { ...(data.glossary?.formsEn || {}), ...(data.glossary?.forms || {}) };
  if (forms.augmentation) {
    for (const t of TOURNURES.augment) forms[t] = forms.augmentation;
    delete forms.augmentation;
    delete forms.augmentations;
  }
  const fkeys = Object.keys(forms).sort((a, b) => b.length - a.length);
  const kwRe = fkeys.length ? new RegExp(`${B}(${fkeys.map(esc).join('|')})${A}`, 'giu') : null;

  // noms propres du jeu (sensibles à la casse), dans les deux langues : gemmes, Talents éminents et charnières, uniques
  const ents = new Map();
  const put = (name, v) => {
    if (!name || name.length < 4 || ents.has(name)) return;
    ents.set(name, v);
  };
  for (const n of Object.values(data.tree.nodes)) {
    if (n.type === 'keystone' || n.type === 'notable') {
      put(n.name, { kind: 'node', id: n.id });
      put(n.nameEn, { kind: 'node', id: n.id });
    }
  }
  for (const g of data.gems) {
    put(g.name, { kind: 'gem', id: g.id });
    if (!MOTS_FRANCAIS.has(g.nameEn)) put(g.nameEn, { kind: 'gem', id: g.id });
  }
  for (const u of data.items.uniques) {
    put(u.name, { kind: 'unique', id: u.id });
    put(u.nameEn, { kind: 'unique', id: u.id });
  }
  const ekeys = [...ents.keys()].sort((a, b) => b.length - a.length);
  const entRe = ekeys.length ? new RegExp(`${B}(${ekeys.map(esc).join('|')})${A}`, 'gu') : null;
  return { forms, kwRe, ents, entRe };
}

/**
 * Découpe un texte en morceaux, avec les termes reconnus soulignés.
 * enter / leave : réaction au survol ; click : réaction au clic (les deux peuvent être combinés).
 * tap : réaction au clic seulement quand elle renvoie true (sinon le clic continue son chemin) ; menu : au clic droit.
 */
export function makeLinkify(index, { enter, leave, click, tap, menu }) {
  const props = (target) => ({
    ...(enter ? { onMouseEnter: (e) => enter(e, target), onMouseLeave: (e) => leave?.(e, target) } : {}),
    ...(click
      ? { onClick: (e) => (e.stopPropagation(), click(target, e)) }
      : tap
        ? { onClick: (e) => tap(target, e) && e.stopPropagation() }
        : {}),
    ...(menu ? { onContextMenu: (e) => menu(target, e) } : {}),
  });
  return (text, keyBase = 't') => {
    if (!text) return text;
    const out = [];
    let k = 0;
    const pushKw = (s) => {
      if (!index.kwRe) return out.push(s);
      let last = 0;
      for (const m of s.matchAll(index.kwRe)) {
        const slug = index.forms[m[0].toLowerCase()];
        if (!slug) continue;
        if (m.index > last) out.push(s.slice(last, m.index));
        out.push(
          <span key={`${keyBase}-${k++}`} className={`kw${click ? ' click' : ''}`} {...props({ kind: 'kw', slug })}>
            {m[0]}
          </span>,
        );
        last = m.index + m[0].length;
      }
      if (last < s.length) out.push(s.slice(last));
    };
    if (!index.entRe) {
      pushKw(text);
      return out;
    }
    let last = 0;
    for (const m of text.matchAll(index.entRe)) {
      const ent = index.ents.get(m[0]);
      if (m.index > last) pushKw(text.slice(last, m.index));
      out.push(
        <span key={`${keyBase}-${k++}`} className={`ent ent-${ent.kind}${click ? ' click' : ''}`} {...props(ent)}>
          {m[0]}
        </span>,
      );
      last = m.index + m[0].length;
    }
    if (last < text.length) pushKw(text.slice(last));
    return out;
  };
}

export function TermsProvider({ data, page, children, onWiki, onNode }) {
  const [pop, setPop] = useState(null);
  useEffect(() => setPop(null), [page]); // la définition ouverte ne suit pas d'une page à l'autre
  const minuterie = useRef(null);
  const epinglee = useRef(false);
  epinglee.current = !!pop?.epinglee;
  const index = useMemo(() => buildIndex(data), [data]);

  const api = useMemo(() => {
    const ouvrir = (e, target, epingler) => {
      clearTimeout(minuterie.current);
      const mot = e.currentTarget;
      const r = mot.getBoundingClientRect();
      const p = { mot, rect: { left: r.left, top: r.top, bottom: r.bottom }, target, stack: [], epinglee: epingler, dansBouton: !!mot.closest(DANS_UN_BOUTON) };
      if (epingler) setPop(p);
      else minuterie.current = setTimeout(() => mot.isConnected && !epinglee.current && setPop(p), OUVRIR);
    };
    // au survol, la définition s'affiche mais la souris passe au travers ; elle ne retient ni un mouvement, ni un clic
    const enter = (e, target) => {
      if (!isTouchInput() && !epinglee.current) ouvrir(e, target, false);
    };
    const leave = () => {
      if (epinglee.current) return;
      clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => setPop((p) => (p?.epinglee ? p : null)), FERMER);
    };
    // un clic sur le mot (ou un toucher) la garde ouverte
    const tap = (target, e) => {
      if (!isTouchInput() && e.currentTarget.closest(DANS_UN_BOUTON)) return false;
      ouvrir(e, target, true);
      return true;
    };
    const menu = (target, e) => {
      if (e.defaultPrevented || isTouchInput()) return;
      e.preventDefault();
      ouvrir(e, target, true);
    };
    return { linkify: makeLinkify(index, { enter, leave, tap, menu }), index, data, onWiki, onNode };
  }, [index, data, onWiki, onNode]);
  useEffect(() => () => clearTimeout(minuterie.current), []);

  // mot retiré de la page (fiche fermée, liste filtrée) : la souris ne le « quitte » jamais, on ferme sa définition nous-mêmes
  useEffect(() => {
    if (!pop || pop.epinglee) return;
    const t = setInterval(() => { if (!pop.mot.isConnected) setPop(null); }, 150);
    return () => clearInterval(t);
  }, [pop]);

  // gardée ouverte : un clic ailleurs ou Échap la ferme
  useEffect(() => {
    if (!pop?.epinglee) return;
    const down = (e) => {
      if (!e.target.closest?.('.term-popup, .kw, .ent')) setPop(null);
    };
    const key = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      setPop(null);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [!!pop?.epinglee]);

  const close = () => setPop(null);
  useRetour(pop?.epinglee, close);
  const go = (target) => setPop((p) => (p ? { ...p, target, stack: [...p.stack, p.target] } : p));
  const back = () => setPop((p) => (p && p.stack.length ? { ...p, target: p.stack[p.stack.length - 1], stack: p.stack.slice(0, -1) } : p));
  // dans la fenêtre de définition : les mots soulignés s'ouvrent d'un clic (avec « retour »)
  const nested = useMemo(() => ({ linkify: makeLinkify(index, { click: go }) }), [index]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {pop && (
        <TermPopup pop={pop} data={data} nested={nested} go={go} back={back} close={close} onWiki={onWiki} onNode={onNode} />
      )}
    </Ctx.Provider>
  );
}

/** Au survol, elle ne fait que montrer ; ses boutons et ses mots ne servent que gardée ouverte. */
function TermPopup({ pop, data, nested, go, back, close, onWiki, onNode }) {
  const ref = useRef(null);
  const { L } = useLang();
  const [pos, setPos] = useState({ left: pop.rect.left, top: pop.rect.bottom + 6 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.min(pop.rect.left, window.innerWidth - w - 10);
    let top = pop.rect.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, pop.rect.top - h - 6);
    setPos({ left: Math.max(8, left), top });
  }, [pop]);

  const t = pop.target;
  let body = null;
  let actions = null;
  if (t.kind === 'kw') {
    const e = data.glossary?.entries?.[t.slug];
    body = e ? (
      <div className="kw-pop">
        <div className="kw-title">{e.t}</div>
        {e.tEn && e.tEn !== e.t && <div className="kw-other">{L.other} : {e.tEn}</div>}
        <div
          className="kw-def"
          onClick={(ev) => {
            const k = ev.target.closest?.('.kw')?.dataset?.k;
            if (k && data.glossary.entries[k]) go({ kind: 'kw', slug: k });
          }}
          dangerouslySetInnerHTML={{ __html: e.d }}
        />
        <NonOfficiel maison={e.maison} anglais={e.frManquant} />
        <div className="kw-foot">{e.maison?.includes('definition') ? 'Définition du jeu, traduite par le projet' : 'Définition officielle du jeu'}{pop.epinglee && e.d.includes('class="kw"') ? `. ${isTouchInput() ? 'Touchez' : 'Cliquez sur'} un mot souligné pour sa définition.` : ''}</div>
      </div>
    ) : (
      <div className="kw-pop">Terme inconnu.</div>
    );
  } else if (t.kind === 'gem') {
    const g = data.gemsById.get(t.id);
    body = <GemTooltip gem={g} floating={false} />;
    actions = <button className="btn small" onClick={() => { onWiki('gemmes', g.id); close(); }}>Voir dans le wiki</button>;
  } else if (t.kind === 'node') {
    const n = data.tree.nodes[t.id];
    body = <PassiveTooltip node={n} graph={data.graph} build={{ tree: { nodes: [], attributes: {} } }} floating={false} />;
    actions = (
      <>
        <button className="btn small" onClick={() => { onNode(n.id); close(); }}>Voir dans l'arbre</button>
        <button className="btn small" onClick={() => { onWiki('passifs', n.id); close(); }}>Wiki</button>
      </>
    );
  } else if (t.kind === 'unique') {
    const u = data.items.uniques.find((x) => x.id === t.id);
    body = <ItemTooltip item={{ ...u, rarity: 'UNIQUE', implicitsFr: u.implicits, explicitsFr: u.explicits }} floating={false} />;
    actions = <button className="btn small" onClick={() => { onWiki('uniques', u.id); close(); }}>Voir dans le wiki</button>;
  }

  return (
    <div ref={ref} className={`term-popup ${pop.epinglee ? 'epinglee' : ''}`} style={pos}>
      {pop.epinglee && (
        <button className="sheet-close term-close" aria-label="Fermer la définition" onClick={close}>
          ✕
        </button>
      )}
      {pop.stack.length > 0 && (
        <button className="btn small ghost" style={{ marginBottom: 4 }} onClick={back}>
          ← retour
        </button>
      )}
      <Ctx.Provider value={nested}>{body}</Ctx.Provider>
      {!pop.epinglee && <div className="kw-foot">{pop.dansBouton ? 'Clic droit' : 'Clic'} sur le mot : garder cette carte ouverte</div>}
      {pop.epinglee && t.kind !== 'kw' && <div className="kw-foot">{isTouchInput() ? 'Touchez' : 'Cliquez sur'} un mot souligné pour sa définition</div>}
      {pop.epinglee && actions && <div className="row wrap" style={{ justifyContent: 'center', marginTop: 6 }}>{actions}</div>}
    </div>
  );
}
