// Wiki : fiches des zones et des actes, des mécaniques, des classes et des ascendances, des monnaies. Contenu : src/core/monde.mjs.
import { useState } from 'react';
import { objetDe, titreFacon } from '@core/ameliorations.mjs';
import { FAMILLES_MECANIQUES, acteDe, gagne, genreDeZone, niveauDeZone, pointsDeCampagne, recompenses, zoneDeCarte, zonesDeActe } from '@core/monde.mjs';
import { img } from '../../api.js';
import Icone from '../../components/Icone.jsx';
import { NonOfficiel } from '../../components/NonOfficiel.jsx';
import { Puce, useObtention } from '../../components/Obtention.jsx';
import PassiveIcon from '../../components/PassiveIcon.jsx';
import { Lk } from '../../components/Terms.jsx';
import { ArtisanatTooltip } from '../../components/Tooltips.jsx';
import { rubriqueParMot } from '../../adresse.js';
import { classFamilies, obtainable } from '../../gem-classes.js';
import { useLang } from '../../lang.jsx';
import { CLASS_WEAPONS, groupTitle, mainAttrs } from '../../library-sections.js';
import { articlesDe } from '../../wiki.js';
import { BienLUtiliser } from './AmeliorerObjet.jsx';
import { PontAscendance } from './Ponts.jsx';

const ATTRIBUTS = { str: 'Force', dex: 'Dextérité', int: 'Intelligence' };
const puceObjet = (genre, x, lang) => ({ genre, id: x.id, nom: x.nom[lang] || x.nom.fr, icone: x.icone });
/** Nom d'une mécanique : le sien, ou celui de son premier terme au glossaire. */
const nomMecanique = (data, lang, id) => articlesDe(data, lang, 'mecaniques').get(id)?.it;

