import {test,expect} from '@playwright/test';
import {dismissNews} from './fixtures.mjs';
/* CAMBIAR EL LÍMITE Y ESCONDER LA APP (23/12/2026, #1106). La subida esperaba 1,2 s y, si fallaba por red,
 * nadie la repetía: el widget ya tenía el límite nuevo y la nube el viejo, así que el móvil descartaba la
 * foto del servidor. Una nube en memoria con el CAS por `updated_at` de la real, y la red de cada móvil se
 * corta, se retiene o rechaza por separado. `congela` imita a Android con la app escondida: los relojes de
 * la página no corren hasta volver. Los números son los casos de la tabla cerrada. */
const UNO='22222222-2222-4222-8222-222222222222',DOS='33333333-3333-4333-8333-333333333333';
const PEEK_MS=45000,PEEK_TEST_MS=1500;
const copy=x=>JSON.parse(JSON.stringify(x));
const espera=ms=>new Promise(r=>setTimeout(r,ms));
test.describe.configure({timeout:120_000});
test.describe.configure({mode:'parallel'});
function seed(owner){const now=new Date();return {fx:1,budget:500,monthStartNet:3000,
 accounts:[{id:'x',name:'Cuenta X',ent:'sabadell',value:1000,role:'diario',spendFrom:true}],
 investments:[],assets:[],debts:[],fixed:[],flows:[],oneoffs:[],aportaciones:[],goals:[],shared:[],expenses:[],history:[],catOverrides:{},obAccounts:[],obLabels:{},verNotes:[],
 settings:{autoPrices:false,theme:'green',lang:'es',reservaRules:[],budgetCycle:false},onboarded:true,tourSeen:true,setupHint:false,_dataVer:6,_savedAt:Date.now()-600000,lastBackup:Date.now(),trAnchor:now.toISOString().slice(0,7),reservaLog:[],_historyOwner:owner};}

