import assert from "node:assert/strict";
import fs from "node:fs";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));

/* MODO VIAJE (VIAJE-01): los saldos se cuentan en CÉNTIMOS y suman 0 exacto; lo del banco solo se
   propone (nunca entra solo), y un movimiento que ya está en un viaje no se propone otra vez. */
let total=0,fallos=0;
// El sandbox es otro realm: se compara por valor serializado, no por prototipo.
const same=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).split("\n")[0]); } }
const P=["Yo","Ana","Marta","Leo"];
const viaje=(ex,extra)=>({id:"g",name:"Londres",people:P,expenses:ex,viaje:Object.assign({desde:"2026-11-14",hasta:"2026-11-17",yo:"Yo",pagos:[],descartados:[]},extra||{})});
const ex=(id,amount,payer,parts)=>({id,desc:id,amount,payer,parts:parts||P.slice()});

test("los saldos suman 0 y el céntimo suelto no se pierde",()=>{
  const g=viaje([ex("a",100,"Yo",["Yo","Ana","Marta"]),ex("b",0.01,"Ana"),ex("c",1100.8,"Marta")]);
  const s=c.viajeSaldos(g);
  assert.equal(Object.values(s.bal).reduce((a,b)=>a+b,0),0);
  assert.equal(Object.values(s.parte).reduce((a,b)=>a+b,0),s.total);
  assert.equal(s.total,120081);
  // 100 € entre 3: 33,34 + 33,33 + 33,33 (el céntimo al primero del grupo).
  assert.equal(c.viajeSaldos(viaje([ex("a",100,"Yo",["Yo","Ana","Marta"])])).parte.Yo,3334);
});

test("tu parte, lo que pusiste y lo que te deben",()=>{
  const g=viaje([ex("vuelos",412,"Yo"),ex("apto",480,"Ana"),ex("cena",111.36,"Marta"),ex("metro",27.84,"Yo"),ex("museo",69.6,"Leo",["Yo","Ana","Leo"])]);
  const s=c.viajeSaldos(g);
  assert.equal(s.puso.Yo,43984);
  assert.equal(s.total,110080);
  assert.equal(s.bal.Yo, s.puso.Yo-s.parte.Yo);
  assert.equal(s.cobrar, s.bal.Yo, "lo que te queda por cobrar es tu saldo a favor");
  assert.equal(s.pagar,0);
  // Lo que es contigo sale en filas propias: nadie te paga a través de otro.
  assert.ok(s.settle.filter(x=>x.to==="Yo").every(x=>x.from!=="Yo"));
});

test("un pago registrado baja lo pendiente y Saldos y Cierre dicen lo mismo",()=>{
  const g=viaje([ex("vuelos",400,"Yo")]);
  const antes=c.viajeSaldos(g);
  assert.equal(antes.cobrar,30000);
  g.viaje.pagos=[{id:"p",de:"Marta",a:"Yo",amount:100}];
  const tras=c.viajeSaldos(g);
  assert.equal(tras.cobrar,20000);
  assert.equal(tras.bal.Yo,20000);
  assert.equal(tras.bal.Marta,0);
  assert.ok(!tras.settle.some(x=>x.from==="Marta"));
});

test("el banco propone gastos del viaje y cobros de personas, nada más",()=>{
  const g=viaje([]);
  const E=(id,date,amount,merchant,o)=>Object.assign({id,date,amount,merchant,category:"otros"},o||{});
  const state={shared:[g],expenses:[
    E("tesco","2026-11-17T12:00:00",21.46,"Tesco",{origAmount:18.5,origCur:"GBP"}),
    E("antes","2026-11-13T12:00:00",10,"Mercadona"),
    E("despues","2026-11-18T09:00:00",10,"Mercadona"),
    E("cuota","2026-11-15T09:00:00",50,"Préstamo",{debtId:"d"}),
    E("trasp","2026-11-15T09:00:00",300,"Traspaso",{category:"traspaso"}),
    E("devol","2026-11-17T10:00:00",-4.64,"Oyster refund"),
    E("bizum","2026-11-20T10:00:00",-146.44,"Bizum de Marta",{category:"ingreso"}),
    E("nomina","2026-11-16T10:00:00",-1500,"Nomina empresa",{category:"ingreso"}),
  ]};
  const p=c.viajePropuestas(state,g);
  same(p.gastos.map(e=>e.id),["devol","tesco"]);
  same(p.cobros.map(x=>[x.e.id,x.de]),[["bizum","Marta"]]);
  const nuevo=c.viajeGastoDeBanco(state.expenses[0],g);
  assert.equal(nuevo.amount,21.46); assert.equal(nuevo.payer,"Yo"); same(nuevo.orig,{amount:18.5,cur:"GBP"});
  // Una vez añadido (o descartado) no vuelve a proponerse.
  g.expenses=[Object.assign(nuevo,{id:"x"})]; g.viaje.descartados=["devol"]; g.viaje.pagos=[{id:"p",de:"Marta",a:"Yo",amount:146.44,bankId:"bizum"}];
  const p2=c.viajePropuestas(state,g);
  assert.equal(p2.gastos.length,0); assert.equal(p2.cobros.length,0);
});

