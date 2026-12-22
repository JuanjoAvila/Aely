// UNA cifra de gastado en todas las vistas (directiva del dueño, 21/12/2026). Antes el mismo mes salía con cuatro cifras distintas según la pantalla. Ahora todas leen `gastadoDeSumas`: lo gastado del día a día menos lo devuelto de una compra. Los otros
// ingresos se dicen aparte y siguen dando margen al límite. Cada diferencia entre vistas es una partida con nombre.
// Cifras inventadas: el repo es público.
import assert from "node:assert/strict";
import {cargarMotor,base,mov} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
const CX={ent:"caixabank",source:"ob"};
const exp=[mov("n1",1,-1500,{merchant:"Nómina Empresa SL",ent:"caixabank"}),
  mov("g1",5,1000,{category:"super",ent:"caixabank"}),
  mov("dv",6,-45.2,{category:"ropa",merchant:"Zara devolución",ent:"caixabank"}),
  mov("bz",8,-400,{category:"bizum",merchant:"Bizum de Ana",ent:"caixabank"}),
  mov("ap",9,-300,{category:"ingreso",merchant:"Venta wallapop",ent:"caixabank"}),
  mov("x1",2,23.48,Object.assign({merchant:"AJUNTAMENT EJEMPLO IBI",category:"tasas"},CX)),
  mov("x2",3,81.2,Object.assign({merchant:"AGUAS DE EJEMPLO",category:"agua"},CX)),
  mov("x3",4,210.75,Object.assign({merchant:"FINANCIERA EJEMPLO",category:"compras"},CX))];
const st=modo=>base({budget:3400,settings:{expenseBanks:["caixabank"],gTotalMode:modo},accounts:[{ent:"caixabank",role:"diario",spendFrom:true,value:3000}],
  fixed:[{id:"ibi",name:"IBI",amount:23.5,day:2,freq:"mes",account:"caixabank",category:"tasas"},{id:"agua",name:"Agua",amount:81.2,day:3,freq:"mes",account:"caixabank",category:"agua"}],
  debts:[{id:"eci",name:"Financiera Ejemplo",value:2000,monthly:210.75,months:12,day:4,asOf:2026*12+6,account:"caixabank"}],expenses:exp});
const ct=x=>Math.round(x*100);
let fallos=0;
const caso=(n,fn)=>{ try{ fn(); console.log("✓ "+n); }catch(e){ fallos++; console.log("✗ "+n+"\n    "+String(e.message).split("\n")[0]); } };

const s=st("split"), g=c.monthBudgetStats(s,null,null,"mes");
/* SOLO sale de Gastos lo que el Plan cuenta como pagado. Aquí no hay extracto: el agua lleva su nombre y el Plan la da por
   pagada con ese cargo; el IBI, sin extracto que lo case por su importe, sigue «por llegar» y su cargo cuenta en Gastos. */
const elPlanPaga=(e,id)=>{ const h=c.madridYmdParts(c.Date.now()); return c.fixedPaymentState(e,e.fixed.find(f=>f.id===id),h.y,h.m,h.d).paid; };
const cargo=(e,id)=>e.expenses.find(x=>x.id===id);
caso("La fuente: bruto del día a día, menos la devolución de la compra, sin lo que el Plan da por pagado ni la cuota sin enlazar",()=>{
  assert.deepEqual([elPlanPaga(s,"agua"),c.expenseBucket(cargo(s,"x2"),s)],[true,"recibo"]);
  assert.deepEqual([elPlanPaga(s,"ibi"),c.expenseBucket(cargo(s,"x1"),s)],[false,"cuenta"]);
  assert.equal(ct(g.spent),100000+ct(23.48),"super + el IBI que el Plan aún espera; el agua ya está en Recibos");
  assert.equal(ct(g.gastado),ct(g.spent)-4520);
  assert.equal([...c.repCuotasSinEnlazar(s).keys()].reduce((n,e)=>n+ct(e.amount),0),21075,"la cuota de la financiera sin enlazar es partida aparte, no gasto");
  assert.equal(ct(g.otrosIngresos),70000,"Bizum + venta: entran, no bajan lo gastado");
  assert.equal(ct(g.nomina),150000);
});
caso("Con el extracto del banco el Plan casa también el IBI, y entonces ninguno de los dos cuenta en Gastos",()=>{
  // La cuenta lleva también los recibos («ambos»): solo así el Plan casa cargos del extracto con ella.
  const x=Object.assign({},s,{accounts:s.accounts.map(y=>Object.assign({},y,{role:"ambos"})),bankTx:["x1","x2"].map(id=>{ const e=cargo(s,id); return {ent:e.ent,id:"b-"+id,date:String(e.date).slice(0,10),amount:e.amount,merchant:e.merchant,status:"BOOK"}; })});
  assert.deepEqual(["agua","ibi"].map(id=>elPlanPaga(x,id)),[true,true]);
  assert.equal(ct(c.monthBudgetStats(x,null,null,"mes").spent),100000,"solo el súper");
  const r=c.planReparto(x,{});
  assert.equal(r.gastado,100000-4520); assert.equal(r.rec,ct(81.2)+ct(23.48),"cada recibo, una vez y por lo cobrado");
});
caso("Gastos (modo Gastos) enseña lo gastado",()=>{ assert.equal(ct(c.monthBudgetStats(s).shown),ct(g.gastado)); });
caso("Inicio y el widget: lo gastado es el mismo; el margen resta además lo que ha entrado (partida «otrosIngresos»)",()=>{
  const d=c.dashboardBudgetStats(s);
  assert.equal(ct(d.gastado),ct(g.gastado));
  assert.equal(ct(d.against),ct(g.gastado)-ct(g.otrosIngresos));
});
caso("Imagen y mes cerrado: el mismo margen con la regla del periodo (`limiteDeStats`)",()=>{
  assert.equal(ct(c.limiteDeStats(c.monthBudgetStats(s),s).against),ct(g.against));
});
caso("Balance: entra − sale, con la nómina; la diferencia con lo gastado son ingresos con nombre",()=>{
  const n=c.monthBudgetStats(st("net"));
  assert.equal(ct(n.balance),ct(n.income)-ct(g.spent));
  assert.equal(ct(n.income),ct(g.nomina)+ct(g.otrosIngresos)+4520);
});
caso("Plan › «A dónde va»: la fila Gastos es lo gastado de Gastos",()=>{
  const r=c.planReparto(s,{});
  assert.equal(r.gastado,ct(g.gastado));
  assert.equal(r.otros,70000,"los otros ingresos van enteros a «Entran»");
});
caso("Gastos al bajar: lo acumulado del último día es la cifra de arriba",()=>{
  const per=c.budgetPeriodOf(s), cifra=c.gastosCifraDias(s,s.expenses,per,per.startMs,per.todayEndMs,true);
  assert.equal(ct(c.gastosValor(cifra.tot,"split")),ct(g.gastado));
});
/* MI CICLO, LA MISMA REGLA (21/12/2026): el ciclo forzaba el neto y Gastos decía 50 donde el Plan decía 80. Compra de 100,
   devolución de 20 y Bizum de 30 con límite 800: gastado 80 en todas partes; quedan 750 (800 − 80 + 30). */
