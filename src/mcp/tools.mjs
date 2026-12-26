// Outils MCP de l'Aide Build PoE2 (lire et modifier les builds, chercher dans les données du jeu
// en français, piloter l'interface). Partagés entre :
//   - le serveur MCP local (stdio, src/mcp/server.mjs), qui passe par le serveur local (port 4747) ;
//   - la version en ligne (Worker Cloudflare, cloudflare/worker.mjs), qui passe par l'onglet du site
//     ouvert chez l'utilisateur, où sont enregistrés ses builds.
// Les outils n'appellent que l'API de l'outil (routes de src/core/build-routes.mjs,
// src/core/search-routes.mjs et /api/ui), via la fonction `api` fournie.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { idEssai, idVrai } from '../core/essai-id.mjs';
import { nomIA } from '../core/ia.mjs';
import { ANNOTATIONS } from './annotations.mjs';
import { registerGuide } from './guide.mjs';

const q = (o) =>
  '?' +
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');

const RAPPEL_METHODE = "Pour concevoir ou analyser ce build, suis la méthode du skill expert : guide_expert (sujet « methode » si ce n'est pas déjà fait, puis « ascendance » pour cette classe).";

const ok = (data) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 1) }] });
const fail = (e) => ({ isError: true, content: [{ type: 'text', text: `Erreur : ${e.message || e}` }] });
const tool = (fn) => async (args) => {
  try {
    return ok(await fn(args || {}));
  } catch (e) {
    return fail(e);
  }
};

function formatSummary(s) {
  const L = [];
  L.push(`# ${s.name}  (id: ${s.id})${s.id === 'bac-a-sable' ? ' — BAC À SABLE (mode libre, pas un build enregistré)' : ''}`);
  if (s.versions?.length > 1) L.push(`VERSIONS de ce build : ${s.versions.map((v) => `${v.nom} [id ${v.id}]${v.ouverte ? (s.essaiDe ? ' (celle de ce labo)' : ' (celle-ci)') : ''}`).join(', ')}. En ouvrir une : ouvrir_build. Les comparer : labo_build, « comparer ».`);
  if (s.essaiDe) L.push(`LABO du build « ${s.essaiDe} » : une copie où tout se modifie, sans changer ce build. Ce qui les sépare : labo_build, action « comparer ».`);
  if (s.etapes) L.push(`BUILD ÉVOLUTIF, étape « ${s.etape} ». Étapes : ${s.etapes.map((e) => `${e.nom} (niveau ${e.niveau}${e.ouverte ? ', ouverte' : ''}${e.commencee ? '' : ', à commencer'})`).join(', ')}. Pour en ouvrir une autre : etapes_build.`);
  if (s.pending) L.push(`⚠ MODIFICATIONS NON VALIDÉES (brouillon) : ${s.pendingChanges.join(', ')}. L'utilisateur doit cliquer sur « Valider » pour les enregistrer.`);
  if (s.migration) {
    L.push(`ℹ BUILD MIGRÉ de la ${s.migration.depuis} vers la ${s.migration.vers} (rapport ${s.migration.vu ? 'déjà lu' : 'pas encore lu'} par l'utilisateur dans l'interface) :`);
    L.push(...s.migration.lignes.map((l) => `- ${l}`));
  }
  L.push(`Classe : ${s.class?.name || '?'}${s.ascendancy ? ` — Ascendance : ${s.ascendancy.name}` : ' — pas d\'ascendance'} — Niveau ${s.level}`);
  L.push(`Points passifs : ${s.points.passiveUsed} utilisés (≈ ${s.points.passiveAvailableAtLevel} disponibles au niveau ${s.level}, max ${s.points.passiveMax}) — Ascendance : ${s.points.ascendancyUsed}/${s.points.ascendancyMax}`);
  if (s.points.weaponSetUsed) {
    L.push(`Points d'Ensemble d'armes (≈ ${s.points.weaponSetAvailable} disponibles) : ${s.points.weaponSetUsed.map((u, i) => `n°${i + 1} ${u}`).join(' · ')} (un point d'ensemble paie un passif dans chaque ensemble)`);
  }
  if (s.ensembleTenu) L.push(`Ce build se sert de plusieurs Ensembles d'armes. Attributs et statistiques cumulées ci-dessous : avec l'Ensemble d'armes n°${s.ensembleTenu} (lire_build, « ensemble », pour un autre).`);
  if (s.weaponSetNodes?.length) {
    const parSet = {};
    for (const n of s.weaponSetNodes) (parSet[n.weaponSet] ||= []).push(n.name);
    L.push(`Passifs d'Ensemble d'armes (n'agissent qu'avec cet ensemble) : ${Object.entries(parSet).map(([k, v]) => `n°${k} : ${v.join(', ')}`).join(' — ')}`);
  }
  if (s.questRewards?.length) L.push(`Récompenses de quête allouées : ${s.questRewards.map((k) => k.name).join(', ')}`);
  if (s.variants?.length) L.push(`Variantes choisies : ${s.variants.map((v) => `${v.node} → ${v.variant}`).join(' ; ')}`);
  if (s.attributes) L.push(`Attributs : Force ${s.attributes.str} · Dextérité ${s.attributes.dex} · Intelligence ${s.attributes.int}`);
  if (s.keystones.length) L.push(`\n## Talents charnières\n${s.keystones.map((k) => `- ${k.name} : ${k.stats.join(' / ')}`).join('\n')}`);
  if (s.ascendancyNodes.length) L.push(`\n## Passifs d'ascendance\n${s.ascendancyNodes.map((k) => `- ${k.name} : ${k.stats.join(' / ')}`).join('\n')}`);
  if (s.notables.length) L.push(`\n## Talents éminents (${s.notables.length})\n${s.notables.map((k) => `- ${k.name} [${k.id}]`).join('\n')}`);
  L.push(`\n## Compétences (gemmes)`);
  if (!s.skills.length) L.push('(aucune)');
  s.skills.forEach((sk, i) => {
    L.push(`${i + 1}. [id ${sk.id}]${sk.label ? ` ${sk.label} :` : ''} ${sk.gems.map((g) => `${g.name} (niv ${g.level}${g.quality ? `, q${g.quality}` : ''}${g.enabled ? '' : ', désactivée'})`).join(' + ')}${sk.enabled ? '' : ' — désactivé'}${sk.ensembles ? ` — seulement avec l'Ensemble d'armes ${sk.ensembles.map((n) => `n°${n}`).join(' et ')}` : ''}`);
  });
  const sr = s.supportRequirements;
  if (sr && (sr.str || sr.dex || sr.int)) L.push(`Prérequis de gemme de soutien (cumulés, 5 points par soutien) : ${[sr.str && `Force ${sr.str}`, sr.dex && `Dextérité ${sr.dex}`, sr.int && `Intelligence ${sr.int}`].filter(Boolean).join(' · ')}`);
  if (s.skillWarnings?.length) L.push(`⚠ Problèmes de gemmes :\n${s.skillWarnings.map((w) => `- ${w}`).join('\n')}`);
  L.push(`\n## Équipement`);
  if (!s.items.length) L.push('(rien d\'équipé)');
  for (const it of s.items) L.push(`- ${it.slotLabel} : ${it.name}${it.base && it.base !== it.name ? ` (${it.base})` : ''} [${it.rarity}]${it.inactif ? ` — NE COMPTE PAS : ${it.inactif}` : ''}${it.mods.length ? `\n    ${it.mods.join('\n    ')}` : ''}`);
  if (s.tatouages) L.push(`Runes tatouées sur le corps (Artiste martial, modifier_build avec l'opération tattooRune) : ${s.tatouages.map((t) => `${t.nom} : ${t.rune} (${t.mods.join(' / ')})`).join(' ; ') || 'aucune'}`);
  if (s.poings) L.push(`Voie du Poing-de-pierre : une fois équipés, les Gants deviennent des Poings de pierre, avec : ${s.poings.join(' / ')}`);
  if (s.equipement) L.push("Équipement du jeu, tel qu'importé : il ne se modifie pas. Pour essayer d'autres objets, ouvre le labo de ce build (outil labo_build) : tout s'y modifie.");
  if (s.armesPartagees?.length) L.push(`Verrouillé à tous les Ensembles d'armes (le même objet dans chacun) : ${s.armesPartagees.map((x) => (x === 'Weapon 1' ? 'arme principale' : 'main secondaire')).join(', ')}.`);
  if (s.chassesVides?.length) L.push(`Châsses de Joyau attribuées et vides (equiper_objet, emplacement = l'identifiant entre crochets) :\n${s.chassesVides.map((c) => `- [${c.slot}] ${c.label}`).join('\n')}`);
  L.push(`\n## Statistiques cumulées de l'arbre passif\n${s.passiveStats.join('\n') || '(aucune)'}`);
  if (s.itemStats.length) L.push(`\n## Statistiques cumulées de l'équipement\n${s.itemStats.join('\n')}`);
  if (s.notes) L.push(`\n## Notes\n${s.notes}`);
  return L.join('\n');
}

