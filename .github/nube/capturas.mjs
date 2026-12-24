import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),S=process.env.SPEC,T=process.env.RUNNER_TEMP;fs.mkdirSync(SAL,{recursive:true});
const sh=(c,e)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit",env:{...process.env,...(e||{})}}).status;
const min=fs.readFileSync("public/index.html");fs.copyFileSync(T+"/legible/index.html","public/index.html");
if(sh("npm i -g deno@2 && deno --version"))process.exit(3);
const r=sh("node scripts/run-tests.mjs --part unit --shard "+S.slice(1)+" 2>&1 | tee -a '"+SAL+"/salida.txt'",{GITHUB_REF_NAME:"beta"});
fs.writeFileSync("public/index.html",min);process.exit(r);
