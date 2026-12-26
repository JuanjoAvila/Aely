// Qué mes PAGA un cargo de la madrugada del día 1 (24/12/2026). El arreglo del día 1 leyó el cargo del 1/10 a las
// 00:15 siempre en octubre: bien para el recibo del día 1, mal para el alquiler del 30 que llega unos minutos tarde,
// que volvía a «por pagar» en septiembre y daba octubre por pagado sin su cobro, aunque se hubiera enlazado a mano.
// Aquí se recorre la rejilla entera contra lo que daba la 4.26.330 con sus funciones reales (congelado en
// fixtures/mes-recibo-330.json) y NINGÚN caso puede quedar peor; y en el recibo del día 1, tampoco peor que aquel primer
// arreglo (50cbe24fd), congelado en el mismo fichero. Datos inventados.
//   node tests/mes-recibo.test.mjs <raíz>             la misma prueba con el código de otro árbol
//   node tests/mes-recibo.test.mjs <330> --congela <50cbe24fd>   vuelve a sacar el fixture, con los árboles de esas dos
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const [otra,modo,primera]=process.argv.slice(2), arbol=r=>r?pathToFileURL(r.replace(/[\\/]$/,"")+"/"):new URL("../",import.meta.url);
const FIX=new URL("./fixtures/mes-recibo-330.json",import.meta.url);
const reloj={ms:0}, copia=x=>JSON.parse(JSON.stringify(x)), dos=n=>String(n).padStart(2,"0");
function carga(cambios=[],raiz=arbol(otra)){
  const read=f=>fs.readFileSync(new URL(f,raiz),"utf8").replaceAll("\r\n","\n"), order=JSON.parse(read("src/build-order.json"));
  const src=order.map(f=>{ let s=read("src/modules/"+f); if(f==="08-motor-bank.js") for(const [de,a] of cambios){ assert.equal(s.split(de).length,2,"el mutante no encuentra su línea: "+de); s=s.replace(de,()=>a); } return s; }).join("\n");
  const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>src));
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[reloj.ms])); } static now(){ return reloj.ms; } };
  return c;
}
const BANCO="revolut", EUR=650;
const fila=(id,date,p)=>Object.assign({id,date,amount:EUR,merchant:"RECIBO EJEMPLO",category:"vivienda",source:"ob",ent:BANCO,status:"BOOK",extId:"ref-"+id},p);
const estado=p=>copia(Object.assign({accounts:[{id:"rv",ent:BANCO,role:"fijos",value:5000}],fixed:[],bankTx:[],debts:[],oneoffs:[],flows:[],goals:[],expenses:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],settings:{}},p));
const recibo=(day,p)=>Object.assign({id:"r",name:"RECIBO EJEMPLO",amount:EUR,bankAmount:EUR,freq:"mensual",day,account:BANCO,category:"vivienda",active:true},p);
const fin=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate(), mesDe=t=>{ const y=Math.floor((t-1)/12); return [y,t-y*12]; };
const verano=(y,m,d)=>{ const ult=k=>fin(y,k)-new Date(Date.UTC(y,k,0)).getUTCDay(), n=m*100+d; return n>300+ult(3)&&n<1000+ult(10); };
// Hora de Madrid -> como la guarda la nube (UTC).
const madrid=(y,m,d,h)=>h==null?y+"-"+dos(m)+"-"+dos(d):new Date(Date.parse(y+"-"+dos(m)+"-"+dos(d)+"T"+h+":00Z")-(verano(y,m,d)?2:1)*36e5).toISOString();
const ahora=(y,m,d,h)=>{ reloj.ms=Date.parse(madrid(y,m,d,h||"20:00")); };

