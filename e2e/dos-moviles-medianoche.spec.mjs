import {test,expect} from "@playwright/test";
import {dismissNews} from "./fixtures.mjs";
import {writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
/* LA MEDIANOCHE DE MADRID ENTRE LOS RELOJES DE DOS MÓVILES (22/12/2026). Con uno en el 23 y otro en el 24,
 * cada uno reescribía `accountBalanceHistory` y se respondían sin parar: 20 subidas en vez de 4, el 23
 * repetido (23, 24, 23) y su cierre pisado. `dos-moviles-relojes` solo lo cruzaba si corría a las 23:58.
 * Aquí la hora va FIJADA: `atras` empieza a las 23:50 de la víspera y `adelante` a las 00:05 del día
 * siguiente, corra cuando corra. El móvil `viejo` es la app publicada de verdad, sacada de su commit: la
 * 4.26.320. El arreglo no puede exigir que los dos estén actualizados.
 * LA 4.26.310 NO ESTÁ VERIFICADA AQUÍ (23/12/2026): fue la publicada hasta el 22/12 y puede quedar algún móvil
 * con ella, pero atrasada no cumple siempre el tope de un reintento y sin tope la prueba no vería un bucle de
 * subidas rechazadas. Medida en la nube, atrasada: dentro del tope 17 de 36 con la página minificada y 35 de 36
 * con la legible; el saldo acabó bien en las 144 pasadas, contando las 72 de la 4.26.320, que lo cumplió en
 * todas. Que esto salga verde no dice nada de la 4.26.310.
 * Arnés: copia del de e2e/dos-moviles-relojes.spec.mjs. */
const PUBLICADAS={'4.26.320':'cd70f032d5b3bfbb3b0bab576793e63ddc97cf73'};
const REPO=new URL('..',import.meta.url);
const viejos=new Map();
function deLaVieja(version,ruta){
 const sha=PUBLICADAS[version];
 if(!viejos.has(version)){
  const git=(...a)=>execFileSync('git',a,{cwd:REPO,stdio:'ignore'});
  try{git('cat-file','-e',sha+'^{commit}');}catch{git('fetch','--depth=1','origin',sha);}
  viejos.set(version,new Map());
 }
 const f=ruta==='/'?'/index.html':ruta,guardados=viejos.get(version);
 if(!guardados.has(f)){let b=null;try{b=execFileSync('git',['show',sha+':public'+f],{cwd:REPO,maxBuffer:64e6,stdio:['ignore','pipe','ignore']});}catch{}guardados.set(f,b);}
 return guardados.get(f);
}
const TIPOS={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/json',css:'text/css',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2'};
const owner='22222222-2222-4222-8222-222222222222';
const PEEK_MS=45000,PEEK_TEST_MS=1500;
const copy=x=>JSON.parse(JSON.stringify(x));
function seed(ahora,historico){return {fx:1,budget:500,monthStartNet:3000,
 accounts:[{id:'x',name:'Cuenta X',ent:'sabadell',value:1000,role:'diario',spendFrom:true}],
 investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],aportaciones:[],goals:[],shared:[],expenses:[],history:[],catOverrides:{},obAccounts:[],obLabels:{},verNotes:[],
 settings:{autoPrices:false,theme:'green',lang:'es',reservaRules:[]},onboarded:true,tourSeen:true,setupHint:false,_dataVer:6,_savedAt:ahora-600000,lastBackup:ahora,trAnchor:new Date(ahora).toISOString().slice(0,7),accountBalanceHistory:{'acc:x':historico},reservaLog:[],_historyOwner:owner};}

