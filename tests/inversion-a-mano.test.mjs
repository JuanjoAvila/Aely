// MARCAR A MANO COMO INVERSIÓN NO COMPRA EL FONDO DEL PLAN (23/12/2026).
// 50 € de otra acción marcados a mano sumaban 50 € y media participación al fondo del plan de ahorro. Solo suma el
// cargo del plan (su banco y su importe, uno al mes), y al quitarlo se devuelve una vez y solo si consta que sigue ahí.
// Con el `setCat` de la pantalla y la fusión de móviles de la app. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json")), shell=source("src/shell.html");
const AHORA=Date.parse("2026-12-22T18:00:00Z"), H=3600e3, D=24*H;
// `cambiar` deja probar la versión anterior del `setCat` (el móvil sin actualizar) y los mutantes.
const cargar=cambiar=>{
  const src=order.map(f=>{ const s=source("src/modules/"+f); return cambiar?cambiar(f,s):s; }).join("\n");
  const c=loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>src));
  c.__src=src; c.__ahora=AHORA;
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[c.__ahora])); } static now(){ return c.__ahora; } };
  return c;
};
const entre=(s,a,b)=>{ const i=s.indexOf(a), j=s.indexOf(b,i+1); assert.ok(i>=0&&j>i,"sin ancla "+a); return s.slice(i,j); };
const copia=x=>JSON.parse(JSON.stringify(x));
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const fila=(n,dia,amount,merchant,extra)=>Object.assign({id:uuid(n),ent:"trade_republic",date:dia+"T12:00:00.000Z",amount,merchant,obName:merchant,category:"otros",source:"ob",status:"BOOK"},extra||{});
const PLAN=fila(1,"2026-12-16",50,"Movimiento");
const OTRA=fila(2,"2026-12-18",50,"Movimiento");
const ACCION=fila(3,"2026-12-17",80,"Movimiento");
const estado=(expenses,cambios)=>copia(Object.assign({
  accounts:[{id:"cx",ent:"caixabank",role:"nomina",value:1000,rewardInv:"f2"},{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900,rewardInv:"f1",monthlyInvest:50}],
  investments:[{id:"f1",ent:"trade_republic",name:"Fondo ficticio",cur:"EUR",shares:10,value:1000,cost:800},{id:"f2",ent:"caixabank",name:"Otro fondo",cur:"EUR",shares:4,value:400,cost:400}],
  fixed:[],debts:[],goals:[],oneoffs:[],flows:[],expenses,bankTx:[],deleted:[],assets:[],aportaciones:[],obAccounts:[],budget:500,
  _fixMovInvasion2:true,settings:{expenseBanks:["caixabank","trade_republic"],gTotalMode:"split"}
},cambios||{}));

function movil(c,state){
  const a={state};
  vm.runInContext("cloud.enabled=function(){return false;};",c);
  const set=vm.runInContext("(function(set){const showToast=null,withdrawalPending={current:{}},sourceActionBusy=function(){return false;},recognizeWithdrawal=function(){};"
    +entre(c.__src,"  const subeCat=","  const setCat=function(")+entre(c.__src,"  const setCat=function(","\n  };\n")+"\n  };\nreturn setCat;})",c)(u=>{ a.state=u(a.state); });
  a.fila=n=>a.state.expenses.find(e=>e.id===uuid(n));
  a.pon=(n,cat)=>{ set(a.fila(n),cat||"inversion"); return a; };
  a.quita=n=>a.pon(n,"otros");
  // Borrar con el `delExpense` de la pantalla: lápida y rastro sí, el fondo no se toca.
  a.borra=n=>{ vm.runInContext("(function(state,set){const undoTimerRef={current:null},undoDeleteRef={current:null},keyOfE=keyOfExpense,setUndoDelete=function(){},setTimeout=function(){return 1;},clearTimeout=function(){},subeCat=function(){},subirBorrado=function(){};"
    +entre(c.__src,"  const delExpense=function(","  const undoLastDelete=")+"return delExpense;})",c)(a.state,u=>{ a.state=u(a.state); })(a.fila(n)); return a; };
  return a;
}
const f1=s=>{ const i=s.investments.find(x=>x.id==="f1"); return [i.shares,i.value,i.cost]; };
const BASE=[10,1000,800], UNA=[10.5,1050,850];
const lee=(s,ms,cifras)=>copia(Object.assign({},s,{lastTrSync:ms,investments:s.investments.map(i=>i.id==="f1"?Object.assign({},i,{shares:cifras[0],value:cifras[1],cost:cifras[2]}):i)}));
// Lo que un móvil sin actualizar deja en una fila marcada por él: suma y no apunta en el libro.
const marcaVieja=(c,s,n)=>{
  const e=s.expenses.find(x=>x.id===uuid(n)), ib=c.applyInvestBuy(s,e.ent,e.amount);
  return copia(Object.assign({},ib.state,{expenses:s.expenses.map(x=>x===e?Object.assign({},e,{category:"inversion",investInvId:ib.invId,investShares:ib.shares,investCInv:ib.cInv,investAmountEur:ib.amountEur}):x)}));
};
// La nube lleva la categoría y la cartera, pero no los `invest*` de la fila.
const otroMovil=s=>copia(Object.assign({},s,{expenses:s.expenses.map(e=>{ const x=Object.assign({},e); ["investInvId","investShares","investCInv","investAmountEur","investLibro"].forEach(k=>{ delete x[k]; }); return x; })}));
// El cargo como lo da el banco (cuenta y referencia), y otro móvil en frío: lo que sube este y lo que lee aquel.
const con=(e,ref,extra)=>Object.assign({},e,{extId:ref,obAcc:"T1"},extra||{});
const filaNube=e=>({id:e.id,fecha:e.date,comercio:e.merchant,cat:e.category,importe:e.amount,source:null,ob_name:e.obName});
const frio=(c,s)=>copia(Object.assign({},c.slimForCloud(s),{expenses:s.expenses.map(e=>c.expenseFromRow(Object.assign(filaNube(e),{source:c.expenseSourceForCloud(e)})))}));

