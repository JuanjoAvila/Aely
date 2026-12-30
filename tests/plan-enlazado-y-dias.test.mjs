import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import {cargarMotor} from "./helpers/plan-reparto-fixture.mjs";
const motor=clock=>{const c=cargarMotor(null,Date.parse(clock)); vm.runInNewContext(fs.readFileSync(new URL("../src/modules/14-v4-screens.js",import.meta.url),"utf8"),c); return c;};
const cases=[
 ["2026-12-30T12:00:00Z",2027,1,1,2],
 ["2026-12-31T12:00:00Z",2027,1,1,1],
 ["2027-01-01T12:00:00Z",2027,1,1,0],
 ["2027-03-27T23:30:00Z",2027,3,29,1],
 ["2026-10-24T23:30:00Z",2026,10,26,1],
 ["2027-01-02T12:00:00Z",2026,12,30,-3]
];
for(const [clock,y,m,day,expected] of cases){
 const c=motor(clock);
 assert.equal(c.planDiasHasta({day},y,m),expected,clock);
}
const c=motor("2026-12-30T12:00:00Z");
const pack={pendingBills:[{id:"a",day:1},{id:"b",day:5},{id:"c",day:6}],paidBills:[]};
assert.equal(c.planRecibosVista(pack,{confirmed:{}},0,{}, {},2027,1).week,2);
assert.equal(c.planDiasHasta({day:30,dayMes:12},2027,1),0);
console.log("Días de calendario: 8/8");
import {base} from "./helpers/plan-reparto-fixture.mjs";
const linked=(c)=>{
 const s=base({accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:710}],flows:[{id:"ing",kind:"income",name:"Ingreso periódico",amount:380,to:"sabadell",day:31}],expenses:[{id:"p",date:"2026-12-29T10:00:00Z",amount:-120,category:"ingreso",merchant:"Transferencia prueba",ent:"sabadell",source:"ob",status:"BOOK"}],bankTx:[]});
 return c.flowEnlazar(s,"ing","p",2026,12,30,1);
};
for(const [clock,day] of [["2026-12-30T12:00:00Z",30],["2026-12-31T12:00:00Z",31],["2027-01-01T12:00:00Z",31]]){
 const c=motor(clock), s=JSON.parse(JSON.stringify(linked(motor("2026-12-30T12:00:00Z"))));
 assert.ok(s.flows[0].llegadas[2026*12+12],"enlace guardado por el cliente anterior");
 const f=s.flows[0], before=JSON.stringify(s), saldo=c.monthNetForAccount(s,"sabadell",2026,12,day), llega=c.flowLlegoIn(s,f,2026,12,day);
 const st=c.flowEstadoMes(s,f,2026,12,day);
 assert.equal(st.llego,true,clock); assert.equal(st.expense.id,"p"); assert.equal(st.day,29);
 assert.equal(c.planChargesMonth(s,12,2026,day).flowsDone[0].expenseId,"p");
 assert.equal(c.monthNetForAccount(s,"sabadell",2026,12,day),saldo);
 assert.equal(c.flowLlegoIn(s,f,2026,12,day),llega); assert.equal(JSON.stringify(s),before);
 const sin=JSON.parse(before);delete sin.flows[0].llegadas;
 if(day===30) assert.equal(c.flowEstadoMes(sin,sin.flows[0],2026,12,day).llego,false,"sin enlace no se adelanta");
}
console.log("Enlace manual previo: tres fechas, saldos y marcador iguales");
const casoEnero=base({settings:{budgetCycle:true,expenseBanks:["sabadell"]},accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:710},{id:"rev",ent:"revolut",role:"diario",value:412,spendFrom:true}],flows:[{id:"ing",kind:"income",name:"Ingreso periódico",amount:380,to:"sabadell",day:1,llegadas:{[2027*12+1]:{expenseId:"p",date:"2026-12-30",bank:"revolut",amount:380,ob:true}}}],expenses:[{id:"p",date:"2026-12-30T09:00:00Z",amount:-380,category:"ingreso",merchant:"Ingreso otro banco",ent:"revolut",source:"ob",status:"BOOK"},{id:"n",date:"2026-12-29T10:00:00Z",amount:-1700,category:"ingreso",merchant:"Nómina prueba",ent:"sabadell",source:"manual"}],bankTx:[]});
for(const [clock,day] of [["2026-12-30T12:00:00Z",0],["2026-12-31T12:00:00Z",0],["2027-01-01T12:00:00Z",1]]){
 const c=motor(clock), f=casoEnero.flows[0], mut=s=>s.replace('if(f.kind==="income"&&diaMadrid(enlazada.date)<=diaMadrid(new Date().toISOString()))','if(false)'); mut.modulo="08-motor-bank.js";
 const anterior=cargarMotor(mut,Date.parse(clock));
 assert.ok(c.flowEstadoMes(casoEnero,f,2027,1,day).llego,clock);
 assert.equal(c.flowEstadoMes(casoEnero,f,2027,1,day).expense.id,"p");
 assert.equal(c.planChargesMonth(casoEnero,1,2027,day).flowsDone[0].expenseId,"p");
 const dinero=x=>JSON.stringify([x.monthNetForAccount(casoEnero,"sabadell",2027,1,day),x.pendingWalkEvents(casoEnero,2027,1,day),casoEnero.accounts.map(a=>x.saldoCuentaMostrada(a,x.insumosSaldoGasto(casoEnero)))]);
 assert.equal(dinero(c),dinero(anterior),clock+": dinero igual al motor anterior");
}
console.log("Mi ciclo enero, enlace de otro banco: tres fechas y paridad monetaria");
