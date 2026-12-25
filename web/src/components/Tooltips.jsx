import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RARITY_FR } from '@core/build-model.mjs';
import { decrireObjet } from '@core/items-model.mjs';
import { genreChasse, genrePassif, lignesRenfort } from '@core/joyaux.mjs';
import { useTerms, Lk } from './Terms.jsx';
import { useLang, englishItem } from '../lang.jsx';
import { LiesCtx } from '../calcul.js';
import { CardChrome } from './HoverCard.jsx';
import { CardTerms } from './CardDefs.jsx';
import { NonOfficiel } from './NonOfficiel.jsx';
import { garder, placer, placerAutour } from '../carte-place.js';
import { COULEUR_RAYON, WEAPON_SET_COLOR, weaponSetLabel, jewelRadiiShown } from '../tree-style.js';

const U = (f) => `url(/assets/ui/${f})`;

function Header({ prefix, double, children }) {
  return (
    <div className={`tt-header${double ? ' double' : ''}`}>
      <i style={{ backgroundImage: U(`${prefix}left.png`) }} />
      <div style={{ backgroundImage: U(`${prefix}middle.png`) }}>{children}</div>
      <i style={{ backgroundImage: U(`${prefix}right.png`) }} />
    </div>
  );
}

export function Sep({ kind = 'white' }) {
  return <div className="tt-sep" style={{ backgroundImage: U(`itemsseparator${kind}.png`) }} />;
}

/** Positionne une infobulle flottante sans sortir de l'écran (carte-place.js). */
function useFloating(x, y, card) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x + 18, top: y + 18 });
  const { dock, ancre } = card || {};
  const cote = useRef(null); // carte d'un talent : au-dessus de lui, en dessous ou à côté
  const souris = useRef(null); // là où elle était quand la carte a été posée
  const poser = useRef(null);
  poser.current = () => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, ecran = { w: window.innerWidth, h: window.innerHeight };
    if (ancre) {
      const { cote: choisi, ...place } = placerAutour({ ancre, w, h, cote: card.locked ? cote.current : null });
      cote.current = choisi;
      return setPos(place);
    }
    const s = souris.current;
    // on l'épingle : elle reste où elle est
    if (card?.locked && s && Math.hypot(x - s.x, y - s.y) < 12) setPos((p) => garder(p, w, h, ecran));
    else setPos(placer({ x, y, w, h, ecran, dock, route: card?.route }));
    souris.current = { x, y };
  };
  // une ligne arrivée après coup (dégâts calculés) l'agrandit : on la repose
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(() => poser.current());
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    poser.current();
  }, [x, y, dock, ancre, card?.route, card?.locked]);
  const setRef = (el) => {
    ref.current = el;
    card?.setEl?.(el);
  };
  return [setRef, pos];
}

/** Cadre commun des infobulles : statique, flottante, ou « carte » (à épingler, définitions à côté) */
function Frame({ floating, card, setRef, pos, className, style, children }) {
  const cls = `tooltip ${floating ? '' : 'static'} ${card ? 'card' : ''} ${card?.locked ? 'locked' : ''} ${card?.dock ? `dock-${card.dock}` : ''} ${className}`;
  return (
    <div ref={floating ? setRef : null} className={cls} style={floating ? { ...pos, ...style } : undefined}>
      {card ? (
        <>
          <CardChrome card={card} />
          <CardTerms card={card}>{children}</CardTerms>
        </>
      ) : (
        children
      )}
    </div>
  );
}

/** HTML d'infobulle poe2db (déjà nettoyé : div / span / br) rendu en React, termes soulignés */
export function HtmlTerms({ html, className }) {
  const terms = useTerms();
  const root = useMemo(() => {
    if (!html) return null;
    return new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html').body.firstChild;
  }, [html]);
  if (!root) return null;
  let k = 0;
  const conv = (node, skip) => {
    if (node.nodeType === 3) return terms && !skip ? terms.linkify(node.nodeValue, `h${k++}`) : node.nodeValue;
    if (node.nodeType !== 1) return null;
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return <br key={`h${k++}`} />;
    const cls = node.getAttribute('class') || undefined;
    const sk = skip || /\b(itemHeader|itemName|typeLine)\b/.test(cls || '');
    const kids = [...node.childNodes].map((c) => conv(c, sk));
    return tag === 'span' ? <span key={`h${k++}`} className={cls}>{kids}</span> : <div key={`h${k++}`} className={cls}>{kids}</div>;
  };
  return <div className={className}>{[...root.childNodes].map((c) => conv(c, false))}</div>;
}

