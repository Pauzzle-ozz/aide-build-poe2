// Wiki, « Améliorer cet objet » : ses Châsses, sa Qualité, son niveau, ce qu'on utilise dessus et combien de fois, dans quel ordre, et
// pourquoi le jeu refuse. La même chose pour une gemme, une Augmentation, et le mode d'emploi d'une monnaie. Règles : src/core/ameliorer-objet.mjs.
import { useMemo, useState } from 'react';
import { ameliorationsDe } from '@core/ameliorations.mjs';
import { ameliorer, ameliorerAugmentation, ameliorerGemme, usageDe } from '@core/ameliorer-objet.mjs';
import { augmentationsDeBase } from '@core/wiki-fiches.mjs';
import { Puce, useObtention } from '../../components/Obtention.jsx';
import { insecables } from '../../components/Markdown.jsx';
import { Lk } from '../../components/Terms.jsx';
import { useLang } from '../../lang.jsx';
import { GENRE_AFFIXE } from '../../wiki-affixes.js';
import { AmeliorerUnique } from './Ameliorer.jsx';

const PLUSIEURS = { Rune: 'Runes', "Noyau d'âme": "Noyaux d'âme", Idole: 'Idoles', 'Œil abyssal': 'Yeux abyssaux', 'Brume figée': 'Brumes figées' };
const fois = (n, un, des = `${un}s`) => `${n} ${n > 1 ? des : un}`;

/** Un texte des règles : termes du jeu soulignés, pas de « : » en début de ligne. */
const Texte = ({ children }) => <Lk>{insecables(children)}</Lk>;

/** Les monnaies d'une liste d'identifiants, en boutons qui ouvrent leur fiche. */
function Outils({ data, ids, voir }) {
  const { lang } = useLang();
  const liste = ids.map((id) => data.objets.artisanat.get(id) || data.monde?.monnaies.get(id)).filter(Boolean);
  if (!liste.length) return null;
  return <div className="recette-puces">{liste.map((a) => <Puce key={a.id} l={{ genre: 'artisanat', id: a.id, nom: a.nom[lang] || a.nom.fr, icone: a.icone }} voir={voir} />)}</div>;
}
const VersDelire = ({ chercherDans }) => <button className="btn small" onClick={() => chercherDans('delire', '')}>Voir les recettes</button>;

// ---------------------------------------------------------------------------------------------- Les familles d'un objet

function Fabriquer({ data, r, voir, chercherDans, unique }) {
  return (
    <>
      {r.viser.length > 0 && (
        <>
          <h4>Les affixes à chercher d'abord</h4>
          <ul className="affixes-liens">{r.viser.map((f) => <li key={f.id}><button onClick={() => voir('affixes', f.id)}><span className="affixe-effet">{f.texte.join(', ')}</span> <span className="muted">{GENRE_AFFIXE[f.genre].toLowerCase()}</span></button></li>)}</ul>
          <p className="small muted">Ceux que cherchent la plupart des builds. Le vôtre peut en demander d'autres.</p>
          <h4>Dans quel ordre</h4>
        </>
      )}
      <ol className="etapes">
        {r.ordre.map((e) => (
          <li key={e.titre}>
            <b>{e.titre}</b>
            <p><Texte>{e.texte}</Texte></p>
            <Outils data={data} ids={e.outils} voir={voir} />
            {e.versDelire && <VersDelire chercherDans={chercherDans} />}
          </li>
        ))}
      </ol>
      {!unique && <p className="small muted">Pour une recette affixe par affixe : dans le bac à sable, page Équipement, choisissez cet objet et ses affixes, puis « Comment le fabriquer ».</p>}
    </>
  );
}

