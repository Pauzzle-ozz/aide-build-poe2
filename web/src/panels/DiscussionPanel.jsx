// Page Notes, côté « Écrire à l'IA » : on écrit son message, on l'envoie à son IA avec tout le build, et sa réponse s'affiche ici.
// Règles et textes : src/core/discussion.mjs. L'IA répond par ses outils (lire_discussion, repondre_discussion).
import { useEffect, useRef, useState } from 'react';
import { echanges, MESSAGE_MAX, messageComplet, messageCourt } from '@core/discussion.mjs';
import { nomVersion } from '@core/versions.mjs';
import { api, get, post, WEB } from '../api.js';
import { nomDePage } from '../adresse.js';
import { choisirLieu, IAS, lieuChoisi, ouvrirAppli } from '../envoi-ia.js';
import { useIsMobile } from '../mobile.js';
import { isSandbox } from '../sandbox.js';
import { versionsDe } from '../versions.js';
import { AvisIA, useIA } from '../components/ConnecterIA.jsx';
import { useDialog } from '../components/Dialog.jsx';
import Markdown from '../components/Markdown.jsx';
import Page from '../components/Page.jsx';

/** Les deux côtés de la page Notes. */
export function OngletsNotes({ page, aller }) {
  return (
    <div className="segments notes-onglets" role="tablist" aria-label="Notes">
      {[['notes', 'Notes du build'], ['discussion', "Écrire à l'IA"]].map(([id, nom]) => (
        <button key={id} role="tab" aria-selected={page === id} onClick={() => aller(id)}>{nom}</button>
      ))}
    </div>
  );
}

const quand = (iso) => {
  const d = new Date(iso);
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? heure : `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}, ${heure}`;
};
const depuis = (nom) => ({ Principal: 'depuis le build principal', Labo: 'depuis le labo', 'Bac à sable': 'depuis le bac à sable' })[nom] || `depuis ${nom.startsWith('Annexe') ? "l'annexe" : 'le labo'}${nom.replace(/^Annexe|^Labo/, '')}`;

/** Le message pas encore envoyé survit à un changement de page ou de version. */
const enCours = new Map();

export default function DiscussionPanel({ build, builds, aller, showToast, switchBuild, nouvelle }) {
  const [messages, setMessages] = useState(null);
  const [c, setC] = useState(null); // ce que l'IA doit savoir du build ouvert
  const { versions, lui } = versionsDe(build, builds);
  const cle = lui?.versionDe?.build || lui?.id || build.id;
  const [texte, setTexte] = useState(enCours.get(cle) || '');
  const [parti, setParti] = useState(null); // le message qu'on vient d'envoyer : { copie: il est dans le presse-papiers, lieu }
  const [, mod] = useIA();
  const mobile = useIsMobile();
  const dialog = useDialog();
  const ia = IAS[mod?.iaChoisie()] || IAS.claude;
  const chemin = `/api/builds/${build.id}/discussion`;
  const erreur = (e) => showToast(e.message, 'error');

  useEffect(() => {
    get(chemin).then((d) => setMessages(d.messages), erreur);
  }, [chemin, nouvelle]);
  // refait quand le build change ; en attendant, le précédent reste bon à envoyer
  useEffect(() => {
    let fini = false;
    const t = setTimeout(() => get(`${chemin}/contexte`).then((x) => !fini && setC(x), (e) => !fini && erreur(e)), c ? 600 : 50);
    return () => {
      fini = true;
      clearTimeout(t);
    };
  }, [chemin, build, builds]);

  const ecrire = (t) => {
    enCours.set(cle, t);
    setTexte(t);
  };
  const suite = useRef(null);
  /** Copie d'abord (il faut que la page ait encore la main), puis ouvre l'IA. dejaLa : le message est dans la discussion. */
  const envoyer = async (t, dejaLa) => {
    const m = { texte: t, lieu: WEB ? window.location.origin : 'http://localhost:4747', c };
    const lieu = mobile ? null : lieuChoisi(ia);
    const copie = await navigator.clipboard?.writeText(messageComplet(m)).then(() => true, () => false);
    if (lieu === 'appli') ouvrirAppli(ia.appli(messageCourt(m)));
    else if (lieu === 'site') window.open(ia.site, '_blank', 'noopener');
    setParti({ copie: !!copie, lieu, texte: t });
    if (dejaLa) return;
    try {
      const d = await post(chemin, { texte: t });
      setMessages(d.messages);
      ecrire('');
    } catch (e) {
      erreur(e);
    }
  };
  useEffect(() => {
    if (parti) suite.current?.scrollIntoView({ block: 'nearest' });
  }, [parti]);
  const recopier = () => navigator.clipboard?.writeText(messageComplet({ texte: parti.texte, lieu: window.location.origin, c })).then(() => setParti({ ...parti, copie: true }), () => showToast('Copie impossible : votre navigateur la refuse.', 'error'));

  const retirer = async (m) => {
    if (!(await dialog.confirm(m ? 'Retirer ce message et sa réponse ?' : 'Effacer toute la discussion ? Vos notes et vos annexes restent.', { title: 'Discussion', okLabel: m ? 'Retirer' : 'Effacer', danger: true }))) return;
    api('DELETE', m ? `${chemin}?message=${m.id}` : chemin).then((d) => setMessages(d.messages), erreur);
  };

  const annexes = versions.filter((v) => v.versionDe).length;
  return (
    <Page titre={nomDePage('notes', build.id)} className="notes-page discussion">
      <OngletsNotes page="discussion" aller={aller} />
      <AvisIA showToast={showToast} aller={aller} />
      <form className="discussion-ecrire" onSubmit={(e) => { e.preventDefault(); envoyer(texte.trim()); }}>
        <textarea
          className="input"
          rows={5}
          aria-label="Votre message"
          placeholder={"Ce que vous voulez changer, ou ce que vous avez changé.\nPar exemple : « J'ai pris plus de Vie dans l'annexe ii. Est-ce une bonne idée ? »"}
          value={texte}
          maxLength={MESSAGE_MAX}
          onChange={(e) => ecrire(e.target.value)}
        />
        <div className="discussion-envoi">
          <button className="btn principal" disabled={!texte.trim() || !c}>Envoyer à {ia.nom}</button>
          <span className="muted">
            {isSandbox(build)
              ? 'Avec tout le bac à sable : classe, passifs, gemmes, équipement et notes.'
              : `Avec tout le build : classe, passifs, gemmes, équipement, notes${annexes ? `, et ce qui change ${build.versionDe ? 'par rapport au principal' : `dans ${annexes > 1 ? `ses ${annexes} annexes` : 'son annexe'}`}` : ''}. Ses changements vont dans une annexe, jamais dans le build principal.`}
          </span>
        </div>
      </form>
      {parti && (
        <div className="discussion-suite" ref={suite} role="status">
          <Suite ia={ia} parti={parti} mobile={mobile} recopier={recopier} auSite={() => { choisirLieu('site'); setParti({ ...parti, lieu: 'site' }); }} aAppli={() => choisirLieu('appli')} />
          <button className="btn small ghost" onClick={() => setParti(null)}>Fermer</button>
        </div>
      )}
      {messages?.length > 0 && (
        <div className="discussion-fil">
          {echanges(messages).map(({ question, reponses }) => (
            <article key={(question || reponses[0]).id} className="propos">
              {question && (
                <section className="propos-moi">
                  <h3>Vous <span className="muted">{depuis(question.version?.nom || 'Principal')}, {quand(question.le)}</span></h3>
                  <p className="propos-texte">{question.texte}</p>
                </section>
              )}
              {reponses.map((r) => <Reponse key={r.id} r={r} build={build} versions={versions} switchBuild={switchBuild} />)}
              {question && (
                <div className="propos-pied">
                  {!reponses.length && <span className="muted">Pas encore de réponse.</span>}
                  {!reponses.length && question.version?.id === build.id && <button className="btn small" disabled={!c} onClick={() => envoyer(question.texte, true)}>Renvoyer</button>}
                  <button className="btn small ghost" onClick={() => retirer(question)}>Retirer</button>
                </div>
              )}
            </article>
          ))}
          <button className="btn small ghost" onClick={() => retirer()}>Effacer la discussion</button>
        </div>
      )}
    </Page>
  );
}