/** Joyau enchâssé dans une Châsse de l'arbre : son nom, ce qu'il dit, son rayon et les passifs qu'il touche. */
function JoyauEnchasse({ chasse, rayon, objets, graph, build, lang }) {
  const { item, raison } = chasse;
  const d = decrireObjet(objets, item, lang);
  const compte = (genre) => {
    const l = [...rayon.passifs].map((id) => graph.node(id)).filter((n) => genrePassif(n) === genre);
    return [l.filter((n) => build.tree.nodes.includes(n.id)).length, l.length];
  };
  return (
    <div className="tt-joyau">
      <div><b className={`rarete-${RARITY_CLASS[item.rarity]}`}>{d?.nom || item.name}</b>{d && d.nom !== d.base && <span className="muted">, {d.base}</span>}</div>
      {raison ? <div className="perte">{raison}</div> : [...(d?.implicites || []), ...(d?.affixes || [])].flatMap((x) => x.lignes).map((l, i) => <div key={i} className="line"><Lk>{l}</Lk></div>)}
      {rayon && (
        <div className="tt-joyau-rayon">
          <i style={{ background: COULEUR_RAYON[rayon.rayon.id] }} aria-hidden="true" />
          {[['mineurs', 'Talents mineurs'], ['eminents', 'Talents éminents']].map(([g, nom]) => { const [a, n] = compte(g); return `${a} ${nom} attribués sur ${n}`; }).join(', ')} dans son rayon
        </div>
      )}
    </div>
  );
}

