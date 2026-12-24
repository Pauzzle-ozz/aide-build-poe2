// Ce qu'on peut mettre dans une Châsse de l'objet : runes, Noyaux d'âme, Idoles… avec leur effet sur cet objet et ce
// que le personnage y gagnerait.
import { useContext, useEffect, useMemo, useState } from 'react';
import { Ecart } from '../../components/Ecarts.jsx';
import { MarqueNonOfficiel } from '../../components/NonOfficiel.jsx';
import { useLang } from '../../lang.jsx';
import { LiesCtx, useCalcul, useMontrerApercu } from '../../calcul.js';
import { useEnsemble } from '../../ensemble.js';
import { pressable } from '../../a11y.js';
import { img } from '../../api.js';
import { norm } from '@core/text.mjs';
import { ensembleDe } from '@core/calc/fiche.mjs';
import { choixAugmentations, poserRune } from '@core/items-editeur.mjs';
import { reglesChasses } from '@core/items-model.mjs';
import { dans, lignesLiees, useEssais } from './commun.js';

const TITRES = { Rune: 'Runes', SoulCore: "Noyaux d'âme", Idol: 'Idoles', AbyssalEye: 'Yeux abyssaux', CongealedMist: 'Brume figée' };

function Apercu({ cle, ecarts }) {
  useMontrerApercu(cle, ecarts);
  return null;
}

/** @param place Châsse à remplir (0 : la première) */
export default function ChoixRune({ data, build, slot, d, place, choisir }) {
  const o = data.objets;
  const { lang, L } = useLang();
  const calcul = useCalcul();
  const { ensemble: tenu } = useEnsemble();
  const ensemble = ensembleDe(slot, tenu);
  const niveau = build.level;
  const [q, setQ] = useState('');
  const [toutes, setToutes] = useState(false);
  const [pointe, setPointe] = useState(null);
  useEffect(() => setPointe(null), [place, d]);
  const n = norm(q);
  const actuelle = d.runes?.[place];
  const lies = useContext(LiesCtx);
  const regles = useMemo(() => reglesChasses(o, d), [o, d]);

  const groupes = useMemo(() => choixAugmentations(o, d, { niveau, place, stats: calcul?.stats(build, ensemble), toutes: toutes || !!n }), [o, d, niveau, place, calcul, build, ensemble, toutes, !!n]);
  const essais = useMemo(() => groupes.flatMap((g) => g.liste.map(({ aug }) => ({ cle: aug.id, spec: poserRune(d, place, aug.id) }))), [groupes, d, place]);
  const effets = useEssais(build, slot, essais);
  const vus = groupes
    .map((g) => ({ ...g, liste: g.liste.filter(({ aug, effet }) => !n || norm([aug.nom.fr, aug.nom.en, ...(dans(effet.texte, lang) || [])].join(' ')).includes(n)) }))
    .filter((g) => g.liste.length);

  return (
    <>
      <input className="input affixe-recherche" type="search" aria-label="Rechercher une rune ou un effet" placeholder="Rechercher : feu, vie, Noyau…" value={q} onChange={(e) => setQ(e.target.value)} />
      <label className="runes-toutes"><input type="checkbox" checked={toutes} onChange={(e) => setToutes(e.target.checked)} /> Voir aussi les versions plus faibles et celles d'un niveau plus haut</label>
      <div className="affixes-possibles" onMouseLeave={() => setPointe(null)}>
        {vus.map((g) => (
          <section key={g.type || 'utiles'}>
            <h3>{g.type ? TITRES[g.type] || g.type : 'Utile à votre personnage'}</h3>
            {g.liste.map(({ aug, effet, tropHaut }) => {
              const gain = effets.get(aug.id)?.filter((e) => e.principale || e.note) || [];
              return (
                <div key={aug.id} className={`result affixe-possible ${aug.id === actuelle ? 'on' : ''}`} {...pressable(() => choisir(aug.id), { 'aria-pressed': aug.id === actuelle })} onMouseEnter={() => setPointe(aug.id)} onFocus={() => setPointe(aug.id)}>
                  {aug.icone && <img className="thumb" src={img(aug.icone)} alt="" loading="lazy" />}
                  <div className="grow">
                    <div className="title">{dans(aug.nom, lang)}</div>
                    <div className="affixe-texte">{[...dans(effet.texte, lang), ...lignesLiees(o, poserRune(d, place, aug.id), aug, regles, lies, L, lang)].map((x, i) => <div key={i}>{x}</div>)}</div>
                    <div className={`sub ${tropHaut ? 'trop-haut' : ''}`}>
                      {[aug.niveau > 1 && `Niveau ${aug.niveau}`, aug.limite && 'une seule', aug.liee && 'ne se retire plus'].filter(Boolean).join(', ')} <MarqueNonOfficiel si={effet.maison?.includes('effets')} />
                    </div>
                  </div>
                  {gain.length > 0 && <div className="affixe-gain">{gain.slice(0, 2).map((e) => <div key={e.id}><Ecart e={e} /></div>)}</div>}
                </div>
              );
            })}
          </section>
        ))}
        {!vus.length && <p className="empty">Rien ne correspond. Essayez un autre mot.</p>}
      </div>
      {pointe && ensemble === tenu && <Apercu cle={`rune:${pointe}`} ecarts={effets.get(pointe)} />}
    </>
  );
}
