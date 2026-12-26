// Le build ouvert : son nom, celle de ses versions qu'on regarde, et un bouton qui fait passer du build principal à son labo, et retour.
// Le labo est une copie rangée avec le build, où rien ne compte (l'« essai » de src/core/essai.mjs). Menu de gauche, et feuille du téléphone.
import { idEssai } from '@core/essai-id.mjs';
import { nomVersion } from '@core/versions.mjs';
import { versionsDe } from '../versions.js';
import { isSandbox } from '../sandbox.js';
import Icone from './Icone.jsx';

const ALLER = 'Aller au labo : une copie de ce build, où vous changez tout sans qu\'il bouge';
const REVENIR = 'Revenir au build principal';

/** Passe d'un côté à l'autre. La première fois, le labo est une copie du build. */
function useBascule({ build, builds, actions, switchBuild }) {
  const { lui, essai, aEssai } = versionsDe(build, builds);
  const basculer = () => (essai ? lui && switchBuild(lui.id) : aEssai ? switchBuild(idEssai(lui.id)) : actions.ouvrirEssai());
  return { essai, props: { role: 'switch', 'aria-checked': essai, 'aria-label': 'Labo', title: essai ? REVENIR : ALLER, onClick: basculer } };
}

/** Le bouton en entier : les deux côtés sont écrits, celui où l'on est est allumé. Un clic n'importe où passe à l'autre. */
export function BasculeLabo(ctx) {
  const { essai, props } = useBascule(ctx);
  return (
    <button className={`bascule-labo ${essai ? 'labo' : ''}`} {...props}>
      <span className={essai ? '' : 'on'}>Principal</span>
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

/** Laquelle de ses versions ; rien s'il n'en a qu'une. Du labo de l'une, on va au labo de l'autre si elle en a un. */
export function ChoixVersion({ build, builds, switchBuild }) {
  const { versions, lui, essai } = versionsDe(build, builds);
  if (versions.length < 2) return null;
  const ouvrir = (id) => {
    const v = versions.find((x) => x.id === id);
    switchBuild(essai && v.essai ? idEssai(id) : id);
  };
  return (
    <select className="input choix-de-version" aria-label="Version du build" value={lui.id} onChange={(e) => ouvrir(e.target.value)}>
      {versions.map((v) => <option key={v.id} value={v.id}>{nomVersion(v)}{v.pending ? ' (non validé)' : ''}</option>)}
    </select>
  );
}

/** Dans le menu de gauche, au-dessus des pages du build : lequel est ouvert, et de quel côté on est. */
export default function BuildOuvert({ replie, ...ctx }) {
  const { build, builds } = ctx;
  if (isSandbox(build)) return null;
  const { versions, lui, essai } = versionsDe(build, builds);
  if (replie) return <IconeLabo {...ctx} />;
  // la première version porte le nom du build ; les autres y ajoutent le leur, que la liste dit déjà
  const premiere = versions[0];
  const nom = premiere && !premiere.versionDe ? premiere.name : (lui || build).name;
  return (
    <section className={`build-ouvert ${essai ? 'labo' : ''}`} aria-label="Build ouvert">
      <b title={nom}>{nom}</b>
      <ChoixVersion {...ctx} />
      <BasculeLabo {...ctx} />
    </section>
  );
}
