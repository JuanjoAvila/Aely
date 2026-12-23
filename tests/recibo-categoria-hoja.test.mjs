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
// Lo que deja «es el mismo»: el vínculo de siempre y el que dice qué cargo era.
const dicho=(a,fila)=>[c.gemeloDe(a,fila),c.gemeloDe(a,fila,true)];
const gasto=s=>cifras(s)[1], COMO=["extracto","nube","marca"];
// Lo que deja la importación: la fila marcada y el vínculo con su apunte, que es lo que viaja. `possibleDupOf` se queda en el móvil que importó.
const marcada=(s,b)=>{ const x=s.expenses.find(e=>e.id===b.possibleDupOf)||{...s.expenses.find(e=>e.id==="a"),id:b.possibleDupOf};
  return {...s,expenses:s.expenses.concat([b]),gemelos:JSON.parse(JSON.stringify(c.pushGemelos(s.gemelos,c.gemelosDeImportacion([b],[x]))))}; };

// EL MISMO PAGO, APUNTADO DESPUÉS (23/12/2026): «Agua» y «Alquiler» apuntados uno o dos días después del cobro contaban dos veces, y en
// lo publicado una. Sin nada que diga que es otra compra, con cuatro letras o más es ese pago; Luz, Gas e IBI cuentan, como siempre.
test("el recibo ya lo cobró el banco: lo apuntado después sin nada que diga que es otra compra es ese pago",()=>{
  for(const como of COMO) for(const [n,k] of [["Agua","agua"],["Alquiler","vivienda"],["Comunidad","vivienda"],["Gimnasio","deporte"]]) for(const dia of [27,28]){
    const x={merchant:n,category:k,date:`2026-11-${dia}T10:00:00.000Z`}, a={id:"a",amount:50,source:"manual",ent:"sabadell",...x}, s=cobrado(rec(n,k),como), con=(g,mas)=>cifras(conApunte({...s,gemelos:guardado(g)},{...x,...mas})), donde=[n,como,dia].join(", ");
    assert.deepEqual(con([]),UNA,donde);
    // Borrar un cargo de otra cosa no cambia nada.
    assert.deepEqual(con(c.bankDeletionLink({...FILA,amount:12,merchant:"Otra tienda",extId:"otra-tienda",ent:"bbva"})),UNA,donde+", borró otra cosa");
    // Con solo la marca del mes, haber borrado uno de otro banco tampoco: no hay cargo con que compararlo.
    for(const mas of [{ent:"bbva",obAcc:"ES2"},{ent:"bbva",obAcc:"ES2",extId:"otra"}]) assert.deepEqual(con(c.bankDeletionLink({...FILA,...mas})),como==="marca"?UNA:DOS,donde+", borró el de otro banco");
    // Una compra distinta de verdad sigue contando: otro importe, otra cosa escrita, otra categoría o lo que contestó él, aquí o en otro móvil.
    assert.equal(con([],{amount:51})[1],111,donde+", otro importe");
    assert.deepEqual(con([],{merchant:n+" del coche"}),DOS,donde+", otra cosa"); assert.deepEqual(con([],{category:"ocio"}),DOS,donde+", otra categoría");
    assert.deepEqual(con({...c.gemeloDe(a,FILA),auto:true,at:1,separado:true}),DOS,donde+", son distintos");
    assert.deepEqual(con(c.gemeloDistinto(c.gemeloDe(a,FILA,true))),DOS,donde+", son distintos en otro móvil");
    assert.deepEqual(con(c.gemeloDistinto(c.gemeloDe({...a,id:"z"},FILA,true))),UNA,donde+", lo dijo de otro apunte");
    assert.deepEqual(con(c.gemeloDistinto({...c.gemeloDe(a,FILA,true),avisoId:undefined})),DOS,donde+", son distintos, sin el id del apunte");
    assert.deepEqual(con({...c.gemeloDe(a,{...FILA,amount:49}),auto:true,at:1,separado:true}),UNA,donde+", son distintos de otro cargo");
    assert.deepEqual(con(c.gemeloDe({...a,id:"z"},{...FILA,ent:"bbva",obAcc:"ES2"},true)),UNA,donde+", el de otro banco es de otro apunte");
    // Los vínculos de antes no dicen el banco ni la referencia: que el cargo pueda ser de otro apunte no es una prueba, y queda como siempre.
    const z={...a,id:"z"}, cena={...z,merchant:"Cena",category:"ocio"}, otroBanco={...FILA,ent:"bbva",obAcc:"ES2"}, bar={...FILA,merchant:"Bar Ejemplo",date:"2026-11-27T10:00:00.000Z",extId:"bar"};
    for(const [q,g] of [["de otro banco",dicho(z,otroBanco)],["de otro banco, de antes",c.gemeloDe(z,otroBanco)],["quizá ese, de antes",c.gemeloDe(z,FILA)],["una cena",dicho(cena,bar)],["una cena, de antes",c.gemeloDe(cena,bar)]]) assert.deepEqual(con(g),UNA,donde+", otro apunte unido: "+q);
    // Si consta que ese cobro es de otro apunte, este es otra compra. Con solo la marca del mes no consta.
    assert.deepEqual(con(dicho(z,FILA)),como==="marca"?UNA:DOS,donde+", ese cobro es de otro apunte");
    // El banco repitió el cobro y la copia es de otro apunte. Si es copia de otra cosa, o ya se borró en otro móvil, no dice nada.
    const repetida=(mas,lapida)=>{ const q=conApunte(s,x), b={...FILA,id:"b",possibleDup:true,possibleDupOf:"z",...mas}, r=marcada(q,b); return cifras(lapida?{...r,...c.lapidaPon(r,c.expenseDeletionKey(b))}:r); };
    assert.deepEqual(repetida(),DOS,donde+", copia de otro apunte"); assert.deepEqual(repetida({amount:49}),UNA,donde+", copia de otra cosa"); assert.deepEqual(repetida({},true),UNA,donde+", copia ya borrada");
  }
});
test("el recibo ya lo cobró el banco: con un nombre corto, o por la hoja, lo apuntado después es otra compra y cuenta",()=>{
  for(const como of COMO){
    for(const [n,k] of [["Luz","luz"],["Gas","gas"],["IBI","tasas"],["Comunidad","vivienda"],["Pensión",null]]){
      const s=conApunte(cobrado(rec(n,k),como),{merchant:n}); assert.deepEqual([cat(s),...cifras(s)],[n==="IBI"?"tasas":"super",...DOS],n+" por la hoja, "+como);
      if(k&&n.length<4) assert.deepEqual(cifras(conApunte(cobrado(rec(n,k),como),{merchant:n,category:k})),DOS,n+" ya guardado con su categoría, "+como);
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
    assert.equal(gasto(conApunte({...s,gemelos:dicho(a,FILA)},x)),falta,n+" «es el mismo», "+como);
    assert.equal(gasto(conApunte({...s,gemelos:[c.bankDeletionLink({...FILA,obAcc:"ES1"})]},x)),falta,n+" borró la fila del banco, "+como);
    assert.equal(gasto(conApunte({...s,gemelos:dicho({...a,id:"z"},FILA)},x)),como==="marca"&&n!=="Luz"?60:110,n+": el mismo que otro apunte, "+como);
    assert.equal(gasto(conApunte({...s,gemelos:[{...c.gemeloDe(a,FILA),auto:true,at:1,separado:true}]},x)),110,n+": separados por él, "+como);
  }
});

test("la fila del banco va marcada como repetida: solo no cuenta el apunte del que es copia",()=>{
  for(const [n,k] of [["Luz","luz"],["Comunidad","vivienda"]]) for(const comercio of [FILA.merchant,n+" Ejemplo SA"]) for(const [de,debe] of [["a",60],["z",110]]){
    const s=cobrado(rec(n,k),"extracto"), rep={...FILA,merchant:comercio,possibleDup:true,possibleDupOf:de};
    s.bankTx=s.bankTx.map(q=>({...q,merchant:comercio}));
    s.fixed=s.fixed.map(({paymentProofs,...f})=>f);
    const con=c.reconcileFixedPaymentProofs(s,2026,11,28), fin=marcada(conApunte(con,{merchant:n,category:k}),rep);
    assert.equal(gasto(fin),debe,n+", "+comercio+", copia de "+de);
    // Sin el vínculo no se sabe de quién es copia: la cifra de siempre, sea de quien sea.
    assert.equal(gasto({...fin,gemelos:[]}),n.length>3?60:110,n+", "+comercio+", sin vínculo, de "+de);
  }
});

test("la decisión sobre la copia llega después y Gastos no se queda con lo de antes",()=>{
  const s=conApunte(cobrado(rec("Luz","luz"),"nube"),{merchant:"Luz",category:"luz"}); assert.equal(gasto(s),110);
  assert.equal(gasto({...s,gemelos:dicho(s.expenses.find(e=>e.id==="a"),FILA)}),60);
});

/* IDENTIDAD DEL CARGO (23/12/2026). Borrar un cargo de otro banco, del mismo día e importe, escondía una compra de verdad: el
   vínculo se comparaba por día, importe y texto. Banco, cuenta o referencia conocidos y distintos son otro cargo; con duda, cuenta.
   Columnas: borrado por él y unido a este apunte, con el extracto o la prueba; y las dos con solo la marca del mes. Las cuatro
   primeras, con nombre corto (Luz, IBI). Las otras, con uno de cuatro letras o más: si falta un dato es ese recibo, como siempre;
   al pedir todos los datos, quien ya había dicho «es el mismo» lo veía contar dos veces. Borrar uno de otro importe, otro día u otro mes no dice nada del apunte. */
const IDENTIDAD=[
  ["ese cargo",                          {},                                               60,60,110,110,  60,60,60,60],
  ["otro banco, otra referencia",        {ent:"bbva",obAcc:"ES2",extId:"otra"},            110,110,110,110,  110,110,60,110],
  ["otro banco, misma referencia",       {ent:"bbva",obAcc:"ES2"},                         110,110,110,110,  110,110,60,110],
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
  ["renombrada, sin referencia",         {merchant:"Otro nombre",obName:"Empresa Ejemplo SA",extId:undefined}, 110,60,110,110,  60,60,60,60],
  ["fechada otro día, su referencia",    {date:"2026-11-25T10:00:00.000Z"},                60,60,110,110,  60,60,60,60],
  ["una devolución con su referencia",   {amount:-50},                                     110,110,110,110,  60,110,60,110],
  ["otro importe, misma referencia",     {amount:49},                                      110,110,110,110,  60,110,60,110],
  ["otro mes con la misma referencia",   {date:"2026-10-26T10:00:00.000Z"},                110,110,110,110,  60,110,60,110],
];
// Las filas que no suman en Gastos, por su id: el total solo puede cuadrar con la pareja equivocada.
const fuera=s=>[...c.recibosSinMarcaDeMes(s,"2026-11").keys()].map(x=>x.id);
test("identidad: solo el cargo que pagó el recibo hace copia lo apuntado después",()=>{
  for(const [n,k] of [["Luz","luz"],["Comunidad","vivienda"],["IBI","tasas"]]) for(const como of COMO) for(const [caso,mas,...debes] of IDENTIDAD){
    const [b,u,bm,um]=debes.slice(n==="Comunidad"?4:0);
    const x={merchant:n,category:k}, a={id:"a",amount:50,date:"2026-11-28T10:00:00.000Z",source:"manual",ent:"sabadell",...x}, fila={...FILA,obAcc:"ES1",...mas}, s=cobrado(rec(n,k),como);
    for(const [via,g,debe] of [["borrado",c.bankDeletionLink(fila),como==="marca"?bm:b],["unido",dicho(a,fila),como==="marca"?um:u]]) if(debe){
      // El vínculo, como queda guardado y vuelve de la nube.
      const fin=conApunte({...s,gemelos:JSON.parse(JSON.stringify(c.pushGemelos([],[g].flat())))},x);
      assert.deepEqual([...cifras(fin),...fuera(fin).filter(i=>i==="a")],debe===60?[...UNA,"a"]:DOS,[n,como,caso,via].join(", "));
    }
  }
});

test("identidad: el cargo de otro banco unido a este apunte lleva su banco",()=>{
  for(const como of COMO){ const s=cobrado(rec("Luz","luz"),como), a={id:"a",amount:50,date:"2026-11-28T10:00:00.000Z",source:"manual",merchant:"Luz"};
    assert.equal(gasto(conApunte({...s,gemelos:guardado(dicho(a,{...FILA,ent:"bbva",obAcc:undefined}))},{merchant:"Luz",category:"luz"})),110,como); }
});

test("identidad: la cuenta que trae el extracto separa dos cargos con la misma referencia",()=>{
  const s=cobrado(rec("Luz","luz"),"extracto"), con={...s,bankTx:s.bankTx.map(q=>({...q,acc:"ES1"}))}, x={merchant:"Luz",category:"luz"};
  for(const [mas,debe] of [[{obAcc:"ES1"},60],[{obAcc:"ES2"},110],[{obAcc:"ES1",extId:undefined},60],[{obAcc:"ES2",extId:undefined},110]])
    assert.equal(gasto(conApunte({...con,gemelos:[c.bankDeletionLink({...FILA,...mas})]},x)),debe,JSON.stringify(mas));
});

test("identidad: si él dijo que este apunte es otro cargo del banco, cuenta aunque sea del mismo día",()=>{
  for(const como of ["extracto","nube"]) for(const date of ["2026-11-24T10:00:00.000Z","2026-11-26T10:00:00.000Z","2026-11-28T10:00:00.000Z"]) for(const [ref,debe] of [["otra",110],["paid-1",60]]){
    const base=conApunte(cobrado(rec("Luz","luz"),como),{merchant:"Luz",category:"luz",date}), b={...FILA,id:"b",extId:ref,obOrd:2,possibleDup:true,possibleDupOf:"a"};
    const s=marcada(base,b), dicho=c.resolvePossibleDup(s,"b",true), donde=[como,date,ref].join(", ");
    assert.equal(gasto(s),debe,"marcada, "+donde); assert.equal(gasto(dicho),debe,"«es el mismo», "+donde);
    // En otro móvil el apunte vuelve sin la referencia, y un vínculo de antes tampoco la lleva.
    assert.equal(gasto({...dicho,expenses:dicho.expenses.map(({extId,...e})=>e.id==="a"?e:{...e,extId})}),debe,"en otro móvil, "+donde);
    assert.equal(gasto({...dicho,gemelos:dicho.gemelos.map(({bankRef,bankRefV,bankRefSign,ent,...g})=>g)}),debe,"vínculo de antes, "+donde);
  }
});

test("identidad: un borrado no esconde lo que ya es de otro cargo, ni si ese cargo se unió a otro apunte",()=>{
  const x={merchant:"Luz",category:"luz"}, borrada=c.bankDeletionLink(FILA), otroApunte=dicho({id:"z",amount:50,date:FILA.date,merchant:"Otra cosa"},FILA);
  for(const como of ["extracto","nube"]){ const s=cobrado(rec("Luz","luz"),como);
    for(const [gemelos,mas,debe] of [[[borrada],{},60],[[borrada],{extId:"paid-1"},60],[[borrada],{extId:"otra"},110],[[borrada,otroApunte],{},110],[[otroApunte,borrada],{},110]])
      assert.equal(gasto(conApunte({...s,gemelos:gemelos.flat()},{...x,...mas})),debe,como+JSON.stringify([gemelos.length,mas])); }
});

test("identidad: si el extracto no trajo referencia, la clave de la prueba no cuenta como una",()=>{
  const s=cobrado(rec("Luz","luz"),"nube"), {extId,...sin}=FILA, x={merchant:"Luz",category:"luz"};
  const p=s.fixed[0].paymentProofs[2026*12+11];
  const viejo=p.key; p.key=p.bank+"|"+[p.date,p.amount,p.merchant].join("|"); assert.notEqual(p.key,viejo);
  for(const fila of [sin,FILA]) assert.equal(gasto(conApunte({...s,gemelos:dicho({id:"a",date:"2026-11-28T10:00:00.000Z",amount:50,merchant:"Luz"},fila)},x)),60);
});

test("identidad: la fila marcada como repetida y renombrada se reconoce por el nombre que le dio el banco",()=>{
  const s=conApunte(cobrado(rec("Luz","luz"),"extracto"),{merchant:"Luz",category:"luz"}), b={...FILA,id:"b",extId:undefined,obName:FILA.merchant,merchant:"Otro nombre",possibleDup:true,possibleDupOf:"a"};
  assert.equal(gasto(marcada(s,b)),60);
});

/* LA MISMA REFERENCIA EN DOS CUENTAS (23/12/2026). Hay bancos que la repiten. En el móvil con el extracto se veía que eran dos
   cargos; en el otro solo viaja la prueba, que no llevaba la cuenta, y desaparecía una compra de 50. */
const guardado=g=>JSON.parse(JSON.stringify(c.pushGemelos([],[g].flat(2))));
const APUNTE={id:"a",amount:50,date:"2026-11-28T10:00:00.000Z",source:"manual",ent:"sabadell"};
test("identidad: la cuenta viaja en la prueba y en el vínculo, y separa dos cargos con la misma referencia",()=>{
  for(const [n,k] of [["Luz","luz"],["IBI","tasas"],["Comunidad","vivienda"]]) for(const como of ["extracto","nube"]){
    const x={merchant:n,category:k}, larga=n==="Comunidad", s=cobrado(rec(n,k),como); assert.equal(s.fixed[0].paymentProofs[2026*12+11].acc,"ES1");
    for(const [mas,b,u] of [[{},UNA,UNA],[{obAcc:"ES2"},DOS,DOS],[{obAcc:undefined},larga?UNA:DOS,UNA],[{obAcc:"ES2",extId:undefined},DOS,DOS],[{extId:undefined},UNA,UNA]])
      for(const [via,g,debe] of [["borrado",c.bankDeletionLink({...FILA,...mas}),b],["unido",dicho({...APUNTE,...x},{...FILA,...mas}),u]])
        assert.deepEqual(cifras(conApunte({...s,gemelos:guardado(g)},x)),debe,[n,como,via,JSON.stringify(mas)].join(", "));
  }
});
test("identidad: si no consta la cuenta de uno de los dos, un borrado no esconde la compra",()=>{
  // Prueba de una versión anterior, en un móvil sin extracto: la referencia no dice de qué cuenta es.
  const x={merchant:"Luz",category:"luz"}, s=cobrado(rec("Luz","luz"),"nube",null); assert.equal("acc" in s.fixed[0].paymentProofs[2026*12+11],false);
  for(const [mas,b,u] of [[{},110,110],[{obAcc:"ES2"},110,110],[{obAcc:undefined},60,60],[{extId:undefined},110,110]])
    for(const [g,debe] of [[c.bankDeletionLink({...FILA,...mas}),b],[dicho({...APUNTE,...x},{...FILA,...mas}),u]])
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
/* DOS MÓVILES CONTESTAN DE CARGOS DISTINTOS (23/12/2026, revisión). Cada uno se quedaba con lo suyo para siempre: 60 en uno y 110 en el
   otro. Los dos vínculos se guardan enteros y la cifra es la misma en los dos, la que ya daba la app antes de saber las cuentas. */
const UNO={obAcc:"ES1"}, OTRO={obAcc:"ES2"}, ref=(id,mas)=>({extId:id,...mas});
const decide=(s,fila,como)=>{ const b={...FILA,...fila,id:"b",possibleDup:true,possibleDupOf:"a"};
  return como==="borra" ? {...s,gemelos:c.pushGemelos(s.gemelos,[c.bankDeletionLink(b)])} : c.resolvePossibleDup({...s,expenses:s.expenses.concat([b])},"b",true); };
const juegos=l=>JSON.stringify([...new Set(l.map(g=>[g.avisoId||"",g.aviso,g.banco].join()))].sort());
test("dos móviles: la unión da la misma cifra en los dos órdenes, repetida y en un tercero",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const como of ["extracto","nube"]) for(const acc of ["ES1",null])
    for(const [caso,a,b,via] of [["cuentas",UNO,OTRO],["referencias",UNO,ref("paid-2",UNO)],["borrados de otra referencia",UNO,ref("paid-2",UNO),"borra"],
      ["borrados de otra cuenta",UNO,OTRO,"borra"],["pendiente y cargo",ref("pend-1",{...OTRO,obPending:true}),UNO]]){
      const s=conApunte(cobrado(rec(n,k),como,acc),{merchant:n,category:k}), A=decide(s,a,via), B=decide(s,b,via), une=(x,y)=>({...x,gemelos:guardado(c.fusionarGemelos(x.gemelos,y.gemelos))});
      const ab=une(A,B), ba=une(B,A), debe=n.length>3?60:110, donde=[n,como,acc,caso].join(", ");
      const todos=[ab,ba,une(ab,ba),une(ba,ab),{...s,gemelos:guardado(ab.gemelos)},{...s,gemelos:guardado(ba.gemelos)}];
      assert.deepEqual(todos.map(gasto),todos.map(()=>debe),donde);
      // Repetida, la unión no cambia: ni una fila más.
      for(const v of [ab,ba]) assert.equal(c.fusionarGemelos(v.gemelos,v.gemelos),v.gemelos,donde);
      const fin=une(ab,ba); assert.equal(c.fusionarGemelos(fin.gemelos,une(ba,ab).gemelos),fin.gemelos,donde);
      // Lo que cada uno dijo, con su cargo dentro, está en los dos.
      const enteros=v=>juegos(v.gemelos.filter(g=>!via||g.banco.startsWith("expense-account|"))); assert.equal(enteros(ab),enteros(ba),donde);
    }
});
test("dos móviles: si los dos dicen lo mismo, la unión es lo que ya decía cada uno",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const [fila,debe] of [[UNO,60],[OTRO,110]]){
    const s=conApunte(cobrado(rec(n,k),"nube"),{merchant:n,category:k}), A=decide(s,fila), B=decide(s,fila);
    assert.equal(c.fusionarGemelos(A.gemelos,B.gemelos),A.gemelos); assert.equal(gasto(A),debe,n+fila.obAcc);
    const C=decide(s,fila,"borra"); assert.equal(c.fusionarGemelos(C.gemelos,decide(s,fila,"borra").gemelos),C.gemelos,"el mismo borrado"); }
});
test("dos móviles: lo que se dijo de otro cargo no contradice lo de este",()=>{
  const x={merchant:"Luz",category:"luz"}, s=conApunte(cobrado(rec("Luz","luz"),"nube"),x), este=c.bankDeletionLink(FILA);
  assert.equal(gasto({...s,gemelos:guardado([este,c.bankDeletionLink({...FILA,ent:"bbva",obAcc:"ES9",extId:"otra",merchant:"Otro cobro"})])}),60,"borró además otra cosa");
  assert.equal(gasto({...s,gemelos:guardado([este,dicho({...APUNTE,...x,id:"z"},{...FILA,obAcc:"ES2"})])}),60,"el de otra cuenta es de otro apunte");
  // Este apunte son dos cargos que no pagaron el recibo: ninguno falta por saber, así que cuenta.
  const l={merchant:"Comunidad",category:"vivienda",date:"2026-11-26T10:00:00.000Z"}, a={...APUNTE,...l};
  assert.equal(gasto(conApunte({...cobrado(rec("Comunidad","vivienda"),"nube"),gemelos:guardado([dicho(a,{...FILA,...OTRO}),dicho(a,{...FILA,amount:49})])},l)),110,"unido a otro importe y a otra cuenta");
});
test("dos móviles: la referencia que el apunte lleva en uno de ellos no cambia la cifra",()=>{
  // Al decir «es el mismo» el apunte se queda la del banco, pero esa no viaja.
  for(const [n,k] of CORTOS) for(const mas of [{obOrd:2,extId:undefined},{extId:undefined,obAcc:undefined}]) for(const extId of [undefined,"paid-1","otra"]){
    const x={merchant:n,category:k}, s=cobrado(rec(n,k),"nube"); assert.equal(gasto(conApunte({...s,gemelos:guardado(dicho({...APUNTE,...x},{...FILA,...mas}))},{...x,extId})),110,[n,extId,JSON.stringify(mas)].join(", ")); }
});
test("dos móviles: el vínculo de siempre no lleva campos nuevos y el del cargo va entero en lo que viaja",()=>{
  const a={...APUNTE,merchant:"Luz"}, [g,d]=dicho(a,{...FILA,...OTRO});
  assert.deepEqual(Object.keys(g).sort(),["aviso","avisoId","banco"]); assert.deepEqual(Object.keys(d).sort(),["at","auto","aviso","avisoId","banco"]); assert.ok(d.at<0);
  assert.equal(g.banco,c.keyOfExpense(FILA)); assert.deepEqual([...c.gemeloCargoDe(d)],["sabadell","ES2","paid-1"]);
  // Una noti repetida deja solo el de siempre: el del cargo es para lo apuntado a mano.
  const s=estado([],[{id:"w",date:FILA.date,amount:50,merchant:"Tienda",category:"otros",ent:"sabadell",source:"wallet"},{...FILA,id:"b",possibleDup:true,possibleDupOf:"w"}]);
  assert.equal(c.resolvePossibleDup(s,"b",true).gemelos.length,1);
});
/* EL TOPE DE 500 (23/12/2026, revisión). Lo confirmado sobre un apunte a mano guarda además qué cargo era. Con 499 guardados, esa entrada
   de más echaba al vínculo más antiguo, que la publicada conservaba: su aviso volvía a quedar libre para otro cargo.
   `publicada` es la unión de la 4.26.335 con lo que afecta aquí: qué campos conserva y a quién tira. */
