import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PassiveTooltip, blockedHint } from './Tooltips.jsx';
import { useHoverCard } from './HoverCard.jsx';
import { EffetObjet, EffetPassif } from './Ecarts.jsx';
import Icone from './Icone.jsx';
import Deblocage from './Deblocage.jsx';
import { useCalcul } from '../calcul.js';
import { useEnsemble } from '../ensemble.js';
import { nomObjet, useLang } from '../lang.jsx';
import { chassesJoyaux, genreChasse } from '@core/joyaux.mjs';
import { useIsMobile, isTouchInput } from '../mobile.js';
import { useRetour } from '../tel/retour.jsx';
import { COULEUR_RAYON, TYPE_OVERLAY, WEAPON_SET_COLOR, weaponSetLabel, weaponSetBanner, jewelRadiiShown } from '../tree-style.js';

// Taille des sprites dans le repère de l'arbre (PoB dessine 2 × la taille de texture)
const NODE_SCALE = 0.62;
const MIN_S = 0.012;
const MAX_S = 1.4;
const CELL = 600;
const TAP_SLOP = 10; // au-delà de ce déplacement (px), un toucher devient un glissement
const clampScale = (s) => Math.max(MIN_S, Math.min(MAX_S, s));
const ATTRS = [
  ['Strength', 'Force', 'str'],
  ['Dexterity', 'Dextérité', 'dex'],
  ['Intelligence', 'Intelligence', 'int'],
];

// rayon (repère de l'arbre) de la zone cliquable et de l'anneau d'Ensemble d'armes
const nodeRadius = (n) => (n.isQuestReward ? 100 : n.type === 'keystone' ? 140 : n.type === 'notable' || n.type === 'jewel' ? 95 : n.type === 'ascendancyStart' ? 60 : 70);

function loadImage(src) {
  const im = new Image();
  im.decoding = 'async';
  im.src = src;
  return im;
}

/** Coût en points d'un chemin (les nœuds gratuits ne coûtent rien) */
export function pathCost(graph, path) {
  return path ? path.filter((id) => !graph.node(id)?.isFreeAllocate).length : null;
}

