import { createRequire } from "module"; import http from "http"; import fs from "fs"; import path from "path"; import { spawnSync } from "child_process";
const R=process.cwd()+"/", OUT=path.resolve(process.argv[2]), cual=process.env.SPEC;
fs.mkdirSync(OUT,{recursive:true});
const { chromium } = createRequire(R+"package.json")("@playwright/test");
async function guias(){
const { seedLoggedInDashboard } = await import("file://"+R+"e2e/fixtures.mjs");
const T={".html":"text/html",".js":"text/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".woff2":"font/woff2",".png":"image/png",".webp":"image/webp"};
const srv=http.createServer((q,r)=>{ let f=decodeURIComponent(q.url.split("?")[0]);if(f==="/")f="/index.html";fs.readFile(R+"public"+f,(e,b)=>{ if(e){r.writeHead(404);return r.end();}r.writeHead(200,{"content-type":T[path.extname(f)]||"application/octet-stream"});r.end(b); }); });
await new Promise(r=>srv.listen(0,r)); const url="http://localhost:"+srv.address().port+"/";
const b=await chromium.launch();

const cola=[];
for(const tam of ["412x755","360x640"]) for(const lang of ["es","en","ca"]) for(const tema of ["green","light"]) for(const id of ["sitio","despensa","subs"]) if(id!=="sitio"||tema==="light"&&lang!=="en") cola.push([tam,lang,tema,id]);
let mal=0;
const uno=async([tam,lang,tema,id])=>{
  const [w,h]=tam.split("x").map(Number), c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true,serviceWorkers:"block",locale:lang==="en"?"en-GB":lang+"-ES",colorScheme:tema==="light"?"light":"dark",deviceScaleFactor:1});
  const p=await c.newPage(), er=[]; p.on("pageerror",e=>er.push(e.message));
  await seedLoggedInDashboard(p,{settings:{lang,theme:tema}});
  await p.goto(url); await p.waitForFunction(()=>!document.getElementById("mc-load"),null,{timeout:30000});
  await p.locator(".v4-avatar:visible").first().click(); await p.getByRole("button",{name:/Ajustes|Settings|Configuraci|Ajust/}).first().click();
  await p.locator(".settings-push.open input").first().fill("tutorial"); await p.locator(".settings-push.open").getByText(/^Tutorials?(es)?$/).first().click();
  await p.locator('.tt [data-tu="'+id+'"]').waitFor(); await p.waitForTimeout(500);
  const pre=`${OUT}/${id}-${lang}-${tema}-${tam}`; if(id==="sitio"){ await p.screenshot({path:pre+"-sec.png"}); }
  await p.locator('.tt [data-tu="'+id+'"]').click(); let i=0, dichos=[];
  for(;i<14;i++){ await p.waitForFunction(v=>{ const b=document.querySelector(".tt .boc.on .boc-t");return b&&b.textContent!==v||!document.querySelector(".tt.guia"); },dichos[i-1]||"",{timeout:8000}).catch(()=>{});
    await p.waitForTimeout(1000); if(!await p.locator(".tt.guia").count())break;
    dichos.push(await p.locator(".tt .boc-t").textContent()); await p.screenshot({path:`${pre}-${i}.png`});
    await p.evaluate(()=>{ window.__r=[...document.querySelectorAll(".tt .boc,.tt .aro")].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round).join()}); });
    if(id==="subs"&&i===3){ await p.locator('.tt [data-c="incluye"] .cs-pill').first().click({force:true}); await p.waitForTimeout(900); await p.screenshot({path:`${pre}-3b.png`}); }
    await p.locator(".tt .sig").click(); }
  await p.waitForTimeout(1200); await p.screenshot({path:pre+"-fin.png"});
  console.log(id,lang,tema,tam,i,er.join("|"),"\n  "+dichos.join("\n  ")); await c.close();

};
await Promise.all([1,2,3].map(async()=>{ for(let x;x=cola.shift();) await uno(x).catch(e=>{ mal++;console.log("MAL",x.join(" "),String(e).slice(0,400)); }); }));
await b.close(); srv.close(); return mal;
}
function roturas(){
  const lee=f=>fs.readFileSync(R+f,"utf8"), pon=(f,x)=>fs.writeFileSync(R+f,x), res=[];
  const corre=(n,cmd,args)=>{ const r=spawnSync(cmd,args,{encoding:"utf8",maxBuffer:1e8,env:{...process.env,CI:""}}); fs.writeFileSync(OUT+"/"+n+".txt",(r.stdout||"")+(r.stderr||"")); return r.status; };
  const prueba=(n,spec,g)=>corre(n,"npx",["playwright","test",spec,"--project=chromium","--retries=0","--output",R+"tmp-"+n,"-g",g]);
  const cambia=(f,a,b)=>{ const s=lee(f); if(s.split(a).length!==2) throw new Error(f+" no tiene una vez "+a); pon(f,s.replace(a,()=>b)); return ()=>pon(f,s); };
  const roja=(n,f,a,b,spec,g)=>{ const vuelve=cambia(f,a,b); const e=prueba(n,spec,g); vuelve(); res.push(["ROTA "+n,e,e!==0]); };
  const T="public/tutoriales.js", E="e2e/tutoriales.spec.mjs", mete=x=>'{const q=JSON.parse(localStorage.getItem("micartera_v3"));'+x+'localStorage.setItem("micartera_v3",JSON.stringify(q));}';
  roja("despensa",T,"const ponPresu=n=>{ ","const ponPresu=n=>{ "+mete("q.budget=n;"),E,"la despensa");
  roja("subs",T,"const ponInc=n=>{ ","const ponInc=n=>{ "+mete('q.subsDentro=[{id:"x",nombre:n}];'),E,"Tus suscripciones");
  roja("sitio",T,"const ponCat=c=>{ ","const ponCat=c=>{ "+mete("q.catOverrides={x:c};"),E,"categoría y límite");
  roja("cabecera",T,'toggle("corta",corta)','toggle("corta",false)',E,"en 360x640 la barra");
  { const L=["tutoriales","tutoriales-ardilla","tutoriales-guia"], hoy=L.map(x=>lee("src/lazy/"+x+".js")), pub=lee("public/index.html"); L.forEach(x=>pon("src/lazy/"+x+".js",lee(".github/nube/viejo-"+x+".mjs")));
    const eb0=corre("build0","npm",["run","build"]), e0=prueba("viejo",E,"la barra está abajo"); L.forEach((x,i)=>pon("src/lazy/"+x+".js",hoy[i])); corre("build00","npm",["run","build"]); pon("public/index.html",pub); res.push(["ROTA viejo (build "+eb0+")",e0,eb0===0&&e0!==0]); }
  roja("clip",T,"overflow:hidden;overflow:clip;","overflow:hidden;",E,"llevar la vista");
  const en=lee("public/i18n/en.json"); if(!/"tt_cafe": ?"Café"/.test(en)) throw new Error("en.json sin el café");
  pon("public/i18n/en.json",en.replace(/"tt_cafe": ?"Café"/,'"tt_cafe":"Coffee"')); const eb=prueba("coffee",E,"en inglés"); pon("public/i18n/en.json",en); res.push(["ROTA coffee",eb,eb!==0]);
  const min=lee("public/index.html"), v=cambia("src/modules/10-app-components.js",'localStorage.setItem(BIENV_PEND,"1");','');
  corre("build1","npm",["run","build"]); const ea=prueba("bienvenida","e2e/atras-y-bienvenida.spec.mjs","no llega la primera vez"); v(); res.push(["ROTA bienvenida",ea,ea!==0]);
  corre("build2","npm",["run","build"]);
  for(const x of ["onboarding","puerta-trozo","sw-trozos-sin-red","i18n-keys","relevant-tests","presupuesto-rendimiento","security","docs-frescura"]){ const e=corre("node-"+x,"node",["tests/"+x+".test.mjs"]); res.push(["node "+x,e,e===0]); }
  const es=corre("sintaxis","npm",["run","test:syntax"]); res.push(["sintaxis",es,es===0]);
  pon("public/index.html",min);
  const txt=res.map(r=>(r[2]?"bien ":"MAL  ")+r[0]+" EXIT "+r[1]).join("\n"); console.log(txt); fs.writeFileSync(OUT+"/resumen.txt",txt);
  return res.filter(r=>!r[2]).length;
}
process.exit((cual==="guias"?await guias():roturas())?1:0);
