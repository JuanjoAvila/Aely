/* revB-prod: compila la 330 (main, ffed72100), la 12 (rama temporal claude/nube-revb-12) y la 399 (este arbol)
   igual que deploy.yml (build, sello, minificado y CSP) y lanza el spec revb.mjs sobre las tres carpetas public. */
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const SAL = path.resolve(process.argv[2] || "test-results"), T = process.env.RUNNER_TEMP;
fs.mkdirSync(SAL, { recursive: true });
const sh = (c) => spawnSync("bash", ["-c", "set -o pipefail; " + c], { stdio: "inherit", env: { ...process.env } }).status;
const log = " 2>&1 | tee -a '" + SAL + "/salida.txt'";
let r = sh(`git fetch -q origin claude/nube-revb-12 && W12=$(git rev-parse FETCH_HEAD) && echo "SHA12 $W12" && for p in "p330 ffed72100" "p12 $W12" "p399 HEAD"; do set -- $p; git worktree add -q --detach ${T}/$1 $2 && ln -s "$PWD/node_modules" ${T}/$1/node_modules || exit 4; (cd ${T}/$1 && npm run build && node scripts/stamp-version.mjs && node scripts/minify-html.mjs && node scripts/csp-sellar.mjs) || exit 4; echo "BUILD $1 $(git -C ${T}/$1 rev-parse --short HEAD) $(grep -oE 'const VERSION ?= ?\\"[^\\"]*\\"' ${T}/$1/public/sw.js)"; done` + log);
if (r) process.exit(r);
r = sh(`cp .github/nube/revb.mjs e2e/zz-revb.spec.mjs && P330=${T}/p330/public P12=${T}/p12/public P399=${T}/p399/public npx playwright test e2e/zz-revb.spec.mjs --project=chromium --workers=1 --retries=0 --reporter=list --output=${SAL}/pw` + log);
process.exit(r || 0);
