import {test,expect} from "@playwright/test";
import {dismissNews} from "./fixtures.mjs";
import {writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
/* LO QUE GUARDA EL CALENDARIO DE SUSCRIPCIONES, CON UN MÓVIL SIN ACTUALIZAR (23/12/2026). El calendario apunta
 * en `subsDentro`, que la app publicada no conoce, qué es cada recibo confirmado (`fijo` y `tipo`), las que van
 * dentro de otro recibo y las que se dejaron pasar por distintas (`distinta`). Un móvil atrasado
 * las baja, las guarda y las vuelve a subir: si se las dejara por el camino, un recibo volvería a preguntarse
 * o una suscripción incluida desaparecería sin que nadie la quitara.
 * El móvil `B` es la app publicada de verdad, sacada de su commit: la beta 4.26.334 y la de producción, 4.26.330. La 4.26.341 sí
 * conoce `subsDentro`, pero no la pregunta contestada (`preg`) ni la que va dentro de otra suscripción (`va`).
 * `A` es la de este árbol. Lo nuevo se escribe en el disco de A y se recarga: aquí se prueba el viaje, no la pantalla.
 * Arnés: copia del de e2e/dos-moviles-medianoche.spec.mjs, sin relojes. */
const PUBLICADAS={'4.26.341':'957ccdaf926e54adb7b0563e8fb086cf1dee58a3','4.26.334':'3787de6484b49b28dc0ee4b77534b07bf41718f5','4.26.330':'ffed721008921b69897b0c7c2fe115302f948a81'};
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
function seed(ahora){return {fx:1,budget:500,monthStartNet:3000,
 accounts:[{id:'x',name:'Cuenta X',ent:'sabadell',value:1000,role:'diario',spendFrom:true}],
 investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],aportaciones:[],goals:[],shared:[],expenses:[],history:[],catOverrides:{},obAccounts:[],obLabels:{},verNotes:[],
 settings:{autoPrices:false,theme:'green',lang:'es',reservaRules:[]},onboarded:true,tourSeen:true,setupHint:false,_dataVer:6,_savedAt:ahora-600000,lastBackup:ahora,trAnchor:new Date(ahora).toISOString().slice(0,7),reservaLog:[],_historyOwner:owner};}

async function dosMoviles(browser,baseURL,info,{datos,version}){
 const vieja='B',ahora=Date.now();
 const nube={row:{user_id:owner,data:{...seed(ahora),...datos},updated_at:new Date(ahora-600000).toISOString()}};
 const requests=[],errors=[],contexts=[],sinRed=new Set();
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
 async function movil(actor,local){
  const ctx=await browser.newContext({viewport:{width:393,height:851},isMobile:true,hasTouch:true,timezoneId:'Europe/Madrid',serviceWorkers:'block'});contexts.push(ctx);
  await ctx.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===baseURL){
    if(actor!==vieja)return route.continue();
    const b=deLaVieja(version,url.pathname);
    return b?route.fulfill({status:200,contentType:TIPOS[url.pathname==='/'?'html':url.pathname.split('.').at(-1)]||'application/octet-stream',body:b}):route.fulfill({status:404,body:''});
   }
   if(sinRed.has(actor))return route.abort();
   if(url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/rest/v1/')){/* BD sin la 0035, como producción hoy: `datos_mi_dueno` no existe y la cartera es la propia (p2c). */if(url.pathname.startsWith('/rest/v1/rpc/'))return route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({code:'PGRST202',message:'Could not find the function'})});
    return answer(route,actor);}
   if(url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/functions/v1/'))return route.fulfill({status:200,contentType:'application/json',body:'{}'});
   return route.abort();});
  await ctx.addInitScript(({local,owner,PEEK_MS,PEEK_TEST_MS})=>{let lib,session={access_token:'synthetic-only',expires_at:4102444800,user:{id:owner}};
   Object.defineProperty(window,'supabase',{configurable:true,get:()=>lib,set:value=>{if(!value?.createClient){lib=value;return;}lib={...value,createClient:(url,key)=>{const c=value.createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});c.auth.getSession=async()=>({data:{session},error:null});c.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});return c;}};}});
   if(!localStorage.getItem('__dosMovilesSeed')){localStorage.setItem('micartera_v3',JSON.stringify(local));localStorage.setItem('__dosMovilesSeed','1');}
   // Lo que se edita «en este móvil» entra antes de arrancar: escrito con la app abierta lo pisaría su guardado al salir.
   const parche=localStorage.getItem('__parche');if(parche){localStorage.removeItem('__parche');const s=JSON.parse(localStorage.getItem('micartera_v3'));localStorage.setItem('micartera_v3',JSON.stringify({...s,...JSON.parse(parche),_savedAt:Date.now()}));}
   localStorage.setItem('_seenVersion','dev');['dash','metas','gastos','fijos','inv'].forEach(k=>localStorage.setItem('_coach_'+k,'1'));
   const timeout=window.setTimeout.bind(window);window.setTimeout=(fn,delay,...args)=>timeout(fn,delay===PEEK_MS?PEEK_TEST_MS:delay,...args);
  },{local:copy(local||nube.row.data),owner,PEEK_MS,PEEK_TEST_MS});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(actor+': '+e.message));
  await page.goto(baseURL+'/');
  await expect(page.locator('.botnav')).toBeVisible({timeout:20_000});
  await page.waitForFunction(()=>!document.getElementById('mc-load'),null,{timeout:30_000});
  await dismissNews(page);
  // Arranque asentado: leyó la nube y no tiene nada pendiente de subir.
  await expect.poll(()=>page.evaluate(()=>{const s=loadState();return s._stateSync&&s._stateSync.revision;}),{timeout:20_000}).toBe(nube.row.updated_at);
  return page;
}
 const abre=async page=>{await expect(page.locator('.botnav')).toBeVisible({timeout:20_000});await page.waitForFunction(()=>!document.getElementById('mc-load'),null,{timeout:30_000});await dismissNews(page);};
 const lee=page=>page.evaluate(()=>{const s=loadState();return {fixed:s.fixed,subsDentro:s.subsDentro,subsBaja:s.subsBaja,subsDismissed:s.subsDismissed};});
 async function guarda(page,parche){
  await page.evaluate(p=>localStorage.setItem('__parche',JSON.stringify(p)),parche);
  await page.reload();await abre(page);
 }
 const saldo=(page,id)=>page.evaluate(id=>{const a=(loadState().accounts||[]).find(a=>a.id===id);return a&&a.value;},id);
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
  const ev=JSON.stringify({nube:nube.row&&{updated_at:nube.row.updated_at,accounts:nube.row.data.accounts,fixed:nube.row.data.fixed,subsDentro:nube.row.data.subsDentro},requests,errors},null,2);await writeFile(info.outputPath('evidencia.json'),ev);await info.attach('dos-moviles-evidencia',{body:ev,contentType:'application/json'});
  for(const c of contexts)await c.close();
 };
 return {sinRed,nube,requests,errors,movil,saldo,lee,guarda,corregirSaldo,cerrar};
}

