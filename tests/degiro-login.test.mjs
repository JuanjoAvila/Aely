// DEGIRO POR LOGIN NATIVO (pieza 7, 01/12/2026), con respuestas SINTÉTICAS: nunca credenciales reales.
// El login, el keepalive y el relogin con semilla TOTP viven en Java (DegiroAuthTest.java); aquí:
// la cartera de DEGIRO → lo mismo que un fichero, el estado del móvil → la cabecera de la tarjeta
// (caducada nunca «al día»), el alta/sync por el plugin y el registro dg_keepalive.
import assert from "node:assert/strict";
import fs from "node:fs";

const v05=fs.readFileSync("src/modules/05-dialogs-inv.js","utf8");
const v06=fs.readFileSync("src/modules/06-sync-brokers.js","utf8");
const core=fs.readFileSync("src/modules/00-core.js","utf8");
const i18n=fs.readFileSync("src/modules/01-i18n.js","utf8");
const cut=(s,a,b)=>{ const i=s.indexOf(a), j=s.indexOf(b,i); assert.ok(i>=0&&j>i,"no encuentro "+a); return s.slice(i,j); };
const sl05=cut(v05,"var BRK_API=","function brkApiMeta(");
const sesionRow=Function(cut(core,"const SESION_KINDS=","function mcSentryEvent(")+"return mcSesionRow;")();

function mundo(opts){
  opts=opts||{};
  const calls=[];
  const plugin=opts.noPlugin?null:{
    status:async()=>opts.status||{connected:false},
    login:async(a)=>{ calls.push(["login",a]); return opts.login||{outcome:"ok"}; },
    sync:async()=>{ calls.push(["sync"]); return typeof opts.sync==="function"?opts.sync():opts.sync; },
    logout:async()=>{ calls.push(["logout"]); return {ok:true}; },
  };
  const window={Capacitor:{Plugins:plugin?{Degiro:plugin}:{}}};
  const cloud={enabled:()=>true,
    brokerLinks:async()=>opts.srvLinks||[],
    brokerConnect:async(e,a,b)=>{ calls.push(["cloudConnect",e,a,b]); return {ok:true,sync:{ok:true}}; },
    brokerSync:async(e)=>{ calls.push(["cloudSync",e]); return {ok:true}; },
    brokerDisconnect:async(e)=>{ calls.push(["cloudRm",e]); return {}; }};
  const api=Function("window","cloud","isoLocal","ibkrParseFlexXml","brkXmlTags","brkIsoDate",
    sl05+"return {BRK_API,BRK_API_CODES,brkApiErr,brkApiSnapshot,dgParsePortfolio,dgLink,dgSyncRes,brkLinks,brkSync,brkConnect,brkDisconnect,brkApiEstado};")(
    window,cloud,()=>"2026-12-01",()=>null,()=>[],()=>null);
  return Object.assign(api,{calls});
}

const row=(id,type,size,price,be)=>({name:"positionrow",id:String(id),value:[{name:"id",value:String(id)},{name:"positionType",value:type},{name:"size",value:size},{name:"price",value:price},{name:"value",value:size*price},{name:"breakEvenPrice",value:be},{name:"plBase",value:{EUR:-1}}]});
const UPDATE=JSON.stringify({portfolio:{lastUpdated:1,name:"portfolio",value:[
  row(1001,"PRODUCT",12,105.5,90),        // VWCE sintético
  row(1002,"PRODUCT",3,250,0),            // sin precio de equilibrio: coste «—», nunca 0
  row(1003,"PRODUCT",0,40,35),            // cerrada: fuera (sí se marca como vendida)
  row(1004,"PRODUCT",5,10,9),             // sin moneda en info: queda presente
  row("EUR","CASH",120,1,0),              // efectivo: aún no entra
]}});
const INFO=JSON.stringify({data:{
  "1001":{id:"1001",name:"FONDO SINTETICO ALL-WORLD",isin:"IE00BK5BQT80",symbol:"VWCE",currency:"EUR"},
  "1002":{id:"1002",name:"ACCION SINTETICA",isin:"US0000000001",symbol:"SNTC",currency:"USD"},
  "1004":{id:"1004",name:"RARA",isin:"XX",symbol:"RARA"},
}});

