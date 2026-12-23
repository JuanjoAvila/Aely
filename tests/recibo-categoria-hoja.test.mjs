// Apuntar a mano un recibo SIN tocar la categoría (23/12/2026): la hoja dejaba «Súper» puesta y el recibo contaba en
// Recibos y otra vez en Gastos. Aquí se apunta con la categoría que pone la hoja, no con una dada. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const T=Date.parse("2026-11-28T11:00:00Z");
const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[T])); } static now(){ return T; } };

const rec=(name,category,mas)=>Object.assign({id:"r-"+name,name,amount:50,day:26,freq:"mes",account:"sabadell"},category?{category}:{},mas);
const estado=(fixed,filas=[],mas)=>{ const v=JSON.parse(JSON.stringify(c.buildEmpty()));
  return Object.assign(v,{onboarded:true,budget:1200,settings:Object.assign({},v.settings,{expenseBanks:["sabadell","bbva"],budgetCycle:true}),
    accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100}],fixed},mas,
    {expenses:[{id:"n1",date:"2026-11-24T10:00:00.000Z",amount:-1500,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob",extId:"n1"},
      {id:"g1",date:"2026-11-25T10:00:00.000Z",amount:60,merchant:"Super Ejemplo",category:"super",ent:"sabadell",source:"ob",extId:"g1"}].concat(filas)}); };
// La categoría con la que se guarda: la que toca la persona o, si no toca, la que deja puesta la hoja.
const hoja=(s,x)=>x.tocada||c.categoriaApuntar(s,{concepto:x.merchant,importe:x.amount,banco:x.ent,fecha:x.date.slice(0,10)}).cat||"super";
const apunta=(fixed,merchant,mas,otras)=>{
  const x=Object.assign({id:"a",date:"2026-11-26T10:00:00.000Z",amount:50,merchant,ent:"sabadell",source:"manual"},mas), s=estado(fixed,otras);
  x.category=hoja(s,x); delete x.tocada; s.expenses=s.expenses.concat([x]); return s;   // lista nueva, como la hoja: los índices van por su referencia
};
const cat=s=>s.expenses.find(e=>e.id==="a").category;
// Recibos, Gastos y «Te sobran».
const cifras=s=>{ const P=c.planReparto(s,{}); return [P.rec,P.gastado,P.libre].map(x=>x/100); };
const UNA=[50,60,1390], DOS=[50,110,1340];

test("un recibo con su categoría cuenta una vez sin tocar nada en la hoja",()=>{
  for(const [n,k] of [["Luz","luz"],["Gas","gas"],["Internet","telefonia"],["Internet fibra","telefonia"],["Comunidad","vivienda"],["Gimnasio","deporte"],["Agua","agua"],["Guardería","hijos"],["IBI","tasas"],["Limpieza","hogar"]]){
    const s=apunta([rec(n,k)],n); assert.deepEqual([cat(s),...cifras(s)],[k,...UNA],n);
  }
});

test("un recibo sin categoría cuenta una vez, con una categoría que se ve",()=>{
  for(const n of ["Luz","Gas","IBI","Internet","Comunidad","Gimnasio","Agua","Guardería","Cuota AMPA","Donación","Pensión","Psicóloga","Limpieza","Alquiler","Netflix"]){
    const s=apunta([rec(n)],n); assert.deepEqual(cifras(s),UNA,n+" con "+cat(s));
  }
  assert.equal(cat(apunta([rec("Cuota AMPA")],"Cuota AMPA")),"recibos");
  assert.equal(cat(apunta([rec("Netflix")],"Netflix")),"suscripciones","si la de siempre ya vale, se queda");
  assert.equal(cat(apunta([rec("Agua",null,{category:"otros"})],"Agua")),"recibos","«Otros» es no tenerla");
  assert.deepEqual(cifras(apunta([rec("Luz","luz")],"Recibo luz noviembre")),UNA,"con «recibo» y su mes");
});

test("lo que toca la persona manda, y una categoría distinta sigue contando",()=>{
  assert.deepEqual(cifras(apunta([rec("Luz","luz")],"Luz",{tocada:"luz"})),UNA,"tocada igual");
  for(const n of ["Luz","Comunidad"]){ const s=apunta([rec(n,n==="Luz"?"luz":"vivienda")],n,{tocada:"ocio"}); assert.deepEqual([cat(s),...cifras(s)],["ocio",...DOS],n); }
  assert.deepEqual(cifras(apunta([rec("Luz","luz")],"Luz",{tocada:"super"})),DOS,"Súper elegida a mano");
  const s=estado([rec("Luz","luz")]);
  assert.equal(c.categoriaApuntar(s,{concepto:"Luz",importe:50,banco:"sabadell",fecha:"2026-11-26",tocadaAMano:true}).cat,null);
});

