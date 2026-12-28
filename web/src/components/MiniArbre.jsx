// Miniature de l'arbre passif, dans le menu et, en grand, sur l'accueil : tout l'arbre commun en gris, les passifs du build en or (ou dans la
// couleur de leur Ensemble d'armes). C'est là que se range l'arbre quand on ouvre une autre page.
import { useEffect, useRef } from 'react';
import { WEAPON_SET_COLOR } from '../tree-style.js';

const BORD = 13400; // demi-largeur dessinée (repère de l'arbre, ascendances non comprises)

export default function MiniArbre({ tree, graph, build, taille }) {
  const ref = useRef(null);
  const fond = useRef(null); // arbre gris, dessiné une seule fois par taille
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(taille * dpr);
    const trait = dpr * Math.max(1, taille / 330); // en grand, traits et points suivent un peu
    c.width = c.height = px;
    const k = px / (2 * BORD);
    const X = (n) => (n.x + BORD) * k;
    const Y = (n) => (n.y + BORD) * k;
    const commun = (n) => n && !n.ascendancy;
    if (fond.current?.px !== px || fond.current.tree !== tree) {
      const f = document.createElement('canvas');
      f.width = f.height = px;
      const g = f.getContext('2d');
      g.strokeStyle = 'rgba(150, 150, 165, 0.26)';
      g.lineWidth = 0.6 * trait;
      g.beginPath();
      for (const e of tree.edges) {
        const a = tree.nodes[e.a];
        const b = tree.nodes[e.b];
        if (!commun(a) || !commun(b)) continue;
        g.moveTo(X(a), Y(a));
        g.lineTo(X(b), Y(b));
      }
      g.stroke();
      fond.current = { px, tree, image: f };
    }
    const g = c.getContext('2d');
    g.clearRect(0, 0, px, px);
    g.drawImage(fond.current.image, 0, 0);
    const alloc = new Set(build.tree.nodes);
    const depart = graph.classById[build.class]?.startNode;
    if (depart) alloc.add(depart);
    const modes = graph.modes(build);
    const couleur = (id) => WEAPON_SET_COLOR[modes.get?.(id) ?? 0] || '#f0d8a0';
    g.lineWidth = 1.6 * trait;
    g.lineCap = 'round';
    for (const e of tree.edges) {
      if (!alloc.has(e.a) || !alloc.has(e.b)) continue;
      const a = tree.nodes[e.a];
      const b = tree.nodes[e.b];
      if (!commun(a) || !commun(b)) continue;
      g.strokeStyle = couleur(modes.get?.(e.a) ? e.a : e.b);
      g.beginPath();
      g.moveTo(X(a), Y(a));
      g.lineTo(X(b), Y(b));
      g.stroke();
    }
    for (const id of alloc) {
      const n = tree.nodes[id];
      if (!commun(n) || n.isQuestReward || (n.type === 'normal' && id !== depart)) continue;
      g.fillStyle = couleur(id);
      g.beginPath();
      g.arc(X(n), Y(n), (id === depart ? 2.6 : n.type === 'keystone' ? 2.4 : 1.7) * trait, 0, Math.PI * 2);
      g.fill();
    }
  }, [tree, graph, build.tree, build.class, taille]);
  return <canvas ref={ref} className="mini-arbre-dessin" style={{ width: taille, height: taille }} aria-hidden="true" />;
}
