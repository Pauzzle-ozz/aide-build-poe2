// « Voie du Poing-de-pierre » (Artiste martial) : ce que deviennent les Gants une fois équipés.
import { useMemo } from 'react';
import { useLang } from '../../lang.jsx';
import { decrireObjet, lignesMod } from '@core/items-model.mjs';
import { enPoingsDePierre } from '@core/poings.mjs';

export default function Poings({ data, item }) {
  const o = data.objets;
  const { lang } = useLang();
  const vu = useMemo(() => {
    const r = enPoingsDePierre(o, item);
    if (!r) return null;
    const valeurs = (liste, id) => liste?.find((l) => l.id === id)?.valeurs;
    const texte = (id, liste) => lignesMod(o, o.mods.get(id), valeurs(liste, id), lang);
    return {
      nom: r.item.base,
      base: decrireObjet(o, r.item, lang).implicites.flatMap((x) => x.lignes),
      changes: r.changes.map((c) => ({ id: c.avant, avant: texte(c.avant, item.mods), apres: texte(c.apres, r.item.mods) })),
      gardes: r.gardes.length,
    };
  }, [o, item, lang]);
  if (!vu) return null;
  return (
    <section className="poings">
      <h3>Une fois équipés : {vu.nom}</h3>
      <p className="muted">Votre passif « Voie du Poing-de-pierre » les transforme. Vos dégâts et votre page Personnage comptent ceci :</p>
      <ul>
        <li>{vu.base.map((x) => <div key={x}>{x}</div>)}</li>
        {vu.changes.map((c) => (
          <li key={c.id}>
            {c.apres.map((x) => <div key={x}>{x}</div>)}
            <div className="muted">au lieu de : {c.avant.join(', ')}</div>
          </li>
        ))}
      </ul>
      {vu.gardes > 0 && <p className="muted">{vu.gardes > 1 ? `${vu.gardes} modificateurs n'ont pas d'équivalent connu dans les fichiers du jeu : ils sont comptés tels quels.` : "Un modificateur n'a pas d'équivalent connu dans les fichiers du jeu : il est compté tel quel."}</p>}
    </section>
  );
}