const publicada=(l,mas)=>{ const f=g=>(g.avisoId||g.aviso)+"\u0000"+g.banco, ya=new Set(l.map(f)), o=l.slice();
  mas.forEach(g=>{ if(ya.has(f(g))) return; ya.add(f(g)); const it={aviso:g.aviso,banco:g.banco};
    if(g.bankRef){ it.bankRef=g.bankRef; it.ent=g.ent; } if(g.avisoId) it.avisoId=g.avisoId; if(g.auto){ it.auto=true; it.at=Number(g.at)||0; } o.push(it); });
  return o.length>500 ? o.sort((x,y)=>(x.at||0)-(y.at||0)).slice(-500) : o; };
const viejos=(k,de="2025-01-01")=>Array.from({length:k},(_,i)=>({avisoId:"h"+i,aviso:de+"|1|Aviso|h"+i,banco:de+"|1|Banco"+i}));
const delCargo=g=>g.banco.startsWith("expense-account|"), siempre=l=>guardado(l).filter(g=>!delCargo(g)), ids=l=>l.map(g=>g.avisoId);
const par=(i,fila)=>{ const date=fila&&fila.date||new Date(Date.UTC(2026,0,1+i%300,10)).toISOString(); return dicho({...APUNTE,id:"m"+i,date},{...FILA,merchant:"Cargo "+i,...fila,date}); };
// De los de siempre quedan 500: sale antes el del cargo más viejo, esté donde esté en la lista.
const dia=g=>g.banco.split("|").slice(-3)[0], tope=l=>{ const x=l.map((g,i)=>[dia(g),i]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]-b[1]).slice(0,Math.max(0,l.length-500)).map(v=>v[1]); return l.filter((g,i)=>!x.includes(i)); };
test("tope: confirmar uno más conserva los mismos vínculos que la publicada, también en lo que viaja, y su respuesta se guarda siempre",()=>{
  for(const k of [0,250,498,499,500,501]) for(const lleno of [false,true]){
    const s=conApunte(cobrado(rec("Luz","luz"),"nube"),{merchant:"Luz",category:"luz"});
    // Todos confirmados con su cargo, o todos de antes.
    const antes=lleno ? Array.from({length:k},(_,i)=>par(i)).reduce((l,p)=>guardado(c.pushGemelos(l,p)),[]) : viejos(k);
    const v=decide({...s,gemelos:antes},UNO), base=[...(lleno?Array.from({length:k},(_,i)=>par(i)[0]):antes),dicho({...APUNTE,merchant:"Luz"},FILA)[0]], donde=k+(lleno?" con cargo":" de antes");
    assert.deepEqual(ids(siempre(v.gemelos)),ids(tope(base)),donde); assert.deepEqual(ids(siempre(c.slimForCloud(v).gemelos)),ids(tope(base)),donde);
    if(!lleno) assert.deepEqual(ids(tope(base)),ids(base.slice(-500)),donde+": los de la publicada");
    // Lo que contestó no gasta sitio: están todas sus respuestas y la cifra es la misma con el registro lleno que vacío.
    assert.equal(v.gemelos.filter(delCargo).length,lleno?base.length:1,donde); assert.equal(gasto(v),60,donde);
    for(const g of tope(base)) assert.ok(c.avisoYaEmparejado(c.avisosEmparejados(v),{id:g.avisoId}),donde);
  }
});
test("tope: la publicada en medio suelta el cargo antes que un vínculo suyo, y los más viejos primero",()=>{
  for(const k of [470,490,499,500]) for(const orden of [0,1]){
    const de=viejos(k), rama=Array.from({length:20},(_,i)=>par(19-i)).reduce((l,p)=>guardado(c.pushGemelos(l,p)),de), solo=Array.from({length:20},(_,i)=>par(19-i)[0]);
    // El otro móvil lleva la publicada: baja lo de la rama, confirma quince más y lo devuelve, repetido.
    const suyos=viejos(515).slice(500), une=(l,x)=>orden&&l.length<400 ? publicada(x,l) : publicada(l,x);
    let v=une(de,rama), p=une(de,solo); for(const g of suyos){ v=publicada(v,[g]); p=publicada(p,[g]); }
    const orden1=l=>ids(siempre(l)).sort(); assert.deepEqual(orden1(v),orden1(p),"publicada, "+k);
    let n=rama, q=publicada(de,solo); for(let i=0;i<3;i++){ n=guardado(c.fusionarGemelos(n,v)); q=publicada(q,p); v=publicada(v,n); p=publicada(p,q); }
    assert.deepEqual(orden1(n),orden1(q),"rama, "+k); assert.deepEqual(orden1(v),orden1(p),"publicada otra vez, "+k); assert.ok(siempre(n).length<=500);
    assert.equal(n.filter(delCargo).length,20,"en la rama están todas las respuestas, "+k);
  }
});
test("tope: dos móviles guardan los mismos cargos en los dos órdenes, y todas las respuestas de los dos",()=>{
  for(const k of [485,486,488,489,493,494,495,499]){
    const mk=fila=>[0,1,2,3,3].map((d,i)=>par(i,{...fila,date:"2026-11-"+(10+d)+"T10:00:00.000Z"})).reduce((l,p)=>guardado(c.pushGemelos(l,p)),viejos(k));
    const A=mk(UNO), B=mk(OTRO), ab=guardado(c.fusionarGemelos(A,B)), ba=guardado(c.fusionarGemelos(B,A)), cargos=l=>l.filter(delCargo).map(g=>g.banco).sort();
    assert.deepEqual(cargos(ab),cargos(ba),"orden, "+k); assert.deepEqual(ids(siempre(ab)),ids([...viejos(k),...[0,1,2,3,4].map(i=>par(i)[0])].slice(-500)));
    const n={}; ab.filter(delCargo).forEach(g=>n[g.avisoId]=(n[g.avisoId]||0)+1); assert.deepEqual(Object.values(n),[2,2,2,2,2],"lo de los dos móviles, "+k);
    // Lo que no cabe vuelve a llegar del otro móvil: la lista no cambia y no se sube otra vez.
    for(const l of [ba,A,B]) assert.equal(c.fusionarGemelos(ab,l),ab,"repetida, "+k);
  }
});
test("tope: dos móviles que borraron cargos de otra referencia ven la cifra de siempre, quepan o no",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const lleno of [0,496,498,499,500]) for(const acc of ["ES1",undefined]){
    const x={merchant:n,category:k}, s=cobrado(rec(n,k),"nube",acc||null), borra=extId=>guardado(c.pushGemelos(viejos(lleno),[c.bankDeletionLink({...FILA,obAcc:acc,extId})]));
    const A=borra("paid-1"), B=borra("paid-2"), ab=guardado(c.fusionarGemelos(A,B)), ba=guardado(c.fusionarGemelos(B,A)), nuevo=guardado(c.fusionarGemelos([],ab)), tarde=guardado(c.fusionarGemelos(A,ba)), tercero=guardado(c.fusionarGemelos(A,ab));
    for(const l of [ab,ba,nuevo,tarde,tercero]){ assert.ok(l.filter(g=>!(g.at<0)).length<=500); assert.equal(gasto(conApunte({...s,gemelos:l},x)),n.length>3?60:110,[n,lleno,acc].join(", ")); }
    assert.equal(c.fusionarGemelos(ab,ba),ab); assert.equal(siempre(ab).length+ab.filter(g=>delCargo(g)&&!(g.at<0)).length,Math.min(500,lleno+1));
    // Todo pasa por un móvil con la publicada, que se queda con la primera referencia: el que no se entera de la otra da la misma cifra.
    for(const [uno,otro] of [[A,B],[B,A]]){ let a=uno, b=otro, o=viejos(lleno); for(let i=0;i<3;i++){ o=publicada(o,a); b=guardado(c.fusionarGemelos(b,o)); o=publicada(o,b); a=guardado(c.fusionarGemelos(a,o)); }
      for(const l of [a,b]) assert.equal(gasto(conApunte({...s,gemelos:l},x)),n.length>3?60:110,[n,lleno,acc,"con la publicada"].join(", ")); }
    // Borrar el de otra cuenta sigue sin esconder nada, aunque los dos móviles borraran referencias distintas.
    if(acc){ const o=e=>guardado(c.bankDeletionLink({...FILA,obAcc:"ES2",extId:e})); assert.equal(gasto(conApunte({...s,gemelos:c.fusionarGemelos(o("paid-1"),o("paid-2"))},x)),110,n+", otra cuenta"); }
  }
});
test("tope: con el sitio reservado para cargos más nuevos, dos borrados dan la misma cifra aunque la lista no llegue a 500",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const [de,cargos] of [[498,1],[496,2],[494,3],[480,10]]) for(const acc of ["ES1",undefined]){
    const x={merchant:n,category:k}, s=cobrado(rec(n,k),"nube",acc||null);
    // Los apuntes confirmados son de después: la publicada suelta antes el detalle de los borrados.
    const lista=Array.from({length:cargos},(_,i)=>par(i,{date:"2026-11-28T10:00:00.000Z",amount:7,extId:"otro-"+i})).reduce((l,p)=>guardado(c.pushGemelos(l,p)),viejos(de-cargos)), borra=extId=>guardado(c.pushGemelos(lista,[c.bankDeletionLink({...FILA,obAcc:acc,extId})]));
    for(const [uno,otro] of [["paid-1","paid-2"],["paid-2","paid-1"]]){ let a=borra(uno), b=borra(otro), o=lista; for(let i=0;i<3;i++){ o=publicada(o,a); b=guardado(c.fusionarGemelos(b,o)); o=publicada(o,b); a=guardado(c.fusionarGemelos(a,o)); }
      for(const l of [a,b]) assert.equal(gasto(conApunte({...s,gemelos:l},x)),n.length>3?60:110,[n,de,cargos,acc,uno,l.length].join(", ")); }
  }
});
test("tope: dos borrados contradichos con el registro lleno siguen dando la misma cifra si luego se deshacen vínculos",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const acc of ["ES1",undefined]) for(const [uno,otro] of [["paid-1","paid-2"],["paid-2","paid-1"]]){
    const x={merchant:n,category:k}, s=cobrado(rec(n,k),"nube",acc||null), borra=extId=>guardado(c.pushGemelos(viejos(499),[c.bankDeletionLink({...FILA,obAcc:acc,extId})]));
    // El que junta los dos borrados y el que, con el suyo, recibe la unión ya hecha.
    const junta=guardado(c.fusionarGemelos(borra(uno),borra(otro))), recibe=guardado(c.fusionarGemelos(borra(uno),junta));
    for(const l of [junta,recibe]){ assert.equal(l.length,502); assert.equal(gasto(conApunte({...s,gemelos:l.slice(100)},x)),n.length>3?60:110,[n,acc,uno].join(", ")); }
  }
});
test("tope: con el mismo día, o con el apunte cambiado de fecha en un móvil, los dos sueltan los mismos",()=>{
  const l=[7,3,9,1].flatMap(i=>par(i,{date:"2026-11-20T10:00:00.000Z"})), x=par(5,{date:"2026-11-10T10:00:00.000Z"}), y=par(5,{date:"2026-11-28T10:00:00.000Z",extId:"paid-3"});
  const cargos=v=>guardado(v).filter(delCargo).map(g=>g.avisoId+g.banco).sort(), todos=[...l,...x,...y];
  for(const k of [482,484,486,488,490]) assert.deepEqual(cargos(c.pushGemelos(viejos(k),todos)),cargos(c.pushGemelos(viejos(k),todos.slice().reverse())),String(k));
});
test("identidad: la referencia de un cargo pendiente no lo separa ni lo confirma, y da lo mismo marcado que contestado",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const como of ["extracto","nube"]) for(const acc of ["ES1",null]) for(const extId of ["pend-1",undefined]){
    const debe=n.length>3?60:110; assert.deepEqual(tresMomentos(cobrado(rec(n,k),como,acc),{merchant:n,category:k},{...FILA,...(acc?UNO:{}),extId,obPending:true}),[debe,debe,debe],[n,como,acc,extId].join(", ")); }
});

