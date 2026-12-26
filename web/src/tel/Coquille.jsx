// Téléphone : ce qui entoure les pages. En bas, les trois espaces et le menu, toujours les mêmes. En haut d'un build ou du
// bac à sable, son nom et ses six pages : tout est à un toucher. Toucher le nom ouvre la feuille du build.
import { useState } from 'react';
import { ESPACES, espaceDe, nomDePage, PAGES_BUILD, SANDBOX_ID } from '../adresse.js';
import { estEvolutif } from '@core/etapes.mjs';
import { bacVide, isSandbox } from '../sandbox.js';
import { useActionsBuild } from '../actions-build.js';
import { useEnsemble } from '../ensemble.js';
import { pressable } from '../a11y.js';
import { ChoixClasse, Portrait } from '../components/Bandeau.jsx';
import ChampNombre from '../components/ChampNombre.jsx';
import ChoixEnsemble, { NumeroEnsemble } from '../components/ChoixEnsemble.jsx';
import { EtapeTel } from '../components/Etapes.jsx';
import { JeuModal, ExportModal } from '../components/EchangePob.jsx';
import Icone from '../components/Icone.jsx';
import Valeurs from '../components/Valeurs.jsx';
import { Feuille } from './retour.jsx';

/** Les étapes ont leur propre ligne, au-dessus. */
const ONGLETS = PAGES_BUILD.filter((p) => !p.evolutif);
const DESTINATIONS = [...ESPACES.map((e) => ({ ...e, court: e.id === 'build' ? 'Mon build' : e.nom })), { id: 'menu', nom: 'Menu', court: 'Menu', icone: 'menu' }];

/** Barre du bas. Toucher l'endroit où l'on est déjà ramène à son début. */
export function BarreEspaces({ page, build, aller, allerEspace }) {
  const ici = espaceDe(page, build.id) || 'menu';
  return (
    <nav className="barre-espaces" aria-label="Espaces">
      {DESTINATIONS.map((d) => (
        <button key={d.id} className={`vers-${d.id} ${ici === d.id ? 'on' : ''}`} aria-current={ici === d.id ? 'true' : undefined} aria-label={d.nom} onClick={() => (d.id === 'menu' ? aller('menu') : allerEspace(d.id))}>
          <Icone nom={d.icone} taille={24} />
          <span>{d.court}</span>
        </button>
      ))}
    </nav>
  );
}

