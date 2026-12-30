// «¿ES TU NÓMINA DEL DÍA 31, QUE HA LLEGADO ANTES?» (26/12/2026). La nómina prevista el 31 que entra el 22 se sumaba dos
// veces: el banco ya la traía y su día la volvía a sumar. Adivinarlo confundía un alquiler, un Bizum o el sueldo de otra
// empresa con ella y quitaba dinero que sí iba a entrar; ahora se pregunta. Lo que protege este test: que sin su palabra la
// cifra sea la de siempre y la pregunta siga, también al cambiar de mes (28/12/2026), que el sí no la descuente dos veces ni la deje
// descontada cuando el banco ya manda, y que no se pregunte por lo que no puede ser. Las cifras están escritas a mano. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
let ahora=0;
const el=t=>{ ahora=new Date(t.length>10?t:t+"T12:00:00").getTime(); };
el("2026-12-25");
const carga=muta=>{
  const x=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>muta(f,source("src/modules/"+f))).join("\n")));
  x.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[ahora])); } static now(){ return ahora; } };
  return x;
};
let c=carga((f,t)=>t);
const copia=x=>JSON.parse(JSON.stringify(x));
const SB="sabadell", TITULAR="Juan Prueba Ejemplo";
const fila=(id,dia,eur,merchant,x)=>Object.assign({id,ent:SB,date:dia+"T12:00:00Z",amount:-eur,merchant,obName:merchant,category:"ingreso",source:"ob",status:"BOOK",obAcc:"S1",extId:"X"+id},x||{});
const NOM=(x)=>fila("n","2026-12-22",1400,"NOMINA ACME SL",x);
const PREV=x=>Object.assign({id:"f",kind:"income",name:"Nomina",amount:1400,to:SB,day:31},x||{});
const ANCLA=d=>({paidYm:24324,paidDay:d,paidBank:SB,paidAmount:1400});
// El banco leído el 25 con la nómina ya dentro: 1.500.
const cuenta=(value,leido,x)=>Object.assign({id:"s",ent:SB,name:"N",role:"fijos",value,balSaldo:value,bankIban:"S1",anclaReglas:{r:240,v:value,t:new Date(leido||"2026-12-25T10:00:00").toISOString()}},x||{});
const estado=(filas,over)=>Object.assign({settings:{profile:{fullName:TITULAR}},accounts:[cuenta(1500),{id:"t",ent:"trade_republic",name:"TR",role:"diario",spendFrom:true,value:0}],
  flows:[PREV()],expenses:filas,fixed:[],debts:[],oneoffs:[],deleted:[],investments:[],assets:[],obAccounts:[],bankTx:[],_netoUnaCuenta:true,trAnchor:"2026-12",cierreSinDiaria:"2026-12",trasAbonoDesde:20261101},over||{});
// Lo que hace la app al abrirse ese día y el saldo que pinta.
function abre(s,dia){ el(dia); const d=dia.split("-").map(Number); return copia(c.reconcileEarlyIncomeAnchors(c.reconcileTR(copia(s)),d[0],d[1],d[2])); }
const pinta=s=>c.saldoCuentaMostrada(s.accounts[0],c.insumosSaldoGasto(s));
const dias=(s,...l)=>l.map(d=>{ s=abre(s,d); return pinta(s); }).join("/");
const FIN=["2026-12-25","2026-12-31","2027-01-01"];
const pregunta=s=>c.adelantoPreguntas(s,ahora).map(q=>(q.conflicto?"!":"")+q.e.id+">"+q.f.id+q.dia).join(" ");
const dice=(s,r,id,t,f)=>Object.assign({},s,c.adelantoDice(s,s.expenses.find(e=>e.id===(id||"n")),r,f||"f",24324,t||ahora));
const lee=(s,value,leido)=>Object.assign({},s,{accounts:[cuenta(value,leido)].concat(s.accounts.slice(1))});
// La sincronización de verdad: el banco contesta con un saldo o, sin él, falla (`balanceOk:false`) y la cuenta queda rancia.
const sinc=(s,dia,saldo)=>{ el(dia); const at=new Date(ahora).toISOString(), ok=saldo!=null;
  return copia(c.applyBankBalances(s,[{aspsp:"Sabadell",ok:true,accountPhases:1,balanceAt:at,accounts:[{uid:"S1",iban:"S1",balanceOk:ok,balanceAt:at,balances:ok?[{type:"CLBD",amount:saldo}]:[]}]}]).state); };
// Enlazarla a mano en Plan ese día, y su «Deshacer».
const enlaza=(s,dia,id,f)=>{ el(dia); return c.flowEnlazar(s,f||"f",id||"n",2026,12,+dia.slice(8),ahora); };
const suelta=(antes,s)=>c.flowDeshacer(s,"f",2026,12,c.flowFoto(antes,"f",2026,12),c.flowFoto(s,"f",2026,12),ahora+5);
// Borrar en Gastos y su «Deshacer»: se ejecutan los de la pantalla. → [borrada, tras deshacer]
const GASTOS=source("src/modules/04-tab-gastos.js"), BORRAR=GASTOS.slice(GASTOS.indexOf("  const delExpense=function("),GASTOS.indexOf("  /* Posible repetido OB",GASTOS.indexOf("  const delExpense=function(")));
function borra(s0,id){
  let s=s0; const ref=()=>({current:null}), dep={state:s0,set:f=>{ s=f(s); },cloud:{enabled:()=>false},undoTimerRef:ref(),undoDeleteRef:ref(),setUndoDelete:()=>{},setTimeout:()=>1,clearTimeout:()=>{},keyOfE:c.keyOfExpense};
  for(const k of ["expenseDeletionKey","gemeloAutomaticoDe","lapidaPon","lapidaLevanta","pushGemelos","bankDeletionLink","dividendoReinvertido","dividendoMueve"]) dep[k]=c[k];
  const [del,undo]=new Function(...Object.keys(dep),BORRAR+"\nreturn [delExpense,undoLastDelete];")(...Object.values(dep));
  del(s0.expenses.find(e=>e.id===id)); const b=s; undo(); return [copia(b),copia(s)];
}
// Corregirla él en su ficha: también se ejecuta el guardar de la pantalla.
const EDITAR=GASTOS.slice(GASTOS.indexOf("  const saveEdit=function("),GASTOS.indexOf("\n  const todayKey=",GASTOS.indexOf("  const saveEdit=function(")));
function edita(s0,id,x){
  let s=s0; const o=s0.expenses.find(e=>e.id===id), nada=()=>{};
  const dep={state:s0,set:f=>{ s=f(s); },cloud:{enabled:()=>false},editExp:{id,merchant:o.merchant,amount:String(Math.abs(o.amount)),income:o.amount<0,date:o.date.slice(0,10)},setEditExp:nada,showToast:nada,t:k=>k,separarGemelo:nada,
    mcSandbox:()=>false,mcSandboxTransition:()=>false,renameSequence:{current:0},retryRenames:nada,editCola:{current:{pend:[]}},subeEdicionesDeGasto:nada};
  for(const k of ["comercioCodigo","comercioVisto","montoEditable","comercioAliasPon","gemeloAutomaticoDe","ranuraLibre","autoCategory","expenseRenameDraft","lapidasAlRenombrar","lapidasAlEditar","expenseDeletionKey","keyOfExpense","dichoAlEditar","rekeyFixedPaymentExpense","subRekey","nominaEdita"]) dep[k]=c[k];
  new Function(...Object.keys(dep),EDITAR+"\nreturn saveEdit;")(...Object.values(dep))(o,x); return copia(s);
}
const casos=[], caso=(nombre,f)=>{ casos.push([nombre,f]); };

