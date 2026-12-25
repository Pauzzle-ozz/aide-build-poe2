// Ce qu'un passif ou un objet change : « +12 Vie, −3 % Résistance au feu ». Le signe et le mot disent tout, la couleur
// ne fait que le rappeler (vert : mieux, rouge : moins bien).
import { useMemo } from 'react';
import { ecarts, ensembleDe, essaisPassif, nombre } from '@core/calc/fiche.mjs';
import { parDefaut, unite } from '@core/calc/fiche-degats.mjs';
import { creerObjet } from '@core/items-model.mjs';
import { estSlotJoyau } from '@core/joyaux.mjs';
import { estSlotEcuyer } from '@core/ecuyer.mjs';
import { isSupportGem } from '@core/gems-logic.mjs';
import { useCalcul, useMontrerApercu } from '../calcul.js';
import { useDegats } from '../degats.js';
import { useEnsemble } from '../ensemble.js';
import { weaponSetLabel } from '../tree-style.js';

const TON = { 1: 'gain', 0: '', '-1': 'perte' };

/**
 * Compare deux états d'un build (ou deux Ensembles d'armes) : ses dégâts d'abord (l'aptitude suivie), puis les valeurs du personnage.
 * slot : l'emplacement qui change ; si c'est l'Écuyer qui le porte, on compare ses dégâts et ses valeurs à lui.
 */
export function useComparer() {
  const calcul = useCalcul();
  const degats = useDegats();
  return useMemo(() => {
    if (!calcul) return null;
    return (avant, apres, ensemble, vers = ensemble, slot = null) => {
      if (estSlotEcuyer(slot)) {
        const [a, b] = [avant, apres].map((x) => calcul.statsPorteur(x, slot, ensemble));
        return a && b ? [degats?.ecart(avant, apres, { ensemble, aptitude: degats.deLEcuyer(apres) || degats.deLEcuyer(avant) }), ...ecarts(a, b)].filter(Boolean) : null;
      }
      const [a, b] = [calcul.stats(avant, ensemble), calcul.stats(apres, vers)];
      return a && b ? [degats?.ecart(avant, apres, { ensemble, vers }), ...ecarts(a, b)].filter(Boolean) : null;
    };
  }, [calcul, degats]);
}
const RIEN = 'Ni vos dégâts ni les valeurs de la page Personnage ne changent.';
const RIEN_ECUYER = 'Ni les dégâts ni les valeurs de votre Écuyer ne changent.';
/** Ce que le bandeau peut montrer d'un essai : il ne connaît que les valeurs du personnage. */
const pourLeBandeau = (slot, liste) => (estSlotEcuyer(slot) ? liste.filter((e) => e.id === 'degats') : liste);

export function Ecart({ e, libelle = e.libelle }) {
  return (
    <>
      <b className={TON[e.sens]}>{e.texte}</b> {libelle}
      {e.note && <span className="muted">, {e.note}</span>}
    </>
  );
}

function ListeEcarts({ liste, max = 7 }) {
  const reste = liste.length - max;
  const vus = reste > 1 ? liste.slice(0, max) : liste;
  return (
    <ul className="ecarts">
      {vus.map((e) => <li key={e.id}><Ecart e={e} /></li>)}
      {vus.length < liste.length && <li className="muted">et {reste} autres valeurs</li>}
    </ul>
  );
}

/** Effet d'un clic sur un passif : le prendre avec son chemin, ou le retirer. */
export function EffetPassif({ node, build, graph, mode }) {
  const comparer = useComparer();
  const { ensemble: tenu } = useEnsemble();
  const effet = useMemo(() => {
    const r = comparer && essaisPassif(graph, build, node.id, { mode });
    if (!r) return null;
    const ensemble = r.ensemble || tenu;
    const essais = r.essais.map(({ nom, ton, build: b }) => ({ nom, ton, liste: comparer(build, b, ensemble) || [] }));
    return { ...r, ensemble, essais };
  }, [comparer, build, graph, node, mode, tenu]);
  // le bandeau montre l'Ensemble d'armes tenu : on n'y annonce pas l'effet d'un autre ensemble, ni un choix pas encore fait
  useMontrerApercu(`passif:${node.id}`, effet?.essais.length === 1 && effet.ensemble === tenu ? effet.essais[0].liste : null);
  if (!effet) return null;
  const { retirer, nb, essais } = effet;
  const titre = retirer ? (nb > 1 ? `En retirant ces ${nb} passifs` : 'En le retirant') : nb > 1 ? `Avec les ${nb} passifs du chemin` : 'Avec ce passif';
  const rien = essais.length === 1 && !essais[0].liste.length;
  return (
    <div className="tt-effet">
      <div className="tt-effet-titre">{titre}{effet.ensemble !== tenu && `, ${weaponSetLabel(effet.ensemble)} équipé`}{rien && ', aucun de vos chiffres ne change'}</div>
      {essais.length > 1 ? (
        essais.map((x) => (
          <div key={x.nom} className="tt-effet-choix">
            <span className={x.ton ? `ton-${x.ton}` : ''}>{x.nom}</span>
            <ListeEcarts liste={x.liste.filter((e) => e.principale)} max={5} />
          </div>
        ))
      ) : !rien && <ListeEcarts liste={essais[0].liste} />}
    </div>
  );
}