/** Ce que les joyaux à rayon du build ajoutent à ce passif. */
function RenfortsJoyaux({ node, rayons, objets, lang }) {
  const genre = genrePassif(node);
  const touches = genre ? (rayons || []).filter((r) => r.passifs.has(node.id)) : [];
  return touches.map((r) => {
    const { lignes, effet } = lignesRenfort(objets, r.item, lang)[genre];
    if (!lignes.length && !effet) return null;
    return (
      <div key={r.slot} className="tt-joyau">
        <div><span className="muted">Dans le rayon du joyau</span> <b className={`rarete-${RARITY_CLASS[r.item.rarity]}`}>{decrireObjet(objets, r.item, lang)?.nom || r.item.name}</b></div>
        {lignes.map((l, i) => <div key={i} className="line"><Lk>{l}</Lk></div>)}
        {effet !== 0 && <div className="line">{Math.abs(effet)} % {effet > 0 ? "d'Augmentation" : 'de Réduction'} d'Effet de ce passif</div>}
      </div>
    );
  });
}

const PASSIVE_HEADER = { normal: 'normal', notable: 'notable', keystone: 'keystone', jewel: 'jewel' };

/**
 * Carte d'un talent, présentée comme en jeu : son nom dans le cadre, ses effets à gauche, son état en gris tout en bas.
 * Au survol, elle s'en tient à ça et à ce qu'un clic changerait ; épinglée, dans une fiche ou sur téléphone, elle dit tout.
 * chasse : Châsse de Joyau ouverte (chassesJoyaux), si ce passif en est une ; rayons : joyaux à rayon du build (moteur).
 */
export function PassiveTooltip({ node, graph, build, mode = 0, x, y, allocated, pathLen, floating = true, card, effet, chasse, rayons, objets, onFiche }) {
  const [ref, pos] = useFloating(x, y, card);
  const { L, lang } = useLang();
  const complet = !floating || !!card?.locked;
  const ascId = graph.ascendancyOf(node, build);
  const asc = ascId ? graph.ascById[ascId] : null;
  const prefix = asc ? 'ascendancypassiveheader' : `${PASSIVE_HEADER[node.type] || 'normal'}passiveheader`;
  const stats = graph.nodeStats(node, build, 'fr');
  const label = graph.nodeLabel(node, build, 'fr');
  const labelOther = graph.nodeLabel(node, build, 'en');
  const typeFr = node.isQuestReward
    ? 'Récompense de quête'
    : { normal: 'Talent', notable: 'Talent éminent', keystone: 'Talent charnière', jewel: 'Châsse de Joyau', ascendancyStart: "Départ d'ascendance" }[node.type];
  const variants = node.isMultipleChoiceVariant && node.variants?.length > 1 ? node.variants : null;
  const chosen = graph.variantOf(node, build);
  const set = allocated ? graph.modeOf(build, node.id) : 0;
  const m = graph.modeFor(node, build, mode);
  const radii = genreChasse(node) === 'arbre' && !chasse?.item ? jewelRadiiShown(graph.tree) : null;
  // passif caché : ce qu'il faut prendre avant lui (la marche complète s'ouvre au clic)
  const cache = useMemo(() => (allocated ? null : graph.raisonCache(build, node.id)), [allocated, graph, build, node]);
  let reveal = null;
  if (node.variantRequirement && !cache) {
    const parent = graph.node(node.variantRequirement.nodeId);
    const v = parent?.variants?.find((x) => x.effectId === node.variantRequirement.effectId);
    if (parent && v) reveal = `Révélé par la variante « ${lang === 'fr' ? v.name : v.nameEn || v.name} » de « ${graph.baseLabel(parent, build, lang)} »`;
  }
  // la dernière ligne, en gris : l'état du talent (mots du jeu) et ce que fait un clic quand ça ne va pas de soi
  let etat = null;
  if (floating && node.type !== 'ascendancyStart') {
    // les Châsses Sénestres viennent des Voix : on ne les attribue pas
    if (chasse) etat = `${allocated ? 'Talent attribué : cliquez' : 'Cliquez'} pour ${chasse.item ? 'voir ce' : 'choisir un'} joyau`;
    else if (allocated) etat = `Talent attribué${node.isAttribute ? " : clic droit pour changer d'attribut" : variants ? ' : clic droit pour changer de variante' : ''}`;
    else if (pathLen != null) {
      const cout = pathLen ? `${pathLen} point${pathLen > 1 ? 's' : ''} pour l'attribuer` : 'gratuit';
      etat = `Talent non attribué : ${cout}${m ? ` à l'${weaponSetLabel(m)}` : ''}`;
    } else etat = `Talent non attribué. ${cache ? 'Cliquez pour voir comment le débloquer' : blockedHint(node, graph, build, mode, asc)}`;
  }
  return (
    <Frame floating={floating} card={card} setRef={ref} pos={pos} className={`tt-talent tt-${node.type === 'keystone' ? 'keystone' : node.type === 'notable' ? 'notable' : 'passive'}`}>
      <Header prefix={prefix} double>
        <span>{label}</span>
      </Header>
      <div className="tt-body">
        {complet && typeFr !== label && <div className="prop">{asc ? `${typeFr}, ${asc.name}` : typeFr}</div>}
        {set > 0 && (
          <div className="prop tt-set" style={{ '--set': WEAPON_SET_COLOR[set] }}>
            <i className="set-dot" aria-hidden="true" /> Attribué à l'{weaponSetLabel(set)} : n'agit que quand cet ensemble est équipé
          </div>
        )}
        {node.isOnlyWeaponSet && !set && <div className="prop">S'attribue seulement avec des Points de Talent d'Ensemble d'armes</div>}
        {stats.length > 0 && (
          <div className="tt-lignes">
            {stats.map((s, i) => <div key={i} className="line"><Lk>{s}</Lk></div>)}
          </div>
        )}
        {node.isAttribute && !build.tree.attributes?.[node.id] && (
          <div className="prop" style={{ marginTop: 4 }}>Choix : <Lk>Force, Dextérité ou Intelligence</Lk></div>
        )}
        {variants && (
          <div className="tt-variants">
            <div className="prop">{chosen ? 'Autres variantes :' : 'Au choix :'}</div>
            {variants
              .filter((v) => v.effectId !== chosen?.effectId)
              .map((v) => (
                <div key={v.effectId} className="tt-variant">
                  <b>{v.name}</b>
                  {(v.stats || []).map((s, i) => (
                    <div key={i} className="line"><Lk>{s}</Lk></div>
                  ))}
                </div>
              ))}
          </div>
        )}
        {chasse?.item && <JoyauEnchasse chasse={chasse} rayon={rayons?.find((r) => r.slot === chasse.slot)} objets={objets} graph={graph} build={build} lang={lang} />}
        {objets && <RenfortsJoyaux node={node} rayons={allocated ? rayons : null} objets={objets} lang={lang} />}
        {radii && (
          <div className="tt-radii">
            <span className="prop">Rayons possibles :</span>
            {radii.map((r) => (
              <span key={r.id} style={{ color: r.color }}>● {r.name}</span>
            ))}
          </div>
        )}
        {effet}
        {node.isQuestReward && node.quest?.name && <div className="prop" style={{ marginTop: 4 }}>Quête : {node.quest.name}</div>}
        {cache && <div className="tt-cache">{cache}</div>}
        {reveal && <div className="prop" style={{ marginTop: 4 }}>{reveal}</div>}
        {node.flavour && <div className="flavour">{node.flavour}</div>}
        {complet && labelOther && labelOther !== label && <div className="en">{L.otherName} : {labelOther}</div>}
        <NonOfficiel maison={[...graph.maisonDe(node, build), ...(variants?.some((v) => v.effectId !== chosen?.effectId && v.maison) ? ['variantes'] : [])]} anglais={node.frManquant} />
        {etat && <div className="tt-etat">{etat}</div>}
        {card?.locked && onFiche && <button className="btn small tt-fiche" onClick={onFiche}>Sa fiche dans le wiki</button>}
      </div>
    </Frame>
  );
}

/** Pourquoi un passif ne peut pas être alloué maintenant */
export function blockedHint(node, graph, build, mode, asc) {
  if (asc && build.ascendancy !== asc.id) return `Appartient à l'ascendance ${asc.name}`;
  if (node.isOnlyWeaponSet && graph.modeFor(node, build, mode) === 0) return "Choisissez un Ensemble d'armes (en haut de l'arbre) pour l'attribuer";
  if (mode > 0 && (node.type === 'keystone' || node.type === 'jewel')) return "Commun à tous les Ensembles d'armes : revenez à « Arbre commun » pour l'attribuer";
  return 'Inaccessible depuis votre arbre actuel';
}

const RARITY_CLASS = { NORMAL: 'normal', MAGIC: 'magic', RARE: 'rare', UNIQUE: 'unique' };
const RARITY_HEADER = { NORMAL: 'white', MAGIC: 'magic', RARE: 'rare', UNIQUE: 'unique' };

/**
 * buildItem : objet équipé dans un build (ses textes anglais sont retrouvés via l'unique / la base d'origine).
 * Les objets venant directement des données (wiki, choix d'un objet) sont déjà dans la bonne langue.
 */
export function ItemTooltip({ item: raw, x, y, floating = true, showEn = false, card, buildItem = false, details = false, effet }) {
  const [ref, pos] = useFloating(x || 0, y || 0, card);
  const { lang, view, raw: data, L } = useLang();
  const lies = useContext(LiesCtx);
  if (!raw) return null;
  // objet 1.0 (structure) : textes refaits depuis les données du jeu, dans la langue choisie
  const d10 = raw.v === 2 && data?.objets ? decrireObjet(data.objets, raw, lang, { lies: lies && buildItem }) : null;
  if (d10) return <ItemTooltip10 lang={lang} d={d10} item={raw} setRef={ref} pos={pos} floating={floating} card={card} showEn={showEn} details={details} L={L} effet={effet} />;
  const item = buildItem && lang === 'en' ? englishItem(raw, view) : raw;
  const rarity = item.rarity || 'NORMAL';
  const double = rarity === 'RARE' || rarity === 'UNIQUE';
  const kind = RARITY_HEADER[rarity];
  const implicits = item.implicitsFr?.length ? item.implicitsFr : item.implicits || [];
  const explicits = item.explicitsFr?.length ? item.explicitsFr : item.explicits || [];
  return (
    <Frame floating={floating} card={card} setRef={ref} pos={pos} className={`tt-${RARITY_CLASS[rarity]}`}>
      <Header prefix={`itemsheader${kind}`} double={double}>
        {double ? (
          <>
            <span>{item.name}</span>
            <span>{item.base}</span>
          </>
        ) : (
          <span>{item.name || item.base}</span>
        )}
      </Header>
      <div className="tt-body">
        {item.classFr && <div className="prop"><Lk>{item.classFr}</Lk></div>}
        {(item.properties || []).map((p, i) => (
          <div key={i} className="prop"><Lk>{p}</Lk></div>
        ))}
        {item.quality ? <div className="prop">{L.quality} : <b>+{item.quality}%</b></div> : null}
        {(item.requirements || []).length > 0 && (
          <>
            <Sep kind={kind} />
            {item.requirements.map((r, i) => (
              <div key={i} className="req">{L.req} : <Lk>{r}</Lk></div>
            ))}
          </>
        )}
        {implicits.length > 0 && <Sep kind={kind} />}
        {implicits.map((m, i) => (
          <div key={i} className="line"><Lk>{m}</Lk></div>
        ))}
        {explicits.length > 0 && <Sep kind={kind} />}
        {explicits.map((m, i) => (
          <div key={i} className="line"><Lk>{m}</Lk></div>
        ))}
        {item.corrupted && <div style={{ color: '#d20000', marginTop: 4 }}>{L.corrupted}</div>}
        {effet}
        {(showEn || item.maison?.includes('nom') || item.maison?.includes('base')) && item.nameEn && item.nameEn !== item.name && <div className="en" style={{ marginTop: 6 }}>{L.otherName} : {item.nameEn}</div>}
        <NonOfficiel maison={item.maison} />
        {!floating ? null : <div className="hint">{RARITY_FR[rarity]}</div>}
      </div>
    </Frame>
  );
}

/** Infobulle d'un objet 1.0 (decrireObjet) : même ordre que le jeu ; details = nom, Palier et étiquettes des affixes */
function ItemTooltip10({ d, item, setRef, pos, floating, card, showEn, details, L, lang, effet }) {
  const rarity = d.rarete || 'NORMAL';
  // un objet rare sans nom ne répète pas celui de sa base
  const double = (rarity === 'RARE' || rarity === 'UNIQUE') && d.nom !== d.base;
  const kind = RARITY_HEADER[rarity];
  const T = d.textes;
  const info = (a) => {
    if (!details || !a.genre || (a.genre !== 'prefixe' && a.genre !== 'suffixe')) return null;
    const modele = a.genre === 'prefixe' ? T.modPrefixe : T.modSuffixe;
    const nom = modele.replace('{0}', a.nom || '?');
    const pal = a.palier ? ` (${T.palier} : ${a.palier}${a.paliers ? ` / ${a.paliers}` : ''})` : '';
    const etq = a.etiquettes?.length ? `, ${a.etiquettes.join(', ')}` : '';
    return <div className="affix-info">{a.profane ? T.modProfane.replace('{0}', nom) : a.fracture ? T.modFissure.replace('{0}', nom) : nom}{pal}{etq}</div>;
  };
  const props = d.proprietes || [];
  return (
    <Frame floating={floating} card={card} setRef={setRef} pos={pos} className={`tt-${RARITY_CLASS[rarity]}`}>
      <Header prefix={`itemsheader${kind}`} double={double}>
        {double ? (
          <>
            <span>{d.nom}</span>
            <span>{d.base}</span>
          </>
        ) : (
          <span>{d.nom || d.base}</span>
        )}
      </Header>
      <div className="tt-body">
        {d.classe && <div className="prop"><Lk>{d.classe}</Lk></div>}
        {props.map((p, i) => (
          <div key={i} className="prop">
            {p.libelle ? (
              <>
                <Lk>{p.libelle}</Lk>: <b>{p.valeur}</b>
              </>
            ) : (
              <Lk>{p.texte}</Lk>
            )}
          </div>
        ))}
        {d.prerequis && (
          <>
            <Sep kind={kind} />
            <div className="req">{T.prerequis} <Lk>{d.prerequis}</Lk></div>
          </>
        )}
        {(d.niveauObjet || d.chasses > 0) && <Sep kind={kind} />}
        {d.niveauObjet ? <div className="prop">{T.niveauObjet}: <b>{d.niveauObjet}</b></div> : null}
        {d.chasses > 0 && (
          <div className="prop">
            {T.chasses}: <b>{d.chasses}</b>
            {d.runesConnues.length ? <span className="en"> ({d.runesConnues.map((r) => r.nom).join(', ')})</span> : null}
          </div>
        )}
        {d.runes.length > 0 && <Sep kind={kind} />}
        {d.runes.map((m, i) => (
          <div key={i} className="line rune-line"><Lk>{m}</Lk></div>
        ))}
        {d.liees.map((m, i) => (
          <div key={`l${i}`} className="line rune-line"><Lk>{`${L.lie} ${m}`}</Lk></div>
        ))}
        {d.instilles.length > 0 && <Sep kind={kind} />}
        {d.instilles.map((m) => <div key={m} className="line rune-line"><Lk>{m}</Lk></div>)}
        {d.implicites.length > 0 && <Sep kind={kind} />}
        {d.implicites.map((a, i) =>
          a.lignes.map((m, j) => (
            <div key={`${i}-${j}`} className="line">
              {details && j === 0 && <div className="affix-info">{T.modImplicite}</div>}
              <Lk>{m}</Lk>
            </div>
          )),
        )}
        {d.affixes.length > 0 && <Sep kind={kind} />}
        {d.affixes.map((a, i) => (
          <div key={i} className={`affix${a.fracture ? ' fractured' : ''}${a.profane ? ' desecrated' : ''}`}>
            {info(a)}
            {a.lignes.map((m, j) => (
              <div key={j} className="line"><Lk>{m}</Lk></div>
            ))}
          </div>
        ))}
        {d.inconnues.length > 0 && (
          <>
            {d.inconnues.map((m, i) => (
              <div key={i} className="line unknown-line">{m}</div>
            ))}
            <div className="unofficial">Lignes non reconnues : gardées telles quelles, sans effet dans les calculs</div>
          </>
        )}
        {d.etats.map((e, i) => (
          <div key={i} style={{ color: '#d20000', marginTop: 4 }}>{e}</div>
        ))}
        {effet}
        {(showEn || d.maison.includes('nom') || d.maison.includes('base')) && item.nameEn && item.nameEn !== item.name && <div className="en" style={{ marginTop: 6 }}>{L.otherName} : {lang === 'en' ? item.name : item.nameEn}</div>}
        <NonOfficiel maison={details && d.affixesMaison ? [...d.maison, 'affixes'] : d.maison} anglais={d.anglais} />
        {!floating ? null : <div className="hint">{RARITY_FR[rarity]}</div>}
      </div>
    </Frame>
  );
}

/** Ligne « libellé : valeur » d'une infobulle de gemme (séparateur selon la langue, comme le jeu) */
function GemProp({ p, lang, className = 'prop' }) {
  if (!p) return null;
  return (
    <div className={className}>
      {p[0]}{lang === 'en' ? ': ' : ' : '}<b><Lk>{p[1]}</Lk></b>
    </div>
  );
}

/** Infobulle structurée (gemmes 1.0, tirée des fichiers du jeu) */
function GemTooltipBody({ t, gem, lang }) {
  return (
    <div className="gem-tt2">
      {t.tags?.length > 0 && <div className="prop tags"><Lk>{t.tags.join(', ')}</Lk></div>}
      {(t.props || []).map((p, i) => <GemProp key={i} p={p} lang={lang} />)}
      {t.requires && <GemProp p={t.requires} lang={lang} className="req" />}
      {t.weapon && <GemProp p={t.weapon} lang={lang} className="req" />}
      {t.description && (
        <>
          <div className="gem-sep" />
          <div className="gdesc"><Lk>{t.description}</Lk></div>
        </>
      )}
      {(t.sets || []).map((s, i) => (
        <div key={i} className="gset">
          {s.title ? <div className="gtitle">{s.title}</div> : <div className="gem-sep" />}
          {s.lines.map((l, j) => <div key={j} className="gline"><Lk>{l}</Lk></div>)}
        </div>
      ))}
      {t.quality?.lines?.length > 0 && (
        <div className="gset">
          <div className="gem-sep" />
          <div className="gqtitle">{t.quality.title}</div>
          {t.quality.lines.map((l, j) => <div key={j} className="gline"><Lk>{l}</Lk></div>)}
        </div>
      )}
      {gem.flavour && <div className="flavour">{gem.flavour}</div>}
    </div>
  );
}

/** Objet d'artisanat : ce qu'il fait, ce qu'il garantit selon l'objet, et ses conditions. donne : [{ sur, effets: [texte] }]. */
export function ArtisanatTooltip({ objet, donne = [], conditions = [] }) {
  const { L } = useLang();
  return (
    <Frame floating={false} className="tt-artisanat">
      <Header prefix="itemsheaderwhite" double={false}><span>{objet.name}</span></Header>
      <div className="tt-body">
        {objet.description.split('\n').map((l, i) => <div key={i} className="desc"><Lk>{l}</Lk></div>)}
        {conditions.map((c, i) => <div key={i} className="prop"><Lk>{c}</Lk></div>)}
        {donne.length > 0 && (
          <>
            <Sep />
            <div className="tt-garantit">
              {donne.map((g, i) => (
                <div key={i}>
                  <div className="prop">{g.sur}</div>
                  {g.effets.map((t, k) => <div key={k} className="line"><Lk>{t}</Lk></div>)}
                </div>
              ))}
            </div>
          </>
        )}
        {objet.nameEn !== objet.name && <div className="en" style={{ marginTop: 6 }}>{L.otherName} : {objet.nameEn}</div>}
        <NonOfficiel maison={objet.maison} anglais={objet.frManquant} />
      </div>
    </Frame>
  );
}

export function GemTooltip({ gem, x, y, floating = true, level, card, effet }) {
  const [ref, pos] = useFloating(x || 0, y || 0, card);
  const { L, lang } = useLang();
  if (!gem) return null;
  return (
    <Frame floating={floating} card={card} setRef={ref} pos={pos} style={{ maxWidth: 480 }} className="tt-gem">
      <Header prefix="itemsheadergem" double={false}>
        <span>{gem.name}{level ? ` (niv. ${level})` : ''}</span>
      </Header>
      <div className="tt-body">
        {gem.tooltip ? (
          <GemTooltipBody t={gem.tooltip} gem={gem} lang={lang} />
        ) : gem.tooltipHtml ? (
          <HtmlTerms className="gem-tt" html={gem.tooltipHtml} />
        ) : (
          <>
            <div className="prop"><Lk>{(gem.tags || []).join(', ')}</Lk></div>
            {gem.description && <div className="desc" style={{ color: 'var(--gem)', marginTop: 6 }}><Lk>{gem.description}</Lk></div>}
          </>
        )}
        {effet}
        {gem.nameEn && gem.nameEn !== gem.name && <div className="en" style={{ marginTop: 6 }}>{L.otherName} : {gem.nameEn}</div>}
        <NonOfficiel maison={gem.maison} anglais={gem.frManquant} />
      </div>
    </Frame>
  );
}
