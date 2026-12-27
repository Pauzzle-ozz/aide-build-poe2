// Le build ouvert : son nom, ses versions (Principal, puis les annexes i à v, une d'un clic), et un bouton qui fait passer à son labo, et retour.
// Le labo est une copie rangée avec le build, où rien ne compte (l'« essai » de src/core/essai.mjs). Menu de gauche, et feuille du téléphone.
import { ANNEXES_MAX, estAnnexe, nomVersion, numeroLibre, sigleVersion } from '@core/versions.mjs';
import { idEssai, idVrai } from '@core/essai-id.mjs';
import { versionsDe } from '../versions.js';
import { isSandbox } from '../sandbox.js';
import Icone from './Icone.jsx';

const ALLER = 'Aller au labo : une copie de ce build, où vous changez tout sans qu\'il bouge';

/** Passe d'un côté à l'autre. La première fois, le labo est une copie du build. */
function useBascule({ build, builds, actions, switchBuild }) {
  const { lui, essai, aEssai } = versionsDe(build, builds);
  const basculer = () => (essai ? lui && switchBuild(lui.id) : aEssai ? switchBuild(idEssai(lui.id)) : actions.ouvrirEssai());
  const de = lui && estAnnexe(lui) ? `Annexe ${sigleVersion(lui)}` : 'Principal';
  return { essai, de, props: { role: 'switch', 'aria-checked': essai, 'aria-label': 'Labo', title: essai ? (de === 'Principal' ? 'Revenir au build principal' : `Revenir à l'annexe ${sigleVersion(lui)}`) : ALLER, onClick: basculer } };
}

/** Le bouton en entier : les deux côtés sont écrits, celui où l'on est est allumé. Un clic n'importe où passe à l'autre. */
export function BasculeLabo(ctx) {
  const { essai, de, props } = useBascule(ctx);
  return (
    <button className={`bascule-labo ${essai ? 'labo' : ''}`} {...props}>
      <span className={essai ? '' : 'on'}>{de}</span>
      <span className={essai ? 'on' : ''}><Icone nom="fiole" taille={16} /> Labo</span>
    </button>
  );
}

/** Le même, réduit à son icône : menu replié, haut du téléphone. mot : avec le mot « Labo » */
export function IconeLabo({ mot = false, className = '', ...ctx }) {
  const { essai, props } = useBascule(ctx);
  return (
    <button className={`icone-labo ${essai ? 'labo' : ''} ${className}`} {...props}>
      <Icone nom="fiole" taille={20} />{mot && <span>Labo</span>}
    </button>
  );
}

/**
 * Les versions d'un build : Principal, puis ses annexes. Un clic ouvre l'une ou l'autre. Rien tant qu'il n'a pas d'annexe.
 * ouvert : le build ouvert (ou son labo) ; ajouter : ce que fait le bouton « + », s'il faut le montrer.
 */
export function RangeeVersions({ versions, ouvert, ouvrir, ajouter, className = '' }) {
  if (versions.length < 2 && !versions.some(estAnnexe)) return null;
  return (
    <div className={`rangee-versions ${versions.length > 3 ? 'longue' : ''} ${className}`} role="group" aria-label="Versions du build">
      {versions.map((v) => {
        const ici = v.id === idVrai(ouvert);
        const nom = `${nomVersion(v)}${v.pending ? ' (non validé)' : ''}`;
        return (
          <button key={v.id} className={`${ici ? 'on' : ''} ${estAnnexe(v) ? 'annexe' : ''}`} aria-current={ici ? 'true' : undefined} aria-label={nom} title={nom} onClick={() => ouvrir(v.id)}>
            {sigleVersion(v)}{v.pending && <i className="pending-dot" aria-hidden="true" />}
          </button>
        );
      })}
      {ajouter && numeroLibre(versions) && <button className="plus" aria-label="Nouvelle annexe" title={`Nouvelle annexe : une copie de ce qui est ouvert (${ANNEXES_MAX} au plus)`} onClick={ajouter}><Icone nom="plus" taille={16} /></button>}
    </div>
  );
}

/** Celles du build ouvert. Du labo de l'une, on va au labo de l'autre si elle en a un. */
export function VersionsOuvertes({ build, builds, actions, switchBuild, className }) {
  const { versions, lui, essai } = versionsDe(build, builds);
  if (!lui) return null;
  const ouvrir = (id) => switchBuild(essai && id !== lui.id && versions.find((x) => x.id === id).essai ? idEssai(id) : id);
  return <RangeeVersions versions={versions} ouvert={build.id} ouvrir={ouvrir} ajouter={() => actions.nouvelleAnnexe()} className={className} />;
}

/** Dans le menu de gauche, au-dessus des pages du build : lequel est ouvert, et de quel côté on est. */
export default function BuildOuvert({ replie, ...ctx }) {
  const { build, builds } = ctx;
  if (isSandbox(build)) return null;
  const { versions, lui, essai } = versionsDe(build, builds);
  if (replie) return <><VersionsOuvertes {...ctx} className="debout" /><IconeLabo {...ctx} /></>;
  // le principal porte le nom du build ; les annexes y ajoutent le leur, que la rangée dit déjà
  const premiere = versions[0];
  const nom = premiere && !premiere.versionDe ? premiere.name : (lui || build).name;
  return (
    <section className={`build-ouvert ${essai ? 'labo' : ''}`} aria-label="Build ouvert">
      <b title={nom}>{nom}</b>
      <VersionsOuvertes {...ctx} />
      {lui?.versionDe?.nom && <span className="build-ouvert-annexe muted">{lui.versionDe.nom}</span>}
      <BasculeLabo {...ctx} />
    </section>
  );
}
