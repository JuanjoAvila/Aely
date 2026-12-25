// Un recibo se lee mes a mes EXACTAMENTE como en la 4.26.330 (24/12/2026): pagado, importe y con qué cargo, también el de la
// madrugada del día 1, lo enlazado a mano y las pruebas que ella dejó guardadas. Aquí no se mejora nada a propósito: el arreglo del
// día 1 movía de mes pagos ya guardados y se queda en la beta hasta que esté cerrado. Lo que da la 4.26.330 con sus funciones
// reales está congelado en fixtures/mes-como-la-330.json. Datos inventados.
//   node tests/mes-como-la-330.test.mjs <330> --congela   vuelve a sacar el fixture, con el árbol de la 4.26.330
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

process.env.TZ="Europe/Madrid";
const [otra,modo]=process.argv.slice(2), RAIZ=otra?pathToFileURL(otra.replace(/[\\/]$/,"")+"/"):new URL("../",import.meta.url);
const FIX=new URL("./fixtures/mes-como-la-330.json",import.meta.url);
const reloj={ms:0}, copia=x=>JSON.parse(JSON.stringify(x)), dos=n=>String(n).padStart(2,"0");
// Cada árbol con su cargador: el de otra versión busca sus trozos en su sitio.
const { loadPureLogic }=await import(new URL("scripts/load-pure-logic.mjs",RAIZ));
function carga(cambios=[]){
  const read=f=>fs.readFileSync(new URL(f,RAIZ),"utf8").replaceAll("\r\n","\n"), order=JSON.parse(read("src/build-order.json"));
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

/* LO GUARDADO POR LA 4.26.330: enlace a mano o prueba automática. `luego` son los cargos que entran después. */
const SEP=2026*12+9;
const CASOS={
  "el 30, a mano a septiembre, y octubre aún sin cobro":{fixed:[recibo(30)],xs:[fila("x",madrid(2026,10,1,"00:15"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[fila("b",madrid(2026,10,30,"12:00"))]},
  "el 31, a mano a septiembre":{fixed:[recibo(31)],xs:[fila("x",madrid(2026,10,1,"01:45"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[fila("b",madrid(2026,10,31,"12:00"))]},
  "el 3, a mano a septiembre":{sinExtracto:true,fixed:[recibo(3)],xs:[fila("x",madrid(2026,10,1,"00:15"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[fila("b",madrid(2026,10,3,"12:00"))]},
  "el 1, a mano a septiembre":{sinExtracto:true,fixed:[recibo(1)],xs:[fila("x",madrid(2026,10,1,"00:15"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[]},
  "el 30, automático":{fixed:[recibo(30)],xs:[fila("x",madrid(2026,10,1,"00:15"))],luego:[fila("b",madrid(2026,10,30,"12:00"))]},
  "el 1, automático, con su cobro de septiembre":{fixed:[recibo(1)],xs:[fila("a",madrid(2026,9,1,"12:00")),fila("x",madrid(2026,10,1,"00:15"))],luego:[]},
  "el 1, automático, solo el de la noche":{fixed:[recibo(1)],xs:[fila("x",madrid(2026,10,1,"00:15"))],luego:[fila("a",madrid(2026,9,1,"12:00"))]},
  "dos iguales el 30, uno cobrado a su hora y otro de noche":{fixed:[recibo(30,{name:"ALQUILER GARAJE"}),recibo(30,{id:"r2",name:"SEGURO COCHE"})],xs:[fila("a",madrid(2026,9,30,"12:00"),{merchant:"ALQUILER GARAJE"}),fila("x",madrid(2026,10,1,"00:15"),{merchant:"SEGURO COCHE"})],luego:[fila("b",madrid(2026,10,30,"12:00"),{merchant:"ALQUILER GARAJE"}),fila("c",madrid(2026,10,30,"12:10"),{merchant:"SEGURO COCHE"})]},
  "dos iguales el 1, uno a mediodía y otro de noche":{fixed:[recibo(1,{name:"ALQUILER GARAJE"}),recibo(1,{id:"r2",name:"SEGURO COCHE"})],xs:[fila("a",madrid(2026,10,1,"12:00"),{merchant:"ALQUILER GARAJE"}),fila("x",madrid(2026,10,1,"00:15"),{merchant:"SEGURO COCHE"})],luego:[]},
  "dos iguales el 1, los dos de noche":{fixed:[recibo(1,{name:"ALQUILER GARAJE"}),recibo(1,{id:"r2",name:"SEGURO COCHE"})],xs:[fila("a",madrid(2026,10,1,"00:10"),{merchant:"ALQUILER GARAJE"}),fila("x",madrid(2026,10,1,"00:15"),{merchant:"SEGURO COCHE"})],luego:[]},
  "uno del 30 y otro del 1, el mismo cargo no paga los dos":{sinExtracto:true,fixed:[recibo(30),recibo(1,{id:"r2",name:"SEGUNDO EJEMPLO"})],xs:[fila("x",madrid(2026,10,1,"00:15"),{merchant:"OTRO COMERCIO"})],mano:[["x","r",SEP]],luego:[fila("b",madrid(2026,10,1,"12:00"),{merchant:"SEGUNDO EJEMPLO"})]},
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

/* EL CARGO DEL VECINO: otro cargo igual el 10/10 que es de OTRO recibo, a veces de otro banco, con su prueba guardada y la fila aún sin
   `reciboId`. `x` es el de la noche del 1; `a`, el de septiembre; `v`, el del vecino. */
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
/* VARIOS CARGOS POR MEDIO. Septiembre/octubre/noviembre de cada recibo, vistos el 20/11. */
const LUZ={category:"luz"}, noche10=(id,h,p)=>fila(id,madrid(2026,10,1,h),p);
const SUELTOS={
  "dos del mismo recibo la misma madrugada, con extracto":{extracto:true,fixed:[recibo(1)],xs:[noche10("x","00:15"),noche10("z","00:25")]},
  "dos recibos que se llaman igual, los dos de noche":{extracto:true,fixed:[recibo(1),recibo(1,{id:"r2"})],xs:[noche10("x","00:15"),noche10("z","00:25")]},
  "la luz del 1 que se adelanta al 30 paga noviembre, no octubre también":{fixed:[recibo(1,LUZ)],xs:[fila("a",madrid(2026,9,1,"12:00"),LUZ),noche10("x","00:15",LUZ),fila("v",madrid(2026,10,30,"12:00"),LUZ)]},
  "el del 30 a mediodía y el de esa noche, un recibo del 1":{fixed:[recibo(1)],xs:[fila("a",madrid(2026,9,30,"12:00")),noche10("x","00:15")]},
  "lleva el nombre de un recibo de otro banco y el importe de este: solo paga uno":{extracto:true,fixed:[recibo(1,{account:"bbva",name:"SEGUNDO CASO"}),recibo(1,{id:"r2"})],
    xs:[noche10("x","00:15",{ent:"bbva"}),fila("b",madrid(2026,10,1,"12:00"),{ent:"bbva",merchant:"SEGUNDO CASO"})]},
};
function resuelveS(c,k){
  ahora(2026,11,20);
  const s=estado({accounts:[{id:"rv",ent:BANCO,role:"fijos",value:5000},{id:"bb",ent:"bbva",role:"fijos",value:5000}],fixed:k.fixed,expenses:k.xs,bankTx:k.extracto?k.xs.map(e=>Object.assign(bookDe([e])[0],{ent:e.ent})):[]});
  return s.fixed.map(f=>[SEP,SEP+1,SEP+2].map(t=>paga(c,s,t,f.id)).join("/"));
}
const resuelveG=(c,k,g)=>{
  const s=copia(g); ahora(2026,10,15); const lee=todos(c,s), uno=concilia(c,s); ahora(2026,10,31);
  const l=Object.assign({},uno,{expenses:uno.expenses.concat(copia(k.luego)),bankTx:k.sinExtracto?[]:uno.bankTx.concat(bookDe(k.luego))});
  return [lee,JSON.stringify(uno.fixed),todos(c,l),JSON.stringify(concilia(c,l).fixed)];
};
if(modo==="--congela"){
  const c=carga(), dic=[], saca=(lista,f)=>lista.map(k=>{ const r=f(k); if(!dic.includes(r)) dic.push(r); return dic.indexOf(r).toString(36); }).join("");
  const rejilla=saca(REJILLA,k=>resuelve(c,k)), vecinos=saca(VECINOS,k=>resuelveV(c,k)), sueltos={}, guardado={};
  for(const n in SUELTOS) sueltos[n]=resuelveS(c,SUELTOS[n]);
  for(const n in CASOS){ const s=guarda(c,CASOS[n]); guardado[n]={s,da:resuelveG(c,CASOS[n],s)}; }
  assert.ok(dic.length<36,"un carácter por caso");
  fs.writeFileSync(FIX,JSON.stringify({version:"4.26.330",valores:dic,rejilla,vecinos,sueltos,guardado},null,1)+"\n"); process.exit(0);
}
const F=JSON.parse(fs.readFileSync(FIX,"utf8")), da=(l,i)=>F.valores[parseInt(l[i],36)];
function distintos(c){
  const out=[], mira=(n,r,v)=>{ if(JSON.stringify(r)!==JSON.stringify(v)) out.push(n+": "+JSON.stringify(r)+", la 4.26.330: "+JSON.stringify(v)); };
  assert.equal(F.rejilla.length,REJILLA.length); assert.equal(F.vecinos.length,VECINOS.length);
  REJILLA.forEach((k,i)=>mira(nombre(k),resuelve(c,k),da(F.rejilla,i)));
  VECINOS.forEach((k,i)=>mira(nombreV(k),resuelveV(c,k),da(F.vecinos,i)));
  for(const n in SUELTOS) mira(n,resuelveS(c,SUELTOS[n]),F.sueltos[n]);
  for(const n in CASOS) mira(n,resuelveG(c,CASOS[n],F.guardado[n].s),F.guardado[n].da);
  return out;
}
test("los recibos se leen como en la 4.26.330 ("+REJILLA.length+" de rejilla, "+VECINOS.length+" con un vecino, "+Object.keys(SUELTOS).length+" sueltos y "+Object.keys(CASOS).length+" guardados por ella)",()=>{
  const f=distintos(carga()); assert.equal(f.length,0,f.length+" distintos\n"+f.slice(0,12).join("\n"));
});
if(!otra) test("mutante: el cargo por su día de Madrid se nota",()=>{
  // El primer arreglo del día 1 en una línea: el recibo del 30 cobrado de madrugada cambia de mes.
  const de="function fixedPaymentDate(date,y,m,today){", a=de+" date=/T/.test(String(date))?new Date(Date.parse(date)+72e5).toISOString().slice(0,10):date;";
  assert.ok(distintos(carga([[de,a]])).length>0,"sobrevive");
});
