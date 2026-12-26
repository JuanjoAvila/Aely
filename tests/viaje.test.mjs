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
  same(c.viajePropuestas({shared:[g],expenses:[{id:"a",date:"2026-11-15",amount:5,merchant:"x"}]},g),{gastos:[],cobros:[]});
});

console.log(`\n${total} ok, ${fallos} fallos`);
if(fallos) process.exit(1);
