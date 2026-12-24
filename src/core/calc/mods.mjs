// Base de modificateurs du moteur de calcul (session S12) : mêmes règles que Path of Building (Classes/ModStore.lua
// et ModDB.lua), pour pouvoir comparer nos résultats aux siens.
//
// Un modificateur : { n: nom, t: type, v: valeur, f: drapeaux, k: mots-clés, g: [conditions…], source }
//   types : BASE (s'ajoute), INC (% d'augmentation, s'additionnent), MORE (% de « davantage », se multiplient),
//           FLAG (vrai / faux), OVERRIDE (remplace), LIST (valeurs diverses), MAX (la plus grande compte)
//   source : d'où il vient — « Tree:<id du passif> », « Item:<emplacement> », « Base », « Gem:<id> » : sert à expliquer
//   chaque total (detail()) et à filtrer (cfg.source = 'Item').
// Les noms des modificateurs, des stats et des conditions sont ceux de PoB, en anglais : ils ne sont jamais affichés.
//
// cfg (facultatif) décrit l'action calculée : { flags, keywordFlags, source, slotName, skillName, skillTypes, skillCond,
// overrideCond, skillStats, skillDist, skillPart, item… }.
//
// Sans module Node : utilisé par le serveur local, le navigateur et les outils MCP.
import { contient, et, motsClesVrais } from './drapeaux.mjs';

// Valeurs qui gardent des décimales quand on les met à l'échelle (data.highPrecisionMods de PoB)
const ELEMENTS_VOL = ['', 'Physical', 'Elemental', 'Fire', 'Cold', 'Lightning', 'Chaos'];
export const PRECISION = {
  CritChance: { BASE: 2 }, SelfCritChance: { BASE: 2 },
  ...Object.fromEntries(['Life', 'Mana', 'EnergyShield', 'Ward'].map((r) => [`${r}RegenPercent`, { BASE: 2 }])),
  ...Object.fromEntries(['Life', 'Mana', 'EnergyShield', 'Ward', 'Rage'].map((r) => [`${r}Regen`, { BASE: 1 }])),
  ...Object.fromEntries(['Life', 'Mana', 'EnergyShield'].flatMap((r) => [[`${r}DegenPercent`, { BASE: 2 }], [`${r}Degen`, { BASE: 1 }]])),
  ...Object.fromEntries(ELEMENTS_VOL.flatMap((e) => ['Life', 'Mana', 'EnergyShield'].map((r) => [`${e}Damage${r}Leech`, { BASE: 2 }]))),
  SupportManaMultiplier: { MORE: 4 }, ReservationMultiplier: { MORE: 4 },
};
const PRECISION_PAR_DEFAUT = 1;

/** Arrondi de PoB : au plus proche, demi vers le haut. */
export function arrondir(x, decimales = 0) {
  const p = 10 ** decimales;
  return Math.floor(x * p + 0.5) / p;
}

/** Copie d'un modificateur (valeur et conditions comprises). */
export const copier = (m) => structuredClone(m);

/** Valeur modifiable d'un modificateur : lui-même, ou celui qu'il porte ({ mod }) ou sa valeur ({ value }). */
function surValeur(valeur, f) {
  if (typeof valeur === 'number') return f(valeur);
  if (valeur && typeof valeur === 'object') {
    if (valeur.mod) return typeof valeur.mod.v === 'number' ? { ...valeur, mod: { ...valeur.mod, v: f(valeur.mod.v) } } : valeur;
    if (typeof valeur.value === 'number') return { ...valeur, value: f(valeur.value) };
  }
  return valeur;
}

const partieEntiere = Math.trunc;

