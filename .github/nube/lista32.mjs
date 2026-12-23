// saca los PEOR de calendario, uno a uno, con sus datos
import fs from "node:fs"; import path from "node:path"; import {carga} from "./arnes.mjs"; import {mesa} from "./juez.mjs"; import {calendario} from "./calendario.mjs";
const b=await carga(path.resolve(process.argv[2]),"publicada"), n=await carga(path.resolve(process.argv[3]),"nueva"), M=mesa(b,n); calendario(M,b,n);
const F=M.fam.calendario, sal=(x,t)=>({t,que:x.que,dato:x.dato,a:x.a,b:x.b,otras:x.otras});
fs.writeFileSync(process.argv[4],JSON.stringify({peor:F.peor.map(x=>sal(x,"peor")),dist:F.sinVerdad.map(x=>sal(x,"dist"))})); console.log(F.casos,F.peor.length,F.sinVerdad.length);
