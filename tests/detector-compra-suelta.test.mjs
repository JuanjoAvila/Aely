// Detector de suscripciones frente a compra suelta del mismo comercio (24/12/2026).
// Una compra suelta dentro del 10 % no debe romper la serie ni dar por pagado el cobro del mes.
// Datos inventados; reloj fijado al 25/10/2026 en Europe/Madrid salvo donde se indique otro mes.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const order=JSON.parse(read("src/build-order.json"));
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>read("src/modules/"+f)).join("\n")));
vm.runInNewContext(read("src/lazy/calendario-logica.js"),c);
let relojMs=new Date("2026-10-25T12:00:00+02:00").getTime();
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[relojMs])); } static now(){ return relojMs; } };

let seq=0;
const fila=(merchant,date,amount,p)=>Object.assign({id:"cs"+(++seq),date,amount,merchant,category:"suscripciones",source:"ob",ent:"revolut",obAcc:"ES01",status:"BOOK"},p);
const mensual=(merchant,dia,amount,meses=[5,6,7,8,9],p)=>meses.map(m=>fila(merchant,`2026-${String(m).padStart(2,"0")}-${String(dia).padStart(2,"0")}T10:00:00Z`,amount,p));
const estado=(expenses,p)=>Object.assign({accounts:[{id:"rv",ent:"revolut",role:"diario",value:500}],fixed:[],bankTx:[],debts:[],oneoffs:[],flows:[],goals:[],expenses},p);
const modelo=(crudo,ms=relojMs)=>{ const prev=relojMs; relojMs=ms; try{ return c.csModelo(crudo,c.detectSubscriptions(crudo.expenses),ms); } finally{ relojMs=prev; } };
const ym=(y,m)=>y*12+m-1;
const SEP=ym(2026,9), OCT=ym(2026,10), NOV=ym(2026,11);
const lee=(M,k)=>M.mes(k).cobros.map(x=>[x.nombre,x.dia,x.imp,x.dentro?"dentro":x.pag?"pagada":"pendiente"].join(" "));
const igual=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);

const M="SERVICIO EJEMPLO";

test("compra suelta de 13,49 los días 5, 10, 14 y 24 ANTES del cobro del mes: la serie sigue viva y pendiente",()=>{
  for(const dia of [5,10,14,24]){
    const ex=[...mensual(M,10,12.99,[5,6,7,8,9]), fila(M,`2026-10-${String(dia).padStart(2,"0")}T14:00:00Z`,13.49)];
    const subs=c.detectSubscriptions(ex);
    assert.equal(subs.length,1,`día ${dia}: sigue detectada`);
    assert.equal(subs[0].amount,12.99,`día ${dia}: importe 12,99`);
    // Días 5 y 24 quedan fuera de la tolerancia de ±5 días y se filtran (5 cobros); días 10 y 14 caen en ventana y se conservan como hoy (6), dejando octubre pendiente.
    assert.equal(subs[0].months,(dia===5||dia===24)?5:6,`día ${dia}: cobros contados`);
    assert.equal(subs[0].active,true,`día ${dia}: viva`);
    const mod=modelo(estado(ex));
    igual(lee(mod,OCT),[`${M} 10 12.99 pendiente`]);
    assert.equal(mod.mes(OCT).total,12.99,`día ${dia}: suma 12,99 por pagar`);
    assert.equal(mod.ojos,0,`día ${dia}: no pregunta precio nuevo ni abre duda`);
  }
});

test("compra suelta de 13,49 los días 5, 10, 14 y 24 DESPUÉS del cobro real de 12,99: pagada una sola vez",()=>{
  for(const [dia,hora] of [[5,"14:00:00Z"],[10,"23:00:00Z"],[14,"14:00:00Z"],[24,"14:00:00Z"]]){
    const ex=[...mensual(M,10,12.99,[5,6,7,8,9,10]), fila(M,`2026-10-${String(dia).padStart(2,"0")}T${hora}`,13.49)];
    const subs=c.detectSubscriptions(ex);
    assert.equal(subs.length,1,`día ${dia}: sigue detectada`);
    assert.equal(subs[0].amount,12.99,`día ${dia}: importe 12,99`);
    assert.equal(subs[0].months,6,`día ${dia}: 6 cobros reales`);
    const mod=modelo(estado(ex));
    igual(lee(mod,OCT),[`${M} 10 12.99 pagada`]);
    assert.equal(mod.mes(OCT).total,0,`día ${dia}: nada pendiente en octubre`);
    igual(lee(mod,NOV),[`${M} 10 12.99 pendiente`]);
  }
});

