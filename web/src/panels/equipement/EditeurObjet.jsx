// L'objet d'une case : ce qu'il est, ses affixes et leurs Paliers. Chaque geste change aussitôt le build (en brouillon).
import { useMemo, useRef, useState } from 'react';
import { ItemTooltip } from '../../components/Tooltips.jsx';
import { MarqueNonOfficiel } from '../../components/NonOfficiel.jsx';
import { EffetObjet } from '../../components/Ecarts.jsx';
import ChampNombre from '../../components/ChampNombre.jsx';
import Icone from '../../components/Icone.jsx';
import { useLang } from '../../lang.jsx';
import { useCalcul } from '../../calcul.js';
import { img } from '../../api.js';
import { SLOT_LABEL } from '@core/build-model.mjs';
import { ensembleDe, nombre } from '@core/calc/fiche.mjs';
import { augmentationsPossibles, creerObjet, decrireObjet, effetAugmentation, lignesMod, placesAffixes, qualiteMaxObjet, valeursMax } from '@core/items-model.mjs';
import { affixesEnTrop, ajouterAffixe, changerBase, changerPalier, changerRarete, famillesAffixes, NIVEAU_OBJET_MAX, niveauManquant, prerequisManquants, raretesDeBase } from '@core/items-editeur.mjs';
import ChoixAffixe from './ChoixAffixe.jsx';
import { ListeBases } from './ChoixObjet.jsx';
import { dans, useObjet } from './commun.js';

const RARETE_FR = { NORMAL: 'Normal', MAGIC: 'Magique', RARE: 'Rare' };
const TON_RARETE = { NORMAL: 'normal', MAGIC: 'magic', RARE: 'rare', UNIQUE: 'unique' };
const ATTRIBUT_FR = { for: 'de Force', dex: 'de Dextérité', int: "d'Intelligence" };
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Deux colonnes : l'objet, et à côté sa carte (ou ce qu'on peut y ajouter).
 * @param cote ce que montre la colonne de droite : null (la carte), 'prefixe', 'suffixe' ou 'base'
 */