/**
 * Effet d'une gemme : les dégâts de l'aptitude qu'elle sert, ceux de l'aptitude suivie, et ce qui change sur la page Personnage
 * (bonus d'une aptitude persistante, Esprit réservé).
 * aptitude : celle du build qui reçoit ou contient la gemme (absente : la gemme en ouvrirait une) ; rang : sa place dans
 * l'aptitude si elle y est déjà (0 : l'aptitude entière) ; place : rang du soutien qu'elle remplacerait, si l'aptitude est pleine.
 * Une aptitude enchâssée dans une Gemme Méta dit d'abord ses propres dégâts.
 */
export function EffetGemme({ build, gemme, niveau, aptitude, rang, place }) {
  const calcul = useCalcul();
  const degats = useDegats();
  const comparer = useComparer();
  const { ensemble } = useEnsemble();
  const dedans = rang !== undefined;
  const enchassee = !!aptitude && rang !== 0 && !isSupportGem(gemme);
  const liste = useMemo(() => {
    if (!comparer) return [];
    const neuve = { gemId: gemme.id, level: niveau ?? gemme.maxLevel ?? 1, quality: 0, enabled: true };
    const changer = (gems) => build.skills.map((s) => (s === aptitude ? { ...s, gems } : s));
    let skills;
    if (!dedans) skills = aptitude ? changer(place ? aptitude.gems.map((g, i) => (i === place ? neuve : g)) : [...aptitude.gems, neuve]) : [...build.skills, { id: 'essai', enabled: true, gems: [neuve] }];
    else skills = rang ? changer(aptitude.gems.filter((_, i) => i !== rang)) : build.skills.filter((s) => s !== aptitude);
    const autre = { ...build, skills };
    const [avant, apres] = dedans ? [autre, build] : [build, autre];
    const out = comparer(avant, apres, ensemble) || [];
    if (!degats) return out;
    // l'aptitude elle-même (à prendre, ou déjà là) : ses dégâts, pas un écart avec rien
    if (!aptitude || rang === 0 || enchassee) {
      const siennes = enchassee
        ? calcul.aptitudes(apres, degats.options).filter((c) => c.groupe === aptitude.id && c.gemme === gemme.id && !c.impossible)
        : aptitude ? [degats.duGroupe(aptitude.id)].filter(Boolean) : calcul.aptitudes(autre, degats.options).filter((c) => c.groupe === 'essai' && !c.impossible);
      const mesures = new Map(siennes.map((c) => [c.cle, degats.de(apres, c.cle)]));
      const forte = parDefaut(siennes, mesures);
      const sienne = siennes.find((c) => c.cle === forte);
      const v = mesures.get(forte);
      const suite = out.filter((e) => e.id !== 'degats' || sienne?.cle !== degats.cle);
      return v?.valeur ? [{ id: 'valeur', texte: nombre(v.valeur), libelle: `Dégâts ${unite(v)}, valeur théorique${sienne.partie ? ` (${sienne.partie})` : ''}${aptitude ? '' : ', sans soutien'}`, sens: 0 }, ...suite] : suite;
    }
    const servie = degats.duGroupe(aptitude.id);
    const sien = servie && servie !== degats.suivie && degats.ecart(avant, apres, { aptitude: servie });
    return sien ? [sien, ...out] : out;
  }, [calcul, comparer, degats, build, gemme, niveau, aptitude, rang, place, dedans, enchassee, ensemble]);
  useMontrerApercu(`gemme:${aptitude?.id || ''}:${gemme.id}`, dedans ? null : liste);
  if (!liste.length) return null;
  return (
    <div className="tt-effet">
      <div className="tt-effet-titre">{dedans ? (rang && !enchassee ? 'Ce que ce soutien apporte' : 'Ce que cette aptitude apporte') : aptitude && !enchassee ? (place ? 'En remplaçant votre soutien' : 'Avec ce soutien') : 'Avec cette aptitude'}</div>
      <ListeEcarts liste={liste} max={9} />
    </div>
  );
}

