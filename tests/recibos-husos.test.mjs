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
  return c.marcarCargosEnlazados(l,a.y,a.m,a.today,"x",s).state;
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
    for(const h in HUSOS){ const d=dice(c,k,h,rec);
      // Quien enlaza en la víspera del cargo pone ya la marca (`conSaldoDeFila`); en Madrid la pone la sincronización.
      const suya=/^cambio de hora/.test(k.n)&&h==="Nueva York";
      try{ if(suya) assert.deepEqual(d.marcas.llega,madrid.marcas.llega); assert.deepEqual(suya?{...d,marcas:0}:d,suya?{...madrid,marcas:0}:madrid); }catch(e){ mal.push(k.n+", "+r+", "+h); } }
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

// Marcada en Madrid la noche del 1, el móvil que aún va por septiembre enseña lo mismo.
function esperaDeNoche(c){
  const t="2026-10-01T00:30:00+02:00", s=estado(CASOS[0]); s.expenses=[]; s.lastBankSync=Date.parse("2026-10-01T00:20:00+02:00");
  s.bankTx=[{id:"b1",ent:"revolut",date:"2026-10-01",amount:9,merchant:"PANADERIA EJEMPLO",status:"BOOK"}];
  const l=en(c,"Madrid",t,()=>llega(c,s));
  return [marca(l)[2],...["Madrid","Nueva York"].map(h=>en(c,h,t,()=>saldo(c,l)))].join(" ");
}
test("lo que espera al banco desde esta noche en Madrid se ve igual donde aún es el mes pasado",()=>assert.equal(esperaDeNoche(c),"24322 4350 4350"));

/* DESHACER Y GUARDAR SIN CAMBIAR NADA (24/12/2026). Dos fallos de dinero que se veían igual en los cuatro husos: «no es este recibo»
   quitaba la prueba y dejaba el recibo «pagado» sin cargo detrás, y volver a guardar un recibo que el banco aún no ha cobrado
   retiraba la espera sin devolver nada al saldo, que se restaba otra vez. Se compara al céntimo lo guardado y lo que se ve. */
vm.runInContext(lee("src/modules/14-v4-screens.js").match(/\nfunction reciboDesenlazar\([\s\S]*?\n\}\n/)[0],c);
const OCT=2026*12+10, mas=(iso,min)=>new Date(Date.parse(iso)+min*6e4).toISOString();
const movil=s=>({...copia(s),_historyOwner:"yo",_planSync:{owner:"yo",revision:"r0",base:{fixed:copia(s.fixed),debts:[]},conflicts:[]}});
// Lo que hace el pull: cuentas y gastos de la nube, el plan a tres vías y la marca recalculada. Sin subir todavía.
const baja=(c,prev,nube,rev)=>{ const n=copia(nube); return c.planSyncDerived({...prev,accounts:n.accounts,expenses:n.expenses,reciboNo:n.reciboNo,...c.planSyncPull(prev,n,"yo",rev,false)},prev); };
const sube=(c,s,rev)=>c.planSyncAck(s,"yo",copia(s),s._planSync.revision,rev);
// Otro móvil escribe una nota: una fila igual que la de antes ni se vuelve a mirar.
const nota=(s,t)=>({...s,fixed:s.fixed.map(f=>f.id==="r"?{...f,note:t}:f)});
const ve=(c,s)=>[...marca(s),Math.round(s.accounts[0].value*100),Math.round(saldo(c,s)*100)];
const edita2=(c,s,p,alcance)=>{ const h=c.madridYmdParts(Date.now()); return c.fixedEditarRecibo(s,"r",p,alcance||"desde",h.y,h.m,h.d); };
const EDICIONES={"nada":null,"nada, fila sin marca":null,"mismo día":(c,s,dia)=>edita(c,s,{day:dia}),"mismo día, por pasos":(c,s,dia)=>edita2(c,s,{day:dia}),
  "mismo importe":(c,s,dia)=>edita(c,s,{amount:650,bankAmount:650,day:dia}),"otro nombre":(c,s)=>edita(c,s,{name:"OTRO NOMBRE"}),
  "675":(c,s)=>edita(c,s,{amount:675,bankAmount:675}),"675, por pasos":(c,s)=>edita2(c,s,{amount:675,bankAmount:675}),"675, solo este mes":(c,s)=>edita2(c,s,{amount:675},"mes")};