const dire = (mot, texte) => (texte ? [`- ${mot} : ${texte}`] : []);

/** Ce qu'il faut faire pour aller d'un état du build à un autre (nommerPassage, src/core/etapes.mjs). */
function formatPassage(e) {
  const passifs = ({ talents, autresPassifs }) => [...talents, ...(autresPassifs ? [`${autresPassifs} autre${autresPassifs > 1 ? 's' : ''} passif${autresPassifs > 1 ? 's' : ''}`] : [])].join(', ');
  return [
    ...dire('Passifs à prendre', passifs(e.aPrendre)),
    ...dire("Passifs d'ascendance", e.aPrendre.ascendance.join(', ')),
    ...dire('Récompenses de quête prises sur l\'arbre', e.aPrendre.recompensesDeQuete.join(', ')),
    ...dire('Passifs à rendre', passifs(e.aRendre)),
    ...dire('Gemmes à ajouter', e.gemmes.ajouter.join(', ')),
    ...dire('Gemmes à retirer', e.gemmes.retirer.join(', ')),
    ...dire('Gemmes à monter', e.gemmes.monter.join(' ; ')),
    ...dire('Soutiens à ajouter', e.gemmes.soutiensAjoutes.join(', ')),
    ...dire('Soutiens à retirer', e.gemmes.soutiensRetires.join(', ')),
    ...dire('Équipement', e.equipement.map((o) => `${o.emplacement} : ${o.apres || `rien (retirer ${o.avant})`}`).join(' ; ')),
  ];
}

/** Les étapes d'un build évolutif, et ce qu'il faut faire pour passer de l'une à l'autre. */
function formatEtapes({ etapes }) {
  const L = [];
  let avant = null;
  for (const e of etapes) {
    L.push(`## ${e.nom}, jusqu'au niveau ${e.niveau} [id ${e.id}]${e.ouverte ? ' — OUVERTE' : ''}${e.commencee ? '' : avant ? ' — à commencer (reprend la précédente)' : ' — vide'}`);
    L.push(`Points : ${e.points.passifs} passifs sur ≈ ${e.points.disponibles}, ascendance ${e.points.ascendance}`);
    L.push(...formatPassage(e), ...dire('Récompenses de quête à ne pas rater', e.recompensesDeQuete.join(' ; ')), ...dire('Conseils écrits', e.note.replace(/\n+/g, ' / ')));
    avant = e;
  }
  return L.join('\n');
}

/** Ce que le labo change à son build, ou une version à une autre. */
function formatEssai(c) {
  if (c.rien) return c.essai ? `Le labo est encore pareil au build « ${c.avec} ». Change ce que tu veux : le build ne bouge pas.` : `« ${c.nom} » et « ${c.avec} » sont pareils.`;
  return [
    `# « ${c.nom} » comparé à « ${c.avec} »${c.etape ? `, étape « ${c.etape} »` : ''}`,
    c.etapeAjoutee && `« ${c.avec} » n'a pas cette étape : tout y est nouveau.`,
    ...(c.valeurs.length || c.degats.length ? ["\n## En chiffres (valeurs théoriques de l'outil)", ...c.degats.map((x) => `- Dégâts, ${x}`), ...dire('Personnage', c.valeurs.join(' ; '))] : c.etapeAjoutee ? [] : ['Ni les dégâts ni les valeurs du personnage que l\'outil calcule ne changent.']),
    `\n## Pour passer de « ${c.avec} » à « ${c.nom} »`,
    ...formatPassage(c),
    ...dire('Aussi', c.autres.join(' ; ')),
    ...dire('Aux autres étapes', c.autresEtapes.join(' ; ')),
    c.vraiAChange && "\n⚠ Le build a changé depuis que ce labo a été copié : l'appliquer remplacerait aussi ces changements-là.",
  ].filter(Boolean).join('\n');
}

const METHODE =
  "MÉTHODE : avant de concevoir, remplir, analyser ou corriger un build, et avant de répondre à une question sur les passifs, les gemmes, les ascendances, les dégâts ou les défenses, " +
  "appelle guide_expert (sujet « methode », une fois par conversation), puis les fiches utiles (« ascendance » de la classe, « degats », « defenses », « progression »…), et applique ses règles. ";

// L'essentiel d'abord : ChatGPT ne garde que les 512 premiers caractères des consignes.
const essentiel = (enLigne) =>
  'Aide Build PoE2 : créer, analyser et corriger des builds Path of Exile 2. Commence par guide_expert (sujet « methode », une fois par conversation) et applique ses règles. ' +
  'Réponds en français, avec les noms officiels du jeu ; vérifie chaque passif, gemme ou objet avec les outils de recherche. ' +
  (enLigne ? "L'onglet du site doit rester ouvert chez l'utilisateur. " : '') +
  "Tes changements restent un brouillon : ne les valide que s'il le demande.\n\n";

function instructions({ interfaceUrl, enLigne }) {
  const ouverte = `L'utilisateur voit une interface graphique de style jeu dans son navigateur (${interfaceUrl}) qui se met à jour en direct quand tu modifies un build. `;
  const onglet = enLigne
    ? "Tu travailles dans l'onglet du site qu'il a regardé en dernier (il peut l'avoir ouvert sur plusieurs appareils), avec les builds de cet appareil : il doit rester ouvert pendant que tu travailles (sinon les outils renvoient une erreur qui l'explique). "
    : '';
  return (
    essentiel(enLigne) +
    METHODE +
    (enLigne ? 'Outil de création de builds Path of Exile 2 (version 1.0), entièrement en français. ' : 'Outil local de création de builds Path of Exile 2 (version 1.0), entièrement en français. ') +
    "Les données (arbre passif, gemmes, objets, glossaire) viennent des fichiers du jeu, en anglais et en français officiels (les textes que le jeu n'a pas encore traduits sont traduits par le projet et signalés « traductionNonOfficielle » : le joueur les voit encore en anglais dans son jeu, donne alors aussi le nom anglais), complétés par Path of Building PoE2 (positions de l'arbre, liste des uniques). " +
    ouverte +
    onglet +
    "Réponds toujours en français et utilise les noms FR du jeu. Avant de recommander un passif, une gemme ou un objet, vérifie qu'il existe avec les outils de recherche. Utilise naviguer_interface pour montrer à l'utilisateur ce dont tu parles (centrer l'arbre sur un passif, ouvrir une page, surligner des nœuds) et afficher_message pour laisser une explication visible dans l'interface. Pour un exemple de build, crée un nouveau build (creer_build) plutôt que d'écraser celui de l'utilisateur, sauf demande explicite. DEUX TYPES DE BUILDS : un « build évolutif » est un seul build avec ses étapes, de l'Acte 1 à la fin de jeu ; un « build unique » est un seul état, il n'évolue pas. Dès que l'utilisateur veut jouer un personnage du début à la fin, ou un build pour plusieurs moments du jeu, crée UN build évolutif (creer_build, type « evolutif ») et remplis ses étapes avec etapes_build : jamais plusieurs builds pour le même personnage. VOCABULAIRE : dans tout texte destiné à l'utilisateur (notes, messages), utilise UNIQUEMENT les termes officiels du client français : ceux du glossaire du jeu (outil glossaire) et les noms FR des gemmes, passifs et objets (outils de recherche). Pas de jargon ni d'anglais (crit, shock, AoE, leech, buff, DPS, minion, skill…). Les termes officiels sont soulignés dans l'interface avec leur définition officielle au survol ; ecrire_notes et verifier_texte te signalent les termes à corriger : corrige-les avant de terminer. Les modifications d'un build enregistré restent en BROUILLON tant que l'utilisateur n'a pas cliqué sur « Valider » dans l'interface : ne valide pas à sa place, sauf s'il te le demande (outil valider_modifications) ou si tu viens de créer ce build à sa demande et que tu as fini de le remplir. L'interface a trois espaces : « Votre build » (le build ouvert), le « Bac à sable » et le « Wiki ». AMÉLIORER UN BUILD QU'IL JOUE OU QU'IL SUIT : chaque build a son « labo », une copie rangée avec lui où tout se modifie sans le changer (outil labo_build) ; l'original s'appelle le « build principal ». Dès que l'utilisateur cherche des pistes d'amélioration, ou veut tester quelque chose sur un build existant, ouvre le labo, travaille dedans, puis compare : il passe du build principal au labo d'un clic. Une piste qui lui plaît devient une nouvelle version du build (action « enregistrer », 5 versions au plus), à côté de celles qui existent ; n'applique le labo au build principal, ce qui remplace son contenu, que s'il le demande. L'équipement d'un personnage importé du jeu ne se modifie que dans le labo. Le bac à sable (outil bac_a_sable, id « bac-a-sable ») est un personnage libre, sans lien avec un build : pour une idée qui ne part d'aucun build."
  );
}

const ENSEMBLES = z.array(z.number().int().min(1).max(3));
const ENSEMBLES_AIDE = "Ensembles d'armes avec lesquels l'aptitude s'utilise (« Utilisé avec l'Ensemble d'armes »), ex. [2]";

