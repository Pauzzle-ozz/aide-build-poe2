// Page « Mes builds » : l'accueil. Reprendre le build ouvert, en ouvrir un autre, en créer un en trois choix,
// importer, sauvegarder.
import { useEffect, useMemo, useRef, useState } from 'react';
import Page, { Vide } from '../components/Page.jsx';
import Icone from '../components/Icone.jsx';
import ChampNombre from '../components/ChampNombre.jsx';
import { JeuModal } from '../components/EchangePob.jsx';
import { Portrait } from '../components/Bandeau.jsx';
import { GemIcon } from './SkillsPanel.jsx';
import { get, post, WEB } from '../api.js';
import { SANDBOX_ID } from '../sandbox.js';
import { useActionsBuild } from '../actions-build.js';
import { resumeCompte } from '../compte.js';
import { estEvolutif, ETAPES_TYPE, trouverEtape } from '@core/etapes.mjs';
import { idEssai } from '@core/essai-id.mjs';
import { cleFamille, familles, nomVersion } from '@core/versions.mjs';
import { versionsDe } from '../versions.js';
import { pressable } from '../a11y.js';
import { useIsMobile } from '../mobile.js';
import { useRetour } from '../tel/retour.jsx';

const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dateCourte = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '');

export default function BuildsPanel({ data, build, builds, aller, switchBuild, refreshList, setBuild, showToast, doOps, showReport, premiereVisite, depart, departPris, allerEspace, retour, compte }) {
  const { graph } = data;
  const [creation, setCreation] = useState(!!premiereVisite && !builds.length); // ou le personnage de départ, { cls, ascendancy, level }
  const [jeu, setJeu] = useState(null); // build à envoyer dans le jeu
  const [q, setQ] = useState('');
  const actions = useActionsBuild({ build, setBuild, refreshList, showToast, doOps });
  useEffect(() => {
    refreshList();
  }, []);
  // un build vient d'arriver (créé ou importé) : l'accueil montre la liste, plus le formulaire
  useEffect(() => {
    if (builds.length) setCreation(false);
  }, [builds.length]);
  // un personnage choisi dans le wiki : le formulaire s'ouvre déjà rempli
  useEffect(() => {
    if (!depart) return;
    setCreation(depart);
    departPris();
  }, [depart]);

  const liste = useMemo(() => {
    const mots = sansAccent(q).split(/\s+/).filter(Boolean);
    // une carte par build, quelles que soient ses versions ; les derniers modifiés d'abord
    return familles(builds)
      .map(({ cle, versions, tete: b }) => ({ cle, versions, b, cls: graph.classById[b.class], asc: b.ascendancy ? graph.ascById[b.ascendancy] : null, gemme: data.gemsById.get(b.aptitude) }))
      .filter(({ versions, cls, asc, gemme }) => {
        const texte = sansAccent([...versions.map((v) => v.name), cls?.name, asc?.name, gemme?.name].join(' '));
        return mots.every((m) => texte.includes(m));
      });
  }, [builds, q, data]);

  const ouvrir = async (id) => {
    if (id !== build.id) await switchBuild(id);
    aller('tree');
  };
  const bac = build.id === SANDBOX_ID;
  const { versions, lui } = versionsDe(build, builds);
  const ouverte = lui && cleFamille(lui);
  const mobile = useIsMobile();
  useRetour(creation && builds.length > 0, () => setCreation(false));

  return (
    <Page
      titre={creation ? 'Nouveau build' : 'Mes builds'}
      className="mes-builds"
      libre
      retour={creation && builds.length ? { nom: 'Mes builds', revenir: () => setCreation(false) } : retour}
      actions={
        !creation && (
          <>
            <button className="btn" onClick={() => aller('import')}>Importer mon personnage</button>
            <button className="btn principal" onClick={() => setCreation(true)}><Icone nom="plus" taille={18} /> Nouveau build</button>
          </>
        )
      }
    >
      {creation ? (
        <Creation
          key={creation.cls ? `${creation.cls} ${creation.ascendancy}` : 'vide'}
          depart={creation === true ? undefined : creation}
          data={data}
          premiere={!builds.length}
          onCompte={compte && !compte.pseudo ? () => aller('compte') : null}
          onAnnuler={() => setCreation(false)}
          onImporter={() => aller('import')}
          onBac={async () => {
            if (await actions.ouvrirBac()) {
              setCreation(false);
              aller('tree');
            }
          }}
          onCreer={async (choix) => {
            const b = await actions.creer(choix);
            if (!b) return;
            setCreation(false);
            aller(estEvolutif(b) ? 'etapes' : 'tree');
            if (estEvolutif(b)) return showToast(`« ${b.name} » est créé, avec ses ${b.etapes.length} étapes.`);
            showToast(`« ${b.name} » est créé. ${mobile ? 'Touchez' : 'Cliquez sur'} les passifs pour les prendre, en partant du point lumineux.`);
          }}
        />
      ) : (
        <>
          {!bac && !mobile && <Reprendre data={data} build={build} vrai={lui || build} versions={versions} ouvrir={ouvrir} actions={actions} aller={aller} showReport={showReport} onJeu={setJeu} />}
          {familles(builds).length > 6 && (
            <input className="input builds-recherche" type="search" aria-label="Rechercher un build" placeholder="Rechercher : nom, classe, ascendance, aptitude…" value={q} onChange={(e) => setQ(e.target.value)} />
          )}
          <ul className="builds-cartes">
            {liste.filter((x) => q || mobile || x.cle !== ouverte).map((x) => (
              <CarteBuild key={x.cle} {...x} ouvert={x.cle === ouverte} buildId={build.id} ouvrir={ouvrir} actions={actions} aller={aller} showReport={showReport} onJeu={setJeu} />
            ))}
          </ul>
          {q && !liste.length && <p className="empty">Aucun build ne correspond à « {q} ».</p>}
          {!builds.length && <Vide titre="Aucun build enregistré" action={<button className="btn principal" onClick={() => setCreation(true)}>Créer un build</button>}>Choisissez une classe et une ascendance : il s'ouvre, prêt à remplir.</Vide>}
          {!mobile && <div className="builds-bac">
            <p><b>Bac à sable.</b> Un personnage libre pour tout essayer : arbre, gemmes, équipement à fabriquer. Vos builds ne changent pas.</p>
            <button className="btn" onClick={() => allerEspace('bac')}><Icone nom="fiole" taille={18} /> Ouvrir le bac à sable</button>
          </div>}
          <Sauvegarde refreshList={refreshList} showToast={showToast} vide={!builds.length} compte={compte} aller={aller} />
        </>
      )}
      {jeu && <JeuModal onClose={() => setJeu(null)} build={jeu} showToast={showToast} />}
    </Page>
  );
}

/** Le build ouvert, en grand : ce qu'il est, et de quoi reprendre où on en était. vrai : lui-même, ou celui dont c'est l'essai */
function Reprendre({ data, build, vrai, versions, ouvrir, actions, aller, showReport, onJeu }) {
  const { graph, gemsById } = data;
  const cls = graph.classById[build.class];
  const asc = build.ascendancy ? graph.ascById[build.ascendancy] : null;
  const used = graph.pointsUsed(build);
  const points = graph.pointsAvailable(build);
  const passifs = build.tree.nodes.map((id) => graph.node(id)).filter(Boolean);
  const cles = passifs.filter((n) => n.type === 'keystone').map((n) => graph.nodeLabel(n, build));
  const aptitudes = build.skills.filter((s) => s.enabled !== false && s.gems[0]).map((s) => gemsById.get(s.gems[0].gemId)).filter(Boolean);
  const objets = Object.keys(build.items).length;
  const fond = asc?.background?.image || cls?.background?.image;
  return (
    <section className="reprendre" aria-label="Build ouvert">
      <span className="reprendre-image" aria-hidden="true" style={{ backgroundImage: fond ? `url(/assets/${fond})` : undefined }} />
      <div className="reprendre-texte">
        <h2>{build.name}</h2>
        <p className="reprendre-qui">
          {asc ? `${asc.name} (${cls.name})` : cls?.name}, niveau {build.level}
          {estEvolutif(build) && `, étape « ${trouverEtape(build).nom} »`}
          {build.pending && <span className="tag pending">non validé</span>}
        </p>
        <p>
          {used.passive} passifs sur {points.passive}{cles.length > 0 && <>, dont {cles.length > 1 ? 'les Talents charnières' : 'le Talent charnière'} {cles.join(', ')}</>}. {objets ? `${objets}\u00a0objet${objets > 1 ? 's' : ''} équipé${objets > 1 ? 's' : ''}.` : "Pas encore d'équipement."}
        </p>
        {aptitudes.length > 0 && (
          <div className="reprendre-aptitudes">
            {aptitudes.map((g, i) => (
              <span key={i}><GemIcon gem={g} /> {g.name}</span>
            ))}
          </div>
        )}
        <ChoixVersion versions={versions} buildId={build.id} ouvrir={ouvrir} />
        <div className="reprendre-actions">
          <button className="btn principal" onClick={() => aller('tree')}>Continuer</button>
          {estEvolutif(build) && <button className="btn" onClick={() => aller('etapes')}>Voir ses étapes</button>}
          <button className="btn" onClick={() => onJeu(build)}>Envoyer dans le jeu</button>
          <MenuBuild b={vrai} versions={versions} actions={actions} aller={aller} showReport={showReport} />
        </div>
      </div>
    </section>
  );
}

/** Les versions d'un build et leurs essais, à ouvrir d'un clic ; rien s'il n'en a qu'une et pas d'essai. */
function ChoixVersion({ versions, buildId, ouvrir }) {
  const choix = versions.flatMap((v) => [
    { id: v.id, nom: versions.length > 1 ? nomVersion(v) : 'Votre build', dit: v.name },
    ...(v.essai ? [{ id: idEssai(v.id), nom: versions.length > 1 ? `Essai (${nomVersion(v)})` : 'Essai', essai: true, dit: `l'essai de ${v.name}` }] : []),
  ]);
  if (choix.length < 2) return null;
  return (
    <div className="choix-version">
      {choix.map((c) => (
        <button key={c.id} className={`btn small ${c.essai ? 'essai' : ''} ${c.id === buildId ? 'active' : ''}`} aria-current={c.id === buildId ? 'true' : undefined} aria-label={`Ouvrir ${c.dit}`} onClick={() => ouvrir(c.id)}>
          {c.essai && <Icone nom="fiole" taille={16} />} {c.nom}
        </button>
      ))}
    </div>
  );
}

/** Les autres actions d'un build, derrière un bouton « … ». */
function MenuBuild({ b, versions, actions, aller, showReport, onJeu }) {
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const dehors = (e) => !ref.current?.contains(e.target) && setMenu(false);
    const touche = (e) => e.key === 'Escape' && (e.stopPropagation(), setMenu(false));
    window.addEventListener('pointerdown', dehors);
    window.addEventListener('keydown', touche, true);
    return () => {
      window.removeEventListener('pointerdown', dehors);
      window.removeEventListener('keydown', touche, true);
    };
  }, [menu]);
  const puis = (f) => async () => {
    setMenu(false);
    await f();
  };
  return (
    <div className="menu-build" ref={ref}>
      <button className="btn ghost carre" aria-label={`Autres actions pour ${b.name}`} aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu((m) => !m)}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      </button>
      {menu && (
        <div className="menu-build-liste" ref={(e) => e?.scrollIntoView({ block: 'nearest' })}>
          {b.pob && <button className="btn ghost" onClick={puis(() => aller('import'))}>Mettre à jour mon personnage</button>}
          {onJeu && <button className="btn ghost" onClick={puis(() => onJeu(b))}>Envoyer dans le jeu</button>}
          <button className="btn ghost" onClick={puis(() => actions.dupliquer(b))}>Dupliquer</button>
          {!b.etapes && <button className="btn ghost" onClick={puis(async () => (await actions.enEvolutif(b)) && aller('etapes'))}>En faire un build évolutif</button>}
          <button className="btn ghost" onClick={puis(async () => (await actions.ouvrirEssai(b)) && aller('tree'))}>Essayer des changements</button>
          {b.migration && <button className="btn ghost" onClick={puis(async () => showReport(await get(`/api/builds/${b.id}`)))}>Ce qui a changé en 1.0</button>}
          <button className="btn ghost danger" onClick={puis(() => actions.supprimer(b, { tout: true }))}>{versions.length > 1 ? `Supprimer, avec ses ${versions.length} versions` : 'Supprimer'}</button>
        </div>
      )}
    </div>
  );
}

