// Navegador contra una nube inventada que vive en Node: varios "moviles" (contextos) la comparten y cada uno sirve la version que toque.
import http from "node:http";
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
import os from "node:os"; import { execSync } from "node:child_process";
const RAIZ=fs.mkdtempSync(path.join(os.tmpdir(),"v-"));
for(const [n,c] of [["330","ffed72100"],["14","7cbb8cf1d"],["377","a6e9222d1"]]){fs.mkdirSync(RAIZ+"/v"+n);execSync(`git archive ${c} public | tar -x -C ${RAIZ}/v${n}`,{maxBuffer:1e9});}
const req=createRequire(path.resolve("package.json")); export const pw=req("playwright");
export const DIR={"330":RAIZ+"/v330/public","14":RAIZ+"/v14/public","377":RAIZ+"/v377/public",BETA:path.resolve("public")};
export const NUM={"330":"4.26.330","14":"4.26.343","377":"4.26.377",BETA:JSON.parse(fs.readFileSync("package.json","utf8")).version};
export const ORI="http://localhost:4999", UID="e2e-user";
const MIME={html:"text/html",js:"text/javascript",css:"text/css",json:"application/json",webp:"image/webp",png:"image/png",svg:"image/svg+xml",woff2:"font/woff2",webmanifest:"application/json"};
const cp=(x)=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
export function nube(filas={}){
  const T=cp(filas); let n=0; const reg=[];
  const casa=(r,[k,v,op])=>{ const x=k==="user_id"?(r[k]??UID):r[k];
    if(op==="lt")return x<v; if(op==="is")return v==null?x==null:x===v; if(op==="in")return v.includes(x); if(op==="neq")return x!==v; if(op==="gt")return x>v; if(op==="gte")return x>=v; if(op==="lte")return x<=v;
    if(k==="fecha"||k==="updated_at"){ const a=Date.parse(x),b=Date.parse(v); if(a===b)return true; }
    if(k==="importe")return Number(x)===Number(v); return x===v; };
  const terna=(r)=>[r.user_id??UID,Date.parse(r.fecha),Number(r.importe),r.comercio].join("|");
  const una=(q)=>{ const L=T[q.t]||(T[q.t]=[]); let res;
    if(q.op==="insert"||q.op==="upsert"){ res=[]; for(const v0 of [].concat(q.v)){ const v=cp(v0);
        if(q.t==="app_state"){ if(q.op==="insert"&&L.some(r=>r.user_id===v.user_id))return {data:null,error:{code:"23505",message:"dup"}}; const i=L.findIndex(r=>r.user_id===v.user_id); if(i>=0)Object.assign(L[i],v);else L.push(v); res.push(v); continue; }
        if(q.t==="expenses"){ const i=L.findIndex(r=>terna(r)===terna(v)||(v.id&&r.id===v.id)); if(i>=0){ if(q.op==="insert")return {data:null,error:{code:"23505",message:"dup"}}; if(q.opt&&q.opt.ignoreDuplicates)continue; const id=L[i].id; Object.assign(L[i],v,{id}); res.push(L[i]); continue; } if(!v.id)v.id="550e8400-e29b-41d4-a716-"+String(++n).padStart(12,"0"); }
        const k=q.op==="upsert"&&q.opt&&q.opt.onConflict?q.opt.onConflict.split(",").map(s=>s.trim()):null, i=k?L.findIndex(r=>k.every(c=>r[c]===v[c])):-1;
        if(i>=0){Object.assign(L[i],v);res.push(L[i]);}else{L.push(v);res.push(v);} } }
    else { res=L.filter(r=>q.f.every(f=>casa(r,f)));
      if(q.op==="update")res.forEach(r=>Object.assign(r,cp(q.v))); else if(q.op==="delete")T[q.t]=L.filter(r=>!res.includes(r));
      if(!q.op){ (q.o||[]).slice().reverse().forEach(([k,o])=>{res=res.slice().sort((a,b)=>(a[k]<b[k]?-1:a[k]>b[k]?1:0)*(o&&o.ascending===false?-1:1));}); if(q.l)res=res.slice(0,q.l); } }
    if(q.op)reg.push({t:q.t,op:q.op,n:res.length});
    const cols=q.c&&!q.c.includes("*")&&!q.c.includes("(")?q.c.split(",").map(s=>s.trim()):null;
    res=cp(res); if(cols)res=res.map(r=>Object.fromEntries(cols.map(c=>[c,r[c]??null])));
    if(q.uno)return res.length>1?{data:null,error:{code:"PGRST116",message:"multi"}}:{data:res[0]||null,error:null};
    return {data:!q.op||q.c?res:null,error:null}; };
  return {T,reg,una};
}
const CLIENTE=(o)=>{ // corre en la pagina
  const ses={user:{id:o.uid,email:o.email||"familia@example.invalid",app_metadata:{},user_metadata:{}},access_token:"x",expires_at:Math.floor(Date.now()/1000)+864000};
  const cad=(t)=>{ const q={t,op:null,f:[],o:[]}; const go=async()=>window.__srv(q); const c={
    select(v){q.c=v||"*";return c;},order(k,x){q.o.push([k,x]);return c;},limit(n){q.l=n;return c;},range(){return c;},
    insert(v){q.op="insert";q.v=v;return c;},upsert(v,x){q.op="upsert";q.v=v;q.opt=x;return c;},update(v){q.op="update";q.v=v;return c;},delete(){q.op="delete";return c;},
    maybeSingle(){q.uno=1;return go();},single(){q.uno=1;return go();},abortSignal(){return c;},then(a,b){return go().then(a,b);}};
    for(const op of ["eq","is","in","lt","gt","gte","lte","neq"])c[op]=(k,v)=>{q.f.push(op==="eq"?[k,v]:[k,v,op]);return c;}; c.or=c.not=c.filter=()=>c; return c; };
  const cli={auth:{getSession:async()=>({data:{session:ses},error:null}),getUser:async()=>({data:{user:ses.user},error:null}),refreshSession:async()=>({data:{session:ses},error:null}),
      onAuthStateChange:(cb)=>{setTimeout(()=>cb("INITIAL_SESSION",ses),0);return {data:{subscription:{unsubscribe(){}}}};},signOut:async()=>({error:null})},
    from:cad,rpc:async(n,a)=>{(window.__rpc=window.__rpc||[]).push(n);return {data:null,error:{code:"PGRST202",message:"Could not find the function public."+n}};},
    functions:{invoke:async(n)=>{(window.__fn=window.__fn||[]).push(n);return {data:{},error:null};}},
    channel:()=>{const h={on:()=>h,subscribe:()=>h,unsubscribe(){}};return h;},removeChannel(){}};
  let sb=null; Object.defineProperty(window,"supabase",{configurable:true,enumerable:true,get:()=>sb,set:(l)=>{sb=l&&l.createClient?{createClient:()=>cli}:l;}});
  if(!localStorage.getItem("_audSeed")){ localStorage.setItem("_audSeed","1");
    for(const k in (o.disco||{}))localStorage.setItem(k,o.disco[k]);
    ["dash","metas","gastos","fijos","inv"].forEach(i=>localStorage.setItem("_coach_"+i,"1")); }
  if(o.desfase){ const N=Date,F=function(...a){const v=a.length?a:[N.now()+o.desfase];return new.target?Reflect.construct(N,v,new.target):new N(N.now()+o.desfase).toString();};Object.setPrototypeOf(F,N);F.prototype=N.prototype;F.now=()=>N.now()+o.desfase;window.Date=F; }
  const d=new Date(); localStorage.setItem("_mr"+d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),"1");
  if(o.vista)localStorage.setItem("_seenVersion",o.vista);
};
export const VISTAS={cr:{e:"chromium",v:{width:412,height:755},m:true},wk:{e:"webkit",v:{width:390,height:844},m:true},pc:{e:"chromium",v:{width:1280,height:800},m:false}};
// Todo navegador sale por un proxy local que no llama a nadie: contesta 403 y apunta el intento en `intentos`. Con eso no hay salida a internet aunque fallara context.route.
export const intentos=[]; const tapon=http.createServer((q,r)=>{intentos.push(q.method+" "+q.url.split("?")[0]);r.writeHead(403);r.end();}); tapon.on("connect",(q,s)=>{intentos.push("CONNECT "+q.url);s.end("HTTP/1.1 403 Cortado\r\n\r\n");}); tapon.on("clientError",(e,s)=>s.destroy());
await new Promise(z=>tapon.listen(0,"127.0.0.1",z)); tapon.unref(); const PROXY={server:"http://127.0.0.1:"+tapon.address().port};
const nav={}; export async function navegador(e){ return nav[e]||(nav[e]=await pw[e].launch({headless:true,proxy:PROXY})); }
export async function cierra(){ for(const k in nav)await nav[k].close(); }
export async function telefono(sv,ver,o={}){
  const vis=VISTAS[o.vista||"cr"], b=await navegador(vis.e);
  const cx=await b.newContext({viewport:vis.v,hasTouch:vis.m,isMobile:vis.m,locale:o.locale||"es-ES",timezoneId:"Europe/Madrid",serviceWorkers:"block"});
  const m={cx,ver,errores:[],fuera:[],red:true};
  await cx.exposeFunction("__srv",(q)=>m.red?sv.una(q):{data:null,error:{message:"Failed to fetch"}});
  await cx.route("**/*",(r)=>{ const u=new URL(r.request().url()); if(u.origin!==ORI){m.fuera.push(u.origin+u.pathname);return r.abort();}
    let f=path.join(DIR[m.ver],decodeURIComponent(u.pathname==="/"?"/index.html":u.pathname)); if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return r.fulfill({status:404,body:""});
    return r.fulfill({status:200,contentType:MIME[f.split(".").pop()]||"application/octet-stream",body:fs.readFileSync(f)}); });
  await cx.addInitScript(CLIENTE,{uid:UID,disco:o.disco,desfase:o.desfase||0,vista:o.vistaVer||null});
  m.abre=async(v)=>{ if(v)m.ver=v; if(m.pg)await m.pg.close({runBeforeUnload:false}); const p=m.pg=await cx.newPage(); p.setDefaultTimeout(15000);
    p.on("pageerror",e=>m.errores.push(m.ver+": "+String(e).slice(0,200)));
    await p.goto(ORI+"/"); await p.locator(".botnav").first().waitFor({state:"attached",timeout:40000}); await p.waitForFunction(()=>!document.getElementById("mc-load"),null,{timeout:40000});
    await m.quieta(); return p; };
  // quieta: sin escrituras nuevas y con la revision local igual a la de la nube
  m.quieta=async(ms=2200)=>{ let n=-1,t=Date.now(),fin=t+25000; for(;;){ const k=sv.reg.length; if(k!==n){n=k;t=Date.now();} else if(Date.now()-t>ms)return; if(Date.now()>fin){m.inquieta=(m.inquieta||0)+1;return;} await new Promise(r=>setTimeout(r,150)); } };
  m.estado=()=>m.pg.evaluate(()=>mcLoadRaw(mcStateKey()));
  m.cierraAvisos=async()=>{ for(let i=0;i<4;i++){ const x=m.pg.locator(".wn-panel button").last(); if(await x.isVisible().catch(()=>false)){await x.click().catch(()=>{});await m.pg.waitForTimeout(500);}else break; } };
  return m; }