/** Une définition du glossaire ; un clic sur un mot souligné ouvre la sienne. */
export function Definition({ html, voir }) {
  return (
    <div
      className="kw-def"
      onClick={(ev) => {
        const k = ev.target.closest?.('.kw')?.dataset?.k;
        if (k) voir('glossaire', k);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function Titre({ it }) {
  const { L } = useLang();
  return (
    <>
      <h2 className="lib-titre">{it.name}</h2>
      {it.nameEn && it.nameEn !== it.name && <p className="lib-autre-nom">{L.other} : {it.nameEn}</p>}
    </>
  );
}

/** Des objets en rang ; au-delà de `max`, un bouton montre les autres. */
function Puces({ liste, voir, max = 12, className = '' }) {
  const [tout, setTout] = useState(false);
  const vus = tout || liste.length <= max + 2 ? liste : liste.slice(0, max);
  return (
    <div className={`recette-puces ${className}`}>
      {vus.map((l) => <Puce key={`${l.genre} ${l.id}`} l={l} voir={voir} />)}
      {vus.length < liste.length && <button className="btn small" onClick={() => setTout(true)}>Voir les {liste.length - vus.length} autres</button>}
    </div>
  );
}

// ---------------------------------------------------------------- Récompenses permanentes

/** Une récompense permanente : ce qu'elle donne, puis comment l'avoir. zone : où, quand la fiche n'est pas celle de la zone. */
function Recompense({ r, data, build, montrer, voir, zone }) {
  const { lang } = useLang();
  const n = r.passif && data.tree.nodes[r.passif];
  return (
    <li className="recompense">
      <span className="recompense-image">{n ? <PassiveIcon node={n} graph={data.graph} build={build} sprites={data.sprites} taille={40} /> : <Icone nom="plus" taille={24} />}</span>
      <div>
        {r.choix && <p className="muted">Une seule des {r.effets.length}, à choisir :</p>}
        {r.effets.map((e, i) => <p key={e} className="recompense-gain">{r.choix && i > 0 && <span className="muted">ou </span>}<Lk>{e}</Lk></p>)}
        {r.faire && <p>{r.faire}</p>}
        {zone && <button className="lien" onClick={() => voir('zones', zone.id)}>{zone.nom[lang]}</button>}
        {n && montrer && <button className="lien" onClick={() => montrer([n.id])}>Voir dans l'arbre</button>}
      </div>
    </li>
  );
}

export function Recompenses({ zones, titre, ouZone, ...p }) {
  const { lang } = useLang();
  const { data } = p;
  const liste = zones.flatMap((z) => recompenses(data.monde, data.tree.nodes, z.id, lang).map((r, i) => ({ z, r, cle: `${z.id} ${i}` })));
  if (!liste.length) return null;
  return (
    <section className="obtention">
      {titre && <h3>{titre}</h3>}
      <ul className="recompenses">{liste.map(({ z, r, cle }) => <Recompense key={cle} r={r} zone={ouZone ? z : null} {...p} />)}</ul>
    </section>
  );
}

/** Les Bénédictions qui ne se gagnent qu'après la campagne. */
export function RecompensesFinDeJeu({ data, ...p }) {
  return (
    <>
      <p>Trois Bénédictions s'obtiennent par les quêtes des Journaux de bord d'Expédition :</p>
      <ul className="recompenses">
        {data.monde.finDeJeu.passifs.map((id) => {
          const n = data.tree.nodes[id];
          return <Recompense key={id} r={{ passif: id, effets: n.stats, faire: `${n.name}.` }} data={data} {...p} />;
        })}
      </ul>
    </>
  );
}

/** Avant de choisir une zone : tout ce qui améliore le personnage pour toujours. */
export function AideZones({ data, build, voir, montrer }) {
  const { lang } = useLang();
  const m = data.monde;
  if (!m) return <p className="empty">Choisissez un élément.</p>;
  const { total } = pointsDeCampagne(m);
  const max = data.tree.points.weaponSet;
  const p = { data, build, voir, montrer };
  return (
    <div className="lib-guide">
      <h3>À ne pas rater pendant la campagne</h3>
      <p>Ces récompenses améliorent votre personnage pour toujours. La plupart sont hors du chemin : vérifiez chaque acte avant de le quitter.</p>
      {m.actes.map((a) => <Recompenses key={a.id} titre={a.nom[lang]} zones={zonesDeActe(m, a.id)} ouZone {...p} />)}
      <h3>En fin de jeu</h3>
      <RecompensesFinDeJeu {...p} />
      <p className="small muted">La campagne donne {total} des {max} Points de Talent d'Ensemble d'armes. Des deux derniers, l'un vient d'une Expédition de fin de jeu ; les fichiers du jeu rattachent l'autre à la pêche, sans dire comment l'obtenir.</p>
    </div>
  );
}

// ---------------------------------------------------------------- Actes et zones

export function FicheActe({ it, voir, ...p }) {
  const { lang } = useLang();
  const { data } = p;
  const m = data.monde;
  const zones = zonesDeActe(m, it.acte.id);
  const quetes = m.quetes.filter((q) => q.acte === it.acte.id);
  return (
    <>
      <div className="lib-where">Campagne</div>
      <Titre it={it} />
      <p className="ambiance">{it.description}</p>
      <Recompenses titre="À ne pas rater" zones={zones} ouZone voir={voir} {...p} />
      <section className="obtention">
        <h3>Ses {zones.length} zones</h3>
        <ul className="liste-zones">
          {zones.map((z) => (
            <li key={z.id}><button onClick={() => voir('zones', z.id)}><span>{z.nom[lang]}</span><span className="muted">{z.ville ? 'Ville' : `Niveau ${niveauDeZone(z)}`}</span></button></li>
          ))}
        </ul>
      </section>
      <Quetes quetes={quetes} />
    </>
  );
}

function Quetes({ quetes }) {
  const { lang } = useLang();
  if (!quetes.length) return null;
  return (
    <details className="compatibles">
      <summary>{quetes.length > 1 ? 'Quêtes' : 'Quête'} <span className="muted">{quetes.length}</span></summary>
      <ul className="quetes">
        {quetes.map((q) => (
          <li key={q.id}>
            <b>{q.nom[lang]}</b> <span className="muted">{q.genre === 'principale' ? 'quête principale' : 'quête secondaire'}</span>
            {q.fin && <p>{q.fin[lang]}</p>}
          </li>
        ))}
      </ul>
    </details>
  );
}

const TITRES_GAINS = { uniques: 'Uniques', gemmes: 'Gemmes', artisanat: 'Artisanat', augmentations: 'Augmentations', bases: 'Bases' };
/** Ce que donnent des sources (data/obtention.json), par genre d'objet. */
function Gains({ data, sources, titre, voir }) {
  const { lang } = useLang();
  useObtention(data.objets);
  const groupes = gagne(data, sources, lang);
  if (!groupes.length) return null;
  return (
    <section className="obtention">
      <h3>{titre}</h3>
      {groupes.map((g) => (
        <div key={g.genre} className="gains">
          {groupes.length > 1 && <h4>{TITRES_GAINS[g.genre]}</h4>}
          <Puces liste={g.objets} voir={voir} className={g.genre} />
          {g.joueurs && <p className="small muted">En partie relevé par des joueurs : le jeu ne l'écrit pas.</p>}
        </div>
      ))}
    </section>
  );
}

/** Les échanges secrets qui se font dans cette Carte. */
const echangesDe = (data, z) => data.objets.ameliorations?.facons.filter((f) => zoneDeCarte(data.monde, f.carte) === z) || [];

export function FicheZone({ it, data, build, voir, montrer }) {
  const { lang } = useLang();
  const m = data.monde;
  const z = it.zone;
  const niveau = niveauDeZone(z);
  const mecaniques = (m.mecaniquesDeZone.get(z.id) || []).map((x) => nomMecanique(data, lang, x.id)).filter(Boolean);
  const boss = [...new Set((z.boss || []).map((b) => b[lang]))];
  const lieux = (z.lieux || []).filter((l) => l.texte || !boss.includes(l.nom[lang]));
  const vers = (z.vers || []).map((id) => m.zones.get(id)).filter(Boolean);
  return (
    <>
      <div className="lib-where">
        {z.acte ? <button className="lien" onClick={() => voir('zones', `acte-${z.acte}`)}>{acteDe(m, z.acte).nom[lang]}</button> : genreDeZone(m, z, lang)}
        {z.ville ? ', ville' : niveau ? `, niveau ${niveau}` : ''}{z.passage && !z.ville ? ', avec un point de passage' : ''}
      </div>
      <Titre it={it} />
      {it.description && <p className="ambiance">{it.description}</p>}
      <Recompenses titre="À ne pas rater" zones={[z]} data={data} build={build} montrer={montrer} voir={voir} />
      {echangesDe(data, z).map((f) => (
        <section key={f.id} className="obtention">
          <h3>Un échange secret se cache ici</h3>
          <p>{f.donne ? `Il donne ${objetDe(data.objets, f.donne, lang).nom}.` : titreFacon(data.objets, f, lang)}</p>
          <button className="btn small" onClick={() => voir('ameliorations', f.id)}>Voir les étapes</button>
        </section>
      ))}
      {(boss.length > 0 || z.aide || vers.length > 0) && (
        <dl className="reperes">
          {boss.length > 0 && <div><dt>Boss</dt>{boss.map((b) => <dd key={b}>{b}</dd>)}</div>}
          {z.aide && <div><dt>Pour y entrer</dt><dd><Lk>{z.aide[lang]}</Lk></dd></div>}
          {vers.length > 0 && (
            <div>
              <dt>Mène à</dt>
              <dd className="zones-voisines">{vers.map((v) => <button key={v.id} className="lien" onClick={() => voir('zones', v.id)}>{v.nom[lang]}</button>)}</dd>
            </div>
          )}
        </dl>
      )}
      {mecaniques.length > 0 && (
        <section className="obtention">
          <h3>{mecaniques.length > 1 ? 'Mécaniques liées' : 'Mécanique liée'}</h3>
          <Puces liste={mecaniques.map((x) => ({ genre: 'mecaniques', id: x.id, nom: x.name, icone: x.iconUrl }))} voir={voir} />
        </section>
      )}
      <Gains data={data} sources={z.sources} titre="Ce qu'on y trouve de particulier" voir={voir} />
      {lieux.length > 0 && (
        <details className="compatibles" open={lieux.length <= 4}>
          <summary>{lieux.length > 1 ? 'Lieux marqués sur la carte' : 'Lieu marqué sur la carte'} <span className="muted">{lieux.length}</span></summary>
          <ul className="quetes">{lieux.map((l, i) => <li key={i}><b>{l.nom[lang]}</b>{l.texte && <p>{l.texte[lang]}</p>}</li>)}</ul>
        </details>
      )}
      <Quetes quetes={m.quetesDe.get(z.id) || []} />
    </>
  );
}

// ---------------------------------------------------------------- Mécaniques

export function FicheMecanique({ it, data, build, voir, montrer }) {
  const { lang } = useLang();
  const m = data.monde;
  const x = it.mecanique;
  const mots = data.glossary.entries;
  const principal = !x.nom && mots[x.termes[0]] ? x.termes[0] : null;
  const termes = x.termes.filter((t) => t !== principal && mots[t]);
  const contenus = (x.contenus || []).map((c) => ({ id: c, ...m.contenus[c] })).filter((c) => c.nom);
  const zones = [...new Set((x.zones || []).map((z) => m.zones.get(z)).filter(Boolean))];
  const monnaies = (x.monnaies || []).map((id) => {
    const o = m.monnaies.get(id);
    if (o) return puceObjet('artisanat', o, lang);
    const a = data.objets.artisanat.get(id);
    return a && puceObjet('artisanat', a, lang);
  }).filter(Boolean);
  return (
    <>
      <div className="lib-where">{FAMILLES_MECANIQUES.find(([f]) => f === x.famille)[1]}</div>
      {it.iconUrl && <div className="lib-image"><img className="artisanat" src={img(it.iconUrl)} alt="" /></div>}
      <Titre it={it} />
      {principal && (
        <>
          <Definition html={mots[principal].d} voir={voir} />
          <NonOfficiel maison={mots[principal].maison} anglais={mots[principal].frManquant} />
        </>
      )}
      {termes.length > 0 && (
        <details className="compatibles" open={!principal}>
          <summary>{principal ? 'Mots du jeu qui vont avec' : 'Ce que le jeu en dit'} <span className="muted">{termes.length}</span></summary>
          <ul className="quetes">{termes.map((t) => <li key={t}><b>{mots[t].t}</b><Definition html={mots[t].d} voir={voir} /></li>)}</ul>
        </details>
      )}
      {monnaies.length > 0 && (
        <section className="obtention">
          <h3>Ses objets</h3>
          <Puces liste={monnaies} voir={voir} />
        </section>
      )}
      <Gains data={data} sources={x.sources} titre="Ce qu'on y gagne" voir={voir} />
      {x.fin === 'passifs' && (
        <section className="obtention">
          <h3>Récompenses permanentes</h3>
          <ul className="recompenses">
            {m.finDeJeu.passifs.map((id) => <Recompense key={id} r={{ passif: id, effets: data.tree.nodes[id].stats, faire: `${data.tree.nodes[id].name}.` }} data={data} build={build} montrer={montrer} voir={voir} />)}
          </ul>
        </section>
      )}
      {zones.length > 0 && (
        <section className="obtention">
          <h3>Ses lieux</h3>
          <ul className="liste-zones">
            {zones.map((z) => <li key={z.id}><button onClick={() => voir('zones', z.id)}><span>{z.nom[lang]}</span><span className="muted">{z.boss?.length ? z.boss.map((b) => b[lang]).join(' ; ') : genreDeZone(m, z, lang)}</span></button></li>)}
          </ul>
        </section>
      )}
      {contenus.length > 0 && (
        <details className="compatibles">
          <summary>Sur l'Atlas, les Cartes peuvent l'annoncer <span className="muted">{contenus.length}</span></summary>
          <ul className="quetes">{contenus.map((c) => <li key={c.id}><b>{c.nom[lang]}</b>{c.texte && <p><Lk>{c.texte[lang]}</Lk></p>}</li>)}</ul>
        </details>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Monnaies

export function FicheMonnaie({ it, sec, data, voir, prix }) {
  const { lang } = useLang();
  const m = data.monde;
  const x = it.monnaie;
  const mecaniques = (m.mecaniquesDeMonnaie.get(x.id) || []).map((y) => nomMecanique(data, lang, y.id)).filter(Boolean);
  const conditions = [
    x.paliers && `Du Palier ${x.paliers[0]} au Palier ${x.paliers[1]}.`,
    x.niveaux && `Du niveau ${x.niveaux[0]} au niveau ${x.niveaux[1]}.`,
    x.niveau > 1 && `Tombe dans les zones de niveau ${x.niveau} et plus.`,
  ].filter(Boolean);
  const texte = [x.texte?.[lang], x.usage?.[lang]].filter(Boolean).join('\n');
  return (
    <>
      <div className="lib-where">{sec?.title}</div>
      {it.iconUrl && <div className="lib-image"><img className="artisanat" src={img(it.iconUrl)} alt="" /></div>}
      <ArtisanatTooltip objet={{ ...it, description: texte }} conditions={conditions} />
      {x.ambiance && <p className="ambiance">{x.ambiance[lang]}</p>}
      {prix}
      <BienLUtiliser objet={x} />
      {mecaniques.length > 0 && (
        <section className="obtention">
          <h3>À quoi il se rattache</h3>
          <Puces liste={mecaniques.map((y) => ({ genre: 'mecaniques', id: y.id, nom: y.name, icone: y.iconUrl }))} voir={voir} />
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Classes et ascendances

const Portrait = ({ image }) => image && <div className="lib-image classe"><img src={`/assets/${image}`} alt="" /></div>;

/** Une ascendance, avec son portrait ; cliquer ouvre sa fiche. */
const PuceClasse = ({ x, id, voir }) => (
  <button className="recette-puce" onClick={() => voir('ascendances', id)}>
    {x.background && <img className="puce-portrait" src={`/assets/${x.background.image}`} alt="" loading="lazy" />}<span>{x.name}</span>
  </button>
);

export function FicheClasse({ it, voir, chercherDans, ...ctx }) {
  const { data } = ctx;
  const c = data.graph.classById[it.id];
  const attributs = mainAttrs(c).map((a) => ATTRIBUTS[a]);
  const noms = new Map(data.items.bases.map((b) => [b.itemClass, b]));
  const { weapons, offhand } = CLASS_WEAPONS[c.id] || { weapons: [], offhand: [] };
  const familles = classFamilies(data.gems).get(c.id) || [];
  return (
    <>
      <div className="lib-where">Classe</div>
      <Portrait image={it.portrait} />
      <Titre it={it} />
      {it.description && <p className="ambiance">{it.description}</p>}
      <dl className="reperes">
        <div><dt>{attributs.length > 1 ? 'Attributs principaux' : 'Attribut principal'}</dt><dd>{attributs.join(' et ')}</dd></div>
        {weapons.length > 0 && <div><dt>Ses armes</dt><dd>{[...weapons, ...offhand].filter((w) => noms.has(w)).map((w) => groupTitle(noms.get(w), w)).join(', ')}</dd></div>}
      </dl>
      <p className="small muted note-classe">Un repère, pas une règle : chaque classe peut porter toutes les armes et utiliser toutes les gemmes.</p>
      <section className="obtention">
        <h3>Ses ascendances</h3>
        <div className="recette-puces">{c.ascendancies.map((a) => <PuceClasse key={a.id} x={a} id={a.id} voir={voir} />)}</div>
      </section>
      <div className="row wrap suites">
        {familles.length > 0 && <button className="btn small" onClick={() => chercherDans('gemmes', '', undefined, c.id)}>Ses gemmes</button>}
        <button className="btn small" onClick={() => chercherDans('passifs', '', undefined, c.id)}>Les Talents près de son départ</button>
        <button className="btn small" onClick={() => chercherDans('uniques', '', undefined, c.id)}>Les Uniques qui lui vont</button>
        <button className="btn small" onClick={() => ctx.nouveauBuild({ cls: c.id })}>Créer un build avec cette classe</button>
      </div>
    </>
  );
}

/** Pourquoi pas de « Voir dans l'arbre » pour l'ascendance d'une autre classe. */
export const HorsArbre = ({ data, build }) => (
  <p className="small muted hors-arbre">L'arbre du build ouvert ne montre que les ascendances de sa classe : {data.graph.classById[build.class]?.name}.</p>
);

export function FicheAscendance({ it, voir, sec, chercherDans, ...ctx }) {
  const { data, build, montrer } = ctx;
  const { lang } = useLang();
  const c = data.graph.classById[it.classe];
  const siens = data.graph.talentsAscendance(it.id);
  const parNom = (a, b) => a.name.localeCompare(b.name, lang);
  const eminents = siens.filter((n) => n.type === 'notable').sort(parNom);
  const mineurs = [...new Map(siens.filter((n) => n.type !== 'notable' && n.stats.length).map((n) => [`${n.name}|${n.stats.join()}`, n])).values()].sort(parNom);
  const gemmes = data.gems.filter((g) => g.grantedBy === it.id && obtainable(g)).sort(parNom);
  const soeurs = c.ascendancies.filter((a) => a.id !== it.id);
  const depart = c.ascendancies.find((a) => a.id === it.id)?.startNode;
  const lignes = (l) => l.map((n) => (
    <li key={n.id}>
      <button onClick={() => voir('passifs', n.id)}>
        <PassiveIcon node={n} graph={data.graph} build={build} sprites={data.sprites} taille={38} />
        <span><b>{n.name}</b>{(n.stats.length ? n.stats : (n.variants || n.options || []).map((v) => v.name)).map((s, i) => <span key={i} className="talent-effet">{s}</span>)}</span>
      </button>
    </li>
  ));
  return (
    <>
      <div className="lib-where">Ascendance de la classe <button className="lien" onClick={() => voir('ascendances', c.id)}>{c.name}</button></div>
      <Portrait image={it.portrait} />
      <Titre it={it} />
      {it.description && <p className="ambiance">{it.description}</p>}
      {c.id === build.class && <div className="row wrap suites"><button className="btn small" onClick={() => montrer([depart, ...eminents.map((n) => n.id)].filter(Boolean), { zoom: 0.12, ensemble: true })}>Voir dans l'arbre</button></div>}
      <PontAscendance {...ctx} id={it.id} />
      {gemmes.length > 0 && (
        <section className="obtention">
          <h3>{gemmes.length > 1 ? "Gemmes qu'elle octroie" : "Gemme qu'elle octroie"}</h3>
          <Puces liste={gemmes.map((g) => ({ genre: 'gemmes', id: g.id, nom: g.name, icone: g.iconUrl }))} voir={voir} />
        </section>
      )}
      <section className="obtention">
        <h3>Ses Talents éminents</h3>
        <ul className="talents">{lignes(eminents)}</ul>
      </section>
      {mineurs.length > 0 && (
        <details className="compatibles">
          <summary>Ses Talents mineurs <span className="muted">{mineurs.length}</span></summary>
          <ul className="talents">{lignes(mineurs)}</ul>
        </details>
      )}
      {soeurs.length > 0 && (
        <section className="obtention">
          <h3>{soeurs.length > 1 ? 'Les autres choix de cette classe' : "L'autre choix de cette classe"}</h3>
          <div className="recette-puces">{soeurs.map((a) => <PuceClasse key={a.id} x={a} id={a.id} voir={voir} />)}</div>
        </section>
      )}
    </>
  );
}

/** D'une fiche du glossaire : la mécanique qui porte ce mot, et les rubriques qui le contiennent. trouves : [{ id: rubrique, resultats }]. */
export function AussiDansLeWiki({ data, terme, nom, trouves, voir, chercherDans }) {
  const { lang } = useLang();
  const mecaniques = (data.monde?.mecaniquesDeTerme.get(terme) || []).map((x) => nomMecanique(data, lang, x.id)).filter(Boolean);
  if (!mecaniques.length && !trouves.length) return null;
  return (
    <section className="obtention">
      <h3>Dans le wiki</h3>
      {mecaniques.length > 0 && <Puces liste={mecaniques.map((y) => ({ genre: 'mecaniques', id: y.id, nom: y.name, icone: y.iconUrl }))} voir={voir} />}
      {trouves.length > 0 && (
        <div className="row wrap">
          {trouves.map((r) => <button key={r.id} className="btn small" onClick={() => chercherDans(r.id, nom)}>{rubriqueParMot.get(r.id).nom} <span className="muted">{r.resultats.length}</span></button>)}
        </div>
      )}
    </section>
  );
}