test("con la duda no se adivina y el gasto cuenta",()=>{
  const otro=apunta([rec("Luz","luz")],"Luz",{amount:55}); assert.deepEqual([cat(otro),...cifras(otro)],["luz",50,115,1335],"otro importe: su categoría, pero cuenta");
  const guarde=apunta([rec("Guardería")],"Guardería",{amount:12}); assert.deepEqual([cat(guarde),...cifras(guarde)],["hijos",50,72,1378],"otro importe y sin categoría: la de siempre");
  assert.equal(cat(apunta([rec("Cuota AMPA")],"Psicóloga")),"super","otro nombre");
  for(const n of ["Luz del coche","Comunidad de vecinos cena"]) { const s=apunta([rec("Luz","luz"),rec("Comunidad","vivienda",{amount:30})],n); assert.equal(cifras(s)[1],110,n); }
  const banco=apunta([rec("Pensión")],"Pensión",{ent:"bbva"}); assert.deepEqual([cat(banco),cifras(banco)[1]],["super",110],"otro banco");
  assert.equal(cifras(apunta([rec("Luz","luz")],"Luz",{ent:"bbva"}))[1],110,"otro banco con categoría");
  const b={id:"b",date:"2026-11-26T09:00:00.000Z",amount:50,merchant:"LUZ",category:"luz",ent:"sabadell",source:"ob",extId:"b"};
  assert.equal(cifras(apunta([rec("Luz","luz")],"Luz",{},[b]))[1],160,"con el cargo del banco en la lista no se elige");
  assert.equal(cifras(apunta([rec("Luz","luz")],"Luz",{},[{...b,id:"m",source:"manual",extId:undefined}]))[1],160,"dos apuntes iguales");
});

test("dos recibos con el mismo nombre: el que cuadra en importe, y si no se sabe no se elige",()=>{
  const A=rec("Luz","luz",{id:"r1"}), B=rec("Luz","hogar",{id:"r2",amount:80});
  assert.equal(cat(apunta([A,B],"Luz")),"luz"); assert.equal(cat(apunta([A,B],"Luz",{amount:80})),"hogar");
  assert.equal(cifras(apunta([A,B],"Luz"))[1],60); assert.equal(cifras(apunta([A,B],"Luz",{amount:80}))[1],60);
  assert.equal(cat(apunta([A,B],"Luz",{amount:20})),"super","ninguno cuadra y no coinciden");
  const iguales=apunta([A,{...B,amount:50}],"Luz"); assert.deepEqual([cat(iguales),cifras(iguales)[1]],["super",110]);
});

test("lo guardado antes no cambia solo: cuenta hasta que él cambia la categoría",()=>{
  const x={id:"a",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"Comunidad",category:"super",ent:"sabadell",source:"manual"};
  assert.equal(cifras(estado([rec("Comunidad","vivienda")],[x]))[1],110);
  assert.equal(cifras(estado([rec("Comunidad","vivienda")],[{...x,category:"vivienda"}]))[1],60);
  assert.equal(cifras(estado([rec("Comunidad","vivienda")],[{...x,category:"vivienda",amount:51}]))[1],111,"editado a otro importe");
});

test("los nombres de tres letras se relajan solo en lo apuntado a mano",()=>{
  const b={id:"b",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"LUZ",category:"luz",ent:"sabadell",source:"ob",extId:"b"}, f=rec("Luz","luz");
  const s=estado([f],[b]), st=c.fixedPaymentState(s,f,2026,11,28);
  assert.equal(st.paid,false,"un cargo del banco de tres letras sigue pidiendo confirmación"); assert.equal(cifras(s)[1],110);
  assert.equal(c.fixedPaymentState(apunta([f],"Luz"),f,2026,11,28).paid,false,"y el apunte no da el recibo por pagado");
});

