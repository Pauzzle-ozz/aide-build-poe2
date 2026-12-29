import { Activity, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TreeGraph } from '@core/tree-logic.mjs';
import { norm } from '@core/text.mjs';
import { estEvolutif } from '@core/etapes.mjs';
import { indexerPassifs } from '@core/data-index.mjs';
import { indexerObjets10, profiteDesLies, vueObjets } from '@core/items-model.mjs';
import { brancherJoyaux, slotJoyau } from '@core/joyaux.mjs';
import { indexerMonstres } from '@core/monstres.mjs';
import { indexerMonde } from '@core/monde.mjs';
import { RAYONS } from '@core/marche.mjs';
import { ensembleDuSlot } from '@core/build-model.mjs';
import { estEssai, idVrai } from '@core/essai-id.mjs';
import { get, post, connectWs, WEB } from './api.js';
import { ACCUEIL_WIKI, PAGES, PAGES_BUILD, pageParId, adresseDe, courtId, lireAdresse, nomDePage, pageDArrivee, pageDuCompte } from './adresse.js';
import { useActionsBuild } from './actions-build.js';
import { isSandbox, leaveSandbox } from './sandbox.js';
import { soucheDe, useEnFace } from './versions.js';
import { CalculCtx, creerCalcul, LiesCtx } from './calcul.js';
import { EnsembleCtx, useChoixEnsemble } from './ensemble.js';
import { DegatsCtx, useChoixDegats } from './degats.js';
import { useCompte } from './compte.js';
import TreeView from './components/TreeView.jsx';
import Scene from './components/Scene.jsx';
import Menu from './components/Menu.jsx';
import { demarrerIA } from './components/ConnecterIA.jsx';
import Bandeau from './components/Bandeau.jsx';
import { BarreEtapes } from './components/Etapes.jsx';
import Icone from './components/Icone.jsx';
import Markdown from './components/Markdown.jsx';
import EtapesPanel from './panels/EtapesPanel.jsx';
import AccueilPanel from './panels/AccueilPanel.jsx';
import ItemsPanel from './panels/ItemsPanel.jsx';
import SkillsPanel from './panels/SkillsPanel.jsx';
import StatsPanel from './panels/StatsPanel.jsx';
import DegatsPanel from './panels/DegatsPanel.jsx';
import NotesPanel from './panels/NotesPanel.jsx';
import DiscussionPanel from './panels/DiscussionPanel.jsx';
import ComparerPanel from './panels/ComparerPanel.jsx';
import WikiPanel from './panels/wiki/WikiPanel.jsx';
import MarchePanel from './panels/marche/MarchePanel.jsx';
import HelpPanel from './panels/HelpPanel.jsx';
import BuildsPanel from './panels/BuildsPanel.jsx';
import ImportPanel from './panels/ImportPanel.jsx';
import ComptePanel from './panels/ComptePanel.jsx';
import { ConnexionPanel, ProfilPanel } from './panels/ConnexionPanel.jsx';
import { BarreEspaces, HautBuild } from './tel/Coquille.jsx';
import MenuTel from './tel/MenuTel.jsx';
import RechercheArbre from './tel/RechercheArbre.jsx';
import { pile } from './tel/pile.js';
import MigrationReport from './components/MigrationReport.jsx';
import MiseAJour from './components/MiseAJour.jsx';
import { useMiseAJour } from './mise-a-jour.js';
import { TermsProvider } from './components/Terms.jsx';
import { LangCtx, readLang, saveLang, englishView, labelsFor } from './lang.jsx';
import { useIsMobile } from './mobile.js';

const PAGE_DU_BUILD = new Set(PAGES_BUILD.map((p) => p.id));

/** L'utilisateur est-il en train d'écrire ou de répondre à une fenêtre ? Son IA ne change alors pas sa page. */
function enSaisie() {
  if (document.querySelector('.modal-back')) return true;
  const a = document.activeElement;
  if (a?.matches?.('textarea:not([readonly]), select, input:not([readonly]):not([type="range"]):not([type="checkbox"])')) return true;
  return [...document.querySelectorAll('[data-saisie]')].some((e) => e.offsetParent !== null);
}

/** Ouvre un build : il devient le build actif de l'outil (d'une version à l'autre, à la même étape : on le lit après). */
async function ouvrirBuild(id) {
  try {
    await post(`/api/builds/${encodeURIComponent(id)}/activate`);
  } catch (e) {
    // un labo reste sur l'appareil où il a été ouvert : ailleurs, son adresse mène au build principal
    if (estEssai(id)) return ouvrirBuild(idVrai(id));
    throw e;
  }
  return get(`/api/builds/${encodeURIComponent(id)}`);
}

