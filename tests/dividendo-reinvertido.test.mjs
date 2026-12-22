// EL DIVIDENDO QUE TRADE REPUBLIC REINVIERTE NO ES INGRESO NI GASTO (22/12/2026).
// El banco trae dos «Movimiento» sin nada más: entra y sale el mismo importe. La salida pasaba a Inversión
// y la entrada se quedaba como ingreso del mes. La pareja se reconoce AL LEER, sin escribir ninguna fila.
// Como el banco no dice qué es, lo que de verdad protege este test son los contraejemplos: una compra y su
// devolución, un cobro o algo que él ya haya tocado jamás se pueden esconder. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { transformSync } from "esbuild";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
const shell=source("src/shell.html");
const AHORA=Date.parse("2026-12-22T18:00:00Z");
const cargar=(cambiar)=>{
  const c=loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>{
    const s=source("src/modules/"+f); return cambiar?cambiar(f,s):s; }).join("\n")));
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };
  return c;
};
const edge=(file,imports={})=>{
  const mod={exports:{}}, raw=source(file).replace(/^import\s[\s\S]*?from\s+"[^"]+";\n/gm,"");
  new Function("module","exports",...Object.keys(imports),transformSync(raw,{loader:"ts",format:"cjs"}).code)(mod,mod.exports,...Object.values(imports));
  return mod.exports;
};
const copia=x=>JSON.parse(JSON.stringify(x));
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const fila=(n,dia,amount,merchant,category,extra)=>Object.assign({id:uuid(n),ent:"trade_republic",date:dia+"T12:00:00.000Z",amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},extra||{});
const X=3.47;
const ENTRA=fila(1,"2026-12-22",-X,"Movimiento","ingreso");
const SALE=fila(2,"2026-12-22",X,"Movimiento","otros");
const NOMINA=fila(3,"2026-12-01",-1500,"NOMINA ACME SL","ingreso",{ent:"caixabank"});
const CAFE=fila(4,"2026-12-20",3.2,"Panaderia Ejemplo","super");
// Una compra con tarjeta que trajo el lector de avisos: dice que el lector está vivo esos días.
const AVISO=fila(5,"2026-12-19",11.9,"Libreria Ejemplo","ocio",{source:"macrodroid"});
const estado=(expenses,cambios)=>copia(Object.assign({
  accounts:[{id:"cx",ent:"caixabank",role:"ambos",value:1000},{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900,rewardInv:"f1"}],
  investments:[{id:"f1",ent:"trade_republic",name:"Fondo ficticio",cur:"EUR",shares:10,value:1000,cost:800}],
  fixed:[],debts:[],goals:[],oneoffs:[],flows:[],expenses,bankTx:[],deleted:[],assets:[],aportaciones:[],obAccounts:[],budget:500,
  settings:{expenseBanks:["caixabank","trade_republic"],gTotalMode:"split"}
},cambios||{}));
const con=(f,x)=>Object.assign({},f,x);
const cts=n=>Math.round(n*100);

/* El `setCat`, el `setSub` y el «no es un dividendo» de la pantalla, con su estado. */
function pantalla(c,state){
  const src=c.__gastos, i=src.indexOf("  const setSub=function("), j=src.indexOf("  // Las órdenes de «Pregúntame»",i), k=src.indexOf("  const noEsTraspaso=function("), l=src.indexOf("\n  };\n",k)+6;
  assert.ok(i>0&&j>i&&k>j&&l>k);
  const a={state,nube:[]};
  c.__nube=(e,cat)=>{ a.nube.push([e.id,cat]); return Promise.resolve(0); };
  vm.runInContext("cloud.enabled=function(){return true;};cloud.setExpenseCat=function(e,cat){return __nube(e,cat);};",c);
  const f=vm.runInContext("(function(leer,set,showToast,withdrawalPending,sourceActionBusy,recognizeWithdrawal){"+src.slice(i,j)+"return {setCat:setCat,setSub:setSub,no:function(ex){ const state=leer();"+src.slice(k,l)+"noEsTraspaso(ex); }};})",c)(
    ()=>a.state,u=>{ a.state=u(a.state); },()=>{}, {current:{}},()=>false,()=>assert.fail("no es una retirada"));
  a.fila=n=>a.state.expenses.find(e=>e.id===uuid(n));
  a.setCat=(n,cat)=>f.setCat(a.fila(n),cat); a.setSub=(n,sub)=>f.setSub(a.fila(n),sub); a.no=n=>f.no(a.fila(n));
  return a;
}

