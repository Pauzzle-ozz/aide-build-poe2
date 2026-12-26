// Page « Équipement » : le mannequin, l'objet de la case choisie, et à côté sa carte ou ce qu'on peut lui ajouter.
// Une case vide propose quoi y mettre. Sur téléphone, une liste remplace le mannequin, et chaque écran prend la place du précédent.
import { useEffect, useMemo, useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import Mannequin, { MEMBRES } from './equipement/Mannequin.jsx';
import EditeurObjet, { ObjetAncien } from './equipement/EditeurObjet.jsx';
import ChoixObjet from './equipement/ChoixObjet.jsx';
import ColleObjet, { lireColle } from './equipement/ColleObjet.jsx';
import { CaseVideDuJeu, CompareAuBuild, ObjetDuJeu, TeteDuJeu } from './equipement/EquipementDuJeu.jsx';
import ApportDegats from './equipement/ApportDegats.jsx';
import { PrixEquipement } from '../components/Marche.jsx';
import { oublierRecette, reprendreRecette } from './equipement/Recette.jsx';
import { nomDePage } from '../adresse.js';
import { useIsMobile } from '../mobile.js';
import { useCalcul } from '../calcul.js';
import { useEnsemble } from '../ensemble.js';
import { SLOT_LABEL, slotEnsemble, slotShown, unlockedSlots } from '@core/build-model.mjs';
import { decrireObjet, placesAffixes, VERSION_OBJET } from '@core/items-model.mjs';
import { specDe } from '@core/items-editeur.mjs';
import { chassesJoyaux } from '@core/joyaux.mjs';
import { equipementVerrouille, slotVerrouille } from '@core/equipement.mjs';
import { estSlotEcuyer, SLOTS_ECUYER } from '@core/ecuyer.mjs';
import { cleBuild } from '@core/etapes.mjs';
import { chasseCorps } from '@core/tatouages.mjs';
import EtatEcuyer from './equipement/EtatEcuyer.jsx';
import Tatouages, { ChoixTatouage } from './equipement/Tatouages.jsx';
import { porteur, prerequisDuPorteur } from './equipement/commun.js';
import ListeEquipement from '../tel/ListeEquipement.jsx';
import { useRetour } from '../tel/retour.jsx';

/** Cases dont l'objet demande plus que ce qu'a celui qui le porte (le personnage, ou son Écuyer). */
function useAlertes(data, build) {
  const calcul = useCalcul();
  const { ensemble } = useEnsemble();
  return useMemo(() => {
    const cases = Object.entries(build.items).filter(([slot, item]) => {
      if (item?.v !== VERSION_OBJET) return false;
      return prerequisDuPorteur(data, build, slot, decrireObjet(data.objets, item), porteur(calcul, build, slot, ensemble)).length > 0;
    });
    return new Set(cases.map(([slot]) => slot));
  }, [data.objets, build, calcul, ensemble]);
}

export default function ItemsPanel({ data, build, doOps, selectedSlot, setSelectedSlot, showToast, montrer, aller, voirFiche, voirAptitude, essayerEnBac }) {
  const mobile = useIsMobile();
  const page = useRef(null);
  const { ensemble } = useEnsemble();
  const [membres, setMembres] = useState(false);
  const [mode, setMode] = useState(null); // null : l'objet de la case ; 'changer' ; 'coller'
  const [cote, setCote] = useState(null); // à côté de l'objet : null (sa carte), 'prefixe', 'suffixe' ou 'base'
  const [colle, setColle] = useState(''); // texte collé hors d'un champ
  const [serie, setSerie] = useState(0); // un autre objet dans la même case : l'éditeur repart de lui
  const cle = cleBuild(build);
  const debloques = useMemo(() => unlockedSlots(build, data.graph), [build, data.graph]);
  const visible = (id) => slotShown(id, build, debloques, { special: membres });
  const alertes = useAlertes(data, build);
  const chasses = useMemo(() => chassesJoyaux(build, data), [build, data]);

  // sur ordinateur une case est toujours ouverte ; sur téléphone on commence par le mannequin
  const defaut = useMemo(() => Object.keys(SLOT_LABEL).find((s) => build.items[s] && !estSlotEcuyer(s)) || 'Weapon 1', [cle]);
  const tatoue = debloques.tatouages || Object.keys(build.tatouages || {}).length > 0; // Artiste martial : des Runes sur le corps
  const voulue = SLOT_LABEL[selectedSlot] || chasses.some((c) => c.slot === selectedSlot) || (tatoue && chasseCorps(selectedSlot)) ? selectedSlot : null;
  // une arme se montre toujours dans l'Ensemble d'armes tenu
  const slot = voulue || !mobile ? slotEnsemble(voulue || defaut, ensemble) : null;
  const item = slot ? build.items[slot] : null;
  // l'Écuyer du Chevalier a ses propres cases : on regarde son équipement, ou celui du personnage
  const [chezLui, setChezLui] = useState(false);
  const ecuyer = debloques.ecuyer || SLOTS_ECUYER.some((s) => build.items[s]);
  const lui = ecuyer && (slot ? estSlotEcuyer(slot) : chezLui);
  const case_ = (!chasseCorps(slot) && slot) || (lui ? SLOTS_ECUYER[0] : 'Weapon 1');
  const verrouille = slotVerrouille(build, case_); // l'équipement du jeu se consulte, il ne se modifie pas
  const etape = mode === 'coller' ? 'choix' : !slot ? 'mannequin' : cote ? 'cote' : 'objet';

  // case choisie ici ou ailleurs (Claude, un lien) : on montre l'objet d'abord
  const [vue, setVue] = useState(`${cle}|${slot}`);
  if (vue !== `${cle}|${slot}`) {
    setVue(`${cle}|${slot}`);
    setMode(null);
    setCote(null);
    if (MEMBRES.includes(slot)) setMembres(true);
    if (slot) setChezLui(estSlotEcuyer(slot));
  }
  // de retour du wiki : la recette qu'on suivait
  useEffect(() => {
    if (reprendreRecette(cle, slot)) setCote('recette');
    oublierRecette();
  }, []);
  useEffect(() => {
    if (mobile) page.current?.closest('.page-corps')?.scrollTo(0, 0);
  }, [etape, mode, slot, mobile]);

  const fermer = cote ? () => setCote(null) : mode ? () => setMode(null) : null;
  const fermerRef = useRef(null);
  fermerRef.current = fermer;
  useEffect(() => {
    // Échap ferme d'abord ce qui est ouvert à côté de l'objet, avant de quitter la page
    const touche = (e) => {
      if (e.key !== 'Escape' || !fermerRef.current || document.querySelector('.tooltip.locked, .term-popup, .modal-back')) return;
      e.preventDefault();
      e.stopPropagation();
      fermerRef.current();
    };
    // Ctrl+V n'importe où sur la page : l'objet copié dans le jeu s'ouvre
    const coller = (e) => {
      if (e.target?.closest?.('input, textarea, select') || document.querySelector('.modal-back')) return;
      const texte = e.clipboardData?.getData('text/plain') || '';
      const lu = lireColle(data.objets, texte, unlockedSlots(build, data.graph));
      if (!lu) return;
      if (verrouille) return showToast("L'équipement de votre personnage vient du jeu. Pour essayer cet objet, collez-le dans le bac à sable.");
      if (lu.erreur && !texte.includes('\n')) return showToast("Ce texte n'est pas un objet copié dans le jeu.");
      setColle(texte);
      setSerie((n) => n + 1);
      setMode('coller');
    };
    window.addEventListener('keydown', touche, true);
    document.addEventListener('paste', coller);
    return () => {
      window.removeEventListener('keydown', touche, true);
      document.removeEventListener('paste', coller);
    };
  }, [data.objets, showToast, verrouille]);

  const choisir = (id) => {
    setSelectedSlot(id);
    setMode(null);
    setCote(null);
  };
  const equiper = async (quoi, { case: ou = slot, fabrique } = {}) => {
    const r = await doOps({ op: 'equip', slot: ou, ...quoi });
    if (!r) return;
    const avis = r.results.flatMap((x) => x?.warnings || []);
    if (avis.length) showToast(avis.join(' '));
    setSerie((n) => n + 1);
    setMode(null);
    setSelectedSlot(ou);
    // base choisie : ses affixes tout de suite (sur téléphone on montre d'abord l'objet)
    const places = fabrique && placesAffixes(data.objets, quoi.item);
    setCote(!mobile && places?.maxPrefixes ? 'prefixe' : !mobile && places?.maxSuffixes ? 'suffixe' : null);
  };
  const retour = () => setSelectedSlot(null);
  // téléphone, bouton « retour » : du détail à l'objet, de l'objet à la liste
  useRetour(slot, retour);
  useRetour(cote || mode, () => fermerRef.current?.());
  const changerPorteur = (oui) => {
    setChezLui(oui);
    choisir(mobile ? null : oui ? SLOTS_ECUYER.find((s) => build.items[s]) || SLOTS_ECUYER[0] : defaut);
  };
  const coller = () => {
    setColle('');
    setMode('coller');
  };

  let contenu = null;
  const commun = { data, build, slot, doOps, showToast, mobile, retour, chasses, choisir, montrer, voirFiche, essayerEnBac };
  if (mode === 'coller') contenu = <ColleObjet key={`colle${serie}`} {...commun} slot={case_} texte={colle} visible={visible} equiper={equiper} annuler={() => setMode(null)} />;
  else if (chasseCorps(slot)) contenu = <ChoixTatouage key={`${cle}|${slot}`} {...commun} verrouille={verrouille} />;
  else if (slot && verrouille) contenu = item ? <ObjetDuJeu {...commun} /> : <CaseVideDuJeu {...commun} />;
  else if (slot && (!item || mode === 'changer')) contenu = <ChoixObjet key={`${cle}|${slot}`} {...commun} equiper={equiper} annuler={item ? () => setMode(null) : null} />;
  else if (slot) {
    const changerObjet = () => {
      setCote(null);
      setMode('changer');
    };
    const editable = item.v === VERSION_OBJET && data.objets.bases.has(specDe(item).baseId);
    contenu = editable
      ? <EditeurObjet key={`${cle}|${slot}|${serie}`} {...commun} cote={cote} setCote={setCote} changerObjet={changerObjet} />
      : <ObjetAncien {...commun} changerObjet={changerObjet} />;
  }
  const large = mode || !item || verrouille || item.v !== VERSION_OBJET;

  const Porte = mobile ? ListeEquipement : Mannequin;
  return (
    <Page titre={nomDePage('items', build.id)} className="equipement" actions={!verrouille && !mobile && <button className="btn small" onClick={coller}>Coller un objet du jeu</button>}>
      <div className={`equipement-colonnes ${large ? 'large' : ''} etape-${etape}`} ref={page}>
        <Porte coller={verrouille ? null : coller} verrouille={verrouille} data={data} build={build} slot={slot} choisir={choisir} membres={membres} setMembres={setMembres} visible={visible} alertes={alertes} chasses={chasses} montrer={montrer} lui={lui} changerPorteur={ecuyer ? changerPorteur : null} tete={verrouille ? <TeteDuJeu build={build} essayerEnBac={essayerEnBac} /> : lui && equipementVerrouille(build) && !SLOTS_ECUYER.some((s) => build.items[s]) ? <p className="muted">L'import du jeu ne donne pas l'équipement de votre Écuyer : choisissez-le ici vous-même.</p> : build.copiedFrom && !lui ? <CompareAuBuild build={build} /> : null}>
          {lui && <EtatEcuyer build={build} data={data} voirAptitude={voirAptitude} aller={aller} />}
          {!lui && tatoue && <Tatouages data={data} build={build} slot={slot} choisir={choisir} debloque={debloques.tatouages} />}
          <ApportDegats data={data} build={build} slot={slot} choisir={choisir} aller={aller} lui={lui} />
          {!lui && <PrixEquipement data={data} build={build} slot={slot} choisir={choisir} />}
        </Porte>
        {contenu}
      </div>
    </Page>
  );
}
