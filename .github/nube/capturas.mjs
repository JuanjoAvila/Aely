/* uN/4: unitarias como en la promocion. cap: laminas a 360 px. sN/6: la suite a 360 px con la sonda que mide si un texto largo cabe. */
import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),S=process.env.SPEC,T=process.env.RUNNER_TEMP;fs.mkdirSync(SAL,{recursive:true});
const sh=(c,e)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit",env:{...process.env,...(e||{})}}).status;
const min=fs.readFileSync("public/index.html");let r;
if(S[0]==="u"){fs.copyFileSync(T+"/legible/index.html","public/index.html");if(sh("npm i -g deno@2 && deno --version"))process.exit(3);r=sh("node scripts/run-tests.mjs --part unit --shard "+S.slice(1)+" 2>&1 | tee '"+SAL+"/salida.txt'",{GITHUB_REF_NAME:"beta"});}
else{const cap=S==="cap";r=sh("npx playwright test --config=.github/nube/conf-pw.mjs --workers=3 "+(cap?"":"--shard="+S.slice(1))+" 2>&1 | tee '"+SAL+"/salida.txt' | tail -40",{QUE:cap?"cap":"s",SAL,CON_SONDA:cap?"0":"1",NODE_OPTIONS:""});if(!cap)r=fs.existsSync(SAL+"/out.jsonl")?0:1;}
fs.writeFileSync("public/index.html",min);process.exit(r);
