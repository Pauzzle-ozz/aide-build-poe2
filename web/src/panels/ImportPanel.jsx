// Page « Importer mon personnage » : ouvrir Path of Building, y suivre quatre clics, revenir. Le personnage
// enregistré là-bas s'ouvre ici tout seul. En dessous : ceux qui y sont déjà, et l'import par code, lien ou fichier.
import { useEffect, useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import { Portrait } from '../components/Bandeau.jsx';
import { get, post, WEB } from '../api.js';
import { useIsMobile } from '../mobile.js';
import { TELECHARGER_POB, donnerAcces, lirePob, ouvrirPob, useSurveillance } from '../pob-lien.js';

function ilYA(date) {
  const min = Math.round((Date.now() - Date.parse(date)) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const jour = new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const heure = new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return jour === new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) ? `aujourd'hui à ${heure}` : `le ${jour}`;
}

/** Bouton de Path of Building, dessiné comme là-bas : c'est lui qu'on cherche des yeux. */
const Pob = ({ children }) => <span className="pob-bouton">{children}</span>;

export default function ImportPanel({ data, builds, aller, setBuild, refreshList, showToast, prevenir }) {
  const { graph } = data;
  const mobile = useIsMobile();
  const [ouverture, setOuverture] = useState(null); // null, « occupe », « ouvert », « deja », « absent »
  const [occupe, setOccupe] = useState(false);
  const [arrive, setArrive] = useState(null); // personnage reçu, mais son build a des modifications non validées

  const fini = (r, dejaLa) => {
    setBuild(r.build);
    refreshList();
    aller('tree');
    const nom = r.build.name;
    if (!dejaLa) showToast(`« ${nom} » est importé.`);
    else if (r.build.pending) showToast(`« ${nom} » est mis à jour. Cliquez sur Valider pour garder le changement.`);
    else showToast(`« ${nom} » n'a pas changé dans Path of Building.`);
    if (r.warnings.length) prevenir(`Import de « ${nom} »`, `Quelques éléments n'ont pas pu être repris :\n\n${r.warnings.map((w) => `- ${w}`).join('\n')}`);
  };
  const essayer = async (f) => {
    if (occupe) return false;
    setOccupe(true);
    try {
      await f();
      return true;
    } catch (e) {
      showToast(e.message, 'error');
      return false;
    } finally {
      setOccupe(false);
    }
  };

  /** Importe un build de Path of Building ; dans : le build à mettre à jour (sinon un nouveau). */
  const importer = (b, dans) =>
    essayer(async () => {
      const { xml, fichier, modifieLe } = await lirePob(b.fichier, graph);
      fini(await post('/api/pob/import', { code: xml, fichier, modifieLe, dans: dans?.id }), !!dans);
      setArrive(null);
    });
  const recu = async (b) => {
    const lie = (await get('/api/builds')).find((x) => x.pob?.fichier === b.fichier);
    if (lie?.pending && lie.pob.modifieLe !== b.modifieLe) return setArrive({ b, lie });
    await importer(b, lie);
  };
  const [etat, relire] = useSurveillance(graph, recu);

  const importerCode = (code) => essayer(async () => fini(await post('/api/pob/import', { code }), false));
  const ouvrir = async () => {
    setOuverture('occupe');
    try {
      setOuverture(await ouvrirPob());
    } catch (e) {
      setOuverture('absent');
      showToast(e.message, 'error');
    }
  };

  // le programme vient d'être installé : on n'invite plus à le télécharger
  useEffect(() => {
    if (etat?.installe) setOuverture((o) => (o === 'absent' ? null : o));
  }, [etat?.installe]);

  const lies = new Map(builds.filter((b) => b.pob).map((b) => [b.pob.fichier, b]));
  const liste = etat?.builds || [];
  const absent = etat?.installe === false;

  if (mobile) {
    return (
      <Page titre="Importer mon personnage" className="importer">
        <p className="importer-intro">
          Votre personnage passe par Path of Building, un programme pour ordinateur. Ouvrez cette page sur votre ordinateur : elle vous guide pas à pas.
        </p>
        <p>Sur ce téléphone, vous pouvez coller un code ou un lien de Path of Building.</p>
        <AutreFacon importerCode={importerCode} occupe={occupe} showToast={showToast} ouvert />
      </Page>
    );
  }

  return (
    <Page titre="Importer mon personnage" className="importer">
      <p className="importer-intro">
        Path of Building est un programme gratuit qui sait se connecter à votre compte Path of Exile. Vous y choisissez votre personnage, il arrive ici avec son arbre, ses gemmes et son équipement.
      </p>

      {arrive && (
        <div className="importer-arrive" role="alert">
          <p>
            <b>Votre personnage est arrivé.</b> « {arrive.lie.name} » a des modifications que vous n'avez pas validées : le mettre à jour les remplace.
          </p>
          <div className="row wrap">
            <button className="btn principal" disabled={occupe} onClick={() => importer(arrive.b, arrive.lie)}>Mettre à jour « {arrive.lie.name} »</button>
            <button className="btn" disabled={occupe} onClick={() => importer(arrive.b)}>En faire un nouveau build</button>
          </div>
        </div>
      )}

      <ol className="importer-etapes">
        <li>
          <h2>Ouvrez Path of Building</h2>
          <div className="row wrap">
            {absent ? (
              <a className="btn principal" href={TELECHARGER_POB} target="_blank" rel="noreferrer">Télécharger Path of Building</a>
            ) : (
              <button className={`btn ${arrive ? '' : 'principal'}`} onClick={ouvrir} disabled={ouverture === 'occupe' || !etat}>{ouverture === 'occupe' ? 'Ouverture…' : 'Ouvrir Path of Building'}</button>
            )}
            {WEB && <a className="btn ghost" href={TELECHARGER_POB} target="_blank" rel="noreferrer">Le télécharger</a>}
          </div>
          <p className="muted" role="status">
            {etat?.erreur}
            {absent && "Nous ne l'avons pas trouvé sur cet ordinateur. Installez-le puis revenez ici. S'il est déjà installé, ouvrez-le vous-même : la suite est la même."}
            {ouverture === 'ouvert' && "Il s'ouvre dans sa propre fenêtre. La première fois, il peut prendre quelques secondes."}
            {ouverture === 'deja' && 'Il était déjà ouvert : passez sur sa fenêtre, dans la barre des tâches.'}
            {!absent && ouverture === 'absent' && "Rien ne s'est ouvert ? Path of Building n'est peut-être pas installé : téléchargez-le, puis réessayez."}
          </p>
        </li>
        <li>
          <h2>Dans Path of Building, cliquez sur ces boutons</h2>
          <ol className="pob-clics">
            <li><Pob>Import/Export Build</Pob> <span>en haut à gauche.</span></li>
            <li><Pob>Authorize with Path of Exile</Pob> <span>la première fois : votre navigateur s'ouvre, connectez-vous. Les fois suivantes, <Pob>Start</Pob>. Choisissez ensuite votre personnage dans la liste.</span></li>
            <li><Pob>Passive Tree and Jewels</Pob> <span>puis</span> <Pob>Items and Skills</Pob></li>
            <li><Pob>Save</Pob> <span>en haut, et donnez-lui un nom.</span></li>
          </ol>
          <p className="muted">La connexion se fait sur le site officiel de Path of Exile. Votre mot de passe ne passe ni par Path of Building, ni par ici.</p>
        </li>
        <li>
          <h2>Revenez ici</h2>
          <Retour etat={etat} relire={relire} occupe={occupe} importerCode={importerCode} showToast={showToast} />
        </li>
      </ol>

      {liste.length > 0 && (
        <section>
          <h2>Déjà dans Path of Building</h2>
          <ul className="importer-liste">
            {liste.slice(0, 30).map((b) => {
              const lie = lies.get(b.fichier);
              const aJour = lie && lie.pob.modifieLe === b.modifieLe;
              const cls = graph.classById[b.classe];
              return (
                <li key={b.fichier}>
                  <Portrait cls={cls} taille={48} />
                  <div className="importer-qui">
                    <div className="carte-build-nom">{b.nom}</div>
                    <div className="muted">{[graph.ascById[b.ascendance]?.name || cls?.name, `niveau ${b.niveau}`].filter(Boolean).join(', ')}. Enregistré {ilYA(b.modifieLe)}.</div>
                  </div>
                  {aJour ? (
                    <span className="muted">À jour dans « {lie.name} »</span>
                  ) : (
                    <>
                      {lie && <button className="btn ghost" disabled={occupe} onClick={() => importer(b)}>Nouveau build</button>}
                      <button className="btn" disabled={occupe} onClick={() => (lie ? recu(b) : importer(b))}>{lie ? `Mettre à jour « ${lie.name} »` : 'Importer'}</button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <AutreFacon importerCode={importerCode} occupe={occupe} showToast={showToast} />
    </Page>
  );
}

/** Troisième étape : attendre le personnage, ou obtenir de quoi l'attendre (dossier à autoriser, code à coller). */
function Retour({ etat, relire, occupe, importerCode, showToast }) {
  if (!etat) return <p className="importer-attente"><span className="status-dot wait" aria-hidden="true" /> On cherche Path of Building…</p>;
  if (occupe) return <p className="importer-attente" role="status"><span className="status-dot wait" aria-hidden="true" /> Votre personnage arrive…</p>;
  if (etat.acces === 'oui') {
    return (
      <>
        <p className="importer-attente" role="status"><span className="status-dot wait" aria-hidden="true" /> On attend votre personnage. Il s'ouvrira tout seul, vous n'avez rien à cliquer.</p>
        <p className="muted">Déjà importé une fois ? Ouvrez-le dans Path of Building, refaites les mêmes clics : votre build d'ici se met à jour, avec votre nom et vos notes.</p>
      </>
    );
  }
  if (etat.acces === 'impossible') {
    return (
      <>
        <p>Ce navigateur ne laisse pas un site lire un dossier. Dans Path of Building, cliquez sur <Pob>Generate</Pob> puis <Pob>Copy</Pob>, et revenez coller le code :</p>
        <Coller importerCode={importerCode} showToast={showToast} />
        <p className="muted">Avec Chrome ou Edge, votre personnage arrive tout seul.</p>
      </>
    );
  }
  const donner = async () => {
    try {
      if (await donnerAcces(etat.acces)) relire();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  return (
    <>
      <p>
        {etat.acces === 'demander'
          ? 'Votre navigateur vous redemande votre accord pour lire le dossier de Path of Building.'
          : 'La première fois, montrez-nous où Path of Building range vos builds : dans Documents, le dossier « Path of Building (PoE2) ». Nous le lisons seulement, rien n\'est envoyé sur Internet.'}
      </p>
      <div className="row wrap">
        <button className="btn principal" onClick={donner}>{etat.acces === 'demander' ? 'Autoriser la lecture' : 'Choisir le dossier'}</button>
        <Coller importerCode={importerCode} showToast={showToast} discret />
      </div>
    </>
  );
}

function Coller({ importerCode, showToast, discret }) {
  const coller = async () => {
    let code = '';
    try {
      code = (await navigator.clipboard.readText()).trim();
    } catch {
      return showToast('Votre navigateur refuse la lecture du presse-papiers : collez le code dans « Autre façon », plus bas.', 'error');
    }
    if (!code) return showToast('Rien à coller : dans Path of Building, cliquez sur Generate puis Copy.', 'error');
    importerCode(code);
  };
  return <button className={`btn ${discret ? 'ghost' : 'principal'}`} onClick={coller}>{discret ? 'Coller un code plutôt' : 'Coller le code'}</button>;
}

function AutreFacon({ importerCode, occupe, showToast, ouvert = false }) {
  const [code, setCode] = useState('');
  const fichier = useRef(null);
  const lire = async (f) => {
    if (!f) return;
    if (f.size > 4 * 1024 * 1024) return showToast("Ce fichier est trop gros pour être un build de Path of Building.", 'error');
    importerCode(await f.text());
  };
  return (
    <details className="importer-autre" open={ouvert}>
      <summary>Autre façon : un code, un lien ou un fichier</summary>
      <label className="champ">
        <span>Code d'export de Path of Building (PoE2), ou lien pobb.in ou poe.ninja</span>
        <textarea className="input code-box" value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      <div className="row wrap">
        <button className="btn principal" disabled={!code.trim() || occupe} onClick={async () => (await importerCode(code)) && setCode('')}>{occupe ? 'Import en cours…' : 'Importer'}</button>
        <button className="btn" disabled={occupe} onClick={() => fichier.current?.click()}>Choisir un fichier de Path of Building</button>
        <input ref={fichier} type="file" accept=".xml" hidden onChange={(e) => { lire(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </details>
  );
}
