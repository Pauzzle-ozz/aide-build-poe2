// Wiki, « Mon personnage » : une classe, une ascendance, une arme et un niveau (ceux du build ouvert, tant qu'on n'y touche pas), et tout ce
// qui leur va à ce moment du jeu : l'acte, les gemmes, l'équipement, les Uniques, les Talents. Règles : src/core/mon-personnage.mjs.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { armesAuChoix, basesPour, gemmesPour, moment, personnageChoisi, talentsPour, uniquesPour } from '@core/mon-personnage.mjs';
import { acteDe, zonesDeActe } from '@core/monde.mjs';
import { ACTES } from '@core/wiki-filtres.mjs';
import { courtId, MON_PERSONNAGE } from '../../adresse.js';
import Icone from '../../components/Icone.jsx';
import { useLang } from '../../lang.jsx';
import { useIsMobile } from '../../mobile.js';
import { isSandbox } from '../../sandbox.js';
import { articlesDe, nombreAvec } from '../../wiki.js';
import Entree, { LienWiki } from './Entree.jsx';
import { Recompenses, RecompensesFinDeJeu } from './Monde.jsx';

const CLE = 'aide-poe2-mon-personnage';
const ROMAINS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const lireChoix = () => {
  try {
    return JSON.parse(localStorage.getItem(CLE)) || {};
  } catch {
    return {};
  }
};

/** Le personnage du wiki, retenu d'une visite à l'autre : [personnage, changer(ce qui change), reprendre(le build ouvert)]. */
export function useMonPersonnage(data, build) {
  const [choix, setChoix] = useState(lireChoix);
  const perso = useMemo(() => personnageChoisi(data, build, choix), [data, build, choix]);
  const garder = useCallback((c) => {
    setChoix(c);
    try {
      localStorage.setItem(CLE, JSON.stringify(c));
    } catch {}
  }, []);
  // une autre classe a d'autres ascendances et d'autres armes : elles repartent de zéro
  const changer = useCallback((c) => garder(c.classe ? { niveau: choix.niveau, ...c } : { ...choix, ...c }), [choix, garder]);
  return [perso, changer, useCallback(() => garder({}), [garder])];
}

/** « Mercenaire, Légionnaire Serti, Arbalètes, niveau 84 » */
export function resumePersonnage(data, perso, lang) {
  const c = data.graph.classById[perso.classe];
  return [c.name, perso.ascendance && data.graph.ascById[perso.ascendance]?.name, data.objets.classes.get(perso.arme)?.nom[lang], `niveau ${perso.niveau}`].filter(Boolean).join(', ');
}

// ---------------------------------------------------------------- Le choix du personnage

function Portraits({ titre, liste, choisi, choisir }) {
  return (
    <div className="lib-classes" role="group" aria-label={titre}>
      {liste.map((x) => (
        <button key={x.id ?? 'aucune'} className={`lib-class ${choisi === x.id ? 'on' : ''}`} aria-pressed={choisi === x.id} onClick={() => choisir(x.id)}>
          <span className="portrait" style={x.image ? { backgroundImage: `url(/assets/${x.image})` } : undefined}>{x.image ? null : '✦'}</span>
          <span className="nm">{x.nom}</span>
        </button>
      ))}
    </div>
  );
}
const Liste = ({ titre, choisi, choisir, children }) => (
  <label className="perso-liste">
    <span>{titre}</span>
    <select className="input" value={choisi ?? ''} onChange={(e) => choisir(e.target.value || null)}>{children}</select>
  </label>
);