function deshace(c,huso,otro,dia,ed,primero){
  const k=CASOS[0], hoy=k.ahora, mal=[], pon=(que,ok)=>{ if(!ok) mal.push([huso,otro,"día "+dia,ed,primero,que].join(", ")); };
  // Los dos parten del mismo recibo enlazado, sin marca derivada todavía: cada uno la saca de la prueba.
  const s0=en(c,huso,hoy,()=>enlaza(c,estado(k,{day:dia})));
  // Enlazado sin marca en la fila: se deshace sin veto, y el otro móvil solo ve que la prueba ya no está.
  if(ed==="nada, fila sin marca") delete s0.expenses[0].reciboId;
  const saca=h=>en(c,h,mas(hoy,1),()=>baja(c,movil(s0),nota(s0,"a"),"r1"));
  let A=saca(huso), B=saca(otro);
  pon("los dos parten pagados",[A,B].every(s=>s.fixed[0].paidYm===OCT));
  if(EDICIONES[ed]) A=en(c,huso,mas(hoy,2),()=>EDICIONES[ed](c,A,dia));
  // Se mide con el día de Madrid: el móvil que aún va por septiembre no conoce el recibo de octubre, y sujetar lo que él ve dejaba 650 de más al día siguiente.
  const antes=en(c,"Madrid",mas(hoy,3),()=>saldo(c,A)), otros=copia(A.fixed[0].paymentProofs); delete otros[OCT];
  A=en(c,huso,mas(hoy,3),()=>c.reciboDesenlazar(A,A.fixed[0],A.expenses[0],k.y,k.m,k.d).state);
  const D=A; if(A.expenses[0].reciboId!==s0.expenses[0].reciboId) pon("deshacer no mueve lo que se ve",en(c,"Madrid",mas(hoy,3),()=>Math.round(saldo(c,D)*100)===Math.round(antes*100)));
  const mira=(s,que,h,min)=>en(c,h,mas(hoy,min),()=>{
    pon(que+": sin marca",marca(s)[0]===null&&marca(s)[1]===null);
    pon(que+": sin pagar",c.fixedPaymentState(s,s.fixed[0],k.y,k.m,k.d).paid===false);
    pon(que+": solo se va esa prueba",JSON.stringify(s.fixed[0].paymentProofs)===JSON.stringify(otros));
    pon(que+": lo guardado",Math.round(s.accounts[0].value*100)===Math.round(A.accounts[0].value*100));
    // Contra lo mismo sin sincronizar y a la misma hora: a medianoche el calendario cambia solo lo que se ve.
    pon(que+": lo que se ve",Math.round(saldo(c,s)*100)===Math.round(saldo(c,D)*100));
  });
  mira(A,"deshecho",huso,3);
  // En los dos sentidos: el otro ya había subido su marca, o la tenía solo para él.
  if(primero==="el otro subió la suya"){ B=sube(c,B,"s1"); A={...A,_planSync:{...A._planSync,base:{fixed:copia(B.fixed),debts:[]}}}; }
  B=en(c,otro,mas(hoy,4),()=>baja(c,B,nota(A,"b"),"r2")); mira(B,"en el otro",otro,4);
  A=en(c,huso,mas(hoy,5),()=>baja(c,sube(c,A,"s2"),nota(B,"c"),"r3")); mira(A,"de vuelta",huso,5);
  // Y otra lectura del banco, más tarde y sin cargos nuevos.
  B=en(c,otro,mas(hoy,600),()=>baja(c,sube(c,{...B,lastBankSync:Date.parse(hoy)+599*6e4},"s3"),nota(A,"d"),"r4")); mira(B,"lectura posterior",otro,600);
  return mal;
}
test("«no es este recibo» deja el recibo sin pagar, también en el otro móvil",()=>{
  const mal=[];
  for(const h in HUSOS) for(const o in HUSOS) for(const dia of [1,5]) for(const ed in EDICIONES) for(const p of ["el otro no había subido","el otro subió la suya"]) mal.push(...deshace(c,h,o,dia,ed,p));
  assert.deepEqual(mal.slice(0,12),[],mal.length+" fallos");
});
/* El que casó el extracto no guarda prueba: la marca sale del cargo de `bankTx`. Y uno del 1 puede haber pagado el mes anterior. */
function sinPrueba(c,huso,otro,subio){
  const k=CASOS[0], T="2026-10-01T13:00:00+02:00", mal=[]; let s=estado(k); s.fixed[0].name="OTRO COMERCIO";
  Object.assign(s.expenses[0],{reciboId:"r",date:"2026-10-01T10:00:00.000Z"});
  s.bankTx=[{id:"b",ent:"revolut",date:"2026-10-01",amount:650,merchant:"OTRO COMERCIO",status:"BOOK",extId:"ref-x"}];
  const saca=h=>en(c,h,T,()=>baja(c,movil(s),nota(s,"a"),"r1"));
  let A=saca(huso), B=saca(otro);
  if(marca(A)[0]!==OCT||marca(B)[0]!==OCT) mal.push([huso,otro,subio,"parten pagados"].join(", "));
  if(subio){ A=sube(c,A,"s1"); B=en(c,otro,T,()=>baja(c,B,A,"s1")); }
  const v=en(c,huso,mas(T,1),()=>saldo(c,A));
  A=en(c,huso,mas(T,1),()=>c.reciboDesenlazar(A,A.fixed[0],A.expenses[0],k.y,k.m,k.d).state);
  if(en(c,huso,mas(T,1),()=>Math.round(saldo(c,A)*100)!==Math.round(v*100))) mal.push([huso,otro,subio,"deshacer mueve lo que se ve"].join(", "));
  // Si la marca no se había subido, la fila de la nube es la misma de antes y solo viaja el veto.
  B=en(c,otro,mas(T,2),()=>baja(c,B,subio?A:{...A,fixed:nota(s,"a").fixed},"r2"));
  for(const [que,h,x] of [["deshecho",huso,A],["en el otro",otro,B]]) en(c,h,mas(T,2),()=>{
    if(JSON.stringify(ve(c,x))!==JSON.stringify([null,null,null,565000,435000])||c.fixedPaymentState(x,x.fixed[0],k.y,k.m,k.d).paid) mal.push([huso,otro,subio,que,JSON.stringify(ve(c,x))].join(", "));
  });
  return mal;
}
test("«no es este recibo» también suelta la marca del que casó el extracto, sin prueba guardada",()=>{
  const mal=[]; for(const h in HUSOS) for(const o in HUSOS) for(const s of [true,false]) mal.push(...sinPrueba(c,h,o,s));
  assert.deepEqual(mal.slice(0,12),[],mal.length+" fallos");
});
test("deshacer el cargo del 1 que pagó el mes anterior quita la marca de ese mes, no otra",()=>{
  const k=CASOS[0];
  for(const h in HUSOS) en(c,h,k.ahora,()=>{
    for(const [dia,queda] of [[30,null],[20,OCT-1]]){
      const s=enlaza(c,estado(k,{day:20})); assert.deepEqual(Object.keys(s.fixed[0].paymentProofs),[String(OCT-1)],h);
      Object.assign(s.fixed[0],{paidYm:OCT-1,paidDay:dia});
      const q=c.reciboDesenlazar(s,s.fixed[0],s.expenses[0],2026,9,30).state;
      assert.deepEqual(copia(q.fixed[0].paymentProofs),{},h); assert.equal(marca(q)[0],queda,h+", marca del "+dia);
    }
  });
});
test("deshacer un cargo no toca lo que se pagó por otro lado",()=>{
  const k=CASOS[0];
  for(const h in HUSOS) en(c,h,k.ahora,()=>{
    const quita=s=>c.reciboDesenlazar(s,s.fixed[0],s.expenses[0],k.y,k.m,k.d).state;
    // Marcado a mano: se queda pagado por eso.
    const mano=quita(llega(c,enlaza(c,estado(k,{pagadoAMano:{[OCT]:1}}))));
    assert.deepEqual(copia(mano.fixed[0].pagadoAMano),{[OCT]:1},h);
    // Una marca de otro día no salió de este cargo.
    const otra=enlaza(c,estado(k)); Object.assign(otra.fixed[0],{paidYm:OCT,paidDay:2});
    assert.deepEqual(marca(quita(otra)),[OCT,2,null],h);
    // La del mes de antes, tampoco.
    const vieja=enlaza(c,estado(k)); Object.assign(vieja.fixed[0],{paidYm:OCT-1,paidDay:1});
    assert.deepEqual(marca(quita(vieja)),[OCT-1,1,null],h);
    // Otro recibo con el mismo nombre, el mismo día y su propio cargo sigue pagado.
    let dos=estado(k); dos.fixed.push({...dos.fixed[0],id:"r2"}); dos.expenses.push({...dos.expenses[0],id:"x2",extId:"ref-x2",merchant:"TERCER COMERCIO"});
    dos=c.linkFixedPayment(enlaza(c,dos),"x2","r2",k.y,k.m,k.d); dos=llega(c,dos);
    const q=quita(dos); assert.deepEqual(marca(q),[null,null,null],h); assert.deepEqual(copia(q.fixed[1]),copia(dos.fixed[1]),h);
    assert.equal(c.fixedPaymentState(q,q.fixed[1],k.y,k.m,k.d).paid,true,h);
  });
});

