// SESIONES DE BRÓKER QUE AGUANTAN (piezas 3 y 4, 01/12/2026), con datos sintéticos.
// TR: el registro del keepalive nativo se sube a app_events y solo entonces se borra del móvil.
// MI: relogin silencioso (opt-in) a las 9 h o al caducar; captcha/OTP/clave mala NO reintentan.
// La lógica del worker Java la prueba android/app/src/test/.../TrKeepaliveTest.java.
import assert from "node:assert/strict";
import fs from "node:fs";

const src=fs.readFileSync("src/modules/06-sync-brokers.js","utf8");
const core=fs.readFileSync("src/modules/00-core.js","utf8");
const H=3600e3, NOW=Date.UTC(2026,11,1,12,0,0);

const sesionRow=Function(core.slice(core.indexOf("const SESION_KINDS="),core.indexOf("function mcSentryEvent("))+"return mcSesionRow;")();
const miSlice=src.slice(src.indexOf("const MI_APP_HDR="),src.indexOf("function MyInvestorSync("));
const trSlice=src.slice(src.indexOf("const _kaDrain={};"),src.indexOf("function trDiagFields("));

function mundo(opts){
  opts=opts||{};
  const ls=new Map(Object.entries(opts.ls||{}));
  const localStorage={getItem:k=>ls.has(k)?ls.get(k):null,setItem:(k,v)=>ls.set(k,String(v)),removeItem:k=>ls.delete(k)};
  const calls=[],logs=[],notifs=[],signals=[];
  const creds={status:async()=>({saved:opts.saved!==false}),login:async(a)=>{calls.push(["login",a]);const r=opts.login;return typeof r==="function"?r():r;}};
  const window={Capacitor:{Plugins:opts.noPlugin?{}:{MyInvestorCreds:creds}}};
  const cloud={enabled:()=>true,
    myinvestorStore:async(p)=>{calls.push(["store",Object.keys(p).sort().join(",")]);return opts.store===false?{connected:false}:{connected:true};},
    logSesion:async(kind,rows)=>{logs.push(...rows.map(r=>sesionRow(kind,r)));return true;}};
  const natPlugin=()=>({showNotification:async(n)=>{notifs.push(n.tag);}});
  const f=Function("window","localStorage","cloud","natPlugin","t","miSignalStatus","trKeepaliveDrain","miExpiredSaved","document","Date",
    miSlice+"return {miParseLogin,miReloginPlan,miReloginOutcome,miSilentRelogin,miMarkLogin,miRelState,MI_RELOGIN_AT_MS};");
  const FakeDate=class extends Date{ static now(){ return opts.now||NOW; } };
  const api=f(window,localStorage,cloud,natPlugin,k=>k,d=>signals.push(d),()=>{},()=>false,undefined,FakeDate);
  return Object.assign(api,{ls,calls,logs,notifs,signals});
}

let fallos=0;
const caso=async(nombre,fn)=>{ try{ await fn(); console.log("  ✓ "+nombre); }catch(e){ fallos++; console.error("  ✗ "+nombre+"\n    "+(e&&e.stack||e)); } };
const loginOk={status:200,data:JSON.stringify({payload:{data:{accessToken:"AT-sintetico",refreshToken:"RT-sintetico",refreshExpiresIn:1800}}})};

