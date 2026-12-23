// Quién vacía el buscador de «Todas» tras contestar la nube. rama: tal cual, con chivatos. espera: con 1,5 s antes de la segunda vez. Datos inventados.
import {execSync,spawnSync} from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const sal=path.resolve(process.argv[2]), aqui=process.cwd(), S=process.env.SPEC, d=path.join(os.tmpdir(),"d"+S); fs.mkdirSync(sal,{recursive:true});
const sh=c=>execSync(c,{stdio:"inherit",shell:"/bin/bash"});
sh(`git worktree add -q --detach ${d} HEAD && ln -s ${aqui}/node_modules ${d}/node_modules`);
const cambia=(f,pares)=>{ const p=path.join(d,f); let t=fs.readFileSync(p,"utf8"); for(const [a,b] of pares){ if(t.split(a).length!==2) throw Error("ancla "+a); t=t.replace(a,()=>b); } fs.writeFileSync(p,t); };
const L=x=>`console.log("DIAG "+Math.round(performance.now())+" "+${x});`;
cambia("src/modules/02-ui-shared.js",[["useEffect(function(){ if(open) setQ(\"\"); },[open]);",`useEffect(function(){ ${L('"efecto open="+open')} if(open) setQ(""); },[open]); useEffect(function(){ ${L('"monta"')} return function(){ ${L('"desmonta"')} }; },[]); ${L('"pinta open="+open+" q="+q')}`],
  ["React.createElement(CatBuscador,{q:q,onQ:setQ}),\n        q.trim()\n          ? React.createElement(CatResultados,{q:q,ids:(items","React.createElement(CatBuscador,{q:q,onQ:function(v){ "+L('"escribe "+JSON.stringify(v)+" "+new Error().stack.split("\\n").slice(2,5).join("|")')+" setQ(v); }}),\n        q.trim()\n          ? React.createElement(CatResultados,{q:q,ids:(items"]]);
cambia("src/modules/04-tab-gastos.js",[["if(!abierto){ setCalOpen(false);",L('"ficha abierto="+abierto+" id="+(exp&&exp.id)')+" if(!abierto){ setCalOpen(false);"]]);
cambia("e2e/categorias-buscar.spec.mjs",[["  const antes = { cats: { \"Botica Inventada\": \"salud\" }","  page.on(\"console\", (m) => { if (m.text().startsWith(\"DIAG\")) console.log(m.text()); });\n  const antes = { cats: { \"Botica Inventada\": \"salud\" }"],
  ["  await eligeCafe();\n  await expect.poll","  console.log(\"SEGUNDA\");"+(S==="espera"?" await page.waitForTimeout(1500);":"")+"\n  await eligeCafe();\n  await expect.poll"]]);
sh(`cd ${d} && npm run build >/dev/null`);
const r=spawnSync("npx",["playwright","test","e2e/categorias-buscar.spec.mjs","-g","banco a medias","--repeat-each=4","--timeout=25000","--reporter=line"],{cwd:d,encoding:"utf8",env:{...process.env,CI:"1"}});
fs.writeFileSync(path.join(sal,"salida.txt"),(r.stdout+r.stderr).slice(-200000)); console.log("EXIT",r.status,(r.stdout||"").slice(-300));
