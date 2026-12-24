/* Unitarias que leen los ficheros de los cuatro retoques, sobre la página legible, y los mutantes de chat-ardilla. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"), L=process.env.RUNNER_TEMP+"/legible/index.html"; fs.mkdirSync(SAL,{recursive:true});
if(fs.existsSync(L)) fs.copyFileSync(L,"public/index.html");
const di=l=>{ console.log(l); fs.appendFileSync(SAL+"/resumen.txt",l+"\n"); }; let mal=0;
const corre=(n,a,rojo)=>{ const x=spawnSync("node",a,{encoding:"utf8",maxBuffer:1<<28}); const ok=rojo?x.status===1:x.status===0; di(`${ok?"bien":"MAL"} ${n} EXIT ${x.status}`); if(!ok){ mal++; const s=x.stdout+x.stderr; fs.writeFileSync(SAL+"/"+n.replace(/\W/g,"_")+".txt",s); console.log(s.slice(-2500)); } };
for(const f of ["chat-ardilla","help-assistant","asistente-ordenes","i18n-keys","i18n-bundle","i18n-categorias","cifras-por-idioma","listo-actor","beta-sources","beta-veredictos","pure-logic-notes","security","presupuesto-rendimiento","huella-bundle","relevant-tests","saldos-sin-leer","puerta-trozo","auth-disposal","auth-disposal-fit"]) corre(f,["tests/"+f+".test.mjs"]);
for(let i=0;i<29;i++) corre("mutante "+i,["tests/chat-ardilla.test.mjs","--mutante="+i],true);
di("rojos "+mal); process.exit(mal?1:0);