const NOCHE="2026-10-15T00:30:00+02:00";
function pendiente(){
  const s=estado({cargo:NOCHE,d:15}); s.expenses=[]; s.lastBankSync=Date.parse("2026-10-15T00:20:00+02:00");
  s.bankTx=[{id:"b1",ent:"revolut",date:"2026-10-02",amount:9,merchant:"PANADERIA EJEMPLO",status:"BOOK"}];
  return s;
}
/* `huso` decide «aún no cobrado» y lo compensa (5000 -> 4350); `otro` guarda el recibo antes o después de enterarse. Nadie más
   ha movido dinero: en todas las vueltas tiene que seguir en 4350, en los dos, y con la espera puesta. */
function repite(c,huso,otro,ed,primero,min){
  const mal=[], bien=JSON.stringify([null,null,OCT,435000,435000]), s0=pendiente();
  let nube=nota(s0,"a"), A=en(c,huso,NOCHE,()=>baja(c,movil(s0),nube,"r1")), B=movil(s0), i=1;
  const mira=(s,que,h,m)=>{ const v=en(c,h,mas(NOCHE,m),()=>JSON.stringify(ve(c,s))); if(v!==bien) mal.push([huso,otro,ed,primero,min+" min",que,v].join(" | ")); };
  mira(A,"decide",huso,0);
  const guarda=m=>{ if(EDICIONES[ed]) B=en(c,otro,mas(NOCHE,m),()=>EDICIONES[ed](c,B,15)); };
  if(primero==="guarda antes de enterarse") guarda(min-1);
  B=en(c,otro,mas(NOCHE,min),()=>baja(c,B,A,"r2"));
  if(primero==="guarda después") guarda(min);
  mira(B,"el otro",otro,min);
  for(const m of [min+1,min+2,min+15,18*60]){
    const lee=m===18*60?{lastBankSync:Date.parse(NOCHE)+(m-1)*6e4}:{};
    B=sube(c,B,"b"+(++i)); A=en(c,huso,mas(NOCHE,m),()=>baja(c,{...sube(c,A,"a"+i),...lee},nota(B,"b"+i),"ra"+i)); mira(A,"vuelta a los "+m,huso,m);
    A=sube(c,A,"c"+i); B=en(c,otro,mas(NOCHE,m),()=>baja(c,{...B,...lee},nota(A,"c"+i),"rb"+i)); mira(B,"y en el otro",otro,m);
  }
  return mal;
}
test("«aún no cobrado» se compensa una sola vez, guarde quien guarde y cuando guarde",()=>{
  const mal=[];
  for(const h of ["Madrid","Tokio"]) for(const o in HUSOS) for(const ed in EDICIONES) for(const p of ["guarda antes de enterarse","guarda después"]) for(const min of [2,45]) mal.push(...repite(c,h,o,ed,p,min));
  assert.deepEqual(mal.slice(0,12),[],mal.length+" fallos");
});
test("un solo móvil: volver a guardar lo que espera al banco no mueve el saldo",()=>{
  for(const h in HUSOS) for(const min of [1,45]) for(const ed in EDICIONES){
    const s=en(c,"Madrid",NOCHE,()=>llega(c,pendiente()));
    const e=en(c,h,mas(NOCHE,min),()=>{ const r=EDICIONES[ed]?EDICIONES[ed](c,s,15):s; return ve(c,r); });
    assert.deepEqual(e,[null,null,OCT,435000,435000],[h,min,ed].join(", "));
  }
});
test("la espera se retira cuando de verdad cambia algo",()=>{
  for(const h in HUSOS) en(c,h,mas(NOCHE,45),()=>{
    const s=en(c,"Madrid",NOCHE,()=>llega(c,pendiente()));
    assert.equal(marca(edita(c,s,{day:20}))[2],null,h+": a un día que no ha llegado");
    assert.equal(marca(edita(c,s,{account:"sabadell"}))[2],null,h+": a otro banco");
    const x={...estado({cargo:mas(NOCHE,30),d:15}).expenses[0]}, pagado=edita(c,enlaza(c,{...s,expenses:[x]}),{day:15,amount:650});
    assert.equal(c.fixedPaymentState(pagado,pagado.fixed[0],2026,10,15).paid,true,h);
  });
});

/* EL RECIBO DEL 5 QUE EL BANCO COBRÓ EL 1 (24/12/2026). La fila ya restaba sus 650 €; al enlazarla los restaba además el recibo, y
   el saldo se sujetaba con la cuenta ya bajada: 650 € de menos, que deshacer tampoco devolvía hasta otra lectura del banco. Aquí se
   sigue el mismo recibo los días 1, 2, 5 y 6 y tras leer el banco, sin tocar, enlazado y deshecho. En céntimos: [guardado, a la vista].
   Deshecho es otra vez como sin tocar: el recibo sigue por pagar y el día 5 resta el suyo (26/12/2026). */
