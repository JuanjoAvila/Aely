import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { planFromFiles } from "../scripts/relevant-tests.mjs";

// Login de TR que pasó a v2 (31/10/2026): «login HTTP 400 · jar[…] snap[…] edad=0min restore=sí(7)»
// salía tal cual en la tarjeta y TR no llegaba a pedir el código. Aquí se vigila el contrato
// web↔puente y lo que pinta/manda la tarjeta; el HTTP real contra TR no se puede probar sin su cuenta.
const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const web=read("src/modules/06-sync-brokers.js"),ficha=read("src/lazy/brokers.js"),core=read("src/modules/00-core.js");
const java=read("android/app/src/main/java/com/micartera/app/TradeRepublicPlugin.java");
let failed=0;
async function t(name,fn){try{await fn();console.log("  ✓ "+name);}catch(e){failed++;console.log("  ✗ "+name+": "+e.message);}}

const helpers=web.slice(web.indexOf("function trLogFailure("),web.indexOf("/* LA PUERTA de los paneles"));
function mount(bridge){
  const events=[],sets={},c=vm.createContext({cloud:{logEvent:(k,m,d)=>{events.push(JSON.parse(d));}},localStorage:{setItem(){},getItem(){return null;},removeItem(){}}});
  vm.runInContext(helpers,c);
  let hook=0;
  // Orden de useState de TRSync: step, phone, pin, code, … El setter guarda el último valor por índice.
  const init={1:"612345678",2:"1234",3:"5678"};
  Object.assign(c,{trBridge:()=>bridge,trPhoneSaved:()=>"",useEffect(){},markTrAuthExpired(){},markTrConnected(){},brokerSuggest:()=>null,t:k=>k,
    useState:initial=>{const i=hook++;return [i in init?init[i]:initial,v=>{sets[i]=v;}];}});
  const s=ficha.indexOf("function TRSync("),e=ficha.indexOf("  const mappedN=",s);
  vm.runInContext(ficha.slice(s,e)+"return {doLogin,doVerify,doSync};}\nglobalThis.card=TRSync({state:{investments:[]}});",c);
  return {card:c.card,events,sets,c};
}
const tick=()=>new Promise(r=>setImmediate(r));
const sanitize=Function("USO_OK",core.slice(core.indexOf("function mcLogCode("),core.indexOf("var _mcSentryReady"))+"return mcLogEvent;")([]);