test("secuencia: primero compra suelta de 13,49 (pendiente), luego llega 12,99 (pagada una vez)",()=>{
  for(const dia of [5,10,14,24]){
    const base=[...mensual(M,10,12.99,[5,6,7,8,9]), fila(M,`2026-10-${String(dia).padStart(2,"0")}T18:00:00Z`,13.49)];
    const antes=modelo(estado(base));
    igual(lee(antes,OCT),[`${M} 10 12.99 pendiente`]);
    const despues=modelo(estado([...base, fila(M,"2026-10-10T09:00:00Z",12.99)]));
    igual(lee(despues,OCT),[`${M} 10 12.99 pagada`]);
    assert.equal(despues.mes(OCT).total,0);
    igual(lee(despues,NOV),[`${M} 10 12.99 pendiente`]);
  }
});

test("subida de verdad: 3 meses seguidos a 13,49 sigue saliendo una sola suscripción",()=>{
  const ex=[...mensual(M,10,12.99,[3,4,5,6,7]), ...mensual(M,10,13.49,[8,9,10])];
  const subs=c.detectSubscriptions(ex);
  assert.equal(subs.length,1);
  assert.equal(subs[0].amount,13.49);
  assert.equal(subs[0].months,8);
  assert.equal(subs[0].span,8);
  const mod=modelo(estado(ex));
  assert.equal(mod.items.length,1);
  igual(lee(mod,OCT),[`${M} 10 13.49 pagada`]);
  igual(lee(mod,NOV),[`${M} 10 13.49 pendiente`]);
  assert.equal(mod.ojos,0);
});

test("diferencia de más del 10 %: ni rompe la serie ni paga el mes",()=>{
  for(const imp of [15.99,5.99]){
    for(const dia of [5,10,14,24]){
      const ex=[...mensual(M,10,12.99,[5,6,7,8,9]), fila(M,`2026-10-${String(dia).padStart(2,"0")}T14:00:00Z`,imp)];
      const subs=c.detectSubscriptions(ex);
      assert.equal(subs.length,1);
      assert.equal(subs[0].amount,12.99);
      const mod=modelo(estado(ex));
      igual(lee(mod,OCT),[`${M} 10 12.99 pendiente`]);
    }
  }
});

test("anual, bimestral y trimestral frente a compra suelta",()=>{
  // Anual: 2024 y 2025 a 39,99; compra suelta de 41,99 (dentro del 10 %) en junio o en octubre (días 5, 10, 14, 24).
  const baseAnual=[fila("NUBE ANUAL EJ","2024-10-10T10:00:00Z",39.99), fila("NUBE ANUAL EJ","2025-10-10T10:00:00Z",39.99)];
  for(const fecha of ["2026-06-15T12:00:00Z","2026-10-05T12:00:00Z","2026-10-10T12:00:00Z","2026-10-14T12:00:00Z","2026-10-24T12:00:00Z"]){
    const ex=[...baseAnual, fila("NUBE ANUAL EJ",fecha,41.99)];
    const subs=c.detectSubscriptions(ex);
    assert.equal(subs.length,1,`anual ${fecha}: sigue detectada`);
    assert.equal(subs[0].per,"anio");
    assert.equal(subs[0].amount,39.99);
    const mod=modelo(estado(ex));
    igual(lee(mod,OCT),["NUBE ANUAL EJ 10 39.99 pendiente"]);
  }
  // Anual ya cobrada en 2026 + compra suelta el 24/10: pagada una vez.
  const anualPagada=modelo(estado([...baseAnual, fila("NUBE ANUAL EJ","2026-10-10T10:00:00Z",39.99), fila("NUBE ANUAL EJ","2026-10-24T14:00:00Z",41.99)]));
  igual(lee(anualPagada,OCT),["NUBE ANUAL EJ 10 39.99 pagada"]);

  // Bimestral: mar, may, jul, sep día 10 a 12,99. Compra suelta de 13,49 en sep 24 o en oct 10 (mes sin cobro).
  const baseBim=mensual("CLUB BIMESTRAL EJ",10,12.99,[3,5,7,9]);
  for(const fecha of ["2026-09-24T14:00:00Z","2026-10-10T14:00:00Z"]){
    const ex=[...baseBim, fila("CLUB BIMESTRAL EJ",fecha,13.49)];
    const subs=c.detectSubscriptions(ex);
    assert.equal(subs.length,1,`bimestral ${fecha}: sigue detectada`);
    assert.equal(subs[0].per,"mes");
    assert.equal(subs[0].cada,2,`bimestral ${fecha}: sigue cada 2 meses`);
    assert.equal(subs[0].amount,12.99);
    const mod=modelo(estado(ex));
    igual(lee(mod,OCT),[]);
    igual(lee(mod,NOV),["CLUB BIMESTRAL EJ 10 12.99 pendiente"]);
  }

  // Trimestral: recibo de suscripción en fixed (ene, abr, jul, oct) + compra suelta de 13,49 en octubre.
  const baseTri=mensual("REVISTA TRIM EJ",10,12.99,[1,4,7]);
  const fijoTri={id:"tri1",name:"REVISTA TRIM EJ",amount:12.99,freq:"trimestral",months:[1,4,7,10],day:10,account:"revolut"};
  for(const dia of [5,10,14,24]){
    const ex=[...baseTri, fila("REVISTA TRIM EJ",`2026-10-${String(dia).padStart(2,"0")}T14:00:00Z`,13.49)];
    const mod=modelo(estado(ex,{fixed:[fijoTri],subsDentro:[{id:"t1",fijo:"tri1",tipo:"sub",en:1}]}));
    const pend=mod.mes(OCT).cobros.filter(q=>!q.pag);
    assert.equal(pend.length,1,`trimestral día ${dia}: sigue pendiente`);
    assert.equal(pend[0].imp,12.99);
    assert.equal(mod.mes(OCT).total,12.99);
  }
});