/* LA REJILLA. x es el cargo de la noche del 1 (las 23:30 son las de la víspera); a, el que septiembre ya tenía; b, el del mes nuevo. */
const DIAS=[1,2,3,5,6,10,15,16,20,28,30,31], BORDES=[[2026,10],[2026,11],[2026,12],[2027,1]], HORAS=["23:30","00:15","01:45","02:15","12:00",null];
const TIPOS=["solo","suyo+x","x+siguiente","suyo+x+siguiente"], MODOS=["auto","extracto","sin nombre","luz","a mano"], REJILLA=[];
for(const [Y,M] of BORDES) for(const dia of DIAS) for(const h of HORAS) for(const tipo of TIPOS) for(const modo of MODOS) REJILLA.push({Y,M,dia,h,tipo,modo});
const nombre=k=>[k.Y+"-"+dos(k.M),"recibo del día "+k.dia,k.h||"sin hora",k.tipo,k.modo].join(", ");
function monta({Y,M,dia,h,tipo,modo}){
  const B=Y*12+M, [y,m]=mesDe(B-1), da=Math.min(dia,fin(y,m)), db=Math.min(dia,fin(Y,M));
  const p=modo==="a mano"?{merchant:"OTRO COMERCIO"}:modo==="sin nombre"?{merchant:"ADEUDO RECIBO ACREEDOR"}:modo==="luz"?{category:"luz"}:{};
  const xs=[], pon=(id,date,dd)=>xs.push([fila(id,date,p),dd]);
  if(tipo.startsWith("suyo")) pon("a",madrid(y,m,da,"12:00"),madrid(y,m,da));
  if(h==="23:30") pon("x",madrid(y,m,fin(y,m),h),madrid(y,m,fin(y,m))); else pon("x",madrid(Y,M,1,h),madrid(Y,M,1));
  if(tipo.endsWith("siguiente")) pon("b",madrid(Y,M,db,"12:00"),madrid(Y,M,db));
  const s=estado({fixed:[recibo(dia,modo==="luz"?{category:"luz"}:{})],expenses:xs.map(r=>r[0])});
  if(modo==="extracto"||modo==="sin nombre") s.bankTx=xs.map(([r,dd])=>({id:r.extId,ent:BANCO,date:dd,amount:r.amount,merchant:r.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}));
  return {s,B};
}
// A mano: cada cargo, en el primer mes en que la app deja enlazarlo (el que acaba o el que empieza).
function enlaza(c,s,B,ids,id="r"){
  for(const n of ids) for(const t of [B-1,B]){ const [y,m]=mesDe(t), q=c.linkFixedPayment(s,n,id,y,m,fin(y,m)); if(q!==s){ s=q; break; } }
  return s;
}
const paga=(c,s,t,id="r")=>{ const [y,m]=mesDe(t), e=c.fixedEstadoMes(s,s.fixed.find(f=>f.id===id),y,m,fin(y,m)); return e.paid?String((e.expense||{}).id||(e.proof||{}).expenseId||(e.bankTx||{}).id||(e.proof||{}).key||"?").replace(/^.*ref-/,""):"-"; };
function resuelve(c,k){
  let {s,B}=monta(k); const [Y,M]=mesDe(B); ahora(Y,M,fin(Y,M));
  if(k.modo==="a mano") s=enlaza(c,s,B,s.expenses.map(x=>x.id));
  return paga(c,s,B-1)+"/"+paga(c,s,B);
}
// Solo cruza de mes lo que en España ya es día 1 y en UTC no.
const cruza=k=>k.h==="00:15"||k.h==="01:45"&&k.M===10;
const cerca=k=>{ if(k.modo!=="luz") return k.dia<=5; const [y,m]=mesDe(k.Y*12+k.M-1), n=fin(y,m); return k.dia<=15&&k.dia<n-Math.min(k.dia,n); };
const DEBE={"solo":"-/x","suyo+x":"a/x","x+siguiente":"x/b","suyo+x+siguiente":"a/b"};
const debe=(k,v330)=>cruza(k)&&cerca(k)&&DEBE[k.tipo]||v330;

/* LO GUARDADO POR LA 4.26.330. Cada caso lo prepara ELLA (enlace a mano o prueba automática) y lo lee este código.
   `luego` son los cargos que entran después. `da` = [antes de `luego`, después], con septiembre/octubre. */
