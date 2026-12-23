// EL DIVIDENDO QUE TRADE REPUBLIC REINVIERTE NO ES INGRESO NI GASTO (22/12/2026).
// El banco trae dos «Movimiento» sin nada más: entra y sale el mismo importe. La salida pasaba a Inversión
// y la entrada se quedaba como ingreso del mes. Un cobro y un pago de verdad traen las mismas filas, también con
// céntimos: nada se aparta solo, las dos cuentan y la ficha pregunta (revisión del 23/12/2026). Lo que de verdad
// protege este test son los contraejemplos y que la pareja sea la que él dijo, y ninguna otra. Datos inventados.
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
  c.__ahora=AHORA;
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[c.__ahora])); } static now(){ return c.__ahora; } };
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
const X=0.47, G25=25;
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

/* El `setCat`, el `setSub`, el «no es un dividendo», borrar y Deshacer de la pantalla, con su estado. */
function pantalla(c,state){
  const src=c.__gastos, corta=(a,b)=>{ const i=src.indexOf(a), j=src.indexOf(b,i+1); assert.ok(i>0&&j>i,"sin ancla "+a); return src.slice(i,j); };
  const a={state,nube:[]};
  c.__nube=(e,cat)=>{ a.nube.push([e.id,cat]); return Promise.resolve(0); };
  vm.runInContext("cloud.enabled=function(){return true;};cloud.setExpenseCat=function(e,cat){return __nube(e,cat);};",c);
  const f=vm.runInContext("(function(leer,set,recognizeWithdrawal){const showToast=function(){},withdrawalPending={current:{}},sourceActionBusy=function(){return false;},undoTimerRef={current:null},undoDeleteRef={current:null},setUndoDelete=function(){},keyOfE=keyOfExpense,setTimeout=function(){return 1;},clearTimeout=function(){},subirBorrado=function(){},subirGasto=function(){return Promise.resolve();},setDetail=function(){},setEditExp=function(){},closeDetail=function(){};"
    +corta("  const setSub=function(","  // Las órdenes de «Pregúntame»")
    +"return {setCat:setCat,setSub:setSub,no:function(ex){const state=leer();"+corta("  const noEsTraspaso=function(","\n  };\n")+"\n  };\nnoEsTraspaso(ex);},"
    +"borra:function(ex){const state=leer();"+corta("  const delExpense=function(","  const undoLastDelete=")+"delExpense(ex);},"
    +"deshaz:function(){const state=leer();"+corta("  const undoLastDelete=function(","  /* Posible repetido OB")+"undoLastDelete();}};})",c)(
    ()=>a.state,u=>{ a.state=u(a.state); },()=>assert.fail("no es una retirada"));
  a.fila=n=>a.state.expenses.find(e=>e.id===uuid(n));
  a.setCat=(n,cat)=>f.setCat(a.fila(n),cat); a.setSub=(n,sub)=>f.setSub(a.fila(n),sub); a.no=n=>f.no(a.fila(n));
  a.borra=n=>f.borra(a.fila(n)); a.deshaz=()=>f.deshaz();
  return a;
}
// Lo que queda cuando la persona dice, en la ficha de la fila `n`, que es un dividendo.
const dicho=(c,s,n)=>{ const a=pantalla(c,s); a.setCat(n||1,"inversion"); return a.state; };

