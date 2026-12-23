// Caza de una navegacion: el mismo paso muchas veces, con el error original de Chromium a la vista.
import fs from 'node:fs';import {spawnSync,spawn} from 'node:child_process';
const que=process.env.SPEC||'4a',sal=process.argv[2];fs.mkdirSync(sal,{recursive:true});
const cb='node_modules/playwright-core/lib/coreBundle.js';let t=fs.readFileSync(cb,'utf8');
const viejo='throw new Error("Execution context was destroyed, most likely because of a navigation.");',n=t.split(viejo).length-1;
t=t.replaceAll(viejo,'throw new Error("Execution context was destroyed, most likely because of a navigation. [ORIGINAL: "+error.message+"]");');fs.writeFileSync(cb,t);console.log('parche',n);
fs.copyFileSync('.github/nube/subida-nav.spec.mjs','e2e/subida-nav.spec.mjs');
let r;
if(que.startsWith('4a')){
 r=spawnSync('npx',['playwright','test','e2e/subida-nav.spec.mjs','-g','4a\\.','--repeat-each=85','--project=chromium','--workers=2','--retries=0','--reporter=list','--output=/tmp/pw'],{encoding:'utf8',maxBuffer:1e9});
 fs.writeFileSync(sal+'/salida.txt',r.stdout+r.stderr);
}else{
 const s=spawn('npx',['--yes','serve','public','-l','4801'],{stdio:'ignore',detached:true});await new Promise(r=>setTimeout(r,8000));let o='';
 for(const [m,v,f,p] of [['crudo',150,1,2],['crudo',80,6,2],['rapido',60,4,2],['quieto',50,1,2],['mismo',12,1,2]]){const x=spawnSync('node',['.github/nube/nav.mjs','http://127.0.0.1:4801',m,String(v),String(f),String(p)],{encoding:'utf8',maxBuffer:1e9,timeout:260000});o+=x.stdout+x.stderr+'\n#### '+m+' estado '+x.status+' '+(x.signal||'')+'\n';}
 fs.writeFileSync(sal+'/salida.txt',o);process.kill(-s.pid);r={status:0};
}
process.exit(0);
