// Téléphone : l'équipement en liste, avec le nom de chaque objet (sur ordinateur, c'est le mannequin). Les cases vides se
// rangent sous les objets de leur groupe.
import { ItemTooltip } from '../components/Tooltips.jsx';
import { EffetObjet } from '../components/Ecarts.jsx';
import { useHoverCard } from '../components/HoverCard.jsx';
import ChoixEnsemble from '../components/ChoixEnsemble.jsx';
import Icone from '../components/Icone.jsx';
import { useEnsemble } from '../ensemble.js';
import { nomObjet, useLang } from '../lang.jsx';
import { img } from '../api.js';
import { pressable } from '../a11y.js';
import Joyaux from '../panels/equipement/Joyaux.jsx';
import { MEMBRES, Porteurs, useOmbres } from '../panels/equipement/Mannequin.jsx';
import { armesEnsemble, SLOT_LABEL } from '@core/build-model.mjs';
import { placeEcuyer, SLOTS_ECUYER } from '@core/ecuyer.mjs';

const TON = { UNIQUE: 'unique', RARE: 'rare', MAGIC: 'magic', NORMAL: 'normal' };
const GROUPES = [
  ['Armure', ['Helmet', 'Body Armour', 'Gloves', 'Boots', 'Belt']],
  ['Bijoux', ['Amulet', 'Ring 1', 'Ring 2', 'Ring 3', "Prospero's Coin 1", "Prospero's Coin 2"]],
  ['Flacons et charmes', ['Flask 1', 'Flask 2', ...[1, 2, 3, 4, 5, 6].map((n) => `Charm ${n}`)]],
];
const nomCourt = (slot) => SLOT_LABEL[slot].replace(/ \(Ensemble d'armes n°\d\)$| de l'Écuyer$/, '');

export default function ListeEquipement({ data, build, slot, choisir, membres, setMembres, visible, alertes, chasses, montrer, tete, children, lui, changerPorteur, verrouille, coller }) {
  const { lang } = useLang();
  const { ensemble } = useEnsemble();
  const ombres = useOmbres(data, build);
  const hc = useHoverCard();
  const dansLui = (l) => SLOTS_ECUYER.filter((s) => l.includes(placeEcuyer(s)));
  const groupes = [
    ['Armes', lui ? SLOTS_ECUYER.slice(0, 2) : armesEnsemble(ensemble)],
    ...GROUPES.map(([titre, l]) => [titre, lui ? dansLui(l) : l.filter(visible)]),
    ...(membres && !lui ? [['Membres transcendants', MEMBRES]] : []),
  ].filter(([, l]) => l.length);

  const plein = (id) => {
    const item = build.items[id];
    const nom = nomObjet(item, lang);
    const base = item.base && item.base !== nom ? item.base : null;
    return (
      <div key={id} className={`rangee objet-porte ${slot === id ? 'on' : ''}`} {...pressable(() => choisir(id))}>
        <span className={`objet-porte-image ${TON[item.rarity] || ''}`}>{item.iconUrl && <img src={img(item.iconUrl)} alt="" loading="lazy" />}</span>
        <span className="rangee-texte">
          <span className={`rarete-${TON[item.rarity]}`}>{nom}</span>
          <span className="muted">{[nomCourt(id), base].filter(Boolean).join(', ')}</span>
        </span>
        {alertes.has(id) && <span className="warn-badge" role="img" aria-label="Prérequis manquants"><Icone nom="alerte" taille={18} /></span>}
        <button className="btn small ghost" aria-label={`Voir la carte de ${nom}`} onClick={(e) => { e.stopPropagation(); hc.open(id, item); }}>Voir</button>
      </div>
    );
  };
  const vide = (id) => (
    <button key={id} className="case-vide" onClick={() => choisir(id)}>
      {ombres(id) && <img src={img(ombres(id))} alt="" loading="lazy" />}
      <span>{nomCourt(id)}</span>
      {!verrouille && <Icone nom="plus" taille={16} />}
    </button>
  );
  return (
    <div className="mannequin liste-equipement">
      {changerPorteur && <Porteurs lui={lui} build={build} changerPorteur={changerPorteur} />}
      {tete}
      {!lui && <ChoixEnsemble build={build} />}
      {groupes.map(([titre, l]) => {
        const portes = l.filter((id) => build.items[id]);
        const vides = l.filter((id) => !build.items[id]);
        return (
          <section key={titre}>
            <h2>{titre}</h2>
            {portes.length > 0 && <div className="rangees">{portes.map(plein)}</div>}
            {vides.length > 0 && <div className="cases-vides">{vides.map(vide)}</div>}
          </section>
        );
      })}
      {!lui && <Joyaux data={data} build={build} chasses={chasses} slot={slot} choisir={choisir} montrer={montrer} />}
      {children}
      {!lui && (
        <div className="mannequin-pied">
          <button className={`btn ghost ${membres ? 'active' : ''}`} aria-pressed={membres} onClick={() => setMembres(!membres)}>Membres transcendants</button>
          {coller && <button className="btn ghost" onClick={coller}>Coller le texte d'un objet du jeu</button>}
        </div>
      )}
      {hc.card && build.items[hc.card.key] && <ItemTooltip key={hc.card.key} item={build.items[hc.card.key]} x={hc.card.x} y={hc.card.y} card={hc.cardProps} buildItem effet={<EffetObjet build={build} slot={hc.card.key} />} />}
    </div>
  );
}
