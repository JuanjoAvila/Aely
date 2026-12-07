import {test,expect} from "@playwright/test";
import {dismissNews} from "./fixtures.mjs";
import {writeFile} from "node:fs/promises";
/* DOS MÓVILES CON LOS RELOJES DESFASADOS (04/12/2026). La revisión de `app_state` es el `updated_at`
 * que firma el móvil que sube con SU reloj (pushState, src/modules/00-core.js), no el servidor. Si el
 * reloj de B va 120 s atrasado, lo que B sube DESPUÉS de lo de A lleva una revisión ANTERIOR. El sondeo
 * debe bajarlo igual: una revisión distinta de la conocida es un cambio, sin mirar si es «más vieja».
 * Fue rojo con c730fe19c («el sondeo no baja una revisión ANTERIOR a la conocida», revertido en
 * ef26a2db7): A hacía 8 sondeos, 0 bajadas y se quedaba con lo suyo para siempre.
 * Arnés: copia del de e2e/dos-moviles-convergen.spec.mjs (nube en memoria con el CAS por
 * `updated_at`, sondeo de 45 s acortado a 1,5 s) con el reloj de cada móvil desfasable. */
const owner='22222222-2222-4222-8222-222222222222';
const PEEK_MS=45000,PEEK_TEST_MS=1500;
const copy=x=>JSON.parse(JSON.stringify(x));
function seed(){const now=new Date();return {fx:1,budget:500,monthStartNet:3000,
 accounts:[{id:'x',name:'Cuenta X',ent:'sabadell',value:1000,role:'diario',spendFrom:true}],
 investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],aportaciones:[],goals:[],shared:[],expenses:[],history:[],catOverrides:{},obAccounts:[],obLabels:{},verNotes:[],
 settings:{autoPrices:false,theme:'green',lang:'es',reservaRules:[]},onboarded:true,tourSeen:true,setupHint:false,_dataVer:6,_savedAt:Date.now()-600000,lastBackup:Date.now(),trAnchor:now.toISOString().slice(0,7),reservaLog:[],_historyOwner:owner};}

