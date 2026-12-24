// Un recibo tiene UN día, el de Madrid, esté donde esté el móvil (24/12/2026). El cargo de las 00:15 del día 1 ya era de octubre
// (`fixedMesCargo`), pero el plazo, la marca derivada y «esta semana» del chat preguntaban el día al móvil: en Canarias y Nueva York
// seguían en septiembre y el recibo pagado salía sin marca y atrasado. Cada caso se mira en los cuatro husos y todos tienen que
// decir lo de Madrid. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const reloj={ms:0}, copia=x=>JSON.parse(JSON.stringify(x));
const HUSOS={Madrid:"Europe/Madrid",Canarias:"Atlantic/Canary","Nueva York":"America/New_York",Tokio:"Asia/Tokyo"};
function carga(cambios=[]){
  let js=JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n"), chat=lee("src/lazy/chat-cifras.js");
  for(const [a,b] of cambios){
    assert.equal((js+chat).split(a).length,2,"el mutante no encuentra su línea: "+a);
    js=js.replace(a,()=>b); chat=chat.replace(a,()=>b);
  }
  const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[reloj.ms])); } static now(){ return reloj.ms; } };
  vm.runInContext(chat+"\nthis.chatCifras=chatCifras;",c);
  return c;
}
function en(c,huso,iso,f){
  const antes=process.env.TZ, ms=reloj.ms;
  process.env.TZ=HUSOS[huso]; reloj.ms=Date.parse(iso); c.fixedHoyVisto=null;
  try{ return f(); }finally{ process.env.TZ=antes; reloj.ms=ms; c.fixedHoyVisto=null; }
}
/* `cargo` y `ahora` llevan el desfase de Madrid de ese día. En los tres primeros el móvil de Canarias o Nueva York sigue en el mes
   anterior; en los cambios de hora, en el día anterior; en «víspera» es Tokio el que ya ha pasado de mes. */