test("un viaje cerrado o sin fechas válidas no propone nada",()=>{
  const g=viaje([],{desde:"mal"});
  same(c.viajePropuestas({shared:[g],expenses:[{id:"a",date:"2026-11-15",amount:5,merchant:"x"}]},g),{gastos:[],cobros:[],pagos:[]});
});

/* BIZUM DE SALIDA EN VIAJE Y DEUDAS (con nombre y genérico sin nombre). Datos 100% inventados y banco genérico. */
test("Bizum de salida con nombre 5 días después de volver: se propone y al tocar deja 0",()=>{
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]);
  assert.equal(c.viajeSaldos(g).pagar,3000);
  const E=(id,date,amount,merchant,o)=>Object.assign({id,date,amount,merchant,category:"otros",ent:"Banco Demo"},o||{});
  const state={shared:[g],expenses:[E("b1","2026-11-22T12:00:00+01:00",30,"Bizum a Ana")]};
  const p=c.viajePropuestas(state,g);
  assert.equal(p.gastos.length,0);
  same(p.pagos.map(x=>[x.e.id,x.a,!!x.generico]),[["b1","Ana",false]]);
  // Sin toque no cambia nada; con toque se guarda en viaje.pagos y deja 0 sin tocar state.expenses.
  assert.equal(c.viajeSaldos(g).pagar,3000);
  g.viaje.pagos.push({id:"p1",de:"Yo",a:"Ana",amount:30,bankId:"b1",date:"2026-11-22T12:00:00+01:00"});
  assert.equal(c.viajeSaldos(g).pagar,0);
  assert.equal(c.viajeSaldos(g).cobrar,0);
  assert.equal(c.viajePropuestas(state,g).pagos.length,0);
  assert.equal(state.expenses.length,1);
});

test("Bizum de salida durante el viaje no entra en gastos; a otra persona no propone; tienda con nombre de persona",()=>{
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]);
  const E=(id,date,amount,merchant,o)=>Object.assign({id,date,amount,merchant,category:"otros",ent:"Banco Demo"},o||{});
  const state={shared:[g],expenses:[
    E("durante","2026-11-15T14:00:00+01:00",30,"Bizum a Ana"),
    E("otro","2026-11-19T10:00:00+01:00",30,"Bizum a Pedro"),
    E("tienda_kw","2026-11-15T20:00:00+01:00",18,"Bar Ana"),
    E("tienda_sl","2026-11-16T11:00:00+01:00",22,"Ana Market SL"),
    E("tienda_pura","2026-11-16T12:00:00+01:00",12,"Ana"),
  ]};
  const p=c.viajePropuestas(state,g);
  same(p.gastos.map(e=>e.id),["tienda_kw","tienda_sl"]);
  same(p.pagos.map(x=>[x.e.id,x.a]),[["durante","Ana"],["tienda_pura","Ana"]]);
  // Descartar «tienda_pura» la quita para siempre.
  g.viaje.descartados.push("tienda_pura");
  same(c.viajePropuestas(state,g).pagos.map(x=>x.e.id),["durante"]);
});

