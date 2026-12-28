// MI CICLO CON VARIAS NÓMINAS (petición del dueño, 21/12/2026): con dos sueldos —dos pagadores, una
// cuenta compartida o no— el ciclo empieza en la nómina MÁS ANTIGUA del grupo, y el presupuesto y
// «A dónde va tu sueldo» cuentan todas. Antes el ciclo se anclaba a la MÁS RECIENTE: con nóminas el
// 28 y el 2, el día 10 el ciclo empezaba el 2 y la del 28 se quedaba fuera del reparto.
// Casos A-H del plan (handoffs evo-varios-sueldos-plan). Importes y nombres inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
let AHORA=Date.parse("2026-12-10T12:00:00Z");
const c=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>source("src/modules/"+f)).join("\n")));
c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };

const fila=(id,ent,date,amount,merchant,category,extra)=>Object.assign({id,ent,date:date+"T12:00:00.000Z",amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},extra||{});
const nom=(id,ent,date,amount,quien)=>fila(id,ent,date,amount,"NOMINA "+(quien||"EMPRESA A"),"ingreso");
const compra=(id,date,x)=>fila(id,"bancob",date,x,"Super Ejemplo","super");
const estado=(expenses,extra)=>JSON.parse(JSON.stringify(Object.assign({
  accounts:[{id:"a",ent:"bancoa",role:"fijos",value:100},{id:"b",ent:"bancob",role:"diario",spendFrom:true,value:900}],
  fixed:[],debts:[],oneoffs:[],flows:[],expenses,bankTx:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:900,
  settings:{budgetCycle:true,expenseBanks:["bancob"],gTotalMode:"split",lang:"es"}
},extra||{})));
// La misma casa con un flujo del hogar y una cuenta conjunta: la regla no mira si es compartida.
const HOGAR={flows:[{id:"fh",kind:"income",hogar:true,name:"Aportacion pareja",amount:600,to:"bancob"}],
  accounts:[{id:"a",ent:"bancoa",role:"fijos",value:100},{id:"b",ent:"bancob",role:"diario",spendFrom:true,value:900,name:"Cuenta conjunta"}]};
