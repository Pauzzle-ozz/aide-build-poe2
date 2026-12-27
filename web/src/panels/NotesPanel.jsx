// Page « Notes » : lecture confortable, modification sur place. Le texte est gardé dans le brouillon du build dès
// qu'on quitte la page : rien ne se perd en allant vérifier l'arbre.
import { useEffect, useRef, useState } from 'react';
import { nomDePage } from '../adresse.js';
import Page, { Vide } from '../components/Page.jsx';
import Markdown from '../components/Markdown.jsx';
import { post } from '../api.js';
import { OngletsNotes } from './DiscussionPanel.jsx';

const MODELE = `# Le principe du build

Ce qui fait les dégâts, ce qui protège.

## Campagne
- Premières aptitudes et soutiens
- Passifs à prendre en premier

## Premières cartes
-

## Fin de jeu
-
`;

export default function NotesPanel({ build, setBuild, showToast, aller }) {
  const [texte, setTexte] = useState(null); // null : lecture
  const depart = useRef('');
  const garde = useRef(null); // dernier texte rejoint au brouillon par cette page
  const actuel = useRef(null);
  actuel.current = { texte, notes: build.notes || '' };
  const enregistrer = async (notes) => {
    garde.current = notes;
    try {
      const r = await post(`/api/builds/${build.id}/ops`, { ops: [{ op: 'setNotes', notes }], source: 'ui' });
      setBuild((b) => (b?.id === build.id ? r.build : b));
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  // page quittée pendant qu'on écrit : le texte rejoint le brouillon
  useEffect(
    () => () => {
      const a = actuel.current;
      if (a.texte != null && a.texte !== a.notes) enregistrer(a.texte);
    },
    [],
  );
  // les notes ont changé ailleurs (Claude) alors que notre texte était déjà gardé : on reprend la nouvelle version
  useEffect(() => {
    const notes = build.notes || '';
    if (texte != null && texte === garde.current && notes !== garde.current) {
      garde.current = notes;
      setTexte(notes);
    }
  }, [build.notes]);
  const commencer = (t) => {
    depart.current = build.notes || '';
    setTexte(t);
  };
  const finir = async () => {
    const t = texte;
    if (t !== (build.notes || '')) await enregistrer(t);
    setTexte(null);
  };
  const annuler = async () => {
    if ((build.notes || '') !== depart.current) await enregistrer(depart.current);
    setTexte(null);
  };

  return (
    <Page
      titre={nomDePage('notes', build.id)}
      className="notes-page"
      actions={
        texte != null ? (
          <>
            <button className="btn ghost" onClick={annuler}>Annuler</button>
            <button className="btn principal" onClick={finir}>Terminer</button>
          </>
        ) : (
          build.notes && <button className="btn" onClick={() => commencer(build.notes)}>Modifier</button>
        )
      }
    >
      {texte == null && <OngletsNotes page="notes" aller={aller} />}
      {texte != null ? (
        <div data-saisie="">
          <textarea className="input notes" aria-label="Notes du build" value={texte} onChange={(e) => setTexte(e.target.value)} autoFocus />
          <p className="muted">Pour la mise en forme : <code># Titre</code>, <code>## Sous-titre</code>, <code>- liste</code>, <code>**gras**</code>. Les termes du jeu se soulignent tout seuls.</p>
        </div>
      ) : build.notes ? (
        <Markdown text={build.notes} />
      ) : (
        <Vide
          titre="Pas encore de notes"
          action={
            <div className="row wrap">
              <button className="btn principal" onClick={() => commencer(MODELE)}>Commencer avec un plan</button>
              <button className="btn" onClick={() => commencer('')}>Page blanche</button>
            </div>
          }
        >
          Écrivez ici comment jouer le build et dans quel ordre le monter. Votre IA peut aussi les écrire : demandez-lui d'expliquer votre build.
        </Vide>
      )}
    </Page>
  );
}
