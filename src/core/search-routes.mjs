// Routes de recherche dans les données du jeu (passifs, gemmes, objets) et du glossaire officiel,
// utilisées par Claude (MCP). Partagées entre le serveur local (Express) et la version en ligne,
// où elles tournent dans le navigateur. Même format que src/core/build-routes.mjs.
import { norm, matchScore } from './text.mjs';
import { resolveNode, resolveGem, resolveClass, resolveSlot } from './ops.mjs';
import { canSupport, enchassables } from './gems-logic.mjs';
import { trouverBase, paliersBase, augmentationsPossibles, effetRune, emplacementDeBase, reglesChasses, texteLie } from './items-model.mjs';
import { affixesPossibles, nomAccorde, DOMAINES } from './items-logic.mjs';
import { CLASSE_JOYAU, estSlotJoyau } from './joyaux.mjs';
import { obtention, obtentionTexte } from './obtention.mjs';
import { ameliorationTexte } from './ameliorations.mjs';
import { ameliorerTexte, usageDe } from './ameliorer-objet.mjs';
import { CATEGORIES, espritMonstre, gemmeAMonstre, monstresPour } from './monstres.mjs';

/**
 * Affixes possibles sur une base (avec Palier, nom accordé, niveau, étiquettes) ou Augmentations qu'on peut y
 * enchâsser (avec leur effet sur cette base).
 */
function searchItemParts(data, { kind, q, base: ref, genre, niveau, limit }) {
  const o = data.objets;
  if (!o) throw new Error("Données d'objets 1.0 absentes.");
  const base = trouverBase(o, ref);
  if (!base) throw new Error(`Indiquez la base de l'objet (nom FR ou EN) : « ${ref || ''} » est inconnue.`);
  if (kind === 'rune') {
    const regles = reglesChasses(o, { baseId: base.id, implicites: (base.implicites || []).map((id) => ({ id })) });
    return augmentationsPossibles(o, base, { regles })
      .map((a) => [a, effetRune(o, a, regles)])
      .map(([a, e]) => [q ? matchScore(q, a.nom.fr, a.nom.en, ...(e.texte.fr || []), ...(e.texte.en || [])) : 1, a, e])
      .filter(([s]) => s > 0)
      .sort((x, y) => y[0] - x[0] || (x[1].niveau || 0) - (y[1].niveau || 0))
      .slice(0, limit)
      .map(([, a, e]) => ({ id: a.id, nom: a.nom.fr, type: a.type, niveauRequis: a.niveau || 1, commentObtenir: obtentionTexte(data, 'augmentations', a.id), effet: e.texte.fr, ...(texteLie(o, a, regles) ? { effetLie: texteLie(o, a, regles) } : {}), ...nonOfficiel([...(a.maison || []), ...(e.maison || [])]) }));
  }
  const genres = genre ? [genre] : ['prefixe', 'suffixe'];
  const pal = paliersBase(o, base);
  const liste = [
    ...affixesPossibles(base, o.modsListe, { genres, niveau: niveau || undefined }),
    ...(genre === 'corruption' ? [] : affixesPossibles(base, o.modsListe, { genres, niveau: niveau || undefined, domaine: DOMAINES.profane }).map((m) => ({ ...m, _profane: true }))),
  ];
  return liste
    .map((m) => [q ? matchScore(q, ...(m.texte?.fr || []), ...(m.texte?.en || []), m.nom?.en || '', nomAccorde(m.nom?.fr || '', base.genre), ...(m.etiquettes || [])) : 1, m])
    .filter(([s]) => s > 0)
    .sort((x, y) => y[0] - x[0] || (x[1].genre > y[1].genre ? 1 : x[1].genre < y[1].genre ? -1 : 0) || (pal.get(x[1].id)?.palier ?? 0) - (pal.get(y[1].id)?.palier ?? 0))
    .slice(0, limit)
    .map(([, m]) => ({
      id: m.id,
      genre: m._profane ? `${m.genre} profané` : m.genre,
      nom: m.nom ? nomAccorde(m.nom.fr, base.genre) : null,
      palier: pal.get(m.id) ? `${pal.get(m.id).palier} sur ${pal.get(m.id).nombre}` : null,
      niveau: m.niveau,
      texte: m.texte?.fr,
      etiquettes: (m.etiquettes || []).map((e) => o.etiquettes[e]?.fr || e),
      ...nonOfficiel(m.maison),
    }));
}

