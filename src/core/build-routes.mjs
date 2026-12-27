// Routes de l'API des builds (liste, brouillons, bac à sable, essais, opérations, PoB, sauvegarde),
// partagées entre le serveur local (Express, src/server/app.mjs) et la version en ligne,
// où elles tournent directement dans le navigateur (web/src/web/backend.js).
// Chaque route : [méthode, chemin façon Express, (req: { params, query, body }) => réponse JSON].
import { SANDBOX_ID } from './build-store.mjs';
import { summarizeBuild, normalizeBuild } from './build-model.mjs';
import { applyOp, resolveClass } from './ops.mjs';
import { pobXmlToBuild, buildToPobXml, itemFromText } from './pob.mjs';
import { resumerMigration } from './migration.mjs';
import { garderBuild, nomImporte, planJeu, resumePob } from './echanges.mjs';
import { personnageVersBuild } from './personnage-poe.mjs';
import { decrireEtapes, estEvolutif, nommerPassage, ouvrirEtape, resumeEtapes, trouverEtape, vueEtape } from './etapes.mjs';
import { comparerVersions, estEssai, idEssai, idVrai } from './essai.mjs';
import { nomVersion } from './versions.mjs';
import { comparerValeurs } from './calc/comparer-builds.mjs';
import { versEvolutif, versUnique } from './etapes-preparer.mjs';
import { discussionRoutes } from './discussion.mjs';

/**
 * @param store  BuildStore (src/core/build-store.mjs)
 * @param data   données indexées (src/core/data-index.mjs)
 * @param pob    { decode(code) -> xml, encode(xml) -> code, resolveInput(texte ou lien) -> code } (synchrones ou non)
 * @param extraState  champs ajoutés à /api/state (ex. nombre d'interfaces connectées)
 */