function Reponse({ r, build, versions, switchBuild }) {
  const annexe = r.annexe && versions.find((v) => v.id === r.annexe);
  return (
    <section className="propos-ia">
      <h3>{r.ia || 'Votre IA'} <span className="muted">{quand(r.le)}</span></h3>
      <Markdown text={r.texte} />
      {annexe && (annexe.id === build.id ? <p className="muted">Ses changements sont dans l'annexe ouverte.</p> : <button className="btn" onClick={() => switchBuild(annexe.id)}>Ouvrir : {nomVersion(annexe)}</button>)}
    </section>
  );
}

/** Ce qu'il reste à faire, une fois le message préparé. */
function Suite({ ia, parti, mobile, recopier, auSite, aAppli }) {
  const { copie, lieu } = parti;
  const site = WEB && ia.site;
  const coller = mobile ? 'collez-le' : <>collez-le (<kbd>Ctrl</kbd> + <kbd>V</kbd>)</>;
  if (!copie && lieu !== 'appli') {
    return <p>Le message est prêt, mais votre navigateur n'a pas voulu le copier. <button className="btn small principal" onClick={recopier}>Copier le message</button></p>;
  }
  if (mobile) {
    return (
      <ol>
        <li>Message copié. {site ? <a className="btn small principal" href={ia.site} target="_blank" rel="noreferrer">Ouvrir {ia.nom}</a> : `Ouvrez ${ia.nom}.`}</li>
        <li>Collez-le dans une nouvelle conversation, et envoyez-le.</li>
        <li><b>Revenez ici</b> : {ia.nom} travaille sur cette page, et sa réponse s'y affichera.</li>
      </ol>
    );
  }
  if (lieu === 'appli') {
    return (
      <>
        <p><b>{ia.nom} s'ouvre avec votre message déjà écrit : il ne vous reste qu'à l'envoyer.</b> Sa réponse s'affichera ici. Gardez cette page ouverte.</p>
        {copie && <p className="muted">Rien ne s'ouvre ? Le message est aussi copié : {site ? <><a href={ia.site} target="_blank" rel="noreferrer" onClick={auSite}>ouvrez {ia.nom} dans le navigateur</a> et {coller}</> : <>ouvrez l'application {ia.nom} et {coller}</>}.</p>}
      </>
    );
  }
  return (
    <>
      <p><b>Message copié : {coller} dans {ia.nom} et envoyez-le.</b> Sa réponse s'affichera ici. Gardez cette page ouverte.</p>
      {ia.appli && <p className="muted">Vous avez l'application {ia.nom} ? <button className="lien" onClick={aAppli}>L'ouvrir directement la prochaine fois</button></p>}
    </>
  );
}