function suite(c){
  const fallos=[], caso=(nombre,fn)=>{ try{ fn(); }catch(e){ fallos.push(nombre+": "+String(e.message).replace(/\s+/g," ").slice(0,160)); } };
  const es=(s,cifras)=>assert.deepEqual(f1(s),cifras);

  caso("80 € de otra acción no suman",()=>{ const a=movil(c,estado([ACCION])).pon(3); assert.equal(a.fila(3).category,"inversion"); es(a.state,BASE); a.quita(3); es(a.state,BASE); });
  caso("el plan marcado a mano suma",()=>{ const a=movil(c,estado([PLAN])).pon(1); es(a.state,UNA); assert.equal(a.state.trRewardsTotal,50); });
  caso("50 € de otra acción con el plan del mes ya sumado no suman",()=>{ const a=movil(c,estado([PLAN,OTRA])).pon(1).pon(2); es(a.state,UNA); a.quita(2); es(a.state,UNA); a.quita(1); es(a.state,BASE); });
  caso("50 € de otra acción sin plan no suman",()=>{ const s=estado([OTRA]); s.accounts[1].monthlyInvest=0; const a=movil(c,s).pon(2); es(a.state,BASE); a.quita(2); es(a.state,BASE); });
  caso("el mismo importe en otro banco no suma",()=>{ const a=movil(c,estado([fila(4,"2026-12-16",50,"Recibo inventado",{ent:"caixabank"})])).pon(4); assert.deepEqual(a.state.investments,estado([]).investments); });
  caso("el plan de dos meses suma dos veces",()=>{ const a=movil(c,estado([PLAN,fila(5,"2026-11-16",50,"Movimiento")])).pon(1).pon(5); assert.equal(f1(a.state)[2],900); });
  caso("dinero que entra no compra",()=>{ const a=movil(c,estado([fila(6,"2026-12-16",-50,"Movimiento",{category:"ingreso"})])).pon(6); es(a.state,BASE); });

  caso("quitar y volver a marcar, tres veces",()=>{ const a=movil(c,estado([PLAN])); for(let i=0;i<3;i++){ a.pon(1); es(a.state,UNA); a.quita(1); es(a.state,BASE); } assert.equal(a.state.trRewardsTotal,0); });
  caso("cambiar a otra categoría lo devuelve una vez",()=>{ const a=movil(c,estado([PLAN])).pon(1).pon(1,"super"); es(a.state,BASE); a.pon(1,"ocio"); es(a.state,BASE); });

  // Una lectura de Trade Republic entre medias trae la cifra de verdad: ni se le resta ni se le vuelve a sumar.
  caso("leído el bróker después de sumar, quitar no resta",()=>{ const a=movil(c,estado([PLAN])).pon(1); a.state=lee(a.state,AHORA,[10,1000,800]); a.quita(1); es(a.state,BASE); a.pon(1); es(a.state,BASE); a.quita(1); es(a.state,BASE); });
  caso("leído por la tarjeta del bróker, igual",()=>{ const a=movil(c,estado([PLAN])).pon(1); a.state.investments[0]=Object.assign({},a.state.investments[0],{brokerAt:AHORA,shares:10,value:1000,cost:800}); a.quita(1); es(a.state,BASE); });
  caso("editada a mano después, quitar no resta",()=>{ const a=movil(c,estado([PLAN])).pon(1); a.state.investments[0]=Object.assign({},a.state.investments[0],{manualUpdatedAt:new Date(AHORA).toISOString(),value:1000,cost:800}); a.quita(1); assert.deepEqual(f1(a.state),[10.5,1000,800]); });
  caso("vendida en parte después, quitar no resta",()=>{ const a=movil(c,estado([PLAN])).pon(1); a.state.investments[0]=Object.assign({},a.state.investments[0],{shares:5.25,value:525,cost:425}); a.state.soldCash=525; a.quita(1); assert.deepEqual(f1(a.state),[5.25,525,425]); });
  caso("el bróker ya lo había leído: marcar no suma",()=>{ const a=movil(c,lee(estado([PLAN]),Date.parse("2026-12-20T10:00:00Z"),[10.5,1050,850])).pon(1); es(a.state,UNA); a.quita(1); es(a.state,UNA); });
  caso("leído antes del cargo: marcar suma y quitar devuelve",()=>{ const a=movil(c,lee(estado([PLAN]),Date.parse("2026-12-10T10:00:00Z"),BASE)).pon(1); es(a.state,UNA); a.quita(1); es(a.state,BASE); });
  caso("el cierre de mes ya lo estimó: marcar no suma",()=>{ const s=estado([fila(5,"2026-11-16",50,"Movimiento")]); s.accounts[1].trCierreEstimado={ym:"2026-11",at:AHORA-21*D}; const a=movil(c,s).pon(5); es(a.state,BASE); });

  caso("dos móviles: lo que suma uno lo devuelve el otro, una vez",()=>{
    const a=movil(c,estado([PLAN])).pon(1), b=movil(c,otroMovil(a.state)); es(b.state,UNA); b.quita(1); es(b.state,BASE);
    // El primero recibe la cartera del segundo con su fila todavía en Inversión: quitarla no resta otra vez.
    a.state=Object.assign({},a.state,{investments:copia(b.state.investments)}); a.quita(1); es(a.state,BASE); a.pon(1); es(a.state,UNA);
  });
  caso("dos móviles: el otro no la suma dos veces",()=>{ const a=movil(c,estado([PLAN])).pon(1), s=otroMovil(a.state); s.expenses[0].category="otros"; const b=movil(c,s).pon(1); es(b.state,UNA); });
  // Quitar la marca solo devuelve la compra de ESE cargo. P es el plan y Q otra compra igual del mismo mes.
  const P=con(PLAN,"plan"), Q=con(OTRA,"otra"), libro=s=>s.investments[0].compras||{};
  const otroId=(cambios,previo)=>{ const a=movil(c,estado([P])).pon(1); if(previo) previo(a); const s=frio(c,a.state); s.expenses=[Object.assign({},s.expenses[0],{id:uuid(9)},cambios||{})]; return movil(c,s); };
  caso("P borrado a propósito: en el otro móvil, quitar Q no resta la compra de P",()=>{
    const a=movil(c,estado([P,Q])).pon(1).pon(2).borra(1); es(a.state,UNA); assert.equal(a.state.expenses.length,1);
    const b=movil(c,frio(c,a.state)); assert.equal(b.fila(2).extId,"otra"); assert.equal(b.fila(2).investLibro,undefined);
    b.quita(2); es(b.state,UNA); assert.equal(b.state.trRewardsTotal,50); assert.equal(libro(b.state)[uuid(1)].eur,50);
    for(let i=0;i<2;i++){ b.pon(2); es(b.state,UNA); b.state=frio(c,b.state); b.quita(2); es(b.state,UNA); }
    a.state=Object.assign({},a.state,{investments:copia(b.state.investments)}); a.quita(2); es(a.state,UNA); a.pon(2); es(a.state,UNA);
  });
  caso("P borrado, y Q del mismo día, sin referencia, sin cuenta o de otra cuenta: no resta",()=>{
    [con(fila(2,"2026-12-16",50,"Movimiento"),"otra",{obOrd:2}),OTRA,con(OTRA,"plan",{obAcc:undefined}),con(OTRA,undefined),con(OTRA,"plan",{obAcc:"T2"})].forEach((q,i)=>{
      const b=movil(c,frio(c,movil(c,estado([P,q])).pon(1).pon(2).borra(1).state)); b.quita(2); assert.deepEqual(f1(b.state),UNA,"caso "+i); b.pon(2); assert.deepEqual(f1(b.state),UNA,"caso "+i);
    });
    // Tampoco si es a P a quien le falta la cuenta o la referencia.
    [PLAN,con(PLAN,"plan",{obAcc:undefined}),con(PLAN,undefined)].forEach((p,i)=>{ const b=movil(c,frio(c,movil(c,estado([p,con(OTRA,"plan")])).pon(1).pon(2).borra(1).state)).quita(2); assert.deepEqual(f1(b.state),UNA,"sin P "+i); });
  });
  caso("con P presente, quitar Q no resta; quitar P devuelve lo suyo",()=>{ const b=movil(c,frio(c,movil(c,estado([P,Q])).pon(1).pon(2).state)); b.quita(2); es(b.state,UNA); b.quita(1); es(b.state,BASE); b.quita(1); es(b.state,BASE); });
  caso("el mismo cargo con otro id se devuelve, y se puede volver a sumar",()=>{ const b=otroId().quita(9); es(b.state,BASE); b.pon(9); es(b.state,UNA); b.quita(9); es(b.state,BASE); });
  caso("el mismo cargo, movido unos días por el banco",()=>{ es(otroId({date:"2026-12-18T12:00:00.000Z"}).quita(9).state,BASE); });
  caso("la misma referencia meses después no es el mismo cargo",()=>{ es(otroId({date:"2027-02-16T12:00:00.000Z"}).quita(9).state,UNA); });
  caso("la misma referencia con otro importe no es el mismo cargo",()=>{ es(otroId({amount:75}).quita(9).state,UNA); });
  caso("la cuota del plan cambió después: se devuelve la que se sumó",()=>{
    const sube=a=>{ a.state.accounts[1].monthlyInvest=75; }, a=movil(c,estado([P])).pon(1); sube(a); a.quita(1); es(a.state,BASE); es(otroId({},sube).quita(9).state,BASE);
  });
  caso("de pendiente a firme con otra referencia: lo prueba el enlace, no el importe",()=>{ es(otroId({extId:"firme",obPendingRef:"plan"}).quita(9).state,BASE); es(otroId({extId:"firme"}).quita(9).state,UNA); });
  caso("borrado a propósito y vuelto a bajar: es el mismo cargo y se devuelve una vez",()=>{
    const s=frio(c,movil(c,estado([P])).pon(1).borra(1).state); s.expenses=[Object.assign({},P,{id:uuid(9),category:"inversion"})];
    const b=movil(c,s).quita(9); es(b.state,BASE); b.quita(9); es(b.state,BASE);
  });
  caso("la fusión de la app deja una fila con otro id: se devuelve",()=>{
    const a=movil(c,estado([P])).pon(1), nube=c.expenseFromRow(Object.assign(filaNube(Object.assign({},a.fila(1),{id:uuid(9)})),{source:c.expenseSourceForCloud(P)}));
    const filas=copia(c.mergeExpensesFromCloud(a.state.expenses,[nube],AHORA,{}).list); assert.equal(filas.length,1);
    const s=copia(Object.assign({},a.state,{expenses:filas})), n=+filas[0].id.slice(-4); es(movil(c,copia(s)).quita(n).state,BASE);
    const b=frio(c,s); b.expenses[0].id=uuid(9); es(movil(c,b).quita(9).state,BASE);
  });
  caso("dos filas del mismo cargo a la vez: quitar la repetida no resta, quitar la que sumó sí",()=>{ const b=movil(c,frio(c,movil(c,estado([P,con(fila(9,"2026-12-16",50,"Movimiento"),"plan")])).pon(1).pon(9).state)); es(b.state,UNA); b.quita(9); es(b.state,UNA); b.pon(9); es(b.state,UNA); b.quita(9); b.quita(1); es(b.state,BASE); b.pon(1); es(b.state,UNA); });
  caso("corregido el importe de la que sumó, su repetida tampoco se lleva la compra",()=>{ const s=movil(c,estado([P,con(fila(9,"2026-12-16",50,"Movimiento"),"plan")])).pon(1).pon(9).state; s.expenses[0].amount=60; es(movil(c,frio(c,s)).quita(9).state,UNA); });
  caso("borrada la que sumó, con dos filas del mismo cargo: en la duda no resta",()=>{ const s=otroId().state; s.expenses.push(Object.assign({},s.expenses[0],{id:uuid(8)})); es(movil(c,s).quita(9).state,UNA); });
  caso("pendiente y firme sumados por separado y fundidos en una fila: en la duda no resta",()=>{
    let s=estado([]); [con(PLAN,"pend"),con(fila(8,"2026-12-17",50,"Movimiento"),"firme")].forEach(e=>{ const ib=c.applyInvestBuy(s,e.ent,e.amount); s=c.apuntaCompra(ib.state,e,ib); });
    s.expenses=[con(fila(9,"2026-12-17",50,"Movimiento"),"firme",{obPendingRef:"pend",category:"inversion"})]; assert.deepEqual(f1(movil(c,frio(c,s)).quita(9).state),[11,1100,900]);
  });
  caso("lo que se quedó en duda no vuelve a sumar con otro id",()=>{
    const b=otroId({},a=>{ a.state.investments[0].manualUpdatedAt=new Date(AHORA).toISOString(); a.quita(1); es(a.state,UNA); assert.equal(libro(a.state)[uuid(1)].v,1); a.pon(1); });
    b.quita(9); es(b.state,UNA); b.pon(9); es(b.state,UNA);
  });
  // El libro guarda 24. Lo que pasa de ahí solo se olvida si el bróker ya leyó la posición después.
  const mes=i=>new Date(Date.UTC(2026,11-i,16,12)).toISOString().slice(0,10), TREINTA=Array.from({length:30},(_,i)=>con(fila(100+i,mes(29-i),50,"Movimiento"),"m"+i));
  caso("treinta meses sin leer el bróker: la compra más vieja se devuelve y no suma dos veces",()=>{
    const a=movil(c,estado(TREINTA)); for(let i=0;i<30;i++) a.pon(100+i); assert.equal(f1(a.state)[2],800+1500);
    a.quita(100); assert.equal(f1(a.state)[2],800+1450); a.pon(100); assert.equal(f1(a.state)[2],800+1500);
    const b=movil(c,frio(c,a.state)).quita(101); assert.equal(f1(b.state)[2],800+1450);
  });
  caso("treinta dudas seguidas no borran la compra del plan",()=>{
    const otras=Array.from({length:30},(_,i)=>con(fila(200+i,"2026-12-18",50,"Movimiento"),"x"+i,{obOrd:i+1})), b=movil(c,frio(c,movil(c,estado([P].concat(otras.map(e=>Object.assign({},e,{category:"inversion"}))))).pon(1).state));
    es(b.state,BASE); b.state.expenses.forEach(e=>{ e.category="otros"; }); b.pon(1); es(b.state,UNA); b.state.expenses.forEach(e=>{ e.category="inversion"; });
    otras.forEach((e,i)=>b.quita(200+i)); es(b.state,UNA); b.quita(1); es(b.state,BASE);
  });
  caso("treinta meses y el bróker leído: el libro se queda en 24 y nada se resta ni se suma",()=>{
    const a=movil(c,estado(TREINTA)); for(let i=0;i<29;i++) a.pon(100+i); a.state=lee(a.state,Date.parse("2026-12-10T10:00:00Z"),BASE); a.pon(129); es(a.state,UNA);
    assert.equal(Object.keys(libro(a.state)).length,24); assert.ok(libro(a.state)[uuid(129)]); a.quita(100); a.pon(100); es(a.state,UNA); const b=movil(c,frio(c,a.state)).quita(101); es(b.state,UNA); b.pon(101); es(b.state,UNA); b.quita(129); es(b.state,BASE);
  });

  // La cartera se funde como en la app: la posición viaja entera, con su libro.
  const funde=(base,x,y)=>[[x,y],[y,x]].map(([l,n])=>copia(Object.assign({},c.fusionarEstado3(c.estadoSyncBase(base),l,n,{}).estado,{expenses:x.expenses})));
  caso("dos móviles sin red quitan la misma: se devuelve una vez",()=>{
    const base=movil(c,estado([PLAN])).pon(1).state, x=movil(c,copia(base)).quita(1).state, y=movil(c,otroMovil(base)).quita(1).state;
    x._savedAt=2; y._savedAt=1; funde(base,x,y).forEach(s=>{ es(s,BASE); const a=movil(c,s).pon(1); es(a.state,UNA); });
  });
  caso("dos móviles sin red marcan la misma: suma una vez",()=>{
    const base=estado([PLAN]), x=movil(c,copia(base)).pon(1).state, y=movil(c,copia(base)).pon(1).state;
    x._savedAt=2; y._savedAt=1; funde(base,x,y).forEach(s=>{ es(s,UNA); es(movil(c,s).quita(1).state,BASE); });
  });
  caso("uno marca y el otro lee el bróker después: manda lo leído",()=>{
    const base=estado([PLAN]), x=movil(c,copia(base)).pon(1).state, y=lee(base,AHORA,[10.4,1040,850]);
    x._savedAt=1; y._savedAt=2; funde(base,x,y).forEach(s=>{ assert.deepEqual(f1(s),[10.4,1040,850]); assert.deepEqual(f1(movil(c,s).quita(1).state),[10.4,1040,850]); });
  });

  // Un móvil sin actualizar suma cualquier cargo. No se corrige solo; al quitarlo se devuelve solo lo que sumó.
  caso("lo sumado por una versión vieja no se corrige solo",()=>{ const a=movil(c,marcaVieja(c,estado([ACCION,OTRA]),3)); assert.deepEqual(f1(a.state),[10.8,1080,880]); a.pon(2,"super"); assert.deepEqual(f1(a.state),[10.8,1080,880]); });
  caso("lo sumado por una versión vieja se deshace",()=>{ const a=movil(c,marcaVieja(c,estado([ACCION]),3)).quita(3); es(a.state,BASE); assert.equal(a.fila(3).investInvId,undefined); a.pon(3); es(a.state,BASE); });
  caso("vieja, leída antes del cargo: se deshace",()=>{ const a=movil(c,marcaVieja(c,lee(estado([ACCION]),Date.parse("2026-12-10T10:00:00Z"),BASE),3)).quita(3); es(a.state,BASE); });
  caso("vieja, leída después: no se resta",()=>{ const a=movil(c,lee(marcaVieja(c,estado([ACCION]),3),AHORA-D,BASE)).quita(3); es(a.state,BASE); a.pon(3); es(a.state,BASE); });
  caso("vieja del plan, leída después: ni se resta ni vuelve a sumar",()=>{ const a=movil(c,lee(marcaVieja(c,estado([PLAN]),1),AHORA-D,UNA)).quita(1); es(a.state,UNA); a.pon(1); es(a.state,UNA); a.quita(1); es(a.state,UNA); });
  caso("vieja sumada en otro móvil: no se resta ni se suma otra vez",()=>{ const b=movil(c,otroMovil(marcaVieja(c,estado([PLAN]),1))).quita(1); es(b.state,UNA); b.pon(1); es(b.state,UNA); });
  caso("el plan sumado por una versión vieja: otros 50 € del mes no suman",()=>{ const a=movil(c,marcaVieja(c,estado([PLAN,OTRA]),1)).pon(2); es(a.state,UNA); a.quita(2); es(a.state,UNA); });
  caso("un móvil sin actualizar conserva el libro",()=>{ const a=movil(c,estado([PLAN,ACCION])).pon(1), v=marcaVieja(c,otroMovil(a.state),3), b=movil(c,v).quita(1); assert.deepEqual(f1(b.state),BASE.map((x,i)=>+(x+[0.8,80,80][i]).toFixed(6))); });

  caso("la importación automática del plan se apunta y se devuelve",()=>{
    const prev=estado([]), e=copia(PLAN); e.category="inversion";
    vm.runInContext("__auto=function(prev,add,monthlyPlan){"+entre(c.__src,"        let invState=prev;\n        (add||[])","        // Las cuotas de deuda que entran ahora")+"return Object.assign({},invState,{expenses:add.concat(invState.expenses)});}",c);
    const a=movil(c,c.__auto(prev,[e],{changed:new Set()})); es(a.state,UNA); a.quita(1); es(a.state,BASE); a.pon(1); es(a.state,UNA);
    const b=movil(c,otroMovil(a.state)).quita(1); es(b.state,BASE);
  });

  /* CON LA CUENTA QUE CORRIGE EL BANCO (`cuentasDeLaNube`, 23/12/2026): las dos reglas a la vez. Un cargo es una fila y suma una
     vez al fondo, se corrija la cuenta antes o después de marcarlo. Leer es lo que hace la app; traer, su bloque del banco. */
  vm.runInContext("__trae=function(prev,txs,links,at){"+entre(c.__src,"        prev=separaConElBanco(prev, txs, links);","        // Las cuotas de deuda que entran ahora")+"return Object.assign({},invState,{expenses:(add||[]).concat(invState.expenses)});};",c);
  const lleva=(a,...filas)=>{ const nube=filas.map(e=>c.expenseFromRow(Object.assign(filaNube(e),{source:c.expenseSourceForCloud(e)}))), k=c.keepCategoryChoices(a.state.expenses,nube,AHORA); a.state=copia(Object.assign({},a.state,{expenses:c.mergeExpensesFromCloud(k.prev,k.incoming,AHORA,{}).list})); return a; };
  const trae=(a,...txs)=>{ a.state=copia(c.__trae(a.state,txs,[],AHORA)); return a; };
  const tx=(ref,acc,mas)=>Object.assign({id:ref,date:"2026-12-16",amount:50,merchant:"Movimiento",ent:"trade_republic",acc,status:"BOOK"},mas||{});
  const cuentas=a=>a.state.expenses.map(e=>+e.id.slice(-4)+"@"+e.obAcc).sort(), en=(a,acc,cat)=>con(P,"plan",{obAcc:acc,category:cat||a.fila(1).category});
  const banco=s=>{ s.settings.brokersOn=["trade_republic"]; return s; };
  caso("marcado y luego corregida la cuenta, ida y vuelta: una fila, suma una vez y se devuelve una",()=>{
    const a=movil(c,banco(estado([P]))).pon(1);
    for(const acc of ["T2","T3","T1","T2"]){ lleva(a,en(a,acc)); assert.deepEqual(cuentas(a),["1@"+acc]); es(a.state,UNA); a.pon(1); es(a.state,UNA); trae(a,tx("plan",acc)); assert.deepEqual(cuentas(a),["1@"+acc]); es(a.state,UNA); }
    a.quita(1); es(a.state,BASE); lleva(a,en(a,"T1")); a.quita(1); es(a.state,BASE); a.pon(1); es(a.state,UNA);
  });
  caso("corregida la cuenta y luego marcado, y el banco lo vuelve a traer en cualquiera de las dos: suma una vez",()=>{
    const a=lleva(movil(c,banco(estado([P]))),con(P,"plan",{obAcc:"T2"})).pon(1); es(a.state,UNA);
    for(const acc of ["T1","T2"]){ trae(a,tx("plan",acc)); assert.deepEqual(cuentas(a),["1@T2"]); es(a.state,UNA); } a.quita(1); es(a.state,BASE);
  });
  caso("ya guardado en dos filas con el mismo id: marcarlo suma una vez, quitarlo devuelve una, y al leer queda una",()=>{
    const a=movil(c,estado([P,con(P,"plan",{obAcc:"T2"})])).pon(1); es(a.state,UNA); a.quita(1); es(a.state,BASE); a.pon(1); es(a.state,UNA);
    lleva(a,en(a,"T2")); assert.deepEqual(cuentas(a),["1@T2"]); es(a.state,UNA); a.quita(1); es(a.state,BASE);
  });
  caso("dos móviles: marcado en uno y corregida la cuenta, el otro lo devuelve una vez",()=>{
    const a=movil(c,estado([P])).pon(1), s=frio(c,a.state); s.expenses[0].obAcc="T2";
    const b=movil(c,s).pon(1); es(b.state,UNA); b.quita(1); es(b.state,BASE);
    a.state=Object.assign({},a.state,{investments:copia(b.state.investments)}); lleva(a,en(a,"T2","otros")); a.quita(1); es(a.state,BASE); a.pon(1); es(a.state,UNA);
  });
  caso("con otro id y otra cuenta no se sabe si es el mismo: ni resta ni suma otra vez",()=>{ const b=otroId({obAcc:"T2"}); b.quita(9); es(b.state,UNA); b.pon(9); es(b.state,UNA); });
  // El importador da por plan todo cargo de ese importe, también otro del mismo mes: aquí se fija que la cuenta corregida no añade nada.
  caso("llega otro cargo igual y el cambio de cuenta se deshace: el fondo queda como sin el cambio, y cada uno devuelve lo suyo",()=>{
    const otra=corregida=>{ const a=movil(c,banco(estado([P]))).pon(1); if(corregida) lleva(a,en(a,"T2")); trae(a,tx("otra","T1")); a.state.expenses.find(e=>e.extId==="otra").id=uuid(2);
      const inv=a.state.investments.find(i=>i.id==="f1"), k=Object.keys(inv.compras).find(x=>x!==uuid(1)); inv.compras[uuid(2)]=inv.compras[k]; delete inv.compras[k]; return a; };
    const sin=otra(false), a=otra(true); assert.deepEqual(cuentas(sin),["1@T1","2@T1"]); assert.deepEqual(cuentas(a),["1@T1","1@T2","2@T1"]); es(a.state,f1(sin.state));
    a.pon(1).pon(2); es(a.state,f1(sin.state)); a.quita(1); es(a.state,f1(sin.quita(1).state)); a.quita(1); es(a.state,f1(sin.state)); a.quita(2); es(a.state,BASE); a.quita(2); es(a.state,BASE);
  });
  caso("si ese día entró lo mismo (dividendo), corregir la cuenta no hace que compre",()=>{
    const entra=con(fila(7,"2026-12-16",-50,"Movimiento",{category:"ingreso"}),"entra"), a=movil(c,banco(estado([P,entra])));
    lleva(a,con(P,"plan",{obAcc:"T2"}),con(entra,"entra",{obAcc:"T2"})); assert.deepEqual(cuentas(a),["1@T2","7@T2"]);
    a.pon(1); es(a.state,BASE); assert.equal(a.fila(7).category,"ingreso"); lleva(a,en(a,"T1"),con(entra,"entra")); assert.deepEqual(cuentas(a),["1@T1","7@T1"]); es(a.state,BASE); a.quita(1); es(a.state,BASE);
  });
  return fallos;
}

