// Le prix d'un objet : dans les trois monnaies, ce qu'il a fait en sept jours, ses autres versions, et où aller ensuite.
import { useMemo, useState } from 'react';
import { autresVersions } from '@core/marche-articles.mjs';
import { montant, nomMonnaie, pourcent, precis, tendanceEnClair, troisPrix } from '@core/marche.mjs';
import { MarcheOfficiel } from '../../components/Marche.jsx';
import Icone from '../../components/Icone.jsx';
import { useLang } from '../../lang.jsx';
import { IconeMonnaie, ImageArticle, LienMarche, pointsDe, traceDe } from './commun.jsx';

const L = 360;
const H = 96;
const jour = (n) => (n === 0 ? "aujourd'hui" : n === 1 ? 'hier' : `il y a ${n} jours`);

/** La courbe des sept derniers jours ; la parcourir donne le prix de chaque jour. */
function Semaine({ a, cours }) {
  const { courbe, tendance, repere } = a.semaine;
  const [vu, setVu] = useState(null);
  const points = pointsDe(courbe, L, H, 8);
  const maintenant = cours[repere] ? a.divins / cours[repere] : null;
  // chaque point est un écart avec le début de la semaine : le prix d'aujourd'hui donne celui des autres jours
  const prixDe = (ecart) => {
    const v = (maintenant / (1 + tendance / 100)) * (1 + ecart / 100);
    return `${precis(v)} ${nomMonnaie(repere, v)}`;
  };
  const dire = (i) => `${jour(courbe.length - 1 - i)} : ${maintenant > 0.001 ? prixDe(courbe[i]) : pourcent(courbe[i])}`;
  const connus = courbe.map((v, i) => (v === null ? null : i)).filter((i) => i !== null);
  const montrer = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * L;
    setVu(connus.reduce((m, i) => (Math.abs(points[i][0] - x) < Math.abs(points[m][0] - x) ? i : m)));
  };
  const i = vu ?? connus.at(-1);
  return (
    <section className="marche-jours">
      <h3>{tendanceEnClair(a.semaine)}</h3>
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={connus.map(dire).join(' ; ')} onPointerMove={montrer} onPointerDown={montrer} onPointerLeave={() => setVu(null)}>
        {vu !== null && <line x1={points[i][0]} x2={points[i][0]} y1="0" y2={H} />}
        <path d={traceDe(points)} />
        <circle cx={points[i][0]} cy={points[i][1]} r="4.5" />
      </svg>
      <p className="muted">{dire(i)}</p>
    </section>
  );
}

/** Ses autres niveaux, raretés ou versions, avec leur prix. */
function Versions({ a, vus, cours, aller }) {
  const autres = useMemo(() => autresVersions(vus, a), [vus, a]);
  if (!autres.length) return null;
  return (
    <section>
      <h3>{a.niveau ? 'Aux autres niveaux' : a.unique ? 'Sur une autre base' : 'Dans une autre rareté'}</h3>
      <ul className="marche-versions">
        {autres.map((x) => (
          <li key={x.id}><LienMarche id={x.id} aller={aller}><span>{x.precisionVue || x.base?.fr || x.name}</span><b>{x.divins ? montant(x.divins, cours) : 'pas de prix'}</b></LienMarche></li>
        ))}
      </ul>
    </section>
  );
}

function Tete({ a, nom, autre, sous }) {
  return (
    <header className="marche-fiche-tete">
      <ImageArticle a={a} />
      <div>
        <h2 className={a.unique ? 'nom-unique' : undefined}>{nom}</h2>
        {sous && <p>{sous}</p>}
        {autre && autre !== nom && <p className="muted" translate="no">{autre}</p>}
      </div>
    </header>
  );
}

/**
 * a : l'article ; base : une base d'objet, sans prix à elle ; inconnu : ce qui a une fiche dans le wiki mais que personne ne vend ;
 * attend : les prix arrivent encore
 */
export default function FicheMarche({ a, base, inconnu, attend, vus, m, aller, voirFiche }) {
  const { lang } = useLang();
  const { cours, ligue, ids } = m;
  const versWiki = (wiki) => wiki && <button className="btn" onClick={() => voirFiche(wiki.rubrique, wiki.id)}><Icone nom="book" taille={18} /> Sa fiche dans le wiki</button>;
  const objet = useMemo(() => (base ? { rarity: 'NORMAL', baseEn: lang === 'en' ? base.name : base.nameEn } : a?.unique ? { rarity: 'UNIQUE', nameEn: a.nom.en, baseEn: a.base?.en } : null), [a, base, lang]);
  if (base) {
    return (
      <article className="marche-fiche">
        <Tete a={{ icone: base.iconUrl }} nom={base.name} autre={base.nameEn} sous={base.classFr} />
        <p>Son prix dépend de ses affixes et de son niveau d'objet : il n'y a pas de cours. Regardez ce que demandent les vendeurs sur le marché officiel.</p>
        <MarcheOfficiel item={objet} ligue={ligue} ids={ids} />
        <div className="marche-suites">{versWiki({ rubrique: 'bases', id: base.id })}</div>
      </article>
    );
  }
  if (!a) {
    if (attend) return <p className="muted" role="status">Lecture des prix…</p>;
    return (
      <article className="marche-fiche">
        {inconnu && <Tete a={inconnu} nom={inconnu.nom[lang]} autre={inconnu.nom[lang === 'en' ? 'fr' : 'en']} />}
        <p>{inconnu ? 'Pas de prix connu dans cette ligue : il ne se vend pas, ou trop peu.' : "Cet objet n'existe pas, ou plus, au marché."}</p>
        <div className="marche-suites">{versWiki(inconnu && { rubrique: inconnu.rubrique, id: inconnu.id })}</div>
      </article>
    );
  }
  return (
    <article className="marche-fiche">
      <Tete a={a} nom={a.name} autre={a.nameEn} sous={a.precisionVue || (a.unique && a.base?.[lang])} />
      {a.divins ? (
        <>
          <ul className="trois-prix" aria-label="Son prix dans les trois monnaies">
            {troisPrix(a.divins, cours).map((p) => (
              <li key={p.id} className={p.usuelle ? 'usuelle' : ''}><IconeMonnaie id={p.id} /><b>{p.valeur ?? '?'}</b><span>{p.valeur ? p.nom : 'cours inconnu'}</span></li>
            ))}
          </ul>
          {a.peuSur && <p className="marche-alerte"><Icone nom="alerte" taille={18} /> Très peu de ventes en ce moment : prix peu sûr.</p>}
          {a.unique && <p className="muted">C'est le prix d'un exemplaire courant. Aux meilleures valeurs, il se vend plus cher.</p>}
          {a.semaine && <Semaine a={a} cours={cours} />}
        </>
      ) : <p>Pas de prix connu dans cette ligue.</p>}
      <Versions a={a} vus={vus} cours={cours} aller={aller} />
      {objet && <MarcheOfficiel item={objet} ligue={ligue} ids={ids} />}
      {a.wiki && <div className="marche-suites">{versWiki(a.wiki)}</div>}
    </article>
  );
}
