// EL RECIBO DEL 30 QUE EL BANCO COBRA EL 2 (23/12/2026, #1162). Un cargo es del vencimiento más cercano de su recibo.
// Se compara con el código publicado justo antes (`BASE`, el mismo mecanismo de `recibo-invariante`): lo que cambia es
// a qué mes pertenece un cargo, nunca cuántos recibos paga ni el saldo del banco. Todo inventado.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {execFileSync} from "node:child_process";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";

const BASE="126804b27";
const disco=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const deGit=f=>execFileSync("git",["show",BASE+":"+f],{encoding:"utf8",maxBuffer:3e7,cwd:new URL("..",import.meta.url)});
function carga(src,muta){
  const js=JSON.parse(src("src/build-order.json")).map(f=>muta?muta(f,src("src/modules/"+f)):src("src/modules/"+f)).join("\n");
  const c=loadPureLogic(src("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)),reloj={t:0};
  // «¿Te llega?» banco a banco vive con las pantallas, que la lógica pura no carga.
  const v14=muta?muta("14-v4-screens.js",src("src/modules/14-v4-screens.js")):src("src/modules/14-v4-screens.js"),i=v14.indexOf("function planRecibosBancos(");
  vm.runInContext(v14.slice(i,v14.indexOf("\n}",i)+2),c);
  c.Date=class extends Date{constructor(...a){super(...(a.length?a:[reloj.t]));}static now(){return reloj.t;}};
  return {c,pon(dia){ reloj.t=Date.parse(dia+"T12:00:00+01:00"); return reloj.t; }};
}
const cents=v=>Math.round(Number(v)*100), copia=x=>JSON.parse(JSON.stringify(x));
const ultimo=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
const fecha=(y,m,d)=>new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10);
const NOMINA=(d,i)=>({id:"nom"+i,extId:"r-nom"+i,date:d,merchant:"NOMINA SINTETICA",obName:"NOMINA SINTETICA",amount:-1500,ent:"sabadell",category:"ingreso",source:"ob",status:"BOOK"});
// `ve`: cómo se enteró la app del cargo (fila del banco en Gastos, extracto, los dos o el aviso del móvil).
function cargo(s,d,o={}){
  s.expenses=s.expenses.slice();s.bankTx=s.bankTx.slice(); // como la app: cada cambio es otro array (las cachés van por referencia)
  const i=s.expenses.length+s.bankTx.length,n=o.nombre||"GIMNASIO SINTETICO",a=o.importe||50,ve=o.ve||"fila",id=o.id||"k"+i;
  if(ve!=="extracto") s.expenses.push({id,extId:ve==="aviso"?undefined:"r-"+id,date:d,merchant:n,obName:ve==="aviso"?undefined:n,amount:a,ent:"sabadell",category:o.cat||"deporte",source:ve==="aviso"?"wallet":"ob",status:ve==="aviso"?undefined:"BOOK",...(o.mas||{})});
  if(ve==="extracto"||ve==="ambos") s.bankTx.push({id:"r-"+id,ent:"sabadell",date:o.contable||d,merchant:n,amount:a,status:"BOOK"});
  return s;
}
function estado(o={}){
  const s={accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:3000,role:"ambos",spendFrom:true}],settings:{expenseBanks:["sabadell"],budgetCycle:!!o.ciclo},budget:800,
    debts:[],oneoffs:[],deleted:[],bankTx:[],goals:[],aportaciones:[],reservaLog:[],investments:[],assets:[],obAccounts:[],
    flows:[{id:"n",kind:"income",name:"NOMINA SINTETICA",amount:1500,day:28,to:"sabadell",freq:"mes"}],
    fixed:[{id:"gim",name:"GIMNASIO SINTETICO",amount:50,freq:"mes",day:30,account:"sabadell",category:"deporte",...(o.recibo||{})}].concat(o.otros||[]),
    expenses:["2026-10-28","2026-11-28","2026-12-28"].map(NOMINA)};
  (o.cargos||[]).forEach(x=>typeof x==="string"?cargo(s,x,{ve:o.ve}):cargo(s,x[0],{ve:o.ve,...x[1]}));
  return Object.assign(s,o.mas||{});
}
const st=(L,s,y,m,hoy,id="gim")=>{
  const H=hoy.split("-").map(Number),t=y*12+m-H[0]*12-H[1];
  return L.c.fixedPaymentState(s,s.fixed.find(f=>f.id===id),y,m,t<0?ultimo(y,m):t>0?0:H[2]);
};
// Con qué se dio por pagado: el día real del cargo, o null.
const conQue=(L,s,y,m,hoy,id)=>{ L.pon(hoy);const r=st(L,s,y,m,hoy,id);
  return !r.paid?null:r.bankTx?r.bankTx.date:r.proof?r.proof.chargeDate||r.proof.date:r.expense?r.expense.date:"marca "+r.day; };
