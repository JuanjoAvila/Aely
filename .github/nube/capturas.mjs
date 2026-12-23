// Cada máquina, un grupo de guiones contra las versiones publicadas. Solo funciones puras y datos inventados.
import {execSync,spawn} from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const sal=path.resolve(process.argv[2]), aqui=process.cwd(), r={}; let mal=0;
for(const [v,sha] of [["335","fe02b9bbc0f45a1e0b2db05e25cd4bde192aa826"],["337","eafaae5f9f6751508aefe0af7e631ee7686772d3"]]){ const d=r[v]=path.join(os.tmpdir(),"b"+v); fs.mkdirSync(d,{recursive:true}); execSync(`git archive ${sha} | tar -x -C ${d} && ln -s ${aqui}/node_modules ${d}/node_modules`,{stdio:"inherit",shell:"/bin/bash"}); }
const G={casos:[["casos",[r["335"],r["337"],aqui]],["limite335",[r["335"],aqui]],["limite335",[r["337"],aqui]],["limites",[r["335"],r["337"],aqui]],["tope",[aqui]],["antes",["--base",r["337"],"--nueva",aqui,"--todo"]]],
 azar:[["identidad",[r["337"],aqui]],["azar",[r["337"],aqui,"6000","nueva","1"]],["azar",[r["337"],aqui,"6000","mezcla","2"]],["azar",[r["337"],aqui,"6000","mezcla","3"],{VIEJA:r["335"]}]]};
const corre=([n,a,e])=>new Promise(ok=>{ let s=""; const p=spawn(process.execPath,[".github/nube/"+n+".mjs",...a],{env:{...process.env,TZ:"Europe/Madrid",...e}}); p.stdout.on("data",d=>s+=d); p.stderr.on("data",d=>s+=d); p.on("close",c=>{ fs.appendFileSync(path.join(sal,"salida.txt"),`== ${n} ${a.slice(-3).join(" ")} EXIT ${c}\n${s}\n`); console.log(n,"EXIT",c,"|",s.trim().split("\n").slice(-1)[0].slice(0,250)); if(c!==0)mal=1; ok(); }); });
const cola=G[process.env.SPEC].slice(); await Promise.all([0,1,2,3].map(async()=>{ while(cola.length)await corre(cola.shift()); }));
fs.appendFileSync(path.join(sal,"salida.txt"),"FIN mal="+mal+"\n"); process.exit(mal);