test("dos iguales el mismo día cuentan dos; pago parcial (20 de 30) y pago de más sin perder un céntimo",()=>{
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]);
  const E=(id,date,amount,merchant)=>({id,date,amount,merchant,category:"otros",ent:"Banco Demo"});
  const state={shared:[g],expenses:[
    E("d1","2026-11-19T10:00:00+01:00",15,"Bizum a Ana"),
    E("d2","2026-11-19T10:05:00+01:00",15,"Bizum a Ana"),
  ]};
  same(c.viajePropuestas(state,g).pagos.map(x=>x.e.id),["d1","d2"]);
  g.viaje.pagos=[{id:"p1",de:"Yo",a:"Ana",amount:20,bankId:"x1"}];
  assert.equal(c.viajeSaldos(g).pagar,1000);
  // Pagas de más (15 sobre los 10 que quedaban = 35 en total): ahora Ana te debe 5,00 € exactos.
  g.viaje.pagos.push({id:"p2",de:"Yo",a:"Ana",amount:15,bankId:"x2"});
  const sb=c.viajeSaldos(g);
  assert.equal(sb.pagar,0);
  assert.equal(sb.cobrar,500);
  assert.equal(sb.bal.Yo,500);
  assert.equal(sb.bal.Ana,-500);
  assert.equal(Object.values(sb.bal).reduce((a,b)=>a+b,0),0);
});

test("plazo 30 y 31 días después de volver y pago de madrugada el día de la vuelta en hora de Madrid",()=>{
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]); // desde 2026-11-14, hasta 2026-11-17 -> +30d = 2026-12-17
  const E=(id,date,amount,merchant)=>({id,date,amount,merchant,category:"otros",ent:"Banco Demo"});
  const state={shared:[g],expenses:[
    // 00:30 Madrid el día de la vuelta (= 23:30 UTC del 16/11): entra como pago, no en gastos.
    E("madrugada","2026-11-17T00:30:00+01:00",10,"Bizum a Ana"),
    // 00:30 Madrid del 18/11 (= 23:30 UTC del 17/11): ya es día después de volver -> fuera de gastos, sí en pagos.
    E("tras_vuelta_gasto","2026-11-17T23:30:00Z",12,"Cafeteria Sol"),
    E("tras_vuelta_pago","2026-11-17T23:30:00Z",10,"Bizum a Ana"),
    // Día 30 exacto (2026-12-17 23:30 Madrid): entra.
    E("dia30","2026-12-17T23:30:00+01:00",10,"Bizum a Ana"),
    // Día 31 (2026-12-18 00:30 Madrid = 2026-12-17T23:30:00Z): NO entra.
    E("dia31","2026-12-17T23:30:00Z",10,"Bizum a Marta"),
  ]};
  // Nota: tras_vuelta_pago es 2026-11-18T00:30+01:00 (día +1), dia31 es 2026-12-18T00:30+01:00 (día +31).
  const p=c.viajePropuestas(state,g);
  assert.equal(p.gastos.length,0);
  same(p.pagos.map(x=>x.e.id),["madrugada","tras_vuelta_pago","dia30"]);
});