/* LO QUE ÉL CONFIRMA CUENTA UNA VEZ (23/12/2026, revisión). Dijo «es el mismo» y, como la prueba de una versión anterior no lleva la
   cuenta, su «Comunidad» seguía contando dos veces: peor que lo publicado. Si a un vínculo que no contradice al cobro le falta un
   dato, se hace lo que se hacía antes: con nombre de cuatro letras o más es ese recibo; con uno corto (Luz, IBI) cuenta. */
const IDENTIDAD_FILA=[["ese",{}],["otra cuenta",{obAcc:"ES2"}],["sin cuenta",{obAcc:undefined}],["otra referencia",{extId:"paid-2"}],["pendiente",{extId:"pend",obPending:true}]];
const LARGOS=[["Comunidad","vivienda"],["Gimnasio","deporte"]], CORTOS=[["Luz","luz"],["IBI","tasas"]];
// La fila del banco marcada como repetida, la respuesta «es el mismo» y la app abierta otra vez con lo que viaja a la nube.
const tresMomentos=(s,x,fila)=>{
  const con=conApunte(s,x), antes=marcada(con,{...fila,id:"b",possibleDup:true,possibleDupOf:"a"}), dicho=c.resolvePossibleDup(antes,"b",true), k=JSON.parse(JSON.stringify(c.slimForCloud(dicho)));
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
test("confirmado: con dos cargos iguales y sin saber cuál pagó el recibo, la misma cifra con el extracto y sin él",()=>{
  for(const [n,k] of LARGOS){ const s=cobrado(rec(n,k),"nube",null), x={merchant:n,category:k}, g=acc=>dicho({...APUNTE,...x},{...FILA,obAcc:acc});
    // El extracto trae los dos: la misma referencia, el mismo día e importe, en dos cuentas.
    const bankTx=["ES1","ES2"].map(acc=>({ent:"sabadell",acc,id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}));
    for(const tx of [bankTx,[]]) for(const acc of ["ES1","ES2"]) assert.equal(gasto(conApunte({...s,bankTx:tx,gemelos:guardado(g(acc))},x)),60,[n,tx.length,acc].join(", "));
    assert.equal(gasto(conApunte({...s,gemelos:guardado([g("ES1"),c.bankDeletionLink({...FILA,obAcc:"ES2"})])},x)),60,n+", unido uno y borrado el otro");
    assert.equal(gasto(conApunte({...s,gemelos:guardado([g("ES1"),dicho({...APUNTE,...x,id:"z"},FILA)])},x)),60,n+", el otro es de otro apunte, y tampoco se sabe cuál pagó"); }
});
test("confirmado: con un nombre corto y sin saber la cuenta cuenta, sea del día que sea",()=>{
  for(const [n,k] of CORTOS) for(const dia of [24,26,28]) for(const obAcc of ["ES1","ES2"])
    assert.deepEqual(tresMomentos(cobrado(rec(n,k),"nube",null),{merchant:n,category:k,date:`2026-11-${dia}T10:00:00.000Z`},{...FILA,obAcc}),[110,110,110],[n,dia,obAcc].join(", "));
});
test("borrar no confirma: con un dato de menos queda como antes, y el de otro banco no esconde nada",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const como of COMO){ const x={merchant:n,category:k}, una=n.length>3?60:110, s=()=>cobrado(rec(n,k),como,null), b=mas=>guardado(c.bankDeletionLink({...FILA,...mas}));
    assert.equal(gasto(conApunte({...s(),gemelos:b()},x)),una,n+", ese cargo, "+como);
    for(const [caso,mas] of [["otro banco",{ent:"bbva"}],["otro importe",{amount:49}],["devolución",{amount:-50}],["otro día",{date:"2026-11-25T10:00:00.000Z",extId:undefined}]].concat(como==="marca"?[]:[["otra referencia",{extId:"otra"}]]))
      assert.equal(gasto(conApunte({...s(),gemelos:b(mas)},x)),una===60&&(como==="marca"||!/^otr[oa] (banco|referencia)$/.test(caso))?60:110,[n,caso,como].join(", "));
    // El apunte que ya lleva la referencia de otro cargo no es el que él borró.
    if(como!=="marca") assert.equal(gasto(conApunte({...s(),gemelos:b()},{...x,extId:"otra"})),110,n+", el apunte es de otro cargo, "+como); }
});
test("identidad: si el cargo se unió a otro apunte, borrar uno igual no esconde la compra, aunque no conste la cuenta",()=>{
  // El banco lo trajo dos veces: una se unió a «z» y la otra se borró. Lo apuntado después es otra compra.
  const z={...APUNTE,id:"z",merchant:"Otro apunte",category:"ocio"};
  // Sin referencia en ninguno de los dos lados no consta que sea ese cobro.
  for(const [n,k] of LARGOS){ const s=estado([rec(n,k)]); s.bankTx=[{ent:"sabadell",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}];
    const q=c.reconcileFixedPaymentProofs(s,2026,11,28), nube=JSON.parse(JSON.stringify(c.slimForCloud(q))); assert.equal(q.fixed[0].paymentProofs[2026*12+11].kind,"book");
    for(const t of [q,{...q,bankTx:[],fixed:nube.fixed}]) assert.equal(gasto(conApunte({...t,gemelos:guardado(dicho(z,{...FILA,extId:undefined}))},{merchant:n,category:k})),60,n+", sin referencia"); }
  for(const [n,k] of LARGOS) for(const como of COMO){
    const s=conApunte(cobrado(rec(n,k),como,null),{merchant:n,category:k}), borrado=c.bankDeletionLink(FILA), con=l=>gasto({...s,gemelos:guardado(l)}), consta=como==="marca"?60:110;
    assert.equal(con([dicho(z,FILA),borrado]),consta,[n,como].join(", ")); assert.equal(con(dicho(z,FILA)),consta,[n,como,"sin borrar"].join(", "));
    // Otra referencia u otra tienda no es ese cobro, y sin ese otro apunte no se sabe: la cifra de siempre.
    for(const mas of [{extId:"otra"},{merchant:"Otra tienda"}]) assert.equal(con(dicho(z,{...FILA,...mas})),60,[n,como,"unido a otra cosa",JSON.stringify(mas)].join(", "));
    assert.equal(con([borrado]),60,[n,como,"solo el borrado"].join(", ")); }
});
test("sin contestar: el móvil que importó el cargo y el que lo bajó de la nube, que no sabe con qué apunte casa, dan la misma cifra",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const acc of ["ES1",null]) for(const dia of [24,26,28]) for(const [caso,mas] of IDENTIDAD_FILA){
    const con=conApunte(cobrado(rec(n,k),"nube",acc),{merchant:n,category:k,date:`2026-11-${dia}T10:00:00.000Z`}), b={...FILA,...mas,id:"b",possibleDup:true,possibleDupOf:"a"};
    const importa={...con,expenses:con.expenses.concat([b]),gemelos:guardado(c.gemelosDeImportacion([b],con.expenses))}, baja={...importa,expenses:con.expenses.concat([{...b,possibleDupOf:undefined}])};
    assert.equal(gasto(baja),gasto(importa),[n,acc,dia,caso].join(", "));
    // Renombrada después de importarla, el vínculo lleva el nombre del banco.
    const otroNombre=s=>({...s,expenses:s.expenses.map(e=>e.id==="b"?{...e,obName:e.merchant,merchant:"Otro nombre"}:e)});
    assert.equal(gasto(otroNombre(baja)),gasto(importa),[n,acc,dia,caso,"renombrado"].join(", "));
    // Con «son distintos» ya en el registro, la fila que sigue marcada no es de nadie, y lo apuntado después del cobro es otra compra.
    const separa=s=>({...s,gemelos:guardado(s.gemelos.map(g=>({...g,auto:true,at:1,separado:true})))});
    assert.equal(gasto(separa(baja)),dia===28?110:gasto({...con,gemelos:[]}),[n,acc,dia,caso,"separado"].join(", "));
    // Si el vínculo dice que es de otro apunte, también para el que la importó.
    const deOtro=s=>({...s,gemelos:guardado(c.gemelosDeImportacion([{...b,possibleDupOf:"z"}],con.expenses.concat([{...con.expenses.find(e=>e.id==="a"),id:"z",merchant:"Otra compra"}])))});
    assert.equal(deOtro(baja).gemelos.length,1); assert.equal(gasto(deOtro(importa)),gasto(deOtro(baja)),[n,acc,dia,caso,"de otro"].join(", "));
    // Sin su vínculo en el registro, el que la bajó no sabe de quién es: como la publicada. Si es de otro cargo, un nombre corto cuenta.
    const sola=s=>gasto({...s,gemelos:[]}), distinto=caso==="otra referencia"||acc&&caso==="otra cuenta", largo=n.length>3;
    assert.equal(sola(baja),largo&&!distinto?60:!largo&&distinto?110:sola(con),[n,acc,dia,caso,"sin vínculo"].join(", "));
    // La marcada de otra cosa, de otro importe o de otra semana, no.
    if(distinto) for(const [q,x] of [["importe",{amount:49}],["día",{date:"2026-11-10T10:00:00.000Z"}]]) assert.equal(sola({...baja,expenses:con.expenses.concat([{...b,...x,possibleDupOf:undefined}])}),sola(con),[n,acc,dia,caso,"otro "+q].join(", "));
    // Que no sea de otro apunte no dice de quién es.
    assert.equal(gasto({...baja,gemelos:deOtro(baja).gemelos.map(g=>({...g,auto:true,at:1,separado:true}))}),sola(baja),[n,acc,dia,caso,"no es del otro"].join(", "));
    // Con el borrado hecho en otro móvil, la fila que aún está en este ya no dice nada.
    const link=l=>guardado(c.pushGemelos(l,[c.bankDeletionLink(b)])), borro={...con,gemelos:link(importa.gemelos)}, queda={...importa,gemelos:borro.gemelos};
    assert.equal(gasto({...queda,...c.lapidaPon(queda,c.expenseDeletionKey(b))}),gasto(borro),[n,acc,dia,caso,"borrado en otro"].join(", "));
    // Y al contestar no se mueve.
    assert.equal(gasto(c.resolvePossibleDup(importa,"b",true)),gasto(importa),[n,acc,dia,caso,"contestado"].join(", ")); }
});
test("tope: el detalle de dos borrados contradichos que soltó una versión anterior vuelve entero, y la lista que entra no se toca",()=>{
  const b=(acc,extId)=>c.bankDeletionLink({...FILA,obAcc:acc,extId}), llena=guardado(c.fusionarGemelos(guardado(c.pushGemelos(viejos(499),[b("ES1","paid-1")])),[b("ES1","paid-2")])), hueco=llena.filter(g=>!(g.at<0)).slice(100), copia=JSON.stringify(hueco);
  assert.equal(hueco.filter(delCargo).length,1,"solo el borrado, sin su detalle");
  const vuelve=c.fusionarGemelos(hueco,[b("ES1","paid-2")]);
  assert.equal(JSON.stringify(hueco),copia); assert.equal(vuelve.length,hueco.length+2);
});
test("dos cargos de la misma clave: lo que se conteste, o no, del de otro apunte no cambia el recibo ya unido",()=>{
  // Mismo día, importe y comercio en otro banco: la clave es la misma. Con el registro lleno el detalle del cargo no cabe, y queda el vínculo de siempre.
  const otraTienda={id:"z",date:"2026-11-28T10:00:00.000Z",amount:50,merchant:"Otra tienda",category:"ocio",ent:"sabadell",source:"manual"}, cuenta=s=>s.expenses.filter(e=>["a","z","otro"].includes(e.id)&&c.expenseCountsBudget(e,s)).map(e=>e.id).join();
  for(const [n,k] of LARGOS) for(const acc of ["ES1",null]) for(const lleno of [0,499]) for(const dia of [26,28]) for(const antes of [true,false]){
    const q=[n,acc,lleno,dia,antes].join(", "), con=conApunte(cobrado(rec(n,k),"nube",acc),{merchant:n,category:k,date:`2026-11-${dia}T10:00:00.000Z`});
    const suya={...FILA,id:"b",possibleDup:true,possibleDupOf:"a"}, otra={...FILA,id:"otro",ent:"bbva",obAcc:"ES9",extId:"r1",possibleDup:true,possibleDupOf:"z"};
    const entra=(s,b)=>({...s,expenses:s.expenses.concat([b]),gemelos:guardado(c.pushGemelos(s.gemelos||[],c.gemelosDeImportacion([b],s.expenses)))}), une=s=>c.resolvePossibleDup(s,"b",true);
    const s0={...con,expenses:con.expenses.concat([otraTienda]),gemelos:viejos(lleno)}, s=antes?une(entra(entra(s0,otra),suya)):entra(une(entra(s0,suya)),otra);
    assert.equal(s.gemelos.filter(g=>g.banco===c.keyOfExpense(FILA)).length,2,q);
    // Otro móvil baja la fila sin saber de cuál es, y lo apuntado a mano sin la referencia del cargo.
    const recarga={...s,expenses:s.expenses.map(e=>e.id==="otro"?{...e,possibleDupOf:undefined}:e)}, movil={...recarga,expenses:recarga.expenses.map(e=>e.id==="a"?{...e,extId:undefined}:e)};
    for(const [quien,x] of [["importó",s],["recarga",recarga],["otro móvil",movil]]){
      assert.equal(cuenta(x),"z",[q,quien,"sin contestar"].join(", "));
      const y=c.resolvePossibleDup(x,"otro",false); assert.equal(cuenta(y),"z,otro",[q,quien,"son distintos"].join(", "));
      // Donde se sabe de cuál es, solo se deshace el suyo.
      if(quien!=="otro móvil") assert.deepEqual(y.gemelos.filter(g=>g.banco===c.keyOfExpense(FILA)).map(g=>g.avisoId),["a"],[q,quien].join(", ")); }
    // De un aviso del móvil no se guarda nada: vuelve a estar libre, como siempre.
    const aviso={...s,expenses:s.expenses.map(e=>e.id==="a"?{...e,source:"noti"}:e)};
    assert.equal(c.resolvePossibleDup(aviso,"otro",false).gemelos.filter(g=>g.banco===c.keyOfExpense(FILA)).length,0,q+", aviso"); }
});
test("dos móviles: del mismo cargo uno dice «es el mismo» y otro «son distintos», y los tres ven la cifra de la publicada",()=>{
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const como of ["extracto","nube"]) for(const de of ["a",undefined]) for(const fila of [{},{obPending:true,extId:"pend"},{obAcc:undefined}]) for(const lleno of [0,494]){
    const q=[n,como,de,JSON.stringify(fila),lleno].join(", "), s=conApunte({...cobrado(rec(n,k),como),gemelos:viejos(lleno)},{merchant:n,category:k}), b={...FILA,...fila,id:"b",possibleDup:true,possibleDupOf:"a"};
    const con={...s,expenses:s.expenses.concat([{...b,possibleDupOf:de}]),gemelos:guardado(c.pushGemelos(s.gemelos,c.gemelosDeImportacion([b],s.expenses)))};
    const A=c.resolvePossibleDup({...con,expenses:s.expenses.concat([b])},"b",true), B=c.resolvePossibleDup(con,"b",false), debe=n.length>3?60:110;
    // El apunte vuelve a estar libre, aquí y en una versión anterior, y ningún vínculo suyo se pierde.
    assert.equal(c.avisoYaEmparejado(c.avisosEmparejados(B),B.expenses.find(e=>e.id==="a")),false,q); assert.equal(siempre(B.gemelos).length,lleno,q);
    const une=(x,y)=>guardado(c.fusionarGemelos(x.gemelos,y.gemelos)), ab=une(A,B), ba=une(B,A), sinFila={...s,expenses:A.expenses};
    assert.equal(juegos(ab),juegos(ba),q); assert.equal(ab.filter(delCargo).length,2,q);
    for(const g of [ab,ba,guardado(c.pushGemelos(publicada(guardado(A.gemelos),guardado(B.gemelos)),ab))]){
      assert.equal(gasto({...sinFila,gemelos:g}),debe,q);
      // Un móvil nuevo baja los apuntes sin saber que el banco cobró el recibo.
      const nuevo={...sinFila,bankTx:[],fixed:[rec(n,k)],gemelos:g}; assert.equal(gasto(nuevo),debe,q+", nuevo"); assert.equal(gasto({...nuevo,gemelos:A.gemelos}),60,q+", nuevo sin contradicción"); }
  }
  // De otro cargo no contradice nada, ni lo que se dijo de otro apunte.
  const s=conApunte(cobrado(rec("Luz","luz"),"nube"),{merchant:"Luz",category:"luz"}), A=decide(s,UNO), no=(id,mas)=>guardado([c.gemeloDistinto(c.gemeloDe({...APUNTE,merchant:"Luz",id},{...FILA,...mas},true))]);
  for(const [id,mas,debe] of [["a",{},110],["a",OTRO,60],["z",{},60]]) assert.equal(gasto({...A,gemelos:guardado(c.fusionarGemelos(A.gemelos,no(id,mas)))}),debe,id+JSON.stringify(mas));
  // De un aviso del móvil no se guarda nada, y sin registro tampoco falla.
  const b={...FILA,id:"b",possibleDup:true,possibleDupOf:"a"}, aviso={...s,expenses:s.expenses.map(e=>({...e,source:"noti"})).concat([b]),gemelos:undefined};
  assert.equal(c.resolvePossibleDup(aviso,"b",false).gemelos,undefined); assert.doesNotThrow(()=>gasto({...s,expenses:s.expenses.concat([b]),gemelos:undefined}));
  assert.equal(gasto({...s,expenses:s.expenses.concat([b]),gemelos:undefined}),110,"sin vínculo no se sabe de quién es la fila, y Luz cuenta como siempre");
});
test("dos móviles que se contradicen: con el cargo de otra cuenta, sin vínculo guardado, con el registro casi lleno y con otro apunte unido",()=>{
  const b={...FILA,id:"b",possibleDup:true,possibleDupOf:"a"}, une=(x,y)=>guardado(c.fusionarGemelos(x.gemelos,y.gemelos)), nos=l=>l.filter(g=>g.aviso.startsWith("distinto|"));
  for(const [n,k] of LARGOS.concat(CORTOS)) for(const [fila,lleno,vinculo] of [[OTRO,0,1],[{},0,0],[{},497,1]]){
    const q=[n,JSON.stringify(fila),lleno,vinculo].join(", "), s=conApunte({...cobrado(rec(n,k),"extracto"),gemelos:viejos(lleno)},{merchant:n,category:k}), x={...b,...fila};
    const con={...s,expenses:s.expenses.concat([x]),gemelos:vinculo?guardado(c.pushGemelos(s.gemelos,c.gemelosDeImportacion([x],s.expenses))):s.gemelos};
    const A=c.resolvePossibleDup(con,"b",true), B=c.resolvePossibleDup(con,"b",false);
    assert.equal(nos(B.gemelos).length,1,q);
    for(const g of [une(A,B),une(B,A)]){ assert.equal(g.filter(delCargo).length,2,q); assert.equal(siempre(g).length,lleno+1,q); assert.equal(gasto({...s,expenses:A.expenses,gemelos:g}),n.length>3?60:110,q); }
  }
  // El de otro apunte unido a otro cargo de la misma clave no se niega, y que se contradigan sobre él no toca al del recibo.
  const s=conApunte(cobrado(rec("Luz","luz"),"nube"),{merchant:"Luz",category:"luz"}), z={...s.expenses.find(e=>e.id==="a"),id:"z",merchant:"Regalo",category:"ocio"}, otro={...b,...ref("otra"),possibleDupOf:"z"};
  const dos={...s,expenses:s.expenses.concat([z,b]),gemelos:guardado(c.pushGemelos(c.pushGemelos([],c.gemelosDeImportacion([otro],[z])),c.gemelosDeImportacion([b],s.expenses)))};
  assert.deepEqual(nos(c.resolvePossibleDup(dos,"b",false).gemelos).map(g=>g.aviso),["distinto|a"]);
  const di=c.gemeloDe(z,otro,true), nuevo={...s,bankTx:[],fixed:[rec("Luz","luz")]}; assert.equal(gasto({...nuevo,gemelos:guardado([di,c.gemeloDistinto(di)])}),60);
});
/* EL VÍNCULO DE LA IMPORTACIÓN SE CAE (23/12/2026, revisión). Con 500 más nuevos guardados, sale por el tope. El móvil que importó la fila
   aún sabía de quién era copia (`possibleDupOf`) y contaba 110; el que la bajaba de la nube, 60, y no se igualaban nunca. */
