// Page « Comparer » : ce que le labo d'un build y change, ou une version à une autre. D'abord les chiffres (dégâts de chaque aptitude, valeurs du
// personnage), puis ce qu'il faut changer pour y arriver. Dans un labo, ce qu'on peut en faire. Règles : src/core/essai.mjs et versions.mjs.
import { useCallback, useMemo, useState } from 'react';
import { empreinteBuild, idVrai } from '@core/essai.mjs';
import { cleBuild, estEvolutif, trouverEtape } from '@core/etapes.mjs';
import { ecarts, nombre, textesEcart } from '@core/calc/fiche.mjs';
import { gain, texteGain, unite } from '@core/calc/fiche-degats.mjs';
import { ANNEXES_MAX, estAnnexe, nomVersion, numeroLibre, sigleVersion } from '@core/versions.mjs';
import { useActionsBuild } from '../actions-build.js';
import { useCalcul } from '../calcul.js';
import { useHoverCard } from '../components/HoverCard.jsx';
import Page, { Vide } from '../components/Page.jsx';
import { useDegats, useParTranches } from '../degats.js';
import { useEnsemble } from '../ensemble.js';
import { deFace, nomDeFace, versionsDe } from '../versions.js';
import { Carte, Gemmes, Objets, Passifs } from './Passage.jsx';

const APTITUDES_MAX = 8;
const TON = { 1: 'gain', 0: '', '-1': 'perte' };

