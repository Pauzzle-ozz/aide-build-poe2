// « Ce que vos objets apportent à vos dégâts » : l'aptitude suivie, et ce qu'on perdrait en retirant chaque objet porté.
import { useMemo } from 'react';
import { useCalcul } from '../../calcul.js';
import { useDegats, useParTranches } from '../../degats.js';
import { nomObjet, useLang } from '../../lang.jsx';
import { ensembleDuSlot } from '@core/build-model.mjs';
import { nombre, signe } from '@core/calc/fiche.mjs';
import { gain, texteGain, unite } from '@core/calc/fiche-degats.mjs';
import { estSlotEcuyer, GEMME_ECUYER } from '@core/ecuyer.mjs';
import { nomCase } from './commun.js';

const TON = { UNIQUE: 'unique', RARE: 'rare', MAGIC: 'magic', NORMAL: 'normal' };

/** @param lui on regarde l'équipement de l'Écuyer : ce sont ses aptitudes à lui qui comptent */
export default function ApportDegats({ data, build, slot, choisir, aller, lui }) {
  const calcul = useCalcul();
  const d = useDegats();
  const { lang } = useLang();
  const { options } = d || {};
  const suivie = lui ? d?.deLEcuyer() : d?.suivie;
  const deLui = suivie?.par === GEMME_ECUYER;
  const total = calcul && suivie ? d.de(build, suivie.cle, suivie.ensemble) : null;
  // les armes des autres ensembles ne servent pas à cette aptitude, ni ce que porte l'Écuyer si ce n'est pas la sienne
  const portes = useMemo(() => Object.entries(build.items).filter(([s, item]) => item && (deLui || !estSlotEcuyer(s)) && [0, suivie?.ensemble].includes(ensembleDuSlot(s) || 0)), [build.items, suivie?.ensemble, deLui]);
  const taches = useMemo(() => (total?.valeur ? portes.map(([s]) => ({
    cle: s,
    faire: () => {
      const { [s]: _, ...items } = build.items;
      const sans = d.de({ ...build, items }, suivie.cle, suivie.ensemble);
      // retiré, l'aptitude ne marche plus (une arme) ou part avec lui (celle qu'il donne)
      if (!sans?.valeur || sans.impossible || sans.ensemble !== suivie.ensemble) return { indispensable: true, delta: total.valeur };
      return sans.parSeconde === total.parSeconde ? { delta: total.valeur - sans.valeur, g: gain(sans.valeur, total.valeur) } : null;
    },
  })) : null), [calcul, build, portes, suivie?.cle, options]);
  const { mesures } = useParTranches(taches, `${build.id} ${suivie?.cle}`);
  if (!calcul || !d.liste?.length) return null;
  const choix = d.liste.filter((c) => !c.impossible && (!lui || c.par === GEMME_ECUYER));
  if (lui && !choix.length) return null;
  const lignes = portes.filter(([s]) => mesures.get(s)).map(([s, item]) => ({ s, item, ...mesures.get(s) }));
  const utiles = lignes.filter((x) => x.indispensable || Math.abs(x.g ?? 0) >= 0.05).sort((a, b) => (b.indispensable || 0) - (a.indispensable || 0) || b.delta - a.delta);
  const sans = lignes.filter((x) => !utiles.includes(x));
  const max = Math.max(...utiles.map((x) => Math.abs(x.delta)));
  return (
    <section className="apport-degats">
      <h3>{deLui ? 'Ce que les objets apportent à ses dégâts' : 'Ce que vos objets apportent à vos dégâts'}</h3>
      {choix.length > 1 ? (
        <select className="input" aria-label="Aptitude" value={suivie?.cle || ''} onChange={(e) => d.choisir(e.target.value)}>
          {!suivie && <option value="">Choisir une aptitude</option>}
          {choix.map((c) => <option key={c.cle} value={c.cle}>{d.nomDe(c)}</option>)}
        </select>
      ) : suivie && <p>{d.nomDe(suivie)}</p>}
      {total?.valeur > 0 ? (
        <>
          <p className="apport-total"><b>{nombre(total.valeur)}</b> Dégâts {unite(total)}, <em>valeur théorique</em></p>
          {!mesures.size ? (
            <p className="muted" role="status">{portes.length ? 'Calcul de ce que chaque objet apporte…' : "Aucun objet équipé pour l'instant."}</p>
          ) : (
            <>
              {utiles.length > 0 && <p className="muted">Ce que vous perdriez en retirant chacun d'eux.</p>}
              <ol>
                {utiles.map((x) => (
                  <li key={x.s}>
                    <button className={x.s === slot ? 'on' : ''} aria-pressed={x.s === slot} onClick={() => choisir(x.s)}>
                      <span className="apport-nom"><span className={`rarete-${TON[x.item.rarity]}`}>{nomObjet(x.item, lang)}</span> <span className="muted">{nomCase(data, build, x.s)}</span></span>
                      {x.indispensable ? <b>indispensable</b> : <b className={x.delta > 0 ? 'gain' : 'perte'}>{signe(x.delta, Math.abs(x.delta) < 10 ? 1 : 0)} <span>({texteGain(x.g)})</span></b>}
                      <span className="degats-barre" aria-hidden="true"><i style={{ width: `${(Math.abs(x.delta) / max) * 100}%` }} /></span>
                    </button>
                  </li>
                ))}
              </ol>
              {sans.length > 0 && <p className="muted">Sans effet sur ces dégâts : {sans.map((x) => nomCase(data, build, x.s)).join(', ')}.</p>}
            </>
          )}
          <button className="btn small ghost" onClick={() => { d.choisir(suivie.cle); aller('degats'); }}>Voir tout le calcul</button>
        </>
      ) : (
        <p className="muted">{d.attente || !suivie ? 'Calcul des dégâts…' : "Cette aptitude n'inflige pas de dégâts avec cet équipement."}</p>
      )}
    </section>
  );
}
