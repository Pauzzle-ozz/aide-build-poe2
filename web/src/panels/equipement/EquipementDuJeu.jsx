// Personnage importé du jeu : son équipement se consulte (il le porte déjà, rien à y changer ici). Pour chercher mieux, on
// ouvre le labo du build, où tout se modifie et se compare.
import { TeteSous } from '../../tel/retour.jsx';
import { useEffect, useMemo, useState } from 'react';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { Ecart, EffetObjet, useComparer } from '../../components/Ecarts.jsx';
import Icone from '../../components/Icone.jsx';
import { PrixObjet } from '../../components/Marche.jsx';
import { useEnsemble } from '../../ensemble.js';
import { nomObjet, useLang } from '../../lang.jsx';
import { get, img } from '../../api.js';
import { equipementCommence } from '@core/equipement.mjs';
import { noeudDuSlot } from '@core/joyaux.mjs';
import Poings from './Poings.jsx';
import { enPoings, nomCase } from './commun.js';

const TON_RARETE = { NORMAL: 'normal', MAGIC: 'magic', RARE: 'rare', UNIQUE: 'unique' };

/** En haut de « Votre équipement » : pourquoi il ne se modifie pas, et où chercher mieux. */
export function TeteDuJeu({ build, essayer }) {
  return (
    <div className="equipement-note">
      <p className="muted"><Icone nom="cadenas" taille={16} /> Ce que votre personnage porte dans le jeu, au dernier import. Pour chercher mieux, ouvrez son labo : une copie, où tout se modifie.</p>
      <button className="btn" onClick={() => essayer({})}><Icone nom="fiole" taille={18} /> Changer d'objets dans le labo</button>
      {equipementCommence(build) && (
        <>
          <p>Vous aviez commencé un équipement théorique pour ce personnage.</p>
          <button className="btn" onClick={() => essayer({ commence: true })}>L'ouvrir dans le bac à sable</button>
        </>
      )}
    </div>
  );
}

/** Dans le bac à sable : ce que les essais changent, comparés au build qu'on y a copié. */
export function CompareAuBuild({ build }) {
  const comparer = useComparer();
  const { ensemble } = useEnsemble();
  const [source, setSource] = useState(null);
  useEffect(() => {
    let parti = false;
    setSource(null);
    if (build.copiedFrom) get(`/api/builds/${build.copiedFrom}`).then((b) => !parti && setSource(b), () => {}); // supprimé depuis : rien à comparer
    return () => {
      parti = true;
    };
  }, [build.copiedFrom]);
  const liste = useMemo(() => (comparer && source && comparer(source, build, ensemble)) || null, [comparer, source, build, ensemble]);
  if (!liste) return null;
  const principaux = liste.filter((e) => e.principale);
  const vus = (principaux.length ? principaux : liste).slice(0, 6);
  return (
    <div className="equipement-note">
      {vus.length ? (
        <div className="objet-changement">
          <span className="muted">Comparé à « {source.name} » :</span>
          {vus.map((e) => <span key={e.id}><Ecart e={e} /></span>)}
        </div>
      ) : (
        <p className="muted">Mêmes valeurs que « {source.name} » pour l'instant. Choisissez une case, puis changez son objet.</p>
      )}
    </div>
  );
}

/** Un objet porté dans le jeu : son image, ce qu'il fait, ce qu'il apporte. */
export function ObjetDuJeu({ data, build, slot, essayer, retour, mobile, montrer, voirFiche }) {
  const { lang } = useLang();
  const item = build.items[slot];
  const noeud = noeudDuSlot(slot);
  return (
    <div className="objet objet-du-jeu" data-bord="">
      {mobile && <TeteSous mot="Équipement" revenir={retour} />}
      <header className="objet-tete">
        {item.iconUrl && <img src={img(item.iconUrl)} alt="" />}
        <div>
          <h2 className={`rarete-${TON_RARETE[item.rarity]}`}>{nomObjet(item, lang)}</h2>
          <div className="muted">{nomCase(data, build, slot)}</div>
        </div>
      </header>
      <div className="objet-actions">
        <button className="btn" onClick={() => essayer({ slot })}><Icone nom="fiole" taille={18} /> Le changer dans le labo</button>
        {noeud && <button className="btn ghost" onClick={() => montrer([noeud], { zoom: 0.16 })}>Voir dans l'arbre</button>}
        {(item.uniqueId || item.baseId) && <button className="btn ghost" onClick={() => (item.uniqueId ? voirFiche('uniques', item.uniqueId) : voirFiche('bases', item.baseId))}>Sa fiche dans le wiki</button>}
      </div>
      <PrixObjet item={item} />
      {enPoings(data, build, slot) && <Poings data={data} item={item} />}
      <ItemTooltip item={item} floating={false} showEn buildItem details effet={<EffetObjet build={build} slot={slot} />} />
    </div>
  );
}

/** Une case que le personnage laisse vide dans le jeu. */
export function CaseVideDuJeu({ data, build, slot, essayer, retour, mobile }) {
  return (
    <div className="objet" data-bord="">
      {mobile && <TeteSous mot="Équipement" revenir={retour} />}
      <h2>{nomCase(data, build, slot)}</h2>
      <p>Votre personnage n'y porte rien dans le jeu.</p>
      <button className="btn" onClick={() => essayer({ slot })}><Icone nom="fiole" taille={18} /> En choisir un dans le labo</button>
    </div>
  );
}
