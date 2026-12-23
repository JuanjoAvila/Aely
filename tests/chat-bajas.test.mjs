// «Ver cuáles han subido» (chat de la ardilla, 24/12/2026): quién ha subido, qué se vigila y cuándo se avisa.
// Decir que ha subido algo que no, callar un cobro o avisar dos veces es lo que aquí no puede pasar.
// Datos inventados; hoy es el 26/9/2026.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const order=JSON.parse(read("src/build-order.json"));
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>read("src/modules/"+f)).join("\n")));
["calendario-logica.js","chat-bajas.js"].forEach(f=>vm.runInNewContext(read("src/lazy/"+f),c));
const AHORA=new Date("2026-09-26T12:00:00+02:00").getTime();
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };

let n=0;
const fila=(merchant,date,amount,p)=>Object.assign({id:"x"+(++n),date,amount,merchant,category:"suscripciones",source:"ob",ent:"revolut",obAcc:"ES01",status:"BOOK"},p);
// Un cobro al mes: `precios` desde el mes `m0` (13 = enero de 2027).
const serie=(merchant,dia,m0,precios,p)=>precios.map((x,i)=>{ const m=m0+i, y=2026+Math.floor((m-1)/12); return fila(merchant,`${y}-${String((m-1+120)%12+1).padStart(2,"0")}-${String(dia).padStart(2,"0")}`,x,typeof p==="function"?p(x):p); });
const estado=(expenses,p)=>Object.assign({accounts:[{id:"rv",ent:"revolut",role:"diario",value:300}],fixed:[],bankTx:[],debts:[],oneoffs:[],flows:[],goals:[],expenses},p);
const modelo=s=>c.csModelo(s,c.detectSubscriptions(s.expenses),AHORA);
const suben=s=>JSON.parse(JSON.stringify(c.cbSubidas(modelo(s),s.subsVigila).map(x=>[x.nombre,x.de,x.a,x.desde%12+1,x.mas])));
const CINE=()=>serie("Cine en casa",5,0,[9.99,9.99,9.99,13.99,13.99,13.99,13.99,13.99,13.99,13.99]);

test("ha subido: precio de antes, de ahora y desde qué mes, también si la subida es pequeña",()=>{
  assert.deepEqual(suben(estado(CINE())),[["Cine en casa",9.99,13.99,3,400]]);
  assert.deepEqual(suben(estado(serie("Musica Alfa",9,2,[10.99,10.99,10.99,10.99,11.99,11.99,11.99,11.99]))),[["Musica Alfa",10.99,11.99,6,100]]);
});
test("un cobro doble, una prorrata, un cambio de divisa, una devolución o una bajada no son una subida",()=>{
  const sube=l=>suben(estado(l));
  const plana=()=>serie("Cine en casa",5,1,Array(9).fill(9.99));
  assert.deepEqual(sube(plana().concat(fila("Cine en casa","2026-08-05",9.99))),[]);          // doble, dos filas
  assert.deepEqual(sube(serie("Cine en casa",5,1,[9.99,9.99,9.99,9.99,9.99,9.99,9.99,9.99,19.98])),[]); // doble, una fila
  assert.deepEqual(sube(plana().slice(0,8).concat(fila("Cine en casa","2026-09-05",10.45),fila("Cine en casa","2026-09-06",10.45))),[]); // doble y prorrateado
  assert.deepEqual(sube(serie("Cine en casa",5,1,[4.2,9.99,9.99,9.99,9.99,9.99,9.99,9.99,9.99])),[]);   // prorrata al entrar
  assert.deepEqual(sube(serie("Cine en casa",5,1,[9.99,9.99,9.99,9.99,9.99,9.99,9.99,9.99,10.45])),[]); // uno solo
  // En dólares: los céntimos bailan; aunque dos meses coincidan, en su moneda cuesta lo mismo.
  const usd=x=>({origCur:"USD",origAmount:-10});
  assert.deepEqual(sube(serie("Nube",5,1,[9.1,9.22,9.31,9.18,9.4,9.27,9.35,9.44,9.5],usd)),[]);
  assert.deepEqual(sube(serie("Nube",5,1,[9.1,9.1,9.1,9.4,9.4,9.4,9.4,9.4,9.4],usd)),[]);
  // Pasa de cobrar en dólares a cobrar en euros.
  assert.deepEqual(sube(serie("Nube",5,1,[9.1,9.1,9.1,9.1,9.9,9.9,9.9,9.9,9.9],x=>x===9.1?usd():undefined)),[]);
  assert.deepEqual(sube(plana().concat(fila("Cine en casa","2026-08-07",-9.99))),[]);         // devolución
  assert.deepEqual(sube(serie("Cine en casa",5,1,[13.99,13.99,13.99,9.99,9.99,9.99,9.99,9.99,9.99])),[]);
});
// El calendario ya aparta los cobros sueltos de una serie; en las que están en Recibos entran todos, y lo mira `cbNiveles`.
test("en Recibos: con un solo cobro nuevo, o dos el mismo mes, no se dice; al segundo mes, sí",()=>{
  const sube=(...f)=>{
    const filas=serie("Cine en casa",5,3,[9.99,9.99,9.99,9.99,9.99]).concat(f).map(e=>({ms:c.dateMs(e.date),amount:e.amount,e}));
    return c.cbSubidas({hoy:{y:2026,m:9,d:26,ym:c.csYm(2026,9)},items:[{key:"f:r1",nombre:"Cine en casa",fijo:{id:"r1"},per:"mes",filas,mkeys:["cine en casa"]}]},[]).length;
  }, f=(date,x)=>fila("Cine en casa",date,x);
  assert.equal(sube(f("2026-08-05",10.99)),0);
  assert.equal(sube(f("2026-08-05",10.99),f("2026-08-09",10.99)),0);
  assert.equal(sube(f("2026-08-05",10.99),f("2026-09-05",10.99)),1);
});
test("solo las de ahora: ni las dejadas, ni las que ya no cobran, ni una subida de hace más de un año, ni la que ya vigilo",()=>{
  assert.deepEqual(suben(estado(CINE().slice(0,6))),[]);
  const s=estado(CINE()), it=modelo(s).items[0];
  assert.deepEqual(suben(Object.assign({},s,{subsBaja:{[it.key]:it.serie.lastMs}})),[]);
  assert.deepEqual(suben(estado(serie("Cine en casa",5,-8,[9.99,9.99,9.99].concat(Array(15).fill(13.99))))),[]);
  assert.deepEqual(suben(Object.assign({},s,{subsVigila:[c.cbVigilancia(it,s,AHORA)]})),[]);
});
test("la suma de lo marcado es exacta al céntimo",()=>{
  const l=c.cbSubidas(modelo(estado([...CINE(),...serie("Musica Alfa",9,1,[10.99,10.99,10.99,11.99,11.99,11.99,11.99,11.99,11.99]),...serie("Nube",12,1,[1.99,1.99,1.99,1.99,2.99,2.99,2.99,2.99,2.99])])),[]);
  assert.equal(l.length,3);
  assert.equal(c.cbSuma(l,"mes"),28.97); assert.equal(c.cbSuma(l,"mas"),6); assert.equal(c.cbSuma(l.slice(0,2),"mes"),25.98);
});