async function monta(browser,baseURL,opciones={}){
 const nube={filas:{[UNO]:{user_id:UNO,data:seed(UNO),updated_at:'2026-12-03T09:00:00.000Z'}}};
 // Por móvil: '' normal, 'corte' sin red, 'rechazo' (42501), 'retiene' las escrituras hasta `suelta` o 'sinacuse' (llega y se pierde la respuesta).
 const red={A:'',B:''},lectura={A:'',B:''},avion={A:false,B:false},peticiones=[],errores=[],contextos=[],retenidas=[];
 async function contesta(route,actor){
  const req=route.request(),url=new URL(req.url()),method=req.method(),table=url.pathname.split('/').at(-1),body=req.postData()?req.postDataJSON():null;
  const e={actor,table,method,select:url.searchParams.get('select'),at:Date.now()};peticiones.push(e);
  if(body&&body.data){e.dueno=body.user_id;e.budget=body.data.budget;}
  if(red[actor]==='corte'){e.corte=true;return route.abort('internetdisconnected');}
  if(table!=='app_state')return route.fulfill({status:200,contentType:'application/json',body:'[]'});
  if(method==='GET'){
   if(lectura[actor]==='retiene')await new Promise(r=>retenidas.push(r));
   const id=(url.searchParams.get('user_id')||'').replace('eq.',''),f=nube.filas[id];
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(f?[Object.fromEntries((e.select||'').split(',').map(k=>[k,copy(f[k])]))]:[])}).catch(()=>{});
  }
  if(red[actor]==='rechazo'){e.rechazo=true;return route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({code:'42501',message:'Synthetic permission denied'})});}
  if(red[actor]==='retiene')await new Promise(r=>retenidas.push(r));
  let data=[],status=200;
  if(method==='POST'){if(nube.filas[body.user_id]){status=409;data={code:'23505',message:'Synthetic unique user_id'};}else{nube.filas[body.user_id]=copy(body);data=[{updated_at:body.updated_at}];}}
  else{const f=nube.filas[body.user_id];
   if(f&&url.searchParams.get('updated_at')==='eq.'+f.updated_at){nube.filas[body.user_id]=copy(body);data=[{updated_at:body.updated_at}];e.ok=true;}
   else e.conflicto=true;}
  if(red[actor]==='sinacuse'){e.sinacuse=true;return route.abort('connectionreset').catch(()=>{});}
  return route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)}).catch(()=>{});
 }
 async function contexto(actor){
  const ctx=await browser.newContext({viewport:{width:393,height:851},isMobile:true,hasTouch:true,timezoneId:'Europe/Madrid',serviceWorkers:'block'});contextos.push(ctx);
  await ctx.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===baseURL)return avion[actor]?route.abort('internetdisconnected'):route.continue();
   if(url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/rest/v1/')){
    if(url.pathname.startsWith('/rest/v1/rpc/'))return red[actor]==='corte'?route.abort('internetdisconnected'):route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({code:'PGRST202',message:'Could not find the function'})});
    return contesta(route,actor);}
   if(url.hostname.endsWith('.supabase.co')&&url.pathname.startsWith('/functions/v1/')&&red[actor]!=='corte')return route.fulfill({status:200,contentType:'application/json',body:'{}'});
   return route.abort();});
  await ctx.addInitScript(({local,owner,PEEK_MS,PEEK_TEST_MS,capacitor})=>{
   const sesion=id=>({access_token:'synthetic-only',expires_at:4102444800,user:{id}});
   let lib,session=sesion(sessionStorage.getItem('__uid')||owner),avisa=[];
   Object.defineProperty(window,'supabase',{configurable:true,get:()=>lib,set:value=>{if(!value?.createClient){lib=value;return;}lib={...value,createClient:(url,key,o)=>{const c=value.createClient(url,key,{global:o&&o.global,auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});c.auth.getSession=async()=>({data:{session},error:null});c.auth.onAuthStateChange=cb=>{avisa.push(cb);return {data:{subscription:{unsubscribe(){}}}};};return c;}};}});
   window.__entra=id=>{session=id?sesion(id):null;if(id)sessionStorage.setItem('__uid',id);avisa.forEach(cb=>cb(id?'SIGNED_IN':'SIGNED_OUT',session));};
   if(!localStorage.getItem('__seed')){localStorage.setItem('micartera_v3',JSON.stringify(local));localStorage.setItem('__seed','1');}
   localStorage.setItem('_seenVersion','dev');['dash','metas','gastos','fijos','inv'].forEach(k=>localStorage.setItem('_coach_'+k,'1'));
   const timeout=window.setTimeout.bind(window),dormidos=[];let helado=false;
   window.setTimeout=(fn,ms,...a)=>timeout(()=>{if(typeof fn!=='function')return;helado?dormidos.push(()=>fn(...a)):fn(...a);},ms===PEEK_MS?PEEK_TEST_MS:ms);
   window.__congela=v=>{helado=v;if(!v)dormidos.splice(0).forEach(f=>f());};
   let vis='visible';Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>vis});Object.defineProperty(document,'hidden',{configurable:true,get:()=>vis!=='visible'});
   window.__ponVis=v=>{vis=v;document.dispatchEvent(new Event('visibilitychange'));};
   if(capacitor){const oyentes=[];window.__app=isActive=>oyentes.forEach(cb=>cb({isActive}));
    window.Capacitor={isNativePlatform:()=>false,getPlatform:()=>'web',Plugins:{App:{addListener:(n,cb)=>{if(n==='appStateChange')oyentes.push(cb);return Promise.resolve({remove(){}});}}}};}
  },{local:seed(UNO),owner:UNO,PEEK_MS,PEEK_TEST_MS,capacitor:!!opciones.capacitor});
  return ctx;
 }
 async function abre(ctx,actor,asentada=true){
  const page=await ctx.newPage();page.on('pageerror',e=>errores.push(actor+': '+e.message));
  await page.goto(baseURL+'/');
  await expect(page.locator('.botnav')).toBeVisible({timeout:20_000});
  await page.waitForFunction(()=>!document.getElementById('mc-load'),null,{timeout:30_000});
  await dismissNews(page);
  if(asentada){
   await expect.poll(()=>page.evaluate(()=>{const s=loadState();return s._stateSync&&s._stateSync.revision;}),{timeout:20_000}).toBe(nube.filas[UNO].updated_at);
   // El arranque sube lo suyo, y tarda lo que tarde: sin esperar a que calle, esa subida se confundía con la del límite.
   const t0=Date.now();
   await expect.poll(()=>Date.now()-Math.max(t0,...peticiones.filter(p=>p.actor===actor&&p.method!=='GET').map(p=>p.at)),{timeout:30_000}).toBeGreaterThan(3000);
  }
  return page;
 }
 const movil=async actor=>abre(await contexto(actor),actor);
 const subidas=(actor='A')=>peticiones.filter(p=>p.actor===actor&&p.table==='app_state'&&p.method!=='GET');
 return {nube,red,lectura,avion,peticiones,errores,contexto,abre,movil,subidas,
  suelta:()=>retenidas.splice(0).forEach(r=>r()),
  limite:(id=UNO)=>nube.filas[id]&&nube.filas[id].data.budget,
  cierra:async()=>{retenidas.splice(0).forEach(r=>r());for(const c of contextos)await c.close();}};
}
const local=page=>page.evaluate(()=>loadState().budget);
// Un toque de «+» son 50 más. Vuelve en cuanto la hoja ha guardado, sin esperar a que baje.
async function subeLimite(page,toques=1){
 await page.locator('.botnav-tab[data-tour="inicio"]').click();
 await page.locator('.v4-budget').first().click();
 const hoja=page.locator('.v4-budget-sheet');await expect(hoja).toBeVisible();
 for(let i=0;i<toques;i++)await hoja.getByRole('button',{name:'+',exact:true}).click();
 await hoja.locator('.v4-cta').click();
}
// Playwright no puede esperar una promesa de la página: si Chromium la recoge de memoria antes de contestar
// («Promise was collected»), lo cuenta como una navegación que no hubo, 37 de 340 veces en 4a (#1106).
// Aquí la página deja una marca y se mira después.
async function enPagina(page,fn,arg){
 await page.evaluate(()=>{window.__hecho=0;});
 await page.evaluate(fn,arg);
 await page.waitForFunction(()=>window.__hecho>0);
 return page.evaluate(()=>window.__hecho);   // la hora de la página, sin lo que tarde Playwright en enterarse
}
// Guardar y esconder en el mismo turno de la página: sin los milisegundos de Playwright por medio.
async function subeLimiteYEsconde(page,{congela=true,como='vis'}={}){
 await page.locator('.v4-budget').first().click();
 const hoja=page.locator('.v4-budget-sheet');await expect(hoja).toBeVisible();
 await hoja.getByRole('button',{name:'+',exact:true}).click();
 return enPagina(page,({congela,como})=>{
  document.querySelector('.v4-budget-sheet .v4-cta').click();
  requestAnimationFrame(()=>{
   if(congela)window.__congela(true);
   como==='app'?window.__app(false):window.__ponVis('hidden');
   window.__hecho=Date.now();
  });
 },{congela,como});
}
// Un solo gesto de Android llega por tres avisos: Capacitor, visibilitychange y pagehide.
const gesto=(page,veces,pausa=100)=>enPagina(page,({veces,pausa})=>{let i=0;
 const fuera=()=>{if(i++>=veces){window.__hecho=Date.now();return;}window.__app?.(false);window.__ponVis('hidden');window.dispatchEvent(new Event('pagehide'));setTimeout(dentro,pausa);};
 const dentro=()=>{window.__app?.(true);window.__ponVis('visible');setTimeout(fuera,pausa);};
 fuera();},{veces,pausa});