let fallos=0;
const caso=async(n,fn)=>{ try{ await fn(); console.log("  ✓ "+n); }catch(e){ fallos++; console.error("  ✗ "+n+"\n    "+(e&&e.stack||e)); } };
console.log("degiro-login");

await caso("la cartera de DEGIRO sale como un fichero: moneda del producto, coste por precio de equilibrio",()=>{
  const w=mundo();
  const p=w.dgParsePortfolio(UPDATE,INFO,"2026-12-01");
  assert.deepEqual(p.positions.map(x=>[x.key,x.isin,x.sym,x.shares,x.cur,x.valueHint,x.cost,x.costWhy]),[
    ["dg:1001","IE00BK5BQT80","VWCE",12,"EUR",1266,1080,null],
    ["dg:1002","US0000000001","SNTC",3,"USD",750,null,"api_nocost"]]);
  assert.deepEqual(p.present,["RARA"],"lo que no se entiende sigue presente: no se marca como vendido");
  assert.equal(p.snapshot,true); assert.equal(p.to,"2026-12-01");
  assert.equal(w.dgParsePortfolio("no json",INFO),null);
  assert.equal(w.dgParsePortfolio("{}",INFO),null,"sin portfolio no es una lectura completa");
});
await caso("brkApiSnapshot reconoce la respuesta del móvil de DEGIRO",()=>{
  const w=mundo();
  assert.ok(w.BRK_API.includes("degiro"));
  const p=w.brkApiSnapshot({ok:true,broker:"degiro",snapshot:true,update:UPDATE,info:INFO,asOf:"2026-12-01"});
  assert.equal(p.positions.length,2);
  assert.equal(w.brkApiSnapshot({ok:false,broker:"degiro",code:"expired"}),null);
});
await caso("estado: caducada dice «datos del…», fallo dice «sin actualizar desde…», nunca «al día»",()=>{
  const w=mundo(), now=Date.UTC(2026,11,1,12);
  const syncAt=Date.UTC(2026,10,28,9);
  assert.equal(w.dgLink({connected:false}),null);
  const dead=w.dgLink({connected:true,deadAt:now-3600e3,syncAt,code:"totp"});
  assert.equal(dead.status,"expired");
  assert.deepEqual(w.brkApiEstado(dead,null,now),{k:"bx_sub_exp_at",x:new Date(syncAt).toISOString(),warn:true});
  const net=w.dgLink({connected:true,deadAt:0,syncAt,code:"net"});
  assert.equal(net.last_code,"dg_net");
  assert.equal(w.brkApiEstado(net,null,now).k,"bx_sub_stale");
  const ok=w.dgLink({connected:true,deadAt:0,syncAt:now,code:""});
  assert.equal(w.brkApiEstado(ok,null,now).k,"bx_sub_on");
  assert.equal(w.brkApiEstado(w.dgLink({connected:true,deadAt:now}),null,now).k,"bx_sub_exp","caducada sin datos nunca");
});
await caso("alta: el login va al plugin (no al servidor) y luego lee la cartera",async()=>{
  const w=mundo({sync:{outcome:"ok",update:UPDATE,info:INFO}});
  const r=await w.brkConnect("degiro",{a:"usuario-sintetico",b:"clave-sintetica",c:"123456",d:"",remember:true});
  assert.deepEqual(w.calls[0],["login",{username:"usuario-sintetico",password:"clave-sintetica",otp:"123456",seed:"",remember:true}]);
  assert.equal(r.ok,true); assert.equal(r.sync.broker,"degiro"); assert.equal(r.sync.snapshot,true);
  assert.ok(!w.calls.some(c=>String(c[0]).startsWith("cloud")),"nada de DEGIRO pasa por el servidor");
  const otro=mundo({login:{outcome:"totp"}});
  assert.deepEqual(await otro.brkConnect("degiro",{a:"u",b:"p"}),{ok:false,code:"dg_totp"});
  assert.equal(otro.brkApiErr("dg_totp"),"bx_e_dg_totp");
  const ib=mundo();
  await ib.brkConnect("ibkr",{a:"tok",b:"123"});
  assert.deepEqual(ib.calls[0],["cloudConnect","ibkr","tok","123"],"IBKR sigue por el servidor");
});
await caso("sync caducada: si el relogin silencioso pide código, se dice por qué y cuenta como caducada",async()=>{
  const w=mundo({sync:{outcome:"expired",http:401,relogin:"totp"}});
  assert.deepEqual(await w.brkSync("degiro",true),{ok:false,broker:"degiro",code:"dg_totp",authExpired:true});
  const red=mundo({sync:{outcome:"net",http:0}});
  assert.deepEqual(await red.brkSync("degiro"),{ok:false,broker:"degiro",code:"dg_net",authExpired:false});
  const sin=mundo({noPlugin:true});
  assert.equal((await sin.brkSync("degiro")).code,"not_linked","web o APK vieja: sin DEGIRO por login");
});
await caso("brkLinks junta el servidor (IBKR/Kraken) con el móvil (DEGIRO)",async()=>{
  const w=mundo({srvLinks:[{broker:"ibkr",status:"active"},{broker:"degiro",status:"active"}],status:{connected:true,syncAt:1.8e12}});
  const l=await w.brkLinks();
  assert.deepEqual(l.map(x=>[x.broker,x.status]),[["ibkr","active"],["degiro","active"]]);
  const sin=mundo({noPlugin:true,srvLinks:[{broker:"kraken",status:"active"}]});
  assert.deepEqual((await sin.brkLinks()).map(x=>x.broker),["kraken"]);
  await w.brkDisconnect("degiro"); assert.deepEqual(w.calls.at(-1),["logout"]);
});
await caso("registro dg_keepalive: vocabulario cerrado y se sube por la misma cola que TR",async()=>{
  const r=sesionRow("dg_keepalive",{message:"dg_relogin",outcome:"totp",http:202,t:1.8e12});
  assert.equal(r.kind,"dg_keepalive"); assert.equal(JSON.parse(r.detail).outcome,"totp");
  assert.equal(sesionRow("dg_keepalive",{message:"dg_ping",outcome:"sessionId=ABC",t:1.8e12}),null);
  const sl=cut(v06,"const _kaDrain={};","function trDiagFields(");
  const logs=[], acks=[];
  const bridge={keepaliveLog:async()=>({events:[{t:1.8e12,kind:"dg_ping",outcome:"ok",http:200}],until:1.8e12}),keepaliveAck:async(a)=>acks.push(a)};
  const drain=Function("trBridge","dgBridge","cloud",sl+"return dgKeepaliveDrain;")(()=>null,()=>bridge,{logSesion:async(k,rows)=>{ logs.push([k,rows.length]); return true; }});
  assert.equal(await drain(),true);
  assert.deepEqual(logs,[["dg_keepalive",1]]); assert.deepEqual(acks,[{until:1.8e12}]);
});
await caso("cada código dg_* tiene texto en es/en/ca",()=>{
  const w=mundo();
  for(const c of w.BRK_API_CODES.filter(c=>c.startsWith("dg_"))) assert.equal((i18n.match(new RegExp("bx_e_"+c+":","g"))||[]).length,3,c);
  for(const k of ["bx_degiro_need","bx_degiro_a","bx_degiro_b","bx_degiro_c","bx_degiro_d","bx_degiro_rem","bx_degiro_safe","bx_degiro_steps"])
    assert.equal((i18n.match(new RegExp(k+":","g"))||[]).length,3,k);
});

if(fallos){ console.error(fallos+" fallo(s)"); process.exit(1); }
console.log("degiro-login: todo verde");