/** Modificateur mis à l'échelle (« 20 % d'Augmentation de l'effet de… »), avec les arrondis du jeu. */
export function mettreAEchelle(mod, echelle, { auPlusProche = false } = {}) {
  if (echelle === 1 || mod.g?.some((t) => t.unscalable)) return mod;
  const m = copier(mod);
  let sous = m;
  const v = m.v;
  if (v && typeof v === 'object') {
    if (v.mod) sous = v.mod;
    else if (v.keyOfScaledMod) {
      const c = v.keyOfScaledMod;
      v[c] = v.key === 'level' ? Math.floor(v[c] * echelle) : arrondir(v[c] * echelle, 2);
    }
  }
  if (typeof sous.v === 'number') {
    const precision = PRECISION[sous.n]?.[sous.t] ?? (Number.isInteger(sous.v) ? null : PRECISION_PAR_DEFAUT);
    if (precision) {
      const p = 10 ** precision;
      sous.v = Math.floor(sous.v * echelle * p) / p;
    } else if (auPlusProche) sous.v = Math.sign(sous.v) * Math.floor(Math.abs(sous.v * echelle) + 0.5);
    else sous.v = partieEntiere(arrondir(sous.v * echelle, 2));
  }
  return m;
}

/** Fabrique un modificateur : creerMod('Life', 'INC', 10, 'Base', { type: 'Condition', var: 'LowLife' }…). */
export function creerMod(n, t, v, source = 'Base', ...reste) {
  const m = { n, t, v, source };
  const nombres = [];
  for (const x of reste) {
    if (typeof x === 'number') nombres.push(x);
    else if (x) (m.g ||= []).push(x);
  }
  if (nombres[0]) m.f = nombres[0];
  if (nombres[1]) m.k = nombres[1];
  return m;
}

// --- lectures : quelles conditions et quels compteurs les effets du build regardent (« si vous avez Tué Récemment »…)
let suivi = null;
const DU_BUILD = /^(Tree|Item|Skill|Gem):/;
/**
 * Exécute f() en notant ce que ses modificateurs lisent : { conditions: Map(nom → lu par un effet du build), compteurs: idem }.
 * Un état de l'ennemi est noté « ennemi:<nom> ».
 */
export function suivreLectures(f) {
  const avant = suivi;
  suivi = { conditions: new Map(), compteurs: new Map() };
  try {
    return { resultat: f(), ...suivi };
  } finally {
    suivi = avant;
  }
}
function noter(genre, base, noms, mod) {
  for (const nom of noms) {
    const cle = base.acteur.estEnnemi ? `ennemi:${nom}` : nom;
    if (!suivi[genre].get(cle)) suivi[genre].set(cle, DU_BUILD.test(mod.source));
  }
}

export class BaseMods {
  /**
   * acteur = { stats: {…}, ennemi, joueur, objets… } : ce que lisent les conditions « par X de Force », « ennemi… »
   * parent : autre base dont tout compte aussi ici. Les modificateurs d'une aptitude s'ajoutent ainsi à ceux du personnage
   * sans les toucher ; ceux du parent sont évalués avec les conditions et multiplicateurs de l'enfant.
   */
  constructor(acteur = { stats: {} }, parent = null) {
    this.parent = parent;
    this.mods = new Map();
    this.conditions = {};
    this.multiplicateurs = {};
    this.acteur = acteur;
    acteur.stats ||= {};
  }

  ajouter(mod) {
    const l = this.mods.get(mod.n);
    if (l) l.push(mod);
    else this.mods.set(mod.n, [mod]);
  }

  ajouterListe(mods, echelle = 1) {
    for (const m of mods) this.ajouter(echelle === 1 ? m : mettreAEchelle(m, echelle));
  }

  /** Remplace le modificateur de même nom, type, drapeaux et source, ou l'ajoute. */
  remplacer(n, t, v, source, ...reste) {
    const mod = creerMod(n, t, v, source, ...reste);
    const liste = this.mods.get(n) || [];
    const i = liste.findIndex((m) => m.t === t && m.source === source && (m.f || 0) === (mod.f || 0) && (m.k || 0) === (mod.k || 0));
    if (i >= 0) liste[i] = mod;
    else this.ajouter(mod);
  }

