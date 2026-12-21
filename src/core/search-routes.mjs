// Routes de recherche dans les données du jeu (passifs, gemmes, objets) et du glossaire officiel,
// utilisées par Claude (MCP). Partagées entre le serveur local (Express) et la version en ligne,
// où elles tournent dans le navigateur. Même format que src/core/build-routes.mjs.
import { norm, matchScore } from './text.mjs';
import { resolveNode, resolveGem, resolveClass } from './ops.mjs';
import { canSupport } from './gems-logic.mjs';

/** Classe d'une gemme : ses classes, ou les familles de l'Artisanat de gemmes (soutiens compris). */
const gemOfClass = (g, classId) => (g.classes || ['common']).includes(classId) || (g.families || []).some((f) => f.classId === classId);

/** Fiche d'une gemme pour Claude : textes français, sans les doublons anglais ni les détails d'affichage. */
export function gemSheet(g) {
  const { tooltip, tooltipEn, icon, iconUrl, tagsEn, descriptionEn, flavourEn, tagIds, ...rest } = g;
  return {
    ...rest,
    infobulle: tooltip,
    obtention: OBTENTION[g.obtention] || g.obtention,
    familles: (g.families || []).map((f) => `${f.name}${f.classId ? ` (${f.classId})` : ''}`),
  };
}
const OBTENTION = {
  taillable: 'taillable (Artisanat de gemmes)',
  lignage: 'soutien de Lignage (trouvé en jeu)',
  ascendance: 'conférée par une ascendance',
  objet: 'conférée par un objet',
  kalguurienne: 'gemme kalguurienne (ne se taille pas ; obtention en 1.0 à confirmer)',
  indisponible: 'ne se taille plus (retirée du jeu ou obtention inconnue)',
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
  if (n.frManquant) out.texteAnglaisSeulement = true;
  return out;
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
      const { classOptions, overlay, icon, ...rest } = n;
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
          ...(g.spirit ? { esprit: g.spirit } : {}),
          ...(g.kalguuran ? { kalguurienne: true } : {}),
          tags: g.tags,
          color: g.color,
          description: g.description || g.descriptionEn,
        }));
    }],
    ['get', '/api/gems/:ref', (req) => gemSheet(resolveGem(data, decodeURIComponent(req.params.ref)))],
    ['get', '/api/gems/:ref/supports', (req) => {
      const qs = query(req);
      const active = resolveGem(data, decodeURIComponent(req.params.ref));
      const q = String(qs.q || '');
      const maxTier = qs.maxTier !== undefined ? Number(qs.maxTier) : null;
      const list = data.gems
        .filter((g) => (g.kind === 'support' || g.kind === 'lineage') && g.obtention !== 'indisponible' && canSupport(g, active))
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
          ...(g.weaponRestrictionsFr ? { armes: g.weaponRestrictionsFr } : {}),
          description: g.description || g.descriptionEn,
        }));
      return {
        aptitude: { id: active.id, name: active.name, nameEn: active.nameEn, types: active.skillTypes, typesDesCreatures: active.minionSkillTypes?.length ? active.minionSkillTypes : undefined },
        compatibles: list,
      };
    }],
    ['get', '/api/search/items', (req) => {
      const qs = query(req);
      const q = String(qs.q || '');
      const kind = String(qs.kind || 'unique');
      const slot = qs.slot ? String(qs.slot) : null;
      const cls = qs.class ? norm(qs.class) : null;
      const limit = Math.min(200, Number(qs.limit) || 25);
      const list = kind === 'base' ? data.items.bases : data.items.uniques;
      return list
        .filter((it) => !slot || it.slots.includes(slot) || (slot.startsWith('Ring') && it.itemClass === 'Ring') || (slot.startsWith('Charm') && it.itemClass === 'Charm'))
        .filter((it) => !cls || norm(it.itemClass) === cls || norm(it.classFr) === cls)
        .map((it) => [q ? matchScore(q, it.name, it.nameEn, it.base || '', it.classFr, ...(it.explicits || []), ...(it.implicits || [])) : 1, it])
        .filter(([s]) => s > 0)
        .sort((a, b) => b[0] - a[0])
        .slice(0, limit)
        .map(([, it]) => it);
    }],
  ];
}