export default function EditeurObjet({ data, build, slot, doOps, showToast, cote, setCote, changerObjet, retour, mobile }) {
  const o = data.objets;
  const { lang } = useLang();
  const calcul = useCalcul();
  const item = build.items[slot];
  // le changement part vers ce build-ci, même si on en a ouvert un autre pendant la pause d'un curseur
  const [d, changer] = useObjet(item, async (spec) => !!(await doOps({ op: 'equip', slot, item: spec }, { pour: build.id })));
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
  const stats = calcul?.stats(build, ensembleDe(slot));
  const manquants = prerequisManquants(desc, { niveau: build.level, stats });
  const besoin = niveauManquant(o, d);
  const trop = affixesEnTrop(o, d);
  const qualiteMax = qualiteMaxObjet(o, d);
  const raretes = raretesDeBase(base);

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
  const autres = affixesDe(null);

  const prendreBase = (b) => {
    const { spec, retires } = changerBase(o, d, b);
    changer(spec);
    setCote(null);
    if (retires.length) showToast(retires.length > 1 ? `${retires.length} affixes n'existent pas sur cette base : ils sont retirés.` : "Un affixe n'existe pas sur cette base : il est retiré.");
  };

  const objet = (
    <div className="objet" data-bord="">
      {mobile && <button className="btn ghost retour" onClick={retour}><Icone nom="retour" taille={18} /> Tout l'équipement</button>}
      <header className="objet-tete">
        {desc.icone && <img src={img(desc.icone)} alt="" />}
        <div>
          <h2 className={`rarete-${TON_RARETE[d.rarity]}`}>{desc.nom}</h2>
          <div className="muted">{[SLOT_LABEL[slot], desc.nom !== desc.base && desc.base].filter(Boolean).join(', ')}</div>
        </div>
      </header>
      {desc.proprietes.length > 0 && <p className="objet-proprietes">{desc.proprietes.filter((p) => p.libelle !== desc.textes.qualite).map((p, i) => <span key={i}>{p.libelle ? <>{p.libelle} <b>{p.valeur}</b></> : p.texte}</span>)}</p>}
      <div className="objet-actions">
        <button className="btn small" onClick={changerObjet}>Changer d'objet</button>
        {!unique && <button className={`btn small ${cote === 'base' ? 'active' : ''}`} onClick={() => setCote(cote === 'base' ? null : 'base')}>Changer de base</button>}
        <button className="btn small ghost danger" onClick={() => doOps({ op: 'unequip', slot })}>Retirer</button>
        {modifie && <button className="btn small ghost" onClick={() => changer(depart.current)}>Revenir à l'objet de départ</button>}
      </div>

      {(manquants.length > 0 || besoin || trop.prefixes > 0 || trop.suffixes > 0) && (
        <ul className="aptitude-alertes">
          {manquants.map((m) => (
            <li key={m.genre}>{m.genre === 'niveau' ? `Demande le niveau ${m.requis} : votre personnage est au niveau ${m.actuel}.` : `Demande ${m.requis} ${ATTRIBUT_FR[m.genre]} : votre personnage en a ${nombre(m.actuel)}.`}</li>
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
          unique.variantes?.length > 1 && (
            <label className="objet-variante">
              Variante
              <select className="input" value={d.variante || 1} onChange={(e) => changer({ variante: Number(e.target.value) })}>
                {unique.variantes.map((v, i) => <option key={i} value={i + 1}>{dans(v, lang)}</option>)}
              </select>
            </label>
          )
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
        {!unique && <label><input type="checkbox" checked={!!d.corrompu} onChange={(e) => changer({ corrompu: e.target.checked || undefined })} /> Corrompu</label>}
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
          {autres.length > 0 && (
            <section>
              <h3>Autres modificateurs</h3>
              <div className="affixes">{autres.map(une('mods'))}</div>
            </section>
          )}
          {d.implicites?.length > 0 && (
            <section>
              <h3>Implicites de la base</h3>
              <div className="affixes">{d.implicites.map((l, i) => une('implicites')({ l, i }))}</div>
            </section>
          )}
          {base.chassesMax > 0 && <Chasses o={o} d={d} base={base} lang={lang} changer={changer} />}
        </>
      )}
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
          <TeteCote titre="Changer de base" fermer={() => setCote(null)} mobile={mobile} />
          <p className="muted">Les affixes qui existent aussi sur la nouvelle base sont gardés.</p>
          <ListeBases data={data} build={build} slot={slot} classe={base.classe} sauf={base.id} choisir={(b) => prendreBase(o.bases.get(b.id))} specDeBase={(b) => changerBase(o, d, b).spec} />
        </div>
      </>
    );
  }
  if (cote) {
    return (
      <>
        {!mobile && objet}
        <div className="objet-cote" data-bord="">
          <TeteCote titre="Affixes possibles" fermer={() => setCote(null)} mobile={mobile} />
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

function TeteCote({ titre, fermer, mobile }) {
  return (
    <div className="objet-cote-tete">
      <h2>{titre}</h2>
      <button className="btn small ghost" onClick={fermer}>{mobile ? "Revenir à l'objet" : "Voir la carte de l'objet"}</button>
    </div>
  );
}

const PLAGE = /\((-?[\d.,]+)-(-?[\d.,]+)\)/g;

/** Un modificateur : son texte, son Palier, et un curseur pour chaque valeur qui varie. */
function Affixe({ o, l, lang, familles, niveau, changer, fixe }) {
  const mod = o.mods.get(l.id);
  if (!mod) return null;
  const valeurs = l.valeurs || valeursMax(mod);
  const paliers = familles.get(`${mod.genre}|${mod.groupe}`);
  const place = paliers?.indexOf(mod) ?? -1;
  const varient = (mod.stats || []).map(([id, min, max], i) => ({ id, i, min: Math.min(min, max), max: Math.max(min, max) })).filter((s) => s.min !== s.max);
  // plages telles que le jeu les écrit (6,44 % et pas 644), quand on sait à quelle valeur elles répondent
  const plages = [...lignesMod(o, mod, null, lang).join('\n').matchAll(PLAGE)];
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
      {varient.length > 0 && (
        <div className="affixe-curseurs">
          {varient.map(({ id, i, min, max }, k) => (
            <label key={id}>
              <span className="muted">{plages.length === varient.length ? `de ${plages[k][1]} à ${plages[k][2]}` : 'Valeur'}</span>
              <input
                type="range"
                min={min}
                max={max}
                step="1"
                value={valeurs[i]}
                dir={max <= 0 ? 'rtl' : undefined}
                onChange={(e) => changer({ ...l, valeurs: valeurs.map((v, j) => (j === i ? Number(e.target.value) : v)) }, { delai: 200 })}
              />
            </label>
          ))}
        </div>
      )}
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

function Chasses({ o, d, base, lang, changer }) {
  const possibles = useMemo(() => augmentationsPossibles(o, base, { corrompu: !!d.corrompu }), [o, base, d.corrompu]);
  const nb = Math.max(d.chasses || 0, d.runes?.length || 0);
  return (
    <section>
      <h3>Châsses</h3>
      <div className="segments" role="radiogroup" aria-label="Nombre de Châsses">
        {Array.from({ length: base.chassesMax + 1 }, (_, n) => (
          <button key={n} role="radio" aria-checked={nb === n} onClick={() => changer({ chasses: n || undefined, runes: (d.runes || []).slice(0, n) })}>{n}</button>
        ))}
      </div>
      {Array.from({ length: nb }, (_, i) => (
        <select
          key={i}
          className="input chasse"
          value={d.runes?.[i] || ''}
          aria-label={`Châsse ${i + 1}`}
          onChange={(e) => {
            const runes = [...(d.runes || [])];
            runes[i] = e.target.value;
            changer({ runes: runes.filter(Boolean), statsRunes: undefined, lignesRunes: undefined });
          }}
        >
          <option value="">Châsse {i + 1} : vide</option>
          {possibles.map((a) => <option key={a.id} value={a.id}>{dans(a.nom, lang)} : {dans(effetAugmentation(o, a, base)?.texte, lang)?.join(', ')}</option>)}
        </select>
      ))}
      {d.statsRunes && !d.runes?.length && <p className="muted">Le texte copié ne donne que l'effet total de ces runes : il est gardé tel quel.</p>}
    </section>
  );
}

/** Objet venu d'un ancien texte, que l'éditeur ne sait pas ouvrir : sa carte, le changer ou le retirer. */
export function ObjetAncien({ build, slot, doOps, changerObjet, retour, mobile }) {
  return (
    <div className="objet" data-bord="">
      {mobile && <button className="btn ghost retour" onClick={retour}><Icone nom="retour" taille={18} /> Tout l'équipement</button>}
      <h2>{SLOT_LABEL[slot]}</h2>
      <ItemTooltip item={build.items[slot]} floating={false} showEn buildItem details effet={<EffetObjet build={build} slot={slot} />} />
      <div className="objet-actions">
        <button className="btn small" onClick={changerObjet}>Changer d'objet</button>
        <button className="btn small ghost danger" onClick={() => doOps({ op: 'unequip', slot })}>Retirer</button>
      </div>
    </div>
  );
}
