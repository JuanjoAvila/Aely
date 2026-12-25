/* i63: actualizacion cortada, dos portadas, 404 y vuelta con la receta. Copia de peso356-act. Cuatro maquinas (g0..g3) se reparten las rutas. */
import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),T=process.env.RUNNER_TEMP;fs.mkdirSync(SAL,{recursive:true});
const sh=(c)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit",env:{...process.env,SALIDA:SAL}}).status;
const log=" 2>&1 | tee -a '"+SAL+"/salida.txt'";
// La receta de vuelta: el codigo de la 330 con el sw.js y el sellador de este arbol. Se compila y se sella en el orden del CI.
let r=sh(`for p in "p330 ffed72100" "p343 4736607c50aa982377d0fb98ad192713830fb79a" "p356 df24b414a" "p357 751716638" "p358 cb34f90a1" "p359 7e187ef1c56a70fb006c30712a66f09958322cc9" "p330r ffed72100"; do set -- $p; git worktree add -q --detach ${T}/$1 $2 && ln -s "$PWD/node_modules" ${T}/$1/node_modules || exit 4; if [ $1 = p330r ]; then git show HEAD:public/sw.js > ${T}/$1/public/sw.js; cp scripts/stamp-version.mjs ${T}/$1/scripts/; fi; (cd ${T}/$1 && npm run build && if [ $1 = p330r ]; then node scripts/stamp-version.mjs; fi && node scripts/minify-html.mjs) || exit 4; echo "BUILD $1 $2 $(cat ${T}/$1/VERSION)"; done
npm run build && node scripts/stamp-version.mjs && node scripts/minify-html.mjs || exit 4
for d in public ${T}/p330r/public; do echo "SELLO $d portada=$(grep -oE '<html[^>]*data-mc="[^"]*"' $d/index.html) trozos=$(grep -l 'mc:' $d/*.js | wc -l)/$(ls $d/*.js | wc -l) textos=$(grep -l '_v' $d/i18n/*.json | wc -l) sw=$(grep -oE 'VERSION ?= ?"[^"]*"' $d/sw.js)"; done`+log)
 ||sh("cp .github/nube/sube.mjs e2e/zz-sube.spec.mjs && npx playwright test e2e/zz-sube.spec.mjs --project=chromium --workers=3 --fully-parallel --retries=0 --reporter=list --output=/tmp/pw"+log);
process.exit(r);
