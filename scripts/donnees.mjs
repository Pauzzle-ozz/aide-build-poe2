// Génère les données 1.0 de data/ à partir de l'export du jeu (`npm run jeu`) et de Path of Building.
// Usage : npm run donnees [-- arbre] [-- gemmes] [-- objets] [-- glossaire] [-- monde] ;
// npm run donnees -- calcul, npm run donnees -- migration, npm run donnees -- marche (à part)
//
// Remplace pas à pas l'ancienne chaîne 0.5 (`npm run data`, scripts/build-data.mjs) pendant l'Acte 2 :
// S2 = arbre (data/tree.json) ; S4 = gemmes (data/gems.json, data/gem-levels.json, et data/gem-valeurs.json depuis S26) ; S5 = objets (data/bases.json,
// data/mods.json, data/stat-texts.json, data/socketables.json, data/uniques.json, data/artisanat.json ; E4 = data/obtention.json, E6 = data/ameliorations.json ; l'interface les lit depuis S6,
// data/items.json 0.5 a été retiré) ; S7 = glossaire (data/glossary.json, table KeywordPopups + formes relevées dans
// les textes du jeu) ; S26 = zones, mécaniques et monnaies du wiki (data/monde.json) ; S9 = instantané 0.5 pour migrer les anciens builds (data/migration-0.5.json, seulement sur
// demande : il ne dépend pas de l'export du jeu, voir scripts/data/migration-05.mjs).
// S12 = moteur de calcul (data/calc/ : texte → modificateurs, valeurs de départ, aptitudes ; docs/couverture-calcul.md et les résultats
// de référence de Path of Building dans test/fixtures/calc/), seulement sur demande : il fait tourner PoB (Python 3, sous
// Windows). À refaire après une mise à jour du jeu ou de PoB : le test calcul-donnees le rappelle.
// S31 = identifiants des affixes sur le marché officiel (data/marche.json), seulement sur demande : lus dans Path of Building.
// data/meta.json est réécrit à chaque fois. Quand tous les domaines sont faits, le rapport de couverture du français
// (docs/couverture-fr.md : textes officiels, traduits par le projet, encore en anglais) l'est aussi (S10).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DATA_DIR, POB_DIR, ROOT } from './lib/paths.mjs';
import { metaExport, dossierExport } from './data/jeu/index.mjs';
import { buildTree, VERSION_ARBRE } from './data/tree.mjs';
import { buildGems } from './data/gems.mjs';
import { buildItems } from './data/items.mjs';
import { buildArtisanat } from './data/artisanat.mjs';
import { buildObtention } from './data/obtention.mjs';
import { buildAmeliorations } from './data/ameliorations.mjs';
import { buildGlossary } from './data/glossary.mjs';
import { buildMonde } from './data/monde.mjs';
import { buildMigration05 } from './data/migration-05.mjs';
import { buildMarche } from './data/marche.mjs';
import { maison } from './data/maison.mjs';
import { resumeCouverture, rapportCouverture } from './data/couverture-fr.mjs';

const DOMAINES = ['arbre', 'gemmes', 'objets', 'glossaire', 'monde'];
// domaines faits seulement quand on les demande
const A_PART = ['calcul', 'migration', 'marche'];
const demandes = process.argv.slice(2);
for (const d of demandes) {
  if (!DOMAINES.includes(d) && !A_PART.includes(d)) {
    console.error(`Domaine inconnu : « ${d} » (connus : ${[...DOMAINES, ...A_PART].join(', ')})`);
    process.exit(1);
  }
}
const veut = (d) => (demandes.length === 0 && !A_PART.includes(d)) || demandes.includes(d);

function enregistrer(nom, donnees) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const fichier = path.join(DATA_DIR, nom);
  fs.writeFileSync(fichier, JSON.stringify(donnees));
  const mo = fs.statSync(fichier).size / 1024 / 1024;
  console.log(`  -> data/${nom} (${mo.toFixed(2)} Mo)`);
  if (mo >= 25) throw new Error(`data/${nom} dépasse 25 Mio (limite de Cloudflare Pages) : à découper`);
}

