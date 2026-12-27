// Une image du jeu pour chaque rubrique du wiki : l'accueil et la Recherche intelligente montrent les mêmes.
import { useMemo } from 'react';
import { img } from '../../api.js';
import { rubriqueParMot } from '../../adresse.js';
import Icone from '../../components/Icone.jsx';
import PassiveIcon from '../../components/PassiveIcon.jsx';

function vitrine(data, build) {
  const o = data.objets;
  const cle = Object.values(data.tree.nodes).find((n) => n.type === 'keystone' && !n.ascendancy);
  return {
    passifs: cle && { passif: cle },
    gemmes: data.gems.find((g) => /\/SkillGemSpark$/.test(g.id))?.iconUrl,
    uniques: o.uniques.get('Temporalis')?.icone || data.items.uniques[0]?.iconUrl,
    bases: data.items.bases.find((b) => b.itemClass === 'Two Hand Sword' && b.iconUrl)?.iconUrl,
    affixes: o.artisanat?.get('CurrencyAddModToRare')?.icone,
    artisanat: o.artisanat?.get('CurrencyModValues')?.icone || o.artisanatListe?.[0]?.icone,
    augmentations: o.augmentationsListe?.[0]?.icone,
    delire: o.artisanat?.get('DistilledEmotion7')?.icone,
    ameliorations: o.uniques.get('Hinekoras_Will')?.icone,
    ascendances: { portrait: data.graph.classById[build.class]?.background?.image },
    zones: data.monde?.monnaies.get('Waystone')?.icone,
    mecaniques: data.monde?.mecaniques.get('breche')?.icone,
    cle: data.monde?.monnaies.get('StrongboxKey')?.icone, // pas une rubrique : les clés de la Recherche intelligente
  };
}
export const useVitrine = (data, build) => useMemo(() => vitrine(data, build), [data, build.class]);

/** images : useVitrine ; mot : une rubrique, une autre image de la vitrine, ou à défaut une icône */
export function ImageRubrique({ mot, images, data, build }) {
  const image = images[mot];
  return (
    <span className={`wiki-rubrique-image ${mot}`}>
      {image?.passif ? <PassiveIcon node={image.passif} graph={data.graph} build={build} sprites={data.sprites} taille={56} cadre /> : image?.portrait ? <img className="portrait-liste" src={`/assets/${image.portrait}`} alt="" /> : typeof image === 'string' ? <img src={img(image)} alt="" /> : <Icone nom={rubriqueParMot.get(mot)?.icone || mot} taille={34} />}
    </span>
  );
}