/** Objets d'artisanat : ce qu'ils font, comment on les obtient, et ce que donnent trois exemplaires. */
/** Le premier résultat porte-t-il exactement le nom cherché ? Lui seul reçoit alors sa fiche complète (longue). */
const estCherche = (q, i, ...noms) => i === 0 && !!q && noms.some((n) => n && norm(n) === norm(q));

function searchArtisanat(data, q, limit) {
  return data.objets.artisanatListe
    .map((a) => [q ? matchScore(q, a.nom.fr, a.nom.en || '', a.texte.fr) : 1, a])
    .filter(([s]) => s > 0)
    .sort((x, y) => y[0] - x[0])
    .slice(0, limit)
    .map(([, a], i) => {
      const sert = obtention(data, 'artisanat', a.id)?.sert;
      const usage = estCherche(q, i, a.nom.fr, a.nom.en) && usageDe(a);
      return {
        id: a.id,
        nom: a.nom.fr,
        nomAnglais: a.nom.en,
        effet: a.texte.fr,
        commentObtenir: obtentionTexte(data, 'artisanat', a.id),
        ...(usage ? { bienLUtiliser: { sur: usage.sur, combienDeFois: `${usage.fois}. ${usage.pourquoi}`, refuseSi: usage.refus, conseils: usage.conseils } } : {}),
        ...(sert ? { troisExemplairesDonnent: sert === 'hasard' ? 'un autre au hasard, du même genre' : sert.nom } : {}),
        ...nonOfficiel(a.maison),
      };
    });
}

/** Châsses, Qualité, niveau, ordre des orbes et refus d'une base ou d'un Unique. */
function artisanatTexte(data, kind, id) {
  const o = data.objets;
  const base = o.bases.get(kind === 'base' ? id : o.uniques.get(id)?.base);
  return base && ameliorerTexte(data, base, { unique: kind === 'base' ? null : id });
}

/** Parties d'un texte traduites par le projet (le jeu les affiche en anglais), pour que Claude puisse le dire. */
const nonOfficiel = (maison) => (maison?.length ? { traductionNonOfficielle: [...new Set(maison)] } : {});

/** Classe d'une gemme : ses classes, ou les familles de l'Artisanat de gemmes (soutiens compris). */
const gemOfClass = (g, classId) => (g.classes || ['common']).includes(classId) || (g.families || []).some((f) => f.classId === classId);

/** Fiche d'une gemme pour Claude : textes français, sans les doublons anglais ni les détails d'affichage. */
export function gemSheet(g, data) {
  const { tooltip, tooltipEn, icon, iconUrl, tagsEn, descriptionEn, flavourEn, tagIds, maison, ...rest } = g;
  return {
    ...rest,
    ...nonOfficiel(maison),
    infobulle: tooltip,
    obtention: gemmeAMonstre(g.id)?.appel === g.id ? 'une gemme de capture devient celle-ci avec son monstre' : OBTENTION[g.obtention] || g.obtention,
    commentObtenir: obtentionTexte(data, 'gemmes', g.id),
    familles: (g.families || []).map((f) => `${f.name}${f.classId ? ` (${f.classId})` : ''}`),
  };
}
/** Monstres que cette gemme peut capturer, pour Claude : ceux dont le nom, la Catégorie ou l'endroit répond à q. */
function monstresCapturables(data, gemId, q, limite) {
  const tous = monstresPour(data, gemId);
  const lieux = (m) => (m.lieux || []).map((l) => l.fr);
  const vus = tous
    .map((m) => [q ? matchScore(q, m.nom.fr, m.nom.en, `${CATEGORIES[m.categorie]?.fr} ${lieux(m).join(' ')}`) : 1, m])
    .filter(([sc]) => sc > 0)
    .sort((a, b) => b[0] - a[0] || (b[1].conseille ? 1 : 0) - (a[1].conseille ? 1 : 0));
  return {
    nombreDeMonstres: tous.length,
    monstres: vus.slice(0, Math.min(200, limite)).map(([, m]) => {
      const e = espritMonstre(m, gemId);
      return { nom: m.nom.fr, nomEn: m.nom.en, categorie: CATEGORIES[m.categorie]?.fr, esprit: e.pourcent ? `${e.valeur} % de l'Esprit` : e.valeur, lieux: lieux(m) };
    }),
  };
}