test("tres móviles: con el vínculo o sin él, la fila pendiente da la misma cifra en todos, y también lo que se conteste después",()=>{
  const deNube=l=>l.map(e=>c.expenseFromRow({id:e.id,fecha:e.date,comercio:e.merchant,importe:e.amount,cat:e.category,source:c.expenseSourceForCloud(e),nota:e.note,ob_name:e.obName}));
  const manda=s=>JSON.parse(JSON.stringify({...c.slimForCloud(s),expenses:deNube(s.expenses)}));
  const baja=(s,k)=>{ const u=s.deleted||k.deleted?{...s,...c.lapidasUnion(s,k)}:s; return c.reconcileGemelosAutomaticos({...u,fixed:k.fixed,gemelos:c.fusionarGemelos(s.gemelos,k.gemelos,k.gemelosDicho),expenses:c.mergeExpensesFromCloud(s.expenses,k.expenses,T,c.expenseDeletedSet(u)).list}); };
  const rondas=ms=>{ for(let r=0;r<3;r++) for(let i=0;i<3;i++){ const k=manda(ms[i]); ms=ms.map((m,j)=>j===i?m:baja(m,k)); } return ms; };
  const dice=(s,si)=>{ const b=s.expenses.find(e=>e.id==="b"), r=c.resolvePossibleDup(s,"b",si); return si?{...r,...c.lapidaPon(r,c.expenseDeletionKey(b))}:r; };
  for(const [n,k] of [LARGOS[0],CORTOS[0]]) for(const lleno of [499,500]) for(const [caso,mas] of [["mismo cobro",{}],["otra referencia",{extId:"paid-2"}],["otra cuenta",OTRO],["otro banco",{ent:"bbva",...OTRO,extId:"bb-2"}]]){
    const s=conApunte(cobrado(rec(n,k),"extracto"),{merchant:n,category:k}), b={...FILA,...mas,id:"b",possibleDup:true,possibleDupOf:"a"}, q=[n,lleno,caso].join(", ");
    // El vínculo lo crea la importación y el registro se llena después.
    const A={...s,expenses:s.expenses.concat([b]),gemelos:guardado(c.pushGemelos(c.pushGemelos([],c.gemelosDeImportacion([b],s.expenses)),viejos(lleno,"2026-12-01")))};
    assert.deepEqual([A.gemelos.length,A.gemelos.some(g=>g.avisoId==="a")],[500,lleno<500],q);
    const frio={...s,...manda(A),bankTx:[]}, ms=[A,{...frio,bankTx:A.bankTx},frio], ya=rondas(ms); assert.equal(frio.expenses.some(e=>e.possibleDupOf),false,q);
    const debe=lleno<500?(caso==="mismo cobro"?60:110):n.length>3?60:110;
    assert.deepEqual([ms.map(gasto),ya.map(gasto)],[[debe,debe,debe],[debe,debe,debe]],q);
    // Contesta «es el mismo» el que la bajó en frío, y «son distintos» el que importó: a los demás les llega la cifra que él vio al contestar.
    for(const [i,si] of [[2,true],[0,false]]){ const con=ya.map((m,j)=>j===i?dice(m,si):m), x=si?lleno<500?debe:n.length>3?60:110:gasto(con[i]);
      assert.deepEqual(rondas(con).map(gasto),[x,x,x],q+(si?", es el mismo":", son distintos")); }
  }
});
/* LO QUE ÉL CONTESTA NO SE PIERDE CON EL REGISTRO LLENO (23/12/2026, revisión). Con 498 vínculos, «son distintos» daba 110 en su móvil y, al
   sincronizar, 60 en los tres: la respuesta se soltaba por falta de sitio. Con cualquier número de vínculos vale lo mismo que con ninguno. */
