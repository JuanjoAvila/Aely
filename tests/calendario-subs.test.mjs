// Calendario de suscripciones (Gastos › Suscripciones, 23/12/2026): qué sale, qué día, cuánto y qué suma.
// Es la tabla de casos de la entrega: suscripción es lo que se puede cancelar mañana (móvil, luz o seguro
// son recibos), cada una sale UNA vez, lo que va dentro de un recibo no suma y lo que no se sabe es «—».
// Datos inventados; hoy es el 26/9/2026.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const order=JSON.parse(read("src/build-order.json"));
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>read("src/modules/"+f)).join("\n")));
vm.runInNewContext(read("src/lazy/calendario-logica.js"),c);
const AHORA=new Date("2026-09-26T12:00:00+02:00").getTime();
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };

let n=0;
const fila=(merchant,date,amount,p)=>Object.assign({id:"x"+(++n),date,amount,merchant,category:"ocio",source:"ob",ent:"revolut",status:"BOOK"},p);
// Un cobro al mes el mismo día, de mayo a septiembre (o los meses que se pidan).
const mensual=(merchant,dia,amount,p,meses=[5,6,7,8,9])=>meses.map(m=>fila(merchant,`2026-${String(m).padStart(2,"0")}-${String(dia).padStart(2,"0")}`,amount,p));
const estado=(expenses,p)=>Object.assign({accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:900},{id:"rv",ent:"revolut",role:"diario",value:300}],
  fixed:[],bankTx:[],debts:[],oneoffs:[],flows:[],goals:[],expenses},p);
const modelo=s=>c.csModelo(s,c.detectSubscriptions(s.expenses),AHORA);
const ym=(y,m)=>y*12+m-1;
const SEP=ym(2026,9), OCT=ym(2026,10), NOV=ym(2026,11);
// «nombre día importe estado», lo que se lee en la lista.
const lee=(M,k)=>M.mes(k).cobros.map(x=>[x.nombre,x.dia,x.imp,x.dentro?"dentro":x.pag?"pagada":"pendiente"].join(" "));
const igual=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);

test("qué es: manda lo marcado, luego la categoría y luego el nombre",()=>{
  const casos=[["Luz","ocio","sub","sub"],["NETFLIX.COM","ocio","recibo","recibo"],["Lo que sea","luz",null,"recibo"],["Lo que sea","seguros",null,"recibo"],
    ["Lo que sea","gaming",null,"sub"],["NETFLIX.COM","ocio",null,"sub"],["GOOGLE *YOUTUBEPREMIUM","otros",null,"sub"],["FIBRA MOVISTAR","ocio",null,"recibo"],
    ["Movistar Plus","ocio",null,"sub"],["ACREEDOR SINTETICO","recibos",null,"recibo"],["ACREEDOR SINTETICO","ocio",null,null],["Gimnasio Ejemplo","salud",null,null],["Digitalia","ocio",null,null]];
  casos.forEach(([nombre,cat,tipo,r])=>assert.equal(c.csTipo(nombre,cat,tipo),r,nombre+" · "+cat));
});

test("detectadas: la conocida suma, la dudosa pregunta y suma, y luz, fibra, seguro y alquiler no salen",()=>{
  const s=estado([...mensual("NETFLIX.COM",28,12.99,{},[5,6,7,8]),...mensual("Club Ejemplo",12,30,{category:"salud"}),
    ...mensual("Luz Ejemplo",5,60,{category:"luz"}),...mensual("FIBRA MOVISTAR",6,45),...mensual("Alquiler Ejemplo",1,500,{category:"vivienda"}),
    fila("Seguro Ejemplo","2025-10-03",240,{category:"seguros"}),fila("Seguro Ejemplo","2024-10-03",240,{category:"seguros"})]);
  const M=modelo(s);
  igual(lee(M,SEP),["Club Ejemplo 12 30 pagada","NETFLIX.COM 28 12.99 pendiente"]);
  assert.equal(M.mes(SEP).total,12.99,"lo que queda por pagar este mes");
  igual(lee(M,OCT),["Club Ejemplo 12 30 pendiente","NETFLIX.COM 28 12.99 pendiente"]);
  assert.equal(M.mes(OCT).total,42.99);
  assert.equal(M.mes(OCT).cobros[0].ojo,true); assert.equal(M.mes(OCT).cobros[1].ojo,false);
  assert.equal(M.ojos,1);
  igual(lee(M,ym(2026,8)),["Club Ejemplo 12 30 pagada","NETFLIX.COM 28 12.99 pagada"]);
  assert.equal(M.mes(ym(2026,8)).total,42.99,"un mes pasado dice lo pagado");
  igual(lee(M,ym(2026,3)),[]);
  assert.equal(M.mes(ym(2026,3)).total,0);
});

