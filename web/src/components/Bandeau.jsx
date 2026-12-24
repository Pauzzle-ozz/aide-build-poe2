// Bandeau du personnage, en haut de toutes les pages d'un build : qui il est (nom, classe, niveau), ce qui lui reste
// à dépenser, ses valeurs (Vie, Résistances…), et « Valider » / « Annuler ». Dans le bac à sable : vider, partir d'une copie,
// enregistrer comme build. Sur téléphone il tient sur une ligne ; toucher le nom ouvre le reste.
import { useEffect, useRef, useState } from 'react';
import { questPointsForLevel } from '@core/tree-logic.mjs';
import { bacVide, isSandbox } from '../sandbox.js';
import { useIsMobile } from '../mobile.js';
import { useEnsemble } from '../ensemble.js';
import { useActionsBuild } from '../actions-build.js';
import { pressable } from '../a11y.js';
import Icone from './Icone.jsx';
import Valeurs from './Valeurs.jsx';
import ChoixEnsemble, { NumeroEnsemble } from './ChoixEnsemble.jsx';
import ChampNombre from './ChampNombre.jsx';
import { JeuModal, ExportModal } from './EchangePob.jsx';

export function Portrait({ cls, taille = 52 }) {
  return <span className="portrait" aria-hidden="true" style={{ width: taille, height: taille, backgroundImage: cls?.background ? `url(/assets/${cls.background.image})` : undefined }} />;
}

