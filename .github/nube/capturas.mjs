import fs from "fs"; import path from "path"; import { spawnSync } from "child_process";
// El código viejo con la prueba nueva: tiene que caer la de «una sola vez», todas las veces.
const OUT=path.resolve(process.argv[2]), S="src/lazy/tutoriales-bienvenida.js"; fs.mkdirSync(OUT,{recursive:true});
fs.writeFileSync(S,fs.readFileSync(".github/nube/viejo-bienvenida.mjs"));
const corre=(n,c,a)=>{ const r=spawnSync(c,a,{encoding:"utf8",maxBuffer:1e8,env:{...process.env,CI:""}}); fs.writeFileSync(OUT+"/"+n+".txt",(r.stdout||"")+(r.stderr||"")); return r; };
const b=corre("build","npm",["run","build"]).status, r=corre("viejo","npx",["playwright","test","e2e/atras-y-bienvenida.spec.mjs","--project=chromium","--retries=0","--repeat-each=15","-g","Bienvenida: "]);
console.log("build",b,"viejo EXIT",r.status,(r.stdout.match(/^\s*\d+ (passed|failed).*$/gm)||[]).join(" "));
process.exit(b===0&&r.status!==0?0:1);
