// Page « Gemmes » : les compétences du build ; celle qu'on a choisie, avec ses dégâts, ses soutiens et d'où vient le chiffre ;
// et les soutiens possibles, avec ce qu'ils apporteraient. Sur téléphone, les trois s'affichent l'un après l'autre.
import { useEffect, useMemo, useState } from 'react';
import { nomDePage } from '../adresse.js';
import Page from '../components/Page.jsx';
import Icone from '../components/Icone.jsx';
import ChampNombre from '../components/ChampNombre.jsx';
import TexteModifiable from '../components/TexteModifiable.jsx';
import { GemTooltip } from '../components/Tooltips.jsx';
import { useHoverCard } from '../components/HoverCard.jsx';
import { EffetGemme } from '../components/Ecarts.jsx';
import Obtention from '../components/Obtention.jsx';
import { Aide, Alterations, ChiffreDegats, Etapes, Hypotheses, NonComptes, PETIT } from '../components/FicheDegats.jsx';
import PourquoiDegats from '../components/PourquoiDegats.jsx';
import { img } from '../api.js';
import { armesParEnsemble, checkSkills, enchassables, ensemblesAptitude, isSupportGem as estSoutien, peutSoutenirGroupe, supportRequirements } from '@core/gems-logic.mjs';
import { GEMME_ECUYER, SLOTS_ECUYER } from '@core/ecuyer.mjs';
import { SLOT_LABEL, unlockedSlots } from '@core/build-model.mjs';
import { cleBuild } from '@core/etapes.mjs';
import { classFilters, gemMatchesClass, classRank, obtainable, allFamilies } from '../gem-classes.js';
import { isTouchInput, useIsMobile } from '../mobile.js';
import { TeteSous, useRetour } from '../tel/retour.jsx';
import { avecSoutien, comparerFiches, gain, parDefaut, sansGemme, texteGain, unite } from '@core/calc/fiche-degats.mjs';
import { nombre, signe } from '@core/calc/fiche.mjs';
import { aptitudesOctroyees } from '@core/calc/octroyees.mjs';
import { gemmeAMonstre, monstreDe, nomAvecMonstre } from '@core/monstres.mjs';
import { rangDuMaitre } from '@core/ordres.mjs';
import { nomObjet, useLang } from '../lang.jsx';
import { useCalcul } from '../calcul.js';
import { useDegats, useParTranches } from '../degats.js';
import { useEnsemble } from '../ensemble.js';
import { NumeroEnsemble } from '../components/ChoixEnsemble.jsx';
import { weaponSetLabel } from '../tree-style.js';
import { pressable } from '../a11y.js';
import { ChoixMonstre, MonstreCapture } from './gemmes/Monstres.jsx';

// la carte d'une gemme se colle au bord de sa colonne (elle ne cache pas la liste) et suit la souris en hauteur
const bord = (e, cote) => e.currentTarget.closest('[data-bord]')?.getBoundingClientRect()[cote] ?? e.clientX;
const NB_SOUTIENS = 5;
const KIND_FR = { skill: "Gemme d'aptitude", support: 'Gemme de soutien', spirit: "Gemme d'Esprit", meta: 'Gemme Méta', lineage: 'Soutien de Lignage' };
const ATTR_FR = { str: 'de Force', dex: 'de Dextérité', int: "d'Intelligence" };

/** Ligne d'une gemme dans les listes : palier, Catégorie (soutiens) ou famille, mots-clés */
function gemSub(g) {
  const parts = [];
  if (g.tier) parts.push(`Palier ${g.tier}`);
  if (g.kind === 'lineage') parts.push('Lignage');
  if (estSoutien(g)) {
    // la Catégorie porte souvent le nom de la gemme elle-même : inutile de le répéter
    parts.push(...(g.supportCategories || []).map((c) => c.name).filter((n) => n !== g.name));
    if (g.weaponRestrictionsFr) parts.push(g.weaponRestrictionsFr);
  } else {
    if (g.category) parts.push(g.category);
    parts.push(...g.tags.slice(0, 4));
  }
  return parts.filter(Boolean).join(', ');
}

const change = (x) => !!x && (x.g == null ? x.delta !== 0 : Math.abs(x.g) >= PETIT);
/** « +650 Dégâts par seconde (+12 %) » : ce qu'un soutien apporte, ou apporterait, à l'aptitude. mot : l'unité, ou rien. */
function GainSoutien({ x, mot = '' }) {
  if (x === undefined) return null;
  if (x === null) return <span className="gain-soutien muted" title="Cette gemme n'est pas encore dans le calcul">pas calculé</span>;
  if (!change(x)) return <span className="gain-soutien muted" title="Ne change pas les dégâts calculés">{mot ? 'Ne change pas ce chiffre' : 'sans effet'}</span>;
  return (
    <span className={`gain-soutien ${x.delta > 0 ? 'gain' : 'perte'}`}>
      <b>{signe(x.delta, Math.abs(x.delta) < 10 ? 1 : 0)}</b>{mot && ` ${mot}`}{x.g != null && ` (${texteGain(x.g)})`}
    </span>
  );
}
/** Écart entre deux mesures, en nombre et en % ; null si elles ne se comparent pas. */
const ecartDe = (avant, apres) => (avant?.valeur && apres?.valeur && avant.parSeconde !== apres.parSeconde ? null : { delta: (apres?.valeur || 0) - (avant?.valeur || 0), g: gain(avant?.valeur || 0, apres?.valeur || 0) });

/**
 * Ce que chaque soutien change aux dégâts : { delta, g (en %) }, et pour ses soutiens actuels les étapes du calcul sur
 * lesquelles ils agissent. L'aptitude qui n'inflige rien elle-même (une aura…) est jugée sur ce qu'elle
 * apporte à l'aptitude suivie. gemmes : soutiens à essayer (null : aucun), à la place du soutien n° `place` s'il est donné ; ses
 * soutiens actuels sont toujours mesurés. porteur : rang de l'aptitude qui porte ces soutiens, si ce n'est pas elle (l'ordre donné
 * à une Créature prend ceux de la gemme qui l'appelle).
 */