/** Classe et ascendance en une seule liste. */
export function ChoixClasse({ graph, build, onChange, className = '' }) {
  return (
    <select
      className={`input ${className}`}
      value={`${build.class}|${build.ascendancy || ''}`}
      onChange={(e) => onChange(...e.target.value.split('|'))}
      title="Classe et ascendance"
      aria-label="Classe et ascendance"
    >
      {graph.classes.map((c) => (
        <optgroup key={c.id} label={c.name}>
          {/* comme en jeu : un personnage porte le nom de sa classe jusqu'à son ascendance */}
          <option value={`${c.id}|`}>{c.name}</option>
          {c.ascendancies.map((a) => (
            <option key={a.id} value={`${c.id}|${a.id}`}>{a.name}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function Chiffre({ label, titre, valeur, sur, trop }) {
  return (
    <span className={`chiffre ${trop ? 'trop' : ''}`} title={titre}>
      <span className="chiffre-mot">{label}</span> <b>{valeur}</b>
      {sur != null && <span className="chiffre-sur">/{sur}</span>}
    </span>
  );
}

export default function Bandeau({ data, build, builds, doOps, showToast, refreshList, switchBuild, setBuild, aller, expliquer }) {
  const { graph } = data;
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState(null);
  const ref = useRef(null);
  const boutonRef = useRef(null);
  const mobile = useIsMobile();
  const actions = useActionsBuild({ build, setBuild, refreshList, showToast, doOps });
  const sandbox = isSandbox(build);
  const vide = sandbox && bacVide(build);
  const source = sandbox && builds.find((b) => b.id === build.copiedFrom);
  const { ensemble, plusieurs } = useEnsemble();
  // un build qui n'a qu'un ensemble n'a rien à choisir
  const choixEnsemble = (plusieurs || ensemble > 1) && <ChoixEnsemble build={build} />;
  const cls = graph.classById[build.class];
  const asc = build.ascendancy ? graph.ascById[build.ascendancy] : null;
  const used = graph.pointsUsed(build);
  const points = graph.pointsAvailable(build);

  useEffect(() => {
    if (!menu) return;
    const dehors = (e) => !ref.current?.contains(e.target) && setMenu(false);
    const touche = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setMenu(false);
      boutonRef.current?.focus();
    };
    window.addEventListener('pointerdown', dehors);
    window.addEventListener('keydown', touche, true);
    return () => {
      window.removeEventListener('pointerdown', dehors);
      window.removeEventListener('keydown', touche, true);
    };
  }, [menu]);

  const puis = (f) => () => {
    setMenu(false);
    f();
  };
  const autres = builds.filter((b) => b.id !== build.id).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 6);
  const niveau = (
    <label className="bandeau-niveau">
      <span>Niveau</span>
      <ChampNombre value={build.level} min={1} max={100} aria-label="Niveau du personnage" onChange={(level) => doOps({ op: 'setLevel', level }, { quiet: true })} />
    </label>
  );
  const choixClasse = <ChoixClasse graph={graph} build={build} onChange={actions.changerClasse} className="bandeau-classe" />;
  const chiffres = (
    <div className="bandeau-chiffres">
      <Chiffre
        label="Passifs"
        valeur={used.passive}
        sur={points.passive}
        trop={used.passive > points.passive}
        titre={`Points de passif : ${used.passive} utilisés, ${points.passive} disponibles au niveau ${build.level} (dont ${questPointsForLevel(build.level)} Points de Talent d'Ensemble d'armes, donnés par les quêtes)`}
      />
      <Chiffre label="Ascendance" valeur={used.ascendancy} sur={points.ascendancy} trop={used.ascendancy > points.ascendancy} titre="Points d'ascendance (8 au maximum, via les Épreuves)" />
    </div>
  );
  const changements = (build.pendingChanges || []).join(', ') || 'modifications';

  return (
    <header className={`bandeau ${sandbox ? 'bac' : ''}`} ref={ref}>
      <Portrait cls={cls} taille={mobile ? 38 : 52} />
      <div className="bandeau-qui">
        <div className="bandeau-ligne">
          <button ref={boutonRef} className="bandeau-nom" onClick={() => { if (!menu) refreshList(); setMenu((m) => !m); }} title={sandbox ? "Partir d'une copie d'un build, vider, exporter…" : 'Changer de build, renommer, importer, exporter…'} aria-haspopup="menu" aria-expanded={menu}>
            <span className="bandeau-nom-texte">{sandbox ? 'Bac à sable' : build.name}</span>
            <Icone nom="bas" taille={18} />
          </button>
          {!mobile && choixClasse}
          {!mobile && niveau}
        </div>
        {mobile ? (
          <div className="bandeau-resume">
            {ensemble > 1 && <><NumeroEnsemble n={ensemble} />, </>}
            <Valeurs build={build} resume />
            {asc?.name || cls?.name}, niveau {build.level}, <span className={used.passive > points.passive ? 'trop' : ''}>{used.passive}/{points.passive} passifs</span>
          </div>
        ) : (
          <div className="bandeau-sous">
            {chiffres}
            {choixEnsemble}
          </div>
        )}
      </div>
      {!mobile && <Valeurs build={build} expliquer={expliquer} />}
      <div className="bandeau-etat">
        {sandbox ? (
          <>
            {!mobile && <span className="bandeau-info bandeau-libre">{source ? `Copie de « ${source.name} », qui ne change pas.` : 'Essais libres : vos builds ne changent pas.'}</span>}
            {!mobile && !vide && <button className="btn ghost" onClick={actions.viderBac}>Vider</button>}
            {vide && builds.length > 0 ? (
              <button className="btn principal" onClick={() => { refreshList(); setMenu(true); }}>Copier un build ici</button>
            ) : (
              <button className="btn principal" disabled={vide} title="Garder ces essais comme un nouveau build" onClick={() => actions.enregistrerBac()}>Enregistrer{!mobile && <span className="bandeau-libre">&nbsp;comme build</span>}</button>
            )}
          </>
        ) : build.pending ? (
          <>
            <span className="bandeau-info" title={`Modifications pas encore enregistrées : ${changements}`}>
              <i className="pending-dot" aria-hidden="true" />
              {!mobile && <span className="bandeau-modifs">Non validé : {changements}</span>}
            </span>
            <button className="btn ghost" onClick={actions.annuler}>Annuler</button>
            <button className="btn principal" onClick={actions.valider}>Valider</button>
          </>
        ) : (
          <span className="bandeau-info enregistre" title="Le build enregistré correspond à ce que vous voyez">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
            <span className={mobile ? 'cache-lecteur' : 'bandeau-enregistre'}>Enregistré</span>
          </span>
        )}
      </div>

      {menu && (
        <div className="bandeau-menu" role="dialog" aria-label="Build">
          {mobile && (
            <div className="bandeau-menu-perso">
              {choixClasse}
              {niveau}
              {chiffres}
              {choixEnsemble}
              <Valeurs build={build} expliquer={(id) => { setMenu(false); expliquer(id); }} />
            </div>
          )}
          <div className="bandeau-menu-actions">
            {!sandbox && <button className="btn" onClick={puis(actions.renommer)}>Renommer</button>}
            {!sandbox && <button className="btn" onClick={puis(() => actions.dupliquer())}>Dupliquer</button>}
            {!sandbox && <button className="btn" onClick={puis(() => actions.copierEnBac())}>Copier dans le bac à sable</button>}
            {sandbox && !vide && <button className="btn" onClick={puis(actions.viderBac)}>Vider le bac à sable</button>}
            <button className="btn" onClick={puis(() => setModal('jeu'))}>Envoyer dans le jeu</button>
            {!sandbox && <button className="btn" onClick={puis(() => aller('import'))}>{build.pob ? 'Mettre à jour mon personnage' : 'Importer mon personnage'}</button>}
            <button className="btn" onClick={puis(() => setModal('export'))}>Exporter vers PoB</button>
            {!sandbox && <button className="btn danger" onClick={puis(() => actions.supprimer())}>Supprimer</button>}
          </div>
          {autres.length > 0 && <div className="bandeau-menu-titre">{sandbox ? "Partir d'une copie de" : 'Ouvrir un autre build'}</div>}
          {autres.map((b) => (
            <div key={b.id} className="bandeau-menu-build" {...pressable(puis(() => (sandbox ? actions.copierEnBac(b) : switchBuild(b.id))))}>
              <Portrait cls={graph.classById[b.class]} taille={34} />
              <span className="bandeau-menu-nom">{b.name}</span>
              <span className="muted">{(b.ascendancy && graph.ascById[b.ascendancy]?.name) || graph.classById[b.class]?.name}, niv. {b.level}</span>
            </div>
          ))}
          {!sandbox && (
            <div className="bandeau-menu-pied">
              <button className="btn" onClick={puis(() => aller('builds'))}>Tous mes builds</button>
            </div>
          )}
        </div>
      )}
      {modal === 'jeu' && <JeuModal onClose={() => setModal(null)} build={build} showToast={showToast} />}
      {modal === 'export' && <ExportModal onClose={() => setModal(null)} build={build} showToast={showToast} />}
    </header>
  );
}
