/* cierre: cierre de lectores del registro. peso: presupuesto y bytes. sube: 330 -> esta -> vuelta atras, con cortes, con las paginas de verdad. */
import fs from "node:fs";import path from "node:path";import {spawnSync} from "node:child_process";
const SAL=path.resolve(process.argv[2]||"test-results"),S=process.env.SPEC,T=process.env.RUNNER_TEMP;fs.mkdirSync(SAL,{recursive:true});
const sh=(c,e)=>spawnSync("bash",["-c","set -o pipefail; "+c],{stdio:"inherit",env:{...process.env,...(e||{})}}).status;
const log=" 2>&1 | tee -a '"+SAL+"/salida.txt'";let r;
if(S==="cierre")r=sh('node .github/nube/cierre.mjs "$PWD" scripts/beta-sources.json "'+SAL+'/reg.json"'+log);
else if(S==="peso"){
  const min=fs.readFileSync("public/index.html");
  r=sh(`node -e 'const f=require("fs"),z=require("zlib"),b=f.readFileSync("public/index.html");console.log("PESO",b.length,z.gzipSync(b,{level:9}).length)'`+log);
  fs.copyFileSync(T+"/legible/index.html","public/index.html");
  r=sh("node tests/presupuesto-rendimiento.test.mjs"+log)||r;fs.writeFileSync("public/index.html",min);
}else{
  // La beta es el padre del commit temporal; la de produccion, main.
  r=sh(`for p in "p330 ffed72100" "beta HEAD^1" "b355 ade571553643939ac580f04f45225087dbde6ed9"; do set -- $p; { [ $1 != b355 ] || git fetch -q origin claude/nube-peso355-base; } && git worktree add -q --detach ${T}/$1 $2 && ln -s "$PWD/node_modules" ${T}/$1/node_modules && (cd ${T}/$1 && npm run build && node scripts/minify-html.mjs) || exit 4; done`+log)
   ||sh("cp .github/nube/sube.mjs e2e/zz-sube.spec.mjs && npx playwright test e2e/zz-sube.spec.mjs --project=chromium --workers=1 --retries=0 --repeat-each=6 --output=/tmp/pw"+log);
  sh("cp -r /tmp/pw '"+SAL+"/pw' || true");
}
process.exit(r);
