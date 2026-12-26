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
  const dAna={id:"d_ana",name:"Ana",value:30,original:30,monthly:0,asOf:ym,startDay:"2026-11-10",account:"banco_a"};
  const dMarta={id:"d_marta",name:"Marta",value:30,original:30,monthly:0,asOf:ym,startDay:"2026-11-10",account:"banco_a"};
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
  const dAna={id:"d_ana",name:"Ana",value:60,original:60,monthly:0,asOf:ym,startDay:"2026-11-10",account:"banco_a"};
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

/* ARREGLO 2 DEL PR #375 (revisión de Claude): un cargo confirmado no se descuenta dos veces. */
const YM=new Date().getFullYear()*12+new Date().getMonth();
// Sin cuota: es la única deuda que admite un Bizum como pago (encargo 367b); con cuota ya baja sola.
const deuda=(id,name,v)=>({id,name,value:v,original:v,monthly:0,asOf:YM,startDay:"2026-11-10",account:"banco_a"});
// Lo que dejaba la 4.26.367 al decir «Sí» en una deuda con cuota: hoy no se propone, pero lo ya apuntado se tiene que poder deshacer.
const confirma367=(s,e,id)=>{
  const d=s.debts.find(x=>x.id===id), bal=c.debtBalance(d), imp=Math.min(e.amount,bal);
  return Object.assign({},s,{debts:s.debts.map(x=>x===d?c.deudaAmortizada(d,bal,imp):x)},
    c.reciboNoPon(s,["deudaPagoOk|"+e.id,"pagoDec|"+JSON.stringify([e.id,"c367"+e.id,"d",id,Math.round(imp*100)])],true,Date.now()));
};
const mov=(id,date,amount,merchant,o)=>Object.assign({id,date,amount,merchant,category:"otros",ent:"Banco Demo",source:"ob"},o||{});
const saldos=st=>Object.fromEntries(st.debts.map(d=>[d.id,c.debtBalance(d)]));
// Lo que hace la pantalla al tocar «Sí, es eso» en Viaje (src/lazy/viaje.js, `pago`).
const viajePagoPantalla=(state,g,pr,aQuien)=>Object.assign({},state,{shared:state.shared.map(x=>x.id!==g.id?x:Object.assign({},x,{viaje:Object.assign({},x.viaje,{pagos:(x.viaje.pagos||[]).concat([{id:"p_"+Math.random().toString(36).slice(2),de:x.viaje.yo,a:aQuien,amount:+(c.vjCents(pr.e.amount)/100).toFixed(2),bankId:pr.e.id,date:pr.e.date}])})}))});
const viajePago=(state,g,pr,aQuien)=>typeof c.viajeAplicarPago==="function"?c.viajeAplicarPago(state,g.id,pr.e,aQuien):viajePagoPantalla(state,g,pr,aQuien);
const pagosDe=st=>st.shared[0].viaje.pagos;

test("doble toque en Deudas: el mismo cargo de 30 sobre una deuda de 100 la deja en 70, no en 40",()=>{
  // Con nombre «Bizum a Ana»: un «Movimiento» genérico de 30 sobre una deuda de 100 no es propuesta viva (la pantalla
  // no lo enseña) y desde el arreglo 4 ya no se aplica; el doble toque se prueba con un cargo que la tarjeta sí propone.
  const cargo=mov("bz1","2026-11-12T10:00:00+01:00",30,"Bizum a Ana");
  const st={accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d_ana","Ana",100)],shared:[],reciboNo:[],expenses:[cargo]};
  const uno=c.deudaAplicarPropuesta(st,cargo,"d_ana");
  assert.equal(c.debtBalance(uno.debts[0]),70);
  const dos=c.deudaAplicarPropuesta(uno,cargo,"d_ana");
  assert.equal(c.debtBalance(dos.debts[0]),70);
  assert.equal(dos,uno);
});

test("una deuda y luego otra: el mismo cargo no se descuenta en las dos",()=>{
  // Cargo genérico «Movimiento» de 30 con dos deudas de 30: así es propuesta viva con las dos como opción (la pantalla
  // deja elegir) y confirmarlo en una liquida esa deuda; la otra tiene que seguir en 30.
  const cargo=mov("bz1","2026-11-12T10:00:00+01:00",30,"Movimiento");
  const st={accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d_ana","Ana",30),deuda("d_marta","Marta",30)],shared:[],reciboNo:[],expenses:[cargo]};
  same(c.deudaPropuestas(st)[0].opciones.map(o=>o.id).sort(),["d_ana","d_marta"]);
  const uno=c.deudaAplicarPropuesta(st,cargo,"d_ana");
  const dos=c.deudaAplicarPropuesta(uno,cargo,"d_marta");
  same(saldos(dos),{d_ana:0,d_marta:30});
  // Y un cargo ya registrado como pago del viaje tampoco baja una deuda.
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]);
  g.viaje.pagos.push({id:"p1",de:"Yo",a:"Ana",amount:30,bankId:"bz1",date:cargo.date});
  const stV=Object.assign({},st,{shared:[g]});
  assert.equal(c.deudaAplicarPropuesta(stV,cargo,"d_ana"),stV);
});

test("doble toque en Viaje: el mismo cargo se apunta como pago una sola vez",()=>{
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]); // debes 30 a Ana
  const cargo=mov("bz2","2026-11-20T10:00:00+01:00",30,"Bizum a Ana");
  const st={shared:[g],reciboNo:[],expenses:[cargo]};
  const pr=c.viajePropuestas(st,g).pagos[0];
  assert.equal(pr.e.id,"bz2");
  const uno=viajePago(st,g,pr,"Ana");
  assert.equal(pagosDe(uno).length,1);
  assert.equal(c.viajeSaldos(uno.shared[0]).pagar,0);
  const dos=viajePago(uno,uno.shared[0],pr,"Ana");
  assert.equal(pagosDe(dos).length,1);
  assert.equal(dos,uno);
  // Un cargo ya confirmado en Deudas tampoco se apunta como pago del viaje.
  const enDeuda=Object.assign({},st,{reciboNo:["deudaPagoOk|bz2"]});
  assert.equal(viajePago(enDeuda,g,pr,"Ana"),enDeuda);
});

// Sincronización entre dos móviles: la misma secuencia que `syncFromCloud` (11-app-main.js) para
// deudas (planSyncPull), el resto del estado (estadoSyncPull → fusionarEstado3, donde va `shared`)
// y reciboNo (reciboNoUnion).
function sincroniza(local, nube, du){
  const plan=c.planSyncPull(Object.assign({},local),nube,du,"r1",false,(local._savedAt||0)>(nube._savedAt||0));
  const est=c.estadoSyncPull(local,nube,du,"r1",true,(local._savedAt||0)>(nube._savedAt||0));
  let out=Object.assign({},local,nube);
  Object.assign(out,plan);
  if(est.fusion) est.fusion.claves.forEach(k=>{ if(Object.prototype.hasOwnProperty.call(est.fusion.estado,k)) out[k]=est.fusion.estado[k]; else delete out[k]; });
  if(est._stateSync) out._stateSync=est._stateSync;
  if(local.reciboNo||nube.reciboNo) Object.assign(out,c.reciboNoUnion(local,nube));
  if(typeof c.pagoDecisionesConcilia==="function") out=c.pagoDecisionesConcilia(out);
  return {out, conflictosPlan:(plan._planSync&&plan._planSync.conflicts)||[], conflictosEstado:(est._stateSync&&est._stateSync.conflictos)||[]};
}
const sellos=s=>Object.assign({},s,{_planSync:{owner:"u",base:{fixed:[],debts:JSON.parse(JSON.stringify(s.debts||[]))}},_stateSync:{owner:"u",base:JSON.parse(JSON.stringify(c.estadoSyncBase(s)))}});
const copia=s=>JSON.parse(JSON.stringify(s));

test("dos móviles sin red confirman el mismo cargo y luego sincronizan",()=>{
  // Cargo genérico «Movimiento» de 30 con deudas de 30 (propuesta viva con las dos como opción) y fecha dentro del
  // margen del viaje, para que el mismo cargo también sea propuesta viva en el Viaje (arreglo 4: sin propuesta no se aplica).
  const cargo=mov("bz1","2026-11-20T10:00:00+01:00",30,"Movimiento");
  const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d_ana","Ana",30),deuda("d_marta","Marta",30)],shared:[],reciboNo:[],expenses:[cargo],fixed:[]});
  // A: la misma deuda en los dos móviles.
  let A=Object.assign(c.deudaAplicarPropuesta(copia(base),cargo,"d_ana"),{_savedAt:2000});
  let B=Object.assign(c.deudaAplicarPropuesta(copia(base),cargo,"d_ana"),{_savedAt:3000});
  let r=sincroniza(A,B,"u");
  console.log("  dos móviles, misma deuda →", JSON.stringify(saldos(r.out)), "conflictos:", r.conflictosPlan.length);
  assert.equal(c.debtBalance(r.out.debts[0]),0);
  // B: cada móvil una deuda distinta.
  A=Object.assign(c.deudaAplicarPropuesta(copia(base),cargo,"d_ana"),{_savedAt:2000});
  B=Object.assign(c.deudaAplicarPropuesta(copia(base),cargo,"d_marta"),{_savedAt:3000});
  r=sincroniza(A,B,"u");
  console.log("  dos móviles, deudas distintas →", JSON.stringify(saldos(r.out)), "reciboNo:", JSON.stringify(r.out.reciboNo), "conflictos:", r.conflictosPlan.length);
  /* Diseño avisar y elegir: al juntar no se mueve dinero solo; queda marcado sin conciliar en las dos deudas. */
  same(saldos(r.out),{d_ana:0,d_marta:0});
  same(saldos(sincroniza(B,A,"u").out),{d_ana:0,d_marta:0});
  assert.equal(c.pagoConflictos(r.out).length,1);
  assert.equal(c.pagoConflictosDe(r.out,"d","d_ana").length,1);
  assert.equal(c.pagoConflictosDe(r.out,"d","d_marta").length,1);
  // Y un móvil en Deudas y el otro en el Viaje: la deuda baja y el pago del viaje se queda.
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]);
  const base2=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d_ana","Ana",30)],shared:[g],reciboNo:[],expenses:[cargo],fixed:[]});
  A=Object.assign(c.deudaAplicarPropuesta(copia(base2),cargo,"d_ana"),{_savedAt:2000});
  const prV={e:cargo};
  B=Object.assign(viajePago(copia(base2),g,prV,"Ana"),{_savedAt:3000});
  r=sincroniza(A,B,"u");
  console.log("  un móvil en Deudas y otro en Viaje → deuda:", c.debtBalance(r.out.debts[0]), "pagos viaje:", pagosDe(r.out).length, "pendiente viaje:", c.viajeSaldos(r.out.shared[0]).pagar);
});

