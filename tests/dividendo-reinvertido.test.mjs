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
    +"deshaz:function(){const state=leer();"+corta("  const undoLastDelete=function(","  /* Posible repetido OB")+"undoLastDelete();},"
    +"fecha:function(ex,dia){const state=leer(),editExp={merchant:ex.merchant,amount:String(Math.abs(ex.amount)),income:ex.amount<0,date:dia},setEditExp=function(){},editCola={current:{pend:[]}},subeEdicionesDeGasto=function(){};"+corta("  const saveEdit=function(","\n  };\n")+"\n  };\nsaveEdit(ex);}};})",c)(
    ()=>a.state,u=>{ a.state=u(a.state); },()=>assert.fail("no es una retirada"));
  a.fila=n=>a.state.expenses.find(e=>e.id===uuid(n));
  a.setCat=(n,cat)=>f.setCat(a.fila(n),cat); a.div=n=>f.setCat(a.fila(n),"inversion",true); a.setSub=(n,sub)=>f.setSub(a.fila(n),sub); a.no=n=>f.no(a.fila(n));
  a.borra=n=>f.borra(a.fila(n)); a.deshaz=()=>f.deshaz(); a.fecha=(n,dia)=>f.fecha(a.fila(n),dia);
  a.enlaza=n=>{ const s=c.linkFixedPayment(a.state,uuid(n),"r",2026,12,22); a.state=c.marcarCargosEnlazados(s,2026,12,22,uuid(n)).state; };
  return a;
}
// Lo que queda cuando la persona pulsa, en la ficha de la fila `n`, que es un dividendo.
const dicho=(c,s,n)=>{ const a=pantalla(c,s); a.div(n||1); return a.state; };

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
      const a=pantalla(c,s()); a.div(n);
      assert.deepEqual(par(a.state),LOS_DOS); assert.deepEqual(pide(a.state),[uuid(7),uuid(8)]); assert.deepEqual(mes(sinc(nube(a.state))),{gastos:47,ingresos:150047,neto:150000});
      a.div(m);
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
    const a=pantalla(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE])); a.div(1); const si=copia(a.state);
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
  /* UNA SOLA LÍNEA, CON EL VALOR QUE ÉL ESCRIBIÓ (23/12/2026). Solo se pinta distinto. */
  const linea=s=>s.expenses.filter(e=>c.dividendoLineas(s).has(e.id)).map(e=>e.id).sort();
  const INV={category:"inversion"}, ACME=con(ENTRA,{merchant:"Dividendos de acme",obName:"Movimiento",category:"inversion"}), COMPRA=con(SALE,INV);
  const titulo=(s,n)=>c.gxFilaInfo(s.expenses.find(e=>e.id===uuid(n)),s,"es").titulo, otraFila=(n,f,x)=>con(f,Object.assign({id:uuid(n)},x||{}));
  caso("las dos en Inversión y la entrada con el nombre del valor: una línea que dice cuál, sin tocar nada",()=>{
    const s=estado([ACME,COMPRA]), antes=JSON.stringify(s);
    assert.deepEqual(linea(s),LOS_DOS);
    for(const n of [1,2]) assert.equal(titulo(s,n),"Dividendo de Acme, reinvertido");
    // La que no se repite es la compra; la entrada se ve siempre.
    assert.deepEqual([1,2].map(n=>c.gxFilaInfo(s.expenses[n-1],s,"es").conEntra),[null,uuid(1)]);
    assert.equal(JSON.stringify(s),antes); assert.deepEqual(par(s),[]);
    assert.deepEqual(linea(estado([ACME,con(COMPRA,{date:"2026-12-23T12:00:00.000Z"})])),LOS_DOS);
  });
  caso("dicho en la ficha y renombrada después: la misma línea",()=>{
    const s=dicho(c,estado([ENTRA,SALE])); s.expenses.find(e=>e.id===uuid(1)).merchant="Dividendo de Acme reinvertido"; s.expenses=s.expenses.slice();
    assert.deepEqual(par(s),LOS_DOS); assert.equal(titulo(s,1),"Dividendo de Acme, reinvertido"); assert.equal(titulo(s,2),"Dividendo de Acme, reinvertido");
  });
  caso("sin el valor no se inventa, y un nombre suyo que no es de dividendo manda",()=>{
    for(const [nombre,visto] of [["Dividendo reinvertido",null],["Dividendo mensual",null],["Dividendos",null]]) assert.equal(titulo(estado([con(ACME,{merchant:nombre}),COMPRA]),1),visto,nombre);
    assert.equal(titulo(estado([con(ACME,{merchant:"Dividendos"}),COMPRA]),2),"Dividendo reinvertido");
    assert.deepEqual(linea(estado([con(ACME,{merchant:"Lo de Acme"}),COMPRA])),[]);
    assert.deepEqual(linea(estado([con(ACME,{merchant:"Movimiento"}),COMPRA])),[]);
  });
  caso("lo que no cuadra se queda en dos filas",()=>{
    const no=(nombre,filas,mas)=>assert.deepEqual(linea(estado(filas,mas)),[],nombre);
    no("importes distintos",[ACME,con(COMPRA,{amount:X+0.01})]);
    no("sin la entrada",[COMPRA]); no("sin la salida",[ACME]);
    no("la salida, antes",[ACME,con(COMPRA,{date:"2026-12-21T12:00:00.000Z"})]);
    no("a dos días",[con(ACME,{date:"2026-12-20T12:00:00.000Z"}),COMPRA]);
    no("la salida no está en Inversión",[ACME,SALE]); no("la entrada sigue de ingreso",[con(ACME,{category:"ingreso"}),COMPRA]);
    no("la salida es de otro comercio",[ACME,con(COMPRA,{merchant:"Acme Corp"})]);
    no("la salida lleva nota",[ACME,con(COMPRA,{note:"Compra de otra cosa"})]);
    no("con ella la app compró fondo",[ACME,con(COMPRA,{investInvId:"f1",investShares:0.0047})]);
    no("otra salida igual",[ACME,COMPRA,otraFila(6,COMPRA)]); no("otra salida igual al otro día",[ACME,COMPRA,otraFila(6,COMPRA,{date:"2026-12-24T12:00:00.000Z"})]);
    no("otra salida igual cerca de la compra",[ACME,con(COMPRA,{date:"2026-12-23T12:00:00.000Z"}),otraFila(6,COMPRA,{date:"2026-12-26T12:00:00.000Z"})]);
    no("dos dividendos y sus compras, al otro día",[ACME,otraFila(6,ACME,{merchant:"Dividendos de beta"}),...[2,7].map(n=>otraFila(n,COMPRA,{date:"2026-12-23T12:00:00.000Z"}))]);
    no("otra entrada igual sin nombre",[ACME,COMPRA,otraFila(6,ENTRA)]);
    no("dos cuentas",[con(ACME,{obAcc:"a"}),con(COMPRA,{obAcc:"b"})]); no("de una no se sabe la cuenta",[con(ACME,{obAcc:"a"}),COMPRA]);
    no("la salida es el cargo de un aviso de recompensa",[con(AVISO,{amount:X,merchant:"Saveback",obName:"Saveback",category:"inversion",date:"2026-12-22T12:00:00.000Z"}),ACME,COMPRA]);
    no("borrada",[ACME,COMPRA],{deleted:[c.expenseDeletionKey(COMPRA)]});
    // Un pago de tarjeta del mismo importe no es otra candidata: tiene su comercio.
    assert.deepEqual(linea(estado([ACME,COMPRA,otraFila(6,CAFE,{amount:X,date:"2026-12-22T12:00:00.000Z"})])),LOS_DOS);
  });
  caso("dos dividendos iguales el mismo día: cada uno su línea, sin cruzarse ni sobrar",()=>{
    const s=estado([ACME,COMPRA,otraFila(6,ACME,{merchant:"Dividendos de beta"}),otraFila(7,COMPRA)]), l=c.dividendoLineas(s);
    assert.equal(l.size,4); assert.equal(new Set(s.expenses.filter(e=>e.amount>0).map(e=>l.get(e.id).entra.id)).size,2);
    assert.equal(titulo(s,1),"Dividendo de Acme, reinvertido"); assert.equal(titulo(s,6),"Dividendo de Beta, reinvertido");
    const r=estado(s.expenses.slice().reverse()); for(const e of s.expenses) assert.equal(c.dividendoLineas(r).get(e.id).entra.id,l.get(e.id).entra.id);
  });
  caso("si dijo que no es un dividendo, dos filas",()=>{
    const a=pantalla(c,dicho(c,estado([ENTRA,SALE]))); a.no(1);
    a.state=Object.assign({},a.state,{expenses:a.state.expenses.map(e=>con(e,e.amount<0?{category:"inversion",merchant:"Dividendos de acme"}:INV))});
    assert.deepEqual(linea(a.state),[]);
  });
  caso("la compra sin destino conocido no toma el nombre del fondo; el plan y lo que compró la app, sí",()=>{
    const plan={accounts:[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900,rewardInv:"f1",monthlyInvest:150}]};
    const s=estado([con(COMPRA,{amount:50}),otraFila(6,COMPRA,{amount:150}),otraFila(7,COMPRA,{amount:50,investInvId:"f1"}),otraFila(8,COMPRA,{amount:-150}),otraFila(9,COMPRA,{amount:20,merchant:"Compra de Acme"})],plan);
    const l=n=>c.gxFilaInfo(s.expenses.find(e=>e.id===uuid(n)),s,"es");
    assert.equal(l(2).recibo,"Inversión en Trade Republic"); assert.equal(l(2).titulo,"Inversión en Trade Republic");
    assert.equal(l(6).recibo,"Inversión: Fondo ficticio"); assert.equal(l(6).titulo,null);
    assert.equal(l(7).recibo,"Inversión: Fondo ficticio");
    assert.equal(c.inversionEtiqueta(s,s.expenses[3]),"Inversión en Trade Republic");
    assert.equal(l(9).recibo,"Inversión en Trade Republic"); assert.equal(l(9).titulo,null);
    s.accounts=copia(plan.accounts); s.accounts[0].monthlyInvestTo="f2"; s.investments=s.investments.concat([{id:"f2",ent:"trade_republic",name:"Otro fondo",cur:"EUR",shares:1,value:1,cost:1}]);
    assert.equal(c.inversionEtiqueta(s,s.expenses[1]),"Inversión: Otro fondo");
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
      a.div(n);
      assert.deepEqual(par(a.state),LOS_DOS); assert.deepEqual(mes(a.state),LIMPIO); assert.deepEqual(pide(a.state),[]);
      assert.deepEqual(copia(a.state.investments),estado([]).investments); assert.equal("investInvId" in a.fila(2),false);
      assert.deepEqual(a.nube.slice().sort(),[[uuid(1),"inversion"],[uuid(2),"inversion"]]);
      assert.ok(a.fila(1).catStale&&a.fila(2).catStale,"las dos aguantan hasta que la nube lo tenga");
      assert.deepEqual(mes(sinc(nube(a.state))),LIMPIO);
    }
  });
  caso("«no es un dividendo» por cualquiera de las dos: vuelven a contar y no rebota",()=>{
    for(const n of [1,2]){
      const a=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()])); a.div(1); a.no(n);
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
      // Si lo piensa mejor, el mismo botón levanta el «no» de las dos y tampoco compra.
      a.div(n); assert.deepEqual(par(a.state),LOS_DOS); assert.deepEqual(copia(c.reconcileObDupes(nube(a.state)).recat),[]);
      assert.deepEqual(copia(a.state.investments),estado([]).investments);
    }
    const z=pantalla(c,dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); z.no(1);
    assert.deepEqual(par(sinc(nube(z.state))),[],"en céntimos el «no» también manda");
  });
  caso("Inversión elegida en la lista de categorías mueve esa fila y ninguna otra: ni es un dividendo ni compra",()=>{
    for(const cambios of [{},{fixed:[{id:"r",name:"Musica",amount:G25}]}]) for(const n of [1,2]){
      const a=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()],cambios)); a.setCat(n,"inversion");
      for(const s of [a.state,sinc(a.state),sinc(nube(a.state))]){
        assert.deepEqual(par(s),[]); assert.deepEqual(pide(s),[]); assert.deepEqual([cat(s,1),cat(s,2)],n===1?["inversion","otros"]:["ingreso","inversion"]);
        assert.deepEqual(copia(s.investments),estado([]).investments); assert.equal("investInvId" in s.expenses.find(e=>e.id===uuid(2)),false);
      }
      assert.deepEqual(a.nube,[[uuid(n),"inversion"]]);
      a.setCat(n,n===1?"ingreso":"otros"); assert.deepEqual(mes(sinc(nube(a.state))).neto,148490); assert.deepEqual([cat(a.state,1),cat(a.state,2)],["ingreso","otros"]);
    }
  });
  caso("una salida que es de un recibo nunca es un dividendo: ni con el botón, ni pasándola luego a Inversión",()=>{
    const luz=x=>({fixed:[Object.assign({id:"r",day:22,freq:"mes",account:"trade_republic",name:"Luz Ejemplo",amount:G25},x)]});
    const a=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()],luz())); a.enlaza(2); assert.equal(a.fila(2).reciboId,"r");
    const ve=()=>{ for(const s of [a.state,sinc(a.state),sinc(nube(a.state))]){ assert.deepEqual(par(s),[]); assert.deepEqual(pide(s),[]); assert.equal(cat(s,1),"ingreso"); assert.equal(s.expenses.find(e=>e.id===uuid(2)).reciboId,"r"); assert.deepEqual(copia(s.investments),estado([]).investments); } };
    a.div(2); a.div(1); assert.equal(cat(a.state,2),"otros"); ve(); a.setCat(2,"inversion"); ve();
    // Y si después la suelta del recibo, sigue donde la puso, también en el otro móvil.
    const suelta=nube(a.state); delete suelta.expenses.find(e=>e.id===uuid(2)).reciboId; suelta.fixed=[]; assert.equal(cat(sinc(suelta),2),"inversion");
    // Y si el «sí» llega de otro móvil, manda el recibo; soltarla después no revive el «sí».
    const si=dicho(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()])), b=Object.assign(nube(si),luz()); b.expenses.find(e=>e.id===uuid(2)).reciboId="r";
    const t=sinc(b); assert.deepEqual([cat(t,1),cat(t,2)],["ingreso","otros"]); assert.deepEqual(par(t),[]);
    const u=copia(t); delete u.expenses.find(e=>e.id===uuid(2)).reciboId; u.fixed=[]; assert.deepEqual(par(sinc(u)),[]); assert.deepEqual(mes(sinc(u)),CON);
    // De un recibo compartido el banco cobra el total, no tu parte.
    ni(estado([AVISO,entra25(),sale25()],luz({amount:G25/2,bankAmount:G25})));
    ni(estado([AVISO,entra25(),sale25()],{oneoffs:[{id:"o",name:"Regalo",amount:5,bankAmount:G25}]}));
    ni(estado([AVISO,entra25(),sale25()],luz({amount:5,schedule:[{m:12,amt:G25}]})));   // el importe de ese mes
    // Pagado con ella aunque la marca de la fila aún no haya bajado y el recibo cueste otra cosa.
    const m=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()],luz({amount:60}))); m.enlaza(2); delete m.fila(2).reciboId; ni(m.state);
    // La que él enlazó y puso en Inversión no la devuelve la regla de los móviles sin actualizar.
    const w=estado([NOMINA,CAFE,AVISO,entra25(),sale25({category:"inversion",reciboId:"r"})],luz()); assert.deepEqual(copia(c.reconcileObDupes(w).recat),[]);
  });
  caso("lo dicho sin red en dos móviles: las dos filas acaban como lo último, con otros ids y aunque la nube traiga la categoría vieja",()=>{
    const s0=estado([NOMINA,CAFE,AVISO,ENTRA,SALE]), otros=copia(s0); otros.expenses.forEach(e=>{ if([1,2].includes(+e.id.slice(-6))) e.id="ffffffff"+e.id.slice(8); });
    const dice=(s,pasos)=>{ const a=pantalla(c,copia(s)); for(const [t,que] of pasos){ c.__ahora=AHORA+t*60000; const n=a.state.expenses.find(e=>e.amount===-X).id; a.fila=()=>a.state.expenses.find(e=>e.id===n); a[que](1); } c.__ahora=AHORA; return a.state; };
    for(const [pa,pb,queda] of [[[[5,"div"]],[[1,"div"],[3,"no"]],1],[[[1,"div"]],[[2,"div"],[3,"no"]],0],[[[1,"div"],[4,"no"]],[[6,"div"]],1],[[[3,"div"]],[[1,"div"],[3,"no"]],-1]]) for(const base of [s0,otros]) for(const gira of [0,1]) for(const vieja of [s0,null]){
      const A=dice(s0,pa), B=dice(base,pb), x=gira?B:A, y=gira?A:B, u=Object.assign(nube(vieja?x:y),copia(c.reciboNoUnion(x,y)));
      if(vieja) u.expenses.forEach(e=>{ if(e.amount===-X) e.category="ingreso"; });
      const t=sinc(u), k=t.expenses.filter(e=>Math.abs(e.amount)===X).map(e=>e.category);
      assert.deepEqual(k,queda===1?["inversion","inversion"]:["ingreso","otros"]); assert.equal(par(t).length,queda===1?2:0); assert.equal(pide(t).length,queda===-1?2:0,"a la misma hora, lo contrario: se vuelve a preguntar");
      assert.ok(t.expenses.filter(e=>Math.abs(e.amount)===X).every((e,i)=>e.category===u.expenses.filter(q=>Math.abs(q.amount)===X)[i].category||e.catStale),"firme hasta que la nube lo tenga");
    }
  });
  caso("cambiar la fecha no es decir nada nuevo: un «no» posterior del otro móvil sigue mandando",()=>{
    const a=dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE])), antes=a.expenses.find(e=>e.id===uuid(1)), nueva=con(antes,{date:"2026-12-21T12:00:00.000Z"});
    const movida=Object.assign({},a,{expenses:a.expenses.map(e=>e===antes?nueva:e)},c.dividendoFecha(a,antes,nueva));
    assert.deepEqual(par(movida),LOS_DOS); assert.equal(c.dividendoFecha(a,antes,con(antes,{note:"x"})),null); assert.equal(c.dividendoFecha(estado([CAFE]),CAFE,con(CAFE,{date:nueva.date})),null);
    const b=pantalla(c,copia(a)); c.__ahora=AHORA+60000; b.no(1); c.__ahora=AHORA+120000;
    const m=Object.assign({},nube(movida),c.reciboNoUnion(movida,b.state)); m.expenses.forEach(e=>{ if(e.id===uuid(1)) e.id=uuid(77); }); c.__ahora=AHORA;
    assert.deepEqual(par(m),[]); assert.deepEqual(mes(sinc(m)),{gastos:1557,ingresos:150047,neto:148490});
  });
  caso("tras el «no», si él ya puso la salida en otra categoría, el botón no se la quita",()=>{
    const a=pantalla(c,estado([NOMINA,CAFE,AVISO,entra25(),sale25()])); a.div(1); a.no(1); a.setCat(2,"super"); a.div(1);
    assert.equal(a.fila(2).category,"super"); assert.equal(a.fila(1).category,"ingreso"); assert.equal(mes(a.state).gastos,1510+2500);
  });
  caso("con la otra fila aún sin bajar no se toca la que está: ni vuelve a contar ni se pregunta",()=>{
    for(const n of [1,2]){ const v=nube(dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); v.expenses=v.expenses.filter(e=>e.id!==uuid(n)); assert.deepEqual(copia(c.reconcileObDupes(v).recat),[]); assert.deepEqual(pide(v),[]); }
  });
  /* La fila de un «sí» a la que le falta la otra es de esa pareja (revisión del 23/12/2026): el botón ofrecía otra, y al pulsarlo
     quedaba guardada. Se comparan los ids, no los totales: con el mismo importe cuadran aunque la pareja sea la que no es. */
  const quien=s=>s.expenses.map(e=>{ const o=c.dividendoReinvertido(e,s)||c.dividendoPosible(e,s)||c.dividendoDescartado(e,s); return o?+e.id.slice(-6)+(c.dividendoReinvertido(e,s)?"=":"?")+ +o.id.slice(-6):""; }).filter(Boolean).sort();
  const E3=x=>con(ENTRA,Object.assign({id:uuid(13),date:"2026-12-21T12:00:00.000Z"},x)), S4=x=>con(SALE,Object.assign({id:uuid(14),date:"2026-12-23T12:00:00.000Z"},x));
  // El otro móvil: sin la fila `n` y con `mas`, en sus categorías o en las viejas. Devuelve también la que falta.
  const aMedias=(s,n,mas,vieja)=>{ const v=nube(s), falta=v.expenses.find(e=>e.id===uuid(n)); v.expenses=v.expenses.filter(e=>e.id!==uuid(n)).concat(copia(mas)); if(vieja) v.expenses.forEach(e=>{ if(e.id===uuid(3-n)) e.category=e.amount<0?"ingreso":"otros"; }); return [v,falta]; };
  const llega=(v,falta,id)=>sinc(Object.assign({},v,{expenses:v.expenses.concat(id?con(falta,{id:id}):falta)}));
  caso("la fila de un «sí» a la que le falta la otra no se ofrece con ninguna, ni al revés, y al llegar es la pareja que dijo",()=>{
    const si=dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]));
    for(const [n,mas] of [[1,[E3()]],[2,[S4()]]]) for(const vieja of [0,1]) for(const via of [s=>s,copia,s=>Object.assign(c.slimForCloud(s),{expenses:s.expenses,bankTx:[]})]) for(const id of [null,"ffffffff"+uuid(n).slice(8)]){
      const [v0,falta]=aMedias(si,n,mas,vieja), v=via(sinc(v0)); assert.deepEqual(quien(v),[]); assert.deepEqual(copia(c.reconcileObDupes(v0).recat),[]);
      const a=pantalla(c,v); for(const k of [3-n,n===1?13:14]) a.div(k);
      assert.deepEqual(copia(a.state.reciboNo),copia(si.reciboNo),"pulsar no guarda otra pareja"); assert.deepEqual(quien(llega(a.state,falta,id)),["1=2","2=1"]);
    }
    // Aunque sobren filas iguales ese mismo día.
    const hoy={date:SALE.date,obOrd:2}; assert.deepEqual(quien(aMedias(si,1,[E3(hoy),con(E3(hoy),{id:uuid(15),obOrd:3}),S4(hoy)],1)[0]),[]);
    // Las otras dos, si casan entre sí, se preguntan como si la que falta ya estuviera.
    const dia={date:"2026-12-20T12:00:00.000Z"}, [w,f]=aMedias(si,1,[E3(dia),S4(dia)]); assert.deepEqual(quien(w),["13?14","14?13"]); assert.deepEqual(quien(llega(w,f)),["13?14","14?13","1=2","2=1"]);
  });
  caso("también espera tras un «no», un deshacer o un cambio de fecha; si se borró de verdad, la otra queda libre",()=>{
    const di=(...pasos)=>{ const a=pantalla(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE])); pasos.forEach(([que,...x],i)=>{ c.__ahora=AHORA+i*60000; a[que](...x); }); c.__ahora=AHORA; return a.state; };
    const no=di(["div",1],["no",1]), [v,f]=aMedias(no,1,[E3()]); assert.deepEqual(quien(v),[]); assert.deepEqual([cat(sinc(v),2),cat(sinc(v),13)],["otros","ingreso"]); assert.deepEqual(quien(llega(v,f)),["1?2","2?1"]);
    assert.deepEqual(quien(aMedias(di(["div",1],["borra",1],["deshaz"]),1,[E3()],1)[0]),[]);
    const E32=E3({date:ENTRA.date,obOrd:2}), movida=di(["div",1],["fecha",1,"2026-12-21"]), [m,g]=aMedias(movida,1,[E32],1);
    assert.deepEqual(quien(m),[]); assert.deepEqual(quien(llega(m,g)),["1=2","2=1"]);
    // Ida y vuelta: manda el último día, venga como venga ordenada la lista.
    const vuelta=di(["div",1],["fecha",1,"2026-12-21"],["fecha",1,"2026-12-22"]); vuelta.reciboNo.reverse(); assert.deepEqual(quien(aMedias(vuelta,1,[E32],1)[0]),[]);
    for(const [borrada,otra] of [[di(["div",1],["borra",1]),E3()],[di(["div",1],["fecha",1,"2026-12-21"],["borra",1]),E32]]) assert.deepEqual(quien(sinc(aMedias(borrada,2,[SALE,otra])[0])),["13?2","2?13"]);
  });
  /* DOS DATOS CONOCIDOS Y DISTINTOS NUNCA SON LA MISMA FILA (revisión del 23/12/2026): borrar un apunte igual de otro banco soltaba
     la que esperaba y se guardaba con otra. Banco, cuenta y referencia, en la que falta, en la que llega y en la lápida. */
  const T1="TR-001", T2="TR-002", suya=(f,acc,ref,x)=>con(f,Object.assign(acc?{obAcc:acc}:{},ref?{extId:ref}:{},x));
  const EN=(x)=>suya(ENTRA,T1,"tr-1",x), SA=(x)=>suya(SALE,T1,"tr-2",x), E3T=x=>suya(E3(x),T1,"tr-3"), LIBRE=["13?2","2?13"], CASA=["1=2","2=1"];
  const guion=(filas,...pasos)=>{ const a=pantalla(c,estado([NOMINA,CAFE,AVISO].concat(filas))); pasos.forEach(([que,...x],i)=>{ c.__ahora=AHORA+i*60000; a[que](...x); }); c.__ahora=AHORA; return a.state; };
  const otra=(acc,ref,ent)=>suya(ENTRA,acc,ref,{id:uuid(6),ent:ent||"trade_republic"});
  caso("borrar una igual de otro banco, de otra cuenta o con otra referencia no suelta a la que espera; borrar la suya, sí",()=>{
    for(const [filas,o] of [[[EN(),SA()],otra("CX-009","cx-6","caixabank")],[[EN(),SA()],otra(T2,"tr-6")],[[EN(),SA()],otra(T2)],[[ENTRA,SALE],otra("CX-009","cx-6","caixabank")]]) for(const vieja of [0,1]){
      const [v,f]=aMedias(guion(filas.concat(o),["borra",6],["div",1]),1,[E3T()],vieja); v.expenses=v.expenses.filter(e=>e.id!==uuid(6)); assert.deepEqual(v.deleted.length,1);
      assert.deepEqual(quien(sinc(v)),[]); assert.deepEqual(quien(llega(sinc(v),f)),CASA);
    }
    for(const [en,sa] of [[EN(),SA()],[ENTRA,SALE],[suya(ENTRA,"","tr-1"),suya(SALE,"","tr-2")]]) for(const pasos of [[["div",1],["borra",1]],[["div",1],["fecha",1,"2026-12-20"],["borra",1]]]){
      const e3=con(E3(),{obAcc:sa.obAcc,extId:sa.extId&&"tr-3"}); assert.deepEqual(quien(sinc(aMedias(guion([en,sa],...pasos),1,[e3])[0])),LIBRE);
    }
  });
  caso("la lápida de un móvil viejo no dice la cuenta: vale si su rastro es de esta referencia, o si no hay nada que la contradiga",()=>{
    const pon=(filas,g)=>{ const s=guion(filas,["div",1]), k=c.keyOfExpense(filas[0]); return Object.assign({},s,{deleted:[k]},g?{gemelos:[Object.assign({aviso:"",banco:k,bankRefV:2,bankRefSign:-1},g)]}:{}); };
    const SIN=[suya(ENTRA,"","tr-1"),suya(SALE,"","tr-2")], e3=E3({extId:"tr-3"});
    for(const [filas,g,sale] of [[SIN,null,[]],[SIN,{ent:"caixabank",bankRef:"cx-6"},[]],[SIN,{ent:"trade_republic",bankRef:"tr-6"},[]],[SIN,{ent:"trade_republic",bankRef:"tr-1"},LIBRE],[[ENTRA,SALE],{ent:"caixabank",bankRef:"cx-6"},[]],[[ENTRA,SALE],null,LIBRE]]){
      const [v,f]=aMedias(pon(filas,g),1,[filas===SIN?e3:E3()]); assert.deepEqual(quien(v),sale,JSON.stringify(g));
      // Si llega y la app no la enseña por esa lápida, no se la espera más.
      assert.deepEqual(quien(Object.assign({},v,{expenses:v.expenses.concat(f)})),LIBRE);
    }
    // Con su cuenta en la lápida no hace falta rastro.
    { const [v]=aMedias(Object.assign(guion([EN(),SA()],["div",1]),{deleted:[c.expenseDeletionKey(EN())]}),1,[E3T()]); assert.deepEqual(quien(v),LIBRE); }
    // El rastro llega después que la lápida.
    const [v]=aMedias(pon(SIN),1,[e3]); assert.deepEqual(quien(v),[]); assert.deepEqual(quien(Object.assign({},v,{gemelos:pon(SIN,{ent:"trade_republic",bankRef:"tr-1"}).gemelos})),LIBRE);
  });
  caso("la que baja en su lugar no pasa por ella si es de otra cuenta o de otra referencia, ni si no consta; con otro id y otro día, su referencia la encuentra",()=>{
    const si=guion([EN(),SA()],["div",1]);
    for(const o of [otra(T2,"tr-6"),otra(T1,"tr-6"),otra(null,"tr-6"),otra()]){
      const [v,f]=aMedias(si,1,[o]), t=sinc(v); assert.deepEqual(quien(t),[]); assert.equal(cat(t,6),"ingreso"); assert.deepEqual(quien(llega(t,f)),CASA);
    }
    // Sin referencias, la cuenta basta para separarlas.
    { const [v,f]=aMedias(guion([suya(ENTRA,T1),suya(SALE,T1)],["div",1]),1,[otra(T2)]), t=sinc(v); assert.deepEqual(quien(t),[]); assert.deepEqual(quien(llega(t,f)),CASA); }
    // La que no consta tampoco se empareja con otra salida.
    assert.deepEqual(quien(aMedias(si,1,[otra(),SA({id:uuid(14),extId:"tr-4",obAcc:""})])[0]),[]);
    const [v,f]=aMedias(si,1,[]); assert.deepEqual(par(llega(v,Object.assign({},f,{obOrd:2,date:"2026-12-21T12:00:00.000Z"}),uuid(77))),[uuid(2),uuid(77)]);
    // Al día nuevo de la que falta hay borrada una de la otra cuenta.
    const m=guion([EN(),SA(),con(otra(T2,"tr-6"),{date:"2026-12-21T12:00:00.000Z"})],["borra",6],["div",1],["fecha",1,"2026-12-21"]), [w,g]=aMedias(m,1,[suya(E3({date:ENTRA.date,obOrd:2}),T1,"tr-3")]); w.expenses=w.expenses.filter(e=>e.id!==uuid(6));
    assert.deepEqual(quien(w),[]); assert.deepEqual(quien(llega(w,g)),CASA);
  });
  caso("entra en una cuenta y sale de otra: no es un dividendo, ni a mano; y dos iguales el mismo día, cada una con la de su cuenta",()=>{
    const cruz=[EN(),SA({obAcc:T2})]; assert.deepEqual(quien(estado(cruz)),[]);
    for(const l of [[EN(),SALE],[ENTRA,SA()]]) assert.deepEqual(quien(estado(l)),[]);
    const a=pantalla(c,estado([NOMINA,CAFE,AVISO].concat(cruz))); a.setCat(2,"inversion"); assert.equal(cat(a.state,1),"ingreso");
    assert.deepEqual(quien(estado([EN({obAcc:T2}),EN({id:uuid(13),extId:"tr-3",obOrd:2}),SA(),SA({id:uuid(14),extId:"tr-4",obAcc:T2,obOrd:2})])),["13?2","14?1","1?14","2?13"]);
    assert.deepEqual(quien(estado([EN(),EN({id:uuid(13),extId:"tr-3",obOrd:2}),SA(),SA({id:uuid(14),extId:"tr-4",obAcc:T2,obOrd:2})])),[]);
    const lejos=SA({obAcc:T2,date:"2026-12-24T12:00:00.000Z"}); assert.deepEqual(copia(c.reconcileObDupes(estado([EN(),lejos])).recat),[]); assert.equal(c.esGemeloCashback(EN(),lejos),false);
  });
  caso("la salida que está en Inversión solo vuelve a contar si se borró su entrada, no una igual de otro sitio ni una renombrada",()=>{
    const con1=sa=>(...d)=>copia(c.reconcileObDupes(Object.assign(estado([NOMINA,CAFE,AVISO,con(sa,{category:"inversion"})]),{deleted:d})).recat).length, v=con1(SA()), k=c.expenseDeletionKey;
    assert.equal(con1(SALE)(k(otra("CX-009","","caixabank"))),0);
    assert.equal(v(k(EN())),1); assert.equal(v(c.keyOfExpense(ENTRA)),1); assert.equal(v(k(otra("CX-009","","caixabank"))),0); assert.equal(v(k(otra(T2))),0); assert.equal(v(c.expenseRenameKey(EN())),0);
  });
  caso("un recibo pagado con otro cargo igual del extracto no es esta salida",()=>{
    const p=ref=>({fixed:[{id:"r",day:22,freq:"mes",account:"trade_republic",name:"Luz Ejemplo",amount:99,paymentProofs:{"2026-12":{kind:"book",bank:"trade_republic",key:"trade_republic|"+ref,identity:c.reciboNoIdentidad(SA())}}}]});
    assert.deepEqual(quien(estado([EN(),SA()],p("tr-9"))),["1?2","2?1"]); assert.deepEqual(quien(estado([EN(),SA()],p("tr-2"))),[]);
  });
  caso("la que no llega nunca no deja a la otra atrapada: cuenta donde está y elegir su categoría la suelta",()=>{
    const [v]=aMedias(dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE])),1,[E3()],1); assert.equal(mes(sinc(v)).gastos,1510+47);
    const a=pantalla(c,v); a.setCat(2,"otros"); assert.deepEqual(quien(a.state),["13?2","2?13"]);
    const b=pantalla(c,copia(v)); b.setCat(2,"super"); assert.equal(cat(sinc(b.state),2),"super");
  });
  caso("a la que espera a la otra no la mueve ninguna regla, ni compra, y enlazarla a un recibo sí quita el «sí»",()=>{
    const si=dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE])), lejos=S4({date:"2026-12-25T12:00:00.000Z"});
    assert.deepEqual(copia(c.reconcileObDupes(aMedias(si,2,[lejos],1)[0]).recat),[],"otra salida de días después no se la lleva");
    const k=pantalla(c,aMedias(si,2,[lejos],1)[0]); k.setCat(14,"inversion"); assert.equal(cat(k.state,1),"ingreso");
    const [v,f]=aMedias(si,1,[],1), a=pantalla(c,v); a.setCat(2,"inversion"); assert.deepEqual(copia(a.state.investments),estado([]).investments); assert.deepEqual(copia(a.state.reciboNo),copia(si.reciboNo)); assert.deepEqual(quien(llega(a.state,f)),["1=2","2=1"]);
    const [w,g]=aMedias(si,1,[],1); w.expenses.find(e=>e.id===uuid(2)).reciboId="r"; w.fixed=[{id:"r",day:22,freq:"mes",account:"trade_republic",name:"Luz Ejemplo",amount:X}];
    const u=sinc(w); delete u.expenses.find(e=>e.id===uuid(2)).reciboId; u.fixed=[]; const z=llega(u,g); assert.deepEqual(par(z),[]); assert.deepEqual([cat(z,1),cat(z,2)],["ingreso","otros"]);
  });
  caso("cambiarle la fecha en su ficha no deshace el dividendo, y el móvil con otros ids la sigue encontrando",()=>{
    const a=pantalla(c,dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))); a.fecha(1,"2026-12-21");
    const v=nube(a.state); v.expenses.forEach(e=>{ if(e.id===uuid(1)) e.id=uuid(77); });
    for(const t of [a.state,sinc(a.state)]) assert.deepEqual(par(t),LOS_DOS); assert.deepEqual(par(sinc(v)),[uuid(2),uuid(77)]); assert.equal(v.expenses.find(e=>e.id===uuid(77)).date.slice(0,10),"2026-12-21");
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
  caso("si dijo que sí y un móvil sin actualizar devuelve una a contar, la sincronización la vuelve a apartar",()=>{
    for(const n of [1,2]){
      const v=nube(dicho(c,estado([NOMINA,CAFE,AVISO,ENTRA,SALE]))), e=v.expenses.find(x=>x.id===uuid(n)); e.category=n===1?"ingreso":"otros"; e.catAckAt=123;
      const r=c.reconcileObDupes(v); assert.deepEqual(copia(r.recat.map(x=>[x.expense.id,x.cat])),[[uuid(n),"inversion"]]);
      const f=r.state.expenses.find(x=>x.id===uuid(n)); assert.ok(f.catStale); assert.equal("catAckAt" in f,false,"aún sin confirmar"); assert.deepEqual(par(r.state),LOS_DOS); assert.deepEqual(mes(r.state),LIMPIO);
    }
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
  [B,"||dividendoEsperadoEnPlan(s,e)) return null;",") return null;"],
  [B,"x=Number(x); return x>0&&recAmtClose(x,importe);","return recAmtClose(Number(x),importe);"],
  [B,"a.ent===\"trade_republic\"&&a.rewardInv; }), importe","a.ent===\"trade_republic\"; }), importe"],
  [B,"x.investInvId||x.ownTransferRejected||(dicha?","x.ownTransferRejected||(dicha?"],
  [B,":x.catAckAt!=null||incomeOwnTransferPending(x))) return false;",":x.catAckAt!=null)) return false;"],
  [B,":x.catAckAt!=null||incomeOwnTransferPending(x))) return false;",":incomeOwnTransferPending(x))) return false;"],
  [B,"||subOf(x,s)) return false;\n  return dicha",") return false;\n  return dicha"],
  [B,"||String(x.concept||\"\").trim()||String(x.note||\"\").trim()) return false;\n  if(!(x.amount<0?",") return false;\n  if(!(x.amount<0?"],
  [B,"if(g.category===\"otros\" && !g.catStale && !vetada) recat","if(g.category!==\"inversion\") recat"],
  [B,"if(!a.every(function(x){ return filas.indexOf(x)>=0&&apta(x); })) return null;",""],
  [B,"mia.length!==otra.length||",""],
  [B,"a.length===1?cerca(o).length!==1:","a.length===1?false:"],
  [B,"a.some(function(x){ return diaCivilDe(x)!==diaCivilDe(e); })","false"],
  [B,"  return dicha||!reciboVetado(","  return true||!reciboVetado("],
  [B,"const DIVIDENDO_PAR=TRASPASO_NO+\"|dividendo|\"","const DIVIDENDO_PAR=\"dividendo|\""],
  [B,"ref.length?ref:vale(q[1])","ref"],
  [B,"const ref=q[3]?vale(","const ref=false?vale("],
  // Banco, cuenta y referencia (23/12/2026).
  [B,"a[i]&&b[i]?a[i]===b[i]:","a[i]&&b[i]?true:"],
  [B,"a[i]||b[i]?null:undefined","undefined"],
  [B,"const pega=[2,3].map","const pega=[2,2].map"],
  [B,"const pega=[2,3].map","const pega=[3,3].map"],
  [B,"if(!del||!del[k]) return false;","if(!Object.keys(del||{}).some(function(d){ return d.slice(-20)===k.slice(-20); })) return false;"],
  [B,"obAcc:q[2],date:f[1]","date:f[1]"],
  [B,"return g.ent===f[0]&&(!q[3]||g.bankRef===q[3]); }):","return !q[3]||g.bankRef===q[3]; }):"],
  [B,"return g.ent===f[0]&&(!q[3]||g.bankRef===q[3]); }):","return g.ent===f[0]; }):"],
  [B,":!!q[2]||!q[3];",":true;"],
  [B,":!!q[2]||!q[3];",":!!q[2];"],
  [B,":!!q[2]||!q[3];",":!q[3];"],
  [B,"return ocultas.push(dividendoFila(x));","return;"],
  [B,",s&&s.gemelos], c=div","], c=div"],
  [B,"!==false) r.incierta.add(de(x));","===true) r.incierta.add(de(x));"],
  [B,"&&!reg.incierta.has(String(x.id))",""],
  [B,"!==\"trade_republic\"||dividendoOtraCuenta(a,b)) return false;","!==\"trade_republic\") return false;"],
  [B,"||dividendoOtraCuenta(entrada,salida)) return false;",") return false;"],
  [B,"||mia.some(function(x,i){ return cta(x)!==cta(otra[i]); })",""],
  [B,"(cta(x)<cta(y)?-1:cta(x)>cta(y)?1:0)||",""],
  [B,"&&!(q.kind===\"book\"&&q.key&&x.extId&&q.key!==q.bank+\"|\"+x.extId)",""],
  [B,"    if(k.indexOf(\"expense-rename|\")===0) return null;\n",""],
  [B,"ent:id[0], obAcc:id[1],","ent:id[0],"],
  [B,"ent:id[0], obAcc:id[1],","ent:\"trade_republic\", obAcc:id[1],"],
  [B,"m.forEach(function(o){ usadoTwin[o.id]=1; if(","m.forEach(function(o){ if("],
  [B,"recat.push({ expense:o, cat:\"inversion\", firme:true })","recat.push({ expense:o, cat:\"inversion\" })"],
  [B,"[div.par,div.medio].forEach(function(m){ m","[div.par].forEach(function(m){ m"],
  [B,"div.vuelven.forEach(function(e){ usadoTwin[e.id]=1; ","[].forEach(function(e){ "],
  [B,"cat:contar(e), firme:true }","cat:contar(e) }"],
  [B,"&&!d.filas[1-i]&&!borrada(d.v[1-i]);","&&!d.filas[1-i];"],
  [B,"r.espera.set(de(x),si); if(si) return; }","r.espera.set(de(x),si); }"],
  // La fila que espera a la otra (23/12/2026).
  [B,"else if(falta){","else if(falta&&si){"],
  [B,"if(falta&&si&&i===1&&dividendoEsDeRecibo(s,x)) r.deRecibo.push(d);\n      else if","if"],
  [B,"d.filas.filter(Boolean)","d.filas"],
  [B,"&&!reg.espera.has(String(x.id))",""],
  [B,"||reg.medio.has(k)||reg.espera.has(k)||","||reg.medio.has(k)||"],
  [B,"if(si) usadoTwin[id]=1; });","});"],
  [B,"    fechas.forEach(function(f){ if(f.v[0][0]===q[0]||f.v[0][1]===q[1]&&dividendoMisma(f.v[0],q)) q=f.v[1]; });\n",""],
  [B,"fechas.sort(function(a,b){ return a.at-b.at; }).forEach(","fechas.forEach("],
  [G,"&&!div.espera.has(String(e.id)); })","; })"],
  [G,"&&(enEspera||s.expenses","&&(false||s.expenses"],
  [G,"&&!enEspera&&(nombrada","&&(nombrada"],
  [B,"if(entran.length||borrada){","if(false){"],
    [B,"g.catAckAt==null&&String(g.date).slice(0,7)===madridYmdParts(Date.now()).ym)","g.catAckAt==null)"],
  [B,"entran.some(function(e){ return e.category===\"ingreso\"&&esGemeloCashback(e,g); })","true"],
  [G,"(esAviso || e.amount<0 || otraPata || isTarget&&gemela)","(esAviso || e.amount<0 || isTarget&&gemela)"],
  [G," || otraPata || isTarget&&gemela)"," || otraPata)"],
  [G,"if(aInv&&!junta&&!gemela){","if(aInv&&!junta){"],
  [G,"      if(otraPata) subeCat(otraPata,otraCat);\n",""],
  [G,"      if(media) next.expenses=dividendoMueve(next.expenses,media.id,\"inversion\",vuelve);\n",""],
  [G,"      if(pending.media) next.expenses=dividendoMueve(expenses,pending.media.id,pending.vuelve,\"inversion\");\n",""],
  [G,"    if(media) subeCat(media,vuelve);\n",""],
  ["17-plan-reparto.js","    if(dividendoReinvertido(e,state)) return;\n",""],
  // Lo dicho y su hora (23/12/2026).
  [B,"return b.at-a.at||(a.k<b.k?-1:1); }).forEach(function(d){","return a.at-b.at||(a.k<b.k?-1:1); }).forEach(function(d){"],
  [B,"hora=Math.max(hora,d.at+1); });","{} });"],
  [B,"r.duda.add(de(x));","{}"],
  [B,"if(que===\"fecha\") fechas.push({v:v,at:Number(at[k])||0}); else","if(que===\"fecha\"); else"],
  [B,"if(!dividendoEsDeRecibo(s,b)) return pon(","if(true) return pon("],
  [B,"      r.deRecibo.push(d);\n",""],
  [B,",\"no\")],true,d.at+1)",",\"no\")],true,d.at-1)"],
  [B,"return !reg.mano.has(String(x.id))&&","return "],
  [B,"||espera(f.bankAmount)",""],
  [B,"return f&&espera(fixedBancoIn(f,m,y));","return false;"],
  [B,"const libre=function(o){ return dividendoEsDeRecibo(s,e.amount>0?e:o)?null:o; }","const libre=function(o){ return o; }"],
  [B,"&&!reg.duda.has(String(x.id)); };","; };"],
  [B,"delete y.catAckAt; }",";}"],
  [B,"&&!g.investInvId&&!g.reciboId&&(borrada","&&!g.investInvId&&(borrada"],
  [G,"const junta=dividendo===true?dividendoPosible(fila,s)||dividendoDescartado(fila,s):null;","const junta=aInv?dividendoPosible(fila,s)||dividendoDescartado(fila,s):null;"],
  [G,"dividendoPosible(fila,s)||dividendoDescartado(fila,s):null;","dividendoPosible(fila,s):null;"],
  [G,"if(dividendo===true&&!junta) return s;\n","\n"],
  [G,"(nombrada||gemela)?\"mano\":null)","false?\"mano\":null)"],
  [G,":nombrada||conQuien?\"no\":null;",":null;"],
  [G,"(nombrada||gemela)?\"mano\":null)","(nombrada||gemela&&!fila.reciboId)?\"mano\":null)"],
  [G,"dividendoFecha(s,orig,upd)","null"],
  [G,"if((sinNombre?newCat!==\"inversion\":","if((false?newCat!==\"inversion\":"],
  // Una sola línea (23/12/2026).
  [B,"!x.investInvId&&!x.reciboId&&!x.debtId","!x.reciboId&&!x.debtId"],
  [B,"if(dicha(x)||x.category!==\"inversion\"||x.possibleDup","if(x.category!==\"inversion\"||x.possibleDup"],
  [B,"if(dicha(x)||x.category!==\"inversion\"||x.possibleDup","if(dicha(x)||x.possibleDup"],
  [B,"||!grupo.every(apta)) return;",") return;"],
  [B,"<=DIVIDENDO_DUDA_DIAS; }); };\n    const grupo","<=1; }); };\n    const grupo"],
  [B,"if(a.length!==b.length||a.some","if(a.some"],
  [B,"cta(x)!==cta(b[i])||!dividendoCasan(x,b[i])||","!dividendoCasan(x,b[i])||"],
  [B,"||!dividendoCasan(x,b[i])||cerca(b[i])","||cerca(b[i])"],
  [B,"||cerca(b[i]).length!==grupo.length",""],
  [B,"||a.length>1&&diaCivilDe(x)!==diaCivilDe(b[i])",""],
  [B,"\n      &&!String(x.concept||\"\").trim()&&!String(x.note||\"\").trim()","\n      "],
  [B,"&&!avisoRecompensaGemelo(s,x);\n  };\n  const filas",";\n  };\n  const filas"],
  [B,"!x.autoGemelo&&!expenseIsTombstoned(x,del)&&(","!x.autoGemelo&&("],
  [B,"if(sale.amount>0) pon(lista","if(false) pon(lista"],
  [G,"conEntra:linea&&linea.sale.id===e.id?String(linea.entra.id):null","conEntra:linea?String(linea.entra.id):null"],
  [G,"sinNombre||!!dividendoValor(nombre)","true"],
  ["01-i18n.js","const plan=acc.monthlyInvest>0&&Math.round(e.amount*100)===Math.round(acc.monthlyInvest*100)&&porId(","const plan=porId("],
  ["01-i18n.js","porId(acc.monthlyInvestTo||acc.rewardInv)","porId(acc.rewardInv)"],
];
const vivos=[];
for(const [file,de,a] of MUTANTES){
  if(!source("src/modules/"+file).includes(de)){ vivos.push("sin ancla: "+de.slice(0,60)); continue; }
  const m=conPantalla((f,s)=>f===file?s.replace(de,()=>a):s);
  if(!suite(m).length) vivos.push(de.slice(0,90)+" → "+a.slice(0,60));
}
assert.deepEqual(vivos,[],"mutantes vivos");
console.log("dividendo-reinvertido OK ("+MUTANTES.length+" mutantes cazados)");
