// UNA PALABRA EN COMÚN CON LA DEUDA NO HACE DE UNA COMPRA UN TROZO DE SU CUOTA (26/12/2026). Con una deuda
// «Préstamo Roble» de 210 € al mes, un café de 10,37 o de 40,11 en «CAFE ROBLE» se ataba como trozo de la cuota
// y desaparecía de lo gastado. Lo que sí es un trozo —trae el número del préstamo, dice que es un préstamo, una
// cuota o un recibo, o se llama solo como quien cobra— tiene que seguir atándose.
// Motor real con el reloj clavado en el 21/11/2026; cifras y nombres inventados (el repo es público).
import assert from "node:assert/strict";
import {cargarMotor,base,mov,dia,NOV} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
const deuda=(name,extra)=>Object.assign({id:"d",name,value:6000,monthly:210,months:30,day:5,asOf:NOV-2,account:"sabadell"},extra||{});
const cargo=(merchant,amount,extra)=>mov("x",10,amount,Object.assign({merchant,obName:merchant,source:"ob:sabadell"},extra||{}));
const estado=(d,filas,over)=>base(Object.assign({debts:[].concat(d),expenses:base().expenses.concat(filas)},over||{}));
const atado=(d,x,over,mas)=>{ const a=c.cuotasDeDeudaPorMarcar(estado(d,[x].concat(mas||[]),over)).find(a=>a.e===x); return a?a.debtId:null; };
const gastado=(d,x)=>Math.round(c.monthBudgetStats(estado(d,[x])).gastado*100);
const BASE=18050, roble=deuda("Prestamo Roble");
let n=0,mal=0;
function test(name,fn){ try{ fn();n++;console.log("✓ "+name); }catch(e){ mal++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }

test("un café de 10,37 o de 40,11 en «CAFE ROBLE» suma en lo gastado, tenga la categoría que tenga",()=>{
  for(const amt of [10.37,40.11]) for(const category of ["otros","bares","super"]){
    const x=cargo("CAFE ROBLE",amt,{category});
    assert.equal(atado(roble,x),null,amt+" "+category);
    assert.equal(gastado(roble,x),BASE+Math.round(amt*100),amt+" "+category);
  }
});
test("ni otro comercio que comparte la palabra, aunque diga pago, compra o tarjeta de crédito",()=>{
  for(const m of ["CASA ROBLE","MUEBLES ROBLE","PAGO EN CAFE ROBLE","COMPRA TARJETA CREDITO CAFE ROBLE","COMPRA TARJ. VISA CREDITO ROBLE","EL ROBLE","ROBLE 24H","FARMACIA ROBLE SL","BAR R ROBLE","R. FARMACIA ROBLE","R/ BAR ROBLE","ROBLE CONSUMER ELECTRONICS"])
    assert.equal(atado(roble,cargo(m,40.11)),null,m);
});
test("«ROBLE» a secas con una categoría de compra puesta es una compra",()=>{
  assert.equal(atado(roble,cargo("ROBLE",40.11,{category:"bares"})),null);
  assert.equal(atado(roble,cargo("ROBLE",40.11,{card:"1234"})),null,"pagada con tarjeta");
  assert.equal(atado(roble,cargo("R/ ROBLE",40.11,{card:"1234"})),null,"tampoco con «R/»");
  assert.equal(atado(roble,cargo("ROBLE",40.11,{concept:"Compra tarjeta"})),null,"lo dice el concepto");
  assert.equal(atado(deuda("Prestamo Mercadona"),cargo("MERCADONA",40.11)),null,"el nombre ya es de una tienda");
});
test("lo que dice que es un préstamo, una cuota o un recibo de esa deuda sigue atándose y no es gasto",()=>{
  for(const m of ["PRESTAMO ROBLE","CUOTA ROBLE","RECIBO ROBLE","ADEUDO SEPA ROBLE","ROBLE FINANCIACION","ROBLE CREDITO AL CONSUMO","DOMICILIACION ROBLE GESTION","TRANSFERENCIA A ROBLE",
    "PTMO ROBLE","PTMO. ROBLE IBERIA","RCBO.ROBLE"]){
    const x=cargo(m,40.11);
    assert.equal(atado(roble,x),"d",m);assert.equal(gastado(roble,x),BASE,m);
  }
  for(const extra of [{concept:"Recibo préstamo"},{note:"Cuota 3 de 30"}]) assert.equal(atado(roble,cargo("Roble Gestión",40.11,extra)),"d",JSON.stringify(extra));
});
test("el que se llama solo como quien cobra, con su forma jurídica o su trámite, también",()=>{
  for(const m of ["ROBLE","Roble S.A.U.","PAGO ROBLE","BANCO ROBLE SA SUCURSAL EN ESPAÑA","CARGO CTA ROBLE","R/ ROBLE","ROBLE CONSUMER EFC","ROBLE EFC 1234567"]) assert.equal(atado(roble,cargo(m,40.11)),"d",m);
});
test("con número de préstamo de un cargo que ya era suyo o con el comercio aprendido, da igual el nombre",()=>{
  const oct=mov("oct",5,210,{date:dia(5,10),merchant:"ADEUDO CUOTA N.807756",obName:"ADEUDO CUOTA N.807756",source:"ob:sabadell",category:"deudas",debtId:"d"});
  assert.equal(atado(roble,cargo("CARGO N.807756",40.11),{},[oct]),"d");
  const x=cargo("CAFE ROBLE",40.11);
  assert.equal(atado(roble,x,{cuotaAlias:{[c.cuotaAliasKey(x)]:"d"}}),"d","se lo enseñó él");
});
test("dos palabras de la deuda, o el nombre de una financiera, bastan",()=>{
  assert.equal(atado(deuda("Préstamo Roble Norte"),cargo("GESTION ROBLE NORTE",40.11)),"d");
  assert.equal(atado(deuda("Préstamo Roble Norte"),cargo("CUOTA ROBLE",40.11)),null,"media deuda no la nombra");
  assert.equal(atado(deuda("Financiación muebles Roble"),cargo("MUEBLES ROBLE",40.11)),"d");
  assert.equal(atado(deuda("Préstamo Cofidis"),cargo("COFIDIS MADRID",40.11,{category:"compras"})),"d");
});
test("el comercio que ya cobró una cuota entera cobra también el trozo; el que solo se ató por un trozo, no",()=>{
  const fila=(amount)=>mov("oct",5,amount,{date:dia(5,10),merchant:"Roble Gestión",obName:"Roble Gestión",source:"ob:sabadell",category:"deudas",debtId:"d"});
  const x=cargo("ROBLE GESTION",40.11);
  assert.equal(atado(roble,x,{},[fila(210)]),"d");
  assert.equal(atado(roble,x,{},[fila(33)]),null,"un café mal atado no arrastra al siguiente");
});
console.log("deuda-trozo-nombre: "+n+" pruebas OK"+(mal?", "+mal+" MAL":""));
if(mal) process.exit(1);
