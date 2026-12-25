// Wiki, « Recettes de Délire » : la palette des Émotions liquides, la fiche d'un Talent éminent à instiller, et la marche à suivre.
import { useMemo } from 'react';
import { emotionsDe } from '@core/instillation.mjs';
import { nouvelObjet } from '@core/items-editeur.mjs';
import { PassiveTooltip } from '../../components/Tooltips.jsx';
import PassiveIcon from '../../components/PassiveIcon.jsx';
import Icone from '../../components/Icone.jsx';
import { RecetteInstillation } from '../equipement/Instillation.jsx';
import { useLang } from '../../lang.jsx';
import { img } from '../../api.js';

/** Les émotions à cliquer : la liste ne garde que ce qu'on en fait. choisies : [ids] ; seules : rien qu'avec elles */
export function Palette({ o, choisies, seules, changer }) {
  const { lang } = useLang();
  const emotions = useMemo(() => emotionsDe(o, lang), [o, lang]);
  const basculer = (id) => changer({ emotions: choisies.includes(id) ? choisies.filter((x) => x !== id) : [...choisies, id] });
  return (
    <div className="palette">
      <div className="palette-emotions" role="group" aria-label="Émotions liquides">
        {emotions.map((e) => {
          const on = choisies.includes(e.id);
          return (
            <button key={e.id} className={`palette-emotion ${on ? 'on' : ''}`} aria-pressed={on} aria-label={e.nom} title={e.nom} onClick={() => basculer(e.id)}>
              <img src={img(e.icone)} alt="" />
              <span>{e.court}</span>
            </button>
          );
        })}
      </div>
      {choisies.length > 0 ? (
        <div className="palette-choix">
          <div className="segments" role="radiogroup" aria-label="Recettes à montrer">
            <button role="radio" aria-checked={!seules} onClick={() => changer({ seules: false })}>{choisies.length > 1 ? 'Qui les contiennent' : 'Qui la contiennent'}</button>
            <button role="radio" aria-checked={seules} onClick={() => changer({ seules: true })}>{choisies.length > 1 ? 'Faites avec elles seules' : 'Faites avec elle seule'}</button>
          </div>
          <button className="btn small ghost" onClick={() => changer({ emotions: [], seules: false })}><Icone nom="croix" taille={14} /> Toutes les recettes</button>
          <span className="palette-noms muted">{emotions.filter((e) => choisies.includes(e.id)).map((e) => e.court).join(', ')}</span>
        </div>
      ) : (
        <p className="palette-aide muted">Cliquez sur vos émotions pour voir ce qu'elles donnent.</p>
      )}
    </div>
  );
}

function Etapes() {
  return (
    <>
      <ol className="etapes">
        <li>Réunissez les trois Émotions liquides de la recette. Leur ordre compte.</li>
        <li>Allez au Saule flétri, sur l'Atlas, et ouvrez la fenêtre « Instillation ».</li>
        <li>Posez l'amulette, puis les trois émotions dans l'ordre, et cliquez sur « Instiller ».</li>
      </ol>
      <p>Une amulette porte un seul Talent éminent instillé ; Hurlépreuve en porte quatre. Un objet corrompu ou reflété ne s'instille pas.</p>
    </>
  );
}

/** Ce qu'on lit avant de choisir une recette. */
export function AideDelire() {
  return (
    <div className="lib-guide">
      <h3>Instiller une amulette</h3>
      <Etapes />
      <p>Dans cette fenêtre, un bouton montre sur l'arbre les Talents éminents que permettent les émotions de votre inventaire.</p>
      <h3>Changer un joyau</h3>
      <p>Une seule Émotion liquide, utilisée directement sur un joyau Rare, retire un modificateur au hasard et en ajoute un garanti. Les émotions antiques font de même sur un Joyau perdu dans le temps.</p>
      <h3>Obtenir une émotion plus rare</h3>
      <p>Trois exemplaires de la même émotion donnent la suivante, à l'Établi de reforgeage.</p>
      <h3>Et les Pierres de téléportation ?</h3>
      <p>Elles ne s'instillent plus. Le texte français de la fenêtre en parle encore, mais le texte anglais, à jour, ne cite que les amulettes.</p>
    </div>
  );
}

export function FicheTalent({ it, data, build, voir, montrer, essayerEnBac }) {
  const { graph, objets: o } = data;
  const seulement = !it.links?.length;
  // l'amulette la plus simple, pour voir ce que le talent change
  const essayer = () => {
    const base = data.items.bases.filter((b) => b.itemClass === 'Amulet').map((b) => o.bases.get(b.id)).sort((a, b) => (a.niveauRequis || 0) - (b.niveauRequis || 0))[0];
    essayerEnBac({ ops: [{ op: 'equip', slot: 'Amulet', item: { ...nouvelObjet(base, { niveau: 100 }), instilles: [it.id] } }] });
  };
  return (
    <>
      <div className="lib-where">{seulement ? "Talent éminent absent de l'arbre : l'instillation est la seule façon de l'avoir" : 'Talent éminent à instiller sur une amulette'}</div>
      <div className="lib-image"><PassiveIcon node={it} graph={graph} build={build} sprites={data.sprites} taille={112} cadre /></div>
      <PassiveTooltip node={it} graph={graph} build={build} floating={false} />
      <section className="obtention">
        <h3>La recette, dans l'ordre</h3>
        <RecetteInstillation talent={it.talent} voir={(id) => voir('delire', id)} />
        <Etapes />
      </section>
      <div className="row wrap" style={{ marginTop: 10, justifyContent: 'center' }}>
        <button className="btn small" onClick={essayer}><Icone nom="fiole" taille={16} /> L'essayer sur une copie du build</button>
        {!seulement && <button className="btn small" onClick={() => montrer([it.id])}>Voir dans l'arbre</button>}
      </div>
    </>
  );
}
