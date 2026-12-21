// Recherche (Acte 1) : accès aux tables exportées par exporter.mjs.
// Dossier de l'export : variable POE2_EXPORT, sinon sources/jeu-1.0.0c/ à la racine du dépôt.
const path = require('node:path');
const base = (process.env.POE2_EXPORT || path.resolve(__dirname, '../../../../sources/jeu-1.0.0c')).replace(/\\/g, '/') + '/';
const cache={};
function T(name,lang='English'){const k=lang+'/'+name;if(!cache[k]){try{cache[k]=require(base+'tables/'+lang+'/'+name+'.json');}catch(e){cache[k]=null;}}return cache[k];}
const schema=require(base+'schema.json');
function cols(name){return schema.tables.find(t=>t.name===name&&(t.validFor&2)).columns;}
module.exports={T,schema,cols,path:base};