async function dosMoviles(browser,baseURL,info,{ahora,historico,desfase,vieja,version}){
 const reloj=ahora-Date.now();
 const nube={row:{user_id:owner,data:seed(ahora,historico),updated_at:new Date(ahora-600000).toISOString()}};
 const requests=[],errors=[],contexts=[];
 async function answer(route,actor){const req=route.request(),url=new URL(req.url()),method=req.method(),table=url.pathname.split('/').at(-1),body=req.postData()?req.postDataJSON():null;
  const entry={actor,table,method,select:url.searchParams.get('select'),at:Date.now()};requests.push(entry);
  let data=[],status=200;
  if(table==='app_state'){const row=nube.row;
   if(method==='GET'){const sel=entry.select||'';data=row?[Object.fromEntries(sel.split(',').map(k=>[k,copy(row[k])]))]:[];}
   else if(method==='POST'){if(row){status=409;data={code:'23505',message:'Synthetic unique user_id'};}else{nube.row=copy(body);data=[{updated_at:body.updated_at}];}}
   else if(method==='PATCH'){
    if(row&&url.searchParams.get('user_id')==='eq.'+row.user_id&&url.searchParams.get('updated_at')==='eq.'+row.updated_at){entry.cambia=Object.keys({...row.data,...body.data}).filter(k=>JSON.stringify(row.data[k])!==JSON.stringify(body.data[k]));nube.row=copy(body);data=[{updated_at:body.updated_at}];entry.ok=true;}
    else entry.conflict=true;
   }else throw Error('Unexpected app_state method '+method);
  }
  entry.status=status;
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 }
 async function movil(actor){
  const ctx=await browser.newContext({viewport:{width:393,height:851},isMobile:true,hasTouch:true,timezoneId:'Europe/Madrid',serviceWorkers:'block'});contexts.push(ctx);
  await ctx.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===baseURL){
    if(actor!==vieja)return route.continue();
    const b=deLaVieja(version,url.pathname);
    return b?route.fulfill({status:200,contentType:TIPOS[url.pathname==='/'?'html':url.pathname.split('.').at(-1)]||'application/octet-stream',body:b}):route.fulfill({status:404,body:''});
   }
   if(url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/rest/v1/')){/* BD sin la 0035, como producción hoy: `datos_mi_dueno` no existe y la cartera es la propia (p2c). */if(url.pathname.startsWith('/rest/v1/rpc/'))return route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({code:'PGRST202',message:'Could not find the function'})});
    return answer(route,actor);}
   if(url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/functions/v1/'))return route.fulfill({status:200,contentType:'application/json',body:'{}'});
   return route.abort();});
  await ctx.addInitScript(({local,owner,PEEK_MS,PEEK_TEST_MS})=>{let lib,session={access_token:'synthetic-only',expires_at:4102444800,user:{id:owner}};
   Object.defineProperty(window,'supabase',{configurable:true,get:()=>lib,set:value=>{if(!value?.createClient){lib=value;return;}lib={...value,createClient:(url,key)=>{const c=value.createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});c.auth.getSession=async()=>({data:{session},error:null});c.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});return c;}};}});
   if(!localStorage.getItem('__dosMovilesSeed')){localStorage.setItem('micartera_v3',JSON.stringify(local));localStorage.setItem('__dosMovilesSeed','1');}
   localStorage.setItem('_seenVersion','dev');['dash','metas','gastos','fijos','inv'].forEach(k=>localStorage.setItem('_coach_'+k,'1'));
   const timeout=window.setTimeout.bind(window);window.setTimeout=(fn,delay,...args)=>timeout(fn,delay===PEEK_MS?PEEK_TEST_MS:delay,...args);
  },{local:copy(nube.row.data),owner,PEEK_MS,PEEK_TEST_MS});
  // El reloj de este móvil: la hora fijada, que corre, más su desfase.
  await ctx.addInitScript(off=>{const D=Date;function F(...a){if(!new.target)return new D(D.now()+off).toString();return a.length===0?new D(D.now()+off):new D(...a);}F.prototype=D.prototype;F.now=()=>D.now()+off;F.parse=D.parse;F.UTC=D.UTC;window.Date=F;},reloj+(desfase[actor]||0));
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(actor+': '+e.message));
  await page.goto(baseURL+'/');
  await expect(page.locator('.botnav')).toBeVisible({timeout:20_000});
  await page.waitForFunction(()=>!document.getElementById('mc-load'),null,{timeout:30_000});
  await dismissNews(page);
  // Arranque asentado: leyó la nube y no tiene nada pendiente de subir.
  await expect.poll(()=>page.evaluate(()=>{const s=loadState();return s._stateSync&&s._stateSync.revision;}),{timeout:20_000}).toBe(nube.row.updated_at);
  return page;
}
 const saldo=(page,id)=>page.evaluate(id=>{const a=(loadState().accounts||[]).find(a=>a.id===id);return a&&a.value;},id);
 const cierres=page=>page.evaluate(()=>loadState().accountBalanceHistory['acc:x'].map(p=>[p.day,p.value]));
 async function corregirSaldo(page,id,teclas){
  await page.locator('.botnav-tab[data-tour="cartera"]').click();
  await page.locator('.page [data-account-id="'+id+'"]').click();
  const ficha=page.locator('.v4-sheet');
  await ficha.getByRole('button',{name:/Corregir saldo/i}).click();
  for(const n of teclas)await ficha.locator('.v4-keys button').filter({hasText:new RegExp('^'+n+'$')}).click();
  await page.locator('.v4-sheet-back').click({position:{x:10,y:10}});
  await expect(ficha).toHaveCount(0);
 }
 const cerrar=async()=>{
  const ev=JSON.stringify({nube:nube.row&&{updated_at:nube.row.updated_at,accounts:nube.row.data.accounts,historico:nube.row.data.accountBalanceHistory},requests,errors},null,2);await writeFile(info.outputPath('evidencia.json'),ev);await info.attach('dos-moviles-evidencia',{body:ev,contentType:'application/json'});
  for(const c of contexts)await c.close();
 };
 return {nube,requests,errors,movil,saldo,cierres,corregirSaldo,cerrar};
}

