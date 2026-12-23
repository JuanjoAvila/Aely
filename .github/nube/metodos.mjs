// Uso: node metodos.mjs <worktree>: TODOS los huecos de «método no vigilado» (el test se para en el primero). Misma cuenta que tests/beta-sources.test.mjs, sin mutantes.
import fs from "node:fs";import path from "node:path";import {register} from "node:module";import {pathToFileURL} from "node:url";
const wt=process.argv[2],u=f=>pathToFileURL(path.join(wt,f)).href;register(u("scripts/beta-memo-hook.mjs"));
const S=await import(u("scripts/beta-source-code.mjs"));const c={},read=f=>c[f]??=fs.readFileSync(path.join(wt,f),"utf8");
const reg=JSON.parse(read("scripts/beta-sources.json")),fns=S.logicFunctions(read);let n=0,h=0;const out={};
for(const [id,s] of Object.entries(reg)){if(id==="inc-0810-inicio-grafica-significado")continue;const cloud=(s.web||[]).find(x=>x&&x.data==="cloud"&&x.members);if(!cloud)continue;n++;
 const t=s.web.filter(x=>x!==cloud).map(x=>S.scopeText(x,read)).concat(S.scopeDependencies(s,read,fns).map(f=>f.text));
 const used=new Set(t.flatMap(x=>[...S.codeMask(x).matchAll(/\bcloud\.([\w$]+)/g)].map(m=>m[1])));
 const f=[...used].filter(m=>!cloud.members.includes(m));if(f.length){h++;out[id]=f;console.log("HUECO",id,f.join(","));}}
fs.writeFileSync(process.argv[3],JSON.stringify(out));console.log("mirados",n,"con hueco",h);