export function buildRoutes({ store, data, pob, extraState = () => ({}) }) {
  const ref = (req) => (req.params.id === 'active' ? null : req.params.id);
  const body = (req) => req.body || {};
  const summary = (b, lang = 'fr', ensemble = 1) => summarizeBuild(b, { graph: data.graph, gemsById: data.gemsById, basesByName: data.basesByName, objets: data.objets, monstres: data.monstres, lang, ensemble });
  // classe de départ du bac à sable : id, ou nom FR/EN de classe ou d'ascendance
  const classId = (ref) => (ref ? resolveClass(data, ref).cls.id : undefined);

  /** Le build, à l'étape demandée (?etape=) sans l'ouvrir ; sinon tel qu'il est. */
  const aLEtape = (b, etape) => (etape ? vueEtape(b, trouverEtape(b, etape).id) : b);

  /** Le build raconté : ce qu'il contient, ses versions, ses étapes. */
  const resumer = (b, { etape, lang, ensemble } = {}) => ({
    ...summary(aLEtape(b, etape), lang === 'en' ? 'en' : 'fr', [1, 2, 3].find((n) => n === Number(ensemble))),
    ...(estEvolutif(b) ? { etapes: resumeEtapes(b), etape: trouverEtape(b, etape).nom } : {}),
    sandbox: b.id === SANDBOX_ID,
    essaiDe: estEssai(b) ? store.get(idVrai(b.id)).name : null,
    versions: store.versions(b.id).map((v) => ({ id: v.id, nom: nomVersion(v), ouverte: v.id === idVrai(b.id) })),
    pending: !!b.pending,
    pendingChanges: b.pendingChanges || [],
    migration: resumerMigration(b.migration),
  });

  /** Ce que l'essai change à son build, ou une version à une autre, en mots et en chiffres. */
  async function comparer(id, face, { lang: langue, ensemble } = {}) {
    const lang = langue === 'en' ? 'en' : 'fr';
    const [vrai, essai] = [store.working(face), store.working(id)];
    const { avant, apres, passage, autres, etapes, rien } = comparerVersions(data.graph, vrai, essai);
    const table = avant && !rien && (await data.chargerCalcul?.());
    return {
      nom: essai.name, essai: estEssai(id), avec: vrai.name, etape: estEvolutif(essai) ? trouverEtape(essai).nom : null, etapeAjoutee: !avant, rien, vraiAChange: estEssai(id) && store.vraiAChange(id),
      ...nommerPassage(data, apres, passage, lang), autres, autresEtapes: etapes,
      ...(table ? comparerValeurs(data, table, avant, apres, { ensemble: [1, 2, 3].find((n) => n === Number(ensemble)) }) : { valeurs: [], degats: [] }),
    };
  }

  /** Range un import : nouveau build, ou mise à jour de celui qu'on a déjà (dans), en brouillon comme toute modification. */
  function ranger(req, { build, warnings, lien }) {
    const { dans, activate, source = 'ui' } = body(req);
    let id;
    if (dans) {
      id = idVrai(store.resolveId(dans)); // c'est le personnage qu'on met à jour, pas son essai
      store.commit(garderBuild(store.working(id), build), { source });
      if (lien) store.noterPob(id, { ...store.get(id).pob, ...lien });
    } else {
      id = store.add(lien ? { ...build, pob: lien } : build, { source }).id;
    }
    if (activate !== false) store.setActive(id);
    return { build: store.working(id), warnings };
  }

  return [
    ['get', '/api/state', () => ({
      activeBuildId: store.state.activeBuildId,
      sandboxId: SANDBOX_ID,
      inSandbox: store.state.activeBuildId === SANDBOX_ID,
      inEssai: estEssai(store.state.activeBuildId),
      lastBuildId: store.state.lastBuildId,
      treeVersion: data.tree.version,
      gameVersion: data.tree.jeu?.version || null,
      ...extraState(),
    })],

    // ---------- Bac à sable (espace libre, jamais dans la liste des builds)
    ['post', '/api/sandbox/open', (req) => {
      if (body(req).fromBuild) store.resetSandbox({ fromBuild: store.resolve(body(req).fromBuild).id, commence: !!body(req).commence });
      else if (body(req).reset) store.resetSandbox({ cls: classId(body(req).class) });
      store.setActive(SANDBOX_ID);
      return store.get(SANDBOX_ID);
    }],
    ['post', '/api/sandbox/reset', (req) => store.resetSandbox({ cls: classId(body(req).class) })],
    ['post', '/api/sandbox/save', (req) => {
      const b = store.saveSandboxAs(body(req).name);
      if (body(req).activate !== false) store.setActive(b.id);
      return b;
    }],
    ['post', '/api/sandbox/leave', () => ({ activeBuildId: store.leaveSandbox() })],

    // ---------- Essai d'un build (essai.mjs) ; :id est le build ou son essai
    ['post', '/api/builds/:id/essai', (req) => store.ouvrirEssai(store.resolveId(ref(req)), { recommencer: !!body(req).recommencer, source: body(req).source || 'ui' })],
    ['delete', '/api/builds/:id/essai', (req) => store.jeterEssai(store.resolveId(ref(req)))],
    // l'essai devient une annexe du build (versions.mjs)
    ['post', '/api/builds/:id/essai/version', (req) => store.garderVersion(store.resolveId(ref(req)), { nom: body(req).nom, source: body(req).source || 'ui' })],
    // une annexe tout de suite, copie du build
    ['post', '/api/builds/:id/annexe', (req) => store.creerAnnexe(store.resolveId(ref(req)), { nom: body(req).nom, source: body(req).source || 'ui' })],
    ['post', '/api/builds/:id/essai/appliquer', (req) => store.appliquerEssai(store.resolveId(ref(req)), { source: body(req).source || 'ui' })],
    // pour l'IA (l'interface a ses pages)
    ['get', '/api/builds/:id/comparer', async (req) => {
      let id = store.resolveId(ref(req));
      if (store.hasEssai(id) && !req.query?.avec) id = idEssai(id);
      const face = req.query?.avec ? store.resolveId(req.query.avec) : store.enFace(id);
      if (!face) throw new Error("Ce build n'a ni labo ouvert, ni annexe à laquelle le comparer.");
      return comparer(id, face, req.query);
    }],

    // ---------- La discussion avec son IA (discussion.mjs)
    ...discussionRoutes({ store, bac: SANDBOX_ID, resumer: (id) => resumer(store.working(id)), comparer }),

    // ---------- Builds
    ['get', '/api/builds', () => store.list()],
    ['post', '/api/builds', (req) => {
      const b = store.create(body(req), { source: body(req).source || 'ui' });
      if (body(req).activate !== false) store.setActive(b.id);
      return b;
    }],
    ['get', '/api/builds/:id', (req) => store.resolve(ref(req))],
    ['put', '/api/builds/:id', (req) => {
      const b = { ...body(req), id: req.params.id };
      store.nettoyer(b);
      // build existant : la modification part dans le brouillon (à valider)
      return store.exists(b.id) ? store.commit(normalizeBuild(b), { source: 'ui' }) : store.add(b, { source: 'ui' });
    }],
    ['delete', '/api/builds/:id', (req) => {
      store.remove(req.params.id);
      return { ok: true, activeBuildId: store.state.activeBuildId };
    }],
    ['post', '/api/builds/:id/activate', (req) => {
      const b = store.ouvrir(store.resolveId(req.params.id));
      return { ok: true, activeBuildId: b.id };
    }],
    ['post', '/api/builds/:id/duplicate', (req) => {
      const b = store.resolve(ref(req));
      const copy = store.add({ ...b, id: undefined, pob: undefined, name: body(req).name || `${b.name} (copie)`, createdAt: new Date().toISOString() });
      store.setActive(copy.id);
      return copy;
    }],
    // ---------- Build évolutif (etapes.mjs) : ce que demande chaque étape, et les copies d'un type à l'autre
    ['get', '/api/builds/:id/etapes', async (req) => (await data.chargerMonde?.(), decrireEtapes(data, store.resolve(ref(req)), req.query?.lang === 'en' ? 'en' : 'fr'))],
    ['post', '/api/builds/:id/evolutif', (req) => {
      const b = store.resolve(ref(req));
      if (estEvolutif(b)) throw new Error('Ce build est déjà un build évolutif.');
      const r = versEvolutif(data, b, { nom: body(req).name });
      const copy = store.add(r.build, { source: body(req).source || 'ui' });
      if (body(req).activate !== false) store.setActive(copy.id);
      return { build: copy, etape: r.etape, preparees: r.faites };
    }],
    ['post', '/api/builds/:id/unique', (req) => {
      const copy = store.add(versUnique(store.resolve(ref(req)), body(req).etape, { nom: body(req).name }), { source: body(req).source || 'ui' });
      if (body(req).activate !== false) store.setActive(copy.id);
      return copy;
    }],
    ['get', '/api/builds/:id/summary', (req) => resumer(store.resolve(ref(req)), req.query)],
    // rapport de migration 0.5 → 1.0 lu (« J'ai compris ») ; le rapport reste consultable
    ['post', '/api/builds/:id/migration/vu', (req) => store.markMigrationSeen(store.resolveId(ref(req)))],
    // version enregistrée (sans le brouillon)
    ['get', '/api/builds/:id/saved', (req) => {
      const id = store.resolveId(ref(req));
      const b = store.get(id);
      store.ouvrirPareil(b, store.working(id)); // la même étape des deux côtés, pour comparer
      return b;
    }],
    // « Valider » : le brouillon devient la version enregistrée ; « Annuler » : on jette le brouillon
    ['post', '/api/builds/:id/validate', (req) => store.validate(store.resolveId(ref(req)))],
    ['post', '/api/builds/:id/discard', (req) => store.discard(store.resolveId(ref(req)))],

    // Opérations (une ou plusieurs) sur un build
    ['post', '/api/builds/:id/ops', (req) => {
      const b = store.resolve(ref(req));
      const { ops: liste, etape } = body(req);
      const ops = Array.isArray(liste) ? liste : [body(req)];
      const results = [];
      // changement envoyé après une pause : il va à l'étape où il a été fait, même si une autre s'est ouverte depuis
      const ouverte = Array.isArray(liste) && etape && b.etape !== etape ? b.etape : null;
      if (ouverte && !b.etapes?.some((e) => e.id === etape)) return { build: b, results };
      if (ouverte) ouvrirEtape(b, etape);
      for (const op of ops) results.push(applyOp(data, b, op));
      if (ouverte) ouvrirEtape(b, ouverte);
      const w = store.commit(b, { source: body(req).source || 'ui' });
      return { build: w, results };
    }],

    // ---------- PoB
    ['post', '/api/pob/import', async (req) => {
      const { code: donne, url, name, fichier, personnage, modifieLe, dans, mien } = body(req);
      const code = await pob.resolveInput(donne || url || '');
      const xml = code.trim().startsWith('<') ? code : await pob.decode(code);
      const { build, warnings } = pobXmlToBuild(xml, data, { name });
      if (!name && fichier) build.name = nomImporte(fichier, build, data.graph);
      // fichier enregistré par Path of Building : on le note, pour proposer « Mettre à jour » plus tard
      let lien = fichier ? { fichier: String(fichier), ...(personnage ? { personnage: String(personnage) } : {}), modifieLe: modifieLe || null } : null;
      if (mien && !fichier) {
        // code que le joueur vient de copier pour son personnage (navigateur qui ne lit pas de dossier) : on le reconnaîtra aussi
        const empreinte = resumePob(xml, data.graph)?.personnage;
        const attendu = dans && store.get(idVrai(store.resolveId(dans))).pob?.personnage;
        if (attendu && empreinte !== attendu) throw new Error("Ce code n'est pas celui du personnage de ce build. Dans Path of Building, importez d'abord le bon personnage.");
        if (empreinte) lien = { personnage: empreinte, modifieLe: new Date().toISOString() };
      }
      return ranger(req, { build, warnings, lien });
    }],
    // personnage tel que Path of Exile l'envoie (reçu par Path of Building, ou par la connexion directe)
    ['post', '/api/personnage/import', (req) => {
      const { personnage, empreinte, modifieLe } = body(req);
      const { build, warnings } = personnageVersBuild(personnage, data);
      return ranger(req, { build, warnings, lien: empreinte ? { personnage: String(empreinte), modifieLe: modifieLe || null } : null });
    }],
    // build au format du Planificateur de Build du jeu (l'outil local sait aussi le déposer dans le dossier du jeu)
    ['get', '/api/builds/:id/jeu', (req) => planJeu(store.resolve(ref(req)), data, { etape: req.query?.etape || null })],
    ['get', '/api/builds/:id/pob', async (req) => {
      const b = store.resolve(ref(req));
      const xml = buildToPobXml(b, data);
      return { code: await pob.encode(xml), xml: req.query?.xml ? xml : undefined };
    }],
    ['post', '/api/items/parse', (req) => itemFromText(String(body(req).text || ''), data)],

    // ---------- Sauvegarde de tous les builds dans un fichier (et restauration)
    ['get', '/api/backup', () => ({ format: 'aide-build-poe2', version: 1, exportedAt: new Date().toISOString(), builds: store.backup() })],
    ['post', '/api/backup/restore', async (req) => {
      const b = body(req);
      // version en ligne : l'instantané 0.5 n'est chargé que si une sauvegarde 0.5 arrive
      await data.chargerMigration05?.();
      // fichier de sauvegarde complet, liste de builds, ou un seul build (fichier builds/<id>.json)
      const list = Array.isArray(b.builds) ? b.builds : Array.isArray(b) ? b : b.tree ? [b] : null;
      if (!list) throw new Error("Ce fichier n'est pas une sauvegarde de builds.");
      return store.restore(list);
    }],
  ];
}

/** Trouve la route correspondant à une requête (pour la version en ligne, sans Express) */
export function matchRoute(routes, method, pathname) {
  const parts = pathname.replace(/\/+$/, '').split('/');
  const m = method.toLowerCase();
  for (const [rm, path, handler] of routes) {
    if (rm !== m) continue;
    const pp = path.split('/');
    if (pp.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < pp.length && ok; i++) {
      if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(parts[i]);
      else ok = pp[i] === parts[i];
    }
    if (ok) return { handler, params };
  }
  return null;
}
