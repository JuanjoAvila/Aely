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
const FILA={id:"paid-1",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"Empresa Ejemplo SA",category:"otros",ent:"sabadell",source:"ob",extId:"paid-1"};
const cobrado=(f,como)=>{
  if(como==="marca") return estado([{...f,paidYm:2026*12+11,paidDay:26}]);
  let s=estado([f]); s.bankTx=[{ent:"sabadell",id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}];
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
    assert.equal(gasto(conApunte({...s,gemelos:[c.gemeloDe(a,FILA)]},x)),60,n+" «es el mismo», "+como);
    assert.equal(gasto(conApunte({...s,gemelos:[c.bankDeletionLink({...FILA,obAcc:"ES1"})]},x)),60,n+" borró la fila del banco, "+como);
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