const saldo=(L,s)=>cents(L.c.saldoCuentaMostrada(s.accounts[0],L.c.insumosSaldoGasto(s)));
const plan=(L,s,hoy)=>{ const r=L.c.planReparto(s,{nowMs:L.pon(hoy)});return {rec:r.rec,gastado:r.gastado,libre:r.libre}; };
const gastadoMes=(L,s,hoy)=>cents(L.c.monthBudgetStats(s,L.pon(hoy)).spent);
// Un cargo, un recibo: en ninguna lectura puede pagar dos vencimientos.
function unoSolo(L,s,hoy,nota){
  const visto={};L.pon(hoy);
  s.fixed.forEach(f=>{ for(let t=2026*12+7;t<=2027*12+3;t++){ const y=Math.floor((t-1)/12),m=(t-1)%12+1,r=st(L,s,y,m,hoy,f.id),id=r.paid&&L.c.reciboPagadoCon(r);
    if(id){ assert.ok(!visto[id],nota+": el cargo "+id+" paga "+visto[id]+" y "+f.id+" "+m+"/"+y);visto[id]=f.id+" "+m+"/"+y; } } });
}
const MODOS=["fila","extracto","ambos"];
// Cuenta solo de recibos con el saldo leído del banco a esa hora.
const lectura=(t,s)=>({obBalAt:{"Banco Sabadell":new Date(t+":00+01:00").toISOString()},accounts:s.accounts.map(a=>({...a,role:"fijos",spendFrom:false,bankIban:"ES00SINT"}))});
const leida=(t,o)=>{ const s=estado(o);return Object.assign(s,lectura(t,s)); };
const paseo=(L,s,hoy)=>{ L.pon(hoy);const [y,m,d]=hoy.split("-").map(Number);return copia(L.c.pendingWalkEvents(s,y,m,d)).filter(e=>e.id==null); };
const deAlLado=(L,s,hoy)=>paseo(L,s,hoy).filter(e=>e.deMes).map(e=>[cents(e.amt),e.deMes,!!e.sinRestar]);
const hoja=(L,s,hoy)=>{ const [y,m,d]=hoy.split("-").map(Number),evs=paseo(L,s,hoy),r=L.c.minWalk(3000,evs);
  return L.c.planRecibosBancos({evsByBank:{sabadell:evs},bankBal:{sabadell:3000},minByBank:{sabadell:r.min},minDayByBank:{}},L.c.planChargesMonth(s,m,y,d),null).find(b=>b.bank==="sabadell"); };