const deNube=l=>l.map(e=>c.expenseFromRow({id:e.id,fecha:e.date,comercio:e.merchant,importe:e.amount,cat:e.category,source:c.expenseSourceForCloud(e),nota:e.note,ob_name:e.obName}));
const sube=s=>JSON.parse(JSON.stringify({...c.slimForCloud(s),expenses:deNube(s.expenses)}));
const baja=(s,k)=>{ const u=s.deleted||k.deleted?{...s,...c.lapidasUnion(s,k)}:s; return c.reconcileGemelosAutomaticos({...u,fixed:k.fixed,gemelos:c.fusionarGemelos(s.gemelos,k.gemelos,k.gemelosDicho),expenses:c.mergeExpensesFromCloud(s.expenses,k.expenses,T,c.expenseDeletedSet(u)).list}); };
const tresRondas=ms=>{ for(let r=0;r<3;r++) for(let i=0;i<ms.length;i++){ const k=sube(ms[i]); ms=ms.map((m,j)=>j===i?m:baja(m,k)); } return ms; };
const responde=(s,si)=>{ const b=s.expenses.find(e=>e.id==="b"), r=c.resolvePossibleDup(s,"b",si); return si?{...r,...c.lapidaPon(r,c.expenseDeletionKey(b))}:r; };
const CASOS=[["mismo cobro",{}],["otra referencia",{extId:"paid-2"}],["otra cuenta",{...OTRO,extId:"x-2"}],["otro banco",{ent:"bbva",...OTRO,extId:"bb-2"}]];
// Tres móviles con el registro ya lleno cuando el banco trae la fila: el que la importa, otro con el extracto y uno frío.
const moviles=([n,k],mas,lleno)=>{ const s=conApunte(cobrado(rec(n,k),"extracto"),{merchant:n,category:k}), b={...FILA,...mas,id:"b",possibleDup:true,possibleDupOf:"a"};
  const A={...s,expenses:s.expenses.concat([b]),gemelos:guardado(c.pushGemelos(viejos(lleno),c.gemelosDeImportacion([b],s.expenses)))}, frio={...s,...sube(A),bankTx:[]}; return tresRondas([A,{...frio,bankTx:A.bankTx},frio]); };
