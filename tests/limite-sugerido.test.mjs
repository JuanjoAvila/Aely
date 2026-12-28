// EL LÍMITE DE GASTO QUE PROPONE LA HOJA DEL PRESUPUESTO: sueldos − recibos − deudas (`limiteSugerido`, 21/12/2026).
// Motor real con el reloj clavado en el 21/11/2026 (los tres meses cerrados son agosto, septiembre y octubre); cifras
// inventadas (el repo es público). Al final, MUTANTES: cada uno rompe una regla y la suite tiene que caer.
import assert from "node:assert/strict";
import fs from "node:fs";
import {cargarMotor,base,NOV,mov,dia} from "./helpers/plan-reparto-fixture.mjs";

const nomina=(id,d,m,eur=2100,extra)=>mov(id,1,-eur,Object.assign({date:dia(d,m),category:"ingreso",merchant:"Nómina Empresa SL",source:"ob:sabadell"},extra||{}));
const recibo=(amount,extra)=>Object.assign({id:"r1",name:"Alquiler sintético",amount,day:10,freq:"mes",account:"sabadell"},extra||{});
const deuda=extra=>Object.assign({id:"d1",name:"Préstamo sintético",value:12000,monthly:300,months:40,day:25,asOf:NOV-6,account:"sabadell"},extra||{});
// Una compra del 1 de julio: el histórico cubre enteros los tres meses cerrados.
const vieja=mov("vieja",1,20,{date:dia(1,7),category:"super",source:"ob:sabadell",merchant:"Compra de prueba"});
// Un sueldo de 2.100 € al mes, 640 € de recibos y una cuota de 300 €: 1.160 €.
const estado=(expenses,over)=>base(Object.assign({budget:0,expenses:[vieja].concat(expenses),fixed:[recibo(640)],debts:[deuda()]},over||{}));
const tresMeses=[nomina("ago",28,8),nomina("sep",28,9),nomina("oct",28,10)];
const pide=(c,s,quiero)=>{ const r=c.limiteSugerido(s); assert.deepEqual(r&&[r.c,r.sueldos,r.rec,r.deudas],quiero&&quiero.map(x=>x*100)); };

const SUITE=[
  ["una nómina al mes: sueldos − recibos − deudas",c=>pide(c,estado(tresMeses),[1160,2100,640,300])],
  ["dos nóminas en el mismo mes se suman",c=>pide(c,estado(tresMeses.concat([nomina("a2",5,8,900),nomina("s2",5,9,900),nomina("o2",5,10,900)])),[2060,3000,640,300])],
  ["la paga extra no sube el límite, la cobres en el mes que sea",c=>{
    for(const m of [8,9,10]) pide(c,estado(tresMeses.concat([nomina("extra",15,m,2100,{merchant:"Nómina extra Empresa SL"})])),[1160,2100,640,300]);
  }],
  ["la nómina que salta de mes (dos en uno, ninguna en otro) tampoco",c=>{
    pide(c,estado([nomina("ago",28,8),nomina("sep",28,9),nomina("oct",30,9)]),[1160,2100,640,300]);
    pide(c,estado([nomina("ago",28,8),nomina("sep",1,10),nomina("oct",30,10)]),[1160,2100,640,300]);
  }],
  ["el primer mes a medias no cuenta",c=>{
    // El histórico empieza el 20 de agosto: de agosto solo se ve una parte del sueldo, y con dos meses vale el menor.
    const s=estado([nomina("ago",28,8,700),nomina("sep",28,9),nomina("oct",28,10,2300)]);
    s.expenses[0]=Object.assign({},vieja,{date:dia(20,8)});
    pide(c,s,[1160,2100,640,300]);
    // De los dos cubiertos, uno sin nómina: el otro.
    s.expenses=s.expenses.filter(e=>e.id!=="sep");
    pide(c,s,[1360,2300,640,300]);
    // Solo octubre entero: octubre.
    const uno=estado([nomina("sep",28,9,700),nomina("oct",28,10)]);
    uno.expenses[0]=Object.assign({},vieja,{date:dia(20,9)});
    pide(c,uno,[1160,2100,640,300]);
  }],
  ["sin nóminas en los meses cerrados: la de este mes",c=>pide(c,estado([nomina("nov",3,11,1900)]),[960,1900,640,300])],
  ["sin nómina ninguna: los ingresos de todos los meses del Plan; la extra de junio y diciembre no",c=>{
    const flows=[{id:"f1",kind:"income",name:"Nómina Empresa SL",amount:2100,day:28,to:"sabadell"},
      {id:"f2",kind:"income",name:"Paga extra Empresa SL",amount:2100,day:15,to:"sabadell",months:[6,12]}];
    pide(c,estado([],{flows}),[1160,2100,640,300]);
  }],
  ["sin nómina ni ingresos en el Plan no propone nada",c=>pide(c,estado([]),null)],
  ["sin recibos ni deudas no propone el sueldo entero",c=>pide(c,estado(tresMeses,{fixed:[],debts:[]}),null)],
  ["solo recibos, o solo deudas, sí",c=>{
    pide(c,estado(tresMeses,{debts:[]}),[1460,2100,640,0]);
    pide(c,estado(tresMeses,{fixed:[]}),[1800,2100,0,300]);
  }],
  ["«Restar del presupuesto»: la cuota la quita el límite, y en Inicio queda sueldos − recibos − deudas",c=>{
    const s=estado(tresMeses,{debts:[deuda({restarPres:true})]});
    pide(c,s,[1460,2100,640,0]);
    s.budget=c.limiteSugerido(s).c/100;
    const inicio=c.dashboardBudgetStats(s);
    assert.equal(inicio.reserved,300);
    assert.equal(inicio.budget,2100-640-300);
    // Una marcada y otra sin marcar: solo se resta aquí la que no baja el límite.
    const dos=estado(tresMeses,{debts:[deuda({restarPres:true}),deuda({id:"d2",name:"Coche sintético",monthly:120})]});
    pide(c,dos,[1340,2100,640,120]);
    dos.budget=1340;
    assert.equal(c.dashboardBudgetStats(dos).budget,2100-640-300-120);
  }],
  ["un recibo a medias resta solo tu parte",c=>{
    const mitad=recibo(320,{bankAmount:640,reparto:[{id:"p1",n:"Ana",via:"cash",amt:320}]});
    pide(c,estado(tresMeses,{fixed:[mitad]}),[1480,2100,320,300]);
  }],
  ["con «Mi ciclo», recibos y deudas son los del ciclo y el sueldo, el de los meses",c=>{
    // La nómina del 28/10 abre un ciclo que acaba el 27/11: el seguro del 29/11 es del ciclo siguiente.
    const seguro={id:"r2",name:"Seguro sintético",amount:90,day:29,freq:"anual",months:[11],account:"sabadell"};
    const s=estado(tresMeses,{fixed:[recibo(640),seguro]});
    pide(c,s,[1070,2100,730,300]);
    s.settings=Object.assign({},s.settings,{budgetCycle:true});
    pide(c,s,[1160,2100,640,300]);
  }],
  ["a la baja a 10 €, y la cuenta con sus céntimos",c=>pide(c,estado(tresMeses,{fixed:[recibo(643.25)]}),[1150,2100,643.25,300])],
  ["100 € es lo mínimo que se propone",c=>{
    pide(c,estado(tresMeses,{fixed:[recibo(1700)]}),[100,2100,1700,300]);
    pide(c,estado(tresMeses,{fixed:[recibo(1701)]}),null);
    pide(c,estado(tresMeses,{fixed:[recibo(2500)]}),null);
  }],
  ["solo votan nóminas: ni bizum, ni aportación de casa, ni posible duplicado, ni borradas, ni menos de 200 €",c=>{
    // Una de cada clase en los TRES meses: con una sola, el valor del medio la taparía.
    const con=(extra,eur=500)=>estado(tresMeses.concat([8,9,10].map(m=>nomina("ruido"+m,9,m,eur,extra))));
    pide(c,con({}),[1660,2600,640,300]);
    for(const extra of [{category:"bizum"},{category:"hogar_aporte"},{category:"traspaso"},{possibleDup:true}]) pide(c,con(extra),[1160,2100,640,300]);
    pide(c,con({},199),[1160,2100,640,300]);
    const s=con({});
    s.deleted=s.expenses.filter(e=>/^ruido/.test(e.id)).map(e=>c.keyOfExpense(e));
    pide(c,s,[1160,2100,640,300]);
  }],
  ["el mes es el de Madrid: la nómina de las 00:30 del día 1 es del mes que empieza",c=>{
    const s=estado([nomina("sep",28,9,1500),nomina("oct",1,10,2100,{date:"2026-09-30T22:30:00.000Z"})]);
    s.expenses[0]=Object.assign({},vieja,{date:dia(20,8)});
    pide(c,s,[560,1500,640,300]);
  }],
  ["sin estado no revienta",c=>{ assert.equal(c.limiteSugerido(null),null); assert.equal(c.limiteSugerido({}),null); }],
];