// El banco cobró el recibo el 26 con otro texto. Lo que queda en el móvil: el extracto, solo la prueba (nube) o solo la marca del mes.
const FILA={id:"paid-1",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"Empresa Ejemplo SA",category:"otros",ent:"sabadell",obAcc:"ES1",source:"ob",extId:"paid-1"};
// `acc`: la cuenta que trae el extracto. Una prueba guardada por una versión anterior no la lleva.
const cobrado=(f,como,acc="ES1")=>{
  if(como==="marca") return estado([{...f,paidYm:2026*12+11,paidDay:26}]);
  let s=estado([f]); s.bankTx=[{ent:"sabadell",...(acc?{acc}:{}),id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}];
  s=c.reconcileFixedPaymentProofs(s,2026,11,28); assert.equal(s.fixed[0].paymentProofs[2026*12+11].kind,"book");
  if(como==="nube"){ const k=JSON.parse(JSON.stringify(c.slimForCloud(s))); s=Object.assign({},s,{bankTx:k.bankTx||[],fixed:k.fixed}); assert.equal(s.bankTx.length,0); }
  return s;
};
const conApunte=(s,x)=>{ const e=Object.assign({id:"a",date:"2026-11-28T10:00:00.000Z",amount:50,ent:"sabadell",source:"manual"},x); e.category=e.category||hoja(s,e); return Object.assign({},s,{expenses:s.expenses.concat([e])}); };
const gasto=s=>cifras(s)[1], COMO=["extracto","nube","marca"];

test("el recibo ya lo cobró el banco: lo apuntado después es otra compra y cuenta",()=>{
  for(const como of COMO){
    for(const [n,k] of [["Luz","luz"],["Gas","gas"],["IBI","tasas"],["Comunidad","vivienda"],["Pensión",null]]){
      const s=conApunte(cobrado(rec(n,k),como),{merchant:n}); assert.deepEqual([cat(s),...cifras(s)],[n==="IBI"?"tasas":"super",...DOS],n+" por la hoja, "+como);
      if(k) assert.deepEqual(cifras(conApunte(cobrado(rec(n,k),como),{merchant:n,category:k})),DOS,n+" ya guardado con su categoría, "+como);
    }
  }
});

test("el recibo ya lo cobró el banco: la copia de ese cobro no cuenta otra vez",()=>{
  for(const [n,k] of [["Luz","luz"],["Comunidad","vivienda"]]) for(const como of COMO){
    const s=cobrado(rec(n,k),como), x={merchant:n,category:k}, a={id:"a",amount:50,date:"2026-11-28T10:00:00.000Z",source:"manual",...x};
    assert.equal(gasto(conApunte(s,{...x,date:"2026-11-26T10:00:00.000Z"})),60,n+" del mismo día, "+como);
    assert.equal(gasto(conApunte(s,{...x,date:"2026-11-24T10:00:00.000Z"})),60,n+" de antes del cobro, "+como);
    assert.equal(gasto(conApunte(s,{...x,reciboId:"r-"+n})),60,n+" enlazado por él, "+como);
    // Con solo la marca del mes no se sabe qué cargo lo pagó: queda como siempre, por el nombre, y uno corto no se junta.
    const falta=como==="marca"&&n==="Luz"?110:60;
    assert.equal(gasto(conApunte({...s,gemelos:[c.gemeloDe(a,FILA)]},x)),falta,n+" «es el mismo», "+como);
    assert.equal(gasto(conApunte({...s,gemelos:[c.bankDeletionLink({...FILA,obAcc:"ES1"})]},x)),falta,n+" borró la fila del banco, "+como);
    assert.equal(gasto(conApunte({...s,gemelos:[c.gemeloDe({...a,id:"z"},FILA)]},x)),110,n+": el mismo que otro apunte, "+como);
    assert.equal(gasto(conApunte({...s,gemelos:[{...c.gemeloDe(a,FILA),auto:true,at:1,separado:true}]},x)),110,n+": separados por él, "+como);
  }
});

test("la fila del banco va marcada como repetida: solo no cuenta el apunte del que es copia",()=>{
  for(const [n,k] of [["Luz","luz"],["Comunidad","vivienda"]]) for(const comercio of [FILA.merchant,n+" Ejemplo SA"]) for(const [de,debe] of [["a",60],["z",110]]){
    const s=cobrado(rec(n,k),"extracto"), rep={...FILA,merchant:comercio,possibleDup:true,possibleDupOf:de};
    s.bankTx=s.bankTx.map(q=>({...q,merchant:comercio}));
    s.fixed=s.fixed.map(({paymentProofs,...f})=>f);
    const con=c.reconcileFixedPaymentProofs(s,2026,11,28), fin=conApunte({...con,expenses:con.expenses.concat([rep])},{merchant:n,category:k});
    assert.equal(gasto(fin),debe,n+", "+comercio+", copia de "+de);
  }
});

