// Ce qu'un passif ou un objet change : « +12 Vie, −3 % Résistance au feu ». Le signe et le mot disent tout, la couleur
// ne fait que le rappeler (vert : mieux, rouge : moins bien).
import { useMemo } from 'react';
import { ecarts, ensembleDe, essaisPassif } from '@core/calc/fiche.mjs';
import { creerObjet } from '@core/items-model.mjs';
import { estSlotJoyau } from '@core/joyaux.mjs';
import { useCalcul, useMontrerApercu } from '../calcul.js';
import { useEnsemble } from '../ensemble.js';
import { weaponSetLabel } from '../tree-style.js';

const TON = { 1: 'gain', 0: '', '-1': 'perte' };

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
  const calcul = useCalcul();
  const { ensemble: tenu } = useEnsemble();
  const effet = useMemo(() => {
    const r = calcul && essaisPassif(graph, build, node.id, { mode });
    if (!r) return null;
    const ensemble = r.ensemble || tenu;
    const avant = calcul.stats(build, ensemble);
    if (!avant) return null;
    const essais = r.essais.map(({ nom, ton, build: b }) => {
      const apres = calcul.stats(b, ensemble);
      return { nom, ton, liste: apres ? ecarts(avant, apres) : [] };
    });
    return { ...r, ensemble, essais };
  }, [calcul, build, graph, node, mode, tenu]);
  // le bandeau montre l'Ensemble d'armes tenu : on n'y annonce pas l'effet d'un autre ensemble, ni un choix pas encore fait
  useMontrerApercu(`passif:${node.id}`, effet?.essais.length === 1 && effet.ensemble === tenu ? effet.essais[0].liste : null);
  if (!effet) return null;
  const { retirer, nb, essais } = effet;
  const titre = retirer ? (nb > 1 ? `En retirant ces ${nb} passifs` : 'En le retirant') : nb > 1 ? `Avec les ${nb} passifs du chemin` : 'Avec ce passif';
  return (
    <div className="tt-effet">
      <div className="tt-effet-titre">{titre}{effet.ensemble !== tenu && `, ${weaponSetLabel(effet.ensemble)} équipé`}</div>
      {essais.length > 1 ? (
        essais.map((x) => (
          <div key={x.nom} className="tt-effet-choix">
            <span className={x.ton ? `ton-${x.ton}` : ''}>{x.nom}</span>
            <ListeEcarts liste={x.liste.filter((e) => e.principale)} max={5} />
          </div>
        ))
      ) : essais[0].liste.length ? (
        <ListeEcarts liste={essais[0].liste} />
      ) : (
        <p className="muted">Aucune valeur de la page Personnage ne change. Les dégâts ne sont pas encore calculés.</p>
      )}
    </div>
  );
}

/**
 * Effet permanent d'une gemme sur la page Personnage : bonus d'une aptitude persistante, Esprit réservé. Rien à montrer pour
 * les autres : leurs effets temporaires et leurs dégâts ne se voient pas sur cette page.
 * aptitude : celle du build qui reçoit ou contient la gemme (absente : la gemme en ouvrirait une) ; rang : sa place dans
 * l'aptitude si elle y est déjà (0 : l'aptitude entière).
 */
export function EffetGemme({ build, gemme, niveau, aptitude, rang }) {
  const calcul = useCalcul();
  const { ensemble } = useEnsemble();
  const dedans = rang !== undefined;
  const liste = useMemo(() => {
    const ici = calcul?.stats(build, ensemble);
    if (!ici) return [];
    const neuve = { gemId: gemme.id, level: niveau ?? gemme.maxLevel ?? 1, quality: 0, enabled: true };
    const changer = (gems) => build.skills.map((s) => (s === aptitude ? { ...s, gems } : s));
    let skills;
    if (!dedans) skills = aptitude ? changer([...aptitude.gems, neuve]) : [...build.skills, { enabled: true, gems: [neuve] }];
    else skills = rang ? changer(aptitude.gems.filter((_, i) => i !== rang)) : build.skills.filter((s) => s !== aptitude);
    const la = calcul.stats({ ...build, skills }, ensemble);
    return la ? (dedans ? ecarts(la, ici) : ecarts(ici, la)) : [];
  }, [calcul, build, gemme, niveau, aptitude, rang, dedans, ensemble]);
  useMontrerApercu(`gemme:${aptitude?.id || ''}:${gemme.id}`, dedans ? null : liste);
  if (!liste.length) return null;
  return (
    <div className="tt-effet">
      <div className="tt-effet-titre">{dedans ? (rang ? 'Ce que ce soutien apporte' : 'Ce que cette aptitude apporte') : aptitude ? 'Avec ce soutien' : 'Avec cette aptitude'}</div>
      <ListeEcarts liste={liste} max={9} />
    </div>
  );
}

/** Ce que les réglages d'un objet ont changé, depuis son état de départ. */
export function EcartsDepuis({ build, slot, depart, children }) {
  const calcul = useCalcul();
  const { ensemble: tenu } = useEnsemble();
  const liste = useMemo(() => {
    const ensemble = ensembleDe(slot, tenu);
    try {
      const avant = calcul?.stats({ ...build, items: { ...build.items, [slot]: creerObjet(calcul.raw.objets, depart) } }, ensemble);
      const apres = avant && calcul.stats(build, ensemble);
      return apres ? ecarts(avant, apres) : [];
    } catch {
      return [];
    }
  }, [calcul, build, slot, depart, tenu]);
  const vus = liste.filter((e) => e.principale);
  const montres = vus.length ? vus : liste;
  return (
    <div className="objet-changement">
      <span className="muted">{estSlotJoyau(slot) ? 'Depuis le joyau de départ' : "Depuis l'objet de départ"} :</span>
      {montres.slice(0, 8).map((e) => <span key={e.id}><Ecart e={e} /></span>)}
      {!montres.length && <span className="muted">aucune valeur de la page Personnage ne change.</span>}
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
    const ici = calcul.stats(build, ensemble);
    const la = calcul.stats(avec(autre), ensemble);
    if (!ici || !la) return null;
    return { ensemble, liste: essai ? ecarts(ici, la) : ecarts(la, ici) };
  }, [calcul, build, slot, item, cleSpec, essai, tenu]);
  useMontrerApercu(`objet:${slot}:${cleSpec || item?.name || ''}`, essai && effet?.ensemble === tenu ? effet.liste : null);
  if (!effet) return null;
  const actuel = build.items[slot];
  const joyau = estSlotJoyau(slot);
  const titre = !essai ? `Ce que ${joyau ? 'ce joyau' : 'cet objet'} apporte` : actuel ? `À la place de ${actuel.name || "l'objet équipé"}` : joyau ? "En l'enchâssant" : "En l'équipant";
  const passager = /^(Flask|Charm)/.test(slot);
  return (
    <div className="tt-effet">
      <div className="tt-effet-titre">{titre}{effet.ensemble !== tenu && `, ${weaponSetLabel(effet.ensemble)} équipé`}</div>
      {effet.liste.length ? (
        <ListeEcarts liste={effet.liste} max={9} />
      ) : (
        <p className="muted">{passager ? 'Les Flacons et les Charmes ne sont pas encore comptés.' : 'Aucune valeur de la page Personnage ne change. Les dégâts ne sont pas encore calculés.'}</p>
      )}
      {note && <p className="muted">{note}</p>}
    </div>
  );
}