function suite(c){
  const fallos=[];
  const caso=(nombre,fn)=>{ try{ fn(); }catch(e){ fallos.push(nombre+": "+e.message); } };
  const par=s=>s.expenses.filter(e=>c.dividendoReinvertido(e,s)).map(e=>e.id).sort();
  const LOS_DOS=[uuid(1),uuid(2)];
  const nada=(nombre,filas,cambios)=>caso(nombre,()=>assert.deepEqual(par(estado(filas,cambios)),[],"no se empareja"));
  const mes=s=>{ const b=c.monthBudgetStats(s,AHORA,null,"split"); return {gastos:cts(b.spent),ingresos:cts(b.income),neto:cts(b.income)-cts(b.spent)}; };
  // Lo mismo que pinta la app: efectivo de las cuentas más inversiones.
  const patrimonio=s=>{ const ins=c.insumosSaldoGasto(s); return cts(s.accounts.reduce((t,a)=>t+c.saldoCuentaMostrada(a,ins),0)+s.investments.reduce((t,i)=>t+i.value,0)+ins.roundup+ins.saveback+ins.rewardsPending); };

  caso("las cuentas: ni gasto ni ingreso, y el patrimonio no se mueve",()=>{
    const sin=estado([NOMINA,CAFE,AVISO]);
    for(const cat of ["otros","inversion"]){
      const s=estado([NOMINA,CAFE,AVISO,ENTRA,con(SALE,{category:cat})]);
      assert.deepEqual(par(s),LOS_DOS,cat);
      assert.deepEqual(mes(s),mes(sin),"con la salida en "+cat+", el mes es el de sin dividendo");
      assert.deepEqual(mes(s),{gastos:1510,ingresos:150000,neto:148490});
      assert.equal(patrimonio(s),patrimonio(sin),"entra y sale lo mismo");
      for(const e of s.expenses.slice(3)){
        assert.equal(c.expenseBucket(e,s),"neutra"); assert.equal(c.expenseCountsBudget(e,s),false);
        assert.equal(c.expenseCountsCash(e,s),true,"el efectivo sí lo mueven las dos patas");
      }
      assert.equal(c.categorySpentByMonth(s,AHORA).some(x=>x.id==="otros"&&x.spent>0),false);
    }
  });
  caso("un dividendo de céntimos también, aunque haya una cuota o un recibo a 0",()=>{
    const s=estado([AVISO,con(ENTRA,{amount:-0.03}),con(SALE,{amount:0.03})],{debts:[{id:"d",name:"Deuda",monthly:0,balance:10}],fixed:[{id:"r",name:"Recibo",amount:0}],flows:[{id:"f",kind:"transfer",from:"caixabank",to:"trade_republic",amount:0}]});
    assert.deepEqual(par(s),LOS_DOS);
  });
  caso("si la compra entra al día siguiente sigue siendo la pareja",()=>assert.deepEqual(par(estado([AVISO,con(ENTRA,{date:"2026-12-21T12:00:00.000Z"}),SALE])),LOS_DOS));
  caso("Mi ciclo: la entrada tampoco suma",()=>{
    const s=estado([NOMINA,CAFE,AVISO,ENTRA,SALE]); s.settings.budgetCycle=true;
    const b=c.monthBudgetStats(s);
    assert.equal(b.cycle,true); assert.equal(cts(b.income),0); assert.equal(cts(b.shown),1510);
  });
  caso("el reparto del Plan no lo cuenta ni como entrada ni como aportación",()=>{
    const r=l=>JSON.stringify(c.planReparto(estado(l,{flows:[{id:"n",kind:"income",name:"Nomina",amount:1500,to:"caixabank",day:1}]}),{nowMs:AHORA}));
    assert.equal(r([NOMINA,CAFE,AVISO,ENTRA,con(SALE,{category:"inversion"})]),r([NOMINA,CAFE,AVISO]));
  });
  caso("leer no escribe; al sincronizar, la salida va a Inversión y la entrada no se toca ni compra nada",()=>{
    const s=estado([NOMINA,CAFE,AVISO,ENTRA,SALE]), antes=JSON.stringify(s);
    mes(s); par(s); patrimonio(s);
    assert.equal(JSON.stringify(s),antes);
    const r=c.reconcileObDupes(s);
    assert.deepEqual(copia(r.recat.map(x=>[x.expense.id,x.cat])),[[uuid(2),"inversion"]]);
    assert.deepEqual(copia(r.borrar),[]);
    assert.deepEqual(copia(r.state.investments),s.investments,"las participaciones ya las trae la cartera");
    assert.deepEqual(par(r.state),LOS_DOS); assert.deepEqual(mes(r.state),mes(s)); assert.equal(patrimonio(r.state),patrimonio(s));
    assert.deepEqual(copia(c.reconcileObDupes(r.state).recat),[],"la segunda pasada no hace nada");
  });
  caso("en la lista dice lo que es: la salida con las inversiones y la entrada suelta",()=>{
    const s=estado([AVISO,ENTRA,SALE]);
    assert.equal(c.grisDeGasto(s.expenses[1],"neutra",s),null); assert.equal(c.grisDeGasto(s.expenses[2],"neutra",s),"inversion");
    for(const e of s.expenses.slice(1)) assert.equal(c.gxFilaInfo(e,s,"es").recibo,"Dividendo reinvertido");
  });

  nada("sin el lector de avisos no se puede descartar una compra",[ENTRA,SALE,CAFE]);
  nada("el lector callado desde hace más de una semana",[con(AVISO,{date:"2026-12-14T12:00:00.000Z"}),ENTRA,SALE]);
  nada("el lector vivo es el de otro banco",[con(AVISO,{ent:"caixabank"}),ENTRA,SALE]);
  nada("devolución y compra del mismo importe: la compra dejó su aviso",[AVISO,ENTRA,SALE,fila(9,"2026-12-22",X,"Tienda Ejemplo","ropa",{source:"macrodroid"})]);
  nada("el aviso de esa compra, marcado como posible repetido",[AVISO,ENTRA,SALE,fila(9,"2026-12-20",X,"Tienda Ejemplo","ropa",{source:"macrodroid",possibleDup:true})]);
  nada("primero la compra y después la devolución",[AVISO,con(ENTRA,{date:"2026-12-22T12:00:00.000Z"}),con(SALE,{date:"2026-12-21T12:00:00.000Z"})]);
  nada("la compra con nombre",[AVISO,ENTRA,con(SALE,{merchant:"Tienda Ejemplo",obName:"Tienda Ejemplo"})]);
  nada("el abono con nombre",[AVISO,con(ENTRA,{merchant:"Marta Vidal",obName:"Marta Vidal"}),SALE]);
  nada("él le puso nombre",[AVISO,con(ENTRA,{merchant:"Venta de la bici"}),SALE]);
  nada("el banco sí decía quién era",[AVISO,con(ENTRA,{obName:"Marta Vidal"}),SALE]);
  for(const k of ["concept","note"]) for(const i of [1,2]) caso("con "+k+" en la fila "+i,()=>{ const s=estado([AVISO,ENTRA,SALE]); s.expenses[i][k]="Regalo"; assert.deepEqual(par(s),[]); });
  for(const k of ["reciboId","debtId","goalId","metaPend","investInvId","catAckAt","possibleDup","obPending"]) for(const i of [1,2])
    caso("firme: "+k+" en la fila "+i,()=>{ const s=estado([AVISO,ENTRA,SALE]); s.expenses[i][k]=k==="catAckAt"?123:"x1"; assert.deepEqual(par(s),[]); });
  nada("dos entradas iguales",[AVISO,ENTRA,SALE,con(ENTRA,{id:uuid(7)})]);
  nada("dos salidas iguales",[AVISO,ENTRA,SALE,con(SALE,{id:uuid(7),date:"2026-12-23T12:00:00.000Z"})]);
  nada("otra salida igual cerca de la suya, lejos de la entrada",[AVISO,con(ENTRA,{date:"2026-12-18T12:00:00.000Z"}),con(SALE,{date:"2026-12-19T12:00:00.000Z"}),con(SALE,{id:uuid(7)})]);
  nada("otro abono igual cerca de la entrada, lejos de la salida",[AVISO,con(ENTRA,{date:"2026-12-21T12:00:00.000Z"}),SALE,con(ENTRA,{id:uuid(7),date:"2026-12-18T12:00:00.000Z"})]);
  nada("ese importe también se movió en otro banco",[AVISO,ENTRA,SALE,fila(9,"2026-12-21",X,"Movimiento","otros",{ent:"caixabank"})]);
  nada("o en un banco que no es de gasto diario",[AVISO,ENTRA,SALE],{bankTx:[{id:"b1",ent:"sabadell",date:"2026-12-21",amount:X,merchant:"Transferencia"}]});
  nada("un céntimo de diferencia",[AVISO,ENTRA,con(SALE,{amount:X+0.01})]);
  nada("a dos días",[AVISO,con(ENTRA,{date:"2026-12-20T12:00:00.000Z"}),SALE]);
  nada("otro banco",[con(AVISO,{ent:"revolut"}),con(ENTRA,{ent:"revolut"}),con(SALE,{ent:"revolut"})],{accounts:[{id:"rv",ent:"revolut",value:1,rewardInv:"f1"}]});
  nada("una salida en cada banco",[AVISO,ENTRA,con(SALE,{ent:"caixabank"})]);
  nada("sin inversión elegida en Trade Republic",[AVISO,ENTRA,SALE],{accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900}]});
  nada("el aporte fijo del mes",[AVISO,ENTRA,SALE],{accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900,rewardInv:"f1",monthlyInvest:X}]});
  nada("un cobro que Plan espera",[AVISO,ENTRA,SALE],{flows:[{id:"f",kind:"income",name:"Cobro",amount:X,to:"trade_republic",day:22}]});
  nada("un recibo que Plan espera",[AVISO,ENTRA,SALE],{fixed:[{id:"r",name:"Musica",amount:X}]});
  nada("una cuota que Plan espera",[AVISO,ENTRA,SALE],{debts:[{id:"d",name:"Deuda",monthly:X,balance:50}]});
  nada("un gasto previsto",[AVISO,ENTRA,SALE],{oneoffs:[{id:"o",name:"Regalo",amount:X}]});
  nada("desde 200 € no se aparta",[AVISO,con(ENTRA,{amount:-200}),con(SALE,{amount:200})]);
  nada("pendiente en el banco",[AVISO,con(ENTRA,{status:"PDNG"}),SALE]);
  nada("apuntada a mano",[AVISO,con(ENTRA,{source:"manual"}),SALE]);
  nada("del histórico importado",[AVISO,ENTRA,con(SALE,{source:"ob-hist"})]);
  nada("en otra moneda",[AVISO,con(ENTRA,{cur:"USD"}),SALE]);
  nada("salida en una categoría de verdad",[AVISO,ENTRA,con(SALE,{category:"super"})]);
  nada("antes de diciembre de 2026: los meses cerrados se quedan como estaban",[con(AVISO,{date:"2026-11-29T12:00:00.000Z"}),con(ENTRA,{date:"2026-11-30T12:00:00.000Z"}),con(SALE,{date:"2026-12-01T12:00:00.000Z"})]);
  caso("una de las dos borrada: la otra vuelve a contar",()=>{
    const s=estado([AVISO,ENTRA,SALE]); s.deleted=[c.keyOfExpense(s.expenses[2])];
    assert.deepEqual(par(s),[]);
  });

  caso("«no es un dividendo» por cualquiera de las dos: vuelven a contar y no rebota al sincronizar",()=>{
    for(const n of [1,2]) for(const cat of ["otros","inversion"]){
      const a=pantalla(c,estado([NOMINA,CAFE,AVISO,ENTRA,con(SALE,{category:cat})]));
      a.no(n);
      const ve=s=>{ assert.deepEqual(par(s),[],n+cat); assert.deepEqual(mes(s),{gastos:1510+347,ingresos:150000+347,neto:148490},n+cat); };
      ve(a.state); ve(c.reconcileObDupes(a.state).state);
      assert.deepEqual(copia(a.state.investments),estado([]).investments);
      // El otro móvil recibe el veto con el resto del estado y la categoría por la nube.
      const otro=estado(a.state.expenses.map(e=>{ const x=copia(e); delete x.catStale; return x; }),{reciboNo:copia(a.state.reciboNo),reciboNoAt:copia(a.state.reciboNoAt)});
      ve(otro); ve(c.reconcileObDupes(otro).state);
    }
  });
  caso("cambiar él la categoría manda, y la sincronización no se la devuelve",()=>{
    const a=pantalla(c,estado([NOMINA,CAFE,AVISO,ENTRA,con(SALE,{category:"inversion"})]));
    a.setCat(2,"otros");
    const s=copia(a.state); s.expenses.forEach(e=>{ delete e.catStale; });
    assert.equal(c.reconcileObDupes(s).recat.length,0);
    assert.deepEqual(par(s),[]);
    // Igual con la salida de un cashback a varios días, que no se da por dividendo.
    const k=pantalla(c,estado([con(ENTRA,{date:"2026-12-16T12:00:00.000Z"}),con(SALE,{category:"inversion"})]));
    k.setCat(2,"otros");
    const t=copia(k.state); t.expenses.forEach(e=>{ delete e.catStale; });
    assert.equal(c.reconcileObDupes(t).recat.length,0);
    const b=pantalla(c,estado([NOMINA,CAFE,AVISO,ENTRA,con(SALE,{category:"inversion"})]));
    b.setCat(1,"ropa"); assert.deepEqual(par(b.state),[]);
    const d=pantalla(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]));
    d.setSub(1,"dividendos"); assert.deepEqual(par(d.state),[],"ponerle una subcategoría es decir que sí es un ingreso");
  });
  caso("pasar a Inversión la salida de un dividendo no compra participaciones otra vez",()=>{
    const a=pantalla(c,estado([AVISO,ENTRA,SALE]));
    a.setCat(2,"inversion");
    assert.deepEqual(copia(a.state.investments),estado([]).investments);
    assert.equal("investInvId" in a.fila(2),false);
    // `setCat` se lleva a su entrada con ella, como ya hacía con el cashback: las dos quedan en Inversión.
    assert.deepEqual([a.fila(1).category,a.fila(2).category],["inversion","inversion"]);
    assert.deepEqual(mes(a.state),mes(estado([AVISO])));
  });
  return fallos;
}