test("dos suscripciones distintas del mismo comercio: separadas y dentro del 10 %",()=>{
  // Separadas (>10 %) + compra suelta dentro del 10 % de la cara.
  const sep=[...mensual("COMERCIO DOS EJ",20,2.99,[5,6,7,8,9]), ...mensual("COMERCIO DOS EJ",25,9.99,[5,6,7,8,9]), fila("COMERCIO DOS EJ","2026-10-14T12:00:00Z",10.49)];
  const subsSep=c.detectSubscriptions(sep);
  assert.equal(subsSep.length,2);
  igual(subsSep.map(s=>s.amount).sort((a,b)=>a-b),[2.99,9.99]);
  const modSep=modelo(estado(sep));
  igual(lee(modSep,OCT),["COMERCIO DOS EJ 20 2.99 pendiente","COMERCIO DOS EJ 25 9.99 pendiente"]);

  // Dentro del 10 %: 12,99 el día 10 y 13,49 el día 24 todos los meses.
  const cer=[...mensual("COMERCIO CERCA EJ",10,12.99,[5,6,7,8,9]), ...mensual("COMERCIO CERCA EJ",24,13.49,[5,6,7,8,9])];
  const subsCer=c.detectSubscriptions(cer);
  assert.equal(subsCer.length,2);
  igual(subsCer.map(s=>s.amount).sort((a,b)=>a-b),[12.99,13.49]);
  const modCer=modelo(estado(cer));
  igual(lee(modCer,OCT),["COMERCIO CERCA EJ 10 12.99 pendiente","COMERCIO CERCA EJ 24 13.49 pendiente"]);
});

test("cobro el día 1 de madrugada, hora de Madrid (22:15 UTC del día anterior)",()=>{
  const baseMad=[
    fila("MADRUGADA EJ","2026-04-30T22:15:00.000Z",12.99), // 1 mayo 00:15 Madrid
    fila("MADRUGADA EJ","2026-05-31T22:15:00.000Z",12.99), // 1 junio 00:15 Madrid
    fila("MADRUGADA EJ","2026-06-30T22:15:00.000Z",12.99), // 1 julio 00:15 Madrid
    fila("MADRUGADA EJ","2026-07-31T22:15:00.000Z",12.99), // 1 agosto 00:15 Madrid
    fila("MADRUGADA EJ","2026-08-31T22:15:00.000Z",12.99), // 1 septiembre 00:15 Madrid
  ];
  // Antes del cobro real del 1 de octubre: compra suelta el 1 de madrugada o el 24 de octubre.
  for(const fecha of ["2026-09-30T22:30:00.000Z","2026-10-05T14:00:00.000Z","2026-10-14T14:00:00.000Z","2026-10-24T14:00:00.000Z"]){
    const ex=[...baseMad, fila("MADRUGADA EJ",fecha,13.49)];
    const subs=c.detectSubscriptions(ex);
    assert.equal(subs.length,1,`madrugada antes ${fecha}: sigue detectada`);
    assert.equal(subs[0].amount,12.99);
    const mod=modelo(estado(ex));
    igual(lee(mod,SEP),["MADRUGADA EJ 1 12.99 pagada"]);
    igual(lee(mod,OCT),["MADRUGADA EJ 1 12.99 pendiente"]);
  }
  // Llega el cobro real el 1 de octubre a las 00:15 Madrid (30 sep 22:15 UTC) + compra suelta el 1 a las 16:00 o el 24.
  for(const fecha of ["2026-10-01T14:00:00.000Z","2026-10-24T14:00:00.000Z"]){
    const ex=[...baseMad, fila("MADRUGADA EJ","2026-09-30T22:15:00.000Z",12.99), fila("MADRUGADA EJ",fecha,13.49)];
    const mod=modelo(estado(ex));
    igual(lee(mod,SEP),["MADRUGADA EJ 1 12.99 pagada"]);
    igual(lee(mod,OCT),["MADRUGADA EJ 1 12.99 pagada"]);
    assert.equal(mod.mes(OCT).total,0);
    igual(lee(mod,NOV),["MADRUGADA EJ 1 12.99 pendiente"]);
  }
});

