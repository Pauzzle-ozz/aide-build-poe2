// Uniques 1.0 : la liste vient de Path of Building, les effets et les textes des FICHIERS DU JEU.
//
// Le jeu n'a pas de table « unique → modificateurs ». Mais les sources de l'export de PoB
// (src/Export/Uniques/*.lua, d'où PoB tire ses Data/Uniques) listent chaque unique par IDENTIFIANTS DE MODS DU
// JEU (« UniqueDexterity4 », parfois avec des valeurs anciennes « Mod[20,20] ») : on relit donc chaque mod dans
// la table Mods et on le décrit avec les descriptions de stats du jeu, en anglais ET en français. C'est la
// « liste de stats » recommandée en 06 § 4.3 (au lieu de traduire du texte). Les rares lignes écrites en texte
// libre par PoB (sans mod du jeu), marquées `brut`, sont traduites par le dictionnaire du projet (maison.mjs), comme les
// noms de variantes, les ligues et les sources (textes de PoB). `maison: true` sur une ligne ou une variante, et
// `maison: ['nom', 'effets']` sur un unique = traduction non officielle.
//
// Format d'un bloc : nom, base, puis en-têtes (Version:, Variant:, League:, Source:, Implicits: n,
// Base Implicits: false…) et lignes ({version:1,2}{variant:3}{group:1}{fractured}Mod ou texte). On garde la
// version actuelle (la dernière « Version: ») et on retire les variantes « (Pre x.y.z) ». Logique reprise de
// src/Export/Scripts/uModsToText.lua.
// Noms français : table Words (liste 6 = noms d'uniques) ; à défaut, API d'échange officielle (secours, D2).
import fs from 'node:fs';
import path from 'node:path';
import { table, descriptions } from './jeu/index.mjs';
import { maison } from './maison.mjs';
import { POB_DIR } from '../lib/paths.mjs';
import { retirerBalises, retirerMarquage } from '../../src/core/stat-format.mjs';

/** Descriptions de stats des objets (Metadata/Items/Equipment.it : stat_description_list). */
export const CSD_OBJETS = 'data/statdescriptions/stat_descriptions.csd';
const SOURCES = path.join(POB_DIR, 'src', 'Export', 'Uniques');
const CDN = 'https://cdn.poe2db.tw/image/';
const LISTE_UNIQUES = 6; // Words.Wordlist

/** Noms absents de la table Words du jeu, relevés sur l'API d'échange officielle en français (21/12/2026). */
const NOMS_API_ECHANGE = {
  'Vow of Naoma': 'Vœu de Naoma',
  'The Biting Gale': 'La Bise glaçante',
  'Molten Tenet': 'Précepte incandescent',
  'Pledge of Absolution': "Vœu d'absolution",
  'Horns of Brynden': 'Cornes de Brynden',
  Reverie: 'Rêverie',
  "Eshtera's Path": "Chemin d'Eshtéra",
  'Splinter of Lorrata': 'Esquille de Lorrata',
  "Safrin's Resolve": 'Détermination de Safrin',
  "Zaida's Longevity": 'Longévité de Zaïda',
  'The Road Warrior': 'Le Guerrier des routes',
};

