// Passif caché (affiché dans l'arbre, mais pas encore disponible) : la marche à suivre pour l'atteindre, étape par étape.
import Icone from './Icone.jsx';
import PassiveIcon from './PassiveIcon.jsx';

const points = (n, quoi = '') => `${n} point${n > 1 ? 's' : ''}${quoi}`;

/** Coût d'une étape, chemin compris (« 14 points, chemin compris »). */
function cout(e) {
  const p = e.points;
  if (!p) return null;
  const l = [p.passif && points(p.passif), p.ascendance && points(p.ascendance, " d'ascendance")].filter(Boolean);
  if (!l.length) return 'gratuit';
  return l.join(' et ') + (e.chemin.length > 1 ? ', chemin compris' : '');
}

/** À qui est réservé ce passif, et ce que cela change pour ce build. */
function Ascendance({ etape, graph, build, onAscendance }) {
  const asc = graph.ascById[etape.ascendance];
  const autreClasse = etape.classe !== build.class;
  return (
    <>
      <div>{autreClasse ? 'Jouer' : 'Choisir'} l'ascendance <b>{asc.name}</b>{autreClasse ? `, de la classe ${graph.classById[etape.classe].name}` : ''}</div>
      <div className="deblocage-cout">
        {autreClasse
          ? `Votre personnage est de la classe ${graph.classById[build.class].name} : ce passif lui est inaccessible.`
          : etape.remplace ? `Elle remplace ${graph.ascById[etape.remplace].name}, dont les passifs seront retirés.` : "Votre build n'a pas encore d'ascendance."}
      </div>
      {!autreClasse && <button className="btn" onClick={() => onAscendance(etape.ascendance)}>Choisir {asc.name}</button>}
    </>
  );
}

/**
 * marche : résultat de graph.marcheASuivre. onVoir(ids) montre des passifs dans l'arbre, onTout() attribue tout.
 * titre : faux quand la fiche du passif est déjà au-dessus (téléphone, Bibliothèque).
 */
export default function Deblocage({ node, marche, graph, build, sprites, onVoir, onTout, onAscendance, onClose, titre = true }) {
  const nom = graph.nodeLabel(node, build);
  const chemin = [...new Set(marche.etapes.flatMap((e) => e.chemin || (e.genre === 'ascendance' ? [] : [e.id])))];
  const { points: total } = marche;
  const asc = marche.etapes.find((e) => e.genre === 'ascendance');
  const reste = graph.pointsAvailable(build).passive - graph.pointsUsed(build).passive;
  return (
    <section className={`deblocage ${titre ? 'flottant' : ''}`} aria-label={`Comment débloquer « ${nom} »`}>
      {titre && (
        <header>
          <PassiveIcon node={node} graph={graph} build={build} sprites={sprites} taille={48} cadre />
          <h3>Débloquer « {nom} »</h3>
          <button className="btn ghost carre" aria-label="Fermer" onClick={onClose}><Icone nom="croix" taille={16} /></button>
        </header>
      )}
      <p className="muted">Ce passif est caché en jeu tant que ces étapes ne sont pas faites.</p>
      <ol>
        {marche.etapes.map((e, i) => {
          if (e.genre === 'ascendance') return <li key={i}><Ascendance etape={e} graph={graph} build={build} onAscendance={onAscendance} /></li>;
          const n = graph.node(e.id);
          const variante = e.genre === 'variante' && n.variants.find((v) => v.effectId === e.effectId);
          return (
            <li key={i}>
              <button className="deblocage-passif" onClick={() => onVoir([e.id])} title="Voir ce passif dans l'arbre">
                <PassiveIcon node={n} graph={graph} build={build} sprites={sprites} taille={30} />
                <span>{variante ? <>Choisir la variante <b>{variante.name}</b> de {graph.baseLabel(n, build)}</> : <>Attribuer <b>{graph.nodeLabel(n, build)}</b></>}</span>
              </button>
              {cout(e) && <div className="deblocage-cout">{cout(e)}</div>}
            </li>
          );
        })}
      </ol>
      {total && (
        <p className="deblocage-total">
          En tout : <b>{[total.passif && points(total.passif, ' de passif'), total.ascendance && points(total.ascendance, " d'ascendance")].filter(Boolean).join(' et ') || 'gratuit'}</b>.
          {total.passif > 0 && (reste >= total.passif ? ` Il vous en reste ${reste} au niveau ${build.level}.` : ` Il vous en reste ${Math.max(0, reste)} au niveau ${build.level} : il en manque ${total.passif - Math.max(0, reste)}.`)}
        </p>
      )}
      <div className="row wrap">
        <button className="btn" onClick={() => onVoir(chemin)}>{marche.possible ? 'Voir le chemin' : "Voir dans l'arbre"}</button>
        {marche.possible && !asc && onTout && <button className="btn principal" onClick={onTout}>Tout attribuer</button>}
      </div>
    </section>
  );
}