const OCTUBRE=(d,h)=>"2026-10-"+String(d).padStart(2,"0")+"T"+h+":00+02:00", UNO={...CASOS[0],cargo:OCTUBRE(1,"12:00"),ahora:OCTUBRE(1,"12:30")};
const lectura=(c,s,real)=>{ const d=real-saldo(c,s); return {...s,lastBankSync:reloj.ms,accounts:s.accounts.map(a=>({...a,value:+(a.value+d).toFixed(2)}))}; };
function sigue(c,h,s){
  const o=[1,2,5,6].map(d=>en(c,h,OCTUBRE(d,"13:00"),()=>ve(c,s).slice(3))), l=en(c,h,OCTUBRE(2,"14:00"),()=>lectura(c,s,4350));
  return JSON.stringify(o.concat([en(c,h,OCTUBRE(2,"14:00"),()=>ve(c,l).slice(3))]));
}
const cent=(...v)=>JSON.stringify(v.map(x=>x.map(e=>e*100))), PAGADO=cent([5000,4350],[5000,4350],[5000,4350],[5000,4350],[5000,4350]), SIN_PAGAR=cent([5000,4350],[5000,4350],[5000,3700],[5000,3700],[5000,4350]);
// Las tres puertas de deshacer: «no es este recibo» en el Plan, la ficha de Gastos y el Deshacer del aviso.
const DESHACEN={"Plan":(c,s)=>c.reciboDesenlazar(s,s.fixed[0],s.expenses[0],2026,10,1).state,"Gastos":(c,s)=>c.desenlazarCargoAMano(s,"x",2026,10,1).state,
  "aviso":(c,s)=>c.desmarcarCargoEnlazado(c.linkFixedPayment(s,"x",null,2026,10,1),"x","r",s).state};
function adelantado(c,husos=Object.keys(HUSOS)){
  const mal=[], pon=(n,v,bien)=>{ if(v!==bien) mal.push(n+": "+v+", debe dar "+bien); };
  for(const h of husos){
    const s0=estado(UNO,{day:5}), hace=(min,f)=>en(c,h,mas(UNO.ahora,min),f), L=hace(0,()=>enlaza(c,s0)), S=hace(5,()=>llega(c,L));
    pon(h+", sin tocar",sigue(c,h,s0),SIN_PAGAR); pon(h+", enlazado",sigue(c,h,L),PAGADO); pon(h+", enlazado y sincronizado",sigue(c,h,S),PAGADO);
    for(const [n,s] of [["al momento",L],["sincronizado",S]]) for(const q in DESHACEN){
      const u=hace(6,()=>DESHACEN[q](c,s)); pon([h,n,"deshecho en "+q].join(", "),sigue(c,h,u),SIN_PAGAR);
      pon([h,n,"deshecho en "+q,"y otra vuelta"].join(", "),sigue(c,h,hace(8,()=>llega(c,u))),SIN_PAGAR);
      // Tres idas y vueltas: no se pone ni se quita dos veces.
      let v=u; for(let i=0;i<3;i++) v=hace(9+i,()=>DESHACEN[q](c,llega(c,enlaza(c,v)))); pon([h,n,"tres veces en "+q].join(", "),sigue(c,h,v),SIN_PAGAR);
    }
    // Leído el banco con el recibo enlazado, deshacer no mueve lo que se ve.
    const leido=en(c,h,OCTUBRE(6,"12:00"),()=>lectura(c,S,4350)); en(c,h,OCTUBRE(6,"12:30"),()=>{ for(const q in DESHACEN) pon(h+", tras leer, "+q,String(ve(c,DESHACEN[q](c,leido))[4]),"435000"); });
  }
  return mal;
}
test("un recibo del 5 cobrado el 1: enlazarlo y deshacerlo no mueve el saldo ni un céntimo",()=>{ assert.deepEqual(adelantado(c).slice(0,12),[]); });

/* DESDE LA VÍSPERA: el cargo es de las 00:05 del día 3 en Madrid y el móvil va aún por el 2. La fila dejaba de restar esa noche y el
   recibo no empezaba hasta el día siguiente: 650 € de menos desde entonces, y deshacer ya sincronizado no los devolvía. El recibo que
   vence después da siempre lo verdadero (deshecho, resta el suyo al llegar su día), y el que vence ese mismo día, lo de Madrid: vencido y sin enlazar restaba también, y enlazar
   no mueve lo que se ve hasta leer el banco. Con otra cifra aquí, deshacerlo en Madrid no cuadraría; en una cuenta solo de recibos la fila no resta y todo sigue como estaba. */
function vispera(c){
  const mal=[], k={cargo:OCTUBRE(3,"00:05"),ahora:OCTUBRE(3,"00:20"),d:3}, dias=[k.ahora,OCTUBRE(3,"18:00"),OCTUBRE(16,"12:00")];
  for(const h of ["Nueva York","Canarias"]) for(const day of [3,15,undefined]) for(const role of ["ambos","fijos"]) for(const sinc of [false,true]){
    const s0=estado(k,{day}); if(role==="fijos"){ s0.accounts[0].role=role; delete s0.accounts[0].spendFrom; }
    const hace=(min,f)=>en(c,h,mas(k.ahora,min),f), ven=(n,s,bien)=>{ const v=dias.map(t=>en(c,h,t,()=>saldo(c,s))); if(String(v)!==String(bien)) mal.push([h,day,role,sinc,n].join(", ")+": "+v+", debe dar "+bien); };
    const L=hace(0,()=>{ const l=enlaza(c,s0); return sinc?llega(c,l):l; });
    if(role==="fijos"){ ven("enlazado",L,[sinc?4350:5000,4350,4350]); continue; }
    const e=day===3?3700:4350; ven("enlazado",L,[e,e,e]);
    for(const q in DESHACEN){ const u=hace(3,()=>DESHACEN[q](c,L)), sin=[4350,e,day?3700:4350]; ven("deshecho en "+q,u,sin); ven("deshecho en "+q+" y otra vuelta",hace(5,()=>llega(c,u)),sin); }
  }
  return mal;
}
test("enlazar y deshacer en la víspera del cargo no quita ni pone dinero al día siguiente",()=>{ assert.deepEqual(vispera(c),[]); });

