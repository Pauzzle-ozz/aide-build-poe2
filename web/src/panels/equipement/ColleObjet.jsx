// Un objet copié dans le jeu (Ctrl+C sur l'objet), ou dans Path of Building : on le lit, on choisit sa case, on l'équipe.
import { useMemo, useState } from 'react';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { EffetObjet } from '../../components/Ecarts.jsx';
import { TeteSous } from '../../tel/retour.jsx';
import { isTouchInput } from '../../mobile.js';
import { lireTexteObjet } from '@core/items-copie.mjs';
import { casesDeBase } from '@core/items-editeur.mjs';
import { CLASSE_JOYAU, refusJoyau } from '@core/joyaux.mjs';
import { slotVerrouille } from '@core/equipement.mjs';
import { estSlotEcuyer } from '@core/ecuyer.mjs';
import { nomCase, permisDe } from './commun.js';
import { nomObjet, useLang } from '../../lang.jsx';

/** Lit un texte copié : { objet, cases, avertissements }, { erreur }, ou null s'il est vide. */
export function lireColle(o, texte, permis) {
  if (!texte.trim()) return null;
  try {
    const r = lireTexteObjet(o, texte);
    const base = o.bases.get(r.objet.baseId);
    return {
      objet: r.objet,
      joyau: base?.classe === CLASSE_JOYAU,
      cases: base ? casesDeBase(o, base, permis) : [],
      avertissements: [...r.avertissements, ...(r.inconnues.length ? [`Lignes non reconnues, gardées telles quelles et sans effet dans les calculs : ${r.inconnues.join(' | ')}`] : [])],
    };
  } catch (e) {
    return { erreur: e.message };
  }
}

/** @param visible (id) => la case existe pour ce personnage ; chasses : ses Châsses de Joyau */
export default function ColleObjet({ data, build, slot, texte: texte0 = '', visible, chasses, equiper, annuler, mobile }) {
  const { lang } = useLang();
  const [texte, setTexte] = useState(texte0);
  const [voulue, setVoulue] = useState(null);
  const lu = useMemo(() => lireColle(data.objets, texte, permisDe(data, build)), [data, texte, build]);
  const cases = lu?.joyau ? chasses.filter((c) => c.ouverte && !refusJoyau(data.objets, c, lu.objet)).map((c) => c.slot) : (lu?.cases || []).filter((s) => visible(s) && !slotVerrouille(build, s));
  // la case ouverte si l'objet y va, sinon la première libre de celui qu'on équipe (le personnage, ou son Écuyer)
  const memePorteur = cases.filter((s) => estSlotEcuyer(s) === estSlotEcuyer(slot));
  const cible = [voulue, slot].find((s) => cases.includes(s)) || memePorteur.find((s) => !build.items[s]) || memePorteur[0] || cases[0];
  return (
    <div className="choix-objet" data-bord="" data-saisie="">
      {mobile && <TeteSous mot="Équipement" revenir={annuler} />}
      <div className="objet-cote-tete">
        <h2>Coller un objet du jeu</h2>
        {!mobile && <button className="btn small ghost" onClick={annuler}>Annuler</button>}
      </div>
      {mobile ? <p>Collez ici le texte d'un objet copié dans le jeu, par exemple reçu d'un ami.</p> : <p>Dans le jeu, survolez l'objet et faites Ctrl+C, puis collez ici avec Ctrl+V. Avec Ctrl+Alt+C, le jeu donne aussi le Palier de chaque affixe.</p>}
      <textarea className="input code-box" aria-label="Texte de l'objet" value={texte} autoFocus={!isTouchInput()} onChange={(e) => setTexte(e.target.value)} />
      {lu?.erreur && <p className="colle-erreur" role="alert">{lu.erreur}</p>}
      {lu?.objet && (
        <>
          {cases.length > 1 && (
            <label className="colle-case">
              Où le mettre{' '}
              <select className="input" value={cible} onChange={(e) => setVoulue(e.target.value)}>
                {cases.map((s) => <option key={s} value={s}>{nomCase(data, build, s)}{build.items[s] ? ` (remplace ${nomObjet(build.items[s], lang)})` : ''}</option>)}
              </select>
            </label>
          )}
          {cible ? (
            <button className="btn principal" onClick={() => equiper({ text: texte }, { case: cible })}>{lu.joyau ? 'Enchâsser' : 'Équiper'} dans {nomCase(data, build, cible)}</button>
          ) : (
            <p className="colle-erreur" role="alert">{lu.joyau ? "Aucune Châsse de Joyau de ce personnage n'accepte ce joyau. Attribuez-en une dans l'arbre, puis collez-le de nouveau." : 'Aucune case de ce personnage ne peut recevoir cet objet.'}</p>
          )}
          {lu.avertissements.map((w, i) => <p key={i} className="muted">{w}</p>)}
          <ItemTooltip item={lu.objet} floating={false} details effet={cible && <EffetObjet build={build} slot={cible} item={lu.objet} />} />
        </>
      )}
    </div>
  );
}