test("«Gasto suelto» se esconde; de baja, solo los meses ya cobrados; y si vuelve a cobrar, vuelve",()=>{
  const filas=mensual("NETFLIX.COM",10,12.99);
  igual(lee(modelo(estado(filas,{subsDismissed:["netflix.com"]})),SEP),[]);
  const ult=c.dateMs("2026-09-10");
  const baja=modelo(estado(filas,{subsBaja:{"netflix.com":ult}}));
  igual(lee(baja,SEP),["NETFLIX.COM 10 12.99 pagada"]); igual(lee(baja,OCT),[]); assert.equal(baja.ojos,0);
  const vuelve=modelo(estado(filas,{subsBaja:{"netflix.com":c.dateMs("2026-08-10")}}));
  igual(lee(vuelve,OCT),["NETFLIX.COM 10 12.99 pendiente"]); assert.equal(vuelve.item("netflix.com").vuelve,true); assert.equal(vuelve.ojos,1);
});

test("sin cobros hace meses no se anuncia; sin cobro el mes pasado, sí",()=>{
  igual(lee(modelo(estado(mensual("NETFLIX.COM",10,12.99,{},[2,3,4,5]))),OCT),[]);
  igual(lee(modelo(estado(mensual("NETFLIX.COM",10,12.99,{},[5,6,7]))),SEP),["NETFLIX.COM 10 12.99 pendiente"]);
});

test("anual, bimestral y semanal: cada una solo cuando cobra, con su importe entero",()=>{
  const anual=modelo(estado([fila("Adobe Ejemplo","2024-11-15",39.99),fila("Adobe Ejemplo","2025-11-15",39.99)]));
  igual(lee(anual,OCT),[]); igual(lee(anual,NOV),["Adobe Ejemplo 15 39.99 pendiente"]); igual(lee(anual,ym(2027,11)),["Adobe Ejemplo 15 39.99 pendiente"]);
  const bi=modelo(estado(mensual("Audible",20,15,{},[2,4,6,8])));
  igual(lee(bi,SEP),[]); igual(lee(bi,OCT),["Audible 20 15 pendiente"]); igual(lee(bi,NOV),[]);
  const sem=modelo(estado(["09-02","09-09","09-16","09-23"].map(d=>fila("Kindle Revista","2026-"+d,2.5))));
  igual(lee(sem,OCT),[7,14,21,28].map(d=>`Kindle Revista ${d} 2.5 pendiente`));
  assert.equal(sem.mes(OCT).total,10);
  assert.equal(sem.mes(SEP).total,2.5,"queda el del 30"); assert.equal(sem.mes(SEP).cobros.length,5);
});

test("día 31: vuelve a su día donde el mes lo tiene; un cobro del 1 no tapa el de fin de mes",()=>{
  const d31=modelo(estado([["05",31],["06",30],["07",31],["08",31]].map(([m,d])=>fila("NETFLIX.COM",`2026-${m}-${d}`,12.99))));
  igual(lee(d31,SEP),["NETFLIX.COM 30 12.99 pendiente"]); igual(lee(d31,OCT),["NETFLIX.COM 31 12.99 pendiente"]);
  const tarde=modelo(estado([fila("NETFLIX.COM","2026-05-28",12.99),fila("NETFLIX.COM","2026-06-28",12.99),fila("NETFLIX.COM","2026-07-28",12.99),fila("NETFLIX.COM","2026-09-01",12.99)]));
  igual(lee(tarde,SEP),["NETFLIX.COM 1 12.99 pagada","NETFLIX.COM 28 12.99 pendiente"]);
});