test("tope: lo que contesta en cualquier móvil llega a los tres y a uno nuevo, igual con el registro lleno que vacío",()=>{
  for(const de of [LARGOS[0],CORTOS[0]]) for(const [caso,mas] of CASOS){ const los=(caso==="mismo cobro"?[0,497,498,499,500]:[0,498,500]).map(n=>[n,moviles(de,mas,n)]); for(const si of [true,false]) for(const quien of [0,2]){ let vacio, listas;
    for(const [lleno,ms] of los){ const q=[de[0],caso,si?"es el mismo":"son distintos",quien,lleno].join(", "), con=ms.map((m,j)=>j===quien?responde(m,si):m), ya=gasto(con[quien]), fin=tresRondas(con);
      const nuevo=baja({...fin[2],expenses:[],gemelos:[],deleted:[],deletedAt:{}},sube(fin[0])), todos=fin.concat(nuevo);
      vacio=vacio||[ms.map(gasto),ya]; assert.deepEqual([ms.map(gasto),ya],vacio,q+": como con el registro vacío"); assert.deepEqual(todos.map(gasto),[ya,ya,ya,ya],q);
      assert.equal(ya,si?caso==="mismo cobro"?60:110:caso==="otro banco"&&de===CORTOS[0]?160:110,q);
      for(const m of todos){ const vivas=Array.from(m.expenses).filter(e=>!c.expenseIsTombstoned(e,c.expenseDeletedSet(m))), b=vivas.filter(e=>e.id==="b"); assert.deepEqual(b.map(e=>!!e.possibleDup),si?[]:[false],q+": el aviso no vuelve");
        assert.deepEqual(vivas.map(e=>e.id).sort(),(si?["a","g1","n1"]:["a","b","g1","n1"]),q); assert.equal((m.deleted||[]).length,si?1:0,q);
        } // Y en el registro, lo mismo que vacío más lo que ya había, hasta 500: lo contestado no ocupa sitio.
      const hay=todos.map(m=>[siempre(m.gemelos).length,m.gemelos.filter(g=>g.at<0).length]); listas=listas||hay; assert.deepEqual(hay,listas.map(([a,b])=>[Math.min(500,lleno+a),b]),q); } } }
});
test("tope: un móvil sin actualizar suelta la respuesta de su lista, pero la nube la conserva para el siguiente",()=>{
  for(const de of [LARGOS[0],CORTOS[0]]) for(const si of [true,false]) for(const lleno of [499,500]){ const q=[de[0],si,lleno].join(", "), ms=moviles(de,{},lleno), A=responde(ms[0],si), k=sube(A);
    // Une como la publicada y devuelve tal cual la clave que no conoce.
    const v={...k,gemelos:publicada(viejos(500),k.gemelos)}; assert.ok(!v.gemelos.some(g=>g.at<0),q);
    const otro=baja(ms[2],v), nuevo=baja({...ms[2],expenses:[],gemelos:[]},v), vuelve=baja(A,v);
    assert.deepEqual([otro,nuevo,vuelve].map(gasto),[gasto(A),gasto(A),gasto(A)],q);
    assert.deepEqual(nuevo.gemelos.filter(g=>g.at<0),A.gemelos.filter(g=>g.at<0),q);
    // Y con dos respuestas, una en cada lado, quedan las dos.
    const z=c.gemeloDe({...APUNTE,id:"z"},FILA,true); assert.deepEqual(Object.keys(sube({...A,gemelosDicho:sube({...A,gemelos:[z]}).gemelosDicho}).gemelosDicho).length,2,q);
    assert.deepEqual(c.fusionarGemelos([],[],{"roto":{at:-1},"a|expense-account|x|y":{at:5},"b|expense-account|x|y":null}).length,0);
  }
  assert.equal(c.slimForCloud(estado([])).gemelosDicho,undefined,"sin respuestas no viaja nada nuevo");
});
test("tope: la respuesta que ya está en la nube no se vuelve a subir porque otro móvil la quite de su lista",()=>{
  const m=lee("src/modules/11-app-main.js").match(/const payloadKey=function\(data,remote\)\{[\s\S]*?\n    \};/); assert.ok(m);
  const key=new Function("slimForCloud","mergeAccountBalanceHistory","obConfirmedJoin","obConfirmedMerge","obConfirmedPack","obStateCanonical","visto","du",m[0]+"\nreturn payloadKey;")(c.slimForCloud,c.mergeAccountBalanceHistory,()=>[],()=>[],()=>"",c.obStateCanonical,{},"du");
  const A=responde(moviles(CORTOS[0],{},499)[0],false), k=sube(A), sin={...k,gemelos:k.gemelos.filter(g=>!(g.at<0))};
  assert.equal(key(sube(A)),key(sin,true)); const nada={...sin}; delete nada.gemelosDicho; assert.notEqual(key(sube(A)),key(nada,true),"si la nube no la tiene, se sube");
});
test("tope: la descarga de verdad junta lo que él contestó aunque un móvil sin actualizar lo quitara de la lista, y no se queda la copia",()=>{
  // El bloque de `syncFromCloud` tal cual, y la línea que lee la nube antes de unir las filas.
  const app=lee("src/modules/11-app-main.js"), m=app.match(/const localDeDu=[^\n]*\n\s*const sameOwner=![^\n]*\n\s*const preferenceDeleted=[\s\S]*?if\(gem!==baseObj\.gemelos\) baseObj\.gemelos=gem;[^\n]*\n[^\n]*/); assert.ok(m);
  const f=new Function("prev","cloudState","freshLogin","mergeExpenses","fusionarGemelos","opts","u","cloudPack","goalSyncPull","goalSyncCopy","despensaJunta","expenseDeletedSet","planSyncPull","estadoSyncPull","du","mcSinBase","mcEncimaDeDatos",m[0]+"\nreturn baseObj;");
  const descarga=(prev,k)=>f(prev,k,false,p=>({list:p}),c.fusionarGemelos,{},"du",{updated_at:"2026-11-16T10:59:00Z"},c.goalSyncPull,c.goalSyncCopy,c.despensaJunta,c.expenseDeletedSet,c.planSyncPull,c.estadoSyncPull,"du",c.mcSinBase,c.mcEncimaDeDatos);
  const ms=moviles(CORTOS[0],{},499), A=responde(ms[0],false), k=sube(A), sin={...k,gemelos:k.gemelos.filter(g=>!(g.at<0))}, van=x=>JSON.stringify(guardado(x.gemelos).filter(g=>g.at<0));
  // El mismo titular y uno que entra en un móvil que era de otra cuenta.
  for(const de of ["du","otra"]){ const y=descarga({...ms[2],_historyOwner:de},sin); assert.equal(van(y),van(A),de); assert.equal(y.gemelosDicho,undefined,de); }
  const l=app.match(/const cloudGemelos=[^\n]*/); assert.ok(l); const g=new Function("pack","fusionarGemelos",l[0]+"\nreturn cloudGemelos;");
  assert.equal(van({gemelos:g({data:sin},c.fusionarGemelos)}),van(A)); assert.equal(g(null,c.fusionarGemelos).length,0);
  // La copia tiene su propia unión: no entra en la foto con la que se compara lo demás.
  assert.ok(k.gemelosDicho); assert.equal(c.estadoSyncBase(A).gemelosDicho,undefined);
});
test("tope: de los de siempre sale el del cargo más viejo, en cualquier orden, y al final lo que él decidió con hora",()=>{
  const l=Array.from({length:520},(_,i)=>({avisoId:"d"+i,aviso:"x",banco:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10)+"|1|B"})), hora={avisoId:"hora",aviso:"x",banco:"2020-01-01|1|B",auto:true,at:T,separado:true}, borrado={aviso:"",banco:"expense-account|%5B%22sabadell%22%2C%22ES1%22%5D|2020-01-01|1|C"};
  const auto={avisoId:"auto",aviso:"x",banco:"2020-01-02|1|B",auto:true,at:1}, dicha=c.gemeloDe({...APUNTE,date:"2019-01-01T10:00:00.000Z"},FILA,true), todos=[hora,borrado,auto,dicha,...l], debe=["a","hora",...l.slice(21).map(g=>g.avisoId)].sort();
  for(const x of [todos,todos.slice().reverse(),l.slice(200).concat(todos)]) assert.deepEqual(ids(guardado(c.pushGemelos([],x))).sort(),debe);
  // Lo que ya salió vuelve a llegar de otro móvil: es la misma lista y no hay nada que subir.
  const queda=c.pushGemelos([],todos); assert.equal(c.fusionarGemelos(queda,l),queda);
});
test("son distintos: solo quita la marca de ese cargo y de ese apunte, y no si alguien dijo lo contrario",()=>{
  const s=conApunte(cobrado(rec("Luz","luz"),"nube"),{merchant:"Luz",category:"luz"}), a=s.expenses.find(e=>e.id==="a"), si=c.gemeloDe(a,FILA,true), no=c.gemeloDistinto(si), z={...a,id:"z",merchant:"Cena"};
  const marca=(fila,gemelos)=>{ const r=c.reconcileGemelosAutomaticos({...s,expenses:s.expenses.concat([z,{...FILA,id:"b",possibleDup:true,...fila}]),gemelos}).expenses.find(e=>e.id==="b"); return !!r.possibleDup; };
  assert.deepEqual([marca({},[no]),marca({possibleDupOf:"a"},[no]),marca({},[no,c.gemeloDe(a,FILA)])],[false,false,false]);
  // Dicho de dos apuntes y el mismo cargo: vale para los dos, en cualquier orden.
  const noZ=c.gemeloDistinto(c.gemeloDe(z,FILA,true)); for(const l of [[no,noZ],[noZ,no]]) for(const de of ["a","z"]) assert.equal(marca({possibleDupOf:de},l),false,de);
  assert.deepEqual([marca({possibleDupOf:"z"},[no]),marca({},[no,c.gemeloDe(z,FILA)]),marca({},[no,si]),marca({extId:"otra"},[no]),marca({obAcc:"ES2"},[no]),marca({},[c.gemeloDe(a,FILA)])],[true,true,true,true,true,true]);
});
// Tres reglas que se podían quitar sin que fallara nada (batería de la nube, 23/12/2026).
test("un borrado de otro día no pesa sobre este recibo, una fila marcada sin saber de quién sí, y con dos unidos a mano no se elige",()=>{
  const de=id=>({...APUNTE,id,merchant:"Otro apunte",category:"ocio"}), b={...FILA,id:"b",possibleDup:true};
  for(const [n,k] of LARGOS) for(const como of COMO) for(const acc of ["ES1",null]){
    const q=[n,como,acc].join(", "), x={merchant:n,category:k}, a={...APUNTE,...x}, s=conApunte(cobrado(rec(n,k),como,acc),x);
    const con=(l,filas=[])=>({...s,expenses:s.expenses.concat(filas),gemelos:guardado(l)});
    // Dijo que son distintos: lo que se borró dos días antes, sin referencia, es otro cargo y no lo desdice.
    const no={...c.gemeloDe(a,FILA),auto:true,at:1,separado:true};
    for(const obAcc of ["ES1",undefined]) assert.equal(gasto(con([no,c.bankDeletionLink({...FILA,date:"2026-11-24T10:00:00.000Z",extId:undefined,obAcc})])),110,q+", borrado del 24");
    // Unido a un cargo de otro importe es otra compra; pero si la fila de este cobro espera su «¿es el mismo?», no se suma hasta que conteste.
    const otro=[c.gemeloDe(a,{...FILA,amount:49,extId:undefined})]; assert.deepEqual([gasto(con(otro)),gasto(con(otro,[b]))],[110,60],q+", fila marcada");
    // Igual si borró un cargo gemelo de este. Con solo la marca del mes no hay cargo con que compararlo.
    const gemelo=[c.bankDeletionLink({...FILA,extId:"otra"})]; assert.deepEqual([gasto(con(gemelo)),gasto(con(gemelo,[b]))],[como==="marca"?60:110,60],q+", borró otro igual");
    // Dos apuntes a mano unidos al mismo cargo: «son distintos» no dice de cuál, así que no suelta ni niega a ninguno.
    const y=c.resolvePossibleDup(con([c.gemeloDe(a,FILA),c.gemeloDe(de("z"),FILA)],[de("z"),b]),"b",false);
    assert.deepEqual(y.gemelos.map(g=>g.avisoId).sort(),["a","z"],q+", dos unidos"); assert.ok(!y.gemelos.some(g=>g.aviso.startsWith("distinto|")),q);
  }
});