const conPantalla=(cambiar)=>{ const c=cargar(cambiar), g=source("src/modules/04-tab-gastos.js"); c.__gastos=cambiar?cambiar("04-tab-gastos.js",g):g; return c; };
const buena=conPantalla();
if(typeof buena.dividendoReinvertido!=="function") buena.dividendoReinvertido=()=>null;   // para verla en rojo con el código de antes
assert.deepEqual(suite(buena),[],"la suite pasa sobre el código real");

// LA MISMA CIFRA CON LA APP CERRADA: ingest recibe las claves y hace neutras esas filas.
{
  const presupuesto=edge("supabase/functions/_shared/presupuesto.ts"), widget=edge("supabase/functions/ingest/widget.ts",presupuesto);
  const nube=f=>({id:f.id,importe:f.amount,cat:f.category,source:f.source+":"+f.ent,fecha:f.date,comercio:f.merchant,ingest_event_id:null});
  for(const cat of ["otros","inversion"]){
    const s=estado([NOMINA,CAFE,AVISO,ENTRA,con(SALE,{category:cat})]), stats=buena.dashboardBudgetStats(s);
    assert.ok(stats.traspasos.includes(buena.keyOfExpense(s.expenses[3])),"la entrada viaja como neutra");
    const data=copia(Object.assign({},s,{widgetPeriod:buena.widgetPeriodOf(stats,"",buena.widgetScopeOf(s,stats,"","trade_republic"))}));
    const foto=widget.widgetSnapshot(data,s.expenses.map(nube),AHORA,{id:CAFE.id,event:"ev",key:"k"});
    assert.ok(foto,"ingest reconoce el alcance");
    assert.equal(foto.spent,+stats.against.toFixed(2),"widget = Inicio"); assert.equal(foto.against,15.1);
    const mes=presupuesto.statsDelMes(s.expenses.map(nube),Object.assign({},data,{settings:Object.assign({},data.settings,{gTotalMode:"net"})}),Date.parse("2026-11-30T23:00:00Z"));
    assert.equal(mes.income,1500); assert.equal(+mes.spent.toFixed(2),15.1);
  }
}

