// Coût d'une aptitude (Mana, Vie, Égide runique…), au lancement et par seconde (S18). Suit Modules/CalcOffence.lua de Path of
// Building. Plusieurs effets en dépendent : « ajoute aux Attaques des dégâts physiques égaux à x % de leur coût en Vie »…
import { arrondir } from './mods.mjs';

/** Ressources, dans l'ordre où le jeu les transforme l'une en l'autre : [nom, réserve, au lancement ?, en % de la réserve ?]. */
const RESSOURCES = [
  ['Mana', 'Mana', true], ['Life', 'Life', true], ['ES', 'ES', true], ['Ward', 'Ward', true], ['Soul', 'Soul', true], ['Rage', 'Rage', true],
  ['ManaPercent', 'Mana', true, true], ['ESPercent', 'ES', true, true], ['LifePercent', 'Life', true, true], ['WardPercent', 'Ward', true, true],
  ['ManaPerMinute', 'Mana', false], ['ESPerMinute', 'ES', false], ['LifePerMinute', 'Life', false], ['WardPerMinute', 'Ward', false], ['RagePerMinute', 'Rage', false],
  ['ManaPercentPerMinute', 'Mana', false, true], ['ESPercentPerMinute', 'ES', false, true], ['LifePercentPerMinute', 'Life', false, true],
];
const vide = () => ({ base: 0, sansMult: 0, final: 0, ajout: 0 });
const signe = (mult, x) => Math.max(0, mult < 1 ? Math.ceil(mult * x - 1e-9) : Math.floor(mult * x + 1e-9));

/** Coût par seconde d'une aptitude payée à chaque utilisation : ajouté une fois sa vitesse connue. */
export function coutsParSeconde(etapes, m, { don, d }, s) {
  const paye = m.drapeau(null, 'EnergyShieldProtectsMana');
  const coups = s.Repeats || 1;
  for (const [nom, , lancement] of RESSOURCES) {
    if (!lancement || !(s[`${nom}Cost`] > 0) || !(s.Speed > 0 || s.Cooldown)) continue;
    if (etapes[`${nom}PerSecondCost`] && !(paye && m.somme('BASE', null, 'ManaCostAsEnergyShieldCost'))) continue;
    let parSeconde;
    if (d.trap || d.mine) parSeconde = s.TrapCooldown || s.Cooldown ? 1 / (s.TrapCooldown || s.Cooldown) : s.TrapThrowingSpeed || s.MineLayingSpeed || 0;
    else if (d.totem) parSeconde = (s.TotemPlacementSpeed || 0) / coups;
    else if (m.drapeau(null, 'HasSeals') && m.drapeau(null, 'DamageSeal') && m.drapeau(null, 'UseMaxUnleash')) parSeconde = (don.hitTimeOverride || 0) / coups;
    else if (s.EffectiveReloadTime) parSeconde = s.EffectiveBoltCount ? 1 / (s.TotalFiringTime + s.EffectiveReloadTime) : 0;
    else parSeconde = (s.Speed > 0 ? s.Speed : 1 / s.Cooldown) / coups;
    const stat = `${paye && nom === 'Mana' ? 'ES' : nom}PerSecondCost`;
    s[stat] = (s[stat] || 0) + s[`${nom}Cost`] * parSeconde;
    etapes[stat] ||= { parUtilisation: s[`${nom}Cost`], parSeconde, total: s[stat] };
  }
}