/** Le site vient-il d'être ouvert dans cet onglet ? Une page rechargée, ou rendue par le téléphone après une pause, n'est pas une visite. */
function nouvelleVisite() {
  const CLE = 'aide-poe2-visite';
  try {
    const vue = sessionStorage.getItem(CLE);
    sessionStorage.setItem(CLE, '1');
    return !vue;
  } catch {
    return performance.getEntriesByType('navigation')[0]?.type !== 'reload';
  }
}

/** Version en ligne : message affiché à l'arrivée si la mémoire du navigateur est bloquée */
function webNotices(state) {
  const out = [];
  if (state.persistent === false) {
    out.push({
      id: 'memoire',
      title: 'Attention : rien ne sera gardé',
      text: "Votre navigateur bloque l'enregistrement pour ce site (navigation privée ou cookies refusés) : vos builds seront **perdus en fermant la page**. Avant de partir, téléchargez une sauvegarde dans « Mes builds ».",
    });
  }
  return out;
}

export default function App() {
  const [raw, setRaw] = useState(null);
  const [lang, setLangState] = useState(readLang);
  const setLang = useCallback((l) => {
    saveLang(l);
    setLangState(l);
  }, []);
  // données dans la langue choisie (textes officiels anglais ou français du jeu)
  const data = useMemo(() => (raw && lang === 'en' ? englishView(raw) : raw), [raw, lang]);
  const langValue = useMemo(() => ({ lang, setLang, view: data, raw, L: labelsFor(lang) }), [lang, setLang, data, raw]);
  // moteur de calcul : ses données arrivent après l'affichage de l'arbre ; false = introuvables
  const [tableCalcul, setTableCalcul] = useState(null);
  const calcul = useMemo(() => (raw && tableCalcul ? creerCalcul(raw, tableCalcul) : null), [raw, tableCalcul]);
  const [error, setError] = useState(null);
  const [premiereVisite, setPremiereVisite] = useState(false);
  const [build, setBuild] = useState(null);
  const lies = useMemo(() => !!(raw && build) && profiteDesLies(build, raw.graph), [raw, build]);
  const [builds, setBuilds] = useState([]);
  const souche = useMemo(() => build && soucheDe(build, builds), [build?.id, builds]);
  const { enFace, recevoirFace } = useEnFace(build, builds, raw?.graph); // essai ou version : le build auquel on le compare
  const tenu = useChoixEnsemble(build, raw?.graph, souche); // Ensemble d'armes tenu, valable sur toutes les pages
  const tenuRef = useRef(tenu);
  tenuRef.current = tenu;
  const degats = useChoixDegats(build, calcul, tenu.ensemble, lang, souche); // aptitude dont on suit les dégâts, et ce que le calcul suppose
  const [connected, setConnected] = useState(false);
  const [pageVoulue, setPage] = useState(null); // page affichée (voir adresse.js) ; null pendant le chargement
  const [focusCmd, setFocusCmd] = useState(null);
  const [highlight, setHighlight] = useState(null);
  const [messages, setMessages] = useState([]);
  const [nouvelle, setNouvelle] = useState(0); // la discussion avec l'IA a changé
  const [toast, setToast] = useState(null);
  const [search, setSearch] = useState('');
  const [wiki, setWiki] = useState(ACCUEIL_WIKI); // endroit du wiki : { rubrique, id }
  const [marche, setMarche] = useState(null); // endroit du marché : un rayon, un objet, ou null
  const [rayon, setRayon] = useState(RAYONS[0].mot); // le rayon que montre sa liste
  const [prixCherche, setPrixCherche] = useState(''); // ce qu'on y cherche : reste écrit quand on ouvre un résultat et qu'on en revient
  const [rechercheWiki, setRechercheWiki] = useState(null); // recherche que l'IA montre dans le wiki
  const [itemsSlot, setItemsSlot] = useState(null);
  const [valeur, setValeur] = useState(null); // valeur du personnage dont on montre la provenance
  const [aptitudeVue, setAptitudeVue] = useState(null); // aptitude à ouvrir dans la page Gemmes
  // rapport de migration 0.5 → 1.0 : build dont on montre le rapport (à l'ouverture d'un ancien build, ou à la demande)
  const [rapport, setRapport] = useState(null);
  const rapportsVus = useRef(new Set());
  const buildRef = useRef(null);
  buildRef.current = build;
  const mobile = useIsMobile();
  const showToast = useCallback((text, kind = 'info') => {
    setToast({ text, kind, id: Date.now() });
  }, []);
  const { compte, recevoirCompte } = useCompte(showToast);
  const compteRef = useRef(null);
  compteRef.current = compte;
  const [entrant, setEntrant] = useState(false); // on se connecte : la page attend que ce soit fini
  // une page qui n'existe que sur téléphone, ouverte sur un grand écran (fenêtre agrandie, adresse copiée) ; les étapes d'un
  // build qui n'en a pas, la comparaison d'un build qui n'a rien en face (on vient d'en ouvrir un autre)
  const voulue = pageParId.get(pageVoulue);
  const permise = entrant ? pageVoulue : pageDuCompte(pageVoulue, compte);
  const page = !mobile && voulue?.tel ? 'builds' : build && ((voulue?.evolutif && !estEvolutif(build)) || (voulue?.compare && !enFace)) ? 'tree' : permise;
  const pageRef = useRef(null);
  pageRef.current = page;
  const visitees = useRef(new Set()); // pages déjà ouvertes : elles gardent leur état (recherche, objet en cours…)
  const remplacer = useRef(true); // la prochaine adresse remplace la précédente dans l'historique
  const origines = useRef(new Map()); // téléphone : d'où l'on a ouvert une page sans build, ou une fiche du wiki : { nom, adresse }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.kind === 'error' ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const prevenir = useCallback((title, text) => setMessages((m) => [...m.slice(-4), { id: Date.now() + Math.random(), title, text }]), []);

  // --- Chargement des données
  useEffect(() => {
    (async () => {
      try {
        const [tree, gems, bases, mods, statTexts, socketables, uniques, artisanat, ameliorations, monstres, sprites, state, list, glossary, monde] = await Promise.all([
          get('/data/tree.json'),
          get('/data/gems.json'),
          get('/data/bases.json'),
          get('/data/mods.json'),
          get('/data/stat-texts.json'),
          get('/data/socketables.json'),
          get('/data/uniques.json'),
          get('/data/artisanat.json').catch(() => undefined),
          get('/data/ameliorations.json').catch(() => null),
          get('/data/monstres.json').catch(() => []),
          get('/assets/sprites.json'),
          get('/api/state'),
          get('/api/builds'),
          get('/data/glossary.json').catch(() => ({ entries: {}, forms: {} })),
          get('/data/monde.json').catch(() => null), // sans lui, le wiki n'a simplement pas ses zones
        ]);
        const graph = new TreeGraph(tree);
        // objets 1.0 : index (modèle d'objet, infobulles, éditeur) et listes au format du wiki
        const objets = indexerObjets10({ bases, mods, statTexts, socketables, uniques, artisanat, ameliorations, tree });
        brancherJoyaux(graph, objets);
        const items = vueObjets(objets);
        const gemsById = new Map(gems.map((g) => [g.id, g]));
        // bases par nom (FR et EN) : classe de l'arme équipée, pour les gemmes qui exigent une arme
        const basesByName = new Map();
        for (const b of items.bases || []) {
          basesByName.set(norm(b.name), b);
          if (b.nameEn) basesByName.set(norm(b.nameEn), b);
        }
        setRaw({ tree, graph, gems, gemsById, basesByName, nodesByName: indexerPassifs(tree), items, objets, monstres: indexerMonstres(monstres), sprites, glossary, monde: indexerMonde(monde) });
        setBuilds(list);
        // chaque visite commence par l'accueil, avec le build de l'adresse ou le dernier ouvert ; une page rechargée reste où elle était
        const adresse = lireAdresse(window.location.hash);
        let ouvert = null;
        const visite = nouvelleVisite();
        let arrivee = pageDArrivee(adresse, visite);
        setPremiereVisite(!list.length);
        if (adresse?.wiki) setWiki(adresse.wiki);
        if (adresse?.marche) setMarche(adresse.marche);
        if (adresse?.buildId && adresse.buildId !== state.activeBuildId) {
          ouvert = await ouvrirBuild(adresse.buildId).catch(() => null);
          if (!ouvert) {
            if (!visite) arrivee = 'builds';
            showToast("Ce build n'existe pas dans cet outil.", 'error');
          }
        }
        setBuild(ouvert || (await get(`/api/builds/${state.activeBuildId}`)));
        setPage(arrivee);
        if (state.web) setMessages(webNotices(state));
      } catch (e) {
        setError(String(e.message || e));
      }
    })();
  }, []);

  useEffect(() => {
    if (!raw) return;
    Promise.all([get('/data/calc/lignes.json'), get('/data/calc/base.json'), get('/data/calc/aptitudes.json')]).then(
      ([lignes, base, aptitudes]) => setTableCalcul({ lignes: lignes.lignes, base, aptitudes }),
      (e) => {
        console.error('Données de calcul introuvables', e);
        setTableCalcul(false);
      },
    );
  }, [!raw]);

  // --- Pages : aller à une page, et tenir l'adresse à jour (« retour » du navigateur, rechargement au même endroit)
  /** Retient la page qu'on quitte, pour en proposer le retour. */
  const noterOrigine = (cle) => {
    const id = pageRef.current;
    if (id && cle && cle !== id) origines.current.set(cle, { nom: nomDePage(id, buildRef.current?.id), adresse: window.location.hash });
  };
  /** Aller dans le wiki : son accueil, une rubrique ou une fiche. */
  const allerWiki = useCallback((rubrique = null, id = null) => {
    if (pageRef.current !== 'library') noterOrigine(id == null ? null : `${rubrique}/${courtId(id)}`);
    setWiki({ rubrique, id: id == null ? null : courtId(id) });
    setPage('library');
  }, []);
  /** Changer d'endroit dans le marché. Ses monnaies n'ont qu'une adresse, celle du marché : « retour » les reconnaît. */
  const changerMarche = useCallback((endroit) => setMarche(endroit && endroit !== RAYONS[0].mot ? courtId(endroit) : null), []);
  /** Aller au marché : à un rayon, à un objet, ou à ses monnaies (`null`). */
  const allerMarche = useCallback((endroit = null) => {
    if (pageRef.current !== 'marche') noterOrigine(endroit && `marche/${courtId(endroit)}`);
    setPrixCherche('');
    changerMarche(endroit);
    setPage('marche');
  }, []);
  const aller = useCallback((id) => {
    if (!pageParId.has(id)) return;
    id = pageDuCompte(id, compteRef.current);
    if (pageParId.get(id).libre && id !== 'library' && id !== 'marche') noterOrigine(id);
    setPage(id);
  }, []);
  /** Se connecter (« entrer ») ou créer son profil (« creer »), puis revenir à l'accueil. */
  const entrerCompte = useCallback(async (action, champs) => {
    setEntrant(true);
    try {
      const etat = await post(`/api/mon-compte/${action}`, champs);
      recevoirCompte(etat);
      setPage('accueil');
      return etat;
    } finally {
      setEntrant(false);
    }
  }, [recevoirCompte]);
  // avant les effets des pages : ce qu'elles ouvrent prend sa place dans l'historique après elles (tel/pile.js)
  useLayoutEffect(() => {
    if (!page || !build) return;
    // une page mise à la place d'une autre (se connecter, une fois connecté) prend aussi sa place dans l'historique
    pile.aller(adresseDe(page, build.id, page === 'marche' ? marche : wiki), remplacer.current || permise !== pageVoulue);
    remplacer.current = false;
    if (permise !== pageVoulue) setPage(permise);
  }, [page, permise !== pageVoulue, build?.id, wiki, marche]);
  useEffect(() => {
    if (!page || !build || page === 'library' || page === 'marche') return; // ils donnent eux-mêmes le nom de leur fiche
    const nom = nomDePage(page, build.id);
    document.title = pageParId.get(page).libre ? `${nom} - Aide Build PoE2` : `${nom}, ${isSandbox(build) ? 'bac à sable' : build.name} - Aide Build PoE2`;
  }, [page, build?.id, build?.name]);
  useEffect(() => {
    const versAdresse = async () => {
      const adresse = lireAdresse(window.location.hash);
      if (!adresse) return;
      if (adresse.buildId && adresse.buildId !== buildRef.current?.id) {
        try {
          setBuild(await ouvrirBuild(adresse.buildId));
        } catch {
          remplacer.current = true;
          setPage('builds');
          return showToast("Ce build n'existe plus.", 'error');
        }
      }
      if (adresse.wiki) setWiki(adresse.wiki);
      if (adresse.page === 'marche') setMarche(adresse.marche);
      setPage(adresse.page);
    };
    window.addEventListener('popstate', versAdresse);
    return () => window.removeEventListener('popstate', versAdresse);
  }, [showToast]);

  /** Montre des passifs dans l'arbre : on y va, ils brillent quelques secondes, la vue se centre sur le premier (`ensemble` : au milieu de tous ; 'cadre' : de quoi les voir tous). */
  const montrer = useCallback((demandes, { zoom, duree = 8000, deblocage, ensemble } = {}) => {
    const ids = demandes.filter((id) => data.graph.aSaPlace(data.graph.node(id), buildRef.current));
    if (!ids.length) return showToast("L'arbre de ce build n'a pas ce Talent : il est à une autre classe, ou ne s'obtient que par instillation.");
    setPage('tree');
    setHighlight({ ids, until: Date.now() + duree });
    setFocusCmd({ node: ids[0], highlight: ids, zoom, deblocage, ensemble, t: Date.now() });
  }, [data, showToast]);

  /** Montre d'où vient une valeur du personnage (ou ses dégâts), une aptitude, ou un objet équipé. */
  const expliquer = useCallback((id) => {
    if (id === 'degats') return setPage('degats');
    setValeur({ id, t: Date.now() });
    setPage('stats');
  }, []);
  const voirAptitude = useCallback((id) => {
    setAptitudeVue({ id, t: Date.now() });
    setPage('skills');
  }, []);
  // ouvrir la case d'une arme fait tenir son Ensemble d'armes
  const ouvrirCase = useCallback((slot) => {
    if (ensembleDuSlot(slot)) tenuRef.current.choisir(ensembleDuSlot(slot));
    setItemsSlot(slot);
  }, []);
  const [depart, setDepart] = useState(null); // personnage choisi dans le wiki pour un nouveau build
  const departPris = useCallback(() => setDepart(null), []);
  const voirObjet = useCallback((slot) => {
    ouvrirCase(slot);
    setPage('items');
  }, [ouvrirCase]);

  useEffect(() => {
    demarrerIA();
  }, []);

  // --- Temps réel
  useEffect(() => {
    return connectWs(async (msg) => {
      if (msg.type === 'hello') {
        // (re)connexion : on resynchronise la liste et le build actif (des builds ont pu être créés entre-temps)
        setBuilds(await get('/api/builds'));
        if (msg.activeBuildId && msg.activeBuildId !== buildRef.current?.id) setBuild(await get(`/api/builds/${msg.activeBuildId}`));
      } else if (msg.type === 'build') {
        if (buildRef.current && msg.build.id === buildRef.current.id) setBuild(msg.build);
        recevoirFace(msg.build);
        if (msg.source === 'claude') setBuilds(await get('/api/builds'));
      } else if (msg.type === 'list') setBuilds(msg.list);
      else if (msg.type === 'active') {
        // plusieurs builds retirés d'un coup : celui-ci a pu partir aussi, le message suivant dira lequel est ouvert
        if (msg.activeBuildId !== buildRef.current?.id) await get(`/api/builds/${msg.activeBuildId}`).then(setBuild, () => {});
      } else if (msg.type === 'compte') recevoirCompte(msg.etat);
      else if (msg.type === 'discussion') {
        setNouvelle((n) => n + 1);
        if (msg.nouveau?.de === 'ia') annoncerReponse(msg);
      }
      else if (msg.type === 'ui') handleUi(msg);
    }, setConnected);
  }, []);

  /** L'IA a répondu dans la discussion : on le dit à qui ne la regarde pas. */
  function annoncerReponse({ cle, nouveau }) {
    const ouvert = buildRef.current;
    const ici = ouvert && (ouvert.versionDe?.build || idVrai(ouvert.id)) === cle;
    if (ici && pageRef.current === 'discussion' && document.visibilityState === 'visible') return;
    const voir = async () => {
      if (!ici) await switchBuild(nouveau.annexe || cle).catch(() => {});
      aller('discussion');
    };
    setMessages((m) => [...m.filter((x) => x.id !== 'reponse').slice(-4), { id: 'reponse', title: nouveau.ia || 'Votre IA', text: 'J\'ai répondu à votre message, dans la page **Notes**.', voir }]);
  }

  function handleUi(msg) {
    if (msg.action === 'message') {
      prevenir(msg.title || msg.ia || 'Votre IA', msg.text);
      return;
    }
    if (msg.action === 'focus') {
      const ids = msg.highlight || msg.preview || (msg.node ? [msg.node] : null);
      const voulue = msg.search ? 'library' : msg.panel || (ids?.length ? 'tree' : null);
      const montrerPage = () => {
        if (voulue) aller(voulue);
        if (msg.ensemble) tenuRef.current.choisir(msg.ensemble);
        if (msg.slot) ouvrirCase(msg.slot);
        if (msg.search) {
          setRechercheWiki({ q: msg.search });
          allerWiki();
        }
        if (ids?.length) setHighlight({ ids: ids.map(Number), until: Date.now() + 9000 });
        if (msg.node || ids?.length || msg.weaponSet != null) setFocusCmd({ node: msg.node, highlight: ids, zoom: msg.zoom, weaponSet: msg.weaponSet, t: Date.now() });
      };
      if (!voulue || !pageParId.has(voulue) || voulue === pageRef.current || !enSaisie()) return montrerPage();
      // on ne coupe pas quelqu'un qui écrit : il ira voir quand il voudra
      setMessages((m) => [
        ...m.filter((x) => x.id !== 'voir').slice(-4),
        { id: 'voir', title: msg.ia || 'Votre IA', text: `J'ai quelque chose à vous montrer : **${nomDePage(voulue, buildRef.current?.id)}**.`, voir: montrerPage },
      ]);
    }
  }

  // --- Opérations sur le build
  // pour, etape : build visé, et son étape, s'ils ne sont plus forcément ceux qu'on regarde (changement envoyé après une pause)
  const doOps = useCallback(async (ops, { quiet, pour = buildRef.current?.id, etape } = {}) => {
    if (!pour) return null;
    try {
      const r = await post(`/api/builds/${pour}/ops`, { ops: Array.isArray(ops) ? ops : [ops], etape, source: 'ui' });
      if (buildRef.current?.id === pour) setBuild(r.build);
      const errs = r.results.flatMap((x) => x?.errors || []);
      if (errs.length && !quiet) showToast(errs.join(' · '), 'error');
      return r;
    } catch (e) {
      showToast(e.message, 'error');
      return null;
    }
  }, [showToast]);

  const refreshList = useCallback(async () => setBuilds(await get('/api/builds')), []);

  // build venu de la 0.5 ouvert pour la première fois : on montre ce qui a changé
  useEffect(() => {
    if (build?.migration && !build.migration.vu && !rapportsVus.current.has(build.id)) setRapport(build);
  }, [build?.id, build?.migration?.vu]);
  const fermerRapport = useCallback(async () => {
    const b = rapport;
    setRapport(null);
    if (!b || b.migration.vu) return;
    rapportsVus.current.add(b.id);
    try {
      const w = await post(`/api/builds/${b.id}/migration/vu`, {});
      if (buildRef.current?.id === w.id) setBuild(w);
      setBuilds(await get('/api/builds'));
    } catch {}
  }, [rapport]);
  const switchBuild = useCallback(async (id) => setBuild(await ouvrirBuild(id)), []);

  // --- Quatre espaces : votre build, le bac à sable, le wiki, le marché
  const actions = useActionsBuild({ build, setBuild, refreshList, showToast, doOps });
  // reprendre le personnage du jeu ; ensuite on le voit, avec « Valider » en haut
  const maj = useMiseAJour({ graph: data?.graph, build, setBuild, refreshList, showToast, prevenir, actif: !!data && !mobile, aFini: () => PAGE_DU_BUILD.has(pageRef.current) || aller('tree') });
  const derniere = useRef('tree'); // dernière page d'un build : on la retrouve en changeant d'espace
  if (PAGE_DU_BUILD.has(page)) derniere.current = page;
  const allerEspace = async (espace, id = derniere.current) => {
    if (espace === 'wiki') return pageRef.current === 'library' ? allerWiki() : aller('library'); // déjà dans le wiki : son accueil
    if (espace === 'marche') return pageRef.current === 'marche' ? allerMarche() : aller('marche');
    if (PAGE_DU_BUILD.has(id)) {
      const bac = isSandbox(buildRef.current);
      if (espace === 'bac' && !bac && !(await actions.ouvrirBac())) return;
      if (espace === 'build' && bac) {
        if (!builds.length) {
          showToast("Vous n'avez pas encore de build : importez votre personnage, ou créez-en un.");
          return aller('builds');
        }
        try {
          setBuild(await leaveSandbox());
        } catch (e) {
          return showToast(e.message, 'error');
        }
      }
    }
    aller(id);
  };
  /**
   * Essayer quelque chose sans toucher au build, puis aller le voir : dans son labo (dans le bac à sable, si c'est lui qui est ouvert).
   * commence : reprendre plutôt, dans le bac à sable, l'équipement théorique commencé autrefois dans ce build
   */
  const essayer = async ({ ops, slot, vers = 'items', commence }) => {
    let b = buildRef.current;
    if (commence) b = await actions.copierEnBac(b, { commence });
    else if (!isSandbox(b) && !estEssai(b)) b = await actions.ouvrirEssai();
    if (!b) return;
    const r = ops && (await doOps(ops, { pour: b.id }));
    if (ops && !r) return aller(vers);
    if (r) setBuild(r.build);
    const la = slot || r?.results?.find((x) => x?.slot)?.slot;
    if (la) ouvrirCase(la);
    const aptitude = vers === 'skills' && r?.results?.find((x) => x?.skill)?.skill;
    if (aptitude) voirAptitude(aptitude.id);
    else aller(vers);
  };
  /** Créer un build avec un personnage déjà choisi : { cls, ascendancy, level }. */
  const nouveauBuild = (choix) => {
    setDepart(choix);
    aller('builds');
  };

  // --- Raccourcis clavier (comme en jeu)
  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (document.querySelector('.modal-back')) return;
      if (k === 'ESCAPE') return aller('tree');
      const p = PAGES.find((x) => x.touche === k || ((k === 'L' || k === 'B') && x.id === 'library') || (k === '?' && x.id === 'help'));
      if (p && !(p.evolutif && !estEvolutif(buildRef.current))) {
        e.preventDefault(); // évite que la lettre du raccourci s'écrive dans le champ de recherche de la page
        aller(p.id === pageRef.current ? 'tree' : p.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aller]);

  if (error) {
    return (
      <div className="attente erreur">
        <h2>Impossible de charger les données</h2>
        <p>{error}</p>
        {WEB ? (
          <p className="muted">Vérifiez votre connexion à Internet, puis rechargez la page.</p>
        ) : (
          <p className="muted">Fermez la fenêtre noire de l'outil, puis relancez <code>lancer</code>. Si l'erreur revient, téléchargez de nouveau l'outil.</p>
        )}
      </div>
    );
  }
  if (!data || !build || !page) {
    return (
      <div className="attente" role="status">
        Chargement de l'arbre passif…
      </div>
    );
  }

  visitees.current.add(page);
  const origineDe = (cle) => {
    const o = origines.current.get(cle);
    return o && { nom: o.nom, revenir: () => pile.revenirA(o.adresse) };
  };
  /** Où ramène la flèche d'une page sans build : d'où l'on vient, sinon la page qui la range. */
  const retourDe = (id, parent) => origineDe(id) || (parent && { nom: pageParId.get(parent).label, revenir: () => pile.revenirA(adresseDe(parent, build.id)) });
  const duBuild = PAGE_DU_BUILD.has(page);
  const ctx = { maj, data, build, doOps, showToast, aller, montrer, switchBuild, builds, refreshList, setBuild, showReport: setRapport, prevenir, expliquer, voirAptitude, voirObjet, voirFiche: allerWiki, voirPrix: allerMarche, essayer, enFace, nouveauBuild, allerEspace, compte };
  const contenu = {
    accueil: () => <AccueilPanel {...ctx} allerWiki={allerWiki} allerMarche={allerMarche} />,
    etapes: () => estEvolutif(build) && <EtapesPanel key={build.id} {...ctx} />,
    builds: () => <BuildsPanel {...ctx} premiereVisite={premiereVisite} depart={depart} departPris={departPris} retour={retourDe('builds')} />,
    items: () => <ItemsPanel {...ctx} selectedSlot={itemsSlot} setSelectedSlot={ouvrirCase} />,
    skills: () => <SkillsPanel {...ctx} demande={aptitudeVue} />,
    stats: () => <StatsPanel {...ctx} valeur={valeur} calculAbsent={tableCalcul === false} />,
    degats: () => <DegatsPanel {...ctx} calculAbsent={tableCalcul === false} />,
    notes: () => <NotesPanel key={build.id} {...ctx} />,
    discussion: () => <DiscussionPanel key={build.id} {...ctx} nouvelle={nouvelle} />,
    comparer: () => enFace && <ComparerPanel {...ctx} calculAbsent={tableCalcul === false} />,
    import: () => <ImportPanel {...ctx} retour={retourDe('import', 'builds')} />,
    library: () => <WikiPanel {...ctx} wiki={wiki} allerWiki={allerWiki} demande={rechercheWiki} origineDe={origineDe} />,
    marche: () => <MarchePanel data={data} endroit={marche} rayon={rayon} setRayon={setRayon} q={prixCherche} setQ={setPrixCherche} aller={changerMarche} voirFiche={allerWiki} origineDe={origineDe} />,
    help: () => <HelpPanel connected={connected} aller={aller} allerWiki={allerWiki} allerMarche={allerMarche} retour={retourDe('help', 'menu')} />,
    compte: () => <ComptePanel compte={compte} recevoirCompte={recevoirCompte} showToast={showToast} retour={retourDe('compte', 'menu')} />,
    connexion: () => <ConnexionPanel compte={compte} ici={builds.length} entrer={entrerCompte} showToast={showToast} aller={aller} retour={retourDe('connexion', 'accueil')} />,
    profil: () => <ProfilPanel ici={builds.length} entrer={entrerCompte} showToast={showToast} aller={aller} retour={retourDe('profil', 'accueil')} />,
    menu: () => <MenuTel {...ctx} />,
  };

  const termNode = (id) => montrer([id]);
  const recherche = mobile ? <RechercheArbre search={search} setSearch={setSearch} highlight={highlight} setHighlight={setHighlight} /> : (
    <div className="tree-search">
      <Icone nom="loupe" taille={18} />
      <input
        className="input"
        type="search"
        enterKeyHint="search"
        aria-label="Rechercher dans l'arbre"
        placeholder="Rechercher : critique, vie, Résolution…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {search && <button className="btn ghost carre" aria-label="Effacer la recherche" onClick={() => setSearch('')}><Icone nom="croix" taille={16} /></button>}
      {highlight && <button className="btn" onClick={() => setHighlight(null)} title="Les passifs montrés ne brillent plus">Effacer le surlignage</button>}
    </div>
  );

  return (
    <LangCtx.Provider value={langValue}>
    <CalculCtx.Provider value={calcul}>
    <LiesCtx.Provider value={lies}>
    <EnsembleCtx.Provider value={tenu}>
    <DegatsCtx.Provider value={degats}>
    <TermsProvider data={data} page={page} onWiki={allerWiki} onNode={termNode}>
    <div className="app">
      {!mobile && <Menu page={page} wiki={wiki} allerWiki={allerWiki} rayon={prixCherche.trim() ? null : rayon} allerMarche={allerMarche} aller={aller} allerEspace={allerEspace} data={data} build={build} builds={builds} actions={actions} switchBuild={switchBuild} comparable={!!enFace} connected={connected} showToast={showToast} compte={compte} />}
      <div className={`contenu ${duBuild && (isSandbox(build) || estEssai(build)) ? 'bac' : ''}`}>
      {duBuild && (mobile ? <HautBuild {...ctx} page={page} /> : <Bandeau {...ctx} />)}
      {duBuild && !mobile && estEvolutif(build) && <BarreEtapes build={build} doOps={doOps} />}
      <div className="main">
        <Scene actif={page === 'tree'}>
          <TreeView
            tree={data.tree}
            graph={data.graph}
            sprites={data.sprites}
            build={build}
            actif={page === 'tree'}
            outils={recherche}
            focusCmd={focusCmd}
            search={search}
            highlight={highlight}
            onAllocate={(id, { attribute, variant, mode, debloquer } = {}) =>
              doOps([{ op: 'allocate', nodes: [id], weaponSet: mode || 0, variant, debloquer }, ...(attribute ? [{ op: 'setAttribute', node: id, attribute }] : [])])
            }
            onAscendance={(ascendancy) => doOps({ op: 'setAscendancy', ascendancy })}
            onDeallocate={(id) => doOps({ op: 'deallocate', nodes: [id] })}
            onSetAttribute={(id, attribute) => doOps({ op: 'setAttribute', node: id, attribute })}
            objets={data.objets}
            onJoyau={(id) => voirObjet(slotJoyau(id))}
            onFiche={(id) => allerWiki('passifs', id)}
            onChooseVariant={(id, variant) => doOps({ op: 'chooseVariant', node: id, variant })}
          />
          {!mobile && <div className="tree-legend">Glisser pour se déplacer, molette pour zoomer, clic pour allouer ou retirer, clic droit pour garder une carte ouverte ou changer un attribut</div>}
        </Scene>
        {PAGES.filter((p) => p.id !== 'tree' && visitees.current.has(p.id)).map((p) => (
          <Activity key={p.id} mode={page === p.id ? 'visible' : 'hidden'}>
            {contenu[p.id]()}
          </Activity>
        ))}
        <div className="ia-stack">
          {messages.map((m) => (
            <div key={m.id} className="ia-msg">
              <div className="head">
                <span>{m.title}</span>
                <button className="x" aria-label="Fermer le message" onClick={() => setMessages((l) => l.filter((x) => x.id !== m.id))}><Icone nom="croix" taille={16} /></button>
              </div>
              <div className="body">
                <Markdown text={m.text} />
              </div>
              {m.voir && (
                <button className="btn principal" onClick={() => { setMessages((l) => l.filter((x) => x.id !== m.id)); m.voir(); }}>Voir</button>
              )}
            </div>
          ))}
        </div>
        {maj.fenetre && <MiseAJour key={maj.fenetre.cible.id} graph={data.graph} maj={maj} showToast={showToast} />}
        {rapport && (
          <MigrationReport
            build={rapport}
            onClose={fermerRapport}
            onNode={async (id) => {
              if (rapport.id !== buildRef.current?.id) await switchBuild(rapport.id);
              await fermerRapport();
              termNode(id);
            }}
            onShowAll={async (ids) => {
              if (rapport.id !== buildRef.current?.id) await switchBuild(rapport.id);
              await fermerRapport();
              montrer(ids, { zoom: 0.05, duree: 15000 });
            }}
          />
        )}
        {toast && <div key={toast.id} className={`toast ${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'}>{toast.text}</div>}
      </div>
      </div>
      {mobile && <BarreEspaces page={page} build={build} aller={aller} allerEspace={allerEspace} />}
    </div>
    </TermsProvider>
    </DegatsCtx.Provider>
    </EnsembleCtx.Provider>
    </LiesCtx.Provider>
    </CalculCtx.Provider>
    </LangCtx.Provider>
  );
}