export default function ComparerPanel({ data, build, builds, enFace, montrer, voirFiche, voirObjet, setBuild, refreshList, showToast, doOps, calculAbsent }) {
  const actions = useActionsBuild({ build, setBuild, refreshList, showToast, doOps });
  const hc = useHoverCard();
  const { graph } = data;
  const { versions, lui, essai } = versionsDe(build, builds);
  const { faces, face, avant, diff } = enFace;
  const nomme = (v) => (estAnnexe(v) ? nomVersion(v) : 'Build principal');
  const [ici, la] = [essai ? 'Labo' : lui ? nomme(lui) : build.name, nomme(faces.find((v) => v.id === enFace.id) || faces[0])];
  const aChange = useMemo(() => essai && face?.id === idVrai(build.id) && !!build.essaiDepuis && empreinteBuild(face) !== build.essaiDepuis, [essai, face, build.essaiDepuis]);
  const e = useMemo(() => diff && {
    id: 'comparer', p: diff.passage, vue: build, vueAvant: avant || build, niveau: build.level, commencee: true,
    pris: graph.pointsUsed(build).passive, points: graph.pointsAvailable(build).passive,
  }, [diff, avant, build, graph]);
  const voirArbre = useCallback((_, ids) => montrer(ids, { ensemble: ids.length > 1 && 'cadre', duree: 15000 }), [montrer]);
  const p = { e, data, hc, voirArbre, voirFiche, voirObjet: (_, slot) => voirObjet(slot) };

  return (
    <Page titre="Comparer" className="comparer">
      <div className="comparer-corps">
        <div className="comparer-qui">
          <p><b>{ici}</b> <span className="muted">comparé à</span> {faces.length < 2 && <b>{la}</b>}</p>
          {faces.length > 1 && (
            <span className="segments" role="radiogroup" aria-label="Comparé à">
              {faces.map((v) => <button key={v.id} role="radio" aria-checked={v.id === enFace.id} title={nomVersion(v)} aria-label={nomVersion(v)} onClick={() => enFace.choisir(v.id)}>{sigleVersion(v)}</button>)}
            </span>
          )}
          {estEvolutif(build) && <p className="muted">À l'étape « {trouverEtape(build).nom} ».</p>}
        </div>
        {aChange && <p className="etapes-conseil">{nomDeFace(lui).replace(/^l/, 'L')} a changé depuis ce labo. « Repartir {deFace(lui)} », plus bas, en refait une copie.</p>}
        {!diff ? <p className="muted" role="status">Comparaison…</p> : diff.rien ? (
          <Vide titre={la === 'Build principal' ? 'Pareil au build principal' : `Pareil à « ${la} »`}>
            {essai ? "Changez l'arbre, les gemmes ou l'équipement dans le labo : ce que vous y gagnez s'affiche ici. Vous pouvez aussi le demander à votre IA : « cherche comment améliorer mon build, dans son labo »." : 'Ces deux versions contiennent la même chose.'}
          </Vide>
        ) : (
          <div className="comparer-colonnes">
            {avant ? <Chiffres avant={avant} build={build} ici={ici} la={la} calculAbsent={calculAbsent} /> : <p>« {la} » n'a pas l'étape « {trouverEtape(build).nom} » : tout ce qu'elle contient est nouveau.</p>}
            <section>
              <h2>Ce qui change</h2>
              <Passifs {...p} />
              <Gemmes {...p} />
              <Objets {...p} />
              {diff.autres.length > 0 && <section><h3>Et aussi</h3><p className="comparer-autres">{enPhrase(diff.autres)}.</p></section>}
              {diff.etapes.length > 0 && <section><h3>Aux autres étapes</h3><ul>{diff.etapes.map((t) => <li key={t}>{t}</li>)}</ul></section>}
            </section>
          </div>
        )}
        {essai && lui && <Suite lui={lui} versions={versions} rien={!!diff?.rien} actions={actions} />}
      </div>
      <Carte hc={hc} data={data} />
    </Page>
  );
}

const enPhrase = (liste) => {
  const t = liste.join(', ');
  return t[0].toUpperCase() + t.slice(1);
};

/** Les dégâts de chaque aptitude, puis les valeurs du personnage : avant, après, et l'écart. */
function Chiffres({ avant, build, ici, la, calculAbsent }) {
  const calcul = useCalcul();
  const d = useDegats();
  const { ensemble } = useEnsemble();
  const [toutes, setToutes] = useState(false); // les valeurs qui découlent des autres ou servent moins souvent
  const aptitudes = useMemo(() => {
    if (!calcul || !d) return null;
    const deux = [build, avant].flatMap((b) => calcul.aptitudes(b, d.options)).filter((c) => !c.impossible);
    return [...new Map(deux.map((c) => [c.cle, c]).toReversed()).values()].toReversed();
  }, [calcul, build, avant, d?.options]);
  const taches = useMemo(() => aptitudes?.map((c) => ({ cle: c.cle, faire: () => [d.de(avant, c.cle), d.de(build, c.cle)] })) || null, [aptitudes]);
  const { mesures, fini } = useParTranches(taches, `${cleBuild(build)} ${la}`);
  const degats = useMemo(() => (aptitudes || [])
    .map((c) => ({ c, m: mesures.get(c.cle) }))
    .filter(({ m }) => m && Math.round(m[0]?.valeur || 0) !== Math.round(m[1]?.valeur || 0))
    .sort((x, y) => (y.c.cle === d.cle) - (x.c.cle === d.cle) || Math.max(...y.m.map((v) => v?.valeur || 0)) - Math.max(...x.m.map((v) => v?.valeur || 0)))
    .slice(0, APTITUDES_MAX), [aptitudes, mesures, d?.cle]);
  const valeurs = useMemo(() => {
    const [a, b] = calcul ? [calcul.stats(avant, ensemble), calcul.stats(build, ensemble)] : [];
    return a && b ? ecarts(a, b).map((e) => ({ e, textes: textesEcart(e, a, b) })) : null;
  }, [calcul, avant, build, ensemble]);
  if (!valeurs) return <p className={calculAbsent ? 'perso-alerte' : 'muted'} role="status">{calculAbsent ? 'Les données de calcul ne se chargent pas : rechargez la page.' : 'Calcul…'}</p>;
  if (fini && !degats.length && !valeurs.length) return <p>Ni vos dégâts ni les valeurs de votre personnage ne changent.</p>;
  const principales = valeurs.filter(({ e }) => e.principale);
  const vues = toutes || !principales.length ? valeurs : principales;
  const reste = valeurs.length - vues.length;
  const ligne = (cle, mot, note, de, a, ecart, sens) => (
    <tr key={cle}>
      <th scope="row">{mot}{note && <span className="muted">{note}</span>}</th>
      <td>{de}</td>
      <td>{a}</td>
      <td className={TON[sens]}>{ecart}</td>
    </tr>
  );
  return (
    <table className="comparer-chiffres">
      <thead><tr><td /><th scope="col">{la}</th><th scope="col">{ici}</th><th scope="col">Écart</th></tr></thead>
      {degats.length > 0 && <tbody>
        <tr className="comparer-groupe"><th scope="rowgroup" colSpan={4}>Dégâts théoriques par seconde</th></tr>
        {degats.map(({ c, m: [x, y] }) => {
          const comparables = x?.valeur && y?.valeur && x.parSeconde === y.parSeconde;
          const u = unite(y?.valeur ? y : x);
          return ligne(c.cle, d.nomDe(c), u !== 'par seconde' && u, x?.valeur ? nombre(x.valeur) : '', y?.valeur ? nombre(y.valeur) : '', comparables ? texteGain(gain(x.valeur, y.valeur)) : y?.valeur ? 'nouvelle' : 'retirée', comparables ? Math.sign(y.valeur - x.valeur) : 0);
        })}
      </tbody>}
      {vues.length > 0 && <tbody>
        <tr className="comparer-groupe"><th scope="rowgroup" colSpan={4}>Votre personnage</th></tr>
        {vues.map(({ e, textes }) => ligne(e.id, e.libelle, e.note, textes?.[0], textes?.[1], e.texte, e.sens))}
        {reste > 0 && <tr><td colSpan={4}><button className="lien" onClick={() => setToutes(true)}>{reste > 1 ? `Voir ${reste} autres valeurs` : 'Voir une autre valeur'}</button></td></tr>}
      </tbody>}
    </table>
  );
}

/** Ce qu'on peut faire de ce que contient le labo, avec ce que chaque choix change. */
function Suite({ lui, versions, rien, actions }) {
  const plein = !numeroLibre(versions);
  const nom = nomDeFace(lui);
  const deNom = deFace(lui);
  const choix = [
    ['Enregistrer en annexe', plein ? `Ce build a déjà ${ANNEXES_MAX} annexes, le maximum : supprimez-en une d'abord.` : `Elle s'ajoute à côté du build principal${versions.length > 1 ? ' et de ses autres annexes' : ''}, sans rien remplacer. ${ANNEXES_MAX} annexes au plus.`, actions.garderVersion, 'principal', rien || plein],
    [`Remplacer ${nom}`, 'Il prend ce que contient le labo. Vous pourrez encore annuler avant de valider.', actions.appliquerEssai, '', rien],
    [`Repartir ${deNom}`, `Le labo redevient une copie ${deNom}, et perd ses changements.`, actions.recommencerEssai, ''],
  ];
  return (
    <section className="comparer-suite">
      <h2>Que faire de ces changements ?</h2>
      <ul>
        {choix.map(([mot, dit, faire, ton, inutile]) => (
          <li key={mot}><button className={`btn ${ton}`} disabled={!!inutile} onClick={() => faire()}>{mot}</button><span className="muted">{dit}</span></li>
        ))}
      </ul>
    </section>
  );
}
