// Image d'un passif hors de l'arbre (Bibliothèque, marche à suivre…) : son icône et son cadre, pris dans les planches du jeu.
import { TYPE_OVERLAY } from '../tree-style.js';

function Sprite({ sprites, cle, echelle }) {
  const s = sprites.items[cle];
  if (!s) return null;
  const [atlas, x, y, l, h] = s;
  return (
    <span
      className="passif-sprite"
      style={{
        width: l,
        height: h,
        margin: `${-h / 2}px 0 0 ${-l / 2}px`,
        backgroundImage: `url("/assets/${sprites.atlases[atlas]}")`,
        backgroundPosition: `${-x}px ${-y}px`,
        transform: `scale(${echelle})`,
      }}
    />
  );
}

/** cadre : avec le cadre du jeu (attribué), pour une grande image ; sans lui, l'icône seule remplit le rond. */
export default function PassiveIcon({ node, graph, build, sprites, taille = 34, cadre = false }) {
  const icone = `skills:${graph.iconOf(node, build)}`;
  const nomCadre = (graph.overlayOf(node, build) || graph.tree.nodeOverlay[TYPE_OVERLAY[node.type]])?.alloc;
  const cleCadre = ['group-background:', 'jewel-sockets:'].map((p) => p + nomCadre).find((k) => sprites.items[k]);
  const avecCadre = (cadre || node.type === 'jewel') && cleCadre;
  const mesure = sprites.items[avecCadre ? cleCadre : icone];
  if (!mesure) return <span className="passif-icone" style={{ width: taille, height: taille }} aria-hidden="true" />;
  const echelle = taille / Math.max(mesure[3], mesure[4]);
  const dessin = avecCadre && <Sprite sprites={sprites} cle={cleCadre} echelle={echelle} />;
  return (
    <span className={`passif-icone ${avecCadre ? '' : 'rond'}`} style={{ width: taille, height: taille }} aria-hidden="true">
      {/* récompense de quête : son « cadre » est un fond, sous l'icône */}
      {node.isQuestReward && dessin}
      {node.type !== 'jewel' && <Sprite sprites={sprites} cle={icone} echelle={echelle} />}
      {!node.isQuestReward && dessin}
    </span>
  );
}
