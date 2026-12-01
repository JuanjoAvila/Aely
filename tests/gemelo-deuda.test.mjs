import assert from "node:assert/strict";
import { test } from "node:test";
import { withOwnerStorage } from "./helpers/owner-storage-fixture.mjs";
import { loadPureLogicFromFile } from "../scripts/load-pure-logic.mjs";

/* CUOTA DOBLE POR EL GEMELO (feedback 2026-11-30). La notificación de TR entró y se casó como
   cuota de una deuda (`debtId`); luego el banco mandó el mismo cargo como «Movimiento» genérico.
   El emparejado automático excluía los avisos con `debtId`, así que quedaban dos gastos y la cuota
   no salía pagada. Datos ficticios: el repo es público. */
const c=withOwnerStorage(loadPureLogicFromFile());
const NOW=Date.parse("2026-10-13T12:00:00Z");
c.Date=class extends Date{constructor(...a){super(...(a.length?a:[NOW]));}static now(){return NOW;}};
const DAY="2026-10-10", AMT=42.5;
const debt={id:"gym",name:"Gimnasio Ejemplo",monthly:AMT,value:500,account:"trade_republic",day:10,asOf:2026*12+9};
const state=(expenses,bankTx=[])=>({accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:1000}],settings:{expenseBanks:["trade_republic"]},
  expenses,bankTx,gemelos:[],fixed:[],debts:[debt],oneoffs:[],flows:[],deleted:[],budget:1000,investments:[]});
const aviso=(extra={})=>Object.assign({id:"aviso-gym",date:DAY+"T08:00:00Z",amount:AMT,merchant:"Gimnasio Ejemplo",category:"deudas",debtId:"gym",source:"macrodroid",ent:"trade_republic"},extra);
const tx=()=>({date:DAY,amount:AMT,merchant:"Movimiento",ent:"trade_republic",status:"BOOK"});
function sync(s,txs){
  const add=c.importObExpenses(s,txs,[{aspsp:"Trade Republic",syncFrom:"2026-01-01"}])||[];
  const gemelos=c.pushGemelos(s.gemelos,c.gemelosDeImportacion(add,s.expenses));
  return c.reconcileGemelosAutomaticos(Object.assign({},s,{expenses:add.concat(s.expenses),gemelos,bankTx:txs}));
}
const visibles=s=>s.expenses.filter(e=>!e.possibleDup&&!e.autoGemelo);
const cuotas=s=>s.expenses.filter(e=>e.debtId==="gym"&&!e.possibleDup);

test("aviso ya casado a la cuota + cargo genérico del banco: un gasto y una cuota pagada",()=>{
  let s=sync(state([aviso()]),[tx()]);
  // La pasada de cuotas no debe reclamar la fila del banco como segunda cuota.
  const m=c.marcarCuotasDeDeuda(s); if(m) s=m.state;
  assert.equal(visibles(s).length,1,"un solo gasto visible");
  const banco=s.expenses.find(e=>e.source==="ob");
  assert.ok(banco,"la fila del banco existe");
  assert.equal(banco.autoGemelo,"aviso-gym","el cargo del banco queda emparejado con el aviso");
  assert.equal(cuotas(s).length,1,"una sola fila acredita la cuota");
  const st=c.debtPaymentState(s,debt,2026,10,13);
  assert.ok(st.expense,"la cuota sale pagada: el banco respalda al aviso");
  assert.equal(st.expense.id,"aviso-gym");
  assert.equal(c.reconcileGemelosAutomaticos(s),s,"estable: otra pasada no cambia nada");
});

test("sin el cargo del banco, la notificación sola no prueba el pago (como antes)",()=>{
  const s=state([aviso()]);
  assert.equal(c.debtPaymentState(s,debt,2026,10,13).expense,null);
});

test("si el banco ya trae otra cuota distinta, no se emparejan",()=>{
  const otra={id:"otra",name:"Préstamo Ejemplo",monthly:AMT,value:900,account:"trade_republic",day:10,asOf:2026*12+9};
  const banco={id:"banco-otra",date:DAY,amount:AMT,merchant:"Movimiento",obName:"Movimiento",ent:"trade_republic",source:"ob",status:"BOOK",category:"deudas",debtId:"otra"};
  const s0=Object.assign(state([banco,aviso()]),{debts:[debt,otra]});
  const s=c.reconcileGemelosAutomaticos(s0);
  assert.equal(s.expenses.filter(e=>e.autoGemelo||e.possibleDup).length,0,"ninguno se esconde");
  assert.equal(visibles(s).length,2);
});
