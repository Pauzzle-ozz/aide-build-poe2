// L'objet d'une case : ce qu'il est, ses affixes et leurs Paliers. Chaque geste change aussitôt le build (en brouillon).
import { TeteSous } from '../../tel/retour.jsx';
import { useContext, useMemo, useRef, useState } from 'react';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { MarqueNonOfficiel } from '../../components/NonOfficiel.jsx';
import { EcartsDepuis, EffetObjet } from '../../components/Ecarts.jsx';
import { PrixObjet } from '../../components/Marche.jsx';
import ChampNombre from '../../components/ChampNombre.jsx';
import { useDialog } from '../../components/Dialog.jsx';
import Icone from '../../components/Icone.jsx';
import { nomObjet, useLang } from '../../lang.jsx';
import { LiesCtx, useCalcul } from '../../calcul.js';
import { useEnsemble } from '../../ensemble.js';
import { img } from '../../api.js';
import { nombre } from '@core/calc/fiche.mjs';
import { combinaisonsRunes, creerObjet, decrireObjet, effetRune, instillablesMax, lignesMod, nbVariantes, nomOctroi, octroiDeBase, placesAffixes, qualiteMaxObjet, reglesChasses, valeursMax, variantesDe } from '@core/items-model.mjs';
import { affixesEnTrop, ajouterAffixe, changerBase, changerChasses, changerCorrompu, changerPalier, changerRarete, chassesMaxObjet, chassesObjet, corruptionsPossibles, famillesAffixes, lignesReglables, NIVEAU_OBJET_MAX, niveauManquant, poserCorruption, poserRune, raretesDeBase, reglerLigne, specDe } from '@core/items-editeur.mjs';
import ChoixAffixe from './ChoixAffixe.jsx';
import ChoixRune from './ChoixRune.jsx';
import Recette from './Recette.jsx';
import { ListeBases } from './ChoixObjet.jsx';
import { ensembleDuSlot, slotEnsemble, WEAPON_SLOTS } from '@core/build-model.mjs';
import { CLASSE_JOYAU, chassesDeJoyau, chasseDuSlot, genrePassif, noeudDuSlot } from '@core/joyaux.mjs';
import { ListeJoyaux } from './Joyaux.jsx';
import Poings from './Poings.jsx';
import { ChoixInstille, Instilles } from './Instillation.jsx';
import { dans, enPoings, lignesLiees, nomCase, porteur, prerequisDuPorteur, useObjet } from './commun.js';

const RARETE_FR = { NORMAL: 'Normal', MAGIC: 'Magique', RARE: 'Rare' };
const TON_RARETE = { NORMAL: 'normal', MAGIC: 'magic', RARE: 'rare', UNIQUE: 'unique' };
const ATTRIBUT_FR = { for: 'de Force', dex: 'de Dextérité', int: "d'Intelligence" };
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Deux colonnes : l'objet, et à côté sa carte (ou ce qu'on peut y ajouter).
 * @param cote ce que montre la colonne de droite : null (la carte), 'prefixe', 'suffixe', 'corruption', 'base', 'recette' ou 'rune:0' (Châsse 1)
 */
