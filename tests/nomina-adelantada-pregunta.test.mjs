// «¿ES TU NÓMINA DEL DÍA 31, QUE HA LLEGADO ANTES?» (26/12/2026). La nómina prevista el 31 que entra el 22 se sumaba dos
// veces: el banco ya la traía y su día la volvía a sumar. Adivinarlo confundía un alquiler, un Bizum o el sueldo de otra
// empresa con ella y quitaba dinero que sí iba a entrar; ahora se pregunta. Lo que protege este test: que sin su palabra la
// cifra sea la de siempre, que el sí no la descuente dos veces ni la deje descontada cuando el banco ya manda, y que no se
// pregunte por lo que no puede ser. Las cifras están escritas a mano. Datos inventados.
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
const casos=[], caso=(nombre,f)=>{ casos.push([nombre,f]); };

caso("el fallo: sin contestar suma dos veces; con el sí, una; con el no, como estaba",()=>{
  const s=estado([NOM()]);
  assert.equal(dias(s,...FIN),"1500/2900/2900"); el("2026-12-25");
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
  assert.equal(dias(s,...FIN),"1500/2900/2900"); el("2026-12-25"); assert.equal(dias(dice(s,"si"),...FIN,"2027-01-20"),"1500/1500/1500/1500");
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
  assert.equal(c.adelantoDicha(si,si.expenses[0],new Date("2027-01-05T12:00:00").getTime()).viva,false,"cerrado el mes ya no se mueve");
  assert.equal(c.adelantoDicha(s,s.expenses[0],ahora),null);
});
// Lo que NO es la nómina: o no se pregunta, o el no deja la cifra buena. La nómina de verdad está por llegar: 2.900.
const MALOS={
  "alquiler de cada mes, dicho con otras palabras":[[fila("a0","2026-11-23",1400,"PISO LUIS GIL"),fila("a","2026-12-23",1400,"PISO LUIS GIL")],""],
  "alquiler nuevo, al céntimo":[[fila("a","2026-12-23",1400,"PISO LUIS GIL")],"a>f31"],
  "alquiler de otro importe":[[fila("a","2026-12-23",1380,"PISO LUIS GIL")],""],
  "Bizum":[[fila("a0","2026-11-30",1400,"BIZUM MARTA LOPEZ"),fila("a","2026-12-18",1400,"BIZUM MARTA LOPEZ")],""],
  "la nómina de otra empresa":[[fila("a0","2026-11-30",1400,"NOMINA GLOBEX SA"),fila("a","2026-12-22",1400,"NOMINA GLOBEX SA")],"a>f31"],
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
  assert.equal(pregunta(estado([NOM({amount:-1300})])),"n>f31"); assert.equal(pregunta(estado([NOM({amount:-1200})])),"");
  // El 24 son siete días: esa se reconoce sola y no se pregunta nada.
  const s=estado([NOM({date:"2026-12-24T12:00:00Z"})],{bankTx:[{id:"b",ent:SB,date:"2026-12-24",amount:-1400,merchant:"NOMINA ACME SL",status:"BOOK"}]}); assert.equal(pregunta(s),"");
  assert.equal(pregunta(abre(s,"2026-12-25")),"");
});
caso("la pregunta se va sola: leído en su día, llegada la de verdad o ya cobrada",()=>{
  const s=estado([NOM()]);
  el("2026-12-31"); assert.equal(pregunta(s),"n>f31","sin leer aún hace falta"); assert.equal(pregunta(lee(s,1500,"2026-12-31T10:00:00")),"");
  el("2026-12-28"); assert.equal(pregunta(estado([NOM(),fila("v","2026-12-28",1400,"NOMINA ACME SL")])),"");
  assert.equal(pregunta(estado([NOM()],{flows:[PREV(ANCLA(22))]})),"");
  assert.equal(pregunta(estado([NOM()],{flows:[PREV({once:{y:2026,m:12}})]})),"","lo de una vez no");
  el("2027-01-01"); assert.equal(pregunta(s),"","el mes cerrado no se mueve");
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
  assert.equal(dias(dice(una,"si","m",ahora,"g"),...FIN),"1500/1500/1500"); el("2026-12-25");
  // Dos iguales y una sola llegada: con el sí para una, no se pregunta por la otra.
  const ig=estado([NOM()],{flows:[PREV(),PREV({id:"g",name:"Nomina Marta"})]}); assert.equal(pregunta(ig),"n>f31 n>g31");
  const uno=dice(ig,"si"); assert.equal(pregunta(uno),""); assert.equal(dias(uno,...FIN),"1500/2900/2900"); el("2026-12-25");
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
for(const [nombre,f] of casos){ el("2026-12-25"); try{ f(); }catch(e){ e.message=nombre+"\n"+e.message; throw e; } }

// Cada freno quitado de uno en uno: si ningún caso cae, ese freno no lo protegía nadie.
const B="08-motor-bank.js", P="07-tab-patri-fijos.js", MUTANTES=[
  [P,"return porClave.get(clave)-antes;","return porClave.get(clave);"],
  [P,"return devuelve-antes;","return devuelve;"],
  [P,"&&(t==null||flowPaid(f,y,m,t))?Number(f.amount)||0:0);","?Number(f.amount)||0:0);"],
  [B,"|| flowAdelantado(s,f,y,m)!=null ||","||"],
  [B,"if(ax) usadas.add(ax.id);",""],
  [B,"if(ax) return fila(ax,true);",""],
  [B,"if(da) return {llego:true,day:da,sinMov:true};",""],
  [B,"ADELANTO_DIAS=15","ADELANTO_DIAS=12"],
  [B,"ADELANTO_DIAS=15","ADELANTO_DIAS=16"],
  [B,"l=l.filter(function(d){ return !citados.has(d.h); });",""],
  [B,"?\"conflicto\":v.r}:null;","?v.r:v.r}:null;"],
  [B,"&&!reciboVetado(s,flowVetoId(f),v.e[1],v.e[0]);",";"],
  [B,"&&v.a[0]===flowBancoEntra(f)&&f.kind===\"income\"&&adelantoDe","&&f.kind===\"income\"&&adelantoDe"],
  [B,"if(!v||flowConfirmedDay(f,y,m)!=null||!flowOccursIn(f,m,y)) return null;","if(!v||!flowOccursIn(f,m,y)) return null;"],
  [B,"===v.m&&d<=r&&r<flowDay(f,y,m)?d:null;","===v.m&&d<=r?d:null;"],
  [B,"||f.once||f.hogar||!(Number(f.amount)>=200)","||f.hogar||!(Number(f.amount)>=200)"],
  [B,"||l.getDate()>=pl||flowConfirmedDay(f,y,m)!=null||","||flowConfirmedDay(f,y,m)!=null||"],
  [B,"||l.getDate()>=pl||flowConfirmedDay(f,y,m)!=null||","||l.getDate()>=pl||"],
  [B,"antes<=ADELANTO_DIAS&&dia<=l.getDate())","antes<=ADELANTO_DIAS)"],
  [B,"||x.category!==\"ingreso\"||!esFilaDeBanco(x)||","||!esFilaDeBanco(x)||"],
  [B,"if(!nominaAsentada(x)||!nominaLibre(x)||","if(!nominaLibre(x)||"],
  [B,"if(g&&(g.r===\"si\"||g.r===\"no\")||ADELANTO_NO_RE.test(txt)) return;","if(ADELANTO_NO_RE.test(txt)) return;"],
  [B,"if(g&&(g.r===\"si\"||g.r===\"no\")||ADELANTO_NO_RE.test(txt)) return;","if(g&&(g.r===\"si\"||g.r===\"no\")) return;"],
  [B,"Math.abs(amt-want)>want*0.1:","Math.abs(amt-want)>want*0.2:"],
  [B,":!flowImporteCasiExacto(f,want,amt)||otroMes(x)) return;",":otroMes(x)) return;"],
  [B,":!flowImporteCasiExacto(f,want,amt)||otroMes(x)) return;",":!flowImporteCasiExacto(f,want,amt)) return;"],
  [B,"w.indexOf(k)===i; }).length>1) return;","w.indexOf(k)===i; }).length>9) return;"],
  [B,"return o!==x&&flowFilaEncaja(f,o)&&flowFilaCasa(s,f,o,y,m); })) return;","return false; })) return;"],
  [B,"return l.length?l:adelantoPreguntas(s,nowMs);","return l.concat(adelantoPreguntas(s,nowMs));"]
];
const vivos=[];
for(const [file,de,a] of MUTANTES){
  if(source("src/modules/"+file).split(de).length!==2){ vivos.push("sin ancla: "+de); continue; }
  c=carga((f,t)=>f===file?t.replace(de,()=>a):t);
  if(casos.every(([,f])=>{ el("2026-12-25"); try{ f(); return true; }catch(e){ return false; } })) vivos.push(de+" → "+a);
}
assert.deepEqual(vivos,[],"mutantes vivos");
console.log("nomina-adelantada-pregunta: "+casos.length+" casos OK ("+MUTANTES.length+" mutantes cazados)");
