// Wiki : la fiche d'un affixe (ses Paliers sur chaque sorte d'objet, ce qui le garantit) et, sur la fiche d'une base,
// tous les affixes qu'elle peut avoir. Règles : src/core/wiki-affixes.mjs.
import { Fragment, useMemo, useState } from 'react';
import { nomAccorde } from '@core/items-logic.mjs';
import { limitesAffixes } from '@core/items-model.mjs';
import { affixesDeBase, etendue, exclusifs, famillesAffixesWiki, garantiesDeFamille, nomClasse, nomsDesObjets, osDeFamille } from '@core/wiki-affixes.mjs';
import { Lk } from '../../components/Terms.jsx';
import { MarqueNonOfficiel } from '../../components/NonOfficiel.jsx';
import { Puce } from '../../components/Obtention.jsx';
import { useLang } from '../../lang.jsx';
import { GENRE_AFFIXE, SORTE_AFFIXE, paliersTexte } from '../../wiki-affixes.js';

const NIVEAU_MAX = 100;

/** Les Paliers d'un affixe, du meilleur au plus faible. niveau : celui de l'objet ; les Paliers hors de portée s'effacent. */
function TablePaliers({ o, mods, genre, niveau }) {
  const { lang } = useLang();
  const seul = mods.length === 1;
  const sansNiveau = seul && mods[0].niveau <= 1; // il va sur tout objet : rien à en dire
  return (
    <table className="table-paliers">
      <thead>
        <tr>{!seul && <th scope="col">Palier</th>}<th scope="col">Effet</th>{!sansNiveau && <th scope="col" className="palier-niveau">Niveau de l'objet</th>}</tr>
      </thead>
      <tbody>
        {mods.map((m, i) => {
          const nom = nomAccorde(m.nom?.[lang] || m.nom?.fr, genre);
          return (
            <tr key={m.id} className={niveau && m.niveau > niveau ? 'loin' : undefined}>
              {!seul && <th scope="row">{i + 1}</th>}
              <td>
                {etendue(o, [m], lang).map((l, k) => <div key={k}>{l}</div>)}
                {nom && <span className="palier-nom">« {nom} »</span>}
                <MarqueNonOfficiel si={m.maison?.includes('effets')} />
              </td>
              {!sansNiveau && <td className="palier-niveau">{m.niveau}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Un affixe sur la fiche d'une base : son effet, et ses Paliers quand on l'ouvre. */
function Famille({ o, f, base, niveau, voir }) {
  const { lang } = useLang();
  const [ouvert, setOuvert] = useState(false);
  const ailleurs = famillesAffixesWiki(o).get(f.id);
  return (
    <details className="affixe-famille" onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary>
        <span className="affixe-effet">{etendue(o, f.atteints, lang).map((l, i) => <span key={i}>{l}</span>)}</span>
        {f.mods.length > 1 && <span className="affixe-nb" title={niveau && f.atteints.length < f.mods.length ? `${f.atteints.length} Paliers sur ${f.mods.length} à ce niveau` : undefined}>{paliersTexte(f.atteints.length)}</span>}
      </summary>
      {ouvert && (
        <>
          <TablePaliers o={o} mods={f.mods} genre={base.genre} niveau={niveau} />
          {ailleurs && <button className="lien" onClick={() => voir('affixes', f.id)}>Sur les autres objets, et comment l'avoir</button>}
        </>
      )}
    </details>
  );
}

const Themes = ({ themes, ...reste }) => themes.map((t) => (
  <section key={t.id} className="affixes-theme">
    {themes.length > 1 && <h4>{t.titre}</h4>}
    {t.familles.map((f) => <Famille key={f.id} f={f} {...reste} />)}
  </section>
));

const AUTRES = {
  corruption: ['Effets de la corruption', "Ce qu'un Orbe vaal peut ajouter à cet objet, une seule fois. L'objet devient Corrompu."],
  profane: ['Modificateurs Profanés', "Sur un objet Rare : un os en ajoute un, à choisir ensuite au Puits des Âmes. Un seul par objet."],
  sang: ['Marques de sang', "Une Marque de sang devient l'un de ces modificateurs quand l'objet est Reforgé. Une seule par objet."],
};

/** Tous les affixes possibles sur une base. seulement : ne montrer que ces origines (un Unique n'a que la corruption). */
export function AffixesDeBase({ data, base, voir, seulement }) {
  const o = data.objets;
  const [niveau, setNiveau] = useState(null);
  const [genre, setGenre] = useState('prefixe');
  const groupes = useMemo(() => affixesDeBase(o, base, { niveau }), [o, base, niveau]);
  const complets = useMemo(() => affixesDeBase(o, base), [o, base]);
  const par = new Map(groupes.map((g) => [g.id, g]));
  const cotes = ['prefixe', 'suffixe'].filter((id) => !seulement && complets.some((g) => g.id === id));
  const autres = Object.keys(AUTRES).filter((id) => complets.some((g) => g.id === id) && (!seulement || seulement.includes(id)));
  if (!cotes.length && !autres.length) return null;
  const actif = cotes.includes(genre) ? genre : cotes[0];
  const max = (r) => limitesAffixes(o, { baseId: base.id, rarity: r });
  const [magique, rare] = [max('MAGIC'), max('RARE')];
  const parPlus = Math.max(...complets.flatMap((g) => g.themes.flatMap((t) => t.familles.flatMap((f) => f.mods.map((m) => m.niveau)))));
  return (
    <section className="obtention affixes-base">
      {cotes.length > 0 && (
        <>
          <h3>Affixes possibles</h3>
          <p className="small muted">
            Au plus {magique.prefixes} préfixe et {magique.suffixes} suffixe sur un objet Magique{base.raretes?.includes('rare') ? `, ${rare.prefixes} et ${rare.suffixes} sur un objet Rare` : ''}. Cliquez sur un affixe pour {parPlus > 1 ? 'voir ses Paliers' : 'en savoir plus'}.
          </p>
          <div className="affixes-choix">
            <div className="segments" role="tablist" aria-label="Sorte d'affixe">
              {cotes.map((id) => (
                <button key={id} role="tab" aria-selected={actif === id} onClick={() => setGenre(id)}>{GENRE_AFFIXE[id]}s <span className="segments-nb">{par.get(id)?.nombre || 0}</span></button>
              ))}
            </div>
            {parPlus > 1 && (
              <label>
                Niveau de l'objet{' '}
                <input className="input" type="number" min="1" max={NIVEAU_MAX} inputMode="numeric" placeholder="tous" value={niveau ?? ''} onChange={(e) => setNiveau(Math.min(NIVEAU_MAX, Math.max(0, Math.trunc(e.target.valueAsNumber) || 0)) || null)} />
              </label>
            )}
          </div>
          {par.has(actif) ? <Themes themes={par.get(actif).themes} o={o} base={base} niveau={niveau} voir={voir} /> : <p className="empty">Aucun ne peut apparaître à ce niveau.</p>}
        </>
      )}
      {autres.map((id) => (
        <details key={id} className="compatibles">
          <summary>{AUTRES[id][0]} <span className="muted">{par.get(id)?.nombre || 0}</span></summary>
          <p className="small muted"><Lk>{AUTRES[id][1]}</Lk></p>
          {par.has(id) ? <Themes themes={par.get(id).themes} o={o} base={base} niveau={niveau} voir={voir} /> : <p>Aucun ne peut apparaître à ce niveau.</p>}
        </details>
      ))}
    </section>
  );
}

/** Une sorte d'objet et ses Paliers ; ses types d'objets mènent à la liste des bases. */
function Table({ o, t, ouverte, chercherDans }) {
  const { lang } = useLang();
  const noms = nomsDesObjets(o, t.ou, lang);
  return (
    <details className="compatibles table-objets" open={ouverte}>
      <summary><span>{noms.map((x) => (x.precision ? `${x.nom} (${x.precision})` : x.nom)).join(', ')}</span> {t.mods.length > 1 && <span className="muted">{paliersTexte(t.mods.length)}</span>}</summary>
      <TablePaliers o={o} mods={t.mods} genre="M" />
      <p className="small muted">Voir les bases : <ClassesObjets o={o} classes={noms.flatMap((x) => x.classes)} chercherDans={chercherDans} /></p>
    </details>
  );
}

/** Des types d'objets, séparés par des virgules ; chacun ouvre la liste de ses bases. */
export function ClassesObjets({ o, classes, chercherDans }) {
  const { lang } = useLang();
  return classes.map((c, i) => (
    <Fragment key={c}>
      <span className="suite"><button className="lien" onClick={() => chercherDans('bases', '', { type: c })}>{nomClasse(o, c, lang)}</button>{i < classes.length - 1 && ','}</span>{' '}
    </Fragment>
  ));
}

const puceDe = (a, lang) => ({ genre: 'artisanat', id: a.id, nom: a.nom[lang], icone: a.icone });

/** D'où il vient, quand ce n'est pas du hasard. */
function Origine({ o, f, voir }) {
  const { lang } = useLang();
  const definition = (id, mot) => <button className="lien" onClick={() => voir('glossaire', id)}>{mot}</button>;
  if (f.origine === 'corruption') {
    const orbe = o.artisanat.get('CurrencyCorrupt');
    return (
      <section className="obtention">
        <h3>Comment l'avoir</h3>
        <p><Lk>Un Orbe vaal peut l'ajouter à l'objet, au hasard. L'objet devient alors Corrompu : on ne peut presque plus le modifier.</Lk></p>
        {orbe && <div className="recette-puces"><Puce l={puceDe(orbe, lang)} voir={voir} /></div>}
      </section>
    );
  }
  if (f.origine === 'profane') {
    return (
      <section className="obtention">
        <h3>Comment l'avoir</h3>
        <p>En profanant un objet Rare avec l'un de ces os. Au Puits des Âmes, vous choisissez ensuite parmi les modificateurs proposés. {definition('Abyssalify', 'Voir la définition du jeu')}</p>
        <div className="recette-puces">{osDeFamille(o, f).map((a) => <Puce key={a.id} l={puceDe(a, lang)} voir={voir} />)}</div>
      </section>
    );
  }
  if (f.origine === 'sang') {
    return (
      <section className="obtention">
        <h3>Comment l'avoir</h3>
        <p>L'objet doit porter une Marque de sang : elle devient l'un de ces modificateurs quand il est Reforgé. {definition('Bloodmark', 'Voir la définition du jeu')}</p>
      </section>
    );
  }
  return null;
}

/** depuis : la base d'où l'on vient ; classe : le type d'objet qu'on regardait. Sa table s'ouvre la première. */
export function FicheAffixe({ it, data, voir, chercherDans, depuis, classe }) {
  const { lang } = useLang();
  const o = data.objets;
  const f = it.famille;
  const garanties = useMemo(() => (f.origine === 'naturel' || f.origine === 'artisanat' ? garantiesDeFamille(o, f, lang) : []), [o, f, lang]);
  const interdits = useMemo(() => exclusifs(o, f), [o, f]);
  const base = depuis && o.bases.get(depuis);
  const ici = Math.max(0, f.tables.findIndex((t) => t.ou.some((x) => (base ? x.bases.includes(base) : x.classe === classe))));
  const etiquettes = f.etiquettes.map((e) => o.etiquettes[e]?.[lang]).filter(Boolean);
  const plusieurs = f.mods.length > 1 && f.tables.some((t) => t.mods.length > 1);
  return (
    <>
      <div className="lib-where">{SORTE_AFFIXE[f.origine](f.genre)}</div>
      <h2 className="lib-titre affixe-titre">{etendue(o, f.mods, lang).map((l, i) => <span key={i}><Lk>{l}</Lk></span>)}</h2>
      {etiquettes.length > 0 && <p className="lib-where">Étiquettes : {etiquettes.join(', ')}</p>}
      <Origine o={o} f={f} voir={voir} />
      <section className="obtention">
        <h3>Sur quels objets</h3>
        {plusieurs && <p className="small muted">Le Palier 1 est le meilleur. Un Palier peut apparaître quand l'objet a au moins le niveau indiqué : c'est le niveau de l'objet, pas le vôtre.</p>}
        {f.tables.map((t, i) => <Table key={`${it.id}-${i}`} o={o} t={t} ouverte={i === ici} chercherDans={chercherDans} />)}
      </section>
      {garanties.length > 0 && (
        <section className="obtention">
          <h3>{f.origine === 'artisanat' ? "Comment l'avoir" : "L'avoir à coup sûr"}</h3>
          <ul>
            {garanties.map(({ objet, effets }) => (
              <li key={objet.id}>
                <div className="recette-puces"><Puce l={puceDe(objet, lang)} voir={voir} /></div>
                {effets.map((e, i) => <p key={i}>{e.sur} : {e.mods.map((m) => etendue(o, [m], lang).join(', ')).join(' ou ')}{e.hasard ? " (l'un des effets possibles, au hasard)" : ''}</p>)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {interdits.length > 0 && (
        <details className="compatibles">
          <summary>Pas en même temps que <span className="muted">{interdits.length}</span></summary>
          <p className="small muted">Un même objet ne peut pas avoir cet affixe et l'un de ceux-ci.</p>
          <ul className="affixes-liens">{interdits.map((x) => <li key={x.id}><button onClick={() => voir('affixes', x.id)}>{etendue(o, x.mods, lang).join(', ')}</button></li>)}</ul>
        </details>
      )}
    </>
  );
}

