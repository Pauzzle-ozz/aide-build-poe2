// Page « Vos étapes » d'un build évolutif : le chemin de l'Acte 1 à la fin de jeu. Chaque étape dit ce qui change depuis celle
// d'avant (passifs, gemmes, équipement), ce que les quêtes donnent d'ici là, et vos conseils. Règles : src/core/etapes.mjs.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ETAPES_MAX, etapesDe, passage, resumeEtapes, vueEtape, zonesEntre } from '@core/etapes.mjs';
import { nomDePage } from '../adresse.js';
import { useActionsBuild } from '../actions-build.js';
import ChampNombre from '../components/ChampNombre.jsx';
import { useDialog } from '../components/Dialog.jsx';
import { useHoverCard } from '../components/HoverCard.jsx';
import Icone from '../components/Icone.jsx';
import Markdown from '../components/Markdown.jsx';
import Page from '../components/Page.jsx';
import { Carte, Gemmes, Objets, Passifs, pluriel } from './Passage.jsx';
import { Recompenses } from './wiki/Monde.jsx';

/** « 12 passifs à prendre, 2 gemmes, 4 objets » */
function resumer({ prendre, ascendance, rendre, gemmes: g, objets }) {
  const nGemmes = g.plus.length + g.moins.length + g.montent.length + g.soutiens.plus.length + g.soutiens.moins.length;
  return [
    prendre.length > 0 && `${pluriel(prendre.length, 'passif')} à prendre`,
    ascendance.length > 0 && `${ascendance.length} d'ascendance`,
    rendre.length > 0 && `${rendre.length} à rendre`,
    nGemmes > 0 && pluriel(nGemmes, 'changement de gemmes', 'changements de gemmes'),
    objets.length > 0 && pluriel(objets.length, 'objet'),
  ].filter(Boolean).join(', ');
}