test("una subida: cuenta el último cobro y la serie vieja no sale como otra",()=>{
  const una=[...mensual("NETFLIX.COM",10,12.99,{},[5,6,7,8]),fila("NETFLIX.COM","2026-09-10",13.99)];
  igual(lee(modelo(estado(una)),OCT),["NETFLIX.COM 10 13.99 pendiente"]);
  const dos=[...mensual("NETFLIX.COM",10,9.99,{},[4,5,6,7]),...mensual("NETFLIX.COM",10,14.99,{},[8,9])];
  const M=modelo(estado(dos));
  igual(lee(M,OCT),["NETFLIX.COM 10 14.99 pendiente"]); igual(lee(M,SEP),["NETFLIX.COM 10 14.99 pagada"]);
  const tres=[...mensual("NETFLIX.COM",10,9.99,{},[4,5,6]),...mensual("NETFLIX.COM",10,14.99,{},[7,8,9])];
  igual(lee(modelo(estado(tres)),OCT),["NETFLIX.COM 10 14.99 pendiente"]);
  // De baja con el precio viejo y sigue cobrando con el nuevo: vuelve.
  const vuelta=modelo(estado(tres,{subsBaja:{"netflix.com#999":c.dateMs("2026-06-10")}}));
  assert.equal(vuelta.items[0].vuelve,true);
  igual(lee(modelo(estado(tres,{subsDismissed:["netflix.com"]})),SEP),[]);
  // La misma tienda con dos cosas a la vez son dos.
  igual(lee(modelo(estado([...mensual("Apple Music",8,10.99),...mensual("Apple Music",8,2.99)])),OCT),["Apple Music 8 10.99 pendiente","Apple Music 8 2.99 pendiente"]);
});

const f=(id,name,amount,day,p)=>Object.assign({id,name,amount,freq:"mes",day,account:"revolut"},p);

test("en Recibos y detectada sale una vez: por nombre, por enlace, y por palabra, céntimos y día",()=>{
  const cobros=mensual("NETFLIX.COM",10,12.99);
  igual(lee(modelo(estado(cobros,{fixed:[f("n","Netflix.com",12.99,10)]})),OCT),["Netflix.com 10 12.99 pendiente"]);
  const marca=cobros.map((e,i)=>i===4?Object.assign({},e,{reciboId:"t"}):e);
  igual(lee(modelo(estado(marca,{fixed:[f("t","La tele",12.99,10,{tipo:"sub"})]})),OCT),["La tele 10 12.99 pendiente"]);
  const musica=mensual("GC RE MUSICA EJ SL",12,10.99,{},[5,6,7,8]);
  igual(lee(modelo(estado(musica,{fixed:[f("m","Mi musica",10.99,12,{tipo:"sub"})]})),OCT),["Mi musica 12 10.99 pendiente"]);
  // Solo la palabra no basta: otro importe es otra suscripción.
  igual(lee(modelo(estado(musica,{fixed:[f("m","Mi musica",4.99,12,{tipo:"sub"})]})),OCT),["GC RE MUSICA EJ SL 12 10.99 pendiente","Mi musica 12 4.99 pendiente"]);
  igual(lee(modelo(estado(musica,{fixed:[f("m","Mi musica",10.99,25,{tipo:"sub"})]})),OCT),["GC RE MUSICA EJ SL 12 10.99 pendiente","Mi musica 25 10.99 pendiente"]);
  igual(lee(modelo(estado(musica,{fixed:[f("m","Netflix",10.99,12)]})),OCT),["GC RE MUSICA EJ SL 12 10.99 pendiente","Netflix 12 10.99 pendiente"],"mismo importe y día con otro nombre son dos");
  // Dos recibos suyos con el mismo nombre son dos.
  assert.equal(modelo(estado([],{fixed:[f("a","Netflix",5,3),f("b","Netflix",5,3)]})).mes(OCT).total,10);
});