function CarteBuild({ b, versions, cls, asc, gemme, ouvert, buildId, ouvrir, actions, aller, showReport, onJeu }) {
  return (
    <li className={`carte-build ${ouvert ? 'on' : ''}`}>
      <div className="carte-build-corps" {...pressable(() => ouvrir(b.id), { 'aria-label': `Ouvrir ${b.name}` })}>
        <Portrait cls={cls} taille={60} />
        <div className="carte-build-texte">
          <div className="carte-build-nom">{b.name}</div>
          <div className="muted">{asc?.name || cls?.name}, {b.etapes ? `évolutif, ${b.etapes} étape${b.etapes > 1 ? 's' : ''}` : `niveau ${b.level}`}{gemme && <>, {gemme.name}</>}</div>
          <div className="carte-build-bas">
            {ouvert && <span className="tag ouvert">ouvert</span>}
            {versions.some((v) => v.pending) && <span className="tag pending">non validé</span>}
            {b.migration && !b.migration.vu && <span className="tag migre" title="Ouvrez-le pour voir ce qui a changé">mis à jour pour la 1.0</span>}
            <span className="muted">{dateCourte(versions.map((v) => v.updatedAt).sort().at(-1))}</span>
          </div>
        </div>
      </div>
      <ChoixVersion versions={versions} buildId={buildId} ouvrir={ouvrir} />
      <MenuBuild b={b} versions={versions} actions={actions} aller={aller} showReport={showReport} onJeu={onJeu} />
    </li>
  );
}

