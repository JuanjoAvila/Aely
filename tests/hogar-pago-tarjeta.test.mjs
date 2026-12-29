// EL HOGAR TAMPOCO CUENTA DOS VECES EL PAGO DE LA TARJETA (29/12/2026): cada uno publica «gastado este mes» y sus categorías,
// y la foto seguía sumando el cargo que Gastos ya deja fuera. Importes, comercios y cuentas inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json")), shell=source("src/shell.html");
const app=source("src/modules/11-app-main.js"), abre="const totals=useMemo(()=>{", ini=app.indexOf(abre), fin=app.indexOf("\n  },[state.accounts,state.expenses,");
assert.ok(ini>0&&fin>ini,"los totales de la app");
const DIC=Date.parse("2026-12-20T20:00:00+01:00"), ENE=Date.parse("2027-01-10T20:00:00+01:00");
let ahora=DIC;
// 13-hogar va detrás del corte de la lógica pura, y `totals` dentro de App: los dos se cargan a mano tras el motor.
const cargar=cambiar=>{
  const lee=f=>{ const s=source("src/modules/"+f); return cambiar?cambiar(f,s):s; };
  const c=loadPureLogic(shell.replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>f!=="08-motor-bank.js"?lee(f):
    lee(f)+"\nfunction totalesDeApp(state){"+app.slice(ini+abre.length,fin)+"\n}\n"+lee("13-hogar.js")).join("\n")));
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[ahora])); } static now(){ return ahora; } };
  return c;
};
const CC="ES0000000000000000000001", TJ="uid-tarjeta-sintetica", LIQ="LIQUIDACION CONTRATO TARJETA";
const fila=(id,date,amount,texto,acc,extra)=>Object.assign({id,ent:"sabadell",date:date+"T12:00:00.000Z",amount,merchant:texto,obName:texto,category:amount<0?"ingreso":"otros",source:"ob",extId:id,obAcc:acc},extra||{});
const compra=(id,date,amount,cat)=>fila(id,date,amount,"COMPRA TARJ. 0000XXXXXXXX0000 TIENDA "+id,TJ,{category:cat||"super"});
const COMPRAS=[compra("t1","2026-11-05",120),compra("t2","2026-11-14",60.5),compra("t3","2026-11-25",49.5),compra("t4","2026-12-03",40)];
const liq=(importe,extra)=>fila("liq","2026-12-05",importe,LIQ,CC,extra), abono=(date,texto)=>fila("abo",date,-230,texto,TJ);
const TR=(id,date,amount,texto,extra)=>fila(id,date,amount,texto,"uid-tr-sintetica",Object.assign({ent:"trade_republic"},extra||{}));
const estado=(expenses,cambios)=>JSON.parse(JSON.stringify(Object.assign({accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:3000,role:"ambos",spendFrom:true}],
  settings:{expenseBanks:["sabadell"]},budget:1000,debts:[],oneoffs:[],deleted:[],bankTx:[],goals:[],aportaciones:[],reservaLog:[],investments:[],assets:[],obAccounts:[],fixed:[],flows:[],expenses},cambios||{})));
const foto=(c,s,quien)=>c.buildHouseholdSnapshot(s,c.totalesDeApp(s),(quien||"ana")+"@example.com");
const cats=l=>Array.from(l,x=>x.id+" "+x.spent).join(", ");
const ver=h=>h.thisMonthSpent+" | "+cats(h.expensesByCat);
const texto=h=>JSON.stringify(Object.assign({},h,{publishedAt:0}));
const casa=(...fotos)=>fotos.map((payload,i)=>({user_id:"u"+i,published_at:"2026-12-20T10:00:00Z",payload}));

// La foto que publica un móvil sin actualizar: la de la 4.26.400, que no sabe del pago de la tarjeta.
const VIEJA=cargar((f,s)=>f==="08-motor-bank.js"?s.replace("function pagoDeTarjeta(e,s){\n","function pagoDeTarjeta(e,s){\n  return null;\n"):s);
assert.equal(ver(foto(VIEJA,estado(COMPRAS.concat(liq(230))))),"270 | otros 230, super 40","la de antes contaba el cargo");

