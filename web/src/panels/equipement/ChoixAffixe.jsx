// Affixes qu'on peut encore ajouter à l'objet : seulement ceux que le jeu permet sur cette base, à ce niveau d'objet,
// avec ce que chacun apporterait au personnage.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Ecart } from '../../components/Ecarts.jsx';
import { MarqueNonOfficiel } from '../../components/NonOfficiel.jsx';
import { useLang } from '../../lang.jsx';
import { useCalcul, useMontrerApercu } from '../../calcul.js';
import { useEnsemble } from '../../ensemble.js';
import { isTouchInput } from '../../mobile.js';
import { pressable } from '../../a11y.js';
import { norm } from '@core/text.mjs';
import { lignesMod } from '@core/items-model.mjs';
import { CLASSE_JOYAU } from '@core/joyaux.mjs';
import { aChercher, ajouterAffixe, choixAffixes, poserCorruption } from '@core/items-editeur.mjs';
import { estSlotEcuyer } from '@core/ecuyer.mjs';
import { equivalentPoings } from '@core/poings.mjs';
import { dans, enPoings, porteur, useEssais } from './commun.js';

const GENRES = [
  { id: 'prefixe', nom: 'Préfixes', pris: 'prefixes', max: 'maxPrefixes' },
  { id: 'suffixe', nom: 'Suffixes', pris: 'suffixes', max: 'maxSuffixes' },
];

/** Montre dans le bandeau ce que donnerait l'affixe pointé. */
function Apercu({ cle, ecarts }) {
  useMontrerApercu(cle, ecarts);
  return null;
}

export default function ChoixAffixe({ data, build, slot, d, base, genre, setGenre, places, ajouter }) {
  const o = data.objets;
  const { lang } = useLang();
  const calcul = useCalcul();
  const corruption = genre === 'corruption';
  const [q, setQ] = useState('');
  const [pointe, setPointe] = useState(null);
  const champ = useRef(null);
  const { ensemble: tenu } = useEnsemble();
  useEffect(() => {
    if (!isTouchInput()) champ.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => setPointe(null), [genre, d]);

  // Artiste martial : une fois les Gants équipés, chaque affixe devient son équivalent sur les Poings de pierre
  const poings = useMemo(() => enPoings(data, build, slot), [data, build, slot]);
  const themes = useMemo(() => {
    const devient = (id) => { const m = poings && equivalentPoings(o, id); return m ? lignesMod(o, m, null, lang) : null; };
    const utiles = poings ? [] : aChercher(o, base, { niveau: d.niveauObjet, stats: porteur(calcul, build, slot, tenu).stats }).map((x) => x.groupe);
    return choixAffixes(o, d, genre, { utiles }).map((t) => ({ ...t, affixes: t.affixes.map((a) => ({ ...a, texte: lignesMod(o, a.mod, null, lang), devient: devient(a.mod.id) })) }));
  }, [o, d, base, genre, lang, calcul, build, slot, tenu, poings]);
  const essais = useMemo(() => themes.flatMap((t) => t.affixes.map((a) => ({ cle: a.mod.id, spec: corruption ? poserCorruption(o, d, a.mod) : ajouterAffixe(d, a.mod) }))), [themes, o, d, corruption]);
  const effets = useEssais(build, slot, essais);

  const n = norm(q);
  const vus = themes
    .map((t) => ({ ...t, affixes: t.affixes.filter((a) => !n || norm([...a.texte, ...(a.devient || [])].join(' ')).includes(n) || (a.mod.etiquettes || []).some((e) => norm(dans(o.etiquettes[e], lang)).includes(n))) }))
    .filter((t) => t.affixes.length);

  const unSeulPalier = themes.length > 0 && !themes.some((t) => t.affixes.some((a) => a.nombre > 1));
  return (
    <>
      {!corruption && <div className="segments" role="tablist" aria-label="Genre d'affixe">
        {GENRES.map((g) => (
          <button key={g.id} role="tab" aria-selected={genre === g.id} disabled={places[g.pris] >= places[g.max]} onClick={() => setGenre(g.id)}>
            {g.nom} <span className="segments-nb">{places[g.pris]} sur {places[g.max]}</span>
          </button>
        ))}
      </div>}
      <input ref={champ} className="input affixe-recherche" type="search" aria-label="Rechercher un affixe" placeholder="Rechercher : vie, feu, vitesse…" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="muted affixe-note">
        {corruption ? `Ce qu'un Orbe vaal peut ajouter à ${base.classe === CLASSE_JOYAU ? 'ce joyau' : 'cet objet'}, une seule fois.` : unSeulPalier ? 'Chacun de ces affixes n\'a qu\'un Palier.' : `Le meilleur Palier possible ${d.niveauObjet ? `sur un objet de niveau ${d.niveauObjet}` : 'de chaque affixe'}.`}
        {effets.size > 0 && ` À droite, ce que votre ${estSlotEcuyer(slot) ? 'Écuyer' : 'personnage'} y gagnerait au plus.`}
      </p>
      <div className="affixes-possibles" onMouseLeave={() => setPointe(null)}>
        {vus.map((t) => (
          <section key={t.theme}>
            <h3>{t.theme === 'utiles' && estSlotEcuyer(slot) ? 'Utile à votre Écuyer' : t.titre}</h3>
            {t.affixes.map(({ mod, palier, nombre, texte, devient }) => {
              const effet = effets.get(mod.id)?.filter((e) => e.principale || e.note) || [];
              return (
                <div key={mod.id} className="result affixe-possible" {...pressable(() => ajouter(mod))} onMouseEnter={() => setPointe(mod.id)} onFocus={() => setPointe(mod.id)}>
                  <div className="grow">
                    <div className="affixe-texte">{texte.map((x, i) => <div key={i}>{x}</div>)}</div>
                    {devient && <div className="affixe-devient">Équipé : {devient.join(', ')}</div>}
                    <div className="sub">{palier && nombre > 1 && `Palier ${palier} sur ${nombre}`} <MarqueNonOfficiel si={mod.maison?.includes('effets')} /></div>
                  </div>
                  {effet.length > 0 && <div className="affixe-gain">{effet.slice(0, 2).map((e) => <div key={e.id}><Ecart e={e} /></div>)}</div>}
                </div>
              );
            })}
          </section>
        ))}
        {!vus.length && <p className="empty">{q ? 'Aucun affixe ne correspond. Essayez un autre mot.' : 'Aucun affixe possible : montez le niveau de l\'objet.'}</p>}
      </div>
      {pointe && ensemble === tenu && <Apercu cle={`affixe:${pointe}`} ecarts={effets.get(pointe)} />}
    </>
  );
}
