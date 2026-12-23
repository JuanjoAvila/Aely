// Uso: node cierre-registro.mjs <worktree> <registro.json> <salida.json>  (genérico: solo añade al final lo que exige el cierre de lectores)
// alcance lo que exige el cierre de lectores, con la misma vara que los dos inventarios vivos de tests/beta-sources.test.mjs.
import fs from "node:fs";
import path from "node:path";
import {register} from "node:module";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
const wt=process.cwd(),SAL=path.resolve(process.argv[2]||"test-results");fs.mkdirSync(SAL,{recursive:true});const betaF="scripts/beta-sources.json",out=path.join(SAL,"beta-sources.json");
register(pathToFileURL(path.join(wt,"scripts/beta-memo-hook.mjs")).href);
const S=await import(pathToFileURL(path.join(wt,"scripts/beta-source-code.mjs")).href);
const R=await import(pathToFileURL(path.join(wt,"scripts/beta-revisions.mjs")).href);
const cache=new Map(),read=f=>{if(!cache.has(f))cache.set(f,fs.readFileSync(path.join(wt,f),"utf8"));return cache.get(f);};
const beta=JSON.parse(fs.readFileSync(betaF,"utf8")),reg=JSON.parse(JSON.stringify(beta));
const M="src/modules/08-motor-bank.js",V="src/modules/14-v4-screens.js",G="src/modules/04-tab-gastos.js";
let mudadas=0;
const refs=JSON.parse(read("scripts/beta-archives.json"));
const hist=(sha,f)=>execFileSync("git",["-C",wt,"show",sha+":"+f],{encoding:"utf8",maxBuffer:10e6});
const fns=S.logicFunctions(read),dat=S.logicData(read);
const t0=Date.now(),seg=()=>((Date.now()-t0)/1000).toFixed(1);
const vivos=Object.keys(reg).filter(id=>{if(R.betaScopeSource(id,read,reg,refs,hist).archived){console.log("archivado, se salta:",id);return false;}return !!reg[id].web;});
const cubierta=new Set();let suma=0,pend=vivos;
for(let ronda=1;ronda<40&&pend.length;ronda++){
  const falta=new Map(),grupos=new Map();
  for(const id of pend){
    const scope=reg[id],tiene=new Set(scope.web.map(u=>u&&u.file+"|"+(u.function?"f:"+u.function:u.data?"d:"+u.data:"")));
    const l=[];
    for(const f of S.scopeDependencies(scope,read,fns)){const k=f.file+"|f:"+f.name;if(!tiene.has(k)&&!cubierta.has(id+"#"+k))l.push([k,f,{file:f.file,function:f.name}]);}
    for(const d of S.scopeDataDependencies(scope,read,fns,dat)){const k=d.file+"|d:"+d.name;if(!tiene.has(k)&&!cubierta.has(id+"#"+k))l.push([k,d,{file:d.file,data:d.name}]);}
    if(!l.length)continue;falta.set(id,l);
    for(const [k,x,u] of l){if(!grupos.has(k))grupos.set(k,{x,u,ids:[]});grupos.get(k).ids.push(id);}
  }
  console.log("ronda",ronda,"alcances con hueco",falta.size,"mutantes",grupos.size,"pares",[...falta.values()].reduce((a,l)=>a+l.length,0),"seg",seg());
  if(!falta.size)break;
  const antes=new Map([...falta.keys()].map(id=>[id,R.betaRevision(id,read,["web"],reg[id]).web]));
  let n=0;
  for(const [k,{x,u,ids}] of grupos){
    const txt=u.function?S.mutateLogic(read(x.file),x):S.mutateData(read(x.file),x),mut=f=>f===x.file?txt:read(f);
    for(const id of ids){let web;try{web=R.betaRevision(id,mut,["web"],reg[id]).web;}catch(e){if(!["BETA_SCOPE_ABSENT","BETA_SCOPE_AMBIGUOUS"].includes(e.code))throw e;web="abortado";}
      if(web!==antes.get(id))cubierta.add(id+"#"+k);}
    if(++n%25===0)console.log("  mutante",n,"/",grupos.size,"seg",seg());
  }
  for(const [id,l] of falta)for(const [k,,u] of l)if(!cubierta.has(id+"#"+k)){reg[id].web.push(u);suma++;}
  pend=[...falta.keys()];
}
fs.writeFileSync(out,JSON.stringify(reg,null,2)+"\n");
fs.writeFileSync(out+".cubiertas.txt",[...cubierta].join("\n"));
console.log("mudadas",mudadas,"sumadas por cierre",suma,"cubiertas por bloque",cubierta.size,"seg",seg());
/* i76: el public de vuelta y las pruebas de Node en paralelo. beta-sources entero no: pasa de 25 minutos. */
import {spawn} from "node:child_process";
fs.writeFileSync(path.join(SAL,"public.txt"),execFileSync("git",["status","--short"],{encoding:"utf8"}));
for(const f of execFileSync("git",["diff","--name-only"],{encoding:"utf8"}).split("\n").filter(Boolean)){const d=path.join(SAL,"arbol",f);fs.mkdirSync(path.dirname(d),{recursive:true});fs.copyFileSync(f,d);}
const cola=["auth-disposal","auth-disposal-fit",...fs.readdirSync("tests").filter(f=>f.endsWith(".test.mjs")&&!/^(beta-sources|auth-disposal)/.test(f)).map(f=>f.slice(0,-9)),"SINTAXIS"];let mal=0;
const uno=n=>new Promise(r=>{const t=Date.now(),o=fs.openSync(path.join(SAL,n+".txt"),"w"),op={env:{...process.env,TZ:"Europe/Madrid"},stdio:["ignore",o,o],timeout:9e5};
  const p=n==="SINTAXIS"?spawn("npm",["run","test:syntax"],op):spawn("node",["tests/"+n+".test.mjs"],op);
  p.on("close",c=>{fs.closeSync(o);if(c!==0)mal++;const l=n+" EXIT "+c+" "+Math.round((Date.now()-t)/1000)+"s";console.log(l);fs.appendFileSync(path.join(SAL,"resumen.txt"),l+"\n");r();});});
await Promise.all([0,1,2,3].map(async()=>{while(cola.length)await uno(cola.shift());}));
console.log("rojos",mal);process.exit(mal?1:0);
