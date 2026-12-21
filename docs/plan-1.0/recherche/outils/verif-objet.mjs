// Recherche (21/12/2026) : recoupe la copie d'objet « Scie de ronces » (exemples/) avec les tables du jeu.
// Usage : node verif-objet.mjs <export>/tables
import fs from 'node:fs';
const D = process.argv[2];
const L = (lang, t) => JSON.parse(fs.readFileSync(`${D}/${lang}/${t}.json`, 'utf8'));
const B = L('English','BaseItemTypes'), BF = L('French','BaseItemTypes');
const W = L('English','WeaponTypes'), AR = L('English','AttributeRequirements');
const M = L('English','Mods'), MF = L('French','Mods'), S = L('English','Stats'), T = L('English','Tags'), MT = L('English','ModType');
const base = 2005;
console.log('base EN/FR:', B[base].Name, '|', BF[base]?.Name, '| drop', B[base].DropLevel, '| tags', B[base].Tags.map(i=>T[i].Id));
console.log('weapon:', W.find(r=>r.BaseItemType===base));
console.log('attr:', AR.find(r=>r.BaseItemType===base));
const im = M[B[base].Implicit_Mods[0]];
console.log('implicit:', im.Id, im.Level, S[im.Stat1].Id, im.Stat1Value, 'FR name', MF[im._i]?.Name);
const names = ['Vicieuse','du Champion','Craquante','du Qualifié','de la Furie','de la Locuste'];
const tagsOf = m => m.SpawnWeight_Tags.map((t,i)=>`${T[t].Id}`).join(',');
for (const n of names) {
  const hits = MF.filter(r => r.Name === n).map(r => M[r._i]).filter(m => m.Domain === 1);
  for (const m of hits) {
    const st = [m.Stat1,m.Stat2,m.Stat3].filter(x=>x!=null).map(s=>S[s].Id);
    console.log(`\n[${n}] ${m.Id} niv${m.Level} type=${MT[m.ModType].Name} gen=${m.GenerationType} stats=${st} v1=${m.Stat1Value} v2=${m.Stat2Value} spawn=${tagsOf(m)} w=${m.SpawnWeight_Values}`);
    // tiers of same ModType in domain 1, same spawn tags
    const fam = M.filter(x => x.Domain===1 && x.ModType===m.ModType && x.GenerationType===m.GenerationType && tagsOf(x)===tagsOf(m)).sort((a,b)=>b.Level-a.Level);
    console.log('   paliers (du plus haut):', fam.map((x,i)=>`P${i+1}:${x.Id}/niv${x.Level}/${x.Stat1Value}${x.Stat2!=null?'+'+x.Stat2Value:''}`).join('  '));
  }
}
