// historias: móviles viejos y mutantes. bateria: la común entera contra la 337. unidades: las unitarias ligadas a datos y categorías. Datos inventados.
import {execSync,spawn} from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const sal=path.resolve(process.argv[2]), aqui=process.cwd(), r={}, sh=c=>execSync(c,{stdio:"inherit",shell:"/bin/bash"}); let mal=0; fs.mkdirSync(sal,{recursive:true});
const saca=(n,sha)=>{ const d=r[n]=path.join(os.tmpdir(),"b"+n); fs.mkdirSync(d,{recursive:true}); sh(`git archive ${sha} | tar -x -C ${d} && ln -s ${aqui}/node_modules ${d}/node_modules`); return d; };
const corre=([n,cmd,a,o={}])=>new Promise(ok=>{ let s=""; const t0=Date.now(), p=spawn(cmd,a,{cwd:o.cwd||aqui,env:{...process.env,TZ:o.tz||"Europe/Madrid"},timeout:o.tope||1200000}); p.stdout.on("data",d=>s+=d); p.stderr.on("data",d=>s+=d);
  p.on("close",c=>{ const bien=o.rojo?c===1:c===0; if(!bien)mal=1; fs.appendFileSync(path.join(sal,"salida.txt"),`== ${n} EXIT ${c} ${bien?"como toca":"NO TOCA"}\n${o.corta&&bien?s.slice(-300):s.slice(-60000)}\n`); console.log(n,"EXIT",c,bien?"":"NO TOCA",Math.round((Date.now()-t0)/1000)+" s |",s.trim().split("\n").slice(-1)[0].slice(0,200)); ok(); }); });
const N=process.execPath, G=x=>".github/nube/"+x+".mjs";
// Copia compilada SIN minificar: la de aquí la compara el flujo con la minificada y no se puede tocar.
const copia=n=>{ const d=path.join(os.tmpdir(),"c"+n); sh(`git worktree add -q --detach ${d} HEAD && ln -s ${aqui}/node_modules ${d}/node_modules && cd ${d} && npm run build >/dev/null`); return d; };
if(process.env.SPEC==="bateria"){ saca("337","eafaae5f9f6751508aefe0af7e631ee7686772d3"); await corre(["antes",N,[G("antes"),"--base",r["337"],"--nueva",aqui,"--todo"]]); }
if(process.env.SPEC==="historias"){ for(const [v,s] of [["330","ffed72100"],["335","fe02b9bbc0f45a1e0b2db05e25cd4bde192aa826"],["337","eafaae5f9f6751508aefe0af7e631ee7686772d3"]])saca(v,s);
  const roja=copia("roja"), f=roja+"/src/modules/00-core.js", t=fs.readFileSync(f,"utf8"), a="const SUB_NUEVAS={tapas:1,podologia:1,parafarmacia:1};"; if(t.split(a).length!==2)throw Error("ancla"); fs.writeFileSync(f,t.replace(a,"const SUB_NUEVAS={};")); const m=copia("mut");
  await Promise.all([["lista-vieja",N,[G("lista-vieja"),r["335"],r["337"],aqui,r["330"]]],["lista-vieja SIN marcas",N,[G("lista-vieja"),r["335"],r["337"],roja,r["330"]]],
    ["ids",N,[G("ids"),r["330"],r["335"],r["337"],aqui]],["ids SIN marcas",N,[G("ids"),r["330"],r["335"],r["337"],roja],{rojo:1}],["sola-vieja",N,[G("sola-vieja"),r["335"],r["337"],aqui]],["mutantes",N,[G("mutantes"),m]]].map(corre)); }
if(process.env.SPEC==="unidades"){ const d=copia("uni"), L=fs.readdirSync(d+"/tests").filter(x=>x.endsWith(".test.mjs")&&(/subPon|subOf|subRekey|subcats|mergeExpensesFromCloud|importObExpenses|keyOfExpense|fusionarEstado3|estadoSyncPull/.test(fs.readFileSync(d+"/tests/"+x,"utf8"))||/^(categoria|taxonomia|f860|i18n|security|relevant|presupuesto|docs-frescura)/.test(x)));
  L.unshift("scripts/check-syntax.mjs"); console.log("unitarias",L.length); const una=async()=>{ for(let x;(x=L.shift());)await corre([x,N,[x.includes("/")?x:"tests/"+x],{cwd:d,tope:420000,corta:1}]); }; await Promise.all([una(),una(),una(),una()]); }
fs.appendFileSync(path.join(sal,"salida.txt"),"FIN mal="+mal+"\n"); process.exit(mal);
