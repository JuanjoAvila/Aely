// Ayudantes comunes de las baterías C1-C7 del recibo 30/31. Uso: CAND=<árbol candidato> PUB=<árbol de la publicada> node <batería>.mjs. Datos inventados.
import path from "node:path";
import {pathToFileURL} from "node:url";
const CAND=process.env.CAND,PUB=process.env.PUB;if(!CAND||!PUB){ console.log("faltan CAND y PUB");process.exit(2); }
const {loadPureLogic}=await import(pathToFileURL(path.join(CAND,"scripts/load-pure-logic.mjs")).href);
const de=raiz=>f=>fs.readFileSync(path.join(raiz,f),"utf8").replace(/\r\n/g,"\n"),disco=de(CAND),deGit=de(PUB);
// EL RECIBO DEL 30 QUE EL BANCO COBRA EL 2 (23/12/2026, #1162). Un cargo es del vencimiento más cercano de su recibo.
// Se compara con el código publicado justo antes (`BASE`, el mismo mecanismo de `recibo-invariante`): lo que cambia es
// a qué mes pertenece un cargo, nunca cuántos recibos paga ni el saldo del banco. Todo inventado.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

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
function azar(sem){ let a=sem>>>0;return ()=>{ a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296; }; }
// Generador general: 1-3 recibos de cualquier tipo, cobros a su día, tarde, antes, dobles o ausentes, por fila, extracto, los dos o aviso.
const FREQS=[["mes",1],["bi",2],["tri",3],["sem",6],["anual",12]];
function alAzar(B,sem){
  const r=azar(sem*31+5),en=(a,b)=>a+Math.floor(r()*(b-a+1)),hoy=fecha(2026,11,en(1,150)),s=estado({ciclo:r()<.5,recibo:{amount:50}});
  const nomDia=en(27,31);s.expenses=[10,11,12,13,14,15].map(k=>{ const y=2026+(k>12?1:0),m=(k-1)%12+1;return fecha(y,m,Math.min(nomDia,ultimo(y,m))); }).filter(d=>d<=hoy).map(NOMINA);
  s.flows[0].day=nomDia;
  const otroMes=r()<.3;
  s.fixed=[["gim","GIMNASIO SINTETICO",50],["aca","ACADEMIA INVENTADA",r()<.4?50:72.5],["segu","SEGURO FICTICIO",31.2]].slice(0,en(1,3)).map(([id,name,amount])=>{
    const f=r()<.7?FREQS[0]:FREQS[en(1,4)],o={id,name,amount,freq:f[0],day:r()<.7?en(25,31):en(1,28),account:"sabadell",category:"deporte"};
    if(f[1]>1){ o.month=en(1,12);o.months=undefined; } if(r()<.08) o.paused=true; if(r()<.1) o.variable=true; return o; });
  const ve=["fila","extracto","ambos","aviso"][en(0,3)];
  s.fixed.forEach(f=>{ for(let t=2026*12+9;t<=2027*12+4;t++){ const y=Math.floor((t-1)/12),m=(t-1)%12+1;
    if(r()<.12) continue; const n=r()<.06?2:1;
    for(let i=0;i<n;i++){ const d=fecha(y,m,Math.min(f.day,ultimo(y,m))+(r()<.35?0:en(-6,6)));if(d>hoy) continue;
      cargo(s,d,{ve:r()<.85?ve:MODOS[en(0,2)],nombre:r()<.9?f.name:"CARGO EJEMPLO "+en(1,3),importe:r()<.93?f.amount:f.amount+en(-3,3)/10,mas:r()<.05?{reciboId:f.id}:{}}); } } });
  let q=s;const corte=r();
  if(corte<.35) q=copia(alDia(B,s,hoy)); else if(corte<.5) q=copia(alDia(B,s,hoy,fecha(2026,10,en(1,120))));
  const vista=r();if(vista<.25) q=sinBanco(q); else if(vista<.45) q=copia({...q,bankTx:[]});
  if(r()<.12) q.fixed.forEach(f=>{ const p=Object.values(f.paymentProofs||{})[0],e=q.expenses.find(e=>e.amount>0),id=p?p.identity:e&&("id:"+e.id);if(id){ q.reciboNo=[f.id+"|"+id];q.reciboNoAt={[f.id+"|"+id]:1}; } });
  if(r()<.1) q.fixed.forEach(f=>{ const t=2026*12+en(11,14);f.paidYm=t;f.paidDay=en(1,28); });
  return {s:q,hoy,r,en};
}
const mesesDe=(a,b)=>{ const o=[];for(let t=a;t<=b;t++) o.push([Math.floor((t-1)/12),(t-1)%12+1]);return o; };
const orden=x=>JSON.stringify(x,(k,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(q=>[q,v[q]])):v);
// El cargo que paga cada mes, por su identidad.
const quienPaga=(V,s,id,y,m,hoy)=>{ V.pon(hoy);const r=st(V,s,y,m,hoy,id);return !r.paid?"-":V.c.reciboPagadoCon(r)||"marca"; };
export {assert,fs,path,CAND,PUB,disco,deGit,carga,cents,copia,ultimo,fecha,NOMINA,cargo,estado,st,conQue,saldo,plan,gastadoMes,unoSolo,MODOS,lectura,leida,paseo,deAlLado,hoja,VENCE,sinBanco,alDia,FEB,CAJON,MANO,LLENOS,pruebas,lee5,apartada,enlaza,lleno,azar,FREQS,alAzar,mesesDe,orden,quienPaga};
