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
  caso("dos móviles: la nube se quedó con la fila del otro, con otro id",()=>{ const a=movil(c,estado([PLAN])).pon(1), s=otroMovil(a.state); s.expenses[0].id=uuid(9); const b=movil(c,s).quita(9); es(b.state,BASE); b.pon(9); es(b.state,UNA); });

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
  return fallos;
}

const c=cargar(), fallos=suite(c);
assert.deepEqual(fallos,[]);

/* Cada regla se nota: sin ella, la batería cae. */
const muta=(de,a)=>cargar((f,s)=>{ if(f!=="08-motor-bank.js") return s; assert.ok(s.includes(de),"mutante sin ancla: "+de); return s.replace(de,()=>a); });
[["solo el importe del plan","Math.abs(e.amount-acc.monthlyInvest)>=0.01","false"],
 ["uno al mes","madridYmdParts(dateMs(x.date)).ym===f.ym && !expenseIsTombstoned(x,del)","false"],
 ["ya lo leyó el bróker","return posicionLeidaMs(state,f.inv)<dateMs(e.date);","return true;"],
 ["ya lo estimó el cierre","(est && est.ym>=f.ym)","false"],
 ["reescrita después","x.sello===selloDePosicion(state,inv) && ","" ],
 ["vieja leída después","posicionLeidaMs(state,vieja,true)<dateMs(e.date)-12*3600e3","true"],
 ["ya lo devolvió otro móvil","if(e.investLibro) return state;",""],
 ["en la duda queda dicho","return f?duda(f.inv):state;","return state;"],
 ["otro id","if(k){ inv=f.inv; id=k; }",""]
].forEach(([nombre,de,a])=>assert.ok(suite(muta(de,a)).length>0,"el mutante «"+nombre+"» sobrevive"));

console.log("inversion-a-mano: todos los casos y 9 mutantes");