// Todo inventado. El móvil es un recibo; dentro lleva dos suscripciones, y una se paga además suelta a propósito.
const MOVIL={id:'r-movil',name:'Fibra Ejemplo',amount:45,freq:'mes',day:5,account:'sabadell',category:'telefonia'};
const LUZ={id:'r-luz',name:'Luz Ejemplo',amount:60,freq:'mes',day:31,account:'sabadell',category:'luz'};
const MUSICA={id:'s-musica',name:'Musica Ejemplo',amount:10.99,freq:'mes',day:12,account:'sabadell',category:'suscripciones'};
const TIPO=(id,fijo,tipo,en)=>({id,fijo,tipo,en});
const DENTRO=[{id:'d-series',nombre:'Series Ejemplo',category:'suscripciones',recibo:'r-movil'},{id:'d-nube',nombre:'Nube Ejemplo',category:'suscripciones',recibo:'r-movil',distinta:true},
 TIPO('t-movil','r-movil','recibo',1764547200000),TIPO('t-musica','s-musica','sub',1764547200000),
 {id:'p-movil',preg:'r-movil',en:1764547200000},{id:'d-cine',nombre:'Cine Ejemplo',category:'suscripciones',recibo:'r-movil',va:{ref:'d:d-series',r:'r-movil'},en:1764547200000},
 // El móvil que solo se ve en el banco: la incluida va sin recibo, por la clave de su cobro, y la respuesta también.
 {id:'d-banco',nombre:'Deporte Ejemplo',category:'suscripciones',va:{ref:'linea ejemplo#2500'},en:1764547200000},{id:'p-banco',preg:'linea ejemplo#2500',en:1764547200000}];
const DECIDIDO={fixed:[MOVIL,LUZ,MUSICA],subsDentro:DENTRO,subsBaja:{gimnasio:1764547200000},subsDismissed:['parking ejemplo']};
const porId=xs=>copy(xs||[]).sort((a,b)=>a.id<b.id?-1:1);
const guardado=d=>({recibos:porId(d.fixed).map(f=>f.id),dentro:porId(d.subsDentro),baja:d.subsBaja,no:d.subsDismissed});
const ENTERO=guardado(DECIDIDO);

