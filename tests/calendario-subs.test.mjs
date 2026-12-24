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
// `tipo` en un recibo de estas pruebas es lo que él marcó: se guarda en `subsDentro`, no en el recibo.
const marca=(id,tipo,en=1)=>({id:"t-"+id+en,fijo:id,tipo,en});
const marcado=s=>{ const m=(s.fixed||[]).filter(f=>f.tipo); return m.length?Object.assign({},s,{fixed:s.fixed.map(f=>{ const n=Object.assign({},f); delete n.tipo; return n; }),subsDentro:(s.subsDentro||[]).concat(m.map(f=>marca(f.id,f.tipo)))}):s; };
const modelo=crudo=>{ const s=marcado(crudo); return c.csModelo(s,c.detectSubscriptions(s.expenses),AHORA); };
const modeloCrudo=s=>c.csModelo(s,c.detectSubscriptions(s.expenses),AHORA);
const ym=(y,m)=>y*12+m-1;
const SEP=ym(2026,9), OCT=ym(2026,10), NOV=ym(2026,11);
// «nombre día importe estado», lo que se lee en la lista.
const lee=(M,k)=>M.mes(k).cobros.map(x=>[x.nombre,x.dia,x.imp,x.dentro?"dentro":x.pag?"pagada":"pendiente"].join(" "));
const igual=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),b);