const dia=ms=>{ const d=new Date(ms); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const hoy=iso=>{ AHORA=Date.parse(iso+"T12:00:00Z"); };
// Se corren todos aunque falle uno: así se ve de un vistazo qué casos rompe un cambio.
let n=0, malos=0;
const caso=(nombre,fn)=>{ try{ fn(); n++; console.log("  ✓ "+nombre); }catch(err){ malos++; console.log("  ✗ "+nombre+"\n    "+String(err.message).split("\n")[0]); } };

const variantes=[["sin hogar",null],["con hogar y cuenta conjunta",HOGAR]];

// A: dos pagadores, el 1 y el 5; hoy 10.
for(const [v,extra] of variantes) caso("A ("+v+"): nóminas el 1 y el 5 → el ciclo empieza el 1 y el reparto suma las dos",()=>{
  hoy("2026-12-10");
  const s=estado([nom("n1","bancoa","2026-12-01",-1500),nom("n2","bancob","2026-12-05",-900,"EMPRESA B"),compra("g1","2026-12-06",200)],extra);
  const p=c.budgetPaydayOf(s);
  assert.equal(dia(p.start.getTime()),"2026-12-01","inicio en la más antigua");
  assert.equal(p.inc.id,"n1","`inc` sigue siendo una fila: la que abre el ciclo");
  assert.deepEqual(Array.from(p.incs,e=>e.id).sort(),["n1","n2"]);
  const b=c.dashboardBudgetStats(s);
  assert.equal(b.against,200,"ninguna nómina devuelve margen");
  assert.ok(Array.from(b.grandes).includes(c.keyOfExpense(s.expenses[1])),"el widget sabe que la segunda no devuelve margen");
  assert.ok(Array.from(b.noAnclas).includes(c.keyOfExpense(s.expenses[1])),"ni es un ancla nueva");
  // El widget lleva de ancla la que abre el ciclo, como `wAnchor` en 11-app-main.
  const sc=JSON.parse(c.widgetScopeOf(s,b,c.keyOfExpense(p.inc),"bancob"));
  assert.equal(sc[1],p.start.getTime());
  assert.equal(sc[4][0],c.keyOfExpense(s.expenses[0]));
  assert.match(c.gxCobroDeCiclo(p),/^\+2\D?400 €$/,"la cabecera de Gastos enseña lo cobrado entre las dos");
  assert.equal(c.planReparto(s,{nowMs:AHORA}).entra,240000,"«A dónde va tu sueldo» cuenta 2.400 €");
});

// B: el 28/11 y el 2/12; hoy 10/12. Con el ciclo anterior del mismo patrón.
for(const [v,extra] of variantes) caso("B ("+v+"): nóminas el 28/11 y el 2/12 → inicio 28/11, mes diciembre, el anterior acaba el 27/11",()=>{
  hoy("2026-12-10");
  const s=estado([nom("o1","bancoa","2026-10-28",-1500),nom("o2","bancob","2026-11-02",-900,"EMPRESA B"),
    nom("n1","bancoa","2026-11-28",-1500),nom("n2","bancob","2026-12-02",-900,"EMPRESA B"),compra("g1","2026-12-03",150)],extra);
  const p=c.budgetPaydayOf(s);
  assert.equal(dia(p.start.getTime()),"2026-11-28");
  const t=c.planMesDeCiclo(s,{curYear:2026,curMonth:12,today:10});
  assert.equal(t.curMonth,12,"el mes de Recibos es diciembre");
  assert.equal(c.planReparto(s,{nowMs:AHORA}).entra,240000);
  // Ciclos pasados (Gastos): se pregunta por el cobro anterior al inicio; no parte el grupo en dos.
  const prev=c.budgetPaydayOf(s,p.start.getTime()-1);
  assert.equal(dia(prev.start.getTime()),"2026-10-28","el ciclo anterior es el del 28/10, y acaba el 27/11");
  assert.deepEqual(Array.from(prev.incs,e=>e.id).sort(),["o1","o2"]);
});

// C: un solo titular con dos empleos en el MISMO banco: la misma regla que A y B.
caso("C: no compartida, dos empleos en el mismo banco → mismo resultado",()=>{
  hoy("2026-12-10");
  const s=estado([nom("n1","bancob","2026-11-28",-1500),nom("n2","bancob","2026-12-02",-900,"EMPRESA B"),compra("g1","2026-12-03",150)]);
  assert.equal(dia(c.budgetPaydayOf(s).start.getTime()),"2026-11-28");
  assert.equal(c.dashboardBudgetStats(s).against,150);
  assert.equal(c.planReparto(s,{nowMs:AHORA}).entra,240000);
});

// D: una sola nómina, sin regresión.
caso("D: una sola nómina el 28 → como siempre",()=>{
  hoy("2026-12-10");
  const s=estado([nom("n1","bancoa","2026-11-28",-1500),compra("g1","2026-12-03",150)]);
  const p=c.budgetPaydayOf(s);
  assert.equal(dia(p.start.getTime()),"2026-11-28");
  assert.equal(p.inc.id,"n1");
  assert.equal(c.dashboardBudgetStats(s).against,150);
});

// E: dos nóminas mensuales seguidas no se agrupan (están a un mes).
caso("E: 30/11 y 30/12 no se agrupan → hoy 31/12 el ciclo empieza el 30/12",()=>{
  hoy("2026-12-31");
  const s=estado([nom("n1","bancoa","2026-11-30",-1500),nom("n2","bancoa","2026-12-30",-1500)]);
  const p=c.budgetPaydayOf(s);
  assert.equal(dia(p.start.getTime()),"2026-12-30");
  assert.equal(p.inc.id,"n2");
});

// F: paga extra del mismo pagador dos días después.
caso("F: nómina el 30/6 y paga extra el 2/7 → un grupo, inicio 30/6, la extra en el reparto y sin margen",()=>{
  hoy("2026-07-10");
  const s=estado([nom("n1","bancoa","2026-06-30",-1500),fila("x","bancoa","2026-07-02",-1500,"PAGA EXTRA NOMINA EMPRESA A","ingreso"),compra("g1","2026-07-03",100)]);
  assert.equal(dia(c.budgetPaydayOf(s).start.getTime()),"2026-06-30");
  assert.equal(c.dashboardBudgetStats(s).against,100);
  assert.equal(c.planReparto(s,{nowMs:AHORA}).entra,300000);
});

// G: un Bizum grande dos días antes no es una nómina: no adelanta el ciclo.
caso("G: nómina el 28 y Bizum de 300 € el 26 → el Bizum no entra en el grupo",()=>{
  hoy("2026-12-10");
  const s=estado([fila("bz","bancob","2026-11-26",-300,"Bizum recibido","bizum"),nom("n1","bancoa","2026-11-28",-1500)]);
  const p=c.budgetPaydayOf(s);
  assert.equal(dia(p.start.getTime()),"2026-11-28");
  assert.equal(p.inc.id,"n1");
});

// H: la aportación del hogar no ancla, pero cuenta en «Entran», como hoy.
caso("H: nómina el 1 y aportación del hogar el 3 → la aportación no ancla y cuenta en el reparto",()=>{
  hoy("2026-12-10");
  const s=estado([nom("n1","bancoa","2026-12-01",-1500),fila("ap","bancob","2026-12-03",-600,"Aportacion pareja","hogar_aporte")]);
  const p=c.budgetPaydayOf(s);
  assert.equal(dia(p.start.getTime()),"2026-12-01");
  assert.equal(p.inc.id,"n1");
  assert.equal(c.planReparto(s,{nowMs:AHORA}).entra,210000);
});

if(malos){ console.log("ciclo-varios-sueldos: "+malos+" casos fallan"); process.exit(1); }
console.log("ciclo-varios-sueldos: "+n+" casos OK");