function versionPob() {
  const out = { version: null, commit: null };
  try {
    out.version = fs.readFileSync(path.join(POB_DIR, 'manifest.xml'), 'utf8').match(/<Version number="([^"]+)"/)?.[1] || null;
  } catch {}
  try {
    out.commit = execFileSync('git', ['-C', POB_DIR, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {}
  return out;
}

/** Couverture du français : résumé à l'écran, et rapport complet quand tous les domaines viennent d'être faits. */
function couverture(jeu) {
  const r = maison().rapport();
  for (const l of resumeCouverture(r)) console.log(l);
  if (!DOMAINES.every(veut)) return;
  const fichier = path.join(ROOT, 'docs', 'couverture-fr.md');
  fs.writeFileSync(fichier, rapportCouverture(r, jeu));
  console.log('  -> docs/couverture-fr.md');
}

async function main() {
  if (!fs.existsSync(POB_DIR)) throw new Error('Path of Building est absent (sources/PathOfBuilding-PoE2) : lancez « npm run setup ».');
  dossierExport(); // lève une erreur claire si l'export du jeu manque
  const jeu = metaExport();
  console.log(`Jeu ${jeu.libelle || jeu.version} (build ${jeu.buildid}), Path of Building ${versionPob().version}`);

  let tree = null;
  if (veut('arbre')) {
    console.log('Arbre passif...');
    tree = await buildTree();
    const bilan = tree._bilan;
    delete tree._bilan;
    enregistrer('tree.json', tree);
    console.log(
      `  ${bilan.noeuds} nœuds, ${tree.classes.length} classes ; textes du jeu pour ${bilan.rangeesLues} passifs et options ; ` +
        `traduits par le projet : ${bilan.nomsMaison} noms, ${bilan.lignesMaison} lignes ; ` +
        `${tree.points.quests} Points de Talent d'Ensemble d'armes de quêtes`,
    );
    for (const a of bilan.avertissements) console.warn(`  ! ${a}`);
  }

  if (veut('gemmes')) {
    console.log('Gemmes...');
    // les gemmes conférées par une ascendance ont besoin des ascendances de l'arbre
    tree ||= JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'tree.json'), 'utf8'));
    const { gems, levels, valeurs, _bilan: b } = buildGems({ tree });
    enregistrer('gems.json', gems);
    enregistrer('gem-levels.json', levels);
    enregistrer('gem-valeurs.json', valeurs);
    const parObtention = Object.entries(b.parObtention).map(([k, v]) => `${v} ${k}`).join(', ');
    console.log(
      `  ${gems.length} gemmes (${parObtention}) ; ${b.ecartees} écartées ([DNT], Coming Soon…), ${b.doublons} en double ; ` +
        `traduits par le projet : ${b.lignesMaison} lignes d'effet sur ${b.lignes}, ${b.nomsMaison} noms`,
    );
    if (b.fonctionsInconnues.length) console.warn(`  ! fonctions de format inconnues : ${b.fonctionsInconnues.join(', ')}`);
  }

  if (veut('objets')) {
    console.log('Objets...');
    // les aptitudes conférées par les bases et les uniques renvoient aux gemmes
    const gems = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'gems.json'), 'utf8'));
    const r = buildItems({ gems });
    const b = r._bilan;
    enregistrer('bases.json', r.bases);
    enregistrer('mods.json', r.mods);
    enregistrer('stat-texts.json', r.statTexts);
    enregistrer('socketables.json', r.socketables);
    enregistrer('uniques.json', r.uniques);
    const artisanat = buildArtisanat();
    enregistrer('artisanat.json', artisanat);
    const possibles = r.mods.mods.filter((m) => m.possible).length;
    console.log(
      `  ${r.bases.bases.length} bases (${r.bases.bases.filter((x) => !x.cachee).length} proposées, ${b.basesMaison} noms traduits par le projet) dans ${r.bases.classes.length} classes ; ` +
        `${r.mods.mods.length} mods (${possibles} possibles, ${b.modsMaison} textes traduits par le projet) ; ` +
        `${r.statTexts.descriptions.length} descriptions de stats ; ${r.socketables.augmentations.length} Augmentations ; ` +
        `${r.uniques.uniques.length} uniques (${b.uniques.lignesMaison} lignes traduites par le projet) ; ${artisanat.objets.length} objets d'artisanat`,
    );
    if (b.fonctionsInconnues.length) console.warn(`  ! fonctions de format inconnues : ${b.fonctionsInconnues.join(', ')}`);
    if (b.fonctionsNonResolues.length) console.warn(`  ! noms non résolus (fonctions de recherche) : ${b.fonctionsNonResolues.join(', ')}`);
    if (b.uniques.sansBase.length) console.warn(`  ! uniques sans base : ${b.uniques.sansBase.join(', ')}`);
    for (const a of b.avertissements) console.warn(`  ! ${a}`);
  }

  if (veut('gemmes') || veut('objets')) {
    const lire = (n) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${n}.json`), 'utf8'));
    console.log('Uniques à améliorer...');
    const ameliorations = buildAmeliorations({ bases: lire('bases'), uniques: lire('uniques'), artisanat: lire('artisanat') });
    const { inconnus } = ameliorations._bilan;
    delete ameliorations._bilan;
    enregistrer('ameliorations.json', ameliorations);
    console.log(`  ${Object.keys(ameliorations.forges).length} uniques à l'Enclume de Vérisium (${ameliorations.sansFiche.length} autres ont une recette, sans être dans la liste des uniques), ${ameliorations.facons.length} autres façons`);
    if (inconnus.length) console.warn(`  ! à vérifier (scripts/data/ameliorations-sources.mjs) : ${inconnus.join(' ; ')}`);
    console.log("Comment obtenir chaque objet...");
    const r = buildObtention({ gems: lire('gems'), tree: lire('tree'), bases: lire('bases'), uniques: lire('uniques'), socketables: lire('socketables'), artisanat: lire('artisanat'), ameliorations });
    const b = r._bilan;
    delete r._bilan;
    enregistrer('obtention.json', r);
    const nb = (d) => Object.keys(r[d]).length;
    console.log(`  ${nb('artisanat')} objets d'artisanat, ${nb('augmentations')} Augmentations, ${nb('gemmes')} gemmes, ${nb('uniques')} uniques, ${nb('bases')} bases ; ${Object.keys(r.sources).length} sources`);
    if (b.inconnus.length) console.warn(`  ! sources notées pour un objet que le jeu n'a pas (scripts/data/obtention-sources.mjs) : ${b.inconnus.join(', ')}`);
    if (b.inutiles.length) console.log(`  sources sans objet pour l'instant : ${b.inutiles.join(', ')}`);
  }

  if (veut('glossaire')) {
    console.log('Glossaire...');
    const g = buildGlossary();
    const b = g._bilan;
    delete g._bilan;
    enregistrer('glossary.json', g);
    console.log(
      `  ${b.termes} termes (${b.maison} traduits par le projet ; écartés : ${b.ecartees} internes, ` +
        `${b.refAffixes} affixes, ${b.objetsSansDescription} objets sans description) ; ${b.formes} formes FR et ${b.formesEn} formes EN ` +
        `relevées dans ${b.sources.tables} tables et ${b.sources.csd} fichiers de descriptions`,
    );
    if (b.liensSansCible.length) console.warn(`  ! liens du jeu vers un terme absent (laissés en texte) : ${b.liensSansCible.map(([k, n]) => `${k} (${n})`).join(', ')}`);
  }

  if (veut('monde')) {
    console.log('Zones, mécaniques et monnaies...');
    const lire = (n) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${n}.json`), 'utf8'));
    const monde = buildMonde({ glossary: lire('glossary'), tree: lire('tree'), artisanat: lire('artisanat'), socketables: lire('socketables'), gems: lire('gems'), obtention: lire('obtention') });
    const { inconnus } = monde._bilan;
    delete monde._bilan;
    enregistrer('monde.json', monde);
    console.log(`  ${monde.zones.filter((z) => z.acte).length} zones de campagne, ${monde.zones.filter((z) => !z.acte).length} de fin de jeu, ${monde.quetes.length} quêtes, ${monde.recompenses.length} récompenses permanentes, ${monde.mecaniques.length} mécaniques, ${monde.monnaies.length} monnaies`);
    if (inconnus.length) console.warn(`  ! à vérifier (scripts/data/monde-sources.mjs) : ${inconnus.join(' ; ')}`);
  }

  if (veut('marche')) {
    console.log('Identifiants du marché officiel...');
    const { ids, noms, _sans } = buildMarche();
    enregistrer('marche.json', { ids, noms });
    console.log(`  ${Object.keys(ids).length} lignes d'affixes reconnues ; ${_sans.length} que le marché n'a pas ; ${Object.keys(noms).length} noms d'Uniques sans fiche`);
    if (demandes.every((d) => d === 'marche')) return console.log('Terminé (data/meta.json inchangé).');
  }

  if (veut('calcul')) {
    console.log('Moteur de calcul (Path of Building tourne environ une minute et demie)...');
    const { construireLignes, bilanCouverture, empreinteLignes, rapportCouverture } = await import('./calc/lignes.mjs');
    const { construireBase } = await import('./calc/base.mjs');
    const { construireAptitudes } = await import('./calc/aptitudes.mjs');
    const { construireReference } = await import('./calc/reference.mjs');
    const { construireDegats, fabriquerCasCreatures, fabriquerCasLies, fabriquerCasReglages } = await import('./calc/banc-degats.mjs');
    const { chargerReference } = await import('./calc/comparer.mjs');
    const { loadData } = await import('../src/server/data.mjs');
    const { finaliserObjet } = await import('../src/core/items-model.mjs');
    const lire = (n) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${n}.json`), 'utf8'));
    const v = versionPob();
    const r = construireLignes({ tree: lire('tree'), mods: lire('mods'), statTexts: lire('stat-texts'), uniques: lire('uniques'), socketables: lire('socketables'), bases: lire('bases') });
    const provenance = { pob: v.version, commit: v.commit, empreinte: empreinteLignes(r.collecte) };
    fs.mkdirSync(path.join(DATA_DIR, 'calc'), { recursive: true });
    enregistrer('calc/lignes.json', { provenance, lignes: r.lignes });
    enregistrer('calc/base.json', construireBase());
    const { aptitudes: catalogue, monstres } = construireAptitudes();
    enregistrer('monstres.json', monstres);
    enregistrer('calc/aptitudes.json', { provenance: { pob: v.version, commit: v.commit }, ...catalogue });
    fs.writeFileSync(path.join(ROOT, 'docs', 'couverture-calcul.md'), rapportCouverture(r, { jeu: jeu.libelle || jeu.version, pob: v.version }));
    console.log('  -> docs/couverture-calcul.md');
    for (const [s, b] of Object.entries(bilanCouverture(r))) console.log(`  ${s} : ${b.comprises} lignes comprises sur ${b.total} (${b.pct} %), dont ${b.maison} traduites par le projet`);
    for (const a of r.avertissements) console.warn(`  ! ${a}`);
    const donnees = loadData();
    const ref = construireReference(donnees);
    const complets = structuredClone(ref.builds);
    for (const b of complets) for (const it of Object.values(b.items)) finaliserObjet(donnees.objets, it);
    const degats = await construireDegats(donnees, catalogue, complets);
    const dossier = path.join(ROOT, 'test', 'fixtures', 'calc');
    fs.mkdirSync(dossier, { recursive: true });
    fs.writeFileSync(path.join(dossier, 'builds.json'), `[\n${ref.builds.map((b) => JSON.stringify(b)).join(',\n')}\n]\n`);
    fs.writeFileSync(path.join(dossier, 'pob.json'), `{\n${Object.entries(ref.pob).map(([k, x]) => `${JSON.stringify(k)}:${JSON.stringify(x)}`).join(',\n')}\n}\n`);
    const ecrireCas = (nom, liste) => fs.writeFileSync(path.join(dossier, `${nom}.json`), `[\n${liste.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
    ecrireCas('degats', degats);
    // plusieurs aptitudes qui se servent les unes des autres (déclenchements, Cris de guerre), et les Créatures
    const lies = await construireDegats(donnees, catalogue, complets, fabriquerCasLies(donnees, catalogue, complets));
    ecrireCas('lies', lies);
    const creatures = await construireDegats(donnees, catalogue, complets, fabriquerCasCreatures(donnees, catalogue, complets));
    ecrireCas('creatures', creatures);
    // les réglages de la page Dégâts, sur des aptitudes choisies parmi celles qu'on vient de calculer
    const { cas, sansEffet } = fabriquerCasReglages(degats, { data: donnees, ...chargerReference(donnees) });
    const reglages = await construireDegats(donnees, catalogue, complets, cas);
    ecrireCas('reglages', reglages);
    console.log(`  -> test/fixtures/calc (${ref.builds.length} builds de référence, ${degats.length} aptitudes, ${lies.length} déclenchements et Cris, ${creatures.length} aptitudes de Créatures, ${reglages.length} réglages, dont ${sansEffet.length} sans effet sur ces aptitudes)`);
    if (demandes.every((d) => A_PART.includes(d) && d !== 'migration')) return console.log('Terminé (data/meta.json inchangé).');
  }

  if (veut('migration')) {
    console.log('Instantané 0.5 (migration des anciens builds)...');
    const m = buildMigration05();
    const b = m._bilan;
    delete m._bilan;
    enregistrer('migration-0.5.json', m);
    console.log(`  ${b.noeuds} passifs (${b.options} effets propres à une classe), ${b.gemmes} gemmes, ${b.bases} bases et ${b.uniques} uniques renommés`);
    if (demandes.every((d) => A_PART.includes(d))) return console.log('Terminé (data/meta.json inchangé).');
  }

  console.log('Couverture du français...');
  couverture(jeu);

  const pob = versionPob();
  const meta = {
    generatedAt: new Date().toISOString(),
    jeu: { version: jeu.libelle || jeu.version, buildid: jeu.buildid, schema: jeu.schema?.version ?? null },
    pob: { version: pob.version, commit: pob.commit },
    arbre: VERSION_ARBRE,
  };
  enregistrer('meta.json', meta);
  console.log('Terminé.');
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
