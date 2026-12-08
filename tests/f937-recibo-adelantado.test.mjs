import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
/* #937 punto 4 (8/12/2026), con datos sintéticos. Un recibo de agua bimensual previsto en diciembre
   cobra antes (30/11) y otra cifra (112,67 en vez de 122,02): con el nombre del emisor queda pagado
   solo; sin el nombre se pregunta, y «Ya llegó: es este cargo» lo marca. Lo que no debe pasar:
   que un cargo lejano, muy distinto o de un recibo que no es variable lo pague. */
const root=new URL('../',import.meta.url);
const source=f=>fs.readFileSync(new URL(f,root),'utf8');
const js=JSON.parse(source('src/build-order.json')).map(f=>source('src/modules/'+f)).join('\n');
const c=loadPureLogic(source('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js));
c.Date=class extends Date {constructor(...a){super(...(a.length?a:['2026-12-08T12:00:00+01:00']));}static now(){return Date.parse('2026-12-08T12:00:00+01:00');}};
let checks=0;const check=(n,fn)=>{fn();checks++;console.log('PASS '+n);};
const estado=(cargo,recibo)=>({accounts:[{id:'sb',ent:'sabadell',name:'Cuenta',value:3000,role:'fijos'}],settings:{expenseBanks:['sabadell']},debts:[],oneoffs:[],flows:[],deleted:[],bankTx:[],
  fixed:[Object.assign({id:'ag',name:'AGUAS SINTETICAS',amount:122.02,freq:'bimestral',months:[2,4,6,8,10,12],day:5,account:'sabadell',category:'agua'},recibo)],
  expenses:[Object.assign({id:'c1',extId:'r-ag',date:'2026-11-30',merchant:'AGUAS SINTETICAS SA',obName:'AGUAS SINTETICAS SA',amount:112.67,ent:'sabadell',category:'agua',source:'ob',status:'BOOK'},cargo)]});
const st=s=>c.fixedPaymentState(s,s.fixed[0],2026,12,8);
check('cobrado antes y con otra cifra, con su nombre: diciembre pagado con ese cargo',()=>{const r=st(estado());
  assert.equal(r.paid,true);assert.equal(r.expense.id,'c1');assert.equal(r.paidAmount,112.67);});
check('importe fuera del 25 %: no lo paga',()=>assert.equal(st(estado({amount:60})).paid,false));
check('a más de 15 días de su día: no lo paga',()=>assert.equal(st(estado({date:'2026-11-15'})).paid,false));
check('un recibo que no es agua, luz ni gas sigue con la regla estricta',()=>{
  const g={merchant:'GIMNASIO SINTETICO',obName:'GIMNASIO SINTETICO',category:'deporte'};
  assert.equal(st(estado(g,{category:'deporte',name:'GIMNASIO SINTETICO'})).paid,false);
  // Control: el mismo recibo marcado como variable sí lo casa.
  assert.equal(st(estado(g,{category:'deporte',name:'GIMNASIO SINTETICO',variable:true})).paid,true);});
check('«No es este recibo» lo suelta',()=>{const s=estado(),x=s.expenses[0];
  Object.assign(s,c.reciboNoPon(s,c.reciboNoClaves('ag',c.reciboNoIdentidad(x),x.id),true,Date.now()));assert.equal(st(s).paid,false);});
check('mensual: el cargo es del cobro más cercano, no del mes vecino',()=>{
  // Luz mensual del día 20: un cargo del 3/12 es el de noviembre (a 13 días) y no paga diciembre (a 17).
  const s=estado({date:'2026-12-03',merchant:'LUZ SINTETICA',obName:'LUZ SINTETICA'},{name:'LUZ SINTETICA',freq:'mes',months:undefined,day:20,category:'luz'});
  assert.equal(c.fixedPaymentState(s,s.fixed[0],2026,12,8).paid,false);
  // Control: del 8/12 sí es de diciembre (a 12 días; del de noviembre, a 18).
  const t=estado({date:'2026-12-08',merchant:'LUZ SINTETICA',obName:'LUZ SINTETICA'},{name:'LUZ SINTETICA',freq:'mes',months:undefined,day:20,category:'luz'});
  assert.equal(c.fixedPaymentState(t,t.fixed[0],2026,12,8).paid,true);});
check('sin el nombre del emisor: no se paga solo, se pregunta y «Ya llegó» lo marca',()=>{
  const s=estado({merchant:'ADEUDO RECIBO SEPA 0001',obName:'ADEUDO RECIBO SEPA 0001'});
  assert.equal(st(s).paid,false);
  const cand=c.fixedPaymentAdelantado(s,s.fixed[0],2026,12,8,false);assert.equal(cand&&cand.id,'c1');
  const m=c.marcarCargoAdelantado(s,'c1',s.fixed[0]);assert(m);assert.equal(m.e.reciboId,'ag');
  const r=st(m.state);assert.equal(r.paid,true);assert.equal(r.expense.id,'c1');
  const d=c.desmarcarCargoEnlazado(m.state,'c1','ag');assert.equal(st(d.state).paid,false);});
check('una transferencia sin nombre no se propone',()=>{
  const s=estado({merchant:'TRANSFERENCIA A PERSONA',obName:'TRANSFERENCIA A PERSONA',category:'otros'});
  assert.equal(c.fixedPaymentAdelantado(s,s.fixed[0],2026,12,8,false),null);});
console.log(checks+' checks OK');
