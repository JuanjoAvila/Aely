// Cierra el registro de lectores de la 341 en la nube y mira los métodos de cloud, antes y después.
import {execFileSync} from "node:child_process";import fs from "node:fs";import path from "node:path";
const S=path.resolve(process.argv[2]),n=(...a)=>execFileSync(process.execPath,a,{stdio:"inherit"});fs.mkdirSync(S,{recursive:true});
n(".github/nube/cierre-registro.mjs",process.cwd(),"scripts/beta-sources.json",path.join(S,"registro.json"));
fs.copyFileSync(path.join(S,"registro.json"),"scripts/beta-sources.json");
n(".github/nube/metodos.mjs",process.cwd(),path.join(S,"metodos.json"));
