// Construit data/migration-0.5.json : ce qu'il faut savoir de la version 0.5 pour migrer les builds enregistrés
// avec l'outil 0.5 (session S9, voir src/core/migration.mjs). Usage : npm run donnees -- migration
//
// Ce fichier ne décrit QUE la 0.5 (instantané figé) : la comparaison avec les données 1.0 se fait à l'ouverture du
// build, contre les données du moment (data/tree.json…). Il n'a donc pas à être régénéré à chaque correctif du jeu.
//
// Sources (cette machine seulement) :
//  - données de l'outil 0.5 dans l'historique git (commit DONNEES_05, dernier commit de `main` avant la 1.0) :
//    data/tree.json (noms et effets FR / EN), data/gems.json (noms des gemmes) ;
//  - Path of Building : TreeData/0_5/tree.json (effets propres à une classe, que l'outil 0.5 ne gardait pas),
//    Data/RenamedBases_1_0.lua (bases renommées en 1.0) et Modules/Data.lua (`renamedUniques`).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, POB_DIR, POB_DATA } from '../lib/paths.mjs';
import { signatureEffet } from '../../src/core/migration.mjs';

export const DONNEES_05 = '7dc897ac00183b0373ba7fc5ffada1f66a6b167d';

// Gemmes retirées en 1.0 et celle qui les remplace (recherche 05-gemmes.md § 3.5 : le jeu garde l'objet gemme
// mais le fait pointer vers un autre effet)
const GEMMES_REMPLACEES = {
  'Metadata/Items/Gems/SkillGemShockburstRounds': 'Metadata/Items/Gems/SkillGemGalvanicRounds',
  'Metadata/Items/Gems/SkillGemGalvanicShards': 'Metadata/Items/Gems/SkillGemShockburstShards',
  'Metadata/Items/Gems/SkillGemLightningPenetrationSupport': 'Metadata/Items/Gems/SkillGemElementalPenetrationSupport',
  'Metadata/Items/Gems/SkillGemFirePenetrationSupport': 'Metadata/Items/Gems/SkillGemElementalPenetrationSupport',
  'Metadata/Items/Gems/SkillGemColdPenetrationSupport': 'Metadata/Items/Gems/SkillGemElementalPenetrationSupport',
};

const TYPES = { normal: 'n', notable: 'N', keystone: 'K', jewel: 'J' };

function fichier05(nom) {
  try {
    return JSON.parse(execFileSync('git', ['-C', ROOT, 'show', `${DONNEES_05}:data/${nom}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  } catch (e) {
    throw new Error(`Données 0.5 introuvables dans l'historique git (${DONNEES_05.slice(0, 7)}:data/${nom}) : ${e.message}`);
  }
}

/** Table « ancien nom → nouveau nom » d'un fichier Lua de Path of Building (lignes commentées ignorées). */
function tableLua(texte) {
  const out = {};
  for (const l of texte.split('\n')) {
    const m = /^\s*\["([^"]+)"\]\s*=\s*"([^"]+)"/.exec(l);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

export function buildMigration05() {
  const arbre = fichier05('tree.json');
  const gemmes = fichier05('gems.json');
  const pob05 = JSON.parse(fs.readFileSync(path.join(POB_DIR, 'src', 'TreeData', '0_5', 'tree.json'), 'utf8'));

  // nœuds : [nom FR, nom EN, type, signature de l'effet, effet FR (notables, clés de voûte, ascendances), ascendance,
  //          effets propres à une classe { classe ou ascendance: [nom EN, signature] }]
  const noeuds = {};
  let options = 0;
  for (const n of Object.values(arbre.nodes)) {
    const type = TYPES[n.type];
    if (!type) continue; // départs, images
    const p = pob05.nodes[String(n.id)];
    let opts = 0;
    if (p?.isSwitchable && p.options) {
      for (const [cle, o] of Object.entries(p.options)) {
        if (!o.stats) continue; // Liche abyssale : seul le cadre change
        (opts ||= {})[cle] = [o.name || n.nameEn, signatureEffet(o.stats)];
        options++;
      }
    }
    const detail = type !== 'n' || n.ascendancy ? n.stats || [] : 0;
    noeuds[n.id] = [n.name || n.nameEn, n.nameEn, type, signatureEffet(n.statsEn), detail, n.ascendancy || 0, opts];
  }

  const g = {};
  for (const x of gemmes) g[x.id] = [x.name || x.nameEn, x.nameEn];

  const bases = tableLua(fs.readFileSync(path.join(POB_DATA, 'RenamedBases_1_0.lua'), 'utf8'));
  const dataLua = fs.readFileSync(path.join(POB_DIR, 'src', 'Modules', 'Data.lua'), 'utf8');
  const bloc = /data\.renamedUniques\s*=\s*\{([\s\S]*?)\n\}/.exec(dataLua);
  if (!bloc) throw new Error('renamedUniques introuvable dans Path of Building (Modules/Data.lua)');
  const uniques = tableLua(bloc[1]);

  return {
    version: '0.5',
    source: `outil 0.5 (commit ${DONNEES_05.slice(0, 7)}), Path of Building TreeData/0_5, RenamedBases_1_0, renamedUniques`,
    noeuds,
    gemmes: g,
    gemmesRemplacees: GEMMES_REMPLACEES,
    basesRenommees: bases,
    uniquesRenommes: uniques,
    _bilan: { noeuds: Object.keys(noeuds).length, options, gemmes: Object.keys(g).length, bases: Object.keys(bases).length, uniques: Object.keys(uniques).length },
  };
}
