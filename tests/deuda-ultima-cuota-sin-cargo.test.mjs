// EL ÚLTIMO MES NO SE VA DEL PLAN (feedback 29/11/2026, capturas del dueño): la financiación del
// gimnasio (174,48 €, una sola cuota el 29/11) desapareció de Plan —ni pendiente ni en «Ya pagados»—,
// de «A dónde va tu sueldo» (Deudas 910,85 € «2 cuotas») y de «Te sobran» sin haberse cobrado. Pasado su
// día, `debtPaidCount` la contaba, el saldo quedaba a 0, `debtActive` daba false y todo el plan la saltaba.
// Regla del dueño: lo que acaba ESTE mes (deuda, recibo, meta) sigue contando este mes —la cuota,
// pendiente hasta que case el cargo real; pagada cuando case— y se va solo el mes siguiente, respetando
// «Restar del presupuesto» de cada deuda. Motor real con el reloj clavado; cifras inventadas.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {createLogicSandbox,extractPureLogicSource} from "../scripts/load-pure-logic.mjs";
import {base,mov} from "./helpers/plan-reparto-fixture.mjs";

const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
function motorA(iso){
  const AHORA=Date.parse(iso);
  const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
  class Reloj extends Date{constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}}
  const c=createLogicSandbox({Date:Reloj});
  vm.runInNewContext(extractPureLogicSource(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)),c);
  return c;
}
const nov=motorA("2026-11-30T11:00:00Z");   // lunes 30/11, 12:00 Madrid: el día de la última cuota (29) ya pasó
const dic=motorA("2026-12-02T11:00:00Z");   // el mes siguiente
const NOV=2026*12+10;
const cts=x=>Math.round(x*100);
const gym=extra=>Object.assign({id:"gym",name:"Financiación gym sintética",value:174.48,original:1040,monthly:174.48,months:1,day:29,asOf:NOV,account:"sabadell"},extra||{});
const otra={id:"otra",name:"Otras cuotas sintéticas",value:20000,monthly:910.85,months:30,day:2,asOf:NOV-4,account:"sabadell"};
const cargo={id:"cargo-gym",merchant:"Gym sintético",obName:"Gym sintético",amount:174.48,date:"2026-11-29",ent:"sabadell",category:"deudas",source:"ob",status:"BOOK",debtId:"gym"};
// Un recibo que deja de cobrarse desde diciembre (pausa desde el mes siguiente) y una meta que se completa este mes.
const recibo={id:"r-fin",name:"Recibo que acaba sintético",amount:40,day:10,freq:"mes",account:"sabadell",pausedFrom:2026*12+12,pausedUntil:2027*12+6};
const meta={id:"m-fin",name:"Meta que acaba sintética",target:300,saved:300,done:true};
const escenario=(o={})=>base({budget:1000,debts:[otra,gym(o.gym)],fixed:[recibo],goals:[meta],
  reservaLog:[{id:"rl1",goalId:"m-fin",amount:100,date:"2026-11-15T10:00:00.000Z"}],
  expenses:base().expenses.concat(o.cargo?[cargo]:[])});
const fila=(lista)=>lista.filter(x=>x.id==="debt_gym");

let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }

test("precondición: pasado su día, el saldo ya es 0 y la deuda deja de estar activa",()=>{
  assert.equal(nov.debtBalance(gym()),0);
  assert.equal(nov.debtActive(gym()),false);
});
test("último mes, sin cargo: la cuota sigue en Plan, pendiente y vencida (no desaparece ni sale pagada)",()=>{
  const p=nov.planChargesMonth(escenario(),11,2026,30);
  assert.equal(fila(p.paidBills).length,0,"no está en «Ya pagados»");
  const f=fila(p.pendingBills);
  assert.equal(f.length,1,"está pendiente");
  assert.equal(cts(f[0].amount),17448);
  assert.equal(f[0].overdue,true,"tocaba el 29");
});
test("último mes, con el cargo real casado: en «Ya pagados» con lo cobrado",()=>{
  const p=nov.planChargesMonth(escenario({cargo:true}),11,2026,30);
  assert.equal(fila(p.pendingBills).length,0);
  assert.equal(fila(p.paidBills).length,1);
  assert.equal(fila(p.paidBills)[0].paidAmount,174.48);
});
test("último mes: «A dónde va tu sueldo» cuenta la cuota en Deudas (3 cuotas → aquí 2) y en lo que queda por pagar",()=>{
  const r=nov.planReparto(escenario(),{});
  assert.equal(r.nDeu,2,"910,85 + gimnasio");
  assert.equal(r.deu,91085+17448,"Deudas = 1.085,33");
  const g=r.deudas.find(x=>x.id==="gym");
  assert.ok(g,"el gimnasio está en el reparto");
  assert.equal(g.pagada,false,"sin cargo, pendiente");
  assert.equal(r.qDeu,17448,"queda por pagar la del gimnasio (la otra, día 2, ya pasó)");
  const pagado=nov.planReparto(escenario({cargo:true}),{});
  assert.equal(pagado.deudas.find(x=>x.id==="gym").pagada,true,"con el cargo, pagada");
  assert.equal(pagado.deu,91085+17448,"y sigue contando en Deudas");
});
test("último mes: respeta «Restar del presupuesto» de la deuda",()=>{
  assert.equal(nov.planReparto(escenario({gym:{restarPres:true}}),{}).reservaDeudas,17448,"encendido: reserva la cuota");
  assert.equal(nov.planReparto(escenario({gym:{restarPres:false}}),{}).reservaDeudas,0,"apagado: nada");
});
test("último mes: el recibo que acaba y la meta que se completa siguen contando",()=>{
  const r=nov.planReparto(escenario(),{});
  assert.ok(r.rec>=4000,"el recibo de 40 € cuenta en Recibos");
  assert.equal(r.met,10000,"lo apartado para la meta cuenta en Metas");
});
test("último mes: liquidada a mano (settledAt) manda lo que dijo la persona: no queda pendiente",()=>{
  const p=nov.planChargesMonth(escenario({gym:{settledAt:"2026-11-20T10:00:00.000Z"}}),11,2026,30);
  assert.equal(fila(p.pendingBills).length,0);
});
test("una cuota intermedia sigue como siempre (por calendario)",()=>{
  const p=nov.planChargesMonth(escenario({gym:{months:3,value:523.44,asOf:NOV-1}}),11,2026,30);
  assert.equal(fila(p.pendingBills).length,0);
  assert.equal(fila(p.paidBills).length,1);
});
test("el mes siguiente: la deuda, el recibo y la meta ya no cuentan",()=>{
  const s=escenario();
  const p=dic.planChargesMonth(s,12,2026,2);
  assert.equal(fila(p.pendingBills).length+fila(p.paidBills).length,0,"la deuda se va");
  assert.equal(p.pendingBills.concat(p.paidBills).filter(x=>x.id==="fixed_r-fin").length,0,"el recibo se va");
  const r=dic.planReparto(s,{});
  assert.equal(r.deudas.some(x=>x.id==="gym"),false);
  assert.equal(r.nDeu,1);
  assert.equal(r.met,0,"la meta completada no aparta nada en diciembre");
  assert.equal(dic.planReparto(escenario({gym:{restarPres:true}}),{}).reservaDeudas,0,"ni reserva presupuesto");
});

if(fallos){ console.log(`deuda-ultima-cuota-sin-cargo: ${fallos} fallan`); process.exit(1); }
console.log(`deuda-ultima-cuota-sin-cargo: ${total} pruebas OK`);
