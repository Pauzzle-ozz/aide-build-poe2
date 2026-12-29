// Téléphone : ce qui entoure les pages. En bas, l'accueil, les quatre espaces et le menu, toujours les mêmes. En haut d'un build ou du
// bac à sable, son nom et ses six pages : tout est à un toucher. Toucher le nom ouvre la feuille du build.
import { useState } from 'react';
import { ESPACES, espaceDe, nomDePage, pageParId, PAGES_BUILD, SANDBOX_ID } from '../adresse.js';
import { estEssai } from '@core/essai-id.mjs';
import { estEvolutif } from '@core/etapes.mjs';
import { bacVide, isSandbox } from '../sandbox.js';
import { menuDuBuild, useActionsBuild } from '../actions-build.js';
import { nomEnTete, versionsDe } from '../versions.js';
import { useEnsemble } from '../ensemble.js';
import { pressable } from '../a11y.js';
import { annexesDe, autresBuilds, ChoixClasse, Portrait } from '../components/Bandeau.jsx';
import ChampNombre from '../components/ChampNombre.jsx';
import ChoixEnsemble, { NumeroEnsemble } from '../components/ChoixEnsemble.jsx';
import { EtapeTel } from '../components/Etapes.jsx';
import { JeuModal, ExportModal } from '../components/EchangePob.jsx';
import Icone from '../components/Icone.jsx';
import Valeurs from '../components/Valeurs.jsx';
import { BasculeLabo, IconeLabo, VersionsOuvertes } from '../components/BuildOuvert.jsx';
import { Feuille } from './retour.jsx';

/** Les étapes ont leur propre ligne, au-dessus. */
const ONGLETS = PAGES_BUILD.filter((p) => !p.evolutif && !p.sous);
const DESTINATIONS = [{ id: 'accueil', nom: 'Accueil', court: 'Accueil', icone: 'maison' }, ...ESPACES.map((e) => ({ ...e, court: e.id === 'build' ? 'Mon build' : e.nom })), { id: 'menu', nom: 'Menu', court: 'Menu', icone: 'menu' }];

/** Barre du bas. Toucher l'endroit où l'on est déjà ramène à son début. */
export function BarreEspaces({ page, build, aller, allerEspace }) {
  const ici = page === 'accueil' ? page : espaceDe(page, build.id) || 'menu';
  return (
    <nav className="barre-espaces" aria-label="Espaces">
      {DESTINATIONS.map((d) => (
        <button key={d.id} className={`vers-${d.id} ${ici === d.id ? 'on' : ''}`} aria-current={ici === d.id ? 'true' : undefined} aria-label={d.nom} onClick={() => (pageParId.has(d.id) ? aller(d.id) : allerEspace(d.id))}>
          <Icone nom={d.icone} taille={24} />
          <span>{d.court}</span>
        </button>
      ))}
    </nav>
  );
}

/** Nom du build, ce qu'on peut en faire tout de suite, et ses pages. */
export function HautBuild({ page, ...ctx }) {
  const { data, build, builds, doOps, showToast, refreshList, setBuild, switchBuild, aller, enFace } = ctx;
  const { graph } = data;
  const [feuille, setFeuille] = useState(false);
  const [modal, setModal] = useState(null);
  const actions = useActionsBuild({ build, setBuild, refreshList, showToast, doOps });
  const { ensemble } = useEnsemble();
  const sandbox = isSandbox(build);
  const vide = sandbox && bacVide(build);
  const { versions, essai } = versionsDe(build, builds);
  const ici = pageParId.get(page)?.sous || page;
  const cls = graph.classById[build.class];
  const asc = build.ascendancy ? graph.ascById[build.ascendancy] : null;
  const labo = { build, builds, actions, switchBuild };
  const ouvrir = () => {
    refreshList();
    setFeuille(true);
  };
  return (
    <div className={`tel-haut ${sandbox || essai ? 'bac' : ''}`}>
      <header className="tel-tete">
        <button className="tel-build" onClick={ouvrir} aria-haspopup="dialog" aria-label={`${sandbox ? 'Bac à sable' : build.name} : changer de build, niveau, actions`}>
          <Portrait cls={cls} taille={38} />
          <span className="tel-build-texte">
            <span className="tel-build-nom"><span>{sandbox ? 'Bac à sable' : nomEnTete(build, builds)}</span><Icone nom="bas" taille={18} /></span>
            <span className="tel-build-sous">
              {ensemble > 1 && <><NumeroEnsemble n={ensemble} />, </>}
              <Valeurs build={build} avant={essai ? enFace?.avant : null} resume />
              {asc?.name || cls?.name}, niv. {build.level}
            </span>
          </span>
        </button>
        {sandbox ? (
          vide && builds.length > 0 ? <button className="btn principal" onClick={ouvrir}>Copier un build</button>
            : <button className="btn principal" disabled={vide} onClick={() => actions.enregistrerBac()}>Enregistrer</button>
        ) : essai ? (
          <>
          <IconeLabo {...labo} />
          <button className="btn principal" disabled={!!enFace?.diff?.rien} aria-label="Enregistrer en annexe" onClick={() => actions.garderVersion()}>Enregistrer</button>
          </>
        ) : !build.pending ? (
          <IconeLabo {...labo} mot />
        ) : (
          <>
            <IconeLabo {...labo} />
            <button className="btn ghost carre" aria-label="Annuler les modifications" onClick={actions.annuler}><Icone nom="annuler" /></button>
            <button className="btn principal" onClick={actions.valider}>Valider</button>
          </>
        )}
      </header>
      <VersionsOuvertes {...labo} className="tel-versions" />
      {estEvolutif(build) && <EtapeTel build={build} doOps={doOps} page={page} aller={aller} />}
      <nav className="tel-pages" aria-label={sandbox ? 'Pages du bac à sable' : essai ? 'Pages du labo' : 'Pages du build'}>
        {ONGLETS.filter((p) => !p.compare || enFace).map((p) => (
          <button key={p.id} className={ici === p.id ? 'on' : ''} aria-current={page === p.id ? 'page' : undefined} aria-label={nomDePage(p.id, build.id)} data-range-arbre={p.id === 'tree' ? '' : undefined} onClick={() => aller(p.id)}>
            <Icone nom={p.icone} taille={20} />
            <span>{p.court || p.label}</span>
          </button>
        ))}
      </nav>
      {feuille && <FeuilleBuild {...ctx} actions={actions} versions={versions} vide={vide} setModal={setModal} fermer={() => setFeuille(false)} />}
      {modal === 'jeu' && <JeuModal onClose={() => setModal(null)} build={build} showToast={showToast} />}
      {modal === 'export' && <ExportModal onClose={() => setModal(null)} build={build} showToast={showToast} />}
    </div>
  );
}