const OBTENTION = {
  taillable: 'à graver avec une gemme brute',
  lignage: 'soutien de Lignage (trouvé en jeu)',
  ascendance: 'conférée par une ascendance',
  objet: 'conférée par un objet',
  kalguurienne: 'gemme kalguurienne (ne se grave pas : récompense des Vestiges de Vérisium)',
  indisponible: 'ne se grave plus (retirée du jeu ou obtention inconnue)',
};

/** Particularités 1.0 d'un passif, pour Claude : quête, Ensemble d'armes, variantes, nœud caché. */
function passiveFlags(g, b, n) {
  const out = {};
  if (n.isQuestReward) out.recompenseDeQuete = n.quest?.name || true;
  if (n.isOnlyWeaponSet) out.seulementEnsembleDArmes = true;
  const set = g.modeOf(b, n.id);
  if (set) out.ensembleDArmes = set;
  if (n.variants?.length) {
    const chosen = g.variantOf(n, b);
    out.variantes = n.variants.map((v, i) => ({ numero: i + 1, effectId: v.effectId, name: v.name, nameEn: v.nameEn, stats: v.stats }));
    if (chosen) out.varianteChoisie = chosen.effectId;
  }
  if (n.variantRequirement) {
    const parent = g.node(n.variantRequirement.nodeId);
    const v = parent?.variants?.find((x) => x.effectId === n.variantRequirement.effectId);
    out.revelePar = { noeud: n.variantRequirement.nodeId, nom: parent ? g.baseLabel(parent, b) : null, variante: v?.name ?? null };
    out.revele = g.isRevealed(n, b);
  }
  Object.assign(out, nonOfficiel(g.maisonDe(n, b)));
  return out;
}

/** Passif caché (« La Voie invisible » de l'Oracle, paires de passifs…) : ce qu'il faut prendre avant, dans l'ordre. */
function passifCache(g, b, n) {
  const marche = g.marcheASuivre(b, n.id, { mode: g.modeFor(n, b, n.isOnlyWeaponSet ? 1 : 0) });
  if (!marche) return {};
  return {
    passifCache: {
      explication: g.raisonCache(b, n.id),
      ...(marche.points ? { pointsDePassif: marche.points.passif, pointsDAscendance: marche.points.ascendance } : {}),
      etapes: marche.etapes.map((e) => (e.genre === 'ascendance'
        ? { choisirAscendance: g.ascById[e.ascendance].name }
        : { [e.genre === 'variante' ? 'choisirVarianteDe' : 'attribuer']: g.nodeLabel(g.node(e.id), b), id: e.id, ...(e.effectId ? { variante: e.effectId } : {}), ...(e.chemin ? { chemin: e.chemin.map((id) => g.nodeLabel(g.node(id), b)) } : {}) })),
    },
  };
}