const caso80=(ciclo,modo)=>base({budget:800,settings:Object.assign({expenseBanks:["caixabank"],budgetCycle:ciclo},modo?{gTotalMode:modo}:{}),
  accounts:[{ent:"caixabank",role:"diario",spendFrom:true,value:3000}],fixed:[],debts:[],goals:[],aportaciones:[],reservaLog:[],
  expenses:[mov("n1",2,-1500,{merchant:"Nómina Empresa SL",category:"ingreso",ent:"caixabank"}),
    mov("c1",5,100,{category:"ropa",merchant:"Tienda inventada",ent:"caixabank"}),
    mov("d1",7,-20,{category:"ropa",merchant:"Tienda inventada devolución",ent:"caixabank"}),
    mov("b1",9,-30,{category:"bizum",merchant:"Bizum de Ana",ent:"caixabank"})]});
[["Mi ciclo",true],["mes natural",false]].forEach(([nombre,ciclo])=>{
  caso(nombre+": gastado 80 en Gastos, Inicio y Plan; quedan 750",()=>{
    const x=caso80(ciclo), m=c.monthBudgetStats(x), d=c.dashboardBudgetStats(x), lim=c.limiteDeStats(m,x);
    assert.equal(m.cycle,ciclo);
    assert.equal(ct(m.shown),8000,"la cifra grande de Gastos");
    assert.equal(ct(d.gastado),8000); assert.equal(ct(d.shown),8000,"Inicio");
    assert.equal(c.planReparto(x,{}).gastado,8000,"Plan");
    assert.equal(ct(m.otrosIngresos),3000,"solo el Bizum ha entrado: la devolución no es un ingreso");
    [d,lim].forEach(y=>{ assert.equal(ct(y.against),5000); assert.equal(ct(y.remaining),75000); });
  });
  caso(nombre+": bajando, lo acumulado del último día y la suma de los días dan 80",()=>{
    const x=caso80(ciclo), per=c.budgetPeriodOf(x), cifra=c.gastosCifraDias(x,x.expenses,per,per.startMs,per.todayEndMs,!ciclo);
    assert.equal(ct(c.gastosValor(cifra.tot,c.monthBudgetStats(x).mode)),8000);
    assert.equal(cifra.keys.reduce((n,k)=>n+ct(c.gastosDiaValor(k,c.monthBudgetStats(x).mode)||0),0),8000);
  });
  caso(nombre+" en Balance: entran 30 y salen 80, la devolución no es un ingreso",()=>{
    const m=c.monthBudgetStats(caso80(ciclo,"net")), p=c.gastosEntraSale({sp:m.spent,inc:m.income,dev:m.devol});
    assert.equal(m.mode,"net"); assert.equal(ct(p.sale),8000);
    assert.equal(ct(p.entra),ciclo?3000:153000);
    assert.equal(ct(p.entra)-ct(p.sale),ct(m.balance));
    assert.equal(ct(m.gastado),8000);
  });
});
if(fallos){ console.log("FALLOS: "+fallos); process.exit(1); }
