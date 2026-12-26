// Prix du marché : celui d'un objet, celui de tout l'équipement, et la ligue où l'on regarde.
import { useMemo } from 'react';
import { choisirLigue, reessayerPrix, useMarche } from '../marche.js';
import { nomObjet, useLang } from '../lang.jsx';
import { environ, lienMarche, montant, prixEquipement, prixUnique } from '@core/marche.mjs';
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

const Erreur = () => <p className="muted">Les prix ne répondent pas pour le moment. <button className="lien" onClick={reessayerPrix}>Réessayer</button></p>;
const vide = (table) => !Object.keys(table.lignes).length;

/** Dans une liste d'Uniques : le prix seul, quand on le connaît. */
export function PrixCourt({ nameEn, baseEn }) {
  const { table } = useMarche();
  const p = prixUnique(table, nameEn, baseEn);
  return p && <span className="prix-court">{montant(p.divins, table.exaltes)}</span>;
}

/** Un objet : son prix si c'est un Unique, et la recherche toute prête sur le marché officiel. */
export function PrixObjet({ item }) {
  const { ligue, table, ids, etat } = useMarche();
  const unique = item.rarity === 'UNIQUE';
  const p = unique ? prixUnique(table, item.nameEn, item.baseEn) : null;
  const href = useMemo(() => (ligue && ids ? lienMarche(item, ligue, ids) : null), [item, ligue, ids]);
  const finie = ligue?.groupe === 'finie';
  return (
    <section className="prix-objet" aria-label="Prix sur le marché">
      <div className="prix-tete">
        {!unique ? <span>Son prix dépend de ses affixes.</span>
          : p ? <span className="prix-valeur"><b>{environ(p.divins, table.exaltes)}</b></span>
            : etat === 'pret' ? <span>{vide(table) ? 'Personne ne publie les prix de cette ligue.' : 'Pas de prix connu dans cette ligue.'}</span>
              : etat === 'attente' ? <span className="muted" role="status">Lecture des prix…</span> : null}
        <ChoixLigue />
      </div>
      {unique && etat === 'erreur' && <Erreur />}
      {p && (
        <p className="muted">
          {finie ? 'Dernier prix connu, cette ligue est terminée. ' : ''}
          {p.peuSur ? `Seulement ${p.annonces} annonce${p.annonces > 1 ? 's' : ''} : prix peu sûr. ` : `D'après ${nombre(p.annonces)} annonces. `}
          Un exemplaire aux meilleures valeurs se vend plus cher.
        </p>
      )}
      {href ? <a className="lien" href={href} target="_blank" rel="noreferrer">{unique ? 'Voir les annonces sur le marché officiel' : 'Chercher des objets semblables sur le marché officiel'}</a>
        : ligue && !ligue.officiel && <p className="muted">Le marché officiel ne propose {finie ? 'plus' : 'pas'} cette ligue.</p>}
    </section>
  );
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
      {etat === 'erreur' && <Erreur />}
      {etat === 'attente' && !table && <p className="muted" role="status">Lecture des prix…</p>}
      {table && r.objets.length > 0 && (vide(table) ? (
        <p className="muted">Personne ne publie les prix de cette ligue.{ligue.officiel ? ' Ouvrez un objet pour le chercher sur le marché officiel.' : ''}</p>
      ) : (
        <>
          {connus.length > 1 && <p className="apport-total"><b>{environ(r.divins, table.exaltes)}</b> pour vos {connus.length} Uniques</p>}
          <ol>
            {r.objets.map(({ slot: s, item, prix }) => (
              <li key={s}>
                <button className={s === slot ? 'on' : ''} aria-pressed={s === slot} onClick={() => choisir(s)}>
                  <span className="apport-nom"><span className={`rarete-${TON[item.rarity]}`}>{nomObjet(item, lang)}</span> <span className="muted">{nomCase(data, build, s)}</span></span>
                  <b>{prix ? montant(prix.divins, table.exaltes) : <span className="muted">prix inconnu</span>}</b>
                </button>
              </li>
            ))}
          </ol>
          {ligue.groupe === 'finie' && <p className="muted">Derniers prix connus : cette ligue est terminée.</p>}
        </>
      ))}
      {r.autres > 0 && <p className="muted">{r.objets.length ? (r.autres > 1 ? `Les ${r.autres} autres objets ne sont pas des Uniques` : "L'autre objet n'est pas un Unique") : "Aucun Unique équipé"} : {r.autres > 1 || !r.objets.length ? 'leur prix dépend de leurs affixes. Ouvrez-en un' : 'son prix dépend de ses affixes. Ouvrez-le'} pour chercher des objets semblables.</p>}
      <p className="muted prix-source">Estimations de <a className="lien" href="https://poe.ninja/poe2/economy" target="_blank" rel="noreferrer">poe.ninja</a>{table && etat === 'pret' ? `, lues à ${new Date(table.lu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}.</p>
    </section>
  );
}
