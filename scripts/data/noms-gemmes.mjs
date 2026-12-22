// Nom d'une gemme (rangée de SkillGems) en anglais et en français. Le client 1.0 a parfois traduit l'aptitude
// (ActiveSkills) mais pas l'objet gemme (BaseItemTypes), ou l'inverse : on prend le français officiel où qu'il soit,
// puis une traduction du projet (maison.mjs). Sert aux gemmes, aux passifs et aux objets qui octroient une aptitude.
import { table } from './jeu/index.mjs';
import { maison } from './maison.mjs';
import { retirerBalises, retirerMarquage } from '../../src/core/stat-format.mjs';

const nettoyer = (s) => retirerBalises(retirerMarquage(String(s ?? '').replace(/\r/g, ''))).trim();

/** @returns { en, fr, maison?: true, anglais?: true } ou null si la gemme n'existe pas */
export function nomDeGemme(sg) {
  const effets = table('GemEffects');
  const bases = table('BaseItemTypes');
  const basesFr = table('BaseItemTypes', 'French');
  const eff = effets[sg?.GemEffects?.[0]];
  const base = bases[sg?.BaseItemType];
  if (!eff || !base) return null;
  const as = table('GrantedEffects')[eff.GrantedEffect]?.ActiveSkill;
  const en = nettoyer(base.Name) || nettoyer(table('ActiveSkills')[as]?.DisplayedName) || eff.Id;
  let fr = nettoyer(basesFr[sg.BaseItemType]?.Name);
  if (!fr || fr === en) {
    const aptitude = nettoyer(table('ActiveSkills', 'French')[as]?.DisplayedName);
    // aptitude restée en anglais, même sous un autre nom (« Load Graven Stakes ») : pas une traduction
    if (aptitude !== nettoyer(table('ActiveSkills')[as]?.DisplayedName)) fr = aptitude;
  }
  if (!fr || fr === en) {
    // autre objet qui porte la même aptitude, lui traduit
    const soeur = table('SkillGems').find((x) => x !== sg && effets[x.GemEffects?.[0]]?.GrantedEffect === eff.GrantedEffect && nettoyer(basesFr[x.BaseItemType]?.Name) !== nettoyer(bases[x.BaseItemType]?.Name));
    if (soeur) fr = nettoyer(basesFr[soeur.BaseItemType].Name);
  }
  const { texte, ...marques } = maison().choisir('gemmes', en, fr);
  return { en, fr: texte, ...marques };
}