test("la decisión sobre la copia llega después y Gastos no se queda con lo de antes",()=>{
  const s=conApunte(cobrado(rec("Luz","luz"),"nube"),{merchant:"Luz",category:"luz"}); assert.equal(gasto(s),110);
  assert.equal(gasto({...s,gemelos:[c.gemeloDe(s.expenses.find(e=>e.id==="a"),FILA)]}),60);
});

/* IDENTIDAD DEL CARGO (23/12/2026). Borrar un cargo de otro banco, del mismo día e importe, escondía una compra de verdad: el
   vínculo se comparaba por día, importe y texto. Banco, cuenta o referencia conocidos y distintos son otro cargo; con duda, cuenta.
   Columnas: borrado por él y unido a este apunte, con el extracto o la prueba; y las dos con solo la marca del mes. Las cuatro
   primeras, con nombre corto (Luz, IBI). Las otras, con uno de cuatro letras o más: si falta un dato es ese recibo, como siempre;
   al pedir todos los datos, quien ya había dicho «es el mismo» lo veía contar dos veces. */
const IDENTIDAD=[
  ["ese cargo",                          {},                                               60,60,110,110,  60,60,60,60],
  ["otro banco, otra referencia",        {ent:"bbva",obAcc:"ES2",extId:"otra"},            110,110,110,110,  110,110,110,110],
  ["otro banco, misma referencia",       {ent:"bbva",obAcc:"ES2"},                         110,110,110,110,  110,110,110,110],
  ["mismo banco, otra cuenta y ref.",    {obAcc:"ES2",extId:"otra"},                       110,110,110,110,  110,110,60,60],
  ["mismo banco, otra cuenta, su ref.",  {obAcc:"ES2"},                                    110,110,110,110,  110,110,60,60],
  ["otra referencia",                    {extId:"otra"},                                   110,110,110,110,  110,110,60,60],
  ["sin cuenta",                         {obAcc:undefined},                                110,60,110,110,  60,60,60,60],
  ["sin referencia, con cuenta",         {extId:undefined},                                60,60,110,110,  60,60,60,60],
  ["sin referencia ni cuenta",           {extId:undefined,obAcc:undefined},                110,110,110,110,  60,60,60,60],
  ["segunda fila igual, su referencia",  {obOrd:2},                                        60,60,110,110,  60,60,60,60],
  ["segunda fila igual, otra ref.",      {obOrd:2,extId:"otra"},                           110,110,110,110,  110,110,60,60],
  ["segunda fila igual, sin referencia", {obOrd:2,extId:undefined},                        110,110,110,110,  60,60,60,60],
  ["renombrada, su referencia",          {merchant:"Otro nombre",obName:"Empresa Ejemplo SA"}, 60,60,110,110,  60,60,60,60],
  ["renombrada, sin referencia",         {merchant:"Otro nombre",obName:"Empresa Ejemplo SA",extId:undefined}, 110,110,110,110,  60,60,60,60],
  ["fechada otro día, su referencia",    {date:"2026-11-25T10:00:00.000Z"},                60,60,110,110,  60,60,110,60],
  ["una devolución con su referencia",   {amount:-50},                                     110,110,110,110,  110,110,110,110],
  ["otro importe, misma referencia",     {amount:49},                                      110,110,110,110,  110,110,110,110],
  ["otro mes con la misma referencia",   {date:"2026-10-26T10:00:00.000Z"},                110,110,110,110,  110,110,110,110],
];
// Las filas que no suman en Gastos, por su id: el total solo puede cuadrar con la pareja equivocada.
const fuera=s=>[...c.recibosSinMarcaDeMes(s,"2026-11").keys()].map(x=>x.id);
test("identidad: solo el cargo que pagó el recibo hace copia lo apuntado después",()=>{
  for(const [n,k] of [["Luz","luz"],["Comunidad","vivienda"],["IBI","tasas"]]) for(const como of COMO) for(const [caso,mas,...debes] of IDENTIDAD){
    const [b,u,bm,um]=debes.slice(n==="Comunidad"?4:0);
    const x={merchant:n,category:k}, a={id:"a",amount:50,date:"2026-11-28T10:00:00.000Z",source:"manual",ent:"sabadell",...x}, fila={...FILA,obAcc:"ES1",...mas}, s=cobrado(rec(n,k),como);
    for(const [via,g,debe] of [["borrado",c.bankDeletionLink(fila),como==="marca"?bm:b],["unido",c.gemeloDe(a,fila),como==="marca"?um:u]]) if(debe){
      // El vínculo, como queda guardado y vuelve de la nube.
      const fin=conApunte({...s,gemelos:JSON.parse(JSON.stringify(c.pushGemelos([],[g])))},x);
      assert.deepEqual([...cifras(fin),...fuera(fin).filter(i=>i==="a")],debe===60?[...UNA,"a"]:DOS,[n,como,caso,via].join(", "));
    }
  }
});