function TreeView({ tree, graph, sprites, build, onAscendance, onAllocate, onDeallocate, onSetAttribute, onChooseVariant, objets, onJoyau, onFiche, focusCmd, search, highlight, actif = true, outils }) {
  const { lang } = useLang();
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const view = useRef({ s: 0.08, ox: 0, oy: 0, init: false });
  const imgs = useRef({ atlases: [], asc: {} });
  const dirty = useRef(true);
  const anim = useRef(null);
  const drag = useRef(null);
  const state = useRef({});
  const [hover, setHover] = useState(null);
  const hc = useHoverCard(); // infobulle du passif survolé (un clic droit l'épingle)
  const [attrPick, setAttrPick] = useState(null);
  const [variantPick, setVariantPick] = useState(null);
  const [cache, setCache] = useState(null); // passif caché dont on montre la marche à suivre
  const [joyauPick, setJoyauPick] = useState(null); // Châsse de Joyau attribuée qu'on vient de cliquer
  const calcul = useCalcul();
  const [cursor, setCursor] = useState('');
  // Au doigt : passif touché (fiche en bas d'écran avec « Allouer » / « Retirer »), gestes en cours
  const [picked, setPicked] = useState(null);
  const touches = useRef(new Map());
  const gesture = useRef(null);
  const mobile = useIsMobile();
  // Mode d'allocation : 0 = arbre commun, 1 à 3 = Points de Talent de l'Ensemble d'armes n°N
  const [mode, setMode] = useState(0);
  // attribuer des points à un ensemble, c'est aussi le tenir ; l'arbre commun ne change pas celui qu'on tient
  const { ensemble, choisir: tenir } = useEnsemble();
  const choisirMode = (m) => {
    setMode(m);
    if (m) tenir(m);
  };

  // --- Images (atlas + fonds)
  useEffect(() => {
    imgs.current.atlases = sprites.atlases.map((a) => {
      const im = loadImage(`/assets/${a}`);
      im.onload = () => (dirty.current = true);
      return im;
    });
  }, [sprites]);
  const ascImg = (rel) => {
    if (!rel) return null;
    let im = imgs.current.asc[rel];
    if (!im) {
      im = imgs.current.asc[rel] = loadImage(`/assets/${rel}`);
      im.onload = () => (dirty.current = true);
    }
    return im.complete && im.naturalWidth ? im : null;
  };

  // --- Index spatial + nœuds visibles pour la classe et l'ascendance courantes
  // (les nœuds de la Liche deviennent ceux de la Liche abyssale : l'ascendance compte aussi)
  const cls = graph.classById[build.class];
  const visKey = `${build.class}|${build.ascendancy || ''}`;
  const vis = useRef({ key: null, nodes: [], grid: new Map(), edges: [], conditional: [] });
  if (vis.current.key !== visKey || vis.current.tree !== tree) {
    const nodes = [];
    const grid = new Map();
    const conditional = [];
    const shown = new Set();
    for (const n of Object.values(tree.nodes)) {
      // les nœuds révélés par une variante sont gardés ici ; leur révélation est vérifiée à chaque rendu
      if (!graph.aSaPlace(n, build)) continue;
      nodes.push(n);
      shown.add(n.id);
      if (n.variantRequirement) conditional.push(n);
      const k = `${Math.floor(n.x / CELL)},${Math.floor(n.y / CELL)}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(n);
    }
    const edges = tree.edges.filter((e) => shown.has(e.a) && shown.has(e.b));
    vis.current = { key: visKey, tree, nodes, grid, edges, conditional };
  }

  // --- Mode d'allocation : revient à l'arbre commun en changeant de build, ou si l'ensemble n'existe plus
  const setCount = graph.weaponSetCount(build);
  useEffect(() => setMode(0), [build.id]);
  useEffect(() => {
    if (mode > setCount) setMode(0);
  }, [mode, setCount]);
  // un autre ensemble choisi dans le bandeau : les points vont à celui-là
  useEffect(() => setMode((m) => (m ? ensemble : 0)), [ensemble]);

  // --- État partagé avec la boucle de rendu
  const alloc = new Set(build.tree.nodes);
  const modes = graph.modes(build);
  const hidden = new Set(vis.current.conditional.filter((n) => !graph.isRevealed(n, build, alloc)).map((n) => n.id));
  // Châsses de Joyau ouvertes : { id → Châsse } ; celles que donnent Les Voix ne sont pas des passifs attribués
  const chasses = useMemo(() => new Map(chassesJoyaux(build, { graph, objets }).filter((c) => c.id && c.ouverte).map((c) => [c.id, c])), [build, graph, objets]);
  const voix = [...chasses.values()].filter((c) => !alloc.has(c.id)).map((c) => tree.nodes[c.id]);
  const rayons = useMemo(() => (calcul?.env(build, ensemble)?.joueur.rayons || []).map(({ id, rayon }) => ({ id, rayon })), [calcul, build, ensemble]);
  const searchSet = new Set();
  if (search && search.trim().length >= 2) {
    const q = search.trim().toLowerCase();
    for (const n of vis.current.nodes) {
      if (hidden.has(n.id)) continue;
      const label = graph.nodeLabel(n, build) || '';
      if (label.toLowerCase().includes(q) || (n.nameEn || '').toLowerCase().includes(q) || graph.nodeStats(n, build).some((s) => s.toLowerCase().includes(q))) searchSet.add(n.id);
    }
  }
  const pickedNode = picked && tree.nodes[picked.id] === picked ? picked : null;
  const focusNode = hover?.node || pickedNode; // survolé à la souris, ou touché au doigt
  const focusMode = focusNode ? graph.modeFor(focusNode, build, mode) : 0;
  const hoverPath = focusNode && !alloc.has(focusNode.id) ? graph.findPath(build, focusNode.id, focusMode) : null;
  // passif caché survolé, touché ou choisi : la marche à suivre, et son chemin dans l'arbre
  const cacheNode = cache && !alloc.has(cache.id) && tree.nodes[cache.id] ? tree.nodes[cache.id] : null;
  const marche = useMemo(() => (focusNode && !hoverPath ? graph.marcheASuivre(build, focusNode.id, { mode: focusMode }) : null), [graph, build, focusNode, focusMode, !hoverPath]);
  const marcheCache = useMemo(() => cacheNode && graph.marcheASuivre(build, cacheNode.id, { mode: graph.modeFor(cacheNode, build, mode) }), [graph, build, cacheNode, mode]);
  const cheminMontre = hoverPath || (marche || (!focusNode && marcheCache) || null)?.etapes.flatMap((e) => e.chemin || []);
  state.current = { alloc, modes, hidden, searchSet, hoverPath: new Set(cheminMontre || []), hoverMode: focusMode, hoverId: focusNode?.id, highlight, build, cls, mode, chasses, voix, rayons };
  useEffect(() => {
    dirty.current = true;
  });

  // --- Commandes de focus (Claude / wiki)
  useEffect(() => {
    if (!focusCmd) return;
    if (focusCmd.weaponSet != null) choisirMode(Number(focusCmd.weaponSet) || 0);
    const c = canvasRef.current;
    if (!c) return;
    const W = c.clientWidth;
    const H = c.clientHeight;
    if (focusCmd.ensemble === 'cadre') return cadrer(focusCmd.highlight);
    let target = null;
    if (focusCmd.ensemble) { // au milieu de tout ce qui est montré
      const l = focusCmd.highlight.map((id) => tree.nodes[id]);
      const milieu = (axe) => (Math.min(...l.map((n) => n[axe])) + Math.max(...l.map((n) => n[axe]))) / 2;
      target = { x: milieu('x'), y: milieu('y') };
    } else if (focusCmd.node) target = tree.nodes[focusCmd.node];
    else if (focusCmd.highlight?.length) target = tree.nodes[focusCmd.highlight[focusCmd.highlight.length - 1]];
    if (!target) return;
    const s1 = focusCmd.zoom ?? Math.max(view.current.s, 0.22);
    if (focusCmd.deblocage) (mobile ? setPicked : setCache)(target);
    glisser({ s: s1, ox: W / 2 - target.x * s1, oy: H / 2 - target.y * s1 });
  }, [focusCmd, tree]);

  /** Amène la vue à { s, ox, oy } en douceur. */
  function glisser(to) {
    const from = { ...view.current };
    const t0 = performance.now();
    anim.current = (now) => {
      const t = Math.min(1, (now - t0) / 650);
      const e = 1 - Math.pow(1 - t, 3);
      view.current.s = from.s + (to.s - from.s) * e;
      view.current.ox = from.ox + (to.ox - from.ox) * e;
      view.current.oy = from.oy + (to.oy - from.oy) * e;
      if (t >= 1) anim.current = null;
      dirty.current = true;
    };
  }

  /** Montre des passifs : un seul au centre, plusieurs dans un cadre qui les contient tous. */
  function cadrer(ids) {
    const c = canvasRef.current;
    const l = ids.map((id) => tree.nodes[id]).filter(Boolean);
    if (!c || !l.length) return;
    const [x0, x1] = [Math.min(...l.map((n) => n.x)), Math.max(...l.map((n) => n.x))];
    const [y0, y1] = [Math.min(...l.map((n) => n.y)), Math.max(...l.map((n) => n.y))];
    // la marche à suivre occupe la droite de l'écran (ordinateur) ou le bas (téléphone)
    const W = c.clientWidth - (mobile ? 0 : 400);
    const haut = mobile ? 0 : 70; // la recherche et les Ensembles d'armes
    const H = c.clientHeight * (mobile ? 0.45 : 1) - haut;
    const s = Math.max(MIN_S, Math.min(0.22, W / (x1 - x0 + 1600), H / (y1 - y0 + 1600)));
    glisser({ s, ox: W / 2 - ((x0 + x1) / 2) * s, oy: haut + H / 2 - ((y0 + y1) / 2) * s });
  }

  // --- Centre sur le départ de classe au premier affichage / changement de classe
  function centerView() {
    const c = canvasRef.current;
    if (!c) return;
    const start = cls && tree.nodes[cls.startNode];
    const W = c.clientWidth || 1200;
    const H = c.clientHeight || 800;
    const s = Math.min(W, H) / 7000;
    const x = start ? start.x * 0.6 : 0;
    const y = start ? start.y * 0.6 : 0;
    anim.current = null;
    view.current = { s, ox: W / 2 - x * s, oy: H / 2 - y * s, init: true };
    dirty.current = true;
  }
  useEffect(() => {
    centerView();
    setPicked(null);
    setCache(null);
  }, [build.class, cls, tree]);

  // --- Boucle de rendu (arrêtée quand une autre page est ouverte)
  useEffect(() => {
    if (!actif) {
      setHover(null);
      setAttrPick(null);
      setVariantPick(null);
      setJoyauPick(null);
      drag.current = null;
      hc.close();
      return;
    }
    dirty.current = true;
    let raf;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (anim.current) anim.current(now);
      const hl = state.current.highlight;
      if (hl && hl.until > Date.now()) dirty.current = true;
      if (!dirty.current) return;
      dirty.current = false;
      draw(now);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [actif]);

  function sprite(key) {
    const sp = sprites.items[key];
    if (!sp) return null;
    const im = imgs.current.atlases[sp[0]];
    if (!im || !im.complete || !im.naturalWidth) return null;
    return [im, sp[1], sp[2], sp[3], sp[4]];
  }

  function drawSprite(ctx, key, x, y, scale = NODE_SCALE) {
    const sp = sprite(key);
    if (!sp) return false;
    const [im, sx, sy, sw, sh] = sp;
    const w = sw * 2 * scale;
    const h = sh * 2 * scale;
    ctx.drawImage(im, sx, sy, sw, sh, x - w / 2, y - h / 2, w, h);
    return true;
  }

  function draw(now) {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth;
    const H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const ctx = c.getContext('2d');
    const { s, ox, oy } = view.current;
    const st = state.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
    const x0 = -ox / s - 400;
    const y0 = -oy / s - 400;
    const x1 = (W - ox) / s + 400;
    const y1 = (H - oy) / s + 400;
    const inView = (x, y, r = 0) => x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1;
    const px = 1 / s; // 1 pixel écran en unités monde

    // Fonds
    const bg = ascImg('asc/BGTree.webp');
    if (bg) {
      ctx.globalAlpha = 0.55;
      ctx.drawImage(bg, -4000, -4000, 8000, 8000);
      ctx.globalAlpha = 1;
    }
    const cbg = st.cls?.background && ascImg(st.cls.background.image);
    if (cbg) ctx.drawImage(cbg, -1500, -1500, 3000, 3000);
    const drawnAt = new Set();
    const ascList = [...(st.cls?.ascendancies || [])].sort((a, b) => (b.id === st.build.ascendancy) - (a.id === st.build.ascendancy));
    for (const a of ascList) {
      if (!a.background) continue;
      const { x, y } = a.background;
      // deux ascendances au même endroit (Liche et Liche abyssale) : une seule image, celle du build d'abord
      const spot = `${Math.round(x)},${Math.round(y)}`;
      if (drawnAt.has(spot)) continue;
      drawnAt.add(spot);
      if (!inView(x, y, 1600)) continue;
      const im = ascImg(a.background.image);
      if (!im) continue;
      ctx.globalAlpha = st.build.ascendancy === a.id ? 1 : 0.35;
      ctx.drawImage(im, x - 1500, y - 1500, 3000, 3000);
      ctx.globalAlpha = 1;
    }

    // Liens
    // départ de l'ascendance du build (celui de la Liche sert aussi à la Liche abyssale)
    const isAscStart = (n) => n.type === 'ascendancyStart' && graph.ascendancyOf(n, st.build) === st.build.ascendancy;
    ctx.lineCap = 'round';
    const batches = { normal: [], path: [], active: [], set1: [], set2: [], set3: [] };
    for (const e of vis.current.edges) {
      if (st.hidden.has(e.a) || st.hidden.has(e.b)) continue;
      const a = tree.nodes[e.a];
      const b = tree.nodes[e.b];
      if (!inView(a.x, a.y) && !inView(b.x, b.y)) continue;
      const aOn = st.alloc.has(a.id) || isAscStart(a);
      const bOn = st.alloc.has(b.id) || isAscStart(b);
      let kind = 'normal';
      if (aOn && bOn) {
        const m = st.modes.get(a.id) || st.modes.get(b.id) || 0;
        kind = m ? `set${m}` : 'active';
      } else if ((aOn || st.hoverPath.has(a.id)) && (bOn || st.hoverPath.has(b.id)) && (st.hoverPath.has(a.id) || st.hoverPath.has(b.id))) kind = 'path';
      batches[kind].push(e);
    }
    const strokeBatch = (list, color, width) => {
      if (!list.length) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(width, 1.4 * px);
      ctx.beginPath();
      for (const e of list) {
        const a = tree.nodes[e.a];
        const b = tree.nodes[e.b];
        if (e.arc) {
          const [cx, cy, r, a1, a2] = e.arc;
          ctx.moveTo(cx + r * Math.cos(a1), cy + r * Math.sin(a1));
          ctx.arc(cx, cy, r, a1, a2, a2 < a1);
        } else {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
    };
    strokeBatch(batches.normal, '#3a3024', 9);
    strokeBatch(batches.path, st.hoverMode ? WEAPON_SET_COLOR[st.hoverMode] : '#d8ccb0', 13);
    strokeBatch(batches.active, '#c79a45', 15);
    strokeBatch(batches.active, '#f3d58f', 6);
    for (const m of [1, 2, 3]) {
      strokeBatch(batches[`set${m}`], WEAPON_SET_COLOR[m], 15);
      strokeBatch(batches[`set${m}`], '#ffffffaa', 4);
    }

    // Nœuds
    const ov = tree.nodeOverlay;
    const rings = { 1: [], 2: [], 3: [] };
    for (const n of st.voix.length ? [...vis.current.nodes, ...st.voix] : vis.current.nodes) {
      if (st.hidden.has(n.id)) continue;
      if (!inView(n.x, n.y, 300)) continue;
      const asc = graph.ascendancyOf(n, st.build);
      const otherAsc = asc && asc !== st.build.ascendancy;
      const on = st.alloc.has(n.id);
      const state2 = on || st.hoverId === n.id ? 'alloc' : st.hoverPath.has(n.id) ? 'path' : 'unalloc';
      // d'une autre ascendance, ou caché en jeu tant que d'autres passifs ne sont pas pris : en retrait
      if (otherAsc || (n.unlockConstraint && state2 === 'unalloc' && !graph.isUnlocked(n, st.alloc))) ctx.globalAlpha = 0.45;
      if (n.type === 'ascendancyStart') {
        drawSprite(ctx, 'group-background:AscendancyMiddle', n.x, n.y, 0.9);
        ctx.globalAlpha = 1;
        continue;
      }
      const overlay = graph.overlayOf(n, st.build);
      const frameName = overlay?.[state2] || ov[TYPE_OVERLAY[n.type]]?.[state2];
      const drawFrame = () => frameName && (drawSprite(ctx, `group-background:${frameName}`, n.x, n.y) || drawSprite(ctx, `jewel-sockets:${frameName}`, n.x, n.y));
      // récompense de quête : le « cadre » du jeu est un fond rond, dessiné sous l'icône
      if (n.isQuestReward) drawFrame();
      // icône (attribut choisi, variante choisie, option de la classe)
      const icon = graph.iconOf(n, st.build);
      if (n.type !== 'jewel') {
        const iconScale = n.type === 'keystone' ? NODE_SCALE * 1.05 : n.type === 'notable' ? NODE_SCALE * 0.98 : NODE_SCALE;
        if (!drawSprite(ctx, `${state2 === 'unalloc' ? 'skills-dim' : 'skills'}:${icon}`, n.x, n.y, iconScale)) {
          ctx.fillStyle = state2 === 'unalloc' ? '#2a241c' : '#8a6f3f';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.type === 'normal' ? 40 : 60, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // cadre
      if (!n.isQuestReward) drawFrame();
      // joyau enchâssé : l'image du jeu pour ce joyau, sinon celle de sa base
      const joyau = st.chasses.get(n.id)?.item;
      if (joyau) {
        if (!st.chasses.get(n.id).actif) ctx.globalAlpha = 0.4;
        const nomEn = joyau.uniqueId && objets.uniques.get(joyau.uniqueId)?.nom.en;
        (nomEn && drawSprite(ctx, `jewel-sockets:${nomEn}`, n.x, n.y)) || drawSprite(ctx, `jewel-sockets:${objets.bases.get(joyau.baseId)?.nom.en}`, n.x, n.y);
      }
      ctx.globalAlpha = 1;
      const m = on ? st.modes.get(n.id) : 0;
      if (m) rings[m].push(n);
    }
    // Ensembles d'armes : anneau de la couleur de l'ensemble autour des passifs qui lui sont attribués
    for (const m of [1, 2, 3]) {
      if (!rings[m].length) continue;
      ctx.strokeStyle = WEAPON_SET_COLOR[m];
      ctx.lineWidth = Math.max(9, 2.2 * px);
      ctx.beginPath();
      for (const n of rings[m]) {
        const r = nodeRadius(n) * 0.78;
        ctx.moveTo(n.x + r, n.y);
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      }
      ctx.stroke();
    }

    // Départ de classe
    const start = st.cls && tree.nodes[st.cls.startNode];
    if (start) {
      const g = ctx.createRadialGradient(start.x, start.y, 10, start.x, start.y, 160);
      g.addColorStop(0, '#ffe7a8');
      g.addColorStop(0.4, '#c8962e88');
      g.addColorStop(1, '#c8962e00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(start.x, start.y, 160, 0, Math.PI * 2);
      ctx.fill();
    }

    // Joyaux à rayon enchâssés : leur cercle (ou leur anneau) reste visible, plus fort sous la souris
    for (const { id, rayon } of st.rayons) {
      const n = tree.nodes[id];
      if (!n || !inView(n.x, n.y, rayon.max)) continue;
      const vif = st.hoverId === id;
      ctx.save();
      ctx.strokeStyle = COULEUR_RAYON[rayon.id] || COULEUR_RAYON.Medium;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(n.x, n.y, rayon.max, 0, Math.PI * 2);
      if (rayon.min) ctx.arc(n.x, n.y, rayon.min, 0, Math.PI * 2, true);
      ctx.globalAlpha = vif ? 0.1 : 0.05;
      ctx.fill();
      ctx.globalAlpha = vif ? 1 : 0.55;
      ctx.lineWidth = Math.max(6, (vif ? 2 : 1.4) * px);
      for (const r of [rayon.max, rayon.min]) {
        if (!r) continue;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Châsse de Joyau survolée, sans joyau à rayon : les rayons possibles (fichiers du jeu), avec leur nom
    const hovered = st.hoverId != null ? tree.nodes[st.hoverId] : null;
    if (hovered && genreChasse(hovered) === 'arbre' && !st.chasses.get(hovered.id)?.item) {
      ctx.save();
      ctx.lineWidth = Math.max(6, 1.6 * px);
      ctx.setLineDash([28 * Math.max(1, px / 4), 18 * Math.max(1, px / 4)]);
      ctx.font = `${Math.max(46, 13 * px)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const r of jewelRadiiShown(tree)) {
        ctx.strokeStyle = r.color;
        ctx.beginPath();
        ctx.arc(hovered.x, hovered.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = r.color;
        ctx.fillText(r.name, hovered.x, hovered.y - r.radius - 6 * px);
      }
      ctx.restore();
    }

    // Recherche (anneaux jaunes, comme en jeu)
    if (st.searchSet.size) {
      ctx.strokeStyle = '#ffe14a';
      ctx.lineWidth = Math.max(10, 2.5 * px);
      ctx.beginPath();
      for (const id of st.searchSet) {
        const n = tree.nodes[id];
        if (!inView(n.x, n.y, 200)) continue;
        const r = n.type === 'keystone' ? 150 : n.type === 'notable' ? 110 : 80;
        ctx.moveTo(n.x + r, n.y);
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      }
      ctx.stroke();
    }

    // Surlignage demandé par Claude (anneaux pulsants)
    const hl = st.highlight;
    if (hl && hl.ids?.length) {
      const pulse = hl.until > Date.now() ? 0.5 + 0.5 * Math.sin(now / 180) : 0.6;
      ctx.strokeStyle = `rgba(217,119,87,${0.45 + 0.55 * pulse})`;
      ctx.lineWidth = Math.max(14, 3 * px);
      ctx.beginPath();
      for (const id of hl.ids) {
        const n = tree.nodes[id];
        if (!n || !inView(n.x, n.y, 300)) continue;
        const r = (n.type === 'keystone' ? 170 : n.type === 'notable' ? 125 : 95) + pulse * 20;
        ctx.moveTo(n.x + r, n.y);
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
  }

  // --- Interaction
  /** Où est ce talent à l'écran, avec son cadre : sa carte se pose autour. */
  function ancreDe(n) {
    const r = canvasRef.current.getBoundingClientRect();
    const { s, ox, oy } = view.current;
    const rayon = n.type === 'keystone' ? 170 : n.type === 'notable' || n.type === 'jewel' ? 125 : 95;
    return { x: r.left + ox + n.x * s, y: r.top + oy + n.y * s, r: rayon * s, zone: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } };
  }
  function toWorld(ev) {
    const r = canvasRef.current.getBoundingClientRect();
    const { s, ox, oy } = view.current;
    return { x: (ev.clientX - r.left - ox) / s, y: (ev.clientY - r.top - oy) / s, sx: ev.clientX - r.left, sy: ev.clientY - r.top };
  }
  // minPx : rayon minimal de la zone cliquable, en pixels d'écran (plus large au doigt)
  function hitTest(wx, wy, minPx = 6) {
    const cx = Math.floor(wx / CELL);
    const cy = Math.floor(wy / CELL);
    const hiddenNow = state.current.hidden || new Set();
    let best = null;
    let bestD = Infinity;
    for (const n of state.current.voix || []) {
      const d = Math.hypot(n.x - wx, n.y - wy);
      if (d < Math.max(nodeRadius(n), minPx / view.current.s) && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const n of vis.current.grid.get(`${cx + dx},${cy + dy}`) || []) {
          if (hiddenNow.has(n.id)) continue;
          const d = Math.hypot(n.x - wx, n.y - wy);
          if (d < Math.max(nodeRadius(n), minPx / view.current.s) && d < bestD) {
            best = n;
            bestD = d;
          }
        }
      }
    }
    return best;
  }

  /** Choix d'un passif non alloué : attribut ou variante d'abord si besoin, sinon allocation directe. */
  function startAllocate(n, x, y) {
    const m = graph.modeFor(n, build, mode);
    if (n.isAttribute) setAttrPick({ node: n, x, y, allocate: true, mode: m });
    else if (n.isMultipleChoiceVariant && n.variants?.length > 1) setVariantPick({ node: n, x, y, allocate: true, mode: m });
    else onAllocate(n.id, { mode: m });
  }

  // --- Souris (ordinateur). Au doigt, ce sont les gestes plus bas qui répondent
  // (le navigateur simule aussi des évènements souris après un toucher : on les ignore).
  function onMouseDown(ev) {
    if (isTouchInput()) return;
    if (ev.button !== 0 && ev.button !== 1) return;
    drag.current = { x: ev.clientX, y: ev.clientY, ox: view.current.ox, oy: view.current.oy, moved: false };
    setAttrPick(null);
    setVariantPick(null);
    setJoyauPick(null);
  }
  function onMouseMove(ev) {
    if (isTouchInput()) return;
    const d = drag.current;
    if (d) {
      const dx = ev.clientX - d.x;
      const dy = ev.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) > 4) {
        d.moved = true;
        setHover(null);
        hc.hide();
        setCursor('dragging');
      }
      if (d.moved) {
        view.current.ox = d.ox + dx;
        view.current.oy = d.oy + dy;
        dirty.current = true;
        return;
      }
    }
    const w = toWorld(ev);
    const n = hitTest(w.x, w.y);
    if ((n?.id ?? null) !== (hover?.node.id ?? null)) {
      setHover(n ? { node: n, x: ev.clientX, y: ev.clientY } : null);
      setCursor(n ? 'hovering' : '');
      if (n) hc.show(n.id, n, ev.clientX, ev.clientY, { ancre: ancreDe(n) });
      else hc.hide();
    }
  }
  function onMouseUp(ev) {
    if (isTouchInput()) return;
    const d = drag.current;
    drag.current = null;
    setCursor(hover ? 'hovering' : '');
    if (!d || d.moved || ev.button !== 0) return;
    const w = toWorld(ev);
    const n = hitTest(w.x, w.y);
    if (!n || n.type === 'ascendancyStart') return;
    if (state.current.chasses.has(n.id)) setJoyauPick({ node: n, x: ev.clientX, y: ev.clientY });
    else if (graph.marcheASuivre(build, n.id)) setCache(n);
    else if (state.current.alloc.has(n.id)) {
      if (n.isAttribute && ev.shiftKey) setAttrPick({ node: n, x: ev.clientX, y: ev.clientY });
      else onDeallocate(n.id);
    } else if (graph.isAllocatable(n, build, graph.modeFor(n, build, mode)) || n.isOnlyWeaponSet) {
      // (une Maîtrise d'arme hors mode Ensemble d'armes : l'opération explique pourquoi elle est refusée)
      startAllocate(n, ev.clientX, ev.clientY);
    } else if (mode > 0 && (n.type === 'keystone' || n.type === 'jewel')) {
      onAllocate(n.id, { mode }); // refusé avec l'explication (commun à tous les ensembles)
    }
  }
  /** Le clic droit change l'attribut ou la variante d'un passif attribué ; sur les autres, il épingle leur carte. */
  const clicDroitChange = (n) => state.current.alloc.has(n.id) && (n.isAttribute || (n.isMultipleChoiceVariant && n.variants?.length > 1));
  function onContextMenu(ev) {
    ev.preventDefault(); // aussi l'appui long au doigt : pas de menu du navigateur sur l'arbre
    if (isTouchInput()) return;
    const w = toWorld(ev);
    const n = hitTest(w.x, w.y);
    if (!n) return;
    if (!clicDroitChange(n)) return hc.open(n.id, n, ev.clientX, ev.clientY, { ancre: ancreDe(n) });
    if (n.isAttribute) setAttrPick({ node: n, x: ev.clientX, y: ev.clientY });
    else setVariantPick({ node: n, x: ev.clientX, y: ev.clientY });
  }
  /** Zoom de facteur f autour d'un point de l'écran (sx, sy : coordonnées dans le canevas) */
  function zoomAround(sx, sy, f) {
    const v = view.current;
    const wx = (sx - v.ox) / v.s;
    const wy = (sy - v.oy) / v.s;
    const s = clampScale(v.s * f);
    v.ox = sx - wx * s;
    v.oy = sy - wy * s;
    v.s = s;
    dirty.current = true;
  }
  // Molette (et pincement du pavé tactile) ; écouteurs posés une seule fois
  useEffect(() => {
    const c = canvasRef.current;
    const h = (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      zoomAround(e.clientX - r.left, e.clientY - r.top, Math.pow(1.0015, -e.deltaY));
      hc.hide(); // le passif n'est plus sous la souris : sa carte ne reste pas en travers
      setHover(null);
    };
    c.addEventListener('wheel', h, { passive: false });
    // un toucher ouvre la fiche tout de suite : sans ceci, le « clic » qui le suit tombe sur un mot ou un bouton de la fiche
    const sansClic = (e) => e.cancelable && e.preventDefault();
    c.addEventListener('touchend', sansClic, { passive: false });
    const ro = new ResizeObserver(() => (dirty.current = true));
    ro.observe(c);
    return () => {
      c.removeEventListener('wheel', h);
      c.removeEventListener('touchend', sansClic);
      ro.disconnect();
    };
  }, []);

  // --- Doigts : glisser = se déplacer, pincer = zoomer, toucher un passif = sa fiche (en bas d'écran)
  function startGesture(moved) {
    const pts = [...touches.current.values()];
    const v = view.current;
    if (pts.length >= 2) {
      const [a, b] = pts;
      gesture.current = {
        mode: 'pinch',
        d0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)),
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
        s0: v.s,
        ox0: v.ox,
        oy0: v.oy,
      };
    } else if (pts.length === 1) {
      gesture.current = { mode: 'pan', x: pts[0].x, y: pts[0].y, ox0: v.ox, oy0: v.oy, moved };
    } else gesture.current = null;
  }
  function onPointerDown(ev) {
    if (ev.pointerType === 'mouse') return;
    ev.preventDefault();
    canvasRef.current.setPointerCapture?.(ev.pointerId);
    touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    anim.current = null;
    startGesture(touches.current.size > 1);
  }
  function onPointerMove(ev) {
    if (ev.pointerType === 'mouse' || !touches.current.has(ev.pointerId)) return;
    touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const g = gesture.current;
    if (!g) return;
    const v = view.current;
    if (g.mode === 'pan') {
      const dx = ev.clientX - g.x;
      const dy = ev.clientY - g.y;
      if (!g.moved && Math.hypot(dx, dy) > TAP_SLOP) g.moved = true;
      if (!g.moved) return;
      v.ox = g.ox0 + dx;
      v.oy = g.oy0 + dy;
    } else {
      const [a, b] = [...touches.current.values()];
      const r = canvasRef.current.getBoundingClientRect();
      const s = clampScale((g.s0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0);
      // le point de l'arbre qui était entre les deux doigts reste entre les deux doigts
      const wx = (g.mx - r.left - g.ox0) / g.s0;
      const wy = (g.my - r.top - g.oy0) / g.s0;
      v.s = s;
      v.ox = (a.x + b.x) / 2 - r.left - wx * s;
      v.oy = (a.y + b.y) / 2 - r.top - wy * s;
    }
    dirty.current = true;
  }
  function onPointerEnd(ev) {
    if (ev.pointerType === 'mouse' || !touches.current.has(ev.pointerId)) return;
    const g = gesture.current;
    touches.current.delete(ev.pointerId);
    if (ev.type === 'pointerup' && g?.mode === 'pan' && !g.moved && touches.current.size === 0) {
      const w = toWorld(ev);
      const n = hitTest(w.x, w.y, 24);
      setPicked(n && n.type !== 'ascendancyStart' ? n : null);
    }
    // un doigt reste posé après un pincement : on continue en déplacement (sans le prendre pour un toucher)
    startGesture(true);
  }

  // --- Boutons de zoom (téléphone)
  const zoomCenter = (f) => {
    const c = canvasRef.current;
    zoomAround(c.clientWidth / 2, c.clientHeight / 2, f);
  };

  const pickAttr = (attr) => {
    const p = attrPick;
    setAttrPick(null);
    if (p.allocate) onAllocate(p.node.id, { attribute: attr, mode: p.mode });
    else onSetAttribute(p.node.id, attr);
  };
  const pickVariant = (effectId) => {
    const p = variantPick;
    setVariantPick(null);
    if (p.allocate) onAllocate(p.node.id, { variant: effectId, mode: p.mode });
    else onChooseVariant(p.node.id, effectId);
  };

  const used = graph.pointsUsed(build);
  const avail = graph.pointsAvailable(build);
  const pickChasse = joyauPick && chasses.get(joyauPick.node.id);

  return (
    <div className={`tree-wrap ${mode ? 'set-mode' : ''}`} ref={wrapRef} style={mode ? { '--set': WEAPON_SET_COLOR[mode] } : undefined}>
      <canvas
        ref={canvasRef}
        className={cursor}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={() => {
          if (isTouchInput()) return;
          drag.current = null;
          setHover(null);
          setCursor('');
          hc.hide();
        }}
        onContextMenu={onContextMenu}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      />
      <div className="tree-outils">
        <WeaponSetBar mode={mode} setMode={choisirMode} count={setCount} used={used.weaponSets} available={avail.weaponSet} />
        {outils}
      </div>
      {mobile && (
        <div className="tree-points">
          <span className={used.passive > avail.passive ? 'trop' : ''}><b>{used.passive}</b>/{avail.passive} passifs</span>
          <span className={used.ascendancy > avail.ascendancy ? 'trop' : ''}><b>{used.ascendancy}</b>/{avail.ascendancy} d'ascendance</span>
        </div>
      )}
      {mobile && (
        <div className="tree-zoom" role="group" aria-label="Zoom de l'arbre">
          <button className="btn" aria-label="Zoomer" onClick={() => zoomCenter(1.5)}>+</button>
          <button className="btn" aria-label="Dézoomer" onClick={() => zoomCenter(1 / 1.5)}>−</button>
          <button className="btn" aria-label="Recentrer sur le départ de la classe" onClick={centerView}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="7" />
              <circle cx="12" cy="12" r="2" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
          </button>
        </div>
      )}
      {pickedNode && (
        <NodeSheet
          node={pickedNode}
          graph={graph}
          build={build}
          mode={mode}
          allocated={alloc.has(pickedNode.id)}
          path={focusNode === pickedNode ? hoverPath : graph.findPath(build, pickedNode.id, graph.modeFor(pickedNode, build, mode))}
          onClose={() => setPicked(null)}
          onAllocate={onAllocate}
          onDeallocate={onDeallocate}
          onSetAttribute={onSetAttribute}
          onChooseVariant={onChooseVariant}
          chasse={chasses.get(pickedNode.id)}
          rayons={calcul?.env(build, ensemble)?.joueur.rayons}
          objets={objets}
          onJoyau={onJoyau}
          marche={focusNode === pickedNode ? marche : null}
          sprites={sprites}
          onVoir={cadrer}
          onAscendance={onAscendance}
          onFiche={onFiche}
        />
      )}
      {marcheCache && !mobile && (
        <Deblocage
          node={cacheNode}
          marche={marcheCache}
          graph={graph}
          build={build}
          sprites={sprites}
          onVoir={cadrer}
          onAscendance={onAscendance}
          onTout={() => { setCache(null); onAllocate(cacheNode.id, { mode: graph.modeFor(cacheNode, build, mode), debloquer: true }); }}
          onClose={() => setCache(null)}
        />
      )}
      {hc.card && !attrPick && !variantPick && !pickChasse && tree.nodes[hc.card.key] && (() => {
        const cn = tree.nodes[hc.card.key];
        const cMode = graph.modeFor(cn, build, mode);
        const cPath = alloc.has(cn.id) ? null : cn.id === hover?.node.id ? hoverPath : graph.findPath(build, cn.id, cMode);
        return (
          <PassiveTooltip
            key={cn.id}
            node={cn}
            graph={graph}
            build={build}
            mode={mode}
            x={hc.card.x}
            y={hc.card.y}
            allocated={alloc.has(cn.id)}
            pathLen={pathCost(graph, cPath)}
            card={hc.cardProps}
            chasse={chasses.get(cn.id)}
            rayons={calcul?.env(build, ensemble)?.joueur.rayons}
            objets={objets}
            onFiche={aUneFiche(cn) ? () => { hc.close(); onFiche(cn.id); } : undefined}
            effet={chasses.get(cn.id)?.actif ? <EffetObjet build={build} slot={chasses.get(cn.id).slot} /> : !voix.includes(cn) && <EffetPassif node={cn} graph={graph} build={build} mode={mode} />}
          />
        );
      })()}
      {attrPick && (
        <div className="attr-pick" style={{ left: attrPick.x + 12, top: attrPick.y + 12 }}>
          <span className="muted small" style={{ alignSelf: 'center' }}>Attribut :</span>
          <button className="btn str" onClick={() => pickAttr('Strength')}>Force</button>
          <button className="btn dex" onClick={() => pickAttr('Dexterity')}>Dextérité</button>
          <button className="btn int" onClick={() => pickAttr('Intelligence')}>Intelligence</button>
          <button className="btn ghost small" aria-label="Fermer" onClick={() => setAttrPick(null)}>✕</button>
        </div>
      )}
      {pickChasse && (
        <div className="attr-pick joyau-pick" role="dialog" aria-label="Châsse de Joyau" style={{ left: Math.min(joyauPick.x + 12, window.innerWidth - 330), top: Math.min(joyauPick.y + 12, window.innerHeight - 110) }}>
          <button className="btn principal" onClick={() => { setJoyauPick(null); onJoyau(joyauPick.node.id); }}>{pickChasse.item ? `Voir « ${nomObjet(pickChasse.item, lang)} »` : 'Choisir un joyau'}</button>
          {alloc.has(joyauPick.node.id) && <button className="btn" onClick={() => { setJoyauPick(null); onDeallocate(joyauPick.node.id); }}>{genreChasse(joyauPick.node) === 'phylactere' ? 'Retirer ce passif' : 'Retirer la Châsse'}</button>}
          <button className="btn ghost carre" aria-label="Fermer" onClick={() => setJoyauPick(null)}><Icone nom="croix" taille={16} /></button>
        </div>
      )}
      {variantPick && <VariantPick pick={variantPick} graph={graph} build={build} onPick={pickVariant} onClose={() => setVariantPick(null)} />}
    </div>
  );
}