/** Ce que les réglages d'un objet ont changé, depuis son état de départ. */
export function EcartsDepuis({ build, slot, depart, children }) {
  const calcul = useCalcul();
  const comparer = useComparer();
  const { ensemble: tenu } = useEnsemble();
  const liste = useMemo(() => {
    const ensemble = ensembleDe(slot, tenu);
    try {
      return (comparer && comparer({ ...build, items: { ...build.items, [slot]: creerObjet(calcul.raw.objets, depart) } }, build, ensemble, ensemble, slot)) || [];
    } catch {
      return [];
    }
  }, [calcul, comparer, build, slot, depart, tenu]);
  const vus = liste.filter((e) => e.principale);
  const montres = vus.length ? vus : liste;
  return (
    <div className="objet-changement">
      <span className="muted">{estSlotJoyau(slot) ? 'Depuis le joyau de départ' : "Depuis l'objet de départ"} :</span>
      {montres.slice(0, 8).map((e) => <span key={e.id}><Ecart e={e} /></span>)}
      {!montres.length && <span className="muted">{(estSlotEcuyer(slot) ? RIEN_ECUYER : RIEN).replace(/^N/, 'n')}</span>}
      {children}
    </div>
  );
}

/**
 * Effet d'un objet sur le personnage. item : objet prêt ; spec : description pour creerObjet ; sans l'un ni l'autre,
 * ce qu'apporte l'objet déjà équipé dans cet emplacement.
 */
export function EffetObjet({ build, slot, item, spec, note }) {
  const calcul = useCalcul();
  const comparer = useComparer();
  const { ensemble: tenu } = useEnsemble();
  const cleSpec = spec && JSON.stringify(spec);
  const essai = !!(item || spec);
  const effet = useMemo(() => {
    if (!calcul) return null;
    const ensemble = ensembleDe(slot, tenu);
    const avec = (objet) => ({ ...build, items: { ...build.items, [slot]: objet } });
    let autre = null;
    if (essai) {
      try {
        autre = item || creerObjet(calcul.raw.objets, JSON.parse(cleSpec));
      } catch {
        return null;
      }
    }
    const liste = essai ? comparer(build, avec(autre), ensemble, ensemble, slot) : comparer(avec(autre), build, ensemble, ensemble, slot);
    return liste && { ensemble, liste };
  }, [calcul, comparer, build, slot, item, cleSpec, essai, tenu]);
  useMontrerApercu(`objet:${slot}:${cleSpec || item?.name || ''}`, essai && effet?.ensemble === tenu ? pourLeBandeau(slot, effet.liste) : null);
  if (!effet) return null;
  const lui = estSlotEcuyer(slot);
  const actuel = build.items[slot];
  const joyau = estSlotJoyau(slot);
  const titre = !essai ? `Ce que ${joyau ? 'ce joyau' : 'cet objet'} apporte${lui ? ' à votre Écuyer' : ''}` : actuel ? `À la place de ${actuel.name || "l'objet équipé"}` : joyau ? "En l'enchâssant" : lui ? 'En le donnant à votre Écuyer' : "En l'équipant";
  const passager = /^(Flask|Charm)/.test(slot);
  return (
    <div className="tt-effet">
      <div className="tt-effet-titre">{titre}{effet.ensemble !== tenu && `, ${weaponSetLabel(effet.ensemble)} équipé`}</div>
      {effet.liste.length ? (
        <ListeEcarts liste={effet.liste} max={9} />
      ) : (
        <p className="muted">{passager ? 'Les Flacons et les Charmes ne sont pas encore comptés.' : lui ? RIEN_ECUYER : RIEN}</p>
      )}
      {note && <p className="muted">{note}</p>}
    </div>
  );
}