test("identidad: el cargo de otro banco unido a este apunte lleva su banco",()=>{
  for(const como of COMO){ const s=cobrado(rec("Luz","luz"),como), a={id:"a",amount:50,date:"2026-11-28T10:00:00.000Z",source:"manual",merchant:"Luz"};
    assert.equal(gasto(conApunte({...s,gemelos:guardado(c.gemeloDe(a,{...FILA,ent:"bbva",obAcc:undefined}))},{merchant:"Luz",category:"luz"})),110,como); }
});

test("identidad: la cuenta que trae el extracto separa dos cargos con la misma referencia",()=>{
  const s=cobrado(rec("Luz","luz"),"extracto"), con={...s,bankTx:s.bankTx.map(q=>({...q,acc:"ES1"}))}, x={merchant:"Luz",category:"luz"};
  for(const [mas,debe] of [[{obAcc:"ES1"},60],[{obAcc:"ES2"},110],[{obAcc:"ES1",extId:undefined},60],[{obAcc:"ES2",extId:undefined},110]])
    assert.equal(gasto(conApunte({...con,gemelos:[c.bankDeletionLink({...FILA,...mas})]},x)),debe,JSON.stringify(mas));
});

test("identidad: si él dijo que este apunte es otro cargo del banco, cuenta aunque sea del mismo día",()=>{
  for(const como of ["extracto","nube"]) for(const date of ["2026-11-24T10:00:00.000Z","2026-11-26T10:00:00.000Z","2026-11-28T10:00:00.000Z"]) for(const [ref,debe] of [["otra",110],["paid-1",60]]){
    const base=conApunte(cobrado(rec("Luz","luz"),como),{merchant:"Luz",category:"luz",date}), b={...FILA,id:"b",extId:ref,obOrd:2,possibleDup:true,possibleDupOf:"a"};
    const s={...base,expenses:base.expenses.concat([b])}, dicho=c.resolvePossibleDup(s,"b",true), donde=[como,date,ref].join(", ");
    assert.equal(gasto(s),debe,"marcada, "+donde); assert.equal(gasto(dicho),debe,"«es el mismo», "+donde);
    // En otro móvil el apunte vuelve sin la referencia, y un vínculo de antes tampoco la lleva.
    assert.equal(gasto({...dicho,expenses:dicho.expenses.map(({extId,...e})=>e.id==="a"?e:{...e,extId})}),debe,"en otro móvil, "+donde);
    assert.equal(gasto({...dicho,gemelos:dicho.gemelos.map(({bankRef,bankRefV,bankRefSign,ent,...g})=>g)}),debe,"vínculo de antes, "+donde);
  }
});

test("identidad: un borrado no esconde lo que ya es de otro cargo, ni si ese cargo se unió a otro apunte",()=>{
  const x={merchant:"Luz",category:"luz"}, borrada=c.bankDeletionLink(FILA), otroApunte=c.gemeloDe({id:"z",amount:50,date:FILA.date,merchant:"Otra cosa"},FILA);
  for(const como of ["extracto","nube"]){ const s=cobrado(rec("Luz","luz"),como);
    for(const [gemelos,mas,debe] of [[[borrada],{},60],[[borrada],{extId:"paid-1"},60],[[borrada],{extId:"otra"},110],[[borrada,otroApunte],{},110],[[otroApunte,borrada],{},110]])
      assert.equal(gasto(conApunte({...s,gemelos},{...x,...mas})),debe,como+JSON.stringify([gemelos.length,mas])); }
});