function Choix({ data, build, perso, changer, reprendre, nouveauBuild }) {
  const { lang } = useLang();
  const mobile = useIsMobile();
  const { graph } = data;
  const classes = graph.classes.map((c) => ({ id: c.id, nom: c.name, image: c.background?.image }));
  const ascendances = [...graph.classById[perso.classe].ascendancies.map((a) => ({ id: a.id, nom: a.name, image: a.background?.image })), { id: null, nom: 'Pas encore choisie' }];
  const armes = useMemo(() => armesAuChoix(data, perso.classe, lang), [data, perso.classe, lang]);
  const options = (l) => l.map((a) => <option key={a.id} value={a.id}>{a.nom}</option>);
  const versClasse = (classe) => changer({ classe });
  const versAscendance = (ascendance) => changer({ ascendance });
  return (
    <div className="perso-choix">
      <p className="perso-suit">
        {perso.suit ? <>{isSandbox(build) ? "D'après le bac à sable." : <>D'après votre build « {build.name} ».</>} Changez ce que vous voulez : votre build ne bouge pas.</> : (
          <>Vos choix, à part de votre build. <button className="btn small" onClick={reprendre}>Reprendre {isSandbox(build) ? 'le bac à sable' : `« ${build.name} »`}</button>{' '}
            <button className="btn small" onClick={() => nouveauBuild({ cls: perso.classe, ascendancy: perso.ascendance, level: perso.niveau })}>Créer un build avec ce personnage</button></>
        )}
      </p>
      {mobile ? (
        <>
          <Liste titre="Classe" choisi={perso.classe} choisir={versClasse}>{classes.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}</Liste>
          <Liste titre="Ascendance" choisi={perso.ascendance} choisir={versAscendance}>{ascendances.map((a) => <option key={a.id ?? ''} value={a.id ?? ''}>{a.nom}</option>)}</Liste>
        </>
      ) : (
        <>
          <Portraits titre="Classe" liste={classes} choisi={perso.classe} choisir={versClasse} />
          <Portraits titre="Ascendance" liste={ascendances} choisi={perso.ascendance} choisir={versAscendance} />
        </>
      )}
      <Liste titre="Arme" choisi={perso.arme} choisir={(arme) => changer({ arme })}>
        <optgroup label="Celles de la classe">{options(armes.filter((a) => a.sienne))}</optgroup>
        <optgroup label="Les autres">{options(armes.filter((a) => !a.sienne))}</optgroup>
      </Liste>
      <Route niveau={perso.niveau} changer={(niveau) => changer({ niveau })} />
    </div>
  );
}

