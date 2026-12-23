// Cierra el registro de lectores de la 339 en la nube: el PC está en modo ocio.
import {execFileSync} from "node:child_process";
import path from "node:path";
execFileSync(process.execPath,[".github/nube/cierre-registro.mjs",process.cwd(),"scripts/beta-sources.json",path.resolve(process.argv[2],"registro.json")],{stdio:"inherit"});