test("identidad: si el extracto no trajo referencia, la clave de la prueba no cuenta como una",()=>{
  const s=cobrado(rec("Luz","luz"),"nube"), {extId,...sin}=FILA, x={merchant:"Luz",category:"luz"};
  const p=s.fixed[0].paymentProofs[2026*12+11];
  const viejo=p.key; p.key=p.bank+"|"+[p.date,p.amount,p.merchant].join("|"); assert.notEqual(p.key,viejo);
  for(const fila of [sin,FILA]) assert.equal(gasto(conApunte({...s,gemelos:[c.gemeloDe({id:"a",date:"2026-11-28T10:00:00.000Z",amount:50,merchant:"Luz"},fila)]},x)),60);
});

test("identidad: la fila marcada como repetida y renombrada se reconoce por el nombre que le dio el banco",()=>{
  const s=conApunte(cobrado(rec("Luz","luz"),"extracto"),{merchant:"Luz",category:"luz"}), b={...FILA,id:"b",extId:undefined,obName:FILA.merchant,merchant:"Otro nombre",possibleDup:true,possibleDupOf:"a"};
  assert.equal(gasto({...s,expenses:s.expenses.concat([b])}),60);
});

/* LA MISMA REFERENCIA EN DOS CUENTAS (23/12/2026). Hay bancos que la repiten. En el móvil con el extracto se veía que eran dos
   cargos; en el otro solo viaja la prueba, que no llevaba la cuenta, y desaparecía una compra de 50. */
const guardado=g=>JSON.parse(JSON.stringify(c.pushGemelos([],[].concat(g))));
const APUNTE={id:"a",amount:50,date:"2026-11-28T10:00:00.000Z",source:"manual",ent:"sabadell"};
test("identidad: la cuenta viaja en la prueba y en el vínculo, y separa dos cargos con la misma referencia",()=>{
  for(const [n,k] of [["Luz","luz"],["IBI","tasas"],["Comunidad","vivienda"]]) for(const como of ["extracto","nube"]){
    const x={merchant:n,category:k}, larga=n==="Comunidad", s=cobrado(rec(n,k),como); assert.equal(s.fixed[0].paymentProofs[2026*12+11].acc,"ES1");
    for(const [mas,b,u] of [[{},UNA,UNA],[{obAcc:"ES2"},DOS,DOS],[{obAcc:undefined},larga?UNA:DOS,UNA],[{obAcc:"ES2",extId:undefined},DOS,DOS],[{extId:undefined},UNA,UNA]])
      for(const [via,g,debe] of [["borrado",c.bankDeletionLink({...FILA,...mas}),b],["unido",c.gemeloDe({...APUNTE,...x},{...FILA,...mas}),u]])
        assert.deepEqual(cifras(conApunte({...s,gemelos:guardado(g)},x)),debe,[n,como,via,JSON.stringify(mas)].join(", "));
  }
});
test("identidad: si no consta la cuenta de uno de los dos, un borrado no esconde la compra",()=>{
  // Prueba de una versión anterior, en un móvil sin extracto: la referencia no dice de qué cuenta es.
  const x={merchant:"Luz",category:"luz"}, s=cobrado(rec("Luz","luz"),"nube",null); assert.equal("acc" in s.fixed[0].paymentProofs[2026*12+11],false);
  for(const [mas,b,u] of [[{},110,110],[{obAcc:"ES2"},110,110],[{obAcc:undefined},60,60],[{extId:undefined},110,110]])
    for(const [g,debe] of [[c.bankDeletionLink({...FILA,...mas}),b],[c.gemeloDe({...APUNTE,...x},{...FILA,...mas}),u]])
      assert.equal(gasto(conApunte({...s,gemelos:guardado(g)},x)),debe,JSON.stringify([mas,g.aviso]));
});
test("identidad: la prueba de antes coge la cuenta del extracto solo si no hay duda, y una vez",()=>{
  const x={merchant:"Luz",category:"luz"}, k=2026*12+11, s=cobrado(rec("Luz","luz"),"extracto",null), tx={...s.bankTx[0],acc:"ES1"}, borrado=acc=>[c.bankDeletionLink({...FILA,obAcc:acc})];
  const con=c.reconcileFixedPaymentProofs({...s,bankTx:[tx]},2026,11,28); assert.equal(con.fixed[0].paymentProofs[k].acc,"ES1");
  assert.deepEqual({...con.fixed[0].paymentProofs[k],acc:undefined},{...s.fixed[0].paymentProofs[k],acc:undefined});
  assert.equal(c.reconcileFixedPaymentProofs(con,2026,11,28),con); assert.equal(c.reconcileFixedPaymentProofs(s,2026,11,28),s);
  assert.equal(gasto(conApunte({...con,bankTx:[],gemelos:borrado("ES1")},x)),60); assert.equal(gasto(conApunte({...con,bankTx:[],gemelos:borrado("ES2")},x)),110);
  // Dos cuentas con la misma referencia y ningún dato que diga cuál lo pagó, en el orden que venga.
  const otra={...tx,acc:"ES2",merchant:"Otra Empresa SL"};
  for(const bankTx of [[tx,otra],[otra,tx]]){ const dos=c.reconcileFixedPaymentProofs({...s,bankTx},2026,11,28);
    for(const acc of ["ES1","ES2"]) assert.equal(gasto(conApunte({...dos,gemelos:borrado(acc)},x)),acc==="ES1"?60:110,"extracto con las dos, "+acc);
    const iguales=bankTx.map(q=>({...q,merchant:tx.merchant})), duda=c.reconcileFixedPaymentProofs({...s,bankTx:iguales},2026,11,28); assert.equal("acc" in duda.fixed[0].paymentProofs[k],false);
    for(const acc of ["ES1","ES2"]) assert.equal(gasto(conApunte({...duda,gemelos:borrado(acc)},x)),110,"extracto con dos iguales, "+acc);
    // Con la cuenta ya guardada, manda la de la prueba y no la primera del extracto.
    for(const acc of ["ES1","ES2"]) assert.equal(gasto(conApunte({...con,bankTx,gemelos:borrado(acc)},x)),acc==="ES1"?60:110,"prueba con cuenta, "+acc); }
});
test("identidad: el vínculo guarda la cuenta al unir los de dos móviles, en cualquier orden",()=>{
  const g=c.gemeloDe({...APUNTE,merchant:"Luz"},{...FILA,obAcc:"ES2"}), {acc,ent,...antes}=g; assert.deepEqual([acc,ent],["ES2","sabadell"]);
  for(const l of [[g,antes],[antes,g]]) assert.deepEqual(guardado(l).map(v=>[v.acc,v.ent,v.bankRef]),[["ES2","sabadell","paid-1"]]);
  assert.equal(guardado([{...antes,bankRef:"otra"},g])[0].acc,undefined);
  // La decisión automática que llega con hora no pierde la cuenta que ese mismo vínculo acaba de traer.
  assert.deepEqual(guardado([{...antes,ent},{...g,auto:true,at:5}]).map(v=>[v.acc,v.auto,v.at]),[["ES2",true,5]]);
});

