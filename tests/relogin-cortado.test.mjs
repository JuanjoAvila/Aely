// ESTRENAR VERSIÓN NO OBLIGA A ENTRAR A MANO EN MYINVESTOR (24/12/2026), con datos sintéticos.
// La recarga cortaba el relogin en vuelo: 4 de 11 veces tocaba entrar a mano; sin versión nueva, 0 de 17.
// Dos piezas: la versión nueva espera al relogin (con tope) y, si aun así se corta, un solo reintento.
import assert from "node:assert/strict";
import fs from "node:fs";

const lee=f=>fs.readFileSync(f,"utf8").replace(/\r\n/g,"\n");
const trozo=(s,a,b)=>{ const i=s.indexOf(a),j=s.indexOf(b,i); assert.ok(i>=0&&j>i,"no se encuentra "+a); return s.slice(i,j); };
const src=lee("src/modules/06-sync-brokers.js"), core=lee("src/modules/00-core.js"), boot=lee("src/modules/12-boot.js");
const sesionRow=Function(trozo(core,"const SESION_KINDS=","function mcSentryEvent(")+"return mcSesionRow;")();
const mi=trozo(src,"const MI_APP_HDR=","function MyInvestorSync(");
// Todo lo que va del aviso de «versión pendiente» al chequeo: es donde se aplica la versión.
const ota=trozo(boot,"window._mcSignalOtaPending=","window._mcRestoreOtaPending=")+trozo(boot,"window._mcDownloadOta=","window._mcCheckOtaUpdates=");
const S=1000, MIN=60*S, H=60*MIN, NOW=Date.UTC(2026,11,24,11,0,0);
const loginOk={status:200,data:JSON.stringify({payload:{data:{accessToken:"AT-sintetico",refreshToken:"RT-sintetico",refreshExpiresIn:1800}}})};
const COLGADO=()=>new Promise(()=>{});

// Un móvil: el reloj, lo guardado y el servidor sobreviven a `abre()`, que es una página nueva.
function movil(o){
  o=Object.assign({saved:true,login:()=>loginOk,servidor:"expired"},o);
  const ls=new Map(Object.entries(Object.assign({_miDeviceId:"d1",_miLoginAt:String(NOW-11*H)},o.ls)));
  const m={o,ls,now:NOW,logins:[],logs:[],puestas:[],avisos:[],notifs:[],timers:[]};
  const localStorage={getItem:k=>ls.has(k)?ls.get(k):null,setItem:(k,v)=>{ if(o.lleno&&o.lleno===k) throw Error("lleno"); ls.set(k,String(v)); },removeItem:k=>ls.delete(k)};
  const respira=async()=>{ for(let i=0;i<40;i++) await null; };
  m.pasa=async(ms)=>{
    const fin=m.now+ms; await respira();
    for(;;){
      const t=m.timers.filter(x=>x.t<=fin).sort((a,b)=>a.t-b.t)[0]; if(!t) break;
      m.timers.splice(m.timers.indexOf(t),1); m.now=Math.max(m.now,t.t); t.fn(); await respira();
    }
    m.now=fin;
  };
  m.abre=()=>{
    m.timers.length=0;   // la recarga se lleva los relojes de la página, no la llamada nativa
    const FakeDate=class extends Date{ static now(){ return m.now; } };
    const creds={status:async()=>({saved:o.saved}),login:()=>{ m.logins.push(m.now); return Promise.resolve(o.login(m.logins.length)); }};
    const up={set:async a=>{ m.puestas.push([a.id,m.now]); },download:async()=>({id:"b2"}),next:async()=>{}};
    const plugins=o.sinPlugin?{CapacitorUpdater:up}:{CapacitorUpdater:up,MyInvestorCreds:creds};
    const window={Capacitor:{Plugins:plugins},dispatchEvent(){},_mcNotifyUpdate(){}};
    const cloud={enabled:()=>true,logEvent(){},
      myinvestorStatus:async()=>o.sinRed?null:{status:o.servidor},
      myinvestorStore:async()=>{ o.servidor="active"; return {connected:true}; },
      logSesion:async(k,rows)=>{ m.logs.push(...rows.map(r=>sesionRow(k,r))); return true; }};
    const api=Function("window","localStorage","cloud","natPlugin","t","tf","miSignalStatus","trKeepaliveDrain","dgKeepaliveDrain","miExpiredSaved","document","Date","setTimeout","CustomEvent","mcOtaOpts",
      mi+ota+"return {miSilentRelogin,miMarkLogin,miRelState,brkDocPon};")(window,localStorage,cloud,()=>({showNotification:async n=>{ m.notifs.push(n.tag); }}),k=>k,(k,x)=>k+" "+x.v,()=>{},()=>{},()=>{},()=>false,undefined,FakeDate,
      (fn,ms)=>{ m.timers.push({t:m.now+(ms||0),fn}); return m.timers.length; },function(){},async()=>({}));
    window._mcSignalOtaReady("b1","9.9.9",{silent:true});
    return Object.assign(m,{window},api);
  };
  return m.abre();
}
// La página se recarga con el intento a medias, `ms` después de empezarlo.
async function cortado(o,ms){
  const m=movil(Object.assign({login:n=>n===1?COLGADO():loginOk},o));
  m.miSilentRelogin("expired"); await m.pasa(ms==null?3*S:ms);
  assert.equal(m.logins.length,1,"el primer intento ha salido");
  return m.abre();
}
const detalle=m=>JSON.parse(m.logs.at(-1).detail);