await t("el puente nativo cae a v2 cuando v1 contesta 400/405/426, no en 401/429",()=>{
  assert.ok(java.includes("/api/v2/auth/web/login"));
  assert.match(java,/\[400,404,405,410,426\]\.indexOf\(v1\)<0/);
  for(const h of ["X-TR-Device-Info","X-TR-App-Version","X-TR-Platform"]) assert.ok(java.includes("'"+h+"'"),h);
  assert.ok(java.includes("/authenticator-verification"));
});
await t("el texto de error nativo ya no lleva el jar pegado",()=>{
  assert.ok(!/\+ " · " \+ jarDiag\(\)/.test(java));
  assert.ok(!/restore=|edad=|snap\[/.test(java.replace(/\/\/.*$/gm,"")));
});
await t("el reintento tras «Failed to fetch» de un login vuelve a caducar la sesión muerta",()=>{
  assert.match(java,/reloadThen\(\(\) -> \{ if \(isLogin\) dropDeadSession\(\); run\(id, body\); \}\)/);
  assert.match(java,/loginIds\.add\(id\)/);
});
await t("caducidad del sync: la telemetría lleva el diag cerrado (tarjeta y sync general)",async()=>{
  const {card,events}=mount({sync:async()=>({ok:false,authExpired:true,error:"x",diag:{api:"v1",http:401,snapAgeMin:90,restore:"yes",jar:"tr_device"}})});
  await card.doSync();await tick();
  const row=sanitize("error","tr_sync",JSON.stringify(events[0]));
  assert.deepEqual(JSON.parse(row.detail),{schema:1,code:"auth_expired",origin:"tr_card_sync",snapshotAge:"h1_lt_24h",api:"v1",http:"401",restore:"yes",stage:"other"});
  assert.ok(read("src/modules/11-app-main.js").includes('trLogFailure("broker_manual_sync","auth_expired",res.diag,res)'));
});
// ¿De qué intento es esta respuesta? (24/12/2026). `abre()` es una ficha nueva: comparten función, no estado.
function fichas(){
  const log=[],espera=[],hold=what=>new Promise(ok=>espera.push({what,ok}));
  const bridge={login:()=>hold("login"),verify:()=>hold("verify"),sync:()=>{log.push("lee");return new Promise(()=>{});},logout:async()=>({ok:true})};
  let hook=0;
  const c=vm.createContext({console,setTimeout,localStorage:{setItem(){},getItem(){return null;},removeItem(){}},trBridge:()=>bridge,trPhoneSaved:()=>"",useEffect(){},
    TR_V2_CLIENT:{},t:k=>k,trErrKey:()=>"tr_err",trLogFailure(){log.push("fallo");},trAuthExpiredSaved:()=>false,markTrAuthExpired(){},trSignalStatus(){},
    markTrConnected(){log.push("conectado");},trNotifyApproved(k){log.push(k);},
    useState:i=>{const n=hook++;return [n===1?"612345678":n===2?"1234":n===3?"5678":i,v=>{if(n===9&&v)log.push("pinta");if(n===6&&v)log.push("error");}];}});
  const a=ficha.indexOf("function TRSync("),z=ficha.indexOf("  const inpStyle=",a);
  vm.runInContext(ficha.slice(a,z)+"return {doLogin,doVerify,disconnect,wait};}",c);
  const abre=()=>{hook=0;return vm.runInContext("TRSync({state:{investments:[]},set(){}})",c);};
  const contesta=async(what,r)=>{const i=espera.findIndex(x=>x.what===what);assert.ok(i>=0,"nadie espera "+what);espera.splice(i,1)[0].ok(r);await tick();await tick();};
  return {abre,contesta,log,espera};
}
const PUSH={ok:true,api:"v2",flow:"push",processId:"p",countdown:120};
for(const flow of ["push","code"]) await t("ficha cerrada y aprobado después ("+flow+"): conectado de verdad, sin pintar ni leer para nadie",async()=>{
  const f=fichas(),a=f.abre();a.doLogin();await tick();await f.contesta("login",Object.assign({},PUSH,{flow}));
  if(flow==="code"){a.doVerify();await tick();}
  a.wait.live=false;await f.contesta("verify",{ok:true});
  assert.deepEqual(f.log,["conectado"]);
});
await t("ficha abierta: aprobar conecta, pinta y lee una vez",async()=>{
  const f=fichas(),a=f.abre();a.doLogin();await tick();await f.contesta("login",PUSH);await f.contesta("verify",{ok:true});
  assert.deepEqual(f.log,["conectado","pinta","lee"]);
});
await t("cerrar, volver a abrir y empezar otro: lo que conteste el viejo, bien o mal, no toca nada",async()=>{
  for(const r of [{ok:true},{ok:false,error:"x"}]){
    const f=fichas(),a=f.abre();a.doLogin();await tick();await f.contesta("login",PUSH);a.wait.hidden=true;a.wait.live=false;
    const b=f.abre();b.doLogin();await tick();await f.contesta("verify",r);
    assert.deepEqual(f.log,[]);
    await f.contesta("login",PUSH);await f.contesta("verify",{ok:true});
    assert.deepEqual(f.log,["conectado","pinta","lee"]);
  }
});
await t("otro intento en la misma ficha: el viejo deja paso y el nuevo se comprueba",async()=>{
  const f=fichas(),a=f.abre();a.doLogin();await tick();await f.contesta("login",PUSH);
  a.doLogin();await tick();await f.contesta("login",PUSH);
  assert.equal(f.espera.length,1,"una sola espera a la vez");
  await f.contesta("verify",{ok:true});assert.deepEqual(f.log,[]);
  await f.contesta("verify",{ok:true});assert.deepEqual(f.log,["conectado","pinta","lee"]);
});
await t("desconectar cancela: una aprobación tardía no vuelve a conectar",async()=>{
  const f=fichas(),a=f.abre();a.doLogin();await tick();a.disconnect();await f.contesta("login",PUSH);
  assert.equal(f.espera.length,0);assert.deepEqual(f.log,[]);
  a.doLogin();await tick();await f.contesta("login",PUSH);a.disconnect();await f.contesta("verify",{ok:true});
  assert.deepEqual(f.log,[]);
});
await t("beta corre este guardián al tocar la tarjeta, el sanitizador o el puente",()=>{
  const runner=read("scripts/run-tests.mjs");
  assert.ok(runner.includes('["tr-login-v2", ["node", "tests/tr-login-v2.test.mjs"]]'));
  for(const f of ["src/modules/06-sync-brokers.js","src/modules/00-core.js","src/modules/11-app-main.js","android/app/src/main/java/com/micartera/app/TradeRepublicPlugin.java"]){
    const steps=planFromFiles([f]).steps;
    assert.ok(steps==="all"||steps.includes("tr-login-v2"),f+" → "+JSON.stringify(steps));
  }
});
await t("versión y plataforma por defecto: web y nativo dicen lo mismo",()=>{
  const w=web.match(/TR_V2_CLIENT=\{appVersion:"([^"]+)", platform:"([^"]+)"\}/);
  assert.ok(w);
  assert.ok(java.includes('TR_V2_APP_VERSION = "'+w[1]+'"'));
  assert.ok(java.includes('TR_V2_PLATFORM = "'+w[2]+'"'));
});
await t("APK 62: el 400 del login sale en una línea y sin cookies",async()=>{
  const {card,events,sets}=mount({login:async()=>({ok:false,status:400,error:"login HTTP 400 · jar[tr_preferred_color_mode,tr_device] snap[tr_device,tr_refresh] edad=0min restore=sí(7)"})});
  card.doLogin();await tick();await tick();
  assert.equal(sets[7],"tr_err_update");
  assert.deepEqual(events,[{schema:1,code:"login_failed",origin:"tr_card_login",snapshotAge:"unknown"}]);
});
await t("APK nueva: el diag viaja a telemetría solo como enums",async()=>{
  const diag={api:"v2",http:400,trCode:"MISSING_REQUIRED_HEADER",v1http:400,jar:"tr_device,tr_refresh",snap:"tr_device",snapAgeMin:3,restore:"yes",restoreN:7};
  const {card,events,sets}=mount({login:async()=>({ok:false,status:400,error:"login v2 HTTP 400",diag})});
  card.doLogin();await tick();await tick();
  // Con el puente nuevo ya está en la última APK: «actualiza la app» no le serviría (se arregla por OTA).
  assert.equal(sets[7],"tr_err");
  const row=sanitize("error","tr_sync",JSON.stringify(events[0]));
  assert.deepEqual(JSON.parse(row.detail),{schema:1,code:"login_failed",origin:"tr_card_login",snapshotAge:"lt_5m",api:"v2",http:"400",trCode:"MISSING_REQUIRED_HEADER",restore:"yes"});
});
await t("el sanitizador tira lo que podría llevar teléfono, PIN o correo",()=>{
  for(const bad of ["+34612345678","PIN1234","a@b.es","missing_header","X"]){
    const row=sanitize("error","tr_sync",JSON.stringify({schema:1,code:"login_failed",origin:"tr_card_login",snapshotAge:"unknown",trCode:bad,http:"612345678",api:"v9",restore:"sí(7)"}));
    assert.deepEqual(JSON.parse(row.detail),{schema:1,code:"login_failed",origin:"tr_card_login",snapshotAge:"unknown"},bad);
  }
});
await t("v2 con aviso: tras el login se espera la aprobación sin pedir código",async()=>{
  // Cuenta atrás de 1 s (bancos R1): con ella agotada, el primer `pending` para la tarjeta en vez de encadenar otra espera.
  const calls=[];
  const {card,sets}=mount({login:async o=>{calls.push(["login",o]);return {ok:true,api:"v2",flow:"push",processId:"p-1",countdown:1};},verify:async o=>{calls.push(["verify",o]);return {ok:false,pending:true,diag:{api:"v2",trCode:"PENDING"}};}});
  card.doLogin();for(let i=0;i<4;i++)await tick();
  assert.equal(calls[0][1].appVersion,"2.2631.13");assert.equal(calls[0][1].platform,"web-pro");
  assert.equal(calls[1][0],"verify");
  assert.deepEqual({p:calls[1][1].processId,c:calls[1][1].code,f:calls[1][1].flow,a:calls[1][1].api},{p:"p-1",c:"",f:"push",a:"v2"});
  assert.equal(sets[7],"tr_push_pending");
});
await t("v1 (APK 62) sigue pidiendo el código y no verifica solo",async()=>{
  const calls=[];
  const {card,sets}=mount({login:async()=>({ok:true,processId:"p-2"}),verify:async o=>{calls.push(o);return {ok:true};}});
  card.doLogin();for(let i=0;i<4;i++)await tick();
  assert.equal(calls.length,0);assert.equal(sets[0],"code");
});

// El JS que inyecta el puente es una concatenación de strings Java: un typo ahí solo se veía al
// pulsar Conectar en el móvil. Se reconstruye desde la fuente y se ejecuta contra un fetch falso.
const javaConst=name=>{
  const a=java.indexOf("private static final String "+name+" ="),b=java.indexOf("\n\n",a);
  return java.slice(a,b).replace("private static final String "+name+" =","").replace(/^\s*\/\/.*$/gm,"").replace(/\+[ \t]*\/\/[^\n]*/g,"+").replace(/;[ \t]*(\/\/[^\n]*)?\s*$/,"");
};
const runArg=(from,to,end)=>{const s=java.slice(java.indexOf(from),java.indexOf(to));const a=s.indexOf("run(id, WFETCH + V2JS +")+"run(id, ".length;return s.slice(a,s.indexOf(end,a)).replace(/^\s*\/\/.*$/gm,"");};
const V2_LOGIN=eval(javaConst("V2_LOGIN")),WFETCH=eval(javaConst("WFETCH")),V2JS=eval(javaConst("V2JS"));
const jsStr=s=>JSON.stringify(s),av="2.2631.13",pf="web-pro",phone="+34600000000",pin="0000";
const body="JSON.stringify({phoneNumber:"+jsStr(phone)+",pin:"+jsStr(pin)+"})";
const loginJs=eval(runArg("public void login(","public void verify(","\n        ); });"));
const verifyExpr=runArg("public void verify(","public void sync(","\n            ));\n            return;");
const verifyJs=(flow,code,processId)=>eval(verifyExpr.replace('"authenticator".equals(flow)',JSON.stringify(flow==="authenticator")));
async function inject(js,routes){
  const calls=[],store=new Map();
  const g={window:{},navigator:{userAgent:"Mozilla/5.0 (Linux; Android 16; wv) AppleWebKit/537.36 Chrome/150.0.0.0 Mobile Safari/537.36",language:"es-ES",languages:["es-ES","es"],hardwareConcurrency:8},
    screen:{width:1440,height:3168,colorDepth:24},localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v)},crypto:globalThis.crypto,btoa:globalThis.btoa,
    fetch:async(url,opts)=>{calls.push({url,headers:opts.headers,body:opts.body});const r=routes(url,calls.length);return {status:r[0],text:async()=>JSON.stringify(r[1]||{})};},setTimeout:f=>setTimeout(f,0)};
  const out=await new Function(...Object.keys(g),"return (async()=>{"+js+"})();")(...Object.values(g));
  return {out:JSON.parse(out),calls};
}
await t("puente: v1 400 → v2 con cabeceras de navegador y aprobación por aviso",async()=>{
  const r=await inject(loginJs,url=>url.endsWith("/v1/auth/web/login")?[400,{errors:[{errorCode:"BAD_REQUEST"}]}]:url.endsWith("/v2/auth/web/login")?[200,{processId:"p-1"}]:url.includes("/processes/p-1")?[200,{status:"PENDING"}]:[404]);
  assert.deepEqual(r.out,{ok:true,api:"v2",flow:"push",processId:"p-1",countdown:120});
  const h=r.calls[1].headers,info=JSON.parse(atob(h["X-TR-Device-Info"]));
  assert.equal(h["X-TR-App-Version"],av);assert.equal(h["X-TR-Platform"],pf);
  assert.equal(info.stableDeviceId.length,128);assert.equal(info.browserVersion,"150.0.0.0");assert.equal(info.os,"Android");
  assert.ok(!JSON.stringify(info).includes(phone));
});
await t("puente: 401 de v1 no gasta otro intento en v2; v1 bueno sigue con código",async()=>{
  let r=await inject(loginJs,()=>[401,{errors:[{errorCode:"AUTHENTICATION_ERROR",errorMessage:"x"}]}]);
  assert.equal(r.calls.length,1);assert.deepEqual(r.out.diag,{api:"v1",http:401,trCode:"AUTHENTICATION_ERROR"});
  r=await inject(loginJs,()=>[200,{processId:"p-v1",countdownInSeconds:30}]);
  assert.deepEqual(r.out,{ok:true,api:"v1",flow:"code",processId:"p-v1",countdown:30});
});
await t("puente: v2 rechazado devuelve diag de las dos APIs",async()=>{
  const r=await inject(loginJs,url=>url.endsWith("/v1/auth/web/login")?[426,{errors:[{errorCode:"CLIENT_VERSION_OUTDATED"}]}]:[400,{errors:[{errorCode:"MISSING_REQUIRED_HEADER"}]}]);
  assert.equal(r.out.ok,false);assert.deepEqual(r.out.diag,{api:"v2",http:400,trCode:"MISSING_REQUIRED_HEADER",v1http:426,v1Code:"CLIENT_VERSION_OUTDATED"});
});
await t("puente: verify v2 sondea hasta CONFIRMED, manda el código del autenticador y canta el proceso caducado",async()=>{
  let r=await inject(verifyJs("push","","p-1"),(url,n)=>[200,{status:n<3?"PENDING":"CONFIRMED"}]);
  assert.deepEqual(r.out,{ok:true});assert.equal(r.calls.length,3);
  r=await inject(verifyJs("authenticator","123456","p-2"),url=>url.endsWith("/authenticator-verification")?[200,{}]:[200,{status:"COMPLETED"}]);
  assert.deepEqual(r.out,{ok:true});assert.ok(r.calls[0].url.endsWith("/processes/p-2/authenticator-verification"));assert.equal(JSON.parse(r.calls[0].body).code,"123456");
  r=await inject(verifyJs("push","","p-3"),()=>[410,{errors:[{errorCode:"PROCESS_GONE"}]}]);
  assert.equal(r.out.ok,false);assert.equal(r.out.diag.trCode,"PROCESS_GONE");
});

