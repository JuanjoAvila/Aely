/* Revisor A: la IDA de la 330 a la candidata, con servidor y service worker reales bajo /Aely/. */
import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),T=process.env.RUNNER_TEMP;fs.mkdirSync(SAL,{recursive:true});
const sh=(c)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit",env:{...process.env,SALIDA:SAL}}).status;
const log=" 2>&1 | tee -a '"+SAL+"/salida.txt'";
let r=sh(`git worktree add -q --detach ${T}/p330 ffed72100 && ln -s "$PWD/node_modules" ${T}/p330/node_modules && (cd ${T}/p330 && npm run build && node scripts/stamp-version.mjs && node scripts/minify-html.mjs) || exit 4
npm run build && node scripts/stamp-version.mjs && node scripts/minify-html.mjs || exit 4
for d in ${T}/p330/public public; do echo "BUILD $(grep -oE 'const VERSION ?= ?"[^"]*"' $d/sw.js) marca=$(grep -oE 'data-mc="[^"]*"' $d/index.html | head -1)"; done`+log)
 ||sh("cp .github/nube/sube.mjs e2e/zz-sube.spec.mjs && npx playwright test e2e/zz-sube.spec.mjs --project=chromium --workers=4 --fully-parallel --retries=0 --reporter=list --output=/tmp/pw"+log);
process.exit(r);