  /** nouveau('Life', 'BASE', 12, 'Base', drapeaux?, motsClés?, ...conditions) */
  nouveau(...args) {
    this.ajouter(creerMod(...args));
  }

  *#trouver(type, cfg, noms) {
    const drapeaux = cfg?.flags || 0;
    const mots = cfg?.keywordFlags || 0;
    const source = cfg?.source;
    for (const nom of noms) {
      const liste = this.mods.get(nom);
      if (!liste) continue;
      for (const m of liste) {
        if (type && m.t !== type) continue;
        if (!contient(drapeaux, m.f) || !motsClesVrais(mots, m.k)) continue;
        if (source && m.source !== source && String(m.source || '').split(':')[0] !== source) continue;
        yield m;
      }
    }
  }

  /** Somme des modificateurs d'un type (BASE, INC). */
  somme(type, cfg, ...noms) {
    let total = 0;
    for (let b = this; b; b = b.parent) {
      const limites = {};
      for (const m of b.#trouver(type, cfg, noms)) total += m.g ? this.evaluer(m, cfg, limites) || 0 : m.v;
    }
    return total;
  }

  /** Produit des « davantage » : par nom, arrondi à deux décimales comme dans PoB. */
  plus(cfg, ...noms) {
    let produit = 1;
    for (let b = this; b; b = b.parent) {
      let total = 1;
      let precision = null;
      const limites = {};
      for (const nom of noms) {
        let r = 1;
        for (const m of b.#trouver('MORE', cfg, [nom])) {
          r *= 1 + ((m.g ? this.evaluer(m, cfg, limites) : m.v) || 0) / 100;
          precision = Math.max(precision ?? 0, PRECISION[m.n]?.[m.t] ?? precision ?? 0) || null;
        }
        if (precision) total = Math.floor(total * r * 10 ** precision) / 10 ** precision;
        else total *= arrondir(r, 2);
      }
      produit *= total;
    }
    return produit;
  }

  /** Multiplicateur complet : (1 + augmentations) × davantage. */
  multiplicateurDe(cfg, ...noms) {
    return (1 + this.somme('INC', cfg, ...noms) / 100) * this.plus(cfg, ...noms);
  }

  drapeau(cfg, ...noms) {
    const c = cfg?.ignorerSource ? { ...cfg, source: null } : cfg;
    for (let b = this; b; b = b.parent) for (const m of b.#trouver('FLAG', c, noms)) if (m.g ? this.evaluer(m, cfg) : m.v) return true;
    return false;
  }

  /** Valeur imposée, ou undefined. */
  impose(cfg, ...noms) { return this.imposePar(cfg, ...noms)?.valeur; }

  /** Valeur imposée et le modificateur qui l'impose : { valeur, mod }, ou undefined. */
  imposePar(cfg, ...noms) {
    for (let b = this; b; b = b.parent) {
      for (const m of b.#trouver('OVERRIDE', cfg, noms)) {
        const v = m.g ? this.evaluer(m, cfg) : m.v;
        if (v !== undefined && v !== false) return { valeur: v, mod: m };
      }
    }
    return undefined;
  }

  liste(cfg, ...noms) {
    const out = [];
    for (let b = this; b; b = b.parent) {
      for (const m of b.#trouver('LIST', cfg, noms)) {
        const v = m.g ? this.evaluer(m, cfg) : m.v;
        if (v !== undefined && v !== false) out.push(v);
      }
    }
    return out;
  }

  /** La plus grande valeur des modificateurs MAX, ou undefined. */
  maximum(cfg, ...noms) {
    let max;
    for (const { valeur } of this.detail('MAX', cfg, ...noms)) if (valeur > (max || 0)) max = valeur;
    return max;
  }

  /** Les modificateurs qui comptent, avec leur valeur : pour expliquer un total. [{ valeur, mod }] */
  detail(type, cfg, ...noms) {
    const out = [];
    for (let b = this; b; b = b.parent) {
      const limites = {};
      for (const m of b.#trouver(type, cfg, noms)) {
        const valeur = m.g ? this.evaluer(m, cfg, limites) : m.v;
        if (valeur !== undefined && valeur !== 0 && valeur !== false) out.push({ valeur, mod: m });
      }
    }
    return out;
  }

  existe(type, cfg, ...noms) {
    for (let b = this; b; b = b.parent) for (const _ of b.#trouver(type, cfg, noms)) return true;
    return false;
  }

  condition(nom, cfg) {
    if (cfg?.overrideCond && cfg.overrideCond[nom] !== undefined) return cfg.overrideCond[nom];
    for (let b = this; b; b = b.parent) if (b.conditions[nom]) return true;
    return this.drapeau(cfg, `Condition:${nom}`);
  }

  multiplicateur(nom, cfg) {
    const impose = this.impose(cfg, `Multiplier:${nom}`);
    if (impose !== undefined) return impose;
    let n = 0;
    for (let b = this; b; b = b.parent) n += b.multiplicateurs[nom] || 0;
    return n + this.somme('BASE', cfg, `Multiplier:${nom}`);
  }

  /** Stat déjà calculée du personnage (0 si elle ne l'est pas encore). */
  stat(nom, cfg) {
    return this.acteur.stats[nom] ?? cfg?.skillStats?.[nom] ?? 0;
  }

  #acteur(type) {
    const a = this.acteur;
    if (type === 'player') return a.joueur || a.parent?.joueur || a.ennemi?.joueur;
    return { enemy: a.ennemi, parent: a.parent, minion: a.creature }[type] || a[type];
  }

  #limite(valeur, limite, negative = false) {
    return surValeur(valeur, (x) => (negative ? Math.max(x, limite) : Math.min(x, limite)));
  }

  /**
   * Valeur d'un modificateur selon ses conditions (undefined = ne s'applique pas).
   * limites : totaux déjà atteints par les modificateurs à plafond commun (« jusqu'à X au total »).
   */
  evaluer(mod, cfg, limites) {
    let valeur = mod.v;
    const tags = mod.g || [];
    for (const t of tags) {
      switch (t.type) {
        case 'Multiplier': {
          let cible = this;
          let cibleLimite = this;
          if (t.limitActor) {
            cibleLimite = this.#acteur(t.limitActor)?.mods;
            if (!cibleLimite) return undefined;
          }
          if (t.actor) {
            cible = this.#acteur(t.actor)?.mods;
            if (!cible) return undefined;
          }
          if (suivi) noter('compteurs', cible, t.varList || [t.var], mod);
          const base = t.varList ? t.varList.reduce((s, x) => s + cible.multiplicateur(x, cfg), 0) : cible.multiplicateur(t.var, cfg);
          const div = t.divVar ? this.multiplicateur(t.divVar, cfg) : t.div || 1;
          let mult = Math.floor(base / div + 0.0001);
          let total = null;
          let totalNegatif = null;
          if (t.limit != null || t.limitVar) {
            const limite = t.limit ?? cibleLimite.multiplicateur(t.limitVar, cfg);
            if (t.limitTotal) total = limite;
            else if (t.limitNegTotal) totalNegatif = limite;
            else mult = Math.min(mult, limite);
          }
          if (t.invert && mult !== 0) mult = 1 / mult;
          valeur = surValeur(valeur, (x) => x * mult + (t.base || 0));
          if (total !== null) valeur = this.#limite(valeur, total);
          if (totalNegatif !== null) valeur = this.#limite(valeur, totalNegatif, true);
          break;
        }
        case 'MultiplierThreshold': {
          let cible = this;
          let cibleSeuil = this;
          if (t.thresholdActor) {
            cibleSeuil = this.#acteur(t.thresholdActor)?.mods;
            if (!cibleSeuil) return undefined;
          }
          if (t.actor) {
            cible = this.#acteur(t.actor)?.mods;
            if (!cible) return undefined;
          }
          if (suivi) noter('compteurs', cible, t.varList || [t.var], mod);
          const mult = t.varList ? t.varList.reduce((s, x) => s + cible.multiplicateur(x, cfg), 0) : cible.multiplicateur(t.var, cfg);
          const seuil = t.threshold ?? (t.thresholdActor ? cibleSeuil : cible).multiplicateur(t.thresholdVar, cfg);
          if ((t.upper && mult > seuil) || (t.equals && mult !== seuil) || (!t.upper && mult < seuil)) return undefined;
          break;
        }
        case 'PerStat':
        case 'PercentStat': {
          const cible = (t.actor && this.#acteur(t.actor)?.mods) || this;
          const base = t.statList ? t.statList.reduce((s, x) => s + cible.stat(x, cfg), 0) : cible.stat(t.stat, cfg);
          let mult;
          if (t.type === 'PerStat') {
            const div = t.divVar ? this.multiplicateur(t.divVar, cfg) : t.div || 1;
            mult = Math.floor(base / div + 0.0001);
          } else {
            const pct = t.percent ?? this.multiplicateur(t.percentVar, cfg);
            mult = (base * pct) / 100;
            if (t.floor) mult = Math.floor(mult);
          }
          let total = null;
          if (t.limit != null || t.limitVar) {
            const limite = t.limit ?? this.multiplicateur(t.limitVar, cfg);
            if (t.limitTotal) total = limite;
            else mult = Math.min(mult, limite);
          }
          const calcul = (x) => x * mult + (t.base || 0);
          valeur = surValeur(valeur, t.type === 'PercentStat' ? (x) => Math.ceil(calcul(x)) : calcul);
          if (total !== null) valeur = this.#limite(valeur, total);
          break;
        }
        case 'StatThreshold': {
          const stat = t.statList ? t.statList.reduce((s, x) => s + this.stat(x, cfg), 0) : this.stat(t.stat, cfg);
          let seuil = t.threshold ?? this.stat(t.thresholdStat, cfg);
          if (t.thresholdPercent != null || t.thresholdPercentVar) seuil *= (t.thresholdPercent ?? this.multiplicateur(t.thresholdPercentVar, cfg)) / 100;
          if (t.upper ? stat > seuil : stat < seuil) return undefined;
          break;
        }
        case 'DistanceRamp': {
          const d = cfg?.skillDist;
          if (d == null) return undefined;
          const r = t.ramp;
          const i = r.findIndex((p, k) => k > 0 && d <= p[0]);
          const f = d <= r[0][0] ? r[0][1] : i < 0 ? r[r.length - 1][1] : r[i - 1][1] + ((r[i][1] - r[i - 1][1]) * (d - r[i - 1][0])) / (r[i][0] - r[i - 1][0]);
          valeur *= f;
          break;
        }
        case 'Limit': {
          const limite = t.limit ?? this.multiplicateur(t.limitVar, cfg);
          valeur = t.neg ? Math.max(valeur, -limite) : Math.min(valeur, limite);
          break;
        }
        case 'Condition': {
          if (suivi) noter('conditions', this, t.varList || [t.var], mod);
          const vrai = (x) => this.condition(x, cfg) || !!cfg?.skillCond?.[x];
          if ((t.varList || [t.var]).some(vrai) === !!t.neg) return undefined;
          break;
        }
        case 'ActorCondition': {
          const cible = t.actor ? this.#acteur(t.actor)?.mods : this;
          if (suivi && cible && (t.var || t.varList)) noter('conditions', cible, t.varList || [t.var], mod);
          let ok = false;
          if (cible && (t.var || t.varList)) ok = (t.varList || [t.var]).some((x) => cible.condition(x, cfg));
          else if (t.actor && cfg?.actor === t.actor) ok = true;
          if (ok === !!t.neg) return undefined;
          break;
        }
        case 'ItemCondition': {
          if (!this.#conditionObjet(t, cfg)) return undefined;
          break;
        }
        case 'SkillName': {
          const nom = String((t.summonSkill ? cfg?.summonSkillName : cfg?.skillName) || '').toLowerCase();
          const ok = (t.skillNameList || [t.skillName]).some((x) => {
            const s = String(x).toLowerCase();
            return t.partialMatch ? nom.includes(s) : s === nom;
          });
          if (ok === !!t.neg) return undefined;
          break;
        }
        case 'SkillId':
          if (cfg?.skillId !== t.skillId) return undefined;
          break;
        case 'SkillPart': {
          if (!cfg) return undefined;
          if ((t.skillPartList || [t.skillPart]).includes(cfg.skillPart) === !!t.neg) return undefined;
          break;
        }
        case 'SkillType': {
          const ok = (t.skillTypeList || [t.skillType]).some((x) => cfg?.skillTypes?.has(x));
          if (ok === !!t.neg) return undefined;
          break;
        }
        case 'GemTag': {
          const ok = (t.gemTagList || [t.gemTag]).some((x) => cfg?.gemTags?.has(String(x).toLowerCase()));
          if (ok === !!t.neg) return undefined;
          break;
        }
        case 'BaseFlag':
          if (!!cfg?.baseFlags?.[t.baseFlag] === !!t.neg) return undefined;
          break;
        case 'SlotName': {
          if (!cfg) return undefined;
          if ((t.slotNameList || [t.slotName]).includes(cfg.slotName) === !!t.neg) return undefined;
          break;
        }
        case 'ModFlagOr':
          if (!cfg?.flags || !et(cfg.flags, t.modFlags)) return undefined;
          break;
        case 'KeywordFlagAnd':
          if (!cfg?.keywordFlags || et(cfg.keywordFlags, t.keywordFlags) !== t.keywordFlags) return undefined;
          break;
        // propres aux Créatures (étiquettes du monstre) et aux châsses de PoE1 : jamais vrais pour le personnage
        case 'MonsterTag':
        case 'SocketedIn':
          return undefined;
        default: // GlobalEffect, IgnoreCond, DisablesItem… : lus ailleurs, sans effet sur la valeur
      }
    }
    if (limites) {
      for (const t of tags) {
        if (t.globalLimit == null || !t.globalLimitKey) continue;
        const deja = limites[t.globalLimitKey] || 0;
        valeur = valeur || 0;
        if (deja + valeur > t.globalLimit) valeur = t.globalLimit - deja;
        limites[t.globalLimitKey] = deja + valeur;
      }
    }
    return valeur;
  }

  /** « si votre armure de torse est normale », « par objet corrompu », « si aucun objet n'a de Résistance »… */
  #conditionObjet(t, cfg) {
    const objets = this.acteur.objets || {};
    const majuscules = String(t.itemSlot || '').trim().replace(/\b\w/g, (x) => x.toUpperCase());
    let liste;
    if (t.allSlots) liste = Object.entries(objets).filter(([, o]) => o);
    else if (t.bothSlots) {
      const [a, b] = [objets[`${majuscules} 1`], objets[`${majuscules} 2`]];
      liste = a && b ? [[`${majuscules} 1`, a], [`${majuscules} 2`, b]] : [];
    } else {
      const o = objets[majuscules] || cfg?.item;
      liste = o ? [[majuscules, o]] : [];
    }
    const tests = [];
    for (const [slot, o] of liste) {
      if (t.searchCond && !(t.excludeSelf && slot === majuscules)) tests.push(o.lignes?.some((l) => l.toLowerCase().includes(t.searchCond.toLowerCase())) || false);
      if (t.rarityCond) tests.push(o.rarete === t.rarityCond);
      if (t.corruptedCond !== undefined) tests.push(!!o.corrompu === t.corruptedCond);
    }
    if (tests.includes(!!t.neg)) return false;
    return liste.length > 0 || !!t.neg;
  }
}