/**
 * Crée le serveur MCP. `api(méthode, url, corps)` renvoie la réponse JSON de l'API de l'outil.
 * `client` : ce que dit de lui le logiciel de l'IA, quand il n'y a pas de session (version en ligne : son User-Agent).
 */
export function createMcpServer({ api, interfaceUrl, openInterface = null, enLigne = false, lireGuide = null, client = null }) {
  async function ui(cmd) {
    try {
      const ia = nomIA(server.server.getClientVersion()?.name, client);
      return await api('POST', '/api/ui', ia ? { ...cmd, ia } : cmd);
    } catch {
      return null;
    }
  }

  async function ops(build, list) {
    return api('POST', `/api/builds/${encodeURIComponent(build || 'active')}/ops`, { ops: list, source: 'claude' });
  }

  const server = new McpServer(
    { name: 'aide-build-poe2', version: '0.2.0' },
    {
      instructions: instructions({ interfaceUrl, enLigne }),
    },
  );
  const inscrire = server.registerTool.bind(server);
  server.registerTool = (nom, config, fn) => inscrire(nom, { ...config, annotations: ANNOTATIONS.get(nom) }, fn);

  if (lireGuide) registerGuide(server, { lire: lireGuide, ok, fail });

  server.registerTool('etat_outil', {
    title: "État de l'outil",
    description: "Vérifie que l'outil tourne, indique si l'interface est ouverte et quel build est actif.",
    inputSchema: {},
  }, tool(async () => {
    const st = await api('GET', '/api/state');
    const b = await api('GET', '/api/builds/active');
    return { url: interfaceUrl, interfaceOuverte: st.uiClients > 0, bacASableActif: !!st.inSandbox, laboActif: !!st.inEssai, versionDuJeu: st.gameVersion, versionArbre: st.treeVersion, buildActif: { id: b.id, nom: b.name, classe: b.class, ascendance: b.ascendancy, niveau: b.level, modificationsNonValidees: b.pending ? b.pendingChanges : [] } };
  }));

  if (openInterface) {
    server.registerTool('ouvrir_interface', {
      title: "Ouvrir l'interface",
      description: "Ouvre l'interface graphique de l'outil dans le navigateur de l'utilisateur.",
      inputSchema: {},
    }, tool(openInterface));
  }

  server.registerTool('lister_builds', {
    title: 'Lister les builds',
    description: "Liste les builds enregistrés (id, nom, classe, ascendance, niveau ; etapes : nombre d'étapes d'un build évolutif ; labo : son labo est commencé ; versionDe : c'est une autre version du build indiqué ; voir labo_build).",
    inputSchema: {},
  }, tool(async () => {
    const [list, st] = await Promise.all([api('GET', '/api/builds'), api('GET', '/api/state')]);
    return list.map(({ aptitude, essai, ...b }) => ({ ...b, ...(essai ? { labo: true } : {}), actif: b.id === st.activeBuildId, ...(idEssai(b.id) === st.activeBuildId ? { laboActif: true } : {}) }));
  }));

  server.registerTool('creer_build', {
    title: 'Créer un build',
    description: "Crée un nouveau build (et l'affiche dans l'interface). Type « evolutif » : un seul build de l'Acte 1 à la fin de jeu, avec une étape par acte (outil etapes_build) ; à choisir dès que le build doit servir à plus d'un moment du jeu. Type « unique » : un seul état, à un niveau donné. Classe/ascendance en FR ou EN (ex : « Guerrier », « Titan », « Sorceress »). Avant de le remplir : guide_expert (« methode », puis « ascendance »).",
    inputSchema: {
      nom: z.string().describe('Nom du build'),
      classe: z.string().describe('Classe ou ascendance (FR ou EN)'),
      ascendance: z.string().optional().describe("Ascendance (facultatif si déjà donnée dans 'classe')"),
      type: z.enum(['evolutif', 'unique']).optional().describe("evolutif : une étape par acte, jusqu'à la fin de jeu ; unique (par défaut) : un seul état"),
      niveau: z.number().int().min(1).max(100).optional().describe("Niveau d'un build unique (un build évolutif a un niveau par étape)"),
    },
  }, tool(async ({ nom, classe, ascendance, type, niveau }) => {
    const evolutif = type === 'evolutif';
    const b = await api('POST', '/api/builds', { name: nom, class: 'Warrior', level: niveau || 1, evolutif, source: 'claude' });
    const r = await ops(b.id, [{ op: 'setClass', class: classe, ascendancy: ascendance }]);
    await api('POST', `/api/builds/${b.id}/validate`);
    const base = { id: r.build.id, nom: r.build.name, type: evolutif ? 'evolutif' : 'unique', classe: r.build.class, ascendance: r.build.ascendancy, niveau: r.build.level };
    if (!evolutif) return { ...base, methode: RAPPEL_METHODE };
    const { etapes } = await api('GET', `/api/builds/${b.id}/etapes`);
    return { ...base, etapes: etapes.map((e) => `${e.nom} (niveau ${e.niveau}${e.ouverte ? ', ouverte' : ''})`), suite: "Les outils (allouer_passifs, ajouter_competence, equiper_objet…) agissent sur l'étape ouverte. Remplis-la, puis ouvre la suivante avec etapes_build : elle reprend la précédente, tu n'as qu'à dire ce qui change. Autre façon : remplis « Fin de jeu », puis etapes_build « preparer » pour les étapes d'avant, à ajuster ensuite.", methode: RAPPEL_METHODE };
  }));

  server.registerTool('etapes_build', {
    title: "Étapes d'un build évolutif",
    description: "Un build évolutif est un seul build avec ses étapes, de l'Acte 1 à la fin de jeu ; chacune a son niveau, son arbre, ses gemmes, son équipement et ses conseils. Actions : lister (ce qu'il faut faire pour passer de chaque étape à la suivante) ; ouvrir (les autres outils agissent sur l'étape ouverte ; une étape à commencer reprend la précédente) ; preparer (déduit d'une étape remplie, « Fin de jeu » d'ordinaire, celles d'avant qui sont encore à commencer : point de départ à vérifier et ajuster) ; ajouter, modifier (nom, niveau, conseils), reprendre (recopie la précédente), supprimer ; convertir (copie évolutive d'un build unique, l'original ne change pas) ; extraire (copie d'une étape en build unique).",
    inputSchema: {
      action: z.enum(['lister', 'ouvrir', 'preparer', 'ajouter', 'modifier', 'reprendre', 'supprimer', 'convertir', 'extraire']),
      etape: z.string().optional().describe("Étape visée : nom, id ou « niveau 45 » (défaut : l'étape ouverte). Pour « preparer » : celle dont on part"),
      nom: z.string().optional().describe('ajouter, modifier : nom de l\'étape ; convertir, extraire : nom de la copie'),
      niveau: z.number().int().min(1).max(100).optional().describe("ajouter, modifier : niveau du personnage à la fin de l'étape (les étapes se rangent par niveau)"),
      conseils: z.string().optional().describe("ajouter, modifier : quoi faire pendant l'étape, quoi chercher, quand passer à la suivante. Court, en français, termes officiels ; texte vide pour effacer"),
      refaire: z.boolean().optional().describe('preparer : refaire aussi les étapes déjà commencées (leur contenu est remplacé)'),
      build: z.string().optional(),
    },
  }, tool(async ({ action, etape, nom, niveau, conseils, refaire, build }) => {
    const id = encodeURIComponent(build || 'active');
    if (action === 'convertir') {
      const r = await api('POST', `/api/builds/${id}/evolutif`, { name: nom, source: 'claude' });
      return { id: r.build.id, nom: r.build.name, etapeDeDepart: r.etape, preparees: r.preparees.map((e) => e.nom), message: "Copie évolutive créée et ouverte ; l'original n'a pas changé. Les étapes préparées sont un point de départ : lis-les (action « lister »), puis ajuste-les." };
    }
    if (action === 'extraire') {
      const b = await api('POST', `/api/builds/${id}/unique`, { etape, name: nom, source: 'claude' });
      return { id: b.id, nom: b.name, message: "Copie de l'étape créée comme build unique, et ouverte." };
    }
    const op = {
      ouvrir: { op: 'openStage', etape }, preparer: { op: 'prepareStages', depuis: etape, ecraser: refaire }, ajouter: { op: 'addStage', nom, niveau, note: conseils },
      modifier: { op: 'updateStage', etape, nom, niveau, note: conseils }, reprendre: { op: 'copyPreviousStage', etape }, supprimer: { op: 'removeStage', etape },
    }[action];
    if (action === 'ouvrir' && !etape) throw new Error("Dis quelle étape ouvrir (« etape »).");
    if (action === 'ajouter' && !niveau) throw new Error("Donne le niveau du personnage à la fin de l'étape (« niveau »).");
    const r = op && (await ops(build, [op]));
    const lu = await api('GET', `/api/builds/${id}/etapes`);
    if (!lu.evolutif) throw new Error("Ce build est un build unique : il n'a pas d'étapes. Pour en faire une copie évolutive : action « convertir ».");
    if (action === 'lister') return formatEtapes(lu);
    const fait = r.results[0];
    const manques = (fait.preparees || []).filter((e) => e.manque.gemmes.length + e.manque.esprit.length);
    return [
      action === 'ouvrir' && `Étape « ${fait.etape.nom} » ouverte (niveau ${fait.etape.niveau}) : les outils agissent maintenant sur elle.`,
      action === 'preparer' && (fait.preparees.length ? `Étapes préparées : ${fait.preparees.map((e) => e.nom).join(', ')}. C'est un point de départ : vérifie que chaque étape a une aptitude principale jouable à son niveau, et ajuste.` : 'Rien à préparer : les étapes d\'avant sont déjà commencées (« refaire » pour les remplacer).'),
      manques.length && `Aptitudes pas encore disponibles, donc absentes : ${manques.map((e) => `${e.nom} (${e.manque.gemmes.length} trop haute(s), ${e.manque.esprit.length} faute d'Esprit)`).join(', ')}. Choisis de quoi jouer en attendant.`,
      ['ajouter', 'modifier'].includes(action) && `Étape « ${fait.etape.nom} » (niveau ${fait.etape.niveau}) enregistrée dans le brouillon.`,
      action === 'reprendre' && `« ${fait.nom} » repart de « ${fait.avant} ».`,
      action === 'supprimer' && `Étape « ${fait.nom} » supprimée.`,
      `Étapes : ${lu.etapes.map((e) => `${e.nom} (niveau ${e.niveau}${e.ouverte ? ', ouverte' : ''}${e.commencee ? '' : ', à commencer'})`).join(', ')}.`,
      r.build.pending ? 'Brouillon à valider par l\'utilisateur.' : '',
    ].filter(Boolean).join('\n');
  }));

  server.registerTool('ouvrir_build', {
    title: 'Ouvrir un build',
    description: "Rend un build actif : l'interface de l'utilisateur bascule dessus. Pour ouvrir une étape d'un build évolutif : etapes_build.",
    inputSchema: { build: z.string().describe('Id ou nom du build') },
  }, tool(async ({ build }) => api('POST', `/api/builds/${encodeURIComponent(build)}/activate`)));

  server.registerTool('lire_build', {
    title: 'Lire un build',
    description: "Résumé complet d'un build : classe, points, attributs, Talents charnières et éminents, gemmes, équipement, statistiques cumulées, notes. Sans 'build' : le build actif. Pour l'analyser : guide_expert.",
    inputSchema: {
      build: z.string().optional().describe('Id ou nom (défaut : build actif)'),
      langue: z.enum(['fr', 'en']).optional().describe('fr par défaut ; en pour avoir les textes anglais'),
      ensemble: z.number().int().min(1).max(3).optional().describe("Ensemble d'armes tenu, pour les attributs et les statistiques cumulées (1 par défaut)"),
      etape: z.string().optional().describe("Build évolutif : l'étape à lire, sans l'ouvrir (nom, id ou « niveau 45 » ; défaut : l'étape ouverte)"),
    },
  }, tool(async ({ build, langue, ensemble, etape }) => formatSummary(await api('GET', `/api/builds/${encodeURIComponent(build || 'active')}/summary${q({ lang: langue, ensemble, etape })}`)) + `\n\n---\n${RAPPEL_METHODE}`));

  server.registerTool('modifier_build', {
    title: 'Modifier un build',
    description: "Renomme le build, change son niveau, sa classe ou son ascendance. D'un build évolutif, le niveau est celui de l'étape ouverte ; le reste vaut pour toutes ses étapes.",
    inputSchema: {
      build: z.string().optional(),
      nom: z.string().optional(),
      niveau: z.number().int().min(1).max(100).optional(),
      classe: z.string().optional(),
      ascendance: z.string().optional().describe('Nom d\'ascendance, ou "aucune"'),
    },
  }, tool(async ({ build, nom, niveau, classe, ascendance }) => {
    const list = [];
    if (nom) list.push({ op: 'rename', name: nom });
    if (niveau) list.push({ op: 'setLevel', level: niveau });
    if (classe) list.push({ op: 'setClass', class: classe });
    if (ascendance) list.push({ op: 'setAscendancy', ascendancy: /^aucune|none$/i.test(ascendance) ? null : ascendance });
    if (!list.length) throw new Error('Rien à modifier');
    const r = await ops(build, list);
    return { id: r.build.id, nom: r.build.name, classe: r.build.class, ascendance: r.build.ascendancy, niveau: r.build.level, resultats: r.results };
  }));

  server.registerTool('bac_a_sable', {
    title: 'Bac à sable',
    description: "Mode libre, hors des builds enregistrés : ouvrir, copier un build dedans (l'original reste intact), vider, enregistrer comme nouveau build, ou quitter (retour au dernier build). Pour améliorer un build existant, préfère son labo (labo_build). Une fois ouvert, les autres outils (allouer_passifs, ajouter_competence…) agissent sur le bac à sable, qui est le build actif.",
    inputSchema: {
      action: z.enum(['ouvrir', 'copier', 'vider', 'enregistrer', 'quitter']),
      build: z.string().optional().describe("Pour « copier » : id ou nom du build à copier (défaut : build actif)"),
      nom: z.string().optional().describe("Pour « enregistrer » : nom du nouveau build"),
      classe: z.string().optional().describe("Pour « vider » : classe de départ (FR/EN)"),
    },
  }, tool(async ({ action, build, nom, classe }) => {
    if (action === 'ouvrir') {
      const b = await api('POST', '/api/sandbox/open', {});
      return `Bac à sable ouvert (${b.class}${b.ascendancy ? ' / ' + b.ascendancy : ''}, niveau ${b.level}). Les builds enregistrés ne seront pas modifiés.`;
    }
    if (action === 'copier') {
      const src = await api('GET', `/api/builds/${encodeURIComponent(build || 'active')}`);
      await api('POST', '/api/sandbox/open', { fromBuild: src.id });
      return `Copie de « ${src.name} » placée dans le bac à sable, qui est maintenant actif. L'original n'est pas modifié.`;
    }
    if (action === 'vider') {
      await api('POST', '/api/sandbox/open', { reset: true, class: classe || undefined });
      return 'Bac à sable vidé et ouvert.';
    }
    if (action === 'enregistrer') {
      const b = await api('POST', '/api/sandbox/save', { name: nom });
      return { id: b.id, nom: b.name, message: 'Bac à sable enregistré comme nouveau build (maintenant ouvert).' };
    }
    const r = await api('POST', '/api/sandbox/leave', {});
    return `Bac à sable quitté : build actif ${r.activeBuildId}.`;
  }));

  server.registerTool('labo_build', {
    title: "Labo d'un build",
    description: "Le labo d'un build : une copie rangée avec lui, où tu modifies tout ce que tu veux (équipement importé du jeu compris) sans que le build principal change. À utiliser pour chercher des pistes d'amélioration d'un build existant. Actions : ouvrir (crée la copie, ou reprend le labo déjà commencé ; il devient le build actif, les autres outils agissent sur lui) ; comparer (ce que le labo change : dégâts, valeurs, passifs, gemmes, équipement ; à faire après tes modifications pour vérifier qu'elles améliorent vraiment ; sans labo, ou avec « avec » : compare deux versions du build) ; quitter (retour au build principal, le labo est gardé) ; enregistrer (le labo devient une nouvelle version du build, 5 au plus, sans rien remplacer ; quand il plaît à l'utilisateur). Seulement si l'utilisateur le demande : recommencer (repart d'une copie neuve, ce que contient le labo est perdu) ; appliquer (met le contenu du labo dans le build principal, en brouillon à valider) ; supprimer.",
    inputSchema: {
      action: z.enum(['ouvrir', 'comparer', 'quitter', 'enregistrer', 'recommencer', 'appliquer', 'supprimer']),
      build: z.string().optional().describe('Id ou nom du build (défaut : build actif)'),
      nom: z.string().max(40).optional().describe('Pour « enregistrer » : ce que cette version a de particulier, en deux ou trois mots (« Plus de Vie ») ; sans nom : « Version 2 »'),
      avec: z.string().optional().describe('Pour « comparer » : version à laquelle comparer (« Version 1 », nom ou id)'),
      ensemble: z.number().int().min(1).max(3).optional().describe("Pour « comparer » : Ensemble d'armes tenu (1 par défaut)"),
    },
  }, tool(async ({ action, build, nom, avec, ensemble }) => {
    const lui = `/api/builds/${encodeURIComponent(build || 'active')}`;
    const chemin = `${lui}/essai`;
    if (action === 'comparer') return formatEssai(await api('GET', `${lui}/comparer${q({ avec, ensemble })}`));
    if (action === 'ouvrir' || action === 'recommencer') {
      const { build: b, neuf } = await api('POST', chemin, { recommencer: action === 'recommencer', source: 'claude' });
      return { id: b.id, nom: b.name, message: `${neuf ? 'Copie neuve du build, ouverte' : "Labo déjà commencé, repris tel qu'il était (« comparer » dit ce qu'il change déjà)"}. Les autres outils agissent maintenant sur le labo ; le build principal ne change pas. Après tes modifications : action « comparer ».` };
    }
    if (action === 'enregistrer') {
      const b = await api('POST', `${chemin}/version`, { nom, source: 'claude' });
      return { id: b.id, nom: b.name, message: "Le contenu du labo est enregistré comme nouvelle version du build, maintenant ouverte. Les autres versions n'ont pas changé." };
    }
    if (action === 'quitter') {
      const { id } = await api('GET', lui);
      await api('POST', `/api/builds/${idVrai(id)}/activate`);
      return `Retour au build « ${(await api('GET', `/api/builds/${idVrai(id)}`)).name} ». Le labo est gardé.`;
    }
    if (action === 'supprimer') return `Labo vidé. Le build « ${(await api('DELETE', chemin)).name} » n'a pas changé.`;
    const { build: b, equipementGarde } = await api('POST', `${chemin}/appliquer`, { source: 'claude' });
    return [
      b.pending ? `Le contenu du labo est appliqué au build « ${b.name} », en brouillon : ${b.pendingChanges.join(', ')}. L'utilisateur doit valider.` : `Rien à appliquer : « ${b.name} » est déjà comme le labo.`,
      equipementGarde && "L'équipement importé du jeu n'a pas été remplacé : l'utilisateur doit d'abord équiper ces objets en jeu, puis réimporter son personnage.",
    ].filter(Boolean).join(' ');
  }));

  server.registerTool('valider_modifications', {
    title: 'Valider les modifications',
    description: "Enregistre le brouillon d'un build (équivaut au bouton « Valider » de l'interface). À utiliser seulement si l'utilisateur le demande, ou pour un build que tu viens de créer à sa demande.",
    inputSchema: { build: z.string().optional() },
  }, tool(async ({ build }) => {
    const b = await api('POST', `/api/builds/${encodeURIComponent(build || 'active')}/validate`);
    return `Modifications validées : « ${b.name} » est enregistré.`;
  }));

  server.registerTool('annuler_modifications', {
    title: 'Annuler les modifications',
    description: "Jette le brouillon d'un build et revient à sa version enregistrée. Seulement à la demande explicite de l'utilisateur.",
    inputSchema: { build: z.string().optional() },
  }, tool(async ({ build }) => {
    const b = await api('POST', `/api/builds/${encodeURIComponent(build || 'active')}/discard`);
    return `Brouillon annulé : « ${b.name} » est revenu à sa version enregistrée.`;
  }));

  server.registerTool('dupliquer_build', {
    title: 'Dupliquer un build',
    description: 'Copie un build (utile pour proposer une variante sans toucher l\'original).',
    inputSchema: { build: z.string().optional(), nom: z.string().optional() },
  }, tool(async ({ build, nom }) => {
    const b = await api('POST', `/api/builds/${encodeURIComponent(build || 'active')}/duplicate`, { name: nom });
    return { id: b.id, nom: b.name };
  }));

  server.registerTool('supprimer_build', {
    title: 'Supprimer un build',
    description: "Supprime définitivement un build. N'utiliser que si l'utilisateur l'a explicitement demandé.",
    inputSchema: { build: z.string(), confirmer: z.boolean().describe("Doit valoir true (demande explicite de l'utilisateur)") },
  }, tool(async ({ build, confirmer }) => {
    if (confirmer !== true) throw new Error("Suppression non confirmée : demande d'abord à l'utilisateur, puis mets « confirmer » à true.");
    const b = await api('GET', `/api/builds/${encodeURIComponent(build)}`);
    await api('DELETE', `/api/builds/${b.id}`);
    return `Build « ${b.name} » supprimé.`;
  }));

  // ---------- Arbre passif
  server.registerTool('rechercher_passifs', {
    title: 'Rechercher des passifs',
    description: "Cherche dans l'arbre passif (noms et effets, FR ou EN). Renvoie id, nom, type, effets et le nombre de points pour l'atteindre depuis l'arbre du build actif.",
    inputSchema: {
      recherche: z.string().describe('Mots-clés : ex « critique », « bouclier d\'énergie », « Resolute Technique »'),
      type: z.enum(['any', 'keystone', 'notable', 'normal', 'jewel']).optional().describe('keystone = Talent charnière, notable = Talent éminent, normal = Talent mineur'),
      ascendance: z.enum(['build', 'only', 'none', 'all']).optional().describe("build (défaut) : arbre + ascendance du build ; only : seulement ascendances ; none : sans ascendance ; all : tout"),
      limite: z.number().int().min(1).max(100).optional(),
      build: z.string().optional(),
    },
  }, tool(async ({ recherche, type, ascendance, limite, build }) =>
    api('GET', `/api/search/passives${q({ q: recherche, type, ascendancy: ascendance === 'build' ? undefined : ascendance, limit: limite, build })}`)));

  server.registerTool('details_passif', {
    title: "Détails d'un passif",
    description: "Détails d'un nœud (par id ou nom) : effets FR/EN, voisins, chemin depuis l'arbre actuel, et les trois Émotions liquides pour l'instiller sur une amulette, quand c'est possible.",
    inputSchema: { passif: z.string().describe('Id ou nom'), build: z.string().optional() },
  }, tool(async ({ passif, build }) => api('GET', `/api/passives/${encodeURIComponent(passif)}${q({ build })}`)));

  server.registerTool('allouer_passifs', {
    title: 'Allouer des passifs',
    description: "Alloue des passifs (ids ou noms FR/EN) en ajoutant automatiquement le chemin le plus court depuis l'arbre actuel. L'interface se met à jour et montre les nœuds ajoutés. Avec « ensemble » (1, 2 ou 3), les passifs sont payés en Points de Talent d'Ensemble d'armes et n'agissent qu'avec cet Ensemble d'armes (les Maîtrises d'arme du Maître d'armes ne s'attribuent que comme ça) ; les Talents charnières et châsses de joyau restent dans l'arbre commun, les passifs d'ascendance et les récompenses de quête sont toujours communs. Récompense de quête (nœud gratuit au centre de l'arbre) : s'alloue seule, sans chemin.",
    inputSchema: {
      passifs: z.array(z.union([z.string(), z.number()])).describe('Ids ou noms, dans l\'ordre souhaité'),
      attribut: z.enum(['Force', 'Dextérité', 'Intelligence']).optional().describe("Choix pour les nœuds d'attribut alloués"),
      ensemble: z.number().int().min(1).max(3).optional().describe("Ensemble d'armes n°1, 2 ou 3 (le n°3 seulement pour le Maître d'armes avec « Maître polyvalent ») ; absent = arbre commun"),
      variante: z.union([z.string(), z.number()]).optional().describe("Pour un nœud à variantes : variante à choisir (numéro, identifiant ou nom) ; sinon la première est choisie"),
      build: z.string().optional(),
      debloquer: z.boolean().optional().describe("Passif caché (details_passif le dit dans « passifCache ») : allouer aussi les passifs qu'il faut prendre avant lui. L'ascendance demandée doit déjà être celle du build"),
      montrer: z.boolean().optional().describe("Centrer l'interface sur le dernier passif (défaut : oui)"),
    },
  }, tool(async ({ passifs, attribut, ensemble, variante, debloquer, build, montrer }) => {
    const r = await ops(build, [{ op: 'allocate', nodes: passifs, attribute: attribut, weaponSet: ensemble, variant: variante, debloquer }, ...(attribut ? [{ op: 'setAllAttributes', attribute: attribut }] : [])]);
    const res = r.results[0];
    const added = res.added.flatMap((a) => a.path.map((p) => p.id));
    if (montrer !== false && res.added.length) {
      await ui({ action: 'focus', panel: 'tree', node: res.added[res.added.length - 1].target.id, highlight: added, weaponSet: ensemble || 0 });
    }
    const used = r.build.tree.nodes.length;
    return {
      alloues: res.added.map((a) => ({
        cible: a.target,
        pointsAjoutes: a.path.length,
        chemin: a.path.map((p) => p.name),
        ...(a.weaponSet ? { ensembleDArmes: a.weaponSet } : {}),
        ...(a.removed?.length ? { remplaces: a.removed.map((p) => p.name) } : {}),
      })),
      erreurs: res.errors,
      totalNoeudsAlloues: used,
    };
  }));

  server.registerTool('choisir_variante', {
    title: 'Choisir une variante',
    description: "Choisit la variante d'un passif à variantes déjà alloué (ex. « Leçons de guerre » / Lessons in War du Maître d'armes ; « Fils du chaos » de l'Acolyte de Chayula, récompenses de quête à choix comme « Reliques de clan »). Changer de variante retire les passifs révélés par l'ancienne. Sans « variante » : liste les choix possibles.",
    inputSchema: {
      passif: z.union([z.string(), z.number()]).describe('Id ou nom du passif à variantes (alloué)'),
      variante: z.union([z.string(), z.number()]).optional().describe('Numéro (1, 2…), identifiant ou nom de la variante'),
      build: z.string().optional(),
    },
  }, tool(async ({ passif, variante, build }) => {
    if (variante === undefined) {
      const d = await api('GET', `/api/passives/${encodeURIComponent(passif)}${q({ build })}`);
      if (!d.variantes) throw new Error(`« ${d.name} » n'a pas de variantes.`);
      return { passif: { id: d.id, nom: d.name }, alloue: d.allocated, varianteChoisie: d.varianteChoisie ?? null, variantes: d.variantes };
    }
    const r = await ops(build, [{ op: 'chooseVariant', node: passif, variant: variante }]);
    const res = r.results[0];
    await ui({ action: 'focus', panel: 'tree', node: res.node.id });
    return { passif: res.node, variante: res.variant, passifsRetires: res.removed.map((p) => p.name) };
  }));

  server.registerTool('retirer_passifs', {
    title: 'Retirer des passifs',
    description: "Désalloue des passifs (et tout ce qui n'est plus relié au départ).",
    inputSchema: { passifs: z.array(z.union([z.string(), z.number()])), build: z.string().optional() },
  }, tool(async ({ passifs, build }) => {
    const r = await ops(build, [{ op: 'deallocate', nodes: passifs }]);
    return { retires: r.results[0].removed };
  }));

  server.registerTool('apercu_chemin', {
    title: 'Aperçu de chemin',
    description: "Calcule (sans allouer) le chemin et le coût en points pour atteindre un passif, et le surligne dans l'interface.",
    inputSchema: { passif: z.string(), build: z.string().optional() },
  }, tool(async ({ passif, build }) => {
    const d = await api('GET', `/api/passives/${encodeURIComponent(passif)}${q({ build })}`);
    if (d.pathFromTree) await ui({ action: 'focus', panel: 'tree', node: d.id, preview: d.pathFromTree.map((p) => p.id) });
    return { passif: { id: d.id, nom: d.name, effets: d.stats }, dejaAlloue: d.allocated, coutEnPoints: d.pathFromTree ? d.pathFromTree.length : null, chemin: d.pathFromTree?.map((p) => p.name), ...(d.passifCache ? { passifCache: d.passifCache } : {}) };
  }));

  server.registerTool('choisir_attributs', {
    title: "Choisir les attributs",
    description: "Choisit Force / Dextérité / Intelligence pour les nœuds « +5 à n'importe quel Attribut » (un nœud précis, ou tous les nœuds alloués).",
    inputSchema: {
      attribut: z.enum(['Force', 'Dextérité', 'Intelligence']),
      noeud: z.number().int().optional().describe('Id du nœud ; absent = tous les nœuds d\'attribut alloués'),
      ecraser: z.boolean().optional().describe('Remplacer aussi les choix déjà faits (défaut : non)'),
      build: z.string().optional(),
    },
  }, tool(async ({ attribut, noeud, ecraser, build }) => {
    const r = await ops(build, [noeud ? { op: 'setAttribute', node: noeud, attribute: attribut } : { op: 'setAllAttributes', attribute: attribut, overwrite: ecraser }]);
    return r.results[0];
  }));

  server.registerTool('reinitialiser_arbre', {
    title: "Réinitialiser l'arbre",
    description: "Retire tous les passifs alloués du build.",
    inputSchema: { build: z.string().optional() },
  }, tool(async ({ build }) => {
    await ops(build, [{ op: 'resetTree' }]);
    return 'Arbre réinitialisé.';
  }));

  // ---------- Gemmes
  server.registerTool('rechercher_gemmes', {
    title: 'Rechercher des gemmes',
    description: "Cherche des gemmes (aptitude, soutien, esprit, méta, lignage) par nom, mot-clé ou description (FR/EN). Chaque gemme à graver appartient à une ou plusieurs familles de l'Artisanat de gemmes, liées à une classe : Masse=Guerrier, Bâton de combat=Moine, Arc=Rôdeuse, Arbalète=Mercenaire, Lance=Chasseresse, Élémentaire=Magicienne, Occulte=Sorcière, Primitif=Druide, Épée=Duelliste, Dague & Piège=Ombre (Hache et Fléau d'armes n'ont pas de classe jouable). Les soutiens ont aussi des familles mais restent utilisables par toutes les classes ; leur « catégorie de soutien » interdit d'en mettre deux de la même sur une aptitude. « obtention » dit comment l'avoir (taillable, Lignage, ascendance, objet) ; les gemmes qui ne se gravent plus (retirées du jeu ou obtention inconnue) sont masquées sauf avec inclure_indisponibles.",
    inputSchema: {
      recherche: z.string().optional(),
      type: z.enum(['any', 'skill', 'support', 'spirit', 'meta', 'lineage']).optional(),
      tag: z.string().optional().describe('Mot-clé exact, ex « Projectile », « Feu », « Minion »'),
      classe: z.string().optional().describe('Classe associée (FR/EN, ex « Moine », « Sorceress ») ou « commune »'),
      limite: z.number().int().min(1).max(100).optional(),
      inclure_indisponibles: z.boolean().optional().describe("Inclure les gemmes qui ne se gravent plus (retirées du jeu ou obtention inconnue)"),
    },
  }, tool(async ({ recherche, type, tag, classe, limite, inclure_indisponibles }) => api('GET', `/api/search/gems${q({ q: recherche, kind: type, tag, class: classe, limit: limite, all: inclure_indisponibles ? 1 : undefined })}`)));

  server.registerTool('details_gemme', {
    title: "Détails d'une gemme",
    description: "Fiche complète d'une gemme, tirée des fichiers du jeu : infobulle en français (palier, niveau, coût ou réservation d'Esprit, prérequis, arme requise, description, effets du niveau 1 au niveau maximal, qualité), familles, catégorie de soutien, types d'aptitude (pour la compatibilité) et façon de l'obtenir.",
    inputSchema: { gemme: z.string().describe('Nom FR/EN ou id') },
  }, tool(async ({ gemme }) => api('GET', `/api/gems/${encodeURIComponent(gemme)}`)));

  server.registerTool('ajouter_competence', {
    title: 'Ajouter une compétence',
    description: "Ajoute un groupe de gemmes au build : la première est la gemme d'aptitude, les suivantes ses gemmes de soutien.",
    inputSchema: {
      gemmes: z.array(z.string()).min(1).describe('[gemme principale, soutien 1, soutien 2, ...] (noms FR/EN)'),
      niveau: z.number().int().min(1).max(40).optional(),
      libelle: z.string().optional(),
      ensembles: ENSEMBLES.optional().describe(`${ENSEMBLES_AIDE} ; absent = tous`),
      build: z.string().optional(),
    },
  }, tool(async ({ gemmes, niveau, libelle, ensembles, build }) => {
    const r = await ops(build, [{ op: 'addSkill', gems: gemmes, level: niveau, label: libelle, ensembles }]);
    await ui({ action: 'focus', panel: 'skills' });
    return { id: r.results[0].skill.id, gemmes: r.results[0].gems, avertissements: r.results[0].warnings };
  }));

  server.registerTool('soutiens_compatibles', {
    title: 'Soutiens compatibles',
    description: "Liste les gemmes de soutien qui peuvent réellement modifier une aptitude donnée (types d'aptitude du jeu, types de Créatures compris), avec leur palier, leur catégorie de soutien (deux de la même catégorie sont interdites sur une aptitude) et l'arme exigée s'il y en a une. Pour une Gemme Méta (Déclenchement lors de Critiques, Blasphème, Invocation d'écuyer…), donne aussi les aptitudes qu'on peut enchâsser dedans (aptitudesAEnchasser) : elles s'ajoutent comme un soutien, dans les mêmes emplacements. À utiliser AVANT de choisir des soutiens.",
    inputSchema: {
      gemme: z.string().describe("Gemme d'aptitude (nom FR/EN)"),
      recherche: z.string().optional().describe('Filtre (ex : « foudre », « critique », « zone »)'),
      palier_max: z.number().int().optional().describe('Palier (tier) maximal, pour le leveling'),
      limite: z.number().int().min(1).max(200).optional(),
    },
  }, tool(async ({ gemme, recherche, palier_max, limite }) => api('GET', `/api/gems/${encodeURIComponent(gemme)}/supports${q({ q: recherche, maxTier: palier_max, limit: limite })}`)));

  server.registerTool('modifier_competence', {
    title: 'Modifier une compétence',
    description: "Remplace les gemmes, le libellé, l'activation ou les Ensembles d'armes d'un groupe de gemmes (id donné par lire_build).",
    inputSchema: {
      id: z.string(),
      gemmes: z.array(z.string()).optional(),
      libelle: z.string().optional(),
      active: z.boolean().optional(),
      ensembles: ENSEMBLES.optional().describe(`${ENSEMBLES_AIDE} ; [] = tous`),
      monstre: z.string().optional().describe("Pour « Adjonction spectrale » (tous les monstres) et « Domptage de bête » (les Bêtes) : le monstre capturé, par son nom FR ou EN (soutiens_compatibles sur cette gemme en donne la liste) ; '' = aucun. Ses dégâts et l'Esprit réservé en dépendent."),
      build: z.string().optional(),
    },
  }, tool(async ({ id, gemmes, libelle, active, ensembles, monstre, build }) => {
    const suite = [{ op: 'updateSkill', skillId: id, gems: gemmes, label: libelle, enabled: active, ensembles }];
    if (monstre !== undefined) suite.push({ op: 'chooseMonster', skillId: id, monster: monstre });
    const r = await ops(build, suite);
    return { gemmes: r.results[0].skill.gems.map((g) => g.gemId), ...(monstre !== undefined ? { monstre: r.results[1].gem } : {}), avertissements: r.results[0].warnings };
  }));

  server.registerTool('retirer_competence', {
    title: 'Retirer une compétence',
    description: 'Supprime un groupe de gemmes du build.',
    inputSchema: { id: z.string(), build: z.string().optional() },
  }, tool(async ({ id, build }) => {
    await ops(build, [{ op: 'removeSkill', skillId: id }]);
    return 'Compétence retirée.';
  }));

  // ---------- Objets
  server.registerTool('rechercher_objets', {
    title: 'Rechercher des objets',
    description: "Cherche dans les objets de la 1.0 (fichiers du jeu, noms FR officiels) : uniques, objets de base, affixes possibles sur une base (avec leur Palier : 1 = le meilleur, et leur niveau d'objet minimal) ou Augmentations (Runes, Noyaux d'âme, Idoles…) qu'on peut enchâsser dans une base. Donne aussi la façon d'obtenir chaque objet (« commentObtenir »), y compris pour les objets d'artisanat (type artisanat). « commentAmeliorer » dit comment faire évoluer un unique (échange secret dans une Carte, Enclume de Vérisium), et s'il doit être équipé. Filtrable par emplacement ou classe d'objet. Les Joyaux en font partie : emplacement « joyau ».",
    inputSchema: {
      recherche: z.string().optional().describe('Nom ou effet (FR ou EN)'),
      type: z.enum(['unique', 'base', 'affixe', 'rune', 'artisanat']).optional().describe("unique (défaut), base, affixe (demande « base »), rune (Augmentations, demande « base ») ou artisanat (orbes, essences, émotions liquides, présages…)"),
      base: z.string().optional().describe("Pour type affixe / rune : nom FR ou EN de la base, ex « Tiare kamasienne »"),
      genre: z.enum(['prefixe', 'suffixe', 'corruption']).optional().describe('Pour type affixe : préfixes, suffixes ou implicites de corruption'),
      niveau_objet: z.number().int().min(1).max(100).optional().describe("Pour type affixe : niveau de l'objet (les affixes de niveau plus haut sont exclus)"),
      emplacement: z.string().optional().describe('Helmet, Body Armour, Gloves, Boots, Amulet, Ring 1, Belt, Weapon 1, Weapon 2, Flask 1, Charm 1… ou « joyau »'),
      classe: z.string().optional().describe("Classe d'objet, ex « Bow », « Arc », « Pavois », « Foci »"),
      limite: z.number().int().min(1).max(200).optional(),
    },
  }, tool(async ({ recherche, type, base, genre, niveau_objet, emplacement, classe, limite }) => {
    return api('GET', `/api/search/items${q({ q: recherche, kind: type, base, genre, level: niveau_objet, slot: emplacement, class: classe, limit: limite })}`);
  }));

  server.registerTool('prix_marche', {
    title: 'Prix du marché',
    description: "Prix approximatif des objets, dans la ligue voulue : un Unique par son nom (« objet »), ou tout l'équipement d'un build avec le total de ses Uniques (sans « objet »). Les prix sont des estimations publiées par poe.ninja, pour les Uniques seulement : un objet Rare ou Magique n'a pas de prix automatique (il dépend de ses affixes), l'outil donne alors une recherche déjà remplie sur le marché officiel, que le joueur ouvre lui-même (compte Path of Exile demandé). Donne toujours la ligue et dis « environ » ; ne devine jamais un prix que l'outil ne donne pas. Ligues terminées : dernier prix connu. Standard, Hardcore et Early Access n'ont en général aucun prix publié.",
    inputSchema: {
      objet: z.string().optional().describe("Nom FR ou EN d'un Unique, ex « Sang de mage ». Sans lui : l'équipement du build"),
      ligue: z.string().optional().describe('Ex « Conquerors of Wraeclast », « HC Conquerors of Wraeclast », « Standard », « Hardcore », « Fate of the Vaal ». Défaut : la ligue en cours'),
      build: z.string().optional(),
      etape: z.string().optional().describe("Build évolutif : l'étape à lire (défaut : celle qui est ouverte)"),
    },
  }, tool(async ({ objet, ligue, build, etape }) => api('GET', `/api/marche/lire${q({ unique: objet, ligue, build, etape })}`)));

  server.registerTool('equiper_objet', {
    title: 'Équiper un objet',
    description: "Équipe un objet 1.0 dans un emplacement : un unique (par nom), un objet de base avec ses affixes (rare / magique : identifiants donnés par rechercher_objets type affixe, ou lignes de texte FR / EN avec leurs valeurs), ou le texte d'un objet copié en jeu (Ctrl+C, français ou anglais) ou de Path of Building. L'objet est enregistré en structure (base, affixes du jeu, valeurs, Palier). Refuse un objet qui ne va pas dans l'emplacement. Personnage importé du jeu : son équipement ne se modifie pas, l'outil refuse ; ouvre d'abord son labo (outil labo_build), où tout se modifie. Emplacements en plus selon le build : Bague 3, Charmes 4 à 6, Ensemble d'armes n°3, Pièces de Prospéro. ÉCUYER (Chevalier, « Invocation d'écuyer ») : il a son équipement, qui n'agit que sur lui : « Squire Weapon 1 », « Squire Weapon 2 », « Squire Helmet », « Squire Body Armour », « Squire Gloves », « Squire Boots » ; sans arme, ses dégâts ne se calculent pas. AMULETTE : un Talent éminent instillé s'ajoute dans « mods » avec la ligne « Attribue <nom du talent> » (details_passif donne les trois Émotions liquides de la recette). ARMES : chaque Ensemble d'armes a les siennes ; « tous_les_ensembles » met le même objet dans tous (les passifs propres à chaque ensemble changent alors avec la même arme). JOYAUX : une Châsse de Joyau attribuée dans l'arbre (« Jewel » suivi de l'id du nœud), une Châsse d'un objet équipé (« Ring 1 Jewel Socket 1 »), ou « joyau » : la première Châsse libre. Bases : Rubis (Force), Émeraude (Dextérité), Saphir (Intelligence), Diamant, et les mêmes « perdus dans le temps », qui renforcent les passifs attribués de leur rayon. 2 préfixes et 2 suffixes au plus.",
    inputSchema: {
      emplacement: z.string().describe("Ex : « Casque », « Helmet », « Bague 2 », « Weapon 1 », « Arme principale (Ensemble d'armes n°2) », « joyau », « Jewel 11753 »"),
      unique: z.string().optional().describe("Nom d'un objet unique"),
      variante: z.union([z.number().int().min(1), z.array(z.number().int().min(1))]).optional().describe("Variante d'un unique qui en a plusieurs ; liste pour ceux qui en ont plusieurs à la fois (Morior Invictus : 3, Splendeur d'Atziri : 2, Sang de mage : 4)"),
      base: z.string().optional().describe("Nom de l'objet de base (pour un rare / magique / normal)"),
      nom: z.string().optional().describe("Nom de l'objet rare"),
      rarete: z.enum(['NORMAL', 'MAGIC', 'RARE']).optional(),
      mods: z.array(z.string()).optional().describe("Affixes : identifiants du jeu (ex « IncreasedLife10 ») ou lignes FR / EN (ex « +170 de Vie maximale »)"),
      implicites: z.array(z.string()).optional().describe('Implicites, si différents de ceux de la base'),
      runes: z.array(z.string()).optional().describe('Augmentations enchâssées (nom FR / EN ou identifiant)'),
      niveau_objet: z.number().int().min(1).max(100).optional(),
      qualite: z.number().int().min(0).max(30).optional(),
      texte: z.string().optional().describe("Texte complet de l'objet (copié du jeu ou de PoB)"),
      tous_les_ensembles: z.boolean().optional().describe("Arme ou main secondaire seulement : true = verrouiller à tous les Ensembles d'armes (remplace celles des autres ensembles), false = déverrouiller"),
      build: z.string().optional(),
    },
  }, tool(async ({ emplacement, unique, variante, base, nom, rarete, mods, implicites, runes, niveau_objet, qualite, texte, tous_les_ensembles, build }) => {
    // déverrouiller d'abord : l'objet ne va alors que dans cet emplacement
    if (tous_les_ensembles === false) await ops(build, [{ op: 'lockWeapon', slot: emplacement, lock: false }]);
    const r = await ops(build, [{ op: 'equip', slot: emplacement, unique, variante, base, name: nom, rarity: rarete, mods, implicits: implicites, runes, itemLevel: niveau_objet, quality: qualite, text: texte }, ...(tous_les_ensembles ? [{ op: 'lockWeapon', slot: emplacement }] : [])]);
    await ui({ action: 'focus', panel: 'items', slot: r.results[0].slot });
    const res = r.results[0];
    const it = res.item;
    return {
      emplacement: res.slot,
      objet: { nom: it.name, base: it.base, rarete: it.rarity, proprietes: it.properties, prerequis: it.requirements, implicites: it.implicitsFr, ...(it.instillesFr ? { instilles: it.instillesFr } : {}), runes: it.socketedFr, mods: it.explicitsFr },
      ...(r.results[1]?.remplaces?.length ? { remplaceAussi: r.results[1].remplaces } : {}),
      ...(res.warnings?.length ? { avertissements: res.warnings } : {}),
    };
  }));

  server.registerTool('retirer_objet', {
    title: 'Retirer un objet',
    description: "Vide un emplacement d'équipement ou une Châsse de Joyau. Impossible sur l'équipement importé du jeu : ouvre d'abord le labo du build (labo_build).",
    inputSchema: { emplacement: z.string().describe('Ex : « Casque », « Bague 2 », « Jewel 11753 »'), build: z.string().optional() },
  }, tool(async ({ emplacement, build }) => {
    await ops(build, [{ op: 'unequip', slot: emplacement }]);
    return 'Objet retiré.';
  }));

  // ---------- Notes, PoB, interface
  server.registerTool('glossaire', {
    title: 'Glossaire officiel du jeu',
    description: "Termes officiels du client français avec leur définition officielle (les mots soulignés dans l'interface). Avec « recherche » : les termes correspondants et leur définition (FR ou EN accepté, ex. « Électrocution », « shock », « Pénétration »). Sans argument : la liste complète des termes officiels. À consulter avant d'écrire des notes pour employer le bon vocabulaire.",
    inputSchema: { recherche: z.string().optional(), limite: z.number().int().min(1).max(50).optional() },
  }, tool(async ({ recherche, limite }) => {
    if (!recherche) {
      const r = await api('GET', '/api/glossary');
      return `${r.nombre} termes officiels :\n${r.termes.join(' · ')}`;
    }
    let res = await api('GET', `/api/glossary${q({ q: recherche, limit: limite })}`);
    if (!res.length) {
      // terme anglais ou jargon : on propose l'équivalent officiel
      const chk = await api('POST', '/api/glossary/check', { text: recherche });
      const prop = chk.aCorriger[0]?.proposition;
      if (prop) res = await api('GET', `/api/glossary${q({ q: prop.replace(/\s*\(.*$/, ''), limit: limite })}`);
      if (prop) return { equivalentOfficiel: prop, termes: res };
    }
    return res;
  }));

  server.registerTool('verifier_texte', {
    title: 'Vérifier le vocabulaire',
    description: "Vérifie un texte (notes, explication) : liste les termes officiels reconnus (qui seront soulignés) et le jargon / l'anglais à remplacer, avec le terme officiel proposé.",
    inputSchema: { texte: z.string() },
  }, tool(async ({ texte }) => api('POST', '/api/glossary/check', { text: texte })));

  server.registerTool('ecrire_notes', {
    title: 'Écrire des notes',
    description: "Écrit dans les notes du build (Markdown) : explications, ordre de progression, conseils. Visible dans la page Notes.",
    inputSchema: { texte: z.string(), ajouter: z.boolean().optional().describe('Ajouter à la suite (défaut : remplacer)'), build: z.string().optional() },
  }, tool(async ({ texte, ajouter, build }) => {
    const r = await ops(build, [{ op: 'setNotes', notes: texte, append: !!ajouter }]);
    await ui({ action: 'focus', panel: 'notes' });
    const chk = await api('POST', '/api/glossary/check', { text: r.build.notes || texte });
    return {
      message: 'Notes enregistrées (en brouillon si le build est enregistré : l\'utilisateur valide).',
      termesOfficielsSoulignes: chk.termesOfficielsReconnus,
      aCorriger: chk.aCorriger,
      consigne: chk.aCorriger.length ? 'Des termes non officiels ont été détectés : réécris les notes avec ecrire_notes en utilisant les propositions (vérifie au besoin avec glossaire).' : 'Vocabulaire conforme.',
    };
  }));

  server.registerTool('importer_pob', {
    title: 'Importer un build PoB',
    description: 'Importe un build depuis un code Path of Building PoE2 ou un lien pobb.in / poe.ninja, et l\'ouvre dans l\'interface.',
    inputSchema: { code_ou_lien: z.string(), nom: z.string().optional() },
  }, tool(async ({ code_ou_lien, nom }) => {
    const r = await api('POST', '/api/pob/import', { code: code_ou_lien, name: nom, source: 'claude' });
    return { id: r.build.id, nom: r.build.name, classe: r.build.class, ascendance: r.build.ascendancy, niveau: r.build.level, avertissements: r.warnings };
  }));

  server.registerTool('exporter_pob', {
    title: 'Exporter vers PoB',
    description: "Génère un code d'import Path of Building PoE2 pour le build (pour calculer les DPS dans PoB).",
    inputSchema: { build: z.string().optional() },
  }, tool(async ({ build }) => (await api('GET', `/api/builds/${encodeURIComponent(build || 'active')}/pob`)).code));

  server.registerTool('naviguer_interface', {
    title: "Naviguer dans l'interface",
    description: "Pilote l'interface graphique : ouvrir une page, centrer l'arbre sur un passif, surligner des nœuds, ouvrir une fiche de gemme/objet.",
    inputSchema: {
      panneau: z.enum(['etapes', 'comparer', 'arbre', 'equipement', 'gemmes', 'stats', 'degats', 'notes', 'wiki', 'mes_builds']).optional().describe("Page à ouvrir (« etapes » = les étapes d'un build évolutif et ce qui change de l'une à l'autre, « comparer » = ce que le labo ouvert change à son build, ou une version à la version 1, « stats » = page Personnage, « degats » = dégâts théoriques des aptitudes, « wiki » = tous les passifs, gemmes, uniques, bases et objets d'artisanat). Celles du build ouvert, de l'essai ou du bac à sable s'il est actif. Si l'utilisateur est en train d'écrire, il reçoit un message avec un bouton « Voir » à la place"),
      centrer_sur: z.union([z.string(), z.number()]).optional().describe('Id ou nom de passif à centrer'),
      surligner: z.array(z.union([z.string(), z.number()])).optional().describe('Passifs à surligner (ids ou noms)'),
      zoom: z.number().min(0.05).max(2).optional(),
      recherche_wiki: z.string().optional().describe('Texte à rechercher dans tout le wiki (passifs, gemmes, uniques, bases, artisanat, augmentations, recettes de Délire, uniques à améliorer, glossaire), en français ou en anglais'),
      ensemble: z.number().int().min(1).max(3).optional().describe("Ensemble d'armes à montrer : toutes les valeurs affichées deviennent celles de cet ensemble"),
    },
  }, tool(async ({ panneau, centrer_sur, surligner, zoom, recherche_wiki, ensemble }) => {
    const panelMap = { etapes: 'etapes', comparer: 'comparer', arbre: 'tree', equipement: 'items', gemmes: 'skills', stats: 'stats', degats: 'degats', notes: 'notes', wiki: 'library', mes_builds: 'builds' };
    const resolveId = async (ref) => (/^\d+$/.test(String(ref)) ? Number(ref) : (await api('GET', `/api/passives/${encodeURIComponent(ref)}`)).id);
    const node = centrer_sur !== undefined ? await resolveId(centrer_sur) : undefined;
    const highlight = surligner ? await Promise.all(surligner.map(resolveId)) : undefined;
    const r = await ui({ action: 'focus', panel: panneau ? panelMap[panneau] : node ? 'tree' : undefined, node, highlight, zoom, search: recherche_wiki, ensemble });
    if (!r?.uiClients) return `Commande envoyée, mais l'interface n'est pas ouverte${openInterface ? ' (utilise ouvrir_interface)' : ''}.`;
    return 'Interface mise à jour.';
  }));

  server.registerTool('afficher_message', {
    title: 'Afficher un message',
    description: "Affiche un encart signé de ton nom dans l'interface (explication courte, conseil). Markdown simple accepté.",
    inputSchema: { texte: z.string(), titre: z.string().optional() },
  }, tool(async ({ texte, titre }) => {
    const r = await ui({ action: 'message', title: titre, text: texte });
    return r?.uiClients ? 'Message affiché.' : "L'interface n'est pas ouverte.";
  }));

  return server;
}
