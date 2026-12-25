#!/usr/bin/env node
// Régénère les fiches de référence du skill (Talents charnières + ascendances, FR officiel + nom EN)
// à partir des données de l'outil « Aide Build PoE2 » (data/tree.json, gems.json, glossary.json),
// elles-mêmes tirées des fichiers du jeu.
//
// Usage : node .claude/skills/expert-build-poe2/scripts/generer_references.mjs [chemin/vers/tree.json]
// À relancer après chaque mise à jour des données (`npm run donnees`) ; le test « skill » vérifie que
// les fiches sont à jour.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const skillDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectRoot = path.resolve(skillDir, '..', '..', '..');
export const dossierFiches = path.join(skillDir, 'references');

const lire = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nettoyer = (d) => d.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Fiches générées : { « chemin relatif à references/ » : contenu }. */
export function genererFiches(treePath = path.join(projectRoot, 'data', 'tree.json')) {
  const dataDir = path.dirname(treePath);
  const tree = lire(treePath);
  const nodes = Object.values(tree.nodes);
  const N = tree.nodes;
  const version = tree.jeu?.version || tree.version || '?';
  const fiches = {};

  // ---------- Aptitudes octroyées : description FR de la gemme ----------
  const gemsById = new Map();
  const gemsByName = new Map();
  if (fs.existsSync(path.join(dataDir, 'gems.json'))) {
    for (const g of lire(path.join(dataDir, 'gems.json'))) {
      gemsById.set(g.id, g);
      for (const nom of [g.nameEn, g.name]) if (nom && !gemsByName.has(nom)) gemsByName.set(nom, g);
    }
  }
  const ligneGemme = (g) => `  - ↳ Aptitude « ${g.name} »${g.name !== g.nameEn ? ` (${g.nameEn})` : ''} [${(g.tags || []).join(', ')}] : ${g.description || g.descriptionEn || '?'}`;
  const aptitudes = (v) => {
    const vues = new Set();
    const out = [];
    const ajouter = (g) => { if (g && !vues.has(g.id)) { vues.add(g.id); out.push(ligneGemme(g)); } };
    if (v.grantedSkill) ajouter(gemsById.get(v.grantedSkill));
    for (const s of [...(v.statsEn || []), ...(v.stats || [])]) {
      const m = /(?:Grants Skill|Octroie l'Aptitude)\s*:\s*(.+)$/.exec(s);
      if (m) ajouter(gemsByName.get(m[1].trim()));
    }
    return out;
  };

  // ---------- Mécaniques citées : définition officielle des termes RARES de l'arbre ----------
  // (Archonte, Vent porteur, Furtivité…), pour repérer les incompatibilités sans chercher ailleurs.
  let mecaniques = () => [];
  if (fs.existsSync(path.join(dataDir, 'glossary.json'))) {
    const G = lire(path.join(dataDir, 'glossary.json'));
    const regex = (forms) => new RegExp(`(?<![\\p{L}\\p{N}])(${Object.keys(forms).filter((f) => f.length >= 4)
      .sort((a, b) => b.length - a.length).map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    const reFr = regex(G.forms);
    const reEn = regex(G.formsEn || {});
    const cles = (v) => {
      const ks = new Set();
      for (const m of (v.stats || []).join(' · ').matchAll(reFr)) { const k = G.forms[m[0].toLowerCase()]; if (k) ks.add(k); }
      if (v.frManquant) for (const m of (v.statsEn || []).join(' · ').matchAll(reEn)) { const k = G.formsEn[m[0].toLowerCase()]; if (k) ks.add(k); }
      return ks;
    };
    const freq = new Map();
    for (const n of nodes) for (const k of cles(n)) freq.set(k, (freq.get(k) || 0) + 1);
    mecaniques = (v) => [...cles(v)].filter((k) => (freq.get(k) || 0) <= 12 && G.entries[k]).map((k) => {
      const d = nettoyer(G.entries[k].d);
      return `  - ⓘ ${G.entries[k].t} : ${d.length > 420 ? d.slice(0, 420) + '…' : d}`;
    });
  }

  const header = `<!-- Généré par scripts/generer_references.mjs depuis data/tree.json (jeu ${version}). Ne pas éditer à la main. -->\n`;
  const nomDe = (v) => (v.name && v.nameEn && v.name !== v.nameEn ? `${v.name} (${v.nameEn})` : v.name || v.nameEn);
  /** Nom, suivi d'une marque quand c'est le projet qui l'a traduit (le jeu l'affiche en anglais). */
  const titre = (v) => nomDe(v) + (v.maison?.includes('nom') ? ' *(nom non officiel)*' : '');
  const statsFr = (v) => (v.stats || []).filter(Boolean).join(' · ');
  const statsEn = (v) => (v.statsEn || []).filter(Boolean).join(' · ');
  /** Effets FR puis EN ; un texte que le jeu n'a pas traduit est traduit par le projet et signalé. */
  const effets = (v, puce = '- ') => {
    const fr = statsFr(v);
    const en = statsEn(v);
    const marque = v.maison?.includes('effets') ? ' *(traduction non officielle)*' : '';
    if (!en || fr === en) return [`${puce}${fr || en}${marque}`];
    return [`${puce}${fr}${marque}`, `${puce}EN : ${en}`];
  };

  // ---------- Talents charnières ----------
  const keystones = nodes.filter((n) => n.type === 'keystone' && !n.ascendancy).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  let ks = header + `# Talents charnières (${keystones.length}) — jeu ${version}\n\n`;
  ks += "Texte FR (fichiers du jeu, ou traduction de l'outil quand elle est signalée) puis texte EN. Les Talents charnières d'ascendance n'en font pas partie (voir ascendances/).\n\n";
  for (const k of keystones) ks += [`## ${titre(k)} — id ${k.id}`, ...effets(k), ...mecaniques(k)].join('\n') + '\n\n';
  fiches['cles-de-voute.md'] = ks;

  // ---------- Ascendances, par classe ----------
  const vueAsc = (n, a) => {
    const o = n.classOptions?.[a.id];
    return o ? { ...n, ...o } : n;
  };
  // la Liche abyssale reprend les nœuds de la Liche (option « Abyssal Lich » de ces nœuds)
  const appartient = (n, a) => n.ascendancy === a.id || n.classOptions?.[a.id]?.ascendancy === a.id;
  const index = [];
  for (const cls of tree.classes) {
    const ascs = cls.ascendancies || [];
    if (!ascs.length) continue;
    let md = header + `# ${cls.name} (${cls.nameEn}) — ascendances\n\n`;
    md += `Talents éminents d'ascendance : nom FR (nom EN) — effets FR, puis EN ; « non officiel » = le jeu affiche encore l'anglais, traduction de l'outil. ${tree.points?.ascendancy ?? 8} points d'ascendance au total (Épreuves d'ascendance).\n`;
    md += '⚑ signale une règle d\'allocation propre au nœud (choix d\'une variante, nœud révélé par un choix, propre à un Ensemble d\'armes…).\n\n';
    for (const a of ascs) {
      const base = ascs.find((b) => b.id !== a.id && nodes.some((n) => n.ascendancy === b.id && n.classOptions?.[a.id]));
      // emplacements « Warband: … » sans effet (remplacés par les passifs de la variante choisie) : écartés
      const own = nodes.filter((n) => appartient(n, a) && n.type !== 'ascendancyStart'
        && !(n.variantRequirement && n.variantRequirement.effectId == null)).map((n) => vueAsc(n, a));
      const important = (n) => n.type === 'notable' || n.isMultipleChoiceOption || n.grantsPoints || n.variants || n.variantRequirement;
      const parY = (x, y) => x.y - y.y || x.x - y.x;
      const imp = own.filter(important);
      const options = (p) => (p.isMultipleChoice ? imp.filter((n) => n.isMultipleChoiceOption && p.links.includes(n.id)) : []);
      const rangVariante = (p, n) => p.variants.findIndex((v) => v.effectId === n.variantRequirement.effectId);
      const reveles = (p) => (p.variants ? imp.filter((n) => n.variantRequirement?.nodeId === p.id)
        .sort((x, y) => rangVariante(p, x) - rangVariante(p, y) || parY(x, y)) : []);
      const racines = imp.filter((n) => !n.variantRequirement && !imp.some((p) => p.isMultipleChoice && p.links.includes(n.id) && n.isMultipleChoiceOption)).sort(parY);
      const notables = racines.flatMap((p) => [p, ...options(p), ...reveles(p)]);
      for (const n of imp) if (!notables.includes(n)) notables.push(n);
      const petits = own.filter((n) => !important(n) && n.type === 'normal');
      md += `## ${nomDe(a)}\n\n`;
      if (a.flavour) md += `*${a.flavour.replace(/\s+/g, ' ').trim()}*\n\n`;
      if (base) md += `Variante de la ${base.name} : mêmes nœuds, mais ${own.filter((n) => n.classOptions?.[a.id]?.stats).length} effets différents (ci-dessous, ceux de la ${a.name}).\n\n`;
      for (const n of notables) {
        const l = [`### ${titre(n)} — id ${n.id}`, ...effets(n), ...aptitudes(n)];
        if (n.variants?.length) {
          l.push(`- ⚑ Variante à choisir (une seule) :`);
          for (const v of n.variants) l.push(`  - ${titre(v)} : ${statsFr(v) || statsEn(v)}`, ...aptitudes(v).map((s) => '  ' + s));
        }
        const r = n.variantRequirement;
        if (r) {
          const p = N[r.nodeId];
          const v = p?.variants?.find((x) => x.effectId === r.effectId);
          l.push(`- ⚑ Révélé par ${v ? `la variante « ${v.name} »` : 'une variante'} de « ${p?.name ?? r.nodeId} »`);
        }
        if (n.isMultipleChoice) {
          const opts = (n.links || []).map((id) => N[id]).filter((o) => o?.isMultipleChoiceOption);
          l.push(`- ⚑ Choix : une option parmi ${opts.map((o) => `« ${o.name} »`).join(', ')}`);
        }
        if (n.isMultipleChoiceOption) {
          const parent = (n.links || []).map((id) => N[id]).find((o) => o?.isMultipleChoice);
          if (parent) l.push(`- ⚑ Option du choix « ${parent.name} » (une seule option à la fois)`);
        }
        if (n.isOnlyWeaponSet) l.push("- ⚑ S'alloue dans un Ensemble d'armes (points d'Ensemble d'armes, effet seulement avec cet ensemble)");
        if (n.extraWeaponSet) l.push("- ⚑ Ajoute un 3e Ensemble d'armes");
        if (n.grantsPoints) l.push(`- ⚑ Rapporte ${n.grantsPoints} point${n.grantsPoints > 1 ? 's' : ''} de Talent supplémentaire${n.grantsPoints > 1 ? 's' : ''}`);
        md += [...l, ...mecaniques(n)].join('\n') + '\n\n';
      }
      const petitsSet = [...new Set(petits.map((n) => statsFr(n) || statsEn(n)).filter(Boolean))];
      if (petitsSet.length) md += `Petits nœuds (en général 2 avant chaque Talent éminent) : ${petitsSet.join(' | ')}\n\n`;
    }
    // Talents éminents de l'arbre principal dont l'effet change pour cette classe (près de son point de départ)
    const propres = nodes.filter((n) => !n.ascendancy && n.type === 'notable' && n.classOptions?.[cls.id])
      .sort((x, y) => x.name.localeCompare(y.name, 'fr'));
    if (propres.length) {
      md += `## Talents éminents de l'arbre propres à la classe ${cls.name}\n\n`;
      md += `Ces nœuds de l'arbre principal ont un autre effet quand on joue ${cls.name} (nom affiché pour les autres classes entre crochets).\n\n`;
      for (const n of propres) {
        const v = { ...n, ...n.classOptions[cls.id] };
        md += [`### ${titre(v)} — id ${n.id}${v.name !== n.name ? ` [${n.name}]` : ''}`, ...effets(v), ...aptitudes(v), ...mecaniques(v)].join('\n') + '\n\n';
      }
    }
    const file = `${slug(cls.nameEn)}.md`;
    fiches[`ascendances/${file}`] = md.replace(/\n+$/, '\n');
    index.push(`- ${cls.name} (${cls.nameEn}) : ${ascs.map((a) => nomDe(a)).join(', ')} → ascendances/${file}`);
  }
  fiches['ascendances/INDEX.md'] = header + `# Classes et ascendances — jeu ${version}\n\n${index.join('\n')}\n\n`
    + 'La Liche abyssale est une variante de la Liche (mêmes nœuds, une partie des effets change).\n';
  for (const k of Object.keys(fiches)) fiches[k] = fiches[k].replace(/\n+$/, '\n');
  return fiches;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fiches = genererFiches(process.argv[2] ? path.resolve(process.argv[2]) : undefined);
  for (const [rel, contenu] of Object.entries(fiches)) {
    const f = path.join(dossierFiches, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, contenu);
  }
  const classes = Object.keys(fiches).filter((k) => k.startsWith('ascendances/') && !k.endsWith('INDEX.md'));
  console.log(`OK : ${Object.keys(fiches).length} fiches (${classes.length} classes) → ${dossierFiches}`);
}
