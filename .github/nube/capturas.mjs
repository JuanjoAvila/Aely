// Compara la candidata con dos versiones publicadas, solo con funciones puras y datos inventados.
import {execSync,spawnSync} from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const sal=process.argv[2], aqui=process.cwd(), raiz={}; let mal=0;
for(const [v,sha] of [["335","fe02b9bbc0f45a1e0b2db05e25cd4bde192aa826"],["337","eafaae5f9f6751508aefe0af7e631ee7686772d3"]]){ const d=raiz[v]=path.join(os.tmpdir(),"b"+v); fs.mkdirSync(d,{recursive:true}); execSync(`git fetch -q --depth=1 origin ${sha} && git archive ${sha} src scripts public package.json | tar -x -C ${d}`,{stdio:"inherit",shell:"/bin/bash"}); }
for(const [n,a] of [["casos",[raiz["335"],raiz["337"],aqui]],["limite335",[raiz["335"],aqui]],["limite335",[raiz["337"],aqui]],["limites",[raiz["335"],raiz["337"],aqui]],["tope",[aqui]]]){
  const r=spawnSync(process.execPath,[".github/nube/"+n+".mjs",...a],{encoding:"utf8",maxBuffer:1e8}), t=(r.stdout||"")+(r.stderr||""); fs.appendFileSync(path.join(sal,n+".txt"),t+"\nEXIT "+r.status+"\n"); console.log(n,"EXIT",r.status,"|",t.trim().split("\n").slice(-1)[0].slice(0,200)); if(r.status!==0)mal=1; }
process.exit(mal);
