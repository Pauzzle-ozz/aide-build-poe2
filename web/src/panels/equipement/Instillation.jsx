// Instiller une amulette : trois Émotions liquides lui font attribuer un Talent éminent de l'arbre, sans dépenser de point.
import { useMemo, useState } from 'react';
import { Ecart } from '../../components/Ecarts.jsx';
import Icone from '../../components/Icone.jsx';
import { useCalcul } from '../../calcul.js';
import { useDegats, useParTranches } from '../../degats.js';
import { useLang } from '../../lang.jsx';
import { pressable } from '../../a11y.js';
import { img } from '../../api.js';
import { norm } from '@core/text.mjs';
import { creerObjet } from '@core/items-model.mjs';
import { cleBuild } from '@core/etapes.mjs';
import { dans, useEssais } from './commun.js';

const VUS = 40;

/** Les trois Émotions liquides d'une recette, dans l'ordre. @param voir (id) => ouvrir la fiche d'une émotion (facultatif) */
export function RecetteInstillation({ talent, voir }) {
  const { lang } = useLang();
  return (
    <ol className="instillation-recette">
      {talent.emotions.map((e, i) => {
        const contenu = <>{e.icone && <img src={img(e.icone)} alt="" loading="lazy" />}<span>{dans(e.nom, lang)}</span></>;
        return <li key={i}>{voir ? <button className="lien" onClick={() => voir(e.id)}>{contenu}</button> : contenu}</li>;
      })}
    </ol>
  );
}