/* ENLAZAR EN UN HUSO Y DESHACER EN OTRO (24/12/2026): enlazado en Madrid el 1 a las 00:30 y deshecho en Nueva York, aún en septiembre,
   quedaban 5650 guardados. Se compara siempre con el mismo recibo sin tocar, en los dos móviles y hasta seis días después: da igual
   quién enlace, quién deshaga, por qué puerta y si hubo sincronización por medio. En céntimos no hace falta: son enteros.
   En una cuenta de solo recibos «no es este recibo» deja lo del banco, 4.350, también en el móvil que va por el mes de antes; el recibo
   resta el suyo cuando llega su día. */
const CRUCES=[...CASOS.slice(0,4),{n:"víspera en el mismo mes",cargo:OCTUBRE(15,"00:15"),ahora:OCTUBRE(15,"00:30"),y:2026,m:10,d:15}];
function cruce(c,casos){
  const mal=[], deshacen=(k,a)=>({"Plan":s=>c.reciboDesenlazar(s,s.fixed[0],s.expenses[0],a.y,a.m,a.today).state,"Gastos":s=>c.desenlazarCargoAMano(s,"x",a.y,a.m,a.today).state});
  for(const k of casos) for(const day of [1,5,15,undefined]) for(const role of ["ambos","fijos"]) for(const [de,a] of [["Madrid","Nueva York"],["Nueva York","Madrid"],["Madrid","Canarias"],["Tokio","Nueva York"],["Madrid","Madrid"]]){
    const s0=estado(k,{day}); if(role==="fijos"){ s0.accounts[0].role=role; delete s0.accounts[0].spendFrom; }
    const mes=en(c,de,k.ahora,()=>c.fixedMesCargo(s0,s0.fixed[0],s0.expenses[0])), L=en(c,de,k.ahora,()=>enlaza(c,s0));
    const luego=mes.y===k.y&&mes.m===k.m&&(day==null||day>k.d);
    for(const sinc of [false,true]) for(const min of [3,30*60]) for(const [q,quita] of Object.entries(deshacen(k,mes))){
      const banco=luego&&role==="fijos"&&q==="Plan", u=en(c,a,mas(k.ahora,min),()=>{ const r=quita(sinc?llega(c,movil(L)):movil(L)); return sinc?llega(c,r):r; }), donde=[k.n,"día "+day,role,de+" y "+a,sinc?"sincronizado":"seguido",min+" min",q].join(", ");
      if(u.accounts[0].value!==(banco?4350:5000)) mal.push(donde+": guarda "+u.accounts[0].value);
      for(const h of [de,a]) for(const t of [min,min+12*60,min+36*60,6*24*60]) en(c,h,mas(k.ahora,t),()=>{ const bien=saldo(c,s0)-(banco?650:0); if(saldo(c,u)!==bien) mal.push(donde+", visto en "+h+" a los "+t+": "+saldo(c,u)+", debe dar "+bien); });
    }
  }
  return mal;
}
test("enlazar en un huso y deshacer en otro no quita ni pone dinero",()=>{ const mal=cruce(c,CRUCES); assert.deepEqual(mal.slice(0,12),[],mal.length+" fallos"); });
// Si el banco ya leyó el saldo con el cargo dentro, deshacer no lo mueve.
test("en una cuenta de solo recibos ya leída del banco, deshacer deja a la vista lo que leyó",()=>{
  for(const h in HUSOS){
    const k=UNO, s0=estado(k,{day:5}); s0.accounts[0].role="fijos"; delete s0.accounts[0].spendFrom;
    const L=en(c,h,k.ahora,()=>llega(c,enlaza(c,s0))), leido=en(c,h,OCTUBRE(2,"12:00"),()=>{ const s=lectura(c,L,4350); s.accounts[0].saldoLeidoAt=reloj.ms; return s; });
    en(c,h,OCTUBRE(2,"13:00"),()=>assert.equal(saldo(c,DESHACEN.Plan(c,leido)),4350,h));
  }
});

/* QUITAR EL ENLACE ES QUITAR UNA ETIQUETA (25/12/2026). El banco cobró 650 € el 15 y el recibo es del 20: soltarlo enseñaba 5.000 con
   4.350 en el banco, y 5.650 si su última lectura era de antes del cargo. Lo que se ve justo antes y justo después es lo mismo, y el
   cargo cuenta una vez los días siguientes y tras la próxima lectura; el recibo, sin cargo suyo, resta el día que le toca. Se lee con `applyBankBalances`, el de verdad. */