export default function EtapesPanel({ data, build, doOps, montrer, voirFiche, voirObjet, aller, showToast, setBuild, refreshList }) {
  const { graph } = data;
  const dialog = useDialog();
  const hc = useHoverCard();
  const actions = useActionsBuild({ build, setBuild, refreshList, showToast, doOps });
  const etapes = useMemo(() => {
    const l = etapesDe(build);
    const r = resumeEtapes(build);
    return l.map((e, i) => {
      const vue = vueEtape(build, e.id);
      return { ...e, commencee: r[i].commencee, avant: l[i - 1] || null, vueAvant: l[i - 1] && { ...build, ...l[i - 1].contenu }, vue, p: passage(graph, build, l[i - 1] || null, e), pris: graph.pointsUsed(vue).passive, points: graph.pointsAvailable(vue).passive };
    });
  }, [build, graph]);
  // l'étape ouverte est dépliée ; en ouvrir une autre la déplie, et l'amène à l'écran
  const [deplies, setDeplies] = useState(() => new Set([build.etape]));
  const corps = useRef(null);
  const premiere = useRef(true);
  useEffect(() => {
    if (premiere.current) return void (premiere.current = false);
    setDeplies(new Set([build.etape]));
    requestAnimationFrame(() => corps.current?.querySelector('[data-ouverte]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }, [build.etape]);
  const basculer = (id) => setDeplies((s) => {
    const n = new Set(s);
    if (!n.delete(id)) n.add(id);
    return n;
  });

  const ouvrir = (e) => (e.ouverte ? true : doOps({ op: 'openStage', etape: e.id }));
  const voirArbre = useCallback(async (e, ids) => (await ouvrir(e)) && montrer(ids, { ensemble: ids.length > 1 && 'cadre', duree: 15000 }), [doOps, montrer]);
  const preparer = async (e) => {
    const avant = etapes.slice(0, etapes.indexOf(e));
    const ecraser = avant.every((x) => x.commencee);
    if (ecraser && !(await dialog.confirm(`Refaire les étapes d'avant à partir de « ${e.nom} » ?`, { title: 'Préparer les étapes', okLabel: 'Refaire', danger: true, detail: `Ce que contiennent ${avant.map((x) => x.nom).join(', ')} sera remplacé. « Annuler », en haut, permet encore d'y revenir.` }))) return;
    const r = await doOps({ op: 'prepareStages', depuis: e.id, ecraser });
    const faites = r?.results?.[0]?.preparees || [];
    if (faites.length) showToast(`${faites.length > 1 ? `${faites.length} étapes préparées` : 'Une étape préparée'} à partir de « ${e.nom} ». C'est un point de départ : ajustez-les.`);
  };

  // la dernière étape remplie, quand il en reste à commencer avant elle : l'outil peut les préparer
  const source = etapes.findLast((e) => e.commencee);
  const aPreparer = source ? etapes.slice(0, etapes.indexOf(source)).filter((e) => !e.commencee) : [];
  const p = { data, build, hc, voirArbre, voirFiche, voirObjet: async (e, slot) => (await ouvrir(e)) && voirObjet(slot), montrer };
  return (
    <Page titre={nomDePage('etapes', build.id)} className="etapes-page">
      <div ref={corps}>
        <p className="etapes-intro">
          Un seul build, de l'Acte 1 à la fin de jeu. Chaque étape a son arbre, ses gemmes et son équipement : l'étape ouverte est celle que montrent toutes les pages. Une étape à commencer reprend celle d'avant.
        </p>
        {!source && <p className="etapes-conseil">Remplissez l'Acte 1 et avancez étape par étape. Ou commencez par « {etapes.at(-1).nom} » : l'outil saura préparer celles d'avant à partir d'elle.</p>}
        {aPreparer.length > 0 && (
          <div className="etapes-conseil">
            <p>{aPreparer.length > 1 ? `${aPreparer.length} étapes sont à commencer` : `« ${aPreparer[0].nom} » est à commencer`} avant « {source.nom} ». L'outil peut y mettre ce que vous aurez déjà à ce niveau : les Talents les plus proches, les gemmes et les bases que vous pourrez porter.</p>
            <button className="btn principal" onClick={() => preparer(source)}>{aPreparer.length > 1 ? 'Préparer ces étapes' : 'Préparer cette étape'}</button>
          </div>
        )}
        <ol className="parcours">
          {etapes.map((e) => (
            <Etape key={e.id} e={e} deplie={deplies.has(e.id)} basculer={() => basculer(e.id)} ouvrir={() => ouvrir(e)} preparer={() => preparer(e)} seule={etapes.length < 2} dialog={dialog} doOps={doOps} actions={actions} aller={aller} {...p} />
          ))}
        </ol>
        {etapes.length < ETAPES_MAX && <Ajouter doOps={doOps} showToast={showToast} />}
      </div>
      <Carte hc={hc} data={data} />
    </Page>
  );
}

function Etape({ e, deplie, basculer, ouvrir, preparer, seule, dialog, doOps, actions, aller, ...p }) {
  const resume = e.commencee ? resumer(e.p) || 'Rien ne change' : e.avant ? `À commencer : reprend « ${e.avant.nom} »` : 'À commencer';
  const renommer = async () => {
    const nom = await dialog.prompt("Nom de l'étape :", e.nom, { title: "Renommer l'étape", okLabel: 'Renommer' });
    if (nom && nom !== e.nom) doOps({ op: 'updateStage', etape: e.id, nom });
  };
  const repartir = async () => {
    if (await dialog.confirm(`Repartir de « ${e.avant.nom} » pour « ${e.nom} » ?`, { title: "Repartir de l'étape d'avant", okLabel: 'Repartir', danger: true, detail: `L'arbre, les gemmes et l'équipement de « ${e.nom} » seront remplacés par ceux de « ${e.avant.nom} ».` })) doOps({ op: 'copyPreviousStage', etape: e.id });
  };
  const supprimer = async () => {
    if (await dialog.confirm(`Supprimer l'étape « ${e.nom} » ?`, { title: "Supprimer l'étape", okLabel: 'Supprimer', danger: true, detail: 'Les autres étapes ne changent pas.' })) doOps({ op: 'removeStage', etape: e.id });
  };
  return (
    <li className={`jalon ${e.ouverte ? 'ici' : ''} ${e.commencee ? '' : 'vierge'}`} data-ouverte={e.ouverte ? '' : undefined}>
      <div className="etape-tete">
        <button className="etape-pli" aria-expanded={deplie} onClick={basculer}>
          <span className="etape-point" aria-hidden="true" />
          <span className="etape-nom"><h2>{e.nom}</h2><span className="muted">niveau {e.niveau}</span></span>
          <span className="etape-resume">{resume}</span>
          <Icone nom="bas" taille={20} />
        </button>
        {e.ouverte ? <span className="tag ouvert">ouverte</span> : <button className="btn small" onClick={ouvrir} aria-label={`Ouvrir ${e.nom}`}>Ouvrir</button>}
      </div>
      {deplie && (
        <div className="etape-corps">
          <div className="etape-colonnes">
            <div>
              <Passifs e={e} {...p} />
              <Gemmes e={e} {...p} />
              <Objets e={e} {...p} />
              {e.p.rien && <p className="muted">{e.commencee ? "Rien ne change depuis l'étape d'avant." : e.avant ? `Elle reprend tout de « ${e.avant.nom} » et la suit. Ouvrez-la et changez ce que vous voulez : elle vivra alors sa vie.` : "Ouvrez-la, puis remplissez l'arbre, les gemmes et l'équipement."}</p>}
            </div>
            <div>
              <Recompenses titre="Récompenses de quête d'ici là" zones={zonesEntre(p.data.monde, e.avant?.niveau ?? 0, e.niveau)} ouZone data={p.data} build={p.build} montrer={p.montrer} voir={p.voirFiche} />
              <Conseils e={e} doOps={doOps} />
            </div>
          </div>
          <div className="etape-actions">
            <label className="row">Niveau visé <ChampNombre value={e.niveau} min={1} max={100} aria-label={`Niveau visé : ${e.nom}`} pause onChange={(niveau) => doOps({ op: 'updateStage', etape: e.id, niveau }, { quiet: true })} /></label>
            <button className="btn small" onClick={renommer}>Renommer</button>
            {e.avant && e.commencee && <button className="btn small" onClick={preparer}>Préparer les étapes d'avant</button>}
            {e.avant && e.commencee && <button className="btn small" onClick={repartir}>Repartir de l'étape d'avant</button>}
            <button className="btn small" onClick={async () => (await actions.enUnique(e)) && aller('tree')}>Copier comme build unique</button>
            {!seule && <button className="btn small danger" onClick={supprimer}>Supprimer</button>}
          </div>
        </div>
      )}
    </li>
  );
}

/** Les conseils de l'étape : écrits par vous ou par votre IA. */
function Conseils({ e, doOps }) {
  const [texte, setTexte] = useState(null); // null : lecture
  const finir = async () => {
    if (texte.trim() !== e.note.trim() && !(await doOps({ op: 'updateStage', etape: e.id, note: texte }))) return;
    setTexte(null);
  };
  return (
    <section className="etape-conseils">
      <h3>Vos conseils {texte == null && e.note && <button className="lien" onClick={() => setTexte(e.note)}>Modifier</button>}</h3>
      {texte != null ? (
        <div data-saisie="">
          <textarea className="input" rows={6} aria-label={`Conseils : ${e.nom}`} value={texte} maxLength={4000} onChange={(ev) => setTexte(ev.target.value)} autoFocus />
          <div className="row"><button className="btn small principal" onClick={finir}>Terminer</button><button className="btn small ghost" onClick={() => setTexte(null)}>Annuler</button></div>
        </div>
      ) : e.note ? <Markdown text={e.note} /> : <button className="btn small" onClick={() => setTexte('')}>Écrire un conseil</button>}
    </section>
  );
}

function Ajouter({ doOps, showToast }) {
  const [f, setF] = useState(null); // { nom, niveau }
  if (!f) return <button className="btn etapes-ajouter" onClick={() => setF({ nom: '', niveau: 70 })}><Icone nom="plus" taille={18} /> Ajouter une étape</button>;
  return (
    <form
      className="etapes-ajout"
      data-saisie=""
      onSubmit={async (ev) => {
        ev.preventDefault();
        const r = await doOps({ op: 'addStage', nom: f.nom, niveau: f.niveau });
        if (!r) return;
        setF(null);
        showToast(`Étape « ${r.results[0].etape.nom} » ajoutée.`);
      }}
    >
      <label className="champ"><span>Nom de l'étape</span><input className="input" value={f.nom} maxLength={60} placeholder={`Niveau ${f.niveau}`} autoFocus onChange={(ev) => setF({ ...f, nom: ev.target.value })} /></label>
      <label className="champ"><span>Niveau visé</span><ChampNombre value={f.niveau} min={1} max={100} onChange={(niveau) => setF((x) => ({ ...x, niveau }))} /></label>
      <button type="submit" className="btn principal">Ajouter</button>
      <button type="button" className="btn ghost" onClick={() => setF(null)}>Annuler</button>
    </form>
  );
}
