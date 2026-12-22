// LA CABECERA DE GASTOS NO SUMA LO QUE EL MARGEN APARTA (fallo real del 01/12/2026, Mi ciclo).
// Ciclo abierto por la nómina del 30/11. El 01/12 entran 600 € sin nombre en el banco del día a
// día (traspaso que él pasó a «ingreso» y renombró). El margen ya lo apartaba como ingreso grande
// del ciclo (`esIngresoGrandeDeCiclo`), pero la cabecera y los días salían de `budgetRowSigned`,
// que lo sumaba: «Tus gastos +496,06 € a tu favor» y «Hoy +541,52 €» con 124,76 € gastados.
// Mismas filas del día, con nombres e identificadores inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
const AHORA=Date.parse("2026-12-01T18:00:00Z");
const c=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>source("src/modules/"+f)).join("\n")));
c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };

const fila=(id,ent,date,amount,merchant,category,extra)=>Object.assign({id,ent,date,amount,merchant,obName:merchant,category,source:"ob:"+ent+"#acc"+ent,status:"BOOK"},extra||{});
const tarjeta=(id,date,amount,merchant,category)=>({id,ent:"bancod",date,amount,merchant,category,source:"macrodroid"});
const FILAS=[
  fila("nom","bancof","2026-11-30T11:00:00.000Z",-3928.31,"NOMINA EMPRESA EJEMPLO SL","ingreso"),
  fila("cuo30","bancof","2026-11-30T11:00:00.000Z",195,"PRESTAMO CUOTA","deudas"),
  fila("tin","bancod","2026-11-30T11:00:00.000Z",-2050,"Movimiento","traspaso"),
  tarjeta("am1","2026-11-30T11:30:43.000Z",27.54,"Tienda Online","compras"),
  tarjeta("am2","2026-11-30T22:52:57.000Z",17.92,"Tienda Online","compras"),
  tarjeta("ia","2026-12-01T10:23:42.000Z",67.65,"Editor IA","ia"),
  fila("dup","bancod","2026-12-01T11:00:00.000Z",27.54,"Movimiento","otros",{possibleDup:true,source:"ob:bancod#dup#accbancod"}),
  // Entró como traspaso «Movimiento»; él lo pasó a ingreso y le puso nombre.
  fila("seis","bancod","2026-12-01T11:00:00.000Z",-600,"Recibo de Ana","ingreso",{obName:"Movimiento"}),
  fila("cuo","bancof","2026-12-01T11:00:00.000Z",465.9,"PRESTAMO CUOTA","deudas"),
  fila("tout1","bancof","2026-12-01T11:00:00.000Z",2050,"Titular Ejemplo","traspaso"),
  fila("ibi","bancof","2026-12-01T11:00:00.000Z",166.61,"AYUNTAMIENTO","recibos"),
  fila("i1","bancod","2026-12-01T11:00:00.000Z",-7.41,"Movimiento","ingreso"),
  fila("o1","bancod","2026-12-01T11:00:00.000Z",10.8,"Movimiento","otros"),
  fila("i2","bancod","2026-12-01T11:00:00.000Z",-13.41,"Movimiento","ingreso"),
  fila("tout2","bancof","2026-12-01T11:00:00.000Z",500,"Titular Ejemplo","traspaso"),
  tarjeta("su","2026-12-01T13:52:21.000Z",0.85,"Super Ejemplo","super"),
];
const estado=(expenses)=>JSON.parse(JSON.stringify({
  accounts:[{id:"f",ent:"bancof",role:"fijos",value:5000},{id:"d",ent:"bancod",role:"diario",spendFrom:true,value:900}],
  fixed:[],debts:[],oneoffs:[],expenses,bankTx:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:1210,
  flows:[{id:"yt",kind:"income",name:"YouTube y movil Anabel Ejemplo",amount:15,day:1}],
  settings:{budgetCycle:true,expenseBanks:["bancod"],gTotalMode:"net",lang:"es"}
}));
const r2=x=>+x.toFixed(2);
const HOY=20261201;
let n=0;
const caso=(nombre,fn)=>{ fn(); n++; console.log("  ✓ "+nombre); };

caso("el margen ya era el bueno: 1.106,06 € por debajo y el 600 en `grandes`",()=>{
  const s=estado(FILAS);
  const b=c.dashboardBudgetStats(s);
  assert.equal(b.cycle,true,"el ciclo lo abre la nómina del 30/11");
  assert.equal(r2(b.spent),124.76);
  assert.equal(r2(b.remaining),1106.06);
  assert.deepEqual(Array.from(b.grandes),[c.keyOfExpense(s.expenses[7])]);
});
caso("la cabecera: 103,94 € de gasto, no «+496,06 € a tu favor»",()=>{
  const b=c.dashboardBudgetStats(estado(FILAS));
  assert.equal(r2(b.income),20.82,"«otros ingresos» = solo los 20,82 € que sí devuelven margen (antes 620,82)");
  assert.equal(r2(b.balance),-103.94,"neto de gasto (antes +496,06)");
  assert.equal(r2(b.against),103.94); assert.equal(r2(b.shown),124.76,"lo gastado no baja con lo que entra (21/12/2026)");
  assert.ok(b.balance<=0,"un ingreso apartado nunca deja el titular «a tu favor»");
});
caso("«Hoy» y los días suman con la misma regla: 58,48 € de gasto, no «+541,52»",()=>{
  const s=estado(FILAS);
  const per=c.budgetPeriodOf(s);
  const cifra=c.gastosCifraDias(s,s.expenses,per,per.startMs,per.todayEndMs,false);
  const hoy=c.gastosDiaDe(cifra,HOY,"2026-12");
  assert.ok(hoy,"hay día de hoy");
  assert.equal(r2(hoy.sp),79.3);
  assert.equal(r2(hoy.inc),20.82);
  assert.equal(r2(c.gastosValor(hoy,"net")),58.48);
  const b=c.dashboardBudgetStats(s);
  assert.equal(r2(cifra.tot.sp),r2(b.spent),"los días suman lo gastado de la cabecera");
  assert.equal(r2(cifra.tot.inc),r2(b.income),"y lo ingresado");
});
caso("si lo vuelve a poner en traspaso (neutra), las cifras no cambian y deja de ser «grande»",()=>{
  const s=estado(FILAS.map(e=>e.id==="seis"?Object.assign({},e,{category:"traspaso"}):e));
  const b=c.dashboardBudgetStats(s);
  assert.equal(r2(b.balance),-103.94);
  assert.equal(r2(b.remaining),1106.06);
  assert.equal(b.grandes.length,0);
});
caso("una devolución grande en la categoría del gasto sí sigue sumando en la cabecera",()=>{
  const s=estado(FILAS.concat([fila("dev","bancod","2026-12-01T12:00:00.000Z",-250,"Devolucion Tienda","compras")]));
  const b=c.dashboardBudgetStats(s);
  assert.equal(r2(b.income),270.82);
  assert.equal(b.grandes.length,1);
});
console.log(`gastos-cabecera-grande-ciclo: ${n} casos OK`);