const SEP=2026*12+9;
const CASOS={
  "el 30, a mano a septiembre, y octubre aún sin cobro":{fixed:[recibo(30)],xs:[fila("x",madrid(2026,10,1,"00:15"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[fila("b",madrid(2026,10,30,"12:00"))],da:["x/-","x/b"]},
  "el 31, a mano a septiembre":{fixed:[recibo(31)],xs:[fila("x",madrid(2026,10,1,"01:45"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[fila("b",madrid(2026,10,31,"12:00"))],da:["x/-","x/b"]},
  "el 3, a mano a septiembre: el mes guardado manda aunque caiga cerca del nuevo":{sinExtracto:true,fixed:[recibo(3)],xs:[fila("x",madrid(2026,10,1,"00:15"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[fila("b",madrid(2026,10,3,"12:00"))],da:["x/-","x/b"]},
  "el 1, a mano a septiembre porque la 4.26.330 no dejaba otra cosa: es el de octubre":{sinExtracto:true,fixed:[recibo(1)],xs:[fila("x",madrid(2026,10,1,"00:15"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[],da:["-/x","-/x"]},
  "el 30, automático":{fixed:[recibo(30)],xs:[fila("x",madrid(2026,10,1,"00:15"))],luego:[fila("b",madrid(2026,10,30,"12:00"))],da:["x/-","x/b"]},
  "el 1, automático, con su cobro de septiembre":{fixed:[recibo(1)],xs:[fila("a",madrid(2026,9,1,"12:00")),fila("x",madrid(2026,10,1,"00:15"))],luego:[],da:["a/x","a/x"]},
  "el 1, automático, solo el de la noche":{fixed:[recibo(1)],xs:[fila("x",madrid(2026,10,1,"00:15"))],luego:[fila("a",madrid(2026,9,1,"12:00"))],da:["-/x","a/x"]},
  "dos iguales el 30, uno cobrado a su hora y otro de noche":{fixed:[recibo(30,{name:"ALQUILER GARAJE"}),recibo(30,{id:"r2",name:"SEGURO COCHE"})],xs:[fila("a",madrid(2026,9,30,"12:00"),{merchant:"ALQUILER GARAJE"}),fila("x",madrid(2026,10,1,"00:15"),{merchant:"SEGURO COCHE"})],luego:[fila("b",madrid(2026,10,30,"12:00"),{merchant:"ALQUILER GARAJE"}),fila("c",madrid(2026,10,30,"12:10"),{merchant:"SEGURO COCHE"})],da:["a/- x/-","a/b x/c"]},
  "dos iguales el 1, uno a mediodía y otro de noche":{fixed:[recibo(1,{name:"ALQUILER GARAJE"}),recibo(1,{id:"r2",name:"SEGURO COCHE"})],xs:[fila("a",madrid(2026,10,1,"12:00"),{merchant:"ALQUILER GARAJE"}),fila("x",madrid(2026,10,1,"00:15"),{merchant:"SEGURO COCHE"})],luego:[],da:["-/a -/x","-/a -/x"]},
  "dos iguales el 1, los dos de noche":{fixed:[recibo(1,{name:"ALQUILER GARAJE"}),recibo(1,{id:"r2",name:"SEGURO COCHE"})],xs:[fila("a",madrid(2026,10,1,"00:10"),{merchant:"ALQUILER GARAJE"}),fila("x",madrid(2026,10,1,"00:15"),{merchant:"SEGURO COCHE"})],luego:[],da:["-/a -/x","-/a -/x"]},
  "uno del 30 y otro del 1, el mismo cargo no paga los dos":{sinExtracto:true,fixed:[recibo(30),recibo(1,{id:"r2",name:"SEGUNDO EJEMPLO"})],xs:[fila("x",madrid(2026,10,1,"00:15"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[fila("b",madrid(2026,10,1,"12:00"),{merchant:"SEGUNDO EJEMPLO"})],da:["x/- -/-","x/- -/b"]},
};
const bookDe=xs=>xs.map(r=>({id:r.extId,ent:BANCO,date:new Date(Date.parse(r.date)+72e5).toISOString().slice(0,10),amount:r.amount,merchant:r.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}));
const concilia=(c,s)=>{ for(const [m,d] of [[9,30],[10,new Date(reloj.ms).getUTCDate()]]) s=c.reconcileFixedPaymentProofs(s,2026,m,d); return s; };
function guarda(c,k){
  ahora(2026,10,15);
  let s=estado({fixed:k.fixed,expenses:k.xs,bankTx:k.sinExtracto?[]:bookDe(k.xs)});
  for(const [x,f,t] of k.mano||[]){ const [y,m]=mesDe(t), n=c.linkFixedPayment(s,x,f,y,m,fin(y,m)); assert.notEqual(n,s,"la 4.26.330 enlaza"); s=n; }
  return copia(concilia(c,s));
}
const todos=(c,s)=>s.fixed.map(f=>paga(c,s,SEP,f.id)+"/"+paga(c,s,SEP+1,f.id)).join(" ");

/* EL CARGO DEL VECINO (24/12/2026). El recibo del día 1, cobrado el 1/9 y el 1/10 a las 00:15, y otro cargo igual el 10/10 que es
   de OTRO recibo, a veces de otro banco, con su prueba guardada y la fila aún sin `reciboId`: contaba como el de octubre y el
   recibo se quedaba sin pagar los dos meses. `x` y `a` como arriba; `v` es el del vecino. */
const VECINOS=[];
for(const dia of [1,3,30]) for(const previo of [true,false]) for(const caso of ["otro banco, con prueba","mismo banco, con prueba","otro banco, sin prueba","otro banco, enlazado a este"]) for(const igual of [false,true])
  for(const extracto of [false,true]) for(const alReves of ["nada","los recibos","las filas"]) VECINOS.push({dia,previo,caso,igual,extracto,alReves});
const nombreV=k=>["recibo del día "+k.dia,k.previo?"con septiembre cobrado":"sin septiembre",k.caso,k.igual?"los dos recibos se llaman igual":"",k.extracto?"con extracto":"sin extracto","al revés "+k.alReves].filter(Boolean).join(", ");
function resuelveV(c,k){
  ahora(2026,10,15);
  const suBanco=k.caso.startsWith("otro")?"bbva":BANCO, este=k.caso.endsWith("a este"), xs=[fila("x",madrid(2026,10,1,"00:15")),fila("v",madrid(2026,10,10,"12:00"),Object.assign({ent:suBanco},este?{merchant:"OTRO COMERCIO"}:{}))];
  if(k.previo) xs.unshift(fila("a",madrid(2026,9,k.dia===30?30:k.dia,"12:00")));
  const fixed=[recibo(k.dia)]; if(!este) fixed.push(recibo(10,{id:"r2",name:k.igual?"RECIBO EJEMPLO":"SEGUNDO EJEMPLO",account:suBanco}));
  let s=estado({accounts:[{id:"rv",ent:BANCO,role:"fijos",value:5000},{id:"bb",ent:"bbva",role:"fijos",value:5000}],fixed,expenses:xs});
  if(!k.caso.endsWith("sin prueba")){
    // La prueba la guarda cada versión con sus funciones y con el cargo del vecino solo; los demás y el extracto llegan después.
    const solo=Object.assign({},s,{expenses:s.expenses.filter(e=>e.id==="v")}), n=c.linkFixedPayment(solo,"v",este?"r":"r2",2026,10,15); assert.notEqual(n,solo,nombreV(k)+": no enlaza");
    s=copia(Object.assign({},n,{expenses:s.expenses.map(e=>e.id==="v"?n.expenses[0]:e)}));
    if(!este) s.expenses.forEach(e=>{ if(e.id==="v") delete e.reciboId; });
  }
  if(k.extracto) s.bankTx=s.expenses.map(e=>Object.assign(bookDe([e])[0],{ent:e.ent}));
  if(k.alReves==="los recibos") s.fixed.reverse(); if(k.alReves==="las filas"){ s.expenses.reverse(); s.bankTx.reverse(); }
  return paga(c,s,SEP)+"/"+paga(c,s,SEP+1);
}
/* VARIOS CARGOS POR MEDIO (24/12/2026): lo que salió buscando al azar. Septiembre/octubre/noviembre de cada recibo, vistos el 20/11. */
const LUZ={category:"luz"}, noche10=(id,h,p)=>fila(id,madrid(2026,10,1,h),p);
const SUELTOS={
  "dos del mismo recibo la misma madrugada, con extracto: antes se preguntaban el uno por el otro sin fin":{extracto:true,fixed:[recibo(1)],xs:[noche10("x","00:15"),noche10("z","00:25")],da:["-/-/-"]},
  "dos recibos que se llaman igual, los dos de noche":{extracto:true,fixed:[recibo(1),recibo(1,{id:"r2"})],xs:[noche10("x","00:15"),noche10("z","00:25")],da:["-/-/-","-/-/-"]},
  "la luz del 1 que se adelanta al 30 paga noviembre, no octubre también":{fixed:[recibo(1,LUZ)],xs:[fila("a",madrid(2026,9,1,"12:00"),LUZ),noche10("x","00:15",LUZ),fila("v",madrid(2026,10,30,"12:00"),LUZ)],da:["a/x/v"]},
  "el del 30 a mediodía y el de esa noche, un recibo del 1":{fixed:[recibo(1)],xs:[fila("a",madrid(2026,9,30,"12:00")),noche10("x","00:15")],da:["a/x/-"]},
  "lleva el nombre de un recibo de otro banco y el importe de este: solo paga uno":{extracto:true,fixed:[recibo(1,{account:"bbva",name:"SEGUNDO CASO"}),recibo(1,{id:"r2"})],
    xs:[noche10("x","00:15",{ent:"bbva"}),fila("b",madrid(2026,10,1,"12:00"),{ent:"bbva",merchant:"SEGUNDO CASO"})],da:["-/b/-","-/x/-"]},
};
function resuelveS(c,k){
  ahora(2026,11,20);
  const s=estado({accounts:[{id:"rv",ent:BANCO,role:"fijos",value:5000},{id:"bb",ent:"bbva",role:"fijos",value:5000}],fixed:k.fixed,expenses:k.xs,bankTx:k.extracto?k.xs.map(e=>Object.assign(bookDe([e])[0],{ent:e.ent})):[]});
  return s.fixed.map(f=>[SEP,SEP+1,SEP+2].map(t=>paga(c,s,t,f.id)).join("/"));
}
const abre=(dic,txt)=>[...txt].map(ch=>dic[parseInt(ch,36)]);
/* ¿`r` deja sin pagar un mes que `v` daba por pagado? Pasar el cargo de la noche de septiembre a octubre no cuenta en un recibo de
   primeros de mes: es justo el arreglo. */
const peor=(r,v,delDia1)=>{ const [a,b]=r.split("/"), [va,vb]=v.split("/"); return va!=="-"&&a==="-"&&!(delDia1&&va==="x"&&b==="x")||vb!=="-"&&b==="-"; };

if(modo==="--congela"){
  const c=carga(), c50=carga([],arbol(primera)), dic=[], saca=(lista,f)=>lista.map(k=>{ const r=f(k); if(!dic.includes(r)) dic.push(r); return dic.indexOf(r).toString(36); }).join("");
  const v=saca(REJILLA,k=>resuelve(c,k)), primero=saca(REJILLA,k=>resuelve(c50,k)), vecinos=saca(VECINOS,k=>resuelveV(c,k)), vecinosPrimero=saca(VECINOS,k=>resuelveV(c50,k));
  const guardado={}; for(const n in CASOS) guardado[n]=guarda(c,CASOS[n]);
  fs.writeFileSync(FIX,JSON.stringify({version:"4.26.330",valores:dic,rejilla:v,vecinos,primero:{sha:"50cbe24fd",rejilla:primero,vecinos:vecinosPrimero},guardado},null,1)+"\n"); process.exit(0);
}

const F=JSON.parse(fs.readFileSync(FIX,"utf8"));
// Los fallos de un código: la rejilla y lo guardado. Vacío = igual o mejor que la 4.26.330 en todo.
// A los mutantes les basta con el primero: recorrerlo entero diez veces son 740 MB y veinte segundos.
const BASTA=Symbol();
function fallos(c,uno){ const out=[]; try{ mira(c,(n,t)=>{ out.push(n+": "+t); if(uno) throw BASTA; }); }catch(e){ if(e!==BASTA) throw e; } return out; }
function mira(c,mal){
  const r330=abre(F.valores,F.rejilla), r50=abre(F.valores,F.primero.rejilla), v330s=abre(F.valores,F.vecinos), v50=abre(F.valores,F.primero.vecinos);
  VECINOS.forEach((k,i)=>{
    const r=resuelveV(c,k), [a,b]=r.split("/"), ajeno=k.caso.endsWith("con prueba");
    if(peor(r,v330s[i],k.dia<=5)) mal(nombreV(k),r+", peor que la 4.26.330: "+v330s[i]);
    if(k.dia<=5&&peor(r,v50[i])) mal(nombreV(k),r+", peor que 50cbe24fd: "+v50[i]);
    if(a!=="-"&&a===b||ajeno&&(a==="v"||b==="v")) mal(nombreV(k),r+": un cargo paga dos veces, o el del vecino paga este");
    // Con la prueba del vecino por medio, el del día 1 da lo mismo que si ese cargo no existiera.
    if(ajeno&&!k.igual&&k.dia<=5&&r!==(k.previo?"a/x":"-/x")) mal(nombreV(k),r+", debe dar "+(k.previo?"a/x":"-/x"));
    if(k.caso.endsWith("a este")&&b!=="v") mal(nombreV(k),r+": no respeta el cambio de banco hecho a mano");
  });
  for(const n in SUELTOS){ let r; try{ r=resuelveS(c,SUELTOS[n]).join(" "); }catch(e){ r=e.message; } if(r!==SUELTOS[n].da.join(" ")) mal(n,r+", debe dar "+SUELTOS[n].da.join(" ")); }
  REJILLA.forEach((k,i)=>{
    const v330=r330[i], r=resuelve(c,k), q=debe(k,v330), [a,b]=r.split("/");
    if(cruza(k)&&cerca(k)&&peor(r,r50[i])) mal(nombre(k),r+", peor que 50cbe24fd: "+r50[i]);
    if(r!==q) mal(nombre(k),r+", debe dar "+q+" (la 4.26.330: "+v330+")");
    if(a!=="-"&&a===b&&r!==v330) mal(nombre(k),"el mismo cargo paga dos meses");
  });
  for(const n in CASOS){
    const k=CASOS[n], s=copia(F.guardado[n]), antes=JSON.stringify(s); ahora(2026,10,15);
    if(todos(c,s)!==k.da[0]) mal(n,todos(c,s)+", debe dar "+k.da[0]);
    if(JSON.stringify(s)!==antes) mal(n,"leer ha escrito en lo guardado");
    // Y la ficha del gasto habla del mismo mes que el recibo, que es por donde se quita el enlace.
    for(const [x,f] of k.mano||[]){ const r=s.fixed.find(q=>q.id===f), t=k.da[0].startsWith("x/")?9:10; if(c.fixedMesCargo&&c.fixedMesCargo(s,r,s.expenses.find(q=>q.id===x),new Date(reloj.ms)).m!==t) mal(n,"la ficha no dice el mes "+t); }
    // Recargar: se concilia una y otra vez y, desde la primera, no se reescribe nada ni cambia lo que dice.
    const uno=concilia(c,s), dosv=concilia(c,copia(uno));
    if(JSON.stringify(uno)!==JSON.stringify(dosv)) mal(n,"cada recarga reescribe");
    if(todos(c,uno)!==k.da[0]) mal(n,"tras recargar "+todos(c,uno)+", debe dar "+k.da[0]);
    for(const [x,f,t] of k.mano||[]) if(JSON.stringify(uno.fixed.find(r=>r.id===f).paymentProofs[t])!==JSON.stringify(s.fixed.find(r=>r.id===f).paymentProofs[t])) mal(n,"mueve o cambia el enlace hecho a mano");
    ahora(2026,10,31);
    const l=Object.assign({},uno,{expenses:uno.expenses.concat(copia(k.luego)),bankTx:k.sinExtracto?[]:uno.bankTx.concat(bookDe(k.luego))}), fin2=concilia(c,l);
    if(todos(c,l)!==k.da[1]||todos(c,fin2)!==k.da[1]) mal(n,"con el cobro siguiente "+todos(c,l)+" y "+todos(c,fin2)+", debe dar "+k.da[1]);
  }
}
/* Lo que suma «por pagar» en Recibos, que es la cifra que se mira para decidir. */
function porPagar(c,dia,xs,d,mano){
  ahora(2026,10,d); let s=estado({fixed:[recibo(dia)],expenses:xs});
  if(mano) s=c.linkFixedPayment(s,"x","r",2026,9,30);
  return [c.planChargesMonth(s,9,2026,30).pendingBillsTotal,c.planChargesMonth(s,10,2026,d).pendingBillsTotal];
}
const x=p=>fila("x",madrid(2026,10,1,"00:15"),p), a=fila("a",madrid(2026,9,1,"12:00")), b=fila("b",madrid(2026,10,30,"12:00"));

const c=carga();
test("ningún caso queda peor que en la 4.26.330 ("+REJILLA.length+" de rejilla, "+VECINOS.length+" con un vecino y "+Object.keys(CASOS).length+" guardados por ella)",()=>{ const f=fallos(c); assert.equal(f.length,0,f.length+" fallos\n"+f.slice(0,12).join("\n")); });
test("«por pagar» del recibo del 30 y del día 1",()=>{
  assert.deepEqual(porPagar(c,30,[x({merchant:"OTRO COMERCIO"})],15,true),[0,650],"a mano a septiembre: octubre sigue pendiente");
  assert.deepEqual(porPagar(c,30,[x()],15),[0,650],"automático: igual");
  assert.deepEqual(porPagar(c,30,[x(),b],31),[0,0],"con el cobro de octubre no falta nada");
  assert.deepEqual(porPagar(c,1,[a,x()],15),[0,0],"el del día 1 sigue arreglado");
});
test("quitar el enlace y volver a ponerlo lo deja en su mes",()=>{
  for(const [dia,t] of [[30,SEP],[1,SEP+1]]){
    ahora(2026,10,15); const s0=estado({fixed:[recibo(dia)],expenses:[x({merchant:"OTRO COMERCIO"})]}), [y,m]=mesDe(t), [oy,om]=mesDe(t===SEP?SEP+1:SEP);
    assert.equal(c.linkFixedPayment(s0,"x","r",oy,om,om===9?30:15),s0,"en el mes que no paga no se enlaza");
    const s1=c.linkFixedPayment(s0,"x","r",y,m,m===9?30:15); assert.deepEqual(Object.keys(s1.fixed[0].paymentProofs),[String(t)]);
    const s2=c.linkFixedPayment(s1,"x",null,y,m,m===9?30:15); assert.deepEqual(Object.keys(s2.fixed[0].paymentProofs),[]); assert.equal(todos(c,s2),"-/-");
    // La ficha del gasto quita sin decir de qué recibo es: llega con el mes del día del cargo y lo encuentra igual.
    assert.deepEqual(Object.keys(c.linkFixedPayment(s1,"x",null,2026,10,15).fixed[0].paymentProofs),[]);
    const s3=c.linkFixedPayment(s2,"x","r",y,m,m===9?30:15); assert.deepEqual(copia(s3),copia(s1));
  }
});
test("el gasto dice que paga el mismo mes que su recibo",()=>{
  ahora(2026,10,15);
  for(const [dia,m] of [[30,9],[1,10]]){ const s=estado({fixed:[recibo(dia)],expenses:[x()]}); assert.equal(c.fixedMesCargo(s,s.fixed[0],s.expenses[0],new Date(reloj.ms)).m,m); assert.equal(c.fixedEstadoMes(s,s.fixed[0],2026,m,m===9?30:15).expense.id,"x"); }
});
/* LO ELEGIDO A MANO MANDA. El de la noche entró en octubre y ella elige otro para octubre: manda el que elige, por identidad, y el de
   la noche paga septiembre si le hace falta. Con cualquier otro cargo por medio sigue haciendo falta quitar antes el enlace. */
const OTRO={merchant:"OTRO COMERCIO"}, DIARIO={accounts:[{id:"rv",ent:BANCO,role:"ambos",value:5000,bankUid:"u"}],settings:{expenseBanks:[BANCO]}};
function cedeMal(c){
  const mal=[], dice=(n,r,q)=>{ if(JSON.stringify(r)!==JSON.stringify(q)) mal.push(n+": "+JSON.stringify(r)+", debe dar "+JSON.stringify(q)); };
  const une=(s,id,mes,exp)=>{ const h=mes===9?30:31, q=c.linkFixedPayment(s,id,"r",2026,mes,h,exp); return q===s?null:c.marcarCargosEnlazados(q,2026,mes,h,id,s).state; };
  const marcas=s=>s.expenses.map(e=>e.id+(e.reciboId?"+":"-")).join(" "), b3=p=>fila("b",madrid(2026,10,3,"12:00"),p), a3=fila("a",madrid(2026,9,3,"12:00"),OTRO);
  ahora(2026,10,31);
  const base=xs=>estado(Object.assign({fixed:[recibo(3)],expenses:xs},copia(DIARIO)));
  // El de la noche, enlazado por ella.
  const s1=une(base([x(OTRO),b3(OTRO)]),"x",10), s2=une(s1,"b",10);
  dice("el elegido paga octubre y el de la noche, septiembre",[todos(c,s1),s2&&todos(c,s2),s2&&marcas(s2)],["-/x","x/b","x+ b+"]);
  dice("el saldo que se ve no se mueve",s2&&s2.accounts.map((q,i)=>+(c.saldoCuentaMostrada(q,c.insumosSaldoGasto(s2))-c.saldoCuentaMostrada(s1.accounts[i],c.insumosSaldoGasto(s1))).toFixed(2)),[0]);
  // El de la noche, por su nombre: nadie lo enlazó, y vuelve solo a septiembre.
  const s3=une(base([x(),b3(OTRO)]),"b",10); dice("aunque el de la noche entrara por su nombre",s3&&todos(c,s3),"x/b");
  // Septiembre ya tiene el suyo: el de la noche queda suelto y sin su marca, que es lo que sube a la nube.
  const s4=une(une(base([a3,x(OTRO),b3(OTRO)]),"a",9),"x",10), s5=une(s4,"b",10);
  dice("con septiembre pagado queda suelto",[s5&&todos(c,s5),s5&&marcas(s5),s5&&c.filasSinMarca(s4,s5).map(e=>e.id)],["a/b","a+ x- b+",["x"]]);
  // El diálogo sustituye al que enseñó, no a otro que haya llegado mientras estaba abierto.
  const f=s1.fixed[0], exp=p=>Object.assign({identity:c.fixedPaymentIdentity(BANCO,s1.expenses[1]),model:c.fixedPaymentModel(f,10),paidYm:f.paidYm,paidDay:f.paidDay},p), ve=c.fixedPaymentCedeUI(s1,s1.expenses[1],f,2026,10,31);
  dice("se dice a quién sustituye",ve&&ve.x.id,"x");
  dice("sin haberlo dicho, no se sustituye",[une(s1,"b",10,exp()),une(s1,"b",10,exp({cede:"otro"}))],[null,null]);
  dice("dicho, sí",(q=>q&&todos(c,q))(une(s1,"b",10,exp({cede:ve&&ve.identity}))),"x/b");
  // Un cargo de día no cede: hay que quitar antes su enlace.
  const s6=une(base([b3(OTRO),fila("z",madrid(2026,10,5,"12:00"),OTRO)]),"b",10); dice("uno de día no cede",[une(s6,"z",10),c.fixedPaymentCedeUI(s6,s6.expenses[1],s6.fixed[0],2026,10,31)],[null,null]);
  return mal;
}
test("lo elegido a mano manda sobre el cargo de la noche",()=>{ assert.deepEqual(cedeMal(c),[]); });
if(!otra) for(const [n,cambios] of Object.entries({
  "no cede el sitio":[["cede=fixedPaymentEvidence(st)?fixedPaymentCede(s,e,x,y,m,st):null","cede=null"]],
  "cede cualquiera":[["||!fixedPaymentNoche(q.date)||",'||']],
  "no mira lo que decía el diálogo":[["(!cede||expected&&expected.cede!==cede.identity)","!cede"]],
  "el de la noche no vuelve a su mes":[["  if(cede.mano){","  if(false){"]],
  "se queda la marca del que sobra":[["suelto=otra===con&&desmarcarCargoEnlazado(","suelto=false&&desmarcarCargoEnlazado("]],
})) test("mutante: "+n,()=>{ assert.ok(cedeMal(carga(cambios)).length>0,"sobrevive"); });
/* EL CONTABILIZADO SIN REFERENCIA (26/12/2026). La fila que estaba pendiente lleva una fabricada (`sinref:`): vale como no llevar
   ninguna. Si contara como del banco, su propio apunte parecería OTRO cobro del recibo y el de la noche del 1 pagaba dos meses. */
const sinRefMal=c=>{
  const mal=[];
  for(const k of REJILLA) if(["extracto","sin nombre","luz"].includes(k.modo)){
    const [Y,M]=mesDe(k.Y*12+k.M); ahora(Y,M,fin(Y,M));
    const [con,sin]=[true,false].map(fabricada=>{
      const {s,B}=monta(k); s.bankTx.forEach(t=>{ delete t.id; });
      s.expenses.forEach(e=>{ if(fabricada) Object.assign(e,{obPendingRef:e.extId,extId:"sinref:"+e.extId}); else delete e.extId; });
      return [B-1,B].map(t=>{ const [y,m]=mesDe(t), e=c.fixedEstadoMes(s,s.fixed[0],y,m,fin(y,m)); return e.paid?(e.expense||{}).id||"extracto":"-"; }).join("/");
    });
    if(con!==sin) mal.push(nombre(k)+": "+con+" y sin referencia "+sin);
  }
  return mal;
};
test("la referencia fabricada de un contabilizado sin ella paga los mismos meses que no llevar ninguna",()=>{ assert.deepEqual(sinRefMal(c),[]); });
if(!otra) test("mutante: la fabricada cuenta como del banco",()=>{ assert.ok(sinRefMal(carga([["(!x.extId||obRefFabricada(x.extId))&&expenseBankOf(x)===bank","!x.extId&&expenseBankOf(x)===bank"]])).length>0,"sobrevive"); });
// Cada mutante tiene que tumbar algo: si no, la rejilla no vigila esa regla.
if(!otra) for(const [n,cambios] of Object.entries({
  "todo en el día de Madrid, como el primer arreglo":[["  if(!e||!fixedPaymentNoche(x.date)) return ds;","  return ds;"]],
  "todo en el día del texto, como la 4.26.330":[["  if(!e||!fixedPaymentNoche(x.date)) return ds;","  if(e) return String(x.date).slice(0,10);"]],
  "no mira si el mes nuevo ya tiene su cargo":[["  return fixedPaymentPropio(s,e,Y,M,x)||","  return "]],
  "cuenta el cargo del vecino":[["  if(x.reciboId&&x.reciboId!==e.id) return true;","  return !!x.reciboId&&x.reciboId!==e.id;"]],
  "el de la noche que sobra empata con los suyos":[["&&!fixedPaymentSobra(s,e,p[1])",""]],
  "la luz adelantada paga dos meses":[["&&r!==adelanto&&","&&"]],
  "no mira de quién es el nombre":[["  if(otro) return fixedPaymentDia(s,otro,x);",""]],
  "dos con el mismo día del banco siempre empatan":[["return r===x||fixedPaymentDia(s,e,r).slice(0,7)===fixedPaymentDia(s,e,x).slice(0,7);","return true;"]],
  "no respeta el mes guardado":[["    if(k!=null) suyo=k===ym||fixedPaymentCorrida(s,f,k)?ds:utc;","    if(false) suyo=ds;"]],
})) test("mutante: "+n,()=>{ assert.ok(fallos(carga(cambios),true).length>0,"sobrevive"); });