let fallos=0;
const caso=async(nombre,fn)=>{ try{ await fn(); console.log("  ✓ "+nombre); }catch(e){ fallos++; console.error("  ✗ "+nombre+"\n    "+(e&&e.message||e)); } };

await caso("la versión nueva espera a que acabe el relogin, bien o mal, y entonces entra",async()=>{
  for(const res of [loginOk,{status:503,data:"{}"},{status:401,data:"{}"}]){
    let suelta; const m=movil({login:()=>new Promise(r=>{ suelta=r; })});
    m.miSilentRelogin("expired"); await m.pasa(2*S);
    m.window.__mcApplyOta(x=>m.avisos.push(x)); m.window.__mcApplyOta(x=>m.avisos.push(x));
    await m.pasa(5*S);
    assert.deepEqual(m.puestas,[],"no se recarga con el relogin a medias");
    assert.deepEqual(m.avisos,["st_up_applying 9.9.9"],"el toque se contesta, una vez");
    suelta(res); await m.pasa(0);
    assert.deepEqual(m.puestas,[["b1",NOW+7*S]],"entra al acabar, y una sola vez");
    if(res===loginOk) assert.equal(Number(m.ls.get("_miLoginAt")),NOW+7*S,"la sesión nueva quedó guardada antes de recargar");
  }
});
await caso("un banco que no contesta no bloquea la versión: a los 20 s entra igual",async()=>{
  const m=movil({login:COLGADO});
  m.miSilentRelogin("expired"); await m.pasa(1*S);
  m.window.__mcApplyOta(); await m.pasa(19*S); assert.equal(m.puestas.length,0);
  await m.pasa(1*S); assert.deepEqual(m.puestas,[["b1",NOW+21*S]]);
});
await caso("sin relogin en marcha la versión entra al momento y sin aviso",async()=>{
  const m=movil(); m.window.__mcApplyOta(x=>m.avisos.push(x)); await m.pasa(0);
  assert.deepEqual([m.puestas,m.avisos],[[["b1",NOW]],[]]);
});
await caso("buscarla a mano en Ajustes también espera",async()=>{
  let suelta; const m=movil({login:()=>new Promise(r=>{ suelta=r; })});
  m.miSilentRelogin("expired"); await m.pasa(1*S);
  const up=m.window.Capacitor.Plugins.CapacitorUpdater;
  const p=m.window._mcDownloadOta(up,{version:"9.9.9"},{manual:true}); await m.pasa(3*S);
  assert.equal(m.puestas.length,0); suelta(loginOk); await m.pasa(0);
  assert.equal(await p,true); assert.equal(m.puestas.length,1);
});
await caso("cortado por la recarga: un reintento, pasados 45 s del intento, y vuelve a entrar sola",async()=>{
  const m=await cortado();
  const p=m.miSilentRelogin("expired"); assert.equal(m.miSilentRelogin("expired"),p,"arranque y ficha comparten el intento");
  await m.pasa(41*S); assert.equal(m.logins.length,1,"la llamada nativa de antes aún puede estar viva");
  await m.pasa(1*S); assert.deepEqual(m.logins,[NOW,NOW+45*S]);
  assert.deepEqual(await p,{ok:true});
  assert.deepEqual([detalle(m).outcome,detalle(m).trigger],["ok","cut"]);
  assert.equal(m.ls.has("_miReloginCut"),false,"entrar bien devuelve el reintento para la próxima");
  assert.ok(!/sintetico|d1/.test(m.logs.at(-1).detail),"ni tokens ni dispositivo en el registro");
});
await caso("si el reintento también se corta, no hay un tercero hasta la espera de siempre",async()=>{
  const m=await cortado({login:COLGADO});
  m.miSilentRelogin("expired"); await m.pasa(45*S); assert.equal(m.logins.length,2);
  for(let i=0;i<5;i++){ m.abre(); assert.equal((await m.miSilentRelogin("expired")).plan,"backoff"); await m.pasa(1*MIN); }
  assert.equal(m.logins.length,2);
});
await caso("el corte no cuenta como fallo; si el reintento falla, mandan los frenos de siempre",async()=>{
  const red=await cortado({login:n=>n===1?COLGADO():{status:0,error:"net"}});
  red.miSilentRelogin("expired"); await red.pasa(45*S);
  assert.equal(red.ls.get("_miReloginFails"),"1","solo cuenta el que falló");
  assert.equal(Number(red.ls.get("_miReloginNext")),NOW+45*S+15*MIN);
  red.abre(); assert.equal((await red.miSilentRelogin("expired")).plan,"backoff");
  const mala=await cortado({login:n=>n===1?COLGADO():{status:401,data:"{}"}});
  mala.miSilentRelogin("expired"); await mala.pasa(45*S);
  assert.equal(mala.ls.get("_miReloginBlock"),"rejected"); mala.abre();
  assert.equal((await mala.miSilentRelogin("expired")).plan,"blocked");
  assert.deepEqual([red.logins.length,mala.logins.length],[2,2]);
});
await caso("un intento que acabó mal no es un corte: ni se repite ni se salta el bloqueo",async()=>{
  for(const [res,plan] of [[{status:0},"backoff"],[{status:429,data:"{}"},"backoff"],[{status:401,data:"{}"},"blocked"],[{status:403,data:{status:{code:"SECURITY_001"}}},"blocked"]]){
    const m=movil({login:()=>res}); m.miSilentRelogin("expired"); await m.pasa(0); m.abre();
    assert.equal((await m.miSilentRelogin("expired")).plan,plan); await m.pasa(5*MIN);
    assert.equal(m.logins.length,1);
  }
});
await caso("si el corte cayó con la sesión ya guardada, no se entra otra vez",async()=>{
  const m=await cortado(); const p=m.miSilentRelogin("expired"); m.o.servidor="active";
  await m.pasa(45*S); assert.deepEqual(await p,{ok:true}); assert.equal(m.logins.length,1);
  const n=await cortado({servidor:"active"});
  assert.equal((await n.miSilentRelogin("active")).plan,"backoff","activa: manda la espera normal");
});
await caso("sin red no se gasta el reintento",async()=>{
  const m=await cortado(); m.o.sinRed=true; const p=m.miSilentRelogin("expired"); await m.pasa(45*S);
  assert.equal((await p).ok,false); assert.equal(m.logins.length,1); m.o.sinRed=false;
  m.miSilentRelogin("expired"); await m.pasa(0); assert.equal(m.logins.length,2);
});
await caso("se retira si entra a mano, si desconecta, si cambia la cuenta o si el móvil no deja apuntarlo",async()=>{
  const lios={
    "empieza a entrar a mano":m=>m.ls.set("_miReloginCut","1"),
    "ya entró a mano":m=>m.miMarkLogin(),
    "desconecta":m=>m.ls.delete("_miReloginTry"),
    "otra cuenta":m=>m.brkDocPon({cuenta:"otra",nativo:{mi:"una"},guardado:{}}),
    "sin sitio para la marca":m=>{ m.o.lleno="_miReloginCut"; }
  };
  for(const [k,lia] of Object.entries(lios)){
    const m=await cortado(); const p=m.miSilentRelogin("expired"); await m.pasa(10*S); lia(m); await m.pasa(60*S);
    assert.equal((await p).ok,false,k); assert.equal(m.logins.length,1,k);
  }
  assert.match(trozo(src,"const doConnect=function(){","const attempt="),/setItem\("_miReloginCut","1"\)/,"el botón de entrar retira el reintento");
});
await caso("sin clave guardada o sin el plugin no hay reintento",async()=>{
  for(const o of [{saved:false},{sinPlugin:true}]){
    const m=movil(Object.assign({ls:{_miReloginTry:String(NOW-3*S)}},o));
    assert.equal((await m.miSilentRelogin("expired")).plan,"off"); await m.pasa(1*MIN); assert.equal(m.logins.length,0);
  }
});

if(fallos){ console.error(fallos+" fallo(s)"); process.exit(1); }
console.log("relogin-cortado OK");
