// data/monde.json : les zones et les Cartes, les mécaniques, les monnaies que l'artisanat n'utilise pas et les textes des classes.
//
//   Acts                 les six actes : texte, ville
//   WorldAreas           chaque zone : nom, niveau, passages vers les autres, Boss (MonsterVarieties), point de passage
//     ├ MapPins          sur la carte du monde : texte d'ambiance, points d'intérêt et ce qu'ils octroient (« <white>{…} »)
//     └ EndgameMaps      les Cartes de fin de jeu ; EndgameMapContent : ce qui peut s'y ajouter
//   Quest ─ QuestStates  les quêtes : nom, étapes, zones (par les points de la carte)
//   CurrencyExchange     ce que la bourse vend dans la ligue en cours ─ CurrencyItems : texte et mode d'emploi
//   Characters           texte des classes
// Les liens que le jeu ne fait pas (récompense -> zone, mécanique -> ce qu'on y gagne) : scripts/data/monde-sources.mjs.
//
// Forme : { actes: [{ id, nom, texte, ville }],
//           zones: [{ id, genre, acte?, nom, texte?, niveau, passage?, ville?, vers?: [ids], boss?: [nom], lieux?: [{ nom, texte? }], sources?: [clés], aide? }],
//           recompenses: [{ zone, passif? | points?, lieu?, faire? }], quetes: [{ id, acte, genre, nom, fin, etapes, zones }],
//           mecaniques: [{ id, famille, nom?, icone?, termes, contenus, zones, sources, monnaies }], contenus: { id: { nom, texte } },
//           monnaies: [{ id, groupe, nom, texte?, usage?, ambiance?, icone, niveaux? }], groupes: { id: nom }, classes: { id: { texte } } }
//   Tous les textes sont { fr, en } ; un texte que le jeu n'a pas traduit est absent en français (ou anglais, pour un nom propre).
import { table } from './jeu/index.mjs';
import { iconUrl, compact } from './items.mjs';
import { retirerBalises, retirerMarquage } from '../../src/core/stat-format.mjs';
import { ANNEXES, BOSS_DE, GENRES_CARTES, HORS_JEU, MECANIQUES, MORCEAUX, NOMS, OBJETS_EN_PLUS, RECOMPENSES, RECOMPENSES_FIN, SOURCES_ZONES, ZONES_EN_PLUS, SANS_BOSS } from './monde-sources.mjs';

