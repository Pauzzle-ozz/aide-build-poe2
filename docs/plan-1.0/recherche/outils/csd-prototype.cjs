// Recherche (Acte 1) : PROTOTYPE de lecteur des descriptions de stats (.csd, UTF-16LE), EN + autres langues.
// Syntaxe des .csd : voir 01-fichiers-du-jeu.md § « Descriptions de stats ». Référence : PoB src/Export/statdesc.lua
// et src/Modules/StatDescriber.lua. Fichiers lus dans <export>/fichiers/ (extraits par fichiers.mjs).
// Usage : const {describe} = require('./csd-prototype.cjs'); describe('data/statdescriptions/stat_descriptions.csd', {base_maximum_life: 40}, 'French')
const fs=require('fs');
const ROOT=(process.env.POE2_EXPORT||require('node:path').resolve(__dirname,'../../../../sources/jeu-1.0.0c')).replace(/\\/g,'/')+'/fichiers/';
const cache={};
function tokenize(line){const out=[];const re=/"([^"]*)"|(\S+)/g;let m;while((m=re.exec(line)))out.push(m[1]!==undefined?{s:m[1]}:m[2]);return out;}
function parseFile(rel){
  rel=rel.toLowerCase().replace(/\\/g,'/');
  if(cache[rel])return cache[rel];
  const p=ROOT+rel;if(!fs.existsSync(p)){cache[rel]={include:null,descs:{}};return cache[rel];}
  const lines=fs.readFileSync(p).toString('utf16le').replace(/^\uFEFF/,'').split(/\r?\n/);
  const res={include:null,descs:{},order:[]};
  let i=0;
  const readVariants=()=>{const n=parseInt(lines[i++].trim());const v=[];for(let k=0;k<n;k++){const t=tokenize(lines[i++].trim());const si=t.findIndex(x=>typeof x==='object');v.push({conds:t.slice(0,si),text:t[si].s,handlers:t.slice(si+1)});}return v;};
  while(i<lines.length){
    const L=lines[i].trim();
    if(L.startsWith('include ')){res.include=L.match(/"([^"]+)"/)[1];i++;continue;}
    if(L==='description'||L.startsWith('description ')){i++;const hdr=lines[i++].trim().split(/\s+/);const n=parseInt(hdr[0]);const stats=hdr.slice(1,1+n);
      const d={stats,langs:{}};d.langs.English=readVariants();
      while(i<lines.length&&lines[i].trim().startsWith('lang ')){const lg=lines[i].trim().match(/"([^"]+)"/)[1];i++;d.langs[lg]=readVariants();}
      const key=stats.join(' ');res.descs[key]=d;for(const s of stats){(res.order).push(key);}
      continue;}
    i++;
  }
  cache[rel]=res;return res;
}
function chain(rel){const out=[];let r=rel;const seen=new Set();while(r&&!seen.has(r.toLowerCase())){seen.add(r.toLowerCase());const f=parseFile(r);out.push(f);r=f.include;}return out;}
function inRange(c,v){if(c==='#')return true;if(c.startsWith('!'))return v!=parseInt(c.slice(1));const [a,b]=c.split('|');const lo=a==='#'?-Infinity:parseInt(a);const hi=b===undefined?lo:(b==='#'?Infinity:parseInt(b));return v>=lo&&v<=hi;}
const H={negate:v=>-v,divide_by_one_hundred:v=>v/100,divide_by_ten_0dp:v=>Math.round(v/10),divide_by_ten_1dp:v=>+(v/10).toFixed(1),divide_by_ten_1dp_if_required:v=>+(v/10).toFixed(1),milliseconds_to_seconds:v=>v/1000,milliseconds_to_seconds_0dp:v=>Math.round(v/1000),milliseconds_to_seconds_1dp:v=>+(v/1000).toFixed(1),milliseconds_to_seconds_2dp:v=>+(v/1000).toFixed(2),milliseconds_to_seconds_2dp_if_required:v=>+(v/1000).toFixed(2),per_minute_to_per_second:v=>+(v/60).toFixed(1),per_minute_to_per_second_0dp:v=>Math.round(v/60),per_minute_to_per_second_1dp:v=>+(v/60).toFixed(1),per_minute_to_per_second_2dp:v=>+(v/60).toFixed(2),per_minute_to_per_second_2dp_if_required:v=>+(v/60).toFixed(2),locations_to_metres:v=>+(v/10).toFixed(1),divide_by_one_hundred_2dp:v=>+(v/100).toFixed(2),divide_by_one_hundred_2dp_if_required:v=>+(v/100).toFixed(2),divide_by_two_0dp:v=>Math.round(v/2),divide_by_three:v=>v/3,divide_by_four:v=>v/4,divide_by_five:v=>v/5,divide_by_six:v=>v/6,divide_by_twenty_then_double_0dp:v=>Math.round(v/20)*2,multiply_by_four:v=>v*4,double:v=>v*2,negate_and_double:v=>-2*v,deciseconds_to_seconds:v=>v/10,times_twenty:v=>v*20,times_one_point_five:v=>v*1.5,'30%_of_value':v=>v*0.3,'60%_of_value':v=>v*0.6,divide_by_fifteen_0dp:v=>Math.round(v/15),divide_by_one_thousand:v=>v/1000,divide_by_ten_thousand:v=>v/10000};
/** stats: {id: value} ; renvoie {lines, unused, unknownHandlers} */
function describe(rel,stats,lang='English'){
  const files=chain(rel);const used=new Set();const lines=[];const unknown=new Set();const noDesc=[];
  for(const id of Object.keys(stats)){
    if(used.has(id))continue;
    let d=null;for(const f of files){for(const [k,dd] of Object.entries(f.descs)){if(dd.stats.includes(id)){d=dd;break;}}if(d)break;}
    if(!d){noDesc.push(id);continue;}
    const vals=d.stats.map(s=>stats[s]??0);d.stats.forEach(s=>used.add(s));
    const vs=d.langs[lang]||d.langs.English; if(!d.langs[lang]) unknown.add('__fallbackEN:'+d.stats.join('+'));
    const v=vs.find(x=>x.conds.every((c,j)=>inRange(c,vals[j])));
    if(!v)continue;
    const vv=[...vals];let tableOnly=false;
    for(let h=0;h<v.handlers.length;h++){const name=v.handlers[h];if(typeof name!=='string')continue;
      if(name==='reminderstring'){h++;continue;}if(name==='canonical_line'||name==='markup'){continue;}if(name==='table_only'){tableOnly=true;continue;}
      const idx=parseInt(v.handlers[h+1]);if(H[name]&&!isNaN(idx)){vv[idx-1]=H[name](vv[idx-1]);h++;}else if(!isNaN(idx)&&!H[name]){unknown.add(name);h++;}}
    let txt=v.text.replace(/\{(\d+)(?::([^}]*))?\}/g,(m,n,f)=>{let x=vv[+n];if(f&&f.includes('+')&&x>=0)return '+'+x;return String(x);}).replace(/\{\}/g,()=>String(vv[0]));
    txt=txt.replace(/\[([^\]|]+)\|([^\]]+)\]/g,'$2').replace(/\[([^\]]+)\]/g,'$1');
    lines.push((tableOnly?'[tableau] ':'')+txt);
  }
  return {lines,noDesc,unknown:[...unknown]};
}
module.exports={parseFile,chain,describe};