test("cobro mensual que varía unos céntimos (divisa): sigue mensual, viva y con octubre pagado",()=>{
  const ex=[[5,10.02],[6,10.15],[7,10.02],[8,9.90],[9,10.02],[10,10.11]]
    .map(([m,imp])=>fila(M,`2026-${String(m).padStart(2,"0")}-10T10:00:00Z`,imp));
  const subs=c.detectSubscriptions(ex);
  assert.equal(subs.length,1);
  assert.equal(subs[0].per,"mes");
  assert.equal(subs[0].cada,1);
  assert.equal(subs[0].active,true);
  assert.equal(subs[0].months,6);
  assert.equal(subs[0].amount,10.02);
  const mod=modelo(estado(ex));
  igual(lee(mod,OCT),[`${M} 10 10.11 pagada`]);
  assert.equal(mod.mes(OCT).total,0);
  igual(lee(mod,NOV),[`${M} 10 10.02 pendiente`]);
});

test("subidas seguidas mes a mes: sigue viva con los 7 cobros y precio 13,49",()=>{
  const ex=[...mensual(M,10,12.99,[4,5,6,7]),
    fila(M,"2026-08-10T10:00:00Z",13.29),
    fila(M,"2026-09-10T10:00:00Z",13.49),
    fila(M,"2026-10-10T10:00:00Z",13.79)];
  const subs=c.detectSubscriptions(ex);
  assert.equal(subs.length,1);
  assert.equal(subs[0].per,"mes");
  assert.equal(subs[0].cada,1);
  assert.equal(subs[0].amount,13.49);
  assert.equal(subs[0].active,true);
  assert.equal(subs[0].months,7);
  const mod=modelo(estado(ex));
  igual(lee(mod,OCT),[`${M} 10 13.79 pagada`]);
  assert.equal(mod.mes(OCT).total,0);
  igual(lee(mod,NOV),[`${M} 10 13.49 pendiente`]);
});

test("barrido de 4.000 series mensuales al azar (9,80 a 10,20) sin compra suelta: 0 diferencias",()=>{
  // Sin compra suelta y dentro del ±4 %, todas deben quedar en 1 serie mensual (cada=1), viva,
  // con 6 cobros y con el importe exacto de la mediana de los 3 últimos meses (mismo contrato que beta).
  let s=7;
  const r=()=>(s=s*16807%2147483647)/2147483647;
  let diffs=0;
  for(let i=0;i<4000;i++){
    const imps=[5,6,7,8,9,10].map(()=>Math.round((10+(r()-0.5)*0.4)*100)/100);
    const ex=imps.map((a,idx)=>fila(M,`2026-${String(idx+5).padStart(2,"0")}-10T10:00:00Z`,a));
    const subs=c.detectSubscriptions(ex);
    const espMed=+imps.slice(-3).sort((a,b)=>a-b)[1].toFixed(2);
    if(subs.length!==1 || subs[0].per!=="mes" || subs[0].cada!==1 || !subs[0].active || subs[0].months!==6 || subs[0].span!==6 || subs[0].amount!==espMed){
      diffs++;
    }
  }
  assert.equal(diffs,0,`diferencias en 4.000 series al azar sin compra suelta: ${diffs}`);
});