export default function EditeurObjet({ data, build, slot, doOps, showToast, cote, setCote, changerObjet, retour, mobile, chasses, choisir, montrer, voirFiche }) {
  const o = data.objets;
  const { lang } = useLang();
  const calcul = useCalcul();
  const dialog = useDialog();
  const { ensemble } = useEnsemble();
  const item = build.items[slot];
  // le changement part vers ce build-ci, même si on en a ouvert un autre pendant la pause d'un curseur
  const [d, changer] = useObjet(item, async (spec) => !!(await doOps({ op: 'equip', slot, item: spec }, { pour: build.id, etape: build.etape })));
  const depart = useRef(d);
  const base = o.bases.get(d.baseId);
  const unique = d.rarity === 'UNIQUE' ? o.uniques.get(d.uniqueId) || {} : null;
  const apercu = useMemo(() => {
    try {
      return creerObjet(o, d);
    } catch {
      return item;
    }
  }, [o, d, item]);
  const desc = useMemo(() => decrireObjet(o, apercu, lang), [o, apercu, lang]);
  const familles = useMemo(() => famillesAffixes(o, base), [o, base]);
  const places = placesAffixes(o, d);
  const modifie = JSON.stringify(depart.current) !== JSON.stringify(d);
  const qui = porteur(calcul, build, slot, ensemble);
  const manquants = prerequisDuPorteur(data, build, slot, desc, qui);
  const besoin = niveauManquant(o, d);
  const trop = affixesEnTrop(o, d);
  const qualiteMax = qualiteMaxObjet(o, d);
  const raretes = raretesDeBase(base);
  const noeud = noeudDuSlot(slot); // joyau d'une Châsse de l'arbre
  const estJoyau = base.classe === CLASSE_JOYAU;
  const raison = chasseDuSlot(build, data, slot)?.raison;

  const ligne = (liste, i, nouvelle, options) => changer((s) => ({ ...s, [liste]: nouvelle ? s[liste].map((l, k) => (k === i ? nouvelle : l)) : s[liste].filter((_, k) => k !== i) }), options);
  const affixesDe = (genre) => d.mods.map((l, i) => ({ l, i })).filter(({ l }) => { const g = o.mods.get(l.id)?.genre; return genre ? g === genre : g !== 'prefixe' && g !== 'suffixe'; });
  const une = (liste) => ({ l, i }) => (
    <Affixe key={`${liste}${i}`} o={o} l={l} lang={lang} familles={familles} niveau={d.niveauObjet} changer={(n, options) => ligne(liste, i, n, options)} fixe={liste === 'implicites'} />
  );
  const groupe = (genre, titre, pris, max) => (max > 0 || pris > 0) && (
    <section>
      <h3>{titre} <span className="muted">{pris} sur {max}</span></h3>
      <div className="affixes">
        {affixesDe(genre).map(une('mods'))}
        {pris < max && (
          <button className={`soutien libre ${cote === genre ? 'on' : ''}`} aria-expanded={cote === genre} onClick={() => setCote(cote === genre ? null : genre)}>
            <Icone nom="plus" taille={20} />
            <span>{pris ? 'Ajouter un autre' : 'Ajouter un'} {genre === 'prefixe' ? 'préfixe' : 'suffixe'}</span>
          </button>
        )}
      </div>
    </section>
  );
  // sans ceux que le jeu n'écrit pas (rayon d'un joyau, Dégâts de Foudre de base d'une arme) : ils sont dans les propriétés
  const implicites = (d.implicites || []).map((l, i) => ({ l, i })).filter(({ l }) => o.mods.get(l.id)?.texte?.fr?.length);
  const octroi = octroiDeBase(o, d);
  const corruptions = d.mods.map((l, i) => ({ l, i })).filter(({ l }) => o.mods.get(l.id)?.genre === 'corruption');
  const autres = unique ? [] : affixesDe(null).filter((x) => !corruptions.some((c) => c.i === x.i));
  const toutesVersions = variantesDe(unique, d.variante) || [];
  const versions = toutesVersions.slice(0, nbVariantes(unique));
  const fixe = toutesVersions[versions.length];
  const reglables = unique ? lignesReglables(o, d) : [];
  const chassesMax = chassesMaxObjet(o, d);
  const aInstiller = o.instillables.size ? instillablesMax(o, d) : 0;
  const dansLArbre = (id) => build.tree.nodes.includes(id);

  // une seule arme pour tous les ensembles : celles qu'elle remplace ne reviennent pas, on le dit avant
  const verrou = !!build.armesPartagees?.includes(slotEnsemble(slot, 1));
  const verrouiller = async (lock) => {
    const pareil = JSON.stringify(specDe(item));
    const perdues = lock ? WEAPON_SLOTS.filter((s) => s !== slot && slotEnsemble(s, 1) === slotEnsemble(slot, 1) && build.items[s] && JSON.stringify(specDe(build.items[s])) !== pareil) : [];
    if (perdues.length) {
      const noms = perdues.map((s) => `« ${nomObjet(build.items[s], lang)} » (n°${ensembleDuSlot(s)})`).join(' et ');
      if (!(await dialog.confirm(`« ${nomObjet(item, lang)} » va remplacer ${noms}.`, { okLabel: 'Remplacer' }))) return;
    }
    doOps({ op: 'lockWeapon', slot, lock }, { pour: build.id, etape: build.etape });
  };

  const prendreBase = (b) => {
    const { spec, retires } = changerBase(o, d, b);
    changer(spec);
    setCote(null);
    if (retires.length) showToast(retires.length > 1 ? `${retires.length} affixes n'existent pas sur cette base : ils sont retirés.` : "Un affixe n'existe pas sur cette base : il est retiré.");
  };

  const objet = (
    <div className="objet" data-bord="">
      {mobile && <TeteSous mot="Équipement" revenir={retour} />}
      <header className="objet-tete">
        {desc.icone && <img src={img(desc.icone)} alt="" />}
        <div>
          <h2 className={`rarete-${TON_RARETE[d.rarity]}`}>{desc.nom}</h2>
          <div className="muted">{[nomCase(data, build, slot), desc.nom !== desc.base && desc.base].filter(Boolean).join(', ')}</div>
        </div>
      </header>
      {desc.proprietes.length > 0 && <p className="objet-proprietes">{desc.proprietes.filter((p) => p.libelle !== desc.textes.qualite).map((p, i) => <span key={i}>{p.libelle ? <>{p.libelle} <b>{p.valeur}</b></> : p.texte}</span>)}</p>}
      <div className="objet-actions">
        {noeud && <button className="btn small" onClick={() => montrer([noeud], { zoom: 0.16 })}>Voir dans l'arbre</button>}
        <button className="btn small" onClick={changerObjet}>{estJoyau ? 'Changer de joyau' : "Changer d'objet"}</button>
        {!unique && <button className={`btn small ${cote === 'base' ? 'active' : ''}`} onClick={() => setCote(cote === 'base' ? null : 'base')}>Changer de base</button>}
        <button className={`btn small ${cote === 'recette' ? 'active' : ''}`} onClick={() => setCote(cote === 'recette' ? null : 'recette')}>{unique ? "Comment l'obtenir" : 'Comment le fabriquer'}</button>
        <button className="btn small" onClick={() => (unique?.id ? voirFiche('uniques', unique.id) : voirFiche('bases', d.baseId))}>Sa fiche dans le wiki</button>
        <button className="btn small ghost danger" onClick={() => doOps({ op: 'unequip', slot })}>Retirer</button>
      </div>
      {modifie && (
        <EcartsDepuis build={build} slot={slot} depart={depart.current}>
          <button className="lien" onClick={() => changer(() => depart.current)}>{estJoyau ? 'Revenir à ce joyau' : 'Revenir à cet objet'}</button>
        </EcartsDepuis>
      )}

      <PrixObjet item={apercu} />

      <Rayon data={data} build={build} slot={slot} />
      {enPoings(data, build, slot) && <Poings data={data} item={apercu} />}

      {(raison || manquants.length > 0 || besoin || trop.prefixes > 0 || trop.suffixes > 0) && (
        <ul className="aptitude-alertes">
          {raison && <li>{raison} Ce joyau ne compte pas.</li>}
          {manquants.map((m) => (
            <li key={m.genre}>{m.genre === 'niveau' ? `Demande le niveau ${m.requis} : votre ${qui.lui ? 'Écuyer' : 'personnage'} est au niveau ${m.actuel}.` : `Demande ${m.requis} ${ATTRIBUT_FR[m.genre]} : votre ${qui.lui ? 'Écuyer' : 'personnage'} en a ${nombre(m.actuel)}.`}</li>
          ))}
          {besoin && (
            <li>
              Un de ses affixes demande un objet de niveau {besoin}. <button className="lien" onClick={() => changer({ niveauObjet: besoin })}>Passer l'objet au niveau {besoin}</button>
            </li>
          )}
          {trop.prefixes > 0 && <li>{pluriel(trop.prefixes, 'préfixe')} de trop pour cet objet.</li>}
          {trop.suffixes > 0 && <li>{pluriel(trop.suffixes, 'suffixe')} de trop pour cet objet.</li>}
        </ul>
      )}

      <div className="objet-reglages">
        {unique ? (
          versions.map((choisie, k) => (
            <label key={k} className="objet-variante">
              {versions.length > 1 ? `Variante ${k + 1}` : 'Variante'}
              <select className="input" value={choisie} onChange={(e) => changer({ variante: versions.map((v, j) => (j === k ? Number(e.target.value) : v)) })}>
                {unique.variantes.map((v, i) => (i + 1 === fixe ? null : <option key={i} value={i + 1} disabled={i + 1 !== choisie && versions.includes(i + 1)}>{dans(v, lang)}</option>))}
              </select>
            </label>
          ))
        ) : (
          raretes.length > 1 && <div className="segments" role="radiogroup" aria-label="Rareté">
            {raretes.map((r) => (
              <button key={r} role="radio" aria-checked={d.rarity === r} className={`rarete-${TON_RARETE[r]}`} onClick={() => d.rarity !== r && changer(changerRarete(o, d, r))}>{RARETE_FR[r]}</button>
            ))}
          </div>
        )}
        {!unique && (
          <label title="Il décide des Paliers qu'un affixe peut avoir">
            Niveau de l'objet <ChampNombre value={d.niveauObjet ?? ''} placeholder="?" min={1} max={NIVEAU_OBJET_MAX} onChange={(niveauObjet) => changer({ niveauObjet })} />
          </label>
        )}
        {qualiteMax > 0 && <label>Qualité <ChampNombre value={d.qualite ?? 0} min={0} max={qualiteMax} onChange={(qualite) => changer({ qualite: qualite || undefined })} /> %</label>}
        <label><input type="checkbox" checked={!!d.corrompu} onChange={(e) => { changer(changerCorrompu(o, d, e.target.checked)); if (cote === 'corruption') setCote(null); }} /> Corrompu</label>
        {ensembleDuSlot(slot) > 0 && (
          <label title="Le même objet dans chaque ensemble : seuls les passifs de l'ensemble changent"><input type="checkbox" checked={verrou} onChange={(e) => verrouiller(e.target.checked)} /> Verrouiller à tous les Ensembles d'armes</label>
        )}
        {d.rarity === 'RARE' && (
          <label className="objet-nom">
            Nom <input className="input" placeholder="facultatif" maxLength={80} value={d.nom || ''} onChange={(e) => changer({ nom: e.target.value || undefined }, { delai: 500 })} />
          </label>
        )}
      </div>

      {!unique && (
        <>
          {groupe('prefixe', 'Préfixes', places.prefixes, places.maxPrefixes)}
          {groupe('suffixe', 'Suffixes', places.suffixes, places.maxSuffixes)}
          {(implicites.length > 0 || octroi) && (
            <section>
              <h3>Implicites de la base</h3>
              <div className="affixes">
                {octroi && <Octroi base={base} octroi={octroi} lang={lang} choisir={(id) => changer({ octroi: id })} />}
                {implicites.map(une('implicites'))}
              </div>
            </section>
          )}
        </>
      )}
      {reglables.length > 0 && (
        <section>
          <h3>Valeurs de votre exemplaire</h3>
          <p className="muted">Réglez ce que dit votre objet. Sans réglage, le calcul prend la meilleure valeur.</p>
          <div className="affixes">{reglables.map((l) => <LigneUnique key={l.id} o={o} l={l} lang={lang} regler={(valeurs, options) => changer((s) => reglerLigne(s, l, valeurs), options)} />)}</div>
        </section>
      )}
      {aInstiller > 0 && <Instilles o={o} d={d} max={aInstiller} cote={cote} setCote={setCote} changer={changer} voirFiche={voirFiche} pris={dansLArbre} />}
      {d.corrompu && (corruptions.length > 0 || corruptionsPossibles(o, base).length > 0) && (
        <section>
          <h3>Corruption</h3>
          <div className="affixes">
            {corruptions.map(une('mods'))}
            {!corruptions.length && (
              <button className={`soutien libre ${cote === 'corruption' ? 'on' : ''}`} aria-expanded={cote === 'corruption'} onClick={() => setCote(cote === 'corruption' ? null : 'corruption')}>
                <Icone nom="plus" taille={20} />
                <span>Ajouter l'effet de la corruption</span>
              </button>
            )}
          </div>
        </section>
      )}
      {autres.length > 0 && (
        <section>
          <h3>Autres modificateurs</h3>
          <div className="affixes">{autres.map(une('mods'))}</div>
        </section>
      )}
      {chassesDeJoyau(o, apercu) > 0 && (
        <section>
          <h3>Châsses de Joyau</h3>
          <ListeJoyaux data={data} build={build} chasses={chasses.filter((c) => c.parent === slot)} choisir={choisir} />
        </section>
      )}
      {chassesMax > 0 && <Chasses o={o} d={d} base={base} max={chassesMax} effets={desc.runes} lang={lang} changer={changer} cote={cote} setCote={setCote} />}
    </div>
  );

  const carte = (
    <div className="objet-carte">
      <ItemTooltip item={apercu} floating={false} showEn buildItem details effet={<EffetObjet build={build} slot={slot} />} />
    </div>
  );
  if (cote === 'base') {
    return (
      <>
        {!mobile && objet}
        <div className="objet-cote" data-bord="">
          <TeteCote titre="Changer de base" joyau={estJoyau} fermer={() => setCote(null)} mobile={mobile} />
          <p className="muted">Les affixes qui existent aussi sur la nouvelle base sont gardés.</p>
          <ListeBases data={data} build={build} slot={slot} classe={base.classe} sauf={base.id} choisir={(b) => prendreBase(o.bases.get(b.id))} specDeBase={(b) => changerBase(o, d, b).spec} />
        </div>
      </>
    );
  }
  if (cote === 'recette') {
    // objet Normal : choisir des affixes le rend Rare (Magique si sa base ne peut pas l'être)
    const rarete = d.rarity !== 'NORMAL' ? null : raretes.includes('RARE') ? 'RARE' : raretes.includes('MAGIC') ? 'MAGIC' : null;
    const libre = rarete || places.maxPrefixes ? 'prefixe' : places.maxSuffixes ? 'suffixe' : null;
    const choisirAffixes = () => {
      if (rarete) changer(changerRarete(o, d, rarete));
      setCote(libre);
    };
    return (
      <>
        {!mobile && objet}
        <div className="objet-cote" data-bord="">
          <TeteCote titre={unique ? "Comment l'obtenir" : 'Comment le fabriquer'} joyau={estJoyau} fermer={() => setCote(null)} mobile={mobile} />
          <Recette data={data} build={build} slot={slot} d={d} lang={lang} voirFiche={voirFiche} ajouter={libre && choisirAffixes} />
        </div>
      </>
    );
  }
  if (cote?.startsWith('rune:')) {
    const place = Number(cote.slice(5));
    return (
      <>
        {!mobile && objet}
        <div className="objet-cote" data-bord="">
          <TeteCote titre={`Dans la Châsse ${place + 1}`} fermer={() => setCote(null)} mobile={mobile} />
          <ChoixRune
            data={data}
            build={build}
            slot={slot}
            d={d}
            place={place}
            choisir={(id) => {
              const suite = poserRune(d, place, id);
              changer(suite);
              // la Châsse vide suivante s'enchaîne ; sur téléphone on revient à l'objet
              setCote(!mobile && place === (d.runes?.length || 0) && suite.runes.length < chassesObjet(o, suite) ? `rune:${suite.runes.length}` : null);
            }}
          />
        </div>
      </>
    );
  }
  if (cote === 'instiller') {
    return (
      <>
        {!mobile && objet}
        <div className="objet-cote" data-bord="">
          <TeteCote titre="Instiller un Talent éminent" fermer={() => setCote(null)} mobile={mobile} />
          <ChoixInstille
            data={data}
            build={build}
            slot={slot}
            d={d}
            pris={dansLArbre}
            choisir={(t) => {
              const instilles = [...(d.instilles || []), t.id];
              changer({ instilles });
              if (mobile || instilles.length >= aInstiller) setCote(null);
            }}
          />
        </div>
      </>
    );
  }
  if (cote) {
    const corruption = cote === 'corruption';
    return (
      <>
        {!mobile && objet}
        <div className="objet-cote" data-bord="">
          <TeteCote titre={corruption ? 'Effets de la corruption' : 'Affixes possibles'} joyau={estJoyau} fermer={() => setCote(null)} mobile={mobile} />
          <ChoixAffixe
            data={data}
            build={build}
            slot={slot}
            d={d}
            base={base}
            genre={cote}
            setGenre={setCote}
            places={places}
            ajouter={(mod) => {
              if (corruption) {
                changer(poserCorruption(o, d, mod));
                return setCote(null);
              }
              const suite = ajouterAffixe(d, mod);
              changer(suite);
              const p = placesAffixes(o, suite);
              const reste = { prefixe: p.maxPrefixes - p.prefixes, suffixe: p.maxSuffixes - p.suffixes };
              const autre = cote === 'prefixe' ? 'suffixe' : 'prefixe';
              // sur téléphone on revient à l'objet ; sinon la liste reste ouverte tant qu'il y a de la place
              if (mobile) setCote(null);
              else if (!reste[cote]) setCote(reste[autre] ? autre : null);
            }}
          />
        </div>
      </>
    );
  }
  return (
    <>
      {objet}
      {carte}
    </>
  );
}

/** Joyau à rayon : les passifs qu'il touche autour de sa Châsse. */
function Rayon({ data, build, slot }) {
  const r = useCalcul()?.env(build)?.joueur.rayons.find((x) => x.slot === slot);
  if (!r) return null;
  const compte = (genre) => {
    const l = [...r.passifs].map((id) => data.graph.node(id)).filter((n) => genrePassif(n) === genre);
    return { n: l.length, pris: l.filter((n) => build.tree.nodes.includes(n.id)).length };
  };
  const [m, e] = [compte('mineurs'), compte('eminents')];
  return (
    <p className="objet-rayon">
      Dans son rayon, vous avez attribué <b>{m.pris}</b> des {m.n} Talents mineurs et <b>{e.pris}</b> des {e.n} Talents éminents.
    </p>
  );
}

function TeteCote({ titre, fermer, mobile, joyau }) {
  return (
    <>
      {mobile && <TeteSous mot={joyau ? 'Votre joyau' : 'Votre objet'} revenir={fermer} />}
      <div className="objet-cote-tete">
        <h2>{titre}</h2>
        {!mobile && <button className="btn small ghost" onClick={fermer}>Voir la carte {joyau ? 'du joyau' : "de l'objet"}</button>}
      </div>
    </>
  );
}

const PLAGE = /\((-?[\d.,]+)-(-?[\d.,]+)\)/g;

/** Un modificateur : son texte, son Palier, et un curseur pour chaque valeur qui varie. */
function Affixe({ o, l, lang, familles, niveau, changer, fixe }) {
  const mod = o.mods.get(l.id);
  if (!mod) return null;
  const paliers = familles.get(`${mod.genre}|${mod.groupe}`);
  const place = paliers?.indexOf(mod) ?? -1;
  return (
    <div className="affixe">
      <div className="affixe-haut">
        <div className="affixe-texte">
          {lignesMod(o, mod, l.valeurs, lang).map((t, i) => <div key={i}>{t}</div>)}
          <MarqueNonOfficiel si={mod.maison?.includes('effets')} />
        </div>
        {!fixe && <button className="btn ghost carre" aria-label="Retirer cet affixe" title="Retirer" onClick={() => changer(null)}><Icone nom="croix" taille={16} /></button>}
      </div>
      {place >= 0 && paliers.length > 1 && <EchellePaliers o={o} paliers={paliers} place={place} niveau={niveau} lang={lang} choisir={(m) => changer(changerPalier(o, l, m))} />}
      <Curseurs stats={mod.stats} valeurs={l.valeurs} texte={lignesMod(o, mod, null, lang)} regler={(valeurs, options) => changer({ ...l, valeurs }, options)} />
    </div>
  );
}

/** L'aptitude qu'octroie la base ; sur une amulette qui peut en avoir plusieurs, on choisit celle de son exemplaire. */
function Octroi({ base, octroi, lang, choisir }) {
  const possibles = useMemo(() => base.aptitudes.map((id, i) => ({ id, nom: nomOctroi(dans(base.octroie, lang)[i]) })).sort((a, b) => a.nom.localeCompare(b.nom, lang)), [base, lang]);
  return (
    <div className="affixe">
      <div className="affixe-texte">
        {(octroi.aptitude || possibles.length < 2) && <div>{dans(octroi.texte, lang)}</div>}
        <MarqueNonOfficiel si={octroi.maison} />
      </div>
      {possibles.length > 1 && (
        <label className="objet-octroi">
          Aptitude de votre amulette
          <select className="input" value={octroi.aptitude || ''} onChange={(e) => choisir(e.target.value)}>
            {!octroi.aptitude && <option value="">À choisir : {possibles.length} possibles</option>}
            {possibles.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

/** Une ligne d'unique dont la valeur change d'un exemplaire à l'autre. */
function LigneUnique({ o, l, lang, regler }) {
  const plage = dans(l.texte, lang) || [];
  return (
    <div className="affixe">
      <div className="affixe-haut">
        <div className="affixe-texte">
          {(l.valeurs ? lignesMod(o, l, l.valeurs, lang) : plage).map((t, i) => <div key={i}>{t}</div>)}
          <MarqueNonOfficiel si={l.maison} />
        </div>
        {l.valeurs && <button className="btn ghost small" onClick={() => regler(null)}>Effacer</button>}
      </div>
      <Curseurs stats={l.stats} valeurs={l.valeurs} texte={plage} regler={regler} />
    </div>
  );
}

/** Un curseur par valeur qui varie. texte : les lignes avec leurs plages, écrites comme dans le jeu (6,44 % et pas 644). */
function Curseurs({ stats, valeurs, texte, regler }) {
  const v = valeurs || valeursMax({ stats });
  // la corruption peut sortir une valeur de sa plage : le curseur va jusqu'à elle
  const varient = (stats || []).map(([id, a, b], i) => ({ id, i, min: Math.min(a, b, v[i]), max: Math.max(a, b, v[i]) })).filter((s) => s.min !== s.max);
  if (!varient.length) return null;
  const plages = [...texte.join('\n').matchAll(PLAGE)];
  return (
    <div className="affixe-curseurs">
      {varient.map(({ id, i, min, max }, k) => (
        <label key={id}>
          <span className="muted">{plages.length === varient.length ? `de ${plages[k][1]} à ${plages[k][2]}` : 'Valeur'}</span>
          <input type="range" min={min} max={max} step="1" value={v[i]} dir={max <= 0 ? 'rtl' : undefined} onChange={(e) => regler(v.map((x, j) => (j === i ? Number(e.target.value) : x)), { delai: 200 })} />
        </label>
      ))}
    </div>
  );
}

/** Les Paliers d'un affixe, du plus faible (à gauche) au plus fort. Ceux que le niveau de l'objet interdit sont éteints. */
function EchellePaliers({ o, paliers, place, niveau, lang, choisir }) {
  const ref = useRef(null);
  const liste = [...paliers].reverse();
  const ici = liste.length - 1 - place;
  const permis = (m) => !niveau || m.niveau <= niveau;
  const aller = (k) => {
    if (!liste[k] || !permis(liste[k])) return;
    choisir(liste[k]);
    ref.current?.children[k]?.focus();
  };
  const touches = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
  return (
    <div className="affixe-palier">
      <div className="paliers" role="radiogroup" aria-label="Palier" ref={ref}>
        {liste.map((m, k) => (
          <button
            key={m.id}
            role="radio"
            aria-checked={k === ici}
            aria-label={`Palier ${liste.length - k}`}
            tabIndex={k === ici ? 0 : -1}
            className={k < ici ? 'dessous' : ''}
            disabled={!permis(m) && k !== ici}
            title={`Palier ${liste.length - k} : ${lignesMod(o, m, null, lang).join(', ')}${permis(m) ? '' : `, demande un objet de niveau ${m.niveau}`}`}
            onClick={() => aller(k)}
            onKeyDown={(e) => {
              if (!touches[e.key]) return;
              e.preventDefault();
              aller(ici + touches[e.key]);
            }}
          />
        ))}
      </div>
      <span className="muted">Palier {place + 1} sur {paliers.length}</span>
    </div>
  );
}

/** Les Châsses de l'objet et ce qu'elles contiennent. effets : lignes de l'effet total, quand on ne connaît que lui. */
function Chasses({ o, d, base, max, effets, lang, changer, cote, setCote }) {
  const nb = chassesObjet(o, d);
  const lies = useContext(LiesCtx);
  const { L } = useLang();
  const runes = d.runes || [];
  const total = !runes.length && (d.statsRunes || d.lignesRunes);
  const regles = useMemo(() => reglesChasses(o, d), [o, d]);
  const possibles = useMemo(() => (total && d.statsRunes ? combinaisonsRunes(o, base, d.statsRunes, nb || max, { unique: !!d.uniqueId, corrompu: !!d.corrompu, max: 4, regles }) : []), [o, base, d, nb, max, total, regles]);
  const nommer = (ids) => [...new Set(ids)].map((id) => { const n = ids.filter((x) => x === id).length; return (n > 1 ? `${n} × ` : '') + dans(o.augmentations.get(id).nom, lang); }).join(', ').replace(/, ([^,]*)$/, ' et $1');
  return (
    <section>
      <h3>Châsses</h3>
      <div className="segments" role="radiogroup" aria-label="Nombre de Châsses">
        {Array.from({ length: max + 1 }, (_, n) => (
          <button key={n} role="radio" aria-checked={nb === n} onClick={() => { changer(changerChasses(d, n)); if (cote?.startsWith('rune:')) setCote(null); }}>{n}</button>
        ))}
      </div>
      {total && (
        <div className="affixe chasses-total">
          <div className="affixe-texte">{effets.map((t, i) => <div key={i}>{t}</div>)}</div>
          <p className="muted">
            Le texte copié donne l'effet total, pas le nom des runes. {possibles.length ? 'Lesquelles avez-vous ?' : 'Choisir une rune ci-dessous remplace cet effet.'}
          </p>
          {possibles.map((ids) => <button key={ids.join()} className="btn small" onClick={() => changer((s) => ({ ...s, runes: ids, statsRunes: undefined, lignesRunes: undefined }))}>{nommer(ids)}</button>)}
        </div>
      )}
      <div className="soutiens chasses">
        {Array.from({ length: nb }, (_, i) => {
          const aug = o.augmentations.get(runes[i]);
          const cle = `rune:${i}`;
          if (!aug) {
            // on remplit les Châsses dans l'ordre : un seul bouton pour la première vide
            if (i > runes.length) return <div key={i} className="soutien chasse-vide muted">Châsse vide</div>;
            return (
              <button key={i} className={`soutien libre ${cote === cle ? 'on' : ''}`} aria-expanded={cote === cle} onClick={() => setCote(cote === cle ? null : cle)}>
                <Icone nom="plus" taille={20} />
                <span>{regles.seulement === 'SoulCore' ? "Enchâsser un Noyau d'âme" : 'Enchâsser une rune'}</span>
              </button>
            );
          }
          return (
            <div key={i} className={`soutien chasse ${cote === cle ? 'on' : ''}`}>
              {aug.icone && <img src={img(aug.icone)} alt="" />}
              <div className="soutien-texte">
                <div className="chasse-nom">{dans(aug.nom, lang)}</div>
                <div className="affixe-texte">{[...(dans(effetRune(o, aug, regles)?.texte, lang) || []), ...lignesLiees(o, d, aug, regles, lies, L, lang)].map((l, j) => <div key={j}>{l}</div>)}</div>
              </div>
              <button className="btn ghost small" aria-expanded={cote === cle} onClick={() => setCote(cote === cle ? null : cle)}>Changer</button>
              <button className="btn ghost carre" aria-label={`Retirer ${dans(aug.nom, lang)}`} title="Retirer" onClick={() => { changer(poserRune(d, i, null)); if (cote?.startsWith('rune:')) setCote(null); }}><Icone nom="croix" taille={16} /></button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Objet venu d'un ancien texte, que l'éditeur ne sait pas ouvrir : sa carte, le changer ou le retirer. */
export function ObjetAncien({ data, build, slot, doOps, changerObjet, retour, mobile }) {
  return (
    <div className="objet" data-bord="">
      {mobile && <TeteSous mot="Équipement" revenir={retour} />}
      <h2>{nomCase(data, build, slot)}</h2>
      <ItemTooltip item={build.items[slot]} floating={false} showEn buildItem details effet={<EffetObjet build={build} slot={slot} />} />
      <div className="objet-actions">
        <button className="btn small" onClick={changerObjet}>Changer d'objet</button>
        <button className="btn small ghost danger" onClick={() => doOps({ op: 'unequip', slot })}>Retirer</button>
      </div>
    </div>
  );
}
