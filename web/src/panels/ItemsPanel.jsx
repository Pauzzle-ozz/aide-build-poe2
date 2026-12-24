// Page « Équipement » : le mannequin, l'objet de la case choisie, et à côté sa carte ou ce qu'on peut lui ajouter.
// Une case vide propose quoi y mettre. Sur téléphone, les trois s'affichent l'un après l'autre.
import { useEffect, useMemo, useRef, useState } from 'react';
import Page from '../components/Page.jsx';
import Mannequin, { MEMBRES } from './equipement/Mannequin.jsx';
import EditeurObjet, { ObjetAncien } from './equipement/EditeurObjet.jsx';
import ChoixObjet from './equipement/ChoixObjet.jsx';
import ColleObjet, { lireColle } from './equipement/ColleObjet.jsx';
import { CaseVideDuJeu, CompareAuBuild, ObjetDuJeu, TeteDuJeu } from './equipement/EquipementDuJeu.jsx';
import ApportDegats from './equipement/ApportDegats.jsx';
import { oublierRecette, reprendreRecette } from './equipement/Recette.jsx';
import { nomDePage } from '../adresse.js';
import { useIsMobile } from '../mobile.js';
import { useCalcul } from '../calcul.js';
import { useEnsemble } from '../ensemble.js';
import { SLOT_LABEL, slotEnsemble, slotShown, unlockedSlots } from '@core/build-model.mjs';
import { ensembleDe } from '@core/calc/fiche.mjs';
import { decrireObjet, placesAffixes, VERSION_OBJET } from '@core/items-model.mjs';
import { prerequisManquants, specDe } from '@core/items-editeur.mjs';
import { chassesJoyaux } from '@core/joyaux.mjs';
import { equipementVerrouille } from '@core/equipement.mjs';

/** Cases dont l'objet demande plus que ce que le personnage a. */
function useAlertes(data, build) {
  const calcul = useCalcul();
  const { ensemble } = useEnsemble();
  return useMemo(() => {
    const cases = Object.entries(build.items).filter(([slot, item]) => {
      if (item?.v !== VERSION_OBJET) return false;
      const stats = calcul?.stats(build, ensembleDe(slot, ensemble));
      return prerequisManquants(decrireObjet(data.objets, item), { niveau: build.level, stats }).length > 0;
    });
    return new Set(cases.map(([slot]) => slot));
  }, [data.objets, build, calcul, ensemble]);
}

export default function ItemsPanel({ data, build, doOps, selectedSlot, setSelectedSlot, showToast, montrer, aller, voirArtisanat, essayerEnBac }) {
  const mobile = useIsMobile();
  const page = useRef(null);
  const { ensemble } = useEnsemble();
  const [membres, setMembres] = useState(false);
  const [mode, setMode] = useState(null); // null : l'objet de la case ; 'changer' ; 'coller'
  const [cote, setCote] = useState(null); // à côté de l'objet : null (sa carte), 'prefixe', 'suffixe' ou 'base'
  const [colle, setColle] = useState(''); // texte collé hors d'un champ
  const [serie, setSerie] = useState(0); // un autre objet dans la même case : l'éditeur repart de lui
  const debloques = useMemo(() => unlockedSlots(build, data.graph), [build, data.graph]);
  const visible = (id) => slotShown(id, build, debloques, { special: membres });
  const alertes = useAlertes(data, build);
  const chasses = useMemo(() => chassesJoyaux(build, data), [build, data]);

  // sur ordinateur une case est toujours ouverte ; sur téléphone on commence par le mannequin
  const defaut = useMemo(() => Object.keys(SLOT_LABEL).find((s) => build.items[s]) || 'Weapon 1', [build.id]);
  const voulue = SLOT_LABEL[selectedSlot] || chasses.some((c) => c.slot === selectedSlot) ? selectedSlot : null;
  // une arme se montre toujours dans l'Ensemble d'armes tenu
  const slot = voulue || !mobile ? slotEnsemble(voulue || defaut, ensemble) : null;
  const item = slot ? build.items[slot] : null;
  const verrouille = equipementVerrouille(build); // l'équipement du jeu se consulte, il ne se modifie pas
  const etape = mode === 'coller' ? 'choix' : !slot ? 'mannequin' : cote ? 'cote' : 'objet';

  // case choisie ici ou ailleurs (Claude, un lien) : on montre l'objet d'abord
  const [vue, setVue] = useState(`${build.id}|${slot}`);
  if (vue !== `${build.id}|${slot}`) {
    setVue(`${build.id}|${slot}`);
    setMode(null);
    setCote(null);
    if (MEMBRES.includes(slot)) setMembres(true);
  }
  // de retour du wiki : la recette qu'on suivait
  useEffect(() => {
    if (reprendreRecette(build.id, slot)) setCote('recette');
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
      const lu = lireColle(data.objets, texte);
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
  const coller = () => {
    setColle('');
    setMode('coller');
  };

  let contenu = null;
  const commun = { data, build, slot, doOps, showToast, mobile, retour, chasses, choisir, montrer, voirArtisanat, essayerEnBac };
  if (mode === 'coller') contenu = <ColleObjet key={`colle${serie}`} {...commun} texte={colle} visible={visible} equiper={equiper} annuler={() => setMode(null)} />;
  else if (slot && verrouille) contenu = item ? <ObjetDuJeu {...commun} /> : <CaseVideDuJeu {...commun} />;
  else if (slot && (!item || mode === 'changer')) contenu = <ChoixObjet key={`${build.id}|${slot}`} {...commun} equiper={equiper} annuler={item ? () => setMode(null) : null} />;
  else if (slot) {
    const changerObjet = () => {
      setCote(null);
      setMode('changer');
    };
    const editable = item.v === VERSION_OBJET && data.objets.bases.has(specDe(item).baseId);
    contenu = editable
      ? <EditeurObjet key={`${build.id}|${slot}|${serie}`} {...commun} cote={cote} setCote={setCote} changerObjet={changerObjet} />
      : <ObjetAncien {...commun} changerObjet={changerObjet} />;
  }
  const large = mode || !item || verrouille || item.v !== VERSION_OBJET;

  return (
    <Page titre={nomDePage('items', build.id)} className="equipement" actions={!verrouille && <button className="btn small" onClick={coller}>Coller un objet du jeu</button>}>
      <div className={`equipement-colonnes ${large ? 'large' : ''} etape-${etape}`} ref={page}>
        <Mannequin data={data} build={build} slot={slot} choisir={choisir} membres={membres} setMembres={setMembres} visible={visible} alertes={alertes} chasses={chasses} montrer={montrer} tete={verrouille ? <TeteDuJeu build={build} essayerEnBac={essayerEnBac} /> : build.copiedFrom ? <CompareAuBuild build={build} /> : null}>
          <ApportDegats data={data} build={build} slot={slot} choisir={choisir} aller={aller} />
        </Mannequin>
        {contenu}
      </div>
    </Page>
  );
}