// Matar la app: `close` sí avisa con `pagehide`, y la subida que lanza ahí salía ya sin la red simulada, a la nube de verdad.
const mata=async page=>{await page.evaluate(()=>{window.fetch=()=>new Promise(()=>{});});await page.close();};
const vuelve=page=>page.evaluate(()=>{window.__congela(false);window.__ponVis('visible');});
const con=(titulo,cuerpo,opciones)=>test(titulo,async({browser,baseURL})=>{
 const h=await monta(browser,baseURL,opciones);
 try{await cuerpo(h);expect(h.errores).toEqual([]);}finally{await h.cierra();}
});

con('1. cambiar el límite y esconder la app: la nube lo sabe al momento, con una sola subida',async h=>{
 const A=await h.movil('A'),antes=h.subidas().length;
 const t0=await subeLimiteYEsconde(A);
 await expect.poll(()=>h.limite(),{timeout:1_000,intervals:[25]}).toBe(550);
 console.log('  la nube lo sabe a los '+(h.subidas().at(-1).at-t0)+' ms de esconder');
 await vuelve(A);await espera(3000);
 expect(h.subidas().length-antes).toBe(1);
 expect(await local(A)).toBe(550);
});

con('1. también cuando Android solo avisa por Capacitor',async h=>{
 const A=await h.movil('A'),antes=h.subidas().length;
 await subeLimiteYEsconde(A,{como:'app'});
 await expect.poll(()=>h.limite(),{timeout:1_000,intervals:[25]}).toBe(550);
 await A.evaluate(()=>{window.__congela(false);window.__app(true);});await espera(3000);
 expect(h.subidas().length-antes).toBe(1);
},{capacitor:true});

