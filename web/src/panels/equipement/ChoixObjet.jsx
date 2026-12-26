// Que mettre dans une case : les bases qui conviennent au personnage, les objets uniques, et une recherche dans tout ce
// qui va dans cette case. Choisir une base équipe l'objet tout de suite, on lui ajoute ses affixes ensuite.
import { PrixCourt } from '../../components/Marche.jsx';
import { useMemo, useState } from 'react';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { useHoverCard } from '../../components/HoverCard.jsx';
import { EffetObjet } from '../../components/Ecarts.jsx';
import { TeteSous } from '../../tel/retour.jsx';
import { useIsMobile } from '../../mobile.js';
import { SANDBOX_ID } from '../../adresse.js';
import { pressable } from '../../a11y.js';
import { useCalcul } from '../../calcul.js';
import { useEnsemble } from '../../ensemble.js';
import { ensembleDuSlot, slotEnsemble } from '@core/build-model.mjs';
import { nomObjet, useLang } from '../../lang.jsx';
import { img } from '../../api.js';
import { norm } from '@core/text.mjs';
import { RESISTANCES_FICHE } from '@core/calc/fiche.mjs';
import { aChercher, armesDesAptitudes, basesConseillees, classesAvecPrincipale, deuxMains, nouvelObjet, vaDans } from '@core/items-editeur.mjs';
import { CLASS_WEAPONS, classDefences } from '../../library-sections.js';
import { chasseDuSlot, CLASSE_JOYAU, estSlotJoyau, refusJoyau } from '@core/joyaux.mjs';
import { estSlotEcuyer, placeEcuyer } from '@core/ecuyer.mjs';
import { bord, nomCase, permisDe, porteur } from './commun.js';

const UNIQUES_VUS = 12;
const LISTE_MAX = 120;

/** Classes d'objets à proposer dans une case d'arme : celles des aptitudes du build, sinon celles de la classe (l'Écuyer n'en a pas). */
function classesVoulues(data, build, slot) {
  if (!/^Weapon/.test(placeEcuyer(slot))) return null;
  const imposees = classesAvecPrincipale(data.objets, build, slot, permisDe(data, build));
  if (imposees) return imposees;
  const aptitudes = armesDesAptitudes(data.objets, build, data.gemsById, slot);
  if (aptitudes || build.id === SANDBOX_ID || estSlotEcuyer(slot)) return aptitudes; // bac à sable sans aptitude : toutes les armes
  const armes = CLASS_WEAPONS[build.class];
  const liste = /^Weapon 2/.test(slot) ? armes?.offhand : armes?.weapons;
  return liste?.length ? liste : null;
}

/** Ce qui va dans une case : (ligne de data.items) => vrai. Pour une Châsse de Joyau, selon ses règles. */
function accepte(data, build, slot) {
  const o = data.objets;
  if (!estSlotJoyau(slot)) {
    const va = vaDans(o, build, slot, permisDe(data, build));
    return (it) => va(o.bases.get(it.explicits ? o.uniques.get(it.id).base : it.id), !!it.explicits);
  }
  const chasse = chasseDuSlot(build, data, slot) || { genre: 'arbre' };
  return (it) => it.itemClass === CLASSE_JOYAU && !refusJoyau(o, chasse, it.explicits ? { baseId: o.uniques.get(it.id).base, uniqueId: it.id, rarity: 'UNIQUE' } : { baseId: it.id, rarity: 'RARE' });
}

/** Une base ou un unique dans une liste ; sa carte s'ouvre au survol, ou par « Voir » au doigt. */
function Ligne({ it, choisir, hc, mobile }) {
  const unique = !!it.explicits;
  const carte = { ...it, rarity: unique ? 'UNIQUE' : 'NORMAL' };
  const versions = it.variantes?.length > 1 && `${it.variantes.length} versions`;
  const detail = it.itemClass === CLASSE_JOYAU
    ? (unique ? [it.base, versions || it.explicits[0]] : [it.properties[0] || 'Agit sur tout le personnage'])
    : [it.requirements?.[0], unique ? it.base : it.octroi || it.properties[0] || it.implicits[0], versions];
  return (
    <div
      className="result"
      {...pressable(() => { hc.close(); choisir(it); })}
      onMouseEnter={(e) => hc.show(it.id, carte, bord(e), e.clientY, { dock: 'left', el: e.currentTarget })}
      onMouseMove={(e) => hc.follow(it.id, bord(e), e.clientY)}
      onMouseLeave={hc.hide}
    >
      {it.iconUrl && <img className="thumb" src={img(it.iconUrl)} alt="" loading="lazy" />}
      <div className="grow">
        <div className={unique ? 'title rarete-unique' : 'title'}>{it.name}</div>
        <div className="sub">{detail.filter(Boolean).join(', ')}</div>
      </div>
      {unique && <PrixCourt nameEn={it.nameEn} baseEn={it.baseEn} />}
      {mobile && (
        <button className="btn small info-btn" aria-label={`Voir la carte de ${it.name}`} onClick={(e) => { e.stopPropagation(); hc.open(it.id, carte); }}>Voir</button>
      )}
    </div>
  );
}