const EL=(d,h)=>"2026-10-"+String(d).padStart(2,"0")+"T"+h+":00+02:00";
function leeBanco(c,s,at,real,parcial){
  const cuentas=[{uid:"u1",ok:true,balances:[{type:"ITAV",amount:real,currency:"EUR"}],transactions:[]}], l={aspsp:"REVOLUT",ok:true,accounts:cuentas};
  if(at) cuentas[0].balanceAt=at;
  if(parcial) cuentas.push({uid:"u2",ok:false,balanceError:"eb_503",balances:[]}); else if(at) l.balanceAt=at;
  const r=c.applyBankBalances(s,[l]).state;
  return {...r,lastBankSync:reloj.ms,...(at&&!parcial?{obBalAt:{REVOLUT:at}}:{})};
}
// [horas desde el cargo o null si la lectura no trae hora, saldo que dice el banco, si falló otra cuenta del enlace]
const LECTURAS={"sin leer":null,"leído el día antes":[-24,5000],"leído esa mañana":[-7,5000],"leído después":[1,4350],"a medias, antes":[-7,5000,true],"a medias, después":[1,4350,true],"sin hora, sin el cargo":[null,5000],"sin hora, con el cargo":[null,4350]};
const SUELTAN={"Gastos":(c,s)=>c.quitarCargoDeRecibo(s,"x").state,"Plan":(c,s,a)=>c.reciboDesenlazar(s,s.fixed[0],s.expenses[0],a.y,a.m,a.today).state};
function etiqueta(c,husos=["Madrid","Nueva York"],recibos=[[1,15],[2,20],[15,20],[15,15]]){
  const mal=[], ver=(h,t,s)=>en(c,h,t,()=>saldo(c,s));
  for(const h of husos) for(const role of ["fijos","ambos","diario"]) for(const [cd,rd] of recibos) for(const n in LECTURAS) for(const q in SUELTAN) for(const sinc of [true,false]) for(const extracto of [false,true]){
    const s0=estado({cargo:EL(cd,"16:00"),d:rd}), L=LECTURAS[n], donde=[h,role,"cobrado el "+cd+", recibo del "+rd,n,q,sinc?"sincronizado":"seguido",extracto?"con extracto":"sin extracto"].join(", ");
    const pon=(que,v,bien)=>{ if(v!==bien) mal.push(donde+", "+que+": "+v+", debe dar "+bien); };
    s0.accounts[0].role=role; if(role==="fijos") delete s0.accounts[0].spendFrom;
    const fila=(id,d,merchant)=>({id,ent:"revolut",date:EL(d,"16:00").slice(0,10),amount:650,merchant,status:"BOOK",extId:"ref-"+id});
    if(extracto) s0.bankTx=[fila("x",cd,"OTRO COMERCIO")];
    let s=en(c,h,EL(cd,"18:00"),()=>{ const l=enlaza(c,s0), x=sinc?llega(c,l):l; return L?leeBanco(c,x,L[0]==null?null:new Date(Date.parse(EL(cd,"16:00"))+L[0]*36e5).toISOString(),L[1],L[2]):x; });
    // El recibo que queda por pagar resta su día, y solo donde los recibos restan: es otro cobro, no el cargo soltado.
    const suDia=d=>rd>cd&&d>=rd&&role!=="diario"?650:0;
    const antes=ver(h,EL(cd,"18:30"),s), a=en(c,h,EL(cd,"18:30"),()=>c.fixedMesCargo(s,s.fixed[0],s.expenses[0]));
    // Una lectura de antes del cargo no lo lleva: se deja como estaba hasta la siguiente. Con lo demás, lo del banco.
    // Vencido y sin enlazar ya restaba dos veces en una cuenta de gasto y recibos: enlazar no lo mueve y lo arregla la lectura.
    pon("antes de soltarlo",antes,L?L[1]:role==="ambos"&&cd===rd?3700:4350);
    const u=en(c,h,EL(cd,"18:30"),()=>SUELTAN[q](c,s,a)), v=en(c,h,EL(cd,"18:40"),()=>llega(c,u));
    if(u.expenses[0].reciboId||u.fixed[0].paidYm||Object.keys(u.fixed[0].paymentProofs||{}).length) mal.push(donde+": queda rastro del enlace");
    pon("al soltarlo",ver(h,EL(cd,"18:30"),u),antes); pon("sincronizado",ver(h,EL(cd,"18:40"),v),antes);
    for(const d of [1,2,15,16,20,21]) if(d>cd) pon("el día "+d,ver(h,EL(d,"13:00"),v),antes-suDia(d));
    // La siguiente lectura, sin más cargos: 4.350 hasta el día del recibo.
    const l=en(c,h,EL(cd+1,"10:00"),()=>llega(c,leeBanco(c,v,new Date(EL(cd+1,"09:59")).toISOString(),4350)));
    for(const d of [2,15,16,20,21]) if(d>cd) pon("leído al día siguiente y visto el "+d,ver(h,EL(d,"13:00"),l),4350-suDia(d));
    // Y si el recibo de verdad se cobra su día, cuenta una vez él también.
    if(rd>cd){ const o={...l,bankTx:l.bankTx.concat(fila("y",rd,"RECIBO EJEMPLO")),expenses:l.expenses.concat({...s0.expenses[0],id:"y",extId:"ref-y",merchant:"RECIBO EJEMPLO",date:new Date(EL(rd,"16:00")).toISOString()})};
      const p=en(c,h,EL(21,"10:00"),()=>llega(c,leeBanco(c,o,new Date(EL(21,"09:59")).toISOString(),3700))); pon("cobrado el suyo",ver(h,EL(21,"13:00"),p),3700); }
  }
  return mal;
}
test("quitar el enlace de un cargo del banco no mueve el saldo, y el recibo resta su día",()=>{ const mal=etiqueta(c); assert.deepEqual(mal.slice(0,12),[],mal.length+" fallos"); });

// Lo que uno corrija en el saldo entre enlazar y soltar se queda, con sus céntimos.
test("quitar el enlace no se lleva una corrección del saldo",()=>{
  for(const h in HUSOS) for(const role of ["fijos","ambos","diario"]) for(const q in SUELTAN) for(const sinc of [true,false]) en(c,h,EL(15,"18:00"),()=>{
    const s0=estado({cargo:EL(15,"16:00"),d:20}); s0.accounts[0].role=role; if(role==="fijos") delete s0.accounts[0].spendFrom;
    const l=enlaza(c,s0), s=sinc?llega(c,l):l, a=c.fixedMesCargo(s,s.fixed[0],s.expenses[0]); s.accounts=[{...s.accounts[0],value:Math.round(s.accounts[0].value*100+12345)/100}];
    assert.equal(Math.round(saldo(c,llega(c,SUELTAN[q](c,s,a)))*100),447345,[h,role,q,sinc].join(", "));
  });
});

/* ENLAZAR Y ARREPENTIRSE ES NO HABER TOCADO NADA (26/12/2026). Recibo del 5 y un cargo igual del 1 con otro nombre. Enlazado y
   soltado, el recibo salía por pagar y aun así no restaba el día 5 (4.350); «no es» sin enlazar antes, 3.700. El cargo ya está en los
   4.350 del banco: lo que falta por cobrar es el recibo, así que su día quedan 3.700, por todos los caminos y leyendo cuando se lea.
   Si el banco, leído pasado el 5, no lo trae, vuelven los 4.350: eso sí lo dice él. */
