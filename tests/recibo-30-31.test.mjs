// EL RECIBO DEL 30 QUE EL BANCO COBRA EL 2 (23/12/2026, #1162). Un cargo es del vencimiento más cercano de su recibo.
// Se compara con el código publicado justo antes (`BASE`, el mismo mecanismo de `recibo-invariante`): lo que cambia es
// a qué mes pertenece un cargo, nunca cuántos recibos paga ni el saldo del banco. Todo inventado.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {execFileSync} from "node:child_process";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";

const BASE="eafaae5f9";
const disco=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const deGit=f=>execFileSync("git",["show",BASE+":"+f],{encoding:"utf8",maxBuffer:3e7,cwd:new URL("..",import.meta.url)});
function carga(src,muta){
  const js=JSON.parse(src("src/build-order.json")).map(f=>muta?muta(f,src("src/modules/"+f)):src("src/modules/"+f)).join("\n");
  const c=loadPureLogic(src("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js)),reloj={t:0};
  // «¿Te llega?» banco a banco vive con las pantallas, que la lógica pura no carga.
  const v14=muta?muta("14-v4-screens.js",src("src/modules/14-v4-screens.js")):src("src/modules/14-v4-screens.js"),i=v14.indexOf("function planRecibosBancos(");
  vm.runInContext(v14.slice(i,v14.indexOf("\n}",i)+2),c);
  // Lo pendiente del mes y el previsto son el cálculo de verdad de la app, sacado de su pantalla (como en `recibos-240-saldo`).
  const v11=muta?muta("11-app-main.js",src("src/modules/11-app-main.js")):src("src/modules/11-app-main.js"),t0=v11.indexOf("const totals=useMemo(()=>{"),t1=v11.indexOf("\n\n  const budgetMonth=",t0);
  assert.ok(t0>0&&t1>t0,"el cálculo de totales");c.__totales=vm.runInContext("(function(state,calendarDay){"+v11.slice(t0,t1)+";return totals;})",c);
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
// La lectura de verdad: el banco dice `v` euros a esa hora y la versión `V` ancla con ello la cuenta de recibos.
const lee=(V,s,t,v)=>{ V.pon(t.slice(0,10));const at=new Date(t+":00+01:00").toISOString();
  return copia(V.c.applyBankBalances({...copia(s),obBalAt:{"Banco Sabadell":at}},[{aspsp:"Banco Sabadell",ok:true,balanceAt:at,accounts:[{uid:"u1",iban:"ES00SINT",ok:true,balances:[{type:"ITAV",amount:String(v),currency:"EUR"}]}]}]).state); };
const pendiente=(L,s,hoy)=>{ L.pon(hoy);return cents(L.c.__totales(s,hoy).pendingByBank.sabadell||0); };
const paseo=(L,s,hoy)=>{ L.pon(hoy);const [y,m,d]=hoy.split("-").map(Number);return copia(L.c.pendingWalkEvents(s,y,m,d)).filter(e=>e.id==null); };
const deAlLado=(L,s,hoy)=>paseo(L,s,hoy).filter(e=>e.deMes).map(e=>[cents(e.amt),e.deMes,!!e.sinRestar]);
const hoja=(L,s,hoy)=>{ const [y,m,d]=hoy.split("-").map(Number),evs=paseo(L,s,hoy),r=L.c.minWalk(3000,evs);
  return L.c.planRecibosBancos({evsByBank:{sabadell:evs},bankBal:{sabadell:3000},minByBank:{sabadell:r.min},minDayByBank:{}},L.c.planChargesMonth(s,m,y,d),null).find(b=>b.bank==="sabadell"); };
/* EL MÓVIL SIN EXTRACTO: recibe los recibos con sus pruebas, pero ni el extracto ni (aquí) las filas de Gastos. `alDia`
   sincroniza como la app cada semana, desde `desde` y hasta `hoy`, con la versión que se le dé. */
const VENCE=[[2026,10],[2026,11],[2026,12],[2027,1],[2027,2]];
const sinBanco=s=>copia({...s,bankTx:[],expenses:s.expenses.filter(e=>e.amount<0)});
function alDia(V,s,hoy,desde="2026-09-25",mira){
  const dias=[];for(let t=Date.parse("2026-09-25");t<Date.parse(hoy);t+=7*864e5) dias.push(new Date(t).toISOString().slice(0,10));
  dias.filter(f=>f>desde).concat(hoy).forEach(f=>{
    V.pon(f);const ve={...s,bankTx:s.bankTx.filter(x=>x.date<=f),expenses:s.expenses.filter(x=>x.date<=f)};
    const g=V.c.reconcileFixedPaymentProofs(ve,...f.split("-").map(Number)),r=V.c.planSyncDerived(g,ve);
    if(mira) mira(ve,g,f);
    s={...s,fixed:copia(r.fixed),accounts:copia(r.accounts)};
  });
  return s;
}
const FEB="2027-02-28",CAJON=2027*12+2,MANO="GIMNASIO EJEMPLO MANUAL",LLENOS=[[30,false],[30,true],[31,false],[31,true]];
const pruebas=s=>copia(s.fixed[0].paymentProofs||{}),lee5=(L,s)=>VENCE.map(([y,m])=>conQue(L,s,y,m,FEB));
const apartada=s=>"v"+CAJON+"|"+pruebas(s)[CAJON].identity,enlaza=(V,s,x,id="gim")=>{ V.pon(FEB);return V.c.linkFixedPayment(s,x,id,2027,2,28); };
// Los cinco cajones como los deja la publicada, y dos cargos de febrero sin emparejar.
function lleno(B,day,ex){
  let s=estado({recibo:{day},ve:"extracto",cargos:["2026-11-02","2026-12-02","2027-01-02","2027-02-02"]});
  VENCE.slice(1).forEach(([y,m])=>{ B.pon(y+"-"+String(m).padStart(2,"0")+"-08");s=B.c.reconcileFixedPaymentProofs(s,y,m,8); });
  s={...copia(s),bankTx:ex?copia(s.bankTx):[]};cargo(s,"2027-02-28",{id:"b",nombre:MANO});cargo(s,"2027-02-27",{id:"c",nombre:MANO});return s;
}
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
  ["Sin extracto: varios meses tarde con las pruebas de la 331, los mismos que con él",(L,B)=>[30,31].forEach(day=>[["2026-11-02","2026-12-02","2027-01-02","2027-02-02"],["2026-11-02","2027-01-02","2027-02-02"],["2026-11-02","2026-12-02","2027-02-01"]].forEach(ds=>{
    const con=alDia(B,estado({recibo:{day},ve:"extracto",cargos:ds}),"2027-02-10"),off=sinBanco(con),hoy="2027-02-10",nota=day+" "+ds.join(" "),f0=JSON.stringify(off);
    assert.equal(Object.keys(off.fixed[0].paymentProofs).length,ds.length,nota);
    const lee=(V,s)=>VENCE.map(([y,m])=>conQue(V,s,y,m,hoy));
    assert.deepEqual(lee(L,off),lee(L,con),nota);assert.deepEqual(lee(L,off).filter(Boolean),ds,nota);unoSolo(L,off,hoy,nota);
    assert.equal(JSON.stringify(off),f0,nota+": leer no escribe");assert.deepEqual(lee(L,copia(off)),lee(L,con),nota+": recargado");
    // Plan, Gastos, «¿Te llega?» y el saldo: lo mismo que el móvil con extracto, y el saldo, además, el de la 331.
    assert.deepEqual(plan(L,off,hoy),plan(L,con,hoy),nota);assert.equal(gastadoMes(L,off,hoy),gastadoMes(L,con,hoy),nota);
    L.pon(hoy);B.pon(hoy);assert.equal(saldo(L,off),saldo(L,con),nota);assert.equal(saldo(L,off),saldo(B,off),nota);
    const lo={...off,...lectura("2027-02-09T09:00",off)},lc={...con,...lectura("2027-02-09T09:00",con)};assert.deepEqual(paseo(L,lo,hoy),paseo(L,lc,hoy),nota);
  }))],
  ["Sin extracto: el que ya está al día guarda lo que la 331 dejaba fuera, sin pisar nada",(L,B)=>{
    const ds=["2026-10-30","2026-12-02","2026-12-30","2027-01-29"],hoy="2027-02-10",b=alDia(B,estado({ve:"extracto",cargos:ds}),"2026-12-20");
    const s=alDia(L,b,hoy,"2026-12-20"),off=sinBanco(s),de=q=>Object.values(q.fixed[0].paymentProofs).map(p=>p.date).sort();
    assert.deepEqual(de(b),ds.slice(0,2));assert.deepEqual(de(s),ds);
    assert.deepEqual(VENCE.map(([y,m])=>conQue(L,off,y,m,hoy)),["2026-10-30","2026-12-02","2026-12-30","2027-01-29",null]);unoSolo(L,off,hoy,"mixta");
    // Lo que ya estaba sigue en su cajón, y repetir no añade nada.
    Object.keys(b.fixed[0].paymentProofs).forEach(k=>assert.deepEqual(s.fixed[0].paymentProofs[k],b.fixed[0].paymentProofs[k]));
    L.pon(hoy);assert.equal(L.c.reconcileFixedPaymentProofs(s,2027,2,10),s);
  }],
  ["Sin extracto: el del día 1 cobrado el 30 se guarda ese día",L=>{
    const s=alDia(L,estado({recibo:{day:1},ve:"extracto",cargos:["2026-11-01","2026-11-30"]}),"2026-11-30");
    assert.equal(conQue(L,sinBanco(s),2026,12,"2026-12-05"),"2026-11-30");assert.equal(conQue(L,sinBanco(s),2026,11,"2026-12-05"),"2026-11-01");
  }],
  ["La prueba lleva la fecha del cargo, y moverla de cajón no borra la de otro mes",(L,B)=>{
    // Cobrado el 1/12 (es de noviembre) y apuntado el 5: por la fecha del banco sería de diciembre.
    const s=estado({recibo:{day:28}});cargo(s,"2026-12-01",{ve:"ambos",contable:"2026-12-05"});
    const off=sinBanco(alDia(L,s,"2026-12-08"));assert.deepEqual([11,12].map(m=>!!conQue(L,off,2026,m,"2026-12-08")),[true,false]);
    // Día 1: la 331 dejó el de marzo (27/2) en febrero; el de febrero, cobrado el 30/1 y apuntado el 3/2, va a otro cajón.
    const t=estado({recibo:{day:1}});cargo(t,"2027-01-01",{ve:"ambos"});cargo(t,"2027-01-30",{ve:"ambos",contable:"2027-02-03"});cargo(t,"2027-02-27",{ve:"ambos"});
    const b=alDia(B,t,"2027-02-28"),de=q=>Object.values(q.fixed[0].paymentProofs).map(p=>p.date).sort(),todas=["2027-01-01","2027-02-03","2027-02-27"];
    assert.deepEqual(de(b),["2027-01-01","2027-02-27"]);L.pon("2027-02-28");
    const u=L.c.reconcileFixedPaymentProofs(b,2027,2,28);assert.deepEqual(de(u),todas);assert.deepEqual(de(L.c.reconcileFixedPaymentProofs(u,2027,2,28)),todas);
  }],
  ["Un cargo no deja dos pruebas aunque la suya ya no valga",(L,B)=>{
    const s=alDia(B,estado({ve:"extracto",cargos:["2026-10-30","2026-12-02"]}),"2026-12-08");s.fixed[0].amount=50.4;L.pon("2026-12-08");
    assert.deepEqual(Object.values(L.c.reconcileFixedPaymentProofs(s,2026,12,8).fixed[0].paymentProofs).map(p=>p.date).sort(),["2026-10-30","2026-12-02"]);
  }],
  ["Con las filas de Gastos y otra fecha en el banco, un cargo paga un mes",(L,B)=>[B,L].forEach(V=>{
    const s=estado({recibo:{day:1}});[["2026-10-29","2026-11-02"],["2026-11-30"],["2026-12-29","2027-01-02"]].forEach(([d,contable])=>cargo(s,d,{ve:"ambos",contable}));
    const g=alDia(V,s,"2027-01-08"),con=VENCE.map(([y,m])=>conQue(L,g,y,m,"2027-01-08"));unoSolo(L,g,"2027-01-08","con extracto");
    const f={...g,bankTx:[]};unoSolo(L,f,"2027-01-08","con filas");
    assert.deepEqual(VENCE.map(([y,m])=>!!conQue(L,f,y,m,"2027-01-08")),con.map(Boolean));
  })],
  ["La marca con la fecha del banco no le quita el mes al cargo",L=>{
    const s=estado({recibo:{day:1}});[["2027-01-01"],["2027-01-29","2027-02-01"],["2027-02-27","2027-02-28"]].forEach(([d,contable])=>cargo(s,d,{ve:"ambos",contable}));
    Object.assign(s.fixed[0],{paidYm:2027*12+2,paidDay:28});
    assert.deepEqual([1,2,3].map(m=>conQue(L,s,2027,m,"2027-03-14")),["2027-01-01","2027-02-01","2027-02-28"]);
  }],
  ["Vetar un cargo quita su prueba esté en el cajón que esté, y solo la suya",(L,B)=>{
    const hoy="2026-12-08",s=alDia(B,estado({ve:"ambos",cargos:["2026-10-30","2026-12-02"]}),hoy),x=s.expenses.at(-1);L.pon(hoy);
    const sin=L.c.quitarPagoDelExtracto(s,s.fixed[0],x,2026,11,30,1).state;
    assert.deepEqual(Object.values(sin.fixed[0].paymentProofs||{}).map(p=>p.date),["2026-10-30"]);
    [sin,sinBanco(sin)].forEach(q=>[11,12].forEach(m=>assert.equal(conQue(L,q,2026,m,hoy),null,"veto "+m)));
    // Con la fila marcada y la prueba guardada en el mes que paga (noviembre), no en el del cargo.
    const g=estado({ve:"ambos",cargos:["2026-10-30","2026-12-02"]});g.expenses[g.expenses.length-1]={...g.expenses.at(-1),reciboId:"gim"};
    const l=alDia(L,g,hoy),q=L.c.quitarCargoDeRecibo(l,l.expenses.at(-1).id,1).state;
    assert.deepEqual(Object.values(q.fixed[0].paymentProofs||{}).map(p=>p.date),["2026-10-30"]);
  }],
  ["Enlazar a mano un mes no borra la prueba del mes de al lado",(L,B)=>{
    const hoy="2026-12-20",s=alDia(B,estado({ve:"extracto",cargos:["2026-10-30","2026-12-02"]}),"2026-12-08");L.pon(hoy);
    const x={id:"man",extId:"r-man",date:"2026-12-18",merchant:"OTRO NOMBRE",obName:"OTRO NOMBRE",amount:50,ent:"sabadell",category:"deporte",source:"ob",status:"BOOK"};s.expenses=s.expenses.concat(x);
    const n=L.c.linkFixedPayment(s,"man","gim",2026,12,20),off=sinBanco(n);assert.notEqual(n,s);
    assert.deepEqual([10,11,12].map(m=>conQue(L,off,2026,m,hoy)),["2026-10-30","2026-12-02","2026-12-18"]);
    const u=L.c.linkFixedPayment(n,"man",null,2026,12,20);assert.deepEqual([11,12].map(m=>conQue(L,sinBanco(u),2026,m,hoy)),["2026-12-02",null]);
  }],
  ["Marcado a mano junto a la prueba de otro mes: sincronizar no quita la marca",(L,B)=>{
    // La de octubre, apuntada el 2/11, se guardó en noviembre; después llega su fila con la fecha del cargo, el 30/10.
    const hoy="2026-11-20",s=estado({recibo:{day:20},ve:"extracto",cargos:["2026-11-02"]}),g=alDia(B,s,"2026-11-08");
    Object.assign(g.fixed[0],{paidYm:2026*12+11,paidDay:15});g.expenses=g.expenses.concat(F("oct","2026-10-30",{extId:g.bankTx[0].id}));L.pon(hoy);
    const prev=copia({...g,bankTx:[]}),next=L.c.planSyncDerived({...prev,fixed:prev.fixed.map(f=>({...f,note:"x"}))},prev);
    assert.equal(next.fixed[0].paidDay,15);assert.equal(conQue(L,next,2026,11,hoy),"marca 15");
  }],
  ["Cambiar importe, día o nombre no deja pendiente lo ya cobrado, esté la prueba donde esté",(L,B)=>[{amount:62},{day:15},{name:"OTRO GIMNASIO"}].forEach(p=>{
    const hoy="2027-02-10",s=sinBanco(alDia(B,estado({ve:"extracto",cargos:["2026-11-02","2026-12-02","2027-01-02","2027-02-02"]}),hoy));
    // Y una guardada en el cajón de antes.
    const t=sinBanco(alDia(B,estado({recibo:{day:1},ve:"extracto",cargos:["2026-10-30","2026-11-29"]}),"2026-11-30"));
    assert.equal(t.fixed[0].paymentProofs[2026*12+11].date,"2026-11-29");
    [[s,hoy,[2027,2,10]],[t,"2026-12-10",[2026,12,10]]].forEach(([q,h,hh])=>{
      const antes=VENCE.map(([y,m])=>conQue(L,q,y,m,h));L.pon(h);
      const n=L.c.fixedEditarRecibo(q,"gim",p,"siempre",...hh);assert.notEqual(n,q);
      assert.deepEqual(VENCE.map(([y,m])=>conQue(L,n,y,m,h)),antes,JSON.stringify(p)+" "+h);unoSolo(L,n,h,JSON.stringify(p));
      // Y el otro móvil, con la publicada, no pierde ninguno de esos meses: solo entiende las que quedan atadas al precio nuevo.
      const enB=z=>VENCE.map(([y,m],i)=>antes[i]&&conQue(B,z,y,m,h));assert.deepEqual(enB(n),enB(q),JSON.stringify(p)+" "+h+": en la publicada");
    });
  })],
  ["El saldo sin extracto, con la prueba en otro cajón, es el de la publicada; el previsto no lo espera otra vez",(L,B)=>{
    const hoy="2026-12-29",s=alDia(L,alDia(B,estado({ve:"extracto",cargos:["2026-10-30","2026-12-02","2026-12-29"]}),"2026-12-20"),hoy,"2026-12-20");
    delete s.fixed[0].paidYm;delete s.fixed[0].paidDay;Object.assign(s,lectura("2026-12-29T09:00",s));L.pon("2026-12-30");
    s.accounts=s.accounts.map(a=>({...a,anclaReglas:L.c.selloAncla(a.value,new Date("2026-12-29T09:00:00+01:00").toISOString())}));
    // Con la de noviembre en el cajón de diciembre, y sin ella (se vetó ese cargo): la de diciembre sigue en otro.
    const v=copia(s),k=2026*12+12;assert.equal(v.fixed[0].paymentProofs[k].date,"2026-12-02");delete v.fixed[0].paymentProofs[k];v.bankTx=v.bankTx.filter(x=>x.date!=="2026-12-02");
    // El saldo sin extracto depende del cajón, y así lo calcula también la publicada: cada estado, 50 € arriba o abajo como en ella.
    const lee1=(V,q)=>{ V.pon("2026-12-30");return saldo(V,copia(q)); };
    [[s,450000],[sinBanco(s),455000],[v,455000],[sinBanco(v),450000]].forEach(([q,sale],i)=>{ assert.equal(conQue(L,q,2026,12,"2026-12-30"),"2026-12-29",i+": paga diciembre");
      assert.deepEqual([lee1(L,q),lee1(B,q)],[sale,sale],i+": saldo"); });
    // La víspera de su día, cobrado y leído: ni en su cajón de al lado ni solo apartada sigue pendiente en el previsto.
    const ap=sinBanco(v),c=ap.fixed[0].paymentProofs,q=c[k+1];delete c[k+1];c["v"+(k+1)+"|"+q.identity]=q;
    [v,sinBanco(v),ap].forEach((x,i)=>assert.equal(pendiente(L,x,"2026-12-29"),0,i+": previsto"));
  }],
  ["Un mes en pausa o pagado de otra forma: el saldo es el de la publicada y «¿Te llega?» no resta dos veces el del día 1",(L,B)=>{
    // El del 1 de febrero, cobrado el 29 de enero. En enero no tocaba cobro, y ese cargo ya lo resta el saldo (23/12/2026).
    const P=2027*12+1,pausa={pausedFrom:P,pausedUntil:P+1},fuera={pagadoAMano:{[P]:12}};
    [["pausa",pausa],["pausa a medias",{...pausa,bankAmount:80}],["a mano",fuera],["a mano a medias",{...fuera,bankAmount:80}]].forEach(([n,r])=>[L,B].forEach(V=>{
      const importe=r.bankAmount||50,nota=n+(V===B?", leído por la publicada":", leído por la nueva");let s=estado({ve:"extracto",recibo:{day:1,...r},cargos:[["2026-12-01",{importe}]]});
      s=lee(V,Object.assign(s,lectura("2026-12-10T09:00",s)),"2027-01-20T09:00",1000);cargo(s,"2027-01-29",{ve:"extracto",importe});
      const luego=lee(V,s,"2027-01-30T09:00",1000);
      ["2027-01-30","2027-01-31"].forEach(h=>{ const ve=(W,q)=>{ W.pon(h);return saldo(W,copia(q)); };
        assert.deepEqual([ve(L,s),ve(B,s)],[245000,245000],nota+" "+h+": saldo");assert.deepEqual(deAlLado(L,s,h),r.bankAmount?[[-3000,2,true]]:[],nota+" "+h+": «¿Te llega?», solo la parte de los demás");
        assert.deepEqual([ve(L,luego),ve(B,luego)],[100000,100000],nota+" "+h+": lo que dice el banco");assert.deepEqual(deAlLado(L,luego,h),[],nota+" "+h+": ya leído"); });
      assert.equal(conQue(L,s,2027,2,"2027-02-02"),"2027-01-29",nota+": es el de febrero");
    }));
  }],
  ["En pausa o pagado de otra forma, el saldo no mira la prueba apartada ni el variable cobrado el mes siguiente",(L,B)=>{
    const P=2027*12+1,ve=(q,h)=>[L,B].map(V=>{ V.pon(h);return saldo(V,copia(q)); });
    // Sin extracto y con la prueba del 29 de enero solo apartada: la publicada no la ve y enero, en pausa, no resta.
    let s=estado({ve:"extracto",recibo:{day:1,pausedFrom:P,pausedUntil:P+1},cargos:["2027-01-29"]});s=sinBanco(alDia(B,s,"2027-01-30"));const c=s.fixed[0].paymentProofs,k=Object.keys(c).find(x=>c[x].date==="2027-01-29"),q=c[k];
    delete s.fixed[0].paidYm;delete s.fixed[0].paidDay;const con=ve(s,"2027-01-30");delete c[k];c["v"+k+"|"+q.identity]=q;const sin=ve(s,"2027-01-30");
    assert.equal(con[0],con[1],"en su cajón");assert.equal(sin[0],sin[1],"apartada");assert.equal(sin[0]-con[0],5000,"apartada no resta");
    // El variable del 30 pagado en mano: el cargo del 2 de enero es suyo en la pantalla, pero el cierre de diciembre no lo resta.
    const D=2026*12+12,v=estado({ve:"fila",recibo:{variable:true,pagadoAMano:{[D]:30}},cargos:["2026-10-30","2026-11-30",["2027-01-02",{importe:61}]]});
    [L,B].forEach(V=>{ V.pon("2027-01-10");assert.equal(V.c.fixedRestaDelSaldo(v,v.fixed[0],2026,12,null),false,V===B?"cierre, la publicada":"cierre"); });
    assert.equal(conQue(L,v,2026,12,"2027-01-10"),"2027-01-02","y en la pantalla es de diciembre");
  }],
  ["Mes en pausa, de prueba o pagado de otra forma con el cargo del anterior dentro: llegado el 30 no bajan 50 € que nadie cobró",(L,B)=>{
    // Sin otra lectura del saldo, cada versión con lo que ella misma guardó. `el`: el día en que se pone; el cargo llega el 1.
    const D=2026*12+12,P={pausa:{pausedFrom:D,pausedUntil:D+1},prueba:{pruebaHasta:"2026-12-31"},"a mano":{pagadoAMano:{[D]:5}}};
    Object.entries(P).forEach(([n,r])=>["2026-12-01","2026-12-05"].forEach(el=>{ const [nueva,publicada]=[L,B].map(V=>{
      const nota=n+" desde el "+el+(V===B?", la publicada":""),dias=[];let s=estado({ve:"extracto",cargos:["2026-10-30"]});s.expenses=[];s.flows=[];s.budget=0;s.trAnchor="2026-11";s._netoUnaCuenta=1;
      for(let t=Date.parse("2026-11-15");t<=Date.parse("2027-01-10");t+=864e5){ const h=new Date(t).toISOString().slice(0,10),[y,m,d]=h.split("-").map(Number);V.pon(h);
        if(h==="2026-12-01") cargo(s,h,{ve:"extracto"});if(h===el) s.fixed=[{...s.fixed[0],...r}];
        s=V.c.reconcileTR(copia(s));s=copia(V.c.planSyncDerived(V.c.reconcileFixedPaymentProofs(s,y,m,d),s));
        dias.push(h+" "+saldo(V,s));
        // El 30 de noviembre vence y se cobra al día siguiente: ahí ya está restado, y hasta enero no baja más. La prueba puesta
        // el 1 no dice desde cuándo y se lleva también noviembre: le pasa igual a la publicada, y solo se pide que coincidan.
        if(n!=="prueba"||el!=="2026-12-01") assert.equal(saldo(V,s),h<"2026-11-30"?300000:295000,nota+" "+h);
        if(n!=="prueba"&&V===L&&h>="2026-12-01") assert.equal(conQue(L,s,2026,11,h),"2026-12-01",nota+" "+h+": paga noviembre"); }
      return dias; });
      assert.deepEqual(nueva,publicada,n+" desde el "+el+": igual que la publicada");
    }));
  }],
  ["Cobrado el 2, leído el 10 y mirado el 30: el saldo no baja otra vez y el de diciembre sigue faltando",(L,B)=>[L,B].forEach(V=>{
    let s=estado({ve:"extracto",cargos:["2026-10-30","2026-12-02"]});s=lee(V,Object.assign(s,lectura("2026-12-10T09:00",s)),"2026-12-10T09:00",1000);
    ["2026-12-28","2026-12-29","2026-12-30","2026-12-31"].forEach(h=>{ const nota=(V===B?"publicada ":"nueva ")+h,ve=W=>{ W.pon(h);return saldo(W,copia(s)); };
      assert.deepEqual([ve(L),ve(B)],[250000,250000],nota+": saldo");
      assert.deepEqual(paseo(L,s,h).map(x=>[x.day,cents(x.amt),!!x.yaRestado]),[[Math.max(30,Number(h.slice(8))),-5000,false]],nota+": «¿Te llega?»");
      assert.equal(pendiente(L,s,h),5000,nota+": el previsto lo espera"); });
  })],
  /* ENLAZAR CON LOS CAJONES LLENOS. La publicada guarda el del 2/2 (recibo de enero) en el cajón de febrero: enlazar febrero
     a mano la aparta en `v<cajón>|<identidad>`. El enlace va siempre en su cajón, que es donde la publicada lo ve y lo deshace. */
  ["Con los cajones llenos, enlazar febrero no deja pendiente enero, y deshacerlo lo deja como estaba",(L,B)=>LLENOS.forEach(([day,ex])=>{
    const nota=day+(ex?" con":" sin")+" extracto",s=lleno(B,day,ex),antes=lee5(L,s),f=enlaza(L,s,"b"),ps=pruebas(f);
    assert.deepEqual(antes,["2026-11-02","2026-12-02","2027-01-02","2027-02-02",null],nota);
    assert.deepEqual(lee5(L,f),[...antes.slice(0,4),"2027-02-28"],nota);unoSolo(L,f,FEB,nota);
    assert.equal(ps[CAJON].kind+" "+ps[CAJON].expenseId,"expense b",nota);assert.deepEqual(ps[apartada(s)],pruebas(s)[CAJON],nota+": la prueba apartada va entera");
    assert.equal(saldo(L,f),saldo(L,s),nota+": enlazar no mueve el saldo");
    const u=enlaza(L,f,"b",null);assert.deepEqual(lee5(L,u),antes,nota+" deshecho");assert.equal(saldo(L,u),saldo(L,s),nota);
    assert.deepEqual(pruebas(u)[CAJON],pruebas(s)[CAJON],nota+": vuelve a su cajón");assert.deepEqual(pruebas(enlaza(L,u,"b")),ps,nota+": otra vez");
  })],
  ["Ese enlace en un móvil con la publicada: lo ve, no pierde nada al guardar y lo puede deshacer",(L,B)=>LLENOS.forEach(([day,ex])=>{
    const nota=day+(ex?" con":" sin")+" extracto",s=lleno(B,day,ex),antes=lee5(L,s),f=enlaza(L,s,"b"),con=lee5(L,f);
    assert.equal(conQue(B,f,2027,2,FEB),ex?conQue(B,s,2027,2,FEB):"2027-02-28",nota+": con su extracto lee el del 2/2, como antes de enlazar");assert.equal(saldo(B,f),saldo(B,s),nota);
    const nube={...f,fixed:copia(B.c.slimForCloud(f).fixed)};assert.deepEqual(pruebas(nube),pruebas(f),nota+": nube");
    const sinc=q=>{ B.pon(FEB);const g=[[2026,12,31],[2027,1,31],[2027,2,28]].reduce((a,h)=>B.c.reconcileFixedPaymentProofs(a,...h),q);return copia(B.c.planSyncDerived(g,q)); };
    assert.deepEqual(lee5(L,sinc(f)),con,nota+": sincronizado");
    const u=enlaza(B,f,"b",null);assert.deepEqual(lee5(L,u),antes,nota+": deshecho en la publicada");assert.deepEqual(lee5(L,sinc(u)),antes,nota+": y sincronizado");
    // Y si allí cambian el precio, que congela los meses ya pagados sin saber de las apartadas, enero sigue pagado.
    if(!ex){ B.pon(FEB);const caro=B.c.fixedEditarRecibo(f,"gim",{amount:60},"siempre",2027,2,28);assert.notEqual(caro,f);assert.equal(conQue(L,caro,2027,1,FEB),"2027-02-02",nota+": precio"); }
  })],
  ["Dos móviles a la vez: el enlace y lo apartado llegan enteros, y si los dos deciden se avisa",(L,B)=>LLENOS.forEach(([day,ex])=>{
    const nota=day+(ex?" con":" sin")+" extracto",s=lleno(B,day,ex),antes=lee5(L,s),f=enlaza(L,s,"b"),otra=copia(s);otra.fixed[0].note="x";
    const une=(V,base,a,b)=>{ V.pon(FEB);const r=copia(V.c.mergePlanThreeWay(base&&copia(base.fixed),copia(a.fixed),copia(b.fixed),"fixed",[],true));return {s:{...a,fixed:r.rows},n:r.conflicts.length}; };
    [B,L].forEach(V=>{ [[f,otra],[otra,f]].forEach(([a,b])=>{ const r=une(V,s,a,b);assert.deepEqual([r.n,lee5(L,r.s)],[0,lee5(L,f)],nota); });
      // Uno deshace mientras el otro cambia el enlace a otro cargo: gane quien gane, enero sigue pagado y se avisa.
      const u=enlaza(L,f,"b",null),c=enlaza(L,u,"c");[[u,c],[c,u]].forEach(([a,b])=>{ const r=une(V,f,a,b);assert.deepEqual(lee5(L,r.s).slice(0,4),antes.slice(0,4),nota+": deshacer a la vez"); });
      const x=enlaza(L,s,"b"),y=enlaza(L,s,"c");[[x,y,"2027-02-27"],[y,x,"2027-02-28"]].forEach(([a,b,d])=>{ const r=une(V,s,a,b);assert.equal(r.n,1,nota+": se avisa");
        assert.deepEqual(lee5(L,r.s),[...antes.slice(0,4),d],nota);if(!ex) assert.equal(conQue(B,r.s,2027,2,FEB),d,nota+": las dos versiones leen el mismo"); }); });
  })],
  ["Manda lo último que decidió él, también en la publicada, y la prueba que rechazó no vuelve",(L,B)=>[false,true].forEach(ex=>{
    const s=estado({recibo:{day:28},ve:"extracto",cargos:["2027-02-26"]});let a=copia((B.pon(FEB),B.c.reconcileFixedPaymentProofs(s,2027,2,28)));if(!ex) a.bankTx=[];
    ["b","c"].forEach((id,i)=>cargo(a,"2027-02-"+(27+i),{id,nombre:MANO}));const no=pruebas(a)[CAJON];Object.assign(a,{reciboNo:["gim|"+no.identity],reciboNoAt:{["gim|"+no.identity]:1}});
    const b=enlaza(L,a,"b");assert.equal(conQue(L,b,2027,2,FEB),"2027-02-27");assert.ok(Object.values(pruebas(b)).some(p=>p.identity===no.identity),"la rechazada se guarda");
    assert.equal(enlaza(B,b,"c"),b,"la publicada ve el de b");
    const d=enlaza(B,b,"b",null);assert.equal(conQue(B,d,2027,2,FEB),null);assert.equal(conQue(L,d,2027,2,FEB),null,"no resucita la rechazada");
    const n=enlaza(L,b,"b",null);assert.equal(conQue(L,n,2027,2,FEB),null);assert.equal(pruebas(n)[CAJON],undefined,"ni vuelve a su cajón");
    const c=enlaza(B,d,"c");assert.deepEqual([conQue(L,c,2027,2,FEB),conQue(B,c,2027,2,FEB)],["2027-02-28","2027-02-28"]);
  })],
  ["Con la de enero apartada: renombrar, cambiar precio, cuenta o día la conserva, y vetarla la quita",(L,B)=>LLENOS.forEach(([day,ex])=>{
    const nota=day+(ex?" con":" sin")+" extracto",f=enlaza(L,lleno(B,day,ex),"b"),con=lee5(L,f);L.pon(FEB);
    [{amount:62},{day:15},{name:"OTRO GIMNASIO"},{note:"x"}].forEach(p=>["siempre","mes"].forEach(q=>{ if(q==="mes"&&!p.amount) return;
      const e=L.c.fixedEditarRecibo(f,"gim",p,q,2027,2,28);assert.deepEqual(lee5(L,e).slice(2,4),con.slice(2,4),nota+" "+q+JSON.stringify(p)); }));
    let r;L.c.patchFixedById(g=>{ r=g(f); },"gim",{name:"OTRO GIMNASIO"});assert.deepEqual(lee5(L,r),con,nota+": renombrado");
    const k=apartada(lleno(B,day,ex)),id=pruebas(f)[k].identity,veto={...f,reciboNo:["gim|"+id],reciboNoAt:{["gim|"+id]:1}};
    assert.deepEqual(lee5(L,veto),[...con.slice(0,3),null,con[4]],nota+": vetada");
    const x=ex?{...f.bankTx.find(t=>t.date==="2027-02-02"),ent:"sabadell"}:{id:"q",extId:"r-k6",date:"2027-02-02",merchant:"GIMNASIO SINTETICO",obName:"GIMNASIO SINTETICO",amount:50,ent:"sabadell",source:"ob",status:"BOOK"};
    const g=L.c.quitarPagoDelExtracto(f,f.fixed[0],x,2027,1,31,1).state;assert.ok(!Object.values(pruebas(g)).some(p=>p.identity===id),nota+": quitada");
    assert.deepEqual(lee5(L,g),[...con.slice(0,3),null,con[4]],nota+": quitada, lee");
    // Las dos puertas de quitar: también la de la fila que lleva la marca del recibo.
    const w={...f,expenses:f.expenses.concat({...x,id:"q",extId:pruebas(f)[k].key.split("|")[1],source:"ob",reciboId:"gim",category:"deporte"})},h=L.c.quitarCargoDeRecibo(w,"q",1).state;
    assert.ok(!Object.values(pruebas(h)).some(p=>p.identity===id),nota+": quitada desde su fila");
    // Todas quedan atadas al precio nuevo, no solo leídas: la siguiente edición parte de ahí.
    const caro=L.c.fixedEditarRecibo(f,"gim",{amount:62},"siempre",2027,2,28);assert.equal(JSON.parse(pruebas(caro)[k].model)[2],62,nota+": precio nuevo");
    // Una prueba antigua firma también el nombre: renombrar la convierte, esté donde esté.
    const v=copia(f),q=v.fixed[0].paymentProofs[k];delete q.modelVersion;delete q.receiptId;delete q.receiptName;q.model=L.c.fixedPaymentModel(v.fixed[0],1);assert.deepEqual(lee5(L,v),con,nota+": antigua");
    let z;L.pon(FEB);L.c.patchFixedById(a=>{ z=a(v); },"gim",{name:"OTRO GIMNASIO"});assert.deepEqual(lee5(L,z),con,nota+": antigua renombrada");
  })],
  ["El cargo rechazado no vuelve por su fila ni por su aviso, esté su prueba donde esté",(L,B)=>{
    // Cargado el 30/9 y contabilizado el 2/10: la prueba quedó en octubre y el «no es de este recibo» lleva la fecha del banco, no la de la fila.
    const hoy="2026-10-10",SEP=2026*12+9,casa=mas=>{ const s=estado({recibo:{day:28}});cargo(s,"2026-09-30",{ve:"ambos",contable:"2026-10-02"});if(mas) cargo(s,"2026-09-30",{ve:"aviso"});return s; };
    const lee=(V,s)=>[9,10].map(m=>conQue(V,s,2026,m,hoy));
    [false,true].forEach(aviso=>[SEP,SEP+1,"v"].forEach(caj=>{
      const s=casa(aviso);B.pon(hoy);const p=B.c.reconcileFixedPaymentProofs(s,2026,9,30).fixed[0].paymentProofs[SEP],k=caj==="v"?"v"+SEP+"|"+p.identity:caj,nota=caj+(aviso?" con aviso":"");assert.ok(p,nota);
      s.fixed[0]={...s.fixed[0],paymentProofs:{[k]:p}};if(caj!=="v") assert.deepEqual(lee(L,s),lee(B,s),nota);assert.notEqual(lee(L,s)[0],null,nota);
      const no={...s,reciboNo:["gim|"+p.identity],reciboNoAt:{["gim|"+p.identity]:1}};assert.deepEqual(lee(L,no),[null,null],nota+": rechazado");if(caj!=="v") assert.deepEqual(lee(B,no),[null,null],nota+": y en la publicada");
      // Y no estorba al bueno: el que llega después paga, y deja su prueba para el móvil sin extracto.
      if(caj===SEP) return;const bien=cargo({...no},"2026-09-28",{ve:"extracto",id:"bueno"});assert.equal(lee(L,bien)[0],"2026-09-28",nota+": el bueno");
      const g=L.c.reconcileFixedPaymentProofs(bien,2026,9,30);assert.equal((g.fixed[0].paymentProofs[SEP]||{}).date,"2026-09-28",nota+": se guarda");assert.equal(lee(L,sinBanco(g))[0],"2026-09-28",nota+": sin extracto");
    }));
  }],
  ["No se da por enlazado un cargo que luego no se lee como pago",L=>{
    // Dijo «no es de este recibo»: enlazarlo sin quitar ese no guardaba un enlace que nadie leía.
    const s=estado({cargos:["2027-01-30"]});cargo(s,"2027-02-27",{id:"b",nombre:MANO});assert.notEqual(enlaza(L,s,"b"),s);
    const id=L.c.fixedPaymentIdentity("sabadell",s.expenses.at(-1)),no={...s,reciboNo:["gim|"+id],reciboNoAt:{["gim|"+id]:1}};assert.equal(enlaza(L,no,"b"),no);
  }],
  ["Un cargo del mismo día que la marca del banco no se enlaza encima: deshacerlo en la publicada subía el saldo",(L,B)=>LLENOS.forEach(([day,ex])=>{
    // La del 2/2 paga enero y dejó en febrero su prueba y su marca. La publicada, al deshacer, no distingue de cuál de los dos era.
    const nota=day+(ex?" con":" sin")+" extracto",s=lleno(B,day,ex);Object.assign(s.fixed[0],{paidYm:CAJON,paidDay:2});cargo(s,"2027-02-02",{id:"d",nombre:MANO});
    assert.equal(enlaza(B,s,"d"),s,nota+": la publicada no enlaza");assert.equal(enlaza(L,s,"d"),s,nota);
    const b=enlaza(L,s,"b");assert.equal(conQue(L,b,2027,2,FEB),"2027-02-28",nota+": el de otro día sí");
    const u=enlaza(B,b,"b",null);assert.deepEqual([u.fixed[0].paidYm,u.fixed[0].paidDay,saldo(L,u),saldo(B,u)],[CAJON,2,saldo(L,s),saldo(B,s)],nota+": deshecho en la publicada");
  })],
  ["Enlazar el del mismo día que la prueba guardada, sincronizar y deshacerlo deja el saldo y los meses como estaban",(L,B)=>LLENOS.forEach(([day,ex])=>{
    // Sin marca todavía: la pone la sincronización al ver el enlace, y al deshacerlo tiene que irse con él.
    const hoy="2027-02-10",nota=day+(ex?" con":" sin")+" extracto",s=lleno(B,day,ex);delete s.fixed[0].paidYm;delete s.fixed[0].paidDay;cargo(s,"2027-02-02",{id:"d",nombre:MANO});L.pon(hoy);
    const l=L.c.linkFixedPayment(s,"d","gim",2027,2,10);assert.notEqual(l,s,nota+": se enlaza");
    const q=L.c.planSyncDerived({...l,fixed:copia(l.fixed)},s);assert.deepEqual([q.fixed[0].paidYm,q.fixed[0].paidDay],[CAJON,2],nota+": la marca");
    const u=L.c.linkFixedPayment(q,"d",null,2027,2,10);assert.equal(saldo(L,u),saldo(L,s),nota+": el saldo");
    VENCE.forEach(([y,m])=>assert.equal(conQue(L,u,y,m,hoy),conQue(L,s,y,m,hoy),nota+": "+m));
  })],
  ["Enlazar a mano no deja pendiente otro mes con dos cargos iguales: su prueba apartada sigue diciendo cuál fue",(L,B)=>[false,true].forEach(ex=>{
    // Los dos enlaces de febrero apartan la prueba que decide enero; el 27 y el 28 de febrero parecían entonces cruzar los dos.
    const nota=(ex?"con":"sin")+" extracto",s=lleno(B,29,ex),p=s.fixed[0].paymentProofs,una=copia(p[CAJON]);
    [[2026,11],[2026,12],[2027,1]].forEach(([y,m])=>{ delete p[y*12+m]; });p[CAJON+1]={...una,identity:una.identity+"z",key:"otra"};
    const antes=lee5(L,s),b=enlaza(L,s,"b"),u=lee5(L,b),c=lee5(L,enlaza(L,b,"c"));
    antes.forEach((v,i)=>{ if(v){ assert.ok(u[i],nota+": "+VENCE[i]+" tras el primero");assert.ok(c[i],nota+": "+VENCE[i]+" tras el segundo"); } });
  })],
  ["«No es este recibo» del que cruzó: su mes y el siguiente quedan pendientes, y el saldo no se mueve",(L,B)=>[30,31].forEach(day=>{
    // La publicada dejaba diciembre «Pagado» con el cargo recién negado, y por eso no lo restaba al vencer.
    const s=alDia(L,estado({recibo:{day},cargos:["2026-10-30","2026-12-02"]}),"2026-12-08");s.expenses.find(e=>e.date.startsWith("2026-12-02")).reciboId="gim";
    L.pon("2026-12-08");const id=s.expenses.find(e=>e.date.startsWith("2026-12-02")).id,n=copia(L.c.quitarCargoDeRecibo(s,id).state);
    assert.deepEqual([[2026,11],[2026,12]].map(([y,m])=>st(L,n,y,m,"2026-12-08").paid),[false,false],"día "+day);assert.equal(saldo(L,n),saldo(L,s),"día "+day);
    const nunca=copia(s);nunca.expenses=nunca.expenses.filter(e=>e.id!==id);nunca.fixed[0].paymentProofs=n.fixed[0].paymentProofs;L.pon("2026-12-31");
    assert.equal(st(L,n,2026,12,"2026-12-31").paid,st(L,nunca,2026,12,"2026-12-31").paid,"día "+day+": como si nunca hubiera casado");
  })],
  ["El enlace deshecho en el otro móvil se lleva aquí su marca",L=>{
    L.pon("2027-02-10");const s=estado({cargos:[["2027-02-04",{id:"d",nombre:MANO}]]});
    const l=L.c.linkFixedPayment(s,"d","gim",2027,2,10);assert.notEqual(l,s);
    const aqui=L.c.marcarCargosEnlazados(l,2027,2,10).state,lleva=q=>q.expenses.find(e=>e.id==="d").reciboId;assert.equal(lleva(aqui),"gim");
    const baja=fixed=>L.c.planSyncDerived({...aqui,fixed:copia(fixed)},aqui),gasta=q=>gastadoMes(L,q,"2027-02-10");
    const q=baja(L.c.linkFixedPayment(l,"d",null,2027,2,10).fixed);assert.equal(lleva(q),undefined);assert.equal(gasta(q),gasta(s),"vuelve a Gastos");
    // Se queda si el cargo sigue atado (en otro cajón o ya por el banco), si solo cambió otra cosa o si el recibo ya no está.
    const [k,p]=Object.entries(l.fixed[0].paymentProofs).find(([,x])=>x.kind==="expense"),con=v=>baja([{...l.fixed[0],paymentProofs:v}]);
    [con({[+k+1]:p}),con({[k]:{...p,kind:"book"}}),baja([{...l.fixed[0],note:"x"}]),baja([])].forEach((x,i)=>assert.equal(lleva(x),"gim","se queda "+i));
  }],
  ["Lo ya leído del banco cuenta como en la publicada, también con su prueba solo apartada",(L,B)=>{
    // Enlazado aquí, deshecho en la publicada (que no devuelve la apartada) y vetado el de noviembre: la del 29/12 queda solo ahí.
    const lec="2026-12-29T09:00",hoy="2027-01-10",s=sinBanco(alDia(L,alDia(B,estado({ve:"extracto",cargos:["2026-10-30","2026-12-02","2026-12-29"]}),"2026-12-20"),"2026-12-29","2026-12-20")),k=2026*12+12;
    delete s.fixed[0].paidYm;delete s.fixed[0].paidDay;Object.assign(s,lectura(lec,s));
    s.accounts=s.accounts.map(a=>({...a,anclaReglas:L.c.selloAncla(a.value,new Date(lec+":00+01:00").toISOString())}));
    cargo(s,"2027-01-05",{id:"b",nombre:MANO});L.pon(hoy);B.pon(hoy);
    const f=L.c.linkFixedPayment(s,"b","gim",2027,1,10),u=B.c.linkFixedPayment(f,"b",null,2027,1,10);
    const v=L.c.quitarPagoDelExtracto(u,u.fixed[0],{id:"q",extId:pruebas(u)[k].key.split("|")[1],date:"2026-12-02",merchant:"GIMNASIO SINTETICO",obName:"GIMNASIO SINTETICO",amount:50,ent:"sabadell",source:"ob",status:"BOOK"},2026,11,30,1).state;
    assert.ok(!pruebas(v)[k]&&!pruebas(v)[k+1]&&Object.keys(pruebas(v)).some(q=>q[0]==="v"),"solo apartada");
    // La publicada no lee las apartadas: en el último, el mes lo paga en pantalla, pero el saldo no devuelve nada (23/12/2026).
    [s,f,u,v].forEach((q,i)=>{ assert.equal(conQue(L,q,2026,12,hoy),"2026-12-29",i+": paga diciembre");L.pon(hoy);B.pon(hoy);
      [L,B].forEach(V=>assert.equal(cents(V.c.cobrosLeidosDelMes(copia(q),"sabadell",2026,12,null)),i<3?5000:0,i+": leído"+(V===B?" en la publicada":"")));
      assert.equal(saldo(L,q),saldo(B,copia(q)),i+": saldo"); });
  }],
  ["Dos móviles con distinta versión dejan de subir",(L,B)=>{
    // Dos cargos en el mes, uno del vencimiento de al lado: una versión ponía la marca del mes, la otra la quitaba, y
    // cada lectura de una era una subida para la otra, sin fin (23/12/2026).
    const hoy="2026-12-31",H=[2026,12,31];
    [1,2,3,28,30].forEach(day=>[["2026-12-01","2026-12-30"],["2026-12-02","2026-12-29"],["2026-10-30","2026-12-02","2026-12-30"]].forEach(cargos=>[0,1,2].forEach(veto=>[false,true].forEach(mano=>[B,L].forEach(V=>{
      let s=alDia(V,estado({ve:"extracto",cargos,recibo:{day}}),hoy);const nota="día "+day+" "+cargos+" sin el "+veto+(mano?" con enlace":"")+(V===B?" publicada":" nueva");
      const p=veto&&Object.values(pruebas(s)).find(x=>x.date===cargos.at(-veto));if(p) Object.assign(s,{reciboNo:["gim|"+p.identity],reciboNoAt:{["gim|"+p.identity]:1}});
      if(mano){ cargo(s,"2026-12-09",{id:"man",nombre:MANO});V.pon(hoy);s=copia(V.c.linkFixedPayment(s,"man","gim",...H)); }
      const vuelta=[B,L,B,L,B,L].map(W=>{ W.pon(hoy);const r=W.c.planSyncDerived(W.c.reconcileFixedPaymentProofs(s,...H),{...s,fixed:copia(s.fixed)}),n={...s,fixed:copia(r.fixed),accounts:copia(r.accounts)};
        const sube=JSON.stringify([n.fixed,n.accounts])!==JSON.stringify([s.fixed,s.accounts]);s=n;return sube; });
      assert.deepEqual(vuelta.slice(2),[false,false,false,false],nota+": siguen subiendo");
    })))));
  }],
  ["Otro cargo igual al día siguiente no deja pendiente el mes que ya pagó el del recibo",(L,B)=>[29,30,31].forEach(day=>[1,2].forEach(dia=>{
    // Lo guardado por la publicada: el del 1 de enero, en el cajón de enero. Llega otro de 50 el día siguiente y él lo enlaza (23/12/2026).
    const hoy="2027-01-28",nota="día "+day+" cobrado el "+dia,s=sinBanco(alDia(B,estado({ve:"extracto",cargos:["2026-10","2026-11","2026-12","2027-01"].map(q=>q+"-0"+dia),recibo:{day}}),hoy));
    const paga=q=>[9,10,11,12].map(m=>conQue(L,q,2026,m,hoy)),suyos=["2026-10","2026-11","2026-12","2027-01"].map(q=>q+"-0"+dia);assert.deepEqual(paga(s),suyos,nota);
    cargo(s,"2027-01-0"+(dia+1),{id:"b"});assert.deepEqual(paga(s),suyos,nota+": con el otro");
    L.pon(hoy);const f=L.c.linkFixedPayment(s,"b","gim",2027,1,28);assert.deepEqual(paga(f),suyos,nota+": enlazado");
    assert.equal(conQue(L,f,2027,1,hoy),"2027-01-0"+(dia+1),nota+": enero, el otro");unoSolo(L,f,hoy,nota);assert.equal(saldo(L,f),saldo(B,s),nota+": saldo");
  }))],
  ["La marca de una fecha contable, sin ningún cargo que cruce, se quita al leer y no sube el saldo guardado",(L,B)=>{
    // Cobrado el 30/9 y contabilizado el 2/10 (FIN-27): es de septiembre, y la marca de octubre sobra. Se quedaba y el saldo guardado subía 13 € (23/12/2026).
    [L,B].forEach(V=>{
      V.pon("2026-10-18");const O=2026*12+10,n="GIMNASIO SINTETICO",d="2026-10-02",s=estado({recibo:{day:28,paidYm:O,paidDay:2}});
      s.bankTx=[{id:"r1",ent:"sabadell",date:d,merchant:n,amount:50,status:"BOOK"}];s.expenses.push({id:"c",extId:"r1",date:"2026-09-30",merchant:n,obName:n,amount:50,ent:"sabadell",category:"deporte",source:"ob",status:"BOOK"});
      s.fixed[0].paymentProofs={[O]:{kind:"book",key:"sabadell|r1",identity:V.c.fixedPaymentIdentity("sabadell",s.bankTx[0]),date:d,bank:"sabadell",merchant:n,amount:50,modelVersion:2,receiptId:"gim",receiptName:n,model:V.c.fixedPaymentModel(s.fixed[0],10)}};
      const baja=copia(s);baja.fixed[0].day=29;const v=saldo(V,baja),q=V.c.planSyncDerived(baja,s);
      assert.deepEqual([q.fixed[0].paidYm,q.fixed[0].paidDay],[undefined,undefined],"la marca se va");assert.equal(saldo(V,q),v,"lo que se enseña no se mueve");assert.equal(cents(q.accounts[0].value),295000,"el guardado, sin lo que restaba la marca");
    });
  }],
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
// ORDEN 99: la marca «diciembre, día 2» que guardó la publicada salió del cargo de noviembre. No se borra ni mueve el saldo;
// «¿Te llega?» deja de darla por este recibo ya restado, y el aviso de la víspera tampoco la cuenta.
SUITE.push(["La marca vieja no esconde el del 30 en «¿Te llega?» ni en la víspera, y el saldo no se mueve",(L,B)=>{
  [["ambos",0],["extracto",0],["ambos","2026-12-08T08:00"],["extracto","2026-12-08T08:00"]].forEach(([ve,leido])=>["2026-12-29","2026-12-30","2026-12-31"].forEach(hoy=>[0,"2026-12-28T20:00","2026-12-30T20:00"].forEach(luego=>{
    if(luego&&(!leido||luego.slice(0,10)>hoy)) return;
    [null,"2026-12-29","2026-12-30","2026-12-31"].forEach(real=>{
      if(real>hoy) return;
      const nota=[ve,leido||"mixta",hoy,luego||"sin leer",real||"sin cargo"].join(" · "),D=Number(hoy.slice(8)),b0=estado({ve,cargos:["2026-10-30","2026-12-02"]});
      if(leido) Object.assign(b0,lectura(leido,b0));
      B.pon("2026-12-08");const s=copia(B.c.planSyncDerived(B.c.reconcileFixedPaymentProofs(b0,2026,12,8),b0));
      assert.deepEqual([s.fixed[0].paidYm,s.fixed[0].paidDay],[2026*12+12,2],nota+": la marca de la publicada");
      if(real) cargo(s,real,{ve});
      if(luego) Object.assign(s,{obBalAt:lectura(luego,s).obBalAt});
      L.pon(hoy);const antes=JSON.stringify(s),e=s.fixed[0],va=saldo(L,s);
      assert.equal(va,(B.pon(hoy),saldo(B,s)),nota+": el saldo no se mueve");
      const evs=paseo(L,s,hoy);
      assert.deepEqual(evs.map(x=>[x.day,cents(x.amt),!!x.yaRestado]),real?[]:[[Math.max(30,D),-5000,false]],nota+": lo que falta por salir");
      assert.equal(cents(L.c.minWalk(va/100,evs).min),va-(real?0:5000),nota+": el mínimo");
      L.pon(hoy);assert.equal(L.c.fixedAvisoPagado(s,e,2026,12,D),!!real,nota+": el aviso");
      assert.equal(vm.runInContext("isPaidIn",L.c)(e,12,D,2026,s),true,nota+": isPaidIn no cambia");
      assert.equal(JSON.stringify(s),antes,nota+": leer no escribe");
    });
  })));
  // Sin marca vieja, o con la de su propio cargo, todo sigue como en la publicada.
  const limpio=estado({ve:"extracto"});L.pon("2026-12-30");
  assert.deepEqual(paseo(L,limpio,"2026-12-30").map(x=>[x.day,cents(x.amt),!!x.yaRestado]),[[30,-5000,false],[-1,5000,true]]);
  assert.equal(L.c.fixedAvisoPagado(limpio,limpio.fixed[0],2026,12,30),true);
  assert.equal(L.c.fixedAvisoPagado(limpio,limpio.fixed[0],2026,12,29),false);
  const suya=estado({recibo:{paidYm:2026*12+12,paidDay:29}});L.pon("2026-12-29");
  assert.equal(L.c.fixedAvisoPagado(suya,suya.fixed[0],2026,12,29),true);assert.equal(L.c.fixedMarcaDeAlLado(suya,suya.fixed[0],2026,12,29),false);
}]);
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
function correr(L,B,callado,soloAserto){
  const caen=[];
  SUITE.forEach(([n,f])=>{ try{ f(L,B);if(!callado) console.log("✓ "+n); }catch(e){ if(!soloAserto||e.code==="ERR_ASSERTION") caen.push(n);if(!callado) console.log("✗ "+n+"\n  "+String(e.message).slice(0,500)); } });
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
/* AZAR SIN EXTRACTO: el mismo estado visto por el móvil que tiene el extracto y por los que no (solo con las pruebas, o
   también con las filas de Gastos). Las pruebas las guardó la publicada, esta, o la publicada hasta un día y esta después.
   Lo que nadie llegó a guardar no se puede saber: ese mes sale pendiente y se compara por número de meses. */
function sinExtracto(L,B,sem){
  const r=azar(sem),en=(a,b)=>a+Math.floor(r()*(b-a+1)),day=r()<.75?en(28,31):en(1,3),hoy=fecha(2026,12,en(1,140)),tarde=r()<.6?.9:.4,ve=r()<.5?"extracto":"ambos",contables=ve==="ambos"&&r()<.4,otro=r()<.2;
  let s=estado({recibo:{day}});const real={};
  for(let t=2026*12+10;t<=2027*12+4;t++){ const y=Math.floor((t-1)/12),m=(t-1)%12+1;if(r()<.1) continue;
    const d=fecha(y,m,Math.min(day,ultimo(y,m))+(r()<tarde?day>5?en(1,4):-en(1,4):0)),contable=contables&&r()<.5?fecha(...d.split("-").map(Number).map((n,i)=>i===2?n+en(1,5):n)):undefined;
    if(d>hoy||contable>hoy) continue;
    cargo(s,d,{ve,contable,importe:otro&&r()<.5?50.4:50});real[contable||d]=d; }
  const corte=["2026-09-25",fecha(2026,10,en(1,180)),hoy][en(0,2)],nota="sin extracto "+sem+" día "+day+" "+hoy+" corte "+corte,ids=q=>Object.values(q.fixed[0].paymentProofs||{}).map(p=>p.identity).sort();
  const p331=alDia(B,s,hoy);
  if(corte>"2026-09-25") s=alDia(B,s,corte<hoy?corte:hoy);
  if(corte<hoy) s=alDia(L,s,hoy,corte,(antes,g,f)=>{ const q=ids(g);
    assert.ok(ids(antes).every(i=>q.includes(i)),nota+": guardar pisa una prueba el "+f);assert.equal(new Set(q).size,q.length,nota+": guarda un cargo dos veces el "+f);assert.equal(saldo(L,g),saldo(L,antes),nota+": guardar mueve el saldo el "+f); });
  const meses=[];for(let t=2026*12+9;t<=2027*12+4;t++) meses.push([Math.floor((t-1)/12),(t-1)%12+1]);
  const con=(V,q)=>meses.map(([y,m])=>{ V.pon(hoy);const e=st(V,q,y,m,hoy);return !e.paid?null:V.c.reciboPagadoCon(e)||"marca"; }),dia=q=>meses.map(([y,m])=>{ const d=conQue(L,q,y,m,hoy);return real[d]||d; });
  const off=sinBanco(s),filas=copia({...s,bankTx:[]}),antes=JSON.stringify(off);
  [[s,"con extracto"],[off,"con pruebas"],[filas,"con filas"]].forEach(([q,n])=>unoSolo(L,q,hoy,nota+" "+n));
  if(!contables){
    const a=con(L,s),b=con(L,off),g=ids(s);
    b.forEach((v,i)=>{ if(v) assert.equal(v,a[i],nota+": "+meses[i]+" dice otro cargo");else assert.ok(!g.includes(a[i]),nota+": "+meses[i]+" pendiente con su prueba guardada"); });
    assert.ok(b.filter(Boolean).length>=con(B,sinBanco(p331)).filter(Boolean).length,nota+": menos meses que en la publicada");
  }
  if(ve==="ambos"&&!otro) assert.deepEqual(dia(filas),dia(s),nota+": con filas");
  L.pon(hoy);B.pon(hoy);assert.equal(saldo(L,off),saldo(B,off),nota+": saldo");assert.equal(JSON.stringify(off),antes,nota+": leer no escribe");
}
/* AZAR DE ENLACES: con lo que guardó la publicada, enlazar a mano un cargo cualquiera en un mes cualquiera. Solo cambia ese
   mes; ninguna prueba se pierde; el saldo se mueve lo que en la publicada (nada, salvo el mes en curso sin vencer); y deshacerlo, aquí o en la publicada, lo deja como estaba. */
const recDia=(dia,ym)=>dia?fecha(Math.floor((ym-1)/12),(ym-1)%12+1,dia):null;
let enlazados=0,apartados=0;
function enlaces(L,B,sem){
  const r=azar(sem*7+3),en=(a,b)=>a+Math.floor(r()*(b-a+1)),day=r()<.8?en(28,31):en(1,3),hoy=fecha(2027,3,en(1,28)),H=hoy.split("-").map(Number);
  let s=estado({recibo:{day},ve:"extracto"});
  for(let t=2026*12+10;t<=2027*12+3;t++){ const y=Math.floor((t-1)/12),m=(t-1)%12+1;if(r()<.12) continue;
    const d=fecha(y,m,Math.min(day,ultimo(y,m))+(r()<.8?day>5?en(1,4):-en(1,4):0));if(d<=hoy) cargo(s,d,{ve:"extracto"}); }
  s=copia(alDia(B,s,hoy));const ex=r()<.4;if(!ex) s.bankTx=[];
  const t=2026*12+en(10,15),y=Math.floor((t-1)/12),m=(t-1)%12+1,d=fecha(y,m,en(1,ultimo(y,m)));if(d>hoy) return;
  cargo(s,d,{id:"man",nombre:MANO});if(r()<.2) Object.values(pruebas(s)).slice(0,1).forEach(p=>Object.assign(s,{reciboNo:["gim|"+p.identity],reciboNoAt:{["gim|"+p.identity]:1}}));
  const nota="enlace "+sem+" día "+day+" a "+m+"/"+y+(ex?" con":" sin")+" extracto",meses=[];for(let k=2026*12+9;k<=2027*12+4;k++) meses.push([Math.floor((k-1)/12),(k-1)%12+1]);
  const lee=q=>meses.map(([a,b])=>conQue(L,q,a,b,hoy)),dia=t<H[0]*12+H[1]?ultimo(y,m):H[2],pon=(V,q,id)=>{ V.pon(hoy);return V.c.linkFixedPayment(q,"man",id,y,m,dia); };
  const antes=lee(s),f=pon(L,s,"gim"),igual=q=>Object.values(pruebas(s)).every(p=>Object.values(pruebas(q)).some(z=>JSON.stringify(z)===JSON.stringify(p)));if(f===s) return;
  enlazados++;if(Object.keys(pruebas(f)).some(k=>k[0]==="v")) apartados++;
  assert.deepEqual(lee(f),antes.map((v,i)=>meses[i][0]*12+meses[i][1]===t?d:v),nota+": solo cambia su mes");
  assert.ok(igual(f),nota+": se pierde una prueba");unoSolo(L,f,hoy,nota);
  const b=pon(B,s,"gim");assert.equal(saldo(L,f)-saldo(L,s),b===s?0:saldo(B,b)-saldo(B,s),nota+": saldo");
  // Un cargo rechazado que dejó su marca de calendario: si el enlace es de ese mismo día, deshacerlo se la lleva, igual que en la publicada de punta a punta.
  const suMarca=recDia(s.fixed[0].paidDay,s.fixed[0].paidYm)===d&&antes.some(v=>/^marca/.test(v)),vuelta=suMarca?lee(pon(B,b,null)):antes;
  [L,B].forEach(V=>{ const u=pon(V,f,null);assert.deepEqual(lee(u),vuelta,nota+": deshecho"+(V===B?" en la publicada":""));assert.ok(igual(u),nota+": deshacer pierde una prueba");
    assert.equal(saldo(L,u),saldo(L,s),nota+": saldo al deshacer"); });
}
const L=carga(disco),B=carga(deGit);
const caen=correr(L,B);
const N=Number(process.env.AELY_HISTORIAS)||2000;let malas=0;
for(let i=1;i<=N;i++) try{ historia(L,B,i);sinExtracto(L,B,i);enlaces(L,B,i); }catch(e){ if(++malas<=6) console.log("✗ historia: "+String(e.message).split("\n").slice(0,6).join(" ")); }
console.log(N+" historias, "+malas+" mal; "+enlazados+" enlaces, "+apartados+" con una prueba apartada");
assert.ok(N<1000||apartados>50,"el azar de enlaces ya no llega a apartar ninguna");
if(process.env.AELY_SOLO_CASOS){ process.exit(caen.length||malas?1:0); }
const MUTANTES=[
  ["Cruza a cualquier distancia","return (paso<0?antes:luego)<=CUOTA_DIAS?paso:0;","return paso;"],
  ["Cruza a tres días y no a cuatro","(paso<0?antes:luego)<=CUOTA_DIAS?paso:0","(paso<0?antes:luego)<CUOTA_DIAS?paso:0"],
  ["No mira el mes de antes","antes<=suyo&&antes<=luego?-1:luego","luego"],
  ["No mira el mes de después",":luego<suyo?1:0;",":0;"],
  ["Cruza aunque aquel mes ya tenga su cargo","    if(fixedPaymentOcupado(s,e,l.y,l.m,x)) return;\n",""],
  ["El cargo que cruza paga además su mes","if(salen.length) delMes=","if(false) delMes="],
  ["La fila que cruza paga además su mes","||fixedPaymentSale(salen,expenseBankOf(x),x,true)) return false;",") return false;"],
  ["Nadie recibe el cargo que cruza","llega=fixedPaymentLlega(s,e,y,m,today);","llega=null;"],
  ["El enlace a mano no manda","&&(f.id!==e.id||p.kind===\"expense\")","&&f.id!==e.id"],
  ["La fila de otro cruza igual","if(cs.length!==1||cs[0].duda) return;","if(cs.length!==1) return;"],
  ["El recibo de nombre más largo no cuenta","||!fixedPaymentCruceSuyo(s,e,y,m,l,x)) return;",") return;"],
  ["Enlazar a mano el que cruzaba mueve el saldo","return cruza(s)?conSaldoMostrado(s,con):con;","return con;"],
  ["Deshacer ese enlace mueve el saldo","return cruza(suelto)?conSaldoMostrado(s,suelto):suelto;","return suelto;"],
  ["El cobrado este mes por el recibo del anterior es gasto","const paso=t<y*12+m ? -1 :","const paso=t<y*12+m ? 1 :"],
  ["Guarda como día del mes el de otro mes","if(status.mes) return false;",""],
  ["La marca vieja paga su mes","if(persisted&&fixedPaymentCruces","if(false&&fixedPaymentCruces"],
  ["El del mes de al lado no deja prueba","if(c.tx) apunta(","if(false) apunta("],
  ["La prueba de otro mes tapa la suya","if(p&&(p.kind!==\"book\"||vale(p))) return p;","if(p) return suya(p)?p:null;"],
  ["No busca en el cajón siguiente","if(vale(proofs[ym+1])) return proofs[ym+1];",""],
  ["No busca en el cajón de antes","if(vale(proofs[ym-1])&&fixedPaymentPruebaCruza(s,e,proofs[ym-1])) return proofs[ym-1];",""],
  ["Busca sin mirar de qué mes es","if(vale(proofs[ym+1])) return","if(proofs[ym+1]&&proofs[ym+1].kind===\"book\") return"],
  ["La que él rechazó tapa la buena","&&!reciboVetado(s,e.id,q.identity)&&suya(q); },otra;","&&suya(q); },otra;"],
  ["La apartada no se lee","if(otra) return proofs[otra];",""],
  ["La apartada manda sobre el cajón","if(p&&(p.kind!==\"book\"||vale(p))) return p;","otra=fixedPaymentApartadas(e).find(function(k){ return vale(proofs[k])||proofs[k]&&k.indexOf(\"v\"+ym+\"|\")===0; });if(otra) return proofs[otra];if(p&&(p.kind!==\"book\"||vale(p))) return p;"],
  ["La apartada vale para cualquier mes","find(function(k){ return vale(proofs[k]); });","find(function(k){ return !reciboVetado(s,e.id,proofs[k].identity); });"],
  ["Deshacer no devuelve la apartada","if(vuelve) proofs[ym]=proofs[vuelve];",""],
  ["Deshacer borra la copia","if(vuelve) proofs[ym]=proofs[vuelve];","if(vuelve){ proofs[ym]=proofs[vuelve];delete proofs[vuelve]; }"],
  ["Deshacer devuelve la que él rechazó","k.indexOf(\"v\"+ym+\"|\")===0&&!reciboVetado(s,e.id,proofs[k].identity)","k.indexOf(\"v\"+ym+\"|\")===0"],
  ["Enlaza el del mismo día que la marca","if(previa&&previa.kind===\"book\"&&e.paidYm===ym&&e.paidDay===recDay(p.date)) return s;",""],
  ["Deshacer deja la marca que puso la sincronización","if(e.paidYm===ym&&e.paidDay===recDay(p.date)){ delete un.paidYm;","if(e.paidYm===ym&&e.paidDay===recDay(p.date)&&!(vuelve&&recDay(proofs[ym].date)===e.paidDay)){ delete un.paidYm;"],
  ["Enlaza aunque ese mes no lo pague ese cargo","y,m,today)!==p) return s;","y,m,today)!==p&&false) return s;"],
  ["El precio nuevo olvida la apartada de un mes congelado","return fixedPaymentModelMatches(p,e,m)||p.kind===\"book\"&&","return fixedPaymentModelMatches(p,e,m)||false&&"],
  ["Vetar el cargo olvida la apartada","    fixedPaymentClavesCerca(e, ym).forEach(","    [ym-1,ym,ym+1].forEach("],
  ["Renombrar olvida la apartada","var mes=fixedPaymentClaveMes(s,e,ym),","var mes=Number(ym),"],
  ["Editar olvida la apartada","    const K=fixedPaymentClaveMes(s,old,k), q=proofs[k];","    const K=Number(k), q=proofs[k];"],
  ["Pagado sin mirar la apartada","||fixedPaymentApartadas(e).length))) return true;","))) return true;"],
  ["Con el cajón ocupado no guarda la suya","if(fixedPaymentCajonAjeno(s,e,t)&&!fixedPaymentStoredProof","if(false&&!fixedPaymentStoredProof"],
  ["Guarda la suya encima de otra","return [t,t+1].concat(cruza?t-1:[]).find(function(k){ return !(k in (e.paymentProofs||{})); });","return t;"],
  ["Guarda dos veces el mismo cargo","return id===p.identity||!!cruce&&cruce.ids[id]; })) return;","return false; })) return;"],
  ["Guarda sin la fecha del cargo","fixedPaymentPruebaDe(s,e,tx,M,cruce&&cruce.fecha)","fixedPaymentPruebaDe(s,e,tx,M)"],
  ["Mover la prueba borra la de otro mes","if(e.paymentProofs[ym]&&e.paymentProofs[ym]!==existing) return e;",""],
  ["La prueba con otra fecha es otro cargo","if(de){ de.ids[p.identity]=1;de.contable=p.date;return; }","if(de) return;"],
  ["La marca con la fecha del banco ocupa el mes","return [c.fecha,c.contable,c.tx&&c.tx.date].some","return [c.fecha].some"],
  ["Enlazar a mano pisa la prueba de otro mes","Object.assign({},f.paymentProofs,aparte,{[ym]:p})","Object.assign({},f.paymentProofs,{[ym]:p})"],
  ["Quitar el cargo solo mira su cajón","? fixedPaymentClavesCerca(f, ym).filter(","? [ym].filter("],
  ["Quitar el cargo olvida la apartada","? fixedPaymentClavesCerca(f, ym).filter(","? [ym-1,ym,ym+1].filter("],
  ["Vetar el cargo deja su marca","|| Math.abs(e.paidYm-ym)===1 && fixedPaymentDiaDe(","|| false && fixedPaymentDiaDe("],
  ["Editar olvida la prueba del cajón de antes","    [K,K-1,K+1].some(","    [K,K-1].some("],
  ["Sincronizar quita la marca a mano","||fixedPaymentCajonAjeno(s,e,ym)&&e.paidDay!==recDay(q.date)||","||"],
  ["El previsto no mira el cajón de al lado","!fixedReglaSaldo&&(e.paymentProofs[y*12+m+1]||","!fixedReglaSaldo&&("],
  ["El saldo mira el cajón de al lado","!fixedReglaSaldo&&(e.paymentProofs[y*12+m+1]||","(e.paymentProofs[y*12+m+1]||"],
  ["El saldo cambia cargos de mes","if(!e||!e.id||fixedReglaSaldo) return FIXED_SIN_CRUCES;","if(!e||!e.id) return FIXED_SIN_CRUCES;"],
  ["El saldo lee las pruebas de otros cajones","if(fixedReglaSaldo){ if(!p","if(false){ if(!p"],
  ["El saldo cuenta el variable cobrado el mes siguiente","trasFin=!fixedReglaSaldo&&due","trasFin=due"],
  ["El saldo recuerda lo que calculó la pantalla","+\"|\"+t+\"|\"+fixedReglaSaldo;","+\"|\"+t;"],
  ["En pausa, «¿Te llega?» lo resta dos veces","const lleva=(fixedSinCobroIn(e,y,m)||","const lleva=(false||"],
  ["Pagado de otra forma, «¿Te llega?» lo resta dos veces","const lleva=(fixedSinCobroIn(e,y,m)||fixedPagadoFuera(state,e,y,m,today))","const lleva=fixedSinCobroIn(e,y,m)"],
  ["«¿Te llega?» devuelve lo que el saldo no restó","if(fixedDevueltoAlSaldo(s,e,y,m,t,lecturaDeSusRecibos(s,accOf(e)),bp)) return false;",""],
  ["El previsto da por cobrado lo que el saldo devuelve","&&!fixedDevueltoAlSaldo(state,e,curYear,curMonth,today,leidaDe(accOf(e)),bpMes)",""],
  ["El cobrado el mes siguiente va el primero de la lista","mes===m%12+1?","false?"],
  ["El que cruza es gasto del día a día","return !!c || reciboPagadoCon","return reciboPagadoCon"],
  ["Plan no mira el mes de antes del ciclo","suyos.concat(mesSig,mesAnt)","suyos.concat(mesSig)"],
  ["¿Te llega? olvida el de noviembre","[-1,1].forEach(function(paso){\n      const l=","[1].forEach(function(paso){\n      const l="],
  ["¿Te llega? lo resta aunque el cierre ya lo restara","if(paso<0&&!(leidoMs>=vencido)||","if("],
  ["¿Te llega? da por restado el del 30 con la marca del 2","&&!fixedMarcaDeAlLado(state,e,y,m,today)) evs",") evs"],
  ["Cualquier marca es la del mes de al lado","&&fixedPaymentPersistedDay(s,e,y,m,t)==null;",";"],
  ["El aviso cree la marca del 2","return fixedMarcaDeAlLado(s,e,y,m,t)?fixedPaymentState(s,e,y,m,t).paid:","return "],
  ["El aviso sale aunque ya se cobrara","return fixedMarcaDeAlLado(s,e,y,m,t)?fixedPaymentState(s,e,y,m,t).paid:","return fixedMarcaDeAlLado(s,e,y,m,t)?false:"],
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
  ["El extracto de otra cuenta cruza","tx:tx,duda:fixedPaymentOtraCuenta(s,bank,tx)}","tx:tx}"],
  ["Otro cargo le quita el mes a la prueba guardada","if(cs.length>1) [l.y*12+l.m,ym]","if(false) [l.y*12+l.m,ym]"],
  ["La prueba que dejó la publicada no decide entre dos iguales","[l.y*12+l.m,ym].concat(","[l.y*12+l.m].concat("],
  ["La prueba apartada por un enlace no decide entre dos iguales","[l.y*12+l.m,ym].concat(fixedPaymentApartadas(e))","[l.y*12+l.m,ym]"],
  ["El calcado con otra referencia paga el otro mes","(duda||!fixedPaymentEsOtro(c,x))","!fixedPaymentEsOtro(c,x)"],
  ["El rechazado vuelve por su fila","otra=!buenas&&","otra=false&&"],
  ["Solo se mira el rechazado del cajón siguiente","[ym+1].concat(fixedPaymentApartadas(e)).find(function(k){\n    var q","[ym+1].find(function(k){\n    var q"],
  ["El rechazado de al lado no deja guardar el bueno","fixedPaymentStoredProof(s,e,y,m,true)) return e;","fixedPaymentStoredProof(s,e,y,m)) return e;"],
  ["La marca del enlace deshecho fuera se queda","sueltas.push(e.id+p.identity);",";"],
  ["La marca se va aunque el cargo siga atado","if(p.kind===\"expense\"&&!Object.values(e.paymentProofs||{}).some(function(q){return q.identity===p.identity;}))","if(p.kind===\"expense\")"],
  ["El enlace a mano se queda sin su marca","if(!q||q.kind!==\"book\"&&e.paidYm!==ym||","if(!q||"],
  ["La marca se repone con un cargo que cruza","||!fixedPaymentCruces(state,e,y,m).length)next=","||true)next="],
  ["Con enlace a mano se cambia el día de la marca","q.kind!==\"book\"&&e.paidYm!==ym||","q.kind!==\"book\"||"],
  ["La marca del cargo de al lado se borra","||fixedMarcaDeAlLado(s,e,y,m,today)&&fixedPaymentCruces(s,e,y,m).length)return e;",")return e;"],
  ["La marca de la fecha contable se queda sin cargo que cruce","fixedMarcaDeAlLado(s,e,y,m,today)&&fixedPaymentCruces(s,e,y,m).length)return e;","fixedMarcaDeAlLado(s,e,y,m,today))return e;"],
  ["No compensa el cargo del mes de al lado en un mes sin cobro","if(dia){ changed=true;e=Object.assign({},e,{paidYm:ym,paidDay:dia}); }",""],
  ["No compensa el del pagado de otra forma","(fixedSinCobroIn(e,y,m)||fixedMarcadoAMano(e,y,m)!=null)&&fixedPaymentCruces(s,e,y,m).length","fixedSinCobroIn(e,y,m)&&fixedPaymentCruces(s,e,y,m).length"],
  ["Compensa también en un mes normal","if(e.paidYm!==ym&&(fixedSinCobroIn(e,y,m)||fixedMarcadoAMano(e,y,m)!=null)&&","if(e.paidYm!==ym&&"],
  ["Plan busca el año al revés","(mes-mm.m>6?-1:mes-mm.m<-6?1:0)","(mes>mm.m?-1:0)"],
];
let vivos=0;
MUTANTES.forEach(([n,de,a],i)=>{
  let puesto=0;
  const M=carga(disco,(f,src)=>{ const k=src.split(de).length-1;if(!k) return src;assert.equal(k,1,"ancla repetida: "+n);puesto=1;return src.replace(de,()=>a); });
  assert.equal(puesto,1,"el mutante «"+n+"» ya no encaja: actualízalo");
  // Un mutante que revienta no está vigilado: solo cuenta el que cae por una comprobación.
  let cae=correr(M,B,true,true)[0];
  for(let j=1;!cae&&j<=400;j++) try{ historia(M,B,j);sinExtracto(M,B,j);enlaces(M,B,j); }catch(e){ if(e.code==="ERR_ASSERTION") cae="historia "+j; }
  if(!cae) vivos++;console.log((cae?"☠ ":"✗ SOBREVIVE ")+n+(cae?" ← "+cae:""));
});
console.log("En la publicada caen: "+correr(B,B,true).length+" de "+SUITE.length);
if(caen.length||malas||vivos) process.exit(1);