/** Carte de la ligne survolée, avec ce que l'objet changerait. */
function Carte({ hc, data, build, slot, specDeBase }) {
  if (!hc.card) return null;
  const it = hc.card.payload;
  const base = data.objets.bases.get(it.id);
  const spec = base ? specDeBase(base) : { uniqueId: it.id };
  const note = base ? null : it.variantes?.length > 1 ? (it.plusieursVersions ? 'Calculé avec une partie de ses versions : vous les choisirez ensuite.' : 'Calculé avec sa première version.') : null;
  return <ItemTooltip key={hc.card.key} item={it} x={hc.card.x} y={hc.card.y} card={hc.cardProps} effet={<EffetObjet build={build} slot={slot} spec={spec} note={note} />} />;
}

const parNiveau = (a, b) => (b.level || 1) - (a.level || 1) || a.name.localeCompare(b.name, 'fr');
const correspond = (n) => (it) => norm([it.name, it.nameEn, it.base, it.classFr, ...(it.implicits || []), ...(it.explicits || [])].join(' ')).includes(n);

/** Recherche et type d'objet, communs aux deux listes. */
function Filtres({ q, setQ, classe, setClasse, classes, texte }) {
  return (
    <div className="choix-filtres">
      <input className="input" type="search" aria-label={texte} placeholder={texte} value={q} onChange={(e) => setQ(e.target.value)} />
      {classes.length > 1 && (
        <select className="input" aria-label="Type d'objet" value={classe} onChange={(e) => setClasse(e.target.value)}>
          <option value="">Tous les types</option>
          {classes.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
        </select>
      )}
    </div>
  );
}
const classesDe = (liste) => [...new Map(liste.map((b) => [b.itemClass, b.classPluralFr || b.classFr])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr'));

/** Bases d'une liste : celles du niveau de celui qui les porte d'abord, les autres après. */
function Bases({ liste, niveau, lui, ...ligne }) {
  const [tout, setTout] = useState(false);
  const la = liste.filter((b) => b.level <= niveau).sort(parNiveau);
  const apres = liste.filter((b) => b.level > niveau).sort((a, b) => -parNiveau(a, b));
  const vues = (l) => (tout ? l : l.slice(0, LISTE_MAX));
  return (
    <>
      {la.length > 0 && <div className="choix-grille">{vues(la).map((it) => <Ligne key={it.id} it={it} {...ligne} />)}</div>}
      {apres.length > 0 && (
        <>
          <h4>Plus tard, à un niveau plus haut que le {lui ? 'sien' : 'vôtre'} ({niveau})</h4>
          <div className="choix-grille">{vues(apres).map((it) => <Ligne key={it.id} it={it} {...ligne} />)}</div>
        </>
      )}
      {!tout && (la.length > LISTE_MAX || apres.length > LISTE_MAX) && <button className="btn small ghost" onClick={() => setTout(true)}>Voir toute la liste</button>}
    </>
  );
}

/** Liste de bases pour changer celle d'un objet. */
export function ListeBases({ data, build, slot, classe: classe0, sauf, choisir, specDeBase }) {
  const hc = useHoverCard();
  const mobile = useIsMobile();
  const [q, setQ] = useState('');
  const [classe, setClasse] = useState(classe0 || '');
  const toutes = useMemo(() => data.items.bases.filter((b) => b.id !== sauf && accepte(data, build, slot)(b)), [data, slot, sauf]);
  const n = norm(q);
  const liste = toutes.filter((b) => (!classe || b.itemClass === classe) && (n ? correspond(n)(b) : !data.objets.bases.get(b.id).runeforgee));
  return (
    <>
      <Filtres q={q} setQ={setQ} classe={classe} setClasse={setClasse} classes={classesDe(toutes)} texte="Rechercher une base" />
      {liste.length ? <Bases liste={liste} {...porteur(null, build, slot, 1)} choisir={choisir} hc={hc} mobile={mobile} /> : <p className="empty">Aucune base ne correspond.</p>}
      <Carte hc={hc} data={data} build={build} slot={slot} specDeBase={specDeBase} />
    </>
  );
}

const NOM_FAMILLE = { IncreasedLife: 'Vie maximale', MovementVelocity: 'Vitesse de déplacement', ...Object.fromEntries(RESISTANCES_FICHE.map((l) => [`${l.element}Resistance`, l.libelle])) };

/**
 * @param equiper (operation, { fabrique }) => équipe l'objet choisi ; fabrique : c'est une base à garnir d'affixes
 * @param annuler retour à l'objet actuel, ou null si la case est vide
 */
export default function ChoixObjet({ data, build, slot, doOps, equiper, annuler, retour, mobile }) {
  const o = data.objets;
  const calcul = useCalcul();
  const { ensemble } = useEnsemble();
  const { lang } = useLang();
  const hc = useHoverCard();
  const [q, setQ] = useState('');
  const [classe, setClasse] = useState('');
  const [tousUniques, setTousUniques] = useState(false);
  const [toutesBases, setToutesBases] = useState(false);
  const [versions, setVersions] = useState(null); // unique à plusieurs versions : on choisit la sienne
  const { niveau, lui } = porteur(null, build, slot, ensemble);
  const joyau = estSlotJoyau(slot);
  const libre = build.id === SANDBOX_ID; // bac à sable : on essaie ce qu'on veut, même ce que le personnage ne peut pas porter

  const ici = useMemo(() => {
    const va = accepte(data, build, slot);
    return { bases: data.items.bases.filter(va), uniques: data.items.uniques.filter(va) };
  }, [data, build.items, slot]);
  const { conseillees, chercher, classes, attributs } = useMemo(() => {
    // joyaux : huit bases seulement, on les montre toutes
    if (joyau) return { conseillees: ici.bases, chercher: [], classes: null, attributs: null };
    const { stats } = porteur(calcul, build, slot, ensemble);
    const cls = data.tree.classes.find((c) => c.id === build.class);
    const options = { va: vaDans(o, build, slot, permisDe(data, build)), niveau, stats, classes: classesVoulues(data, build, slot), defenses: cls && !libre && !lui ? classDefences(cls) : null, ...(libre ? { libre, max: 24 } : {}) };
    let liste = basesConseillees(o, slot, options);
    if (!liste.length) liste = basesConseillees(o, slot, { ...options, defenses: null });
    const ligne = new Map(ici.bases.map((b) => [b.id, b]));
    return { conseillees: liste.map((b) => ligne.get(b.id)).filter(Boolean), chercher: liste[0] ? aChercher(o, liste[0], { niveau, stats }) : [], classes: options.classes, attributs: stats };
  }, [o, data, build, slot, calcul, niveau, ici, joyau, ensemble]);
  const prise = deuxMains(o, build, slot, permisDe(data, build));
  // case d'arme vide : reprendre celle d'un autre ensemble, verrouillée à tous comme en jeu
  const autre = ensembleDuSlot(slot) > 0 && !build.items[slot] && !prise ? [1, 2, 3].map((n) => slotEnsemble(slot, n)).find((s) => build.items[s]) : null;

  const prendreBase = (b) => equiper({ item: nouvelObjet(o.bases.get(b.id), { niveau }) }, { fabrique: true });
  const prendreUnique = (u) => (u.variantes?.length > 1 && !u.plusieursVersions ? setVersions(u) : equiper({ unique: u.id }));
  const ligne = { hc, mobile };
  const n = norm(q);
  const cherche = !!(n || classe);
  const filtre = (it) => (!classe || it.itemClass === classe) && (!n || correspond(n)(it));
  const bases = ici.bases.filter((b) => filtre(b) && (n || !o.bases.get(b.id).runeforgee));
  const uniques = ici.uniques.filter(filtre);
  // sans recherche, les armes que le personnage utilise passent devant
  const voulu = (u) => (cherche || !classes || classes.includes(u.itemClass) ? 1 : 0);
  const uniquesLa = uniques.filter((u) => (u.level || 1) <= niveau).sort((a, b) => voulu(b) - voulu(a) || parNiveau(a, b));
  const uniquesApres = uniques.filter((u) => (u.level || 1) > niveau).sort((a, b) => -parNiveau(a, b));
  const listeUniques = cherche || tousUniques ? [...uniquesLa, ...uniquesApres] : (uniquesLa.length ? uniquesLa : uniquesApres).slice(0, UNIQUES_VUS);

  return (
    <div className="choix-objet" data-bord="">
      {mobile && <TeteSous mot={annuler ? 'Votre objet' : 'Équipement'} revenir={annuler || retour} />}
      <div className="objet-cote-tete">
        <h2>{nomCase(data, build, slot)}{annuler ? (joyau ? ' : changer de joyau' : " : changer d'objet") : ''}</h2>
        {annuler && !mobile && <button className="btn small ghost" onClick={annuler}>Annuler</button>}
      </div>
      {versions ? (
        <>
          <p>« {versions.name} » existe en plusieurs versions. Laquelle avez-vous ?</p>
          <div className="result-list">
            {versions.variantes.map((v, i) => <div key={i} className="result" {...pressable(() => equiper({ unique: versions.id, variante: i + 1 }))}><div className="title">{v}</div></div>)}
          </div>
          <button className="btn small ghost" onClick={() => setVersions(null)}>Choisir un autre objet</button>
        </>
      ) : (
        <>
          {lui && placeEcuyer(slot) === 'Weapon 1' && <p className="choix-note">Votre Écuyer manie uniquement des Armes martiales de Mêlée, sauf les Talismans.</p>}
          {prise && <p className="choix-note">{prise.name} se tient à deux mains : cette case reste vide tant qu'elle est équipée.</p>}
          {autre && !cherche && (
            <button className="btn choix-meme" onClick={() => doOps({ op: 'lockWeapon', slot: autre })}>Garder « {nomObjet(build.items[autre], lang)} », comme avec le n°{ensembleDuSlot(autre)}</button>
          )}
          {!prise && !cherche && chercher.length > 0 && (
            <p>
              À chercher d'abord ici :{' '}
              {chercher.map((x, i) => <span key={x.groupe}>{i > 0 && ', '}<b>{NOM_FAMILLE[x.groupe]}</b>{x.manque ? ` (il manque ${x.manque} %)` : ''}</span>)}.
            </p>
          )}
          <Filtres q={q} setQ={setQ} classe={classe} setClasse={setClasse} classes={classesDe(ici.bases)} texte={joyau ? 'Rechercher un joyau ou un effet' : 'Rechercher un objet ou un effet'} />
          {!cherche && conseillees.length > 0 && (
            <section>
              <h3>{joyau ? 'Fabriquer un joyau' : 'Fabriquer un objet'}</h3>
              <p className="muted">
                {joyau
                  ? "Un joyau « perdu dans le temps » renforce les passifs attribués autour de sa Châsse ; les autres agissent sur tout le personnage. Vous ajoutez ensuite les affixes."
                  : libre
                    ? `Les meilleures bases de chaque type au niveau ${niveau}, sans tenir compte des attributs. Choisissez-en une, puis ses affixes : l'outil dira comment la fabriquer.`
                    : `Choisies pour ${lui ? 'le niveau de votre Écuyer' : 'votre niveau'} (${niveau})${attributs ? ` et ${lui ? 'ses' : 'vos'} attributs (Force ${attributs.Str}, Dextérité ${attributs.Dex}, Intelligence ${attributs.Int})` : ''}. Vous ajoutez ensuite les affixes.`}
              </p>
              <div className="choix-grille">{conseillees.map((it) => <Ligne key={it.id} it={it} choisir={prendreBase} {...ligne} />)}</div>
            </section>
          )}
          {listeUniques.length > 0 && (
            <section>
              <h3>{joyau ? 'Joyaux uniques' : 'Objets uniques'} {cherche && <span className="muted">{listeUniques.length}</span>}</h3>
              <div className="choix-grille">{listeUniques.map((it) => <Ligne key={it.id} it={it} choisir={prendreUnique} {...ligne} />)}</div>
              {listeUniques.length < uniques.length && <button className="btn small ghost" onClick={() => setTousUniques(true)}>Voir les {uniques.length} objets uniques de cette case</button>}
            </section>
          )}
          {(cherche || toutesBases) && bases.length > 0 && (
            <section>
              <h3>{cherche ? 'Bases' : 'Toutes les bases'} <span className="muted">{bases.length}</span></h3>
              <Bases liste={bases} niveau={niveau} lui={lui} choisir={prendreBase} {...ligne} />
            </section>
          )}
          {!cherche && !toutesBases && bases.length > conseillees.length && <button className="btn" onClick={() => setToutesBases(true)}>Voir les {bases.length} bases de cette case</button>}
          {cherche && !bases.length && !listeUniques.length && <p className="empty">Rien ne correspond dans cette case. Essayez un autre mot.</p>}
        </>
      )}
      <Carte hc={hc} data={data} build={build} slot={slot} specDeBase={(b) => nouvelObjet(b, { niveau })} />
    </div>
  );
}