function useGains(build, index, gemmes, place, porteur = index) {
  const calcul = useCalcul();
  const { lang } = useLang();
  const degats = useDegats();
  const groupe = build.skills[index];
  const siens = build.skills[porteur];
  // sur la gemme d'une Créature, on peut aussi regarder les ordres qu'elle exécute : ils prennent ses soutiens
  const ordre = !!degats?.suivie?.par && degats.suivie.par === groupe?.gems[0]?.gemId;
  const cible = (groupe && groupe.enabled !== false && !ordre && degats?.duGroupe(groupe.id)) || degats?.suivie || null;
  const actuel = cible && degats.de(build, cible.cle);
  const options = degats?.options;
  const mesurer = (nom, b) => calcul.essai(build, `${nom}|${cible.cle}`, options, () => calcul.degats(b, cible.cle, options));
  const sienne = !!cible && (cible.groupe === groupe?.id || ordre);
  // la gemme de l'Écuyer ne sert qu'à lui : tant qu'il n'a rien à utiliser, il n'y a rien à mesurer
  const utile = !!groupe && groupe.enabled !== false && !!actuel?.valeur && (sienne || groupe.gems[0]?.gemId !== GEMME_ECUYER);
  // tout ce que montre la page Dégâts, pour cette aptitude
  const fiche = useMemo(() => (calcul && sienne ? calcul.fiche(build, cible.cle, { ...options, ensemble: cible.ensemble, lang }) : null), [calcul, build, sienne, cible?.cle, cible?.ensemble, options, lang]);
  // elle n'inflige rien elle-même : ce qu'elle entière apporte à l'aptitude suivie
  const apport = useMemo(() => (utile && !sienne ? ecartDe(degats.de({ ...build, skills: build.skills.filter((s) => s !== groupe) }, cible.cle), actuel) : null), [calcul, build, index, cible?.cle, options, utile, sienne]);
  const places = useMemo(() => {
    if (!utile || !siens) return null;
    return siens.gems.slice(1).map((g, k) => ({ k: k + 1, g })).filter(({ g }) => g.enabled !== false).map(({ k, g }) => ({
      cle: k,
      faire: () => {
        if (actuel.inconnues.includes(g.gemId)) return null;
        const sans = sansGemme(build, porteur, k);
        const x = ecartDe(mesurer(`sans:${porteur}:${k}`, sans), actuel);
        const f = change(x) && fiche?.etapes.length && calcul.fiche(sans, cible.cle, { ...options, ensemble: cible.ensemble, lang });
        return x && { ...x, etapes: f?.etapes?.length ? comparerFiches(f, fiche).etapes : [] };
      },
    }));
  }, [calcul, build, porteur, cible?.cle, options, utile, fiche]);
  const possibles = useMemo(() => {
    if (!utile || !gemmes) return null;
    return gemmes.map((g) => ({
      cle: g.id,
      faire: () => {
        const r = mesurer(`avec:${index}:${place}:${g.id}`, avecSoutien(build, index, g.id, place));
        return !r || r.inconnues.includes(g.id) ? null : ecartDe(actuel, r);
      },
    }));
  }, [calcul, build, index, cible?.cle, options, utile, gemmes, place]);
  const sujet = `${cleBuild(build)} ${groupe?.id} ${cible?.cle}`;
  return { cible, actuel, sienne, fiche, apport, places: useParTranches(places, sujet).mesures, possibles: useParTranches(possibles, `${sujet} ${place}`), utile };
}

/** Un soutien en place : ce qu'il ajoute au chiffre, et par où (« Dégâts +20 %, Vitesse −10 % »). */
function EffetSoutien({ x, mot }) {
  const vus = x?.etapes?.filter((e) => e.gain == null || Math.abs(e.gain) >= PETIT).slice(0, 3) || [];
  return (
    <>
      <div className="soutien-gain"><GainSoutien x={x} mot={mot} /></div>
      {vus.length > 0 && <div className="soutien-par">Agit sur : {vus.map((e, i) => <span key={e.id}>{i > 0 && ', '}{e.titre} {e.gain == null ? `${e.avant} → ${e.apres}` : texteGain(e.gain)}</span>)}</div>}
    </>
  );
}

/** Les dégâts d'une aptitude enchâssée dans une Gemme Méta (celle de ses parties qui inflige le plus), ou pourquoi elle ne sert pas. */
function DegatsEnchassee({ build, siennes }) {
  const d = useDegats();
  const bonnes = siennes.filter((c) => !c.impossible);
  if (!bonnes.length) return siennes.length ? <div className="soutien-gain perte">{siennes[0].impossible}</div> : null;
  const mesures = new Map(bonnes.map((c) => [c.cle, d.de(build, c.cle)]));
  const forte = bonnes.find((c) => c.cle === parDefaut(bonnes, mesures));
  const v = mesures.get(forte?.cle);
  if (!v?.valeur) return <div className="soutien-gain muted">N'inflige pas de dégâts elle-même</div>;
  const suivie = bonnes.some((c) => c.cle === d.cle);
  return (
    <div className="soutien-gain">
      <b>{nombre(v.valeur)}</b> Dégâts {unite(v)}{forte.partie && ` (${forte.partie})`}
      {!suivie && <> <button className="lien" onClick={() => d.choisir(forte.cle)}>Voir le calcul</button></>}
    </div>
  );
}