for(const version of Object.keys(PUBLICADAS)){
 const prueba=(nombre,datos,cuerpo)=>test('suscripciones con un móvil en la '+version+': '+nombre,async({browser,baseURL},info)=>{
  test.setTimeout(120_000);
  const h=await dosMoviles(browser,baseURL,info,{datos,version});
  h.nubeGuarda=()=>guardado(h.nube.row.data);
  h.subidas=x=>h.requests.filter(r=>r.actor===x&&r.table==='app_state'&&r.ok).length;
  h.iguales=async(paginas,bien,msg)=>{for(const p of paginas)await expect.poll(async()=>guardado(await h.lee(p)),{timeout:15_000,message:msg}).toEqual(bien);await expect.poll(h.nubeGuarda,{timeout:15_000,message:msg+' (nube)'}).toEqual(bien);};
  try{await cuerpo(h);expect(h.errors).toEqual([]);}finally{await h.cerrar();}
 });
 const SIN={fixed:[MOVIL,LUZ,MUSICA]};

 prueba('las baja, corrige un saldo y las vuelve a subir enteras',SIN,async h=>{
  const A=await h.movil('A'),B=await h.movil('B');
  await h.guarda(A,DECIDIDO);
  await h.iguales([A,B],ENTERO,'lo decidido llega al atrasado');
  const antes=h.subidas('B');
  await h.corregirSaldo(B,'x',['1','2','3','4']);
  await expect.poll(()=>h.nube.row.data.accounts[0].value,{timeout:15_000}).toBe(1234);
  expect(h.subidas('B')).toBeGreaterThan(antes);
  await expect.poll(()=>h.saldo(A,'x'),{timeout:15_000}).toBe(1234);
  await h.iguales([A,B],ENTERO,'después de que suba el atrasado');
  // Y al reabrirse: lo que vuelve a leer de su disco y vuelve a guardar.
  await h.guarda(B,{budget:640});
  await expect.poll(()=>h.nube.row.data.budget,{timeout:15_000}).toBe(640);
  await h.iguales([A,B],ENTERO,'después de reabrir el atrasado');
 });

 prueba('los dos guardan a la vez, y el atrasado sube el último',SIN,async h=>{
  const A=await h.movil('A'),B=await h.movil('B');
  // B edita sin haber visto lo de A: su importe y lo de A tienen que quedar los dos.
  await Promise.all([h.guarda(A,DECIDIDO),h.guarda(B,{budget:700,fixed:[{...MOVIL,amount:47.5},LUZ,MUSICA]})]);
  await expect.poll(()=>[h.nube.row.data.budget,h.nube.row.data.fixed.find(f=>f.id==='r-movil').amount],{timeout:20_000}).toEqual([700,47.5]);
  await h.iguales([A,B],ENTERO,'las dos ediciones conviven');
 });

 prueba('lo que se quita no vuelve cuando guarda el atrasado',DECIDIDO,async h=>{
  const A=await h.movil('A'),B=await h.movil('B');
  const quedan=[DENTRO[0],DENTRO[2],TIPO('t-musica-2','s-musica','recibo',1764547300000)],bien={...ENTERO,dentro:porId(quedan)};
  await Promise.all([h.guarda(A,{subsDentro:quedan}),h.guarda(B,{budget:710})]);
  await expect.poll(()=>h.nube.row.data.budget,{timeout:20_000}).toBe(710);
  await h.iguales([A,B],bien,'lo quitado se queda quitado');
 });

 prueba('un móvil atrasado que entra por primera vez',DECIDIDO,async h=>{
  const B=await h.movil('B'),A=await h.movil('A');
  await h.guarda(B,{budget:720});
  await expect.poll(()=>h.nube.row.data.budget,{timeout:20_000}).toBe(720);
  await h.iguales([A,B],ENTERO,'el recién llegado no quita nada');
 });

 // El atrasado se queda sin red, edita después que nadie y vuelve: su guardado es el más nuevo y no vio lo decidido.
 prueba('el atrasado vuelve de estar sin red con el guardado más nuevo',SIN,async h=>{
  const A=await h.movil('A'),B=await h.movil('B');
  h.sinRed.add('B');
  await h.guarda(A,DECIDIDO);
  await expect.poll(h.nubeGuarda,{timeout:15_000}).toEqual(ENTERO);
  await h.guarda(B,{budget:730,fixed:[{...MOVIL,amount:47.5},LUZ,MUSICA]});
  expect(guardado(await h.lee(B)).dentro).toEqual([]);
  expect(h.nube.row.data.budget).toBe(500);
  h.sinRed.delete('B');
  await h.guarda(B,{});
  await expect.poll(()=>[h.nube.row.data.budget,h.nube.row.data.fixed.find(f=>f.id==='r-movil').amount],{timeout:20_000}).toEqual([730,47.5]);
  await h.iguales([A,B],ENTERO,'el que vuelve no se lleva lo decidido');
 });
}
