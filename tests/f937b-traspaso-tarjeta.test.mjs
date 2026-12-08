import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
/* #937.5 (08/12/2026), con datos sintéticos. (2) La salida «PAGO TRANSFERENCIAS» de un banco y la llegada
   del mismo importe a otra cuenta tuya, hasta tres días después, son un traspaso: ni gasto ni ingreso.
   (3) La liquidación de la tarjeta («T. VISA CLASSIC») es gasto del mes en que se cobra, una sola vez,
   y nunca se toma por traspaso (criterio de caja, el mismo que la financiera del 08/12). */
const root=new URL('../',import.meta.url);
const source=f=>fs.readFileSync(new URL(f,root),'utf8');
const js=JSON.parse(source('src/build-order.json')).map(f=>source('src/modules/'+f)).join('\n');
const c=loadPureLogic(source('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>js));
const AHORA=Date.parse('2026-12-08T12:00:00+01:00');
c.Date=class extends Date {constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}};
let checks=0;const check=(n,fn)=>{fn();checks++;console.log('PASS '+n);};
const fila=(id,ent,dia,amount,merchant,category)=>({id,ent,date:'2026-12-0'+dia+'T10:00:00.000Z',amount,merchant,obName:merchant,category,source:'ob',status:'BOOK'});
const estado=(expenses)=>JSON.parse(JSON.stringify({
  accounts:[{id:'cx',ent:'caixabank',role:'ambos',spendFrom:true,value:5000},{id:'sb',ent:'sabadell',role:'fijos',value:1000}],
  fixed:[],debts:[],oneoffs:[],flows:[],deleted:[],bankTx:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:0,expenses,
  settings:{expenseBanks:['caixabank'],gTotalMode:'net',profile:{fullName:'Nadia Prueba Ejemplo'}}}));
const SALE=fila('sale','caixabank',1,2700,'PAGO TRANSFERENCIAS','otros');
const ENTRA=fila('entra','sabadell',4,-2700,'Movimiento','ingreso');
const CAFE=fila('cafe','caixabank',5,3.2,'Panaderia Ejemplo','super');
const VISA1=fila('v1','caixabank',2,1290.41,'T. VISA CLASSIC','compras'), VISA2=fila('v2','caixabank',3,78.03,'T. VISA CLASSIC','compras');
const pares=s=>Array.from(c.traspasosPropiosDe(s).keys()).sort();
const gastado=s=>+Number(c.monthBudgetStats(s,AHORA).spent).toFixed(2);

check('«PAGO TRANSFERENCIAS» y su llegada a tres días son un traspaso: no cuenta como gasto',()=>{
  const s=estado([SALE,ENTRA,CAFE]);
  assert.deepEqual(pares(s),['entra','sale']);
  assert.equal(c.expenseBucket(s.expenses[0],s),'neutra');
  assert.equal(c.expenseBucket(s.expenses[1],s),'neutra');
  assert.equal(gastado(s),3.2);
});
check('a cuatro días ya no: sigue siendo gasto',()=>{
  const s=estado([SALE,Object.assign({},ENTRA,{date:'2026-12-05T10:00:00.000Z'}),CAFE]);
  assert.deepEqual(pares(s),[]);assert.equal(gastado(s),2703.2);
});
check('sin la llegada en otra cuenta tuya, el pago sigue contando',()=>{
  assert.deepEqual(pares(estado([SALE,CAFE])),[]);
  assert.deepEqual(pares(estado([SALE,fila('x','sabadell',2,-2700,'Marta Vidal','ingreso')])),[],'un tercero no es la otra pata');
});
check('«Es un traspaso entre mis cuentas» usa la misma ventana de tres días',()=>{
  const s=estado([Object.assign({},SALE,{id:'00000000-0000-4000-8000-000000000001',category:'otros',obAcc:'X'}),
    Object.assign({},ENTRA,{id:'00000000-0000-4000-8000-000000000002',category:'traspaso'})]);
  s._historyOwner='u';s.accounts[0].bankUid='X';
  const ctx=c.ownTransferIndex(s,s.expenses[0]);
  assert.equal(c.ownTransferNear(ctx,s.expenses[0]).length,1);
});
check('la liquidación de la tarjeta cuenta en el mes que se cobra, una vez, y no es traspaso',()=>{
  const s=estado([VISA1,VISA2,CAFE]);
  assert.equal(gastado(s),1371.64);
  assert.equal(c.expenseBucket(s.expenses[0],s),'cuenta');
  const nov=c.monthBudgetStats(s,Date.parse('2026-11-20T12:00:00+01:00'));
  assert.equal(+Number(nov.spent).toFixed(2),0,'no se reparte al mes de las compras');
  // Aunque otra cuenta tuya reciba lo mismo esos días, una cuota de tarjeta no es dinero que se mueve.
  const t=estado([VISA1,fila('e','sabadell',2,-1290.41,'Movimiento','ingreso')]);
  assert.deepEqual(pares(t),[]);
});
console.log(checks+' checks OK');
