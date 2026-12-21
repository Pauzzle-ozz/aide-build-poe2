// Recherche (Acte 1) : infobulle d'une gemme (stats par niveau → texte EN/FR) avec le prototype .csd.
// Usage : node infobulle-gemme.cjs <Id de GrantedEffects> <niveau> [French]
const {T}=require('./tables.cjs');const {describe}=require('./csd-prototype.cjs');
const st=T('Stats'),ss=T('GrantedEffectStatSets'),gef=T('GrantedEffects'),as=T('ActiveSkills'),asF=T('ActiveSkills','French');
const lab=T('GrantedEffectLabels'),labF=T('GrantedEffectLabels','French');
const spl=T('GrantedEffectStatSetsPerLevel');const splBy={};for(const r of spl)(splBy[r.StatSet]??=[]).push(r);
function statsFor(setIdx,level){const s=ss[setIdx];const o={};
  for(const x of s.ImplicitStats)o[st[x].Id]=1;
  s.ConstantStats.forEach((x,j)=>o[st[x].Id]=s.ConstantStatsValues[j]);
  const r=(splBy[setIdx]||[]).find(r=>r.GemLevel===level);
  if(r){r.FloatStats.forEach((x,j)=>o[st[x].Id]=r.BaseResolvedValues[j]);r.AdditionalStats.forEach((x,j)=>o[st[x].Id]=r.AdditionalStatsValues[j]);r.AdditionalFlags.forEach(x=>o[st[x].Id]=1);}
  return {o,r};}
function tooltip(geId,level,lang){
  const g=gef.find(x=>x.Id===geId);const a=as[g.ActiveSkill];
  const sets=[g.StatSet,...g.AdditionalStatSets];const out=[];
  sets.forEach((si,k)=>{
    let file;if(g.IsSupport)file='data/statdescriptions/gem_stat_descriptions.csd';
    else if(a.StatDescriptionType===2)file=a.StatDescription.replace(/^Data\//i,'data/').replace(/statset_0\.csd$/i,'statset_'+k+'.csd');
    else if(a.StatDescriptionType===1)file=a.StatDescription.replace(/^Data\//i,'data/');
    else file=(a.StatDescription||'data/statdescriptions/skill_stat_descriptions.csd').replace(/^Data\//i,'data/');
    let {o,r}=statsFor(si,level);
    if(k>0){const base=statsFor(sets[0],level).o;o={...base,...o};}
    const d=describe(file,o,lang);
    const L=ss[si].Label!=null?((lang==='French'?labF:lab)[ss[si].Label].Text):null;
    out.push({set:ss[si].Id,label:L,file,crit:r?r.SpellCritChance||r.AttackCritChance:null,...d});
  });
  return out;
}
module.exports={tooltip,statsFor};
if(require.main===module){const [id,lvl,lang]=process.argv.slice(2);console.log(JSON.stringify(tooltip(id,+lvl,lang||'English'),null,1));}
