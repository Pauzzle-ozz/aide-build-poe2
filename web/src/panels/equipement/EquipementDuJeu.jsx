// Personnage importé du jeu : deux équipements côte à côte. Celui du jeu se consulte (le personnage le porte déjà, rien à y
// changer ici) ; le théorique se modifie librement, et se compare à celui du jeu.
import { useMemo } from 'react';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { Ecart, EffetObjet, useComparer } from '../../components/Ecarts.jsx';
import { useDialog } from '../../components/Dialog.jsx';
import Icone from '../../components/Icone.jsx';
import { useEnsemble } from '../../ensemble.js';
import { nomObjet, useLang } from '../../lang.jsx';
import { img } from '../../api.js';
import { avecEquipement, equipementActif } from '@core/equipement.mjs';
import { noeudDuSlot } from '@core/joyaux.mjs';
import { nomCase } from './commun.js';

const TON_RARETE = { NORMAL: 'normal', MAGIC: 'magic', RARE: 'rare', UNIQUE: 'unique' };
const NOMS = { jeu: 'Équipement du jeu', theorique: 'Équipement théorique' };

/** Ce que l'équipement théorique change, comparé à celui du jeu. */
function Comparaison({ build }) {
  const comparer = useComparer();
  const { ensemble } = useEnsemble();
  const jeu = useMemo(() => avecEquipement(build, 'jeu'), [build]);
  const liste = useMemo(() => (comparer && jeu && comparer(jeu, build, ensemble)) || null, [comparer, jeu, build, ensemble]);
  if (!liste) return null;
  const principaux = liste.filter((e) => e.principale);
  const vus = (principaux.length ? principaux : liste).slice(0, 6);
  if (!vus.length) return <p className="muted">Pour l'instant, il donne les mêmes valeurs que votre équipement du jeu. Choisissez une case pour y mettre un autre objet.</p>;
  return (
    <div className="objet-changement">
      <span className="muted">Comparé à votre équipement du jeu :</span>
      {vus.map((e) => <span key={e.id}><Ecart e={e} /></span>)}
    </div>
  );
}

/** Le choix entre les deux, en haut de la page. Rien pour un build qui n'a qu'un équipement. */
export function ChoixEquipement({ build, doOps }) {
  const dialog = useDialog();
  const actif = equipementActif(build);
  if (!actif) return null;
  const repartir = async () => {
    if (await dialog.confirm("Remplacer votre équipement théorique par une copie de celui du jeu ?", { okLabel: 'Remplacer', danger: true, detail: "Les objets que vous avez changés dans l'équipement théorique seront perdus." })) doOps({ op: 'choisirEquipement', equipement: 'theorique', recopier: true });
  };
  return (
    <div className="deux-equipements">
      <div className="segments" role="radiogroup" aria-label="Équipement montré">
        {Object.entries(NOMS).map(([id, nom]) => (
          <button key={id} role="radio" aria-checked={actif === id} onClick={() => actif !== id && doOps({ op: 'choisirEquipement', equipement: id })}>
            {id === 'jeu' && <Icone nom="cadenas" taille={16} />} {nom}
          </button>
        ))}
      </div>
      {actif === 'jeu' ? (
        <p className="muted">Ce que votre personnage portait au dernier import. Il ne se modifie pas : pour chercher mieux, passez à l'équipement théorique.</p>
      ) : (
        <>
          <Comparaison build={build} />
          <button className="btn small ghost" onClick={repartir}>Repartir de l'équipement du jeu</button>
        </>
      )}
    </div>
  );
}

/** Un objet porté dans le jeu : son image, ce qu'il fait, ce qu'il apporte. */
export function ObjetDuJeu({ data, build, slot, doOps, retour, mobile, montrer }) {
  const { lang } = useLang();
  const item = build.items[slot];
  const noeud = noeudDuSlot(slot);
  return (
    <div className="objet objet-du-jeu" data-bord="">
      {mobile && <button className="btn ghost retour" onClick={retour}><Icone nom="retour" taille={18} /> Tout l'équipement</button>}
      <header className="objet-tete">
        {item.iconUrl && <img src={img(item.iconUrl)} alt="" />}
        <div>
          <h2 className={`rarete-${TON_RARETE[item.rarity]}`}>{nomObjet(item, lang)}</h2>
          <div className="muted">{nomCase(data, build, slot)}</div>
        </div>
      </header>
      <div className="objet-actions">
        <button className="btn" onClick={() => doOps({ op: 'choisirEquipement', equipement: 'theorique' })}>Chercher mieux dans l'équipement théorique</button>
        {noeud && <button className="btn ghost" onClick={() => montrer([noeud], { zoom: 0.16 })}>Voir dans l'arbre</button>}
      </div>
      <ItemTooltip item={item} floating={false} showEn buildItem details effet={<EffetObjet build={build} slot={slot} />} />
    </div>
  );
}

/** Une case que le personnage laisse vide dans le jeu. */
export function CaseVideDuJeu({ data, build, slot, doOps, retour, mobile }) {
  return (
    <div className="objet" data-bord="">
      {mobile && <button className="btn ghost retour" onClick={retour}><Icone nom="retour" taille={18} /> Tout l'équipement</button>}
      <h2>{nomCase(data, build, slot)}</h2>
      <p>Votre personnage n'y porte rien dans le jeu.</p>
      <button className="btn" onClick={() => doOps({ op: 'choisirEquipement', equipement: 'theorique' })}>Y chercher un objet dans l'équipement théorique</button>
    </div>
  );
}
