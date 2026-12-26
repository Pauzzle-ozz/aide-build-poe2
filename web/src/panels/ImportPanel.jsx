// Page « Importer mon personnage » : ouvrir Path of Building, y suivre quelques clics, revenir. Le personnage choisi
// là-bas s'ouvre ici tout seul : dès que Path of Building l'a reçu (outil local), ou une fois qu'il y est enregistré.
// En dessous : ceux qui y sont déjà, et l'import par code, lien ou fichier. La connexion directe au compte Path of
// Exile (Compte) n'apparaît que si l'outil a son propre identifiant : voir src/server/compte-poe.mjs.
import { useEffect, useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import { Portrait } from '../components/Bandeau.jsx';
import { ClicsPob, Dossier, ilYA, OuvrirPob, Retour } from '../components/RecevoirPob.jsx';
import { get, post, WEB } from '../api.js';
import { useIsMobile } from '../mobile.js';
import { buildLie, nomDeFichier } from '@core/echanges.mjs';
import { importerPersonnage, ouvrirPob, useSurveillance } from '../pob-lien.js';

const RECENT = 24 * 60 * 60 * 1000;

/** « Titan, niveau 42 » */
const quiEst = (b, graph) => [graph.ascById[b.ascendance]?.name || graph.classById[b.classe]?.name, `niveau ${b.niveau}`].filter(Boolean).join(', ');

export default function ImportPanel({ data, builds, aller, setBuild, refreshList, showToast, prevenir, retour }) {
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
    if (!dejaLa) showToast(`« ${nom} » est importé${r.build.etapes ? ` : un build évolutif, avec ses ${r.build.etapes.length} étapes` : ''}.`);
    else if (r.build.pending) showToast(`« ${nom} » est mis à jour. Cliquez sur Valider pour garder le changement.`);
    else showToast(`« ${nom} » était déjà à jour.`);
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

  /** Importe un personnage ; dans : le build à mettre à jour (sinon un nouveau). */
  const importer = (b, dans) =>
    essayer(async () => {
      fini(await importerPersonnage(b, { graph, dans: dans?.id }), !!dans);
      setArrive(null);
    });
  /** Met à jour le build de ce personnage, ou en crée un s'il arrive pour la première fois. */
  const recu = async (b) => {
    const lie = buildLie(await get('/api/builds'), b);
    if (lie?.pending && !(lie.pob.modifieLe >= b.modifieLe)) {
      setArrive({ b, lie });
      return true;
    }
    return importer(b, lie);
  };
  const [etat, relire] = useSurveillance(graph, recu);

  // mien : le code que le joueur vient de copier pour son personnage, à reconnaître quand il le mettra à jour
  const importerCode = (code, mien) => essayer(async () => fini(await post('/api/pob/import', { code, ...(mien ? { mien } : {}) }), false));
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

  const liste = etat?.builds || [];
  const absent = etat?.installe === false;
  const personnages = { graph, builds, occupe, importer, recu };
  // le dossier d'abord : sans lui, rien ne peut arriver. Un navigateur qui ne sait pas en lire passe par un code
  const dossier = WEB && etat?.acces !== 'impossible';
  const aRelier = dossier && etat && etat.acces !== 'oui';
  // enregistré là-bas il y a peu, et pas encore ici : à portée de main, plutôt qu'en bas de la page
  const recent = liste.find((b) => b.complet && Date.now() - Date.parse(b.modifieLe) < RECENT && !(buildLie(builds, b)?.pob.modifieLe >= b.modifieLe));

  if (mobile) {
    return (
      <Page titre="Importer mon personnage" className="importer" libre retour={retour}>
        <Arrivee arrive={arrive} occupe={occupe} importer={importer} />
        {!WEB && <Compte {...personnages} showToast={showToast} />}
        <p className="importer-intro">
          Votre personnage passe par Path of Building, un programme pour ordinateur. Ouvrez cette page sur votre ordinateur : elle vous guide pas à pas.
        </p>
        <p>Sur ce téléphone, vous pouvez coller un code ou un lien de Path of Building.</p>
        <AutreFacon importerCode={importerCode} occupe={occupe} showToast={showToast} ouvert />
      </Page>
    );
  }

  return (
    <Page titre="Importer mon personnage" className="importer" libre retour={retour}>
      <Arrivee arrive={arrive} occupe={occupe} importer={importer} />
      {!WEB && <Compte {...personnages} showToast={showToast} />}

      <p className="importer-intro">
        Path of Building est un programme gratuit qui sait se connecter à votre compte Path of Exile. Vous y choisissez votre personnage, il arrive ici avec son arbre, ses gemmes et son équipement.
      </p>

      <ol className="importer-etapes">
        {dossier && (
          <li>
            <h2>Reliez le dossier de Path of Building</h2>
            <Dossier etat={etat} relire={relire} showToast={showToast} />
          </li>
        )}
        <li>
          <h2>Ouvrez Path of Building</h2>
          <OuvrirPob etat={etat} ouverture={ouverture} ouvrir={ouvrir} principal={!arrive && !aRelier && !recent} />
        </li>
        <li>
          <h2>Dans Path of Building, cliquez sur ces boutons</h2>
          <ClicsPob direct={!WEB && !absent} code={etat?.acces === 'impossible'} />
          <p className="muted">La connexion se fait sur le site officiel de Path of Exile. Votre mot de passe ne passe ni par Path of Building, ni par ici.</p>
        </li>
        <li>
          <h2>Revenez ici</h2>
          {recent && !occupe && (
            <div className="maj-connu">
              <p>Path of Building a enregistré <b>{quiEst(recent, graph)}</b>, {ilYA(recent.modifieLe)}.</p>
              <button className="btn principal" onClick={() => recu(recent)}>L'importer</button>
            </div>
          )}
          {aRelier ? <p className="muted">Reliez d'abord le dossier, à la première étape : votre personnage arrivera ensuite tout seul.</p> : <Retour etat={etat} direct={!WEB && !absent} relire={relire} occupe={occupe} importerCode={(code) => importerCode(code, true)} showToast={showToast} attente={recent ? 'Ce n\'est pas le bon, ou il a progressé depuis ? Refaites les clics ci-dessus : il s\'ouvrira ici tout seul.' : 'On attend votre personnage. Il s\'ouvrira tout seul, vous n\'avez rien à cliquer.'}>
            <p className="muted">Pour le reprendre plus tard, quand il aura progressé : ouvrez son build ici, et cliquez sur « Mettre à jour ».</p>
          </Retour>}
        </li>
      </ol>

      {liste.length > 0 && (
        <section>
          <h2>Déjà dans Path of Building</h2>
          <Personnages liste={liste.slice(0, 30)} {...personnages} />
        </section>
      )}

      <AutreFacon importerCode={importerCode} occupe={occupe} showToast={showToast} />
    </Page>
  );
}