function suite(c){
  const fallos=[], caso=(nombre,fn,cuando)=>{ ahora=cuando||DIC; try{ fn(); }catch(e){ fallos.push(nombre+": "+e.message.split("\n").slice(0,4).join(" ")); } ahora=DIC; };
  const es=(nombre,filas,esperado,cambios,cuando)=>caso(nombre,()=>assert.equal(ver(foto(c,estado(filas,cambios))),esperado),cuando);
  es("solo el cargo",COMPRAS.concat(liq(230)),"40 | super 40");
  es("en su categoría de verdad quedan las compras",COMPRAS.concat(liq(230,{category:"super"})),"40 | super 40");
  for(const [date,t] of [["2026-12-05",LIQ],["2026-12-05","PAGO RECIBIDO GRACIAS"],["2026-12-10","ABONO EN CUENTA"]]) es("el cargo y su abono «"+t+"»",COMPRAS.concat(liq(230),abono(date,t)),"40 | super 40");
  caso("lo que se contesta «Sí» en la ficha",()=>{
    const s=estado(COMPRAS.concat(liq(245)));
    assert.equal(ver(foto(c,s)),"285 | otros 245, super 40","con la duda, cuenta");
    assert.equal(ver(foto(c,Object.assign({},s,c.pagoTarjetaPon(s,s.expenses[4],true,DIC)))),"40 | super 40");
  });
  // El cargo en diciembre y el abono en enero: aquí enero queda en 0 justos (230 de compras menos el abono), y se gastaron 230.
  const ENTRE=COMPRAS.slice(0,3).concat(fila("liq","2026-12-31",230,LIQ,CC),fila("abo","2027-01-02",-230,LIQ,TJ));
  caso("el abono al mes siguiente: los dos reconocidos",()=>{ const s=estado(ENTRE); assert.equal(s.expenses.slice(-2).map(e=>c.pagoDeTarjeta(e,s)).join(),"seguro,seguro"); },ENE);
  es("el abono al mes siguiente, con otras compras",ENTRE.concat(compra("e1","2027-01-04",75)),"75 | super 75",{},ENE);
  es("el abono al mes siguiente, y el mes en 0 justos",ENTRE.concat(compra("e1","2027-01-04",230)),"230 | super 230",{},ENE);
  // El cargo de un banco que no es del día a día no está en el total: no se puede quitar otra vez.
  const DOS={accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:3000,role:"recibos"},{id:"tr",ent:"trade_republic",name:"Diario",value:900,role:"diario",spendFrom:true}],settings:{expenseBanks:["trade_republic"]}};
  es("pagado desde un banco que no es del día a día",COMPRAS.concat(liq(230),TR("r1","2026-12-04",500,"MUEBLES SINTETICOS",{category:"ocio"})),"500 | ocio 500, super 40",DOS);
  es("con un traspaso entre cuentas en el mismo mes",COMPRAS.concat(liq(230),fila("s1","2026-12-09",300.5,"TRANSFERENCIA A NADIA PRUEBA EJEMPLO",CC,{category:"traspaso"}),TR("s2","2026-12-09",-300.5,"Movimiento")),"40 | super 40",
    {accounts:DOS.accounts,settings:{expenseBanks:["sabadell","trade_republic"],profile:{fullName:"Nadia Prueba Ejemplo"}}});
  caso("lo mismo que dice Gastos",()=>{ const s=estado(COMPRAS.concat(liq(230),abono("2026-12-08","ABONO"))), g=c.monthBudgetStats(s,DIC), h=foto(c,s);
    assert.equal([h.thisMonthSpent,cats(h.expensesByCat)].join(),[g.gastado,Array.from(c.categorySpentByMonth(s),x=>x.id+" "+x.spent).join(", ")].join()); });
  // SIN UN PAGO RECONOCIDO, la foto entera de antes.
  for(const [nombre,filas] of [["débito",COMPRAS],["solo la liquidación",[COMPRAS[3],liq(230)]],["con duda",COMPRAS.concat(liq(245))],["con duda y su entrada",COMPRAS.concat(liq(245),fila("abo","2026-12-06",-245,LIQ,TJ))],
    ["el gimnasio",[fila("g0","2026-11-12",30,"COMPRA TARJ. 0000 TIENDA",CC),fila("g1","2026-12-10",30,"CARGO TARJETA GIMNASIO",CC)]],["un ingreso mayor que lo gastado",[COMPRAS[3],fila("in","2026-12-04",-90,"BIZUM DE ANA",CC)]]])
    caso("como siempre: "+nombre,()=>{ const s=estado(filas); assert.equal(texto(foto(c,s)),texto(foto(VIEJA,s))); });
  /* DOS PERSONAS. Ana paga su tarjeta; Bea tiene un cargo del mismo texto e importe, pero su banco no le pasa las compras: es su
     gasto y se queda entero. */
  const ANA=estado(COMPRAS.concat(liq(230),abono("2026-12-05",LIQ))), BEA=estado([compra("b1","2026-12-07",25,"ocio"),liq(230)]);
  caso("dos personas: solo sale el pago de quien lo tiene",()=>{
    const a=foto(c,ANA), b=foto(c,BEA,"bea"), h=c.mergeHouseholdSnapshots(casa(a,b));
    assert.equal(texto(b),texto(foto(VIEJA,BEA,"bea")),"la de Bea no se mueve");
    assert.equal(ver(h),"295 | otros 230, super 40, ocio 25");
    assert.equal(Array.from(h.members,m=>m.name+" "+m.thisMonthSpent).join(),"ana 40,bea 255");
  });
  /* CON UN MÓVIL SIN ACTUALIZAR. La cifra se calcula al publicar: el viejo lee la foto nueva ya corregida (los mismos campos), y el
     nuevo lee en la vieja lo que aquel publicó. */
  caso("un móvil viejo lee la foto nueva, y uno nuevo la vieja",()=>{
    const n=foto(c,ANA), v=foto(VIEJA,estado(COMPRAS.concat(liq(230)))), b=foto(c,BEA,"bea");
    assert.equal(Object.keys(n).join(),Object.keys(v).join(),"los mismos campos");
    assert.equal(ver(VIEJA.mergeHouseholdSnapshots(casa(n,b))),"295 | otros 230, super 40, ocio 25");
    assert.equal(ver(c.mergeHouseholdSnapshots(casa(v,b))),"525 | otros 460, super 40, ocio 25");
  });
  return fallos;
}
const H="13-hogar.js";
assert.deepEqual(suite(cargar()),[]);
const MUTANTES=[
  ["las categorías siguen contando el cargo",'if(pagoDeTarjeta(e,state)==="seguro") return;',""],
  ["las categorías también quitan el dudoso",'if(pagoDeTarjeta(e,state)==="seguro") return;',"if(pagoDeTarjeta(e,state)) return;"],
  ["el total sigue contando el cargo",'||pagoDeTarjeta(e,state)==="seguro")) gastadoHogar',')) gastadoHogar'],
  ["el total también quita el dudoso",'||pagoDeTarjeta(e,state)==="seguro")) gastadoHogar','||pagoDeTarjeta(e,state))) gastadoHogar'],
  ["el total quita el cargo y deja el abono",'||pagoDeTarjeta(e,state)==="seguro")) gastadoHogar','||(e.amount>0&&pagoDeTarjeta(e,state)==="seguro"))) gastadoHogar'],
  ["un mes en 0 justos no se mira",'||pagoDeTarjeta(e,state)==="seguro")) gastadoHogar','||(bruto!==0&&pagoDeTarjeta(e,state)==="seguro"))) gastadoHogar'],
  ["se quita aunque no esté en el total","&&expenseCountsCash(e,state)&&","&&"],
  ["se quita el de otros meses","if(parseDate(e.date)>=monthStart&&expenseCountsCash","if(expenseCountsCash"],
];
for(const [nombre,de,a] of MUTANTES){
  assert.equal(source("src/modules/"+H).split(de).length,2,"mutante sin ancla: "+nombre);
  assert.ok(suite(cargar((f,s)=>f===H?s.replace(de,()=>a):s)).length>0,"mutante vivo: "+nombre);
}
console.log("hogar-pago-tarjeta OK ("+MUTANTES.length+" mutantes cazados)");