con('2a. la red cae sin que el aparato lo diga: al volver, sube sola y sin tocar nada',async h=>{
 const A=await h.movil('A');h.red.A='corte';
 await subeLimite(A);
 await expect.poll(()=>h.subidas().filter(p=>p.corte&&p.budget===550).length,{timeout:5_000}).toBe(1);
 h.red.A='';
 await expect.poll(()=>h.limite(),{timeout:12_000}).toBe(550);
 const n=h.subidas().length;await espera(6000);
 expect(h.subidas().length).toBe(n);
});

con('2a. con la red caída un rato, los intentos se espacian',async h=>{
 const A=await h.movil('A');h.red.A='corte';
 await subeLimite(A);await espera(25_000);
 const veces=h.subidas().filter(p=>p.corte).map(p=>p.at),huecos=veces.slice(1).map((x,i)=>x-veces[i]);
 expect(veces.length).toBeGreaterThanOrEqual(3);expect(veces.length).toBeLessThanOrEqual(4);
 huecos.slice(1).forEach((x,i)=>expect(x).toBeGreaterThan(huecos[i]*1.5));
 h.red.A='';await A.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect.poll(()=>h.limite(),{timeout:4_000}).toBe(550);
});

con('2b. modo avión: al volver la red, llega',async h=>{
 const A=await h.movil('A');h.red.A='corte';h.avion.A=true;   // aquí ni la propia web responde: `redViva` lo nota
 await A.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});window.dispatchEvent(new Event('offline'));});
 await subeLimite(A);await espera(3000);
 h.red.A='';h.avion.A=false;
 await A.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});window.dispatchEvent(new Event('online'));});
 await expect.poll(()=>h.limite(),{timeout:8_000}).toBe(550);
 expect(h.subidas().filter(p=>p.conflicto)).toHaveLength(0);
});

con('2c. falla la subida y se esconde: al volver llega sola, a su hora',async h=>{
 const A=await h.movil('A');h.red.A='corte';
 await subeLimite(A);
 await expect.poll(()=>h.subidas().filter(p=>p.corte&&p.budget===550).length,{timeout:5_000}).toBe(1);
 await A.evaluate(()=>{window.__congela(true);window.__ponVis('hidden');});
 await espera(1000);h.red.A='';await espera(1000);   // lo que se intente al esconder también se corta
 expect(h.limite()).toBe(500);
 await A.evaluate(()=>{window.__congela(false);window.__ponVis('visible');});
 await expect.poll(()=>h.limite(),{timeout:6_000}).toBe(550);
});

con('2d. sin red, diez idas y vueltas en 2 s no añaden ni un intento; la red vuelve sin avisar y sube a su hora',async h=>{
 const A=await h.movil('A');h.red.A='corte';
 await subeLimite(A);
 await expect.poll(()=>h.subidas().filter(p=>p.corte&&p.budget===550).length,{timeout:5_000}).toBe(1);
 const n=h.subidas().length;await gesto(A,10);
 expect(h.subidas().length).toBe(n);
 h.red.A='';
 await expect.poll(()=>h.limite(),{timeout:12_000}).toBe(550);
 await espera(6000);expect(h.subidas().length).toBe(n+1);
},{capacitor:true});