/** Le niveau, au doigt : un de plus, un de moins, ou le nombre à écrire. */
function Niveau({ build, doOps }) {
  const poser = (level) => doOps({ op: 'setLevel', level }, { quiet: true });
  return (
    <div className="tel-niveau" role="group" aria-label="Niveau du personnage">
      <span>{estEvolutif(build) ? "Niveau de l'étape" : 'Niveau'}</span>
      <button className="btn carre" aria-label="Un niveau de moins" disabled={build.level <= 1} onClick={() => poser(build.level - 1)}>−</button>
      <ChampNombre value={build.level} min={1} max={100} aria-label="Niveau" onChange={poser} pause={estEvolutif(build)} />
      <button className="btn carre" aria-label="Un niveau de plus" disabled={build.level >= 100} onClick={() => poser(build.level + 1)}>+</button>
    </div>
  );
}

function FeuilleBuild({ data, build, builds, versions, doOps, switchBuild, aller, expliquer, actions, vide, setModal, fermer, enFace }) {
  const { graph } = data;
  const sandbox = build.id === SANDBOX_ID;
  const { ensemble, plusieurs } = useEnsemble();
  const puis = (f) => () => {
    fermer();
    f();
  };
  const autres = autresBuilds(build, builds, 8);
  const listeBuilds = autres.length > 0 && (
    <section>
      <h3>{sandbox ? "Partir d'une copie de" : 'Ouvrir un autre build'}</h3>
      {autres.map(({ cle, versions: siennes, tete: b }) => (
        <div key={cle} className="ligne-build" {...pressable(puis(() => (sandbox ? actions.copierEnBac(b) : switchBuild(b.id))))}>
          <Portrait cls={graph.classById[b.class]} taille={40} />
          <span className="ligne-build-texte">
            <span className="ligne-build-nom">{b.name}</span>
            <span className="muted">{(b.ascendancy && graph.ascById[b.ascendancy]?.name) || graph.classById[b.class]?.name}, niveau {b.level}{annexesDe(siennes)}</span>
          </span>
        </div>
      ))}
    </section>
  );
  return (
    <Feuille titre={sandbox ? 'Bac à sable' : build.name} fermer={fermer} className="feuille-build">
      {sandbox && vide && listeBuilds}
      {!sandbox && (
        <section className="feuille-ouvert">
          <VersionsOuvertes build={build} builds={builds} actions={actions} switchBuild={switchBuild} />
          <BasculeLabo build={build} builds={builds} actions={actions} switchBuild={switchBuild} />
        </section>
      )}
      <section className="feuille-perso">
        <ChoixClasse graph={graph} build={build} onChange={actions.changerClasse} />
        <Niveau build={build} doOps={doOps} />
        {(plusieurs || ensemble > 1) && <ChoixEnsemble build={build} />}
        <Valeurs build={build} avant={estEssai(build) ? enFace?.avant : null} expliquer={(id) => { fermer(); expliquer(id); }} />
      </section>
      {!(sandbox && vide) && listeBuilds}
      <section>
        <h3>{sandbox ? 'Le bac à sable' : estEssai(build) ? 'Ce labo' : build.versionDe ? 'Cette annexe' : 'Ce build'}</h3>
        <div className="rangees">
          {menuDuBuild({ build, versions, actions, vide, aller, echanger: setModal }).map((x) => <button key={x.mot} className={`rangee ${x.danger ? 'danger' : ''}`} onClick={puis(x.faire)}>{x.mot}</button>)}
          {!sandbox && <button className="rangee" onClick={puis(() => aller('builds'))}>Tous mes builds</button>}
        </div>
      </section>
    </Feuille>
  );
}
