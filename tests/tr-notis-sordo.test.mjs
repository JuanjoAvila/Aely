// ¿EL LECTOR DE NOTIS DE TRADE REPUBLIC SE HA QUEDADO SORDO? (feedback 2026-11-30: un gasto de TR no
// entró en un OnePlus con ColorOS, que mata el servicio y no lo vuelve a enlazar). La regla es
// conservadora a propósito: mejor callar que alarmar. Cifras y comercios inventados (repo público).
import assert from "node:assert/strict";
import {cargarMotor,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("tr-notis-sordo");

const H=3600000, D=24*H;
const hace=(ms)=>new Date(AHORA-ms).toISOString();
let n=0;
const noti=(ms,amount)=>({id:"n"+(n++),date:hace(ms),amount:amount||10+n,source:"macrodroid",ent:"trade_republic",merchant:"Tienda "+n});
const banco=(ms,amount,extra)=>Object.assign({id:"b"+(n++),date:hace(ms),amount:amount||20+n,source:"ob",ent:"trade_republic",merchant:"Comercio "+n},extra||{});
const acc=(extra)=>Object.assign({granted:true,health:true,connected:true,lastTrNotifAt:0},extra||{});
// Usuario de TR por aviso: una compra al día durante 30 días, la última hace `ultima`.
const diario=(ultima)=>{ const out=[]; for(let i=0;i<30;i++) out.push(noti(ultima+i*D)); return out; };

t("salta: dos compras de TR llegan por el banco después del último aviso y sin aviso gemelo", ()=>{
  const exps=diario(4*D).concat([banco(2*D,31.5),banco(1*D,12.2)]);
  const r=c.trNotisSordo(acc(),exps,AHORA);
  assert.equal(r&&r.motivo,"perdidos");
  assert.equal(r.n,2);
});

t("salta: avisos casi a diario y luego cinco días largos de silencio", ()=>{
  const r=c.trNotisSordo(acc({lastTrNotifAt:AHORA-6*D}),diario(6*D),AHORA);
  assert.equal(r&&r.motivo,"silencio");
  assert.equal(r.dias,6);
});

t("no salta: el móvil sin la APK que sabe contarlo (sin `health`)", ()=>{
  const exps=diario(4*D).concat([banco(2*D),banco(1*D)]);
  assert.equal(c.trNotisSordo({granted:true},exps,AHORA),null);
  assert.equal(c.trNotisSordo(null,exps,AHORA),null);
});

t("no salta: sin permiso ya avisa el toast de siempre", ()=>{
  const exps=diario(4*D).concat([banco(2*D),banco(1*D)]);
  assert.equal(c.trNotisSordo(acc({granted:false}),exps,AHORA),null);
});

t("no salta: quien no usa los avisos de TR (menos de 3 en 60 días)", ()=>{
  const exps=[noti(10*D),noti(20*D),banco(2*D),banco(1*D),banco(3*D)];
  assert.equal(c.trNotisSordo(acc(),exps,AHORA),null);
});

t("no salta: una sola compra perdida no basta", ()=>{
  const exps=diario(4*D).concat([banco(1*D)]);
  assert.equal(c.trNotisSordo(acc(),exps,AHORA),null);
});

t("no salta: el banco apunta días después lo que SÍ avisó (fin de semana)", ()=>{
  const a=noti(4*D,18.4), b=noti(3.5*D,7.9);
  const exps=diario(3.5*D).concat([a,b,banco(1*D,18.4),banco(0.5*D,7.9)]);
  assert.equal(c.trNotisSordo(acc(),exps,AHORA),null);
});

t("no salta: el banco trae compras dentro del margen de 36 h del último aviso", ()=>{
  const exps=diario(30*H).concat([banco(10*H),banco(5*H)]);
  assert.equal(c.trNotisSordo(acc(),exps,AHORA),null);
});

t("no salta: el lector nativo oyó a TR hace poco aunque no fuera un gasto", ()=>{
  const exps=diario(4*D).concat([banco(2*D),banco(1*D)]);
  assert.equal(c.trNotisSordo(acc({lastTrNotifAt:AHORA-12*H}),exps,AHORA),null);
});

t("no salta: bizums, traspasos, devoluciones y posibles repetidos no prueban nada", ()=>{
  const exps=diario(4*D).concat([banco(2*D,50,{noCard:true}),banco(1*D,-30),banco(1.5*D,9,{possibleDup:true})]);
  assert.equal(c.trNotisSordo(acc(),exps,AHORA),null);
});

t("no salta: silencio de cinco días en quien solo avisaba de vez en cuando", ()=>{
  const exps=[]; for(let i=0;i<10;i++) exps.push(noti(6*D+i*3*D));
  assert.equal(c.trNotisSordo(acc({lastTrNotifAt:AHORA-6*D}),exps,AHORA),null);
});

t("no salta: silencio sin que esta APK haya oído nunca a TR (recién instalada)", ()=>{
  assert.equal(c.trNotisSordo(acc({lastTrNotifAt:0}),diario(6*D),AHORA),null);
});

t("cerrarlo lo calla una semana mientras no llegue ningún aviso nuevo", ()=>{
  const r={motivo:"silencio",dias:6,lastHeard:AHORA-6*D};
  assert.equal(c.trSordoCallado({at:AHORA-2*D,heard:r.lastHeard},r,AHORA),true);
  assert.equal(c.trSordoCallado({at:AHORA-8*D,heard:r.lastHeard},r,AHORA),false,"pasada la semana vuelve");
  assert.equal(c.trSordoCallado({at:AHORA-2*D,heard:r.lastHeard-D},r,AHORA),false,"otro episodio, otro aviso");
  assert.equal(c.trSordoCallado(null,r,AHORA),false);
});

console.log("tr-notis-sordo: ok");