function Chasses({ data, r, base, unique, voir, chercherDans }) {
  const { lang } = useLang();
  const { orbes, nombre, fixe, orne, nonCite } = r.chasses;
  const sortes = nombre ? augmentationsDeBase(data.objets, base, { unique: !!unique }) : [];
  return (
    <>
      {orbes > 0 ? (
        <>
          <p className="ameliorer-reponse">{orbes > 1 ? `${orbes} Orbes d'artificier, pas un de plus.` : "Un seul Orbe d'artificier, pas un de plus."}</p>
          <p>Chaque orbe ajoute une Châsse, et cet objet s'arrête à {orbes}. {orbes > 1 ? 'Celles' : 'Celle'} qu'il avait en tombant {orbes > 1 ? 'comptent' : 'compte'} aussi. La Qualité, la Rareté et le niveau n'y changent rien.</p>
          {nonCite && <p className="small muted">Le texte de l'orbe ne cite pas les Sceptres. Il marche pourtant dessus, relèvent des joueurs.</p>}
          <Outils data={data} ids={['CurrencyAddEquipmentSocket']} voir={voir} />
          <h4>Pour en avoir une de plus</h4>
          <ul>
            {!unique && <li><p><b>Un objet exceptionnel.</b> Il tombe en Normal, en fin de jeu, avec une Châsse de plus ou plus de 20% de Qualité. Gardez-les : ce sont les meilleures bases.</p></li>}
            <li>
              <p><b>Un Orbe vaal.</b> Il peut en ajouter une au-delà de la limite, au hasard. L'objet devient Corrompu : à garder pour la toute fin.</p>
              <Outils data={data} ids={['CurrencyCorrupt']} voir={voir} />
            </li>
          </ul>
        </>
      ) : (
        <p className="ameliorer-reponse">{fixe ? `${fois(nombre, 'Châsse')} d'office, et on ne peut pas en ajouter.` : r.comme ? `Une Châsse, qui compte comme celle ${r.comme}.` : orne ? "Ses Châsses reçoivent des joyaux, pas des Augmentations." : "Aucune : l'Orbe d'artificier ne va pas sur cet objet."}</p>
      )}
      {sortes.length > 0 && (
        <>
          <h4>À enchâsser dedans</h4>
          <p>{sortes.map((s) => fois(s.nombre, s.nom[lang], PLUSIEURS[s.nom[lang]] || s.nom[lang])).join(', ')}. Une fois placées, elles ne se reprennent pas : elles se remplacent.</p>
          <button className="btn small" onClick={() => chercherDans('augmentations', '', { pour: base.classe })}>Voir leur effet : {r.classe}</button>
        </>
      )}
    </>
  );
}

function Qualite({ data, r, voir }) {
  const q = r.qualite;
  if (!q.max) return <p className="ameliorer-reponse">Cet objet n'a pas de Qualité.</p>;
  return (
    <>
      <p className="ameliorer-reponse">{q.max}% au plus{q.infuseur ? ', un peu plus avec un Infuseur vaal' : ''}.</p>
      <p>{q.effet}</p>
      {q.lignes.length > 0 && (
        <table className="avant-apres">
          <thead><tr><td /><th scope="col">Sans Qualité</th><th scope="col">À {q.max}%</th></tr></thead>
          <tbody>{q.lignes.map((l) => <tr key={l.nom}><th scope="row">{l.nom}</th><td>{l.avant}</td><td>{l.apres}</td></tr>)}</tbody>
        </table>
      )}
      {q.outil && (
        <>
          <Outils data={data} ids={[q.outil]} voir={voir} />
          <p>Il en faut plusieurs. Commencez quand l'objet est Normal : chaque utilisation en donne plus que sur un objet Rare <span className="muted">(relevé par des joueurs)</span>.</p>
        </>
      )}
      {!q.outil && !q.catalyseurs.length && <p>Aucune monnaie ne la monte : elle dépend de l'exemplaire que vous trouvez.</p>}
      {q.catalyseurs.length > 0 && (
        <details className="compatibles">
          <summary>{q.aussi ? 'Cet objet accepte aussi les Catalyseurs' : 'Les Catalyseurs'} <span className="muted">{q.catalyseurs.length}</span></summary>
          <p>Un seul type à la fois : en changer efface la Qualité déjà posée. Prenez celui qui touche vos affixes les plus utiles.</p>
          <Outils data={data} ids={q.catalyseurs} voir={voir} />
        </details>
      )}
      {q.infuseur && (
        <>
          <h4>Au-delà de {q.max}%</h4>
          <p>Un Infuseur vaal en ajoute jusqu'à 10% de plus, avec une chance de Corrompre l'objet. Il demande la Qualité maximale.</p>
          <Outils data={data} ids={[q.infuseur]} voir={voir} />
        </>
      )}
    </>
  );
}

function Niveau({ r, voir }) {
  const n = r.niveaux;
  if (n.max <= 1) return <p className="ameliorer-reponse">Il ne compte presque pas : les affixes d'un joyau n'ont qu'un Palier, et tombent à tout niveau.</p>;
  return (
    <>
      <p className="ameliorer-reponse">{n.max} pour que tous les Paliers puissent tomber.</p>
      <p>C'est le niveau de l'objet, pas le vôtre. Il dépend de la zone où l'objet est tombé, il est écrit dessus, et rien ne le change ensuite.</p>
      <table className="table-paliers">
        <thead><tr><th scope="col">Niveau</th><th scope="col">Meilleur Palier qui devient possible</th></tr></thead>
        <tbody>
          {n.lignes.map((l) => (
            <tr key={l.niveau}><th scope="row">{l.niveau}</th><td>{l.familles.map((f) => <button key={f.id} className="lien-affixe" onClick={() => voir('affixes', f.id)}>{f.texte.join(', ')}</button>)}</td></tr>
          ))}
          {n.reste && <tr><th scope="row">{n.reste.niveau}</th><td className="reste">À ce niveau, {n.reste.nombre > 1 ? `les ${n.reste.nombre} autres affixes ont déjà leur` : "l'autre affixe a déjà son"} meilleur Palier.</td></tr>}
        </tbody>
      </table>
      {r.orbes.length > 0 && (
        <>
          <h4>Niveau demandé par les orbes</h4>
          <table className="avant-apres">
            <thead><tr><td /><th scope="col">Majeur</th><th scope="col">Parfait</th></tr></thead>
            <tbody>{r.orbes.map((x) => <tr key={x.nom}><th scope="row">{x.nom}</th><td>{x.majeur}</td><td>{x.parfait}</td></tr>)}</tbody>
          </table>
          <p className="small muted">En dessous, l'orbe est refusé. Au-dessus, il écarte les Paliers plus bas que ce niveau.</p>
        </>
      )}
    </>
  );
}

const NIVEAUX_ORBE = /\d$/; // un orbe, sa version majeure et sa version parfaite
function Usage({ data, l, voir, chercherDans }) {
  const versions = l.outils.length === 3 && l.outils.slice(1).every((id) => NIVEAUX_ORBE.test(id));
  const seul = l.outils.length === 1 || versions;
  return (
    <li className="usage">
      <div className="usage-tete">
        {seul ? <Outils data={data} ids={l.outils.slice(0, 1)} voir={voir} /> : <b>{l.titre}</b>}
        <span className="usage-fois">{l.fois}</span>
      </div>
      <p>{insecables(l.effet)}{versions && <span className="muted"> Existe aussi en majeur et en parfait.</span>}</p>
      {!seul && l.outils.length > 0 && (
        <details className="compatibles">
          <summary>Lesquels <span className="muted">{l.outils.length}</span></summary>
          <Outils data={data} ids={l.outils} voir={voir} />
        </details>
      )}
      {l.versDelire && <VersDelire chercherDans={chercherDans} />}
    </li>
  );
}

let dernierEtat = null; // d'une fiche à l'autre, on garde l'état regardé
function Orbes({ data, r, voir, chercherDans }) {
  const [choisi, setChoisi] = useState(dernierEtat);
  const etat = r.etats.some((e) => e.id === choisi) ? choisi : r.etats[0].id;
  const groupes = r.utilisables[etat];
  return (
    <>
      <p>Comment est votre objet ?</p>
      <div className="segments" role="tablist" aria-label="État de l'objet">
        {r.etats.map((e) => <button key={e.id} role="tab" aria-selected={etat === e.id} onClick={() => { dernierEtat = e.id; setChoisi(e.id); }}>{e.nom}</button>)}
      </div>
      {etat === 'corrompu' && <p className="lib-alerte">Les orbes ordinaires, la Qualité et l'Orbe d'artificier sont refusés, et rien n'enlève la corruption.{groupes.length ? ' Il reste ceci :' : ' Il ne reste rien à faire dessus.'}</p>}
      {groupes.map((g) => (
        <section key={g.id} className="usages">
          <h4>{g.titre}</h4>
          <ul>{g.lignes.map((l) => <Usage key={l.cle} data={data} l={l} voir={voir} chercherDans={chercherDans} />)}</ul>
        </section>
      ))}
      {!['corrompu', 'unique'].includes(etat) && <p className="small muted">À droite : combien de fois sur un même objet.</p>}
    </>
  );
}

const Points = ({ liste }) => <ul>{liste.map((x) => <li key={x.titre}><p><b>{x.titre}.</b> <Texte>{x.texte}</Texte></p></li>)}</ul>;
const Pieges = ({ r }) => (
  <>
    <h4>Le jeu refuse, et il écrit…</h4>
    <dl className="refus">{r.refus.map((x) => <div key={x.message}><dt>{insecables(`« ${x.message} »`)}</dt><dd><Texte>{x.texte}</Texte></dd></div>)}</dl>
    <h4>Ce que beaucoup de joueurs ne savent pas</h4>
    <Points liste={r.astuces} />
  </>
);

const FAMILLES = [
  { id: 'ordre', nom: (r) => (r.niveaux ? 'Bien le fabriquer' : "Bien l'améliorer"), valeur: (r) => fois(r.ordre.length, 'étape'), Contenu: Fabriquer },
  { id: 'chasses', nom: (r) => (r.chasses.nombre > 1 || r.chasses.orne ? 'Châsses' : 'Châsse'), valeur: (r) => r.chasses.nombre || (r.chasses.orne ? 'Joyaux' : 'Aucune'), Contenu: Chasses },
  { id: 'qualite', nom: 'Qualité', valeur: (r) => (r.qualite.max ? `${r.qualite.max}%` : 'Aucune'), Contenu: Qualite },
  { id: 'niveau', nom: "Niveau de l'objet", si: (r) => !!r.niveaux, valeur: (r) => (r.niveaux.max > 1 ? r.niveaux.max : 'Peu utile'), Contenu: Niveau },
  { id: 'orbes', nom: 'Ce qui va dessus', valeur: (r) => fois(new Set(Object.values(r.utilisables).flat().flatMap((g) => g.lignes.map((l) => l.cle))).size, 'usage'), Contenu: Orbes },
  { id: 'forge', nom: 'Le rendre plus puissant', si: (r) => !!r.plusPuissant, valeur: (r) => (r.plusPuissant.forge ? 'Enclume' : 'Échange'), Contenu: ({ data, unique, voir }) => <AmeliorerUnique data={data} id={unique} voir={voir} sansTitre /> },
  { id: 'pieges', nom: 'Refus et pièges', valeur: (r) => fois(r.refus.length + r.astuces.length, 'conseil'), Contenu: Pieges },
];

let derniere = 'ordre'; // en passant d'un objet à l'autre, on compare la même chose
/** La rubrique d'une base ou d'un Unique. */
export function AmeliorerObjet({ data, base, unique, voir, chercherDans }) {
  const { lang } = useLang();
  useObtention(data.objets);
  const [choisie, setChoisie] = useState(derniere);
  const r = useMemo(() => ({ ...ameliorer(data, base, { unique, lang }), plusPuissant: unique ? ameliorationsDe(data.objets, unique) : null }), [data, base, unique, lang]);
  if (r.note) return <section className="obtention"><h3>Améliorer cet objet</h3><p>{insecables(r.note)}</p></section>;
  const familles = FAMILLES.filter((f) => !f.si || f.si(r));
  const { id, Contenu } = familles.find((f) => f.id === choisie) || familles[0];
  return (
    <section className="obtention ameliorer">
      <h3>Améliorer cet objet</h3>
      <div className="ameliorer-familles" role="tablist" aria-label="Améliorer cet objet">
        {familles.map((f) => (
          <button key={f.id} role="tab" aria-selected={f.id === id} onClick={() => { derniere = f.id; setChoisie(f.id); }}>
            <span className="combien">{f.valeur(r)}</span><span className="nom">{typeof f.nom === 'function' ? f.nom(r) : f.nom}</span>
          </button>
        ))}
      </div>
      <div className="ameliorer-corps" role="tabpanel"><Contenu key={id} data={data} r={r} base={base} unique={unique} voir={voir} chercherDans={chercherDans} /></div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------- Monnaies, gemmes, Augmentations

/** Sur la fiche d'une monnaie : sur quoi, combien de fois, quand elle est refusée. objet : son entrée dans les données. */
export function BienLUtiliser({ objet }) {
  const u = objet && usageDe(objet);
  if (!u) return null;
  return (
    <section className="obtention">
      <h3>Bien l'utiliser</h3>
      <dl className="reperes">
        <div><dt>Sur quoi</dt><dd>{insecables(u.sur)}</dd></div>
        <div className="porter"><dt>{objet.genre === 'presage' ? 'Combien de fois' : 'Combien de fois sur un même objet'}</dt><dd><b>{u.fois}</b><span>{insecables(u.pourquoi)}</span></dd></div>
        {u.refus.length > 0 && <div><dt>Le jeu le refuse si</dt><dd><ul className="refus-si">{u.refus.map((x) => <li key={x}>{insecables(x)}</li>)}</ul></dd></div>}
      </dl>
      {u.conseils.length > 0 && <ul>{u.conseils.map((x) => <li key={x}><p><Texte>{x}</Texte></p></li>)}</ul>}
    </section>
  );
}

export function AmeliorerGemme({ data, gemme, voir }) {
  const points = useMemo(() => ameliorerGemme(data, gemme), [data, gemme]);
  if (!points.length) return null;
  return (
    <section className="obtention">
      <h3>Améliorer cette gemme</h3>
      <ul>
        {points.map((p) => (
          <li key={p.id}>
            <p><b>{p.titre}.</b> <Texte>{p.texte}</Texte></p>
            <Outils data={data} ids={p.outils} voir={voir} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export const AvantDEnchasser = ({ data, it }) => (
  <section className="obtention">
    <h3>Avant de l'enchâsser</h3>
    <Points liste={ameliorerAugmentation(data.objets, it)} />
  </section>
);
