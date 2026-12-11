import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
import {paymentFixture} from './fixtures/payment-ui.mjs';
/* #937 (8/12/2026), con datos sintéticos. (1) Dos recibos del mismo nombre: el cargo que el extracto
   dio al de 25 € se puede pasar al otro con las piezas de «No es este recibo» y el pago se mueve
   entero (no queda pagado en los dos). (2) Cargo de una financiera de tarjeta: cuenta como gasto
   del mes en que se cobra, UNA vez (criterio de caja, decisión del 8/12). */
const root=new URL('../',import.meta.url);
const source=f=>fs.readFileSync(new URL(f,root),'utf8');
const js=JSON.parse(source('src/build-order.json')).map(f=>source('src/modules/'+f)).join('\n');
const c=loadPureLogic(source('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js));
c.Date=class extends Date {constructor(...a){super(...(a.length?a:['2026-10-18T12:00:00+02:00']));}static now(){return Date.parse('2026-10-18T12:00:00+02:00');}};
let checks=0;const check=(n,fn)=>{fn();checks++;console.log('PASS '+n);};
// Copia de `reciboDesenlazar` (14-v4-screens, fuera de la lógica pura cargable): mismas piezas.
const desen=(s,f,x)=>{if(x.reciboId===f.id) return c.quitarCargoDeRecibo(s,x.id);const n=c.linkFixedPayment(s,x.id,null,2026,10,18);return n!==s?{state:n,e:null}:c.quitarPagoDelExtracto(s,f,x,2026,10,18);};
assert(/function reciboDesenlazar\(s,f,x,y,m,today\)\{\s+if\(!x\) return null;\s+if\(x\.reciboId===f\.id\) return quitarCargoDeRecibo\(s,x\.id\)\|\|null;\s+const n=linkFixedPayment\(s,x\.id,null,y,m,today\);\s+return n!==s\?\{state:n,e:null\}:quitarPagoDelExtracto\(s,f,x,y,m,today\);/.test(js),'reciboDesenlazar cambió: actualiza la copia');
const homonimos=()=>{const s=paymentFixture();s.fixed.push({id:'other',name:s.fixed[0].name,amount:60,account:'sabadell',freq:'mes',day:10});return s;};
const paid=(s,i)=>c.fixedPaymentState(s,s.fixed[i],2026,10,18).paid;
check('el extracto da el cargo a un recibo y el homónimo no se ofrece mientras sea suyo',()=>{const s=homonimos(),x=s.expenses[0];
  assert.equal(c.expensePaymentRelationUI(s,x).id,s.fixed[0].id);assert.equal(c.fixedExpenseEligible(s,x,s.fixed[1],2026,10,18),false);});
check('suelto, el homónimo se puede elegir y el pago se mueve entero',()=>{const s=homonimos(),x=s.expenses[0],u=desen(s,s.fixed[0],x);
  assert(u);assert.equal(c.expensePaymentRelationUI(u.state,x),null);assert(c.fixedExpenseEligible(u.state,x,u.state.fixed[1],2026,10,18));
  const l=c.linkFixedPayment(u.state,x.id,'other',2026,10,18);assert.equal(c.expensePaymentRelationUI(l,x).id,'other');assert.equal(paid(l,0),false);assert.equal(paid(l,1),true);});
check('financiera de tarjeta: gasto del mes en que se cobra, una sola vez',()=>{
  const s={accounts:[{id:'cb',ent:'caixabank',role:'ambos',spendFrom:true,value:900}],settings:{expenseBanks:['caixabank']},fixed:[],debts:[],oneoffs:[],flows:[],deleted:[],bankTx:[],
    expenses:[{id:'fin',extId:'r-fin',date:'2026-09-30',merchant:'FINANCIERA SINTETICA',obName:'FINANCIERA SINTETICA',amount:230.5,ent:'caixabank',category:'compras',source:'ob',status:'BOOK'},
      {id:'otro',extId:'r-o',date:'2026-10-02',merchant:'SUPER',obName:'SUPER',amount:10,ent:'caixabank',category:'supermercado',source:'ob',status:'BOOK'}]};
  const sep=c.monthBudgetStats(s,Date.parse('2026-09-30T20:00:00+02:00')),oct=c.monthBudgetStats(s,Date.parse('2026-10-18T12:00:00+02:00'));
  const spent=st=>Number(st.spent!=null?st.spent:st.gastado);
  assert.equal(spent(sep),230.5);assert.equal(spent(oct),10);});
console.log(checks+' checks OK');
