// Un build en texte simple, pour une IA : ce qu'il contient, et ce qui sépare deux de ses versions. Sert aux outils MCP
// (src/mcp/tools.mjs) et au message qu'on envoie à son IA depuis la page Notes (discussion.mjs).
// Sans module Node : navigateur, serveur et outils MCP.

/** s : le résumé d'un build (route /api/builds/:id/summary). */
export function formatSummary(s) {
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
  if (s.equipement) L.push("Équipement du jeu, tel qu'importé : il ne se modifie pas. Pour essayer d'autres objets, passe par son labo (labo_build) ou par une annexe (creer_annexe) : tout s'y modifie.");
  if (s.armesPartagees?.length) L.push(`Verrouillé à tous les Ensembles d'armes (le même objet dans chacun) : ${s.armesPartagees.map((x) => (x === 'Weapon 1' ? 'arme principale' : 'main secondaire')).join(', ')}.`);
  if (s.chassesVides?.length) L.push(`Châsses de Joyau attribuées et vides (equiper_objet, emplacement = l'identifiant entre crochets) :\n${s.chassesVides.map((c) => `- [${c.slot}] ${c.label}`).join('\n')}`);
  L.push(`\n## Statistiques cumulées de l'arbre passif\n${s.passiveStats.join('\n') || '(aucune)'}`);
  if (s.itemStats.length) L.push(`\n## Statistiques cumulées de l'équipement\n${s.itemStats.join('\n')}`);
  if (s.notes) L.push(`\n## Notes\n${s.notes}`);
  return L.join('\n');
}

export const dire = (mot, texte) => (texte ? [`- ${mot} : ${texte}`] : []);

/** Ce qu'il faut faire pour aller d'un état du build à un autre (nommerPassage, src/core/etapes.mjs). */
export function formatPassage(e) {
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

/** Ce que le labo change à son build, ou une version à une autre. */
export function formatEssai(c) {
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