const CASOS=[
  {n:"cambio de mes",cargo:"2026-10-01T00:15:00+02:00",ahora:"2026-10-01T00:30:00+02:00",y:2026,m:10,d:1},
  {n:"primer mes con la hora de verano",cargo:"2026-04-01T00:15:00+02:00",ahora:"2026-04-01T00:30:00+02:00",y:2026,m:4,d:1},
  {n:"primer mes con la hora de invierno",cargo:"2026-11-01T00:15:00+01:00",ahora:"2026-11-01T00:30:00+01:00",y:2026,m:11,d:1},
  {n:"fin de año",cargo:"2027-01-01T00:15:00+01:00",ahora:"2027-01-01T00:30:00+01:00",y:2027,m:1,d:1},
  {n:"cambio de hora de marzo",cargo:"2026-03-29T00:15:00+01:00",ahora:"2026-03-29T03:10:00+02:00",y:2026,m:3,d:29},
  {n:"cambio de hora de octubre",cargo:"2026-10-25T00:15:00+02:00",ahora:"2026-10-25T02:30:00+01:00",y:2026,m:10,d:25},
  {n:"víspera del cambio de mes",cargo:"2026-09-30T21:00:00+02:00",ahora:"2026-09-30T23:30:00+02:00",y:2026,m:9,d:30},
];
function estado(k,recibo={}){
  return {accounts:[{id:"rv",ent:"revolut",role:"ambos",value:5000,spendFrom:true}],settings:{expenseBanks:["revolut"]},
    fixed:[Object.assign({id:"r",name:"RECIBO EJEMPLO",amount:650,bankAmount:650,freq:"mensual",day:k.d,account:"revolut",category:"vivienda",active:true},recibo)],
    bankTx:[],debts:[],oneoffs:[],flows:[],goals:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],
    expenses:[{id:"x",date:new Date(k.cargo).toISOString(),amount:650,merchant:"OTRO COMERCIO",category:"vivienda",source:"ob",ent:"revolut",status:"BOOK",extId:"ref-x"}]};
}
// Lo que hace la ficha de Gastos al enlazar.
function enlaza(c,s){
  const a=c.fixedMesCargo(s,s.fixed[0],s.expenses[0]), l=c.linkFixedPayment(s,"x","r",a.y,a.m,a.today);
  return c.marcarCargosEnlazados(l,a.y,a.m,a.today,"x").state;
}
// Lo que hace el pull del plan: las filas llegan nuevas y se les vuelve a calcular la marca.
const llega=(c,s)=>c.planSyncDerived({...s,fixed:s.fixed.map(f=>({...f}))},{...s,fixed:[]});
const edita=(c,s,p)=>{ let r=s; c.patchFixedById(f=>{ r=f(r); },"r",p); return r; };
const saldo=(c,s)=>c.saldoCuentaMostrada(s.accounts[0],c.insumosSaldoGasto(s));
const marca=s=>[s.fixed[0].paidYm??null,s.fixed[0].paidDay??null,s.fixed[0].wait??null];
// Todo lo que se decide con el día, tras enlazar el cargo desde ese móvil.
function dice(c,k,huso,recibo){
  const o=en(c,huso,k.ahora,()=>{
    const s=enlaza(c,estado(k,recibo)), prueba=copia(s.fixed[0].paymentProofs), sem=c.chatCifras.semana(s), v=saldo(c,s), marcas={}, valores={enlazar:s.accounts[0].value};
    const pasos={llega:llega(c,s),"mismo importe":edita(c,s,{name:"RECIBO EJEMPLO",amount:650}),nombre:edita(c,s,{name:"OTRO NOMBRE",amount:650}),dia:edita(c,s,{day:s.fixed[0].day||k.d,amount:650})};
    for(const p in pasos){
      const f=pasos[p].fixed[0]; marcas[p]=marca(pasos[p]); valores[p]=pasos[p].accounts[0].value;
      if(p==="nombre") for(const q in f.paymentProofs){ assert.equal(f.paymentProofs[q].expenseId,"x"); assert.equal(f.paymentProofs[q].date,prueba[q].date); }
      else assert.deepEqual(copia(f.paymentProofs),prueba,p+": la prueba de pago no se toca");
    }
    return {s,pasos,v,dice:{hoy:c.billsHoyDe(k.y,k.m),prueba,marcas,valores,semana:{tarde:sem.tarde,sinDia:sem.sinDia,desde:sem.desde,hasta:sem.hasta,y:sem.y,m:sem.m,lista:copia(sem.lista)}}};
  });
  // Al día siguiente todos los móviles van ya por el mismo: el saldo que enseñan no puede depender de dónde estaba el que marcó.
  en(c,huso,new Date(Date.parse(k.ahora)+36*36e5).toISOString(),()=>{ o.dice.luego=[o.s,...Object.values(o.pasos)].map(s=>saldo(c,s)); });
  return o.dice;
}
const RECIBOS={"con su día":{},"sin día":{day:undefined},"esperando el del mes anterior":k=>({wait:k.y*12+k.m-1})};
function difieren(c){
  const mal=[];
  for(const k of CASOS) for(const r in RECIBOS){
    const rec=typeof RECIBOS[r]==="function"?RECIBOS[r](k):RECIBOS[r], madrid=dice(c,k,"Madrid",rec);
    for(const h in HUSOS){ const d=dice(c,k,h,rec); try{ assert.deepEqual(d,madrid); }catch(e){ mal.push(k.n+", "+r+", "+h); } }
  }
  return mal;
}
const c=carga();
test("el cargo de su día paga el recibo en los cuatro husos",()=>{
  for(const k of CASOS) for(const h in HUSOS){
    const d=dice(c,k,h), donde=k.n+", "+h, ym=k.y*12+k.m;
    assert.deepEqual(Object.keys(d.prueba),[String(ym)],donde);
    assert.equal(d.hoy,k.d,donde+": el plazo del recibo");
    assert.deepEqual(d.marcas.llega,[ym,k.d,null],donde+": la marca derivada");
    assert.deepEqual([d.semana.tarde,d.semana.desde,d.semana.m,d.semana.y,d.semana.lista.length],[0,k.d,k.m,k.y,0],donde+": la semana del chat");
  }
});
test("plazo, marca, semana, ediciones y saldo: en cualquier huso, lo de Madrid",()=>{ assert.deepEqual(difieren(c),[]); });

/* Dos móviles de la misma cuenta que se bajan el plan el uno del otro, con el recibo ya enlazado también el mes anterior: con el
   día de cada uno, el de Madrid ponía la marca de octubre y el de Nueva York la devolvía a septiembre en cada vuelta. */
function vaiven(c,k,otro){
  const pa=k.m===1?12:k.m-1, py=k.m===1?k.y-1:k.y, previo=py+"-"+String(pa).padStart(2,"0")+"-"+(k.d===29?"28":String(k.d).padStart(2,"0"));
  let s=estado(k); s.expenses.push(Object.assign({},s.expenses[0],{id:"p",date:previo+"T10:00:00.000Z",extId:"ref-p"}));
  s=en(c,"Madrid",k.ahora,()=>{ const a=c.fixedMesCargo(s,s.fixed[0],s.expenses[1]); return enlaza(c,c.linkFixedPayment(s,"p","r",a.y,a.m,a.today)); });
  const movil=()=>({...copia(s),_historyOwner:"yo",_planSync:{owner:"yo",revision:"r0",base:{fixed:copia(s.fixed),debts:[]},conflicts:[]}});
  const m={Madrid:movil(),[otro]:movil()}, visto=[];
  let nube={fixed:copia(s.fixed),debts:[],accounts:copia(s.accounts)}; nube.fixed[0].note="vuelta 0";
  for(let i=1;i<=8;i++){
    const h=i%2?"Madrid":otro, ahora=new Date(Date.parse(k.ahora)+i*3e4).toISOString();
    en(c,h,ahora,()=>{
      const prev=m[h], baja=copia(nube), sig=c.planSyncDerived({...prev,accounts:baja.accounts,...c.planSyncPull(prev,baja,"yo","r"+i,false)},prev);
      m[h]=c.planSyncAck(sig,"yo",copia(sig),"r"+i,"s"+i);
      // Cada vuelta trae algo escrito en el otro: una fila igual que la de antes ni se vuelve a mirar.
      nube={fixed:copia(sig.fixed),debts:[],accounts:copia(sig.accounts)}; nube.fixed[0].note="vuelta "+i;
      visto.push(JSON.stringify([marca(sig),sig.accounts[0].value,sig.fixed[0].paymentProofs,sig._planSync.conflicts.length]));
    });
  }
  return {visto,prueba:s.fixed[0].paymentProofs,value:s.accounts[0].value};
}
test("dos aparatos en husos distintos no se quitan la marca al sincronizar",()=>{
  for(const k of CASOS) for(const h of ["Canarias","Nueva York","Tokio"]){
    const v=vaiven(c,k,h);
    assert.equal(Object.keys(v.prueba).length,2,k.n);
    assert.deepEqual([...new Set(v.visto)],[JSON.stringify([[k.y*12+k.m,k.d,null],v.value,v.prueba,0])],k.n+", Madrid y "+h);
  }
});

