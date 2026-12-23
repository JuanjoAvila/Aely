// antes: guiones puros contra las publicadas y la batería común entera. fotos: la e2e guardando capturas. Datos inventados.
import {execSync,spawn,spawnSync} from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const sal=path.resolve(process.argv[2]), aqui=process.cwd(), r={}; let mal=0;
if(process.env.SPEC==="fotos"){ const d=path.join(process.env.RUNNER_TEMP,"fotos"); fs.mkdirSync(d,{recursive:true});
  const p=spawnSync("npx",["playwright","test","e2e/categorias-buscar.spec.mjs","--project=chromium","--workers=2","--retries=0"],{encoding:"utf8",maxBuffer:1<<28,env:{...process.env,CATBUSCA_CAPTURAS:d}});
  console.log(p.stdout.slice(-3000)); fs.mkdirSync(sal,{recursive:true}); fs.writeFileSync(path.join(sal,"salida.txt"),p.stdout+p.stderr); for(const f of fs.readdirSync(d))fs.copyFileSync(path.join(d,f),path.join(sal,f)); process.exit(p.status); }
for(const [v,sha] of [["330","ffed72100"],["335","fe02b9bbc0f45a1e0b2db05e25cd4bde192aa826"],["337","eafaae5f9f6751508aefe0af7e631ee7686772d3"]]){ const d=r[v]=path.join(os.tmpdir(),"b"+v); fs.mkdirSync(d,{recursive:true}); execSync(`git archive ${sha} | tar -x -C ${d} && ln -s ${aqui}/node_modules ${d}/node_modules`,{stdio:"inherit",shell:"/bin/bash"}); }
const cola=[["antes",["--base",r["337"],"--nueva",aqui,"--todo"]],["sola-vieja",[r["335"],r["337"],aqui]],["lista-vieja",[r["335"],r["337"],aqui,r["330"]]]];
const corre=([n,a])=>new Promise(ok=>{ let s=""; const p=spawn(process.execPath,[".github/nube/"+n+".mjs",...a],{env:{...process.env,TZ:"Europe/Madrid"}}); p.stdout.on("data",d=>s+=d); p.stderr.on("data",d=>s+=d); p.on("close",c=>{ fs.appendFileSync(path.join(sal,"salida.txt"),`== ${n} EXIT ${c}\n${s}\n`); console.log(n,"EXIT",c,"|",s.trim().split("\n").slice(-1)[0].slice(0,250)); if(c!==0)mal=1; ok(); }); });
await Promise.all(cola.map(corre)); fs.appendFileSync(path.join(sal,"salida.txt"),"FIN mal="+mal+"\n"); process.exit(mal);
