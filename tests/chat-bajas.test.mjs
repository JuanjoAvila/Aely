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
test("puntos de las barras: los meses de la lista que se ven, ni uno más ni uno menos, y el dedo dice cuál",()=>{
  const s=estado([...CINE(),...serie("Musica Alfa",9,2,[10.99,10.99,10.99,10.99,11.99,11.99,11.99,11.99]),...serie("Nube Alfa",12,2,[1.99,1.99,1.99,1.99,2.99,2.99,2.99,2.99]),
    ...serie("Diario Alfa",3,-2,[5,5,5,6,6,6,6,6,6,6,6,6])]);
  const l=c.cbSubidas(modelo(s),[]), yms=Array.from({length:9},(_,i)=>`2026-0${i+1}`), ym=x=>`${Math.floor(x.desde/12)}-${String(x.desde%12+1).padStart(2,"0")}`;
  assert.deepEqual(Array.from(l,ym).sort(),["2026-01","2026-03","2026-06","2026-06"]);
  const pon=(p,lista)=>{ const b={vals:yms.map(()=>30),al:()=>({sub:"antes",bien:true,cifra:30})}; c.cbPuntos({barras:b},{id:"suscripciones",yms,vals:b.vals,de:0,en:7,hoy:{ym:"2026-09"},medias:null,ultimo:false,...p},lista||l); return b; };
  const b=pon({}), puntos=x=>Array.from(x.marcas,i=>x===b?yms[i]:i);
  assert.deepEqual(puntos(b),[...new Set(Array.from(l,ym).filter(x=>yms.includes(x)))].sort());
  // El de partida conserva lo que decía; el mes sin punto, igual que estaba.
  assert.match(b.al(0).sub,/^antes\. .*Diario Alfa/); assert.match(b.al(2).sub,/^\S+ Cine en casa$/); assert.equal(b.al(2).bien,false); assert.match(b.al(5).sub,/Alfa.* y .*Alfa/); assert.deepEqual(b.al(3),{sub:"antes",bien:true,cifra:30});
  // Un mes que avisa de algo no pierde su línea.
  for(const p of [{medias:"2026-03"},{hoy:{ym:"2026-03"}},{ultimo:true,en:2}]) assert.match(pon(p).al(2).sub,/^antes\. .*Cine en casa$/);
  // Solo las de la categoría de la tarjeta: en Súper, ninguna; con dos de categorías distintas, cada una en la suya.
  const nada=pon({id:"super"}); assert.deepEqual(puntos(nada),[]); assert.deepEqual(nada.al(2),{sub:"antes",bien:true,cifra:30});
  const dos=l.filter(x=>/Cine|Musica/.test(x.nombre)).map(x=>({...x,cat:/Cine/.test(x.nombre)?"ocio":"suscripciones"}));
  assert.equal(dos.length,2);
  const ocio=pon({id:"ocio"},dos), subs=pon({},dos);
  assert.deepEqual([puntos(ocio),puntos(subs)],[[2],[5]]); assert.match(ocio.al(2).sub,/ Cine en casa$/); assert.equal(ocio.al(5).sub,"antes"); assert.match(subs.al(5).sub,/^\S+ Musica Alfa$/);
  // Fuera de los meses que se ven, y vigilada, no hay punto; sin barras no se rompe.
  assert.deepEqual(puntos(pon({yms:["2026-07","2026-08"]})),[]);
  assert.deepEqual(puntos(pon({},c.cbSubidas(modelo(s),[vigilada().subsVigila[0]]))),[0,5]);
  c.cbPuntos({titulo:"x"},{yms},l); c.cbPuntos(undefined,undefined,l);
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

/* ---- Repaso del 24/12: lo que cuesta al mes de verdad ---- */
const CADA3=(tienda,l)=>l.map(([d,x])=>fila(tienda,d,x));
const conRecibo=(f,filas)=>estado(filas.map(e=>Object.assign({reciboId:"r1"},e)),{fixed:[Object.assign({id:"r1",category:"suscripciones",account:"revolut",day:5},f)]});
const alMes=s=>JSON.parse(JSON.stringify(c.cbSubidas(modelo(s),[]).map(x=>[x.de,x.a,x.mes,x.mas,x.cobros])));
test("lo trimestral, bimestral, semestral y anual se dice al mes, como en Recibos",()=>{
  const tri=CADA3("Nube Pro",[["2025-12-05",30],["2026-03-05",30],["2026-06-05",36],["2026-09-05",36]]);
  assert.deepEqual(alMes(conRecibo({name:"Nube Pro",amount:36,freq:"trimestral",months:[3,6,9,12]},tri)),[[30,36,1200,200,4]]);
  // Apuntado al mes con esos cuatro meses marcados cobra igual.
  assert.deepEqual(alMes(conRecibo({name:"Nube Pro",amount:36,freq:"mes",months:[3,6,9,12]},tri)),[[30,36,1200,200,4]]);
  assert.deepEqual(alMes(conRecibo({name:"Nube Pro",amount:24,freq:"bimestral"},CADA3("Nube Pro",[["2026-01-05",20],["2026-03-05",20],["2026-05-05",20],["2026-07-05",24],["2026-09-05",24]]))),[[20,24,1200,200,6]]);
  assert.deepEqual(alMes(conRecibo({name:"Nube Pro",amount:66,freq:"semestral",months:[3,9]},CADA3("Nube Pro",[["2025-03-05",60],["2025-09-05",60],["2026-03-05",66],["2026-09-05",66]]))),[[60,66,1100,100,2]]);
  // Lo anual, con el último cobro basta: es la regla del calendario.
  assert.deepEqual(alMes(conRecibo({name:"Nube Pro",amount:132,freq:"anual",months:[4]},CADA3("Nube Pro",[["2025-04-05",120],["2026-04-05",132]]))),[[120,132,1100,100,1]]);
  // Dos seguidos no son dos años, y más del 60 % es otra cosa con el mismo nombre.
  [["2026-01-05",120],["2025-04-05",70]].forEach(v=>assert.deepEqual(alMes(conRecibo({name:"Nube Pro",amount:132,freq:"anual",months:[4]},CADA3("Nube Pro",[v,["2026-04-05",132]]))),[],v[0]));
  // Y lo que sale es lo mismo que la media de Recibos.
  [["trimestral",[3,6,9,12],4],["bimestral",undefined,6],["semestral",[3,9],2],["anual",[4],1],["mes",undefined,12]].forEach(([freq,months,n])=>{
    const f={id:"r1",name:"Nube Pro",amount:36,freq,months};
    assert.equal(c.cbCadencia({fijo:f,per:freq==="anual"?"anio":"mes"}).n,n,freq);
    assert.equal(c.cbMensual({fijo:f,per:freq==="anual"?"anio":"mes"},3600),Math.round(c.fixedMonthlyOf(f)*100),freq);
  });
});
test("de un recibo compartido cuenta su parte, también si el banco ya cobra más que lo apuntado",()=>{
  const l=()=>serie("Cine en casa",5,5,[9.99,9.99,13.99,13.99,13.99]);
  assert.deepEqual(alMes(conRecibo({name:"Cine en casa",amount:7,bankAmount:13.99,freq:"mes"},l())),[[5,7,700,200,12]]);
  assert.deepEqual(alMes(conRecibo({name:"Cine en casa",amount:5,bankAmount:9.99,freq:"mes"},l())),[[5,7,700,200,12]]);
  // Un mes suelto con otro reparto no cambia lo que paga siempre.
  const suelto={[2026*12+8]:{amt:1},[2026*12+9]:{amt:1}};
  assert.deepEqual(alMes(conRecibo({name:"Cine en casa",amount:7,bankAmount:13.99,freq:"mes",soloMes:suelto},l())),[[5,7,700,200,12]]);
  // Lo que se vigila es el cargo entero, que es lo que cobra el banco.
  const s=conRecibo({name:"Cine en casa",amount:7,bankAmount:13.99,freq:"mes"},l());
  assert.equal(c.cbVigilancia(modelo(s).items[0],s,AHORA).imp,13.99);
});
test("lo que el calendario no sabe si es una suscripción no se ofrece para quitar",()=>{
  const l=n=>serie(n,5,0,[60,60,60,60,65,65,65,65,65],{category:"ocio"});
  assert.equal(modelo(estado(l("Academia Ingles"))).items[0].ojo,true);
  assert.deepEqual(suben(estado(l("Academia Ingles"))),[]);
});
test("un cobro suelto entre los dos precios no esconde la subida",()=>{
  const f={name:"Cine en casa",amount:12,freq:"mes"};
  assert.deepEqual(alMes(conRecibo(f,serie("Cine en casa",5,2,[10,10,10,10,11.3,12,12,12]))).map(x=>x.slice(0,2)),[[10,12]]);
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
// La hora se guarda en UTC: a las 00:30 en España el texto aún dice el día anterior, y ese cobro se callaba.
test("un cobro de madrugada es del día que era en España: el del día de marcar avisa, el de la noche antes no",()=>{
  const w=vigilada(), avisados=date=>avisa(con(w,fila("Cine en casa",date,13.99,{id:"noche"})));
  assert.equal(w.subsVigila[0].desde,"2026-09-26");
  assert.deepEqual(avisados("2026-09-25T22:30:00.000Z"),["noche"]);
  assert.deepEqual(avisados("2026-09-25T21:30:00.000Z"),[]);
  assert.deepEqual(avisados("2026-09-25"),[]); assert.deepEqual(avisados("2026-09-26"),["noche"]);
  // Con el horario de invierno la medianoche cae una hora más tarde.
  assert.equal(c.cbDia({date:"2026-11-30T22:30:00Z"}),"2026-11-30"); assert.equal(c.cbDia({date:"2026-11-30T23:30:00Z"}),"2026-12-01");
  // Sin zona, el día es el que dice. Lo que no es ese texto también tiene su día.
  assert.equal(c.cbDia({date:"2026-09-25T23:30:00"}),"2026-09-25"); assert.equal(c.cbDia({date:"2026-09-25 23:30"}),"2026-09-25");
  assert.equal(c.cbDia({date:Date.parse("2026-09-25T22:30:00Z")}),"2026-09-26");
});
test("no avisa un cargo de antes que entra tarde, ni el retenido que se confirma, ni uno que aún está retenido",()=>{
  assert.deepEqual(avisa(con(vigilada(),fila("Cine en casa","2026-09-25",13.99))),[]);
  const ret=fila("Cine en casa","2026-09-25",13.99,{id:"ret",extId:"r1",obPending:true});
  const s=vigilada([ret]), sin=Object.assign({},s,{expenses:s.expenses.filter(e=>e!==ret)});
  assert.deepEqual(avisa(con(sin,Object.assign({},ret,{date:"2026-09-28",obPending:undefined}))),[]);
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-09-28",13.99,{id:"firme",extId:"b9",obPendingRef:"r1"}))),[]);
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-09-28",13.99,{id:"firme"}))),[]);
  // Llega muy tarde: lo reconoce por la referencia. Y si el retenido sigue ahí, o ya gastó su huella, es otro cobro.
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-10-12",13.99,{id:"firme",extId:"b9",obPendingRef:"r1"}))),[]);
  assert.deepEqual(avisa(con(s,fila("Cine en casa","2026-09-28",13.99,{id:"otro"}))),["otro"]);
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-09-28",13.99,{id:"f1"}),fila("Cine en casa","2026-09-29",13.99,{id:"f2"}))),["f2"]);
  // Entre dos parecidos, la huella es del que trae su referencia aunque llegue después.
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-09-28",13.99,{id:"f1"}),fila("Cine en casa","2026-09-29",13.99,{id:"f2",extId:"r1"}))),["f1"]);
  // Retenido que nunca se cobró y mes siguiente con la misma referencia: es un cobro nuevo.
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-10-25",13.99,{id:"oct",extId:"r1"}))),["oct"]);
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
  // Borrado por él: no se avisa de lo que ya no está en su lista.
  const z=f({}); assert.deepEqual(avisa(Object.assign(con(s,z),{deleted:[c.expenseDeletionKey(z)]})),[]);
});
test("si el comercio cobra más cosas, solo avisa el cargo de su importe",()=>{
  const s=vigilada(serie("Cine en casa",20,6,[2.99,2.99,2.99,2.99]));
  assert.equal(s.subsVigila[0].otras.length,1);
  assert.deepEqual(avisa(con(s,fila("Cine en casa","2026-10-20",2.99,{id:"otra"}),fila("Cine en casa","2026-10-05",13.99,{id:"suya"}))),["suya"]);
});
const clase=s=>JSON.parse(JSON.stringify(c.cbNuevos(s).map(x=>[x.e.id,x.como])));
test("marcada en dos móviles: un aviso por cargo, pasada a pasada y también si se juntan después",()=>{
  const v=vigilada(), otra=Object.assign({},v.subsVigila[0],{id:"vg-otro"}), oct=fila("Cine en casa","2026-10-05",13.99,{id:"oct",extId:"b1"});
  const mira=(s,l)=>{ for(let i=0;i<4;i++) c.cbAvisa(s,{toast:f=>l.push(f()),set:f=>{ s=f(s); }}); return s; };
  const l=[], s=mira(con(Object.assign({},v,{subsVigila:[v.subsVigila[0],otra]}),Object.assign({},oct,{id:"oct-2m"})),l);
  assert.equal(l.length,1); assert.equal(s.subsAvisado.length,1);
  // Uno lo avisó cuando aún no conocía la marca del otro: al juntarse no se repite, ni con la fila leída con otro id.
  const solo=dicho(con(v,oct)), junto=Object.assign({},solo,{subsVigila:[otra,v.subsVigila[0]]});
  assert.deepEqual(avisa(junto),[]);
  assert.deepEqual(avisa(Object.assign({},junto,{expenses:v.expenses.concat(Object.assign({},oct,{id:"oct-b"}))})),[]);
  // Los dos lo avisaron sin red: un solo sello, y el mes siguiente avisa.
  const b=dicho(con(Object.assign({},v,{subsVigila:[otra]}),oct));
  assert.equal(solo.subsAvisado[0].id,b.subsAvisado[0].id);
  assert.deepEqual(avisa(con(junto,fila("Cine en casa","2026-11-05",13.99,{id:"nov"}))),["nov"]);
});
test("la pasarela sola no dice qué comercio es",()=>{
  const pp=(m,d,x,p)=>fila(m,d,x,Object.assign({obName:"PayPal"},p));
  const s0=estado(["05","06","07","08","09"].map((m,i)=>pp("Juegos Club",`2026-${m}-05`,i<2?9.99:10.49)));
  const s=Object.assign({},s0,{subsVigila:[c.cbVigilancia(modelo(s0).items[0],s0,AHORA)],subsAvisado:[]});
  assert.deepEqual(Array.from(s.subsVigila[0].tiendas),["juegos club"]);
  assert.deepEqual(avisa(con(s,pp("Zapatos Norte","2026-10-08",49),pp("Juegos Club","2026-10-05",10.49,{id:"suyo"}))),["suyo"]);
  // Si el banco no dice ningún nombre no hay a quién vigilar: la hoja lo dice en vez de prometerlo.
  const l=serie("Movimiento",5,3,Array(7).fill(9.99)), it={key:"k",nombre:"Movimiento",per:"mes",cada:1,mkeys:["movimiento"],filas:l.map(e=>({ms:c.dateMs(e.date),amount:e.amount,e}))};
  assert.equal(c.cbVigilancia(it,estado(l),AHORA).tiendas.length,0);
});
/* ---- La tabla (segundo repaso, 24/12) ----
   Nombre vigilado x nombre del cargo x importe. Un nombre no basta nunca: quien cobra por otros se llama igual en todas sus compras,
   y no hay lista que los tenga a todos. "si" = vuelve a cobrar; "duda" = mira este cobro; "" = callar. Todo contra 9,99. */
test("tabla: nombre vigilado, nombre del cargo e importe",()=>{
  const X=[9.99,11.49,49,2.99], N=(merchant,obName)=>({merchant,obName});
  const SI=["si","duda","",""], IGUAL=["duda","","",""], LARGO=["si","","",""], NO=["","","",""], filas=[];
  // El mismo nombre, sea tienda o quien cobra por otros.
  ["Cine en casa","Google","Apple.com/bill","PayPal","GoCardless","Braintree","Square","Amazon","O2"].forEach(n=>filas.push([N(n),N(n),SI]));
  // Coincide solo quien cobra: con otro importe se calla y con el mismo no se afirma.
  ["PayPal","Google","Apple","Google Payment Ireland Limited","GoCardless","Amazon Payments Europe","Square","Braintree","Un cobrador nuevo"].forEach(p=>
    filas.push([N("Juegos Club",p),N("Tienda de zapatos",p),IGUAL],[N("Juegos Club",p),N("Juegos Club",p),SI],[N("Juegos Club",p),N("Juegos Club"),SI]));
  // El código, la sucursal o la forma jurídica de detrás no hacen otro comercio.
  [["SPOTIFY P2A4B1","SPOTIFY P9Z7C3"],["SPOTIFY P2A4B1","Spotify"],["Spotify","SPOTIFY P9Z7C3"],["Cine en casa 4521","Cine en casa 9932"],["Cine en casa","Cine en casa, S.L."]].forEach(([a,b])=>filas.push([N(a),N(b),SI]));
  // El cargo alarga el nombre: puede ser la sucursal o una compra cualquiera de quien cobra por otros. Solo con el importe exacto.
  [["SPOTIFY*P2A4B1","Spotify AB Stockholm"],["Gimnasio Roble","Gimnasio Roble Sants"],["Amazon","Amazon Marketplace"],["Amazon","AMAZON Prime ES"],["PayPal","PayPal *Zara"],["PayPal","PAYPAL *1234567"],["Google","Google Play"],["Google Play","GOOGLE Play Juegos"],["Apple","Apple Store Diagonal"]].forEach(([a,b])=>filas.push([N(a),N(b),LARGO]));
  // El cargo dice menos que lo vigilado: «Amazon» no es «Amazon Prime». Ni con el importe exacto se afirma.
  [["Amazon Prime","Amazon"],["PayPal *Spotify","PayPal"],["Google One","Google"],["GOOGLE *YouTube","Google"],["Apple Music","APPLE"],["Gimnasio Roble Sants","Gimnasio Roble"],["Spotify AB Stockholm","SPOTIFY P9Z7C3"]].forEach(([a,b])=>filas.push([N(a),N(b),IGUAL]));
  // Lo mismo en el nombre del banco, en los dos sentidos.
  [["PayPal *Juegos","PayPal"],["PayPal","PayPal *Zara"],["Google Play","Google"]].forEach(([a,b])=>filas.push([N("Juegos Club",a),N("Tienda de zapatos",b),IGUAL]));
  // La forma jurídica no alarga ni acorta.
  // El dominio del final tampoco; con algo más detrás, sí.
  [["Netflix","NETFLIX.COM"],["NETFLIX.COM","Netflix"],["Amazon","AMAZON.ES"],["O2","O2.es"]].forEach(([a,b])=>filas.push([N(a),N(b),SI]));
  filas.push([N("Netflix"),N("NETFLIX.COM Amsterdam"),LARGO],[N("Apple"),N("APPLE.COM/BILL"),LARGO],[N("APPLE.COM/BILL"),N("Apple Store"),NO],[N("Apple Store"),N("APPLE.COM/BILL"),NO]);
  filas.push([N("Amazon S.A."),N("Amazon"),SI],[N("Amazon"),N("Amazon, S.L."),SI]);
  // Otro comercio que se parece, y nombres que no dicen nada.
  [["Cine en casa","Cine del barrio"],["Google One","Google Play"],["Farmacia 0453","Farmacia 0999"],["O2","1Password"],["Bar Paco","Bar Pepe"]].forEach(([a,b])=>filas.push([N(a),N(b),NO]));
  // Renombrado a mano: lo que manda el banco es lo único que coincide.
  filas.push([N("Pelis","Cine en casa"),N("Cine en casa"),IGUAL],[N("Cine en casa"),N("Pelis","Cine en casa"),IGUAL],[N("Movimiento","Cine en casa"),N("Cine en casa"),SI]);
  const mal=[];
  filas.forEach(([v,g,debe])=>{
    const l=serie(v.merchant,5,3,Array(7).fill(9.99),{obName:v.obName}), s=estado(l);
    const it={key:"k",nombre:v.merchant,cat:"suscripciones",per:"mes",cada:1,mkeys:v.merchant==="Movimiento"?[]:[c.catKey(v.merchant)],filas:l.map(e=>({ms:c.dateMs(e.date),amount:e.amount,e}))};
    const w=Object.assign({},s,{subsVigila:[c.cbVigilancia(it,s,AHORA)],subsAvisado:[]});
    const sale=X.map(x=>c.cbNuevos(con(w,fila(g.merchant,"2026-10-05",x,{obName:g.obName}))).map(y=>y.como).join("+"));
    if(sale.join()!==debe.join()) mal.push([v.merchant,v.obName,"<-",g.merchant,g.obName,"sale",sale.join("|"),"debe",debe.join("|")].join(" "));
  });
  assert.deepEqual(mal,[]);
});
const marca=(nombre,imp,extra=[])=>{ const l=serie(nombre,5,3,Array(7).fill(imp)), it=modelo(estado(l)).items[0], s=estado(l.concat(extra)); return Object.assign({},s,{subsVigila:[c.cbVigilancia(it,s,AHORA)],subsAvisado:[]}); };
test("las compras sueltas de quien cobra también la suscripción no avisan una a una",()=>{
  const compras=n=>[["02",6.45],["09",8.9],["12",3.2],["20",5.1]].map(([d,x])=>fila(n,"2026-10-"+d,x,{category:"compras"}));
  [["Amazon Prime","Amazon"],["Google One","Google"],["Amazon","Amazon Marketplace"],["PayPal","PayPal *Zara"]].forEach(([v,g])=>
    assert.deepEqual(clase(con(marca(v,4.99),...compras(g),fila(v,"2026-10-05",4.99,{id:"suya"}))),[["suya","si"]],v+" <- "+g));
});
/* Compras sueltas con el MISMO nombre que la vigilada: dos o más en los últimos 12 meses y cada compra dejaría de decir nada. Contra 9,99. */
test("tabla: con compras sueltas del mismo nombre solo cuenta el importe exacto, y sin afirmarlo",()=>{
  const X=[9.99,11.49,49,2.99], DE_SIEMPRE="si|duda||", SUELTAS="duda|||", mal=[];
  const f=(n,l,p)=>l.map(([d,x])=>fila(n,d,x,p)), compras=[["2026-03-11",23.4],["2026-05-19",6.45],["2026-08-02",12.3]];
  [["Amazon",f("Amazon",compras,{category:"compras"}),SUELTAS,"compra a menudo"],
   ["Tienda Roble",f("TIENDA ROBLE 4521",compras.slice(1)),SUELTAS,"dos, con código detrás"],
   ["Amazon",f("AMAZON *4521",compras),DE_SIEMPRE,"compras con código, que ya callan solas"],
   ["Netflix",[],DE_SIEMPRE,"sin sueltas"],
   ["Netflix",f("Netflix",[["2026-05-19",4.2]]),DE_SIEMPRE,"uno suelto"],
   ["Netflix",f("Netflix",[["2025-08-25",4.2],["2025-09-20",6.1],["2026-05-19",3.2]]),DE_SIEMPRE,"dos de hace más de un año y uno de este"],
   ["Netflix",f("Netflix",[["2026-05-07",9.99],["2026-07-19",4.2]]),DE_SIEMPRE,"un cobro doble a su precio y uno suelto"],
   ["Netflix",serie("Netflix",20,4,Array(6).fill(3.99)),DE_SIEMPRE,"otra suscripción suya"],
   ["Netflix",f("Netflix",[["2026-06-19",4.2],["2026-07-29",6.1]],{obPending:true}),DE_SIEMPRE,"retenidos"],
   ["Netflix",f("Netflix",[["2026-06-19",-4.2],["2026-07-29",-6.1]]),DE_SIEMPRE,"devoluciones"],
   ["Netflix",f("Netflix Tienda",compras),DE_SIEMPRE,"compras con el nombre más largo"],
   ["Amazon Prime",f("Amazon",compras),DE_SIEMPRE,"compras con el nombre más corto"]
  ].forEach(([n,extra,debe,que])=>{
    const w=marca(n,9.99,extra), sale=X.map(x=>c.cbNuevos(con(w,fila(n,"2026-10-05",x))).map(y=>y.como).join("+")).join("|");
    if(sale!==debe) mal.push(que+": sale "+sale+" debe "+debe);
  });
  assert.deepEqual(mal,[]);
});
test("Netflix que ya subió de precio, y vuelve a subir, sigue avisando; lo vigilado sin el campo nuevo, igual que antes",()=>{
  const s=estado(serie("Netflix",5,0,[9.99,9.99,9.99,12.99,12.99,12.99,13.99,13.99,13.99,13.99])), w=Object.assign({},s,{subsVigila:[c.cbVigilancia(modelo(s).items[0],s,AHORA)],subsAvisado:[]});
  assert.equal(w.subsVigila[0].imp,13.99); assert.equal(w.subsVigila[0].sueltas,undefined);
  assert.deepEqual(clase(con(w,fila("Netflix","2026-10-05",15.99,{id:"sube"}))),[["sube","duda"]]);
  // El precio de antes, cobrado también suelto, no es una compra.
  const p=Object.assign({},s,{expenses:s.expenses.concat(fila("Netflix","2026-05-11",12.99),fila("Netflix","2026-02-12",9.99))});
  assert.deepEqual(clase(con(Object.assign({},p,{subsVigila:[c.cbVigilancia(modelo(s).items[0],p,AHORA)],subsAvisado:[]}),fila("Netflix","2026-10-05",15.99,{id:"sube"}))),[["sube","duda"]]);
  // Marcada desde el calendario de verdad, con las compras entre medias; y la misma vigilancia sin el campo.
  const a=estado(serie("Amazon",5,3,Array(7).fill(4.99)).concat([["2026-03-11",23.4],["2026-05-19",61.45],["2026-08-02",32.3]].map(([d,x])=>fila("Amazon",d,x,{category:"compras"}))));
  const it=modelo(a).items.find(i=>i.filas.at(-1).amount===4.99), v=c.cbVigilancia(it,a,AHORA), compra=fila("Amazon","2026-10-09",6.45,{id:"compra"}), suya=fila("Amazon","2026-10-05",4.99,{id:"suya"});
  assert.equal(v.sueltas,true);
  assert.deepEqual(clase(con(Object.assign({},a,{subsVigila:[v],subsAvisado:[]}),compra,suya)),[["suya","duda"]]);
  const vieja=JSON.parse(JSON.stringify(v)); delete vieja.sueltas;
  assert.deepEqual(clase(con(Object.assign({},a,{subsVigila:[vieja],subsAvisado:[]}),compra,suya)),[["suya","si"],["compra","duda"]]);
});
/* Repaso 4: compra suelta es la que cae donde la serie YA ha cobrado. Lo que el calendario aparta de la propia serie, no. */
test("tabla: la prorrata, la promoción y los precios de antes no son compras sueltas; la subida siguiente avisa",()=>{
  const mal=[], hasta=(n,p,dia=7)=>serie(n,dia,10-p.length,p), r=(x,k)=>Array(k).fill(x), f=(n,l)=>l.map(([d,x])=>fila(n,d,x));
  [["alta prorrateada y cambio de plan",hasta("Netflix",[3.2,...r(12.99,3),7.4,...r(15.99,4)]),false],
   ["alta a mitad de mes y cambio de plan a mitad de otro",hasta("Netflix",[...r(12.99,3),...r(15.99,4)]).concat(f("Netflix",[["2026-02-20",3.2],["2026-05-21",1.4]])),false],
   ["promoción de dos meses",hasta("Netflix",[1.99,4.99,...r(12.99,6)]),false],
   ["dos subidas en el año",hasta("Netflix",[7.99,8.99,...r(9.99,4),...r(12.99,4)]),false],
   ["precios de antes leídos dos veces",hasta("Netflix",[7.99,8.99,...r(12.99,6)]).concat(f("Netflix",[["2026-02-08",7.99],["2026-03-08",8.99]])),false],
   ["otra en otra moneda",hasta("Netflix",r(12.99,7)).concat(hasta("Netflix",[3.87,3.91,3.85,3.94,3.9],20)),false],
   ["otra con dos subidas",hasta("Netflix",r(12.99,7)).concat(hasta("Netflix",[3.99,4.99,5.99,5.99,5.99],20)),false],
   ["una compra leída dos veces, a caballo de dos periodos",hasta("Netflix",r(12.99,7)).concat(f("Netflix",[["2026-07-05",4.2],["2026-07-08",4.2]])),false],
   ["dos compras en el mismo periodo",hasta("Netflix",r(12.99,7)).concat(f("Netflix",[["2026-07-12",4.2],["2026-07-24",6.1]])),false],
   ["compras de antes de la suscripción",hasta("Amazon",r(12.99,4)).concat(f("Amazon",[["2025-12-22",23.4],["2026-02-20",6.45],["2026-04-19",31]])),false],
   ["compra desde antes y también ahora",hasta("Amazon",r(12.99,4)).concat(f("Amazon",[["2025-12-22",23.4],["2026-02-20",6.45],["2026-04-19",31],["2026-07-19",7.15],["2026-08-28",22.3]])),true],
   ["compras y, además, otra en otra moneda",hasta("Amazon",r(12.99,7)).concat(hasta("Amazon",[3.87,3.91,3.85,3.94,3.9],20),f("Amazon",[["2026-06-14",23.4],["2026-08-28",41.3]])),true],
   ["compra cada semana algo parecido",hasta("Amazon",r(12.99,7)).concat(...[10,17,24,28].map((d,i)=>hasta("Amazon",[4.1,4.3,4.2,4.4,4.5].map(x=>x+i/50),d))),true],
   ["Amazon con precio de antes y compras",hasta("Amazon",[9.99,...r(12.99,6)]).concat(f("Amazon",[["2026-05-19",6.45],["2026-08-02",32.3]])),true],
   ["anual, con compras todo el año",f("Amazon",[["2025-02-07",49.9],["2026-02-07",49.9],["2026-04-19",31],["2026-08-02",62.3]]),true,"anio"]
  ].forEach(([que,l,debe,per])=>{
    // De verdad, desde el calendario; la anual, a mano.
    const s=estado(l), imp=per?49.9:l.filter(e=>[12.99,15.99].includes(e.amount)).at(-1).amount;
    const it=per?{key:"k",nombre:"Amazon",cat:"suscripciones",per,cada:1,mkeys:["amazon"],filas:l.slice(0,2).map(e=>({ms:c.dateMs(e.date),amount:e.amount,e}))}:modelo(s).items.find(i=>i.filas.at(-1).amount===imp);
    if(!it){ mal.push(que+": sin suscripción"); return; }
    const v=c.cbVigilancia(it,s,AHORA), w=Object.assign({},s,{subsVigila:[v],subsAvisado:[]});
    const sale=[imp,imp+2].map(x=>clase(con(w,fila(l[0].merchant,"2026-10-07",x))).map(y=>y[1]).join("+")).join("|");
    if(!!v.sueltas!==debe||sale!==(debe?"duda|":"si|duda")) mal.push(que+": sueltas "+!!v.sueltas+", sale "+sale);
  });
  assert.deepEqual(mal,[]);
});
// Los bordes de la regla, sin pasar por el calendario: lo suyo, lo que sobra y las otras ya conocidas.
test("tabla: qué cuenta como compra suelta, por fecha e importe",()=>{
  const l=x=>x.map(([d,a])=>fila("Netflix",d,a)), mes=(m,h=9,d="07")=>Array.from({length:h-m+1},(_,i)=>[`2026-0${m+i}-${d}`,12.99]), mal=[];
  const tri=[...mes(3,3),...mes(6,6),...mes(9)], bi=[...mes(3,3),...mes(5,5),...mes(7,7),...mes(9)];
  [["precios sueltos en medio de la serie",[["2026-02-07",12.99],["2026-03-07",12.99],["2026-05-07",12.99],["2026-07-07",12.99],["2026-08-07",12.99]],[["2026-04-06",7.4],["2026-06-06",8.1]],false],
   ["un precio de antes y la compra de aquel mes",mes(6),[["2026-05-07",8.99],["2026-05-19",31],["2026-07-19",6.4]],true],
   ["el último, a otro precio, y la compra de ese mes",mes(4,8),[["2026-09-07",15.99],["2026-09-19",31],["2026-07-19",6.4]],true],
   ["una compra de antes no hace de cobro suyo",mes(6),[["2026-05-18",8.99],["2026-05-28",31],["2026-07-19",6.4]],false],
   ["dos compras parecidas a un mes",mes(3),[["2026-05-20",4.2],["2026-06-19",4.4]],true],
   ["tres cobros de otra, en otra moneda",mes(3),[["2026-05-20",4.2],["2026-06-20",4.3],["2026-07-20",4.25]],false],
   ["tres compras a un mes, de importes sin relación",mes(3),[["2026-05-20",6],["2026-06-20",23],["2026-07-20",11]],true],
   ["una que dejó antes y otra que sigue",mes(5),[["2026-01-20",3.1],["2026-02-20",3.2],["2026-03-20",3.15],["2026-05-20",5.1],["2026-06-20",5.2],["2026-07-20",5.15],["2026-08-20",5.3]],false],
   ["hace más de un año",[["2025-08-24",12.99],["2025-09-24",12.99],...mes(1)],[["2025-08-27",4.2],["2025-09-25",31]],false],
   ["lo que cobra otra ya conocida",mes(3),[["2026-05-20",5.99],["2026-08-02",5.99]],false,[599]],
   ["el aviso del móvil de los suyos, con otros céntimos",mes(3),[["2026-05-09",13.02],["2026-07-09",12.95]],false],
   // Cada dos o tres meses manda su periodo, no el mes: dos compras del mismo son una vez.
   ["trimestral, dos compras del mismo trimestre en meses distintos",tri,[["2026-06-20",4.2],["2026-07-20",31]],false,[],3],
   ["trimestral, compras en dos trimestres",tri,[["2026-04-20",4.2],["2026-07-20",31]],true,[],3],
   ["bimestral, dos compras del mismo periodo en meses distintos",bi,[["2026-05-20",4.2],["2026-06-20",31]],false,[],2],
   ["bimestral, compras en dos periodos",bi,[["2026-04-20",4.2],["2026-06-20",31]],true,[],2]
  ].forEach(([que,suyas,resto,debe,otras=[],cada=1])=>{
    const sale=c.cbSueltas(l(suyas).map(e=>({ms:c.dateMs(e.date),amount:e.amount,e})),l(resto),otras.map(x=>({c:x})),365.25/12*cada,AHORA);
    if(sale!==debe) mal.push(que+": "+sale);
  });
  assert.deepEqual(mal,[]);
});
test("una compra con el nombre a medias no gasta el cargo de la otra que sigue activa, ni pasa por ella",()=>{
  const s=marca("Google One",1.99,serie("Google One",20,3,Array(7).fill(2.99)));
  assert.equal(s.subsVigila[0].otras.length,1);
  assert.deepEqual(clase(con(s,fila("Google","2026-10-18",2.99,{id:"compra"}),fila("Google One","2026-10-20",2.99,{id:"otra"}),fila("Google","2026-10-22",2.99,{id:"compra2"}))),[]);
  const a=marca("Amazon",4.99,serie("Amazon",20,3,Array(7).fill(5.99)));
  assert.deepEqual(clase(con(a,fila("Amazon","2026-10-20",5.99,{id:"otra"}),fila("Amazon Marketplace","2026-10-22",5.99,{id:"compra"}))),[]);
  // Y lo que «Google» cobra cada mes no explica una subida de «Google One» a ese precio.
  const g=marca("Google One",1.99,serie("Google",20,3,Array(7).fill(2.99)));
  assert.deepEqual(clase(con(g,fila("Google One","2026-10-20",2.99,{id:"sube"}))),[["sube","duda"]]);
});
test("el mismo cargo que cambia de nombre, más corto o más largo, no avisa dos veces",()=>{
  [["Amazon","Amazon Prime"],["Amazon Prime","Amazon"],["Amazon Prime","Amazon Prime Madrid"]].forEach(([antes,luego])=>{
    const v=marca("Amazon Prime",4.99), uno=dicho(con(v,fila(antes,"2026-10-05",4.99,{id:"movil"})));
    assert.equal(uno.subsAvisado.length,1);
    assert.deepEqual(avisa(con(Object.assign({},uno,{expenses:v.expenses}),fila(luego,"2026-10-06",4.99,{id:"banco"}))),[],antes+" -> "+luego);
    // El retenido del día en que la marcó, que se confirma con el otro nombre.
    const ret=fila(antes,"2026-09-25",4.99,{id:"ret",obPending:true}), w=marca("Amazon Prime",4.99,[ret]);
    assert.deepEqual(avisa(con(Object.assign({},w,{expenses:w.expenses.filter(e=>e!==ret)}),fila(luego,"2026-09-28",4.99,{id:"firme"}))),[],"retenido "+antes);
    // Y cuyo importe se ajustó al confirmarse.
    const r2=Object.assign({},ret,{amount:4.8}), z=marca("Amazon Prime",4.99,[r2]);
    assert.deepEqual(avisa(con(Object.assign({},z,{expenses:z.expenses.filter(e=>e!==r2)}),fila(luego,"2026-09-28",4.99,{id:"firme"}))),[],"ajustado "+antes);
  });
});
test("vigilar «Amazon Prime» no esconde otra que se llama solo «Amazon» y cuesta lo mismo",()=>{
  const v=marca("Amazon Prime",4.99).subsVigila, it=n=>modelo(estado(serie(n,5,3,Array(7).fill(4.99)))).items[0];
  assert.equal(!!c.cbVigilada(it("Amazon Prime"),v),true);
  assert.equal(!!c.cbVigilada(it("Amazon"),v),false);
});
test("meses irregulares y juntos: enero y febrero son dos cobros",()=>{
  assert.deepEqual(alMes(conRecibo({name:"Nube Pro",amount:13,freq:"mes",months:[1,2,7,9]},CADA3("Nube Pro",[["2026-01-05",10],["2026-02-05",10],["2026-07-05",13],["2026-09-05",13]]))),[[10,13,433,100,4]]);
});
test("dos cargos iguales el mismo día con la misma referencia son dos avisos, uno cada uno",()=>{
  let s=con(vigilada(),fila("Cine en casa","2026-10-05",13.99,{id:"a",extId:"R"}),fila("Cine en casa","2026-10-05",13.99,{id:"b",extId:"R"})); const l=[];
  for(let i=0;i<5;i++) c.cbAvisa(s,{toast:f=>l.push(f()),set:f=>{ s=f(s); }});
  assert.equal(l.length,2); assert.equal(s.subsAvisado.length,2);
});
test("dos suscripciones de la misma empresa: la que sigue activa no avisa como si fuera la dada de baja",()=>{
  const APPLE=[...serie("Apple.com/bill",5,1,Array(9).fill(9.99)),...serie("Apple.com/bill",18,1,Array(9).fill(10.99))], s0=estado(APPLE), m=modelo(s0);
  const pon=x=>{ const it=m.items.find(i=>i.filas.at(-1).amount===x); return Object.assign({},s0,{subsVigila:[c.cbVigilancia(it,s0,AHORA)],subsAvisado:[]}); };
  const f=(d,x,id)=>fila("Apple.com/bill",d,x,{id});
  [[9.99,"05",10.99,"18"],[10.99,"18",9.99,"05"]].forEach(([suya,ds,otra,dd])=>{
    const s=pon(suya); assert.equal(s.subsVigila[0].otras.length,1);
    assert.deepEqual(clase(con(s,f("2026-10-"+dd,otra,"o1"),f("2026-11-"+dd,otra,"o2"))),[],"la otra "+otra);
    assert.deepEqual(clase(con(s,f("2026-10-"+dd,otra,"o1"),f("2026-10-"+ds,suya,"mia"))),[["mia","si"]]);
    // Un importe parecido que no es de ninguna, o la otra dos veces el mismo mes: se avisa sin afirmar que es ella.
    assert.deepEqual(clase(con(s,f("2026-10-07",11.49,"rara"))),[["rara","duda"]]);
    assert.deepEqual(clase(con(s,f("2026-10-"+dd,otra,"o1"),f("2026-10-"+(+dd+3+"").padStart(2,"0"),otra,"o2"))),[["o2","duda"]]);
    // Y una marcada no esconde a la otra de «han subido».
    assert.equal(!!c.cbVigilada(m.items.find(i=>i.filas.at(-1).amount===otra),s.subsVigila),false);
  });
  // Vigiladas las dos y una cobra antes de tiempo: la suya lo sabe, y manda sobre la que duda.
  const dos=Object.assign({},s0,{subsVigila:[...pon(9.99).subsVigila,...pon(10.99).subsVigila],subsAvisado:[]});
  assert.deepEqual(clase(con(dos,f("2026-10-01",10.99,"pronto"))),[["pronto","si"]]);
  const l=[]; let s=con(pon(9.99),f("2026-10-07",11.49,"rara2")); c.cbAvisa(s,{toast:g=>l.push(g()),set:g=>{ s=g(s); }});
  assert.match(l[0],/11,49/); assert.doesNotMatch(l[0],/vuelto a cobrar/);
});
test("no se calla un cobro de verdad: la subida entre varias, el del mismo día y el de referencia repetida",()=>{
  const varias=vigilada(serie("Cine en casa",20,6,[2.99,2.99,2.99,2.99]));
  assert.deepEqual(clase(con(varias,fila("Cine en casa","2026-10-05",17.99,{id:"sube"}))),[["sube","duda"]]);
  // El del día de la marca que ya estaba no es nuevo; el que llega después se cuenta sin decir que vuelven a cobrar.
  const hoy=fila("Cine en casa","2026-09-26",13.99,{id:"hoy"});
  assert.deepEqual(clase(vigilada([hoy])),[]);
  assert.deepEqual(clase(con(vigilada(),hoy)),[["hoy","hoy"]]);
  // El banco repite la referencia cada mes.
  const s=dicho(con(vigilada(),fila("Cine en casa","2026-10-05",13.99,{id:"oct",extId:"R"})));
  assert.deepEqual(avisa(con(s,fila("Cine en casa","2026-11-05",13.99,{id:"nov",extId:"R"}))),["nov"]);
});
test("el retenido que tarda más de una semana en confirmarse, sin referencia, no es un cobro nuevo",()=>{
  const ret=fila("Cine en casa","2026-09-25",13.99,{id:"ret",obPending:true}), s=vigilada([ret]);
  const sin=Object.assign({},s,{expenses:s.expenses.filter(e=>e!==ret)});
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-10-04",13.99,{id:"f"}))),[]);
  assert.deepEqual(avisa(con(sin,fila("Cine en casa","2026-10-25",13.99,{id:"oct"}))),["oct"]);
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
  const oficiales={"Netflix.com":"www.netflix.com","SPOTIFY P2A4":"www.spotify.com","Disney Plus":"help.disneyplus.com","DISNEY+":"help.disneyplus.com",
    "Google YouTube":"www.youtube.com","GOOGLE *Google One":"support.google.com","Google Play":"play.google.com","APPLE.COM/BILL":"account.apple.com","Apple Music":"account.apple.com","Microsoft 365":"account.microsoft.com",
    "PlayStation Network":"www.playstation.com","OpenAI ChatGPT":"help.openai.com","Claude.ai":"claude.ai","Dropbox":"www.dropbox.com","Deezer":"support.deezer.com","Filmin":"ayuda.filmin.es"};
  Object.keys(oficiales).forEach(n=>assert.equal(va(n),oficiales[n],n));
  // Lo que se parece, o no se pudo comprobar, se queda sin botón.
  ["Amazon","Amazon Prime","AMZN Prime ES","AMZN Mktp ES","Disneyland Paris","Apple Store Diagonal","Google Cloud","Google","Microsoft Store","Claude Peluqueros","HBO Max","DAZN","Gimnasio Roble",""].forEach(n=>assert.equal(va(n),null,n));
  const filas=Array.from(vm.runInNewContext("CB_BAJAS",c));
  // La dirección entera: es la que enlaza o nombra la ayuda oficial apuntada a su lado. Cambiarla pide volver a mirarla.
  assert.deepEqual(filas.map(b=>b.url),[
    "https://www.netflix.com/cancelplan",
    "https://www.spotify.com/account/subscription/manage/",
    "https://help.disneyplus.com/es/article/disneyplus-cancel",
    "https://www.youtube.com/paid_memberships",
    "https://support.google.com/googleone/answer/9056360?hl=es",
    "https://play.google.com/store/account/subscriptions",
    "https://account.apple.com/account/manage/section/subscriptions",
    "https://account.microsoft.com/services/microsoft365",
    "https://www.playstation.com/es-es/support/store/cancel-ps-store-subscription/",
    "https://help.openai.com/es-es/articles/7232927-canceling-your-chatgpt-subscription",
    "https://claude.ai/settings/billing",
    "https://www.dropbox.com/account/billing",
    "https://support.deezer.com/hc/es/articles/214349245",
    "https://ayuda.filmin.es/es/support/solutions/articles/47001259971"
  ]);
  filas.forEach(b=>assert.match(b.f,/^2026-\d\d-\d\d$/));
});
test("el aviso sale una vez por cargo, por la notificación y en pantalla, y queda apuntado",()=>{
  const nat=[], toasts=[]; let s=con(vigilada(),fila("Cine en casa","2026-10-05",13.99,{id:"a1"}),fila("Cine en casa","2026-11-05",13.99,{id:"a2"}));
  const o={nat:{showNotification:x=>{ nat.push(x); return Promise.reject(new Error("sin permiso")); }},toast:f=>toasts.push(f()),set:f=>{ s=f(s); }};
  assert.equal(c.cbAvisa(s,o),true); assert.equal(s.subsAvisado.length,1);
  // Si el estado aún no se ha repintado, el mismo cargo no se repite: sale el otro.
  assert.equal(c.cbAvisa(Object.assign({},s,{subsAvisado:[]}),o),true);
  assert.equal(c.cbAvisa(s,o),false);
  // React puede pasar dos veces por el mismo cambio.
  let u=null; const w0=con(vigilada(),fila("Cine en casa","2026-12-04",13.99,{id:"a4"}));
  c.cbAvisa(w0,{toast:()=>{},set:f=>{ u=f(f(w0)); }}); assert.equal(u.subsAvisado.length,1);
  assert.equal(nat.length,2); assert.equal(toasts.length,2); assert.equal(s.subsAvisado.length,2);
  assert.notEqual(nat[0].tag,nat[1].tag);
  assert.match(nat[0].gotoTarget,/^exp\|13\.99\|Cine en casa$/); assert.match(nat[0].body,/Cine en casa.*13,99/); assert.equal(toasts[0],nat[0].body);
  // En el navegador, sin notificaciones, sale en pantalla.
  let w=con(vigilada(),fila("Cine en casa","2026-12-05",13.99,{id:"a3"})); assert.equal(c.cbAvisa(w,{toast:o.toast,set:f=>{ w=f(w); }}),true); assert.equal(toasts.length,3);
});
test("la puerta suma su botón a la respuesta de siempre y, si algo no carga, la deja como estaba",async()=>{
  const prueba=async(carga,botones)=>{
    let fn=()=>({tarjeta:{titulo:"x",botones:[{texto:"suyo"}]}});
    if(botones[0]) botones[0].puntos=r=>{ r.tarjeta.titulo="con puntos"; };
    const g={t:k=>k,Promise,window:{cbBotones:()=>botones},trozoCarga:carga,MC_CHAT:{pregunta:(id,x,f)=>{ assert.equal(id,"dinero"); const a=fn; fn=f; return a; }}};
    vm.runInNewContext(read("src/lazy/chat-bajas-puerta.js"),g);
    const r=(await fn()).tarjeta, l=Array.from(r.botones,b=>b.texto);
    assert.equal(r.titulo,l.includes("ver")?"con puntos":"x","los puntos van con el botón, y solo con él"); return l;
  };
  assert.deepEqual(await prueba(()=>Promise.resolve(),[{texto:"ver"}]),["suyo","ver"]);
  assert.deepEqual(await prueba(()=>Promise.resolve(),[]),["suyo"]);
  assert.deepEqual(await prueba(()=>Promise.reject(new Error("sin red")),[{texto:"ver"}]),["suyo"]);
});
test("en la tarjeta de una categoría sin subidas suyas, la puerta no pone el botón (vídeo del 28/12/2026)",async()=>{
  const prueba=async(dice)=>{
    let fn=()=>({datos:{id:"super"},tarjeta:{titulo:"x",botones:[{texto:"suyo"}]}});
    const botones=[{texto:"ver",puntos:()=>dice},{texto:"vigilo"}];
    const g={t:k=>k,Promise,window:{cbBotones:()=>botones},trozoCarga:()=>Promise.resolve(),MC_CHAT:{pregunta:(id,x,f)=>{ const a=fn; fn=f; return a; }}};
    vm.runInNewContext(read("src/lazy/chat-bajas-puerta.js"),g);
    return Array.from((await fn()).tarjeta.botones,b=>b.texto);
  };
  assert.deepEqual(await prueba(false),["suyo","vigilo"],"«Ver cuáles han subido» no es de esta tarjeta");
  assert.deepEqual(await prueba(undefined),["suyo","ver","vigilo"]);
});