con('2e. otro límite mientras espera, y esconder: sube el último, una vez',async h=>{
 const A=await h.movil('A');h.red.A='corte';
 await subeLimite(A);
 await expect.poll(()=>h.subidas().filter(p=>p.corte&&p.budget===550).length,{timeout:5_000}).toBe(1);
 await expect(A.locator('.v4-budget-sheet')).toHaveCount(0);
 h.red.A='';const n=h.subidas().length;
 await subeLimiteYEsconde(A);
 await expect.poll(()=>h.limite(),{timeout:1_000,intervals:[25]}).toBe(600);
 await vuelve(A);await espera(8000);
 expect(h.subidas().length).toBe(n+1);expect(h.limite()).toBe(600);
});

con('2f. llega pero se pierde el acuse: no se deshace, no se avisa de otro móvil y calla',async h=>{
 const A=await h.movil('A');h.red.A='sinacuse';
 await subeLimiteYEsconde(A);
 await expect.poll(()=>h.limite(),{timeout:1_000,intervals:[25]}).toBe(550);
 h.red.A='';await vuelve(A);
 await A.evaluate(()=>{window.__avisos=[];new MutationObserver(()=>{if(document.body.innerText.includes(t('st_sync_conflict')))window.__avisos.push(1);}).observe(document.body,{childList:true,subtree:true,characterData:true});});
 await espera(12_000);const n=h.subidas().length;await espera(6000);
 expect(h.subidas().length).toBe(n);expect(h.limite()).toBe(550);expect(await local(A)).toBe(550);
 expect(await A.evaluate(()=>window.__avisos.length)).toBe(0);
});

con('3a. esconder y matar la app: ya estaba en la nube',async h=>{
 const A=await h.movil('A');
 await subeLimiteYEsconde(A);await espera(300);await A.close();
 await espera(500);expect(h.limite()).toBe(550);
});

con('3b. matada sin esconderse: al reabrir no se pierde y sube una vez',async h=>{
 const ctx=await h.contexto('A'),A=await h.abre(ctx,'A');
 await subeLimite(A);await espera(700);await mata(A);
 expect(h.limite()).toBe(500);
 const t0=Date.now(),antes=h.subidas().length,otra=await h.abre(ctx,'A',false);
 await expect.poll(()=>h.limite(),{timeout:20_000}).toBe(550);
 console.log('  al reabrir, la nube lo sabe a los '+(h.subidas().at(-1).at-t0)+' ms');
 expect(await local(otra)).toBe(550);await espera(3000);
 expect(h.subidas().length-antes).toBe(1);
});

con('4a. dos móviles a la vez: queda el límite de uno y el saldo del otro',async h=>{
 const A=await h.movil('A'),B=await h.movil('B');
 h.red.B='corte';
 await B.evaluate(()=>window.__congela(false));
 await B.locator('.botnav-tab[data-tour="cartera"]').click();
 await B.locator('.page [data-account-id="x"]').click();
 const ficha=B.locator('.v4-sheet');await ficha.getByRole('button',{name:/Corregir saldo/i}).click();
 for(const n of ['7','7'])await ficha.locator('.v4-keys button').filter({hasText:new RegExp('^'+n+'$')}).click();
 await B.locator('.v4-sheet-back').click({position:{x:10,y:10}});
 await subeLimiteYEsconde(A);
 await expect.poll(()=>h.limite(),{timeout:1_000,intervals:[25]}).toBe(550);
 h.red.B='';
 await expect.poll(()=>h.nube.filas[UNO].data.accounts[0].value,{timeout:20_000}).toBe(77);
 expect(h.limite()).toBe(550);
 await vuelve(A);
 for(const p of [A,B])await expect.poll(()=>p.evaluate(()=>{const s=loadState();return [s.budget,s.accounts[0].value];}),{timeout:15_000}).toEqual([550,77]);
 const n=h.subidas('A').length+h.subidas('B').length;await espera(5000);
 expect(h.subidas('A').length+h.subidas('B').length).toBe(n);
});