const correr=(c,etiqueta,esperaCaer)=>{
  let caidos=0;
  for(const [nombre,fn] of SUITE){
    try{ fn(c); if(!esperaCaer) console.log("ok  "+nombre); }
    catch(e){ caidos++; if(!esperaCaer) console.log("MAL "+nombre+"\n    "+String(e.message).split("\n").slice(0,6).join("\n    ")); }
  }
  return caidos;
};
const fallos=correr(cargarMotor(),"motor",false);

const MUTANTES=[
  ["Vota el mes que más cobró","sort(function(a,b){ return a-b; })[1]","sort(function(a,b){ return a-b; })[2]"],
  ["Con dos meses, el mayor","Math.min.apply(null,conNomina)","Math.max.apply(null,conNomina)"],
  ["El mes a medias también vota","return earliest<desde[i];","return true;"],
  ["«Restar del presupuesto» se resta dos veces","Math.max(0,r.deu-r.reservaDeudas)","r.deu"],
  ["Sin recibos ni deudas propone el sueldo entero","if(!(r.rec>0)&&!(r.deu>0)) return null;",""],
  ["La paga extra del Plan cuenta todos los meses","flowMonths(f).length===12","true"],
  ["Propone menos de 100 €","c>=10000?","c>0?"],
  ["Redondea hacia arriba","Math.floor((sueldos","Math.ceil((sueldos"],
];
const fuente=fs.readFileSync(new URL("../src/modules/17-plan-reparto.js",import.meta.url),"utf8");
let vivos=0;
for(const [nombre,de,a] of MUTANTES){
  assert.ok(fuente.includes(de),"el mutante «"+nombre+"» ya no encaja con el motor: actualízalo");
  const caen=correr(cargarMotor(t=>t.replace(de,a)),nombre,true);
  if(!caen) vivos++;
  console.log((caen?"mutante muerto: ":"SOBREVIVE el mutante: ")+nombre);
}
if(fallos||vivos){ console.log("\nFALLOS: "+fallos+" · mutantes vivos: "+vivos); process.exit(1); }
console.log("\nlimite-sugerido: "+SUITE.length+" casos y "+MUTANTES.length+" mutantes muertos");
