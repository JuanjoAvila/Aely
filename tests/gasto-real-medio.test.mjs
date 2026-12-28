// GASTO REAL MEDIO (diseño de Metas, trozo 4): lo que cuesta de verdad un mes, para el colchón y la
// meta de Libertad. Oráculo a mano en céntimos; el reloj es el sábado 21/11/2026 (Madrid).
// Cifras inventadas (el repo es público).
import assert from "node:assert/strict";
import {cargarMotor,base,mov,dia,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
const plano=v=>JSON.parse(JSON.stringify(v));
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("gasto-real-medio");

const en=(id,d,m,amount,extra)=>Object.assign(mov(id,d,amount,extra),{date:dia(d,m)});
// Un mes «normal» de 300 € en el día a día, más todo lo que NO es gasto y no debe sumar.
function mesNormal(m,extra){
  const p="m"+m+"_";
  return [
    en(p+"s",8,m,300,{category:"super"}),
    en(p+"inv",9,m,500,{category:"inversion"}),
    en(p+"tr",10,m,400,{category:"traspaso"}),
    en(p+"dup",11,m,200,{category:"super",possibleDup:true}),
    en(p+"lap",12,m,150,{category:"ocio"}),
    en(p+"meta",13,m,120,{category:"otros",goalId:"g1"}),
    en(p+"rec",14,m,50,{category:"hogar",reciboId:"r1",merchant:"Luz"}),
    en(p+"nom",3,m,-3000,{category:"ingreso",merchant:"Nómina Empresa SL"}),
  ].concat(extra||[]);
}
const recibo={id:"r1",name:"Luz",amount:50,day:14,freq:"mes",account:"sabadell"};
const deudaPlazo={id:"d1",name:"Coche",value:9000,monthly:100,months:48,day:5,asOf:2026*12+0,account:"sabadell"};
function estado(exps,over){
  const lapidas=exps.filter(e=>/_lap$/.test(e.id)).map(e=>c.keyOfExpense(e));
  return base(Object.assign({expenses:exps,fixed:[recibo],debts:[deudaPlazo],goals:[{id:"g1",name:"Viaje",target:1000,saved:0}],deleted:lapidas},over||{}));
}
const seis=[]; for(let m=4;m<=10;m++) seis.push(...mesNormal(m));   // abril..octubre
seis.push(...mesNormal(11,[en("nov_big",15,11,5000,{category:"super"})]));  // noviembre: mes en curso

t("6 meses cerrados: día a día + recibos + cuotas; fuera inversión, traspaso, repetido, lápida, meta y cargo de recibo", ()=>{
  const r=c.gastoRealMedio(estado(seis),AHORA);
  assert.equal(r.n,6);
  assert.equal(r.provisional,false);
  assert.deepEqual(plano(r.meses.map(x=>x.m)),[10,9,8,7,6,5],"de octubre a mayo: noviembre (en curso) y abril (7.º) fuera");
  r.meses.forEach(x=>{ assert.equal(x.diario,30000); assert.equal(x.recibos,5000); assert.equal(x.cuotas,10000); });
  assert.equal(r.mes,450);
  assert.equal(r.finMes,100,"la cuota con plazo, aparte para Libertad");
});

t("el mes en curso nunca entra, aunque sea enorme", ()=>{
  const sin=c.gastoRealMedio(estado(seis.filter(e=>e.id!=="nov_big")),AHORA);
  assert.equal(c.gastoRealMedio(estado(seis),AHORA).mes,sin.mes);
});

t("primer mes con menos de 20 días de datos: fuera; con 21, dentro", ()=>{
  const desde=(d,m)=>seis.filter(e=>{ const mm=+e.date.slice(5,7); return mm>m; }).concat([en("ini",d,m,300,{category:"super"})]);
  let r=c.gastoRealMedio(estado(desde(15,5)),AHORA);   // 15/5: 17 días de mayo
  assert.deepEqual(plano(r.meses.map(x=>x.m)),[10,9,8,7,6]);
  r=c.gastoRealMedio(estado(desde(10,6)),AHORA); // 10/6: 21 días de junio
  assert.equal(r.meses[r.meses.length-1].m,6);
  assert.equal(r.meses[r.meses.length-1].diario,30000);
});

t("con 1-2 meses sale provisional; con 0, sin cifra", ()=>{
  const dos=mesNormal(9).concat(mesNormal(10));
  const r=c.gastoRealMedio(estado(dos),AHORA);
  assert.equal(r.n,2); assert.equal(r.provisional,true); assert.equal(r.mes,450);
  const solo=c.gastoRealMedio(estado(mesNormal(11)),AHORA);
  assert.equal(solo.n,0); assert.equal(solo.mes,null); assert.equal(solo.provisional,false);
  assert.equal(c.gastoRealMedio(base(),AHORA).mes,null,"estado sin movimientos de meses cerrados");
});

t("un mes atípico (más de 2× la mediana de los otros) entra como la mediana", ()=>{
  const exps=[]; for(let m=5;m<=10;m++) exps.push(en("a"+m,8,m,m===8?2000:300,{category:"super"}));
  const r=c.gastoRealMedio(base({expenses:exps}),AHORA);
  assert.equal(r.n,6);
  assert.equal(r.meses.find(x=>x.m===8).atipico,true);
  assert.equal(r.mes,300);
  // Justo 2× no es atípico: (600+5×300)/6 = 350.
  const r2=c.gastoRealMedio(base({expenses:exps.map(e=>e.id==="a8"?Object.assign({},e,{amount:600}):e)}),AHORA);
  assert.equal(r2.mes,350);
});

t("cuotas: sin plazo cuenta mientras viva; con plazo, solo dentro de él; nada de céntimos perdidos", ()=>{
  const sinPlazo={id:"d2",name:"Familiar",value:3000,monthly:33.33,day:1,asOf:2026*12+0};
  const acabada={id:"d3",name:"Móvil",value:240,monthly:20,months:12,day:1,asOf:2025*12+6}; // jul-2025..jun-2026
  const r=c.gastoRealMedio(estado(seis,{fixed:[],debts:[sinPlazo,acabada]}),AHORA);
  const cuota=m=>r.meses.find(x=>x.m===m).cuotas;
  assert.equal(cuota(6),3333+2000,"junio: última del móvil");
  assert.equal(cuota(7),3333,"julio: el móvil ya acabó");
  assert.equal(r.finMes,Math.round(2*2000/6)/100);
  // Sin el recibo en la lista, su cargo vuelve a ser un gasto normal (50 €): no hay recibo que lo cubra.
  assert.equal(r.mes,Math.round((6*35000+6*3333+2*2000)/6)/100);
});
// 13/12/2026: Metas recorría el histórico unas quince veces y, con más de 5.000 fechas distintas, cada pasada volvía
// a leerlas todas (1 s de hilo parado a CPU x6 al acabar la entrada de Inicio). Ahora se leen una vez por array.
t("las fechas se leen una vez por histórico; otro array o una fecha ilegible se vuelven a leer", ()=>{
  const uno=seis.slice(), m=c.gastosMs(uno);
  assert.deepEqual(Array.from(m),uno.map(e=>Date.parse(e.date)));
  assert.equal(c.gastosMs(uno),m,"mismo array, mismas marcas");
  const dos=uno.concat([en("x",9,10,5)]);
  assert.equal(c.gastosMs(dos).length,uno.length+1,"un gasto más es otro array");
  const rota=uno.concat([{id:"rota",date:"sin fecha",amount:1}]);
  assert.equal(c.gastosMs(rota)[uno.length],AHORA,"ilegible = ahora, como dateMs");
  assert.notEqual(c.gastosMs(rota),c.gastosMs(rota),"y no se guarda");
  assert.equal(c.gastoRealMedio(estado(rota),AHORA).mes,c.gastoRealMedio(estado(uno),AHORA).mes);
});
// Integración de la 4.26.297: `gastosMs` da «ahora» a lo ilegible, como `dateMs`; aquí esas filas nunca contaron como
// primer movimiento (ni las de fecha numérica: se leía su texto). Vacía, nula, numérica o ilegible, lo mismo que antes.
t("el primer movimiento ignora la fecha vacía, nula, numérica o ilegible, como antes de `gastosMs`", ()=>{
  const raras=["",null,undefined,"sin fecha",1700000000000,0].map((date,i)=>({id:"r"+i,merchant:"X",amount:5,category:"super",date}));
  raras.forEach(e=>assert.equal(c.grmPrimerMovimiento({expenses:[e]}),null,String(e.date)));
  const buena=en("b",5,9,10);
  assert.equal(c.grmPrimerMovimiento({expenses:raras.concat([buena])}),Date.parse(buena.date));
  // Y el saldo del mes sigue leyendo cada fecha como `parseDate`.
  const viejo=e=>+c.parseDate(e.date);
  assert.deepEqual(Array.from(c.gastosMs(raras)),raras.map(viejo));
});