const court = (id) => id.split('/').pop();
const propre = (s) => String(s ?? '').replace(/\r/g, '').replace(/\bd\[/g, "d'[").split('\n').map((l) => retirerBalises(retirerMarquage(l.replace(/<white>\{(.*?)\}/g, '$1').replace(/<i>\{(.*?)\}/g, '$1'))).replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
/** Texte provisoire du studio : jamais montré. */
const provisoire = (s) => !s || /\[DNT|^WIP$|^\s*$/.test(s);
/** Un nom : toujours là (l'anglais si le jeu ne l'a pas traduit). */
const nomDe = (en, fr) => ({ fr: propre(provisoire(fr) ? en : fr), en: propre(en) });
/** Une phrase : absente en français si le jeu ne l'a pas traduite. */
const phraseDe = (en, fr) => (provisoire(en) ? null : compact({ fr: provisoire(fr) || fr === en ? null : propre(fr), en: propre(en) }));

export function buildMonde({ glossary, tree, artisanat, socketables, gems, obtention }) {
  const T = (n) => table(n), TF = (n) => table(n, 'French');
  const inconnus = [];
  const aires = T('WorldAreas'), airesFr = TF('WorldAreas');
  const monstres = T('MonsterVarieties'), monstresFr = TF('MonsterVarieties');
  const pins = T('MapPins'), pinsFr = TF('MapPins');
  const parId = new Map(aires.map((a) => [a.Id, a]));
  const pinDe = new Map(pins.map((p) => [p.Id, p]));

  const bossDe = (a) => {
    const vus = new Map();
    for (const i of a.Bosses_MonsterVarietiesKeys) if (!provisoire(monstres[i].Name) && monstres[i].Name !== 'WIP') vus.set(monstres[i].Name.trim(), nomDe(monstres[i].Name, monstresFr[i].Name));
    return [...vus.values()];
  };
  const uniques = (l) => [...new Map(l.map((x) => [x.en, x])).values()];
  const base = (a, texte) => compact({ nom: NOMS[a.Id] ? { ...nomDe(a.Name, airesFr[a._i].Name), fr: NOMS[a.Id] } : nomDe(a.Name, airesFr[a._i].Name), texte, niveau: a.AreaLevel });

  // ---------------------------------------------------------------- Campagne
  const acteDe = (id) => ANNEXES[id] || (HORS_JEU.includes(id) ? null : Number(id.match(/^G([1-6])_(?!WorldMap)/)?.[1]) || null);
  const affichee = (id) => MORCEAUX[id] || id;
  const campagne = aires.filter((a) => acteDe(a.Id));
  for (const a of campagne) if (provisoire(a.Name)) inconnus.push(`zone ${a.Id} sans nom`);
  const groupes = new Map();
  for (const a of campagne) groupes.set(affichee(a.Id), [...(groupes.get(affichee(a.Id)) || []), a]);
  const zones = [];
  /** Points d'intérêt d'une zone : ceux que la carte du monde montre avant de les avoir faits. */
  const lieuxDe = (ids) => {
    const vus = new Map();
    for (const p of pins) {
      const id = ids.find((z) => p.Id.startsWith(`${z}_`) && !groupes.has(p.Id));
      if (!id || provisoire(p.Name) || /(Slain|Done|Opened|Obtained|Active|Earned|Complete)\d?$|compass|Border|_marker|_Conquerors_|_Underground$|Highlight|Reward\d$/i.test(p.Id)) continue;
      const fr = pinsFr[p._i];
      if (vus.has(p.Name) || fr.Name === p.Name) continue; // déjà vu, ou pas encore traduit
      vus.set(p.Name, compact({ nom: nomDe(p.Name, fr.Name), texte: phraseDe(p.FlavourText, fr.FlavourText) }));
    }
    return [...vus.values()];
  };
  for (const [id, l] of groupes) {
    const a = parId.get(id);
    const ids = l.map((x) => x.Id);
    const vers = [...new Set(l.flatMap((x) => x.Connections).map((i) => affichee(aires[i].Id)))].filter((z) => z !== id && groupes.has(z));
    const pin = ids.map((x) => pinDe.get(x)).find((p) => p && !provisoire(p.FlavourText));
    zones.push(compact({
      id,
      genre: 'campagne',
      acte: acteDe(id),
      ...base(a, pin ? phraseDe(pin.FlavourText, pinsFr[pin._i].FlavourText) : null),
      passage: l.some((x) => x.HasWaypoint) || null,
      ville: a.IsTown || null,
      vers,
      boss: uniques([...l, ...(BOSS_DE[id] || []).map((b) => parId.get(b))].flatMap(bossDe)),
      lieux: lieuxDe(ids),
      sources: SOURCES_ZONES[id],
    }));
  }
  // les passages se prennent dans les deux sens
  const parZone = new Map(zones.map((z) => [z.id, z]));
  for (const z of zones) for (const v of z.vers || []) {
    const w = parZone.get(v);
    if (!(w.vers ||= []).includes(z.id)) w.vers.push(z.id);
  }
  const rangZone = (z) => [z.acte, z.ville ? 0 : 1, z.niveau, z.id];
  const comparer = (a, b) => { const x = rangZone(a), y = rangZone(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return x[3].localeCompare(y[3], 'en', { numeric: true }); };
  zones.sort(comparer);

  // ---------------------------------------------------------------- Fin de jeu
  const cartes = T('EndgameMaps'), cartesFr = TF('EndgameMaps');
  const fin = new Map();
  const ajouter = (a, texte, aide, genre) => {
    if (!genre || provisoire(a.Name)) return;
    const z = compact({ id: a.Id.replace(/_$/, ''), genre, ...base(a, texte), boss: SANS_BOSS.includes(a.Id) ? [] : bossDe(a), aide, sources: SOURCES_ZONES[a.Id] });
    // une même Carte existe parfois en plusieurs dispositions : une seule fiche
    const cle = `${genre === 'marchand' || genre === 'tour' ? genre : ''}${z.nom.en}`;
    const deja = fin.get(cle);
    if (!deja) return void fin.set(cle, z);
    deja.boss = uniques([...(deja.boss || []), ...(z.boss || [])]);
    if (!deja.boss.length) delete deja.boss;
    (deja.aussi ||= []).push(z.id);
    if (!deja.texte?.fr && z.texte) deja.texte = z.texte;
  };
  for (const m of cartes) {
    const a = aires[m.WorldArea], f = cartesFr[m._i];
    const genre = GENRES_CARTES.find(([, re]) => re.test(a.Id));
    if (!genre) { inconnus.push(`Carte ${a.Id} (${a.Name}) : genre inconnu`); continue; }
    ajouter(a, phraseDe(m.FlavourText, f.FlavourText), phraseDe(m.SpecialMapHelpText || m.SpecialMapText, f.SpecialMapHelpText || f.SpecialMapText), genre[0]);
  }
  for (const [id, genre] of Object.entries(ZONES_EN_PLUS)) {
    if (!parId.has(id)) { inconnus.push(`zone ${id}`); continue; }
    ajouter(parId.get(id), null, null, genre);
  }
  zones.push(...fin.values());
  const connue = (id) => zones.find((z) => z.id === id || z.aussi?.includes(id));
  for (const id of Object.keys(SOURCES_ZONES)) if (!connue(id)?.sources) inconnus.push(`sources de la zone ${id}`);
  for (const z of zones) for (const s of z.sources || []) if (!obtention.sources[s]) inconnus.push(`source ${s} (${z.id})`);

  // ---------------------------------------------------------------- Récompenses permanentes
  const recompenses = RECOMPENSES.map(({ lieu, faire, ...r }) => {
    if (!connue(r.zone)) inconnus.push(`récompense : zone ${r.zone}`);
    if (r.passif && !tree.nodes[r.passif]?.isQuestReward) inconnus.push(`récompense : passif ${r.passif}`);
    const pin = lieu && pinDe.get(lieu);
    if (lieu && !pin) inconnus.push(`récompense : point ${lieu}`);
    return compact({ ...r, lieu: pin ? nomDe(pin.Name, pinsFr[pin._i].Name) : null, faire: faire ? { fr: faire } : null });
  });
  const donnes = new Set([...RECOMPENSES.map((r) => r.passif), ...RECOMPENSES_FIN.passifs]);
  for (const n of Object.values(tree.nodes)) if (n.isQuestReward && !donnes.has(n.id)) inconnus.push(`passif de quête sans zone : ${n.id} ${n.name}`);

  // ---------------------------------------------------------------- Quêtes
  const etats = T('QuestStates'), etatsFr = TF('QuestStates');
  const quetes = [];
  const quetesFr = TF('Quest');
  T('Quest').forEach((q, i) => {
    if (q.Act < 1 || q.Act > 6 || provisoire(q.Name) || quetesFr[i].Name === q.Name || /Conqueror/i.test(q.Id)) return;
    const siens = etats.filter((s) => s.Quest === i);
    const derniere = siens.find((s) => s.Order === 0 && !provisoire(s.Text));
    if (!derniere) return;
    const fr = (s) => etatsFr[s._i];
    const lieux = new Set();
    for (const s of siens) {
      for (const p of [...s.MapPinsKeys, s.MapPinsKey].filter((x) => x != null)) for (const z of pins[p].WorldAreasKeys) lieux.add(affichee(aires[z].Id));
      for (const z of s.WorldArea) lieux.add(affichee(aires[z].Id));
    }
    const finir = (t) => propre(t).replace(/^(Quête terminée|Quest Complete)\s*[-—–]\s*/i, '');
    quetes.push(compact({
      id: q.Id,
      acte: q.Act,
      genre: q.Type === 0 ? 'principale' : 'secondaire',
      nom: nomDe(q.Name, quetesFr[i].Name),
      fin: { fr: finir(fr(derniere).Text), en: finir(derniere.Text) },
      zones: [...lieux].filter((z) => parZone.has(z)),
    }));
  });

  // ---------------------------------------------------------------- Mécaniques
  const contenus = {};
  const contenusJeu = T('EndgameMapContent'), contenusFr = TF('EndgameMapContent');
  const contenu = (id) => {
    const c = contenusJeu.find((x) => x.Id === id);
    if (!c) return void inconnus.push(`contenu de Carte ${id}`);
    contenus[id] ||= compact({ nom: nomDe(c.Name, contenusFr[c._i].Name), texte: phraseDe(c.Description, contenusFr[c._i].Description) });
  };
  for (const m of MECANIQUES) {
    for (const k of m.termes) if (!glossary.entries[k]) inconnus.push(`${m.id} : terme ${k}`);
    for (const c of m.contenus) contenu(c);
    for (const z of m.zones || []) if (!connue(z)) inconnus.push(`${m.id} : zone ${z}`);
    for (const s of m.sources) if (!obtention.sources[s]) inconnus.push(`${m.id} : source ${s}`);
  }

  // ---------------------------------------------------------------- Monnaies
  const B = T('BaseItemTypes'), BF = TF('BaseItemTypes');
  const visuels = T('ItemVisualIdentity'), ambiances = T('FlavourText'), ambiancesFr = TF('FlavourText');
  const objets = new Map(T('CurrencyItems').map((c, i) => [c.BaseItemType, [c, TF('CurrencyItems')[i]]]));
  const rayons = T('CurrencyExchangeCategories'), rayonsFr = TF('CurrencyExchangeCategories');
  const connus = new Set([...artisanat.objets.map((o) => o.id), ...socketables.augmentations.map((o) => court(o.id)), ...gems.map((g) => court(g.id))]);
  const monnaies = [], groupesMonnaie = {};
  const monnaie = (i, groupe) => {
    const b = B[i], id = court(b.Id);
    if (connus.has(id) || provisoire(b.Name)) return;
    const [c, cf] = objets.get(i) || [{}, {}];
    const texte = phraseDe(c.Description, cf.Description);
    let usage = phraseDe(c.Directions, cf.Directions);
    if (texte && /^Effectuez un clic droit/.test(usage?.fr || '')) usage = null; // le geste habituel : le texte suffit
    const f = b.FlavourText;
    monnaies.push(compact({ id, groupe, nom: nomDe(b.Name, BF[i].Name), texte, usage, ambiance: f == null ? null : phraseDe(ambiances[f].Text, ambiancesFr[f].Text), icone: iconUrl(visuels[b.ItemVisualIdentity]?.DDSFile), niveau: b.DropLevel > 1 ? b.DropLevel : null }));
    connus.add(id);
  };
  /** Le rayon de la bourse où l'on range l'objet : le plus parlant des deux. */
  const DETAILLES = new Set(['Shards', 'FragmentsUltimatum', 'FragmentsVaultKey', 'Conquerors']);
  for (const e of T('CurrencyExchange')) {
    if (!e.EnabledInChallengeLeague || rayons[e.SubCategory].Id === 'LineageSupports') continue;
    const r = DETAILLES.has(rayons[e.SubCategory].Id) ? e.SubCategory : e.Category;
    groupesMonnaie[rayons[r].Id] = nomDe(rayons[r].Name, rayonsFr[r].Name);
    monnaie(e.Item, rayons[r].Id);
  }
  for (const [groupe, l] of Object.entries(OBJETS_EN_PLUS)) for (const fin of l) {
    const i = B.findIndex((b) => b.Id === `Metadata/Items/${fin}`);
    if (i < 0) inconnus.push(`objet ${fin}`);
    else monnaie(i, groupe);
  }
  // la même monnaie en vingt niveaux (gemmes brutes, Flux) : une seule fiche ; idem pour les Pierres de téléportation
  const reunies = [];
  const familles = new Map();
  for (const m of monnaies) {
    const k = m.nom.en.match(/^(.*) \((?:Level) (\d+)\)$/);
    if (!k) { reunies.push(m); continue; }
    const fam = familles.get(k[1]);
    if (fam) { fam.niveaux[1] = Math.max(fam.niveaux[1], Number(k[2])); fam.niveaux[0] = Math.min(fam.niveaux[0], Number(k[2])); fam.dernier = m; continue; }
    const f = { ...m, id: m.id.replace(/(Level)?\d+$/, ''), nom: { fr: m.nom.fr.replace(/ \(Niveau \d+\)$/, ''), en: k[1] }, niveaux: [Number(k[2]), Number(k[2])] };
    familles.set(k[1], f);
    reunies.push(f);
  }
  for (const f of familles.values()) if (f.dernier) {
    // le texte du dernier niveau dit tout (« crée une gemme, ou fait passer une gemme existante au niveau 20 »)
    f.texte = Object.fromEntries(Object.entries(f.dernier.texte || {}).map(([l, t]) => [l, t.replace(/(niveau|level) \d+/i, (_, mot) => (l === 'fr' ? `${mot} indiqué` : `the listed ${mot}`))]));
    f.icone = f.dernier.icone;
    delete f.dernier;
    delete f.niveau;
  }
  const pierre = B.findIndex((b) => b.Id === 'Metadata/Items/Maps/MapKeyTier15');
  reunies.push({ id: 'Waystone', groupe: 'cartes', nom: nomDe(B[pierre].Name.replace(/ \(.*/, ''), BF[pierre].Name.replace(/ \(.*/, '')), icone: iconUrl(visuels[B[pierre].ItemVisualIdentity]?.DDSFile), paliers: [1, 16] });
  const ids = new Set([...reunies.map((m) => m.id), ...artisanat.objets.map((o) => o.id)]);
  for (const m of MECANIQUES) for (const x of m.monnaies || []) if (!ids.has(x)) inconnus.push(`${m.id} : monnaie ${x}`);
  const icones = new Map([...artisanat.objets, ...reunies].map((x) => [x.id, x.icone]));
  for (const m of MECANIQUES) if (m.image && !icones.has(m.image)) inconnus.push(`${m.id} : image ${m.image}`);
  const utiles = new Set(reunies.map((m) => m.groupe));

  // ---------------------------------------------------------------- Classes et actes
  const classes = {};
  const persos = T('Characters'), persosFr = TF('Characters');
  for (const c of tree.classes) {
    const i = persos.findIndex((p) => p.Name === c.nameEn);
    if (i < 0) inconnus.push(`classe ${c.nameEn}`);
    else classes[c.id] = { texte: phraseDe(persos[i].Description, persosFr[i].Description) };
  }
  const romains = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  const actes = T('Acts').filter((a) => a.ActNumber >= 1 && a.ActNumber <= 6).map((a) => ({
    id: a.ActNumber, nom: { fr: `Acte ${romains[a.ActNumber - 1]}`, en: `Act ${romains[a.ActNumber - 1]}` }, texte: phraseDe(a.Description, TF('Acts')[a._i].Description), ville: aires[a.WorldAreaTown].Id,
  }));
  for (const a of actes) if (!parZone.has(a.ville)) inconnus.push(`ville de l'acte ${a.id}`);

  return {
    actes, zones, recompenses, finDeJeu: RECOMPENSES_FIN, quetes,
    mecaniques: MECANIQUES.map(({ image, ...m }) => compact({ ...m, icone: icones.get(image || m.monnaies?.[0]) })), contenus,
    groupes: Object.fromEntries(Object.entries(groupesMonnaie).filter(([k]) => utiles.has(k))), monnaies: reunies, classes,
    _bilan: { inconnus },
  };
}