// arbre rangé dans sa miniature : rien à recalculer tant qu'il n'est pas de retour (seul un « montrer ce passif » le réveille)
export default memo(TreeView, (avant, apres) => !avant.actif && !apres.actif && avant.focusCmd === apres.focusCmd);

/** Choix du mode d'allocation : arbre commun ou Ensemble d'armes n°1 / n°2 (/ n°3), avec les points utilisés */
function WeaponSetBar({ mode, setMode, count, used, available }) {
  const sets = [1, 2, 3].slice(0, count);
  return (
    <div className="tree-modes-box">
    <div className="tree-modes" role="group" aria-label="Points attribués à">
      <button
        className={`btn small ${mode === 0 ? 'active' : ''}`}
        aria-pressed={mode === 0}
        onClick={() => setMode(0)}
        title="Les passifs attribués ici agissent avec tous les Ensembles d'armes"
      >
        <span className="m-hide">Arbre commun</span><span className="m-show">Commun</span>
      </button>
      {sets.map((m) => (
        <button
          key={m}
          className={`btn small set-btn ${mode === m ? 'active' : ''} ${used[m - 1] > available ? 'over' : ''}`}
          style={{ '--set': WEAPON_SET_COLOR[m] }}
          aria-pressed={mode === m}
          onClick={() => setMode(mode === m ? 0 : m)}
          title={`${weaponSetLabel(m)} : ${used[m - 1]} point${used[m - 1] > 1 ? 's' : ''} d'Ensemble d'armes utilisé${used[m - 1] > 1 ? 's' : ''} sur ${available}. Les passifs attribués à cet ensemble n'agissent que quand il est équipé. Chaque Point de Talent d'Ensemble d'armes paie un passif dans chaque ensemble.`}
        >
          <i className="set-dot" aria-hidden="true" />
          <span className="m-hide">Ensemble d'armes </span>n°{m} <span><b>{used[m - 1]}</b>/{available}</span>
        </button>
      ))}
    </div>
    {mode > 0 && (
      <div className="tree-mode-banner" style={{ '--set': WEAPON_SET_COLOR[mode] }} role="status">
        {weaponSetBanner(mode)}
      </div>
    )}
    </div>
  );
}