function arrepentido(c,husos=["Madrid","Nueva York"]){
  const mal=[], SIEMPRE="4350 4350 4350 3700 3700 | sin cobrar 4350 | cobrado 3700", fila=(id,d,m)=>({id,ent:"revolut",date:EL(d,"12:00").slice(0,10),amount:650,merchant:m,status:"BOOK",extId:"ref-"+id,dir:"DBIT"});
  const lee=(s,d,h,real)=>llega(c,leeBanco(c,s,new Date(Date.parse(EL(d,h))-6e4).toISOString(),real)), debe=(s,d)=>c.fixedPaymentState(s,s.fixed[0],2026,10,d).paid;
  const CAMINOS={"sin tocar":null,"«no es» sin enlazar":["RECIBO EJEMPLO",false,"Plan"],"«no es» con la marca del motor":["RECIBO EJEMPLO","motor","Plan"],...Object.fromEntries(Object.keys(DESHACEN).map(q=>["enlazado y suelto en "+q,["OTRO COMERCIO",true,q]]))};
  for(const h of husos) for(const n in CAMINOS) for(const antes of [false,true]) for(const luego of [false,true]) for(const sinc of [false,true]){
    const [nombre,como,q]=CAMINOS[n]||["OTRO COMERCIO"], donde=[h,n,antes?"leído el 1":"sin leer",luego?"leído el 3":"sin leer el 3",sinc?"sincronizado":"seguido"].join(", ");
    // Con la marca puesta por el motor y el banco sin leer se ve 5.000 desde antes de tocar nada: eso lo arregla la lectura, no el «no es».
    if(como==="motor"&&!antes) continue;
    let s=estado(UNO,{day:5}); s.accounts[0].bankUid="u1"; s.expenses[0].merchant=nombre; if(como==="motor") s.expenses[0].reciboId="r"; s.bankTx=[fila("x",1,nombre)];
    const paso=(d,hora,f)=>{ s=en(c,h,EL(d,hora),()=>{ const r=f(); return sinc?llega(c,r):r; }); }, vista=(s,d)=>en(c,h,EL(d,"21:00"),()=>saldo(c,s));
    if(como) s=en(c,h,EL(1,"12:30"),()=>como===true?enlaza(c,s):llega(c,s)); if(sinc) paso(1,"12:40",()=>s);
    if(antes) paso(1,"18:00",()=>lee(s,1,"18:00",4350));
    if(q){ const v=vista(s,1); paso(2,"13:00",()=>DESHACEN[q](c,s)); if(vista(s,2)!==v) mal.push(donde+": soltarlo mueve el saldo de "+v+" a "+vista(s,2)); }
    if(luego) paso(3,"20:00",()=>lee(s,3,"20:00",4350));
    const nada=en(c,h,EL(8,"10:00"),()=>lee(s,8,"10:00",4350)), suyo={...s,expenses:s.expenses.concat({...s.expenses[0],id:"y",extId:"ref-y",merchant:"RECIBO EJEMPLO",reciboId:undefined,date:new Date(EL(5,"12:00")).toISOString()}),bankTx:s.bankTx.concat(fila("y",5,"RECIBO EJEMPLO"))};
    const cobrado=en(c,h,EL(8,"10:00"),()=>lee(suyo,8,"10:00",3700));
    const dice=[2,3,4,5,7].map(d=>vista(s,d)).join(" ")+" | sin cobrar "+vista(nada,9)+" | cobrado "+vista(cobrado,9), pagos=[5,7].some(d=>en(c,h,EL(d,"21:00"),()=>debe(s,d)))||en(c,h,EL(9,"12:00"),()=>debe(nada,9)||!debe(cobrado,9));
    if(dice!==SIEMPRE) mal.push(donde+": "+dice); if(pagos) mal.push(donde+": el recibo no sale como toca");
  }
  return mal;
}
test("enlazar un cargo y soltarlo deja la misma cifra que no haberlo enlazado",()=>{ const mal=arrepentido(c); assert.deepEqual(mal.slice(0,12),[],mal.length+" fallos"); });

// Un aviso del móvil no es el banco: nadie dirá luego que el recibo se cobró, así que el calendario sigue como estaba.
function sinBanco(c){
  return en(c,"Madrid",EL(15,"18:00"),()=>{ const s=enlaza(c,estado({cargo:EL(15,"16:00"),d:20})); Object.assign(s.expenses[0],{source:"noti",status:undefined});
    const f=SUELTAN.Gastos(c,s).fixed[0]; return f.wait!=null||f.paidYm!=null||Object.keys(f.paymentProofs||{}).length>0; });
}
test("un cargo que no viene del banco no deja el recibo esperándolo",()=>assert.equal(sinBanco(c),false));

/* A LA VEZ, un móvil sube el importe a 675 y el otro deshace el enlace, con seis vueltas de sincronización. */
function ala_vez(c,otro,primero){
  const entera=(prev,nube,rev)=>{ const n=copia(nube), m=c.mergeExpensesFromCloud(prev.expenses||[],n.expenses||[]).list;
    const x=c.planSyncDerived({...prev,accounts:n.accounts,expenses:m,...c.reciboNoUnion(prev,n),...c.planSyncPull({...prev,expenses:m},n,"yo",rev,false)},prev); return c.planSyncAck(x,"yo",copia(x),rev,"s"+rev); };
  const ini=en(c,"Madrid",UNO.ahora,()=>llega(c,enlaza(c,estado(UNO,{day:5}))));
  let a=en(c,"Madrid",UNO.ahora,()=>c.fixedEditarRecibo(movil(ini),"r",{amount:675,bankAmount:675},"desde",2026,10,1)), b=en(c,otro,UNO.ahora,()=>DESHACEN.Plan(c,movil(ini))), nube=primero==="deshace"?b:a;
  for(let i=0;i<6;i++){ const esA=(primero==="deshace")===(i%2===0); en(c,esA?"Madrid":otro,mas(UNO.ahora,i/2),()=>{ nube=entera(esA?a:b,nube,"r"+i); if(esA) a=nube; else b=nube; }); }
  return [["Madrid",a],[otro,b]].filter(([h,s])=>s.fixed[0].amount!==675||sigue(c,h,s)!==SIN_PAGAR).map(([h,s])=>[otro,primero,h,s.fixed[0].amount,sigue(c,h,s)].join(" | "));
}
test("a la vez, un móvil lo sube a 675 y el otro lo deshace: el saldo acaba igual en los dos, sea cual sea el orden",()=>{
  const mal=[]; for(const o in HUSOS) for(const p of ["deshace","cambia"]) mal.push(...ala_vez(c,o,p)); assert.deepEqual(mal,[]);
});
// Las pantallas llaman con el estado de antes: sin él vuelve la resta doble y ninguna de las pruebas de arriba lo ve.
test("quien enlaza o deshace en pantalla pasa el estado de antes",()=>{
  const src=["src/modules/00-core.js","src/modules/04-tab-gastos.js","src/modules/14-v4-screens.js","src/lazy/asistente.js","src/lazy/asistente-ejecutor.js"].map(lee).join("\n");
  const pone=[...src.matchAll(/marcarCargosEnlazados\(([^()]*)\)(\.subir)?/g)].filter(m=>!m[2]), quita=[...src.matchAll(/desmarcarCargoEnlazado\(([^()]*)\)/g)].map(m=>m[1].split(",").length).sort();
  assert.deepEqual(pone.map(m=>m[1].split(",").length),[6,6,6,6,6]);
  // El de tres es «ya llegó»: solo pone y quita la marca, sin enlace de por medio.
  assert.deepEqual(quita,[3,4,4,4]);
});