test("lo que está en Recibos y es recibo no sale ni se pregunta, tampoco por su cargo del banco",()=>{
  const s=estado([...mensual("HIDRICAS SINTETICAS SA",8,41.2,{category:"hogar"}).map((e,i)=>i===4?Object.assign(e,{reciboId:"agua"}):e)],{fixed:[f("agua","Agua",41.2,8),f("g","Club Ejemplo",30,4)]});
  const M=modelo(s); igual(lee(M,SEP),[]); igual(lee(M,OCT),[]); assert.equal(M.ojos,0);
  // Pero si la misma tienda cobra además una suscripción conocida, esa sí sale.
  const apple=estado([...mensual("Apple Music",8,10.99),...mensual("Apple Music",20,49)],{fixed:[f("a","Apple Music",49,20,{tipo:"recibo"})]});
  igual(lee(modelo(apple),OCT),["Apple Music 8 10.99 pendiente"]);
  apple.fixed.push(f("b","Apple Music",5,3,{tipo:"recibo"}));
  igual(lee(modelo(apple),OCT),["Apple Music 8 10.99 pendiente"],"un recibo de otro importe no se la queda");
});

test("el recibo manda en importe, día, meses, pausa y prueba gratis, como en Recibos",()=>{
  const uno=p=>modelo(estado([],{fixed:[f("n","Netflix",12.99,10,p)]}));
  igual(lee(uno({soloMes:{[2026*12+10]:{amt:5,day:14}}}),OCT),["Netflix 14 5 pendiente"]);
  igual(lee(uno({pausedFrom:2026*12+10,pausedUntil:2026*12+11}),OCT),[]); igual(lee(uno({pausedFrom:2026*12+10,pausedUntil:2026*12+11}),NOV),["Netflix 10 12.99 pendiente"]);
  igual(lee(uno({pruebaHasta:"2026-11-05"}),OCT),[]); igual(lee(uno({pruebaHasta:"2026-11-05"}),NOV),["Netflix 5 12.99 pendiente"]);
  igual(lee(uno({freq:"trimestral"}),OCT),["Netflix 10 12.99 pendiente"]); igual(lee(uno({freq:"trimestral"}),NOV),[]);
  igual(lee(uno({freq:"anual",months:[11],amount:60}),OCT),[]); igual(lee(uno({freq:"anual",months:[11],amount:60}),NOV),["Netflix 10 60 pendiente"]);
  igual(lee(uno({}),ym(2026,8)),[],"un mes pasado no se inventa el cobro");
  igual(lee(uno({}),SEP),["Netflix 10 12.99 pendiente"],"pasó su día y no hay cobro: sigue pendiente");
});

test("lo que no se sabe es «—»: sin importe no suma y sin día no tiene casilla",()=>{
  const M=modelo(estado([],{fixed:[f("n","Netflix",0,10),f("s","Spotify",5,null)]}));
  igual(M.mes(OCT).cobros.map(x=>[x.nombre,x.dia,x.imp]),[["Netflix",10,null],["Spotify",null,5]]); assert.equal(M.mes(OCT).total,5);
  assert.equal(modelo(estado([],{fixed:[f("n","Netflix",0,10)]})).mes(OCT).total,null);
  igual(modelo(estado([],{fixed:[f("n","Netflix",3,null,{freq:"semana"})]})).mes(OCT).cobros.map(x=>[x.dia,x.imp]),[[null,null]]);
});

test("un recibo a medias cuenta su parte, y pagado se ve pagado",()=>{
  const cobros=mensual("Netflix",10,12.99,{},[7,8,9]).map(e=>Object.assign(e,{reciboId:"n"}));
  const M=modelo(estado(cobros,{fixed:[f("n","Netflix",6.5,10,{bankAmount:12.99,shared:true})]}));
  igual(lee(M,OCT),["Netflix 10 6.5 pendiente"]); igual(lee(M,SEP),["Netflix 10 6.5 pagada"]);
});