async function dosMoviles(browser,baseURL,info,skew){
 const nube={row:{user_id:owner,data:seed(),updated_at:'2026-12-03T09:00:00.000Z'}};
 const requests=[],errors=[],contexts=[],held=[],holdPeek={A:false,B:false};
 const esPeek=e=>e.table==='app_state'&&e.method==='GET'&&e.select==='updated_at';
 const esCompleto=e=>e.table==='app_state'&&e.method==='GET'&&e.select!=='updated_at';
 async function answer(route,actor){const req=route.request(),url=new URL(req.url()),method=req.method(),table=url.pathname.split('/').at(-1),body=req.postData()?req.postDataJSON():null;
  const entry={actor,table,method,select:url.searchParams.get('select'),at:Date.now()};requests.push(entry);
  let data=[],status=200;
  if(table==='app_state'){const row=nube.row;
   if(method==='GET'){const sel=entry.select||'';data=row?[Object.fromEntries(sel.split(',').map(k=>[k,copy(row[k])]))]:[];}
   else if(method==='POST'){if(row){status=409;data={code:'23505',message:'Synthetic unique user_id'};}else{nube.row=copy(body);data=[{updated_at:body.updated_at}];}}
   else if(method==='PATCH'){
    if(row&&url.searchParams.get('user_id')==='eq.'+row.user_id&&url.searchParams.get('updated_at')==='eq.'+row.updated_at){nube.row=copy(body);data=[{updated_at:body.updated_at}];entry.ok=true;}
    else entry.conflict=true;
   }else throw Error('Unexpected app_state method '+method);
  }
  entry.status=status;
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 }
 async function movil(actor){
  const ctx=await browser.newContext({viewport:{width:393,height:851},isMobile:true,hasTouch:true,timezoneId:'Europe/Madrid',serviceWorkers:'block'});contexts.push(ctx);
  await ctx.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===baseURL)return route.continue();
   if(url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/rest/v1/')){/* BD sin la 0035, como producción hoy: `datos_mi_dueno` no existe y la cartera es la propia (p2c). */if(url.pathname.startsWith('/rest/v1/rpc/'))return route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({code:'PGRST202',message:'Could not find the function'})});
    if(holdPeek[actor]&&url.pathname.endsWith('/app_state')&&route.request().method()==='GET'&&url.searchParams.get('select')==='updated_at'){held.push({route,actor});return;}
    return answer(route,actor);}
   if(url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/functions/v1/'))return route.fulfill({status:200,contentType:'application/json',body:'{}'});
   return route.abort();});
  await ctx.addInitScript(({local,owner,PEEK_MS,PEEK_TEST_MS})=>{let lib,session={access_token:'synthetic-only',expires_at:4102444800,user:{id:owner}};
   Object.defineProperty(window,'supabase',{configurable:true,get:()=>lib,set:value=>{if(!value?.createClient){lib=value;return;}lib={...value,createClient:(url,key)=>{const c=value.createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});c.auth.getSession=async()=>({data:{session},error:null});c.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});return c;}};}});
   if(!localStorage.getItem('__dosMovilesSeed')){localStorage.setItem('micartera_v3',JSON.stringify(local));localStorage.setItem('__dosMovilesSeed','1');}
   localStorage.setItem('_seenVersion','dev');['dash','metas','gastos','fijos','inv'].forEach(k=>localStorage.setItem('_coach_'+k,'1'));
   const timeout=window.setTimeout.bind(window);window.setTimeout=(fn,delay,...args)=>timeout(fn,delay===PEEK_MS?PEEK_TEST_MS:delay,...args);
   // Primer o segundo plano a mano: Playwright no oculta una pestaña de verdad.
   let vis='visible';Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>vis});Object.defineProperty(document,'hidden',{configurable:true,get:()=>vis!=='visible'});
   window.__ponVis=v=>{vis=v;document.dispatchEvent(new Event('visibilitychange'));};
  },{local:copy(nube.row.data),owner,PEEK_MS,PEEK_TEST_MS});
  // El reloj de este móvil desfasado `skew[actor]` ms: Date y Date.now, que es lo que firma la revisión al subir.
  if(skew[actor])await ctx.addInitScript(off=>{const D=Date;function F(...a){if(!new.target)return new D(D.now()+off).toString();return a.length===0?new D(D.now()+off):new D(...a);}F.prototype=D.prototype;F.now=()=>D.now()+off;F.parse=D.parse;F.UTC=D.UTC;window.Date=F;},skew[actor]);
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(actor+': '+e.message));
  await page.goto(baseURL+'/');
  await expect(page.locator('.botnav')).toBeVisible({timeout:20_000});
  await page.waitForFunction(()=>!document.getElementById('mc-load'),null,{timeout:30_000});
  await dismissNews(page);
  // Arranque asentado: leyó la nube y no tiene nada pendiente de subir.
  await expect.poll(()=>page.evaluate(()=>{const s=loadState();return s._stateSync&&s._stateSync.revision;}),{timeout:20_000}).toBe(nube.row.updated_at);
  await page.evaluate(()=>{window.__sinRecargar=1;});
  return page;
}
 const saldo=(page,id)=>page.evaluate(id=>{const a=(loadState().accounts||[]).find(a=>a.id===id);return a&&a.value;},id);
 const bienes=page=>page.evaluate(()=>(loadState().assets||[]).map(a=>a.name).sort());
 const sinRecargar=page=>page.evaluate(()=>window.__sinRecargar===1);
 async function corregirSaldo(page,id,teclas){
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.locator('.page [data-account-id="'+id+'"]').click();
  const ficha=page.locator('.v4-sheet');
  await ficha.getByRole('button',{name:/Corregir saldo/i}).click();
  for(const n of teclas)await ficha.locator('.v4-keys button').filter({hasText:new RegExp('^'+n+'$')}).click();
  await page.locator('.v4-sheet-back').click({position:{x:10,y:10}});
  await expect(ficha).toHaveCount(0);
 }
 async function abrirAltaBien(page,nombre){
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.getByRole('button',{name:'Añadir bien',exact:true}).click();
  const hoja=page.getByRole('dialog',{name:'Añadir bien',exact:true});
  await hoja.getByLabel('Nombre del bien').fill(nombre);
  return hoja;
 }
 const cerrar=async()=>{
  for(const h of held.splice(0))await h.route.fulfill({status:200,contentType:'application/json',body:'[]'}).catch(()=>{});
  const ev=JSON.stringify({nube:nube.row&&{updated_at:nube.row.updated_at,accounts:nube.row.data.accounts,assets:nube.row.data.assets},requests,errors},null,2);await writeFile(info.outputPath('evidencia.json'),ev);await info.attach('dos-moviles-evidencia',{body:ev,contentType:'application/json'});
  for(const c of contexts)await c.close();
 };
 return {nube,requests,errors,holdPeek,held,esPeek,esCompleto,movil,saldo,bienes,sinRecargar,corregirSaldo,abrirAltaBien,cerrar};
}

