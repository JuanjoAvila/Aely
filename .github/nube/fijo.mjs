import {PAQUETE_FIJO} from "../../wt-n/scripts/beta-rapida.mjs"; import {spawnSync} from "node:child_process"; import fs from "node:fs"; import os from "node:os";
try{os.setPriority(10)}catch{}
const src=fs.readFileSync("scripts/run-tests.mjs","utf8"); let mal=0;
const extra=["ingreso-paridad","traspaso-propio","traspasos-propios","plan-reparto-ahorromes","ciclo-varios-sueldos","nomina-retrasada","cuotas-sin-enlazar","unit-shards","beta-rapida"];
for(const n of PAQUETE_FIJO.node.concat(extra)){
  const m=src.match(new RegExp('\\["'+n+'", ?\\["([^\\]]+)\\]'));
  if(!m){ if(!extra.includes(n)) {console.log("NO ENCONTRADO",n);mal++;} continue; }
  const a=("\""+m[1]+"\"").replace(/""/g,'"').match(/"([^"]*)"/g).map(x=>x.replace(/"/g,"")).filter(Boolean).filter(x=>x!==", ");
  const r=spawnSync(a[0],a.slice(1),{encoding:"utf8"}); if(r.status){mal++;console.log("ROJO",n,r.status,(r.stdout+r.stderr).slice(-600));} else console.log("ok",n);
}
console.log("FIJO_EXIT",mal); process.exit(mal?1:0);