/** Choix de la variante d'un passif à variantes (souris : près du curseur) */
function VariantPick({ pick, graph, build, onPick, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: pick.x + 12, top: pick.y + 12 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let left = pick.x + 12;
    let top = pick.y + 12;
    if (left + el.offsetWidth > window.innerWidth - 8) left = Math.max(8, pick.x - el.offsetWidth - 12);
    if (top + el.offsetHeight > window.innerHeight - 8) top = Math.max(8, window.innerHeight - el.offsetHeight - 8);
    setPos({ left, top });
  }, [pick]);
  const chosen = graph.variantOf(pick.node, build)?.effectId;
  return (
    <div ref={ref} className="variant-pick" style={pos} role="dialog" aria-label={`Variantes de ${graph.nodeLabel(pick.node, build)}`}>
      <div className="variant-pick-head">
        <span>{pick.allocate ? 'Allouer avec la variante :' : 'Changer de variante :'}</span>
        <button className="btn ghost small" aria-label="Fermer" onClick={onClose}>✕</button>
      </div>
      {pick.node.variants.map((v) => (
        <button key={v.effectId} className={`variant-opt ${chosen === v.effectId ? 'on' : ''}`} aria-pressed={chosen === v.effectId} onClick={() => onPick(v.effectId)}>
          <b>{v.name}</b>
          {(v.stats || []).map((s, i) => (
            <span key={i}>{s}</span>
          ))}
        </button>
      ))}
    </div>
  );
}