/** Un personnage est arrivé, mais son build a des modifications non validées : on demande avant de les remplacer. */
function Arrivee({ arrive, occupe, importer }) {
  if (!arrive) return null;
  const { b, lie } = arrive;
  return (
    <div className="importer-arrive" role="alert">
      <p>
        <b>Votre personnage est arrivé.</b> « {lie.name} » a des modifications que vous n'avez pas validées : le mettre à jour les remplace.
      </p>
      <div className="row wrap">
        <button className="btn principal" disabled={occupe} onClick={() => importer(b, lie)}>Mettre à jour « {lie.name} »</button>
        <button className="btn" disabled={occupe} onClick={() => importer(b)}>En faire un nouveau build</button>
      </div>
    </div>
  );
}

/** Personnages à importer, d'où qu'ils viennent : qui ils sont, et s'ils sont déjà dans un build. */
function Personnages({ liste, graph, builds, occupe, importer, recu }) {
  return (
    <ul className="importer-liste">
      {liste.map((b) => {
        const lie = buildLie(builds, b);
        const aJour = lie && b.modifieLe && lie.pob.modifieLe >= b.modifieLe;
        const cls = graph.classById[b.classe];
        const quoi = [graph.ascById[b.ascendance]?.name || cls?.name, `niveau ${b.niveau}`, b.ligue && `ligue ${b.ligue}`].filter(Boolean).join(', ');
        return (
          <li key={b.fichier || b.personnage}>
            <Portrait cls={cls} taille={48} />
            <div className="importer-qui">
              <div className="carte-build-nom">{b.fichier && !nomDeFichier(b.fichier) ? 'Personnage sans nom' : b.nom}</div>
              <div className="muted">{quoi}.{b.modifieLe && ` ${b.direct ? 'Reçu' : 'Enregistré'} ${ilYA(b.modifieLe)}.`}</div>
            </div>
            {aJour ? (
              <span className="muted">À jour dans « {lie.name} »</span>
            ) : (
              <>
                {lie && <button className="btn ghost" disabled={occupe} onClick={() => importer(b)}>Nouveau build</button>}
                <button className="btn" disabled={occupe} onClick={() => recu(b)}>{lie ? `Mettre à jour « ${lie.name} »` : 'Importer'}</button>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Connexion directe au compte Path of Exile. Rien ne s'affiche tant que l'outil n'a pas d'identifiant d'application. */
function Compte({ showToast, ...personnages }) {
  const [compte, setCompte] = useState(null); // { possible, connecte, refusee, compte }
  const [liste, setListe] = useState(null);
  const relire = async () => {
    const c = await get('/api/compte/etat');
    setCompte(c);
    setListe(null);
    if (c.connecte) setListe(await get('/api/compte/personnages'));
  };
  const essayer = (f) => f().catch((e) => showToast(e.message, 'error'));
  useEffect(() => {
    essayer(relire);
  }, []);
  if (!compte?.possible) return null;

  const connecter = () => essayer(async () => window.location.assign((await post('/api/compte/connexion')).url));
  const deconnecter = () => essayer(async () => (await post('/api/compte/deconnexion'), relire()));
  // un import raté peut venir d'une connexion expirée : on relit où on en est
  const puis = (f) => async (...a) => (await f(...a)) || essayer(relire);
  return (
    <section className="importer-compte">
      <h2>Votre compte Path of Exile</h2>
      {compte.connecte ? (
        <>
          {!liste && <p className="importer-attente" role="status"><span className="status-dot wait" aria-hidden="true" /> On demande vos personnages à Path of Exile…</p>}
          {liste?.length === 0 && <p>Ce compte n'a pas de personnage dans Path of Exile 2.</p>}
          {liste?.length > 0 && <Personnages liste={liste} {...personnages} importer={puis(personnages.importer)} recu={puis(personnages.recu)} />}
          <div className="row wrap">
            <button className="btn ghost" onClick={() => essayer(relire)}>Actualiser</button>
            <button className="btn ghost" onClick={deconnecter}>Se déconnecter{compte.compte ? ` de ${compte.compte}` : ''}</button>
          </div>
        </>
      ) : (
        <>
          <p>Connectez-vous sur le site officiel de Path of Exile, puis choisissez votre personnage ici. L'outil ne voit pas votre mot de passe et peut seulement lire vos personnages.</p>
          <button className="btn principal" onClick={connecter}>Se connecter à Path of Exile</button>
          {compte.refusee && <p role="alert">La connexion n'a pas abouti. Réessayez, et acceptez la demande sur le site de Path of Exile.</p>}
        </>
      )}
      <h2>Ou passez par Path of Building</h2>
    </section>
  );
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
