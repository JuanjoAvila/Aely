/* sin conexion: candidata 9 y 330 -> atras 9b, con cortes, y atras 9 de control, con las paginas de verdad. */
import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),T=process.env.RUNNER_TEMP;fs.mkdirSync(SAL,{recursive:true});
const sh=(c)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit"}).status,log=" 2>&1 | tee -a '"+SAL+"/salida.txt'";
const r=sh(`git fetch -q origin claude/nube-atras9-base claude/nube-atras9 && for p in "p330 ffed72100" "a9 5dcb10e936ef4c45b3eb5d958bd3a25bbce2aa75" "c9 888899908cd69a1cc5230acd21844d156bd7b7d6"; do set -- $p; git worktree add -q --detach ${T}/$1 $2 && ln -s "$PWD/node_modules" ${T}/$1/node_modules && (cd ${T}/$1 && npm run build && node scripts/minify-html.mjs) || exit 4; done`+log)
 ||sh("cp .github/nube/sube.mjs e2e/zz-sube.spec.mjs && npx playwright test e2e/zz-sube.spec.mjs --project=chromium --workers=2 --retries=0 --output=/tmp/pw"+log);
sh("cp -r /tmp/pw '"+SAL+"/pw' || true");
process.exit(r);
