/* uN/3: unitarias como en la promocion, sobre la pagina legible. peso: el presupuesto con la rama y con su base, y la prueba nueva en rojo. */
import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),S=process.env.SPEC,T=process.env.RUNNER_TEMP;fs.mkdirSync(SAL,{recursive:true});
const sh=(c,e)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit",env:{...process.env,...(e||{})}}).status;
const min=fs.readFileSync("public/index.html"),log=" 2>&1 | tee -a '"+SAL+"/salida.txt'";let r;
fs.copyFileSync(T+"/legible/index.html","public/index.html");
const mide=`node -e 'const f=require("fs"),z=require("zlib"),b=f.readFileSync(process.argv[1]);console.log("PESO",process.argv[1],b.length,z.gzipSync(b,{level:9}).length)' `;
if(S[0]==="u"){if(sh("npm i -g deno@2 && deno --version"))process.exit(3);r=sh("node scripts/run-tests.mjs --part unit --shard "+S.slice(1)+log,{GITHUB_REF_NAME:"beta"});}
else{
  r=sh("node tests/presupuesto-rendimiento.test.mjs"+log);
  const b=T+"/base",x=sh(`git worktree add -q --detach ${b} 05e70dada && ln -s "$PWD/node_modules" ${b}/node_modules && cd ${b} && npm run build && node tests/presupuesto-rendimiento.test.mjs`+log)
    ||sh(`node scripts/minify-html.mjs --out ${T}/con.html && (cd ${b} && node scripts/minify-html.mjs --out ${T}/sin.html) && (${mide}${T}/con.html; ${mide}${T}/sin.html)`+log);
  const rojo=sh(`cp tests/relogin-cortado.test.mjs ${b}/tests/ && cd ${b} && node tests/relogin-cortado.test.mjs`+log);
  const verde=sh("node tests/relogin-cortado.test.mjs"+log);
  fs.appendFileSync(SAL+"/salida.txt",`\nrama ${r} base ${x} nueva-con-base ${rojo} nueva-con-rama ${verde}\n`);r=r||x||verde||(rojo?0:7);
}
fs.writeFileSync("public/index.html",min);process.exit(r);