test("dos móviles sin red confirman el mismo pago del viaje y luego sincronizan",()=>{
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]);
  const cargo=mov("bz2","2026-11-20T10:00:00+01:00",30,"Bizum a Ana");
  const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[],shared:[g],reciboNo:[],expenses:[cargo],fixed:[]});
  const pr=c.viajePropuestas(base,g).pagos[0];
  const A=Object.assign(viajePago(copia(base),g,pr,"Ana"),{_savedAt:2000});
  const B=Object.assign(viajePago(copia(base),g,pr,"Ana"),{_savedAt:3000});
  const r=sincroniza(A,B,"u");
  console.log("  dos móviles, mismo pago del viaje → pagos:", pagosDe(r.out).length, "pendiente:", c.viajeSaldos(r.out.shared[0]).pagar, "conflictos:", JSON.stringify(r.conflictosEstado));
  assert.equal(pagosDe(r.out).length,1);
  assert.equal(c.viajeSaldos(r.out.shared[0]).pagar,0);
});

test("Bizum enviado que llega solo por el banco uno o dos días después, con el nombre de la persona y sin él",()=>{
  // Viaje del 14 al 17/11: debes 30 a Ana. El Bizum sale el 19 y el banco lo trae el 20 o el 21.
  const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]);
  const st={shared:[g],reciboNo:[],expenses:[
    mov("con_nombre_1d","2026-11-20T09:00:00+01:00",30,"Bizum a Ana"),
    mov("con_nombre_2d","2026-11-21T09:00:00+01:00",30,"Bizum enviado a Ana"),
    mov("sin_nombre_1d","2026-11-20T10:00:00+01:00",30,"Bizum enviado"),
    mov("sin_nombre_2d","2026-11-21T10:00:00+01:00",30,"Transferencia inmediata"),
  ]};
  same(c.viajePropuestas(st,g).pagos.map(x=>[x.e.id,x.a,x.generico]),[
    ["con_nombre_1d","Ana",false],["sin_nombre_1d","Ana",true],["con_nombre_2d","Ana",false],["sin_nombre_2d","Ana",true],
  ]);
  // Deudas: deuda de 30 con Ana desde el 10/11; mismos movimientos.
  const sd={debts:[deuda("d_ana","Ana",30)],shared:[],reciboNo:[],expenses:st.expenses};
  same(c.deudaPropuestas(sd).map(x=>[x.e.id,x.debtId,x.generico]),[
    ["con_nombre_1d","d_ana",false],["sin_nombre_1d","d_ana",true],["con_nombre_2d","d_ana",false],["sin_nombre_2d","d_ana",true],
  ]);
});

/* ARREGLO 3 DEL PR #375 (Chatin): la tarjeta abierta se aplicaba con su foto vieja aunque el movimiento o la deuda
   hubieran cambiado debajo, en un solo móvil. Al confirmar se recalcula con el estado de ahora. */
{
  const dSt=()=>({accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d_ana","Ana",100)],shared:[],reciboNo:[],expenses:[mov("bz","2026-11-12T10:00:00+01:00",30,"Bizum a Ana")]});
  const copia=x=>JSON.parse(JSON.stringify(x));
  const saldo=(st,id)=>c.debtBalance(st.debts.find(d=>d.id===id));
  const viajeCon=(s)=>{ const g=viaje([]); g.expenses.push({id:"gx",bankId:"bz",desc:"x",amount:30,payer:"Yo",parts:P.slice(),date:"2026-11-16"}); return Object.assign({},s,{shared:[g]}); };
  const dCasos=[
    ["1 se borra el movimiento",s=>Object.assign({},s,{expenses:[]})],
    ["2 una lectura nueva lo cambia de 30 a 20",s=>Object.assign({},s,{expenses:[Object.assign({},s.expenses[0],{amount:20})]})],
    ["3 el movimiento se enlaza a otro recibo",s=>Object.assign({},s,{expenses:[Object.assign({},s.expenses[0],{reciboId:"r1"})]})],
    ["4 la deuda se archiva",s=>Object.assign({},s,{debts:[Object.assign({},s.debts[0],{archivedAt:"2026-11-13T00:00:00Z"})]})],
    ["5 el movimiento ya se usó como GASTO del viaje",viajeCon],
    ["6 se dijo «No» y llega un «Sí» tardío",s=>c.deudaDescartarPropuesta(s,"bz")],
  ];
  for(const [n,f] of dCasos){
    test("foto vieja en Deudas, caso "+n+": no se toca nada y la deuda sigue en 100",()=>{
      const s=dSt(), pr=c.deudaPropuestas(s)[0];
      assert.equal(pr.debtId,"d_ana");
      const ahora=f(copia(s)), tras=c.deudaAplicarPropuesta(ahora,pr.e,pr.debtId);
      assert.equal(saldo(tras,"d_ana"),100);
      assert.equal(tras,ahora);
    });
  }
  test("foto vieja en Deudas, caso 2: con el importe nuevo (20) delante, la tarjeta sigue ahí y un toque nuevo descuenta 20",()=>{
    const s=dSt(), ahora=Object.assign({},s,{expenses:[Object.assign({},s.expenses[0],{amount:20})]});
    const viva=c.deudaPropuestas(ahora);
    assert.equal(viva.length,1); assert.equal(viva[0].e.amount,20);
    assert.equal(saldo(c.deudaAplicarPropuesta(ahora,viva[0].e,viva[0].debtId),"d_ana"),80);
  });
  test("foto vieja en Deudas, caso 7: se propone Ana y la función no admite otra deuda (Marta)",()=>{
    const s=dSt(); s.debts.push(deuda("d_marta","Marta",100));
    const pr=c.deudaPropuestas(s)[0]; assert.equal(pr.debtId,"d_ana");
    const tras=c.deudaAplicarPropuesta(s,pr.e,"d_marta");
    assert.equal(saldo(tras,"d_marta"),100); assert.equal(saldo(tras,"d_ana"),100); assert.equal(tras,s);
    // Con varias opciones, solo valen las que ofrece la propuesta viva.
    const gen={accounts:s.accounts,debts:[deuda("g_ana","Ana",30),deuda("g_marta","Marta",30),deuda("g_leo","Leo",80)],shared:[],reciboNo:[],
      expenses:[mov("gm","2026-11-13T10:00:00+01:00",30,"Movimiento")]};
    const pg=c.deudaPropuestas(gen)[0]; same(pg.opciones.map(o=>o.id).sort(),["g_ana","g_marta"]);
    assert.equal(c.deudaAplicarPropuesta(gen,pg.e,"g_leo"),gen);
    assert.equal(saldo(c.deudaAplicarPropuesta(gen,pg.e,"g_marta"),"g_marta"),0);
  });
  test("foto vieja en Deudas: sin cambios, confirmar sigue dejando la deuda de 100 en 70",()=>{
    const s=dSt(), pr=c.deudaPropuestas(s)[0];
    assert.equal(saldo(c.deudaAplicarPropuesta(s,pr.e,pr.debtId),"d_ana"),70);
  });

  const vSt=()=>{ const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]); return {shared:[g],reciboNo:[],expenses:[mov("bz","2026-11-20T10:00:00+01:00",30,"Bizum a Ana")]}; };
  const pagos=st=>(st.shared[0].viaje.pagos||[]);
  const vCasos=[
    ["1 se borra el movimiento",s=>Object.assign({},s,{expenses:[]})],
    ["2 una lectura nueva lo cambia de 30 a 20",s=>Object.assign({},s,{expenses:[Object.assign({},s.expenses[0],{amount:20})]})],
    ["3 el movimiento se enlaza a otro recibo",s=>Object.assign({},s,{expenses:[Object.assign({},s.expenses[0],{reciboId:"r1"})]})],
    ["5 el movimiento ya se usó como GASTO del viaje",s=>{ const t=copia(s); t.shared[0].expenses.push({id:"gx",bankId:"bz",desc:"x",amount:30,payer:"Yo",parts:P.slice(),date:"2026-11-16"}); return t; }],
    ["6 se dijo «No» y llega un «Sí» tardío",s=>{ const t=copia(s); t.shared[0].viaje.descartados.push("bz"); return t; }],
    ["8 el viaje se cerró",s=>{ const t=copia(s); t.shared[0].viaje.cerrado="2026-11-25T00:00:00Z"; return t; }],
    ["8 la persona ya no está en el viaje",s=>{ const t=copia(s); t.shared[0].people=t.shared[0].people.filter(p=>p!=="Ana"); return t; }],
  ];
  for(const [n,f] of vCasos){
    test("foto vieja en Viaje, caso "+n+": no se apunta ningún pago",()=>{
      const s=vSt(), pr=c.viajePropuestas(s,s.shared[0]).pagos[0];
      assert.equal(pr.e.id,"bz");
      const ahora=f(copia(s)), tras=c.viajeAplicarPago(ahora,"g",pr.e,"Ana");
      assert.equal(pagos(tras).length,0);
      assert.equal(tras,ahora);
    });
  }
  test("foto vieja en Viaje, caso 7: se propone Ana y la función no admite a otra persona (Marta)",()=>{
    const s=vSt(), pr=c.viajePropuestas(s,s.shared[0]).pagos[0]; assert.equal(pr.a,"Ana");
    assert.equal(c.viajeAplicarPago(s,"g",pr.e,"Marta"),s);
    assert.equal(c.viajeAplicarPago(s,"g",pr.e,"Yo"),s);
  });
  test("foto vieja en Viaje: sin cambios, confirmar sigue apuntando el pago de 30",()=>{
    const s=vSt(), pr=c.viajePropuestas(s,s.shared[0]).pagos[0];
    const uno=c.viajeAplicarPago(s,"g",pr.e,"Ana");
    assert.equal(pagos(uno).length,1); assert.equal(pagos(uno)[0].amount,30);
  });
  test("una sola decisión para los dos sitios: deudaAplicarPropuesta y viajeAplicarPago usan pagoPropuestaViva",()=>{
    const src=read("src/modules/19-viaje.js");
    const cuerpo=n=>{ const i=src.indexOf("function "+n+"("); return src.slice(i,src.indexOf("\n}\n",i)); };
    assert.ok(cuerpo("deudaAplicarPropuesta").includes("pagoPropuestaViva(state,\"deuda\""));
    assert.ok(cuerpo("viajeAplicarPago").includes("pagoPropuestaViva(state,\"viaje\""));
  });

  /* 9) Deshacer: quita solo lo de ese cargo y deja volver a aceptarlo. */
  test("Deshacer en Deudas: vuelve a 100 y el cargo se puede aceptar otra vez",()=>{
    const s=dSt(), uno=c.deudaAplicarPropuesta(s,s.expenses[0],"d_ana");
    assert.equal(saldo(uno,"d_ana"),70);
    const u=c.deudaPagoDeshacerDe(s,uno,"d_ana","bz"); assert.ok(u);
    const des=c.deudaDeshacerPago(uno,u);
    same(des.debts[0],s.debts[0]);
    assert.ok(!(des.reciboNo||[]).includes("deudaPagoOk|bz"));
    assert.equal(c.deudaPropuestas(des).length,1);
    const otra=c.deudaAplicarPropuesta(des,des.expenses[0],"d_ana");
    assert.equal(saldo(otra,"d_ana"),70);
    // Deshacer dos veces no devuelve el importe dos veces.
    assert.equal(c.deudaDeshacerPago(des,u),des);
  });
  test("Deshacer en Deudas: con otra amortización posterior, solo devuelve lo de ese cargo",()=>{
    const s=dSt(); s.debts=[Object.assign(deuda("d_ana","Ana",1000),{monthly:100,months:12,asOf:YM-2,startDay:"2026-01-10"})];
    const b0=saldo(s,"d_ana");
    const uno=confirma367(s,s.expenses[0],"d_ana");
    const u=c.deudaPagoDeshacerDe(s,uno,"d_ana","bz");
    assert.equal(saldo(uno,"d_ana"),b0-30);
    const luego=Object.assign({},uno,{debts:[c.deudaAmortizada(uno.debts[0],saldo(uno,"d_ana"),50)]});
    assert.equal(saldo(luego,"d_ana"),b0-80);
    const des=c.deudaDeshacerPago(luego,u);
    assert.equal(saldo(des,"d_ana"),b0-50);
    assert.equal(c.deudaPropuestas(des).length,0,"con cuota no se propone");
  });
  test("Deshacer en Deudas: si el cargo liquidó la deuda y no cambió nada después, vuelve tal cual",()=>{
    const s=dSt(); s.debts=[deuda("d_ana","Ana",30)];
    const uno=c.deudaAplicarPropuesta(s,s.expenses[0],"d_ana");
    assert.ok(uno.debts[0].settledAt);
    const des=c.deudaDeshacerPago(uno,c.deudaPagoDeshacerDe(s,uno,"d_ana","bz"));
    same(des.debts[0],s.debts[0]);
  });
  test("Deshacer en Viaje: quita solo ese pago y el cargo se puede aceptar otra vez",()=>{
    const s=vSt(); s.expenses.push(mov("bz2","2026-11-21T10:00:00+01:00",10,"Bizum a Ana"));
    const uno=c.viajeAplicarPago(s,"g",s.expenses[0],"Ana");
    const dos=c.viajeAplicarPago(uno,"g",uno.expenses[1],"Ana");
    assert.equal(pagos(dos).length,2);
    const u=c.viajePagoDeshacerDe(uno,"g","bz"); assert.ok(u);
    const des=c.viajeDeshacerPago(dos,u);
    same(pagos(des).map(p=>p.bankId),["bz2"]);
    assert.ok(c.viajePropuestas(des,des.shared[0]).pagos.some(p=>p.e.id==="bz"));
    assert.equal(pagos(c.viajeAplicarPago(des,"g",des.expenses[0],"Ana")).length,2);
    assert.equal(c.viajeDeshacerPago(des,u),des);
  });
  test("Deshacer: el aviso con «Deshacer» está en Deudas y en Viaje, y el texto existe en es, en y ca",()=>{
    assert.ok(read("src/modules/09-tab-debts-goals.js").includes("PagoDeshacerAviso"));
    assert.ok(read("src/lazy/viaje.js").includes("PagoDeshacerAviso"));
    assert.equal((read("src/modules/01-i18n.js").match(/vj_pago_done:/g)||[]).length,3);
  });
}