/** Nom du build, ce qu'on peut en faire tout de suite, et ses pages. */
export function HautBuild({ page, ...ctx }) {
  const { data, build, builds, doOps, showToast, refreshList, setBuild, aller } = ctx;
  const { graph } = data;
  const [feuille, setFeuille] = useState(false);
  const [modal, setModal] = useState(null);
  const actions = useActionsBuild({ build, setBuild, refreshList, showToast, doOps });
  const { ensemble } = useEnsemble();
  const sandbox = isSandbox(build);
  const vide = sandbox && bacVide(build);
  const cls = graph.classById[build.class];
  const asc = build.ascendancy ? graph.ascById[build.ascendancy] : null;
  const ouvrir = () => {
    refreshList();
    setFeuille(true);
  };
  return (
    <div className={`tel-haut ${sandbox ? 'bac' : ''}`}>
      <header className="tel-tete">
        <button className="tel-build" onClick={ouvrir} aria-haspopup="dialog" aria-label={`${sandbox ? 'Bac à sable' : build.name} : changer de build, niveau, actions`}>
          <Portrait cls={cls} taille={38} />
          <span className="tel-build-texte">
            <span className="tel-build-nom"><span>{sandbox ? 'Bac à sable' : build.name}</span><Icone nom="bas" taille={18} /></span>
            <span className="tel-build-sous">
              {ensemble > 1 && <><NumeroEnsemble n={ensemble} />, </>}
              <Valeurs build={build} resume />
              {asc?.name || cls?.name}, niv. {build.level}
            </span>
          </span>
        </button>
        {sandbox ? (
          vide && builds.length > 0 ? <button className="btn principal" onClick={ouvrir}>Copier un build</button>
            : <button className="btn principal" disabled={vide} onClick={() => actions.enregistrerBac()}>Enregistrer</button>
        ) : build.pending && (
          <>
            <button className="btn ghost carre" aria-label="Annuler les modifications" onClick={actions.annuler}><Icone nom="annuler" /></button>
            <button className="btn principal" onClick={actions.valider}>Valider</button>
          </>
        )}
      </header>
      {estEvolutif(build) && <EtapeTel build={build} doOps={doOps} page={page} aller={aller} />}
      <nav className="tel-pages" aria-label={sandbox ? 'Pages du bac à sable' : 'Pages du build'}>
        {ONGLETS.map((p) => (
          <button key={p.id} className={page === p.id ? 'on' : ''} aria-current={page === p.id ? 'page' : undefined} aria-label={nomDePage(p.id, build.id)} data-range-arbre={p.id === 'tree' ? '' : undefined} onClick={() => aller(p.id)}>
            <Icone nom={p.icone} taille={20} />
            <span>{p.court || p.label}</span>
          </button>
        ))}
      </nav>
      {feuille && <FeuilleBuild {...ctx} actions={actions} vide={vide} setModal={setModal} fermer={() => setFeuille(false)} />}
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

function FeuilleBuild({ data, build, builds, doOps, switchBuild, aller, expliquer, actions, vide, setModal, fermer }) {
  const { graph } = data;
  const sandbox = build.id === SANDBOX_ID;
  const { ensemble, plusieurs } = useEnsemble();
  const puis = (f) => () => {
    fermer();
    f();
  };
  const autres = builds.filter((b) => b.id !== build.id).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 8);
  const lignes = [
    !sandbox && ['Renommer', actions.renommer],
    !sandbox && ['Dupliquer', () => actions.dupliquer()],
    !sandbox && (estEvolutif(build) ? ['Copier cette étape comme build unique', () => actions.enUnique()] : ['En faire un build évolutif', async () => (await actions.enEvolutif()) && aller('etapes')]),
    !sandbox && [estEvolutif(build) ? 'Copier cette étape dans le bac à sable' : 'Copier dans le bac à sable', () => actions.copierEnBac()],
    sandbox && !vide && ['Vider le bac à sable', actions.viderBac],
    ['Envoyer dans le jeu', () => setModal('jeu')],
    ['Exporter vers PoB', () => setModal('export')],
    !sandbox && [build.pob ? 'Mettre à jour mon personnage' : 'Importer mon personnage', () => aller('import')],
    !sandbox && ['Supprimer', () => actions.supprimer(), 'danger'],
  ].filter(Boolean);
  const listeBuilds = autres.length > 0 && (
    <section>
      <h3>{sandbox ? "Partir d'une copie de" : 'Ouvrir un autre build'}</h3>
      {autres.map((b) => (
        <div key={b.id} className="ligne-build" {...pressable(puis(() => (sandbox ? actions.copierEnBac(b) : switchBuild(b.id))))}>
          <Portrait cls={graph.classById[b.class]} taille={40} />
          <span className="ligne-build-texte">
            <span className="ligne-build-nom">{b.name}</span>
            <span className="muted">{(b.ascendancy && graph.ascById[b.ascendancy]?.name) || graph.classById[b.class]?.name}, niveau {b.level}</span>
          </span>
        </div>
      ))}
    </section>
  );
  return (
    <Feuille titre={sandbox ? 'Bac à sable' : build.name} fermer={fermer} className="feuille-build">
      {sandbox && vide && listeBuilds}
      <section className="feuille-perso">
        <ChoixClasse graph={graph} build={build} onChange={actions.changerClasse} />
        <Niveau build={build} doOps={doOps} />
        {(plusieurs || ensemble > 1) && <ChoixEnsemble build={build} />}
        <Valeurs build={build} expliquer={(id) => { fermer(); expliquer(id); }} />
      </section>
      {!(sandbox && vide) && listeBuilds}
      <section>
        <h3>{sandbox ? 'Le bac à sable' : 'Ce build'}</h3>
        <div className="rangees">
          {lignes.map(([mot, f, ton]) => <button key={mot} className={`rangee ${ton || ''}`} onClick={puis(f)}>{mot}</button>)}
          {!sandbox && <button className="rangee" onClick={puis(() => aller('builds'))}>Tous mes builds</button>}
        </div>
      </section>
    </Feuille>
  );
}