const SUITE=[
  ["El del 30 cobrado el 2 paga su mes y deja diciembre por venir",L=>MODOS.concat("aviso").forEach(ve=>{
    const s=estado({ve,cargos:["2026-10-30","2026-12-02"]});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),"2026-12-02",ve);assert.equal(conQue(L,s,2026,12,"2026-12-08"),null,ve);
    cargo(s,"2026-12-30",{ve});
    assert.equal(conQue(L,s,2026,12,"2026-12-31"),"2026-12-30",ve);assert.equal(conQue(L,s,2026,11,"2026-12-31"),"2026-12-02",ve);unoSolo(L,s,"2026-12-31",ve);
  })],
  ["Plan: el cargo que cruza cuenta en su ciclo, una vez, y no en Gastado",L=>{
    const c=estado({ciclo:true,cargos:["2026-10-30","2026-12-02"]});
    assert.deepEqual(plan(L,c,"2026-12-08"),{rec:5000,gastado:0,libre:145000});
    cargo(c,"2026-12-30");assert.deepEqual(plan(L,c,"2026-12-31"),{rec:5000,gastado:0,libre:145000});
    const n=estado({cargos:["2026-10-30","2026-12-02","2026-12-30"]});
    assert.deepEqual(plan(L,n,"2026-12-31"),{rec:5000,gastado:0,libre:145000});assert.equal(gastadoMes(L,n,"2026-12-31"),0);
  }],
  ["Fin de año: el del 31/12 cobrado el 4/1",L=>MODOS.forEach(ve=>{
    const s=estado({ve,ciclo:true,recibo:{day:31},cargos:["2026-11-30","2027-01-04"]});
    assert.equal(conQue(L,s,2026,12,"2027-01-10"),"2027-01-04",ve);assert.equal(conQue(L,s,2027,1,"2027-01-10"),null,ve);
    if(ve!=="extracto") assert.deepEqual(plan(L,s,"2027-01-10"),{rec:5000,gastado:0,libre:145000},ve);
  })],
  ["Febrero: el del 30 vence el 28 y se cobra el 1/3",L=>{
    const s=estado({cargos:["2027-01-30","2027-03-01"]});
    assert.equal(conQue(L,s,2027,2,"2027-03-05"),"2027-03-01");assert.equal(conQue(L,s,2027,3,"2027-03-05"),null);
  }],
  ["El del día 1 cobrado el 30 paga el mes que empieza",L=>MODOS.forEach(ve=>{
    const s=estado({ve,recibo:{day:1},cargos:["2026-11-01","2026-11-30"]});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),"2026-11-01",ve);assert.equal(conQue(L,s,2026,12,"2026-12-08"),"2026-11-30",ve);
    const solo=estado({ve,recibo:{day:1},cargos:["2026-11-30"]});
    assert.equal(conQue(L,solo,2026,12,"2026-12-08"),"2026-11-30",ve);assert.equal(conQue(L,solo,2026,11,"2026-12-08"),null,ve);
  })],
  ["Dentro de su mes no cambia nada, ni a cinco días o más",L=>{
    assert.equal(conQue(L,estado({recibo:{day:5},cargos:["2026-12-20"]}),2026,12,"2026-12-22"),"2026-12-20");
    const lejos=estado({cargos:["2026-10-30","2026-12-05"]});
    assert.equal(conQue(L,lejos,2026,12,"2026-12-08"),"2026-12-05");assert.equal(conQue(L,lejos,2026,11,"2026-12-08"),null);
  }],
  ["Con noviembre ya cobrado, el del 2 se queda en diciembre",L=>MODOS.forEach(ve=>{
    const s=estado({ve,cargos:["2026-11-30","2026-12-02"]});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),"2026-11-30",ve);assert.equal(conQue(L,s,2026,12,"2026-12-08"),"2026-12-02",ve);
  })],
  ["El aviso del móvil y el apunte del banco son un solo cargo",L=>{
    const s=estado({cargos:["2026-10-30"]});cargo(s,"2026-11-30",{ve:"aviso"});cargo(s,"2026-12-01",{ve:"ambos"});
    assert.equal(conQue(L,s,2026,12,"2026-12-08"),null);assert.ok(conQue(L,s,2026,11,"2026-12-08"));
  }],
  ["Bimestral: cruza a su mes, y en un mes que no toca no paga nada",L=>{
    const s=estado({recibo:{freq:"bimestral",months:[1,3,5,7,9,11]},cargos:["2026-12-02"]});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),"2026-12-02");assert.equal(st(L,s,2027,1,"2026-12-08").paid,false);
  }],
  ["El importe que sube un poco sigue siendo su cargo; otro importe no cruza",L=>{
    const s=estado({ve:"extracto",cargos:["2026-10-30",["2026-12-02",{importe:50.4}]]});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),"2026-12-02");
    assert.equal(conQue(L,estado({ve:"extracto",cargos:[["2026-12-02",{importe:61}]]}),2026,11,"2026-12-08"),null);
  }],
  ["Por importe, sin su nombre, no cambia de mes",L=>{
    const s=estado({ve:"extracto",cargos:[["2026-12-02",{nombre:"ADEUDO 7781"}]]});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),null);
  }],
  ["Dos recibos iguales: un cargo no paga los dos, y ante la duda ninguno cruza",L=>{
    const s=estado({otros:[{id:"gim2",name:"GIMNASIO SINTETICO",amount:50,freq:"mes",day:30,account:"sabadell"}],cargos:["2026-12-02"]});
    unoSolo(L,s,"2026-12-08","iguales");assert.equal(conQue(L,s,2026,11,"2026-12-08"),null);assert.equal(conQue(L,s,2026,11,"2026-12-08","gim2"),null);
  }],
  ["El recibo de otro que comparte nombre no se lo lleva",L=>{
    const s=estado({otros:[{id:"gim2",name:"GIMNASIO SINTETICO FAMILIAR",amount:50,freq:"mes",day:3,account:"sabadell"}],cargos:[["2026-12-02",{nombre:"GIMNASIO SINTETICO FAMILIAR"}]]});
    assert.equal(conQue(L,s,2026,12,"2026-12-08","gim2"),"2026-12-02");assert.equal(conQue(L,s,2026,11,"2026-12-08"),null);unoSolo(L,s,"2026-12-08","nombre");
  }],
  ["Lo que él marcó o enlazó a mano manda",L=>{
    const s=estado({cargos:["2026-10-30","2026-12-02"]});L.pon("2026-12-08");
    const e=L.c.linkFixedPayment(s,s.expenses.at(-1).id,"gim",2026,12,8);
    assert.notEqual(e,s,"el enlace a diciembre se deja");assert.equal(conQue(L,e,2026,12,"2026-12-08"),"2026-12-02");assert.equal(conQue(L,e,2026,11,"2026-12-08"),null);unoSolo(L,e,"2026-12-08","enlace");
    const v=copia(s);v.reciboNo=["gim|"+L.c.reciboNoIdentidad(v.expenses.at(-1))];
    assert.equal(conQue(L,v,2026,11,"2026-12-08"),null,"«no es este recibo»");assert.equal(conQue(L,v,2026,12,"2026-12-08"),null);
  }],
  ["Enlazar a diciembre el que cruzaba, y deshacerlo, no mueve el saldo",L=>{
    const s=estado({cargos:["2026-10-30","2026-12-02"]}),id=s.expenses.at(-1).id;L.pon("2026-12-08");
    const antes=saldo(L,s),l=L.c.linkFixedPayment(s,id,"gim",2026,12,8);assert.notEqual(l,s);assert.equal(saldo(L,l),antes,"al enlazar");
    const m=L.c.marcarCargosEnlazados(l,2026,12,8,id).state;assert.equal(saldo(L,m),antes,"con su marca");assert.equal(gastadoMes(L,m,"2026-12-08"),0);
    const d=L.c.desenlazarCargoAMano(m,id,2026,12,8).state;assert.equal(saldo(L,d),antes,"al deshacer");
    assert.equal(conQue(L,d,2026,11,"2026-12-08"),"2026-12-02");assert.equal(gastadoMes(L,d,"2026-12-08"),0);
    assert.equal(saldo(L,L.c.linkFixedPayment(l,id,null,2026,12,8)),antes,"deshecho sin marca");
  }],
  ["Cuota, meta, traspaso o duplicado en Gastos: ese cargo no cruza",L=>[{debtId:"d1"},{category:"traspaso"},{possibleDup:true}].forEach(mas=>{
    const s=estado({cargos:[["2026-12-02",{mas}]]});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),null,JSON.stringify(mas));
  })],
  ["Apuntado a mano y luego cobrado: lo paga el banco, una vez",L=>{
    const s=estado({cargos:["2026-10-30","2026-12-02"]});
    s.expenses.push({id:"mano",date:"2026-11-30",merchant:"GIMNASIO SINTETICO",amount:50,ent:"sabadell",category:"deporte",source:"manual"});
    unoSolo(L,s,"2026-12-08","a mano");assert.equal(conQue(L,s,2026,11,"2026-12-08"),"2026-12-02");
  }],
  ["Un dividendo o un abono del mismo nombre no paga ni mueve el recibo",L=>{
    const s=estado({cargos:["2026-10-30","2026-12-02"]});
    s.expenses.push({id:"div",extId:"r-div",date:"2026-12-01",merchant:"GIMNASIO SINTETICO",obName:"GIMNASIO SINTETICO",amount:-50,ent:"sabadell",category:"ingreso",source:"ob",status:"BOOK"});
    s.bankTx.push({id:"r-div",ent:"sabadell",date:"2026-12-01",merchant:"GIMNASIO SINTETICO",amount:-50,status:"BOOK"});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),"2026-12-02");assert.equal(conQue(L,s,2026,12,"2026-12-08"),null);
  }],
  ["Lo guardado por la versión anterior no se toca y se lee bien",(L,B)=>{
    const s=estado({ve:"ambos",cargos:["2026-10-30","2026-12-02"]});B.pon("2026-12-08");L.pon("2026-12-08");
    let viejo=B.c.reconcileFixedPaymentProofs(s,2026,12,8);viejo=copia(B.c.planSyncDerived(viejo,s));
    const ym=2026*12+12;assert.equal(viejo.fixed[0].paidYm,ym);assert.ok(viejo.fixed[0].paymentProofs[ym]);
    let n=L.c.reconcileFixedPaymentProofs(viejo,2026,12,8);n=L.c.planSyncDerived(copia(n),s); // como al bajar de la nube
    assert.deepEqual(copia(n.fixed),viejo.fixed,"ni prueba ni marca reescritas");
    assert.equal(conQue(L,n,2026,11,"2026-12-08"),"2026-12-02");assert.equal(conQue(L,n,2026,12,"2026-12-08"),null);
    assert.equal(saldo(L,n),saldo(B,viejo));
    cargo(n,"2026-12-30",{ve:"ambos"});assert.equal(conQue(L,n,2026,12,"2026-12-31"),"2026-12-30");unoSolo(L,n,"2026-12-31","guardado");
  }],
  ["El otro móvil, sin extracto, lee lo mismo por la prueba",L=>["2026-12-02","2026-11-30"].forEach(d=>{
    const dia=d==="2026-12-02"?30:1,s=estado({ve:"extracto",recibo:{day:dia},cargos:[d]});L.pon("2026-12-08");
    const n=L.c.reconcileFixedPaymentProofs(s,2026,12,8);assert.notEqual(n,s);assert.equal(L.c.reconcileFixedPaymentProofs(n,2026,12,8),n,"no reescribe en cada vuelta");
    const marca=L.c.planSyncDerived(copia(n),s).fixed[0];
    assert.equal(marca.paidDay,undefined,"el día 30 de noviembre no es un día de diciembre: no se guarda como tal");
    const otro=copia(n);otro.bankTx=[];otro.expenses=otro.expenses.filter(e=>e.amount<0);
    const mes=dia===30?11:12;assert.equal(conQue(L,otro,2026,mes,"2026-12-08"),d);assert.equal(conQue(L,otro,2026,mes===11?12:11,"2026-12-08"),null);
  })],
  ["Agua, luz o gas con otra cifra y cobro a primeros",L=>{
    const luz={id:"gim",name:"LUZ SINTETICA",category:"luz",amount:50},c=(d,importe)=>[d,{nombre:"LUZ SINTETICA",cat:"luz",importe}];
    const s=estado({recibo:luz,cargos:[c("2026-10-30",48),c("2026-12-02",55)]});
    assert.equal(conQue(L,s,2026,11,"2026-12-08"),"2026-12-02");assert.equal(conQue(L,s,2026,12,"2026-12-08"),null);unoSolo(L,s,"2026-12-08","luz");
  }],
  ["La lista: el cobrado el mes siguiente va con su día y su mes, y en Gastos es un recibo",L=>{
    const s=estado({cargos:["2026-10-30","2026-12-02"]});L.pon("2026-12-08");
    const x=L.c.planChargesMonth(s,11,2026,31).paidBills.find(r=>r.id==="fixed_gim");
    assert.deepEqual([x.day,x.dayMes,x.ord],[2,12,32]);
    assert.equal(L.c.expenseBucket(s.expenses.at(-1),s),"recibo");assert.equal(L.c.expenseCountsBudget(s.expenses.at(-1),s),false);
    // Con la marca que pone la sincronización, y recordando la respuesta: al llegar el cargo de noviembre deja de cruzar.
    const x2={...s.expenses.at(-1),reciboId:"gim"},m={...s,expenses:s.expenses.slice(0,-1).concat(x2)};
    assert.equal(L.c.cargoDeReciboFirme(x2,m),true);
    const dos={...m,expenses:m.expenses.concat({...x2,id:"kz",extId:"r-kz",date:"2026-12-03"})};
    assert.equal(L.c.cargoDeReciboFirme(x2,dos),false,"con dos en diciembre ya no se sabe cuál es");
  }],
  ["El del día 1 cobrado el 30 ya es un recibo el mismo día 30",L=>{
    const s=estado({recibo:{day:1},cargos:["2026-11-01","2026-11-30"]});
    assert.equal(gastadoMes(L,s,"2026-11-30"),0);
  }],
  ["Ciclo que empieza el 1: el del 30 cobrado el 2 es de ese ciclo",L=>{
    const s=estado({ciclo:true,cargos:["2026-10-30","2026-12-02"]});
    s.flows[0].day=1;s.expenses=["2026-10-01","2026-11-01","2026-12-01"].map(NOMINA).concat(s.expenses.filter(e=>e.amount>0));
    // Diciembre lleva los dos: el de noviembre, que salió el 2, y el suyo del 30.
    assert.deepEqual(plan(L,s,"2026-12-08"),{rec:10000,gastado:0,libre:140000});
  }],
  ["¿Te llega? del 1 al 4: el de noviembre que aún no ha salido sigue restando",L=>{
    const s=leida("2026-12-01T09:00",{cargos:["2026-10-30"]});
    ["2026-12-01","2026-12-02","2026-12-04"].forEach(h=>assert.deepEqual(deAlLado(L,s,h),[[-5000,11,false]],h));
    assert.deepEqual(deAlLado(L,s,"2026-12-05"),[],"pasados cuatro días ya no se espera");
    // El suyo de diciembre sigue aparte, una vez.
    assert.deepEqual(paseo(L,s,"2026-12-02").filter(e=>!e.deMes).map(e=>[cents(e.amt),e.day]),[[-5000,30]]);
    const b=hoja(L,s,"2026-12-02");assert.deepEqual([cents(b.antes),b.antesMes,cents(b.pend),cents(b.sinRestar)],[5000,11,5000,0]);
    // Al salir, la lectura de antes aún no lo sabe; la siguiente sí.
    const sale=cargo(leida("2026-12-01T09:00",{cargos:["2026-10-30"]}),"2026-12-02",{ve:"extracto"});
    assert.deepEqual(deAlLado(L,sale,"2026-12-02"),[[-5000,11,true]]);
    assert.deepEqual([cents(hoja(L,sale,"2026-12-02").antes),cents(hoja(L,sale,"2026-12-02").sinRestar)],[0,5000]);
    assert.deepEqual(deAlLado(L,{...sale,...lectura("2026-12-03T09:00",sale)},"2026-12-03"),[]);
  }],
  ["¿Te llega? no resta el de noviembre si ya se restó, si no toca o si nunca se ha visto cobrar",L=>{
    const no=(s,n)=>assert.deepEqual(deAlLado(L,s,"2026-12-02"),[],n), oct={cargos:["2026-10-30"]};
    no(leida("2026-11-29T09:00",oct),"leído antes de su día: lo restó el cierre del mes");
    no(estado(oct),"sin lectura del banco");
    no(leida("2026-12-01T09:00",{}),"el banco nunca lo ha cobrado con ese nombre");
    no(leida("2026-12-01T09:00",{cargos:["2026-10-30","2026-11-30"]}),"ya cobrado");
    no(leida("2026-12-01T09:00",{cargos:["2026-10-15"],recibo:{day:15}}),"es de mitad de mes");
    no(leida("2026-12-01T09:00",{...oct,recibo:{pagadoAMano:{[2026*12+11]:30}}}),"marcado pagado a mano");
    // Sin recibos en diciembre, el banco sale igual en la hoja con lo de noviembre.
    const bi=leida("2026-12-01T09:00",{cargos:["2026-09-30"],recibo:{freq:"bimestral",months:[1,3,5,7,9,11]}});
    assert.deepEqual(deAlLado(L,bi,"2026-12-02"),[[-5000,11,false]]);assert.equal(cents(hoja(L,bi,"2026-12-02").antes),5000);
  }],
  ["¿Te llega? con el del día 1 cobrado el 30: una vez, y ninguna cuando ya se leyó",L=>{
    const s=leida("2026-11-30T09:00",{recibo:{day:1},ve:"extracto",cargos:["2026-11-01","2026-11-30"]});
    assert.deepEqual(deAlLado(L,s,"2026-11-30"),[[-5000,12,true]]);
    const d={...s,...lectura("2026-12-01T09:00",s)};
    ["2026-12-01","2026-12-20"].forEach(h=>assert.deepEqual(paseo(L,d,h),[],h));
    // En la cuenta de gastar, su fila de Gastos ya lo ha bajado.
    const g=leida("2026-11-30T09:00",{recibo:{day:1},cargos:["2026-11-01"]});g.accounts[0].role="ambos";cargo(g,"2026-11-30",{ve:"aviso"});
    L.pon("2026-11-30");if(L.c.expenseCountsCash(g.expenses.at(-1),g)) assert.deepEqual(deAlLado(L,g,"2026-11-30"),[]);
  }],
  ["El aviso de mañana calla si el cargo que salió ya es el del mes que viene",L=>{
    const s=estado({recibo:{day:4},cargos:["2026-11-04","2026-11-30"]});L.pon("2026-11-30");
    const avisa=(x,dia)=>L.c.cobradoAdelantado(x,"sabadell","GIMNASIO SINTETICO",50,2026,11,30,dia,x.fixed[0]);
    assert.equal(avisa(s,4),true);
    assert.equal(avisa(estado({recibo:{day:4},cargos:["2026-11-04"]}),4),false);
    const x=estado({recibo:{day:4},cargos:["2026-12-04","2026-12-31"]});L.pon("2026-12-31");
    assert.equal(L.c.cobradoAdelantado(x,"sabadell","GIMNASIO SINTETICO",50,2026,12,31,4,x.fixed[0]),true,"fin de año");
  }],
  ["La ficha del cargo dice de qué recibo es aunque sea del mes de al lado",L=>MODOS.filter(ve=>ve!=="extracto").forEach(ve=>{
    const s=estado({ve,cargos:["2026-10-30","2026-12-02"]}),x=s.expenses.at(-1);L.pon("2026-12-08");
    assert.equal((L.c.expensePaymentRelationUI(s,x)||{}).id,"gim",ve);
    assert.equal(L.c.paymentEvidenceUI(s,2026,11,30).byExpense.get(x.id).id,"gim",ve);
    assert.equal(L.c.paymentEvidenceUI(s,2026,12,8).byExpense.has(x.id),false,ve);assert.equal(L.c.paymentEvidenceUI(s,2026,12,8).confirmed.fixed_gim,false,ve);
    // Con la prueba ya guardada bajo noviembre se busca la fila por su identidad.
    const g=L.c.reconcileFixedPaymentProofs(s,2026,12,8);assert.equal((L.c.expensePaymentRelationUI(g,x)||{}).id,"gim",ve+" guardado");
    const u=estado({ve,recibo:{day:1},cargos:["2026-11-01","2026-11-30"]});L.pon("2026-11-30");
    assert.equal((L.c.expensePaymentRelationUI(u,u.expenses.at(-1))||{}).id,"gim",ve+" día 1");
  })],
];
/* IDENTIDAD: un cargo solo cambia de mes si se sabe que es el de ese recibo. Dos datos conocidos y distintos (banco,
   cuenta o referencia) no son nunca el mismo cargo; si falta el dato, manda lo de la publicada. Cada caso dice qué
   fila paga noviembre y cuál diciembre, aquí y en la publicada. */