/* ARREGLO 4 DEL PR #375 (revisión de Cursor): si al confirmar ya no hay propuesta viva para esa fila, no se toca nada,
   aunque el importe, el recibo y la deuda sigan igual. Antes, sin propuesta viva solo se miraba que el movimiento y el
   destino siguieran valiendo, y una lectura nueva que cambiaba el comercio se aplicaba igual. */
{
  const dSt=()=>({accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d_ana","Ana",100)],shared:[],reciboNo:[],expenses:[mov("bz","2026-11-12T10:00:00+01:00",30,"Bizum a Ana")]});
  const vSt=()=>{ const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]); return {shared:[g],reciboNo:[],expenses:[mov("bz","2026-11-20T10:00:00+01:00",30,"Bizum a Ana")]}; };
  const copia=x=>JSON.parse(JSON.stringify(x));
  const saldo=(st,id)=>c.debtBalance(st.debts.find(d=>d.id===id));
  const pagos=st=>(st.shared[0].viaje.pagos||[]);
  const cambia=(campo,valor)=>s=>{ const t=copia(s); t.expenses[0][campo]=valor; return t; };
  const dCambios=[
    ["una lectura nueva cambia el comercio a «Libreria Centro»",cambia("merchant","Libreria Centro")],
    ["una lectura nueva cambia el comercio al de otra persona («Bizum a Marta»)",cambia("merchant","Bizum a Marta")],
  ];
  for(const [n,f] of dCambios){
    test("sin propuesta viva en Deudas: "+n+"; el «Sí» con la foto vieja no toca nada y la deuda sigue en 100",()=>{
      const s=dSt(), pr=copia(c.deudaPropuestas(s)[0]);
      assert.equal(pr.debtId,"d_ana");
      const ahora=f(s);
      assert.equal(ahora.expenses[0].amount,30);
      assert.equal(c.deudaPropuestas(ahora).length,0);
      const tras=c.deudaAplicarPropuesta(ahora,pr.e,pr.debtId);
      assert.equal(saldo(tras,"d_ana"),100);
      assert.equal(tras,ahora);
    });
  }
  const vCambios=[
    ["una lectura nueva cambia el comercio a «Libreria Centro»",cambia("merchant","Libreria Centro")],
    ["una lectura nueva deja el comercio en «Libreria» y pone «Centro» en la nota",s=>{ const t=copia(s); t.expenses[0].merchant="Libreria"; t.expenses[0].note="Centro"; return t; }],
  ];
  for(const [n,f] of vCambios){
    test("sin propuesta viva en Viaje: "+n+"; el «Sí» con la foto vieja no apunta ningún pago",()=>{
      const s=vSt(), pr=copia(c.viajePropuestas(s,s.shared[0]).pagos[0]);
      assert.equal(pr.e.id,"bz");
      const ahora=f(s);
      assert.equal(ahora.expenses[0].amount,30);
      assert.ok(!c.viajePropuestas(ahora,ahora.shared[0]).pagos.some(p=>p.e.id==="bz"&&(p.opciones||[]).includes("Ana")));
      const tras=c.viajeAplicarPago(ahora,"g",pr.e,"Ana");
      assert.equal(pagos(tras).length,0);
      assert.equal(tras,ahora);
    });
  }
  test("sin propuesta viva: un cargo genérico «Movimiento» de 30 que la pantalla de Deudas no propone (deuda de 100) no se aplica aunque se llame",()=>{
    const cargo=mov("gm","2026-11-12T10:00:00+01:00",30,"Movimiento");
    const st={accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d_ana","Ana",100)],shared:[],reciboNo:[],expenses:[cargo]};
    assert.equal(c.deudaPropuestas(st).length,0);
    assert.equal(c.deudaAplicarPropuesta(st,cargo,"d_ana"),st);
  });
}


/* ARREGLO 6 DEL PR #375 (NO de Chatin sobre 79fa3b09). Tres fallos, con datos inventados:
   1) deshacer la primera amortización después de que otra liquidara la deuda la dejaba con saldo pero con settledAt;
   2) un «Deshacer» viejo deshacía una confirmación posterior del mismo cargo;
   3) dos móviles sin red, el mismo cargo aceptado en una deuda en uno y en el viaje en el otro: al juntarse contaba dos veces. */
{
  const copia6=x=>JSON.parse(JSON.stringify(x));
  const saldo=(st,id)=>c.debtBalance(st.debts.find(d=>d.id===id));
  const pagos=st=>(st.shared.find(g=>g.id==="g1").viaje.pagos||[]);
  const dSt=()=>({accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[],reciboNo:[],expenses:[mov("b1","2026-11-12T10:00:00+01:00",30,"Bizum a Ana")]});

  test("fallo 1: deshacer la primera amortización tras liquidar con otra deja la deuda viva (sin settledAt) con su saldo",()=>{
    const s=dSt();
    const uno=c.deudaAplicarPropuesta(s,s.expenses[0],"d1");
    const u1=c.deudaPagoDeshacerDe(s,uno,"d1","b1");
    assert.equal(saldo(uno,"d1"),70);
    const dos=Object.assign({},uno,{debts:[c.deudaAmortizada(uno.debts[0],70,70)]});
    assert.ok(dos.debts[0].settledAt);
    const des=c.deudaDeshacerPago(dos,u1);
    assert.equal(saldo(des,"d1"),30);
    assert.ok(!des.debts[0].settledAt, "sigue settledAt de la segunda amortización: "+JSON.stringify(des.debts[0]));
    // Los otros 70 los amortizó a mano: desde ahí el banco ya no propone (encargo 367b).
    assert.equal(c.deudaPropuestas(des).length,0);
  });
  test("fallo 1: con plazo, deshacer tras liquidar deja el plazo acorde al saldo que queda",()=>{
    const s=dSt(); s.debts=[{id:"d1",name:"Ana",value:1000,original:1200,monthly:100,months:12,asOf:YM,startDay:"2026-11-10",account:"banco_a"}];
    const uno=confirma367(s,s.expenses[0],"d1");
    const u1=c.deudaPagoDeshacerDe(s,uno,"d1","b1");
    const b=saldo(uno,"d1");
    const dos=Object.assign({},uno,{debts:[c.deudaAmortizada(uno.debts[0],b,b)]});
    assert.ok(dos.debts[0].settledAt);
    const des=c.deudaDeshacerPago(dos,u1);
    // La segunda amortización pagó los 870 que quedaban: al devolver los 30 del cargo, quedan 30.
    assert.ok(!des.debts[0].settledAt);
    assert.equal(saldo(des,"d1"),30);
    // Quedan 30 de una cuota de 100: el plazo es lo ya pagado más una cuota.
    assert.equal(des.debts[0].months,c.debtCuotasDesdeAncla(des.debts[0])+1,"plazo "+des.debts[0].months);
  });

  test("fallo 2: un «Deshacer» viejo no deshace la confirmación nueva del mismo cargo en Deudas",()=>{
    const s=dSt();
    const uno=c.deudaAplicarPropuesta(s,s.expenses[0],"d1");
    const u1=c.deudaPagoDeshacerDe(s,uno,"d1","b1");
    const des=c.deudaDeshacerPago(uno,u1);
    assert.equal(saldo(des,"d1"),100);
    const dos=c.deudaAplicarPropuesta(des,des.expenses[0],"d1");
    const u2=c.deudaPagoDeshacerDe(des,dos,"d1","b1");
    assert.equal(saldo(dos,"d1"),70);
    const viejo=c.deudaDeshacerPago(dos,u1);
    assert.equal(saldo(viejo,"d1"),70, "el Deshacer viejo devolvió la deuda a "+saldo(viejo,"d1"));
    assert.ok((viejo.reciboNo||[]).includes("deudaPagoOk|b1"), "el Deshacer viejo borró la marca nueva");
    const nuevo=c.deudaDeshacerPago(viejo,u2);
    assert.equal(saldo(nuevo,"d1"),100);
    assert.ok(!(nuevo.reciboNo||[]).includes("deudaPagoOk|b1"));
  });
  test("fallo 2: en Viaje, un «Deshacer» viejo no quita el pago de la confirmación nueva del mismo cargo",()=>{
    const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]); g.id="g1";
    const s={shared:[g],reciboNo:[],expenses:[mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana")]};
    const uno=c.viajeAplicarPago(s,"g1",s.expenses[0],"Ana");
    const u1=c.viajePagoDeshacerDe(uno,"g1","b1");
    const des=c.viajeDeshacerPago(uno,u1);
    const dos=c.viajeAplicarPago(des,"g1",des.expenses[0],"Ana");
    const u2=c.viajePagoDeshacerDe(dos,"g1","b1");
    assert.equal(pagos(dos).length,1);
    assert.equal(pagos(c.viajeDeshacerPago(dos,u1)).length,1);
    assert.equal(pagos(c.viajeDeshacerPago(dos,u2)).length,0);
  });

  // Caso 3: A acepta b1 en la deuda d1, B en el viaje g1. Sincronizar = la secuencia de syncFromCloud.
  const g3=()=>{ const g=viaje([ex("cena",60,"Ana",["Yo","Ana"])]); g.id="g1"; return g; };
  const base3=()=>sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[g3()],reciboNo:[],expenses:[mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana")],fixed:[]});
  const resumen=st=>({deuda:saldo(st,"d1"),pagosViaje:pagos(st).length});
  for(const orden of ["A<-B","B<-A"]){
    test("fallo 3 (avisar y elegir): dos móviles, deuda en A y viaje en B, orden "+orden+": no mueve dinero solo, marca sin conciliar y al elegir guarda exacto",()=>{
      const base=base3();
      const A=Object.assign(c.deudaAplicarPropuesta(copia6(base),base.expenses[0],"d1"),{_savedAt:2000});
      const B=Object.assign(c.viajeAplicarPago(copia6(base),"g1",base.expenses[0],"Ana"),{_savedAt:3000});
      const rAB=sincroniza(A,B,"u").out, rBA=sincroniza(B,A,"u").out;
      const r=orden==="A<-B"?rAB:rBA;
      assert.deepEqual(resumen(r),{deuda:70,pagosViaje:1});
      assert.deepEqual(resumen(rAB),resumen(rBA));
      assert.equal(c.pagoConflictosDe(r,"d","d1").length,1);
      assert.equal(c.pagoConflictosDe(r,"v","g1").length,1);
      assert.equal(c.deudaPropuestas(r).length,0);
      assert.equal(c.viajePropuestas(r,r.shared[0]).pagos.length,0);
      // Elegir la deuda d1 y quitar el pago del viaje:
      const foto=c.pagoConflictoFoto(r,"b1");
      const g=c.pagoConflictoGuardar(r,foto,{winKey:"d|d1",acciones:{"v|g1":"ajustar"}});
      assert.equal(g.ok,true);
      assert.equal(g.estado,"ok");
      assert.deepEqual(resumen(g.state),{deuda:70,pagosViaje:0});
      assert.equal(c.pagoConflictos(g.state).length,0);
      // Volver a juntar no cambia nada:
      const gSaved=Object.assign({},g.state,{_savedAt:4000});
      const otra=sincroniza(gSaved,orden==="A<-B"?B:A,"u").out;
      assert.deepEqual(resumen(otra),{deuda:70,pagosViaje:0});
    });
  }
  for(const quien of ["A","B"]){
    test("fallo 3: "+quien+" deshace mientras el otro sigue sin red; luego se juntan en los dos órdenes y queda la decisión del otro",()=>{
      const base=base3();
      let A=Object.assign(c.deudaAplicarPropuesta(copia6(base),base.expenses[0],"d1"),{_savedAt:2000});
      let B=Object.assign(c.viajeAplicarPago(copia6(base),"g1",base.expenses[0],"Ana"),{_savedAt:3000});
      if(quien==="A") A=Object.assign(c.deudaDeshacerPago(A,c.deudaPagoDeshacerDe(base,A,"d1","b1")),{_savedAt:2500});
      else B=Object.assign(c.viajeDeshacerPago(B,c.viajePagoDeshacerDe(B,"g1","b1")),{_savedAt:3500});
      const rAB=sincroniza(A,B,"u").out, rBA=sincroniza(B,A,"u").out;
      console.log("  deshace "+quien+" → A<-B", JSON.stringify(resumen(rAB)), "B<-A", JSON.stringify(resumen(rBA)));
      const esperado=quien==="A"?{deuda:100,pagosViaje:1}:{deuda:70,pagosViaje:0};
      assert.deepEqual(resumen(rAB),esperado);
      assert.deepEqual(resumen(rBA),esperado);
    });
  }
  test("fallo 3 (avisar y elegir): dos móviles, deudas distintas: no mueve cifras solo, marca sin conciliar y elegir guarda cifra exacta",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Movimiento");
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d_ana","Ana",30),deuda("d_marta","Marta",30)],shared:[],reciboNo:[],expenses:[cargo],fixed:[]});
    const A=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d_ana"),{_savedAt:2000});
    const B=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d_marta"),{_savedAt:3000});
    const r1=sincroniza(A,B,"u").out, r2=sincroniza(B,A,"u").out;
    assert.deepEqual(saldos(r1),{d_ana:0,d_marta:0});
    assert.deepEqual(saldos(r2),{d_ana:0,d_marta:0});
    assert.equal(c.pagoConflictos(r1).length,1);
    const foto=c.pagoConflictoFoto(r1,"b1");
    const g=c.pagoConflictoGuardar(r1,foto,{winKey:"d|d_ana",acciones:{"d|d_marta":"ajustar"}});
    assert.equal(g.ok,true);
    assert.deepEqual(saldos(g.state),{d_ana:0,d_marta:30});
    assert.equal(c.pagoConflictos(g.state).length,0);
  });

  /* === ARREGLO 8 DEL PR #375: fallos 1a, 1b, 2 y 3 (condiciones Claude + Chatin) === */
  test("fix8 fallo 1a y Chatin #3: tope de 400 expulsa deudaPagoOk pero pagoDec y su baja conservan hora fuera del tope",()=>{
    const base={accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[],reciboNo:[],expenses:[mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana")]};
    let s=c.deudaAplicarPropuesta(base,base.expenses[0],"d1");
    const u=c.deudaPagoDeshacerDe(base,s,"d1","b1");
    const t0=Date.now()+10;
    for(let i=0;i<405;i++) s=Object.assign({},s,c.reciboNoPon(s,["rc"+i+"|x"],true,t0+i));
    assert.ok(!s.reciboNo.includes("deudaPagoOk|b1"),"deudaPagoOk cae por tope");
    assert.ok(s.reciboNo.some(k=>k.startsWith("pagoDec|")),"pagoDec vive fuera del tope");
    const con=c.pagoDecisionesConcilia(s);
    assert.equal(saldo(con,"d1"),70);
    assert.equal(c.deudaPropuestas(con).length,0,"no se vuelve a proponer");
    // Deshacer normal sigue funcionando aunque deudaPagoOk caducara, y la baja conserva su hora tras 405 marcas más:
    let des=c.deudaDeshacerPago(con,u);
    assert.equal(saldo(des,"d1"),100);
    const decKey=Object.keys(des.reciboNoAt).find(k=>k.startsWith("pagoDec|"));
    assert.ok(decKey&&des.reciboNoAt[decKey]>0,"la baja tiene hora");
    const bajaAt=des.reciboNoAt[decKey];
    for(let i=0;i<410;i++) des=Object.assign({},des,c.reciboNoPon(des,["rc2_"+i+"|x"],true,t0+1000+i));
    assert.equal(des.reciboNoAt[decKey],bajaAt,"la hora de la baja sobrevive al tope de 400");
  });

  test("fix8 fallo 1b: 400 traspasoNo se conservan enteros al aceptar una deuda",()=>{
    const tr=[], at={};
    for(let i=0;i<400;i++){ tr.push("traspasoNo|t"+i); at["traspasoNo|t"+i]=1000+i; }
    const base={accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[],reciboNo:tr.slice(),reciboNoAt:at,expenses:[mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana")]};
    const uno=c.deudaAplicarPropuesta(base,base.expenses[0],"d1");
    assert.equal(uno.reciboNo.filter(k=>k.startsWith("traspasoNo|")).length,400);
    assert.ok(uno.reciboNo.some(k=>k.startsWith("pagoDec|")));
  });

  test("fix8 fallo 2: aceptar, deshacer, reaceptar y juntar con otro móvil que tiene la baja (A<-B y B<-A)",()=>{
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[],reciboNo:[],expenses:[mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana")],fixed:[]});
    const a1=c.deudaAplicarPropuesta(copia6(base),base.expenses[0],"d1");
    const u1=c.deudaPagoDeshacerDe(base,a1,"d1","b1");
    const aDes=Object.assign(c.deudaDeshacerPago(a1,u1),{_savedAt:2000});
    const B=sincroniza(copia6(base),aDes,"u").out;
    const A=Object.assign(c.deudaAplicarPropuesta(copia6(aDes),aDes.expenses[0],"d1"),{_savedAt:3000});
    assert.ok(Number.isFinite(A.reciboNoAt["deudaPagoOk|b1"])&&A.reciboNoAt["deudaPagoOk|b1"]>0,"hora numérica");
    for(const [l,r] of [[A,B],[B,A]]){
      const m=sincroniza(l,r,"u").out;
      assert.equal(saldo(m,"d1"),70);
      assert.equal(c.deudaPropuestas(m).length,0);
      assert.equal(c.pagoConflictos(m).length,0);
      const m2=sincroniza(m,r,"u").out;
      assert.equal(saldo(m2,"d1"),70);
    }
  });

  test("fix8 fallo 3: tres móviles en los 6 órdenes y juntando 3 veces sin cambiar cifras solas",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Movimiento");
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",30),deuda("d2","Marta",30)],shared:[],reciboNo:[],expenses:[cargo],fixed:[]});
    const A=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d1"),{_savedAt:2000});
    const B=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d2"),{_savedAt:2500});
    const C=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d2"),{_savedAt:3000});
    const movs={A,B,C};
    for(const ord of [["A","B","C"],["A","C","B"],["B","A","C"],["B","C","A"],["C","A","B"],["C","B","A"]]){
      let m=sincroniza(sincroniza(copia6(movs[ord[0]]),copia6(movs[ord[1]]),"u").out,copia6(movs[ord[2]]),"u").out;
      const ini=[saldo(m,"d1"),saldo(m,"d2")];
      assert.ok(ini[0]>=0&&ini[0]<=30&&ini[1]>=0&&ini[1]<=30,"sin cifras infladas en "+ord.join("<-")+": "+JSON.stringify(ini));
      assert.equal(c.pagoConflictos(m).length,1,"marcado sin conciliar en "+ord.join("<-"));
      assert.equal(c.deudaPropuestas(m).length,0,"no se vuelve a proponer");
      // Juntar 3 veces más con la nube no mueve ni un céntimo:
      const nube=copia6(m);
      for(let k=0;k<3;k++) m=sincroniza(m,nube,"u").out;
      assert.deepEqual([saldo(m,"d1"),saldo(m,"d2")],ini,"estable tras 3 juntadas en "+ord.join("<-"));
    }
  });

  test("fix8 mismo destino repetido: dos móviles confirman el mismo cargo en la misma deuda: no hay conflicto y la deuda baja una sola vez",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana");
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[],reciboNo:[],expenses:[cargo],fixed:[]});
    const A=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d1"),{_savedAt:2000});
    const B=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d1"),{_savedAt:3000});
    for(const [l,r] of [[A,B],[B,A]]){
      let m=sincroniza(l,r,"u").out;
      assert.equal(saldo(m,"d1"),70);
      assert.equal(c.pagoConflictos(m).length,0,"mismo destino no es conflicto");
      assert.equal(c.deudaPropuestas(m).length,0);
      m=sincroniza(m,copia6(m),"u").out;
      assert.equal(saldo(m,"d1"),70);
    }
  });
  test("fix8 edición a mano tras juntar: si la persona cambia la deuda antes de guardar, no se guarda y se vuelve a enseñar",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Movimiento");
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",30),deuda("d2","Marta",30)],shared:[],reciboNo:[],expenses:[cargo],fixed:[]});
    const A=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d1"),{_savedAt:2000});
    const B=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d2"),{_savedAt:2500});
    const m=sincroniza(A,B,"u").out;
    const foto=c.pagoConflictoFoto(m,"b1");
    const edit=copia6(m); edit.debts=edit.debts.map(d=>d.id==="d1"?Object.assign({},d,{value:10}):d);
    const g=c.pagoConflictoGuardar(edit,foto,{winKey:"d|d2",acciones:{"d|d1":"ajustar"}});
    assert.equal(g.ok,false); assert.equal(g.stale,true);
    assert.equal(saldo(g.state,"d1"),10);
    assert.ok(g.foto&&g.foto.destinos.find(x=>x.key==="d|d1").value===10,"la foto nueva trae la edición");
  });
  test("fix8 Chatin #2: «Déjala como está» guarda «sin conciliar» y nunca vuelve a ofrecer el cargo",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana");
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[g3()],reciboNo:[],expenses:[cargo],fixed:[]});
    const A=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d1"),{_savedAt:2000});
    const B=Object.assign(c.viajeAplicarPago(copia6(base),"g1",cargo,"Ana"),{_savedAt:3000});
    const m=sincroniza(A,B,"u").out;
    const foto=c.pagoConflictoFoto(m,"b1");
    const g=c.pagoConflictoGuardar(m,foto,{winKey:"d|d1",acciones:{"v|g1":"dejar"}});
    assert.equal(g.ok,true);
    assert.equal(g.estado,"pend");
    assert.equal(c.pagoConflictos(g.state).length,1,"sigue sin conciliar");
    assert.equal(c.deudaPropuestas(g.state).length,0,"no se ofrece en Deudas");
    assert.equal(c.viajePropuestas(g.state,g.state.shared[0]).pagos.length,0,"no se ofrece en Viaje");
  });

  test("fix8 Chatin #4: al guardar se comprueba la foto entera (también cambios opuestos con mismo saldo, titular, edición a mano)",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Movimiento");
    const base=sellos({_savedAt:1000,_dataVer:1,_historyOwner:"u1",accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",30),deuda("d2","Marta",30)],shared:[],reciboNo:[],expenses:[cargo],fixed:[]});
    const A=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d1"),{_savedAt:2000});
    const B=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d2"),{_savedAt:3000});
    const m=sincroniza(A,B,"u").out;
    const foto=c.pagoConflictoFoto(m,"b1");
    // 1) Edición a mano del saldo de d2:
    const mEdit=copia6(m); mEdit.debts[1].value=80;
    const r1=c.pagoConflictoGuardar(mEdit,foto,{winKey:"d|d1",acciones:{"d|d2":"ajustar"}});
    assert.equal(r1.ok,false); assert.equal(r1.stale,true); assert.equal(saldo(r1.state,"d2"),80);
    // 2) Cambio de nombre/estado/titular dejando el mismo saldo exacto:
    const mTit=copia6(m); mTit._historyOwner="u2";
    assert.equal(c.pagoConflictoGuardar(mTit,foto,{winKey:"d|d1",acciones:{"d|d2":"ajustar"}}).stale,true);
    const mNom=copia6(m); mNom.debts[1].name="Marta 2";
    assert.equal(c.pagoConflictoGuardar(mNom,foto,{winKey:"d|d1",acciones:{"d|d2":"ajustar"}}).stale,true);
    const mCargo=copia6(m); mCargo.expenses[0].merchant="Otro texto";
    assert.equal(c.pagoConflictoGuardar(mCargo,foto,{winKey:"d|d1",acciones:{"d|d2":"ajustar"}}).stale,true);
    // 3) Dos cambios opuestos que dejan el mismo saldo (p. ej. original + account o value + asOf con cuota):
    const mOp=copia6(m); mOp.debts[1].original=120;
    assert.equal(c.pagoConflictoGuardar(mOp,foto,{winKey:"d|d1",acciones:{"d|d2":"ajustar"}}).stale,true);
  });

  test("fix8 Claude #4 y Chatin #5: dos móviles eligen distinto sin red: gana la más reciente, sin doble compensación, la perdedora no resucita y se reabre el aviso",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Movimiento");
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",30),deuda("d2","Marta",30)],shared:[],reciboNo:[],expenses:[cargo],fixed:[]});
    const A0=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d1"),{_savedAt:2000});
    const B0=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d2"),{_savedAt:2500});
    const sync0=sellos(sincroniza(A0,B0,"u").out);
    // Móvil A elige d1 (revierte d2 a 30) en t1; Móvil B elige d2 (revierte d1 a 30) en t2 > t1:
    const t1=Date.now()+10000, t2=t1+5000;
    const fA=c.pagoConflictoFoto(sync0,"b1");
    const A=Object.assign(c.pagoConflictoGuardar(copia6(sync0),fA,{winKey:"d|d1",acciones:{"d|d2":"ajustar"}},t1).state,{_savedAt:4000});
    const resA=c.pagoResDe(A,"b1")[0];
    const fB=c.pagoConflictoFoto(sync0,"b1");
    const B=Object.assign(c.pagoConflictoGuardar(copia6(sync0),fB,{winKey:"d|d2",acciones:{"d|d1":"ajustar"}},t2).state,{_savedAt:5000});
    const resB=c.pagoResDe(B,"b1")[0];
    assert.ok(resB.ts>resA.ts);
    for(const [l,r] of [[A,B],[B,A]]){
      let m=sincroniza(l,r,"u").out;
      // Nunca dos compensaciones (d1=30, d2=30; jamás 60):
      assert.deepEqual([saldo(m,"d1"),saldo(m,"d2")],[30,30]);
      // Gana resB y resA queda retirada y no resucita al volver a juntar con A:
      assert.equal(c.pagoResDe(m,"b1").length,1);
      assert.equal(c.pagoResDe(m,"b1")[0].w,"d|d2");
      m=sincroniza(copia6(A),Object.assign({},m,{_savedAt:6000}),"u").out;
      assert.equal(c.pagoResDe(m,"b1").length,1);
      assert.equal(c.pagoResDe(m,"b1")[0].w,"d|d2");
      // Como d|d2 perdió su pagoDec por A, no cuadra → se reabre el aviso en ambas deudas:
      assert.equal(c.pagoConflictos(m).length,1);
      assert.equal(c.pagoConflictosDe(m,"d","d1").length,1);
      assert.equal(c.pagoConflictosDe(m,"d","d2").length,1);
      assert.equal(c.deudaPropuestas(m).length,0,"sigue sin volver a ofrecerse");
      // Ahora la persona re-elige d2 (30 -> 0) y queda resuelto:
      const f2=c.pagoConflictoFoto(m,"b1");
      const g2=c.pagoConflictoGuardar(m,f2,{winKey:"d|d2",acciones:{"d|d2":"ajustar"}});
      assert.equal(g2.ok,true); assert.equal(g2.estado,"ok");
      assert.deepEqual([saldo(g2.state,"d1"),saldo(g2.state,"d2")],[30,0]);
      assert.equal(c.pagoConflictos(g2.state).length,0);
    }
  });

  test("fix8 Claude #5 y Chatin #6: viaje cerrado sin red o deuda archivada/borrada: no es opción, conserva rastro y no quita el pago legítimo",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana");
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[g3()],reciboNo:[],expenses:[cargo],fixed:[]});
    const A=Object.assign(c.deudaAplicarPropuesta(copia6(base),cargo,"d1"),{_savedAt:2000});
    let B=c.viajeAplicarPago(copia6(base),"g1",cargo,"Ana");
    // B cierra el viaje sin red:
    B=Object.assign({},B,{shared:B.shared.map(x=>Object.assign({},x,{viaje:Object.assign({},x.viaje,{cerrado:"2026-11-21"})})),_savedAt:3000});
    const m=sincroniza(A,B,"u").out;
    const foto=c.pagoConflictoFoto(m,"b1");
    const dDest=foto.destinos.find(x=>x.key==="d|d1"), vDest=foto.destinos.find(x=>x.key==="v|g1");
    assert.equal(dDest.elegible,true);
    assert.equal(vDest.elegible,false); assert.equal(vDest.estado,"cerrado");
    // Intentar elegir el viaje cerrado se rechaza:
    assert.equal(c.pagoConflictoGuardar(m,foto,{winKey:"v|g1",acciones:{}}).ok,false);
    // Elegir la deuda viva guarda ok, mantiene su pago legítimo (70) y conserva el rastro del viaje cerrado:
    const g=c.pagoConflictoGuardar(m,foto,{winKey:"d|d1",acciones:{}});
    assert.equal(g.ok,true); assert.equal(g.estado,"ok");
    assert.equal(saldo(g.state,"d1"),70);
    assert.ok(c.pagoDecDe(g.state,"b1").some(x=>x.t==="v"&&x.d==="g1"),"se conserva el rastro pagoDec del viaje cerrado");
    assert.equal(c.pagoConflictos(g.state).length,0);
    // Si luego reabren el viaje, vuelve a saltar el aviso:
    const reab=Object.assign({},g.state,{shared:g.state.shared.map(x=>Object.assign({},x,{viaje:Object.assign({},x.viaje,{cerrado:null})}))});
    assert.equal(c.pagoConflictos(reab).length,1);
  });

  test("fix8 móvil viejo por medio: deuda sin pagoDec + viaje nuevo se detecta y elige sin romper el viaje",()=>{
    const cargo=mov("b1","2026-11-20T10:00:00+01:00",30,"Bizum a Ana");
    const base=sellos({_savedAt:1000,_dataVer:1,accounts:[{id:"a1",ent:"banco_a"}],debts:[deuda("d1","Ana",100)],shared:[g3()],reciboNo:[],expenses:[cargo],fixed:[]});
    // Móvil viejo solo escribe deudaPagoOk|b1 (sin pagoDec):
    const Aold=Object.assign({},copia6(base),{debts:[deuda("d1","Ana",70)],reciboNo:["deudaPagoOk|b1"],reciboNoAt:{"deudaPagoOk|b1":2000},_savedAt:2000});
    const Bnew=Object.assign(c.viajeAplicarPago(copia6(base),"g1",cargo,"Ana"),{_savedAt:3000});
    const m=sincroniza(Aold,Bnew,"u").out;
    assert.equal(c.pagoConflictosDe(m,"v","g1").length,1,"el viaje queda sin conciliar");
    const foto=c.pagoConflictoFoto(m,"b1");
    assert.ok(foto.destinos.some(x=>x.key==="d|"&&!x.elegible&&x.estado==="otro"));
    const g=c.pagoConflictoGuardar(m,foto,{winKey:"v|g1",acciones:{}});
    assert.equal(g.ok,true);
    assert.equal(pagos(g.state).length,1);
    assert.equal(c.pagoConflictos(g.state).length,0);
  });
}

