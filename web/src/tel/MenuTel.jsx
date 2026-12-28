// Téléphone, page « Menu » : tout ce qui n'est ni un build, ni le bac à sable, ni le wiki.
import Icone from '../components/Icone.jsx';
import Page from '../components/Page.jsx';
import BoutonIA from '../components/ConnecterIA.jsx';
import { LangueBouton } from '../components/Menu.jsx';
import { WEB } from '../api.js';
import { resumeCompte } from '../compte.js';
import { estConnecte } from '../adresse.js';

export default function MenuTel({ builds, aller, showToast, compte }) {
  const lien = (id, icone, mot, sous) => (
    <button className="rangee" onClick={() => aller(id)}>
      <Icone nom={icone} />
      <span className="rangee-texte">{mot}{sous && <span className="muted">{sous}</span>}</span>
      <Icone nom="droite" taille={18} />
    </button>
  );
  return (
    <Page titre="Menu" className="menu-tel" libre>
      <div className="rangees">
        {compte && lien('compte', 'compte', estConnecte(compte) ? compte.pseudo : 'Se connecter', compte.pseudo ? resumeCompte(compte) : 'Retrouver vos builds sur tous vos appareils')}
      </div>
      <div className="rangees">
        {lien('builds', 'builds', 'Mes builds', builds.length ? `${builds.length} build${builds.length > 1 ? 's' : ''}` : 'Créer votre premier build')}
        {lien('import', 'importer', 'Importer mon personnage')}
        {lien('help', 'help', 'Aide', "Comment se servir de l'outil")}
      </div>
      <h2>Réglages</h2>
      <div className="rangees">
        <div className="rangee"><Icone nom="mots" /><span className="rangee-texte">Langue des textes du jeu</span><LangueBouton /></div>
        {WEB && <div className="rangee"><Icone nom="bulle" /><span className="rangee-texte">Connecter une IA<span className="muted">Claude, ChatGPT ou Gemini</span></span><BoutonIA showToast={showToast} aller={aller} /></div>}
      </div>
    </Page>
  );
}
