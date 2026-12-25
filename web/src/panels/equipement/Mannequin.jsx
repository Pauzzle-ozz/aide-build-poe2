// L'équipement disposé comme l'inventaire du jeu. Une case vide montre en ombre l'objet qui y va.
import { useMemo, useState } from 'react';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { useHoverCard } from '../../components/HoverCard.jsx';
import { EffetObjet } from '../../components/Ecarts.jsx';
import Icone from '../../components/Icone.jsx';
import ChoixEnsemble from '../../components/ChoixEnsemble.jsx';
import { useEnsemble } from '../../ensemble.js';
import { pressable } from '../../a11y.js';
import { img } from '../../api.js';
import { armesEnsemble, SLOT_LABEL, slotEnsemble } from '@core/build-model.mjs';
import { estSlotEcuyer, placeEcuyer, SLOTS_ECUYER } from '@core/ecuyer.mjs';
import { deuxMains } from '@core/items-editeur.mjs';
import { CLASS_WEAPONS } from '../../library-sections.js';
import { bord, permisDe } from './commun.js';
import Joyaux from './Joyaux.jsx';
import { nomObjet, useLang } from '../../lang.jsx';

// Colonne, ligne, largeur, hauteur. Les armes sont celles de l'Ensemble d'armes tenu.
const CASES = {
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
const CASES_ARMES = [[1, 1, 2, 4], [7, 1, 2, 4]];
export const MEMBRES = ['Arm 1', 'Arm 2', 'Leg 1', 'Leg 2'];

const RARETE = { UNIQUE: 'unique', RARE: 'rare', MAGIC: 'magic', NORMAL: '' };
const CLASSE_OMBRE = { Helmet: 'Helmet', Amulet: 'Amulet', Ring: 'Ring', 'Body Armour': 'Body Armour', Gloves: 'Gloves', Belt: 'Belt', Boots: 'Boots', "Prospero's Coin": 'AssassinCoin', 'Flask 1': 'LifeFlask', 'Flask 2': 'ManaFlask', Charm: 'UtilityFlask', Arm: 'IncursionArm', Leg: 'IncursionLeg' };

/** Image de l'objet qui va dans chaque case : l'arme de la classe, sinon la première base du type. */
export function useOmbres(data, build) {
  return useMemo(() => {
    const o = data.objets;
    const icone = (classe) => o.basesListe.find((b) => b.classe === classe && b.icone && !b.cachee && !b.etiquettes.includes('not_for_sale'))?.icone;
    const parType = Object.fromEntries(Object.entries(CLASSE_OMBRE).map(([k, c]) => [k, icone(c)]));
    const armes = CLASS_WEAPONS[build.class];
    const arme = icone(armes?.weapons[0] || 'One Hand Sword');
    const secondaire = icone(armes?.offhand[0] || 'TowerShield');
    return (case_) => {
      const id = placeEcuyer(case_);
      if (id !== case_ && id === 'Weapon 1') return icone('One Hand Mace');
      if (id !== case_ && id === 'Weapon 2') return deuxMains(o, build, case_)?.iconUrl || icone('TowerShield');
      if (/^Weapon 1/.test(id)) return arme;
      if (/^Weapon 2/.test(id)) return deuxMains(o, build, id, permisDe(data, build))?.iconUrl || secondaire;
      return parType[id] || parType[id.replace(/ \d$/, '')];
    };
  }, [data, build]);
}

function Case({ id, place: [c, r, w, h], item, ombre, choisie, alerte, verrou, onClick, hc }) {
  const [sansOmbre, setSansOmbre] = useState(false);
  const { lang } = useLang();
  const nom = SLOT_LABEL[id].replace(/ \(Ensemble d'armes n°\d\)$| de l'Écuyer$/, '');
  const petite = w === 1;
  return (
    <div
      {...pressable(onClick, { 'aria-label': `${SLOT_LABEL[id]}${item ? ` : ${nomObjet(item, lang)}` : ' (vide)'}${verrou ? ", verrouillé à tous les Ensembles d'armes" : ''}${alerte ? ', prérequis manquants' : ''}`, 'aria-pressed': choisie })}
      className={`slot ${item ? RARETE[item.rarity] || '' : 'vide-slot'} ${choisie ? 'selected' : ''}`}
      style={{ gridColumn: `${c} / span ${w}`, gridRow: `${r} / span ${h}` }}
      title={item ? undefined : nom}
      onMouseEnter={(e) => item && hc.show(id, item, bord(e, 'right'), e.clientY, { dock: 'right', el: e.currentTarget })}
      onMouseMove={(e) => item && hc.follow(id, bord(e, 'right'), e.clientY)}
      onMouseLeave={hc.hide}
    >
      {item?.iconUrl ? (
        <img src={img(item.iconUrl)} alt="" loading="lazy" />
      ) : item ? (
        <span className="itemname">{nomObjet(item, lang)}</span>
      ) : (
        <>
          {ombre && !sansOmbre && <img className="ombre" src={img(ombre)} alt="" loading="lazy" onError={() => setSansOmbre(true)} />}
          {(!petite || !ombre || sansOmbre) && <span className="label">{nom}</span>}
        </>
      )}
      {verrou && <span className="slot-verrou"><Icone nom="cadenas" taille={16} /></span>}
      {alerte && <span className="slot-alerte"><Icone nom="alerte" taille={16} /></span>}
    </div>
  );
}

/** Chevalier : regarder son équipement, ou celui de son Écuyer. */
export const Porteurs = ({ lui, build, changerPorteur }) => (
  <div className="segments porteurs" role="tablist" aria-label="Qui porte l'équipement">
    <button role="tab" aria-selected={!lui} onClick={() => changerPorteur(false)}>Votre personnage</button>
    <button role="tab" aria-selected={!!lui} onClick={() => changerPorteur(true)}>Votre Écuyer <span className="segments-nb">{SLOTS_ECUYER.filter((s) => build.items[s]).length} sur {SLOTS_ECUYER.length}</span></button>
  </div>
);

/**
 * @param alertes emplacements dont l'objet demande plus que le personnage n'a (Set)
 * @param visible (id) => l'emplacement existe pour ce personnage
 * @param tete ce qui vient au-dessus des cases ; children : juste sous les cases
 * @param lui on regarde l'équipement de l'Écuyer ; changerPorteur (lui) => passer de l'un à l'autre (absent : pas d'Écuyer)
 */
export default function Mannequin({ data, build, slot, choisir, membres, setMembres, visible, alertes, chasses, montrer, tete, children, lui, changerPorteur }) {
  const hc = useHoverCard();
  const ombres = useOmbres(data, build);
  const { ensemble, nb } = useEnsemble();
  const armee = (n) => armesEnsemble(n).some((s) => build.items[s]);
  const refuse = !armee(ensemble) && [1, 2, 3].slice(0, nb).some(armee);
  const une = (id, place) => (
    <Case key={id} id={id} place={place} item={build.items[id]} ombre={ombres(id)} choisie={slot === id} alerte={alertes.has(id)} verrou={!!build.items[id] && !!build.armesPartagees?.includes(slotEnsemble(id, 1))} hc={hc} onClick={() => { hc.close(); choisir(id); }} />
  );
  return (
    <div className="mannequin" data-bord="">
      {changerPorteur && <Porteurs lui={lui} build={build} changerPorteur={changerPorteur} />}
      {tete}
      {!lui && <ChoixEnsemble build={build} />}
      {!lui && refuse && <p className="muted mannequin-refus">Cet ensemble n'a pas d'arme : le jeu refuse d'y passer tant qu'il est vide.</p>}
      <div className="inventaire">
        {lui ? (
          <div className="equip-grid">{SLOTS_ECUYER.map((id, i) => une(id, CASES_ARMES[i] || CASES[placeEcuyer(id)]))}</div>
        ) : (
          <div className="equip-grid">
            {armesEnsemble(ensemble).map((id, i) => une(id, CASES_ARMES[i]))}
            {Object.entries(CASES).filter(([id]) => visible(id)).map(([id, place]) => une(id, place))}
          </div>
        )}
        {!lui && membres && <div className="equip-grid membres">{MEMBRES.map((id, i) => une(id, [1 + i * 2, 1, 2, 2]))}</div>}
      </div>
      {children}
      {!lui && <div className="mannequin-pied">
        <p className="muted">D'autres cases apparaissent quand un passif ou un objet les débloque : Bague 3, Charmes 4 à 6…</p>
        <button className={`btn small ghost ${membres ? 'active' : ''}`} aria-pressed={membres} onClick={() => setMembres(!membres)}>Membres transcendants</button>
      </div>}
      {!lui && <Joyaux data={data} build={build} chasses={chasses} slot={slot} choisir={choisir} hc={hc} montrer={montrer} />}
      {hc.card && build.items[hc.card.key] && (
        <ItemTooltip key={hc.card.key} item={build.items[hc.card.key]} x={hc.card.x} y={hc.card.y} card={hc.cardProps} buildItem effet={<EffetObjet build={build} slot={hc.card.key} />} />
      )}
    </div>
  );
}
