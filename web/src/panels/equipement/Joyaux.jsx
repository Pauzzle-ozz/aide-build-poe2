// Les Châsses de Joyau du personnage (arbre, passifs, objets équipés) et le joyau de chacune.
import Icone from '../../components/Icone.jsx';
import { img } from '../../api.js';
import { SLOT_LABEL } from '@core/build-model.mjs';
import { genreChasse, nomChasse } from '@core/joyaux.mjs';
import { bord } from './commun.js';
import { nomObjet, useLang } from '../../lang.jsx';

const TON = { UNIQUE: 'unique', RARE: 'rare', MAGIC: 'magic', NORMAL: 'normal' };
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** @param hc carte au survol (facultative) */
export function ListeJoyaux({ data, build, chasses, slot, choisir, hc }) {
  const { lang } = useLang();
  return (
    <div className="soutiens chasses-joyaux">
      {chasses.map((c) => {
        const { nom, detail } = nomChasse(data.graph, c.slot, { build, slotLabel: SLOT_LABEL });
        const { item } = c;
        const survol = item && hc && {
          onMouseEnter: (e) => hc.show(c.slot, item, bord(e, 'right'), e.clientY, { dock: 'right', el: e.currentTarget }),
          onMouseMove: (e) => hc.follow(c.slot, bord(e, 'right'), e.clientY),
          onMouseLeave: hc.hide,
        };
        return (
          <button key={c.slot} className={`soutien chasse ${item ? '' : 'libre'} ${slot === c.slot ? 'on' : ''}`} aria-pressed={slot === c.slot} onClick={() => { hc?.close(); choisir(c.slot); }} {...survol}>
            {item ? item.iconUrl && <img src={img(item.iconUrl)} alt="" loading="lazy" /> : <Icone nom="plus" taille={20} />}
            <span className="soutien-texte">
              <span className={item ? `rarete-${TON[item.rarity]}` : ''}>{item ? nomObjet(item, lang) : 'Châsse vide'}</span>
              <span className={c.raison ? 'perte' : 'muted'}>{c.raison || majuscule(detail || nom)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** La partie « Joyaux » de la page Équipement, sous le mannequin. */
export default function Joyaux({ chasses, data, montrer, ...liste }) {
  const reperer = () => montrer(Object.values(data.graph.nodes).filter((n) => genreChasse(n) === 'arbre').map((n) => n.id), { zoom: 0.035, duree: 12000 });
  return (
    <section className="joyaux">
      <h3>Joyaux {chasses.length > 0 && <span className="muted">{chasses.filter((c) => c.actif).length} sur {chasses.filter((c) => c.ouverte).length}</span>}</h3>
      {chasses.length > 0 ? (
        <ListeJoyaux data={data} chasses={chasses} {...liste} />
      ) : (
        <p className="muted">Un joyau se place dans une Châsse de Joyau de l'arbre. Attribuez-en une, elle apparaîtra ici.</p>
      )}
      <button className="btn small ghost" onClick={reperer}>Montrer les Châsses dans l'arbre</button>
    </section>
  );
}