con('4c. los dos cambian el límite, uno sin red: acaban igual y nada más se pierde',async h=>{
 const A=await h.movil('A'),B=await h.movil('B');h.red.B='corte';
 await subeLimite(B,2);
 await expect.poll(()=>h.subidas('B').filter(p=>p.corte&&p.budget===600).length,{timeout:5_000}).toBe(1);
 await subeLimiteYEsconde(A);
 await expect.poll(()=>h.limite(),{timeout:1_000,intervals:[25]}).toBe(550);
 await gesto(B,5);h.red.B='';await vuelve(A);await espera(20_000);
 const fin=[h.limite(),await local(A),await local(B)],n=h.subidas('A').length+h.subidas('B').length;
 console.log('  4c, nube/A/B: '+JSON.stringify(fin)+' · escrituras A '+h.subidas('A').length+' B '+h.subidas('B').length);
 expect(new Set(fin).size).toBe(1);expect([550,600]).toContain(fin[0]);
 expect(h.nube.filas[UNO].data.accounts[0].value).toBe(1000);
 await espera(5000);expect(h.subidas('A').length+h.subidas('B').length).toBe(n);
});

con('4b. con otra subida en vuelo, espera a la primera: sin choque y sin aviso',async h=>{
 const A=await h.movil('A'),antes=h.subidas().length;h.red.A='retiene';
 await subeLimite(A);
 await expect.poll(()=>h.subidas().length-antes,{timeout:5_000}).toBe(1);
 await expect(A.locator('.v4-budget-sheet')).toHaveCount(0);
 await subeLimiteYEsconde(A);
 await espera(300);expect(h.subidas().length-antes).toBe(1);
 h.red.A='';h.suelta();
 await expect.poll(()=>h.limite(),{timeout:1_500,intervals:[25]}).toBe(600);
 await vuelve(A);await espera(3000);
 expect(h.subidas().filter(p=>p.conflicto)).toHaveLength(0);
 expect(h.subidas().length-antes).toBe(2);
});

con('5. entra otra cuenta con una subida fallida: nada de la primera llega a la segunda',async h=>{
 h.nube.filas[DOS]={user_id:DOS,data:{...seed(DOS),budget:900},updated_at:'2026-12-03T09:00:00.000Z'};
 const A=await h.movil('A');h.red.A='corte';
 await subeLimite(A);
 await expect.poll(()=>h.subidas().filter(p=>p.corte&&p.budget===550).length,{timeout:5_000}).toBe(1);
 await A.evaluate(()=>window.__entra(null));
 h.red.A='';
 await A.evaluate(id=>window.__entra(id),DOS);
 await expect.poll(()=>local(A),{timeout:15_000}).toBe(900);
 await A.evaluate(()=>{window.__ponVis('hidden');window.dispatchEvent(new Event('online'));window.__ponVis('visible');});
 await espera(12_000);
 expect(h.limite(DOS)).toBe(900);expect(h.limite()).toBe(500);
 expect(h.subidas().filter(p=>p.dueno===DOS&&p.budget!==900)).toHaveLength(0);
});

con('6. entrar en el modo pruebas y esconder: la cartera real no se sube',async h=>{
 const A=await h.movil('A'),antes=h.subidas().length;
 await A.locator('.v4-budget').first().click();
 await A.locator('.v4-budget-sheet').getByRole('button',{name:'+',exact:true}).click();
 await enPagina(A,()=>{document.querySelector('.v4-budget-sheet .v4-cta').click();requestAnimationFrame(()=>{
  mcSandboxTransition(true);window.__ponVis('hidden');window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('pagehide'));window.__ponVis('visible');window.__hecho=Date.now();});});
 await espera(7000);
 expect(h.subidas().length).toBe(antes);expect(h.limite()).toBe(500);
});