test("cargo genérico sin nombre (Movimiento / vacío / Transferencia) en viaje: importe exacto al céntimo, multi-persona, usado y exclusiones",()=>{
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]); // debes 30 € exactos a Ana
  const E=(id,date,amount,merchant,o)=>Object.assign({id,date,amount,merchant,category:"otros",ent:"Banco Demo"},o||{});
  const state={accounts:[{id:"a1",ent:"banco_a"},{id:"a2",ent:"banco_b"}],shared:[g],expenses:[
    E("mov30","2026-11-20T10:00:00+01:00",30,"Movimiento"),
    E("vacio30","2026-11-20T11:00:00+01:00",30,""),
    E("casi","2026-11-20T12:00:00+01:00",29.99,"Movimiento"),
    E("comercio30","2026-11-20T13:00:00+01:00",30,"Supermercado Norte"),
    E("trasp_cat","2026-11-20T14:00:00+01:00",30,"Movimiento",{category:"traspaso"}),
    // Traspaso derivado se comprueba aparte con importe único (regla de traspasosPropiosDe).
    // Durante el viaje, un genérico que cuadra con la deuda va a pagos y NO se mete en gastos.
    E("dur_mov","2026-11-16T10:00:00+01:00",30,"Movimiento"),
  ]};
  const p=c.viajePropuestas(state,g);
  assert.equal(p.gastos.length,0);
  same(p.pagos.map(x=>[x.e.id,x.a,x.opciones,x.generico]),[
    ["dur_mov","Ana",["Ana"],true],
    ["mov30","Ana",["Ana"],true],
    ["vacio30","Ana",["Ana"],true],
  ]);
  // Traspaso derivado entre dos cuentas propias (±3 días, distinto banco): no propone.
  const stTrasp={accounts:[{id:"a1",ent:"banco_a"},{id:"a2",ent:"banco_b"}],shared:[g],expenses:[
    E("trasp_out","2026-11-20T15:00:00+01:00",30,"Transferencia",{ent:"banco_a",source:"ob"}),
    E("trasp_in","2026-11-20T15:10:00+01:00",-30,"Ingreso",{ent:"banco_b",source:"ob",category:"ingreso"}),
  ]};
  assert.equal(c.traspasoPropioDerivado(stTrasp.expenses[0],stTrasp),true);
  assert.equal(c.viajePropuestas(stTrasp,g).pagos.length,0);

  // Al confirmar uno de los cargos de 30 €, la deuda pasa a 0 y los otros dejan de proponerse.
  g.viaje.pagos.push({id:"p1",de:"Yo",a:"Ana",amount:30,bankId:"mov30",date:"2026-11-20T10:00:00+01:00"});
  assert.equal(c.viajeSaldos(g).pagar,0);
  assert.equal(c.viajePropuestas(state,g).pagos.length,0);

  // Dos personas a 30 €: una sola pregunta con las dos opciones; al descartar no vuelve a salir.
  const g2=viaje([ex("c1",60,"Ana",["Yo","Ana"]),ex("c2",60,"Marta",["Yo","Marta"])]);
  const st2={shared:[g2],expenses:[E("m30","2026-11-20T10:00:00+01:00",30,"Movimiento")]};
  const p2=c.viajePropuestas(st2,g2);
  assert.equal(p2.pagos.length,1);
  assert.equal(p2.pagos[0].generico,true);
  same(p2.pagos[0].opciones.slice().sort(),["Ana","Marta"]);
  g2.viaje.descartados.push("m30");
  assert.equal(c.viajePropuestas(st2,g2).pagos.length,0);
});

test("Deudas: propuesta de pago con nombre y genérico sin nombre, desde que existe la deuda",()=>{
  const ym=new Date().getFullYear()*12+new Date().getMonth();
  const dAna={id:"d_ana",name:"Ana",value:30,original:30,monthly:30,asOf:ym,startDay:"2026-11-10",account:"banco_a"};
  const dMarta={id:"d_marta",name:"Marta",value:30,original:30,monthly:30,asOf:ym,startDay:"2026-11-10",account:"banco_a"};
  const E=(id,date,amount,merchant,o)=>Object.assign({id,date,amount,merchant,category:"otros",ent:"Banco Demo"},o||{});
  const st={
    accounts:[{id:"a1",ent:"banco_a"},{id:"a2",ent:"banco_b"}],
    debts:[dAna],
    shared:[],
    reciboNo:[],
    expenses:[
      E("antes","2026-11-09T12:00:00+01:00",30,"Movimiento"),
      E("nom","2026-11-12T10:00:00+01:00",30,"Bizum a Ana"),
      E("gen1","2026-11-13T10:00:00+01:00",30,"Movimiento"),
      E("gen2","2026-11-14T10:00:00+01:00",30,""),
      E("casi","2026-11-15T10:00:00+01:00",29.99,"Movimiento"),
      E("tienda","2026-11-15T11:00:00+01:00",30,"Libreria Centro"),
      E("tr_cat","2026-11-15T12:00:00+01:00",30,"Movimiento",{category:"traspaso"}),
    ],
  };
  const pr=c.deudaPropuestas(st);
  same(pr.map(x=>[x.e.id,x.debtId,x.generico]),[
    ["nom","d_ana",false],
    ["gen1","d_ana",true],
    ["gen2","d_ana",true],
  ]);
  // Al confirmar gen1 baja la deuda a 0 y gen2 deja de proponerse; state.expenses no se toca.
  const st2=c.deudaAplicarPropuesta(st,st.expenses[2],"d_ana");
  assert.equal(c.debtBalance(st2.debts[0]),0);
  assert.equal(st2.expenses,st.expenses);
  assert.equal(c.deudaPropuestas(st2).length,0);

  // Traspaso derivado propio de 30 € en Deudas: no propone.
  const stDTrasp={accounts:[{id:"a1",ent:"banco_a"},{id:"a2",ent:"banco_b"}],debts:[dAna],shared:[],reciboNo:[],expenses:[
    E("tr_o","2026-11-15T12:00:00+01:00",30,"Transferencia",{ent:"banco_a",source:"ob"}),
    E("tr_i","2026-11-15T12:05:00+01:00",-30,"Ingreso",{ent:"banco_b",source:"ob",category:"ingreso"}),
  ]};
  assert.equal(c.traspasoPropioDerivado(stDTrasp.expenses[0],stDTrasp),true);
  assert.equal(c.deudaPropuestas(stDTrasp).length,0);

  // Dos deudas de 30 €: deja elegir; al descartar no vuelve a proponerse.
  const stMulti={debts:[dAna,dMarta],shared:[],reciboNo:[],expenses:[E("gm","2026-11-13T10:00:00+01:00",30,"Movimiento")]};
  const prM=c.deudaPropuestas(stMulti);
  assert.equal(prM.length,1);
  same(prM[0].opciones.map(o=>o.name).sort(),["Ana","Marta"]);
  const stDesc=c.deudaDescartarPropuesta(stMulti,"gm");
  assert.equal(c.deudaPropuestas(stDesc).length,0);
});