/** Le chemin du jeu, acte par acte, et le niveau du personnage. */
function Route({ niveau, changer }) {
  const mobile = useIsMobile();
  const ici = moment(niveau);
  const borner = (n) => changer(Math.min(100, Math.max(1, n)));
  return (
    <div className="route">
      <ol className="route-actes">
        {ACTES.map((a, i) => (
          <li key={a.id} className={a.de <= niveau ? 'passe' : ''}>
            <button aria-current={a.id === ici.id ? 'step' : undefined} aria-label={a.texte} onClick={() => a.id !== ici.id && changer(a.de)}>
              <span className="route-point" aria-hidden="true" />
              <span className="route-nom">{i < 6 ? `${mobile ? '' : 'Acte '}${ROMAINS[i]}` : 'Cartes'}</span>
              <span className="route-niveaux">{a.a === Infinity ? `${a.de} +` : `${a.de}-${a.a}`}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="gemme-niveau">
        <button className="btn carre" aria-label="Un niveau de moins" disabled={niveau <= 1} onClick={() => borner(niveau - 1)}>−</button>
        <label>
          <span>Niveau du personnage <b>{niveau}</b></span>
          <input type="range" min={1} max={100} value={niveau} onChange={(e) => borner(Number(e.target.value))} />
        </label>
        <button className="btn carre" aria-label="Un niveau de plus" disabled={niveau >= 100} onClick={() => borner(niveau + 1)}>+</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Ce qui lui va

const Partie = ({ titre, note, bouton, children }) => (
  <section className="perso-partie">
    <div className="wiki-groupe-tete"><h2>{titre}</h2>{bouton}</div>
    {note && <p className="muted">{note}</p>}
    {children}
  </section>
);

/** Des articles du wiki ; au-delà de `max`, un bouton montre les autres. liste : [{ it, niveau?, points? }] */
function Articles({ rubrique, liste, max = 9, niveau, data, build, ouvrir }) {
  const [tout, setTout] = useState(false);
  const vus = tout || liste.length <= max + 1 ? liste : liste.slice(0, max);
  return (
    <>
      <div className={`lib-grid ${rubrique}`}>
        {vus.map((x) => <Entree key={x.it.id} rubrique={rubrique} it={x.it} data={data} build={build} points={x.points} note={x.niveau > niveau ? `au niveau ${x.niveau}` : undefined} ouvrir={ouvrir} />)}
      </div>
      {vus.length < liste.length && <button className="btn small" onClick={() => setTout(true)}>Voir les {liste.length - vus.length} autres</button>}
    </>
  );
}

function CetActe({ perso, acte, data, build, ouvrir, montrer }) {
  const { lang } = useLang();
  const m = data.monde;
  if (!m) return null;
  const zones = acte.numero ? zonesDeActe(m, acte.numero) : [];
  const epreuves = zones.filter((z) => (m.mecaniquesDeZone.get(z.id) || []).some((x) => x.famille === 'epreuve'));
  const nom = acte.numero ? acteDe(m, acte.numero).nom[lang] : 'Les Cartes';
  const versZones = acte.numero ? <LienWiki className="btn small" rubrique="zones" id={`acte-${acte.numero}`} ouvrir={ouvrir}>Tout l'acte</LienWiki> : <LienWiki className="btn small" rubrique="zones" ouvrir={ouvrir}>Toutes les Cartes</LienWiki>;
  return (
    <Partie titre={nom} bouton={versZones}>
      <dl className="reperes perso-reperes">
        <div><dt>Zones</dt><dd>{acte.numero ? `Niveaux ${acte.de} à ${acte.a}` : 'Palier 1 (niveau 65) à Palier 16 (niveau 80)'}</dd></div>
        <div><dt>Résistances élémentaires, au niveau {perso.niveau}</dt><dd>{acte.penalite ? `Baissées de ${Math.abs(acte.penalite)} % par le jeu` : 'Pas encore de baisse'}</dd></div>
        {epreuves.length > 0 && <div><dt>Épreuve d'Ascendance</dt><dd>{epreuves.map((z) => <button key={z.id} className="lien" onClick={() => ouvrir('zones', z.id)}>{z.nom[lang]}, niveau {z.niveau}</button>)}</dd></div>}
      </dl>
      {acte.numero ? <Recompenses titre="À ne pas rater avant d'en partir" zones={zones} ouZone data={data} build={build} montrer={montrer} voir={ouvrir} />
        : <section className="obtention"><h3>À ne pas rater</h3><RecompensesFinDeJeu data={data} build={build} montrer={montrer} voir={ouvrir} /></section>}
    </Partie>
  );
}

function Gemmes({ perso, acte, data, ouvrir, chercherDans, ...p }) {
  const g = useMemo(() => gemmesPour(data, perso), [data, perso]);
  return (
    <Partie
      titre="Gemmes à graver"
      note={`${g.possibles} aptitudes sur ${g.total} sont à votre portée au niveau ${perso.niveau}, avec cette arme et la famille de gemmes de la classe.`}
      bouton={<button className="btn small" onClick={() => chercherDans('gemmes', '', { niveau: { a: perso.niveau } }, perso.classe)}>Toutes les gemmes</button>}
    >
      {g.arrivent.length ? <><h3>{acte.numero ? 'Elles arrivent dans cet acte' : 'Elles arrivent avec les Cartes'}</h3><Articles rubrique="gemmes" liste={g.arrivent} niveau={perso.niveau} data={data} ouvrir={ouvrir} {...p} /></>
        : <p>Rien de nouveau {acte.numero ? 'dans cet acte' : 'dans les Cartes'} : vous pouvez déjà graver les {g.possibles}.</p>}
      <p className="muted">
        Soutiens : jusqu'au Palier {g.palierSoutien.palier}.{' '}
        {g.soutienSuivant && `Les Gemmes de soutien brutes de niveau ${g.soutienSuivant.palier} tombent dans les zones de niveau ${g.soutienSuivant.niveau} et plus.`}
      </p>
    </Partie>
  );
}

/** Le jeu nomme « Flacon » les deux sortes de flacons, et n'a pas de nom pour ce que tient la seconde main. */
const NOMS_CASES = { seconde: 'Seconde main', LifeFlask: 'Flacon de vie', ManaFlask: 'Flacon de mana' };
function Equipement({ perso, data, build, ouvrir, chercherDans }) {
  const { lang } = useLang();
  const o = data.objets;
  const cases = useMemo(() => basesPour(data, perso), [data, perso]);
  const articles = articlesDe(data, lang, 'bases');
  const article = (b) => articles.get(courtId(b.id))?.it;
  const nomDe = (c) => NOMS_CASES[c.id] || o.classes.get(c.classes[0]).singulier[lang];
  const arme = o.classes.get(perso.arme).nom[lang];
  return (
    <Partie titre={`Équipement au niveau ${perso.niveau}`} note="Les meilleures bases que vous pouvez porter, d'après les attributs de la classe, et la prochaine à guetter. Une base n'est qu'un départ : ce sont ses affixes qui font un bon objet.">
      <ul className="perso-cases">
        {cases.map((c) => (
          <li key={c.id}>
            <h3>{nomDe(c)}</h3>
            {c.bases.map(article).filter(Boolean).map((it) => <Entree key={it.id} rubrique="bases" it={it} data={data} build={build} ouvrir={ouvrir} />)}
            {c.suivante && <p className="muted">Au niveau {c.suivante.niveauRequis} : <button className="lien" onClick={() => ouvrir('bases', courtId(c.suivante.id))}>{c.suivante.nom[lang]}</button></p>}
          </li>
        ))}
      </ul>
      <div className="row wrap">
        <button className="btn small" onClick={() => chercherDans('bases', '', { type: perso.arme, niveau: { a: perso.niveau } }, 'all')}>{arme} jusqu'au niveau {perso.niveau}</button>
        <button className="btn small" onClick={() => chercherDans('affixes', '', { type: perso.arme })}>Affixes de cette arme</button>
      </div>
    </Partie>
  );
}

function Uniques({ perso, acte, data, chercherDans, ...p }) {
  const liste = useMemo(() => uniquesPour(data, perso), [data, perso]);
  return (
    <Partie
      titre={acte.numero ? 'Uniques à porter dès cet acte' : 'Uniques à porter dans les Cartes'}
      note="Ceux qui vont à l'arme et aux attributs de la classe. Un Unique se trouve presque toujours au hasard : gardez ceux qui tombent."
      bouton={<button className="btn small" onClick={() => chercherDans('uniques', '', { niveau: { a: perso.niveau } }, perso.classe)}>Jusqu'au niveau {perso.niveau}</button>}
    >
      {liste.length ? <Articles rubrique="uniques" liste={liste} niveau={perso.niveau} data={data} {...p} /> : <p>Aucun ne se porte à partir de ce moment du jeu.</p>}
    </Partie>
  );
}

function Talents({ perso, data, changer, chercherDans, ...p }) {
  const { lang } = useLang();
  const t = useMemo(() => talentsPour(data, perso, lang), [data, perso, lang]);
  const c = data.graph.classById[perso.classe];
  const asc = perso.ascendance && data.graph.ascById[perso.ascendance];
  const grille = { data, niveau: perso.niveau, rubrique: 'passifs', ...p };
  return (
    <Partie titre="Talents" bouton={<button className="btn small" onClick={() => chercherDans('passifs', '', { type: 'notable' }, perso.classe)}>Tous les Talents éminents</button>}>
      {asc ? (
        <>
          <h3>Ascendance : {asc.name}</h3>
          <Articles {...grille} liste={t.ascendance.map((it) => ({ it }))} />
          <LienWiki className="btn small" rubrique="ascendances" id={asc.id} ouvrir={p.ouvrir}>Voir l'ascendance en entier</LienWiki>
        </>
      ) : (
        <>
          <h3>Son ascendance reste à choisir</h3>
          <div className="lib-grid ascendances">
            {c.ascendancies.map((a) => articlesDe(data, lang, 'ascendances').get(a.id)?.it).filter(Boolean).map((it) => <Entree key={it.id} rubrique="ascendances" it={it} data={data} build={p.build} ouvrir={p.ouvrir} />)}
          </div>
        </>
      )}
      {t.arme.length > 0 && <><h3>Talents éminents qui parlent de cette arme</h3><Articles {...grille} liste={t.arme} /></>}
      <h3>Les plus proches du départ de la classe</h3>
      <Articles {...grille} liste={t.proches} />
    </Partie>
  );
}

const RUBRIQUES_ACTE = [['gemmes', 'Gemmes'], ['bases', 'Bases'], ['uniques', 'Uniques'], ['augmentations', 'Augmentations']];
function ToutLActe({ acte, data, chercherDans }) {
  const { lang } = useLang();
  const nombres = useMemo(() => RUBRIQUES_ACTE.map(([r, nom]) => ({ r, nom, n: nombreAvec(data, lang, r, { niveau: acte.id }) })).filter((x) => x.n), [data, lang, acte.id]);
  return (
    <Partie titre={acte.numero ? 'Tout ce qui arrive dans cet acte' : 'Tout ce qui arrive avec les Cartes'} note="Pour toutes les classes et toutes les armes, d'après le niveau que chaque objet demande.">
      <div className="row wrap">
        {nombres.map((x) => <button key={x.r} className="btn" onClick={() => chercherDans(x.r, '', { niveau: acte.id })}>{x.nom} <span className="muted">{x.n}</span></button>)}
      </div>
    </Partie>
  );
}

// ---------------------------------------------------------------- La page

let hauteur = 0; // où l'on en était : on y revient en quittant une fiche

/** ouvrir(rubrique, id, retour) ; chercherDans(rubrique, q, choix, classe) ; perso, changer, reprendre : useMonPersonnage */
export default function MonPersonnage({ data, build, perso, changer, reprendre, ouvrir, chercherDans, montrer, nouveauBuild }) {
  const page = useRef(null);
  const acte = moment(perso.niveau);
  const versFiche = useCallback((rubrique, id = null) => ouvrir(rubrique, id, id == null ? null : { rubrique: MON_PERSONNAGE.mot, id: null, nom: MON_PERSONNAGE.nom }), [ouvrir]);
  useLayoutEffect(() => {
    const corps = page.current.closest('.page-corps');
    corps.scrollTop = hauteur;
    return () => { hauteur = corps.scrollTop; };
  }, []);
  useEffect(() => { hauteur = 0; }, [perso.classe]);
  const p = { perso, acte, data, build, ouvrir: versFiche, chercherDans };
  return (
    <div className="mon-personnage" ref={page}>
      <Choix data={data} build={build} perso={perso} changer={changer} reprendre={reprendre} nouveauBuild={nouveauBuild} />
      <CetActe {...p} montrer={montrer} />
      <Gemmes {...p} key={`g ${acte.id}`} />
      <Equipement {...p} />
      <Uniques {...p} key={`u ${acte.id}`} />
      <Talents {...p} />
      <ToutLActe {...p} />
    </div>
  );
}

/** Sur l'accueil du wiki : le personnage tel qu'il est, et ce que la page lui apporte. */
export function VersMonPersonnage({ data, perso, ouvrir }) {
  const { lang } = useLang();
  const image = (perso.ascendance && data.graph.ascById[perso.ascendance]?.background?.image) || data.graph.classById[perso.classe].background?.image;
  return (
    <LienWiki rubrique={MON_PERSONNAGE.mot} ouvrir={ouvrir} className="wiki-perso">
      {image && <img className="portrait-liste" src={`/assets/${image}`} alt="" />}
      <span>
        <span className="nom">{MON_PERSONNAGE.nom}</span>
        <span className="qui">{resumePersonnage(data, perso, lang)}</span>
        <span className="texte">{MON_PERSONNAGE.texte}</span>
      </span>
      <Icone nom="deplier" taille={20} />
    </LienWiki>
  );
}