const X="2026-12-02",HOY="2026-12-08",G="GIMNASIO SINTETICO";
const F=(id,d,o={})=>({id,date:d,merchant:G,obName:G,amount:50,ent:"sabadell",category:"deporte",source:"ob",status:"BOOK",...o});
const T=(id,d,o={})=>({id,ent:"sabadell",date:d,merchant:G,amount:50,status:"BOOK",...o});
const casa=(filas,txs,o={})=>{ const s=estado(o);s.expenses=s.expenses.concat([F("oct","2026-10-30",{extId:"r-oct"})],filas);s.bankTx=txs||[];
  s.accounts=[{id:"sb",ent:"sabadell",name:"Recibos",value:3000,role:"fijos",bankIban:"CTA-A"},{id:"sd",ent:"sabadell",name:"Diaria",value:500,role:"diaria",spendFrom:true,bankIban:"CTA-B"},{id:"bb",ent:"bbva",name:"Otra",value:800,role:"fijos",bankIban:"CTA-C"}];return s; };
const OTRO={otros:[{id:"gim2",name:G,amount:50,freq:"mes",day:30,account:"bbva",category:"deporte"}]},O2=F("o2","2026-10-30",{extId:"r-o2",ent:"bbva"});
const guardada=(L,s)=>{ L.pon(HOY);return copia(L.c.reconcileFixedPaymentProofs(s,2026,12,8)); };
const AVISO={source:"wallet",status:undefined,obName:undefined};
const EJES=[
  ["banco: el mismo",()=>casa([F("a",X,{extId:"r1"})]),"a -","- a"],
  ["banco: otro",()=>casa([F("a",X,{extId:"r1",ent:"bbva"})]),"- a","- a"],
  ["banco: no se sabe",()=>casa([F("a",X,{ent:undefined})]),"- -","- -"],
  ["cuenta: la de los recibos",()=>casa([F("a",X,{extId:"r1",obAcc:"CTA-A"})]),"a -","- a"],
  ["cuenta: otra del mismo banco",()=>casa([F("a",X,{extId:"r1",obAcc:"CTA-B"})]),"- a","- a"],
  ["cuenta: otra del mismo banco, solo extracto",()=>casa([],[T("r1",X,{acc:"CTA-B"})]),"- r1","- r1"],
  ["cuenta: no se sabe",()=>casa([],[T("r1",X)]),"r1 -","- r1"],
  ["cuenta: la fila en una y el extracto en otra",()=>casa([F("a",X,{obAcc:"CTA-A"})],[T("r1",X,{acc:"CTA-B"})]),"- r1","- r1"],
  ["referencia: la misma",()=>casa([F("a",X,{extId:"r1"})],[T("r1",X)]),"r1 -","- r1"],
  ["referencia: distinta",()=>casa([F("a",X,{extId:"r1"})],[T("r2",X)]),"- r2","- r2"],
  ["referencia: falta en la fila",()=>casa([F("a",X)],[T("r1",X)]),"r1 -","- r1"],
  ["referencia: falta en las dos",()=>casa([F("a",X)],[T(null,X)]),"tx -","- tx"],
  ["gemelos: dos iguales el mismo día, con referencia",()=>casa([F("a",X,{extId:"r1"}),F("b",X,{extId:"r2"})]),"- -","- -"],
  ["gemelos: dos iguales el mismo día, sin referencia",()=>casa([F("a",X),F("b",X)]),"- -","- -"],
  ["gemelos: en el extracto",()=>casa([],[T("r1",X),T("r2",X)]),"- -","- -"],
  ["origen: aviso del móvil",()=>casa([F("a",X,AVISO)]),"a -","- a"],
  ["origen: aviso y apunte del banco",()=>casa([F("a",X,AVISO),F("b","2026-12-03",{extId:"r1"})]),"b -","- b"],
  ["origen: a mano, sin banco",()=>casa([F("a",X,{source:"manual",ent:undefined,status:undefined,obName:undefined})]),"- -","- -"],
  ["origen: pendiente en el banco",()=>casa([F("a",X,{status:"PDNG",obPending:true})]),"- -","- -"],
  ["extracto: falta un tramo, queda la fila",()=>casa([F("a",X,{extId:"r1"})],[T("r-oct","2026-10-30")]),"a -","- a"],
  ["extracto: solo la prueba, como baja de la nube",L=>{ const s=L.c.slimForCloud(guardada(L,casa([F("a",X,{extId:"r1"})],[T("r1",X)])));
    return {...s,bankTx:[],expenses:[]}; },"r1 -","- r1"],
  ["prueba guardada y otro cargo con otra referencia",L=>{ const s=guardada(L,casa([],[T("r1",X)]));
    return {...s,bankTx:[],expenses:s.expenses.concat(F("z",X,{extId:"r9"}))}; },"r1 -","- r1"],
  ["prueba guardada y otro cargo al día siguiente",L=>{ const s=guardada(L,casa([],[T("r1",X)]));
    return {...s,bankTx:s.bankTx.concat(T("r9","2026-12-03"))}; },"r1 r9","- -"],
  ["dos recibos iguales en dos bancos: cada uno, el suyo",()=>casa([F("a",X,{extId:"r1"}),F("b",X,{extId:"r2",ent:"bbva"}),O2],[],OTRO),"a - b -","- - - -"],
  ["dos recibos iguales en dos bancos: solo cobra uno",()=>casa([F("a",X,{extId:"r1"}),O2],[],OTRO),"a - - -","- - - -"],
  ["dos recibos iguales en dos bancos: uno a su día y el otro el 2",()=>casa([F("a",X,{extId:"r1"}),F("b","2026-11-30",{extId:"r2",ent:"bbva"}),O2],[],OTRO),"- - - -","- - - -"],
  ["dos recibos iguales en dos bancos, con la misma referencia",()=>casa([],[T("r1",X),T("r1",X,{ent:"bbva"})],OTRO),"r1 - r1 -","- r1 - r1"],
];
const quien=(V,s,id,m)=>{ const r=st(V,s,2026,m,HOY,id),p=r.proof;
  return !r.paid?"-":p?(p.key?p.key.split("|").pop():p.expenseId||"prueba"):r.bankTx?r.bankTx.id||"tx":r.expense?r.expense.id:"dia"+r.day; };