const MIN=60_000;
const CORTES={
 dia:{medianoche:'2026-12-10T23:00:00.000Z',dias:['2026-12-09','2026-12-10','2026-12-11']},
 mes:{medianoche:'2026-11-30T23:00:00.000Z',dias:['2026-11-29','2026-11-30','2026-12-01']},
 ano:{medianoche:'2026-12-31T23:00:00.000Z',dias:['2026-12-30','2026-12-31','2027-01-01']},
};
/* A corrige el saldo a 1.234 y B, después, a 5.678. `adelante` es quién está ya en el día nuevo. */
async function medianoche(browser,baseURL,info,{corte,adelante,vieja,version}){
 const {medianoche,dias:[antes,vispera,hoy]}=CORTES[corte],nuevos=['A','B'].filter(x=>x!==vieja);
 const h=await dosMoviles(browser,baseURL,info,{ahora:Date.parse(medianoche)-10*MIN,desfase:{[adelante]:15*MIN},vieja,version,
  historico:[{day:antes,value:900},{day:vispera,value:1000}]});
 try{
  const m={A:await h.movil('A')};
  // La 4.26.320 sube su copia diaria 4 s después de abrir. Si B leía la nube justo antes, su primera subida
  // chocaba con esa copia y gastaba el único reintento que se admite, sin que la medianoche tuviera que ver.
  if(vieja==='A')await expect.poll(()=>h.requests.some(r=>r.actor==='A'&&r.ok&&(r.cambia||[]).includes('lastBackup')),{timeout:15_000}).toBe(true);
  m.B=await h.movil('B');
  const dia=page=>page.evaluate(()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}).format(new Date()));
  for(const x of ['A','B']){
   expect(await dia(m[x])).toBe(x===adelante?hoy:vispera);
   await m[x].locator('.botnav-tab[data-tour="cartera"]').click();
  }
  await expect.poll(async()=>(await h.cierres(m[adelante])).some(p=>p[0]===hoy),{timeout:15_000}).toBe(true);
  const saldoNube=()=>h.nube.row.data.accounts.find(a=>a.id==='x').value;
  const subidas=()=>h.requests.filter(r=>r.table==='app_state'&&r.ok).length;
  // Solo con abrir los dos ya se respondían: el arranque también tiene que callarse.
  await m.A.waitForTimeout(6000);
  const arranque=subidas();
  await m.A.waitForTimeout(6000);
  expect(subidas()-arranque,'subidas al abrir, sin que nadie toque nada').toBe(0);
  expect(arranque).toBeLessThanOrEqual(4);
  await h.corregirSaldo(m.A,'x',['1','2','3','4']);
  await expect.poll(()=>h.saldo(m.B,'x'),{timeout:15_000}).toBe(1234);
  await h.corregirSaldo(m.B,'x',['5','6','7','8']);
  await expect.poll(saldoNube,{timeout:15_000}).toBe(5678);
  await expect.poll(()=>h.saldo(m.A,'x'),{timeout:15_000}).toBe(5678);
  // Lo que quede por responder sale enseguida (sondeo de 1,5 s y 1,2 s de espera al subir); luego, silencio.
  await m.A.waitForTimeout(6000);
  const asentado=subidas();
  await m.A.waitForTimeout(8000);
  expect(subidas()-asentado,'subidas sin que nadie toque nada').toBe(0);
  // Por corrección, la de quien corrige y, como mucho, la respuesta del otro; el viejo añade una más, la suya.
  expect(asentado-arranque).toBeLessThanOrEqual(vieja?6:4);
  expect([saldoNube(),await h.saldo(m.A,'x'),await h.saldo(m.B,'x')]).toEqual([5678,5678,5678]);
  // Ni días perdidos, ni repetidos, ni inventados; y la víspera se queda con lo que corrigió a mano quien seguía
  // en ella (A pone 1.234 y B 5.678), no con la cifra que el otro apuntó ya en el día nuevo.
  const bien=[[antes,900],[vispera,adelante==='B'?1234:5678],[hoy,5678]];
  for(const x of nuevos)expect(await h.cierres(m[x]),'histórico de '+x).toEqual(bien);
  if(!vieja)expect(h.nube.row.data.accountBalanceHistory['acc:x'].map(p=>[p.day,p.value])).toEqual(bien);
  // Un reintento es una subida que la nube rechaza porque el otro móvil subió antes: relee y repite.
  expect(h.requests.filter(r=>r.conflict).length).toBeLessThanOrEqual(1);
  expect(h.errors).toEqual([]);
  for(const x of ['A','B'])expect(await dia(m[x]),'la prueba no llegó a cruzar la medianoche').toBe(x===adelante?hoy:vispera);
 }finally{await h.cerrar();}
}

for(const caso of [
 {nombre:'B adelantado',corte:'dia',adelante:'B'},
 {nombre:'B atrasado',corte:'dia',adelante:'A'},
 {nombre:'cambio de mes, B adelantado',corte:'mes',adelante:'B'},
 {nombre:'cambio de mes, B atrasado',corte:'mes',adelante:'A'},
 {nombre:'cambio de año, B adelantado',corte:'ano',adelante:'B'},
 {nombre:'cambio de año, B atrasado',corte:'ano',adelante:'A'},
 {nombre:'el atrasado sigue en la 4.26.320',corte:'dia',adelante:'B',vieja:'A',version:'4.26.320'},
 {nombre:'el adelantado sigue en la 4.26.320',corte:'dia',adelante:'B',vieja:'B',version:'4.26.320'},
])test('medianoche entre los dos móviles: '+caso.nombre,async({browser,baseURL},info)=>{
 test.setTimeout(150_000);
 await medianoche(browser,baseURL,info,caso);
});