/* El que sube SEGUNDO lleva el reloj desfasado `desfase` ms respecto al primero. Con -120 s su revisión
 * sale anterior a la del primero (el caso que rompía); con +120 s, posterior (el control). */
async function relojes(browser,baseURL,info,primero,segundo,desfase){
 const h=await dosMoviles(browser,baseURL,info,{[segundo]:desfase});
 try{
  const P=await h.movil(primero),S=await h.movil(segundo);
  const saldoNube=()=>h.nube.row.data.accounts.find(a=>a.id==='x').value;
  const conocida=page=>page.evaluate(()=>loadState()._stateSync.revision);
  // 1. El primero cambia el saldo y el segundo, visible, lo baja por el sondeo.
  await h.corregirSaldo(P,'x',['1','2','3','4']);
  await expect.poll(saldoNube,{timeout:15_000}).toBe(1234);
  const revP=h.nube.row.updated_at;
  await expect.poll(()=>h.saldo(S,'x'),{timeout:15_000}).toBe(1234);
  await expect.poll(()=>conocida(S),{timeout:15_000}).toBe(revP);
  // 2. El segundo lo corrige encima: su revisión la firma su reloj.
  await h.corregirSaldo(S,'x',['5','6','7','8']);
  await expect.poll(saldoNube,{timeout:15_000}).toBe(5678);
  const revS=h.nube.row.updated_at;
  expect(Date.parse(revS)<Date.parse(revP)).toBe(desfase<0);
  // 3. El primero, visible y sin recargar, lo ve: baja la fila y se queda con la revisión de la nube.
  await expect.poll(()=>h.saldo(P,'x'),{timeout:15_000}).toBe(5678);
  await expect.poll(()=>conocida(P),{timeout:15_000}).toBe(revS);
  await P.locator('.botnav-tab[data-tour="cartera"]').click();
  await expect(P.locator('.page [data-account-id="x"]')).toContainText(/5.?678/);
  expect(await h.sinRecargar(P)).toBe(true);
  // 4. Convergen y se quedan quietos: la nube sigue con lo del segundo, nadie lo pisa ni choca.
  await P.waitForTimeout(PEEK_TEST_MS*3);
  expect(saldoNube()).toBe(5678);
  expect(h.nube.row.updated_at).toBe(revS);
  expect([await h.saldo(P,'x'),await h.saldo(S,'x')]).toEqual([5678,5678]);
  expect(h.requests.filter(r=>r.conflict)).toHaveLength(0);
  expect(h.errors).toEqual([]);
 }finally{await h.cerrar();}
}

test('(a) B con el reloj 120 s atrasado: su cambio, con revisión anterior a la de A, llega a A',async({browser,baseURL},info)=>{
 test.setTimeout(120_000);
 await relojes(browser,baseURL,info,'A','B',-120_000);
});

test('(b) control, B con el reloj 120 s adelantado: su cambio llega a A igual',async({browser,baseURL},info)=>{
 test.setTimeout(120_000);
 await relojes(browser,baseURL,info,'A','B',120_000);
});
