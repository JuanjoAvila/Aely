import assert from "node:assert/strict";
import fs from "node:fs";
import { requestBodyPrelude, datosPrelude } from "./helpers/request-body.mjs";
import vm from "node:vm";
import { createHash, webcrypto } from "node:crypto";
import { execFileSync } from "node:child_process";
import { transformSync } from "esbuild";

// Marcadores inventados: nunca consulta tablas, Sentry ni bancos reales.
const sourceRef=process.argv[process.argv.indexOf("--source-ref")+1];
const fromRef=process.argv.includes("--source-ref");
const read=p=>fromRef?execFileSync("git",["show",sourceRef+":"+p],{cwd:new URL("../",import.meta.url),encoding:"utf8"}):fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const core=read("src/modules/00-core.js");
const markers=["ES9121000418450200051332","sec03@example.invalid","+34 612 345 678","sec03_secret_credential","SEC03_NOTA_BANCARIA","9876.54"];
const sensitive=markers.join(" ");
const clean=(x,allowed=[])=>{const s=JSON.stringify(x);for(const m of markers.filter((_,i)=>!allowed.includes(i)))assert.ok(!s.includes(m),"marcador sintético filtrado: "+markers.indexOf(m));};
const error=()=>Object.assign(new Error("EB 503 "+sensitive),{code:"23505",stack:"Error "+sensitive+"\n at https://app.invalid/index.html?token=sec03_secret_credential:40:2"});
function client(){
  const rows=[],captures=[],logs=[];let options;
  const db={auth:{getSession:async()=>({data:{session:{user:{id:"synthetic-user",email:markers[1]}}}})},from:()=>({insert:async row=>{rows.push(row);return {};}})};
  const c=vm.createContext({CONFIG:{SENTRY_DSN:"synthetic",APP_VERSION:"4.26.52",SUPABASE_URL:"synthetic",SUPABASE_ANON_KEY:"synthetic"},window:{supabase:{createClient:()=>db}},console:{error:(...a)=>logs.push(a)},Sentry:{init:o=>{options=o;},captureException:(...a)=>captures.push(a)},React:{Component:class{}},mcSandbox:()=>false,store:{get:()=>null,set(){},del(){}}});
  vm.runInContext(core.slice(core.indexOf("var _mcSentryReady"),core.indexOf("/* ---------- Categorías")),c);
  // Los helpers de privacidad se insertan junto al transporte, no se prueban copias del código.
  if(core.includes("function mcLogCode"))vm.runInContext(core.slice(core.indexOf("function mcLogCode"),core.indexOf("var _mcSentryReady")),c);
  vm.runInContext(core.slice(core.indexOf("const USO_OK="),core.indexOf("/* Orden del objeto")),c);
  // El cliente de la nube nace con el fetch y los filtros del uid de datos (P2): el bloque real, no un doble.
  vm.runInContext(core.slice(core.indexOf("const MC_DATOS_KEY="),core.indexOf("const cloud = (function()")),c);
  vm.runInContext(core.slice(core.indexOf("const cloud = (function()"),core.indexOf("/* Escritura de gastos"))+";globalThis.cloud=cloud;",c);
  return {c,db,rows,captures,logs,options:()=>options};
}
const ts=(text)=>(text.includes("../_shared/request_body.ts")?requestBodyPrelude:"")+(text.includes("../_shared/datos.ts")?datosPrelude:"")+transformSync(text.replace(/^import .*?;\r?\n/gm,""),{loader:"ts",format:"esm"}).code.replace(/^export /gm,"");
let failed=0;
async function t(name,fn){try{await fn();console.log("  ✓ "+name);}catch(e){failed++;console.log("  ✗ "+name+": "+e.message);}}
const trDetail=(code="unknown",origin="unknown",snapshotAge="unknown")=>({schema:1,code,origin,snapshotAge});
function trCard(x,bridge){
 const src=read("src/modules/06-sync-brokers.js"),ficha=read("src/lazy/brokers.js"),start=ficha.indexOf("function TRSync("),end=ficha.indexOf("  const mappedN=",start),helper=src.indexOf("function trLogFailure(");
 assert.ok(start>=0&&end>start);
 if(helper>=0)vm.runInContext(src.slice(helper,src.indexOf("/* LA PUERTA de los paneles")),x.c);
 let hook=0;const marks=[],effects=[];
 Object.assign(x.c,{trBridge:()=>bridge,trPhoneSaved:()=>markers[2],useState:initial=>{const index=hook++;return [index===2?"1234":index===3?"5678":typeof initial==="function"?initial():initial,()=>{}];},useEffect:fn=>effects.push(fn),markTrAuthExpired:()=>marks.push("dead"),markTrConnected:()=>marks.push("alive"),brokerSuggest:()=>null,trAuthExpiredSaved:()=>false,localStorage:{setItem:()=>{}}});
 Object.assign(x.c.window,{addEventListener(){},removeEventListener(){}}); // la ficha escucha si la sesión caduca con ella abierta
 vm.runInContext(ficha.slice(start,end)+"return {doSync,doLogin,doVerify};}\nglobalThis.card=TRSync({state:{investments:[]}});",x.c);
 return {card:x.c.card,marks,effects};
}
for(const [status,phone,emit]of [[{authExpired:true,connected:true},false,true],[{connected:false},true,true],[{connected:false},false,false],[{connected:true},true,false],[null,true,false],[{},true,false]])await t("TR arranque: status="+JSON.stringify(status)+" teléfono="+phone,async()=>{
 const x=client(),{effects,marks}=trCard(x,{status:async()=>status});x.c.trPhoneSaved=()=>phone?markers[2]:"";
 effects[0]();effects[0]();await new Promise(setImmediate);
 clean(x.rows);assert.equal(x.rows.length,emit?1:0);assert.ok(!marks.includes("dead"));if(emit)assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail("status_inactive","status_check"));
});
await t("TR arranque: dos consumidores y cambios de motivo conservan UN evento por sesión",async()=>{
 const x=client(),{effects}=trCard(x,{status:async()=>({connected:false})});effects[0]();await new Promise(setImmediate);
 assert.equal(typeof x.c.trLogStartupStatus,"function");x.c.trLogStartupStatus({authExpired:true,connected:true});await new Promise(setImmediate);
 clean(x.rows);assert.equal(x.rows.length,1);assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail("status_inactive","status_check"));
});
await t("TR tarjeta: brokerSuggest que lanza es client_error, sin falso sync_rejected",async()=>{
 const x=client(),{card}=trCard(x,{sync:async()=>({ok:true,positions:[{isin:"synthetic"}],cash:0})});x.c.brokerSuggest=()=>{throw error();};await card.doSync();await new Promise(setImmediate);
 clean(x.rows);assert.equal(x.rows.length,1);assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail("client_error","tr_card_sync"));
});
await t("TR bundle generado contiene los productores y sanitizador EXACTOS de fuente",()=>{
 const built=read("public/index.html").replace(/\r\n/g,"\n"),src=read("src/modules/06-sync-brokers.js").replace(/\r\n/g,"\n"),normalizedCore=core.replace(/\r\n/g,"\n");
 const helpers=src.slice(src.indexOf("function trLogFailure("),src.indexOf("/* LA PUERTA de los paneles"));assert.ok(helpers.includes("function trLogStartupStatus("));assert.ok(built.includes(helpers));
 const sanitizer=normalizedCore.slice(normalizedCore.indexOf("function mcLogEvent("),normalizedCore.indexOf("function mcSentryEvent("));assert.ok(built.includes(sanitizer));
});
await t("TR: el INSERT real conserva solo el contrato cerrado",async()=>{
 const x=client();await x.c.cloud.logEvent("error","tr_sync",JSON.stringify({...trDetail("auth_expired","tr_card_sync","lt_5m"),error:sensitive,cookies:sensitive,phone:sensitive,extra:{note:sensitive}}));
 clean(x.rows);assert.equal(x.rows.length,1);assert.equal(x.rows[0].message,"tr_sync");assert.equal(x.rows[0].email,null);assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail("auth_expired","tr_card_sync","lt_5m"));
});
await t("TR: todos los tramos cerrados pasan; edades numéricas o inventadas no",async()=>{
 for(const age of ["unknown","no_snapshot","invalid_clock","lt_5m","m5_lt_60m","h1_lt_24h","ge_24h",0,123456789,-1,"edad=3min",sensitive]){
  const x=client();await x.c.cloud.logEvent("error","tr_sync",JSON.stringify(trDetail("soft_fail","broker_manual_sync",age)));
  clean(x.rows);assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail("soft_fail","broker_manual_sync",typeof age==="string"&&["unknown","no_snapshot","invalid_clock","lt_5m","m5_lt_60m","h1_lt_24h","ge_24h"].includes(age)?age:"unknown"));
 }
});
await t("TR: JSON inválido, arrays, herencia y claves hostiles no añaden precisión",async()=>{
 for(const detail of [undefined,null,"{bad",JSON.stringify([trDetail("auth_expired")]),JSON.stringify({code:sensitive,origin:sensitive,snapshotAge:sensitive}),JSON.stringify({code:"refresh_401",origin:"native",snapshotAge:2}),Object.create(trDetail("auth_expired","tr_card_sync","lt_5m"))]){
  const x=client();await x.c.cloud.logEvent("error","tr_sync",detail);clean(x.rows);assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail());
 }
});
await t("TR: ruta antigua no analiza el texto de error ni infiere HTTP401",async()=>{
 const x=client();await x.c.cloud.logEvent("error","TR sync: HTTP 401 "+sensitive,sensitive);clean(x.rows);assert.equal(x.rows[0].message,"tr_sync");assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail());
});
for(const [result,expected,dead]of [[{authExpired:true},"auth_expired",true],[{authExpired:true,wafBlocked:true},"soft_fail",false],[{authExpired:true,softFail:true},"soft_fail",false],[{ok:false},"sync_invalid",false],[null,"sync_invalid",false]])await t("TR tarjeta: "+expected+" conserva observación y APK antigua unknown",async()=>{
 const x=client(),bridge={sync:async()=>result&&({...result,error:sensitive,snapshotAge:"lt_5m",code:"refresh_401"})};const {card,marks}=trCard(x,bridge);await card.doSync();await new Promise(setImmediate);
 clean(x.rows);assert.equal(x.rows.length,1);assert.deepEqual(JSON.parse(x.rows[0].detail),Object.assign(trDetail(expected,"tr_card_sync"),result?{stage:"other"}:{}));assert.equal(marks.includes("dead"),dead);
});
for(const method of ["doLogin","doVerify"])for(const reject of [false,true])await t("TR tarjeta: "+method+(reject?" rechaza":" falla")+" con origen propio",async()=>{
 const x=client(),bridge={login:async()=>{if(reject)throw error();return {ok:false,error:sensitive};},verify:async()=>{if(reject)throw error();return {ok:false,error:sensitive};}};
 const {card}=trCard(x,bridge);card[method]();await new Promise(setImmediate);clean(x.rows);assert.equal(x.rows.length,1);assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail(method==="doLogin"?"login_failed":"verify_failed",method==="doLogin"?"tr_card_login":"tr_card_verify"));
});
await t("TR tarjeta: rechazo de sync se registra sin texto; éxito no emite error",async()=>{
 for(const reject of [true,false]){const x=client(),{card,marks}=trCard(x,{sync:async()=>{if(reject)throw error();return {ok:true,positions:[],cash:0};}});await card.doSync();await new Promise(setImmediate);clean(x.rows);assert.equal(x.rows.length,reject?1:0);if(reject)assert.deepEqual(JSON.parse(x.rows[0].detail),trDetail("sync_rejected","tr_card_sync"));else assert.deepEqual(marks,["alive"]);}
});
await t("TR: best-effort, dedupe, tope20 y banco de pruebas permanecen",async()=>{
 const x=client();const helper=read("src/modules/06-sync-brokers.js"),a=helper.indexOf("function trLogFailure("),b=helper.indexOf("/* LA PUERTA de los paneles",a);assert.ok(a>=0&&b>a);vm.runInContext(helper.slice(a,b),x.c);
 x.c.trLogFailure("tr_card_sync","auth_expired");x.c.trLogFailure("tr_card_sync","auth_expired");await new Promise(setImmediate);assert.equal(x.rows.length,1);
 x.c.cloud._evN=20;x.c.trLogFailure("broker_manual_sync","soft_fail");await new Promise(setImmediate);assert.equal(x.rows.length,1);
 const sandboxStart=core.indexOf("const CLOUD_WRITES="),sandboxEnd=core.indexOf("/* LA CUOTA DE DEUDA",sandboxStart);assert.ok(sandboxStart>=0&&sandboxEnd>sandboxStart);
 vm.runInContext(core.slice(sandboxStart,sandboxEnd),x.c);x.c.mcSandbox=()=>true;x.c.cloud._evN=0;x.c.trLogFailure("tr_card_verify","verify_failed");await new Promise(setImmediate);assert.equal(x.rows.length,1);
 x.c.cloud.logEvent=()=>{throw error();};assert.doesNotThrow(()=>x.c.trLogFailure("tr_card_sync","auth_expired"));
 x.c.cloud.logEvent=()=>Promise.reject(error());x.c.trLogFailure("tr_card_sync","auth_expired");await new Promise(setImmediate);assert.equal(x.rows.length,1);
});
await t("errores libres y detail no salen; ruta y SQLSTATE permanecen",async()=>{
 const x=client();await x.c.cloud.logEvent("error","addExpense apuntar: "+sensitive,error().message);
 clean(x.rows);assert.equal(x.rows.length,1);assert.match(x.rows[0].message,/addExpense/);
 await x.c.cloud.logEvent("error",sensitive,sensitive);clean(x.rows);
});
await t("fallo real de subirGasto/borrarGasto no envía identidad financiera",async()=>{
 const x=client();x.c.keyOfExpense=()=>sensitive;x.c.cloud.addExpense=async()=>{throw error();};x.c.cloud.deleteExpense=async()=>{throw error();};
 const start=core.indexOf("function _errCloudMsg");vm.runInContext(core.slice(start,core.indexOf("/* ---------- Blindaje",start)),x.c);
 const e={amount:9876.54,merchant:markers[4],date:"2026-09-27",id:"synthetic"};await x.c.subirGasto(e,"apuntar");await x.c.borrarGastoNube(e,"gastos");await new Promise(resolve=>setImmediate(resolve));clean(x.rows);assert.equal(x.rows.length,2);assert.match(JSON.stringify(x.rows),/23505/);
});
await t("uso/perf/ping conservan vocabulario cerrado y no envían correo",async()=>{
 const x=client();await x.c.cloud.logUso("tab_inicio");await x.c.cloud.logPerf("sync_bancos",1250);await x.c.cloud.logEvent("ping","app abierta");await x.c.cloud.logUso(sensitive);await x.c.cloud.logEvent("use",sensitive);clean(x.rows);assert.equal(x.rows.length,3);assert.equal(x.rows[0].email,null);assert.equal(x.rows[1].message,"sync_bancos 1.5s");
});
await t("feedback explícito redacta patrones sensibles antes del insert y no oculta el fallo",async()=>{
 const x=client();await x.c.cloud.feedback("No abre Plan; IBAN "+markers[0]+" correo "+markers[1]+" teléfono "+markers[2]+" token=sec03_secret_credential nota=SEC03_NOTA_BANCARIA importe 9876.54 EUR");clean(x.rows,[4,5]);assert.match(x.rows[0].message,/No abre Plan/);
});
await t("feedback: tarjeta, DNI/NIE y teléfono fijo no salen; versión, fecha e importe sí",async()=>{
 const x=client();await x.c.cloud.feedback("Falla en 4.26.297 (2026-12-13) con 12,50 EUR: 4111 1111 1111 1111, 5500-0000-0000-0004, 12345678Z, x1234567-l, 912 345 678");
 const m=x.rows[0].message;for(const p of ["4111","1111","5500","0004","12345678","1234567","912 345"])assert.ok(!m.includes(p),"sale "+p);for(const p of ["4.26.297","2026-12-13","12,50 EUR"])assert.ok(m.includes(p),"se pierde "+p);
});
await t("beta conserva veredicto/tanda; elimina campos extra y redacta notas",async()=>{
 const x=client();await x.c.cloud.betaReport({verdict:"rejected",version:"4.26.52",tanda:"sec03",probados:2,fallos:1,sinProbar:3,noProbable:1,heredados:2,summary:"RECHAZADA token=sec03_secret_credential",detalle:[{item:"Abrir Plan",nota:"nota=SEC03_NOTA_BANCARIA importe 9876.54 EUR"}],credentials:sensitive,bank:{note:sensitive}});clean(x.rows,[4,5]);const d=JSON.parse(x.rows[0].detail);assert.equal(d.verdict,"rejected");assert.equal(d.tanda,"sec03");assert.equal(d.credentials,undefined);assert.equal(d.bank,undefined);assert.equal(d.heredados,2);assert.equal(d.probados,2);assert.equal(d.fallos,1);assert.equal(d.sinProbar,3);assert.equal(d.noProbable,1);
});
await t("Sentry beforeSend descarta todos los contenedores libres y conserva posición/código",()=>{
 const x=client();x.c.mcInitSentry();const o=x.options();const ev={event_id:"a".repeat(32),release:"mi-cartera@4.26.52",environment:"web",message:sensitive,user:{email:sensitive},request:{url:"https://app.invalid/?token="+sensitive,headers:{Authorization:sensitive}},extra:{note:sensitive},contexts:{bank:sensitive},tags:{name:sensitive},breadcrumbs:[{message:sensitive}],exception:{values:[{type:"TypeError",value:"23505 "+sensitive,stacktrace:{frames:[{filename:"https://app.invalid/index.html?token="+sensitive,function:sensitive,lineno:40,colno:2,vars:{note:sensitive},pre_context:[sensitive]}]}}]}};
 const out=o.beforeSend(ev);clean(out);assert.equal(out.exception.values[0].type,"TypeError");assert.equal(out.exception.values[0].stacktrace.frames[0].lineno,40);assert.equal(o.beforeBreadcrumb({message:sensitive}),null);assert.equal(o.beforeSendTransaction(ev),null);assert.equal(o.tracesSampleRate,0);assert.equal(o.sendDefaultPii,false);
});
await t("cola y captura inmediata sanitizan antes de entregar al SDK",()=>{
 const x=client();x.c.mcCaptureError(error(),{componentStack:sensitive,note:sensitive});clean(x.c._mcSentryQueue);x.c.mcInitSentry();x.c.mcCaptureError(error(),{note:sensitive});clean(x.captures.map(([e,ctx])=>({name:e.name,message:e.message,stack:e.stack,ctx})));assert.equal(x.captures.length,2);
});
await t("telemetría apagada en Ajustes: Sentry ni encola, ni entrega, ni deja pasar lo que capture solo",()=>{
 const x=client();const store={aely_telemetria_off:"1"};x.c.localStorage={getItem:k=>k in store?store[k]:null};
 x.c.mcCaptureError(error(),{});assert.equal(x.c._mcSentryQueue.length,0);
 x.c.mcInitSentry();x.c.mcCaptureError(error(),{});assert.equal(x.captures.length,0);
 assert.equal(x.options().beforeSend({exception:{values:[{type:"TypeError",value:"x"}]}}),null);
 delete store.aely_telemetria_off;x.c.mcCaptureError(error(),{});assert.equal(x.captures.length,1);
 assert.ok(x.options().beforeSend({exception:{values:[{type:"TypeError",value:"x"}]}}));
});
await t("ErrorBoundary no escribe error/info crudos en consola",()=>{
 const x=client();const s=read("src/modules/10-app-components.js");const a=s.indexOf("  componentDidCatch(err,info){");const b=s.indexOf("  render(){",a);vm.runInContext("function caught(err,info){"+s.slice(a,b).replace(/^  componentDidCatch\(err,info\)\{/,"").replace(/\}\s*$/,"")+"}",x.c);x.c.caught(error(),{componentStack:sensitive});clean(x.logs);assert.equal(x.logs.length,1);
});
await t("limitador Edge: error y excepción no envían message/bucket",async()=>{
 const logs=[];const run=new Function("console",ts(read("supabase/functions/_shared/ratelimit.ts"))+";return rateLimit;");const rate=run({error:(...a)=>logs.push(a)});
 for(const rpc of [async()=>({error:error()}),async()=>{throw error();}])assert.deepEqual(await rate({rpc},sensitive,2,60),{ok:true,checked:false});clean(logs);assert.equal(logs.length,2);assert.match(JSON.stringify(logs),/23505/);
});
await t("callback Edge: query hostil y fallo BD no salen a consola/app_events",async()=>{
 const entrada=ts(read("supabase/functions/_shared/entrada.ts"));const src=ts(read("supabase/functions/_shared/ratelimit.ts"))+ts(read("supabase/functions/bank-callback/index.ts"));
 for(const query of ["?error=sec03_secret_credential&error_description="+encodeURIComponent(sensitive),"?code=synthetic&state=synthetic"]){
  const logs=[],rows=[];let handler;const db={rpc:async()=>({data:true,error:null}),from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{id:"synthetic",user_id:"synthetic-user"}})})}),update:()=>{const q={eq(){return q;},is(){return q;},select(){return q;},then(ok,bad){return Promise.reject(error()).then(ok,bad);}};return q;},insert:async x=>{rows.push(x);}})};
  new Function("Deno","createClient","console","encryptSessionId","ebApi","ebConfig","makeJWT",entrada+src)({env:{get:()=>"https://app.invalid/"},serve:f=>{handler=f;}},()=>db,{error:(...a)=>logs.push(a)},async()=>"encrypted",async()=>({}),()=>({}),async()=>"jwt");
  const res=await handler(new Request("https://edge.invalid/"+query));assert.equal(res.status,302);clean(logs);clean(rows);assert.equal(logs.length,1);
 }
});
await t("bank-sync Edge: loggers no envían banco libre; conservan clase y recuentos",async()=>{
 const rows=[];const src=read("supabase/functions/bank-sync/index.ts");const f=new Function(ts(src.slice(0,src.indexOf("Deno.serve")))+";return {logObReadFailure,logObHistoryResult,logObDemandResult};")();const db={from:()=>({insert:async x=>{rows.push(x);}})};
 await f.logObReadFailure(db,"synthetic-user",sensitive,error());await f.logObHistoryResult(db,"synthetic-user",sensitive,"2026-09-01",[{count:2,transactions:[{note:sensitive}],ok:true}],100);clean(rows);assert.equal(JSON.parse(rows[0].detail).code,"eb_503");assert.equal(JSON.parse(rows[1].detail).count,2);
 // Tercera inserción (sync a demanda): solo conteos, banderas, la fecha pedida y el banco de la lista cerrada.
 await f.logObDemandResult(db,"synthetic-user",sensitive,"2026-09-01","ok",1,2,3,false,false,true);clean(rows);assert.equal(rows.length,3);assert.equal(rows[2].message,"OB sync (banco): ok");assert.equal(rows[2].email,null);
 assert.deepEqual(JSON.parse(rows[2].detail),{status:"ok",accounts:1,count:2,pages:3,truncated:false,dateFrom:"2026-09-01",capped:false,pending:true});
});
await t("bank-sync Edge: el 401 sin cierre de sesión solo apunta un código con forma de enum",async()=>{
 // Cuarta inserción (13/10). El texto pegado al estado puede ser cualquier cosa, también un IBAN.
 const rows=[];const src=read("supabase/functions/bank-sync/index.ts");const E=await import("data:text/javascript;base64,"+Buffer.from(transformSync(read("supabase/functions/_shared/enablebanking.ts"),{loader:"ts",format:"esm"}).code).toString("base64"));
 const f=new Function("ebFailure",ts(src.slice(0,src.indexOf("Deno.serve")))+";return {logObAuthFailure};")(E.ebFailure);const db={from:()=>({insert:async x=>{rows.push(x);}})};
 // `error` y `session` salen de listas cerradas: ni un texto con forma de enum pasa tal cual.
 for(const marker of markers.concat(["JUAN_PEREZ_GARCIA"])){const v=await E.ebSessionVerdict("jwt","sid",async()=>({status:marker}));await f.logObAuthFailure(db,"synthetic-user",sensitive,new Error("EB 401 "+marker),v.state);}
 await f.logObAuthFailure(db,"synthetic-user","Revolut",new Error("EB 401 UNAUTHORIZED_ACCESS"),"AUTHORIZED");clean(rows);assert.equal(rows.length,markers.length+2);
 assert.ok(!JSON.stringify(rows).includes("JUAN_PEREZ"),"un nombre con forma de enum no es un código del proveedor");
 assert.deepEqual(JSON.parse(rows[0].detail),{code:"eb_401",error:"OTRO",session:"OTRO"});assert.equal(rows[0].message,"OB sync (banco): 401 sin cierre de sesión");
 assert.deepEqual(JSON.parse(rows.at(-1).detail),{code:"eb_401",error:"UNAUTHORIZED_ACCESS",session:"AUTHORIZED"});assert.equal(rows.at(-1).email,null);
});
await t("ingest Edge: el rastro del widget solo lleva motivo, kind cerrado, ventana y huellas",async()=>{
 const rows=[];const src=read("supabase/functions/ingest/index.ts");const a=src.indexOf("const SCOPE_PARTES"),b=src.indexOf("async function logIngestWidget"),e=src.indexOf("\n}",b)+2;
 const f=new Function("Deno","crypto","TextEncoder",ts(src.slice(a,e))+";return {logIngestWidget};")({env:{get:()=>null}},webcrypto,TextEncoder);const db={from:()=>({insert:async x=>{rows.push(x);}})};
 await f.logIngestWidget(db,"synthetic-user",null,{motivo:"alcance-distinto",kind:sensitive,start:Date.UTC(2026,10,1),end:Date.UTC(2026,10,28),edgeScope:JSON.stringify([2,1,"mes","gasto",sensitive]),appScope:JSON.stringify([2,1,"mes","gasto",sensitive+"x"])});
 clean(rows);assert.equal(rows.length,1);const d=JSON.parse(rows[0].detail);assert.ok(!("kind" in d),"un kind fuera de mes|ciclo no sale");assert.deepEqual(Object.keys(d).sort(),["appScope","desde","difiere","hasta","motivo","scope"]);assert.match(d.scope,/^[0-9a-f]{16}$/);
});
await t("ingest Edge: code DB arbitrario y currency/source no salen a app_events",async()=>{
 const rows=[];const src=read("supabase/functions/ingest/index.ts");const f=new Function("Deno",ts(src.slice(src.indexOf("async function logIngestError")))+";return {logIngestError,logIngestSkip};")({env:{get:()=>null}});const db={from:()=>({insert:async x=>{rows.push(x);}})};
 await f.logIngestError(db,"synthetic-user","no se pudo guardar el gasto",{code:sensitive,source:"wallet"});await f.logIngestError(db,"synthetic-user","sin tipo de cambio para "+sensitive+": el gasto NO se ha apuntado",{currency:sensitive});await f.logIngestSkip(db,"synthetic-user","sin importe","wallet",12,2);clean(rows);assert.equal(rows.length,3);
});