await caso("plan: sin opt-in nunca; antes de 9 h espera; a las 9 h o caducada, relogin",()=>{
  const {miReloginPlan:p}=mundo();
  const base={now:NOW,optIn:true,status:"active",loginAt:NOW-8*H};
  assert.equal(p(Object.assign({},base,{optIn:false,status:"expired"})),"off");
  assert.equal(p(base),"wait");
  assert.equal(p(Object.assign({},base,{loginAt:NOW-9*H})),"relogin");
  assert.equal(p(Object.assign({},base,{loginAt:0,status:"expired"})),"relogin","caducada sin hora de login también");
  assert.equal(p(Object.assign({},base,{loginAt:0})),"wait","activa sin hora de login: no se adivina");
  assert.equal(p(Object.assign({},base,{status:"none",loginAt:NOW-20*H})),"wait");
});
await caso("plan: bloqueo manual y espera entre intentos",()=>{
  const {miReloginPlan:p}=mundo();
  const due={now:NOW,optIn:true,status:"expired"};
  assert.equal(p(Object.assign({},due,{block:"captcha"})),"blocked");
  assert.equal(p(Object.assign({},due,{nextAt:NOW+60e3})),"backoff");
  assert.equal(p(Object.assign({},due,{lastTry:NOW-5*60e3})),"backoff","no dos intentos en 10 min");
  assert.equal(p(Object.assign({},due,{lastTry:NOW-11*60e3})),"relogin");
});
await caso("resultado: OTP, captcha y clave rechazada bloquean; red y 5xx esperan 15/30/60/120 min",()=>{
  const {miReloginOutcome:o,miParseLogin:parse}=mundo();
  assert.deepEqual(o(parse(202,{payload:{data:{otpId:"x"}}})),{outcome:"otp",block:"otp"});
  assert.deepEqual(o(parse(403,{status:{code:"SECURITY_001"}})),{outcome:"captcha",block:"captcha"});
  assert.equal(o(parse(401,{})).block,"rejected","insistir con la clave mala podría bloquear su cuenta");
  assert.equal(o(parse(429,{})).block,undefined);
  assert.equal(o({status:0},0).retryMs,15*60e3);
  assert.equal(o(parse(503,{}),1).retryMs,30*60e3);
  assert.equal(o({status:0},9).retryMs,120*60e3);
  assert.equal(o(parse(200,{payload:{data:{accessToken:"a"}}})).outcome,"ok");
});
await caso("relogin bueno: sube tokens, reinicia el reloj de 10 h y lo apunta sin datos",async()=>{
  const w=mundo({login:loginOk,ls:{_miLoginAt:String(NOW-9.5*H),_miDeviceId:"dev-sintetico-1"}});
  const r=await w.miSilentRelogin("active");
  assert.equal(r.ok,true);
  assert.deepEqual(w.calls[0],["login",{deviceId:"dev-sintetico-1",app:"version=3.150.0,platform=web"}]);
  assert.deepEqual(w.calls[1],["store","accessToken,deviceId,refreshExpiresIn,refreshToken"]);
  assert.ok(Number(w.ls.get("_miLoginAt"))>NOW-60e3,"el reloj vuelve a empezar");
  assert.deepEqual(w.signals,[false]);
  assert.equal(w.logs.length,1);
  const d=JSON.parse(w.logs[0].detail);
  assert.equal(w.logs[0].kind,"mi_relogin");
  assert.deepEqual([d.outcome,d.trigger,d.ageMin,d.http],["ok","pre10h",570,200]);
  assert.ok(!/sintetico/.test(w.logs[0].detail),"ni tokens ni dispositivo en el registro");
});
await caso("captcha: avisa UNA vez y no vuelve a intentarlo hasta que entre a mano",async()=>{
  const w=mundo({login:{status:403,data:{status:{code:"SECURITY_001"}}},ls:{_miDeviceId:"d1"}});
  assert.equal((await w.miSilentRelogin("expired")).blocked,"captcha");
  w.ls.delete("_miReloginTry");
  assert.equal((await w.miSilentRelogin("expired")).plan,"blocked");
  assert.equal(w.calls.filter(c=>c[0]==="login").length,1);
  assert.deepEqual(w.notifs,["mi"]);
  w.miMarkLogin();
  assert.equal(w.miRelState().block,"","un login a mano lo desbloquea");
});
await caso("sin opt-in o sin la APK nueva no se toca nada",async()=>{
  const a=mundo({saved:false,login:loginOk,ls:{_miDeviceId:"d1"}});
  assert.equal((await a.miSilentRelogin("expired")).plan,"off");
  const b=mundo({noPlugin:true,ls:{_miDeviceId:"d1"}});
  assert.equal((await b.miSilentRelogin("expired")).plan,"off");
  assert.equal(a.calls.length+b.calls.length,0);
});
await caso("red caída: espera creciente, sin aviso ni bloqueo",async()=>{
  const w=mundo({login:()=>Promise.reject(new Error("offline")),ls:{_miDeviceId:"d1"}});
  assert.equal((await w.miSilentRelogin("expired")).ok,false);
  assert.equal(w.ls.get("_miReloginFails"),"1");
  assert.ok(Number(w.ls.get("_miReloginNext"))>NOW);
  assert.equal(w.notifs.length,0);
  assert.equal(JSON.parse(w.logs[0].detail).outcome,"net");
});
await caso("dos llamadas a la vez = un solo login",async()=>{
  const w=mundo({login:loginOk,ls:{_miDeviceId:"d1"}});
  await Promise.all([w.miSilentRelogin("expired"),w.miSilentRelogin("expired")]);
  assert.equal(w.calls.filter(c=>c[0]==="login").length,1);
});

