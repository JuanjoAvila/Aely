// node suma.mjs <run>: suma «nuevos» (377/377 contra lo nuevo) leidos por dentro
import fs from "node:fs"; import path from "node:path";
const T={},P=[],f=[];let mal=0,n=0;const anda=d=>fs.readdirSync(d,{withFileTypes:true}).forEach(e=>e.isDirectory()?anda(path.join(d,e.name)):f.push(path.join(d,e.name)));process.argv.slice(2).forEach(anda);
for(const x of f){const m=path.basename(x).match(/^n(\d+)-mez-(\w+)\.txt$/);if(!m)continue;const l=fs.readFileSync(x,"utf8").split("\n").filter(y=>y.startsWith("{"));if(!l.length){mal++;console.log("VACIO",x);continue;}n++;
 const z=T[+m[1]>=20000?"nuevas":"encargo"]=T[+m[1]>=20000?"nuevas":"encargo"]||{},t=JSON.parse(l[0]);for(const q in t)for(const c in t[q])z[q+" · "+c]=(z[q+" · "+c]||0)+t[q][c];l.slice(1).forEach(y=>P.push(m[1]+"-"+m[2]+" "+y));}
console.log("trozos",n,"mal",mal);for(const k in T)console.log(k,JSON.stringify(T[k]));P.forEach(x=>console.log(x));
