// Fallo real 08/12/2026: «Coche» con día de cobro 2 que VW Bank cobra el 9 (cargo del 9/11 ya
// vinculado a la deuda). El 8/12 Recibos decía «Sin cargo del banco»: lo daba por no llegado una
// semana antes. Ahora el día esperado sale de los cargos vinculados (`debtDiaBanco`). Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const order=JSON.parse(read("src/build-order.json"));
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>read("src/modules/"+f)).join("\n")));
vm.runInNewContext(read("src/modules/14-v4-screens.js"),c);

const Y=2026, M=12;
const coche={id:"coche",name:"Coche",monthly:134.97,value:5000,account:"caixabank",day:2,asOf:Y*12+8};
const cargo=(id,date)=>({id,merchant:"Banco del coche",obName:"Banco del coche",amount:134.97,date,ent:"caixabank",category:"deudas",source:"ob",debtId:"coche"});
const estado=(expenses,d=coche)=>({debts:[d],expenses,fixed:[],flows:[],oneoffs:[],accounts:[{id:"cx",ent:"caixabank",value:900,role:"fijos"}],bankTx:[],deleted:[]});
const fila=(s,hoy)=>c.planChargesMonth(s,M,Y,hoy).paidBills.concat(c.planChargesMonth(s,M,Y,hoy).pendingBills).find(x=>x.id==="debt_coche");
const vista=(s,hoy)=>{ const pack=c.planChargesMonth(s,M,Y,hoy), proof=c.paymentEvidenceUI(s,Y,M,hoy);
  return c.planRecibosVista(pack,proof,hoy,c.planRecibosAvisos(s,pack,proof,Y,M,hoy),{}); };
const enRevisar=(s,hoy)=>vista(s,hoy).review.find(x=>x.id==="debt_coche")||null;
const dos=estado([cargo("oct","2026-10-09"),cargo("nov","2026-11-09")]);

test("con cargos del 9 vinculados, el día esperado es el 9",()=>{
  assert.deepEqual(JSON.parse(JSON.stringify(c.debtDiaBanco(dos,coche,Y,M))),{dia:9,escrito:2,seguidos:2});
  assert.equal(c.debtChargeDay(coche,Y,M,dos),9);
  assert.equal(c.debtChargeDay(coche,Y,M),2,"sin estado, el escrito");
});
test("el 8/12 la cuota sigue por pagar el 9, no «Sin cargo del banco»",()=>{
  const f=fila(dos,8);
  assert.equal(f.paid,false); assert.equal(f.day,9); assert.equal(f.overdue,false);
  assert.equal(enRevisar(dos,8),null);
  assert.equal(c.debtCuotaPartes(dos,coche,Y,M,8).paid,false,"Inicio dice lo mismo");
  assert.equal(c.monthNetForAccount(dos,"caixabank",Y,M,8),0,"el saldo aún no la resta");
});
test("el 12/12 sin cargo sí sale «Sin cargo del banco»",()=>{
  const f=fila(dos,12);
  assert.equal(f.paid,true);
  assert.equal(enRevisar(dos,12).rv,"unconf");
  assert.equal(c.monthNetForAccount(dos,"caixabank",Y,M,12),-134.97);
});
test("el cargo del 9/12 paga la cuota",()=>{
  const s=estado(dos.expenses.concat([cargo("dic","2026-12-09")]));
  assert.equal(fila(s,10).paid,true); assert.equal(enRevisar(s,10),null);
});
test("sin cargos vinculados manda el día escrito, como antes",()=>{
  const s=estado([]);
  assert.equal(c.debtDiaBanco(s,coche,Y,M),null);
  assert.equal(fila(s,8).paid,true); assert.equal(fila(s,8).day,2);
  assert.equal(enRevisar(s,8).rv,"unconf");
});
test("a dos días o menos del escrito manda el escrito",()=>{
  assert.equal(c.debtDiaBanco(estado([cargo("nov","2026-11-04")]),coche,Y,M),null);
});
test("con día 1, el cargo del último día del mes de antes es la cuota adelantada, no otro día",()=>{
  assert.equal(c.debtDiaBanco(estado([cargo("nov","2026-11-30")],{...coche,day:1}),{...coche,day:1},Y,M),null);
});
test("un solo mes mueve el día pero no propone cambiarlo",()=>{
  const s=estado([cargo("nov","2026-11-09")]);
  assert.equal(c.debtDiaBanco(s,coche,Y,M).seguidos,1);
  assert.equal(fila(s,8).paid,false);
});
test("con hueco entre meses no son seguidos; el más repetido manda",()=>{
  const s=estado([cargo("ago","2026-08-09"),cargo("sep","2026-09-02"),cargo("nov","2026-11-09")]);
  const b=c.debtDiaBanco(s,coche,Y,M);
  assert.equal(b.dia,9); assert.equal(b.seguidos,1);
});
test("cargos de otra deuda, borrados o del mes en curso no cuentan",()=>{
  assert.equal(c.debtDiaBanco(estado([{...cargo("x","2026-11-09"),debtId:"otra"}]),coche,Y,M),null);
  assert.equal(c.debtDiaBanco(estado([cargo("dic","2026-12-09")]),coche,Y,M),null);
  const x=cargo("nov","2026-11-09"),s=estado([x]); s.deleted=[c.keyOfExpense(x)];
  assert.equal(c.debtDiaBanco(s,coche,Y,M),null);
});