export function searchRoutes({ store, data, glossary }) {
  const query = (req) => req.query || {};
  return [
    // ---------- Glossaire officiel (mots soulignés dans l'interface)
    ['get', '/api/glossary', (req) => (query(req).q ? glossary.search(String(query(req).q), Number(query(req).limit) || 15) : { nombre: glossary.count, termes: glossary.titles() })],
    ['post', '/api/glossary/check', (req) => glossary.check(req.body?.text || '')],

    // ---------- Recherche
    ['get', '/api/search/passives', (req) => {
      const qs = query(req);
      const q = String(qs.q || '');
      const type = String(qs.type || 'any');
      const limit = Math.min(200, Number(qs.limit) || 25);
      const b = qs.build ? store.resolve(qs.build) : store.resolve(null);
      const g = data.graph;
      const dist = g.distances(b);
      const alloc = new Set(b.tree.nodes);
      const res = [];
      for (const n of Object.values(g.nodes)) {
        if (n.type === 'image' || n.type === 'classStart' || n.type === 'ascendancyStart') continue;
        if (type !== 'any' && n.type !== type) continue;
        const asc = g.ascendancyOf(n, b);
        if (qs.ascendancy === 'only' && !asc) continue;
        if (qs.ascendancy === 'none' && asc) continue;
        if (asc && qs.ascendancy !== 'all' && asc !== b.ascendancy && qs.ascendancy !== 'only') continue;
        // textes propres à la classe du build (nœuds commutables) et des variantes
        const label = g.nodeLabel(n, b, 'fr');
        const labelEn = g.nodeLabel(n, b, 'en');
        const stats = g.nodeStats(n, b, 'fr');
        const statsEn = g.nodeStats(n, b, 'en');
        const extra = (n.variants || []).flatMap((v) => [v.name, v.nameEn, ...(v.stats || []), ...(v.statsEn || [])]);
        const s = q ? matchScore(q, label, labelEn, stats.join(' '), statsEn.join(' '), n.name, n.nameEn, extra.join(' ')) : 1;
        if (!s) continue;
        const bonus = n.type === 'keystone' ? 3 : n.type === 'notable' ? 2 : 0;
        res.push([s + bonus, n, { label, labelEn, stats, statsEn, asc }]);
      }
      res.sort((a, b2) => b2[0] - a[0] || (dist.get(a[1].id) ?? 999) - (dist.get(b2[1].id) ?? 999));
      return res.slice(0, limit).map(([, n, v]) => ({
        id: n.id, name: v.label, nameEn: v.labelEn, type: n.type, ascendancy: v.asc || null,
        stats: v.stats, statsEn: v.statsEn,
        ...passiveFlags(g, b, n),
        allocated: alloc.has(n.id),
        pointsToReach: alloc.has(n.id) ? 0 : dist.get(n.id) ?? null,
      }));
    }],
    ['get', '/api/passives/:ref', (req) => {
      const b = store.resolve(query(req).build || null);
      const g = data.graph;
      const n = resolveNode(data, b, req.params.ref, 'any');
      const path = g.findPath(b, n.id, g.modeFor(n, b, n.isOnlyWeaponSet ? 1 : 0));
      const { classOptions, overlay, icon, maison, ...rest } = n;
      return {
        ...rest,
        // nom et effets pour la classe du build (nœud commutable) ; options des autres classes à part
        name: g.nodeLabel(n, b, 'fr'),
        nameEn: g.nodeLabel(n, b, 'en'),
        stats: g.nodeStats(n, b, 'fr'),
        statsEn: g.nodeStats(n, b, 'en'),
        ascendancy: g.ascendancyOf(n, b),
        ...(classOptions ? { effetsSelonLaClasse: Object.fromEntries(Object.entries(classOptions).filter(([, o]) => o.stats).map(([k, o]) => [k, { name: o.name, stats: o.stats }])) } : {}),
        ...passiveFlags(g, b, n),
        allocated: b.tree.nodes.includes(n.id),
        pathFromTree: path ? path.map((id) => ({ id, name: g.nodeLabel(g.node(id), b) })) : null,
        ...(path ? {} : passifCache(g, b, n)),
        ...(data.objets?.instillables.has(n.id) ? { instillerSurUneAmulette: data.objets.instillables.get(n.id).emotions.map((e) => e.nom.fr) } : {}),
        neighbors: n.links.map((id) => ({ id, name: g.node(id) ? g.nodeLabel(g.node(id), b) : null, type: g.node(id)?.type })),
      };
    }],
    ['get', '/api/search/gems', (req) => {
      const qs = query(req);
      const q = String(qs.q || '');
      const kind = String(qs.kind || 'any');
      const limit = Math.min(200, Number(qs.limit) || 25);
      const tag = qs.tag ? norm(qs.tag) : null;
      let classId = null;
      if (qs.class) classId = /^(commune?s?|common)$/i.test(qs.class) ? 'common' : resolveClass(data, qs.class).cls.id;
      const all = /^(1|true|oui)$/i.test(String(qs.all || ''));
      return data.gems
        .filter((g) => all || g.obtention !== 'indisponible')
        .filter((g) => !classId || (classId === 'common' ? (g.classes || ['common']).includes('common') : gemOfClass(g, classId)))
        .filter((g) => kind === 'any' || g.kind === kind || (kind === 'skill' && ['skill', 'spirit', 'meta'].includes(g.kind)) || (kind === 'support' && g.kind === 'lineage'))
        .filter((g) => !tag || g.tags.some((t) => norm(t) === tag) || g.tagsEn.some((t) => norm(t) === tag))
        .map((g) => [q ? matchScore(q, g.name, g.nameEn, g.tags.join(' '), g.tagsEn.join(' '), g.description || '', g.descriptionEn || '') : 1, g])
        .filter(([s]) => s > 0)
        .sort((a, b) => b[0] - a[0])
        .slice(0, limit)
        .map(([, g]) => ({
          id: g.id,
          name: g.name,
          nameEn: g.nameEn,
          kind: g.kind,
          categorie: g.category,
          classes: g.classes,
          familles: (g.families || []).map((f) => f.name),
          ...(g.supportCategories?.length ? { categoriesDeSoutien: g.supportCategories.map((c) => c.name) } : {}),
          palier: g.tier,
          obtention: OBTENTION[g.obtention] || g.obtention,
          ...nonOfficiel(g.maison),
          ...(g.spirit ? { esprit: g.spirit } : {}),
          ...(g.kalguuran ? { kalguurienne: true } : {}),
          tags: g.tags,
          color: g.color,
          description: g.description || g.descriptionEn,
        }));
    }],
    ['get', '/api/gems/:ref', async (req) => (await data.chargerObtention?.(), gemSheet(resolveGem(data, decodeURIComponent(req.params.ref)), data))],
    ['get', '/api/gems/:ref/supports', (req) => {
      const qs = query(req);
      const active = resolveGem(data, decodeURIComponent(req.params.ref));
      const q = String(qs.q || '');
      const maxTier = qs.maxTier !== undefined ? Number(qs.maxTier) : null;
      const list = data.gems
        .filter((g) => (g.kind === 'support' || g.kind === 'lineage') && g.obtention !== 'indisponible' && !active.cannotBeSupported && !active.ordreDe && canSupport(g, active))
        .filter((g) => maxTier === null || (g.tier ?? 0) <= maxTier)
        .map((g) => [q ? matchScore(q, g.name, g.nameEn, g.tags.join(' '), g.description || '', g.descriptionEn || '') : 1, g])
        .filter(([sc]) => sc > 0)
        .sort((a, b) => b[0] - a[0] || (a[1].tier ?? 0) - (b[1].tier ?? 0))
        .slice(0, Math.min(200, Number(qs.limit) || 60))
        .map(([, g]) => ({
          id: g.id,
          name: g.name,
          nameEn: g.nameEn,
          kind: g.kind,
          tier: g.tier,
          color: g.color,
          categories: (g.supportCategories || []).map((c) => c.name),
          ...nonOfficiel(g.maison),
          ...(g.weaponRestrictionsFr ? { armes: g.weaponRestrictionsFr } : {}),
          description: g.description || g.descriptionEn,
        }));
      return {
        aptitude: { id: active.id, name: active.name, nameEn: active.nameEn, types: active.skillTypes, typesDesCreatures: active.minionSkillTypes?.length ? active.minionSkillTypes : undefined },
        compatibles: list,
        ...(active.enchasse ? { aptitudesAEnchasser: enchassables(active, data.gems).map((g) => ({ id: g.id, name: g.name, nameEn: g.nameEn })) } : {}),
        ...(gemmeAMonstre(active.id) ? monstresCapturables(data, active.id, q, Number(qs.limit) || 40) : {}),
        ...(active.ordreDe ? { note: `Cet ordre n'a pas d'emplacement : il prend les soutiens de « ${data.gemsById.get(active.ordreDe)?.name} ».` } : active.cannotBeSupported ? { note: "Le jeu n'accepte aucun soutien sur cette aptitude." } : {}),
      };
    }],
    ['get', '/api/search/items', async (req) => {
      await data.chargerObtention?.();
      const qs = query(req);
      const q = String(qs.q || '');
      const kind = String(qs.kind || 'unique');
      // emplacement : identifiant (« Ring 3 ») ou nom français (« Bague 3 », « charme 5 »)
      // « joyau » ou une Châsse (« Jewel 1234 ») : tous les joyaux
      const joyau = qs.slot && (/^(joyaux?|jewels?|ch[aâ]sse.*)$/i.test(qs.slot) || estSlotJoyau(String(qs.slot)));
      const slot = qs.slot && !joyau ? emplacementDeBase(resolveSlot(String(qs.slot))) : null;
      const cls = qs.class ? norm(qs.class) : null;
      const limit = Math.min(200, Number(qs.limit) || 25);
      if (kind === 'affixe' || kind === 'rune') return searchItemParts(data, { kind, q, base: qs.base, genre: qs.genre, niveau: Number(qs.level) || null, limit });
      if (kind === 'artisanat') return searchArtisanat(data, q, limit);
      const list = kind === 'base' ? data.items.bases : data.items.uniques;
      return list
        .filter((it) => !joyau || it.itemClass === CLASSE_JOYAU)
        .filter((it) => !slot || it.slots.map(emplacementDeBase).includes(slot))
        .filter((it) => !cls || [it.itemClass, it.classFr, it.classEn, it.classPluralFr, it.classPluralEn].some((c) => c && norm(c) === cls))
        .map((it) => [q ? matchScore(q, it.name, it.nameEn, it.base || '', it.classFr, ...(it.explicits || []), ...(it.implicits || [])) : 1, it])
        .filter(([s]) => s > 0)
        .sort((a, b) => b[0] - a[0] || (a[1].level || 0) - (b[1].level || 0))
        .slice(0, limit)
        .map(([, it], i) => ({
          id: it.id,
          nom: it.name,
          nomAnglais: it.nameEn,
          ...(it.base ? { base: it.base } : {}),
          classe: it.classFr,
          niveauRequis: it.level,
          emplacements: it.slots,
          ...(it.properties?.length ? { proprietes: it.properties } : {}),
          ...(it.implicits?.length ? { implicites: it.implicits } : {}),
          ...(it.explicits?.length ? { modificateurs: it.explicits } : {}),
          ...(it.variantes ? { variantes: it.variantes } : {}),
          commentObtenir: obtentionTexte(data, kind === 'base' ? 'bases' : 'uniques', it.id),
          ...(kind !== 'base' && ameliorationTexte(data.objets, it.id).length ? { commentAmeliorer: ameliorationTexte(data.objets, it.id) } : {}),
          ...(estCherche(q, i, it.name, it.nameEn) ? { artisanatDeCetObjet: artisanatTexte(data, kind, it.id) } : {}),
          ...nonOfficiel(it.maison),
        }));
    }],
  ];
}