const eje=(V,f)=>{ const s=f(V);V.pon(HOY);return {s,sale:s.fixed.map(x=>quien(V,s,x.id,11)+" "+quien(V,s,x.id,12)).join(" ")}; };
EJES.forEach(([n,f,sale,antes])=>SUITE.push(["Identidad · "+n,(L,B)=>{
  const a=eje(L,f),b=eje(B,f),antesDe=JSON.stringify(a.s);
  assert.equal(a.sale,sale,"quién paga noviembre y diciembre");assert.equal(b.sale,antes,"en la publicada");
  unoSolo(L,a.s,HOY,n);
  assert.deepEqual(a.s.accounts.map(x=>cents(L.c.saldoCuentaMostrada(x,L.c.insumosSaldoGasto(a.s)))),b.s.accounts.map(x=>cents(B.c.saldoCuentaMostrada(x,B.c.insumosSaldoGasto(b.s)))),"el saldo no se mueve");
  assert.ok(gastadoMes(L,a.s,HOY)<=gastadoMes(B,b.s,HOY),"no cuenta más gasto que la publicada");
  assert.equal(JSON.stringify(a.s),antesDe,"leer no escribe");
}]));
SUITE.push(["Identidad · dos gemelos y uno no es este recibo: cruza el otro",L=>{
  const s=casa([F("a",X,{extId:"r1"}),F("b",X,{extId:"r2"})]);s.reciboNo=["gim|#b|"+L.c.reciboNoIdentidad(s.expenses.at(-1))];
  L.pon(HOY);assert.equal(quien(L,s,"gim",11)+" "+quien(L,s,"gim",12),"a -");
  unoSolo(L,s,HOY,"vetado");
}]);
function correr(L,B,callado){
  const caen=[];
  SUITE.forEach(([n,f])=>{ try{ f(L,B);if(!callado) console.log("✓ "+n); }catch(e){ caen.push(n);if(!callado) console.log("✗ "+n+"\n  "+String(e.message).slice(0,500)); } });
  return caen;
}
/* AZAR: 1 o 2 recibos que vencen entre el 25 y el 5, con cada cobro de 6 días antes a 6 después. Hasta 4 días, el mes
   que paga cada cargo se sabe de antemano; más lejos solo se exige que ninguno pague dos. Y siempre: el saldo pintado,
   igual que en la publicada, y leer no escribe. */