test("qué es: manda lo marcado, luego la categoría y luego el nombre",()=>{
  const casos=[["Luz","ocio","sub","sub"],["NETFLIX.COM","ocio","recibo","recibo"],["Lo que sea","luz",null,"recibo"],["Lo que sea","seguros",null,"recibo"],
    ["Lo que sea","gaming",null,"sub"],["NETFLIX.COM","ocio",null,"sub"],["GOOGLE *YOUTUBEPREMIUM","otros",null,"sub"],["FIBRA MOVISTAR","ocio",null,"recibo"],
    ["Movistar Plus","ocio",null,"sub"],["ACREEDOR SINTETICO","recibos",null,"recibo"],["ACREEDOR SINTETICO","ocio",null,null],["Gimnasio Ejemplo","salud",null,null],["Digitalia","ocio",null,null],
    // La marca que también cobra compras, y la categoría que contradice al nombre: se pregunta.
    ["APPLE.COM/BILL","ocio",null,null],["ADOBE","otros",null,null],["APPLE CARE","otros",null,null],["GOOGLE","otros",null,null],["AMAZON PRIME","ocio",null,"sub"],["AMAZON","compras",null,null],
    ["FIBRA MOVISTAR","suscripciones",null,null],["Movistar Plus","telefonia",null,null]];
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
  assert.equal(M.ojos,2,"el club y lo que incluya la fibra");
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

test("la anual que baila de día se espera el más tardío, y al confirmarla no se mueve",()=>{
  const cobros=["2024-09-02","2025-09-03","2026-09-01"].map(d=>fila("Antivirus Sintético",d,39.99)), SEP27=ym(2027,9);
  igual(lee(modelo(estado(cobros)),SEP),["Antivirus Sintético 1 39.99 pagada"]);
  igual(lee(modelo(estado(cobros)),SEP27),["Antivirus Sintético 3 39.99 pendiente"]);
  const ya=modelo(estado(cobros,{fixed:[{id:"a",name:"Antivirus Sintético",amount:39.99,freq:"anual",months:[9],day:3,account:"sabadell",category:"ocio",tipo:"sub"}]}));
  igual(lee(ya,SEP),["Antivirus Sintético 1 39.99 pagada"]);
  igual(lee(ya,SEP27),["Antivirus Sintético 3 39.99 pendiente"]);
});

test("día 31: vuelve a su día donde el mes lo tiene; un cobro del 1 no tapa el de fin de mes",()=>{
  const d31=modelo(estado([["05",31],["06",30],["07",31],["08",31]].map(([m,d])=>fila("NETFLIX.COM",`2026-${m}-${d}`,12.99))));
  igual(lee(d31,SEP),["NETFLIX.COM 30 12.99 pendiente"]); igual(lee(d31,OCT),["NETFLIX.COM 31 12.99 pendiente"]);
  const tarde=modelo(estado([fila("NETFLIX.COM","2026-05-28",12.99),fila("NETFLIX.COM","2026-06-28",12.99),fila("NETFLIX.COM","2026-07-28",12.99),fila("NETFLIX.COM","2026-09-01",12.99)]));
  igual(lee(tarde,SEP),["NETFLIX.COM 1 12.99 pagada","NETFLIX.COM 28 12.99 pendiente"]);
  // Si cambia de día de verdad, manda el nuevo.
  const dias=(l)=>lee(modelo(estado(l.map(([m,d])=>fila("NETFLIX.COM",`2026-0${m}-${d}`,12.99)))),OCT);
  igual(dias([[6,20],[7,20],[8,20],[9,15]]),["NETFLIX.COM 15 12.99 pendiente"]);
  igual(dias([[5,31],[6,30],[8,"03"],[9,"03"]]),["NETFLIX.COM 3 12.99 pendiente"],"dos veces seguidas a primeros ya no es un retraso");
});

test("una subida en la misma cuenta: cuenta el último cobro y la serie vieja no sale como otra",()=>{
  const A={obAcc:"ES01"};
  const una=[...mensual("NETFLIX.COM",10,12.99,A,[4,5,6,7]),...mensual("NETFLIX.COM",10,13.99,A,[8,9])];
  igual(lee(modelo(estado(una)),OCT),["NETFLIX.COM 10 13.99 pendiente"]);
  igual(lee(modelo(estado(una.slice(0,-1))),OCT),["NETFLIX.COM 10 12.99 pendiente"],"con uno solo todavía no se sabe");
  const dos=[...mensual("NETFLIX.COM",10,9.99,A,[4,5,6,7]),...mensual("NETFLIX.COM",10,14.99,A,[8,9])];
  const M=modelo(estado(dos));
  igual(lee(M,OCT),["NETFLIX.COM 10 14.99 pendiente"]); igual(lee(M,SEP),["NETFLIX.COM 10 14.99 pagada"]);
  const tres=[...mensual("NETFLIX.COM",10,9.99,A,[4,5,6]),...mensual("NETFLIX.COM",10,14.99,A,[7,8,9])];
  igual(lee(modelo(estado(tres)),OCT),["NETFLIX.COM 10 14.99 pendiente"]);
  // De baja con el precio viejo y sigue cobrando con el nuevo: vuelve.
  const vuelta=modelo(estado(tres,{subsBaja:{"netflix.com#999":c.dateMs("2026-06-10")}}));
  assert.equal(vuelta.items[0].vuelve,true);
  igual(lee(modelo(estado(tres,{subsDismissed:["netflix.com"]})),SEP),[]);
  // La misma tienda con dos cosas a la vez son dos, también si una empezó después.
  assert.equal(modelo(estado([...mensual("NETFLIX.COM",10,9.99,A,[4,5,6,7,8,9]),...mensual("NETFLIX.COM",10,14.99,A,[6,7,8,9])])).mes(OCT).total,24.98);
  igual(lee(modelo(estado([...mensual("Apple Music",8,10.99),...mensual("Apple Music",8,2.99)])),OCT),["Apple Music 8 10.99 pendiente","Apple Music 8 2.99 pendiente"]);
});

test("dos precios del mismo comercio: seguidos es una, a la vez son dos, y si se pisan en el cambio se pregunta",()=>{
  const T="TIENDA EJEMPLO", mes=(a,l,p)=>mensual(T,7,a,Object.assign({obAcc:"ES01"},p),l);
  const dos=modelo(estado([...mes(9.99,[4,5,6,7,8,9]),...mes(14.99,[6,7,8,9])]));
  igual(lee(dos,OCT),[T+" 7 14.99 pendiente",T+" 7 9.99 pendiente"]); assert.equal(dos.items.some(x=>x.duda),false);
  igual(lee(dos,ym(2026,8)),[T+" 7 14.99 pagada",T+" 7 9.99 pagada"],"cada una con sus cobros"); igual(lee(dos,ym(2026,5)),[T+" 7 9.99 pagada"]);
  // Una sube por encima de la otra: sigue siendo ella, y la otra no se toca.
  const cruza=modelo(estado([...mes(9.99,[4,5,6]),...mes(15.99,[7,8,9]),...mes(12.99,[4,5,6,7,8,9])]));
  igual(lee(cruza,OCT),[T+" 7 15.99 pendiente",T+" 7 12.99 pendiente"]); igual(lee(cruza,ym(2026,5)),[T+" 7 12.99 pagada",T+" 7 9.99 pagada"]);
  // En otro banco no es una subida.
  assert.equal(modelo(estado([...mes(9.99,[5,6,7]),...mes(14.99,[8,9,10].map(m=>m-2),{ent:"trade_republic"})])).items.length,2);
  const banco=modelo(estado([...mes(9.99,[4,5,6,7]),...mes(14.99,[8,9],{ent:"trade_republic"})])); igual(lee(banco,SEP),[T+" 7 9.99 pendiente"]);
  // Se pisan un mes: las dos, y se pregunta.
  const pisa=[...mes(9.99,[4,5,6,7]),...mes(14.99,[7,8,9])], P=modelo(estado(pisa));
  assert.equal(P.mes(OCT).total,24.98); assert.equal(P.items.filter(x=>x.duda).length,1); assert.equal(P.ojos,2);
  const sube=P.items.find(x=>x.duda), vieja=sube.duda.item; assert.equal(sube.clave,"tienda ejemplo#1499"); assert.equal(vieja.clave,"tienda ejemplo#999");
  const una=modelo(estado(pisa,{subsDentro:[{id:"q",clave:sube.clave,con:vieja.clave,misma:true}]}));
  igual(lee(una,OCT),[T+" 7 14.99 pendiente"]); assert.equal(una.mes(ym(2026,7)).total,24.98,"lo cobrado aquel mes no se pierde");
  const son2=modelo(estado(pisa,{subsDentro:[{id:"q",clave:sube.clave,con:vieja.clave,misma:false}]}));
  assert.equal(son2.mes(OCT).total,24.98); assert.equal(son2.items.some(x=>x.duda),false);
  assert.equal(modelo(estado(pisa,{subsBaja:{[vieja.clave]:c.dateMs("2026-07-07")}})).items.some(x=>x.duda),false,"con la vieja de baja no hay duda");
  // Con dos cobros nuevos aún no se sabe: el que coincidió con la vieja no la estira.
  igual(lee(modelo(estado([...mes(9.99,[4,5,6,7,8]),...mes(14.99,[8,9])])),SEP),[T+" 7 9.99 pendiente"]);
});

// Lo que rechazó el repaso del 23/12: seis cobros de 12,99 en una cuenta y una compra de 19,99 en otra del MISMO banco.
const N="NETFLIX.COM", n12=(p,l=[4,5,6,7,8])=>mensual(N,10,12.99,p,l), A1={obAcc:"ES01"}, A2={obAcc:"ES02"};
const pinta=(s)=>{ const M=modelo(s); return [lee(M,SEP),lee(M,OCT),M.items.filter(x=>x.duda).length]; };
const quieta=[["NETFLIX.COM 10 12.99 pendiente"],["NETFLIX.COM 10 12.99 pendiente"],0];
test("un cobro de otra cuenta no es de la serie: ni la paga ni le cambia el precio, con uno, dos o tres",()=>{
  igual(pinta(estado([...n12(A1),...mensual(N,10,19.99,A2,[9])])),quieta);
  igual(pinta(estado([...n12(A1,[3,4,5,6,7]),...mensual(N,10,19.99,A2,[8,9])])),quieta);
  // Con tres ya es otra suscripción: las dos, y no se pregunta lo que se sabe.
  igual(pinta(estado([...n12(A1,[3,4,5,6,7,8,9]),...mensual(N,10,19.99,A2,[7,8,9])])),[["NETFLIX.COM 10 19.99 pagada","NETFLIX.COM 10 12.99 pagada"],["NETFLIX.COM 10 19.99 pendiente","NETFLIX.COM 10 12.99 pendiente"],0]);
  igual(pinta(estado([...n12(A1,[2,3,4,5,6]),...mensual(N,10,19.99,A2,[7,8,9])]))[2],0);
  assert.equal(modelo(estado([...n12(A1,[4,5,6,7]),...mensual(N,10,19.99,A2,[8,9])])).items[0].serie.ultimo,12.99,"lo que pasa a Recibos");
  // Un importe casi igual entra en el mismo grupo del detector, y tampoco vale.
  igual(pinta(estado([...n12(A1),...mensual(N,10,13.49,A2,[9])])),quieta);
  igual(pinta(estado([...n12(A1,[3,4,5,6,7]),...mensual(N,10,13.49,A2,[8,9])])),quieta);
  // La misma cuenta escrita con espacios es la misma.
  igual(pinta(estado([...n12({obAcc:"ES 01"},[4,5,6,7]),...mensual(N,10,19.99,A1,[8,9])]))[1],["NETFLIX.COM 10 19.99 pendiente"]);
});

test("en su cuenta, un cobro suelto más caro no le cambia el precio; dos seguidos, sí; una retención, nunca",()=>{
  igual(pinta(estado([...n12(A1),...mensual(N,10,19.99,A1,[9])])),quieta);
  igual(pinta(estado([...n12(A1,[3,4,5,6,7]),...mensual(N,10,19.99,A1,[8,9])])),[["NETFLIX.COM 10 19.99 pagada"],["NETFLIX.COM 10 19.99 pendiente"],0]);
  igual(pinta(estado([...n12(A1,[2,3,4,5,6]),...mensual(N,10,19.99,A1,[7,8,9])])),[["NETFLIX.COM 10 19.99 pagada"],["NETFLIX.COM 10 19.99 pendiente"],0]);
  [{status:"PDNG"},{status:undefined,obPending:true}].forEach(p=>[15.99,13.49].forEach(x=>{
    igual(pinta(estado([...n12(A1),...mensual(N,10,x,Object.assign({},A1,p),[9])])),quieta);
  }));
  igual(pinta(estado([...n12(A1,[3,4,5,6,7]),...mensual(N,10,15.99,A1,[8]),...mensual(N,10,15.99,Object.assign({status:"PDNG"},A1),[9])])),quieta);
});

// El segundo NO del repaso: el detector junta en el mismo grupo lo que no pasa del 10 %, y por ahí uno solo sí cambiaba el precio.
test("un cobro suelto con otro precio no cambia nada, sea poco o mucho lo que cambia; dos seguidos y firmes, sí",()=>{
  const suyas=[["misma cuenta",A1,A1],["sin saber",{},{}],["una sin saber",A1,{}]], otras=[["otra cuenta",A1,A2],["otro banco",A1,{ent:"trade_republic"}]];
  [12.49,11.99,13.49,14.29,14.3,15.99,19.99].forEach(x=>{
    suyas.concat(otras).forEach(([q,a,b])=>{
      igual(pinta(estado([...n12(a),...mensual(N,10,x,b,[9])])),quieta);
      // El de en medio que no se repite tampoco cuenta, y después todo sigue como estaba.
      const M=modelo(estado([...n12(a,[4,5,6,7]),...mensual(N,10,x,b,[8]),...n12(a,[9])]));
      igual([lee(M,SEP),lee(M,OCT)],[["NETFLIX.COM 10 12.99 pagada"],["NETFLIX.COM 10 12.99 pendiente"]]);
    });
    igual(pinta(estado([...n12(A1,[3,4,5,6,7]),...mensual(N,10,x,A1,[8,9])])),[[`NETFLIX.COM 10 ${x} pagada`],[`NETFLIX.COM 10 ${x} pendiente`],0]);
    otras.forEach(([q,a,b])=>igual(pinta(estado([...n12(a,[3,4,5,6,7]),...mensual(N,10,x,b,[8,9])])),quieta));
    // Dos el mismo día no son dos meses, y uno firme con otro retenido tampoco.
    igual(pinta(estado([...n12(A1),...mensual(N,10,x,A1,[9]),...mensual(N,10,x,A1,[9])])),quieta);
    igual(pinta(estado([...n12(A1,[3,4,5,6,7]),...mensual(N,10,x,A1,[8]),...mensual(N,10,x,Object.assign({obPending:true},A1),[9])])),quieta);
  });
  // La que cobra cada mes una cifra distinta no tiene precio que guardar: cuenta la que llega y se espera la de en medio, como en la lista de antes.
  igual(pinta(estado([20.12,20.95,19.4,20.8,20.3].map((x,i)=>fila(N,`2026-0${i+5}-10`,x,A1)))),[["NETFLIX.COM 10 20.3 pagada"],["NETFLIX.COM 10 20.3 pendiente"],0]);
});

test("una retención no está cobrada, tampoco por el mismo importe; al firmarse, sí",()=>{
  [A1,A2,{}].forEach(b=>[{status:"PDNG"},{status:undefined,obPending:true},{status:"PDNG",obPending:true}].forEach(p=>{
    igual(pinta(estado([...n12(A1),...mensual(N,10,12.99,Object.assign({},b,p),[9])])),quieta);
  }));
  igual(pinta(estado(n12(A1,[4,5,6,7,8,9]))),[["NETFLIX.COM 10 12.99 pagada"],["NETFLIX.COM 10 12.99 pendiente"],0]);
  // Retenida y firme el mismo mes: una vez.
  igual(pinta(estado([...n12(A1,[4,5,6,7,8,9]),...mensual(N,10,12.99,{obAcc:"ES01",obPending:true},[9])]))[0],["NETFLIX.COM 10 12.99 pagada"]);
  // Si todas siguen retenidas se anuncia, pero no hay nada pagado.
  igual(pinta(estado(n12({obPending:true},[5,6,7,8,9]))),quieta);
  // En Recibos manda el recibo, que con la retención en el extracto tampoco se da por pagado.
  const ret=mensual(N,10,12.99,{obAcc:"ES01",status:undefined,obPending:true,extId:"R9"},[9]);
  igual(lee(modelo(estado([...n12(A1),...ret],{bankTx:[{id:"R9",ent:"revolut",date:"2026-09-10",amount:12.99,merchant:N,status:"PDNG",acc:"ES01"}],fixed:[f("n","Netflix.com",12.99,10)]})),SEP),["Netflix.com 10 12.99 pendiente"]);
});

test("sin saberse la cuenta manda el precio de antes; con tres salen como en la lista de antes, y con su recibo no se cuentan dos veces",()=>{
  igual(pinta(estado([...n12(),...mensual(N,10,19.99,{},[9])])),quieta);
  igual(pinta(estado([...n12({},[3,4,5,6,7]),...mensual(N,10,19.99,{},[8,9])])),quieta);
  igual(pinta(estado([...n12(),...mensual(N,10,13.49,{},[9])]))[1],["NETFLIX.COM 10 12.99 pendiente"]);
  igual(pinta(estado([...n12({},[3,4,5,6,7]),...mensual(N,10,13.49,{},[8,9])]))[1],["NETFLIX.COM 10 13.49 pendiente"]);
  // La de antes lleva tres meses sin cobrar: se queda en los suyos y solo se anuncia la nueva.
  const tres=[...n12({},[3,4,5,6]),...mensual(N,10,19.99,{},[7,8,9])], M=modelo(estado(tres));
  igual(lee(M,OCT),["NETFLIX.COM 10 19.99 pendiente"]); igual(lee(M,ym(2026,5)),["NETFLIX.COM 10 12.99 pagada"]);
  // Ya en Recibos, con el precio de antes o con el nuevo: es ese recibo y no se cuenta dos veces.
  [12.99,19.99].forEach(x=>igual(lee(modelo(estado(tres,{fixed:[f("n","Netflix.com",x,10)]})),OCT),[`Netflix.com 10 ${x} pendiente`]));
  // Lo anual no espera otro año para creerse el precio.
  const anual=p=>modelo(estado([fila("Adobe Ejemplo","2024-11-15",39.99),fila("Adobe Ejemplo","2025-11-15",42,p)])).items[0].serie.ultimo;
  assert.equal(anual({}),42); assert.equal(anual({ent:"trade_republic"}),39.99);
});

test("lo que se decidió de una serie no salta a otra del mismo comercio",()=>{
  const T="TIENDA EJEMPLO", v=mensual(T,7,9.99,{},[4,5,6,7,8,9]), nueva=mensual(T,7,14.99,{},[6,7,8,9]);
  // Antes de la cara, la barata era la clave pelada; después lo es la cara.
  const it=modelo(estado(v)).items[0]; assert.equal(it.key,"tienda ejemplo"); assert.equal(it.clave,"tienda ejemplo#999");
  igual(lee(modelo(estado([...v,...nueva],{subsDismissed:[it.key,it.clave]})),OCT),[T+" 7 14.99 pendiente"]);
  const ms=c.dateMs("2026-09-07"), b=modelo(estado([...v,...nueva],{subsBaja:{[it.key]:ms,[it.clave]:ms}}));
  igual(lee(b,OCT),[T+" 7 14.99 pendiente"]);
  // Lo guardado antes, sin importe, vale como siempre.
  igual(lee(modelo(estado(v,{subsDismissed:[it.key]})),OCT),[]);
  assert.equal(modelo(estado(v,{subsDismissed:["otra tienda#999"]})).items.length,1,"el mismo importe en otra tienda no la esconde");
  // Dentro de un recibo: «Musica Alfa» no es «MUSICA BETA», y no se dice que la pague dos veces.
  const d=modelo(estado(mensual("MUSICA BETA",12,10.99),{fixed:[f("mo","Movil Ejemplo",45,15)],subsDentro:[{id:"a",nombre:"Musica Alfa",recibo:"mo"}]}));
  assert.equal(d.mes(OCT).cobros.length,2); assert.equal(d.mes(OCT).cobros.some(x=>x.dos),false);
});

const f=(id,name,amount,day,p)=>Object.assign({id,name,amount,freq:"mes",day,account:"revolut"},p);

test("en Recibos y detectada sale una vez: por nombre o por enlace; parecerse no basta y se pregunta",()=>{
  const cobros=mensual("NETFLIX.COM",10,12.99);
  igual(lee(modelo(estado(cobros,{fixed:[f("n","Netflix.com",12.99,10)]})),OCT),["Netflix.com 10 12.99 pendiente"]);
  const enlazado=cobros.map((e,i)=>i===4?Object.assign({},e,{reciboId:"t"}):e);
  igual(lee(modelo(estado(enlazado,{fixed:[f("t","La tele",12.99,10,{tipo:"sub"})]})),OCT),["La tele 10 12.99 pendiente"]);
  const musica=mensual("GC RE MUSICA EJ SL",12,10.99,{},[5,6,7,8]);
  // Palabra, céntimos y día iguales: las dos, sumando las dos, y «¿Es la misma?». Contestar la une o deja de preguntar.
  const mia=f("m","Mi musica",10.99,12,{tipo:"sub"}), K="gc re musica ej sl#1099";
  const parecida=modelo(estado(musica,{fixed:[mia]}));
  igual(lee(parecida,OCT),["GC RE MUSICA EJ SL 12 10.99 pendiente","Mi musica 12 10.99 pendiente"]); assert.equal(parecida.mes(OCT).total,21.98);
  assert.equal(parecida.mes(OCT).cobros[0].duda,true); assert.equal(parecida.items.find(x=>x.duda).duda.recibo.id,"m"); assert.equal(parecida.items.find(x=>x.duda).clave,K);
  assert.equal(modelo(estado(mensual("GC RE MUSICA EJ SL",12,10.99,{category:"suscripciones"}),{fixed:[mia]})).ojos,1);
  const si=modelo(estado(musica,{fixed:[mia],subsDentro:[{id:"q",clave:K,recibo:"m",misma:true}]}));
  igual(lee(si,OCT),["Mi musica 12 10.99 pendiente"]); igual(lee(si,ym(2026,8)),["Mi musica 12 10.99 pagada"]); assert.equal(si.ojos,0);
  const no=modelo(estado(mensual("GC RE MUSICA EJ SL",12,10.99,{category:"suscripciones"}),{fixed:[mia],subsDentro:[{id:"q",clave:K,recibo:"m",misma:false}]}));
  assert.equal(no.mes(OCT).total,21.98); assert.equal(no.ojos,0);
  // Solo la palabra no basta: otro importe es otra suscripción.
  igual(lee(modelo(estado(musica,{fixed:[f("m","Mi musica",4.99,12,{tipo:"sub"})]})),OCT),["GC RE MUSICA EJ SL 12 10.99 pendiente","Mi musica 12 4.99 pendiente"]);
  igual(lee(modelo(estado(musica,{fixed:[f("m","Mi musica",10.99,25,{tipo:"sub"})]})),OCT),["GC RE MUSICA EJ SL 12 10.99 pendiente","Mi musica 25 10.99 pendiente"]);
  igual(lee(modelo(estado(musica,{fixed:[f("m","Netflix",10.99,12)]})),OCT),["GC RE MUSICA EJ SL 12 10.99 pendiente","Netflix 12 10.99 pendiente"],"mismo importe y día con otro nombre son dos");
  // Dos servicios que cuestan igual el mismo día son dos: un recibo solo explica una serie.
  const beta=mensual("MUSICA BETA",12,10.99,{},[5,6,7,8]), alfa=f("m","Musica Alfa",10.99,12,{tipo:"sub"});
  const dosM=modelo(estado([...mensual("MUSICA ALFA",12,10.99,{},[5,6,7,8]),...beta],{fixed:[alfa]}));
  igual(lee(dosM,OCT),["MUSICA BETA 12 10.99 pendiente","Musica Alfa 12 10.99 pendiente"]); assert.equal(dosM.mes(OCT).total,21.98);
  assert.equal(dosM.items.some(x=>x.duda),false,"el recibo ya tiene la suya: no hay nada que preguntar");
  // Con otro importe, otro día u otro nombre no se pregunta; ni por un recibo que ya tiene la suya, aunque haya subido.
  [f("m","Mi musica",4.99,12,{tipo:"sub"}),f("m","Mi musica",10.99,25,{tipo:"sub"}),f("m","Netflix",10.99,12)].forEach(x=>assert.equal(modelo(estado(musica,{fixed:[x]})).items.some(i=>i.duda),false,x.name));
  const subio=modelo(estado([...mensual("MUSICA ALFA",12,16.99,{},[5,6,7,8]),...beta],{fixed:[alfa]})); assert.equal(subio.mes(OCT).cobros.length,2); assert.equal(subio.items.some(x=>x.duda),false);
  // En otro banco son dos, y tampoco se pregunta.
  const otro=modelo(estado(musica.map((e)=>Object.assign({},e,{ent:"trade_republic"})),{fixed:[mia]}));
  assert.equal(otro.mes(OCT).total,21.98); assert.equal(otro.items.some(x=>x.duda),false);
  // El mismo nombre con otro precio, o con otro día, es ella; con las dos cosas distintas es otra.
  const spoti=(amount,day)=>modelo(estado(mensual("Spotify",12,10.99),{fixed:[f("s","Spotify",amount,day)]})).mes(OCT).total;
  assert.equal(spoti(8.99,12),8.99); assert.equal(spoti(10.99,25),10.99); assert.equal(spoti(49,25),59.99);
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

/* Si un recibo está pagado lo dice Recibos (23/12/2026): con 13,99 € cobrados y el recibo en 13,49 €, el calendario lo daba
   por pagado y Plan seguía pidiendo 13,49 €. Plan y calendario, del mismo estado, tienen que pedir lo mismo
   por cada recibo; lo que solo está detectado se suma aparte, que Plan no lo conoce. */
const plan=(s,m,hoy)=>{ const p=c.planChargesMonth(s,m,2026,hoy); return {falta:Math.round(p.pendingBillsTotal*100)/100,dias:p.pendingBills.map(x=>x.day)}; };
const cuadra=(s,q)=>{ const M=modelo(s); [[SEP,9,26],[OCT,10,0],[NOV,11,0]].forEach(([k,m,hoy])=>{ const p=plan(marcado(s),m,hoy), todo=M.mes(k).cobros.filter(x=>!x.pag), faltan=todo.filter(x=>x.item.fijo), suma=l=>Math.round(l.reduce((t,x)=>t+x.imp,0)*100)/100;
  assert.equal(suma(faltan),p.falta,q+", mes "+m); assert.equal(M.mes(k).total||0,suma(todo)); igual(faltan.map(x=>x.dia),JSON.parse(JSON.stringify(p.dias))); }); return M; };
const precios=(...l)=>l.map((x,i)=>mensual("NETFLIX.COM",10,x,{obAcc:"a1"},[10-l.length+i])[0]);
const rec=(x,p)=>({fixed:[f("n","NETFLIX.COM",x,10,Object.assign({tipo:"sub"},p))]});

test("el cobro que no paga el recibo va aparte y el recibo sigue pendiente, como en Plan",()=>{
  for(const l of [[12.99,12.99,12.99,13.49,13.99],[12.99,13.49,13.99]]){
    const M=cuadra(estado(precios(...l),rec(13.49)),l.join("-")), sep=M.mes(SEP).cobros;
    igual(lee(M,SEP),["NETFLIX.COM 10 13.99 pagada","NETFLIX.COM 10 13.49 pendiente"]); igual(sep.map(x=>!!x.suelto),[true,false]);
    assert.equal(M.mes(SEP).total,13.49); igual(lee(M,OCT),["NETFLIX.COM 10 13.49 pendiente"]);
  }
  // Con el precio del recibo cobrado, una línea y pagada; y otro cobro más del mes no lo paga dos veces.
  const M=cuadra(estado(precios(12.99,13.49,13.49),rec(13.49)),"igual");
  igual(lee(M,SEP),["NETFLIX.COM 10 13.49 pagada"]); assert.equal(M.mes(SEP).cobros[0].suelto,undefined);
  const dos=cuadra(estado(precios(12.99,13.49,13.49).concat(fila("NETFLIX.COM","2026-09-20",13.99,{obAcc:"a1",reciboId:"otro"})),rec(13.49)),"y otro cargo");
  assert.equal(dos.mes(SEP).cobros.filter(x=>x.pag&&!x.suelto).length,1);
  // Marcado pagado a mano, en Plan no se pide: aquí tampoco.
  const mano=cuadra(estado(precios(12.99,13.49,13.99),rec(13.49,{pagadoAMano:{[2026*12+9]:12}})),"a mano");
  igual(mano.mes(SEP).cobros.map(x=>[x.dia,x.imp,x.pag,!!x.suelto]),[[10,13.99,true,true],[12,13.49,true,false]]);
  // El mes que viene, marcado por adelantado.
  assert.equal(cuadra(estado(precios(12.99,12.99,12.99),rec(12.99,{pagadoAMano:{[2026*12+10]:3}})),"adelantado").mes(OCT).total,0);
});

test("calendario y Plan piden lo mismo con cualquier precio, día, cuenta, enlace y parte",()=>{
  let casos=0;
  for(const en of [10,12.99,13.49,13.99,45]) for(const l of [[12.99,12.99,12.99,12.99],[12.99,13.49,13.99],[13.99,13.49,12.99],[12.99,12.99,13.99,13.99],[12.99,13.99,12.99,13.99],[10,20,40]])
    for(const dia of [2,10,28,30]) for(const p of [{},{ent:"sabadell"},{source:"manual"},{status:"PDNG"},{possibleDup:true}]) for(const r of [{},{bankAmount:en*2,shared:true},{account:"sabadell"},{freq:"bimestral",months:[1,3,5,7,9,11]},{pausedFrom:2026*12+9,pausedUntil:2026*12+10},{pagadoAMano:{[2026*12+9]:5}}]) for(const enlazado of [false,true]){
      const filas=precios(...l).map(e=>Object.assign(e,{date:e.date.slice(0,8)+String(Math.min(dia,24)).padStart(2,"0")})); Object.assign(filas[filas.length-1],p,enlazado?{reciboId:"n"}:{});
      cuadra(estado(filas,rec(en,Object.assign({day:dia},r))),JSON.stringify({en,l,dia,p,r,enlazado})); casos++;
    }
  assert.equal(casos,7200);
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

test("dos móviles contestan cosas distintas sin red: manda la última respuesta, se junten en el orden que se junten",()=>{
  const cobros=mensual("GC RE MUSICA EJ SL",12,10.99,{category:"suscripciones"}), K="gc re musica ej sl#1099";
  const base=estado(cobros,{fixed:[f("m","Mi musica",10.99,12,{category:"suscripciones"}),movil],_savedAt:100});
  const pone=(x,t)=>Object.assign({},base,{subsDentro:[x],_savedAt:t});
  const junta=(a,b)=>[c.fusionarEstado3(base,a,b,{}),c.fusionarEstado3(base,b,a,{})].map(r=>r.estado||r.state||r);
  const casos=[
    [{id:"a",clave:K,recibo:"m",misma:true,en:200},{id:"b",clave:K,recibo:"m",misma:false,en:300},M=>M.mes(OCT).total,21.98,10.99],
    [{id:"a",fijo:"m",tipo:"sub",en:200},{id:"b",fijo:"m",tipo:"recibo",en:300},M=>M.items.filter(i=>i.fijo).length,0,1]];
  casos.forEach(([a,b,mira,siB,siA])=>{
    junta(pone(a,200),pone(b,300)).forEach(s=>{ assert.equal(s.subsDentro.length,2); assert.equal(mira(modelo(s)),siB); });
    const a2=Object.assign({},a,{en:300}), b2=Object.assign({},b,{en:200});
    junta(pone(a2,300),pone(b2,200)).forEach(s=>assert.equal(mira(modelo(s)),siA));
  });
  // La misma apuntada en los dos dentro del mismo recibo sale una vez.
  junta(pone({id:"a",nombre:"Vídeo",recibo:"mo",en:200},200),pone({id:"b",nombre:"Vídeo",recibo:"mo",en:300},300)).forEach(s=>assert.equal(modelo(s).items.filter(i=>i.dentro).length,1));
});

/* LAS INCLUIDAS (23/12/2026): Prime Video va en la cuota del móvil y dentro de Prime va otra. */
const pepe=f("pe","Pepephone",25,15,{account:"sabadell",category:"telefonia"});
const inc=(id,nombre,p)=>Object.assign({id,nombre,category:"suscripciones",desde:SEP-3,en:10},p);
const juntas=(base,a,b)=>[c.fusionarEstado3(base,a,b,{}),c.fusionarEstado3(base,b,a,{})].map(r=>r.estado||r.state||r);
const dice=(M,k)=>M.mes(k).cobros.filter(x=>x.dentro).map(x=>[x.nombre,x.dia,x.con||null]);

test("se pregunta una vez por recibo de móvil, internet o tele, y contestado no vuelve",()=>{
  const pide=(fixed,p)=>modelo(estado([],Object.assign({fixed},p))).preguntas.map(x=>x.name);
  igual(pide([pepe,f("l","Luz",60,3,{category:"luz"}),f("s","Seguro movil",8,3),f("a","Alarma y fibra",30,3,{category:"telefonia"}),f("n","Netflix",9,3)]),["Pepephone"]);
  igual(pide([f("1","Fibra casa",30,3),f("2","Tele",10,3,{category:"recibos"}),f("3","Digi",10,3),f("4","Comunidad",40,3),f("5","Movistar Plus",10,3)]),["Fibra casa","Tele","Digi"]);
  assert.equal(modelo(estado([],{fixed:[pepe]})).ojos,1,"cuenta en el globito");
  // «No, ninguna»; o alguna ya apuntada, también las de antes, que no llevaban la marca.
  igual(pide([pepe],{subsDentro:[{id:"p",preg:"pe",en:1}]}),[]);
  igual(pide([pepe],{subsDentro:[{id:"d",nombre:"Vídeo",recibo:"pe"}]}),[]);
  // La respuesta es de ese recibo, y uno que ya no se cobra no pregunta.
  igual(pide([pepe,f("fi","Fibra",30,3)],{subsDentro:[{id:"p",preg:"pe",en:1}]}),["Fibra"]);
  igual(pide([Object.assign({},pepe,{pausedFrom:2026*12+9,pausedUntil:2028*12})]),[]);
  assert.equal(modelo(estado([],{fixed:[pepe],subsDentro:[{id:"p",preg:"pe",en:1}]})).items.length,0,"la respuesta no es una suscripción");
});

test("con 0, 1 y 3 incluidas ni el mes ni Plan cambian, y salen el día del recibo",()=>{
  const gastos=[...mensual("NETFLIX.COM",28,12.99,{},[5,6,7,8]),...mensual("Club Ejemplo",12,30,{category:"salud"})];
  const con=l=>estado(gastos,{fixed:[pepe,f("sp","Spotify",10.99,30,{category:"suscripciones"})],subsDentro:l});
  const p={recibo:"pe"}, tres=[inc("a","Prime Video",p),inc("b","Apple TV",p),inc("c","SkyShowtime",p)];
  const mira=s=>{ const M=modelo(s); return [SEP-2,SEP-1,SEP,OCT,NOV].map(k=>[M.mes(k).total,JSON.stringify(c.planChargesMonth(s,k%12+1,Math.floor(k/12),k===SEP?26:0))]); };
  const cero=mira(con([])); assert.equal(cero[3][0],53.98);
  igual(mira(con(tres.slice(0,1))),cero); igual(mira(con(tres)),cero);
  igual(mira(con(tres.concat(inc("d","Filmin",{recibo:"pe",va:{ref:"d:a",r:"pe"}}),{id:"q",preg:"pe",en:1}))),cero);
  igual(dice(modelo(con(tres)),OCT),[["Apple TV",15,"Pepephone"],["Prime Video",15,"Pepephone"],["SkyShowtime",15,"Pepephone"]]);
});

test("una dentro de otra: el día sale del recibo de verdad, y borrar el recibo o la de en medio vuelve a preguntar",()=>{
  const prime=inc("p","Prime Video",{recibo:"pe"}), sky=inc("s","SkyShowtime",{recibo:"pe",va:{ref:"d:p",r:"pe"}});
  const con=(l,fixed)=>modelo(estado([],{fixed:fixed||[pepe],subsDentro:l}));
  const M=con([prime,sky]);
  igual(dice(M,OCT),[["Prime Video",15,"Pepephone"],["SkyShowtime",15,"Prime Video"]]); assert.equal(M.mes(OCT).total,0); assert.equal(M.ojos,0);
  // Prime pasa a otro recibo y Sky se va con ella.
  const fi=f("fi","Fibra",30,3,{category:"telefonia"});
  igual(dice(con([Object.assign({},prime,{recibo:"fi"}),sky],[pepe,fi]),OCT),[["Prime Video",3,"Fibra"],["SkyShowtime",3,"Prime Video"]]);
  // Sin recibo solo se pregunta por la de en medio: la otra sigue siendo de Prime.
  const sin=con([prime,sky],[]);
  igual(sin.mes(SEP).cobros.map(x=>[x.nombre,x.dia,!!x.sinRecibo,x.con||null]),[["Prime Video",null,true,null],["SkyShowtime",null,false,"Prime Video"]]);
  assert.equal(sin.ojos,1); igual(dice(sin,OCT),[]);
  // Sin la de en medio, se pregunta por la que queda.
  const M2=con([sky]); igual(M2.mes(SEP).cobros.map(x=>[x.nombre,!!x.sinRecibo]),[["SkyShowtime",true]]);
  // Movida de recibo en un móvil sin actualizar, que no sabe de cadenas: vale lo que dijo allí.
  igual(dice(con([prime,Object.assign({},sky,{recibo:"fi"})],[pepe,fi]),OCT),[["SkyShowtime",3,"Fibra"],["Prime Video",15,"Pepephone"]]);
});

test("dentro de una suscripción que cobra el banco o que está en Recibos: su día, y si se deja, se pregunta",()=>{
  const gastos=mensual("AMAZON PRIME",20,4.99,{},[6,7,8,9]), ref="amazon prime#499", sky=inc("s","SkyShowtime",{va:{ref}});
  const M=modelo(estado(gastos,{subsDentro:[sky]}));
  igual(lee(M,SEP),["AMAZON PRIME 20 4.99 pagada","SkyShowtime 20  dentro"]); assert.equal(M.mes(SEP).cobros[1].pag,true);
  igual(dice(M,OCT),[["SkyShowtime",20,"AMAZON PRIME"]]); assert.equal(M.mes(OCT).total,4.99);
  const baja=modelo(estado(gastos,{subsDentro:[sky],subsBaja:{[ref]:c.dateMs("2026-09-20")}}));
  assert.equal(baja.mes(SEP).cobros.find(x=>x.dentro).sinRecibo,true);
  // Pasada a Recibos sigue colgando de ella; y apuntada directamente en la de Recibos, igual.
  const ap=f("ap","Amazon Prime",4.99,20,{category:"suscripciones",account:"revolut"});
  igual(dice(modelo(estado(gastos,{fixed:[ap],subsDentro:[sky]})),OCT),[["SkyShowtime",20,"Amazon Prime"]]);
  igual(dice(modelo(estado([],{fixed:[ap],subsDentro:[inc("s","SkyShowtime",{recibo:"ap"})]})),OCT),[["SkyShowtime",20,"Amazon Prime"]]);
});

test("dónde puede ir: primero los recibos, luego las suscripciones, y nunca un círculo",()=>{
  const l=[inc("p","Prime Video",{recibo:"pe"}),inc("s","SkyShowtime",{recibo:"pe",va:{ref:"d:p",r:"pe"}}),inc("t","Apple TV",{recibo:"pe",va:{ref:"d:s",r:"pe"}})];
  const s=estado(mensual("NETFLIX.COM",10,12.99),{fixed:[f("l","Luz",60,3,{category:"luz"}),pepe,f("sp","Spotify",10.99,30,{category:"suscripciones"})],subsDentro:l}), M=modelo(s);
  const ve=k=>M.donde(k&&M.item(k)).map(o=>o.nombre);
  igual(ve(null),["Pepephone","Luz","Apple TV","NETFLIX.COM","Prime Video","SkyShowtime","Spotify"]);
  igual(ve("d:p"),["Pepephone","Luz","NETFLIX.COM","Spotify"]); igual(ve("d:s"),["Pepephone","Luz","NETFLIX.COM","Prime Video","Spotify"]);
  igual(ve("d:t"),["Pepephone","Luz","NETFLIX.COM","Prime Video","SkyShowtime","Spotify"]);
  igual(M.donde(null).filter(o=>o.sub).map(o=>o.pon),[{recibo:"pe",va:{ref:"d:t",r:"pe"}},{va:{ref:"netflix.com#1299"}},{recibo:"pe",va:{ref:"d:p",r:"pe"}},{recibo:"pe",va:{ref:"d:s",r:"pe"}},{recibo:"sp"}]);
  // La que además se paga suelta sale una vez, y a la suelta no se le ofrece lo que cuelga de la del recibo.
  const D=modelo(estado(mensual("PRIME VIDEO",10,4.99),{fixed:[pepe],subsDentro:l}));
  igual(D.donde(null).map(o=>o.nombre),["Pepephone","Apple TV","Prime Video","SkyShowtime"]); igual(D.donde(D.item("prime video")).map(o=>o.nombre),["Pepephone"]);
});

test("dos móviles sin red: respuestas, varias, la cadena y un círculo, se junten en el orden que se junten",()=>{
  const base=estado([],{fixed:[pepe],_savedAt:100}), pone=(l,t,b)=>Object.assign({},b||base,{subsDentro:l,_savedAt:t}), p={recibo:"pe"};
  // Uno dice «ninguna» y el otro marca dos: salen las dos y nadie vuelve a preguntar.
  juntas(base,pone([{id:"q1",preg:"pe",en:300}],300),pone([inc("a","Prime Video",p),inc("b","Apple TV",p),{id:"q2",preg:"pe",en:200}],200)).forEach(s=>{
    const M=modelo(s); assert.equal(s.subsDentro.length,4); assert.equal(M.preguntas.length,0); igual(dice(M,OCT).map(x=>x[0]),["Apple TV","Prime Video"]); });
  // Los dos apuntan lo mismo, cada uno con su Prime: una y una.
  const par=n=>[inc("p"+n,"Prime Video",p),inc("s"+n,"SkyShowtime",{recibo:"pe",va:{ref:"d:p"+n,r:"pe"}})];
  juntas(base,pone(par(1),200),pone(par(2),300)).forEach(s=>igual(dice(modelo(s),OCT),[["Prime Video",15,"Pepephone"],["SkyShowtime",15,"Prime Video"]]));
  // Cada uno mete una dentro de la otra: ninguna se pierde ni se cuelga la app, se pregunta por las dos; la que iba con ellas sigue ahí.
  const dos=pone([inc("a","Prime Video",p),inc("b","Apple TV",p),inc("c","Filmin",{recibo:"pe",va:{ref:"d:a",r:"pe"}}),{id:"q",preg:"pe",en:1}],100), va=(l,i,ref)=>l.map(d=>d.id===i?Object.assign({},d,{va:{ref,r:"pe"},en:200}):d);
  juntas(dos,pone(va(dos.subsDentro,"a","d:b"),200,dos),pone(va(dos.subsDentro,"b","d:a"),300,dos)).forEach(s=>{
    const M=modelo(s); igual(M.mes(SEP).cobros.map(x=>[x.nombre,!!x.sinRecibo]),[["Apple TV",true],["Filmin",false],["Prime Video",true]]);
    assert.equal(M.ojos,2); assert.equal(M.donde(null).length,1); igual(M.donde(M.item("d:a")).map(o=>o.nombre),["Pepephone"]); });
  // Uno borra el recibo mientras el otro apunta (los recibos se juntan por su camino, planSyncPull): se pregunta, no se pierde.
  juntas(base,base,pone([inc("a","Prime Video",p)],300)).forEach(s=>{ const M=modelo(Object.assign({},s,{fixed:[]})); assert.equal(M.items.length,1); assert.equal(M.ojos,1); });
});

test("un recibo que Recibos no va a proponer sale aquí y se pregunta: semanal, a mano o parecido a otro",()=>{
  const sale=(filas,p)=>modelo(estado(filas,p)).items.filter(i=>/Agua/.test(i.nombre)).map(i=>i.ojo);
  const agua=p=>mensual("Agua Ejemplo",10,20,Object.assign({category:"agua"},p));
  igual(sale(agua()),[]); igual(sale(agua({source:"manual"})),[true]);
  igual(sale(agua(),{fixed:[f("h","Agua Ejemplo del pueblo",70,2,{category:"agua"})]}),[true]);
  const sem=[1,8,15,22].map((d,i)=>Object.assign({},agua()[0],{id:"w"+i,date:"2026-09-"+String(d).padStart(2,"0")+"T12:00:00.000Z"}));
  igual(sale(sem),[true]);
  // Si ya la dejó, entre las dejadas, que es donde se deshace.
  assert.equal(modelo(estado(agua(),{subsBaja:{"agua ejemplo":c.dateMs("2026-09-28")}})).items[0].baja,true);
});

test("un bimestral de fin de mes que entró el 2 sigue contando desde su mes, y un trimestral enseña lo ya pagado",()=>{
  const con=(n,dias)=>dias.map((d,i)=>Object.assign({},mensual(n,10,9)[0],{id:n+i,date:d+"T12:00:00.000Z"}));
  const M=modelo(estado(con("Club Ejemplo",["2026-01-31","2026-03-31","2026-06-01","2026-08-02"])));
  igual([SEP,OCT,NOV].map(k=>lee(M,k).length),[1,0,1]);
  const T=modelo(estado(con("Netflix",["2026-02-10","2026-05-10","2026-08-10"]),{fixed:[f("n","Netflix",9,10,{freq:"trimestral",months:[2,5,8,11]})]}));
  igual([ym(2026,2),ym(2026,5),ym(2026,8),NOV].map(k=>T.mes(k).cobros.map(x=>x.pag)),[[true],[true],[true],[false]]);
  // Y con su cobro del banco detrás: es lo que abre la ficha y de donde sale el último importe.
  igual([ym(2026,2),ym(2026,5),ym(2026,8)].map(k=>T.mes(k).cobros.map(x=>!!x.fila)),[[true],[true],[true]]);
});

test("mirar no toca el estado",()=>{
  const s=estado([...mensual("NETFLIX.COM",10,12.99),...mensual("Club Ejemplo",12,30,{category:"salud"})],{fixed:[movil,f("s","Spotify",5,3)],subsDentro:[{id:"v",nombre:"Netflix",recibo:"mo"}]});
  const antes=JSON.stringify(s), M=modelo(s); for(let k=SEP-14;k<SEP+14;k++) M.mes(k);
  assert.equal(JSON.stringify(s),antes);
});

test("el móvil que solo se ve en el banco también se pregunta, y al pasarlo a Recibos ni se repite ni se pierde nada",()=>{
  const banco=mensual("PEPEPHONE",28,25,{category:"telefonia"},[5,6,7,8]), s=estado(banco), M=modelo(s), q=M.preguntas[0];
  assert.deepEqual([M.preguntas.length,q.name,M.mes(SEP).total],[1,"PEPEPHONE",0]);
  assert.ok(M.donde(null).some(o=>o.key===q.key&&!o.sub),"y se ofrece entre los recibos");
  const no={id:"q",preg:q.id,en:9}, prime={id:"a",nombre:"Prime Video",category:"suscripciones",desde:SEP,en:9,...q.pon}, sky={...prime,id:"b",nombre:"SkyShowtime",va:{ref:"d:a"}};
  assert.equal(modelo({...s,subsDentro:[no]}).preguntas.length,0,"«No, ninguna» no vuelve");
  const con=modelo({...s,subsDentro:[prime,sky]}), c=con.mes(SEP).cobros;
  assert.deepEqual([con.preguntas.length,con.mes(SEP).total,c.length],[0,0,2]);
  c.forEach(x=>assert.deepEqual([x.dia,x.imp,x.dentro],[28,null,true],x.nombre));
  assert.equal(c.find(x=>x.nombre==="Prime Video").con,"PEPEPHONE");
  const fijo={id:"mov",name:"PEPEPHONE",amount:25,freq:"mes",day:28,account:"sabadell"};
  const pasado=modelo({...s,fixed:[fijo],subsDentro:[no,prime,sky]});
  assert.deepEqual([pasado.preguntas.length,...pasado.mes(SEP).cobros.map(x=>x.dia)],[0,28,28]);
  assert.equal(modelo({...s,fixed:[fijo],subsDentro:[no]}).preguntas.length,0,"lo contestado vale también allí");
});

test("por el mismo móvil se pregunta una vez: el recibo «Móvil» es el que en el banco se llama de otra forma",()=>{
  const pep=mensual("PEPEPHONE",28,25,{category:"telefonia"},[5,6,7,8]), digi=mensual("DIGI SPAIN",3,10,{category:"telefonia"});
  const movil={id:"mov",name:"Móvil",amount:22,freq:"mes",day:5,account:"sabadell",category:"telefonia"}, lee=(e,p)=>modelo(estado(e,p)).preguntas.map(q=>q.name);
  igual(lee(pep,{fixed:[movil]}),["Móvil"]);
  igual(lee(pep.concat(digi),{fixed:[movil]}),["Móvil","DIGI SPAIN"],"el otro móvil, que no se parece en importe, también");
  igual(lee(pep.concat(mensual("PEPEPHONE",12,8,{category:"telefonia"})),{}),["PEPEPHONE"],"dos importes del mismo comercio");
  igual(lee(pep,{fixed:[{...movil,id:"seg",name:"Seguro móvil",category:"seguros"}]}),["PEPEPHONE"],"un seguro no es la línea");
  // Lo contestado o incluido antes de apuntarlo en Recibos con otro nombre sigue valiendo.
  const q=modelo(estado(pep)).preguntas[0], prime={id:"a",nombre:"Prime Video",category:"suscripciones",desde:SEP,en:9,...q.pon};
  igual(lee(pep,{fixed:[movil],subsDentro:[{id:"q",preg:q.id,en:9}]}),[]);
  igual(lee(pep,{fixed:[movil],subsDentro:[prime]}),[]);
});

// La página espera a su sitio mientras haya un dedo puesto. Con dos dedos en el mismo sitio, la escucha del fin se gastaba con
// el primero que se iba y la lista se quedaba con el alto del mes largo hasta volver a tocar (24/12/2026).
test("dos dedos: la página baja a su sitio al soltar el último, también si el sistema los cancela",()=>{
  const src=read("src/lazy/calendario-subs.js"), a=src.indexOf("  function Suelo("), z=src.indexOf("  function Calendario(");
  assert.ok(a>0&&z>a);
  // Toques como los del navegador: el fin llega a lo que se tocó y sube por sus padres mientras siga en la página.
  const nodo=(padre)=>({padre,esc:{},addEventListener(k,f,o){ const l=this.esc[k]=this.esc[k]||[]; if(!l.some(x=>x.f===f)) l.push({f,once:!!(o&&o.once)}); },
    removeEventListener(k,f){ this.esc[k]=(this.esc[k]||[]).filter(x=>x.f!==f); }});
  const monta=()=>{
    let cola=[], reloj=0, dedos=[];
    const lista=Object.assign(nodo(null),{style:{minHeight:""},lastElementChild:{offsetTop:0,offsetHeight:300},offsetHeight:900});
    const caja=Object.assign(nodo(null),{scrollTop:500,scrollHeight:1300,clientHeight:600}), fila=nodo(caja), otra=nodo(caja), fuera=nodo(null);
    const x={requestAnimationFrame:f=>cola.push(f),cancelAnimationFrame:()=>{ cola=[]; },getComputedStyle:()=>({marginBottom:"0"}),mcReduced:()=>false};
    vm.runInNewContext(src.slice(a,z)+"\nthis.Suelo=Suelo;",x);
    const suelo=x.Suelo(()=>lista,caja); suelo.ajusta(); lista.style.minHeight="900px";
    const manda=(k,en)=>{ const e={type:k,target:en,touches:dedos.slice(),targetTouches:dedos.filter(d=>d===en)};
      for(let n=en;n;n=n.padre){ e.currentTarget=n; (n.esc[k]||[]).slice().forEach(s=>{ if(s.once) n.removeEventListener(k,s.f); s.f(e); }); } };
    return {caja,lista,fila,otra,fuera,
      pon:en=>{ dedos.push(en); manda("touchstart",en); },
      quita:(en,k="touchend")=>{ dedos.splice(dedos.indexOf(en),1); manda(k,en); },
      cancela:()=>{ const t=dedos; dedos=[]; new Set(t).forEach(en=>manda("touchcancel",en)); },
      pasa:()=>{ for(let i=0;i<60;i++){ const c=cola; cola=[]; reloj+=16; c.forEach(f=>f(reloj)); } },
      escuchas:n=>["touchend","touchcancel"].reduce((s,k)=>s+(n.esc[k]||[]).length,0)};
  };
  const quieta=(m,q)=>{ m.pasa(); assert.deepEqual([m.caja.scrollTop,m.lista.style.minHeight],[500,"900px"],q); };
  const llega=(m,q)=>{ m.pasa(); assert.deepEqual([m.caja.scrollTop,m.lista.style.minHeight],[100,""],q);
    assert.equal(m.escuchas(m.fila)+m.escuchas(m.otra)+m.escuchas(m.caja),0,q+": no queda ninguna escucha"); };
  const casos={
    "un dedo":m=>{ m.pon(m.fila); quieta(m,"un dedo puesto"); m.quita(m.fila); },
    "dos en la misma fila":m=>{ m.pon(m.fila); m.pon(m.fila); m.quita(m.fila); quieta(m,"queda uno en la fila"); m.quita(m.fila); },
    "dos en filas distintas":m=>{ m.pon(m.fila); m.pon(m.otra); m.quita(m.fila); quieta(m,"queda el de la otra"); m.quita(m.otra); },
    "uno en la página y otro en una fila":m=>{ m.pon(m.caja); m.pon(m.fila); m.quita(m.fila); quieta(m,"queda el de la página"); m.quita(m.caja); },
    "la fila se va con el cambio":m=>{ m.pon(m.fila); m.pon(m.fila); m.fila.padre=null; m.quita(m.fila); quieta(m,"queda uno"); m.quita(m.fila); },
    "el segundo, fuera de la página":m=>{ m.pon(m.fila); m.pon(m.fuera); m.quita(m.fila); m.quita(m.fuera); },
    "cancelados los dos":m=>{ m.pon(m.fila); m.pon(m.fila); quieta(m,"dos puestos"); m.cancela(); },
    "uno soltado y el otro cancelado":m=>{ m.pon(m.fila); m.pon(m.fila); m.quita(m.fila); quieta(m,"queda uno"); m.quita(m.fila,"touchcancel"); }
  };
  const mal=[]; for(const [q,f] of Object.entries(casos)){ const m=monta(); try{ f(m); llega(m,q); }catch(e){ mal.push(q+": "+e.message.split("\n")[0]); } }
  assert.deepEqual(mal,[]);
});
