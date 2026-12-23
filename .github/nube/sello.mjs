// Uso: node sello.mjs <worktree> <registro nuevo> «<comentario>»: pone el registro y su huella en las dos auth-disposal. Repetible: rehace su propia línea.
import fs from "node:fs"; import {createHash} from "node:crypto"; import {execFileSync} from "node:child_process";
const [,,wt,nuevo,com]=process.argv, R=wt+"/scripts/beta-sources.json";
const h=t=>createHash("sha256").update(JSON.stringify(JSON.parse(t))).digest("hex");
const viejo=fs.readFileSync(R,"utf8"), a=h(viejo), t=fs.readFileSync(nuevo,"utf8"), b=h(t);
const MARCA="// La 344 (24/12/2026)";
for(const f of ["tests/auth-disposal.test.mjs","tests/auth-disposal-fit.test.mjs"]){
  let s=fs.readFileSync(wt+"/"+f,"utf8"); const nl=s.includes("\r\n")?"\r\n":"\n";
  if(s.split(a).length!==2) throw new Error(f+": huella vieja "+(s.split(a).length-1)+" veces");
  let l=s.split(nl).filter(x=>!x.startsWith(MARCA)); const i=l.findIndex(x=>x.includes(a)); l[i]=l[i].replace(a,b); l.splice(i,0,MARCA+": "+com);
  fs.writeFileSync(wt+"/"+f,l.join(nl));
}
fs.writeFileSync(R,viejo.includes("\r\n")?t.replace(/\r?\n/g,"\r\n"):t); console.log(a.slice(0,8),"->",b.slice(0,8));