/** Les Talents qui ont leur fiche dans le wiki : pas les départs, les Châsses ni les passifs d'attribut. */
const aUneFiche = (n) => ['normal', 'notable', 'keystone'].includes(n.type) && !n.isAttribute && n.stats.length > 0;

/** Fiche d'un passif touché au doigt : sa carte et les actions (rien n'est alloué sans appui sur un bouton) */
function NodeSheet({ node, graph, build, mode, allocated, path, onClose, onAllocate, onDeallocate, onSetAttribute, onChooseVariant, chasse, rayons, objets, onJoyau, marche, sprites, onVoir, onAscendance, onFiche }) {
  useRetour(true, onClose);
  const { lang } = useLang();
  const asc = graph.ascendancyOf(node, build);
  const ascInfo = asc ? graph.ascById[asc] : null;
  const chosen = build.tree.attributes?.[node.id];
  const chosenVariant = graph.variantOf(node, build)?.effectId;
  const hasVariants = node.isMultipleChoiceVariant && node.variants?.length > 1;
  const m = graph.modeFor(node, build, mode);
  const n = pathCost(graph, path) ?? 0;
  const pts = n ? `${n} point${n > 1 ? 's' : ''}` : 'gratuit';
  const where = m ? ` · ${weaponSetLabel(m)}` : '';
  let actions;
  if (allocated || chasse) {
    actions = (
      <>
        {chasse && <button className="btn principal" onClick={() => onJoyau(node.id)}>{chasse.item ? `Voir « ${nomObjet(chasse.item, lang)} »` : 'Choisir un joyau'}</button>}
        {node.isAttribute &&
          ATTRS.map(([a, label, c]) => (
            <button key={a} className={`btn ${c} ${chosen === a ? 'active' : ''}`} aria-pressed={chosen === a} onClick={() => onSetAttribute(node.id, a)}>
              {label}
            </button>
          ))}
        {hasVariants &&
          node.variants.map((v) => (
            <button key={v.effectId} className={`btn ${chosenVariant === v.effectId ? 'active' : ''}`} aria-pressed={chosenVariant === v.effectId} onClick={() => onChooseVariant(node.id, v.effectId)}>
              {v.name}
            </button>
          ))}
        {allocated && <button className="btn danger" onClick={() => onDeallocate(node.id)}>{chasse && genreChasse(node) === 'arbre' ? 'Retirer la Châsse' : 'Retirer'}</button>}
      </>
    );
  } else if (path) {
    if (node.isAttribute) {
      actions = (
        <>
          <span className="small muted">Allouer ({pts}{where}) avec :</span>
          {ATTRS.map(([a, label, c]) => (
            <button key={a} className={`btn ${c}`} onClick={() => onAllocate(node.id, { attribute: a, mode: m })}>{label}</button>
          ))}
        </>
      );
    } else if (hasVariants) {
      actions = (
        <>
          <span className="small muted">Allouer ({pts}{where}) avec la variante :</span>
          {node.variants.map((v) => (
            <button key={v.effectId} className="btn" onClick={() => onAllocate(node.id, { variant: v.effectId, mode: m })}>{v.name}</button>
          ))}
        </>
      );
    } else {
      actions = <button className="btn validate" onClick={() => onAllocate(node.id, { mode: m })}>Allouer ({pts}{where})</button>;
    }
  } else if (marche) {
    actions = <Deblocage titre={false} node={node} marche={marche} graph={graph} build={build} sprites={sprites} onVoir={onVoir} onAscendance={onAscendance} onTout={() => onAllocate(node.id, { mode: m, debloquer: true })} />;
  } else {
    actions = <span className="small muted">{blockedHint(node, graph, build, mode, ascInfo)}</span>;
  }
  return (
    <div className="node-sheet" role="dialog" aria-label={graph.nodeLabel(node, build)}>
      <button className="sheet-close" aria-label="Fermer la fiche" onClick={onClose}>✕</button>
      <div className="node-sheet-body">
        <PassiveTooltip node={node} graph={graph} build={build} mode={mode} allocated={allocated} floating={false} chasse={chasse} rayons={rayons} objets={objets} effet={chasse?.actif ? <EffetObjet build={build} slot={chasse.slot} /> : allocated === !!chasse && !marche && <EffetPassif node={node} graph={graph} build={build} mode={mode} />} />
      </div>
      <div className="node-sheet-actions">
        {actions}
        {aUneFiche(node) && <button className="btn ghost" onClick={() => { onClose(); onFiche(node.id); }}>Sa fiche dans le wiki</button>}
      </div>
    </div>
  );
}


