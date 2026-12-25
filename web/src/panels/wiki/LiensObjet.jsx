// Wiki : d'une fiche d'objet aux autres (base ↔ Uniques, Enclume de Vérisium, Augmentations, affixes). Règles : src/core/wiki-fiches.mjs.
import { etendue, famillesDeGarantie, nomClasse } from '@core/wiki-affixes.mjs';
import { augmentationsDeBase, forgesDeBase, parEmplacement, uniquesDeBase } from '@core/wiki-fiches.mjs';
import { Puce } from '../../components/Obtention.jsx';
import { useLang } from '../../lang.jsx';
import { ClassesObjets } from './Affixes.jsx';

const pluriel = (nom, n) => (n < 2 ? nom : { Rune: 'Runes', "Noyau d'âme": "Noyaux d'âme", Idole: 'Idoles', 'Œil abyssal': 'Yeux abyssaux', 'Brume figée': 'Brumes figées' }[nom] || nom);
const puce = (genre, x, lang) => ({ genre, id: x.id, nom: x.nom[lang] || x.nom.fr, icone: x.icone });

/** Ce qu'on peut enchâsser dans un objet : le compte par sorte, et la liste avec l'effet sur ce type d'objet. */
export function Enchasser({ data, base, unique, chercherDans }) {
  const { lang } = useLang();
  const o = data.objets;
  const sortes = augmentationsDeBase(o, base, { unique });
  if (!sortes.length) return null;
  const nom = nomClasse(o, base.classe, lang);
  return (
    <section className="obtention">
      <h3>À enchâsser dedans</h3>
      <p>{sortes.map((s) => `${s.nombre} ${pluriel(s.nom[lang], s.nombre)}`).join(', ')}.</p>
      <button className="btn small" onClick={() => chercherDans('augmentations', '', { pour: base.classe })}>Voir leur effet : {nom}</button>
    </section>
  );
}

/** Sur la fiche d'une base : les Uniques qui l'ont, et ce qu'elle devient à l'Enclume. */
export function LiensDeBase({ data, base, voir }) {
  const { lang } = useLang();
  const o = data.objets;
  const uniques = uniquesDeBase(o, base.id);
  const forges = forgesDeBase(o, base.id);
  return (
    <>
      {forges.length > 0 && (
        <section className="obtention">
          <h3>À l'Enclume de Vérisium</h3>
          <p>{forges.length > 1 ? `Elle devient l'une de ces ${forges.length} versions, plus puissantes :` : 'Elle devient cette version, plus puissante :'}</p>
          <div className="recette-puces">{forges.map((b) => <Puce key={b.id} l={puce('bases', b, lang)} voir={voir} />)}</div>
        </section>
      )}
      {uniques.length > 0 && (
        <section className="obtention">
          <h3>{uniques.length > 1 ? 'Uniques de cette base' : 'Unique de cette base'}</h3>
          <div className="recette-puces uniques">{uniques.map((u) => <Puce key={u.id} l={puce('uniques', u, lang)} voir={voir} />)}</div>
        </section>
      )}
    </>
  );
}

/** Sur la fiche d'un Unique : sa base, quand le wiki en a une fiche. */
export function BaseDeUnique({ data, unique, voir }) {
  const { lang } = useLang();
  const base = data.objets.bases.get(data.objets.uniques.get(unique.id)?.base);
  if (!base || base.cachee) return null;
  return (
    <section className="obtention">
      <h3>Sa base</h3>
      <div className="recette-puces"><Puce l={puce('bases', base, lang)} voir={voir} /></div>
    </section>
  );
}

/** Sur la fiche d'une Augmentation : les types d'objets que recouvre chaque effet (« Arme martiale »…). */
export function OuEnchasser({ data, it, chercherDans }) {
  const o = data.objets;
  const classes = [...new Set(it.effets.flatMap((e) => o.categoriesAug.get(e.categorie)?.classes || []))];
  if (!classes.length) return null;
  return (
    <section className="obtention">
      <h3>Dans quels objets</h3>
      <ul>
        {parEmplacement(classes).map((g) => (
          <li key={g.titre}>
            <p>{g.titre} : <ClassesObjets o={o} classes={g.classes} chercherDans={chercherDans} /></p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Sur la fiche d'un objet d'artisanat : les affixes qu'il pose, avec tous leurs Paliers. */
export function AffixesGarantis({ data, it, voir }) {
  const { lang } = useLang();
  const o = data.objets;
  const familles = famillesDeGarantie(o, it);
  if (!familles.length) return null;
  return (
    <details className="compatibles" open={familles.length <= 6}>
      <summary>{familles.length > 1 ? 'Fiches de ces affixes' : 'Fiche de cet affixe'} <span className="muted">{familles.length}</span></summary>
      <ul className="affixes-liens">{familles.map((f) => <li key={f.id}><button onClick={() => voir('affixes', f.id)}>{etendue(o, f.mods, lang).join(', ')}</button></li>)}</ul>
    </details>
  );
}