test("cada pieza del día hace falta",()=>{
  const viejo="const mv=new Date(d),hoy={y:mv.getFullYear(),m:mv.getMonth()+1,d:mv.getDate()}";
  const dos=c2=>{ vm.runInContext(lee("src/modules/14-v4-screens.js").match(/\nfunction reciboDesenlazar\([\s\S]*?\n\}\n/)[0],c2);
    return ["el otro no había subido","el otro subió la suya"].some(p=>["nada","nada, fila sin marca"].some(ed=>deshace(c2,"Madrid","Nueva York",1,ed,p).length))||[true,false].some(s=>sinPrueba(c2,"Madrid","Madrid",s).length)||
      ["mismo día","675"].some(ed=>["guarda antes de enterarse","guarda después"].some(p=>[2,45].some(min=>["Madrid","Nueva York"].some(o=>repite(c2,"Madrid",o,ed,p,min).length)))); };
  const pruebas=c2=>{ if(difieren(c2).length||dos(c2)||adelantado(c2,["Madrid"]).length||vispera(c2).length||cruce(c2,CRUCES.filter(k=>/^(mismo día|cambio de mes)$/.test(k.n))).length||etiqueta(c2,["Madrid"],[[15,20],[15,15]]).length||sinBanco(c2)||esperaDeNoche(c2)!=="24322 4350 4350"||arrepentido(c2,["Madrid"]).length) return true; for(const k of CASOS){ const v=vaiven(c2,k,"Nueva York"); if(new Set(v.visto).size>1) return true; } return false; };
  for(const [que,a,b] of [
    ["el plazo","function billsHoyDe(y, m){ return fixedHoyDe(y,m); }","function billsHoyDe(y, m){ const n=new Date(); return n.getFullYear()===y&&n.getMonth()+1===m?n.getDate():new Date(y,m,0).getDate(); }"],
    ["la marca","const d=+new Date(),hoy=madridYmdParts(d)","const d=+new Date(); "+viejo],
    ["el saldo de la marca","return antes.size?Object.assign({},con,{fixed:fixed}):con;","return conSaldoMostrado(s,Object.assign({},s,{fixed:fixed}));"],
    ["la edición","const d=new Date(),hoy=madridYmdParts(+d),y=hoy.y,m=hoy.m,today=hoy.d;\n    let it","const d=new Date(); "+viejo+",y=hoy.y,m=hoy.m,today=hoy.d;\n    let it"],
    ["la semana","var d=madridYmdParts(ms==null?Date.now():ms), y=d.y, m=d.m, hoy=d.d,","var d=new Date(ms==null?Date.now():ms), y=d.getFullYear(), m=d.getMonth()+1, hoy=d.getDate(),"],
    ["la marca que se va con el cargo","if(suya){ delete n.paidYm; delete n.paidDay; }",""],
    ["la marca sin prueba","return st.bankTx && f.paidDay===fixedPaymentDerivedDay(s, st) ? reciboPagadoCon(st) : null;","return null;"],
    ["la marca del otro móvil","e.paidYm===ym&&prueba(old)&&!prueba(e)","false"],
    ["el veto que llega solo","if(s.fixed===prev.fixed&&!no.length)return s;","if(s.fixed===prev.fixed)return s;"],
    ["una sola compensación","if(ya.length)antes.set(e.id,e);",""],
    ["el saldo de antes al enlazar","return { state:conSaldoDeFila(s, con, antes, subir[0]), subir:subir };","return { state:conSaldoMostrado(s, con), subir:subir };"],
    ["el saldo de antes al deshacer","return { state:conSaldoDeFila(s, con, antes, x), e:e };","return { state:conSaldoMostrado(s, con), e:e };"],
    ["la marca desde la víspera","d<=n.getDate() ? con :","true ? con :"],
    ["el día de Madrid al enlazar y deshacer","return p.d===n.getDate() && p.m===n.getMonth()+1 ? undefined :","return true ? undefined :"],
    ["el día de Madrid en «no es este recibo»","conSaldoMostrado(s, sin, hoyDelCargo())","conSaldoMostrado(s, sin)"],
    ["el saldo quieto en «no es este recibo»","return { state:conSaldoMostrado(s, sin, hoyDelCargo()), e:e };","return { state:sin, e:e };"],
    ["no inventar la espera del banco en «no es este recibo»","    if(suya){ delete n.paidYm; delete n.paidDay; }","    if(suya){ delete n.paidYm; delete n.paidDay; }\n    n.wait=k;"],
    ["no inventar la espera del banco al deshacer","  return { state:conSaldoDeFila(s, con, antes, x), e:e };","  if(antes) con.fixed=s.fixed.map(function(r){ return r && r.id===fixedId ? Object.assign({},r,{wait:fixedPaymentClaveDe(r, Number(diaMadrid(x.date).slice(0,4))*12+Number(diaMadrid(x.date).slice(5,7)), x)||24322}) : r; });\n  return { state:conSaldoDeFila(s, con, antes, x), e:e };"],
    ["la espera del mes que viene","!(e.wait>=ym)","e.wait!==ym"],
    ["reponer la espera","if(igual||dayIn","if(dayIn"],
  ]) assert.ok(pruebas(carga([[a,b]])),"nadie nota que falte "+que);
});
