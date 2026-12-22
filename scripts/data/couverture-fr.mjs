// Rapport de couverture du français (S10), d'après le bilan de maison.mjs : pour chaque domaine, textes officiels du
// jeu, textes traduits par le projet, textes encore en anglais ; et entrées du dictionnaire devenues inutiles.
const NOMS = {
  passifs: 'Noms des passifs et des ascendances',
  stats: 'Effets (lignes de statistiques)',
  ambiance: "Textes d'ambiance",
  quetes: 'Quêtes des récompenses',
  gemmes: 'Noms des gemmes',
  descriptions: 'Descriptions des gemmes',
  categories: 'Catégories de soutien',
  titres: "Titres dans les infobulles de gemmes",
  objets: 'Bases, Augmentations, classes et étiquettes',
  prefixes: 'Noms des préfixes',
  suffixes: 'Noms des suffixes',
  uniques: 'Uniques (noms, variantes, provenance)',
  rayons: 'Rayons des joyaux',
  termes: 'Termes du glossaire',
  definitions: 'Définitions du glossaire',
};

/** Totaux d'un domaine : officiel (jeu, reprise d'une autre table, même mot), maison, anglais. */
function totaux(b) {
  const officiel = b.officiel + b.reprise + b.identique;
  const total = officiel + b.maison + b.manquant;
  return { officiel, maison: b.maison, anglais: b.manquant, total };
}
const part = (n, total) => (total ? `${((100 * n) / total).toFixed(1).replace('.', ',')} %` : '—');
const compter = (o) => Object.values(o).reduce((s, l) => s + l.length, 0);

function somme(domaines) {
  const s = { officiel: 0, maison: 0, anglais: 0, total: 0 };
  for (const b of Object.values(domaines)) for (const [k, v] of Object.entries(totaux(b))) s[k] += v;
  return s;
}

/** Quelques lignes pour l'écran. */
export function resumeCouverture(r) {
  const s = somme(r.domaines);
  const lignes = [`  ${s.total} textes : ${part(s.officiel, s.total)} en français officiel, ${s.maison} traduits par le projet, ${s.anglais} encore en anglais`];
  for (const [d, l] of Object.entries(r.manquants)) {
    lignes.push(`  ! à traduire (${NOMS[d] || d}) : ${l.length} — ${l.slice(0, 5).map((t) => `« ${t.replace(/\n/g, ' ').slice(0, 60)} »`).join(', ')}${l.length > 5 ? '…' : ''}`);
  }
  return lignes;
}

/** Rapport complet (Markdown). */
export function rapportCouverture(r, jeu) {
  const s = somme(r.domaines);
  const L = [
    '# Couverture du français',
    '',
    `Écrit par \`npm run donnees\` — jeu ${jeu.libelle || jeu.version} (build ${jeu.buildid}). Ne pas modifier à la main.`,
    '',
    '- **Officiel** : texte français du jeu (ou même mot dans les deux langues).',
    '- **Projet** : pas encore traduit dans le jeu, traduit par le projet (`scripts/data/traductions-maison.json`) et',
    "  signalé « Traduction non officielle » dans l'interface.",
    "- **Anglais** : encore en anglais, à ajouter au dictionnaire.",
    '',
    '| Textes | Total | Officiel | Projet | Anglais |',
    '|---|---:|---:|---:|---:|',
  ];
  for (const d of Object.keys(NOMS)) {
    if (!r.domaines[d]) continue;
    const t = totaux(r.domaines[d]);
    L.push(`| ${NOMS[d]} | ${t.total} | ${t.officiel} (${part(t.officiel, t.total)}) | ${t.maison} | ${t.anglais} |`);
  }
  L.push(`| **Total** | **${s.total}** | **${s.officiel} (${part(s.officiel, s.total)})** | **${s.maison}** | **${s.anglais}** |`, '');
  const liste = (titre, o, vide) => {
    L.push(`## ${titre}`, '');
    if (!compter(o)) L.push(vide, '');
    for (const [d, l] of Object.entries(o)) {
      L.push(`### ${NOMS[d] || d}`, '', ...l.map((t) => `- \`${t.replace(/\n/g, ' ⏎ ').replace(/`/g, "'")}\``), '');
    }
  };
  liste('Encore en anglais', r.manquants, 'Rien : tout est affiché en français.');
  liste('Entrées du dictionnaire qui ne servent plus', r.inutiles, 'Aucune. (Une entrée ne sert plus quand le jeu change un texte ou le traduit.)');
  return `${L.join('\n').trimEnd()}\n`;
}