caso("sin contestar suma dos veces, como siempre, y lo sigue preguntando; con el sí, una; con el no, como estaba",()=>{
  const s=estado([NOM()]);
  assert.equal(dias(s,...FIN),"1500/2900/2900");
  for(const d of ["2026-12-31","2027-01-01","2027-01-20","2027-02-03"]) assert.equal(pregunta(abre(abre(s,"2026-12-31"),d)),"n>f31","sigue el "+d); el("2026-12-25");
  assert.equal(pregunta(s),"n>f31");
  const si=dice(s,"si"); assert.equal(pregunta(si),""); assert.equal(dias(si,...FIN),"1500/1500/1500"); el("2026-12-25");
  const no=dice(s,"no"); assert.equal(pregunta(no),""); assert.equal(dias(no,...FIN),"1500/2900/2900");
  assert.equal(JSON.stringify([si.flows,si.accounts]),JSON.stringify([s.flows,s.accounts]),"la respuesta no toca saldo ni previsión");
  // Pintar dos veces lo mismo da lo mismo (la segunda sale de la memoria de los recibos), y antes de su día no se quita nada.
  const d31=abre(si,"2026-12-31"); assert.deepEqual([pinta(d31),pinta(d31)],[1500,1500]);
});
caso("con el sí, Plan y «¿Te llega?» la dan por llegada el 22",()=>{
  const s=estado([NOM()]), si=dice(s,"si"), e=c.flowEstadoMes(si,si.flows[0],2026,12,25);
  assert.equal(c.flowLlegoIn(s,s.flows[0],2026,12,25),false); assert.equal(c.flowLlegoIn(si,si.flows[0],2026,12,25),true);
  assert.deepEqual([e.llego,e.day,e.expense.id],[true,22,"n"]);
});
caso("sin cuenta de gasto diario el mes se cierra igual y la cifra queda fija",()=>{
  const s=estado([NOM()]); s.accounts.length=1;
  // Sin contestar, el cierre ya reconoce la que llegó antes y vuelve a lo del banco.
  assert.equal(dias(s,...FIN),"1500/2900/1500"); el("2026-12-25"); assert.equal(dias(dice(s,"no"),...FIN),"1500/2900/2900"); el("2026-12-25"); assert.equal(dias(dice(s,"si"),...FIN,"2027-01-20"),"1500/1500/1500/1500");
  // Y la de enero, sin contestar nada de ella, entra en su día.
  el("2026-12-25"); assert.equal(dias(dice(s,"si"),"2026-12-31","2027-01-31"),"1500/2900");
});
caso("abierta por última vez en diciembre: el cierre de enero no la vuelve a sumar",()=>{
  const s=dice(estado([NOM()]),"si"); assert.equal(dias(s,"2026-12-25","2027-01-03"),"1500/1500");
});
caso("deshacer, y cambiar de idea, en el acto",()=>{
  const s=estado([NOM()]), si=dice(s,"si"), u=Object.assign({},si,c.adelantoDeshace(si,si.expenses[0],ahora+5));
  assert.equal(pregunta(u),"n>f31"); assert.equal(dias(u,...FIN),"1500/2900/2900"); el("2026-12-25");
  const no=dice(u,"no",null,ahora+9); assert.equal(pregunta(no),""); assert.equal(c.adelantoDicha(no,no.expenses[0],ahora).r,"no");
  assert.deepEqual(copia(c.adelantoDicha(si,si.expenses[0],ahora)),{r:"si",dia:31,viva:true});
  // Cerrado el mes se puede cambiar mientras el banco no se haya leído desde su día.
  assert.equal(c.adelantoDicha(si,si.expenses[0],new Date("2027-01-05T12:00:00").getTime()).viva,true);
  assert.equal(c.adelantoDicha(lee(si,1500,"2027-01-05T10:00:00"),si.expenses[0],new Date("2027-01-05T12:00:00").getTime()).viva,false,"leído ya en su día, manda el banco");
  assert.equal(c.adelantoDicha(s,s.expenses[0],ahora),null);
});
// Lo que NO es la nómina: o no se pregunta, o el no deja la cifra buena. La nómina de verdad está por llegar: 2.900.
const MALOS={
  "alquiler de cada mes, dicho con otras palabras":[[fila("a0","2026-11-23",1400,"PISO LUIS GIL"),fila("a","2026-12-23",1400,"PISO LUIS GIL")],""],
  "alquiler nuevo, al céntimo":[[fila("a","2026-12-23",1400,"PISO LUIS GIL")],"a>f31"],
  "alquiler de otro importe":[[fila("a","2026-12-23",1380,"PISO LUIS GIL")],""],
  "Bizum":[[fila("a0","2026-11-30",1400,"BIZUM MARTA LOPEZ"),fila("a","2026-12-18",1400,"BIZUM MARTA LOPEZ")],""],
  "la nómina de otra empresa":[[NOM({id:"n0",date:"2026-11-30T12:00:00Z"}),fila("a0","2026-11-30",1400,"NOMINA GLOBEX SA"),fila("a","2026-12-22",1400,"NOMINA GLOBEX SA")],"a>f31"],
  "la de la pareja, sin previsión y de otra cifra":[[fila("a","2026-12-18",1700,"NOMINA INITECH")],""],
  "traspaso propio":[[fila("a","2026-12-22",1400,"TRANSFERENCIA NOMINA JUAN PRUEBA")],""],
  "anticipo":[[fila("a","2026-12-22",1400,"ANTICIPO SALARIO PEDRO SOTO")],""],
  "paga extra":[[fila("a","2026-12-20",1400,"PAGA EXTRA NOMINA ACME SL")],""],
  "devolución":[[fila("a","2026-12-20",1400,"DEVOLUCION TALLER")],""],
  "en otro banco":[[NOM({ent:"revolut"})],""],
  "a mano":[[NOM({source:"manual"})],""],
  "sin asentar":[[NOM({status:"PDNG"})],""],
  "apuntada como traspaso":[[NOM({category:"traspaso"})],""],
  "apuntada como una compra que le devuelven":[[NOM({category:"super"})],""],
  "la copia de otra fila":[[NOM({autoGemelo:"z"})],""],
  "más de 15 días antes":[[NOM({date:"2026-12-15T12:00:00Z"})],""]
};
caso("aunque el mes pasado solo pagara ella, no se adivina: se pregunta",()=>{
  const s=estado([fila("a0","2026-11-30",1400,"GLOBEX SA"),fila("a","2026-12-22",1400,"GLOBEX SA")]);
  assert.equal(pregunta(s),"a>f31"); assert.equal(dias(s,...FIN),"1500/2900/2900"); el("2026-12-25");
});
caso("lo que no es la nómina",()=>{
  for(const [n,[filas,p]] of Object.entries(MALOS)){
    el("2026-12-25"); const s=estado(filas); assert.equal(pregunta(s),p,n); assert.equal(dias(s,...FIN),"1500/2900/2900",n);
    if(!p) continue;
    el("2026-12-25"); const no=dice(s,"no",filas.at(-1).id); assert.equal(pregunta(no),"",n+", dicho que no"); assert.equal(dias(no,...FIN),"1500/2900/2900",n);
  }
});
caso("previsión con nombre de persona: un Bizum suyo no, su nómina sí",()=>{
  const f=[PREV({name:"Nomina Marta"})];
  assert.equal(pregunta(estado([fila("a","2026-12-22",1400,"BIZUM MARTA LOPEZ")],{flows:f})),"");
  assert.equal(pregunta(estado([fila("a","2026-12-22",1330,"NOMINA MARTA LOPEZ")],{flows:f})),"a>f31");
});
caso("la de Navidad: del 18 al 23, y con la regularización de diciembre",()=>{
  for(let d=18;d<=23;d++) assert.equal(pregunta(estado([NOM({date:`2026-12-${d}T12:00:00Z`})])),"n>f31","día "+d);
  assert.equal(pregunta(estado([NOM({amount:-1300})])),"n>f31"); assert.equal(pregunta(estado([NOM({amount:-1200})])),"","más de un 10 %, no");
  // El 24 son siete días: esa se reconoce sola y no se pregunta nada.
  const s=estado([NOM({date:"2026-12-24T12:00:00Z"})],{bankTx:[{id:"b",ent:SB,date:"2026-12-24",amount:-1400,merchant:"NOMINA ACME SL",status:"BOOK"}]});
  assert.equal(pregunta(abre(s,"2026-12-25")),"");
});
caso("la pregunta se va sola: leído en su día, llegada la de verdad o ya cobrada",()=>{
  const s=estado([NOM()]);
  el("2026-12-31"); assert.equal(pregunta(s),"n>f31","sin leer aún hace falta"); assert.equal(pregunta(lee(s,1500,"2026-12-31T10:00:00")),"");
  const dos=estado([NOM(),fila("v","2026-12-28",1400,"NOMINA ACME SL")]);
  el("2026-12-28"); assert.equal(pregunta(dos),"n>f31","llegó otra, pero el saldo es de antes"); assert.equal(pregunta(lee(dos,2900,"2026-12-28T18:00:00")),"v>f31","leído con las dos, por la más cercana");
  assert.equal(pregunta(estado([NOM()],{flows:[PREV(ANCLA(22))]})),"");
  assert.equal(pregunta(estado([NOM()],{flows:[PREV({once:{y:2026,m:12}})]})),"","lo de una vez no");
  el("2027-02-15"); assert.equal(pregunta(s),"n>f31","cerrado el mes, sigue");
  el("2026-12-25"); const sin=estado([NOM()]); delete sin.accounts[0].anclaReglas; assert.equal(pregunta(sin),"","sin saber cuándo se leyó");
  assert.equal(pregunta(lee(s,100,"2026-12-21T10:00:00")),"","el saldo es de antes de llegar: su día la suma bien");
});
caso("leído otra vez con el sí dado: el banco manda y no se descuenta dos veces",()=>{
  const si=dice(estado([NOM()]),"si");
  assert.equal(dias(lee(si,1450,"2026-12-28T10:00:00"),"2026-12-31","2027-01-01"),"1450/1450");
  // Leído ya en su día, el ancla lleva la prevista descontada (1.450 − 1.400).
  assert.equal(dias(lee(si,50,"2026-12-31T10:00:00"),"2026-12-31","2027-01-01"),"1450/1450");
});
caso("dijo que sí y luego entra otra nómina ese mes",()=>{
  const f=[NOM(),fila("v","2026-12-28",1400,"NOMINA ACME SL")], si=dice(estado(f),"si");
  assert.equal(dias(lee(si,2900,"2026-12-28T18:00:00"),"2026-12-28","2026-12-31","2027-01-01"),"2900/2900/2900");
  // Con el apunte del extracto que ancla la previsión (28), manda el ancla.
  const anclada=Object.assign(lee(si,1500,"2026-12-28T18:00:00"),{flows:[PREV(ANCLA(28))]});
  assert.equal(dias(anclada,"2026-12-31"),"2900");
});
caso("el movimiento se relee con otro id o importe, o se borra: el banco ya la tiene",()=>{
  const si=dice(estado([NOM()]),"si");
  for(const filas of [[NOM({id:"n2"})],[NOM({id:"n2",extId:"Z",amount:-1400})],[NOM({amount:-1410})],[]]){
    el("2026-12-25"); const s=Object.assign({},si,{expenses:filas}); assert.equal(pregunta(s),""); assert.equal(dias(s,...FIN),"1500/1500/1500");
  }
  el("2026-12-25"); const e=c.flowEstadoMes(Object.assign({},si,{expenses:[]}),si.flows[0],2026,12,25); assert.deepEqual([e.llego,e.day],[true,22]);
  // La pendiente no se pregunta: solo al asentarse, que es cuando el banco le pone su referencia.
  assert.equal(pregunta(estado([NOM({status:"PDNG"})])),"");
});
caso("cambia la previsión: día, importe, banco o borrada",()=>{
  const si=dice(estado([NOM()]),"si"), con=f=>Object.assign({},si,{flows:f});
  for(const [f,fin] of [[[PREV({day:30})],"1500/1500"],[[PREV({amount:1500})],"1500/1500"],[[],"1500/1500"],[[PREV({to:"bbva"})],"1500/1500"]]) assert.equal(dias(con(f),"2026-12-31","2027-01-01"),fin,JSON.stringify(f));
  assert.equal(dias(con([PREV({day:20})]),"2026-12-31"),"2900","puesta para antes de la lectura no hay adelanto: como la base");
  // Movida a otro banco también leído: allí no ha llegado nada, y su día la suma entera.
  const bb=con([PREV({to:"bbva"})]); bb.accounts=[cuenta(100,null,{ent:"bbva"}),...bb.accounts.map(a=>a.id==="s"?Object.assign({},a,{id:"s2"}):a)];
  assert.equal(dias(bb,"2026-12-31"),"1500"); el("2026-12-25");
});
caso("dos previsiones en el banco: cada una con la suya, y no paga dos",()=>{
  const dos=[PREV(),PREV({id:"g",name:"Nomina Marta",amount:1100,day:30})], s=estado([NOM(),fila("m","2026-12-21",1100,"NOMINA INITECH")],{flows:dos});
  assert.equal(pregunta(s),"m>g30 n>f31"); assert.equal(dias(s,...FIN),"1500/4000/4000"); el("2026-12-25");
  const una=dice(s,"si"); assert.equal(pregunta(una),"m>g30"); assert.equal(dias(una,...FIN),"1500/2600/2600"); el("2026-12-25");
  assert.equal(dias(dice(una,"no","m",ahora,"g"),...FIN),"1500/2600/2600"); el("2026-12-25");
  // La que dijo que no era la de Marta tampoco pasa por la otra, callando: faltan las dos.
  assert.equal(dias(dice(estado([fila("m","2026-12-21",1100,"NOMINA INITECH")],{flows:dos}),"no","m",ahora,"g"),...FIN),"1500/4000/4000"); el("2026-12-25");
  assert.equal(dias(dice(una,"si","m",ahora,"g"),...FIN),"1500/1500/1500"); el("2026-12-25");
  // Dos iguales y una sola llegada: con el sí para una, no se pregunta por la otra.
  const ig=estado([NOM()],{flows:[PREV(),PREV({id:"g",name:"Nomina Marta"})]}); assert.equal(pregunta(ig),"n>f31","de una en una");
  const uno=dice(ig,"si"); assert.equal(pregunta(uno),""); assert.equal(dias(uno,...FIN),"1500/2900/2900"); el("2026-12-25");
  // Con el no, no es ninguna de las dos: no pasa por la otra sin decirlo.
  const una1=dice(ig,"no"); assert.equal(pregunta(una1),"n>g31","queda la otra"); const nin=dice(una1,"no",null,ahora+5,"g"); assert.equal(pregunta(nin),""); assert.equal(dias(nin,...FIN),"1500/4300/4300"); el("2026-12-25");
  // Y si la otra pasa al 28, a seis días, tampoco se da por cobrada con la misma fila.
  const seis=Object.assign({},uno,{flows:[PREV(),PREV({id:"g",name:"Nomina Marta",day:28})]});
  assert.equal(c.flowEstadoMes(seis,seis.flows[1],2026,12,25).expense,undefined);
});
caso("dos móviles: lo mismo es lo mismo; lo contrario no se decide por el reloj",()=>{
  const s=estado([NOM()]), junta=(a,b)=>Object.assign({},a,c.reciboNoUnion(a,b)), si=dice(s,"si"), no=dice(s,"no",null,ahora+60000);
  assert.equal(dias(junta(si,dice(s,"si",null,ahora+9)),...FIN),"1500/1500/1500"); el("2026-12-25");
  for(const u of [junta(si,no),junta(no,si)]){ assert.equal(pregunta(u),"!n>f31"); assert.equal(dias(u,...FIN),"1500/2900/2900"); el("2026-12-25"); const r=dice(u,"si",null,ahora+90000); assert.equal(pregunta(r),""); assert.equal(dias(r,...FIN),"1500/1500/1500"); el("2026-12-25"); }
  // Un móvil atrasado que sube lo suyo sin la respuesta no la borra, y volver a juntar no cambia nada.
  const u=junta(s,si); assert.equal(pregunta(u),""); assert.equal(junta(u,s).reciboNo,u.reciboNo);
});
caso("«No es este» en Plan quita el sí",()=>{
  const si=dice(estado([NOM()]),"si"), v=c.flowDesenlazar(si,"f",2026,12,25,ahora+5);
  assert.equal(c.flowLlegoIn(v,v.flows[0],2026,12,25),false); assert.equal(dias(v,...FIN),"1500/2900/2900"); el("2026-12-25"); assert.equal(pregunta(v),"");
});
caso("nunca las dos preguntas a la vez: primero, si es la misma nómina",()=>{
  // Le llega a sabadell, con su nombre, la nómina que cobró en caixabank.
  const cx=(id,dia)=>fila(id,dia,1400,"NOMINA ACME SL",{ent:"caixabank",obAcc:"CX1"}), llega=fila("e","2026-12-22",1400,TITULAR,{concept:"NOMINA"});
  const s=estado([cx("p","2026-11-21"),cx("c","2026-12-21"),llega,fila("x","2026-12-21",1400,"NOMINA GLOBEX SA")]);
  s.accounts.push({id:"cx",ent:"caixabank",role:"ambos",spendFrom:true,value:1000});
  assert.deepEqual(copia(c.gastosPreguntas(s,ahora).map(q=>q.tipo+q.e.id)),copia(c.nominaPreguntas(s,ahora).map(q=>q.tipo+q.e.id)));
  assert.ok(c.nominaPreguntas(s,ahora).length); assert.equal(pregunta(s),"x>f31","la que se manda él no se pregunta");
});
caso("enlazada a mano en Plan: ya es la respuesta, y deshacerlo devuelve la cifra y la pregunta",()=>{
  // El caso del encargo: 2.400 leídos el 25 con la del 23 dentro. Y con el enlace de la víspera, del mismo 31 o de una de hace 21 días.
  for(const [d,dia] of [["23","2026-12-25"],["23","2026-12-30"],["23","2026-12-31"],["10","2026-12-25"],["10","2026-12-30"]]){
    el(dia); const s=lee(estado([NOM({date:`2026-12-${d}T12:00:00Z`})]),2400,"2026-12-25T10:00:00"), l=enlaza(s,dia), n=d+" enlazada el "+dia;
    assert.equal(pregunta(l),"",n); assert.equal(l.flows[0].paidYm,undefined,n+": no es el ancla"); assert.deepEqual(l.accounts,s.accounts,n+": ni toca el saldo");
    const e=c.flowEstadoMes(l,l.flows[0],2026,12,+dia.slice(8)); assert.deepEqual([e.llego,e.day,e.expense.id],[true,+d,"n"],n);
    assert.equal(dias(l,dia,"2026-12-31","2027-01-01"),"2400/2400/2400",n);
    el(dia); const u=suelta(s,l); assert.equal(pregunta(u),d==="23"?"n>f31":"",n); assert.deepEqual(u.accounts,s.accounts,n);
    assert.equal(dias(u,"2026-12-31","2027-01-01"),"3800/3800",n);
  }
  // Tras un «no», el enlace es lo último que dijo; y con la fila borrada o releída con otro id, el banco ya la tiene.
  el("2026-12-25"); const no=enlaza(dice(estado([NOM()]),"no"),"2026-12-25"); assert.equal(c.adelantoDicha(no,no.expenses[0],ahora),null); assert.equal(dias(no,...FIN),"1500/1500/1500");
  const b=Object.assign({},enlaza(estado([NOM()]),"2026-12-25"),{expenses:[]}), e=c.flowEstadoMes(b,b.flows[0],2026,12,25);
  assert.deepEqual([e.llego,e.day],[true,22]); assert.equal(dias(b,...FIN),"1500/1500/1500");
  // «No es este» también lo suelta: la cifra de siempre, sin volver a preguntar por lo que acaba de negar.
  el("2026-12-25"); const v=c.flowDesenlazar(enlaza(estado([NOM()]),"2026-12-25"),"f",2026,12,25,ahora+5); assert.equal(pregunta(v),""); assert.equal(dias(v,...FIN),"1500/2900/2900");
  // Leído ya en su día, manda el banco (1.450 − 1.400 de ancla): no se descuenta otra vez.
  assert.equal(dias(lee(enlaza(estado([NOM()]),"2026-12-25"),50,"2026-12-31T10:00:00"),"2026-12-31","2027-01-01"),"1450/1450");
});
caso("enlazado a mano: vale lo que él dijo, de tres cuartos para arriba y en su banco",()=>{
  const dos=[PREV(),PREV({id:"g",name:"Nomina Marta"})];
  for(const [n,s,id] of [["un anticipo de 150",estado([fila("a","2026-12-22",150,"ANTICIPO ACME")]),"a"],["media nómina",estado([NOM({amount:-700})])],
    ["un 11 % menos",estado([NOM({amount:-1246})])],["en otro banco",estado([NOM({ent:"revolut"})])],["apuntada a mano",estado([NOM({source:"manual"})])],
    ["dos cuentas de recibos",estado([NOM()],{accounts:[cuenta(1500),cuenta(0,null,{id:"s2",bankIban:"S2"})]})]]){
    const l=enlaza(s,"2026-12-25",id); assert.ok(l.flows[0].llegadas,n); assert.equal(dias(l,...FIN),/dos cuentas/.test(n)?"1500/2900/1500":/otro banco|anticipo|media/.test(n)?"1500/2900/2900":"1500/1500/1500",n);   // con dos cuentas solo la reconoce el cierre
    if(/otro banco|a mano/.test(n)) assert.equal(dias(Object.assign({},l,{expenses:[]}),...FIN),"1500/2900/2900",n+", y borrada");
  }
  const tr=enlaza(estado([NOM()]),"2026-12-25"); tr.expenses=[NOM({category:"traspaso"})]; assert.equal(dias(tr,...FIN),"1500/2900/2900","luego dice que es un traspaso");
  const re=enlaza(estado([NOM()]),"2026-12-25"); re.expenses=[NOM({reciboId:"r"})]; assert.equal(dias(re,...FIN),"1500/2900/2900","o que es de un recibo");
  // Dos móviles se la dan a dos entradas: una sola nómina no descuenta dos.
  const s=estado([NOM()],{flows:dos}), f=enlaza(s,"2026-12-25"), g=enlaza(s,"2026-12-25","n","g");
  assert.equal(dias(Object.assign({},f,{flows:[f.flows[0],g.flows[1]]}),...FIN),"1500/4300/4300");
  el("2026-12-25"); assert.equal(dias(dice(g,"si"),...FIN),"1500/2900/2900");
});
caso("una lectura fallida no se lleva la respuesta, y la buena que venga detrás tampoco la descuenta dos veces",()=>{
  const s=lee(estado([NOM({date:"2026-12-23T12:00:00Z"})]),2400,"2026-12-25T10:00:00"), mal=(x,...d)=>d.reduce((a,b)=>sinc(a,b),x);
  assert.equal(mal(s,"2026-12-27").accounts[0].balanceStale,true);
  const si=x=>{ el("2026-12-26"); return dice(x,"si"); };
  for(const [n,x] of [["sí y falla",mal(si(s),"2026-12-27")],["fallan varias",mal(si(s),"2026-12-27","2026-12-28","2026-12-31")],["falla y luego sí",si(mal(s,"2026-12-26"))],
    ["enlace y falla",mal(enlaza(s,"2026-12-26"),"2026-12-27","2026-12-29")],["falla y luego enlace",enlaza(mal(s,"2026-12-26"),"2026-12-27")]]){
    assert.equal(dias(x,"2026-12-28","2026-12-31","2027-01-01"),"2400/2400/2400",n);
    assert.equal(dias(sinc(x,"2026-12-29",2300),"2026-12-29","2026-12-31","2027-01-01"),"2300/2300/2300",n+", y buena el 29");
    assert.equal(dias(sinc(x,"2026-12-31",2250),"2026-12-31","2027-01-01"),"2250/2250",n+", y buena el 31");
  }
  const f=mal(s,"2026-12-26"); assert.equal(pregunta(f),"n>f31","rancia, la pregunta sigue"); assert.equal(dias(f,"2026-12-31","2027-01-01"),"3800/3800","y sin contestar, la cifra de siempre");
  const piso=mal(estado([fila("a","2026-12-23",1400,"PISO LUIS GIL")]),"2026-12-26"); assert.equal(pregunta(piso),"a>f31","rancia, y sin su nombre también");
  // Leído el mismo día en que llegó, contestado, y fallida después.
  el("2026-12-22"); const mismo=mal(dice(lee(estado([NOM()]),1500,"2026-12-22T18:00:00"),"si"),"2026-12-26"); assert.equal(dias(mismo,"2026-12-28","2026-12-31","2027-01-01"),"1500/1500/1500");
  // Leído antes de que llegara y fallida después: el saldo aún no la trae y su día la suma bien.
  const antes=mal(lee(s,1000,"2026-12-21T10:00:00"),"2026-12-26"); assert.equal(pregunta(antes),""); assert.equal(dias(enlaza(antes,"2026-12-26"),"2026-12-31"),"2400");
});
caso("el sí es de su mes y de su banco, y la fila que pasa a ser otra cosa ya no se enseña",()=>{
  const si=dice(estado([NOM()]),"si"), e=c.flowEstadoMes(Object.assign({},si,{expenses:[NOM({reciboId:"r"})]}),si.flows[0],2026,12,25);
  assert.deepEqual([e.llego,e.day,e.expense],[true,22,undefined]);
  // El 5 de enero, con el banco sin leer desde diciembre, la de enero no ha llegado.
  el("2027-01-05"); assert.equal(c.flowLlegoIn(si,si.flows[0],2027,1,5),false); assert.equal(c.flowEstadoMes(si,si.flows[0],2027,1,5).expense,undefined);
  assert.equal(dias(lee(abre(si,"2027-01-25"),1500,"2027-01-25T10:00:00"),"2027-01-31"),"2900");
  // Dos bancos leídos: el sí de uno no le quita nada al otro.
  el("2026-12-25"); const dos=Object.assign({},si,{accounts:si.accounts.concat([cuenta(800,null,{id:"b",ent:"bbva"})])}), d=abre(dos,"2026-12-31");
  assert.deepEqual(d.accounts.filter(a=>a.id!=="t").map(a=>c.saldoCuentaMostrada(a,c.insumosSaldoGasto(d))),[1500,800]);
});
caso("borrada a mano: se va su efecto, en los dos móviles, y deshacer el borrado lo devuelve",()=>{
  // El Bizum del 12 enlazado por error, leído 2.400 el 25: la nómina de verdad está por llegar, 3.800.
  const BIZUM=x=>fila("b","2026-12-12",1400,"BIZUM LUIS GIL",x), con=(s,v)=>lee(s,v||2400,"2026-12-25T10:00:00");
  assert.equal(dias(enlaza(con(estado([BIZUM()])),"2026-12-31","b"),"2026-12-31","2027-01-01"),"2400/2400","enlazarlo ya en su día baja la cifra"); el("2026-12-25");
  const base=con(estado([BIZUM()],{deleted:["2026-11-02|5|BAR"]})), modos={enlace:s=>enlaza(s,"2026-12-25","b"),si:s=>dice(s,"si","b")};
  for(const [n,pon] of Object.entries(modos)){
    el("2026-12-25"); const l=pon(base); assert.equal(dias(l,...FIN),"2400/2400/2400",n); el("2026-12-26");
    const [b,u]=borra(l,"b"); assert.equal(dias(b,...FIN),"2400/3800/3800",n+", borrada"); assert.equal(dias(b,"2026-12-31","2027-01-20"),"3800/3800",n);
    assert.equal(c.flowEstadoMes(b,b.flows[0],2026,12,26).llego,false,n+": aún entrará");
    assert.equal(dias(u,...FIN),"2400/2400/2400",n+", y deshecho");
    // Al otro móvil le llega el estado antes que la baja de la fila, o después; y lo mismo con el «Deshacer».
    const junta=(a,z)=>Object.assign({},a,c.lapidasUnion(a,z),{gemelos:c.fusionarGemelos(a.gemelos,z.gemelos)}), otro=junta(l,b);
    assert.equal(dias(otro,...FIN),"2400/3800/3800",n+", en el otro"); assert.equal(dias(Object.assign({},otro,{expenses:[]}),...FIN),"2400/3800/3800",n+", en el otro y sin la fila");
    assert.equal(dias(Object.assign(junta(otro,u),{expenses:[BIZUM()]}),...FIN),"2400/2400/2400",n+", deshecho en el otro");
    // Deshecho el borrado, si el banco la relee con otra cifra o la quita, sigue dicho.
    for(const filas of [[BIZUM({id:"b2",extId:"Z",amount:-1410})],[]]) assert.equal(dias(Object.assign({},u,{expenses:filas}),...FIN),"2400/2400/2400",n+", deshecho y releída");
    // Con el nombre cambiado por él también, y una fila sin cuenta ni referencia.
    for(const x of [{merchant:"Luis"},{obAcc:undefined,extId:undefined}]){ el("2026-12-25"); assert.equal(dias(borra(pon(con(estado([BIZUM(x)]))),"b")[0],...FIN),"2400/3800/3800",n); }
    // Borrado el malo, vale enlazar la buena.
    el("2026-12-25"); const dos=borra(pon(con(estado([BIZUM(),NOM()]),3800)),"b")[0]; assert.equal(dias(dos,...FIN),"3800/5200/5200",n); assert.equal(dias(enlaza(dos,"2026-12-25"),...FIN),"3800/3800/3800",n+", y enlaza la buena");
    // Dos iguales: borrar la repetida no quita que la otra ya esté en el saldo; borrar las dos, sí.
    el("2026-12-25"); const rep=borra(pon(con(estado([BIZUM(),BIZUM({id:"b2",extId:"Y",obOrd:2})]))),"b")[0]; assert.equal(dias(rep,...FIN),"2400/2400/2400",n+", era la repetida"); assert.equal(dias(borra(rep,"b2")[0],...FIN),"2400/3800/3800",n+", las dos");
    // Repetida al día siguiente con un euro más: sigue siendo la misma.
    el("2026-12-25"); const eur=borra(pon(con(estado([BIZUM(),BIZUM({id:"b2",extId:"Y",date:"2026-12-13T12:00:00Z",amount:-1401})]))),"b")[0]; assert.equal(dias(eur,...FIN),"2400/2400/2400",n+", la repetida con un euro más");
    // Lo que NO es borrarla él: su lápida por editarla o absorberla el banco, o borrar otra del mismo día en otro banco, o de otro importe.
    el("2026-12-25"); const sin=Object.assign({},l,{expenses:[]});
    const k=c.expenseDeletionKey(l.expenses[0]), rel=Object.assign({},sin,c.lapidaPon(l,k));
    assert.equal(dias(rel,...FIN),"2400/2400/2400",n+", lápida de una relectura"); assert.equal(dias(Object.assign(rel,{gemelos:[{aviso:"2026-12-12|-1400|LUIS",banco:k}]}),...FIN),"2400/2400/2400",n+", era el mismo que un aviso");
    for(const x of [{ent:"revolut",obAcc:"R1"},{amount:-140},{date:"2026-12-13T12:00:00Z"}]) assert.equal(dias(borra(Object.assign({},l,{expenses:[BIZUM(Object.assign({id:"z",extId:"W"},x))]}),"z")[0],...FIN),"2400/2400/2400",n+", borró otra "+JSON.stringify(x));
    // Cerrado el mes la cifra ya está fijada: borrarla en enero no la mueve (se corrige al leer el banco).
    el("2026-12-25"); const ene=abre(abre(l,"2026-12-31"),"2027-01-01"); assert.equal(dias(borra(ene,"b")[0],"2027-01-01","2027-01-20"),"2400/2400",n+", en enero");
  }
});
caso("borrar la repetida no suelta la buena, aunque el banco la corrija o la quite; y al malo no lo salva haberle cambiado la fecha",()=>{
  const modos={enlace:(s,id)=>enlaza(s,"2026-12-25",id),si:(s,id)=>dice(s,"si",id)};
  const pon=(modo,filas,v,id)=>{ el("2026-12-25"); const s=modos[modo](lee(estado(filas),v,"2026-12-25T10:00:00"),id||filas[0].id); el("2026-12-26"); return s; };
  const con=(s,filas)=>Object.assign({},s,{expenses:filas}), BIZUM=x=>fila("b","2026-12-12",1400,"BIZUM LUIS GIL",x), OTRA=x=>NOM(Object.assign({id:"n2",extId:"Y"},x));
  for(const n in modos){
    // La buena, que ya está en los 1.500. El banco la repite un día después: borre la que borre, sigue dentro.
    for(const id of ["n","n2"]) assert.equal(dias(borra(pon(n,[NOM(),OTRA({date:"2026-12-23T12:00:00Z"})],1500),id)[0],...FIN),"1500/1500/1500",n+", repetida al día siguiente, borra "+id);
    // La repite idéntica, borra una y el banco le corrige a la otra el día o el importe.
    for(const id of ["n","n2"]) for(const x of [{date:"2026-12-23T12:00:00Z"},{amount:-1401}]){
      const s=borra(pon(n,[NOM(),OTRA({obOrd:2})],1500),id)[0]; assert.equal(dias(con(s,[Object.assign({},s.expenses[0],x)]),...FIN),"1500/1500/1500",n+", idéntica, borra "+id+" y corrige "+JSON.stringify(x));
    }
    const rep=borra(pon(n,[NOM(),OTRA({obOrd:2})],1500),"n2")[0]; assert.equal(dias(con(rep,[]),...FIN),"1500/1500/1500",n+", y el banco las quita todas");
    if(n==="si") assert.equal(dias(con(borra(pon(n,[OTRA({obOrd:2}),NOM()],1500),"n")[0],[]),...FIN),"1500/1500/1500","contestada la segunda, borra la primera y el banco las quita todas");
    assert.equal(dias(borra(pon(n,[NOM(),OTRA({merchant:"ABONO ACME",obName:"ABONO ACME"})],1500),"n")[0],...FIN),"1500/1500/1500",n+", repetida con otro nombre");
    assert.equal(dias(borra(edita(pon(n,[NOM(),OTRA()],1500),"n",{date:"2026-12-17"}),"n2")[0],...FIN),"1500/1500/1500",n+", él la mueve lejos y borra la repetida");
    if(n==="si") assert.equal(dias(borra(edita(pon(n,[NOM(),OTRA()],1500),"n",{date:"2026-12-10"}),"n2")[0],...FIN),"1500/1500/1500","a más de 15 días");
    // El Bizum malo con la fecha cambiada por él, y el nombre: borrarlo lo suelta igual.
    const malo=pon(n,[BIZUM()],2400);
    for(const d of ["2026-12-11","2026-12-13","2026-12-24","2026-11-30"]){
      const e=edita(malo,"b",{date:d}); assert.equal(dias(e,...FIN),"2400/2400/2400",n+", al "+d); el("2026-12-26");
      const [b,u]=borra(e,"b"); assert.equal(dias(b,...FIN),"2400/3800/3800",n+", al "+d+" y borrado"); el("2026-12-26");
      assert.equal(dias(borra(edita(e,"b",{merchant:"Luis"}),"b")[0],...FIN),"2400/3800/3800",n+", al "+d+", con otro nombre y borrado");
      // Deshecho en el otro móvil, el rastro puede quedarse: manda que su lápida ya no esté.
      assert.equal(dias(Object.assign(con(u,[]),{gemelos:b.gemelos}),...FIN),"2400/2400/2400",n+", al "+d+", borrado y deshecho");
    }
    // Lo que queda cerca y no es él no lo retiene: la nómina de verdad con otro importe, u otro nombre otro día, o algo igual en otro banco.
    for(const x of [NOM({date:"2026-12-12T12:00:00Z",amount:-1300}),NOM({date:"2026-12-13T12:00:00Z"}),BIZUM({id:"z",extId:"W",date:"2026-12-16T12:00:00Z"}),BIZUM({id:"z",extId:"W",amount:-1300,date:"2026-12-13T12:00:00Z"}),BIZUM({id:"z",extId:"W",ent:"revolut",obAcc:"R1"})])
      assert.equal(dias(borra(pon(n,[BIZUM(),x],2400),"b")[0],...FIN),"2400/3800/3800",n+", queda "+x.merchant+" "+x.ent+" "+x.date+" "+x.amount);
    // Y si quien borra es en otro banco, sin referencia: el suyo, que quitó el banco, sigue dicho.
    const z=con(Object.assign({},malo,{deleted:[c.expenseDeletionKey(BIZUM())]}),[BIZUM({id:"z",ent:"revolut",obAcc:"R1",extId:undefined})]);
    assert.equal(dias(borra(z,"z")[0],...FIN),"2400/2400/2400",n+", borró la de otro banco");
  }
});
// Su clave guarda el día cortado en UTC («31/12») y la fila está en enero: el «sí» no la encontraba y el 10 la sumaba otra vez (28/12/2026).
caso("la del 10 que entra el 1 a las 00:15: el sí la encuentra en su mes y no la suma dos veces",()=>{
  const s=estado([NOM({date:"2026-12-31T23:15:00Z"})],{flows:[PREV({day:10})],accounts:[cuenta(1500,"2027-01-01T10:00:00")],trAnchor:"2027-01",cierreSinDiaria:"2027-01"});
  const l=["2027-01-01","2027-01-09","2027-01-10","2027-01-20"]; assert.equal(dias(s,...l),"1500/1500/2900/2900","sin contestar");
  el("2027-01-01"); assert.equal(pregunta(s),"n>f10");
  assert.equal(dias(dice(s,"si",null,null,null),...l),"1500/1500/2900/2900","el sí de diciembre no vale para enero");
  el("2027-01-01"); const si=Object.assign({},s,c.adelantoDice(s,s.expenses[0],"si","f",24325,ahora));
  assert.equal(pregunta(si),""); assert.equal(dias(si,...l),"1500/1500/1500/1500");
  assert.equal(c.flowAdelantado(si,si.flows[0],2027,1),1,"su día es el 1 de enero, no el 31");
  const v=c.flowEstadoMes(si,si.flows[0],2027,1,1); assert.equal([v.llego,v.expense&&v.expense.id,v.day,v.mes].join(),"true,n,1,1","y Plan enseña su movimiento");
});
caso("leída el mismo día en que llega: ya está en el saldo",()=>{
  const s=lee(estado([NOM()]),1500,"2026-12-22T18:00:00"); el("2026-12-22"); assert.equal(pregunta(s),"n>f31"); assert.equal(dias(s,"2026-12-22","2026-12-31"),"1500/2900");
  el("2026-12-22"); const si=dice(s,"si"); assert.equal(dias(si,"2026-12-22","2026-12-31","2027-01-01"),"1500/1500/1500"); assert.equal(dias(enlaza(s,"2026-12-22"),"2026-12-22","2026-12-31","2027-01-01"),"1500/1500/1500");
});
caso("de quién es cada movimiento: ni de dos entradas, ni de quien no cobra ahí, ni una fila repetida",()=>{
  const dos=[PREV(),PREV({id:"g",name:"Sueldo",day:30})], s=estado([NOM()],{flows:dos});
  // Dicho que es de una, no se ofrece para la otra en «¿Cuál es el ingreso?»; enlazada a mano, tampoco se pregunta por la otra.
  assert.deepEqual([s,dice(s,"si")].map(q=>c.flowFilasElegibles(q,q.flows[1],2026,12,25).length),[1,0]);
  assert.equal(pregunta(enlaza(s,"2026-12-25")),""); el("2026-12-25");
  // Enlazada la suya, otra que podría serlo ya no se pregunta.
  const otra=NOM({id:"o",extId:"Xo",date:"2026-12-23T12:00:00Z",amount:-1390}); assert.equal(pregunta(estado([NOM(),otra])),"n>f31 o>f31"); assert.equal(pregunta(enlaza(estado([NOM(),otra]),"2026-12-25")),""); el("2026-12-25");
  // Y al cerrar el mes sigue siendo de la que él dijo, aunque lleve el nombre de la otra: la del día 2 está por llegar.
  const cierre=enlaza(estado([NOM({date:"2026-12-24T12:00:00Z"})],{flows:[PREV({name:"Sueldo"}),PREV({id:"g",day:2})],accounts:[cuenta(100)]}),"2026-12-25");
  assert.equal(dias(cierre,"2026-12-31","2027-01-01","2027-01-02"),"1500/1500/2900"); el("2026-12-25");
  assert.equal(pregunta(estado([NOM({possibleDup:true})])),"","repetida");
  // Con dos cuentas de recibos en el banco no se sabe en cuál entró.
  assert.equal(pregunta(estado([NOM()],{accounts:[cuenta(1500),cuenta(500,null,{id:"s2",bankIban:"S2"})]})),"","dos cuentas");
  assert.equal(pregunta(estado([NOM()],{deleted:[c.expenseDeletionKey(NOM())]})),"","borrada");
  // La aportación del hogar no es un sueldo: aunque clave el importe, no le quita la pregunta a la nómina.
  assert.equal(pregunta(estado([NOM({merchant:"ACME SL",obName:"ACME SL",amount:-1200,date:"2026-12-24T12:00:00Z"})],{flows:[PREV(),PREV({id:"h",name:"Hogar",hogar:"h1",day:30,amount:1200})]})),"n>f31");
});
caso("leído el banco el mes siguiente, lo de diciembre ya no se descuenta",()=>{
  const si=dice(estado([NOM()]),"si"), dia=s=>c.flowAdelantado(s,s.flows[0],2026,12);
  assert.equal(dia(si),22); assert.equal(dia(lee(si,1500,"2027-01-05T10:00:00")),null);
});
caso("a una semana o menos, la respuesta va con otra marca: una versión anterior ya la descontaba sola",()=>{
  for(const [d,marca] of [["23","|adelanto|"],["24","|adelanto7|"]]){ const s=estado([NOM({date:`2026-12-${d}T12:00:00Z`})]); assert.ok(dice(s,"si").reciboNo.some(k=>k.includes(marca)),d); }
});
for(const [nombre,f] of casos){ el("2026-12-25"); try{ f(); }catch(e){ e.message=nombre+"\n"+e.message; throw e; } }