/* «El banco aún no lo ha cobrado» sí mueve el saldo que se ve, y ese va por el día del móvil: donde el recibo todavía no toca, no se
   escribe (al llegar el día se restaría de menos). Donde ya toca, como siempre. */
function espera(c,huso,ahora,dia,leido){
  return en(c,huso,ahora,()=>{
    const s=estado({cargo:ahora,d:dia}); s.expenses=[]; s.lastBankSync=Date.parse(leido);
    // El banco ya ha traído otros cargos de este mes: su silencio sobre el recibo dice algo.
    s.bankTx=[{id:"b1",ent:"revolut",date:"2026-10-02",amount:9,merchant:"PANADERIA EJEMPLO",status:"BOOK"}];
    const l=llega(c,s), e=edita(c,s,{day:dia,freq:"mes"});
    return [marca(l)[2],marca(e)[2],saldo(c,l)===saldo(c,s)];
  });
}
test("«aún no cobrado» solo donde el recibo ya toca",()=>{
  const YM=2026*12+10, noche="2026-10-15T00:30:00+02:00", tarde="2026-10-15T18:00:00+02:00", leido="2026-10-15T00:20:00+02:00";
  assert.deepEqual(espera(c,"Madrid",noche,15,leido),[YM,YM,true]);
  assert.deepEqual(espera(c,"Tokio",noche,15,leido),[YM,YM,true]);
  assert.deepEqual(espera(c,"Nueva York",noche,15,leido),[null,null,true]);
  // El recibo del 14 ya tocaba en los dos sitios.
  assert.deepEqual(espera(c,"Nueva York",noche,14,leido),[YM,YM,true]);
  assert.deepEqual(espera(c,"Nueva York",tarde,15,"2026-10-15T17:50:00+02:00"),[YM,YM,true]);
  // Leído a las 23:50 de ayer en Madrid no dice nada de hoy, aunque en Nueva York sea el mismo día.
  assert.deepEqual(espera(c,"Nueva York","2026-10-15T00:10:00+02:00",14,"2026-10-14T23:50:00+02:00"),[null,null,true]);
});

test("cada pieza del día hace falta",()=>{
  const viejo="const mv=new Date(d),hoy={y:mv.getFullYear(),m:mv.getMonth()+1,d:mv.getDate()}";
  const pruebas=c2=>{ if(difieren(c2).length) return true; for(const k of CASOS){ const v=vaiven(c2,k,"Nueva York"); if(new Set(v.visto).size>1) return true; } return false; };
  for(const [que,a,b] of [
    ["el plazo","function billsHoyDe(y, m){ return fixedHoyDe(y,m); }","function billsHoyDe(y, m){ const n=new Date(); return n.getFullYear()===y&&n.getMonth()+1===m?n.getDate():new Date(y,m,0).getDate(); }"],
    ["la marca","const d=+new Date(),hoy=madridYmdParts(d)","const d=+new Date(); "+viejo],
    ["el saldo de la marca","return antes.size?Object.assign({},con,{fixed:fixed}):con;","return conSaldoMostrado(s,Object.assign({},s,{fixed:fixed}));"],
    ["la edición","const d=new Date(),hoy=madridYmdParts(+d),y=hoy.y,m=hoy.m,today=hoy.d;\n    let it","const d=new Date(); "+viejo+",y=hoy.y,m=hoy.m,today=hoy.d;\n    let it"],
    ["la semana","var d=madridYmdParts(ms==null?Date.now():ms), y=d.y, m=d.m, hoy=d.d,","var d=new Date(ms==null?Date.now():ms), y=d.getFullYear(), m=d.getMonth()+1, hoy=d.getDate(),"],
  ]) assert.ok(pruebas(carga([[a,b]])),"nadie nota que falte "+que);
});