/** En-têtes de bloc reconnus (les autres « Xxx: … » sont des lignes d'effet, ex. « Grants Skill: … »). */
const EN_TETES = new Set([
  'Version', 'Variant', 'League', 'Source', 'Implicits', 'Base Implicits', 'Selected Variant Group', 'Limited to',
  'Sockets', 'LevelReq', 'Selected Variant', 'Selected Alt Variant', 'Selected Alt Variant Two',
  'Selected Alt Variant Three', 'Radius', 'Has Alt Variant', 'Has Alt Variant Two', 'Has Alt Variant Three',
  'Base Type Id', 'Selected Version', 'Crafted', 'Allow Duplicate Variants', 'Requires Level',
]);
const ANCIENNE = /\(Pre \d|^Pre \d/i;

const nettoyer = (s) => retirerBalises(retirerMarquage(String(s ?? '').replace(/\r/g, ''))).replace(/\s+/g, ' ').trim();
const sansBalises = (l) => l.replace(/\{[^}]*\}/g, '');
/** Identifiant d'un unique : nom anglais sans apostrophes, espaces → « _ » (comme l'outil 0.5, venu de poe2db). */
export const idUnique = (nomEn) => nomEn.replace(/['’]/g, '').replace(/\s+/g, '_');

/** Blocs [[…]] d'un fichier source de PoB → lignes non vides. */
export function lireBlocs(texte) {
  return [...texte.matchAll(/\[\[\r?\n([\s\S]*?)\]\]/g)].map((m) => m[1].split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
}

/** Balises d'une ligne : { version: [..], variant: [..], group: [..], fractured, desecrated } et le reste. */
export function lireLigne(ligne) {
  const balises = {};
  let reste = ligne;
  for (;;) {
    const m = reste.match(/^\{(\w+)(?::([^}]*))?\}/);
    if (!m) break;
    const [tout, nom, val] = m;
    if (['version', 'variant', 'group'].includes(nom)) balises[nom] = val.split(',').map(Number);
    else if (nom === 'tags') balises.tags = val.split(',');
    else balises[nom] = val ?? true;
    reste = reste.slice(tout.length);
  }
  return { balises, reste };
}

export function buildUniques({ bases, aptitudeOctroyee, aptitudeAffichee = () => null, textes, statsListe, inherentes = new Map() }) {
  const mods = table('Mods');
  const tags = table('Tags');
  const modParId = new Map(mods.map((m) => [m.Id, m]));
  const mots = table('Words');
  const motsFr = table('Words', 'French');
  const rangements = table('UniqueStashLayout');
  const visuels = table('ItemVisualIdentity');
  const modsAptitudes = new Map(table('ModGrantedSkills').map((r) => [r.Mod, r.Skill]));
  const index = descriptions().index(CSD_OBJETS);

  // noms FR et icônes
  const nomFr = new Map();
  for (const w of mots) if (w.Wordlist === LISTE_UNIQUES) nomFr.set(w.Text, nettoyer(motsFr[w._i].Text2));
  const icone = new Map();
  for (const r of rangements) {
    const w = mots[r.WordsKey];
    if (!w || r.IsAlternateArt || icone.has(w.Text)) continue;
    const dds = visuels[r.ItemVisualIdentityKey]?.DDSFile;
    if (dds) icone.set(w.Text, CDN + dds.replace(/\.dds$/i, '.webp'));
  }

  // bases par nom anglais (PoB prend la base visible quand le nom existe deux fois)
  const baseParNom = new Map();
  for (const b of bases) {
    const deja = baseParNom.get(b.nom.en);
    if (!deja || (deja.cachee && !b.cachee)) baseParNom.set(b.nom.en, b);
  }
  const baseParId = new Map(bases.map((b) => [b.id, b]));

  // rang d'une stat dans l'ordre d'affichage du jeu
  const rang = (stat) => {
    const e = index.get(stat);
    return e ? -e.profondeur * 1e6 + e.ordre : 1e9;
  };

  const bilan = { blocs: 0, gardes: 0, lignesMod: 0, lignesBrutes: 0, lignesMaison: 0, lignesSansFr: 0, nomsMaison: 0, sansBase: [], nomsSansFr: [], nomsApi: 0, modsInconnus: [], doublons: [] };

  /** Texte écrit par PoB (variante, source, ligue, rayon, ligne libre) : { fr, en, maison?, frManquant? }. */
  const textePob = (domaine, en) => {
    const r = maison().choisir(domaine, en, en);
    return { fr: r.texte, en, ...(r.maison ? { maison: true } : {}), ...(r.anglais ? { frManquant: true } : {}) };
  };

  /** Ligne « Octroie l'Aptitude : … » (d'un mod ou de la base), rangée en tête des implicites comme dans PoB. */
  const ligneAptitude = (sgIndex, extra) => {
    const a = aptitudeOctroyee(sgIndex);
    return a ? { ...extra, aptitude: a.id, texte: a.texte, ...(a.maison ? { maison: true } : {}) } : null;
  };

  /** Une ligne de mod (stats du jeu, valeurs anciennes éventuelles) → ligne de l'unique. */
  function ligneMod(m, anciennes, balises) {
    let st = statsListe(m);
    if (anciennes.length) st = st.map(([id, min, max], i) => (anciennes[i] ? [id, anciennes[i][0], anciennes[i][1]] : [id, min, max]));
    const tx = textes(Object.fromEntries(st.map(([id, min, max]) => [id, min === max ? min : { min, max }])));
    const l = { mod: m.Id, niveau: m.Level, stats: st, texte: tx.texte };
    if (modsAptitudes.has(m._i)) l._aptitude = ligneAptitude(modsAptitudes.get(m._i), { mod: m.Id });
    const affichee = !tx.en.length && aptitudeAffichee(m._i);
    if (affichee) {
      l.aptitude = affichee.id;
      l.texte = affichee.texte;
    }
    if (tx.maison || (affichee && affichee.maison)) l.maison = true;
    if (tx.anglais) l.frManquant = true;
    if (balises.fractured) l.fracture = true;
    // PoB : « {desecrated} » quand le mod porte l'étiquette unveiled_mod (Modificateur Profané)
    if (balises.desecrated || (m.ImplicitTags || []).some((tg) => tags[tg]?.Id === 'unveiled_mod')) l.profane = true;
    l._rang = Math.min(...st.map(([id]) => rang(id)), 1e9);
    return l;
  }

  const uniques = [];
  const vus = new Map();
  const fichiers = fs.existsSync(SOURCES) ? fs.readdirSync(SOURCES).filter((f) => f.endsWith('.lua')).sort() : [];
  for (const f of fichiers) {
    for (const lignes of lireBlocs(fs.readFileSync(path.join(SOURCES, f), 'utf8'))) {
      bilan.blocs++;
      const nomEn = lignes[0];
      const entetes = { Version: [], Variant: [] };
      const contenu = []; // { ligne, implicite }
      let baseImposee = null;
      const candidates = []; // lignes de base : « {version:3}Knight Armour », « {variant:2}Ruby »…
      let implicitesRestantes = null;
      let avecImplicitesBase = true;
      for (let k = 1; k < lignes.length; k++) {
        const l = lignes[k];
        const spec = l.match(/^([A-Za-z ]+): (.+)$/);
        if (spec && EN_TETES.has(spec[1]) && !(implicitesRestantes > 0)) {
          const [, cle, val] = spec;
          if (cle === 'Version' || cle === 'Variant') entetes[cle].push(val);
          else if (cle === 'Implicits') implicitesRestantes = Number(val);
          else if (cle === 'Base Implicits') avecImplicitesBase = val !== 'false';
          else if (cle === 'Base Type Id') baseImposee = baseParId.get(val) || null;
          else entetes[cle] = val;
          continue;
        }
        const nu = sansBalises(l);
        const commeBase = !contenu.length && baseParNom.get(nu);
        if (commeBase && !(implicitesRestantes > 0)) {
          candidates.push({ base: commeBase, balises: lireLigne(l).balises });
          continue;
        }
        contenu.push({ ligne: l, implicite: implicitesRestantes > 0 });
        if (implicitesRestantes > 0) implicitesRestantes--;
      }
      const versionActuelle = entetes.Version.length || null;
      const variantes = entetes.Variant.map((nom, i) => ({ n: i + 1, nom, ancienne: ANCIENNE.test(nom) }));
      const renumero = new Map();
      for (const v of variantes) if (!v.ancienne) renumero.set(v.n, renumero.size + 1);
      const garderLigne = (b) => {
        if (versionActuelle && b.version && !b.version.includes(versionActuelle)) return false;
        if (b.variant && variantes.length && !b.variant.some((n) => renumero.has(n))) return false;
        return true;
      };
      // base de la version actuelle ; plusieurs bases selon la variante → la première, les autres à part
      const bonnes = candidates.filter((c) => garderLigne(c.balises));
      const base = baseImposee || bonnes[0]?.base || null;
      const basesVariantes = bonnes
        .filter((c) => c.base !== base && c.balises.variant)
        .map((c) => ({ base: c.base.id, variantes: c.balises.variant.filter((n) => renumero.has(n)).map((n) => renumero.get(n)) }));
      if (!base) {
        bilan.sansBase.push(nomEn);
        continue;
      }
      // la base choisie peut ne valoir que pour certaines variantes
      const variantesBase = bonnes.find((c) => c.base === base)?.balises.variant;

      const implicites = [];
      const explicites = [];
      const debut = [];
      const fin = [];
      let dejaMod = false;
      let niveauRequis = base.niveauRequis || 1;
      // implicites de la base (sauf « Base Implicits: false »)
      const textesBase = new Map();
      if (avecImplicitesBase) {
        for (const sg of inherentes.get(base.id) || []) {
          const a = ligneAptitude(sg, { base: true });
          if (a) implicites.push(a);
        }
        for (const idMod of base.implicites || []) {
          const m = modParId.get(idMod);
          if (!m) continue;
          const l = ligneMod(m, [], {});
          l.base = true;
          if (l.aptitude) implicites.splice(implicites.filter((x) => x.aptitude).length, 0, l);
          else implicites.push(l);
          textesBase.set(l.texte.en.join('\n'), l);
        }
      }
      for (const { ligne, implicite } of contenu) {
        const { balises, reste } = lireLigne(ligne);
        const mm = reste.match(/^([A-Za-z0-9_]+)((?:\[-?\d+,-?\d+\])*)$/);
        const m = mm && modParId.get(mm[1]);
        if (!garderLigne(balises)) {
          if (m || mm) dejaMod = true;
          continue;
        }
        let l;
        if (m) {
          const anciennes = [...(mm[2] || '').matchAll(/\[(-?\d+),(-?\d+)\]/g)].map((x) => [Number(x[1]), Number(x[2])]);
          l = ligneMod(m, anciennes, balises);
          bilan.lignesMod++;
          dejaMod = true;
          if (m.Level) niveauRequis = Math.max(niveauRequis, Math.floor(m.Level * 0.8));
        } else {
          if (mm && /^Unique|Implicit|^[A-Z][a-z]+[A-Z]\w*\d$/.test(mm[1])) bilan.modsInconnus.push(`${nomEn} : ${mm[1]}`);
          const { fr, en, ...marques } = textePob('uniques', reste);
          l = { brut: true, texte: { fr: [fr], en: [en], ...(marques.maison ? { client: [en] } : {}) }, ...marques, _rang: 0 };
          bilan.lignesBrutes++;
        }
        if (l.maison) bilan.lignesMaison++;
        if (l.frManquant) bilan.lignesSansFr++;
        if (balises.variant) {
          const v = balises.variant.filter((n) => renumero.has(n)).map((n) => renumero.get(n));
          if (v.length) l.variantes = v;
        }
        if (balises.group) l.groupe = balises.group;
        // une ligne de version / variante qui reprend le texte d'un implicite de la base le remplace (comme PoB)
        const remplace = (balises.version || balises.variant) && textesBase.get(l.texte.en.join('\n'));
        if (l._aptitude) {
          if (balises.variant) l._aptitude.variantes = l.variantes;
          implicites.splice(implicites.filter((x) => x.aptitude).length, 0, l._aptitude);
          delete l._aptitude;
          if (!l.texte.en.length) continue; // mod sans autre effet affiché (dummy_stat_display_nothing)
        }
        if (implicite || remplace) {
          if (remplace) {
            const i = implicites.indexOf(remplace);
            if (i >= 0 && !remplace._remplace) implicites.splice(i, 1, l);
            else implicites.push(l);
            remplace._remplace = true;
          } else implicites.push(l);
        } else if (l.brut) (dejaMod ? fin : debut).push(l);
        else explicites.push(l);
      }
      explicites.sort((a, b) => a._rang - b._rang);
      if (entetes.LevelReq) niveauRequis = Math.max(niveauRequis, Number(entetes.LevelReq) || 0);

      const fr = nomFr.get(nomEn) || NOMS_API_ECHANGE[nomEn] || null;
      if (!nomFr.has(nomEn) && NOMS_API_ECHANGE[nomEn]) bilan.nomsApi++;
      const nom = maison().choisir('uniques', nomEn, fr);
      if (nom.maison) bilan.nomsMaison++;
      if (nom.anglais) bilan.nomsSansFr.push(nomEn);
      let id = idUnique(nomEn);
      if (vus.has(id)) {
        bilan.doublons.push(nomEn);
        vus.set(id, vus.get(id) + 1);
        id = `${id}__${vus.get(id)}`;
      } else vus.set(id, 1);
      const propre = (l) => {
        const { _rang, _remplace, ...reste } = l;
        return reste;
      };
      const garderVariantes = variantes.filter((v) => !v.ancienne).map((v) => textePob('uniques', v.nom));
      const maisonDe = [nom.maison && 'nom', [...implicites, ...explicites, ...debut, ...fin].some((l) => l.maison) && 'effets'].filter(Boolean);
      uniques.push(Object.fromEntries(Object.entries({
        id,
        nom: { fr: nom.texte, en: nomEn },
        maison: maisonDe.length ? maisonDe : undefined,
        frManquant: nom.anglais,
        nomSource: !nomFr.has(nomEn) && fr ? 'api-echange' : undefined,
        base: base.id,
        classe: base.classe,
        basesVariantes: basesVariantes.length ? basesVariantes : undefined,
        variantesBase: variantesBase && basesVariantes.length ? variantesBase.filter((n) => renumero.has(n)).map((n) => renumero.get(n)) : undefined,
        niveauRequis,
        ligue: entetes.League && textePob('uniques', entetes.League),
        source: entetes.Source && textePob('uniques', entetes.Source),
        limite: entetes['Limited to'] ? Number(entetes['Limited to']) || entetes['Limited to'] : undefined,
        rayon: entetes.Radius && textePob('rayons', entetes.Radius),
        chasses: entetes.Sockets,
        variantes: garderVariantes.length ? garderVariantes : undefined,
        variantesSimultanees: ['Has Alt Variant', 'Has Alt Variant Two', 'Has Alt Variant Three'].filter((k) => entetes[k] === 'true').length + 1 || undefined,
        implicites: implicites.map(propre),
        mods: [...debut, ...explicites, ...fin].map(propre),
        icone: icone.get(nomEn) || null,
        fichierPob: f,
      }).filter(([, v]) => v !== undefined && v !== null)));
      bilan.gardes++;
    }
  }
  for (const u of uniques) if (u.variantesSimultanees === 1) delete u.variantesSimultanees;
  return { uniques, bilan };
}
