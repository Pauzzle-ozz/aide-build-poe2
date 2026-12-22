// Un objet copié dans le jeu (Ctrl+C sur l'objet), ou dans Path of Building : on le lit, on choisit sa case, on l'équipe.
import { useMemo, useState } from 'react';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { EffetObjet } from '../../components/Ecarts.jsx';
import Icone from '../../components/Icone.jsx';
import { isTouchInput } from '../../mobile.js';
import { lireTexteObjet } from '@core/items-copie.mjs';
import { emplacementsBase } from '@core/items-model.mjs';
import { CLASSE_JOYAU, refusJoyau } from '@core/joyaux.mjs';
import { nomCase } from './commun.js';
import { nomObjet, useLang } from '../../lang.jsx';

/** Lit un texte copié : { objet, cases, avertissements }, { erreur }, ou null s'il est vide. */
export function lireColle(o, texte) {
  if (!texte.trim()) return null;
  try {
    const r = lireTexteObjet(o, texte);
    const base = o.bases.get(r.objet.baseId);
    return {
      objet: r.objet,
      joyau: base?.classe === CLASSE_JOYAU,
      cases: base ? emplacementsBase(o, base) : [],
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
  const lu = useMemo(() => lireColle(data.objets, texte), [data, texte]);
  const cases = lu?.joyau ? chasses.filter((c) => c.ouverte && !refusJoyau(data.objets, c, lu.objet)).map((c) => c.slot) : (lu?.cases || []).filter(visible);
  // la case ouverte si l'objet y va, sinon la première libre
  const cible = [voulue, slot].find((s) => cases.includes(s)) || cases.find((s) => !build.items[s]) || cases[0];
  return (
    <div className="choix-objet" data-bord="" data-saisie="">
      {mobile && <button className="btn ghost retour" onClick={annuler}><Icone nom="retour" taille={18} /> Annuler</button>}
      <div className="objet-cote-tete">
        <h2>Coller un objet du jeu</h2>
        {!mobile && <button className="btn small ghost" onClick={annuler}>Annuler</button>}
      </div>
      <p>Dans le jeu, survolez l'objet et faites Ctrl+C, puis collez ici avec Ctrl+V. Avec Ctrl+Alt+C, le jeu donne aussi le Palier de chaque affixe.</p>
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
