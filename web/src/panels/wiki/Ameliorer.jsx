// Wiki, « Uniques à améliorer » : la fiche d'un échange secret, celle d'un Unique à l'Enclume de Vérisium, et ce qu'en dit la fiche
// d'un Unique. Contenu : src/core/ameliorations.mjs.
import { ETATS, PORTER, ameliorationsDe, apercuForge, coutDe, insigneDe, marcheForge, objetDe, titreFacon } from '@core/ameliorations.mjs';
import { zoneDeCarte } from '@core/monde.mjs';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { Lk } from '../../components/Terms.jsx';
import { Puce } from '../../components/Obtention.jsx';
import { useLang } from '../../lang.jsx';
import { img } from '../../api.js';

const JOUEURS = <span className="muted"> (relevé par des joueurs)</span>;

/** Un objet de l'échange, en image ; cliquer ouvre sa fiche. */
function Objet({ x, voir, inconnu }) {
  if (inconnu) return <span className="echange-objet"><span className="echange-image mystere" aria-hidden="true">?</span><span>Résultat inconnu</span></span>;
  const contenu = <><span className="echange-image">{x.icone && <img src={img(x.icone)} alt="" />}</span><span className="nom-unique">{x.nom}</span></>;
  return x.id ? <button className="echange-objet" title="Voir sa fiche" onClick={() => voir('uniques', x.id)}>{contenu}</button> : <span className="echange-objet">{contenu}</span>;
}

/** Les réponses à lire d'abord : où aller, et si l'objet doit être équipé. */
function Reperes({ ou, porter, children }) {
  return (
    <dl className="reperes">
      <div><dt>Où</dt><dd>{ou}</dd></div>
      <div className="porter"><dt>Équipé ou dans l'inventaire ?</dt><dd><b>{PORTER[porter].mot}</b><span>{children}</span></dd></div>
    </dl>
  );
}

export function FicheFacon({ it, data, voir }) {
  const { lang } = useLang();
  const o = data.objets;
  const f = it.facon;
  const entrees = f.entrees.map((e) => objetDe(o, e, lang));
  const recu = f.donne && objetDe(o, f.donne, lang);
  const reste = recu?.id && entrees.some((e) => e.id === recu.id); // il change sans quitter vos mains
  const outil = f.artisanat && o.artisanat.get(f.artisanat);
  const gagne = !reste && recu?.id && data.items.uniques.find((u) => u.id === recu.id);
  const echange = f.genre === 'echange';
  const carte = zoneDeCarte(data.monde, f.carte);
  const nomCarte = f.carte && (f.carte[lang] || f.carte.fr);
  return (
    <>
      <div className="lib-where">{echange ? 'Échange secret' : 'Amélioration cachée'}{f.etat === 'sur' ? '' : `, ${ETATS[f.etat].mot.toLowerCase()}`}</div>
      <h2 className="lib-titre">{it.name}</h2>
      {(entrees.length > 0 || recu) && (
        <div className={`echange ${entrees.length > 2 ? 'beaucoup' : ''}`}>
          {entrees.length > 0 && <div className="echange-entrees">{entrees.map((x) => <Objet key={x.nom} x={x} voir={voir} />)}</div>}
          {!reste && (echange || recu) && (
            <>
              {entrees.length > 0 && <span className="echange-fleche" role="img" aria-label="contre">→</span>}
              <Objet x={recu} inconnu={!recu} voir={voir} />
            </>
          )}
        </div>
      )}
      {f.etat !== 'sur' ? <p className="lib-alerte"><Lk>{f.texte}</Lk></p> : (
        <>
          <Reperes ou={f.carte ? <>Carte {carte ? <button className="lien" title="Voir sa fiche" onClick={() => voir('zones', carte.id)}>{nomCarte}</button> : <b>{nomCarte}</b>}</> : <b>{f.lieu}</b>} porter={f.porter}><Lk>{f.precision}</Lk></Reperes>
          <section className="obtention">
            <h3>Étape par étape</h3>
            <ol className="etapes">{f.etapes.map((e) => <li key={e}><Lk>{e}</Lk></li>)}</ol>
            {outil && <div className="recette-puces"><Puce l={{ genre: 'artisanat', id: outil.id, nom: outil.nom[lang], icone: outil.icone }} voir={voir} /></div>}
            <h3>Ce que ça donne</h3>
            <p><Lk>{f.prend}</Lk></p>
            <p className="small muted">{f.source === 'studio' ? 'Annoncé par les notes de version du jeu.' : "Le jeu n'explique rien de tout cela : ces étapes ont été relevées par des joueurs."}</p>
          </section>
        </>
      )}
      {gagne && <ItemTooltip item={{ ...gagne, rarity: 'UNIQUE', implicitsFr: gagne.implicits, explicitsFr: gagne.explicits }} floating={false} showEn />}
    </>
  );
}

const Avant = ({ v }) => (v == null ? <span className="muted">aucune</span> : v);
/** Avant et après une étape de l'Enclume, ligne par ligne. */
function Changements({ v }) {
  const lignes = [...v.valeurs, ...(v.niveau ? [v.niveau] : [])];
  return (
    <>
      <table className="avant-apres">
        <thead><tr><td /><th scope="col">Avant</th><th scope="col">Après</th></tr></thead>
        <tbody>
          {lignes.map((x) => <tr key={x.nom}><th scope="row">{x.nom}</th><td><Avant v={x.avant} /></td><td><Avant v={x.apres} /></td></tr>)}
        </tbody>
      </table>
      {v.gagne.map((l) => <p key={l} className="gain">+ <Lk>{l}</Lk></p>)}
      {v.perd.map((l) => <p key={l} className="perte">− <Lk>{l}</Lk></p>)}
      {!v.valeurs.length && !v.gagne.length && <p className="muted">Ses propriétés ne changent pas.</p>}
    </>
  );
}

