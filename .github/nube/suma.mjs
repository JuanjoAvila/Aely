// node suma.mjs <run> [...]: suma trozos leidos por dentro
import fs from "node:fs"; import path from "node:path";
const T={},P=[];let mal=0,n=0;const f=[];const anda=d=>fs.readdirSync(d,{withFileTypes:true}).forEach(e=>e.isDirectory()?anda(path.join(d,e.name)):f.push(path.join(d,e.name)));process.argv.slice(2).forEach(anda);
for(const x of f){const b=path.basename(x),m=b.match(/^(\d+)-(330|14)-(\w+)\.txt$/);if(!m)continue;const s=fs.readFileSync(x,"utf8"),l=s.split("\n").filter(y=>y.startsWith("{"));if(!l.length){mal++;console.log("VACIO",x,s.slice(-300));continue;}n++;
 const t=JSON.parse(l[0]),k0=(+m[1]>=20000?"nuevas ":"encargo ")+m[2];for(const k in t){const z=T[k0+" "+k]=T[k0+" "+k]||{};for(const c in t[k])z[c]=(z[c]||0)+t[k][c];}l.slice(1).forEach(y=>P.push(b+" "+y));}
console.log("trozos",n,"mal",mal);console.table?.(0);for(const k in T)console.log(k,JSON.stringify(T[k]));P.forEach(x=>console.log(x));