/** Sur la gemme de l'Écuyer : ce qu'il porte, et le chemin pour le changer. */
function EquipementEcuyer({ build, voirObjet }) {
  const { lang } = useLang();
  const portes = SLOTS_ECUYER.filter((s) => build.items[s]).length;
  return (
    <section className="ecuyer-equipement">
      <h3>Son équipement <span className="muted">{portes} sur {SLOTS_ECUYER.length}</span></h3>
      {!build.items[SLOTS_ECUYER[0]] && <p>Sans arme, il ne peut pas utiliser ses Attaques.</p>}
      <div className="ecuyer-cases">
        {SLOTS_ECUYER.map((s) => {
          const it = build.items[s];
          const place = SLOT_LABEL[s].replace(/ de l'Écuyer$/, '');
          return (
            <button key={s} className={it ? '' : 'vide'} title={it ? nomObjet(it, lang) : undefined} aria-label={`${place}${it ? ` : ${nomObjet(it, lang)}` : ' : vide'}`} onClick={() => voirObjet(s)}>
              {it?.iconUrl ? <img src={img(it.iconUrl)} alt="" /> : <span>{it ? nomObjet(it, lang) : place}</span>}
            </button>
          );
        })}
      </div>
      <button className="btn" onClick={() => voirObjet(SLOTS_ECUYER.find((s) => !build.items[s]) || SLOTS_ECUYER[0])}>{portes ? 'Changer son équipement' : 'Équiper votre Écuyer'}</button>
    </section>
  );
}

/** L'ennemi et les conditions du calcul, repliés : les mêmes que sur la page Dégâts. */
function Conditions(props) {
  const [ouvert, setOuvert] = useState(false);
  if (ouvert) return <Hypotheses {...props} />;
  return <button className="btn conditions-ouvrir" onClick={() => setOuvert(true)}>Changer l'ennemi ou les conditions du calcul</button>;
}

const CLE_TRI = 'aide-poe2-tri-soutiens';
const lireTri = () => {
  try {
    return localStorage.getItem(CLE_TRI) === 'degats' ? 'degats' : 'palier';
  } catch {
    return 'palier';
  }
};

export function GemIcon({ gem, support }) {
  return <span className={`gem-icon ${support ? 'support' : ''}`} style={{ backgroundImage: gem?.iconUrl ? `url(${img(gem.iconUrl)})` : undefined }} />;
}

/**
 * « Utilisé avec l'Ensemble d'armes », comme en jeu : les ensembles avec lesquels l'aptitude sert. Ceux dont l'arme ne lui
 * convient pas disent pourquoi ; il en reste toujours un.
 */
function EnsemblesAptitude({ aptitude, gemme, armes, doOps }) {
  const { nb } = useEnsemble();
  const liste = ensemblesAptitude(aptitude, gemme, armes, nb);
  // aucune arme du build ne convient : l'alerte de l'aptitude le dit déjà
  if (!aptitude.ensembles && !liste.some((e) => e.possible)) return null;
  const sert = (e) => e.choisi && (e.possible || !!aptitude.ensembles);
  const pris = liste.filter(sert).map((e) => e.n);
  const basculer = (n) => {
    const suite = pris.includes(n) ? pris.filter((x) => x !== n) : [...pris, n];
    // tous ceux qui conviennent : plus de réserve, l'aptitude suivra les changements d'arme
    const tous = liste.filter((e) => e.possible).every((e) => suite.includes(e.n));
    doOps({ op: 'updateSkill', skillId: aptitude.id, ensembles: tous ? [] : suite });
  };
  return (
    <div className="aptitude-ensembles" role="group" aria-label="Ensembles d'armes de l'aptitude">
      <span>Utilisé avec l'Ensemble d'armes :</span>
      {liste.map((e) => {
        const seul = pris.length === 1 && pris[0] === e.n;
        return (
          <button
            key={e.n}
            className="ensemble-bascule"
            aria-pressed={sert(e)}
            aria-label={weaponSetLabel(e.n)}
            disabled={seul || (!e.possible && !sert(e))}
            title={seul ? 'Une aptitude sert avec au moins un ensemble' : undefined}
            onClick={() => basculer(e.n)}
          >
            <NumeroEnsemble n={e.n} />
            {e.raison && <span className="muted">{e.raison === 'vide' ? 'sans arme' : 'arme inadaptée'}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Les aptitudes que donnent l'équipement et les passifs, dans tous les Ensembles d'armes qui ont une arme (voir octroyees.mjs). */
export function useOctroyees(build, data) {
  const calcul = useCalcul();
  const { nb } = useEnsemble();
  const { lang } = useLang();
  return useMemo(() => {
    const armes = armesParEnsemble(build, data.basesByName);
    const utiles = [1, 2, 3].slice(0, nb).filter((n) => n === 1 || armes[n]?.length);
    return aptitudesOctroyees(build, { data, lang, envs: Object.fromEntries(utiles.map((n) => [n, calcul?.env(build, n)])) });
  }, [calcul, build, data, nb, lang]);
}

export default function SkillsPanel({ data, build: enregistre, doOps, showToast, aller, demande, montrer, voirObjet, voirAptitude, voirFiche }) {
  const hc = useHoverCard();
  const { lang } = useLang();
  // le build, avec les aptitudes que donne l'équipement
  const octroyees = useOctroyees(enregistre, data);
  const build = octroyees.complet;
  const octroi = (s) => octroyees.liste.find((c) => c.groupe === s || (!c.groupe && c.id === s?.id));
  const provisoire = (s) => !enregistre.skills.includes(s);
  const mobile = useIsMobile();
  const [choisieId, setChoisie] = useState(null);
  const [ajout, setAjout] = useState(false); // on choisit une nouvelle aptitude
  const [etape, setEtape] = useState('liste'); // téléphone : liste | detail | choix
  const [genre, setGenre] = useState(null); // { gemme, enchasser } : ce qu'on ajoute à cette Gemme Méta, une aptitude ou un soutien
  const [aRemplacer, setARemplacer] = useState(null); // aptitude pleine : { aptitude, rang } du soutien à remplacer
  const { gemsById } = data;
  // téléphone : chaque étape commence en haut
  useEffect(() => {
    if (mobile) document.querySelector('.gemmes .page-corps')?.scrollTo(0, 0);
  }, [etape]);
  const index = Math.max(0, build.skills.findIndex((s) => s.id === choisieId));
  const choisie = build.skills[index] || null;
  const vide = !build.skills.length;
  const nouvelle = ajout || vide;

  // téléphone, bouton « retour » : des soutiens à l'aptitude, de l'aptitude à la liste
  useRetour(!vide && etape !== 'liste', () => setEtape('liste'));
  useRetour(!nouvelle && etape === 'choix', () => setEtape('detail'));

  // aptitude demandée depuis une autre page
  useEffect(() => {
    if (!demande) return;
    setAjout(false);
    setChoisie(demande.id);
    setEtape('detail');
  }, [demande]);

  const active = nouvelle ? null : gemsById.get(choisie.gems[0]?.gemId);
  // un ordre donné à une Créature n'a pas de châsses : il prend les soutiens de la gemme qui l'appelle (son maître)
  const maitre = active?.ordreDe ? rangDuMaitre(build, active) : -1;
  const chef = build.skills[maitre];
  const plein = !nouvelle && choisie.gems.length > NB_SOUTIENS;
  const place = plein && aRemplacer?.aptitude === choisie.id ? aRemplacer.rang : null;
  // Gemme Méta (et gemme de l'Écuyer) : elle porte des aptitudes. On commence par là, les soutiens viennent après.
  const meta = !!active?.enchasse;
  const enchassees = meta ? choisie.gems.slice(1).filter((g) => !estSoutien(gemsById.get(g.gemId))) : [];
  const enchasser = meta && (genre?.gemme === active.id ? genre.enchasser : !enchassees.length);
  // Spectre ou Compagnon : le monstre d'abord, tant que la gemme n'en a pas
  const capture = nouvelle ? null : gemmeAMonstre(active?.id);
  const choisirMonstre = !!capture && (genre?.monstrePour === choisie.id ? genre.monstre : !monstreDe(data, choisie.gems[0]));
  // ce que le jeu accepte sur cette aptitude, à côté de ce qu'elle a déjà : des soutiens, ou des aptitudes à enchâsser
  const compatibles = useMemo(() => {
    if (nouvelle || active?.cannotBeSupported || (plein && !place)) return null;
    const others = choisie.gems.filter((g, i) => i && i !== place && g.enabled !== false).map((g) => gemsById.get(g.gemId)).filter(Boolean);
    const dedans = new Set(choisie.gems.map((g) => g.gemId));
    if (enchasser) return enchassables(active, data.gems).filter((g) => !dedans.has(g.id)).map((g) => ({ gem: g, prise: false }));
    const prises = new Set(others.flatMap((g) => (g.supportCategories || []).map((c) => c.id)));
    return data.gems.filter((g) => estSoutien(g) && obtainable(g) && !dedans.has(g.id) && (!active || peutSoutenirGroupe(g, [active, ...others]))).map((g) => ({ gem: g, prise: (g.supportCategories || []).some((c) => prises.has(c.id)) }));
  }, [data, build, choisie, nouvelle, plein, place, enchasser]);
  const aEssayer = useMemo(() => (compatibles && !enchasser && !choisirMonstre && (!mobile || etape === 'choix') ? compatibles.filter((x) => !x.prise).map((x) => x.gem) : null), [compatibles, enchasser, choisirMonstre, mobile, etape === 'choix']);
  const gains = useGains(build, nouvelle ? -1 : index, aEssayer, place, nouvelle || maitre < 0 ? undefined : maitre);
  const degats = useDegats();
  const optionsFiche = useMemo(() => degats && { ...degats.options, ensemble: gains.cible?.ensemble || degats.options.ensemble }, [degats?.options, gains.cible?.ensemble]);

  // dans la liste, les dégâts de chaque aptitude (celle de ses parties qui inflige le plus)
  const chiffrer = useMemo(() => (degats?.liste ? build.skills.filter((s) => s.enabled !== false).map((s) => ({
    cle: s.id,
    faire: () => {
      const c = degats.duGroupe(s.id);
      return c && degats.de(build, c.cle);
    },
  })) : null), [build, degats]);
  const { mesures: chiffres } = useParTranches(chiffrer, cleBuild(build));

  const { plusieurs } = useEnsemble();
  const armes = armesParEnsemble(build, data.basesByName);
  const warnings = [
    ...build.skills.flatMap((s, skill) => (octroyees.perdues.includes(s.id) ? [{ skill, gem: 0, text: "Aucun de vos objets ni de vos passifs ne donne cette aptitude." }] : [])),
    ...checkSkills(build, gemsById, { weapons: armes, copiesLignage: unlockedSlots(build, data.graph).copiesLignage }),
  ];
  const sreq = supportRequirements(build, gemsById);
  const sreqText = ['str', 'dex', 'int'].filter((k) => sreq[k] > 0).map((k) => `${sreq[k]} ${ATTR_FR[k]}`).join(', ');
  const changer = async (s, champs) => {
    if (!provisoire(s)) return doOps({ op: 'updateSkill', skillId: s.id, ...champs });
    // aptitude donnée par l'équipement, modifiée pour la première fois : le build l'enregistre
    const r = await doOps({ op: 'addSkill', gems: s.gems, ensembles: s.ensembles, enabled: s.enabled, ...champs });
    const id = r?.results?.find((x) => x?.skill)?.skill.id;
    if (!id) return r;
    if (choisie === s) setChoisie(id);
    if (degats?.suivie?.groupe === s.id) degats.choisir(degats.cle.replace(s.id, () => id));
    return r;
  };
  const changerGemmes = (s, gems) => changer(s, { gems: gems.map((g) => ({ gemId: g.gemId, level: g.level, quality: g.quality, enabled: g.enabled, ...(g.monstre ? { monstre: g.monstre } : {}) })) });
  const survol = (key, gem, level, cote = 'right') => ({
    onMouseEnter: (e) => gem && hc.show(key, { gem, level }, bord(e, cote), e.clientY, { dock: cote, el: e.currentTarget }),
    onMouseMove: (e) => hc.follow(key, bord(e, cote), e.clientY),
    onMouseLeave: hc.hide,
  });
  // clés des cartes : « d<aptitude> » pour l'aptitude choisie, « s<aptitude>:<rang> » pour un de ses soutiens, « m<aptitude>:<rang> »
  // pour ceux qu'un ordre prend à son maître, sinon la gemme à ajouter
  const deChef = (key) => !!chef && key.startsWith(`m${chef.id}:`);
  const rangDe = (key) => (key === `d${choisie.id}` ? 0 : key.startsWith(`s${choisie.id}:`) || deChef(key) ? Number(key.split(':').pop()) : undefined);
  const voirCarte = (key, gem, level) => (e) => {
    e.stopPropagation();
    hc.open(key, { gem, level });
  };
  const ajouter = async (gd) => {
    hc.close(); // la liste s'en va : sa carte aussi
    const r = await doOps({ op: 'addSkill', gems: [gd.id] });
    const s = r?.results?.find((x) => x?.skill)?.skill;
    if (!s) return;
    setAjout(false);
    setChoisie(s.id);
    setEtape('detail');
  };

  const liste = (
    <div className="gemmes-liste" data-bord="">
      {build.skills.map((s, i) => {
        const g = gemsById.get(s.gems[0]?.gemId);
        const alertes = warnings.filter((w) => w.skill === i).length;
        const on = !nouvelle && s === choisie;
        const par = octroi(s)?.source.nom;
        const portees = g?.enchasse ? s.gems.slice(1).filter((x) => !estSoutien(gemsById.get(x.gemId))).length : 0;
        const nb = s.gems.length - 1 - portees;
        const suite = s.enabled === false ? 'désactivée' : [portees && `${portees} aptitude${portees > 1 ? 's' : ''}`, (nb || !(par || portees)) && `${nb} soutien${nb > 1 ? 's' : ''}`].filter(Boolean).join(', ');
        return (
          <div
            key={s.id}
            className={`ligne-aptitude ${on ? 'on' : ''} ${s.enabled === false ? 'off' : ''}`}
            {...pressable(() => { setAjout(false); setChoisie(s.id); setEtape('detail'); }, { 'aria-pressed': on })}
          >
            <GemIcon gem={g} />
            <div className="ligne-aptitude-texte">
              <div className={`gem-${g?.color || 'none'}`}>{nomAvecMonstre(data, s.gems[0], lang) || g?.name || s.gems[0]?.gemId}</div>
              <div className="muted ligne-aptitude-sous">
                {s.enabled !== false && chiffres.get(s.id)?.valeur >= 0.5 && <span title={`Dégâts ${unite(chiffres.get(s.id))}, valeur théorique`}><b>{nombre(chiffres.get(s.id).valeur)}</b> Dégâts, </span>}
                {[s.ensembles && `n°${s.ensembles.join(' et n°')}`, par ? `${suite}${suite ? ', par' : 'Par'} ${par}` : [suite, s.label].filter(Boolean).join(', ')].filter(Boolean).join(', ')}
              </div>
            </div>
            {alertes > 0 && <span className="warn-badge" title={`${alertes} point${alertes > 1 ? 's' : ''} à revoir`}><Icone nom="alerte" taille={18} /></span>}
          </div>
        );
      })}
      <button className={`btn ${nouvelle ? 'active' : ''}`} onClick={() => { setAjout(true); setEtape('choix'); }}><Icone nom="plus" taille={18} /> Ajouter une aptitude</button>
      {sreqText && <p className="muted" title="Chaque Gemme de soutien enchâssée ajoute un Prérequis d'Attributs, généralement de cinq points">Vos soutiens demandent {sreqText}.</p>}
      {warnings.filter((w) => w.skill === -1).map((w, i) => <p key={i} className="gem-warning">{w.text}</p>)}
    </div>
  );

  // `ici` : l'étape que ce retour quitte (les autres sont dans la page, mais cachées)
  const retour = (ici, vers, mot) => mobile && etape === ici && <TeteSous mot={mot} revenir={() => setEtape(vers)} />;

  const choixAptitude = (
    <div className="gemmes-choix large" data-bord="">
      {!vide && retour('choix', 'liste', 'Gemmes')}
      <h2>{vide ? 'Votre première aptitude' : 'Nouvelle aptitude'}</h2>
      <p className="muted">{vide ? "Choisissez celle qui fera vos dégâts : vous lui ajouterez ensuite des Gemmes de soutien. Les gemmes de votre classe viennent d'abord." : "Les gemmes de votre classe viennent d'abord."}</p>
      <GemPicker data={data} buildClass={build.class} kind="skill" onPick={ajouter} hc={hc} cote="right" />
      {!vide && !mobile && <button className="btn ghost" onClick={() => setAjout(false)}>Annuler</button>}
    </div>
  );

  let contenu;
  if (nouvelle) contenu = choixAptitude;
  else {
    const main = choisie.gems[0];
    const gd = gemsById.get(main?.gemId);
    const soutiens = choisie.gems.slice(1);
    const { cible, actuel, sienne, fiche } = gains;
    // une aptitude peut infliger ses dégâts de plusieurs façons (ses parties, les attaques d'une Créature) : on choisit laquelle regarder
    const siennes = degats?.liste?.filter((c) => c.groupe === choisie.id || c.par === main?.gemId) || [];
    const parties = siennes.filter((c) => !c.impossible);
    const sonEcuyer = main?.gemId === GEMME_ECUYER;
    const muette = !parties.length && !sonEcuyer && siennes.find((c) => c.inconnue || gd?.ordreDe);
    const calculee = choisie.enabled !== false && sienne && fiche && !fiche.impossible && fiche.chiffre.valeur > 0;
    const voir = { build, montrer, voirObjet, voirAptitude };
    const alertes = warnings.filter((w) => w.skill === index);
    const don = octroi(choisie);
    const sansSoutiens = !!don?.sansSoutiens || !!gd?.cannotBeSupported;
    const soutiensChef = (chef?.gems || []).map((g, i) => ({ g, i })).filter(({ g, i }) => i && estSoutien(gemsById.get(g.gemId)));
    const nomChef = gd?.ordreDe && (gemsById.get(gd.ordreDe)?.name || 'la Créature');
    const modifier = (gi, champs) => changerGemmes(choisie, choisie.gems.map((x, i) => (i === gi ? { ...x, ...champs } : x)));
    contenu = (
      <>
        <div className="gemmes-detail" data-bord="" key={choisie.id}>
          {retour('detail', 'liste', 'Gemmes')}
          <header className="aptitude-tete" {...survol(`d${choisie.id}`, gd, main?.level)}>
            <GemIcon gem={gd} />
            <div>
              <h2 className={`gem-${gd?.color || 'none'}`}>{nomAvecMonstre(data, main, lang) || gd?.name || main?.gemId}</h2>
              <div className="muted">{[KIND_FR[gd?.kind], ...(gd?.tags || []).slice(0, 5)].filter(Boolean).join(', ')}</div>
            </div>
            {mobile && gd && <button className="btn small" onClick={voirCarte(`d${choisie.id}`, gd, main?.level)}>Voir la carte</button>}
          </header>
          <div className="aptitude-reglages">
            {don ? (
              <p>
                {don.source.slot ? 'Donnée par votre objet' : 'Donnée par votre passif'} « {don.source.nom} », au niveau <b>{don.niveau}</b>. <span className="muted">{gd?.ordreDe ? `C'est « ${nomChef} » qui fixe la puissance de l'attaque` : `Son niveau suit celui de votre personnage${don.source.slot ? ' et ses Attributs' : ''}`}.</span>
              </p>
            ) : (
              <>
                <label>Niveau <ChampNombre value={main?.level ?? 1} min={1} max={40} onChange={(level) => modifier(0, { level })} /></label>
                <label>Qualité <ChampNombre value={main?.quality ?? 0} min={0} max={40} onChange={(quality) => modifier(0, { quality })} /></label>
              </>
            )}
          </div>
          {/* un texte de l'IA peut être long : on le lit d'abord, en entier */}
          <TexteModifiable
            key={`role-${choisie.id}`} className="aptitude-role" titre="Rôle dans le build" nom={`Rôle dans le build : ${gd?.name || main?.gemId}`}
            texte={choisie.label || ''} ecrire="Dire à quoi elle sert" exemple="Par exemple : dégâts sur les boss" rangs={4} max={2000}
            enregistrer={(label) => changer(choisie, { label })}
          />
          {capture && (
            <MonstreCapture
              data={data} gemme={main}
              ouvrir={() => { setGenre({ monstrePour: choisie.id, monstre: true }); setEtape('choix'); }}
              liberer={() => { setGenre(null); doOps({ op: 'chooseMonster', skillId: choisie.id }); }}
            />
          )}
          {calculee ? (
            <div className="aptitude-degats degats-fiche">
              {parties.length > 1 && (
                <select className="input" aria-label="Ce qu'on regarde" value={cible.cle} onChange={(e) => degats.choisir(e.target.value)}>
                  {parties.map((c) => <option key={c.cle} value={c.cle}>{degats.nomDe(c)}</option>)}
                </select>
              )}
              <ChiffreDegats
                fiche={fiche} ensemble={cible.ensemble !== degats.options.ensemble && cible.ensemble}
                pourquoi={<PourquoiDegats key={cible.cle} fiche={fiche} nom={degats.nomDe(cible)} build={build} options={optionsFiche} voir={voir} />}
              />
            </div>
          ) : muette && (!capture || main?.monstre) ? (
            <p className="aptitude-degats muted">{muette.impossible}</p>
          ) : gains.utile && !sienne && change(gains.apport) && (
            <p className="aptitude-degats">Elle n'inflige pas de dégâts elle-même, mais change ceux de « {degats.nomDe(cible)} » : <GainSoutien x={gains.apport} mot={`Dégâts ${unite(actuel)}`} />.</p>
          )}
          {(plusieurs || choisie.ensembles) && gd && !provisoire(choisie) && <EnsemblesAptitude aptitude={choisie} gemme={gd} armes={armes} doOps={doOps} />}
          {alertes.length > 0 && (
            <ul className="aptitude-alertes">
              {alertes.map((w, i) => <li key={i}>{w.text}</li>)}
            </ul>
          )}

          {sonEcuyer && <EquipementEcuyer build={build} voirObjet={voirObjet} />}
          {gd?.ordreDe ? (
            <section className="soutiens-maitre">
              <h3>Soutiens de « {nomChef} »</h3>
              <p className="muted">Un ordre n'a pas de soutiens à lui : il prend ceux de la gemme de la Créature qui l'exécute.{chef && !soutiensChef.length && " Elle n'en a pas encore."}</p>
              {soutiensChef.length > 0 && (
                <div className="soutiens">
                  {soutiensChef.map(({ g, i }) => {
                    const s = gemsById.get(g.gemId);
                    return (
                      <div key={`${g.gemId}-${i}`} className={`soutien lu ${g.enabled === false ? 'off' : ''}`} {...survol(`m${chef.id}:${i}`, s, g.level)} onClick={(e) => isTouchInput() && s && voirCarte(`m${chef.id}:${i}`, s, g.level)(e)}>
                        <GemIcon gem={s} support />
                        <div className="soutien-texte">
                          <div className={`gem-${s?.color || 'none'}`}>{s?.name || g.gemId}</div>
                          {gains.places.has(i) && <EffetSoutien x={gains.places.get(i)} mot={`Dégâts ${unite(actuel)}`} />}
                          <div className="muted">{g.enabled === false ? 'Coupé' : s ? gemSub(s) : ''}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {chef && <button className="btn" onClick={() => { if (sienne) degats.choisir(cible.cle); setChoisie(chef.id); setEtape('detail'); }}>{soutiensChef.length ? 'Changer ces soutiens' : 'Lui ajouter des soutiens'}</button>}
            </section>
          ) : sansSoutiens ? <p className="muted">Le jeu ne permet pas de lui ajouter de soutien.</p> : meta ? null : <h3>Soutiens <span className="muted">{soutiens.length} sur {NB_SOUTIENS}</span></h3>}
          {(meta ? [true, false] : [false]).map((portee) => (
          <div className="soutiens" key={String(portee)}>
            {meta && portee && <h3>Aptitudes enchâssées <span className="muted">{enchassees.length}</span></h3>}
            {meta && portee && <p className="muted">Une Gemme Méta porte d'autres aptitudes. Aptitudes et soutiens se partagent {NB_SOUTIENS} emplacements, dont {soutiens.length} pris.</p>}
            {meta && !portee && <h3>Soutiens <span className="muted">{soutiens.length - enchassees.length}</span></h3>}
            {soutiens.map((g, i) => {
              const s = gemsById.get(g.gemId);
              const gi = i + 1;
              if (meta && portee !== enchassees.includes(g)) return null;
              const souci = warnings.some((w) => w.skill === index && w.gem === gi);
              return (
                <div key={`${g.gemId}-${gi}`} className={`soutien ${g.enabled === false ? 'off' : ''}`} {...survol(`s${choisie.id}:${gi}`, s, g.level)} onClick={(e) => isTouchInput() && s && !e.target.closest('button, input') && voirCarte(`s${choisie.id}:${gi}`, s, g.level)(e)}>
                  <GemIcon gem={s} support={!portee} />
                  <div className="soutien-texte">
                    <div className={`gem-${s?.color || 'none'}`}>{s?.name || g.gemId} {souci && <span className="warn-badge"><Icone nom="alerte" taille={16} /></span>}</div>
                    {portee && g.enabled !== false && <DegatsEnchassee build={build} siennes={siennes.filter((c) => c.groupe === choisie.id && c.gemme === g.gemId)} />}
                    {!portee && !gd?.ordreDe && gains.places.has(gi) && <EffetSoutien x={gains.places.get(gi)} mot={`Dégâts ${unite(actuel)}`} />}
                    <div className="muted">{s ? gemSub(s) : ''}</div>
                  </div>
                  {s?.maxLevel > 1 && <ChampNombre value={g.level} min={1} max={s.maxLevel} aria-label={`Niveau de ${s.name}`} title="Niveau" onChange={(level) => modifier(gi, { level })} />}
                  <button className="btn ghost small" onClick={() => modifier(gi, { enabled: g.enabled === false })}>{g.enabled === false ? 'Activer' : 'Couper'}</button>
                  <button className="btn ghost carre" aria-label={`Retirer ${s?.name || (portee ? 'cette aptitude' : 'ce soutien')}`} title="Retirer" onClick={() => { hc.close(); changerGemmes(choisie, choisie.gems.filter((_, k) => k !== gi)); }}><Icone nom="croix" taille={16} /></button>
                </div>
              );
            })}
            {!plein && !sansSoutiens && (
              <button
                className={`soutien libre ${meta && enchasser === portee ? 'on' : ''}`}
                onClick={() => {
                  if (meta) setGenre({ gemme: active.id, enchasser: portee });
                  if (capture) setGenre({ monstrePour: choisie.id, monstre: false });
                  if (mobile) setEtape('choix');
                  else document.querySelector('.gemmes-choix input[type="search"]')?.focus();
                }}
              >
                <Icone nom="plus" taille={20} />
                <span>{portee ? (enchassees.length ? 'Enchâsser une autre aptitude' : 'Enchâsser une aptitude') : soutiens.length > enchassees.length ? 'Ajouter un soutien' : 'Ajouter un premier soutien'}</span>
              </button>
            )}
            {!portee && plein && mobile && <button className="soutien libre" onClick={() => setEtape('choix')}><span>Remplacer {meta ? 'une gemme' : 'un soutien'}</span></button>}
          </div>
          ))}

          <div className="aptitude-actions">
            {index > 0 && !provisoire(choisie) && <button className="btn ghost" onClick={() => doOps({ op: 'moveSkill', skillId: choisie.id, delta: -1 })}>Monter dans la liste</button>}
            {index < enregistre.skills.length - 1 && <button className="btn ghost" onClick={() => doOps({ op: 'moveSkill', skillId: choisie.id, delta: 1 })}>Descendre</button>}
            <button className="btn ghost" onClick={() => changer(choisie, { enabled: choisie.enabled === false })}>{choisie.enabled === false ? "Activer l'aptitude" : 'Désactiver'}</button>
            {gd && <button className="btn ghost" onClick={() => voirFiche('gemmes', gd.id)}>Sa fiche dans le wiki</button>}
            {!provisoire(choisie) && (!don || soutiens.length > 0) && (
              <button className="btn ghost danger" onClick={() => { doOps({ op: 'removeSkill', skillId: choisie.id }); if (don) setChoisie(don.id); else setEtape('liste'); }}>{don ? (meta ? 'Retirer toutes ses gemmes' : 'Retirer tous ses soutiens') : 'Supprimer'}</button>
            )}
          </div>

          {calculee && (
            <div className="degats-fiche" key={cible.cle}>
              <Etapes fiche={fiche} {...voir} />
              <Alterations alterations={fiche.alterations} {...voir} />
              <Aide fiche={fiche} build={build} options={optionsFiche} />
              <NonComptes fiche={fiche} />
              <Conditions fiche={fiche} build={build} options={optionsFiche} />
            </div>
          )}
        </div>
        {!sansSoutiens && <div className="gemmes-choix" data-bord="">
          {retour('choix', 'detail', gd?.name || "L'aptitude")}
          <h2>{choisirMonstre ? 'Monstres à capturer' : enchasser ? 'Aptitudes à enchâsser' : 'Soutiens possibles'}</h2>
          {capture && (
            <div className="segments" role="radiogroup" aria-label="Que voulez-vous choisir ?">
              {[[true, 'Monstre'], [false, 'Soutiens']].map(([oui, mot]) => <button key={mot} role="radio" aria-checked={choisirMonstre === oui} onClick={() => setGenre({ monstrePour: choisie.id, monstre: oui })}>{mot}</button>)}
            </div>
          )}
          {choisirMonstre && (
            <ChoixMonstre
              key={choisie.id} data={data} build={build} rang={index}
              choisir={(id) => {
                setGenre({ monstrePour: choisie.id, monstre: true }); // on reste dans la liste, pour en essayer d'autres
                doOps({ op: 'chooseMonster', skillId: choisie.id, monster: id });
                if (mobile) {
                  setEtape('detail');
                  showToast(`« ${data.monstres.get(id).nom.fr} » est capturé.`);
                }
              }}
            />
          )}
          {meta && (
            <div className="segments" role="radiogroup" aria-label="Que voulez-vous ajouter ?">
              {[[true, 'Aptitudes'], [false, 'Soutiens']].map(([oui, mot]) => <button key={mot} role="radio" aria-checked={enchasser === oui} onClick={() => { setGenre({ gemme: active.id, enchasser: oui }); setARemplacer(null); }}>{mot}</button>)}
            </div>
          )}
          {plein && !choisirMonstre && (
            <div className="remplacer">
              <p id="a-remplacer">Les {NB_SOUTIENS} emplacements sont pris. Lequel voulez-vous remplacer ?</p>
              <div className="segments" role="radiogroup" aria-labelledby="a-remplacer">
                {soutiens.map((g, i) => <button key={i} role="radio" aria-checked={place === i + 1} onClick={() => setARemplacer(place === i + 1 ? null : { aptitude: choisie.id, rang: i + 1 })}>{gemsById.get(g.gemId)?.name || g.gemId}</button>)}
              </div>
            </div>
          )}
          {(!plein || place) && !choisirMonstre && (
            <GemPicker
              key={`${choisie.id} ${place} ${enchasser}`}
              data={data}
              buildClass={build.class}
              kind={enchasser ? 'enchasser' : 'support'}
              active={gd}
              compatibles={compatibles}
              gains={{ ...gains, remplace: place && gemsById.get(choisie.gems[place].gemId)?.name }}
              aller={aller}
              onPick={(s) => {
                hc.close();
                const neuve = { gemId: s.id, level: s.maxLevel || 1, quality: 0, enabled: true };
                changerGemmes(choisie, place ? choisie.gems.map((g, i) => (i === place ? neuve : g)) : [...choisie.gems, neuve]);
                setARemplacer(null);
                if (meta) setGenre({ gemme: active.id, enchasser }); // on reste dans la même liste
                if (mobile) {
                  setEtape('detail');
                  showToast(`« ${s.name} » est dans votre build.`);
                }
              }}
              hc={hc}
              cote="left"
            />
          )}
        </div>}
      </>
    );
  }

  return (
    <Page titre={nomDePage('skills', build.id)} className={`gemmes etape-${vide ? 'choix' : ajout && etape !== 'liste' ? 'choix' : etape} ${nouvelle ? 'nouvelle' : ''} ${!nouvelle && active?.cannotBeSupported ? 'sans-choix' : ''}`}>
      <div className="gemmes-colonnes">
        {!vide && liste}
        {contenu}
      </div>
      {hc.card?.payload?.gem && (
        <GemTooltip
          key={hc.card.key} gem={gemsById.get(hc.card.payload.gem.id) || hc.card.payload.gem} level={hc.card.payload.level} x={hc.card.x} y={hc.card.y} card={hc.cardProps}
          effet={(
            <>
              <EffetGemme build={build} gemme={hc.card.payload.gem} niveau={hc.card.payload.level} aptitude={nouvelle ? undefined : deChef(hc.card.key) ? chef : choisie} rang={nouvelle ? undefined : rangDe(hc.card.key)} place={place} />
              {hc.card.payload.gem.kind === 'lineage' && <Obtention data={data} genre="gemmes" id={hc.card.payload.gem.id} />}
            </>
          )}
        />
      )}
    </Page>
  );
}

const VIDES = [];
/**
 * Liste de gemmes à choisir, avec recherche et filtres. kind : 'skill' ; 'support', les soutiens `compatibles` avec `active`, et leurs
 * `gains` ; 'enchasser', les aptitudes `compatibles` que la Gemme Méta `active` peut porter.
 */
function GemPicker({ data, kind, active, compatibles = VIDES, gains, onPick, buildClass, hc, cote, aller }) {
  const soutien = kind === 'support';
  const enchasser = kind === 'enchasser';
  const [q, setQ] = useState('');
  const [genre, setGenre] = useState('toutes');
  const [cls, setCls] = useState(buildClass || 'all');
  const [color, setColor] = useState('all');
  const [fam, setFam] = useState('all');
  const [nb, setNb] = useState(60);
  const [tri, setTri] = useState(lireTri);
  const trier = (t) => {
    setTri(t);
    try {
      localStorage.setItem(CLE_TRI, t);
    } catch {}
  };
  const degats = useDegats();
  const mesures = gains?.possibles.mesures;
  const parDegats = soutien && tri === 'degats' && mesures?.size > 0;
  const mobile = useIsMobile();
  const families = useMemo(() => allFamilies(data.gems.filter((g) => g.kind === 'support')), [data]);
  // Catégories déjà prises : une seule gemme par Catégorie de soutien et par aptitude
  const prises = useMemo(() => new Set(compatibles.filter((x) => x.prise).map((x) => x.gem.id)), [compatibles]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const dedans = (t) => (t || '').toLowerCase().includes(n);
    const note = (g) => (prises.has(g.id) ? -1e9 : mesures.get(g.id)?.delta ?? -1e8);
    return (soutien || enchasser ? compatibles.map((x) => x.gem) : data.gems.filter((g) => !estSoutien(g) && obtainable(g) && gemMatchesClass(g, cls) && (genre === 'toutes' || g.kind === genre)))
      .filter((g) => !soutien || ((color === 'all' || g.color === color) && (fam === 'all' || (g.families || []).some((f) => f.name === fam))))
      .filter((g) => !n || dedans(g.name) || dedans(g.nameEn) || g.tags.some(dedans) || dedans(g.description))
      .sort((a, b) => // d'abord ce qu'on trouve en jouant : par palier, puis les gemmes données par une ascendance ou un objet, puis les Lignages
      (parDegats ? note(b) - note(a) : 0) || (soutien ? 0 : classRank(a, buildClass) - classRank(b, buildClass)) || (a.kind === 'lineage') - (b.kind === 'lineage') || (a.tier || 99) - (b.tier || 99) || a.name.localeCompare(b.name, 'fr'));
  }, [q, genre, data, compatibles, prises, parDegats && mesures, cls, color, fam, buildClass]);
  useEffect(() => setNb(60), [q, genre, cls, color, fam, tri]);
  return (
    <div className="gem-picker">
      <input className="input" type="search" aria-label={soutien ? 'Rechercher un soutien' : 'Rechercher une gemme'} placeholder="Rechercher : nom, mot-clé, effet…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="gem-picker-filtres">
        {soutien ? (
          <>
            <select className="input" value={color} aria-label="Attribut demandé" onChange={(e) => setColor(e.target.value)} title="La couleur d'un soutien indique l'attribut qu'il demande">
              <option value="all">Tous les attributs</option>
              <option value="str">Force (rouge)</option>
              <option value="dex">Dextérité (vert)</option>
              <option value="int">Intelligence (bleu)</option>
            </select>
            {families.length > 0 && (
              <select className="input" value={fam} aria-label="Famille" onChange={(e) => setFam(e.target.value)} title="Famille de l'Artisanat de gemmes (les soutiens restent utilisables par toutes les classes)">
                <option value="all">Toutes les familles</option>
                {families.map((f) => <option key={f.name} value={f.name}>{f.name}{f.classId && data.graph.classById[f.classId] ? ` (${data.graph.classById[f.classId].name})` : ''}</option>)}
              </select>
            )}
          </>
        ) : !enchasser && (
          <>
            <select className="input" value={cls} aria-label="Classe" onChange={(e) => setCls(e.target.value)} title="Classe associée, d'après les familles de gemmes du jeu">
              {classFilters(data.graph, data.gems).map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
            <select className="input" value={genre} aria-label="Genre de gemme" onChange={(e) => setGenre(e.target.value)}>
              <option value="toutes">Tous les genres</option>
              <option value="skill">Gemmes d'aptitude</option>
              <option value="spirit">Gemmes d'Esprit</option>
              <option value="meta">Gemmes Méta</option>
            </select>
          </>
        )}
      </div>
      {soutien && active && <p className="muted gem-picker-note">Seuls les soutiens qui peuvent modifier « {active.name} » sont montrés. Un seul par Catégorie de soutien.</p>}
      {enchasser && <p className="muted gem-picker-note">Seules les aptitudes que « {active.name} » peut porter sont montrées. {mobile ? 'Touchez « Voir »' : 'Pointez-en une'} pour connaître ses dégâts.</p>}
      {soutien && gains?.utile && (
        <>
          <div className="gem-picker-tri">
            <span id="tri-soutiens">Trier par</span>
            <div className="segments" role="radiogroup" aria-labelledby="tri-soutiens">
              {[['palier', 'Palier'], ['degats', 'Gain de dégâts']].map(([t, mot]) => <button key={t} role="radio" aria-checked={tri === t} onClick={() => trier(t)}>{mot}</button>)}
            </div>
          </div>
          <p className="muted gem-picker-note">
            {mesures.size ? (
              <>Ce que chacun ajouterait aux Dégâts {unite(gains.actuel)} de « {degats.nomDe(gains.cible)} »{gains.remplace ? `, à la place de « ${gains.remplace} »` : ''}, avec les <button className="lien" onClick={() => aller('degats')}>conditions de la page Dégâts</button>.</>
            ) : (
              <span role="status">Calcul de ce que chaque soutien apporterait…</span>
            )}
          </p>
        </>
      )}
      <div className="result-list">
        {list.slice(0, nb).map((g) => {
          const prise = prises.has(g.id);
          return (
            <div
              key={g.id}
              className={`result gemme-possible ${prise ? 'prise' : ''}`}
              {...pressable(() => onPick(g))}
              onMouseEnter={(e) => hc.show(g.id, { gem: g }, bord(e, cote), e.clientY, { dock: cote, el: e.currentTarget })}
              onMouseMove={(e) => hc.follow(g.id, bord(e, cote), e.clientY)}
              onMouseLeave={hc.hide}
            >
              <GemIcon gem={g} support={soutien} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="gemme-possible-tete"><span className={`gem-${g.color}`}>{g.name}</span>{!prise && mesures?.has(g.id) && <GainSoutien x={mesures.get(g.id)} />}</div>
                <div className="sub">{prise ? <span className="warn-badge">Catégorie déjà prise : {gemSub(g)}</span> : gemSub(g)}</div>
                {g.description && <div className="gemme-effet">{g.description}</div>}
              </div>
              {mobile && <button className="btn small" aria-label={`Voir la carte de ${g.name}`} onClick={(e) => { e.stopPropagation(); hc.open(g.id, { gem: g }); }}>Voir</button>}
            </div>
          );
        })}
        {list.length > nb && <button className="btn" onClick={() => setNb(nb + 120)}>Montrer la suite ({list.length - nb})</button>}
        {!list.length && <p className="empty">Aucune gemme ne correspond. Essayez un autre mot ou retirez un filtre.</p>}
      </div>
    </div>
  );
}
