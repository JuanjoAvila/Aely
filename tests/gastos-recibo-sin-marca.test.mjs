// Bug 3 (21/12/2026): un cargo que es recibo o cuota nunca es gasto diario. El agua que cobra Aigües con
// otro nombre, el IBI que se paga por céntimo sin nombre y la cuota de la financiera sin enlazar
// contaban en Gastos y además en Recibos o Deudas del Plan. Cifras inventadas: el repo es público.
import assert from "node:assert/strict";
import {cargarMotor} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor(null,Date.parse("2026-12-04T11:00:00Z"));   // viernes 4/12/2026, 12:00 en Madrid
let n=0, fallos=0;
const caso=(t,fn)=>{ try{ fn(); n++; console.log("  ✓ "+t); }catch(e){ fallos++; console.error("  ✗ "+t+"\n    "+e.message); } };
const estado=()=>({budget:900,settings:{expenseBanks:["caixabank"]},
  accounts:[{ent:"caixabank",role:"ambos",spendFrom:true,value:3000}],
  fixed:[{id:"ibi",name:"IBI",amount:23.5,day:1,freq:"mes",account:"caixabank",category:"tasas"},
         {id:"agua",name:"Agua",amount:81.2,day:3,freq:"mes",account:"caixabank",category:"agua"}],
  debts:[{id:"eci",name:"Financiera Ejemplo",value:2000,monthly:210.75,months:12,day:4,asOf:2026*12+6,account:"caixabank"}],
  expenses:[],flows:[],oneoffs:[],goals:[],reservaLog:[],aportaciones:[],deleted:[]});
const tx=(id,date,amount,merchant)=>({ent:"caixabank",id:id,date:date,amount:amount,merchant:merchant,status:"BOOK"});
const TXS=[tx("t1","2026-11-30",81.2,"AGUAS DE EJEMPLO"),tx("t2","2026-12-01",23.48,"AJUNTAMENT EJEMPLO IBI"),
  tx("t3","2026-12-04",210.75,"FINANCIERA EJEMPLO"),tx("t4","2026-12-02",100,"MERCADONA")];
// Lo que hace el sync: importar, guardar el extracto, pruebas de pago y la pasada de marcas.
function sincroniza(s){
  const st=Object.assign({},s,{expenses:c.importObExpenses(s,TXS)||[],bankTx:TXS});
  return c.marcarCargosEnlazados(c.reconcileFixedPaymentProofs(st,2026,12,4),2026,12,4).state;
}
const fila=(s,m)=>s.expenses.find(e=>e.merchant===m);