/* ---- La vigilancia ---- */
const vigilada=(extra=[],p)=>{ const s=estado(CINE().concat(extra),p); return Object.assign({},s,{subsVigila:[c.cbVigilancia(modelo(s).items.find(i=>i.nombre==="Cine en casa"),s,AHORA)],subsAvisado:[]}); };
const con=(s,...f)=>Object.assign({},s,{expenses:s.expenses.concat(f)});
const avisa=s=>Array.from(c.cbNuevos(s),x=>x.e.id);
const dicho=s=>Object.assign({},s,{subsAvisado:s.subsAvisado.concat(c.cbNuevos(s).map(x=>x.sello))});

test("un cargo posterior avisa una vez; el siguiente, otra",()=>{
  let s=vigilada(); assert.deepEqual(avisa(s),[]);
  s=con(s,fila("Cine en casa","2026-10-05",13.99,{id:"oct"})); assert.deepEqual(avisa(s),["oct"]);
  s=dicho(s); assert.deepEqual(avisa(s),[]);
  // El mismo, releído con otro id: lo reconoce por la referencia o porque el de antes ya no está.
  const otro=s.expenses.map(e=>e.id==="oct"?Object.assign({},e,{id:"oct2"}):e);
  assert.deepEqual(avisa(Object.assign({},s,{expenses:otro})),[]);
  s=con(s,fila("Cine en casa","2026-11-05",13.99,{id:"nov"})); assert.deepEqual(avisa(s),["nov"]);
  // Dos cargos de verdad el mismo día son dos avisos.
  assert.deepEqual(avisa(con(dicho(s),fila("Cine en casa","2026-11-05",13.99,{id:"nov-b"}))),["nov-b"]);
});
test("no avisa un cargo de antes que entra tarde, ni el retenido que se confirma, ni uno que aún está retenido",()=>{
  assert.deepEqual(avisa(con(vigilada(),fila("Cine en casa","2026-09-25",13.99),fila("Cine en casa","2026-09-26",13.99))),[]);
  const ret=fila("Cine en casa","2026-09-25",13.99,{id:"ret",extId:"r1",obPending:true});
  const s=vigilada([ret]), sin=Object.assign({},s,{expenses:s.expenses.filter(e=>e!==ret)});
  assert.deepEqual(avisa(con(sin,Object.assign({},ret,{date:"2026-09-28",obPending:undefined}))),[]);
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-09-28",13.99,{id:"firme",extId:"b9",obPendingRef:"r1"}))),[]);
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-09-28",13.99,{id:"firme"}))),[]);
  // Llega muy tarde: lo reconoce por la referencia. Y si el retenido sigue ahí, o ya gastó su huella, es otro cobro.
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-10-09",13.99,{id:"firme",extId:"b9",obPendingRef:"r1"}))),[]);
  assert.deepEqual(avisa(con(s,fila("Cine en casa","2026-09-28",13.99,{id:"otro"}))),["otro"]);
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-09-28",13.99,{id:"f1"}),fila("Cine en casa","2026-09-29",13.99,{id:"f2"}))),["f2"]);
  // Dos vigiladas desde días distintos: cada una desde el suyo.
  const v=vigilada(), antes=Object.assign({},v.subsVigila[0],{id:"vg-gas",tiendas:["gas"],desde:"2026-08-01"});
  assert.deepEqual(avisa(con(Object.assign({},v,{subsVigila:[antes,v.subsVigila[0]]}),fila("Cine en casa","2026-09-20",13.99))),[]);
  // Y el del mes siguiente sí, aunque el retenido ya no esté.
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-09-28",13.99,{id:"firme"}),fila("Cine en casa","2026-10-05",13.99,{id:"oct"}))),["oct"]);
  assert.deepEqual(avisa(con(vigilada(),fila("Cine en casa","2026-10-05",13.99,{obPending:true}))),[]);
});
test("ni una devolución, ni un traspaso, ni el posible repetido, ni otra tienda; con el nombre cambiado a mano, sí",()=>{
  const s=vigilada(), f=(p,x=13.99)=>fila("Cine en casa","2026-10-05",x,Object.assign({id:"z"},p));
  assert.deepEqual(avisa(con(s,f({},-13.99),f({category:"ingreso"}),f({category:"traspaso"}),f({possibleDup:true}),f({merchant:"Cine del barrio"}))),[]);
  assert.deepEqual(avisa(con(s,f({merchant:"Pelis",obName:"Cine en casa"}))),["z"]);
  assert.deepEqual(avisa(con(s,f({},7.99))),["z"]);
});
test("si el comercio cobra más cosas, solo avisa el cargo de su importe",()=>{
  const s=vigilada(serie("Cine en casa",20,6,[2.99,2.99,2.99,2.99]));
  assert.equal(s.subsVigila[0].varias,true);
  assert.deepEqual(avisa(con(s,fila("Cine en casa","2026-10-20",2.99,{id:"otra"}),fila("Cine en casa","2026-10-05",13.99,{id:"suya"}))),["suya"]);
});
test("quitar la vigilancia la quita, y no vuelve porque el otro móvil avisara a la vez",()=>{
  const base=Object.assign(vigilada(),{_savedAt:100}), cargo=fila("Cine en casa","2026-10-05",13.99);
  const quita=Object.assign({},base,{subsVigila:[],_savedAt:200}), otro=Object.assign(dicho(con(base,cargo)),{_savedAt:300});
  [[quita,otro],[otro,quita]].forEach(([a,b])=>{ const r=c.fusionarEstado3(base,a,b,{}), s=r.estado||r.state||r; assert.equal(s.subsVigila.length,0); assert.deepEqual(avisa(con(s,cargo)),[]); });
});
test("sobrevive a sincronizar con otro móvil, a la copia, a la exportación y a cambiar de móvil",()=>{
  const base=Object.assign(estado(CINE()),{_savedAt:100});
  const pone=(k,t)=>Object.assign({},base,{subsVigila:[Object.assign({},vigilada().subsVigila[0],{id:"vg-"+k,nombre:k})],subsAvisado:[],_savedAt:t});
  const r=c.fusionarEstado3(base,pone("a",200),pone("b",300),{}), s=r.estado||r.state||r;
  assert.deepEqual(Array.from(s.subsVigila,v=>v.nombre).sort(),["a","b"]);
  const cargo=fila("Cine en casa","2026-10-05",13.99,{id:"oct"}), v=dicho(con(vigilada(),cargo));
  // Marcada en los dos, un cargo es un aviso.
  assert.deepEqual(avisa(con(Object.assign({},s,{subsAvisado:[]}),cargo)),["oct"]);
  // Lo que sube a la nube y baja a un móvil nuevo.
  const nube=JSON.parse(JSON.stringify(c.slimForCloud(v)));
  assert.deepEqual(nube.subsVigila,JSON.parse(JSON.stringify(v.subsVigila)));
  assert.deepEqual(avisa(Object.assign({},nube,{expenses:v.expenses})),[]);
  assert.deepEqual(avisa(con(Object.assign({},nube,{expenses:v.expenses}),fila("Cine en casa","2026-11-05",13.99,{id:"nov"}))),["nov"]);
  assert.equal(c.validateBackupSnapshot(Object.assign({investments:[]},JSON.parse(JSON.stringify(v)))).ok,true);
  assert.deepEqual(JSON.parse(JSON.stringify(c.mcRedactForExport(v.subsVigila))),JSON.parse(JSON.stringify(v.subsVigila)));
});
test("página de baja: solo la oficial de quien se conoce, https y con su fecha",()=>{
  const va=n=>{ const b=c.cbPagina([n]); return b&&new URL(b.url).hostname; };
  const oficiales={"Netflix.com":"www.netflix.com","SPOTIFY P2A4":"www.spotify.com","Disney Plus":"www.disneyplus.com","DISNEY+":"www.disneyplus.com","Amazon Prime":"www.amazon.es","AMZN Prime ES":"www.amazon.es",
    "Google YouTube":"www.youtube.com","GOOGLE *Google One":"support.google.com","Google Play":"play.google.com","APPLE.COM/BILL":"account.apple.com","Apple Music":"account.apple.com","Microsoft 365":"account.microsoft.com",
    "PlayStation Network":"www.playstation.com","OpenAI ChatGPT":"help.openai.com","Claude.ai":"claude.ai","Dropbox":"www.dropbox.com","Deezer":"support.deezer.com","Filmin":"ayuda.filmin.es"};
  Object.keys(oficiales).forEach(n=>assert.equal(va(n),oficiales[n],n));
  // Lo que se parece, o no se pudo comprobar, se queda sin botón.
  ["Amazon","AMZN Mktp ES","Disneyland Paris","Apple Store Diagonal","Google Cloud","Google","Microsoft Store","Claude Peluqueros","HBO Max","DAZN","Gimnasio Roble",""].forEach(n=>assert.equal(va(n),null,n));
  const filas=Array.from(vm.runInNewContext("CB_BAJAS",c));
  assert.equal(filas.length,15);
  filas.forEach(b=>{ assert.match(b.url,/^https:\/\//); assert.match(b.f,/^2026-\d\d-\d\d$/); });
});
test("el aviso sale una vez por cargo, por la notificación y en pantalla, y queda apuntado",()=>{
  const nat=[], toasts=[]; let s=con(vigilada(),fila("Cine en casa","2026-10-05",13.99,{id:"a1"}),fila("Cine en casa","2026-11-05",13.99,{id:"a2"}));
  const o={nat:{showNotification:x=>{ nat.push(x); return Promise.reject(new Error("sin permiso")); }},toast:f=>toasts.push(f()),set:f=>{ s=f(s); }};
  assert.equal(c.cbAvisa(s,o),true); assert.equal(s.subsAvisado.length,1);
  // Si el estado aún no se ha repintado, el mismo cargo no se repite: sale el otro.
  assert.equal(c.cbAvisa(Object.assign({},s,{subsAvisado:[]}),o),true);
  assert.equal(c.cbAvisa(s,o),false);
  assert.equal(nat.length,2); assert.equal(toasts.length,2); assert.equal(s.subsAvisado.length,2);
  assert.notEqual(nat[0].tag,nat[1].tag);
  assert.match(nat[0].gotoTarget,/^exp\|13\.99\|Cine en casa$/); assert.match(nat[0].body,/Cine en casa.*13,99/); assert.equal(toasts[0],nat[0].body);
  // En el navegador, sin notificaciones, sale en pantalla.
  let w=con(vigilada(),fila("Cine en casa","2026-12-05",13.99,{id:"a3"})); assert.equal(c.cbAvisa(w,{toast:o.toast,set:f=>{ w=f(w); }}),true); assert.equal(toasts.length,3);
});
test("la puerta suma su botón a la respuesta de siempre y, si algo no carga, la deja como estaba",async()=>{
  const prueba=async(carga,botones)=>{
    let fn=()=>({tarjeta:{titulo:"x",botones:[{texto:"suyo"}]}});
    const g={t:k=>k,Promise,window:{cbBotones:()=>botones},trozoCarga:carga,MC_CHAT:{pregunta:(id,x,f)=>{ assert.equal(id,"dinero"); const a=fn; fn=f; return a; }}};
    vm.runInNewContext(read("src/lazy/chat-bajas-puerta.js"),g);
    return Array.from((await fn()).tarjeta.botones,b=>b.texto);
  };
  assert.deepEqual(await prueba(()=>Promise.resolve(),[{texto:"ver"}]),["suyo","ver"]);
  assert.deepEqual(await prueba(()=>Promise.resolve(),[]),["suyo"]);
  assert.deepEqual(await prueba(()=>Promise.reject(new Error("sin red")),[{texto:"ver"}]),["suyo"]);
});
