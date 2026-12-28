import {test,expect} from '@playwright/test';
import {dismissNews,ponValorBien,gastosAbreGasto,padTeclea} from './fixtures.mjs';
import {nubeFalsa} from './helpers/nube-falsa.mjs';
import {UNO,alta,cierraAvisos,entrar,idDe,lista,pestana,recarga} from './helpers/sesion.mjs';
import {writeFile} from 'node:fs/promises';
/* DOS MÓVILES, MISMA CUENTA (03/12/2026). Antes B no veía lo que cambiaba A hasta reiniciar la app:
 * al volver a primer plano solo se releían los gastos. Ahora, con la app visible, B mira cada poco
 * SOLO la revisión de `app_state` (`peekStateRevision`) y, si es otra, hace el `syncFromCloud` de
 * siempre (que ya fusiona a tres vías).
 * Arnés: el de e2e/fin04-first-pull.spec.mjs. App y SDK reales; solo auth y transporte son
 * sintéticos. UNA nube en memoria compartida por los dos contextos, con el CAS por `updated_at`
 * de la real (PATCH ... eq(updated_at) y 0 filas = conflicto). El sondeo de 45 s se acorta a
 * 1,5 s envolviendo setTimeout en el contexto de prueba, como fin04 hace con el debounce de 1,2 s. */
const owner='22222222-2222-4222-8222-222222222222';
const PEEK_MS=45000,PEEK_TEST_MS=1500;
const copy=x=>JSON.parse(JSON.stringify(x));
function seed(){const now=new Date();return {fx:1,budget:500,monthStartNet:3000,
 accounts:[{id:'x',name:'Cuenta X',ent:'sabadell',value:1000,role:'diario',spendFrom:true}],
 investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],aportaciones:[],goals:[],shared:[],expenses:[],history:[],catOverrides:{},obAccounts:[],obLabels:{},verNotes:[],
 settings:{autoPrices:false,theme:'green',lang:'es',reservaRules:[]},onboarded:true,tourSeen:true,setupHint:false,_dataVer:6,_savedAt:Date.now()-600000,lastBackup:Date.now(),trAnchor:now.toISOString().slice(0,7),reservaLog:[],_historyOwner:owner};}