function suite(c){
  const fallos=[];
  const caso=(nombre,fn)=>{ try{ fn(); }catch(e){ fallos.push(nombre+": "+e.message); } };
  const par=s=>s.expenses.filter(e=>c.dividendoReinvertido(e,s)).map(e=>e.id).sort();
  const pide=s=>s.expenses.filter(e=>c.dividendoPosible(e,s)).map(e=>e.id).sort();
  const sinc=s=>c.reconcileObDupes(s).state, cat=(s,n)=>s.expenses.find(e=>e.id===uuid(n)).category;
  const LOS_DOS=[uuid(1),uuid(2)];
  const ni=(s)=>{ assert.deepEqual(pide(s),[],"no se pregunta"); assert.deepEqual(par(sinc(s)),[],"no se aparta"); };
  const nada=(nombre,filas,cambios)=>caso(nombre,()=>ni(estado(filas,cambios)));
  const soloPide=(nombre,filas,cambios)=>caso(nombre,()=>{ const s=estado(filas,cambios); assert.deepEqual(pide(s),LOS_DOS,"se pregunta"); assert.deepEqual(par(sinc(s)),[],"no va solo"); assert.deepEqual([cat(sinc(s),1),cat(sinc(s),2)],["ingreso","otros"],"cuentan las dos"); });
  const mes=s=>{ const b=c.monthBudgetStats(s,AHORA,null,"split"); return {gastos:cts(b.spent),ingresos:cts(b.income),neto:cts(b.income)-cts(b.spent)}; };
  // Lo mismo que pinta la app: efectivo de las cuentas más inversiones.
  const patrimonio=s=>{ const ins=c.insumosSaldoGasto(s); return cts(s.accounts.reduce((t,a)=>t+c.saldoCuentaMostrada(a,ins),0)+s.investments.reduce((t,i)=>t+i.value,0)+ins.roundup+ins.saveback+ins.rewardsPending); };

  const nube=s=>{ const t=copia(s); t.expenses.forEach(e=>{ delete e.catStale; delete e.catAckAt; }); return t; };   // como lo baja otro móvil
  const LIMPIO={gastos:1510,ingresos:150000,neto:148490}, CON={gastos:1510+2500,ingresos:150000+2500,neto:148490};
  const sale25=(x)=>con(SALE,Object.assign({amount:G25},x)), entra25=(x)=>con(ENTRA,Object.assign({amount:-G25},x));

  caso("nada se aparta solo, tampoco los céntimos: cuentan las dos, se pregunta y al decirlo no se compra nada",()=>{
    const sin=estado([NOMINA,CAFE,AVISO]);
    for(const x of [0.01,X,1]) for(const de of ["otros","inversion"]){
      const s=estado([NOMINA,CAFE,AVISO,con(ENTRA,{amount:-x}),con(SALE,{amount:x,category:de})]), antes=JSON.stringify(s), r=c.reconcileObDupes(s);
      assert.equal(JSON.stringify(s),antes,"no muta"); assert.deepEqual(copia(r.borrar),[]);
      assert.deepEqual(copia(r.recat.map(y=>[y.expense.id,y.cat])),de==="otros"?[]:[[uuid(2),"otros"]]);
      assert.deepEqual(par(r.state),[]); assert.deepEqual(pide(r.state),LOS_DOS);
      assert.deepEqual(mes(r.state),{gastos:1510+cts(x),ingresos:150000+cts(x),neto:148490});
      assert.deepEqual(copia(c.reconcileObDupes(r.state).recat),[],"la segunda pasada no hace nada");
      const d=dicho(c,r.state);
      assert.deepEqual(par(d),LOS_DOS); assert.deepEqual(pide(d),[]); assert.deepEqual(mes(d),mes(sin)); assert.deepEqual(copia(c.reconcileObDupes(d).recat),[]);
      assert.equal(patrimonio(d),patrimonio(sin),"entra y sale lo mismo");
      assert.deepEqual(copia(d.investments),s.investments,"las participaciones ya las trae la cartera");
      for(const e of d.expenses.slice(3)){
        assert.equal(c.expenseBucket(e,d),"neutra"); assert.equal(c.expenseCountsCash(e,d),true,"el efectivo sí lo mueven las dos patas");
      }
      assert.deepEqual(copia(d.expenses[3].catStale),["ingreso"],"la nube no la devuelve a Ingreso hasta enterarse");
    }
  });
  caso("un cobro y un pago de verdad por lo mismo cuentan los dos, y también después de sincronizar",()=>{
    for(const x of [X,1.01,G25,60,199.99]) for(const dia of ["2026-12-22","2026-12-21"]){
      const s=estado([NOMINA,CAFE,AVISO,con(ENTRA,{amount:-x,date:dia+"T12:00:00.000Z"}),con(SALE,{amount:x})]);
      for(const t of [s,sinc(s)]) assert.deepEqual(mes(t),{gastos:1510+cts(x),ingresos:150000+cts(x),neto:148490},x+" "+dia);
      assert.deepEqual(pide(s),LOS_DOS);
    }
  });
  caso("dos parejas iguales el mismo día: cada una con la suya, y el «no» toca solo a la que lo dijo",()=>{
    const s=()=>estado([NOMINA,ENTRA,SALE,con(ENTRA,{id:uuid(7),obOrd:2}),con(SALE,{id:uuid(8),obOrd:2})]), otra=(t,n)=>{ const o=c.dividendoReinvertido(t.expenses.find(e=>e.id===uuid(n)),t); return o&&o.id; };
    assert.equal(pide(s()).length,4);
    for(const n of [1,2]) for(const m of [7,8]){
      const a=pantalla(c,s()); a.setCat(n,"inversion");
      assert.deepEqual(par(a.state),LOS_DOS); assert.deepEqual(pide(a.state),[uuid(7),uuid(8)]); assert.deepEqual(mes(sinc(nube(a.state))),{gastos:47,ingresos:150047,neto:150000});
      a.setCat(m,"inversion");
      for(const t of [a.state,sinc(nube(a.state))]) assert.deepEqual([1,2,7,8].map(i=>otra(t,i)),[2,1,8,7].map(uuid));
      a.no(m);
      for(const t of [a.state,sinc(a.state),sinc(nube(a.state))]){ assert.deepEqual(par(t),LOS_DOS); assert.deepEqual([cat(t,7),cat(t,8)],["ingreso","otros"]); assert.deepEqual(mes(t),{gastos:47,ingresos:150047,neto:150000}); }
    }
    ni(estado([ENTRA,SALE,con(ENTRA,{id:uuid(7),date:"2026-12-21T12:00:00.000Z"}),con(SALE,{id:uuid(8)})]));
  });
  caso("borrar una de las dos devuelve la otra a contar, sin revivir la borrada; Deshacer las vuelve a apartar",()=>{
    for(const [n,o,c1,m] of [[1,2,"otros",{gastos:1557,ingresos:150000,neto:148443}],[2,1,"ingreso",{gastos:1510,ingresos:150047,neto:148537}]]){
      const a=pantalla(c,dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); a.borra(n);
      for(const t of [a.state,sinc(a.state),sinc(nube(a.state))]){
        assert.equal(t.expenses.some(e=>e.id===uuid(n)),false); assert.equal(cat(t,o),c1); assert.deepEqual(par(t),[]); assert.deepEqual(pide(t),[]); assert.deepEqual(mes(t),m);
      }
      assert.deepEqual(a.nube.slice(-1),[[uuid(o),c1]],"y la nube también se entera");
      a.deshaz(); assert.deepEqual(par(sinc(a.state)),LOS_DOS); assert.deepEqual(mes(a.state),LIMPIO);
      // Borrada desde un móvil sin actualizar: aquí la otra sigue en Inversión con la lápida puesta.
      const v=nube(dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); v.deleted=[c.keyOfExpense(v.expenses.find(e=>e.id===uuid(n)))]; v.expenses=v.expenses.filter(e=>e.id!==uuid(n));
      const r=c.reconcileObDupes(v); assert.deepEqual(copia(r.recat.map(x=>[x.expense.id,x.cat])),[[uuid(o),c1]]); assert.ok(r.state.expenses.find(e=>e.id===uuid(o)).catStale); assert.deepEqual(mes(r.state),m);
    }
  });
  caso("el otro móvil tiene la misma fila con otro id: la pareja la encuentra por el apunte",()=>{
    const v=nube(dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); v.expenses.forEach(e=>{ if(e.id===uuid(1)) e.id=uuid(77); });
    assert.deepEqual(par(v),[uuid(2),uuid(77)]); assert.deepEqual(copia(c.reconcileObDupes(v).recat),[]);
  });
  caso("lo dicho en dos móviles se une sin perderse: gana lo último, y uno sin actualizar no lo borra",()=>{
    const a=pantalla(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE])); a.setCat(1,"inversion"); const si=copia(a.state);
    c.__ahora+=60000;
    try{
      a.no(2); const no=copia(a.state);
      for(const [x,y] of [[si,no],[no,si]]){ const u=Object.assign({},nube(no),c.reciboNoUnion(x,y)); assert.deepEqual(par(u),[]); assert.deepEqual(pide(u),[]); assert.deepEqual(mes(sinc(u)),{gastos:1557,ingresos:150047,neto:148490}); }
      const u=Object.assign({},nube(si),c.reciboNoUnion(si,{reciboNo:[],reciboNoAt:{}})); assert.deepEqual(par(u),LOS_DOS);
    }finally{ c.__ahora=AHORA; }
  });
  caso("un dividendo de céntimos también, aunque haya una cuota o un recibo a 0",()=>{
    const s=estado([AVISO,con(ENTRA,{amount:-0.03}),con(SALE,{amount:0.03})],{debts:[{id:"d",name:"Deuda",monthly:0,balance:10}],fixed:[{id:"r",name:"Recibo",amount:0}],flows:[{id:"f",kind:"transfer",from:"caixabank",to:"trade_republic",amount:0}]});
    assert.deepEqual(pide(sinc(s)),LOS_DOS);
  });
  caso("un mes cerrado no cambia: ni se aparta tarde ni se deshace por lo que se toque después en Plan",()=>{
    const abierto=estado([NOMINA,CAFE,AVISO,ENTRA,SALE]), hecho=dicho(c,abierto), antes=mes(hecho);
    c.__ahora=Date.parse("2027-03-10T12:00:00Z");
    try{
      assert.deepEqual(copia(c.reconcileObDupes(abierto).recat),[],"marzo no reescribe diciembre");
      const media=estado([NOMINA,CAFE,AVISO,entra25(),sale25({category:"inversion"})]);
      assert.deepEqual(copia(c.reconcileObDupes(media).recat),[],"ni la media pareja de antes");
      const luego=copia(hecho); luego.expenses.forEach(e=>{ delete e.catStale; });
      luego.fixed=[{id:"r",name:"Musica",amount:X}]; luego.debts=[{id:"d",name:"Deuda",monthly:X,balance:50}]; delete luego.accounts[1].rewardInv;
      luego.expenses.push(fila(9,"2026-12-23",X,"Bar Ejemplo","ocio",{source:"macrodroid"}));
      const r=c.reconcileObDupes(luego);
      assert.deepEqual(copia(r.recat),[]); assert.deepEqual(par(r.state),LOS_DOS);
      const b=c.monthBudgetStats(r.state,AHORA,null,"split"); assert.deepEqual([cts(b.spent),cts(b.income)],[antes.gastos+47,antes.ingresos]);
    }finally{ c.__ahora=AHORA; }
  });
  caso("Mi ciclo: la entrada tampoco suma",()=>{
    const s=dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE])); s.settings.budgetCycle=true;
    const b=c.monthBudgetStats(s);
    assert.equal(b.cycle,true); assert.equal(cts(b.income),0); assert.equal(cts(b.shown),1510);
  });
  caso("el reparto del Plan no lo cuenta ni como entrada ni como aportación",()=>{
    const r=(l,f)=>JSON.stringify(c.planReparto(f(estado(l,{flows:[{id:"n",kind:"income",name:"Nomina",amount:1500,to:"caixabank",day:1}]})),{nowMs:AHORA}));
    assert.equal(r([NOMINA,CAFE,AVISO,ENTRA,SALE],s=>dicho(c,s)),r([NOMINA,CAFE,AVISO],s=>s));
  });
  caso("el saveback con su aviso no se llama dividendo",()=>{
    const s=estado([con(AVISO,{amount:X,merchant:"Saveback",obName:"Saveback",category:"inversion",date:"2026-12-22T12:00:00.000Z"}),con(ENTRA,{category:"inversion"}),con(SALE,{category:"inversion"})]);
    if(c.recompensaDe(s.expenses[0])!=="saveback") throw new Error("la semilla no es un saveback");
    assert.deepEqual(par(s),[]);
  });
  caso("en la lista dice lo que es: la salida con las inversiones y la entrada suelta",()=>{
    const s=dicho(c,estado([AVISO,ENTRA,SALE]));
    assert.equal(c.grisDeGasto(s.expenses[1],"neutra",s),null); assert.equal(c.grisDeGasto(s.expenses[2],"neutra",s),"inversion");
    for(const e of s.expenses.slice(1)) assert.equal(c.gxFilaInfo(e,s,"es").recibo,"Dividendo reinvertido");
    // Es el título de la fila; con un nombre cambiado por la persona manda ese nombre.
    for(const e of s.expenses.slice(1)){
      assert.equal(c.gxFilaInfo(e,s,"es").titulo,"Dividendo reinvertido");
      e.renamePending={merchant:"Mi nombre"}; c.gxFilaInfo({},{expenses:[]},"es");
      assert.equal(c.gxFilaInfo(e,s,"es").titulo,null); delete e.renamePending;
    }
  });

  nada("devolución y compra del mismo importe: la compra dejó su aviso",[AVISO,ENTRA,SALE,fila(9,"2026-12-22",X,"Tienda Ejemplo","ropa",{source:"macrodroid"})]);
  nada("el aviso de esa compra, marcado como posible repetido",[AVISO,ENTRA,SALE,fila(9,"2026-12-20",X,"Tienda Ejemplo","ropa",{source:"macrodroid",possibleDup:true})]);
  nada("primero la compra y después la devolución",[AVISO,con(ENTRA,{date:"2026-12-22T12:00:00.000Z"}),con(SALE,{date:"2026-12-21T12:00:00.000Z"})]);
  nada("la compra con nombre",[AVISO,ENTRA,con(SALE,{merchant:"Tienda Ejemplo",obName:"Tienda Ejemplo"})]);
  nada("el abono con nombre",[AVISO,con(ENTRA,{merchant:"Marta Vidal",obName:"Marta Vidal"}),SALE]);
  nada("él le puso nombre",[AVISO,con(ENTRA,{merchant:"Venta de la bici"}),SALE]);
  nada("el banco sí decía quién era",[AVISO,con(ENTRA,{obName:"Marta Vidal"}),SALE]);
  for(const k of ["concept","note"]) for(const i of [1,2]) caso("con "+k+" en la fila "+i,()=>{ const s=estado([AVISO,ENTRA,SALE]); s.expenses[i][k]="Regalo"; ni(s); });
  for(const k of ["reciboId","debtId","goalId","metaPend","investInvId","catAckAt","catStale","possibleDup","obPending"]) for(const i of [1,2])
    caso("firme: "+k+" en la fila "+i,()=>{ const s=estado([AVISO,ENTRA,SALE]); s.expenses[i][k]=k==="catAckAt"?123:k==="catStale"?["super"]:"x1"; ni(s); });
  caso("con una subcategoría puesta por él, también si es de antes de actualizar",()=>{ const s=estado([AVISO,ENTRA,SALE]); s.subcats=c.subPon({},s.expenses[1],"dividendos"); assert.ok(c.subOf(s.expenses[1],s)); ni(s); });
  nada("dos entradas iguales y una sola salida",[AVISO,ENTRA,SALE,con(ENTRA,{id:uuid(7)})]);
  nada("dos salidas iguales",[AVISO,ENTRA,SALE,con(SALE,{id:uuid(7),date:"2026-12-23T12:00:00.000Z"})]);
  nada("otra salida igual cerca de la suya, lejos de la entrada",[AVISO,con(ENTRA,{date:"2026-12-18T12:00:00.000Z"}),con(SALE,{date:"2026-12-19T12:00:00.000Z"}),con(SALE,{id:uuid(7)})]);
  nada("otro abono igual cerca de la entrada, lejos de la salida",[AVISO,con(ENTRA,{date:"2026-12-21T12:00:00.000Z"}),SALE,con(ENTRA,{id:uuid(7),date:"2026-12-18T12:00:00.000Z"})]);
  nada("ese importe también se movió en otro banco",[AVISO,ENTRA,SALE,fila(9,"2026-12-21",X,"Movimiento","otros",{ent:"caixabank"})]);
  nada("o en un banco que no es de gasto diario",[AVISO,ENTRA,SALE],{bankTx:[{id:"b1",ent:"sabadell",date:"2026-12-21",amount:X,merchant:"Transferencia"}]});
  nada("un céntimo de diferencia",[AVISO,ENTRA,con(SALE,{amount:X+0.01})]);
  nada("a dos días",[AVISO,con(ENTRA,{date:"2026-12-20T12:00:00.000Z"}),SALE]);
  nada("otro banco",[con(AVISO,{ent:"revolut"}),con(ENTRA,{ent:"revolut"}),con(SALE,{ent:"revolut"})],{accounts:[{id:"rv",ent:"revolut",value:1,rewardInv:"f1"}]});
  nada("dinero que viene de un banco tuyo y sigue a otro",[AVISO,ENTRA,SALE],{bankTx:[{id:"b1",ent:"sabadell",date:"2026-12-23",amount:-X,merchant:"Transferencia"}]});
  nada("una salida en cada banco",[AVISO,ENTRA,con(SALE,{ent:"caixabank"})]);
  nada("sin inversión elegida en Trade Republic",[AVISO,ENTRA,SALE],{accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900}]});
  nada("el aporte fijo del mes",[AVISO,ENTRA,SALE],{accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900,rewardInv:"f1",monthlyInvest:X}]});
  nada("un cobro que Plan espera",[AVISO,ENTRA,SALE],{flows:[{id:"f",kind:"income",name:"Cobro",amount:X,to:"trade_republic",day:22}]});
  nada("un recibo que Plan espera",[AVISO,ENTRA,SALE],{fixed:[{id:"r",name:"Musica",amount:X}]});
  nada("una cuota que Plan espera",[AVISO,ENTRA,SALE],{debts:[{id:"d",name:"Deuda",monthly:X,balance:50}]});
  nada("un gasto previsto",[AVISO,ENTRA,SALE],{oneoffs:[{id:"o",name:"Regalo",amount:X}]});
  nada("desde 200 € ni se pregunta",[AVISO,con(ENTRA,{amount:-200}),con(SALE,{amount:200})]);
  nada("pendiente en el banco",[AVISO,con(ENTRA,{status:"PDNG"}),SALE]);
  nada("apuntada a mano",[AVISO,con(ENTRA,{source:"manual"}),SALE]);
  nada("del histórico importado",[AVISO,ENTRA,con(SALE,{source:"ob-hist"})]);
  nada("en otra moneda",[AVISO,con(ENTRA,{cur:"USD"}),SALE]);
  nada("salida en una categoría de verdad",[AVISO,ENTRA,con(SALE,{category:"super"})]);
  nada("antes de diciembre de 2026: los meses cerrados se quedan como estaban",[con(AVISO,{date:"2026-11-29T12:00:00.000Z"}),con(ENTRA,{date:"2026-11-30T12:00:00.000Z"}),con(SALE,{date:"2026-12-01T12:00:00.000Z"})]);
  caso("una de las dos borrada: ni se pregunta ni se aparta, y la que queda ya no se llama dividendo",()=>{
    const s=estado([AVISO,ENTRA,SALE]); s.deleted=[c.keyOfExpense(s.expenses[2])];
    ni(s);
    const t=dicho(c,estado([AVISO,ENTRA,SALE])); t.deleted=[c.keyOfExpense(t.expenses[2])]; assert.deepEqual(par(t),[]);
  });

  caso("decir que es un dividendo, por cualquiera de las dos: van las dos, no compra nada y la nube lo recibe",()=>{
    for(const n of [1,2]){
      const a=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()]));
      a.setCat(n,"inversion");
      assert.deepEqual(par(a.state),LOS_DOS); assert.deepEqual(mes(a.state),LIMPIO); assert.deepEqual(pide(a.state),[]);
      assert.deepEqual(copia(a.state.investments),estado([]).investments); assert.equal("investInvId" in a.fila(2),false);
      assert.deepEqual(a.nube.slice().sort(),[[uuid(1),"inversion"],[uuid(2),"inversion"]]);
      assert.ok(a.fila(1).catStale&&a.fila(2).catStale,"las dos aguantan hasta que la nube lo tenga");
      assert.deepEqual(mes(sinc(nube(a.state))),LIMPIO);
    }
  });
  caso("«no es un dividendo» por cualquiera de las dos: vuelven a contar y no rebota",()=>{
    for(const n of [1,2]){
      const a=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()])); a.setCat(1,"inversion"); a.no(n);
      const ve=s=>{ assert.deepEqual(par(s),[]); assert.deepEqual(pide(s),[],"ya contestó"); assert.deepEqual(mes(s),CON); };
      ve(a.state); ve(sinc(a.state)); ve(sinc(nube(a.state)));
      assert.deepEqual([a.fila(1).category,a.fila(2).category],["ingreso","otros"]);
      assert.deepEqual(a.nube.slice(2).sort(),[[uuid(1),"ingreso"],[uuid(2),"otros"]]);
      assert.deepEqual(copia(a.state.investments),estado([]).investments);
      // Un móvil sin actualizar pasa la salida a Inversión cada vez que sincroniza: aquí vuelve sola.
      const v=nube(a.state); v.expenses.find(e=>e.id===uuid(2)).category="inversion";
      const r=c.reconcileObDupes(v); assert.deepEqual(copia(r.recat.map(x=>[x.expense.id,x.cat])),[[uuid(2),"otros"]]); ve(r.state);
      // También con el mes ya cerrado: su «no» no tiene fecha.
      c.__ahora=Date.parse("2027-01-10T12:00:00Z");
      try{ assert.deepEqual(copia(c.reconcileObDupes(v).recat.map(x=>[x.expense.id,x.cat])),[[uuid(2),"otros"]]); }finally{ c.__ahora=AHORA; }
      // Si lo piensa mejor, volver a Inversión levanta el «no» de las dos y tampoco compra.
      a.setCat(n,"inversion"); assert.deepEqual(par(a.state),LOS_DOS); assert.deepEqual(copia(c.reconcileObDupes(nube(a.state)).recat),[]);
      assert.deepEqual(copia(a.state.investments),estado([]).investments);
    }
    const z=pantalla(c,dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); z.no(1);
    assert.deepEqual(par(sinc(nube(z.state))),[],"en céntimos el «no» también manda");
  });
  caso("aunque no se pregunte porque Plan espera ese importe, marcar la salida lleva la entrada y no compra nada",()=>{
    const a=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()],{fixed:[{id:"r",name:"Musica",amount:G25}]}));
    assert.deepEqual(pide(a.state),[]); a.setCat(2,"inversion");
    assert.deepEqual(par(a.state),LOS_DOS); assert.deepEqual(copia(a.state.investments),estado([]).investments);
  });
  caso("tras el «no», si él ya puso la salida en otra categoría, volver a Inversión la entrada no se la quita",()=>{
    const a=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()])); a.setCat(1,"inversion"); a.no(1); a.setCat(2,"super"); a.setCat(1,"inversion");
    assert.equal(a.fila(2).category,"super"); assert.equal(mes(a.state).gastos,1510+2500);
  });
  caso("lo dicho no caduca aunque se acumulen cuatrocientos vetos de recibos",()=>{
    const s=dicho(c,estado([ENTRA,SALE])), k=copia(s.reciboNo); assert.equal(k.length,1); assert.equal(c.reciboNoEsAlias(k[0]),true);
    assert.ok(k[0].startsWith("traspasoNo|"),"un móvil sin actualizar tampoco la olvida");
  });
  caso("sin contestar, la media pareja que deja un móvil sin actualizar vuelve a contar entera",()=>{
    const s=sinc(estado([NOMINA,CAFE,AVISO,entra25(),sale25({category:"inversion"})]));
    assert.deepEqual(mes(s),CON); assert.deepEqual(pide(s),LOS_DOS);
    const suyo=estado([AVISO,entra25(),sale25({category:"inversion",catAckAt:123})]);
    assert.deepEqual(copia(c.reconcileObDupes(suyo).recat),[],"si la puso él, se queda");
  });
  caso("si dijo que sí y un móvil sin actualizar devuelve una a contar, la sincronización no deshace la otra y se vuelve a preguntar",()=>{
    const v=nube(dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); v.expenses.find(e=>e.id===uuid(1)).category="ingreso";
    assert.deepEqual(copia(c.reconcileObDupes(v).recat),[]); assert.deepEqual(pide(v),LOS_DOS); assert.deepEqual(par(dicho(c,v,2)),LOS_DOS);
  });
  caso("con la entrada en otra categoría suya, la salida que está en Inversión no se toca",()=>assert.deepEqual(copia(c.reconcileObDupes(estado([con(ENTRA,{category:"ropa"}),con(SALE,{category:"inversion"})])).recat),[]));
  caso("si ya dijo que una de las dos no es un traspaso suyo, no se le pregunta",()=>{ const s=estado([ENTRA,SALE]); Object.assign(s,c.traspasoPropioNoPon(s,s.expenses[0],AHORA)); ni(s); });
  caso("cambiar él la categoría de una devuelve la otra, y la sincronización no se la quita",()=>{
    for(const [n,a1,cats] of [[2,"super",["ingreso","super"]],[1,"ropa",["ropa","otros"]]]){
      const a=pantalla(c,dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); a.setCat(n,a1);
      for(const s of [a.state,sinc(a.state),sinc(nube(a.state))]){ assert.deepEqual([cat(s,1),cat(s,2)],cats); assert.deepEqual(par(s),[]); }
    }
    // Igual con la salida de un cashback a varios días, que no se da por dividendo.
    const k=pantalla(c,estado([con(ENTRA,{date:"2026-12-16T12:00:00.000Z"}),con(SALE,{category:"inversion"})]));
    k.setCat(2,"otros");
    assert.equal(c.reconcileObDupes(nube(k.state)).recat.length,0);
  });
  return fallos;
}