export function FicheForge({ it, data, voir }) {
  const { lang } = useLang();
  const o = data.objets;
  const deuxFois = it.etapes.length > 1;
  return (
    <>
      <div className="lib-where">{it.classFr}, à l'Enclume de Vérisium</div>
      <h2 className="lib-titre nom-unique">{it.name}</h2>
      {it.iconUrl && <div className="lib-image"><img src={img(it.iconUrl)} alt="" /></div>}
      <Reperes ou={<><b>Enclume de Vérisium</b> : Campement de la Clairière, Marcheroi ou Repaire</>} porter="inventaire">Vous posez l'objet dans la fenêtre de l'Enclume : inutile de l'équiper.</Reperes>
      <section className="obtention">
        <h3>Étape par étape</h3>
        <ol className="etapes">{marcheForge(o, it.etapes[0], lang).map((e) => <li key={e.texte}><Lk>{e.texte}</Lk>{e.joueurs && JOUEURS}</li>)}</ol>
        <p>L'objet reste le même Unique, avec ses modificateurs : seul son Type de base change.{deuxFois ? ' Il peut ensuite passer une deuxième fois, vers une base encore meilleure.' : ''}</p>
        <p className="small muted">Un objet corrompu, reflété ou sanctifié est refusé (relevé par des joueurs).</p>
      </section>
      {it.etapes.map((e, i) => {
        const { avant, versions } = apercuForge(o, it.id, e, lang);
        const insigne = coutDe(o, e, lang).find((c) => c.zone);
        const dejaDit = i > 0 && insigneDe(o, it.etapes[i - 1]) === insigneDe(o, e);
        return (
          <section key={e.de} className="obtention forge-etape">
            <h3>{deuxFois ? `${i + 1}. ` : ''}{avant} → {versions[0].nom}</h3>
            <div className="recette-puces">{coutDe(o, e, lang).map((c) => <Puce key={c.id} l={{ ...c, nombre: c.nombre.toLocaleString('fr-FR') }} />)}</div>
            {insigne && !dejaDit && <p className="small muted">L'insigne tombe dans les zones de niveau {insigne.zone} et plus, sur Styrn et parfois sur les Vestiges de Vérisium des Expéditions (relevé par des joueurs).</p>}
            {versions.length > 1 && <p>Le résultat est <b>l'une de ces {versions.length} versions</b>, tirée au hasard {JOUEURS} :</p>}
            {versions.map((v, k) => (versions.length > 1 ? <div key={v.id} className="forge-version"><h4>Version {k + 1}</h4><Changements v={v} /></div> : <Changements key={v.id} v={v} />))}
          </section>
        );
      })}
      <div className="row wrap" style={{ marginTop: 12, justifyContent: 'center' }}>
        <button className="btn small" onClick={() => voir('uniques', it.id)}>Voir la fiche de l'objet</button>
      </div>
    </>
  );
}

/** Dans la fiche d'un Unique : comment l'améliorer, avec un bouton vers les étapes. */
export function AmeliorerUnique({ data, id, voir, sansTitre }) {
  const { lang } = useLang();
  const o = data.objets;
  const a = ameliorationsDe(o, id);
  if (!a) return null;
  return (
    <section className="obtention">
      {!sansTitre && <h3>L'améliorer</h3>}
      <ul>
        {a.facons.map((f) => (
          <li key={f.id}>
            <p>{f.genre !== 'echange' ? `${titreFacon(o, f, lang)}.` : f.donne ? `En échange secret contre ${objetDe(o, f.donne, lang).nom}${f.etat === 'sur' ? '.' : " ; personne n'a encore trouvé où."}` : f.etat === 'inactif' ? "Un échange secret est prévu, mais le jeu ne l'a pas encore activé." : "En échange secret ; personne n'a encore trouvé où, ni contre quoi."}</p>
            <button className="btn small" onClick={() => voir('ameliorations', f.id)}>{f.etat === 'sur' ? 'Voir les étapes' : "Ce qu'on en sait"}</button>
          </li>
        ))}
        {a.forge && (
          <li>
            <p>À l'Enclume de Vérisium, sur un Type de base plus puissant{a.forge[0].savoir === 'acte3' ? ", dès l'Acte 3" : ', en fin de jeu'}.</p>
            <button className="btn small" onClick={() => voir('ameliorations', id)}>Voir les étapes et le coût</button>
          </li>
        )}
      </ul>
    </section>
  );
}

/** Ce qu'on lit avant de choisir un objet. */
export function AideAmeliorer({ data }) {
  const { lang } = useLang();
  const { sansFiche } = data.objets.ameliorations;
  return (
    <div className="lib-guide">
      <h3>Échanges secrets</h3>
      <p>Quelques Uniques s'échangent contre un autre, à un endroit caché d'une Carte. Chaque fiche donne la Carte, les étapes, et dit si l'objet doit être équipé ou seulement dans votre inventaire.</p>
      <h3>Enclume de Vérisium</h3>
      <p>Presque tous les Uniques peuvent y passer sur un Type de base plus puissant, dès l'Acte 3. L'objet se pose dans la fenêtre de l'Enclume : inutile de l'équiper.</p>
      <p>Les Uniques kalguuriens demandent une recette à trouver en fin de jeu, dans les zones souterraines des Grandes Expéditions. Ils donnent ensuite une version au hasard parmi trois ou quatre.</p>
      <p className="small muted">Le jeu a aussi une recette pour ces Uniques, que le wiki ne connaît pas encore : {sansFiche.map((x) => x[lang] || x.fr).join(', ')}.</p>
    </div>
  );
}