/** Les Talents éminents instillés sur cet objet. @param max nombre permis ; pris (id) => déjà attribué dans l'arbre */
export function Instilles({ o, d, max, cote, setCote, changer, voirFiche, pris }) {
  const { lang } = useLang();
  const mis = (d.instilles || []).map((id) => o.instillables.get(id)).filter(Boolean);
  return (
    <section>
      <h3>{max > 1 ? 'Talents éminents instillés' : 'Talent éminent instillé'} <span className="muted">{mis.length} sur {max}</span></h3>
      <div className="affixes">
        {mis.map((t) => (
          <div key={t.id} className="affixe">
            <div className="affixe-haut">
              <div className="affixe-texte">
                <b>{dans(t.nom, lang)}</b>
                {t.stats[lang === 'en' ? 'en' : 'fr'].map((x, i) => <div key={i}>{x}</div>)}
              </div>
              <button className="btn ghost carre" aria-label={`Retirer ${dans(t.nom, lang)}`} title="Retirer" onClick={() => changer((s) => ({ ...s, instilles: s.instilles.filter((id) => id !== t.id) }))}><Icone nom="croix" taille={16} /></button>
            </div>
            {pris(t.id) && <p className="perte">Votre arbre l'attribue déjà : il ne compte pas une deuxième fois.</p>}
            <RecetteInstillation talent={t} voir={voirFiche && ((id) => voirFiche('artisanat', id))} />
          </div>
        ))}
        {mis.length < max && (
          <button className={`soutien libre ${cote === 'instiller' ? 'on' : ''}`} aria-expanded={cote === 'instiller'} onClick={() => setCote(cote === 'instiller' ? null : 'instiller')}>
            <Icone nom="plus" taille={20} />
            <span>Instiller un Talent éminent</span>
          </button>
        )}
      </div>
    </section>
  );
}

/** Le choix du Talent éminent, avec ce que le personnage y gagnerait. */
export function ChoixInstille({ data, build, slot, d, pris, choisir }) {
  const o = data.objets;
  const { lang } = useLang();
  const calcul = useCalcul();
  const degats = useDegats();
  const [q, setQ] = useState('');
  const [tri, setTri] = useState('nom');
  const [nb, setNb] = useState(VUS);
  const langue = lang === 'en' ? 'en' : 'fr';
  const tous = useMemo(() => [...o.instillables.values()].filter((t) => !pris(t.id) && !d.instilles?.includes(t.id)).sort((a, b) => dans(a.nom, lang).localeCompare(dans(b.nom, lang), lang)), [o, build.tree, d.instilles, lang]);
  const possibles = useMemo(() => {
    const n = norm(q);
    return n ? tous.filter((t) => norm([t.nom.fr, t.nom.en, ...t.stats.fr, ...t.stats.en].join(' ')).includes(n)) : tous;
  }, [tous, q]);
  const spec = (t) => ({ ...d, instilles: [...(d.instilles || []), t.id] });
  const suivie = degats?.suivie;
  const parDegats = tri === 'degats' && suivie;
  // par dégâts, il faut tous les mesurer
  const taches = useMemo(() => {
    const avant = parDegats && degats.de(build)?.valeur;
    return avant ? possibles.map((t) => ({
      cle: t.id,
      faire: () => (degats.de({ ...build, items: { ...build.items, [slot]: creerObjet(o, spec(t)) } })?.valeur || 0) - avant,
    })) : null;
  }, [parDegats, possibles, build, slot, d, calcul, degats?.cle, degats?.options]);
  const { mesures, fini } = useParTranches(taches, `${cleBuild(build)} ${suivie?.cle}`);
  const ranges = parDegats && mesures.size ? [...possibles].sort((a, b) => (mesures.get(b.id) || 0) - (mesures.get(a.id) || 0)) : possibles;
  const vus = ranges.slice(0, nb);
  const cles = vus.map((t) => t.id).join();
  const essais = useMemo(() => vus.map((t) => ({ cle: t.id, spec: spec(t) })), [cles, d]);
  const gains = useEssais(build, slot, essais);
  const ecartDe = (t) => {
    const e = degats?.ecart?.(build, { ...build, items: { ...build.items, [slot]: creerObjet(o, spec(t)) } }, { ensemble: degats.options.ensemble });
    return e ? [e] : [];
  };
  const desDegats = useParTranches(useMemo(() => (suivie ? vus.map((t) => ({ cle: t.id, faire: () => ecartDe(t) })) : null), [cles, d, build, suivie?.cle, degats?.options]), `${cleBuild(build)} ${suivie?.cle}`).mesures;
  return (
    <>
      <input className="input affixe-recherche" type="search" aria-label="Rechercher un Talent éminent ou un effet" placeholder="Rechercher : un nom, vie, feu, Armure…" value={q} onChange={(e) => { setQ(e.target.value); setNb(VUS); }} />
      {suivie && (
        <div className="gem-picker-tri">
          <span id="tri-instiller">Trier par</span>
          <div className="segments" role="radiogroup" aria-labelledby="tri-instiller">
            {[['nom', 'Nom'], ['degats', 'Dégâts']].map(([t, mot]) => <button key={t} role="radio" aria-checked={tri === t} onClick={() => setTri(t)}>{mot}</button>)}
          </div>
        </div>
      )}
      <p className="muted affixe-note" role="status">
        {parDegats && !fini ? 'Calcul des dégâts avec chaque Talent éminent…' : `${possibles.length} Talent${possibles.length > 1 ? 's' : ''} éminent${possibles.length > 1 ? 's' : ''}. L'amulette l'attribue sans dépenser de point, même loin dans l'arbre. À droite, ce que votre personnage y gagnerait.`}
      </p>
      <div className="affixes-possibles">
        {vus.map((t) => {
          const gain = [...(desDegats.get(t.id) || []), ...(gains.get(t.id)?.filter((e) => e.principale || e.note) || [])];
          return (
            <div key={t.id} className="result affixe-possible" {...pressable(() => choisir(t))}>
              <div className="grow">
                <div className="title">{dans(t.nom, lang)}</div>
                <div className="affixe-texte">{t.stats[langue].map((x, i) => <div key={i}>{x}</div>)}</div>
                <div className="sub">{t.emotions.map((e) => dans(e.nom, lang)).join(' + ')}</div>
              </div>
              {gain.length > 0 && <div className="affixe-gain">{gain.slice(0, 2).map((e) => <div key={e.id}><Ecart e={e} /></div>)}</div>}
            </div>
          );
        })}
        {ranges.length > nb && <button className="btn" onClick={() => setNb(nb + VUS)}>Montrer la suite ({ranges.length - nb})</button>}
        {!vus.length && <p className="empty">Rien ne correspond. Essayez un autre mot.</p>}
      </div>
    </>
  );
}