// CADA CONDICIÓN LA VIGILA UN CASO: se rompe la regla y la suite tiene que caer.
const B="08-motor-bank.js", G="04-tab-gastos.js";
const MUTANTES=[
  [B,"const DIVIDENDO_DESDE=Date.UTC(2026,11,1)","const DIVIDENDO_DESDE=Date.UTC(2026,10,1)"],
  [B,"DIVIDENDO_DUDA_DIAS=3,","DIVIDENDO_DUDA_DIAS=1,"],
  [B,"DIVIDENDO_LECTOR_DIAS=7,","DIVIDENDO_LECTOR_DIAS=9,"],
  [B,"||o.amount>=DIVIDENDO_TOPE",""],
  [B,"||dias<0||dias>1||","||dias>1||"],
  [B,"||dias<0||dias>1||","||dias<0||dias>3||"],
  [B,"if(a.length!==1||!sale.fila||cerca(sale).length!==1) return;","if(!a.length||!sale.fila||cerca(sale).length!==1) return;"],
  [B,"if(a.length!==1||!sale.fila||cerca(sale).length!==1) return;","if(a.length!==1||!sale.fila) return;"],
  [B,"||!lector(entra.d)) return;",") return;"],
  [B,"if(x.source===\"macrodroid\"&&expenseBankOf(x)===\"trade_republic\") avisos","if(x.source===\"macrodroid\") avisos"],
  [B,"(s.bankTx||[]).forEach(function(x){ if(x&&x.ent!==\"trade_republic\") apunta(x,false); });",""],
  [B,"if(cuentas.some(function(c){ return c.monthlyInvest>0&&Math.abs(o.amount-c.monthlyInvest)<0.01; })||dividendoEsperadoEnPlan(s,o.amount)) return;","if(dividendoEsperadoEnPlan(s,o.amount)) return;"],
  [B,"||dividendoEsperadoEnPlan(s,o.amount)) return;",") return;"],
  [B,"x=Number(x); return x>0&&recAmtClose(x,importe);","return recAmtClose(Number(x),importe);"],
  [B,"a.ent===\"trade_republic\"&&a.rewardInv; });\n  if(!cuentas.length) return out;","a.ent===\"trade_republic\"; });\n  if(!cuentas.length) return out;"],
  [B,"||x.source!==\"ob\"||x.obPending||x.possibleDup||","||x.obPending||x.possibleDup||"],
  [B,"||x.investInvId||x.ownTransferRejected||x.catAckAt!=null||","||x.ownTransferRejected||"],
  [B,"||String(x.concept||\"\").trim()||String(x.note||\"\").trim()) return false;\n  if(!(x.amount<0?",") return false;\n  if(!(x.amount<0?"],
  [B,"  if(!(x.amount<0?x.category===\"ingreso\":x.category===\"otros\"||x.category===\"inversion\")) return false;\n",""],
  [B,"  return !reciboVetado(s,TRASPASO_NO,traspasoPropioClave(x));\n}\n// Lo que Plan","  return true;\n}\n// Lo que Plan"],
  [B,"  if(dividendoReinvertido(e,s)) return true;\n",""],
  [B,"if(g.category===\"otros\" && !g.catStale && !vetada) recat","if(g.category!==\"inversion\") recat"],
  [B,"const vetada=[g,exps[i]].some","const vetada=[g].some"],
  ["17-plan-reparto.js","    if(dividendoReinvertido(e,state)) return;\n",""],
  [G,"(esAviso || e.amount<0 || dividendoReinvertido(e,s))","(esAviso || e.amount<0)"],
  [G,"if(sale&&sale.category===\"inversion\"){ setCat(sale,\"otros\"); return; }",""],
  [G,",sub!=null&&dividendoReinvertido(ex,s)?traspasoPropioNoPon(s,ex,Date.now()):null); }); };","); }); };"],
  [G,"if((sinNombre?newCat!==\"inversion\":","if((false?newCat!==\"inversion\":"],
];
const vivos=[];
for(const [file,de,a] of MUTANTES){
  assert.ok(source("src/modules/"+file).includes(de),"mutante sin ancla: "+de.slice(0,60));
  const m=conPantalla((f,s)=>f===file?s.replace(de,()=>a):s);
  if(!suite(m).length) vivos.push(de.slice(0,90)+" → "+a.slice(0,60));
}
assert.deepEqual(vivos,[],"mutantes vivos");
console.log("dividendo-reinvertido OK ("+MUTANTES.length+" mutantes cazados)");
