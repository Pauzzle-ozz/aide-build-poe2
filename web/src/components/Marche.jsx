// Prix du marché : celui d'un objet, celui de tout l'équipement, et la ligue où l'on regarde.
import { useEffect, useMemo, useState } from 'react';
import { choisirLigue, reessayerPrix, useArticles, useMarche } from '../marche.js';
import { courtId } from '../adresse.js';
import { nomObjet, useLang } from '../lang.jsx';
import Icone from './Icone.jsx';
import { LienMarche } from '../panels/marche/commun.jsx';
import { aChercher, adresseMarche, autresMonnaies, montant, prixEquipement, prixUnique } from '@core/marche.mjs';
import { nombre } from '@core/calc/fiche.mjs';
import { nomCase, TON } from '../panels/equipement/commun.js';

const GROUPES = [['enCours', 'Ligue en cours'], ['permanente', 'Ligues permanentes'], ['finie', 'Ligues terminées']];

export function ChoixLigue() {
  const { ligues, ligue } = useMarche();
  if (!ligues) return null;
  return (
    <select className="input choix-ligue" aria-label="Ligue du marché" value={ligue.id} onChange={(e) => choisirLigue(e.target.value)}>
      {GROUPES.map(([g, titre]) => (
        <optgroup key={g} label={titre}>
          {ligues.filter((l) => l.groupe === g).map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

export const ErreurPrix = () => <p className="muted">Les prix ne répondent pas pour le moment. <button className="lien" onClick={reessayerPrix}>Réessayer</button></p>;
const vide = (table) => !Object.keys(table.lignes).length;
export const heureDe = (lu) => new Date(lu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const Ninja = () => <a className="lien" href="https://poe.ninja/poe2/economy" target="_blank" rel="noreferrer">poe.ninja</a>;

/** Dans une liste d'Uniques : le prix seul, quand on le connaît. */
export function PrixCourt({ nameEn, baseEn }) {
  const { table } = useMarche();
  const p = prixUnique(table, nameEn, baseEn);
  return p && <span className="prix-court">{montant(p.divins, table.cours)}</span>;
}

/** « Copié » s'affiche un instant sur ce qui vient de l'être ; une copie refusée se dit aussi. */
function useCopie() {
  const [fait, setFait] = useState(null); // { texte, ok }
  useEffect(() => {
    if (!fait) return;
    const t = setTimeout(() => setFait(null), 4000);
    return () => clearTimeout(t);
  }, [fait]);
  const copier = (texte) => {
    const dire = (ok) => setFait({ texte, ok });
    if (!navigator.clipboard) return dire(false);
    navigator.clipboard.writeText(texte).then(() => dire(true), () => dire(false));
  };
  return [fait, copier];
}

function ACopier({ texte, precision, fait, copier }) {
  const lui = fait?.texte === texte && fait;
  return (
    <div className="a-copier">
      <span className="a-copier-texte" translate="no">{texte}</span>
      {precision && <span className="muted">{precision}</span>}
      <button className="btn small" aria-label={`Copier « ${texte} »`} onClick={() => copier(texte)}>{!lui ? 'Copier' : lui.ok ? 'Copié' : 'Copie impossible'}</button>
    </div>
  );
}

/** Le marché officiel n'ouvre pas une recherche déjà remplie : on y va avec le nom anglais dans le presse-papiers. */
export function MarcheOfficiel({ item, ligue, ids }) {
  const { nom, unique, affixes } = useMemo(() => aChercher(item, ids), [item, ids]);
  const [fait, copier] = useCopie();
  const adresse = adresseMarche(ligue);
  if (!adresse) return ligue && <p className="muted">Le marché officiel ne propose {ligue.groupe === 'finie' ? 'plus' : 'pas'} cette ligue.</p>;
  if (!nom) return null;
  return (
    <div className="marche-officiel">
      <h4>{unique ? 'Le trouver sur le marché officiel' : 'Chercher des objets semblables sur le marché officiel'}</h4>
      <ACopier texte={nom} fait={fait} copier={copier} />
      <a className="btn principal" href={adresse} target="_blank" rel="noreferrer" onClick={() => copier(nom)}>Copier le nom et ouvrir le marché</a>
      <p className="muted">Collez-le ensuite dans la barre de recherche du marché : elle attend le nom anglais. Il faut y être connecté.</p>
      {affixes.length > 0 && (
        <details>
          <summary>Ses affixes, à ajouter aux filtres ({affixes.length})</summary>
          {affixes.map((a) => <ACopier key={a.texte} texte={a.texte} precision={a.min ? `au moins ${nombre(a.min, a.min < 10 ? 1 : 0)}` : null} fait={fait} copier={copier} />)}
        </details>
      )}
    </div>
  );
}

/** Le prix d'un Unique : dans la monnaie où il se vend, dans les autres usuelles, et la liste entière si on la demande. */
function Prix({ p, table, finie }) {
  const autres = autresMonnaies(p.divins, table.cours);
  const usuelles = autres.filter((m) => m.usuelle);
  return (
    <>
      {usuelles.length > 0 && <p>Soit {usuelles.map((m) => m.texte).join(' ou ')}.</p>}
      <p className="muted">
        {finie ? 'Dernier prix connu, cette ligue est terminée. ' : ''}
        Prix donné par <Ninja /> à {heureDe(table.lu)}, d'après {p.peuSur ? `seulement ${p.annonces} annonce${p.annonces > 1 ? 's' : ''} : peu sûr.` : `${nombre(p.annonces)} annonces.`} Un exemplaire aux meilleures valeurs se vend plus cher.
      </p>
      {autres.length > usuelles.length && (
        <details>
          <summary>Dans toutes les monnaies</summary>
          <ul className="prix-monnaies">{autres.map((m) => <li key={m.id}>{m.texte}</li>)}</ul>
        </details>
      )}
    </>
  );
}

/** Un objet : son prix si c'est un Unique, et de quoi le trouver sur le marché officiel. */
export function PrixObjet({ item }) {
  const { ligue, table, ids, etat } = useMarche();
  const unique = item.rarity === 'UNIQUE';
  const p = unique ? prixUnique(table, item.nameEn, item.baseEn) : null;
  return (
    <section className="prix-objet" aria-label="Prix sur le marché">
      <div className="prix-tete">
        {!unique ? <span>Son prix dépend de ses affixes.</span>
          : p ? <span className="prix-valeur"><b>{montant(p.divins, table.cours)}</b></span>
            : etat === 'pret' ? <span>{vide(table) ? 'Personne ne publie les prix de cette ligue.' : 'Pas de prix connu dans cette ligue.'}</span>
              : etat === 'attente' ? <span className="muted" role="status">Lecture des prix…</span> : null}
        <ChoixLigue />
      </div>
      {unique && etat === 'erreur' && <ErreurPrix />}
      {p && <Prix p={p} table={table} finie={ligue?.groupe === 'finie'} />}
      <MarcheOfficiel key={item.nameEn || item.baseEn} item={item} ligue={ligue} ids={ids} />
    </section>
  );
}

/** Sur une fiche du wiki : son prix en une ligne, et le chemin vers le marché. voirPrix(id) */
export function PrixFiche({ rubrique, it, voirPrix }) {
  const id = courtId(it.id);
  return (
    <section className="prix-fiche" aria-label="Prix sur le marché">
      <p>{rubrique === 'bases' ? 'Son prix dépend de ses affixes.' : <PrixEnUneLigne id={id} unique={rubrique === 'uniques'} />}</p>
      <LienMarche className="btn" id={id} aller={voirPrix}><Icone nom="balance" taille={18} /> {rubrique === 'bases' ? 'Chercher sur le marché' : 'Voir sur le marché'}</LienMarche>
    </section>
  );
}
function PrixEnUneLigne({ id, unique }) {
  const { articles, cours, ligue, etat, etatBourse } = useArticles({ bourse: !unique });
  const siens = articles.filter((a) => a.famille === id && !a.secondaire && a.divins).sort((a, b) => a.divins - b.divins);
  if (!siens.length) {
    const ou = unique ? etat : etatBourse;
    return <span className="muted" role="status">{ou === 'attente' ? 'Lecture du prix…' : ou === 'erreur' ? 'Les prix ne répondent pas pour le moment.' : 'Pas de prix connu dans cette ligue.'}</span>;
  }
  const [min, max] = [siens[0], siens.at(-1)].map((a) => montant(a.divins, cours));
  return <><b className="prix-court">{min === max ? min : `De ${min} à ${max}`}</b>{siens.length > 1 && <span className="muted">{siens[0].niveau ? 'selon le niveau' : siens[0].precision ? 'selon la rareté' : ''}</span>}<span className="muted">{ligue.nom}</span></>;
}

/** Tout l'équipement : la somme des Uniques, et chacun d'eux. */
export function PrixEquipement({ data, build, slot, choisir }) {
  const { lang } = useLang();
  const { table, etat, ligue } = useMarche();
  const r = useMemo(() => prixEquipement(table, build.items), [table, build.items]);
  if (!r.objets.length && !r.autres) return null;
  const connus = r.objets.filter((x) => x.prix);
  return (
    <section className="apport-degats prix-equipement">
      <h3>Prix de l'équipement</h3>
      <ChoixLigue />
      {etat === 'erreur' && <ErreurPrix />}
      {etat === 'attente' && !table && <p className="muted" role="status">Lecture des prix…</p>}
      {table && r.objets.length > 0 && (vide(table) ? (
        <p className="muted">Personne ne publie les prix de cette ligue.{ligue.officiel ? ' Ouvrez un objet pour le chercher sur le marché officiel.' : ''}</p>
      ) : (
        <>
          {connus.length > 1 && <p className="apport-total"><b>{montant(r.divins, table.cours)}</b> pour vos {connus.length} Uniques</p>}
          <ol>
            {r.objets.map(({ slot: s, item, prix }) => (
              <li key={s}>
                <button className={s === slot ? 'on' : ''} aria-pressed={s === slot} onClick={() => choisir(s)}>
                  <span className="apport-nom"><span className={`rarete-${TON[item.rarity]}`}>{nomObjet(item, lang)}</span> <span className="muted">{nomCase(data, build, s)}</span></span>
                  <b>{prix ? montant(prix.divins, table.cours) : <span className="muted">prix inconnu</span>}</b>
                </button>
              </li>
            ))}
          </ol>
          {ligue.groupe === 'finie' && <p className="muted">Derniers prix connus : cette ligue est terminée.</p>}
        </>
      ))}
      {r.autres > 0 && <p className="muted">{r.objets.length ? (r.autres > 1 ? `Les ${r.autres} autres objets ne sont pas des Uniques` : "L'autre objet n'est pas un Unique") : "Aucun Unique équipé"} : {r.autres > 1 || !r.objets.length ? 'leur prix dépend de leurs affixes. Ouvrez-en un' : 'son prix dépend de ses affixes. Ouvrez-le'} pour chercher des objets semblables.</p>}
      <p className="muted prix-source">Prix donnés par <Ninja />{table && etat === 'pret' ? ` à ${heureDe(table.lu)}` : ''}.</p>
    </section>
  );
}