await t("errores por todas las familias de productor se cierran en el transporte",async()=>{
 const x=client();const prefixes=["setExpenseDup gastos-dup: ","setExpenseDeuda: ","MI: ","TR sync: ","bankConnect ","OB ","bankSync sin pull ","CRASH: ","TOAST: ","Promise: ","canal ","OTA ","APK ","import hoja: ",""];
 for(const prefix of prefixes)await x.c.cloud.logEvent("error",prefix+sensitive,sensitive);
 clean(x.rows);assert.equal(x.rows.length,prefixes.length);
});
await t("hist solo permite recuentos/booleanos/fechas; OB no deja pasar tipos libres",async()=>{
 const x=client();await x.c.cloud.logEvent("hist",sensitive,JSON.stringify({llegan:4,nuevos:2,dateFrom:"2026-09-01",minDate:"2026-09-02",expensesN:8,bankPayload:sensitive,notes:sensitive,truncExplicit:false}));await x.c.cloud.logEvent("error","OB "+sensitive,JSON.stringify([{types:[sensitive],nbal:2}]));clean(x.rows);const hist=JSON.parse(x.rows[0].detail);assert.equal(hist.llegan,4);assert.equal(hist.dateFrom,"2026-09-01");assert.equal(hist.notes,undefined);
});
await t("feedback/beta fallan explícitamente si el insert falla; sin sesión no escriben",async()=>{
 const x=client();x.db.from=()=>({insert:async()=>({error:new Error("synthetic failure")})});await assert.rejects(x.c.cloud.feedback("No abre Plan"));await assert.rejects(x.c.cloud.betaReport({verdict:"rejected"}));x.db.auth.getSession=async()=>({data:{session:null}});await x.c.cloud.logEvent("error",sensitive);await assert.rejects(x.c.cloud.feedback("No abre Plan"));assert.equal(x.rows.length,0);
});
await t("SDK Sentry instalado: sobre final capturado con transporte en memoria",async()=>{
 const S=await import("@sentry/browser");const x=client();x.c.mcInitSentry();const envelopes=[];
 S.init({...x.options(),dsn:"https://synthetic@telemetry.invalid/1",transport:()=>({send:async envelope=>{envelopes.push(envelope);return {};},flush:async()=>true})});
 S.setUser({email:markers[1],id:sensitive,segment:sensitive});S.getCurrentScope().setTransactionName(sensitive);S.setContext("bank",{note:sensitive});S.setExtra("note",sensitive);S.setTag("token",sensitive);S.addBreadcrumb({message:sensitive});S.captureException(error());await S.flush(2000);assert.equal(envelopes.length,1);clean(envelopes);const ev=envelopes[0][1].find(([header])=>header.type==="event")[1];assert.ok(ev.exception.values.length);assert.equal(ev.user,undefined);await S.close(2000);
});
await t("desconexión Edge: descifrado y proveedor hostiles no salen al registro ni respuesta",async()=>{
 const E=await import("data:text/javascript;base64,"+Buffer.from(transformSync(read("supabase/functions/_shared/enablebanking.ts"),{loader:"ts",format:"esm"}).code).toString("base64"));
 for(const phase of ["decrypt","revoke"]){
  const rows=[];let handler;
  const db={auth:{getUser:async()=>({data:{user:{id:"synthetic-user"}}})},from:name=>name==="app_events"?{insert:async x=>{rows.push(x);return {};}}:{select:()=>({eq(){return this;},maybeSingle:async()=>({data:{session_id:sensitive}})}),delete:()=>({eq(){return this;},is(){return this;},select(){return this;},then:ok=>Promise.resolve({data:[{id:"synthetic"}],error:null}).then(ok)})}};
  new Function("Deno","createClient","ebApi","ebConfig","jsonResp","makeJWT","withCors","decryptSessionId","ebFailure","rateLimit",ts(read("supabase/functions/bank-disconnect/index.ts")))(
   {env:{get:()=>"synthetic"},serve:f=>handler=f},()=>db,async()=>{throw error();},()=>({}),
   (x,status=200)=>new Response(JSON.stringify(x),{status}),async()=>sensitive,f=>f,
   async()=>{if(phase==="decrypt")throw error();return sensitive;},E.ebFailure,async()=>({ok:true}));
  const res=await handler(new Request("https://edge.invalid",{method:"POST",body:JSON.stringify({aspsp_name:sensitive})}));
  assert.equal(res.status,200);clean([rows,await res.json()]);assert.equal(rows.length,1);
  assert.deepEqual(Object.keys(JSON.parse(rows[0].detail)).sort(),["code","status","step"]);
 }
});
await t("inventario de destinos completo: toda nueva ruta obliga a actualizar la matriz",()=>{
 // Ronda A (18/11): `delete-account` registra en consola la revocación fallida de Enable Banking, solo con
 // paso/estado/código de la lista cerrada; `app_events` del usuario se va con él en el CASCADE.
 // y `_shared/ratelimit.ts` el diagnóstico de cabeceras de SEG-09 (apagado por defecto): recuentos y booleanos, nunca una IP.
 // Brókers por API (19/11): `broker-connect/-sync/-disconnect` escriben `console.error(line)` y `line` solo lleva
 // códigos cerrados (lo fija `_shared/brokers/handlers.test.ts`, que recorre cada `deps.log`).
 // 4.26.233: tres rutas de consola nuevas, revisadas una a una: el aviso de `errTxt` y el de la copia de la pantalla de error solo
 // sacan `mcLogCode` (la clase del fallo, nunca el mensaje), y `askDialog` sin host escribe un texto fijo.
 // 4.26.263: `ingest` suma su tercera escritura a `app_events` (`logIngestWidget`, kind ingest_widget): motivo (lista cerrada del propio
 // código), kind (solo mes|ciclo), ventana ISO y huellas SHA-256 truncadas del alcance; ni importes, ni comercios, ni claves de nómina.
 // #342 (01/12/2026): `bank-sync` escribe en consola `ob_sin_nombre`: banco de lista cerrada, recuentos y los NOMBRES de los
 // campos de las filas que acaban en «Movimiento», nunca sus valores (lo fija tests/ob-sin-nombre-claves.test.mjs).
 // Piezas 3-4 de brókers (01/12/2026): `cloud.logSesion` es la quinta escritura de 00-core. Solo filas de `mcSesionRow`
 // (kind tr_keepalive|mi_relogin, resultado de lista cerrada, HTTP numérico y hora); lo fija tests/brokers-sesiones.test.mjs.
 // F6 (03/12/2026): `ingest` escribe en consola `ingest_descarte` por cada descarte: motivo del propio código, fuente, longitudes,
 // cola de 4 del user_id, tokenLength y divisa ISO; nunca importe, comercio, texto ni token (lo fija ingest/descartes-log.test.ts).
 // s19 (13/12/2026): `withCors` escribe la excepción que nadie capturó, `ingest` y `bank-sync` la suya: siempre `falloCerrado`
 // (función, clase, tipo y fichero:línea; nunca el mensaje). Lo fija _shared/fallo-cerrado.test.ts.
 // s25 (13/12/2026): `recifrar` escribe `ENC_ROTACION` solo con una rotación de clave en marcha: nombres de tabla y
 // recuentos; ni ids ni valores (lo fija _shared/crypto.test.ts).
 // Orden 69 (23/12/2026): `cloud.aviso` son dos rutas más de 00-core, la lectura de la fila propia (para no repetirla) y su insert.
 // Es un envío que la persona pide, como `feedback`: texto, comercio y diagnóstico pasan por mcLogText. Lo fija tests/avisos.test.mjs.
 // Permiso de 6 meses (26/12/2026): `bank-connect` escribe en consola cuando pide 89 días porque la lista de bancos falla o tarda:
 // un texto fijo con «tardó» o «falló»; ni banco, ni usuario, ni el error del proveedor (lo fija tests/bank-permiso-largo.test.mjs).
 const inventory={"supabase/functions/_shared/cors.ts":[0,0,1],"supabase/functions/bank-connect/index.ts":[0,0,1],"src/modules/00-core.js":[7,2,1],"src/modules/01-i18n.js":[0,0,1],"src/modules/05-dialogs-inv.js":[0,0,1],"src/modules/10-app-components.js":[0,0,3],"supabase/functions/bank-sync/index.ts":[4,0,2],"supabase/functions/bank-disconnect/index.ts":[1,0,0],"supabase/functions/bank-confirm/index.ts":[1,0,0],"supabase/functions/bank-callback/index.ts":[1,0,1],"supabase/functions/delete-account/index.ts":[0,0,1],"supabase/functions/broker-connect/index.ts":[0,0,1],"supabase/functions/broker-sync/index.ts":[0,0,1],"supabase/functions/broker-disconnect/index.ts":[0,0,1],"supabase/functions/ingest/index.ts":[3,0,2],"supabase/functions/myinvestor-keepalive/index.ts":[2,0,0],"supabase/functions/_shared/ratelimit.ts":[0,0,3],"supabase/functions/_shared/crypto.ts":[0,0,1],"supabase/functions/_shared/recifrar.ts":[0,0,1]};
 const found={};for(const dir of ["src/modules","supabase/functions"]){for(const file of fs.readdirSync(new URL("../"+dir,import.meta.url),{recursive:true})){if(!/\.(?:js|ts)$/.test(file)||file.endsWith(".test.ts"))continue;const path=dir+"/"+file.replaceAll("\\","/");const src=read(path);const counts=[(src.match(/\.from\(["']app_events["']\)/g)||[]).length,(src.match(/Sentry\.captureException\(/g)||[]).length,(src.match(/console\.(?:log|warn|error|info)\(/g)||[]).length];if(counts.some(Boolean))found[path]=counts;}}
 assert.deepEqual(found,inventory);
});


await t("consola de idiomas/notas: errores de lectura no muestran contenidos",async()=>{
 const x=client();const logs=[];x.c.console.warn=(...a)=>logs.push(a);x.c.fetch=async()=>{throw error();};x.c._langPackLoads={};x.c.langPackReady=()=>false;x.c.langPackUrl=()=>"synthetic";x.c.LANG={};x.c.LANG_ES_PARCIAL=false;
 // Desde recorte-lang (12/12) el fallo devuelve null (antes «es»): sin diccionario no hay idioma usable.
 const lang=read("src/modules/01-i18n.js");vm.runInContext(lang.slice(lang.indexOf("function loadLangPack("),lang.indexOf("/** Idioma guardado")),x.c);assert.equal(await x.c.ensureLangPack("en"),null);
 const notes=read("src/modules/10-app-components.js"),a=notes.indexOf("var RELEASE_NOTES_MAX="),b=notes.indexOf("/* Panel de Novedades.",a),versions=notes.indexOf("function mcVerBase("),versionsEnd=notes.indexOf("/* IDENTIDAD DE UNA TANDA",versions);
 assert.ok(a>=0&&b>a&&versions>=0&&versionsEnd>versions,"bloques reales de notas y versiones delimitados");
 // Extraer solo ensureReleaseNotes dejaba su verificador fuera y la petición rechazada sin catch.
 // WebCrypto real y un catálogo con digest conocido impiden que la fixture acepte todo a ciegas.
 const cache=new Map();Object.assign(x.c,{crypto:webcrypto,TextEncoder,URL,mcEnTierra:v=>v,document:{querySelector:()=>null,baseURI:"https://app.invalid/"},location:{href:"https://app.invalid/"},
  localStorage:{get length(){return cache.size;},key:i=>[...cache.keys()][i],getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)}});
 vm.runInContext(notes.slice(versions,versionsEnd)+notes.slice(a,b),x.c);
 assert.equal((await x.c.ensureReleaseNotes()).length,0);clean(logs);assert.equal(logs.length,2);
 const exact=[{v:"4.26.52",t:sensitive,items:[sensitive],tandas:[]}];x.c._rnSha=createHash("sha256").update(JSON.stringify(exact)).digest("hex");
 x.c.fetch=async()=>({ok:true,text:async()=>JSON.stringify(exact)});assert.equal(JSON.stringify(await x.c.ensureReleaseNotes()),JSON.stringify(exact));clean(logs);assert.equal(logs.length,2);
 // Lo que no es JSON: el error de `JSON.parse` lleva dentro un trozo de lo recibido.
 x.c.RELEASE_NOTES=[];x.c._rnLoad=null;x.c.fetch=async()=>({ok:true,text:async()=>sensitive});
 assert.equal((await x.c.ensureReleaseNotes()).length,0);clean(logs);assert.equal(logs.length,3);
 x.c.fetch=async()=>({ok:true,text:async()=>JSON.stringify([{...exact[0],t:sensitive+" catálogo distinto"}])});
 assert.equal((await x.c.ensureReleaseNotes()).length,0);clean(logs);assert.equal(logs.length,4);
});
await t("feedback conserva importes deliberados y redacta IBAN/credenciales",async()=>{
 const x=client();for(const text of ["Importe 9876.54 €","Importe €9876.54","IBAN ES91 2100 0418 4502 0005 1332","Bearer sec03_secret_credential","token: sec03_secret_credential"]){await x.c.cloud.feedback(text);}
 clean(x.rows,[5]);assert.ok(!JSON.stringify(x.rows).includes("1332"));assert.match(x.rows[0].message,/9876.54 €/);assert.match(x.rows[1].message,/€9876.54/);
});


await t("SDK Sentry auto-hospedado: sobre real sin contenido sensible",async()=>{
 const x=client();x.c.mcInitSentry();const options=x.options(),envelopes=[];
 Object.assign(x.c,{setTimeout,clearTimeout,setInterval,clearInterval,performance,URL,URLSearchParams,TextEncoder});
 vm.runInContext(read("public/vendor/sentry.bundle.min.js"),x.c);const S=x.c.Sentry;
 assert.equal(S.SDK_VERSION,"9.47.1");
 S.init({...options,dsn:"https://synthetic@telemetry.invalid/1",transport:()=>({send:async envelope=>{envelopes.push(envelope);return {};},flush:async()=>true})});
 S.setUser({email:markers[1],id:sensitive,segment:sensitive});S.getCurrentScope().setTransactionName(sensitive);S.setContext("bank",{note:sensitive});S.setExtra("token",sensitive);S.addBreadcrumb({message:sensitive});S.captureException(error());await S.flush(2000);assert.equal(envelopes.length,1);clean(envelopes);await S.close(2000);
});


await t("contexto explícito de soporte conserva fecha, hora, importe, SHA y nota",async()=>{
 const x=client();const sha="a1b2c3d4".repeat(5);const text="falla desde 2026-09-27 10:30; Gastado subió 5,45 € al pagar; SHA "+sha+"; nota=SEC03_NOTA_BANCARIA; token=sec03_secret_credential";
 await x.c.cloud.feedback(text);await x.c.cloud.betaReport({verdict:"rejected",version:"4.26.57",tanda:"sec03",summary:text,detalle:[{item:"Abrir Plan",nota:text}]});clean(x.rows,[4]);
 for(const row of x.rows){assert.match(row.message,/2026-09-27 10:30/);assert.match(row.message,/5,45 €/);assert.ok(row.message.includes(sha));assert.ok(row.message.includes("SEC03_NOTA_BANCARIA"));}
});

console.log("logs-privacidad: "+(failed?failed+" fallo(s)":"OK"));process.exitCode=failed?1:0;