con('7. sin haber leído la nube no se sube nada, tampoco al esconder; al leer, llega',async h=>{
 // Este móvil ya había sincronizado; con la app cerrada, el otro corrige un saldo.
 const ctx=await h.contexto('A');await mata(await h.abre(ctx,'A'));
 const f=h.nube.filas[UNO];f.data.accounts[0].value=1500;f.data._savedAt=Date.now();f.updated_at=new Date().toISOString();
 h.lectura.A='retiene';
 const antes=h.subidas().length,leidas=h.peticiones.length,A=await h.abre(ctx,'A',false);
 await expect.poll(()=>h.peticiones.slice(leidas).some(p=>p.table==='app_state'),{timeout:15_000}).toBe(true);
 await subeLimiteYEsconde(A,{congela:false});await espera(2500);
 expect(h.subidas().length).toBe(antes);
 h.lectura.A='';h.suelta();await vuelve(A);
 await expect.poll(()=>h.limite(),{timeout:15_000}).toBe(550);
 expect(h.nube.filas[UNO].data.accounts[0].value).toBe(1500);
});

con('8. un rechazo del servidor no se repite sin fin; cada vuelta prueba una vez',async h=>{
 const A=await h.movil('A'),antes=h.subidas().length;h.red.A='rechazo';
 await subeLimite(A);await espera(50_000);
 const n=h.subidas().length-antes;console.log('  intentos con rechazo: '+n);
 expect(n).toBe(4);
 await A.evaluate(()=>window.__ponVis('hidden'));await espera(500);
 expect(h.subidas().length-antes).toBe(4);
 await A.evaluate(()=>window.__ponVis('visible'));await espera(8000);
 expect(h.subidas().length-antes).toBe(5);
 h.red.A='';await A.evaluate(()=>{window.__ponVis('hidden');window.__ponVis('visible');});
 await expect.poll(()=>h.limite(),{timeout:3_000}).toBe(550);
});

con('8b. rechazado y agotado: una prueba por vuelta, no una por aviso',async h=>{
 const A=await h.movil('A');h.red.A='rechazo';
 await subeLimite(A);await espera(42_000);
 const n=h.subidas().length;await gesto(A,1);await espera(7000);
 expect(h.subidas().length).toBe(n+1);
 await gesto(A,1);await espera(7000);expect(h.subidas().length).toBe(n+2);
},{capacitor:true});

con('9. cola del banco dudosa: nada sube, tampoco al esconder ni al volver',async h=>{
 const A=await h.movil('A');
 // Otro móvil deja en la nube una cola ilegible: esta app la lee, no la entiende y se bloquea.
 const f=h.nube.filas[UNO];f.data.obAbsorbedConfirmed='ilegible';f.data._savedAt=Date.now();f.updated_at=new Date().toISOString();
 await A.evaluate(()=>window.__ponVis('visible'));await espera(4000);
 const n=h.subidas().length;
 await subeLimiteYEsconde(A,{congela:false});await espera(500);await vuelve(A);await gesto(A,5);await espera(8000);
 expect(h.subidas().length).toBe(n);expect(h.limite()).toBe(500);expect(await local(A)).toBe(550);
},{capacitor:true});

con('10. uso normal: una subida por cambio, y esconder y volver no añade ninguna',async h=>{
 const A=await h.movil('A'),antes=h.subidas().length;
 const da=async tour=>{await A.locator('.botnav-tab[data-tour="'+tour+'"]').click();await espera(400);};
 await subeLimite(A);await espera(2500);
 for(const x of ['gastos','plan','cartera','inicio'])await da(x);
 await subeLimite(A,2);await espera(2500);
 for(let i=0;i<3;i++){await A.evaluate(()=>{window.__ponVis('hidden');window.dispatchEvent(new Event('pagehide'));});await espera(400);await A.evaluate(()=>{window.__ponVis('visible');window.dispatchEvent(new Event('online'));});await espera(2000);}
 console.log('  peticiones de uso normal: '+JSON.stringify(h.peticiones.reduce((a,p)=>{const k=p.table+' '+p.method+(p.select==='updated_at'&&p.method==='GET'?' revision':'');a[k]=(a[k]||0)+1;return a;},{})));
 expect(h.subidas().length-antes).toBe(2);
 expect(h.limite()).toBe(650);
});