/* Montaje 4.26.367: la hoja abierta con calma. La foto llevaba dentro la hora, y copiar a mano los campos de
   la deuda perdía la marca del resto. */
{
  const conf=(d2,amount)=>({debts:[{id:"d1",name:"Ana",value:30},Object.assign({id:"d2",name:"Marta"},d2)],shared:[],accounts:[],fixed:[],
    expenses:[{id:"b1",date:"2026-12-20T10:00:00Z",amount,merchant:"Movimiento",category:"otros",source:"ob",ent:"banco_a"}],
    reciboNo:[c.pagoResClave("b1","r1","d|d2","ok",1,["d|d1","d|d2"])],reciboNoAt:{}});
  const pasaRato=()=>{ const h=Date.now()+20; while(Date.now()<h); };
  const d2de=s=>s.debts.find(d=>d.id==="d2");
  const hoy=c.madridYmdParts(Date.now()), ym=hoy.y*12+hoy.m-1;
  test("montaje 367: elegir con calma guarda, y un cambio de verdad sigue sin guardarse",()=>{
    [[30,0],[100,70]].forEach(([value,queda])=>{
      const s=conf({value},30), foto=c.pagoConflictoFoto(s,"b1");
      pasaRato();
      const r=c.pagoConflictoGuardar(s,foto,{winKey:"d|d2",acciones:{}});
      assert.equal(r.ok,true,"con "+value+" no guarda por el reloj");
      assert.equal(c.debtBalance(d2de(r.state)),queda);
      assert.equal(!!d2de(r.state).settledAt,queda===0);
      assert.equal(c.debtBalance(r.state.debts[0]),30,"la otra deuda no se toca");
      const otro=conf({value:value+1},30);
      assert.equal(c.pagoConflictoGuardar(otro,foto,{winKey:"d|d2",acciones:{}}).stale,true);
    });
  });
  test("montaje 367: con el plazo agotado queda justo lo que prometía la hoja",()=>{
    [30,99,99.95,100].forEach(imp=>[{},{value:380,balloon:80}].forEach(x=>{
      const s=conf(Object.assign({value:300,monthly:100,months:2,asOf:ym-4},x),imp);
      const foto=c.pagoConflictoFoto(s,"b1"), f=foto.destinos.find(d=>d.id==="d2");
      const r=c.pagoConflictoGuardar(s,foto,{winKey:"d|d2",acciones:{}});
      assert.equal(r.ok,true);
      assert.equal(f.applySaldo,10000-Math.round(imp*100));
      assert.equal(Math.round(c.debtBalance(d2de(r.state))*100),f.applySaldo,"pago de "+imp);
    }));
  });
}