const NIVEAUX = [
  [12, 'Début de campagne'],
  [65, 'Fin de campagne'],
  [80, 'Cartes'],
  [95, 'Fin de jeu'],
];

const TYPES = [
  { evolutif: true, nom: 'Build évolutif', texte: `Un seul build qui grandit avec vous, de l'Acte 1 à la fin de jeu. ${ETAPES_TYPE.length} étapes, chacune avec son arbre, ses gemmes et son équipement.` },
  { evolutif: false, nom: 'Build unique', texte: "Un personnage à un seul niveau. Il n'évolue pas : pratique pour un build de fin de jeu, ou une idée à essayer." },
];

/** Un nouveau build en trois choix : classe, ascendance, puis évolutif ou unique (et son niveau). Le nom est proposé, on peut le changer. */
function Creation({ data, depart, premiere, onAnnuler, onCreer, onImporter, onBac, onCompte }) {
  const { graph } = data;
  const [clsId, setCls] = useState(depart?.cls ?? null);
  const [ascId, setAsc] = useState(depart?.ascendancy ?? null);
  const [evolutif, setEvolutif] = useState(!depart?.level); // un personnage choisi dans le wiki a déjà son niveau
  const [level, setLevel] = useState(depart?.level ?? 65);
  const [nom, setNom] = useState(null); // null : nom proposé
  const [occupe, setOccupe] = useState(false);
  const cls = clsId ? graph.classById[clsId] : null;
  const asc = ascId ? graph.ascById[ascId] : null;
  const propose = asc ? `${cls.name} ${asc.name}` : cls?.name || '';
  const suite = useRef(null);
  const choisirClasse = (id) => {
    setCls(id);
    setAsc(null);
    // téléphone : la suite est plus bas, on l'amène à l'écran
    requestAnimationFrame(() => suite.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };
  return (
    <form
      className="creation"
      data-saisie=""
      onSubmit={async (e) => {
        e.preventDefault();
        setOccupe(true);
        await onCreer({ name: (nom ?? propose).trim() || propose, cls: clsId, ascendancy: ascId, level, evolutif });
        setOccupe(false);
      }}
    >
      {premiere && <p className="creation-intro">Choisissez une classe, une ascendance et un type de build : il s'ouvre ensuite, prêt à remplir.</p>}
      <h2 id="cr-classe">Votre classe</h2>
      <div className="creation-classes" role="radiogroup" aria-labelledby="cr-classe">
        {graph.classes.map((c) => (
          <button type="button" key={c.id} role="radio" aria-checked={clsId === c.id} className={`tuile-classe ${clsId === c.id ? 'on' : ''}`} onClick={() => choisirClasse(c.id)}>
            <Portrait cls={c} taille={72} />
            <span>{c.name}</span>
          </button>
        ))}
      </div>
      {cls && (
        <div ref={suite} className="creation-suite">
          <h2 id="cr-asc">Votre ascendance</h2>
          <div className="creation-ascendances" role="radiogroup" aria-labelledby="cr-asc">
            {cls.ascendancies.map((a) => (
              <button type="button" key={a.id} role="radio" aria-checked={ascId === a.id} className={`tuile-asc ${ascId === a.id ? 'on' : ''}`} onClick={() => setAsc(a.id)}>
                <span className="tuile-asc-image" aria-hidden="true" style={{ backgroundImage: a.background ? `url(/assets/${a.background.image})` : undefined }} />
                <span className="tuile-asc-texte"><b>{a.name}</b>{a.flavour && <span>{a.flavour}</span>}</span>
              </button>
            ))}
            <button type="button" role="radio" aria-checked={ascId === null} className={`tuile-asc ${ascId === null ? 'on' : ''}`} onClick={() => setAsc(null)}>
              <span className="tuile-asc-texte"><b>Plus tard</b><span>Vous la choisirez quand vous voudrez, en haut de l'écran.</span></span>
            </button>
          </div>

          <h2 id="cr-type">Il évolue ?</h2>
          <div className="creation-types" role="radiogroup" aria-labelledby="cr-type">
            {TYPES.map((t) => (
              <button type="button" key={t.nom} role="radio" aria-checked={evolutif === t.evolutif} className={`tuile-asc ${evolutif === t.evolutif ? 'on' : ''}`} onClick={() => setEvolutif(t.evolutif)}>
                <span className="tuile-asc-texte"><b>{t.nom}</b><span>{t.texte}</span></span>
              </button>
            ))}
          </div>
          <p className="muted">Pour passer de l'un à l'autre plus tard, l'outil fait une copie : l'original ne change jamais.</p>

          {!evolutif && <><h2>Son niveau</h2>
          <p className="muted">Il fixe les points de passif disponibles : {graph.pointsAvailable({ level, class: clsId, tree: { nodes: [] } }).passive} au niveau {level}.</p>
          <div className="creation-niveau">
            {NIVEAUX.map(([n, mot]) => (
              <button type="button" key={n} className={`btn ${level === n ? 'active' : ''}`} aria-pressed={level === n} onClick={() => setLevel(n)}>{mot} ({n})</button>
            ))}
            <label className="row">Autre <ChampNombre value={level} min={1} max={100} onChange={setLevel} aria-label="Niveau du personnage" /></label>
          </div></>}

          <label className="champ creation-nom">
            <span>Nom du build</span>
            <input className="input" value={nom ?? propose} maxLength={120} onChange={(e) => setNom(e.target.value)} />
          </label>
        </div>
      )}
      <div className="creation-actions">
        <button type="submit" className="btn principal" disabled={!cls || occupe}>{occupe ? 'Création…' : 'Créer le build'}</button>
        {premiere ? (
          <>
            <button type="button" className="btn" onClick={onImporter}>Importer mon personnage</button>
            <button type="button" className="btn ghost" onClick={onBac}>Essayer sans créer de build</button>
          </>
        ) : (
          <button type="button" className="btn ghost" onClick={onAnnuler}>Annuler</button>
        )}
      </div>
      {premiere && onCompte && <p className="creation-compte">Vos builds sont déjà dans votre compte ? <button type="button" className="lien" onClick={onCompte}>Se connecter</button></p>}
      {premiere && WEB && <p className="muted">Sans compte aussi, tout marche : vos builds sont gardés dans ce navigateur, sur cet appareil.</p>}
    </form>
  );
}

/** Tous les builds dans un fichier, et l'inverse. */
function Sauvegarde({ refreshList, showToast, vide, compte, aller }) {
  const fichier = useRef(null);
  const telecharger = async () => {
    try {
      const copie = await get('/api/backup');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(copie, null, 2)], { type: 'application/json' }));
      a.download = `builds-poe2-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      showToast(`Sauvegarde téléchargée : ${copie.builds.length} build${copie.builds.length > 1 ? 's' : ''}.`);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  const restaurer = async (f) => {
    if (!f) return;
    try {
      let contenu;
      try {
        contenu = JSON.parse(await f.text());
      } catch {
        throw new Error("Ce fichier n'est pas une sauvegarde de builds.");
      }
      const r = await post('/api/backup/restore', contenu);
      refreshList();
      showToast(r.added ? `${r.added} build${r.added > 1 ? 's' : ''} restauré${r.added > 1 ? 's' : ''}${r.skipped ? ` (${r.skipped} déjà présent${r.skipped > 1 ? 's' : ''})` : ''}.` : 'Rien à restaurer : ces builds sont déjà là.');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  return (
    <section className="sauvegarde">
      {compte && (
        <>
          <h2>Sur tous vos appareils</h2>
          <p>{compte.pseudo ? `${compte.pseudo} : ${resumeCompte(compte)}.` : 'Avec un compte, un pseudo et un mot de passe, vos builds enregistrés vous suivent sur votre ordinateur et votre téléphone.'}</p>
          <button className="btn" onClick={() => aller('compte')}><Icone nom="compte" taille={18} /> {compte.pseudo && !compte.expire ? 'Votre compte' : 'Se connecter ou créer un compte'}</button>
        </>
      )}
      <h2>Sauvegarde</h2>
      <p>
        {WEB && !compte?.pseudo ? 'Vos builds sont gardés dans ce navigateur, sur cet appareil : effacer ses données les efface aussi. ' : ''}
        Un fichier de sauvegarde garde vos builds à l'abri. Restaurer n'écrase jamais un build existant.
      </p>
      <div className="row wrap">
        {!vide && <button className="btn" onClick={telecharger}>Télécharger une sauvegarde</button>}
        <button className="btn" onClick={() => fichier.current?.click()}>Restaurer une sauvegarde</button>
        <input ref={fichier} type="file" accept=".json,application/json" hidden onChange={(e) => { restaurer(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </section>
  );
}