// T0 de brókers (29/11/2026): los 47 auth_expired de 30 días llegaban sin `http` y no se sabía si
// murió el refresco (401) o el WebSocket. Los textos son los que escribe hoy sync() en el puente.
const TR_SYNC_ERR={
  refresh401:"Tu sesión de TR caducó. Vuelve a conectar: PIN y código nuevo (el teléfono queda puesto).",
  wsAuth:"Tu sesión de TR caducó (refresh: ok). Vuelve a conectar: PIN y código nuevo.",
  waf403:"TR aún no deja pasar (control anti-bot · HTTP 403). Espera unos segundos y vuelve a sincronizar.",
  wafNet:"TR aún no deja pasar (control anti-bot · Failed to fetch [sdk=1 tok=0]). Espera unos segundos y vuelve a sincronizar."};
const syncRow=async res=>{const {card,events}=mount({sync:async()=>res});await card.doSync();await tick();assert.equal(events.length,1);return JSON.parse(sanitize("error","tr_sync",JSON.stringify(events[0])).detail);};
await t("sync caducado en el refresco: stage refresh y http 401, con la edad de la foto",async()=>{
  const d=await syncRow({ok:false,authExpired:true,error:TR_SYNC_ERR.refresh401,diag:{jar:"tr_device",snap:"tr_refresh,tr_session",snapAgeMin:2000,restore:"yes",restoreN:3}});
  assert.deepEqual(d,{schema:1,code:"auth_expired",origin:"tr_card_sync",snapshotAge:"ge_24h",http:"401",restore:"yes",stage:"refresh"});
});
await t("sync caducado en el WebSocket con refresco ok: stage ws y http null (no ausente)",async()=>{
  const d=await syncRow({ok:false,authExpired:true,error:TR_SYNC_ERR.wsAuth,diag:{snapAgeMin:30,restore:"hot_jar"}});
  assert.deepEqual(d,{schema:1,code:"auth_expired",origin:"tr_card_sync",snapshotAge:"m5_lt_60m",restore:"hot_jar",stage:"ws",http:null});
  assert.ok(Object.prototype.hasOwnProperty.call(d,"http"));
});
await t("refresco bloqueado por el WAF: stage refresh con su HTTP, o null si no hubo respuesta",async()=>{
  assert.deepEqual(await syncRow({ok:false,wafBlocked:true,error:TR_SYNC_ERR.waf403,diag:{snapAgeMin:90}}),{schema:1,code:"soft_fail",origin:"tr_card_sync",snapshotAge:"h1_lt_24h",stage:"refresh",http:"403"});
  assert.deepEqual(await syncRow({ok:false,wafBlocked:true,error:TR_SYNC_ERR.wafNet}),{schema:1,code:"soft_fail",origin:"tr_card_sync",snapshotAge:"unknown",stage:"refresh",http:null});
});
await t("un diag.stage estructurado de una APK futura gana al texto",async()=>{
  const d=await syncRow({ok:false,authExpired:true,error:TR_SYNC_ERR.wsAuth,diag:{stage:"refresh",http:401}});
  assert.equal(d.stage,"refresh");assert.equal(d.http,"401");
});
await t("texto desconocido: stage other y sin http inventado; el login no lleva stage",async()=>{
  const d=await syncRow({ok:false,authExpired:true,error:"algo nuevo"});
  assert.equal(d.stage,"other");assert.ok(!("http" in d));
  const {card,events}=mount({login:async()=>({ok:false,error:"login v2 HTTP 400",diag:{api:"v2",http:400}})});card.doLogin();await tick();await tick();
  assert.ok(!("stage" in events[0]));
});
await t("el detalle del sync no saca nunca cookies, teléfono ni el texto del error",async()=>{
  const secret="tr_refresh=eyJhbGciOiJIUzI1NiJ9.SECRETO; +34612345678 ES7921000813610123456789";
  const d=await syncRow({ok:false,authExpired:true,error:TR_SYNC_ERR.wsAuth+" "+secret,cookies:secret,diag:{jar:secret,snap:secret,stage:secret,http:secret,snapAgeMin:10}});
  const txt=JSON.stringify(d);
  for(const bad of ["eyJ","SECRETO","612345678","ES79","tr_refresh","caducó"]) assert.ok(!txt.includes(bad),bad+" en "+txt);
  assert.deepEqual(Object.keys(d).sort(),["code","http","origin","schema","snapshotAge","stage"]);
  // Un `http:null` que no venga de un stage válido no pasa el sanitizador.
  assert.ok(!("http" in JSON.parse(sanitize("error","tr_sync",JSON.stringify({schema:1,code:"auth_expired",origin:"tr_card_sync",http:null})).detail)));
});
await t("los textos que se casan siguen siendo los que escribe el puente",()=>{
  assert.ok(java.includes("error:'"+TR_SYNC_ERR.refresh401+"'"));
  assert.ok(java.includes("r.error='"+TR_SYNC_ERR.wsAuth+"'"));
  assert.ok(java.includes("r.error='TR aún no deja pasar (control anti-bot · '+rerr+')."));
  assert.ok(java.includes("return 'HTTP '+s;")||java.includes("last='HTTP '+s;"));
  assert.ok(java.includes("error:'error de conexión con TR'")&&java.includes("error:'TR cerró la conexión ('+e.code+')"));
});

console.log("tr-login-v2: "+(failed?failed+" FAIL":"PASS"));
if(failed)process.exit(1);
