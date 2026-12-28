// UNA cifra de gastado en todas las vistas (directiva del dueño, 21/12/2026). Antes el mismo mes salía con cuatro cifras distintas según la pantalla. Ahora todas leen `gastadoDeSumas`: lo gastado del día a día menos lo devuelto de una compra. Los otros
// ingresos se dicen aparte y siguen dando margen al límite. Cada diferencia entre vistas es una partida con nombre.
// Cifras inventadas: el repo es público.
import assert from "node:assert/strict";
import {cargarMotor,base,mov,dia} from "./helpers/plan-reparto-fixture.mjs";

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
  // DINERO QUE VUELVE SIN DESHACER UNA COMPRA (22/12/2026): 800 € de Hacienda dejaban lo gastado en 0 €, y un recibo o una
  // transferencia devueltos restaban lo que nunca había sumado. No baja lo gastado, lo diga la categoría o el concepto.
  [["AEAT DEVOLUCION IRPF",-150,"ingreso"],["AEAT DEVOLUCION IRPF",-800,"tasas"],["Agencia Tributaria devolución",-800,"ingreso"],["DEVOLUCION RENTA",-150,"otros"],
    ["DEVOLUCION RECIBO COMPAÑIA EJEMPLO",-40,"ingreso"],["DEVOLUCION ADEUDO COMPAÑIA EJEMPLO",-40,"luz"],["DEVOLUCION TRANSFERENCIA",-50,"ingreso"],
    ["Devolución fianza piso",-900,"vivienda"],["DEVOLUCION PRESTAMO",-60,"otros"]].forEach(([texto,x,cat])=>{
    caso(nombre+": «"+texto+"» ("+cat+") no baja lo gastado",()=>{
      const s=caso80(ciclo); s.expenses=s.expenses.concat([mov("v1",10,x,{category:cat,merchant:texto,ent:"caixabank"})]);
      const m=c.monthBudgetStats(s), d=c.dashboardBudgetStats(s);
      assert.equal(ct(m.gastado),8000,"Gastos"); assert.equal(ct(d.gastado),8000,"Inicio"); assert.equal(c.planReparto(s,{}).gastado,8000,"Plan");
      const van=m.devoluciones.filter(k=>k[0]!=="!"), no=m.devoluciones.filter(k=>k[0]==="!");
      assert.equal(van.length,1,"solo la de la tienda viaja como devolución");
      // El servidor busca él el cargo que deshace una devolución así: si la app ya ha dicho que no, manda la app.
      assert.equal(no.length,m.grandes.length?0:1,"y esta viaja como que no lo es");
    });
  });
  // Si el cargo que deshace contó como gasto, sí lo baja: cobrado y devuelto, 0. Si ese cargo es un recibo del Plan, no contó.
  [["luz",null,8000],["recibos","r1",8000]].forEach(([cat,recibo,espera])=>{
    caso(nombre+": un recibo cobrado y devuelto deja lo gastado como estaba"+(recibo?" (recibo del Plan)":""),()=>{
      const s=caso80(ciclo); s.fixed=[{id:"r1",name:"Compañía Ejemplo",amount:40,day:8,freq:"mes",account:"caixabank"}];
      s.expenses=s.expenses.concat([mov("r",8,40,Object.assign({category:cat,merchant:"RECIBO COMPAÑIA EJEMPLO",ent:"caixabank"},recibo?{reciboId:recibo}:{})),
        mov("rd",10,-40,{category:"ingreso",merchant:"DEVOLUCION RECIBO COMPAÑIA EJEMPLO",ent:"caixabank"})]);
      const m=c.monthBudgetStats(s);
      assert.equal(ct(m.gastado),espera,"Gastos"); assert.equal(c.planReparto(s,{}).gastado,espera,"Plan");
      assert.equal(m.devoluciones.filter(k=>k[0]!=="!").length,recibo?1:2,"el servidor sabe que esta sí deshace un gasto");
      assert.equal(m.devoluciones.filter(k=>k[0]==="!").length,recibo?1:0,"y que la del recibo del Plan no");
    });
  });
  caso(nombre+": la nota dice que es de Hacienda y el comercio parece una tienda: no baja, y el servidor lo sabe",()=>{
    const s=caso80(ciclo); s.expenses=s.expenses.concat([mov("v2",10,-90,{category:"ropa",merchant:"Tienda inventada",note:"AEAT devolución",ent:"caixabank"})]);
    const m=c.monthBudgetStats(s);
    assert.equal(ct(m.gastado),8000); assert.deepEqual(m.devoluciones.filter(k=>k[0]==="!").length,1);
  });
  // La nómina que trae los gastos de un viaje es la nómina: con «reembolso» en el concepto dejaba lo gastado en 0 €.
  [["NOMINA EMPRESA REEMBOLSO GASTOS","ingreso"],["EMPRESA EJEMPLO","ingreso","Sueldo y reembolso de gastos"],["ACME SL REEMBOLSO GASTOS","ingreso"]].forEach(([texto,cat,nota],i)=>{
    caso(nombre+": «"+texto+"»"+(nota?" con la nota «"+nota+"»":"")+" es la nómina, no una devolución",()=>{
      const s=caso80(ciclo); s.flows=[{id:"f1",name:"Acme SL",amount:900,to:"caixabank",day:10,kind:"income"}];
      s.expenses=s.expenses.concat([mov("nx",10,-900,{category:cat,merchant:texto,note:nota,ent:"caixabank"})]);
      const m=c.monthBudgetStats(s), r=c.planReparto(s,{});
      assert.equal(ct(m.gastado),8000,"Gastos"); assert.equal(r.gastado,8000,"Plan"); assert.ok(r.entra>=240000,"la nómina entra en el Plan: "+r.entra);
    });
  });
  /* EN OTRO BANCO (22/12/2026). Un Bizum o una devolución que llegaba a un banco que no es el del día a día bajaba lo
     gastado en el Plan y no en Gastos ni en Inicio: 100 € en dos sitios y 80 € en el tercero. Su compra tampoco cuenta. */
  [["Tienda inventada devolución",-20,"ropa",0],["Devolución pedido",-20,"otros",0],["Bizum de Ana",-20,"bizum",2000],["Bizum de Ana",-300,"bizum",30000],["Bizum devolución de la cena",-20,"bizum",2000],
    ["AEAT DEVOLUCION IRPF",-800,"ingreso",80000],["DEVOLUCION RECIBO COMPAÑIA EJEMPLO",-40,"ingreso",0]].forEach(([texto,x,cat,entra])=>{
    caso(nombre+", otro banco: «"+texto+"» de "+(-x)+" € da el mismo gastado en Gastos, Inicio y Plan",()=>{
      const s=caso80(ciclo); s.accounts=s.accounts.concat([{ent:"sabadell",role:"fijos",value:500}]);
      const antes=c.planReparto(s,{});
      s.expenses=s.expenses.concat([mov("o1",10,x,{category:cat,merchant:texto,ent:"sabadell"})]);
      const m=c.monthBudgetStats(s), r=c.planReparto(s,{});
      assert.equal(r.gastado,ct(m.gastado),"Plan = Gastos"); assert.equal(ct(c.dashboardBudgetStats(s).gastado),ct(m.gastado),"Inicio = Gastos");
      if(!ciclo){ assert.equal(r.gastado,8000); assert.equal(r.entra-antes.entra,entra,"Entran"); }
    });
  });
});
/* LA NÓMINA QUE SE RETRASA (22/12/2026). «Mi ciclo» sigue abierto hasta que llega la siguiente, aunque pase del mes: el Plan
   cortaba lo gastado y lo reservado en su fin nominal, y con 150 € en Gastos e Inicio decía 100. */
{
  const tarde=cargarMotor(null,Date.parse("2026-11-29T11:00:00Z"));
  const s=base({budget:800,settings:{expenseBanks:["sabadell"],budgetCycle:true},fixed:[],debts:[],goals:[],aportaciones:[],
    reservaLog:[{date:dia(5),amount:30,goalId:"g"},{date:dia(28),amount:20,goalId:"g"}],
    expenses:[mov("n",0,-1500,{merchant:"Nómina Empresa SL",date:dia(27,10)}),mov("a",5,100,{category:"super"}),mov("b",28,50,{category:"super"}),
      mov("z",28,-30,{category:"bizum",merchant:"Bizum de Ana"})]});
  const m=tarde.monthBudgetStats(s), r=tarde.planReparto(s,{});
  caso("Mi ciclo, dos días después de su fin y sin nómina nueva: lo gastado es el mismo en las tres pantallas",()=>{
    assert.equal(r.periodo.fin.d+"/"+r.periodo.fin.m,"27/11","el ciclo ya ha pasado su fin");
    assert.equal(ct(m.gastado),15000,"Gastos"); assert.equal(ct(tarde.dashboardBudgetStats(s).gastado),15000,"Inicio"); assert.equal(r.gastado,15000,"Plan");
    assert.equal(r.otros,3000,"el Bizum de esos días también entra");
  });
  caso("Mi ciclo, dos días después de su fin: lo apartado para metas baja el mismo límite",()=>{
    assert.equal(r.reservasC,5000); assert.equal(r.presupuesto,ct(m.budget)); assert.equal(ct(m.budget),75000);
  });
  caso("Mi ciclo: un gasto con fecha de mañana no cuenta hoy en ninguna",()=>{
    const f=Object.assign({},s,{expenses:s.expenses.concat([mov("f",30,70,{category:"super"})])});
    assert.equal(ct(tarde.monthBudgetStats(f).gastado),15000); assert.equal(tarde.planReparto(f,{}).gastado,15000);
  });
  /* «Restar del presupuesto»: el límite de Gastos e Inicio subía lo que cuesta la cuota al pasar el fin nominal. */
  caso("Mi ciclo, dos días después de su fin: la cuota restada del presupuesto sigue bajando el límite",()=>{
    const d=Object.assign({},s,{debts:[{id:"d1",name:"Préstamo",value:2000,monthly:200,months:10,day:5,asOf:2026*12+10,account:"sabadell",restarPres:true}]});
    const g=tarde.monthBudgetStats(d), p=tarde.planReparto(d,{});
    assert.equal(ct(g.budget),55000,"Gastos"); assert.equal(ct(tarde.dashboardBudgetStats(d).budget),55000,"Inicio"); assert.equal(p.presupuesto,55000,"Plan");
  });
}
if(fallos){ console.log("FALLOS: "+fallos); process.exit(1); }