const conPantalla=(cambiar)=>{ const c=cargar(cambiar), g=source("src/modules/04-tab-gastos.js"); c.__gastos=cambiar?cambiar("04-tab-gastos.js",g):g; return c; };
const buena=conPantalla();
for(const f of ["dividendoReinvertido","dividendoPosible"]) if(typeof buena[f]!=="function") buena[f]=()=>null;   // para verla en rojo con el código de antes
assert.deepEqual(suite(buena),[],"la suite pasa sobre el código real");

// LA MISMA CIFRA CON LA APP CERRADA: las dos filas ya son neutras en la nube.
{
  const presupuesto=edge("supabase/functions/_shared/presupuesto.ts"), widget=edge("supabase/functions/ingest/widget.ts",presupuesto);
  const nube=f=>({id:f.id,importe:f.amount,cat:f.category,source:f.source+":"+f.ent,fecha:f.date,comercio:f.merchant,ingest_event_id:null});
  {
    const s=dicho(buena,estado([NOMINA,CAFE,AVISO,ENTRA,SALE])), stats=buena.dashboardBudgetStats(s);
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
  [B,"DIVIDENDO_DUDA_DIAS=3,","DIVIDENDO_DUDA_DIAS=0,"],
  [B,"||!(Math.abs(a.amount)<DIVIDENDO_TOPE)||","||"],
  [B,"&&(dias===0||dias===1);","&&dias<=1;"],
  [B,"&&(dias===0||dias===1);","&&dias>=0&&dias<=3;"],
  [B,"concat((s.bankTx||[]).filter(function(x){ return x&&x.ent!==\"trade_republic\"&&igual(x); }))","concat([])"],
  [B,"cuentas.some(function(c){ return c.monthlyInvest>0&&Math.abs(importe-c.monthlyInvest)<0.01; })||",""],
  [B,"||dividendoEsperadoEnPlan(s,importe)) return null;",") return null;"],
  [B,"x=Number(x); return x>0&&recAmtClose(x,importe);","return recAmtClose(Number(x),importe);"],
  [B,"a.ent===\"trade_republic\"&&a.rewardInv; }), importe","a.ent===\"trade_republic\"; }), importe"],
  [B,"x.investInvId||x.ownTransferRejected||x.catAckAt!=null||","x.ownTransferRejected||"],
  [B,"||x.catAckAt!=null||incomeOwnTransferPending(x)) return false;","||x.catAckAt!=null) return false;"],
  [B,"||subOf(x,s)) return false;\n  return !recibo",") return false;\n  return !recibo"],
  [B,"||String(x.concept||\"\").trim()||String(x.note||\"\").trim()) return false;\n  if(!(x.amount<0?",") return false;\n  if(!(x.amount<0?"],
  [B,"if(g.category===\"otros\" && !g.catStale && !vetada) recat","if(g.category!==\"inversion\") recat"],
  [B,"if(!a.every(function(x){ return filas.indexOf(x)>=0&&dividendoFilaApta(s,x); })) return null;",""],
  [B,"mia.length!==otra.length||",""],
  [B,"a.length===1?cerca(o).length!==1:","a.length===1?false:"],
  [B,"a.some(function(x){ return diaCivilDe(x)!==diaCivilDe(e); })","false"],
  [B,"  return !reciboVetado(s,TRASPASO_NO,traspasoPropioClave(x));\n}\n// Lo que Plan","  return true;\n}\n// Lo que Plan"],
  [B,"const DIVIDENDO_PAR=TRASPASO_NO+\"|dividendo|\"","const DIVIDENDO_PAR=\"dividendo|\""],
  [B,"porId.get(q[0])||porId.get(q[1])||null","porId.get(q[0])||null"],
  [B,"[div.par,div.medio].forEach(function(m){ m.forEach(function(o){ usadoTwin[o.id]=1; }); });",""],
  [B,"cat:contar(e), firme:true }","cat:contar(e) }"],
  [B,"(f[1-i]||borrada(v[1-i]))","f[1-i]"],
  [B,"if(entran.length||borrada){","if(false){"],
  [B,"    if(!si.has(k)){ if(casan","    if(!si.has(k)){ if(false&&casan"],
  [B,"div.no.has(String(g.id))||g.catAckAt==null","g.catAckAt==null"],
  [B,"g.catAckAt==null&&String(g.date).slice(0,7)===madridYmdParts(Date.now()).ym)","g.catAckAt==null)"],
  [B,"entran.some(function(e){ return e.category===\"ingreso\"&&esGemeloCashback(e,g); })","true"],
  [G,"let otraPata=dividendoReinvertido(ex,s)||(","let otraPata=("],
  [G,"dividendoPosible(ex,s)||dividendoDescartado(ex,s):media","dividendoDescartado(ex,s):media"],
  [G,"if(tw&&dividendoCasan(tw,ex)) otraPata=tw; else twinId","twinId"],
  [G,"(esAviso || e.amount<0 || otraPata)","(esAviso || e.amount<0)"],
  [G,"      if(otraPata) subeCat(otraPata,otraCat);\n",""],
  [G,"      if(media) next.expenses=dividendoMueve(next.expenses,media.id,\"inversion\",vuelve);\n",""],
  [G,"      if(pending.media) next.expenses=dividendoMueve(expenses,pending.media.id,pending.vuelve,\"inversion\");\n",""],
  [G,"    if(media) subeCat(media,vuelve);\n",""],
  [G,"otraPata?[ex,otraPata]:[ex],aInv&&!!otraPata)","otraPata?[ex,otraPata]:[ex],false)"],
  ["17-plan-reparto.js","    if(dividendoReinvertido(e,state)) return;\n",""],
  [G,"||dividendoDescartado(ex,s)",""],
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