function azar(sem){ let a=sem>>>0;return ()=>{ a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296; }; }
function historia(L,B,sem){
  const r=azar(sem),en=(a,b)=>a+Math.floor(r()*(b-a+1)),cerca=r()<.6,tope=cerca?4:6,hoy=fecha(2026,12,en(1,62)),s=estado({ciclo:r()<.5,recibo:{amount:50}}),espera=[];
  s.fixed=[["gim","GIMNASIO SINTETICO",50],["aca","ACADEMIA INVENTADA",r()<.5?50:72.5]].slice(0,en(1,2)).map(([id,name,amount])=>({id,name,amount,freq:"mes",day:r()<.6?en(25,31):en(1,5),account:"sabadell",category:"deporte"}));
  const ve=MODOS[en(0,2)];
  s.fixed.forEach(f=>{ for(let t=2026*12+9;t<=2027*12+2;t++){
    const y=Math.floor((t-1)/12),m=(t-1)%12+1,d=fecha(y,m,Math.min(f.day,ultimo(y,m))+(r()<.35?0:en(-tope,tope)));
    if(r()<.08||d>hoy){ espera.push([f.id,y,m,null]);continue; }
    cargo(s,d,{ve,nombre:f.name,importe:f.amount});espera.push([f.id,y,m,d]);
  } });
  const antes=JSON.stringify(s),nota="semilla "+sem+" "+hoy;
  unoSolo(L,s,hoy,nota);
  if(cerca) espera.forEach(([id,y,m,d])=>{
    // Un vencimiento sin cobro no se queda el de otro mes salvo que caiga dentro del suyo: solo se afirman los que tienen.
    if(d) assert.equal(conQue(L,s,y,m,hoy,id),d,nota+": "+id+" "+m+"/"+y);
  });
  if(cerca) assert.equal(gastadoMes(L,s,hoy),0,nota+": un cargo de recibo no es gasto del día a día");
  L.pon(hoy);B.pon(hoy);assert.equal(saldo(L,s),saldo(B,s),nota+": saldo");
  const H=hoy.split("-").map(Number),sinc=V=>V.c.planSyncDerived(copia(V.c.reconcileFixedPaymentProofs(s,H[0],H[1],H[2])),s);
  assert.equal(saldo(L,sinc(L)),saldo(B,sinc(B)),nota+": saldo tras sincronizar");
  assert.equal(JSON.stringify(s),antes,nota+": leer no escribe");
}
const L=carga(disco),B=carga(deGit);
const caen=correr(L,B);
const N=Number(process.env.AELY_HISTORIAS)||2000;let malas=0;
for(let i=1;i<=N;i++) try{ historia(L,B,i); }catch(e){ if(++malas<=6) console.log("✗ historia: "+String(e.message).split("\n").slice(0,6).join(" ")); }
console.log(N+" historias, "+malas+" mal");
if(process.env.AELY_SOLO_CASOS){ process.exit(caen.length||malas?1:0); }
const MUTANTES=[
  ["Cruza a cualquier distancia","otro.dias<=CUOTA_DIAS&&","true&&"],
  ["Cruza a tres días y no a cuatro","otro.dias<=CUOTA_DIAS&&","otro.dias<CUOTA_DIAS&&"],
  ["No mira el mes de antes","antes.dias<=suyo.dias&&antes.dias<=luego.dias?antes:","false?antes:"],
  ["No mira el mes de después","luego.dias<suyo.dias?luego:null","null"],
  ["Cruza aunque aquel mes ya tenga su cargo","&&!(ocupado&&ocupado(otro.y,otro.m))",""],
  ["El cargo que cruza paga además su mes","if(salen.length) delMes=","if(false) delMes="],
  ["La fila que cruza paga además su mes","||fixedPaymentSale(salen,expenseBankOf(x),x,true)) return false;",") return false;"],
  ["Nadie recibe el cargo que cruza","llega=fixedPaymentLlega(s,e,y,m,today);","llega=null;"],
  ["El enlace a mano no manda","&&(f.id!==e.id||p.kind===\"expense\")","&&f.id!==e.id"],
  ["La fila de otro cruza igual","if(cs.length!==1||cs[0].duda) return;","if(cs.length!==1) return;"],
  ["El recibo de nombre más largo no cuenta","||!fixedPaymentCruceSuyo(s,e,y,m,l,x)) return;",") return;"],
  ["Enlazar a mano el que cruzaba mueve el saldo","return cruza(s)?conSaldoMostrado(s,con):con;","return con;"],
  ["Deshacer ese enlace mueve el saldo","return cruza(suelto)?conSaldoMostrado(s,suelto):suelto;","return suelto;"],
  ["El cobrado este mes por el recibo del anterior es gasto","const paso=t<y*12+m ? -1 :","const paso=t<y*12+m ? 1 :"],
  ["Lo guardado se borra al sincronizar","||e.paymentProofs[ym].kind===\"book\"&&fixedPaymentPruebaCruza(s,e,e.paymentProofs[ym]))return e;",")return e;"],
  ["Guarda como día del mes el de otro mes","if(status.mes) return false;",""],
  ["La marca vieja paga su mes","if(persisted&&fixedPaymentCruces","if(false&&fixedPaymentCruces"],
  ["El mes anterior no deja prueba","if(previo&&!Object","if(false&&!Object"],
  ["El cobrado el mes siguiente va el primero de la lista","mes===m%12+1?","false?"],
  ["El que cruza es gasto del día a día","return !!c || reciboPagadoCon","return reciboPagadoCon"],
  ["Plan no mira el mes de antes del ciclo","suyos.concat(mesSig,mesAnt)","suyos.concat(mesSig)"],
  ["¿Te llega? olvida el de noviembre","[-1,1].forEach(function(paso){\n      const l=","[1].forEach(function(paso){\n      const l="],
  ["¿Te llega? lo resta aunque el cierre ya lo restara","if(paso<0&&!(leidoMs>=vencido)||","if("],
  ["¿Te llega? lo espera sin fin","/864e5)>CUOTA_DIAS) return null;","/864e5)>99) return null;"],
  ["¿Te llega? resta el que nunca se ha visto cobrar","if(!visto) return null;",""],
  ["¿Te llega? lo resta después de leído","leidoMs>=reciboCobradoEl(st,st.day,Y,M,1)) return null;","false) return null;"],
  ["La lectura no sabe en qué mes salió","const k=st&&st.mes?(st.mes-m+18)%12-6:0;","const k=0;"],
  ["La hoja no enseña lo de noviembre","antes:antes, antesMes","antes:0, antesMes"],
  ["El aviso no mira la ficha","if(s&&fijo&&fixedPaymentLlega","if(false&&fixedPaymentLlega"],
  ["La ficha no busca en el mes de al lado","return c&&paymentEvidenceUI(","return null&&paymentEvidenceUI("],
  ["La fila se busca en el mes que no es","index=k?fixedPaymentExpenses(","index=false?fixedPaymentExpenses("],
  ["Otra referencia o cuenta es el mismo cargo","return x.ref!=null&&o.ref!=null&&x.ref!==o.ref||x.acc!=null&&o.acc!=null&&x.acc!==o.acc;","return false;"],
  ["Cruza el de otra cuenta del banco","return a!=null&&known.length>0&&known.indexOf(a)<0;","return false;"],
  ["El extracto de otra cuenta cruza","aviso:false,duda:fixedPaymentOtraCuenta(s,bank,tx)}","aviso:false,duda:false}"],
  ["Otro cargo le quita el mes a la prueba guardada","if(cs.length>1&&ya&&ya.kind===\"book\")","if(false)"],
  ["El calcado con otra referencia paga el otro mes","(duda||!fixedPaymentEsOtro(c,x))","!fixedPaymentEsOtro(c,x)"],
  ["Plan busca el año al revés","(mes-mm.m>6?-1:mes-mm.m<-6?1:0)","(mes>mm.m?-1:0)"],
];
let vivos=0;
MUTANTES.forEach(([n,de,a],i)=>{
  let puesto=0;
  const M=carga(disco,(f,src)=>{ const k=src.split(de).length-1;if(!k) return src;assert.equal(k,1,"ancla repetida: "+n);puesto=1;return src.replace(de,()=>a); });
  assert.equal(puesto,1,"el mutante «"+n+"» ya no encaja: actualízalo");
  let cae=correr(M,B,true)[0];
  for(let j=1;!cae&&j<=400;j++) try{ historia(M,B,j); }catch(e){ cae="historia "+j; }
  if(!cae) vivos++;console.log((cae?"☠ ":"✗ SOBREVIVE ")+n+(cae?" ← "+cae:""));
});
console.log("En la publicada caen: "+correr(B,B,true).length+" de "+SUITE.length);
if(caen.length||malas||vivos) process.exit(1);