/* ENCARGO 367b: confirmar un Bizum nunca deja mal una deuda. */
{
  const cp=x=>JSON.parse(JSON.stringify(x));
  const saldo=(st,id)=>c.debtBalance(st.debts.find(d=>d.id===id));
  const est=(debts,expenses,o)=>Object.assign({accounts:[{id:"a1",ent:"banco_a"}],debts,shared:[],reciboNo:[],fixed:[],expenses},o||{});
  const bz=(id,amount,dia)=>mov(id,"2026-12-"+(dia||"12")+"T10:00:00+01:00",amount,"Bizum a Ana");
  // Ana, 600 en 6 cuotas de 100, tres ya pagadas: «Debes 300». Sin día de cargo: con el 31, la prueba caía el último día de cada mes.
  const anaPlazo=o=>Object.assign({id:"d_ana",name:"Ana",value:600,original:600,monthly:100,amort:100,months:6,asOf:YM-2,startMonth:YM-2,account:"banco_a"},o||{});
  const conCuota=[
    ["600 en 6 cuotas de 100, debe 300",anaPlazo(),300,100],
    ["cuota sin plazo",{id:"d_ana",name:"Ana",value:600,original:600,monthly:100,asOf:YM-3,account:"banco_a"},300,100],
    ["cuota 0 y pago final al acabar el plazo",{id:"d_ana",name:"Ana",value:300,original:300,monthly:0,amort:0,months:6,balloon:300,asOf:YM-2,account:"banco_a"},300,100],
    ["plazo agotado con un resto debido",{id:"d_ana",name:"Ana",value:300,original:300,monthly:100,months:2,asOf:YM-4,account:"banco_a"},100,100],
  ];
  for(const [n,d,debe,imp] of conCuota){
    test("367b 1: "+n+": el Bizum ni se propone ni descuenta",()=>{
      const s=est([cp(d)],[bz("b1",imp)]);
      assert.equal(saldo(s,"d_ana"),debe,"montaje");
      assert.equal(c.deudaPropuestas(s).length,0,"se propone");
      const si=c.deudaAplicarPropuesta(s,s.expenses[0],"d_ana");
      assert.equal(saldo(si,"d_ana"),debe,"«Sí» la deja en "+saldo(si,"d_ana"));
      assert.equal(si,s);
    });
  }
  test("367b 1: la hoja «¿Para qué fue?» no abre otro camino: con «pagar a Ana» de concepto tampoco se propone",()=>{
    const e=Object.assign(mov("b1","2026-12-12T10:00:00+01:00",100,"Bizum"),{concept:"pagar a Ana"});
    assert.equal(c.deudaPropuestas(est([anaPlazo()],[e])).length,0);
  });
  test("367b 1: dos deudas iguales, una con cuota: solo se ofrece la que no la tiene",()=>{
    const s=est([anaPlazo({asOf:YM-4}),deuda("d_marta","Marta",100)],[mov("b1","2026-12-12T10:00:00+01:00",100,"Movimiento")]);
    const pr=c.deudaPropuestas(s);
    same(pr.map(p=>p.opciones.map(o=>o.id)),[["d_marta"]]);
    assert.equal(pr[0].debtId,"d_marta");
  });
  test("367b 1: en «¿Dónde cuenta?», elegir una deuda con cuota cierra el aviso sin bajarle nada, y perder después no le suma",()=>{
    const s=est([anaPlazo(),deuda("d2","Marta",100)],[bz("b1",100)],{reciboNo:[c.pagoResClave("b1","r1","d|d_ana","ok",1,["d|d2","d|d_ana"])]});
    const g=c.pagoConflictoGuardar(s,c.pagoConflictoFoto(s,"b1"),{winKey:"d|d_ana",acciones:{}});
    assert.equal(g.ok,true);
    assert.equal(saldo(g.state,"d_ana"),300,"la deja en "+saldo(g.state,"d_ana"));
    assert.equal(g.estado,"ok"); assert.equal(c.pagoConflictos(g.state).length,0);
    // El mismo cargo aparece luego en la otra deuda y gana esa: a la de cuota no se le devuelve lo que nunca se le quitó.
    const dos=Object.assign({},g.state,c.reciboNoPon(g.state,["pagoDec|"+JSON.stringify(["b1","otra","d","d2",10000])],true,Date.now()));
    const h=c.pagoConflictoGuardar(dos,c.pagoConflictoFoto(dos,"b1"),{winKey:"d|d2",acciones:{}});
    assert.equal(h.ok,true); assert.equal(saldo(h.state,"d_ana"),300,"vuelve con "+saldo(h.state,"d_ana"));
  });
  test("367b 1: lo confirmado por la 367 en una deuda con cuota se sigue pudiendo deshacer",()=>{
    const s=est([anaPlazo()],[bz("b1",100)]), uno=confirma367(s,s.expenses[0],"d_ana");
    assert.equal(saldo(uno,"d_ana"),200);
    const des=c.deudaDeshacerPago(uno,c.deudaPagoDeshacerDe(s,uno,"d_ana","b1"));
    same(des.debts[0],s.debts[0]);
  });
  // Punto 2: lo que la persona ya apuntó a mano.
  const cinco=()=>[1,2,3,4,5].map(i=>bz("b"+i,20,"1"+i));
  const siATodo=s=>s.expenses.reduce((st,e)=>c.deudaAplicarPropuesta(st,e,"d_ana"),s);
  test("367b 2: la persona bajó 200 a 100 con «Amortizar» por sus cinco Bizum de 20: no se proponen y cinco «Sí» no la dejan en 0",()=>{
    const d=deuda("d_ana","Ana",200), s=est([c.deudaAmortizada(d,200,100)],cinco());
    assert.equal(saldo(s,"d_ana"),100);
    assert.equal(c.deudaPropuestas(s).length,0,"se proponen "+c.deudaPropuestas(s).length);
    assert.equal(saldo(siATodo(s),"d_ana"),100);
  });
  test("367b 2: con el saldo corregido a mano (a menos o a más) o sin importe inicial, tampoco se propone",()=>{
    const d=deuda("d_ana","Ana",200);
    for(const x of [{value:100},{value:250},{original:undefined}]){
      const s=est([Object.assign({},d,x)],cinco());
      assert.equal(c.deudaPropuestas(s).length,0,JSON.stringify(x));
    }
  });
  test("367b 2: sin tocarla a mano se siguen proponiendo, cada «Sí» baja una vez, y tras deshacer vuelve a salir",()=>{
    const s=est([deuda("d_ana","Ana",200)],cinco());
    assert.equal(c.deudaPropuestas(s).length,5);
    const uno=c.deudaAplicarPropuesta(s,s.expenses[0],"d_ana");
    assert.equal(c.deudaPropuestas(uno).length,4);
    const des=c.deudaDeshacerPago(uno,c.deudaPagoDeshacerDe(s,uno,"d_ana","b1"));
    assert.equal(c.deudaPropuestas(des).length,5);
    assert.equal(saldo(siATodo(s),"d_ana"),100);
    // Tras uno confirmado, amortizar a mano corta las propuestas que quedan.
    const mano=Object.assign({},uno,{debts:[c.deudaAmortizada(uno.debts[0],180,80)]});
    assert.equal(c.deudaPropuestas(mano).length,0);
  });
  test("367b 2: el mismo cargo confirmado en dos móviles cuenta una vez y los demás se siguen proponiendo",()=>{
    const base=sellos(est([deuda("d_ana","Ana",200)],cinco(),{_savedAt:1000,_dataVer:1}));
    const A=Object.assign(c.deudaAplicarPropuesta(cp(base),base.expenses[0],"d_ana"),{_savedAt:2000});
    const B=Object.assign(c.deudaAplicarPropuesta(cp(base),base.expenses[0],"d_ana"),{_savedAt:3000});
    const m=sincroniza(A,B,"u").out;
    assert.equal(saldo(m,"d_ana"),180); assert.equal(c.deudaPropuestas(m).length,4);
  });
  // Punto 3: la tarjeta enseña lo mismo que luego hace el «Sí».
  test("367b 3: lo que enseña la tarjeta es lo que queda al confirmar, sin bajar de 0",()=>{
    for(const [val,amt,de,a] of [[300,100,300,200],[20,30,20,0],[0.3,0.1,0.3,0.2]]){
      const d=deuda("d_ana","Ana",val), s=est([d],[bz("b1",amt)]), pasa=c.deudaPagoPasa(d,amt);
      same([pasa.de,pasa.a],[de,a]);
      assert.equal(saldo(c.deudaAplicarPropuesta(s,s.expenses[0],"d_ana"),"d_ana"),a);
    }
  });
  // Punto 4: dos móviles sin red, Bizum DISTINTOS de la misma deuda.
  const si=(s,id,t)=>Object.assign(c.deudaAplicarPropuesta(cp(s),s.expenses.find(e=>e.id===id),"d_ana"),{_savedAt:t});
  const partida=(value,...exps)=>sellos(est([deuda("d_ana","Ana",value)],exps,{_savedAt:1000,_dataVer:1}));
  const une=(l,r,t)=>Object.assign(sincroniza(cp(l),cp(r),"u").out,{_savedAt:t||9000});
  // `subido`: lo que tiene un móvil tras subir su estado: esa nube es su nueva base (planSyncAck).
  const subido=s=>sellos(cp(s));
  test("367b 4: 30 en un móvil y 20 en el otro sobre 100 dejan 50 en los dos sentidos, y volver a juntar no baja más",()=>{
    const base=partida(100,bz("b1",30),bz("b2",20)), A=si(base,"b1",2000), B=si(base,"b2",3000);
    for(const [l,r] of [[A,B],[B,A]]){
      const x=sincroniza(cp(l),cp(r),"u"), m=Object.assign(x.out,{_savedAt:9000});
      assert.equal(saldo(m,"d_ana"),50,"queda "+saldo(m,"d_ana"));
      assert.equal(x.conflictosPlan.length,0);
      assert.equal(c.deudaPropuestas(m).length,0);
      // El otro baja lo ya juntado; y un tercero que aún traiga uno de los dos no lo vuelve a restar.
      let otro=une(subido(r),m);
      assert.equal(saldo(otro,"d_ana"),50);
      for(const z of [A,B,m]) otro=une(otro,z);
      assert.equal(saldo(otro,"d_ana"),50,"al repetir queda "+saldo(otro,"d_ana"));
      assert.equal(saldo(une(otro,otro),"d_ana"),50);
    }
  });
  test("367b 4: dos de 30 dejan 40; el mismo en los dos, 70; y 60 más 40 la liquidan con fecha igual en los dos",()=>{
    const dos=partida(100,bz("b1",30),bz("b2",30));
    assert.equal(saldo(une(si(dos,"b1",2000),si(dos,"b2",3000)),"d_ana"),40);
    assert.equal(saldo(une(si(dos,"b1",2000),si(dos,"b1",3000)),"d_ana"),70);
    const liq=partida(100,bz("b1",60),bz("b2",40)), A=si(liq,"b1",2000), B=si(liq,"b2",3000);
    const x=une(A,B).debts[0], y=une(B,A).debts[0];
    assert.equal(c.debtBalance(x),0); assert.equal(c.debtBalance(y),0);
    assert.ok(x.settledAt); assert.equal(x.settledAt,y.settledAt);
    // Entre los dos pagan de más (80 y 40 sobre 100): se queda en 0, nunca en negativo.
    const mas=partida(100,bz("b1",80),bz("b2",40));
    assert.equal(une(si(mas,"b1",2000),si(mas,"b2",3000)).debts[0].value,0);
  });
  test("367b 4: uno deshace el suyo mientras el otro confirma otro: queda el que sigue en pie",()=>{
    const base=partida(100,bz("b1",30),bz("b2",20)), uno=si(base,"b1",2000), S=subido(uno);
    const des=Object.assign(c.deudaDeshacerPago(cp(S),c.deudaPagoDeshacerDe(base,uno,"d_ana","b1")),{_savedAt:4000});
    const B=si(S,"b2",3000);
    for(const [l,r] of [[des,B],[B,des]]) assert.equal(saldo(une(l,r),"d_ana"),80,"queda "+saldo(une(l,r),"d_ana"));
  });
  test("367b 4: si la uno la liquida y el otro paga parte, deshacer la liquidación deja viva la deuda",()=>{
    const base=partida(100,bz("b1",100),bz("b2",20)), uno=si(base,"b1",2000), S=subido(uno);
    assert.ok(uno.debts[0].settledAt);
    const des=Object.assign(c.deudaDeshacerPago(cp(S),c.deudaPagoDeshacerDe(base,uno,"d_ana","b1")),{_savedAt:4000});
    const B=Object.assign(subido(si(base,"b2",3000)),{_planSync:base._planSync});
    for(const [l,r] of [[des,B],[B,des]]){ const d=une(l,r).debts[0]; assert.equal(c.debtBalance(d),80); assert.ok(!d.settledAt); }
  });
  test("367b 4: lo que no se puede probar no se suma: un cambio a mano, un móvil sin asientos y una deuda con cuota quedan como hoy",()=>{
    const base=partida(100,bz("b1",30),bz("b2",20)), A=si(base,"b1",2000);
    const mano=Object.assign(cp(base),{debts:[c.deudaAmortizada(base.debts[0],100,20)],_savedAt:3000});
    for(const [l,r] of [[A,mano],[mano,A]]){ const x=sincroniza(cp(l),cp(r),"u"); assert.equal(saldo(x.out,"d_ana"),saldo(r,"d_ana")); assert.equal(x.conflictosPlan.length,1); }
    const viejo=si(base,"b2",3000); viejo.reciboNo=viejo.reciboNo.filter(k=>k.indexOf("pagoDec|")!==0);
    assert.equal(sincroniza(cp(A),cp(viejo),"u").conflictosPlan.length,1);
    const cuota=sellos(est([anaPlazo()],[bz("b1",100),bz("b2",50)],{_savedAt:1000,_dataVer:1}));
    const cA=Object.assign(confirma367(cp(cuota),cuota.expenses[0],"d_ana"),{_savedAt:2000}), cB=Object.assign(confirma367(cp(cuota),cuota.expenses[1],"d_ana"),{_savedAt:3000});
    assert.equal(sincroniza(cp(cA),cp(cB),"u").conflictosPlan.length,1);
  });
  /* ENCARGO 367d: el saldo sale siempre de los Bizum que siguen en pie tras juntar, también de los que se caen AL juntar. */
  const deshace=(s,antes,tras,id,t)=>Object.assign(c.deudaDeshacerPago(cp(s),c.deudaPagoDeshacerDe(antes,tras,"d_ana",id)),{_savedAt:t});
  test("367d: el mismo Bizum confirmado en los dos y deshecho en uno devuelve los 100, en cualquier orden y al repetir",()=>{
    const base=partida(100,bz("b1",30)), t=Date.now(), A=si(base,"b1",2000), B1=si(base,"b1",3000), B=deshace(B1,base,B1,"b1",t+5000);
    for(const [l,r] of [[A,B],[B,A]]){
      const x=sincroniza(cp(l),cp(r),"u"), m=Object.assign(x.out,{_savedAt:9000});
      assert.equal(saldo(m,"d_ana"),100,"queda "+saldo(m,"d_ana"));
      assert.equal(x.conflictosPlan.length,0);
      assert.equal(m.reciboNo.filter(k=>/^(pagoDec|deudaPagoOk)/.test(k)).length,0);
      assert.equal(c.deudaPropuestas(m).length,1,"se puede volver a decir que sí");
      for(const z of [A,B,m]) assert.equal(saldo(une(subido(m),z),"d_ana"),100,"al repetir");
      assert.equal(saldo(une(r,m),"d_ana"),100);
    }
  });
  test("367d: uno confirma 30 y 20 y el otro solo el de 30: quedan 50 suba quien suba primero",()=>{
    const base=partida(100,bz("b1",30),bz("b2",20)), A=si(si(base,"b1",2000),"b2",2500), B=si(base,"b1",3000);
    for(const [l,r] of [[A,B],[B,A]]){
      const x=sincroniza(cp(l),cp(r),"u"), m=Object.assign(x.out,{_savedAt:9000});
      assert.equal(saldo(m,"d_ana"),50,"queda "+saldo(m,"d_ana")); assert.equal(x.conflictosPlan.length,0);
      assert.equal(saldo(une(subido(r),m),"d_ana"),50); assert.equal(saldo(une(subido(m),r),"d_ana"),50);
    }
  });
  test("367d: si entre los dos pagan de más, deshacer uno deja lo que falta de verdad",()=>{
    const base=partida(50,bz("b1",30),bz("b2",30)), A=si(base,"b1",2000), B=si(base,"b2",3000), m=une(A,B);
    assert.equal(saldo(m,"d_ana"),0);
    const des=deshace(m,base,A,"b1",9500);
    assert.equal(saldo(des,"d_ana"),20,"queda "+saldo(des,"d_ana")); assert.ok(!des.debts[0].settledAt);
    for(const z of [A,B,m]) for(const [l,r] of [[subido(m),des],[des,z]]) assert.equal(saldo(une(l,r),"d_ana"),20);
  });
  test("367d: pagada de más entre dos, si el mismo Bizum era de otra deuda vuelve solo lo que falta",()=>{
    const dos=cp(partida(50,bz("b1",30),bz("b2",30))); dos.debts.push(Object.assign(cp(dos.debts[0]),{id:"d_marta",name:"Marta",value:80,original:80}));
    const base=sellos(dos), A=si(base,"b1",2000), B=si(base,"b2",3000);
    const otro=cp(base); otro.expenses[0].merchant="Bizum a Marta"; // en el tercer móvil, el mismo cargo va a la otra deuda
    const C=Object.assign(c.deudaAplicarPropuesta(otro,otro.expenses[0],"d_marta"),{_savedAt:4000});
    const m=une(subido(une(A,B)),C), f=c.pagoConflictoFoto(m,"b1"), g=c.pagoConflictoGuardar(m,f,{winKey:"d|d_marta"},9000);
    assert.equal(saldo(m,"d_ana"),0); assert.equal(saldo(m,"d_marta"),50);
    assert.equal(f.destinos.find(x=>x.id==="d_ana").revertSaldo,2000);
    assert.ok(g.ok); assert.equal(saldo(g.state,"d_ana"),20); assert.equal(saldo(g.state,"d_marta"),50);
  });
  test("367e: el mismo Bizum en dos deudas y se deshace una: solo vuelve esa, la otra sigue pagada",()=>{
    const dos=cp(partida(30,bz("b1",30))); dos.debts.push(Object.assign(cp(dos.debts[0]),{id:"d_bea",name:"Bea"}));
    dos.expenses[0].merchant="Bizum"; // sin nombre: vale para las dos
    const base=sellos(dos), pon=(id,t)=>Object.assign(c.deudaAplicarPropuesta(base,base.expenses[0],id),{_savedAt:t}), A=pon("d_bea",2000), B=pon("d_ana",3000);
    for(const [l,r] of [[A,B],[B,A]]) for(const [mia,otra,mov] of [["d_ana","d_bea",B],["d_bea","d_ana",A]]){
      const junto=subido(une(l,r)); assert.equal(saldo(junto,"d_ana")+saldo(junto,"d_bea"),0);
      const x=Object.assign(c.deudaDeshacerPago(junto,c.deudaPagoDeshacerDe(base,mov,mia,"b1")),{_savedAt:Date.now()+5000});
      for(const f of [x,une(cp(x),junto),une(cp(junto),x)]){
        assert.equal(saldo(f,mia),30); assert.equal(saldo(f,otra),0);
        assert.equal(f.reciboNo.map(c.pagoDecLee).filter(Boolean).map(y=>y.d).join(),otra);
        assert.equal(c.deudaPropuestas(f).length,0,"ya cuenta en la otra");
      }
    }
  });
  test("367d: con el saldo cambiado a mano o sin la deuda en el otro móvil, el Bizum que se cae al juntar también vuelve",()=>{
    const base=partida(100,bz("b1",30)), A=si(base,"b1",2000), B1=si(base,"b1",3000), B=deshace(B1,base,B1,"b1",Date.now()+5000);
    // A pagó además 10 a mano: 100 - 10. Lo hizo solo A, así que manda A, sin aviso.
    const mano=Object.assign(cp(A),{debts:[c.deudaAmortizada(A.debts[0],70,10)]});
    for(const [l,r] of [[mano,B],[B,mano]]){ const x=sincroniza(cp(l),cp(r),"u"); assert.equal(saldo(x.out,"d_ana"),90,"queda "+saldo(x.out,"d_ana")); assert.equal(x.conflictosPlan.length,0); }
    // Una deuda con cuota (367) recupera también su plazo.
    const cuota=sellos(est([anaPlazo()],[bz("b1",100)],{_savedAt:1000,_dataVer:1})), cA=Object.assign(confirma367(cp(cuota),cuota.expenses[0],"d_ana"),{_savedAt:2000});
    const cB=deshace(cA,cuota,cA,"b1",Date.now()+5000); cA.reciboNo=cA.reciboNo.map(k=>k.replace("c367b1","otra")); cA.reciboNoAt=Object.fromEntries(Object.entries(cA.reciboNoAt).map(([k,v])=>[k.replace("c367b1","otra"),v]));
    for(const [l,r] of [[cA,cB],[cB,cA]]) same(une(l,r).debts,cuota.debts);
    // La deuda solo existe en A.
    const sin=Object.assign(cp(B),{debts:[]}), vacia=Object.assign(cp(A),{_planSync:{owner:"u",base:{fixed:[],debts:[]}}});
    assert.equal(saldo(une(vacia,sin),"d_ana"),100);
  });
  test("367d: 400 historias al azar en tres móviles: el saldo es siempre el inicial menos los Bizum en pie",()=>{
    let n=7; const azar=k=>{ n=(n*48271)%2147483647; return n%k; };
    for(const total of [100,50]) for(let h=0;h<200;h++){
      const base=partida(total,bz("b0",30),bz("b1",20),bz("b2",10.55),bz("b3",0.45),bz("b4",25)), D=[0,1,2].map(()=>cp(base)), undo=[[],[],[]], pasos=[];
      let nube=cp(base), t=Date.now();
      const baja=i=>{ const x=sincroniza(D[i],cp(nube),"u"); assert.equal(x.conflictosPlan.length,0,pasos.join(" ")); D[i]=subido(Object.assign(x.out,{_savedAt:++t})); nube=cp(D[i]); };
      for(let p=0;p<9;p++){
        const i=azar(3), op=azar(10), ps=c.deudaPropuestas(D[i]);
        if(op<4&&ps.length){ const e=ps[azar(ps.length)].e, a=D[i]; D[i]=si(a,e.id,++t); undo[i].push(c.deudaPagoDeshacerDe(a,D[i],"d_ana",e.id)); pasos.push("sí"+i+e.id); }
        else if(op<6&&undo[i].length){ D[i]=Object.assign(c.deudaDeshacerPago(D[i],undo[i].pop()),{_savedAt:++t}); pasos.push("deshace"+i); }
        else{ baja(i); pasos.push("baja"+i); }
      }
      for(const i of [0,1,2,0,1,2]) baja(i);
      const pie={}; D[0].reciboNo.map(c.pagoDecLee).filter(Boolean).forEach(x=>{ pie[x.b]=Math.max(pie[x.b]||0,x.n); });
      const debe=Math.max(0,total*100-Object.values(pie).reduce((a,b)=>a+b,0));
      for(const d of D) assert.equal(Math.round(saldo(d,"d_ana")*100),debe,pasos.join(" "));
    }
  });
  // Punto 5: el reparto le devuelve el pago a una deuda a plazo que ya lo había descontado (versión 367).
  const plazo=o=>Object.assign({id:"d_ana",name:"Ana",value:1200,original:1200,monthly:100,months:12,asOf:YM-3,account:"banco_a"},o||{});
  const devuelto=(d,imp,cambia)=>{
    const s=est([d,deuda("d2","Marta",imp)],[bz("b1",imp)]); let uno=confirma367(s,s.expenses[0],"d_ana");
    if(cambia) uno=Object.assign({},uno,{debts:uno.debts.map(x=>x.id==="d_ana"?cambia(x):x)});
    const dos=Object.assign({},uno,c.reciboNoPon(uno,["pagoDec|"+JSON.stringify(["b1","otra","d","d2",Math.round(imp*100)])],true,Date.now()));
    const g=c.pagoConflictoGuardar(dos,c.pagoConflictoFoto(dos,"b1"),{winKey:"d|d2",acciones:{}});
    assert.equal(g.ok,true); return g.state.debts.find(x=>x.id==="d_ana");
  };
  const alFinal=d=>c.debtBalanceAfter(d,d.months);
  test("367b 5: 1.200 en 12 cuotas, pago de 200 devuelto: vuelve con sus 12 cuotas y al acabar no debe nada",()=>{
    const v=devuelto(plazo(),200);
    assert.equal(v.months,12,"vuelve con "+v.months+" cuotas y al acabar debe "+alFinal(v)); assert.equal(alFinal(v),0); same(v,plazo());
  });
  test("367b 5: con pago final, con cuotas que no dividen exacto y si el pago la había liquidado, también vuelve como estaba",()=>{
    const globo=plazo({value:1500,original:1500,balloon:300}); same(devuelto(globo,200),globo);
    const justo=plazo({value:600.03,original:600.03,monthly:50}); same(devuelto(justo,200),justo);
    same(devuelto(plazo(),900),plazo());
  });
  test("367b 5: devuelto meses después, y con un plazo ya agotado, el saldo sigue siendo el suyo",()=>{
    // Pagó 200 cuando le quedaban meses (12 → 10) y se le devuelve con 11 cuotas pasadas: queda la última.
    const v=devuelto(plazo(),200,x=>Object.assign({},x,{asOf:YM-10}));
    assert.equal(v.months,12); assert.equal(c.debtBalance(v),100,"debe "+c.debtBalance(v));
    const agotada={id:"d_ana",name:"Ana",value:300,original:300,monthly:100,months:2,asOf:YM-4,account:"banco_a"};
    for(const imp of [40,100]){ const a=devuelto(agotada,imp); assert.equal(a.months,2); assert.equal(c.debtBalance(a),100,imp+" → "+c.debtBalance(a)); }
  });
}

console.log(`\n${total} ok, ${fallos} fallos`);
if(fallos) process.exit(1);
