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

  // Bimestral: mar, may, jul, sep día 10 a 12,99. Compra suelta de 13,49 en sep 24.
  // La del 10/10 (el cobro más reciente) ya no se rescata: revisión de Chatin/Claude sobre 59c817fa,
  // ante la duda lo de la beta (se comprueba abajo).
  const baseBim=mensual("CLUB BIMESTRAL EJ",10,12.99,[3,5,7,9]);
  for(const fecha of ["2026-09-24T14:00:00Z"]){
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

test("falsos positivos: compras sueltas con precios que se repiten y días al azar, como mucho 2 de más que beta por cada 1.500",()=>{
  // Mismo barrido y mismo azar que la sonda de revisión: 3 categorías × 4 juegos de precios × 4, 7 y 12
  // compras, 1.500 intentos cada combinación, días entre abril y octubre. Como el test no puede leer
  // beta con git, se guarda en qué intentos beta (29d24ed) ya sacaba una suscripción viva (distancias
  // entre ellos, en orden). Solo datos inventados.
  const betaViva=new Set();
  { let p=0; for(const d of "271,17,30,74,159,4,24,67,30,22,7,40,33,18,13,16,20,7,40,271,2,36,3,68,49,51,37,29,3292,49,40,11,4,2,30,46,140,40,12,62,52,107,240,5,14,299,1,3267,26,175,13,24,43,11,79,3,112,17,53,6,28,7,23,20,88,42,23,29,2,8,164,31,5,1,16,82,172,3082,1,63,71,131,38,14,57,82,56,77,23,39,45,23,111,70,65,53,9,21,236,1,15,6,72,56,27,3007,20,78,108,58,96,64,15,16,79,6,5,36,4,42,65,71,32,31,62,175,28,7,3,27,25,170,6,103,22,3044,65,40,233,51,225,32,70,11,35,13,143,59,1,19,16,19,40,36,103,27,64,3216,33,75,76,74,43,60,141,10,99,1,23,11,12,4,9,152,31,67,19,21,83,18,52,66,8,56,18,126,204,3,2969,3,7,24,8,28,76,11,10,99,80,3,22,104,12,17,94,78,47,116,42,190,33,24,84,102,3116,15,56,9,44,64,1,20,27,5,121,37,55,91,9,1,114,105,260,24,175,24,5,2,168,5,28,3111,46,105,16,17,2,30,16,66,26,22,36,119,34,22,38,65,28,102,46,108,46,22,72,83,4,93,46,7,24,42,3042,5,29,22,6,75,4,20,64,2,13,15,68,189,148,23,52,8,18,35,69,53,22,8,207,20,21,27,212,36,3030,59,74,11,2,64,32,92,13,37,78,252,77,44,25,28,53,183,95,40,17,81".split(",")){ p+=+d; betaViva.add(p); } }
  let s=7;
  const r=()=>(s=s*16807%2147483647)/2147483647;
  for(let i=0;i<4000;i++){ for(let m=0;m<6;m++) Math.round((10+(r()-0.5)*0.4)*100)/100; }   // el barrido de divisa va antes en la sonda
  let idx=0; const peor=[];
  for(const cat of ["restaurantes","compras","suscripciones"]) for(const pre of [[1.2,1.3],[1.2,1.25,1.3],[9.9,10.5,10],[20,21,19.5,20.5]]) for(const nn of [4,7,12]){
    let mas=0;
    for(let i=0;i<1500;i++,idx++){
      const ex=[];
      for(let k=0;k<nn;k++) ex.push(fila("CAFE EJEMPLO",`2026-${String(4+Math.floor(r()*7)).padStart(2,"0")}-${String(1+Math.floor(r()*28)).padStart(2,"0")}T10:00:00Z`,pre[Math.floor(r()*pre.length)],{category:cat}));
      const vivas=c.detectSubscriptions(ex).filter(x=>x.active).length;
      if(vivas>(betaViva.has(idx)?1:0)) mas++;
    }
    peor.push([`${cat} ${JSON.stringify(pre)} ${nn} compras`,mas]);
  }
  const mal=peor.filter(([,mas])=>mas>2);
  assert.equal(mal.length,0,`más de 2 falsas de más que beta por 1.500: ${mal.map(x=>x.join(": ")).join("; ")}`);
});

test("rescate solo con serie de verdad: mensual desde 4 cobros, bimestral desde 4, y días parecidos",()=>{
  // Una serie de 4 cobros o más con una compra suelta se sigue rescatando; con solo 3 cobros mensuales
  // o bimestrales no se rescata, porque 3 cobros al azar cuadran demasiado a menudo.
  const suelta=(merchant,fecha,imp)=>fila(merchant,fecha,imp);
  const cuatro=[...mensual(M,10,12.99,[6,7,8,9]), suelta(M,"2026-10-24T14:00:00Z",13.49)];
  let subs=c.detectSubscriptions(cuatro);
  assert.equal(subs.length,1); assert.equal(subs[0].amount,12.99); assert.equal(subs[0].months,4);
  const tres=[...mensual(M,10,12.99,[7,8,9]), suelta(M,"2026-10-24T14:00:00Z",13.49)];
  assert.equal(c.detectSubscriptions(tres).length,0);
  const bimTres=[...mensual("CLUB BIMESTRAL EJ",10,12.99,[5,7,9]), suelta("CLUB BIMESTRAL EJ","2026-09-24T14:00:00Z",13.49)];
  assert.equal(c.detectSubscriptions(bimTres).length,0);
  // Días que bailan más de 3: no es una serie de verdad para el rescate.
  const baila=[fila(M,"2026-06-10T10:00:00Z",12.99), fila(M,"2026-07-14T10:00:00Z",12.99), fila(M,"2026-08-06T10:00:00Z",12.99), fila(M,"2026-09-10T10:00:00Z",12.99), suelta(M,"2026-09-25T14:00:00Z",13.49)];
  assert.equal(c.detectSubscriptions(baila).filter(x=>x.months>=4 && x.amount===12.99).length,0);
  // Compras sueltas del ejemplo de la revisión: ninguna suscripción.
  const cafe=[["04-24",1.2],["05-04",1.3],["05-08",1.2],["05-18",1.25],["07-18",1.25],["08-20",1.2],["10-14",1.25]]
    .map(([d,a])=>fila("CAFE EJEMPLO",`2026-${d}T10:00:00Z`,a,{category:"restaurantes"}));
  assert.equal(c.detectSubscriptions(cafe).length,0);
});

// Revisión de Chatin/Claude sobre 59c817fa (24/12/2026): la excepción bimestral no pasaba por
// serieDeVerdad y el rescate semanal inventaba suscripciones. Ante la duda, lo de la beta.
test("caso 1: bimestral de 3 cobros de 12,99 (may, jul, sep) y 13,49 el 10/10, el más reciente: como la beta, octubre pendiente 12,99",()=>{
  const ex=[...mensual(M,10,12.99,[5,7,9]), fila(M,"2026-10-10T10:00:00Z",13.49)];
  const subs=c.detectSubscriptions(ex);
  assert.equal(subs.length,1);
  assert.equal(subs[0].cada,1,"no se rescata una bimestral de 3 cobros");
  const mod=modelo(estado(ex));
  igual(lee(mod,OCT),[`${M} 10 12.99 pendiente`]);
  assert.equal(mod.mes(OCT).total,12.99);
  igual(lee(mod,NOV),[`${M} 10 12.99 pendiente`]);
  assert.equal(mod.mes(NOV).total,12.99);
});

test("bimestral de 4 cobros con el importe suelto como cobro más reciente (13,49 el 10/10): como la beta",()=>{
  // mar, may, jul, sep a 12,99 y 13,49 el 10/10, el cobro más reciente: la beta lo lee mensual
  // (octubre y noviembre pendientes 12,99) y así se queda.
  const ex=[...mensual("CLUB BIMESTRAL EJ",10,12.99,[3,5,7,9]), fila("CLUB BIMESTRAL EJ","2026-10-10T14:00:00Z",13.49)];
  const subs=c.detectSubscriptions(ex);
  assert.equal(subs.length,1);
  assert.equal(subs[0].cada,1);
  assert.equal(subs[0].months,5);
  const mod=modelo(estado(ex));
  igual(lee(mod,OCT),["CLUB BIMESTRAL EJ 10 12.99 pendiente"]);
  assert.equal(mod.mes(OCT).total,12.99);
  igual(lee(mod,NOV),["CLUB BIMESTRAL EJ 10 12.99 pendiente"]);
  assert.equal(mod.mes(NOV).total,12.99);
  // Si el grupo entero ya es bimestral por sí solo (feb, abr, jun, ago y el 10/10), la beta también
  // lo ve bimestral y no cambia nada.
  const solo=c.detectSubscriptions([...mensual(M,10,12.99,[2,4,6,8]), fila(M,"2026-10-10T10:00:00Z",13.49)]);
  assert.equal(solo.length,1);
  assert.equal(solo[0].cada,2);
});

test("positivo bimestral: 12,99 feb, abr, jun, ago y oct con una compra de 13,49 en mayo: sigue bimestral",()=>{
  const ex=[...mensual(M,10,12.99,[2,4,6,8,10]), fila(M,"2026-05-15T14:00:00Z",13.49)];
  const subs=c.detectSubscriptions(ex);
  assert.equal(subs.length,1);
  assert.equal(subs[0].cada,2);
  assert.equal(subs[0].amount,12.99);
  assert.equal(subs[0].months,5);
  const mod=modelo(estado(ex));
  igual(lee(mod,OCT),[`${M} 10 12.99 pagada`]);
  assert.equal(mod.mes(OCT).total,0);
  igual(lee(mod,NOV),[]);
  assert.equal(mod.mes(NOV).total,0);
});

test("caso 2: ocio semanal de 12 (29/09, 06/10, 13/10, 20/10) y 12,40 el 22/10: como la beta, ninguna suscripción",()=>{
  const O="OCIO EJEMPLO";
  const ex=["2026-09-29","2026-10-06","2026-10-13","2026-10-20"].map(d=>fila(O,d+"T10:00:00Z",12,{category:"ocio"}))
    .concat(fila(O,"2026-10-22T10:00:00Z",12.4,{category:"ocio"}));
  assert.equal(c.detectSubscriptions(ex).length,0);
  const mod=modelo(estado(ex));
  igual(lee(mod,OCT),[]);
  assert.equal(mod.mes(OCT).total,0);
  igual(lee(mod,NOV),[]);
  assert.equal(mod.mes(NOV).total,0);
});

test("dos planes del mismo comercio, 12,99 el día 10 y 13,49 el día 20: dos suscripciones mensuales",()=>{
  const D="DOS PLANES EJ";
  const ex=[5,6,7,8,9,10].flatMap(m=>mensual(D,10,12.99,[m]).concat(mensual(D,20,13.49,[m])));
  const subs=c.detectSubscriptions(ex);
  assert.equal(subs.length,2);
  igual(subs.map(s=>s.amount).sort((a,b)=>a-b),[12.99,13.49]);
  const mod=modelo(estado(ex));
  igual(lee(mod,OCT),[`${D} 10 12.99 pagada`,`${D} 20 13.49 pagada`]);
  assert.equal(mod.mes(OCT).total,0);
  igual(lee(mod,NOV),[`${D} 10 12.99 pendiente`,`${D} 20 13.49 pendiente`]);
  assert.equal(mod.mes(NOV).total,26.48);
});

// Los bordes de cada condición del rescate: quitar o mover cualquiera de ellas cambia una de estas filas.
test("bordes del rescate: días a 3 y a 4, fin de mes y de año, un mes saltado, y lo que ya cuadraba entero",()=>{
  const A=12.99, B=13.49;
  const lee=l=>c.detectSubscriptions(l.map(([d,a])=>fila(M,`${d.length===5?"2026-"+d:d}T10:00:00Z`,a))).map(s=>[s.amount,s.per,s.cada,s.months].join(" "));
  const casos=[
    ["anual con 3 días de diferencia",[["2025-06-10",A],["2026-06-13",A],["09-02",B]],["12.99 anio 1 2"]],
    ["anual con 4 días",[["2025-06-10",A],["2026-06-14",A],["09-02",B]],[]],
    ["anual del 31/12 al 1/1",[["2024-12-31",A],["2026-01-01",A],["09-02",B]],["12.99 anio 1 2"]],
    ["mensual con 3 días",[["06-10",A],["07-13",A],["08-10",A],["09-10",A],["09-25",B]],["12.99 mes 1 4"]],
    ["mensual con 4 días",[["06-10",A],["07-14",A],["08-10",A],["09-10",A],["09-25",B]],[]],
    ["mensual entre el 31 y el 1",[["05-31",A],["07-01",A],["07-31",A],["08-31",A],["09-15",B]],["12.99 mes 1 4"]],
    ["mensual con un mes saltado",[["05-10",A],["06-10",A],["08-10",A],["09-10",A],["09-25",B]],[]],
    ["dos precios repetidos y uno suelto",[["05-10",A],["06-10",A],["07-10",13.1],["08-10",13.1],["08-25",B]],[]],
    ["bimestral con la compra en medio",[["03-10",A],["05-10",A],["06-12",B],["07-10",A],["09-10",A]],["12.99 mes 2 4"]],
    ["bimestral que ya cuadraba entera",[["02-10",B],["04-10",A],["06-10",A],["08-10",A],["10-10",A]],["12.99 mes 2 5"]],
    ["bimestral con dos compras en medio: como antes",[["02-10",A],["03-10",B],["04-10",A],["06-10",A],["07-10",13.1],["08-10",A],["10-10",A]],["12.99 mes 1 7"]],
    ["mensual con un cobro lejano: como antes",[["02-10",B],["05-10",A],["06-10",A],["07-10",A],["08-10",A]],["12.99 mes 1 5"]],
    ["tres precios a la vez: como antes",[6,7,8,9].flatMap(m=>[["0"+m+"-05",A],["0"+m+"-15",B],["0"+m+"-25",13.79]]),[]],
  ];
  for(const [que,l,sale] of casos) assert.deepEqual(Array.from(lee(l)),sale,que);
});