// Lo que el Plan da por pagado con el banco, en céntimos y por recibo.
const pagados=(s,dia)=>[...c.planChargesMonth(s,12,2026,dia).paidBills].filter(x=>/^fixed_/.test(x.id)&&x.paidAmount>0).map(x=>[x.name,Math.round(x.paidAmount*100)]);
caso("el agua con otro nombre y el IBI casan solos: fuera de Gastos, cajón «recibo», una vez en Recibos y sin marca",()=>{
  // La marca `reciboId` es la palabra de la persona: ni la importación ni la pasada de marcas la ponen a lo que casa solo.
  const txs=[tx("t1","2026-12-03",81.2,"RECIBO AIGUES EJEMPLO"),TXS[1],TXS[3]], s0=estado();
  const s=c.marcarCargosEnlazados(c.reconcileFixedPaymentProofs(Object.assign({},s0,{expenses:c.importObExpenses(s0,txs)||[],bankTx:txs}),2026,12,4),2026,12,4).state, pag=pagados(s,4);
  [["RECIBO AIGUES EJEMPLO","Agua",8120],["AJUNTAMENT EJEMPLO IBI","IBI",2348]].forEach(([m,recibo,cts])=>{
    const x=fila(s,m);
    assert.equal(x.reciboId,undefined,m+": sin marca guardada");
    assert.equal(c.expenseCountsBudget(x,s),false,m+": no es gasto diario");
    assert.equal(c.expenseBucket(x,s),"recibo");
    assert.equal(JSON.stringify(pag.filter(q=>q[0]===recibo)),JSON.stringify([[recibo,cts]]),m+": una vez en Recibos, por lo cobrado");
  });
  assert.equal(Math.round(c.monthBudgetStats(s).spent*100),10000,"en Gastos queda el súper");
  const super_=fila(s,"MERCADONA");
  assert.equal(super_.reciboId,undefined); assert.equal(c.expenseBucket(super_,s),"cuenta","una compra sigue siendo compra");
});
caso("dos cargos parecidos el mismo mes: uno paga el recibo y el otro cuenta en Gastos; ninguno desaparece",()=>{
  // Con la importación marcando por categoría se marcaban los dos y el segundo no salía ni en Gastos ni en Recibos.
  const s0=estado(), dos=[tx("t2","2026-12-01",23.48,"AJUNTAMENT EJEMPLO IBI"),tx("t5","2026-12-02",23.9,"AJUNTAMENT EJEMPLO")];
  const s=c.marcarCargosEnlazados(c.reconcileFixedPaymentProofs(Object.assign({},s0,{expenses:c.importObExpenses(s0,dos)||[],bankTx:dos}),2026,12,4),2026,12,4).state;
  assert.equal(s.expenses.length,2,"entran los dos");
  assert.equal(s.expenses.filter(e=>e.reciboId).length,0,"y ninguno marcado");
  assert.equal(c.expenseBucket(fila(s,"AJUNTAMENT EJEMPLO IBI"),s),"recibo");
  assert.equal(c.expenseBucket(fila(s,"AJUNTAMENT EJEMPLO"),s),"cuenta");
  const gastos=Math.round(c.monthBudgetStats(s).spent*100), recibos=pagados(s,4).reduce((t,q)=>t+q[1],0);
  assert.deepEqual([gastos,recibos,gastos+recibos],[2390,2348,2348+2390],"el total es la suma de los dos cargos");
});
caso("dos cargos que encajan igual de bien no pagan ninguno: los dos siguen en Gastos y el recibo, por llegar",()=>{
  const s0=estado(), dos=[tx("t1","2026-12-02",81.2,"AGUAS DE EJEMPLO"),tx("t6","2026-12-03",81.2,"AGUAS DE EJEMPLO")];
  const s=c.reconcileFixedPaymentProofs(Object.assign({},s0,{expenses:(c.importObExpenses(s0,dos)||[]).map(e=>{ const x=Object.assign({},e); delete x.reciboId; return x; }),bankTx:dos}),2026,12,4);
  assert.equal(JSON.stringify(pagados(s,4)),"[]","el Plan no elige");
  assert.equal(Math.round(c.monthBudgetStats(s).spent*100),2*8120,"lo que el Plan no cuenta como pagado no sale de Gastos");
});
caso("Gastos de diciembre no lleva ni recibos ni la cuota sin enlazar, y casa con la fila Gastos del Plan",()=>{
  const s=sincroniza(estado());
  const st=c.monthBudgetStats(s), r=c.planReparto(s,{});
  assert.equal(Math.round(st.spent*100),10000,"solo el súper; antes 310,75 (la cuota contaba)");
  assert.equal(r.gastado,10000);
  assert.equal(r.rec,10468,"Recibos lleva agua e IBI una vez");
  assert.equal(r.deu,21075);
  assert.ok(st.traspasos.length>=1,"la cuota sin enlazar viaja al widget para que tampoco la cuente");
});
caso("la fila sin marca que el Plan da por pagada no cuenta en Gastos y sigue sin marca (también la del mes de antes)",()=>{
  const s0=estado();
  const sinMarca=(c.importObExpenses(s0,TXS)||[]).map(e=>{ const x=Object.assign({},e); delete x.reciboId; return x; });
  const st=Object.assign({},s0,{expenses:sinMarca,bankTx:TXS,fixed:s0.fixed.map(f=>f.id==="agua"?Object.assign({},f,{day:28}):f)});
  [["AJUNTAMENT EJEMPLO IBI","ibi",12],["AGUAS DE EJEMPLO","agua",11]].forEach(([m,id,mes])=>{
    const x=fila(st,m), r=c.reciboSinMarca(x,st);
    assert.ok(r,m+": el Plan lo da por pagado con este cargo");
    assert.equal(r.f.id,id); assert.equal(r.m,mes,m+": el mes que paga");
    assert.equal(c.expenseCountsBudget(x,st),false,m+" no es gasto diario");
    assert.equal(c.expenseBucket(x,st),"recibo");
  });
  assert.equal(c.reciboSinMarca(fila(st,"MERCADONA"),st),null,"una compra sigue siendo compra");
  assert.equal(Math.round(c.monthBudgetStats(st).spent*100),10000,"solo el súper");
  assert.equal(c.planReparto(st,{}).gastado,10000,"la misma cifra en el Plan");
  assert.equal(c.marcarCargosEnlazados(st,2026,12,4).subir.length,0,"lo que casó solo no se guarda como enlace de la persona");
});
caso("la caché no se queda vieja: cambian el veto, el recibo o el alias de una cuota sin tocar los gastos",()=>{
  const s0=estado(), s=Object.assign({},s0,{expenses:c.importObExpenses(s0,[TXS[1]])||[],bankTx:[TXS[1]]}), x=s.expenses[0];
  assert.equal(c.expenseBucket(x,s),"recibo");
  const claves=[...c.reciboNoClaves("ibi",c.reciboNoIdentidad(x),x.id),"ibi|"+c.fixedPaymentIdentity("caixabank",x)];
  assert.equal(c.expenseBucket(x,Object.assign({},s,c.reciboNoPon(s,claves,true,1))),"cuenta","«No es este recibo» lo devuelve a Gastos en el acto");
  assert.equal(c.expenseBucket(x,Object.assign({},s,{fixed:s.fixed.map(f=>Object.assign({},f,{amount:60}))})),"cuenta","el recibo ya no es de ese importe");
  assert.equal(c.expenseBucket(x,s),"recibo","y con lo de antes vuelve a serlo");
  // El alias de una cuota decide quién disputa el cargo (`fixedPaymentRivalPorImporte`): con otro alias se vuelve a calcular.
  const mes=c.recibosSinMarcaDeMes(s,"2026-12");
  assert.ok(c.recibosSinMarcaDeMes(s,"2026-12")===mes,"mismo estado, misma cuenta");
  assert.ok(c.recibosSinMarcaDeMes(Object.assign({},s,{cuotaAlias:{otro:"eci"}}),"2026-12")!==mes,"otro alias, otra cuenta");
});
caso("contraejemplo: un recibo de agua NO se lleva un cargo de otra categoría con su importe",()=>{
  const s=estado(); const otro=[tx("t9","2026-12-03",81.2,"ZARA ESPAÑA")];
  const add=c.importObExpenses(s,otro)||[];
  assert.equal(add[0].reciboId,undefined);
});

if(fallos){ console.error(fallos+" fallo(s)"); process.exit(1); }
console.log(`gastos-recibo-sin-marca: ${n} OK`);