const movil=f("mo","Movil Ejemplo",45,15,{account:"sabadell"});
test("dentro de un recibo: el día del recibo, sin importe y sin sumar; si se cobra suelta, una vez y aviso",()=>{
  const va={id:"v",nombre:"Netflix",category:"suscripciones",recibo:"mo"};
  const sola=modelo(estado([],{fixed:[movil],subsDentro:[va]}));
  igual(lee(sola,OCT),["Netflix 15  dentro"]); assert.equal(sola.mes(OCT).total,0); assert.equal(sola.mes(OCT).cobros[0].con,"Movil Ejemplo"); assert.equal(sola.ojos,0);
  igual(lee(sola,ym(2026,8)),[],"un mes pasado sin pagar el recibo no la enseña");
  const cobros=mensual("NETFLIX.COM",10,12.99);
  const doble=modelo(estado(cobros,{fixed:[movil],subsDentro:[va]}));
  igual(lee(doble,OCT),["NETFLIX.COM 10 12.99 pendiente"]); assert.equal(doble.mes(OCT).cobros[0].dos,true); assert.equal(doble.mes(OCT).total,12.99); assert.equal(doble.ojos,1);
  const distintas=modelo(estado(cobros,{fixed:[movil],subsDentro:[Object.assign({distinta:true},va)]}));
  igual(lee(distintas,OCT),["NETFLIX.COM 10 12.99 pendiente","Netflix 15  dentro"]); assert.equal(distintas.mes(OCT).cobros[0].dos,false); assert.equal(distintas.ojos,0);
  const baja=modelo(estado(cobros,{fixed:[movil],subsDentro:[va],subsBaja:{"netflix.com":c.dateMs("2026-09-10")}}));
  igual(lee(baja,OCT),["Netflix 15  dentro"]); igual(lee(baja,ym(2026,8)),["NETFLIX.COM 10 12.99 pagada"]); assert.equal(baja.mes(SEP).cobros[0].dos,false);
  // «Vídeo» no es el nombre de nadie: no se empareja por la palabra, solo por la clave que se eligió.
  const gen=estado(mensual("GC VIDEO EJ",10,4),{fixed:[movil],subsDentro:[{id:"v",nombre:"Vídeo",recibo:"mo"}]});
  assert.equal(modelo(gen).mes(OCT).cobros.length,2);
  gen.subsDentro=[{id:"v",nombre:"Vídeo",recibo:"mo",clave:"gc video ej"}];
  assert.equal(modelo(gen).mes(OCT).cobros[0].dos,true);
});

test("dentro de un recibo borrado, en pausa o que ese mes no toca",()=>{
  const va={id:"v",nombre:"Netflix",recibo:"mo"};
  const huerfana=modelo(estado([],{subsDentro:[va]}));
  igual(huerfana.mes(SEP).cobros.map(x=>[x.dia,x.imp,x.sinRecibo]),[[null,null,true]]); assert.equal(huerfana.ojos,1); igual(lee(huerfana,OCT),[]);
  igual(lee(modelo(estado([],{fixed:[Object.assign({},movil,{pausedFrom:2026*12+10,pausedUntil:2026*12+11})],subsDentro:[va]})),OCT),[]);
  igual(lee(modelo(estado([],{fixed:[Object.assign({},movil,{freq:"trimestral"})],subsDentro:[va]})),NOV),[]);
  igual(lee(modelo(estado([],{fixed:[movil],subsDentro:[Object.assign({desde:NOV},va)]})),OCT),[]);
});

test("mirar no toca el estado",()=>{
  const s=estado([...mensual("NETFLIX.COM",10,12.99),...mensual("Club Ejemplo",12,30,{category:"salud"})],{fixed:[movil,f("s","Spotify",5,3)],subsDentro:[{id:"v",nombre:"Netflix",recibo:"mo"}]});
  const antes=JSON.stringify(s), M=modelo(s); for(let k=SEP-14;k<SEP+14;k++) M.mes(k);
  assert.equal(JSON.stringify(s),antes);
});