const c=cargar(), fallos=suite(c);
assert.deepEqual(fallos,[]);

/* Cada regla se nota: sin ella, la batería cae. */
const muta=(de,a,donde="08-motor-bank.js")=>cargar((f,s)=>{ if(f!==donde) return s; assert.ok(s.includes(de),"mutante sin ancla: "+de); return s.replace(de,()=>a); });
const MUTANTES=[["solo el importe del plan","Math.abs(e.amount-acc.monthlyInvest)>=0.01","false"],
 ["uno al mes","madridYmdParts(dateMs(x.date)).ym===f.ym && !expenseIsTombstoned(x,del)","false"],
 ["ya lo leyó el bróker","return posicionLeidaMs(state,f.inv)<dateMs(e.date);","return true;"],
 ["ya lo estimó el cierre","(est && est.ym>=f.ym)","false"],
 ["reescrita después","x.sello===selloDePosicion(state,inv) && ","" ],
 ["vieja leída después","posicionLeidaMs(state,vieja,true)<dateMs(e.date)-12*3600e3","true"],
 ["ya lo devolvió otro móvil","if(e.investLibro) return state;",""],
 ["en la duda queda dicho","return f?duda(f.inv):state;","return state;"],
 ["otro id","inv=suyas[0].inv; id=suyas[0].k;","return state;"],
 ["por importe, sin mirar la referencia","x.refs.some(function(ref){ return h.refs.indexOf(ref)>=0; })","true"],
 ["sin mirar la cuenta","const cuenta=esFilaDeBanco(e)?expenseKnownIdentity(e):\"\";","const cuenta=expenseBankOf(e);"],
 ["el enlace de pendiente a firme","[e.extId,e.obPendingRef]","[e.extId]"],
 ["la referencia, meses después","Math.abs(x.dia-h.dia)<=10","true"],
 ["la referencia, con otro importe","Math.abs(x.eur-h.eur)<0.01","true"],
 ["dos candidatas","suyas.length>1 || ",""],
 ["otra fila del mismo cargo","(o.id===id || Math.abs(o.amount-e.amount)<0.01 && comprasDelCargo(inv,o).indexOf(id)>=0)","false"],
 ["la fila que sumó sigue ahí","o.id===id || ",""],
 ["la duda, con otro id","comprasDelCargo(f.inv,e).length","(f.inv.compras||{})[e.id]"],
 ["olvidar solo lo leído","if(libro[k].ym<mes) delete","delete"],
 ["olvidar lo leído","if(libro[k].ym<mes) delete libro[k];",""],
 ["la cuenta corregida es la misma fila","if(!nube.size) return rows;","return rows;","00-core.js"],
 ["una fila en dos cuentas suma una vez","  if(libro[e.id]) return [e.id];\n",""]
];
MUTANTES.forEach(([nombre,de,a,donde])=>assert.ok(suite(muta(de,a,donde)).length>0,"el mutante «"+nombre+"» sobrevive"));

console.log("inversion-a-mano: todos los casos y "+MUTANTES.length+" mutantes");
