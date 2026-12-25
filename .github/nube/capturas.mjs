/* i65: las unitarias, partidas en tres, con public/ como lo deja el CI (sin minificar). */
import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),S=process.env.SPEC;fs.mkdirSync(SAL,{recursive:true});
const sh=(c)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit",env:process.env}).status;
if(sh("npm i -g deno@2 && deno --version"))process.exit(3);
const min=fs.readFileSync("public/index.html");
fs.copyFileSync(process.env.RUNNER_TEMP+"/legible/index.html","public/index.html");
const r=sh("node scripts/run-tests.mjs --part "+(S==="b"?"beta-sources":"unit --shard "+S.slice(1))+" 2>&1 | tee -a '"+SAL+"/salida.txt'");
fs.writeFileSync("public/index.html",min);process.exit(r);
