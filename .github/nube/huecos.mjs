// Uso: node huecos.mjs <worktree nuevo> <worktree base verde>: dependencias sin vigilar que hay ahora y no había en la base.
import fs from "node:fs";import path from "node:path";import {pathToFileURL} from "node:url";
const S=await import(pathToFileURL(path.join(process.argv[2],"scripts/beta-source-code.mjs")).href);
const mira=wt=>{const c={},read=f=>c[f]??=fs.readFileSync(path.join(wt,f),"utf8"),reg=JSON.parse(read("scripts/beta-sources.json")),fns=S.logicFunctions(read),dat=S.logicData(read),o=new Set();
 for(const [id,s] of Object.entries(reg)){if(!s.web||id==="inc-0810-inicio-grafica-significado")continue;const ti=new Set(s.web.map(x=>x&&x.file+"|"+(x.function?"f:"+x.function:x.data?"d:"+x.data:"")));
  try{for(const f of S.scopeDependencies(s,read,fns)){const k=f.file+"|f:"+f.name;if(!ti.has(k))o.add(id+"#"+k);}for(const d of S.scopeDataDependencies(s,read,fns,dat)){const k=d.file+"|d:"+d.name;if(!ti.has(k))o.add(id+"#"+k);}}catch(e){console.log("ERROR",id,e.message);}}return o;};
const t=Date.now(),a=mira(process.argv[3]),b=mira(process.argv[2]),n=[...b].filter(x=>!a.has(x)),por={};for(const x of n){const [i,k]=x.split("#");(por[k]??=[]).push(i);}
console.log("base",a.size,"ahora",b.size,"nuevos",n.length,"seg",(Date.now()-t)/1000);for(const k in por)console.log(k,por[k].length,por[k].slice(0,8).join(" "));fs.writeFileSync(process.argv[4],JSON.stringify(por,null,1));
