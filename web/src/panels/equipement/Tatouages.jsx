// Les Runes tatouées sur le corps de l'Artiste martial (« Méridiens runiques ») : cinq Châsses qui ne sont sur aucun objet.
import { useMemo, useState } from 'react';
import { Ecart, useComparer } from '../../components/Ecarts.jsx';
import Icone from '../../components/Icone.jsx';
import { MarqueNonOfficiel } from '../../components/NonOfficiel.jsx';
import { useLang } from '../../lang.jsx';
import { useEnsemble } from '../../ensemble.js';
import { pressable } from '../../a11y.js';
import { img } from '../../api.js';
import { norm } from '@core/text.mjs';
import { CHASSES_CORPS, chasseCorps, effetTatouage, runesTatouables, tatouagesDuBuild } from '@core/tatouages.mjs';
import { dans, useEssais } from './commun.js';

const avec = (build, id, rune) => {
  const { [id]: _, ...autres } = build.tatouages || {};
  return { ...build, tatouages: rune ? { ...autres, [id]: rune } : autres };
};

/** La partie « Runes tatouées » sous le mannequin. @param debloque le personnage a le passif qui les permet */
export default function Tatouages({ data, build, slot, choisir, debloque }) {
  const { lang } = useLang();
  const mises = new Map(tatouagesDuBuild(build, data.objets).map((t) => [t.chasse.id, t]));
  return (
    <section className="joyaux">
      <h3>Runes tatouées <span className="muted">{mises.size} sur {CHASSES_CORPS.length}</span></h3>
      {!debloque && <p className="perte">Elles ne comptent plus : il faut le passif « Méridiens runiques » de l'Artiste martial.</p>}
      <div className="soutiens chasses-joyaux">
        {CHASSES_CORPS.map(({ id, nom }) => {
          const t = mises.get(id);
          return (
            <button key={id} className={`soutien chasse ${t ? '' : 'libre'} ${slot === id ? 'on' : ''}`} aria-pressed={slot === id} onClick={() => choisir(id)}>
              {t ? t.aug.icone && <img src={img(t.aug.icone)} alt="" loading="lazy" /> : <Icone nom="plus" taille={20} />}
              <span className="soutien-texte">
                <span>{t ? dans(t.aug.nom, lang) : 'Châsse vide'}</span>
                <span className="muted">{nom}{t && ` : ${dans(t.effet.texte, lang).join(', ')}`}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Ce qu'on peut tatouer dans une Châsse, avec ce que le personnage y gagnerait. */
export function ChoixTatouage({ data, build, slot, doOps, mobile, retour, verrouille }) {
  const o = data.objets;
  const { lang } = useLang();
  const comparer = useComparer();
  const { ensemble } = useEnsemble();
  const [q, setQ] = useState('');
  const [toutes, setToutes] = useState(false);
  const n = norm(q);
  const actuelle = o.augmentations.get(build.tatouages?.[slot]);
  const possibles = useMemo(() => runesTatouables(o, build, slot), [o, build, slot]);
  const liste = useMemo(() => {
    const ids = new Map(possibles.map(({ aug }) => [aug.id, aug]));
    return possibles.filter(({ aug }) => toutes || !!n || aug === actuelle || (aug.niveau <= build.level && !(ids.get(aug.superieure)?.niveau <= build.level)));
  }, [possibles, toutes, !!n, build.level, actuelle]);
  const essais = useMemo(() => liste.map(({ aug }) => ({ cle: aug.id, build: avec(build, slot, aug.id) })), [liste, build, slot]);
  const gains = useEssais(build, slot, essais);
  const apport = useMemo(() => (comparer && actuelle ? comparer(avec(build, slot, null), build, ensemble) || [] : []), [comparer, actuelle, build, slot, ensemble]);
  const vues = liste.filter(({ aug, effet }) => !n || norm([aug.nom.fr, aug.nom.en, ...(dans(effet.texte, lang) || [])].join(' ')).includes(n));
  return (
    <div className="objet" data-bord="">
      {mobile && <button className="btn ghost retour" onClick={retour}><Icone nom="retour" taille={18} /> Tout l'équipement</button>}
      <header className="objet-tete">
        {actuelle?.icone && <img src={img(actuelle.icone)} alt="" />}
        <div>
          <h2>{actuelle ? dans(actuelle.nom, lang) : 'Choisir une Rune à tatouer'}</h2>
          <div className="muted">{chasseCorps(slot).nom}</div>
        </div>
      </header>
      {actuelle && dans(effetTatouage(o, actuelle, slot)?.texte, lang)?.map((x) => <p key={x}>{x}</p>)}
      {apport.length > 0 && (
        <div className="objet-changement">
          <span className="muted">Ce qu'elle vous apporte :</span>
          {apport.slice(0, 6).map((e) => <span key={e.id}><Ecart e={e} /></span>)}
        </div>
      )}
      {!verrouille && (
        <>
          {actuelle && <div className="objet-actions"><button className="btn ghost" onClick={() => doOps({ op: 'tattooRune', socket: slot })}>Retirer cette Rune</button></div>}
          <input className="input affixe-recherche" type="search" aria-label="Rechercher une Rune ou un effet" placeholder="Rechercher : feu, vie, Mana…" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="runes-toutes"><input type="checkbox" checked={toutes} onChange={(e) => setToutes(e.target.checked)} /> Voir aussi les versions plus faibles et celles d'un niveau plus haut</label>
          <div className="affixes-possibles">
            {vues.map(({ aug, effet }) => {
              const gain = gains.get(aug.id)?.filter((e) => e.principale || e.note) || [];
              return (
                <div key={aug.id} className={`result affixe-possible ${aug === actuelle ? 'on' : ''}`} {...pressable(() => doOps({ op: 'tattooRune', socket: slot, rune: aug.id }), { 'aria-pressed': aug === actuelle })}>
                  {aug.icone && <img className="thumb" src={img(aug.icone)} alt="" loading="lazy" />}
                  <div className="grow">
                    <div className="title">{dans(aug.nom, lang)}</div>
                    <div className="affixe-texte">{dans(effet.texte, lang).map((x, i) => <div key={i}>{x}</div>)}</div>
                    <div className={`sub ${aug.niveau > build.level ? 'trop-haut' : ''}`}>
                      {[aug.niveau > 1 && `Niveau ${aug.niveau}`, aug.limite && 'une seule'].filter(Boolean).join(', ')} <MarqueNonOfficiel si={effet.maison?.includes('effets')} />
                    </div>
                  </div>
                  {gain.length > 0 && <div className="affixe-gain">{gain.slice(0, 2).map((e) => <div key={e.id}><Ecart e={e} /></div>)}</div>}
                </div>
              );
            })}
            {!vues.length && <p className="empty">Rien ne correspond. Essayez un autre mot.</p>}
          </div>
        </>
      )}
      {verrouille && <p className="muted">Cette Châsse vient de votre personnage du jeu. Pour essayer d'autres Runes, copiez ce build dans le bac à sable.</p>}
    </div>
  );
}