test("identidad: el vínculo de un cargo pendiente no lleva su referencia, que cambia al contabilizarse",()=>{
  for(const como of ["extracto","nube"]){ const a={id:"a",amount:50,date:"2026-11-28T10:00:00.000Z",source:"manual",merchant:"Luz",ent:"sabadell"};
    const g=c.gemeloDe(a,{...FILA,extId:"pendiente-1",obPending:true}); assert.equal(g.bankRef,undefined);
    assert.equal(gasto(conApunte({...cobrado(rec("Luz","luz"),como),gemelos:[g]},{merchant:"Luz",category:"luz"})),60,como); }
});

/* LO QUE ÉL CONFIRMA CUENTA UNA VEZ (23/12/2026, revisión). Dijo «es el mismo» y, como la prueba de una versión anterior no lleva la
   cuenta, su «Comunidad» seguía contando dos veces: peor que lo publicado. Si a un vínculo que no contradice al cobro le falta un
   dato, se hace lo que se hacía antes: con nombre de cuatro letras o más es ese recibo; con uno corto (Luz, IBI) cuenta. */
const LARGOS=[["Comunidad","vivienda"],["Gimnasio","deporte"]], CORTOS=[["Luz","luz"],["IBI","tasas"]];
// La fila del banco marcada como repetida, la respuesta «es el mismo» y la app abierta otra vez con lo que viaja a la nube.
const tresMomentos=(s,x,fila)=>{
  const con=conApunte(s,x), antes={...con,expenses:con.expenses.concat([{...fila,id:"b",possibleDup:true,possibleDupOf:"a"}])}, dicho=c.resolvePossibleDup(antes,"b",true), k=JSON.parse(JSON.stringify(c.slimForCloud(dicho)));
  assert.equal(dicho.expenses.some(e=>e.id==="b"),false);
  return [antes,dicho,{...dicho,bankTx:k.bankTx||[],fixed:k.fixed,gemelos:k.gemelos||[]}].map(gasto);
};
test("confirmado: con la prueba de antes, sin cuenta, el par cuenta una vez al marcarlo, al decirlo y al reabrir",()=>{
  for(const [n,k] of LARGOS) for(const como of ["extracto","nube"]) for(const dia of [24,26,28]){
    const x={merchant:n,category:k,date:`2026-11-${dia}T10:00:00.000Z`}, s=()=>cobrado(rec(n,k),como,null), donde=[n,como,dia].join(", ");
    assert.equal("acc" in s().fixed[0].paymentProofs[2026*12+11],false);
    assert.deepEqual(tresMomentos(s(),x,FILA),[60,60,60],donde);
    // El pendiente lleva otra referencia y otro día, que cambian al contabilizarse.
    assert.deepEqual(tresMomentos(cobrado(rec(n,k),como),x,{...FILA,extId:"pend-1",obPending:true,date:"2026-11-25T10:00:00.000Z"}),[60,60,60],"pendiente, "+donde);
  }
});
test("confirmado: si consta la cuenta, el cargo de otra es otra compra y cuenta",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const como of ["extracto","nube"]) for(const [obAcc,debe] of [["ES1",60],["ES2",110]])
    assert.deepEqual(tresMomentos(cobrado(rec(n,k),como),{merchant:n,category:k},{...FILA,obAcc}),[debe,debe,debe],[n,como,obAcc].join(", "));
});
test("confirmado: si se ven dos cargos iguales no se sabe cuál es, y cuenta",()=>{
  for(const [n,k] of LARGOS){ const s=cobrado(rec(n,k),"nube",null), x={merchant:n,category:k}, g=acc=>c.gemeloDe({...APUNTE,...x},{...FILA,obAcc:acc});
    // El extracto trae los dos: la misma referencia, el mismo día e importe, en dos cuentas.
    const bankTx=["ES1","ES2"].map(acc=>({ent:"sabadell",acc,id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}));
    assert.equal(gasto(conApunte({...s,bankTx,gemelos:guardado(g("ES2"))},x)),110,n+", los dos en el extracto");
    assert.equal(gasto(conApunte({...s,gemelos:guardado([g("ES1"),c.bankDeletionLink({...FILA,obAcc:"ES2"})])},x)),110,n+", los dos en los vínculos");
    assert.equal(gasto(conApunte({...s,gemelos:guardado([g("ES1"),c.gemeloDe({...APUNTE,...x,id:"z"},FILA)])},x)),110,n+", el otro es de otro apunte"); }
});
test("confirmado: con un nombre corto y sin saber la cuenta cuenta, sea del día que sea",()=>{
  for(const [n,k] of CORTOS) for(const dia of [24,26,28]) for(const obAcc of ["ES1","ES2"])
    assert.deepEqual(tresMomentos(cobrado(rec(n,k),"nube",null),{merchant:n,category:k,date:`2026-11-${dia}T10:00:00.000Z`},{...FILA,obAcc}),[110,110,110],[n,dia,obAcc].join(", "));
});
test("borrar no confirma: con un dato de menos queda como antes, y el de otro cargo no esconde nada",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const como of COMO){ const x={merchant:n,category:k}, una=n.length>3?60:110, s=()=>cobrado(rec(n,k),como,null), b=mas=>guardado(c.bankDeletionLink({...FILA,...mas}));
    assert.equal(gasto(conApunte({...s(),gemelos:b()},x)),una,n+", ese cargo, "+como);
    for(const [caso,mas] of [["otro banco",{ent:"bbva"}],["otro importe",{amount:49}],["devolución",{amount:-50}],["otro día",{date:"2026-11-25T10:00:00.000Z",extId:undefined}]].concat(como==="marca"?[]:[["otra referencia",{extId:"otra"}]]))
      assert.equal(gasto(conApunte({...s(),gemelos:b(mas)},x)),110,[n,caso,como].join(", "));
    // El apunte que ya lleva la referencia de otro cargo no es el que él borró.
    if(como!=="marca") assert.equal(gasto(conApunte({...s(),gemelos:b()},{...x,extId:"otra"})),110,n+", el apunte es de otro cargo, "+como); }
});