await caso("app_events: solo vocabulario cerrado y hora real",()=>{
  const ok=sesionRow("tr_keepalive",{message:"tr_refresh",outcome:"expired",http:401,t:NOW});
  assert.deepEqual(JSON.parse(ok.detail),{schema:1,outcome:"expired",at:"2026-12-01T12:00:00.000Z",http:401});
  assert.equal(sesionRow("tr_keepalive",{message:"tr_refresh",outcome:"tr_refresh=abc",http:401,t:NOW}),null);
  assert.equal(sesionRow("tr_keepalive",{message:"cookie",outcome:"ok",t:NOW}),null);
  // #1106: el motivo del widget viaja con código cerrado; un alcance o un importe no pasa.
  assert.ok(sesionRow("tr_keepalive",{message:"widget",outcome:"scope5",t:NOW}));
  assert.ok(sesionRow("tr_keepalive",{message:"widget_flags",outcome:"n0u1j0m0",t:NOW}));
  assert.equal(sesionRow("tr_keepalive",{message:"widget",outcome:"[2,1600]",t:NOW}),null);
  assert.equal(sesionRow("otro",{message:"tr_refresh",outcome:"ok",t:NOW}),null);
  assert.equal(sesionRow("tr_keepalive",{message:"tr_refresh",outcome:"ok",t:12}),null,"hora absurda fuera");
  assert.equal(JSON.parse(sesionRow("tr_keepalive",{message:"tr_refresh",outcome:"net",http:-1,t:NOW}).detail).http,null);
  assert.equal(JSON.parse(sesionRow("mi_relogin",{message:"mi_relogin",outcome:"ok",t:NOW,ageMin:"x",trigger:"raro"}).detail).trigger,undefined);
});

await caso("TR: el registro se borra del móvil solo si llegó a app_events",async()=>{
  for(const subido of [true,false]){
    const acks=[],rows=[];
    const bridge={keepaliveLog:async()=>({events:[{t:NOW,kind:"tr_login",outcome:"ok",http:200},{t:NOW+20*60e3,kind:"tr_refresh",outcome:"ok",http:200}],until:NOW+20*60e3}),keepaliveAck:async(a)=>{acks.push(a.until);}};
    const cloud={logSesion:async(kind,r)=>{rows.push(...r.map(x=>sesionRow(kind,x)));return subido;}};
    const drain=Function("trBridge","cloud",trSlice+"return trKeepaliveDrain;")(()=>bridge,cloud);
    assert.equal(await drain(),subido);
    assert.equal(rows.length,2);
    assert.deepEqual(rows.map(r=>r.message),["tr_login","tr_refresh"]);
    assert.deepEqual(acks,subido?[NOW+20*60e3]:[]);
  }
  const sinPuente=Function("trBridge","cloud",trSlice+"return trKeepaliveDrain;")(()=>({status(){}}),{logSesion(){}});
  assert.equal(await sinPuente(),false,"APK vieja sin keepaliveLog: no hace nada");
});

if(fallos){ console.error(fallos+" fallo(s)"); process.exit(1); }
console.log("brokers-sesiones OK");