/** Écrit dans `s` les stats ManaCost, LifeCost, ManaPerSecondCost… et rend les étapes de chaque coût. */
export function couts(m, cfg, apt, T, s) {
  const etapes = {};
  // sans coût de base, rien ne s'ajoute (Archimage…) ; un coût de base nul reste un coût
  if (m.drapeau(cfg, 'HasNoCost') || !Object.keys(apt.effet.couts || {}).length) return etapes;
  const duNiveau = Object.fromEntries(Object.entries(apt.effet.couts || {}).map(([k, c]) => [k, Array.isArray(c) ? c[apt.rang] : c]));
  const part = (nom) => m.somme('BASE', cfg, nom) / 100;
  const enVieEnPlus = part('BaseManaCostAsLifeCost');
  const enBouclierEnPlus = part('ManaCostAsEnergyShieldCost');
  const partVie = Math.min(part('HybridManaAndLifeCost_Life'), 1);
  const mult = Math.floor(m.plus(cfg, 'SupportManaMultiplier') * 1e4 + 1e-6) / 1e4;
  const c = {};

  // --- coûts de base, multipliés par les soutiens, puis transformés d'une ressource en une autre
  for (const [nom, reserve, lancement] of RESSOURCES) {
    const x = (c[nom] = vide());
    x.base = arrondir((m.impose(cfg, `Base${nom}CostOverride`) ?? duNiveau[nom] ?? 0) / (lancement ? 1 : 60), 2);
    x.sansMult = m.somme('BASE', cfg, `${nom}CostNoMult`);
    if (lancement) {
      x.base += m.somme('BASE', cfg, `${nom}CostBase`);
      x.ajout = m.somme('BASE', cfg, `${nom}Cost`, 'Cost');
    }
    const brut = x.base * mult + x.sansMult;
    x.final = Math.floor(brut + 1e-9);
    // tout le coût en Mana payé par une autre ressource
    const remplacer = (de) => {
      x.base += de.base;
      x.sansMult += de.sansMult;
      x.final += de.final;
      if (lancement) {
        const plat = m.somme('BASE', cfg, `${nom.replace(reserve, 'Mana')}Cost`);
        x.ajout += Math.max(0, plat);
        de.ajout -= plat;
      }
      de.base = de.sansMult = de.final = 0;
    };
    const mana = c[nom.replace(reserve, 'Mana')];
    if (reserve === 'Life') {
      if (m.drapeau(cfg, 'CostLifeInsteadOfMana')) remplacer(mana);
      else if (enVieEnPlus > 0 || partVie > 0) {
        x.base = mana.base;
        x.final = arrondir(brut + arrondir(mana.final * partVie) + Math.floor(x.base * mult + 1e-9) * enVieEnPlus);
        if (lancement && partVie > 0) x.ajout += arrondir(Math.max(0, m.somme('BASE', cfg, `${nom.replace('Life', 'Mana')}Cost`)) * partVie);
      }
    } else if (reserve === 'ES') {
      if (m.drapeau(cfg, 'SpellCostESInsteadOfMana') && apt.types.has(T.Spell)) remplacer(mana);
      else if (enBouclierEnPlus > 0) {
        x.base = mana.base;
        x.final = arrondir(brut + arrondir(mana.final * enBouclierEnPlus));
      }
    } else if (nom === 'Ward') {
      const autres = arrondir(c.Mana.final * part('WardCostAsPercentOfManaCost')) + arrondir(c.Life.final * part('WardCostAsPercentOfLifeCost'));
      if (autres > 0) {
        x.base += autres;
        x.final += autres;
      }
    } else if (nom === 'Rage' && m.drapeau(cfg, 'CostRageInsteadOfSouls')) {
      x.base = x.final = c.Soul.base;
      c.Soul = vide();
    }
  }

  // --- augmentation, davantage, efficacité, puis les coûts ajoutés
  for (const [nom, reserve, lancement, pourcent] of RESSOURCES) {
    const x = c[nom];
    const stat = `${lancement ? nom : nom.replace('Minute', 'Second')}Cost`;
    if (!(x.base > 0 || x.ajout > 0 || x.sansMult > 0 || x.final > 0)) { s[stat] = 0; continue; }
    const general = nom === 'Soul' ? [] : ['Cost'];
    const inc = m.somme('INC', cfg, `${reserve}Cost`, ...general);
    const plusReserve = m.plus(cfg, `${reserve}Cost`);
    const plus = general.length ? m.plus(cfg, 'Cost') : 1;
    const efficacite = m.multiplicateurDe(cfg, `${reserve}CostEfficiency`, 'CostEfficiency');
    let v = signe(plus, signe(plusReserve, signe(1 + inc / 100, x.final))) / efficacite;
    if (lancement && !pourcent) v = arrondir(v);
    v = Math.max(0, v + x.ajout);
    if (reserve === 'Mana' && partVie > 0) v = Math.max(0, Math.floor((1 - partVie) * v + 1e-9));
    s[stat] = v;
    etapes[stat] = { base: x.base, soutiens: mult, final: x.final, ajout: x.ajout, augmentation: inc, davantage: plusReserve * plus, efficacite, enVie: reserve === 'Mana' ? partVie : 0, total: v };
  }
  return etapes;
}