// Cada freno quitado de uno en uno: si ningún caso cae, ese freno no lo protegía nadie.
const B="08-motor-bank.js", P="07-tab-patri-fijos.js", MUTANTES=[
  [B,"return otro===ym?l:l.concat(flowFilasDelMes(s,otro));","return l;"],
  [B,"dia=x?diaMadrid(x.date):f0,","dia=f0,"],
  [P,"return porClave.get(clave)-antes;","return porClave.get(clave);"],
  [P,"return devuelve-antes;","return devuelve;"],
  [P,"&&(t==null||flowPaid(f,y,m,t))?flowImporteContable(s,f,y,m):0);","?flowImporteContable(s,f,y,m):0);"],
  [B,"|| flowAdelantado(s,f,y,m)!=null ||","||"],
  [B,"if(ax) usadas.add(ax.id);",""],
  [B,"if(ax) return fila(ax,true);",""],
  [B,"if(da) return {llego:true,day:da,sinMov:true};",""],
  [B,"ADELANTO_DIAS=15","ADELANTO_DIAS=12"],
  [B,"ADELANTO_DIAS=15","ADELANTO_DIAS=16"],
  [B,"l=l.filter(function(d){ return !citados.has(d.h); });",""],
  [B,"?\"conflicto\":v.r}:null;","?v.r:v.r}:null;"],
  [B,"&&!reciboVetado(s,flowVetoId(f),v.e[1],v.e[0])&&(!adelantoB","&&(!adelantoB"],
  [B,"&&v.a[0]===flowBancoEntra(f)&&f.kind===\"income\"&&adelantoDe","&&f.kind===\"income\"&&adelantoDe"],
  [B,"if(!f0||flowConfirmedDay(f,y,m)!=null||!flowOccursIn(f,m,y)) return null;","if(!f0||!flowOccursIn(f,m,y)) return null;"],
  [B,"Number(x.amount)<0&&flowFilaLibre(x,del)&&adelantoMisma(","Number(x.amount)<0&&adelantoMisma("],
  [B,"&&v.m===y*12+m&&v.a[0]===flowBancoEntra(f)","&&v.a[0]===flowBancoEntra(f)"],
  [P,"if(!(r>0)) return 0-antes;","if(!(r>0)) return 0;"],
  [P,"||c.balanceStale&&!rancia||","||c.balanceStale||"],
  [B,"if(sin(flows)===sin(s.flows||[])) return Object.assign({},s,{flows:flows});",""],
  [B,"const da=flowAdelantado(","const da=ad&&flowAdelantado("],
  [B,"||l.bank!==ent||","||"],
  [B,"if(cuentasFijas(s,ent)>1) return null;",""],
  [B,"((flowLlegadaFila(o,y,m)||{}).expenseId===l.expenseId||(adelantoSi","((adelantoSi"],
  [B,"||(adelantoSi(s,o,y,m)||{e:[]}).e[0]===l.expenseId); })","); })"],
  [B,"(x?flowFilaEncaja(f,x)&&","(x?"],
  [B,"&&flowFilaLibre(x,expenseDeletedSet(s)):l.ob&&","&&true:l.ob&&"],
  [B,":l.ob&&!adelantoBorrada(",":!adelantoBorrada("],
  [B,":l.ob&&!adelantoBorrada(s,[0,l.identity]))?",":l.ob)?"],
  [B,"v.e[0])&&(!adelantoBorrada(s,v.e)||!!adelantoFila(s,v));","v.e[0]);"],
  [B,"(!adelantoBorrada(s,v.e)||!!adelantoFila(s,v));","!adelantoBorrada(s,v.e);"],
  [B,"return g.aviso===\"\"&&del[g.banco]&&","return del[g.banco]&&"],
  [B,"return g.aviso===\"\"&&del[g.banco]&&","return g.aviso===\"\"&&"],
  [B,"const b=bankDeletionScope(g,true), k=","const b=bankDeletionScope(g,false), k="],
  [B,"&&(!b||b.indexOf(a[0])>=0)&&Number(","&&Number("],
  [B,"&&(!b||b.indexOf(a[0])>=0)&&Number(","&&b.indexOf(a[0])>=0&&Number("],
  [B,"&&Number(p[1])===a[2]\n","\n"],
  [B,"&&[p[2],a[3]].some(","&&[p[2]].some("],
  [B,"&&[p[2],a[3]].some(","&&[a[3]].some("],
  [B,".join(\"|\")+ord]; });",".join(\"|\")]; });"],
  [B,"return flowFilaLibre(x,del)&&o[0]===a[0]&&(","return o[0]===a[0]&&("],
  [B,"return flowFilaLibre(x,del)&&o[0]===a[0]&&(","return flowFilaLibre(x,del)&&("],
  [B,"&&(o[1]===a[1]&&o[2]===a[2]\n","&&(false\n"],
  [B,"&&(o[1]===a[1]&&o[2]===a[2]\n","&&(o[1]===a[1]\n"],
  [B,"&&(o[1]===a[1]&&o[2]===a[2]\n","&&(o[2]===a[2]\n"],
  [B,"||o[3]===a[3]&&Math.abs(","||Math.abs("],
  [B,"&&Math.abs(nominaDia(f)-nominaDia(q))<=TRASPASO_VENTANA_DIAS&&","&&"],
  [B,"<=TRASPASO_VENTANA_DIAS&&flowImporteCasiExacto({kind:\"income\"},-a[2],-o[2]));","<=TRASPASO_VENTANA_DIAS);"],
  [B,"flowImporteCasiExacto({kind:\"income\"},-a[2],-o[2]));","o[2]===a[2]);"],
  [B,":(flowLlegadaFila(f,y,m)||{}).expenseId===x.id)?null:{",":false)?null:{"],
  [B,"if(x.category!==\"ingreso\"||!esFilaDeBanco(x)||","if(!esFilaDeBanco(x)||"],
  [B,"if(x.category!==\"ingreso\"||!esFilaDeBanco(x)||","if(x.category!==\"ingreso\"||"],
  [B,"||!nominaAsentada(x)||!nominaLibre(x)) return false;","||!nominaLibre(x)) return false;"],
  [B,"w.indexOf(k)===i; }).length<2);","w.indexOf(k)===i; }).length<9);"],
  [B,"return l.length?l:adelantoPreguntas(s,nowMs);","return l.concat(adelantoPreguntas(s,nowMs));"],
  [P,"===ent&&flowAdelantado(s,f,y,m)!=null&&(t==null","&&flowAdelantado(s,f,y,m)!=null&&(t==null"],
  [B,"===flowYm(y,m)&&dia<=leido&&l.getDate()<flowDay(f,y,m)?recDay(dia):null;","===flowYm(y,m)&&dia<=leido?recDay(dia):null;"],
  [B,"===flowYm(y,m)&&dia<=leido&&l.getDate()<flowDay(f,y,m)?recDay(dia):null;","===flowYm(y,m)&&l.getDate()<flowDay(f,y,m)?recDay(dia):null;"],
  [B,"===flowYm(y,m)&&dia<=leido&&l.getDate()<flowDay(f,y,m)?recDay(dia):null;","===flowYm(y,m)&&dia<leido&&l.getDate()<flowDay(f,y,m)?recDay(dia):null;"],
  [B,"leido.slice(0,7)===flowYm(y,m)&&dia<=leido","dia<=leido"],
  [B,"l=new Date(lecturaDeSusRecibos(s,flowBancoEntra(f),true)), leido=","l=new Date(lecturaDeSusRecibos(s,flowBancoEntra(f))), leido="],
  [B,"cuentasFijas(s,ent)===1?lecturaDeSusRecibos(s,ent,true):0","cuentasFijas(s,ent)===1?lecturaDeSusRecibos(s,ent):0"],
  [B,"cuentasFijas(s,ent)===1?lecturaDeSusRecibos(s,ent,true):0","lecturaDeSusRecibos(s,ent,true)"],
  [B,"!(l.amount>=flowImporteEn(s,f,y,m)*0.75)","!(l.amount>=flowImporteEn(s,f,y,m)*0.95)"],
  [B,"||!(l.amount>=flowImporteEn(s,f,y,m)*0.75)",""],
  [B,"!f.once&&!f.hogar&&Number(f.amount)>=200;","!f.hogar&&Number(f.amount)>=200;"],
  [B,"diaMadrid(x.date)<=l.dia; });","true; });"],
  [B,"flowDiaRel(x,l.y,l.m)<=l.d-ADELANTO_DIAS||!flowFilaLibre(x,del)||","flowDiaRel(x,l.y,l.m)<=l.d-ADELANTO_DIAS||"],
  [B,"||!adelantoVale(s,x)) return;\n","||false) return;\n"],
  [B,"if(ADELANTO_NO_RE.test(txt)||","if("],
  [B,"if(ADELANTO_NO_RE.test(txt)||entran.some(function(f){ return Object.keys(f.llegadas||{}).some(function(k){ return (f.llegadas[k]||{}).expenseId===x.id; }); })) return;","if(ADELANTO_NO_RE.test(txt)) return;"],
  [B,"d< -ADELANTO_DIAS||d>FLOW_ADELANTO||","d>FLOW_ADELANTO||"],
  [B,"||d>FLOW_ADELANTO||!flowFilaEncaja(f,x)) return;","||d>FLOW_ADELANTO) return;"],
  [B,"if(dif>want*(paga?0.5:0.25)||!(","if(dif>want*(paga?0.5:0.1)||!("],
  [B,"||paga&&!otroMes(x))","||paga)"],
  [B,"?dif>want*0.1:!casi||otroMes(x))) return;","?dif>want*0.2:!casi||otroMes(x))) return;"],
  [B,"?dif>want*0.1:!casi||otroMes(x))) return;","?dif>want*0.1:otroMes(x))) return;"],
  [B,"?dif>want*0.1:!casi||otroMes(x))) return;","?dif>want*0.1:!casi)) return;"],
  [B,"          if(flowFilaVetada(s,f,x)) return;\n",""],
  [B,"falta=!ya&&vale(f)&&(o===sig||o===este&&p>l.d);","falta=!ya&&vale(f)&&(o===sig||o===este);"],
  [B,"if(suya&&!otras.length&&(v.sig||!suya.falta)) return;","if(suya&&!otras.length) return;"],
  [B,"const q=suya&&v.dos&&suya.falta?suya:otras","const q=otras"],
  [B,"c!=null&&!(o===sig&&c===1)||",""],
  [B,"||!!flowLlegadaGuardada(f,o[0],o[1])||!!adelantoSi(s,f,o[0],o[1])||","||!!adelantoSi(s,f,o[0],o[1])||"],
  [B,"||!!adelantoSi(s,f,o[0],o[1])||filas.some","||filas.some"],
  [B,"return z!==x&&flowFilaEncaja(f,z)&&casa(f)&&flowFilaLibre(z,del)&&!suyas.some(function(h){ return h!==f&&casa(h); });","return false;"],
  [B,"ll[n].expenseId===x.id) k=f.id+\"|\"+n;","false) k=f.id+\"|\"+n;"],
  [B,"planned>dia&&flowAdelantado(s,f,y,m)==null,x:x","planned>dia,x:x"],
  [B,"n=r===\"no\"&&g&&g.r===\"no\"?adelantoNegadas(g.v)","n=false?adelantoNegadas(g.v)"],
  [B,"cerca?\"7|\":\"|\"","false?\"7|\":\"|\""],
  [B,"cerca?\"7|\":\"|\"","true?\"7|\":\"|\""],
  [B,"(v.r===\"no\"?adelantoNegadas(v).indexOf(id)>=0:v.r===\"si\"&&v.f!==id&&s.flows.some(function(o){ return o&&String(o.id)===v.f; }))","v.r===\"no\"&&adelantoNegadas(v).indexOf(id)>=0"],
  [B,"(v.r===\"no\"?adelantoNegadas(v).indexOf(id)>=0:v.r","(v.r===\"no\"?false:v.r"],
  [B,"viva:d.getFullYear()*12+d.getMonth()+1<=g.v.m||!!l&&(g.v.m-l.y*12-l.m||flowDay(f,y,m)-l.d)>0}","viva:d.getFullYear()*12+d.getMonth()+1<=g.v.m}"]
];
const vivos=[];
for(const [file,de,a] of MUTANTES){
  if(source("src/modules/"+file).split(de).length!==2){ vivos.push("sin ancla: "+de); continue; }
  c=carga((f,t)=>f===file?t.replace(de,()=>a):t);
  if(casos.every(([,f])=>{ el("2026-12-25"); try{ f(); return true; }catch(e){ return false; } })) vivos.push(de+" → "+a);
}
assert.deepEqual(vivos,[],"mutantes vivos");
/* DOS MÓVILES, UNO DICE SÍ Y EL OTRO NO. Cada uno pone lo suyo delante en `reciboNo`; el orden no es un cambio que subir, o se
   reescribirían la nube el uno al otro sin parar (26/12/2026). Se ejecuta el `pushAppState` de la App. */
{
  c=carga((f,t)=>t); el("2026-12-25");
  const app=source("src/modules/11-app-main.js"), desde=app.indexOf("  const pushAppState=function("), hasta=app.indexOf("  const notifyGoalConflicts=",desde);
  assert.ok(desde>0&&hasta>desde);
  const sube=(nube,mio)=>{ const ref=current=>({current}); let n=0;
    const dep={cloudReadRef:ref({owner:"u",ready:true,baseData:nube}),sessionRef:ref({user:{id:"u"}}),cloudPullRef:ref(null),cloudUpdatedAtRef:ref("t"),cloud:{pushState:()=>{ n++; return new Promise(()=>{}); }}};
    for(const k of ["mcSinBase","slimForCloud","mergeAccountBalanceHistory","obConfirmedMerge","obConfirmedJoin","obConfirmedPack","obStateCanonical","planSyncEditToken","goalNubeEscribe","goalFirmaClave"]) dep[k]=c[k];
    new Function(...Object.keys(dep),app.slice(desde,hasta)+"\nreturn pushAppState;")(...Object.values(dep))("u",mio); return n; };
  const s=estado([NOM()]), si=dice(s,"si"), no=dice(s,"no",null,null,ahora+60000), a=Object.assign({},si,c.reciboNoUnion(si,no)), b=Object.assign({},no,c.reciboNoUnion(no,si));
  assert.notDeepEqual(copia(a.reciboNo),copia(b.reciboNo),"cada uno, con lo suyo delante");
  assert.equal(pinta(a),pinta(b),"la misma cifra en los dos");
  assert.equal(sube(copia(b),a)+sube(copia(a),b),0,"el orden no se sube");
  assert.equal(sube(copia(no),a),1,"una respuesta que falta en la nube, sí");
}
console.log("nomina-adelantada-pregunta: "+casos.length+" casos OK ("+MUTANTES.length+" mutantes cazados)");
