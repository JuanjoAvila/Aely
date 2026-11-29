// REVISIÓN DE DINERO DE METAS (29/11/2026, rev-metas-dinero H1-H6): cada caso es un número falso
// que la revisión midió contra la rama. Oráculo a mano en céntimos; reloj 21/11/2026 (Madrid).
// Cifras inventadas (el repo es público).
import assert from "node:assert/strict";
import {cargarMotor,base,mov,dia,AHORA} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
// Sigue tras un fallo para ver todos los casos rojos de golpe; el código de salida lo dice al final.
let fallos=0;
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ fallos++; console.error("  ✗ "+name+" · "+e.message.split("\n")[0]); } }
console.log("metas-dinero-revision");

const en=(id,d,m,amount,extra)=>Object.assign(mov(id,d,amount,extra),{date:dia(d,m)});
const MESES=[5,6,7,8,9,10];   // los 6 cerrados antes de noviembre

t("H1: el plan de TR que el banco ya trajo como inversión no se suma otra vez", ()=>{
  const exps=[];
  MESES.forEach(m=>{
    exps.push(en("p"+m,2,m,50,{category:"inversion",ent:"trade_republic",source:"ob:trade_republic",merchant:"Savings plan execution"}));
    exps.push(en("s"+m,8,m,300,{category:"super",ent:"trade_republic"}));
  });
  const s=base({settings:{expenseBanks:["trade_republic"]},accounts:[{ent:"trade_republic",role:"diario",spendFrom:true,value:2000,monthlyInvest:50}],expenses:exps});
  assert.equal(c.metaAportacionMes(s,AHORA).mes,50);
  // Sin fila del plan ese mes (banco sin conectar), el plan sí cuenta: es lo único que lo dice.
  const sinFila=Object.assign({},s,{expenses:exps.filter(e=>!/^p/.test(e.id))});
  assert.equal(c.metaAportacionMes(sinFila,AHORA).mes,50);
  // Un mes con fila y otro sin ella: cada uno una vez.
  const mixto=Object.assign({},s,{expenses:exps.filter(e=>e.id!=="p8")});
  assert.equal(c.metaAportacionMes(mixto,AHORA).mes,50);
});

t("H2: una cuota de deuda cobrada sin enlazar no cuenta dos veces en el gasto real", ()=>{
  const deuda={id:"d1",name:"Préstamo sintético",value:12000,monthly:260,months:40,day:5,asOf:2026*12+0,account:"sabadell"};
  const exps=[];
  MESES.forEach(m=>{
    exps.push(en("s"+m,8,m,1000,{category:"super"}));
    exps.push(en("c"+m,5,m,260,{category:"otros",source:"ob:sabadell",merchant:"Cargo cuota"}));
  });
  const s=base({expenses:exps,debts:[deuda]});
  assert.ok(c.cuotasDeDeudaPorMarcar(s).length>0,"el escenario tiene que casar los cargos con la deuda");
  const r=c.gastoRealMedio(s,AHORA);
  assert.equal(r.mes,1260);
  r.meses.forEach(f=>{ assert.equal(f.diario,100000); assert.equal(f.cuotas,26000); });
});

t("H3: un mes sin datos en mitad de la ventana no cuenta en el divisor", ()=>{
  const exps=[]; MESES.filter(m=>m!==8).forEach(m=>exps.push(en("s"+m,8,m,1000,{category:"super"})));
  const r=c.gastoRealMedio(base({expenses:exps}),AHORA);
  assert.equal(r.mes,1000);
  assert.equal(r.n,5);
  assert.deepEqual(JSON.parse(JSON.stringify(r.vacios)),[{y:2026,m:8}],"se dice qué mes faltó");
  // Con un recibo, el mes vacío seguiría sin datos de día a día: tampoco cuenta.
  const conRecibo=c.gastoRealMedio(base({expenses:exps,fixed:[{id:"r1",name:"Luz",amount:50,day:14,freq:"mes",account:"sabadell"}]}),AHORA);
  assert.equal(conRecibo.mes,1050); assert.equal(conRecibo.n,5);
});

t("H4: el gasto de un banco que no es de gasto diario no suma, como en Gastos y Presupuesto, pero se dice", ()=>{
  const exps=[];
  MESES.forEach(m=>{
    exps.push(en("s"+m,8,m,1000,{category:"super"}));
    exps.push(en("o"+m,9,m,400,{category:"ocio",ent:"revolut",source:"ob:revolut"}));
    exps.push(en("t"+m,10,m,700,{category:"traspaso",ent:"revolut",source:"ob:revolut"}));
  });
  const s=base({expenses:exps});
  const r=c.gastoRealMedio(s,AHORA);
  assert.equal(r.mes,1000,"misma cifra que el gastado de Gastos mes a mes");
  assert.equal(c.closedMonthBudgetStats(s,Date.parse("2026-10-01T00:00:00+02:00"),Date.parse("2026-11-01T00:00:00+01:00")).spent,1000);
  assert.deepEqual(JSON.parse(JSON.stringify(r.bancosFuera)),["revolut"],"y la ficha puede decir qué banco se quedó fuera");
  // Con el banco marcado de gasto diario, entra (y no hay nada fuera). Un traspaso nunca.
  const r2=c.gastoRealMedio(base({expenses:exps,settings:{expenseBanks:["sabadell","revolut"]}}),AHORA);
  assert.equal(r2.mes,1400); assert.deepEqual(JSON.parse(JSON.stringify(r2.bancosFuera)),[]);
});

t("H5: una venta con plusvalía no deja la aportación de ese mes por debajo de cero", ()=>{
  const exps=[];
  MESES.forEach(m=>exps.push(en("i"+m,6,m,500,{category:"inversion",merchant:"Transferencia a bróker"})));
  exps.push(en("venta",20,9,-6000,{category:"inversion",merchant:"Venta fondo"}));
  const a=c.metaAportacionMes(base({expenses:exps}),AHORA);
  assert.ok(a.mes>=0,"nunca negativa: "+a.mes);
  assert.equal(a.mes,Math.round(5*50000/6)/100,"septiembre aporta 0, los otros cinco 500");
});

t("H6: el Saveback ya sumado a su posición sale de «puesto por ti» y va al regalo", ()=>{
  const inv=[{id:"f",name:"Fondo",type:"fondo",ent:"trade_republic",value:1100,cost:1012.5,cur:"EUR"}];
  const led={sb1:{k:"saveback",d:AHORA-20*864e5,eur:12.5,inv:"f",sh:0.01,c:12.5},ru1:{k:"roundup",d:AHORA-20*864e5,eur:3,inv:"f",sh:0,c:3}};
  const p=c.metaLibertadProgreso(base({investments:inv,trRecompensas:led}),null,AHORA);
  assert.equal(p.puesto,1000,"el redondeo sí es tuyo: 1012,5 − 12,5 de Saveback");
  assert.equal(p.regalo,12.5);
  assert.equal(p.mercado,87.5);
  assert.equal(Math.round((p.puesto+p.mercado+p.regalo+p.sinCosteEur)*100),Math.round(p.ahorrado*100),"las partes siguen sumando el total");
  // Si la posición ya no está (vendida), su Saveback no resta de nada.
  const p2=c.metaLibertadProgreso(base({investments:[Object.assign({},inv[0],{fileGone:true})],trRecompensas:led}),null,AHORA);
  assert.equal(p2.puesto,0); assert.equal(p2.regalo,0);
});
if(fallos){ console.error(fallos+" caso(s) en rojo"); process.exit(1); }
