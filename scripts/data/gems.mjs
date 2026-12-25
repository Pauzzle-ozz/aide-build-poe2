// Construit data/gems.json (gemmes 1.0), data/gem-levels.json (valeurs par niveau) et data/gem-valeurs.json (les lignes de
// l'infobulle qui changent avec le niveau, pour le wiki) depuis les FICHIERS DU JEU
// (décision D2), en anglais et en français. Méthode et tables : docs/plan-1.0/recherche/05-gemmes.md.
//
//   SkillGems ─ BaseItemTypes (nom), GemEffects (mots-clés, texte des soutiens)
//     └ GrantedEffects ─ GrantedEffectsPerLevel (coût, Réservation, temps de recharge)
//                      ├ GrantedEffectStatSets(PerLevel) (stats par niveau → textes par les .csd)
//                      └ ActiveSkills (nom, description, types d'aptitude, arme requise, fichier .csd)
//   SupportGems (Catégories de soutien, Lignage) ; SkillCraftingData (famille de l'Artisanat de gemmes par classe)
//
// Pièges : le palier est `SkillGems.CraftingLevel` (`SkillGems.Tier` = rang I/II/III d'une série de soutiens) ;
// l'identifiant de l'outil reste celui de PoB : `Metadata/Items/Gems/SkillGem` + `GemEffects.Id`.
import { table, descriptions, raisonDEcarter } from './jeu/index.mjs';
import { maison, partiesMaison } from './maison.mjs';
import { nomDeGemme } from './noms-gemmes.mjs';
import { retirerBalises, retirerMarquage, formatG } from '../../src/core/stat-format.mjs';

const CDN = 'https://cdn.poe2db.tw/image/';
const CSD_SOUTIENS = 'data/statdescriptions/gem_stat_descriptions.csd';
const CSD_APTITUDES = 'data/statdescriptions/skill_stat_descriptions.csd';
const NIVEAU_MAX_NATUREL = 20; // Gemmes brutes jusqu'au niveau 20 ; au-delà : bonus de niveaux (objets, Corruption…)
const QUALITE_AFFICHEE = 20;
const LANGUES = [['fr', 'French'], ['en', 'English']];
// Ordre de préférence quand deux objets portent la même gemme (même id) : la plus facile à obtenir
const RANG_OBTENTION = { taillable: 0, lignage: 1, ascendance: 2, objet: 3, kalguurienne: 4, indisponible: 5 };

const nettoyer = (s) => retirerBalises(retirerMarquage(String(s ?? '').replace(/\r/g, ''))).replace(/\s+\n/g, '\n').trim();
/** Texte affiché : sans la marque interne « DNT-UNUSED » (à ne pas traduire) que le jeu laisse sur quelques lignes. */
const propre = (s) => nettoyer(s).replace(/^\[?DNT[^\s\]]*\]?\s+/gm, '');
/** Texte provisoire du jeu (« [DNT] Description », « DNT Coming soon! ») : à ne pas afficher. Une vraie phrase derrière
 *  la marque [DNT] (« à ne pas traduire ») est gardée. */
const pasEcrit = (s) => {
  const m = /^\s*\[?(?:DNT|UNUSED)[^\]\s]*\]?\s*(.*)$/s.exec(String(s ?? ''));
  return !!m && m[1].split(/\s+/).length <= 2;
};
const iconUrl = (dds) => (dds ? CDN + dds.replace(/\.dds$/i, '.webp') : null);

/** Valeur ou plage { min, max } (niveau 1 → niveau maximal) ; null si nulle aux deux bouts. */
function plage(a = 0, b = 0) {
  if (a === b) return a;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}
/** Un nombre dans une ligne d'effet (« 1.5 », « 12 »). */
const NOMBRE = /\d+(?:[.,]\d+)?/g;
const texteValeur = (v, f = (x) => formatG(x)) => (v && typeof v === 'object' ? `(${f(v.min)}—${f(v.max)})` : f(v));