test("un movimiento confirmado como pago en Plan → Deudas ya no se propone como pago en el viaje (y al revés)",()=>{
  const ym=new Date().getFullYear()*12+new Date().getMonth();
  const dAna={id:"d_ana",name:"Ana",value:60,original:60,monthly:60,asOf:ym,startDay:"2026-11-10",account:"banco_a"};
  const E=(id,date,amount,merchant)=>({id,date,amount,merchant,category:"otros",ent:"Banco Demo"});
  const nuevo=()=>{ const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]); return {g, st:{accounts:[{id:"a1",ent:"banco_a"}],debts:[dAna],shared:[g],reciboNo:[],expenses:[
    E("conf","2026-11-20T10:00:00+01:00",30,"Bizum a Ana"),
    E("otro","2026-11-21T10:00:00+01:00",15,"Bizum a Ana"),
    E("gasto","2026-11-16T13:00:00+01:00",12,"Libreria Centro"),
    E("cobro","2026-11-19T10:00:00+01:00",-20,"Bizum de Marta"),
  ]}}; };
  // Antes de confirmar, el viaje propone los dos pagos a Ana.
  let {g,st}=nuevo();
  same(c.viajePropuestas(st,g).pagos.map(x=>x.e.id),["conf","otro"]);
  same(c.deudaPropuestas(st).map(x=>x.e.id),["conf","otro"]);
  // Confirmas «conf» en Deudas: el viaje deja de proponerlo como pago; el otro sigue.
  const conf=c.deudaAplicarPropuesta(st,st.expenses[0],"d_ana");
  assert.ok((conf.reciboNo||[]).includes("deudaPagoOk|conf"));
  const pc=c.viajePropuestas(conf,g);
  same(pc.pagos.map(x=>x.e.id),["otro"]);
  // Gastos y cobros del viaje no cambian por esto.
  same(pc.gastos.map(e=>e.id),["gasto"]);
  same(pc.cobros.map(x=>x.e.id),["cobro"]);
  same(c.viajePropuestas(st,g).gastos.map(e=>e.id),["gasto"]);
  // Descartar en Deudas solo dice que no era el pago de ESA deuda: el viaje lo sigue proponiendo.
  const desc=c.deudaDescartarPropuesta(st,"conf");
  assert.ok((desc.reciboNo||[]).includes("deudaPagoNo|conf"));
  same(c.viajePropuestas(desc,g).pagos.map(x=>x.e.id),["conf","otro"]);
  // Al revés: si el pago se registra en el viaje, Deudas ya no lo propone.
  ({g,st}=nuevo());
  g.viaje.pagos.push({id:"p1",de:"Yo",a:"Ana",amount:30,bankId:"conf",date:"2026-11-20T10:00:00+01:00"});
  same(c.deudaPropuestas(st).map(x=>x.e.id),["otro"]);
  same(c.viajePropuestas(st,g).pagos.map(x=>x.e.id),["otro"]);
});

console.log(`\n${total} ok, ${fallos} fallos`);
if(fallos) process.exit(1);