async function dosMoviles(browser,baseURL,info){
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



test('(a) A cambia un saldo y B, visible, lo ve sin recargar',async({browser,baseURL},info)=>{
 const h=await dosMoviles(browser,baseURL,info);
 try{
  const A=await h.movil('A'),B=await h.movil('B');
  await h.corregirSaldo(A,'x',['1','2','3','4']);
  await expect.poll(()=>h.nube.row.data.accounts.find(a=>a.id==='x').value,{timeout:15_000}).toBe(1234);
  await expect.poll(()=>h.saldo(B,'x'),{timeout:15_000}).toBe(1234);
  await B.locator('.botnav-tab[data-tour="cartera"]').click();
  await expect(B.locator('.page [data-account-id="x"]')).toContainText(/1.?234/);
  expect(await h.sinRecargar(B)).toBe(true);
  // Bajar lo de otro no es un conflicto: ningún PATCH de B rechazado.
  expect(h.requests.filter(r=>r.actor==='B'&&r.conflict)).toHaveLength(0);
  expect(h.errors).toEqual([]);
 }finally{await h.cerrar();}
});

test('(b) B estaba en segundo plano: al volver lo ve',async({browser,baseURL},info)=>{
 const h=await dosMoviles(browser,baseURL,info);
 try{
  const A=await h.movil('A'),B=await h.movil('B');
  await B.evaluate(()=>window.__ponVis('hidden'));
  const antes=h.requests.filter(r=>r.actor==='B'&&r.table==='app_state').length;
  await h.corregirSaldo(A,'x',['7','7']);
  await expect.poll(()=>h.nube.row.data.accounts.find(a=>a.id==='x').value,{timeout:15_000}).toBe(77);
  await B.waitForTimeout(PEEK_TEST_MS*3);
  // Oculta no mira la nube: ni sondeo ni lectura.
  expect(h.requests.filter(r=>r.actor==='B'&&r.table==='app_state').length).toBe(antes);
  expect(await h.saldo(B,'x')).toBe(1000);
  await B.evaluate(()=>window.__ponVis('visible'));
  await expect.poll(()=>h.saldo(B,'x'),{timeout:5_000}).toBe(77);
  expect(await h.sinRecargar(B)).toBe(true);
  expect(h.errors).toEqual([]);
 }finally{await h.cerrar();}
});

test('(c) A cambia X y B, sin haber bajado, añade Y: los dos y la nube acaban con X nuevo e Y',async({browser,baseURL},info)=>{
 const h=await dosMoviles(browser,baseURL,info);
 try{
  const A=await h.movil('A'),B=await h.movil('B');
  // La red de B no contesta el sondeo: B no puede enterarse de lo de A antes de subir lo suyo.
  h.holdPeek.B=true;
  await h.corregirSaldo(A,'x',['5','5','5']);
  await expect.poll(()=>h.nube.row.data.accounts.find(a=>a.id==='x').value,{timeout:15_000}).toBe(555);
  expect(await h.saldo(B,'x')).toBe(1000);
  // Y es un bien: en la app no hay alta manual de cuentas (llegan del banco). Va por la misma
  // fusión por id que las cuentas.
  const hoja=await h.abrirAltaBien(B,'Bien Y');
  await ponValorBien(hoja,'250');
  await hoja.getByRole('button',{name:'Guardar',exact:true}).click();
  await expect(hoja).toHaveCount(0);
  // La subida de B choca con la revisión de A, relee, fusiona y vuelve a subir.
  await expect.poll(()=>h.requests.some(r=>r.actor==='B'&&r.conflict),{timeout:15_000}).toBe(true);
  await expect.poll(()=>(h.nube.row.data.assets||[]).map(a=>a.name),{timeout:30_000}).toEqual(['Bien Y']);
  expect(h.nube.row.data.accounts.find(a=>a.id==='x').value).toBe(555);
  await expect.poll(()=>h.saldo(B,'x'),{timeout:10_000}).toBe(555);
  await expect.poll(()=>h.bienes(B)).toEqual(['Bien Y']);
  await expect.poll(()=>h.bienes(A),{timeout:15_000}).toEqual(['Bien Y']);
  expect(await h.saldo(A,'x')).toBe(555);
  h.holdPeek.B=false;
  // Convergen y se quedan quietos: nada vuelve a escribir por rebote.
  await A.waitForTimeout(PEEK_TEST_MS*3);
  const rev=h.nube.row.updated_at;await A.waitForTimeout(PEEK_TEST_MS*3);
  expect(h.nube.row.updated_at).toBe(rev);
  expect(h.nube.row.data.accounts.find(a=>a.id==='x').value).toBe(555);
  expect(h.nube.row.data.assets.map(a=>a.name)).toEqual(['Bien Y']);
  expect(await h.sinRecargar(A)).toBe(true);expect(await h.sinRecargar(B)).toBe(true);
  expect(h.errors).toEqual([]);
 }finally{await h.cerrar();}
});

test('(d) revisión igual: solo el sondeo, cero lecturas completas y cero escrituras',async({browser,baseURL},info)=>{
 const h=await dosMoviles(browser,baseURL,info);
 try{
  const A=await h.movil('A'),B=await h.movil('B');
  await B.waitForTimeout(PEEK_TEST_MS*2);
  const desde=Date.now();
  await B.waitForTimeout(PEEK_TEST_MS*4);
  const ventana=h.requests.filter(r=>r.at>=desde&&r.table==='app_state');
  expect(ventana.filter(r=>r.actor==='B'&&h.esPeek(r)).length).toBeGreaterThanOrEqual(2);
  expect(ventana.filter(h.esCompleto)).toHaveLength(0);
  expect(ventana.filter(r=>r.method!=='GET')).toHaveLength(0);
  expect(h.errors).toEqual([]);
 }finally{await h.cerrar();}
});

test('(e) una bajada del sondeo no cierra ni vacía un formulario abierto',async({browser,baseURL},info)=>{
 const h=await dosMoviles(browser,baseURL,info);
 try{
  const A=await h.movil('A'),B=await h.movil('B');
  const hoja=await h.abrirAltaBien(B,'Escribiendo');
  await h.corregirSaldo(A,'x',['9','9']);
  await expect.poll(()=>h.saldo(B,'x'),{timeout:15_000}).toBe(99);
  await expect(hoja).toBeVisible();
  await expect(hoja.getByLabel('Nombre del bien')).toHaveValue('Escribiendo');
  // Sin aviso de conflicto: lo de A llegó por el sondeo, no por un choque al subir.
  expect(h.requests.filter(r=>r.actor==='B'&&r.conflict)).toHaveLength(0);
  expect(h.errors).toEqual([]);
 }finally{await h.cerrar();}
});

/* 26/12/2026: B recargaba entre la fila corregida y el estado que retira la vieja, y enseñaba los dos importes, sumados, hasta el
 * sondeo de los 45 s. Aquí ese hueco no se espera a que salga: el estado de A se RETIENE hasta que B ha leído. El sondeo va a su
 * paso real: acortado, como en las de arriba, esta prueba pasaba también con el fallo. */
test('(f) A corrige el importe de un gasto y B lee a medias: los dos importes no se quedan hasta el sondeo',async({browser,baseURL})=>{
 test.setTimeout(180_000);
 const MOVIL={baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',locale:'es-ES'};
 const id='00000000-0000-4000-8000-00000000b001',ctxs=[];
 const vivos=page=>page.evaluate(()=>{const s=loadState(),del=expenseDeletedSet(s);return s.expenses.filter(e=>e.merchant==='Panaderia'&&!expenseIsTombstoned(e,del)).map(e=>e.amount).sort((a,b)=>a-b);});
 try{
  const ca=await browser.newContext(MOVIL);ctxs.push(ca);const nube=await nubeFalsa(ca),A=await ca.newPage();
  await alta(A,UNO);
  await expect.poll(()=>(nube.tablas.app_state||[]).length).toBe(1);
  nube.tablas.expenses=[{id,user_id:idDe(nube,UNO),fecha:new Date(Date.now()-60000).toISOString(),importe:10,comercio:'Panaderia',cat:'salud',source:'manual',no_card:false,created_at:new Date(Date.now()-3600000).toISOString()}];
  await recarga(A);
  await expect.poll(()=>vivos(A),{timeout:20_000}).toEqual([10]);
  const cb=await browser.newContext(MOVIL);ctxs.push(cb);await nubeFalsa(cb,nube);const B=await cb.newPage();
  await B.goto('/');await lista(B);await entrar(B,UNO);
  await expect.poll(()=>vivos(B),{timeout:20_000}).toEqual([10]);
  let suelta;const retenido=new Promise(r=>{suelta=r;});
  await ca.route(/rest\/v1\/app_state/,async route=>{if(route.request().method()==='PATCH')await retenido;await route.fallback();});
  const hoja=A.locator('.v4-exp-sheet');
  await cierraAvisos(A);await pestana(A,'gastos');await gastosAbreGasto(A,'Panaderia');
  await hoja.locator('.v4-ficha-amount').click();
  for(let n=0;n<5;n++)await hoja.locator('.v4-keys button').nth(11).click();
  await padTeclea(hoja,'12');
  await hoja.locator('.v4-ficha-done').click();await expect(hoja).toHaveCount(0);
  await expect.poll(()=>nube.tablas.expenses.map(r=>Number(r.importe)),{timeout:20_000}).toEqual([12]);
  await B.reload();await lista(B);
  // Mientras no se sabe cuál vale no se tira ninguna: B enseña las dos.
  await expect.poll(()=>vivos(B),{timeout:20_000}).toEqual([10,12]);
  suelta();
  await expect.poll(()=>vivos(B),{timeout:15_000}).toEqual([12]);
  await expect.poll(()=>vivos(A)).toEqual([12]);
 }finally{for(const c of ctxs)await c.close();}
});