export function buildGems({ tree }) {
  const t = (nom, fr) => table(nom, fr ? 'French' : undefined);
  const gemmes = t('SkillGems');
  const effets = t('GemEffects');
  const effetsFr = t('GemEffects', 1);
  const bases = t('BaseItemTypes');
  const basesFr = t('BaseItemTypes', 1);
  const accordes = t('GrantedEffects');
  const parNiveau = t('GrantedEffectsPerLevel');
  const jeux = t('GrantedEffectStatSets');
  const jeuxParNiveau = t('GrantedEffectStatSetsPerLevel');
  const aptitudes = t('ActiveSkills');
  const aptitudesFr = t('ActiveSkills', 1);
  const types = t('ActiveSkillType');
  const soutiens = t('SupportGems');
  const categories = t('SupportGemFamily');
  const categoriesFr = t('SupportGemFamily', 1);
  const motsCles = t('GemTags');
  const motsClesFr = t('GemTags', 1);
  const familles = t('SkillCraftingData');
  const famillesFr = t('SkillCraftingData', 1);
  const personnages = t('Characters');
  const couts = t('CostTypes');
  const coutsFr = t('CostTypes', 1);
  const etiquettes = t('GrantedEffectLabels');
  const etiquettesFr = t('GrantedEffectLabels', 1);
  const qualites = t('GrantedEffectQualityStats');
  const experience = t('ItemExperiencePerLevel');
  const armesRequises = t('ActiveSkillWeaponRequirement');
  const maniables = t('WieldableClasses');
  const classesObjets = t('ItemClasses');
  const classesObjetsFr = t('ItemClasses', 1);
  const stats = t('Stats');
  const passifs = t('PassiveSkills');
  const ascendances = t('Ascendancy');
  const modsAptitudes = t('ModGrantedSkills');
  const basesAptitudes = t('ItemInherentSkills');
  const etiquettesObjets = t('Tags');
  const visuels = t('ItemVisualIdentity');
  const ambiances = t('FlavourText');
  const ambiancesFr = t('FlavourText', 1);
  const chaines = t('ClientStrings');
  const chainesFr = t('ClientStrings', 1);
  const desc = descriptions();

  const chaineParId = new Map(chaines.map((r) => [r.Id, r._i]));
  const chaine = (id, fr) => {
    const i = chaineParId.get(id);
    if (i === undefined) throw new Error(`ClientStrings : « ${id} » introuvable`);
    return nettoyer((fr ? chainesFr : chaines)[i].Text);
  };
  // libellés officiels de l'infobulle (sans le « : » final, ajouté à l'affichage)
  const LIB = Object.fromEntries(
    LANGUES.map(([l, langue]) => {
      const fr = langue === 'French';
      return [l, {
        palier: chaine('Tier', fr),
        niveau: chaine('Level', fr),
        niveauMax: chaine('ItemDisplaySkillGemMaxLevel', fr),
        cout: chaine('ItemDisplaySkillGemManaCost', fr),
        reservation: chaine('ItemDisplaySkillGemManaReserved', fr),
        reservationSup: chaine('ItemDisplaySkillGemReservationFromSupport', fr),
        esprit: chaine('SkillPopupCostValueSpirit', fr),
        multCout: chaine('ItemDisplaySkillGemCostMultiplier', fr),
        multReservation: chaine('ItemDisplaySkillGemReservationMultiplier', fr),
        incantation: chaine('ItemDisplaySkillGemCastTime', fr),
        secondes: chaine('ItemDisplaySkillGemCastTimeValue', fr),
        critique: chaine('ItemDisplaySkillGemCriticalStrikeChance', fr),
        recharge: chaine('ItemDisplaySkillGemCooldownTime', fr),
        rechargeValeur: chaine('ItemDisplaySkillGemCooldownValue', fr),
        rechargeUtilisations: chaine('ItemDisplaySkillGemCooldownValueCount', fr),
        categorie: chaine('SupportFamilyDisplayString', fr),
        prerequis: chaine('ItemRequirementsLabel', fr).replace(/\s*:\s*$/, ''),
        prerequisSoutien: chaine('SupportGemRequirementsLabel', fr).replace(/\s*:\s*$/, ''),
        arme: chaine('MobileWeaponRequirementsLabel', fr),
        qualite: chaine('ItemDescriptionGemQualityStatDivider', fr).replace(/\s*:\s*$/, ''),
        qualiteValeur: chaine('SortQualityCategorySingle', fr),
        attr: { str: chaine('SupportGemCountShortStrength', fr), dex: chaine('SupportGemCountShortDexterity', fr), int: chaine('SupportGemCountShortIntelligence', fr) },
      }];
    }),
  );

  // ---- index
  const soutienParGemme = new Map(soutiens.map((s) => [s.SkillGem, s]));
  const niveauxParEffet = new Map();
  for (const r of parNiveau) {
    if (!niveauxParEffet.has(r.GrantedEffect)) niveauxParEffet.set(r.GrantedEffect, []);
    niveauxParEffet.get(r.GrantedEffect).push(r);
  }
  for (const l of niveauxParEffet.values()) l.sort((a, b) => a.Level - b.Level);
  const jeuParNiveau = new Map();
  for (const r of jeuxParNiveau) {
    if (!jeuParNiveau.has(r.StatSet)) jeuParNiveau.set(r.StatSet, new Map());
    jeuParNiveau.get(r.StatSet).set(r.GemLevel, r);
  }
  const qualiteParEffet = new Map();
  for (const r of qualites) {
    if (!qualiteParEffet.has(r.GrantedEffect)) qualiteParEffet.set(r.GrantedEffect, []);
    qualiteParEffet.get(r.GrantedEffect).push(r);
  }
  const niveauRequis = new Map(); // type de progression -> [niveau de gemme -> niveau de personnage]
  for (const r of experience) {
    if (!niveauRequis.has(r.ItemExperienceType)) niveauRequis.set(r.ItemExperienceType, []);
    niveauRequis.get(r.ItemExperienceType)[r.ItemCurrentLevel] = r.Level;
  }
  const typeId = (i) => types[i]?.Id;
  const statId = (i) => stats[i]?.Id;

  // classes de l'arbre (ids de PoB = Characters.Name pour les 10 classes jouables) et ascendances
  const classeDuJeu = new Map(tree.classes.map((c) => [c.nameEn, c]));
  const ascParIdJeu = new Map();
  for (const c of tree.classes) for (const a of c.ascendancies) ascParIdJeu.set(a.internalId, { asc: a, cls: c });

  // aptitudes conférées par une ascendance (nœud d'ascendance avec GrantedSkill) ou par un objet
  const parAscendance = new Map();
  for (const p of passifs) {
    if (p.GrantedSkill == null || p.Ascendancy == null) continue;
    const a = ascParIdJeu.get(ascendances[p.Ascendancy]?.Id);
    if (a && !parAscendance.has(p.GrantedSkill)) parAscendance.set(p.GrantedSkill, a);
  }
  const parObjet = new Set();
  for (const m of modsAptitudes) if (m.Skill != null) parObjet.add(m.Skill);
  for (const b of basesAptitudes) for (const s of b.SkillsGranted || []) parObjet.add(s);
  const etiquetteRuneforged = etiquettesObjets.findIndex((e) => e.Id === 'runeforged');

  const bilan = { ecartees: 0, doublons: 0, parType: {}, parObtention: {}, nomsMaison: 0, nomsSansFr: [], gemmesSansLigne: [], lignesMaison: 0, lignesRepli: 0, lignes: 0, fonctionsInconnues: new Set(), statsSansTexte: new Set() };

  // ---- textes d'une liste de stats
  function lignesDe(fichier, valeurs, langue, options = {}) {
    let rendu;
    try {
      rendu = desc.decrire(fichier, valeurs, { langue, ...options });
    } catch {
      rendu = desc.decrire(CSD_APTITUDES, valeurs, { langue, ...options });
    }
    const muet = options.muet; // texte déjà compté à un autre niveau
    rendu.fonctionsInconnues.forEach((f) => bilan.fonctionsInconnues.add(f));
    if (muet) ;
    else if (langue === 'English') rendu.inconnues.forEach((s) => bilan.statsSansTexte.add(s));
    else maison().noterLignes(rendu.lignes);
    const out = [];
    for (const l of rendu.lignes) {
      const texte = propre(l.texte);
      if (!texte) continue;
      out.push(texte);
      if (langue === 'French' && !muet) {
        bilan.lignes++;
        if (l.maison) bilan.lignesMaison++;
        if (l.repliAnglais) bilan.lignesRepli++;
      }
    }
    return { lignes: out, maison: rendu.lignes.some((l) => l.maison), repli: rendu.lignes.some((l) => l.repliAnglais) };
  }

  // « Cloud of Vipers (<<support_context_attack>>) » : le jeu remplace la marque par le mot-clé Attaque ou Sort
  const motCle = (id, fr) => nettoyer((fr ? motsClesFr : motsCles)[motsCles.findIndex((x) => x.Id === id)]?.Name);
  const contexte = (s, fr) => s.replace(/<<support_context_(attack|spell)>>/g, (tout, id) => motCle(id, fr) || tout);
  /** Texte d'une table dans la langue demandée ; marques notées dans `m` ({ maison, anglais }). */
  const texteDe = (domaine, en, fr, langue, m = {}) => {
    const e = propre(en);
    if (langue !== 'French' || !e) return contexte(e, 0);
    const r = maison().choisir(domaine, e, propre(fr));
    if (r.maison) m.maison = true;
    if (r.anglais) m.anglais = true;
    return contexte(r.texte, 1);
  };
  /** Description de gemme : la clé du dictionnaire est le texte du jeu avec ses liens « [Id|texte] ». */
  const descriptionDe = (en, fr) => {
    if (pasEcrit(en) || !nettoyer(en)) return { en: null, fr: null };
    const r = maison().choisir('descriptions', en, fr);
    return { en: propre(en), fr: propre(r.texte), maison: r.maison, anglais: r.anglais };
  };

  /** Stats d'un jeu de stats à un niveau : drapeaux, constantes, valeurs du niveau (BaseResolvedValues). */
  function statsDuJeu(indice, niveau) {
    const s = jeux[indice];
    const o = {};
    if (!s) return o;
    for (const x of s.ImplicitStats || []) o[statId(x)] = 1;
    (s.ConstantStats || []).forEach((x, j) => { o[statId(x)] = s.ConstantStatsValues[j]; });
    const r = jeuParNiveau.get(indice)?.get(niveau);
    if (r) {
      (r.FloatStats || []).forEach((x, j) => { o[statId(x)] = r.BaseResolvedValues[j]; });
      (r.AdditionalStats || []).forEach((x, j) => { o[statId(x)] = r.AdditionalStatsValues[j]; });
      for (const x of r.AdditionalFlags || []) o[statId(x)] = 1;
    }
    return o;
  }

  /** Fichier .csd d'un jeu de stats (k = rang du jeu : 0 = jeu de base). */
  function fichierCsd(ge, k) {
    if (ge.IsSupport) return CSD_SOUTIENS;
    const a = aptitudes[ge.ActiveSkill];
    const f = (a?.StatDescription || '').replace(/^Data\//i, 'data/');
    if (!f) return CSD_APTITUDES;
    if (a.StatDescriptionType === 2) return f.replace(/statset_0\.csd$/i, `statset_${k}.csd`);
    return f;
  }

  /** Effets d'un GrantedEffect : un bloc par jeu de stats affiché, valeurs du niveau 1 au niveau maximal. */
  function effetsDe(geIndice, niv1, nivMax, langue, options) {
    const ge = accordes[geIndice];
    const indices = [ge.StatSet, ...(ge.AdditionalStatSets || [])].filter((x) => x != null);
    const base1 = statsDuJeu(indices[0], niv1);
    const baseN = statsDuJeu(indices[0], nivMax);
    const blocs = [];
    const m = {};
    indices.forEach((indice, k) => {
      const lab = jeux[indice]?.Label;
      const labId = lab != null ? etiquettes[lab]?.Id : null;
      if (labId === 'Hidden') return;
      let a = statsDuJeu(indice, niv1);
      let b = statsDuJeu(indice, nivMax);
      if (k > 0) {
        a = { ...base1, ...a };
        b = { ...baseN, ...b };
      }
      const valeurs = {};
      for (const s of new Set([...Object.keys(a), ...Object.keys(b)])) valeurs[s] = plage(a[s] ?? 0, b[s] ?? 0);
      const r = lignesDe(fichierCsd(ge, k), valeurs, langue, options);
      if (r.maison) m.maison = true;
      if (r.repli) m.anglais = true;
      if (!r.lignes.length) return;
      const titre = k > 0 && lab != null && labId !== 'Shown' ? texteDe('titres', etiquettes[lab]?.Text, etiquettesFr[lab]?.Text, langue, m) || null : null;
      blocs.push({ title: k === 0 ? null : titre, lines: r.lignes });
    });
    return { blocs, marques: m };
  }

  /**
   * Ce qui change d'un niveau à l'autre, du premier au dernier niveau naturel : [{ bloc?: titre, texte: « Inflige # à # … », v: [[nombres] par niveau] }]
   * (null : la ligne n'existe pas à ce niveau). Une entrée par langue : les textes n'ont pas toujours les nombres dans le même ordre.
   */
  function progressionDe(geIndice, nivMax, langue) {
    const lignes = new Map();
    for (let n = 1; n <= nivMax; n++) {
      for (const b of effetsDe(geIndice, n, n, langue, { muet: true }).blocs) {
        for (const l of b.lines) {
          const v = l.match(NOMBRE) || [];
          const texte = l.replace(NOMBRE, '#');
          const cle = `${b.title || ''}|${texte}`;
          if (!lignes.has(cle)) lignes.set(cle, { ...(b.title ? { bloc: b.title } : {}), texte, v: Array(nivMax).fill(null) });
          lignes.get(cle).v[n - 1] = v;
        }
      }
    }
    return [...lignes.values()].filter((l) => l.v.some((x) => x?.join() !== l.v[0]?.join()));
  }

  /** Lignes de Qualité (à 20 %) d'un GrantedEffect. */
  function qualiteDe(geIndice, langue) {
    const valeurs = {};
    for (const r of qualiteParEffet.get(geIndice) || []) {
      (r.Stats || []).forEach((x, j) => {
        valeurs[statId(x)] = (valeurs[statId(x)] || 0) + Math.trunc((r.StatsValuesPermille[j] * QUALITE_AFFICHEE) / 1000);
      });
    }
    if (!Object.keys(valeurs).length) return { lignes: [] };
    return lignesDe(fichierCsd(accordes[geIndice], 0), valeurs, langue, { qualite: true });
  }

  /** Classes d'objets maniables (WieldableClasses) : ids (ceux de PoB) et noms FR / EN. */
  function maniablesDe(liste, idExigence = null) {
    const ids = [];
    const fr = [];
    const en = [];
    for (const w of liste || []) {
      const c = maniables[w]?.ItemClass;
      if (c == null || ids.includes(classesObjets[c].Id)) continue;
      ids.push(classesObjets[c].Id);
      if (/^Thrown /.test(classesObjets[c].Id)) continue; // classe interne sans nom (arme ou bouclier en vol)
      en.push(nettoyer(classesObjets[c].Name) || classesObjets[c].Id);
      fr.push(texteDe('objets', nettoyer(classesObjets[c].Name) || classesObjets[c].Id, classesObjetsFr[c].Name, 'French'));
    }
    return ids.length ? { id: idExigence, classes: ids, fr: fr.join(', '), en: en.join(', ') } : null;
  }
  /** Exigence d'arme d'une aptitude (ActiveSkillWeaponRequirement). */
  const armes = (indice) => (armesRequises[indice] ? maniablesDe(armesRequises[indice].WieldableClasses, armesRequises[indice].Id) : null);

  // PoB (CalcTools.getGemStatRequirement)
  const attributRequis = (niveau, pct) => {
    if (!pct) return 0;
    const v = Math.round((5 + (niveau - 3) * 1.7) * (pct / 100) ** 0.9) + 4;
    return v < 8 ? 0 : v;
  };

  const sortie = [];
  const parId = new Map(); // id -> indice dans sortie
  // Créature appelée par une gemme (maitres) ou commandée par un ordre (ordres) : id -> rang de MonsterVarieties
  const maitres = new Map();
  const ordres = new Map();
  const niveaux = {};
  const progressions = {};

  for (const sg of gemmes) {
    const geRow = effets[sg.GemEffects?.[0]];
    const base = bases[sg.BaseItemType];
    if (!geRow || !base) continue;
    const ge = accordes[geRow.GrantedEffect];
    if (!ge) continue;
    const apt = aptitudes[ge.ActiveSkill];
    const aptFr = aptitudesFr[ge.ActiveSkill];
    const sup = soutienParGemme.get(sg._i);
    const raison = raisonDEcarter(base, 'BaseItemTypes') || raisonDEcarter(geRow, 'GemEffects') || raisonDEcarter(ge, 'GrantedEffects');
    const descBrute = ge.IsSupport ? geRow.SupportText : apt?.Description;
    const descEn = nettoyer(descBrute);
    if (raison || /^(coming soon|playtest)/i.test(descEn) || /\[(DNT|UNUSED)/.test(apt?.DisplayedName || '')) {
      bilan.ecartees++;
      continue;
    }

    const id = `Metadata/Items/Gems/SkillGem${geRow.Id}`;
    const nom = nomDeGemme(sg);
    const nameEn = nom.en;
    const name = nom.fr.replace(/\s*:\s*\{0\}$/, ''); // « Compagnon : {0} » : le jeu y met le nom du monstre capturé
    const description = descriptionDe(descBrute, ge.IsSupport ? effetsFr[geRow._i]?.SupportText : aptFr?.Description);
    // parties qui ne viennent pas du français officiel (voir maison.mjs)
    const parties = { nom, description, effets: {}, categorie: {} };

    // ---- type et obtention
    const tagIds = (geRow.GemTags || []).map((i) => motsCles[i]?.Id).filter(Boolean);
    const lineage = !!sup?.IsLineage;
    let kind;
    if (sg.GemType === 1 || ge.IsSupport) kind = lineage ? 'lineage' : 'support';
    else if (sg.GemType === 2) kind = 'meta';
    // SkillGems._c33 (colonne sans nom dans le schéma) : vrai pour exactement les 60 gemmes taillables dans une
    // Gemme d'esprit brute (« Gemmes d'Aptitude d'Esprit », dont 9 Méta) — la liste de poe2db, Créatures squelettiques exclues.
    else kind = sg._c33 ? 'spirit' : 'skill';
    const asc = parAscendance.get(sg._i);
    // Kalguuriennes (tag runeforged) : ne se taillent pas ; leur obtention en 1.0 n'est pas dans les tables (point
    // ouvert de la recherche) : on les garde proposées. Les autres de palier 0 ne se taillent plus.
    const kalguurienne = etiquetteRuneforged >= 0 && (base.Tags || []).includes(etiquetteRuneforged);
    const obtention = sg.CraftingLevel > 0 ? 'taillable' : lineage ? 'lignage' : asc ? 'ascendance' : parObjet.has(sg._i) ? 'objet' : kalguurienne ? 'kalguurienne' : 'indisponible';

    // ---- familles de l'Artisanat de gemmes (une par classe ; une gemme peut en avoir plusieurs)
    const fams = (sg.CraftingTypes || []).map((i) => {
      const f = familles[i];
      const cls = classeDuJeu.get(personnages[f.Character]?.Name);
      return { id: f.Id, name: nettoyer(famillesFr[i].Name), nameEn: nettoyer(f.Name), classId: cls?.id ?? null };
    });
    let category;
    let classes;
    if (kind === 'support' || kind === 'lineage') {
      category = kind === 'lineage' ? 'Lignage' : 'Soutien';
      classes = ['common'];
    } else if (asc) {
      category = `Ascendance : ${asc.asc.name}`;
      classes = [asc.cls.id];
    } else if (fams.length) {
      category = fams.map((f) => f.name).join(' / ');
      classes = fams.map((f) => f.classId).filter(Boolean);
      if (!classes.length) classes = ['common'];
    } else {
      category = obtention === 'objet' ? 'Conférée par un objet' : 'Autre';
      classes = ['common'];
    }

    // ---- niveaux
    const lignesNiv = niveauxParEffet.get(ge._i) || [];
    const nbNiveaux = lignesNiv.length || 1;
    const isSupport = kind === 'support' || kind === 'lineage';
    // Soutiens : un seul niveau pour la plupart ; ceux qui ont 40 lignes suivent l'aptitude modifiée (PoB : 1 niveau).
    const maxLevel = isSupport ? (nbNiveaux <= 5 ? nbNiveaux : 1) : Math.min(NIVEAU_MAX_NATUREL, nbNiveaux);
    const niv = (l) => lignesNiv.find((r) => r.Level === l) || lignesNiv[0] || {};
    const n1 = niv(1);
    const nN = niv(maxLevel);
    const progression = niveauRequis.get(sg.ItemExperienceType) || [];
    const reqNiv = (l) => Math.max(1, progression[l] ?? progression[progression.length - 1] ?? 1);
    const req = { str: sg.StrengthRequirementPercent || 0, dex: sg.DexterityRequirementPercent || 0, int: sg.IntelligenceRequirementPercent || 0 };
    const color = req.str && req.str >= req.dex && req.str >= req.int ? 'str' : req.dex && req.dex >= req.int ? 'dex' : req.int ? 'int' : { 1: 'str', 2: 'dex', 3: 'int' }[sg.GemColour] || 'none';
    const weapon = apt?.WeaponRequirements != null ? armes(apt.WeaponRequirements) : null;
    // restriction d'arme d'un soutien : directement des classes maniables (WieldableClasses)
    const restriction = maniablesDe(ge.SupportWeaponRestrictions);
    const spirit1 = n1.Reservation || 0;
    // icône : celle de l'aptitude ou du soutien, sinon l'image de l'objet gemme (soutiens de Lignage)
    const icon = (isSupport ? sup?.Icon : apt?.Icon_DDSFile) || visuels[base.ItemVisualIdentity]?.DDSFile || null;
    const crit = (l) => {
      const r = jeuParNiveau.get(ge.StatSet)?.get(l);
      return r ? (r.SpellCritChance || r.AttackCritChance || 0) / 100 : 0;
    };

    // ---- infobulle (FR et EN)
    const infobulle = {};
    let vide = true;
    for (const [l, langue] of LANGUES) {
      const L = LIB[l];
      const fr = l === 'fr';
      const props = [];
      const tags = (geRow.GemTags || []).map((i) => texteDe('objets', motsCles[i]?.Name, motsClesFr[i]?.Name, langue)).filter(Boolean);
      if (sg.CraftingLevel > 0) props.push([L.palier, String(sg.CraftingLevel)]);
      props.push([L.niveau, maxLevel === 1 ? L.niveauMax.replace('{0}', '1') : `(1—${maxLevel})`]);
      (ge.CostTypes || []).forEach((c, j) => {
        const v = plage(n1.CostAmounts?.[j] ?? 0, nN.CostAmounts?.[j] ?? 0);
        if (!v) return;
        const ct = couts[c];
        const div = (x) => formatG(x / (ct.Divisor || 1));
        props.push([L.cout, nettoyer((fr ? coutsFr : couts)[c].FormatText).replace('{0}', texteValeur(v, div))]);
      });
      if (isSupport) {
        if (n1.CostMultiplier && n1.CostMultiplier !== 100) props.push([L.multCout, `${n1.CostMultiplier}%`]);
        if (spirit1) props.push([L.reservationSup, L.esprit.replace('{0}', String(spirit1))]);
        if (n1.ReservationMultiplier && n1.ReservationMultiplier !== 100) props.push([L.multReservation, `${n1.ReservationMultiplier}%`]);
        if (sup?.Family?.length) props.push([L.categorie, sup.Family.map((f) => texteDe('categories', categories[f]?.Text, categoriesFr[f]?.Text, langue, parties.categorie)).filter(Boolean).join(', ')]);
      } else {
        const res = plage(spirit1, nN.Reservation || 0);
        if (res) props.push([L.reservation, L.esprit.replace('{0}', texteValeur(res))]);
        const cd = plage(n1.Cooldown || 0, nN.Cooldown || 0);
        if (cd) props.push([L.recharge, (n1.StoredUses > 1 ? L.rechargeUtilisations.replace('{1}', n1.StoredUses) : L.rechargeValeur).replace('{0}', texteValeur(cd, (x) => (x / 1000).toFixed(2)))]);
        if (ge.CastTime > 0 && !(apt?.ActiveSkillTypes || []).map(typeId).includes('Attack')) {
          props.push([L.incantation, L.secondes.replace('{0}', (ge.CastTime / 1000).toFixed(2))]);
        }
        const c = plage(crit(1), crit(maxLevel));
        if (c) props.push([L.critique, `${texteValeur(c, (x) => x.toFixed(2))}%`]);
      }
      let requires = null;
      if (isSupport) {
        const n = (sup?._c1 ?? 0) / 10;
        const a = ['str', 'dex', 'int'].filter((k) => req[k] > 0).map((k) => `+${formatG(n)} ${L.attr[k]}`);
        if (n && a.length) requires = [L.prerequisSoutien, a.join(', ')];
      } else {
        const parts = [`${L.niveau} ${texteValeur(plage(reqNiv(1), reqNiv(maxLevel)))}`];
        for (const k of ['str', 'dex', 'int']) {
          const v = plage(attributRequis(reqNiv(1), req[k]), attributRequis(reqNiv(maxLevel), req[k]));
          if (v) parts.push(`${texteValeur(v)} ${L.attr[k]}`);
        }
        requires = [L.prerequis, parts.join(', ')];
      }
      const effetsPrincipaux = effetsDe(ge._i, 1, maxLevel, langue);
      Object.assign(parties.effets, effetsPrincipaux.marques);
      const sets = [...effetsPrincipaux.blocs];
      for (const autre of geRow.AdditionalGrantedEffects || []) {
        const ag = accordes[autre];
        if (!ag) continue;
        const titreEn = aptitudes[ag.ActiveSkill]?.DisplayedName;
        const titre = texteDe(['titres', 'gemmes'], titreEn, aptitudesFr[ag.ActiveSkill]?.DisplayedName, langue, parties.effets) || null;
        const r = effetsDe(autre, 1, maxLevel, langue);
        Object.assign(parties.effets, r.marques);
        r.blocs.forEach((b, i) => sets.push({ title: i === 0 ? titre : b.title, lines: b.lines }));
      }
      if (sets.length) vide = false;
      const quality = qualiteDe(ge._i, langue);
      if (quality.maison) parties.effets.maison = true;
      if (quality.repli) parties.effets.anglais = true;
      infobulle[l] = {
        tags,
        props,
        requires,
        weapon: weapon ? [L.arme, fr ? weapon.fr : weapon.en] : null,
        description: (fr ? description.fr : description.en) || null,
        sets,
        quality: quality.lignes.length ? { title: `${L.qualite} (${L.qualiteValeur.replace('{0}', String(QUALITE_AFFICHEE))})`, lines: quality.lignes } : null,
      };
    }

    const gem = {
      id,
      // identifiant de l'objet dans le jeu (BaseItemTypes.Id), quand il diffère : c'est le « gemId » des exports de
      // Path of Building (avec « variantId » = GemEffects.Id, la fin de notre id)
      ...(base.Id !== id ? { itemId: base.Id } : {}),
      skillId: ge.Id,
      name,
      nameEn,
      kind,
      obtention,
      tags: infobulle.fr.tags,
      tagsEn: infobulle.en.tags,
      tagIds,
      color,
      req,
      tier: sg.CraftingLevel || 0,
      maxLevel,
      icon,
      iconUrl: iconUrl(icon),
      description: description.fr,
      descriptionEn: description.en,
      skillTypes: isSupport ? [] : (apt?.ActiveSkillTypes || []).map(typeId).filter(Boolean),
      minionSkillTypes: isSupport ? [] : (apt?.MinionActiveSkillTypes || []).map(typeId).filter(Boolean),
      castTime: ge.CastTime ? ge.CastTime / 1000 : null,
      category,
      classes,
      families: fams,
      weaponRequirements: weapon?.en || null,
      weaponRequirementsFr: weapon?.fr || null,
      weaponClasses: weapon?.classes || null,
      spirit: !isSupport && spirit1 ? spirit1 : undefined,
      tooltip: infobulle.fr,
      tooltipEn: infobulle.en,
    };
    if (isSupport) {
      Object.assign(gem, {
        requireSkillTypes: (ge.AllowedActiveSkillTypes || []).map(typeId).filter(Boolean),
        excludeSkillTypes: (ge.ExcludedActiveSkillTypes || []).map(typeId).filter(Boolean),
        addedSkillTypes: (ge.AddedActiveSkillTypes || []).map(typeId).filter(Boolean),
        addedMinionSkillTypes: (ge.AddedMinionActiveSkillTypes || []).map(typeId).filter(Boolean),
        ignoreMinionTypes: !!ge.IgnoreMinionTypes,
        supportsGemsOnly: !!ge.SupportsGemsOnly,
        weaponRestrictions: restriction?.classes || null,
        weaponRestrictionsFr: restriction?.fr || null,
        weaponRestrictionsEn: restriction?.en || null,
        gemFamily: (sup?.Family || []).map((f) => categories[f]?.Id).filter(Boolean),
        supportCategories: (sup?.Family || []).map((f) => ({ id: categories[f]?.Id, name: texteDe('categories', categories[f]?.Text, categoriesFr[f]?.Text, 'French'), nameEn: nettoyer(categories[f]?.Text) })),
        supportAttribute: (sup?._c1 ?? 0) / 10,
        globalPersistent: !!sup?._c8,
        kalguuran: kalguurienne,
        costMultiplier: n1.CostMultiplier || 100,
        reservationMultiplier: n1.ReservationMultiplier || 100,
      });
      const flavourEn = sup?.FlavourText != null ? nettoyer(ambiances[sup.FlavourText]?.Text) : '';
      if (flavourEn && !pasEcrit(flavourEn)) {
        parties.ambiance = maison().choisir('ambiance', flavourEn, nettoyer(ambiancesFr[sup.FlavourText]?.Text));
        gem.flavour = parties.ambiance.texte;
        gem.flavourEn = flavourEn;
      }
    } else {
      gem.kalguuran = kalguurienne;
      // Gemme Méta : le soutien caché qui agit sur les aptitudes qu'on y enchâsse dit lesquelles elle accepte
      const cache = (geRow.AdditionalGrantedEffects || []).map((i) => accordes[i]).find((x) => x?.IsSupport);
      if (kind === 'meta' && cache) {
        const types = (l) => (l || []).map(typeId).filter(Boolean);
        gem.enchasse = { exige: types(cache.AllowedActiveSkillTypes), exclut: types(cache.ExcludedActiveSkillTypes), ajoute: types(cache.AddedActiveSkillTypes) };
      }
      // SkillGems._c26 (colonne sans nom dans le schéma) : vrai pour les ordres (Djinns, Écuyer) et quelques aptitudes comme
      // « Détonation » : leur case n'a pas de châsse
      if (ge.CannotBeSupported || sg._c26) gem.cannotBeSupported = true;
      if (ge.MinionType != null) (gem.skillTypes.includes('CommandsMinions') ? ordres : gem.skillTypes.includes('CreatesMinion') ? maitres : new Map()).set(id, ge.MinionType);
    }
    if (asc) gem.grantedBy = asc.asc.id;
    if (sg._c33) gem.spiritGem = true;
    if (gem.spirit === undefined) delete gem.spirit;
    // Parties traduites par le projet (signalées), et textes encore en anglais
    const m = partiesMaison(Object.fromEntries(Object.entries(parties).map(([k, p]) => [k, p.maison])));
    if (m) gem.maison = m;
    if (nom.maison) bilan.nomsMaison++;
    if (nom.anglais) bilan.nomsSansFr.push(nameEn);
    if (Object.values(parties).some((p) => p.anglais)) gem.frManquant = true;
    if (vide && obtention !== 'indisponible') bilan.gemmesSansLigne.push(nameEn);
    // Plusieurs objets peuvent porter le même effet (donc le même id) : on garde le plus facile à obtenir
    const deja = parId.get(id);
    if (deja !== undefined && RANG_OBTENTION[sortie[deja].obtention] <= RANG_OBTENTION[obtention]) {
      bilan.doublons++;
      continue;
    }
    if (deja !== undefined) {
      bilan.doublons++;
      sortie[deja] = gem;
    } else {
      parId.set(id, sortie.length);
      sortie.push(gem);
    }

    // ---- valeurs par niveau (pour les calculs de l'Acte 3) : une colonne par niveau
    const nivs = lignesNiv.map((r) => r.Level);
    const jeuxGem = [ge.StatSet, ...(ge.AdditionalStatSets || [])].filter((x) => x != null).map((indice) => {
      const s = jeux[indice];
      const parLvl = {};
      for (const lv of nivs) {
        const r = jeuParNiveau.get(indice)?.get(lv);
        if (!r) continue;
        (r.FloatStats || []).forEach((x, j) => { (parLvl[statId(x)] ||= [])[nivs.indexOf(lv)] = r.BaseResolvedValues[j]; });
        (r.AdditionalStats || []).forEach((x, j) => { (parLvl[statId(x)] ||= [])[nivs.indexOf(lv)] = r.AdditionalStatsValues[j]; });
      }
      return {
        id: s?.Id,
        label: s?.Label != null ? etiquettes[s.Label]?.Id : null,
        flags: (s?.ImplicitStats || []).map(statId),
        constants: Object.fromEntries((s?.ConstantStats || []).map((x, j) => [statId(x), s.ConstantStatsValues[j]])),
        perLevel: parLvl,
        crit: nivs.map((lv) => {
          const r = jeuParNiveau.get(indice)?.get(lv);
          return r ? r.SpellCritChance || r.AttackCritChance || 0 : 0;
        }),
      };
    });
    if (maxLevel > 1) {
      const par = (f) => { const l = Array.from({ length: maxLevel }, (_, i) => f(i + 1)); return new Set(l).size > 1 ? l : null; };
      const cout = (ge.CostTypes || []).map((c, j) => ({
        fr: nettoyer(coutsFr[c].FormatText), en: nettoyer(couts[c].FormatText), v: par((l) => formatG((niv(l).CostAmounts?.[j] ?? 0) / (couts[c].Divisor || 1))),
      })).filter((c) => c.v);
      const v = { niveau: par(reqNiv), cout, recharge: par((l) => formatG((niv(l).Cooldown || 0) / 1000)), fr: progressionDe(ge._i, maxLevel, 'French'), en: progressionDe(ge._i, maxLevel, 'English') };
      progressions[id] = Object.fromEntries(Object.entries(v).filter(([, x]) => x?.length));
      progressions[id].max = maxLevel;
    }
    niveaux[id] = {
      levels: nivs,
      requiredLevel: nivs.map(reqNiv),
      cost: Object.fromEntries((ge.CostTypes || []).map((c, j) => [couts[c].Id, lignesNiv.map((r) => r.CostAmounts?.[j] ?? 0)])),
      reservation: lignesNiv.map((r) => r.Reservation || 0),
      cooldown: lignesNiv.map((r) => r.Cooldown || 0),
      storedUses: lignesNiv.map((r) => r.StoredUses || 0),
      costMultiplier: lignesNiv.map((r) => r.CostMultiplier || 100),
      attackSpeedMultiplier: lignesNiv.map((r) => r.AttackSpeedMultiplier || 0),
      statSets: jeuxGem,
      quality: (qualiteParEffet.get(ge._i) || []).flatMap((r) => (r.Stats || []).map((x, j) => ({ stat: statId(x), permille: r.StatsValuesPermille[j] }))),
    };
  }

  // un ordre prend les soutiens de la gemme qui appelle sa Créature : les deux désignent la même (GrantedEffects.MinionType)
  for (const [id, creature] of ordres) {
    const ordre = sortie[parId.get(id)];
    const possibles = [...maitres].filter(([, c]) => c === creature).map(([m]) => sortie[parId.get(m)]);
    const maitre = possibles.find((m) => m.grantedBy === ordre.grantedBy) || possibles[0];
    if (maitre) ordre.ordreDe = maitre.id;
  }
  sortie.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  for (const g of sortie) {
    bilan.parType[g.kind] = (bilan.parType[g.kind] || 0) + 1;
    bilan.parObtention[g.obtention] = (bilan.parObtention[g.obtention] || 0) + 1;
  }
  bilan.fonctionsInconnues = [...bilan.fonctionsInconnues];
  bilan.statsSansTexte = bilan.statsSansTexte.size;
  return { gems: sortie, levels: niveaux, valeurs: progressions, _bilan: bilan };
}
