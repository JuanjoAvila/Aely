/* i62: actualizar y volver atras con la red cortada. Cuatro maquinas (g0..g3) se reparten las rutas. */
import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),T=process.env.RUNNER_TEMP;fs.mkdirSync(SAL,{recursive:true});
const sh=(c)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit",env:{...process.env,SALIDA:SAL}}).status;
const log=" 2>&1 | tee -a '"+SAL+"/salida.txt'";
let r=sh(`for p in "p330 ffed72100" "p343 4736607c50aa982377d0fb98ad192713830fb79a" "p356 df24b414a"; do set -- $p; git worktree add -q --detach ${T}/$1 $2 && ln -s "$PWD/node_modules" ${T}/$1/node_modules && (cd ${T}/$1 && npm run build && node scripts/minify-html.mjs) || exit 4; echo "BUILD $1 $2 $(cat ${T}/$1/VERSION)"; done`+log)
 ||sh("cp .github/nube/sube.mjs e2e/zz-sube.spec.mjs && npx playwright test e2e/zz-sube.spec.mjs --project=chromium --workers=2 --retries=0 --reporter=list --output=/tmp/pw"+log);
process.exit(r);
