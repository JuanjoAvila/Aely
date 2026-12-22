// REGLA B (4.26.265, decidida por el jefe). En la 264 (E3) todo ingreso genérico ≥200 € dentro de Mi ciclo
// dejó de devolver margen, y con él el alquiler cobrado. Un ingreso RECURRENTE vuelve a devolverlo si
// (a) Plan tiene un flujo de ingreso de ese pagador, o (b) el mismo concepto e importe (±5 %) entró en
// ≥2 meses anteriores. Siempre con el tope del límite. Lo puntual y lo genérico siguen en E3.
// Mismo fixture que ciclo-tope-ingresos: límite 650, nómina del 30/10, 833 € de compras. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const source=file=>fs.readFileSync(new URL("../"+file,import.meta.url),"utf8").replaceAll("\r\n","\n");
const order=JSON.parse(source("src/build-order.json"));
const AHORA=Date.parse("2026-11-28T12:00:00Z");
const c=loadPureLogic(source("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>source("src/modules/"+f)).join("\n")));
c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };

const fila=(id,ent,date,amount,merchant,category,extra)=>Object.assign({id,ent,date:date+"T12:00:00.000Z",amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},extra||{});
const NOMINA=fila("nom","bancoa","2026-10-30",-1400,"NOMINA EJEMPLO SL","ingreso");
const COMPRAS=[fila("g1","bancob","2026-11-05",400,"Super Ejemplo","super"),fila("g2","bancob","2026-11-15",300,"Ropa Ejemplo","ropa"),fila("g3","bancob","2026-11-25",133,"Cena Ejemplo","restaurantes")];
const ALQ="ALQUILER PISO INQUILINO EJEMPLO";
const ALQUILER=fila("alq","bancob","2026-11-03",-700,ALQ,"ingreso");
const antes=(mes,x)=>fila("alq"+mes,"bancob","2026-"+mes+"-03",-x,ALQ,"ingreso");
// El flujo de Plan lleva el alquiler de antes (650): con el mismo importe y banco, `esNomina` ya lo toma
// por la nómina y ABRE el ciclo con él (comportamiento anterior a la regla B, fuera de este cambio).
const FLUJO={id:"f1",kind:"income",name:"Alquiler piso",amount:650,day:3,to:"bancob"};
const estado=(expenses,flows)=>JSON.parse(JSON.stringify({
  accounts:[{id:"a",ent:"bancoa",role:"fijos",value:100},{id:"b",ent:"bancob",role:"diario",spendFrom:true,value:900}],
  fixed:[],debts:[],oneoffs:[],flows:flows||[],expenses,bankTx:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],budget:650,
  settings:{budgetCycle:true,expenseBanks:["bancob"],gTotalMode:"split",lang:"ca"}
}));
const usado=s=>+c.dashboardBudgetStats(s).against.toFixed(2);
let n=0;
const caso=(nombre,fn)=>{ fn(); n++; console.log("  ✓ "+nombre); };

caso("(a) con un flujo de ingreso de ese pagador en Plan, el alquiler devuelve margen",()=>{
  const s=estado([NOMINA,...COMPRAS,ALQUILER],[FLUJO]);
  const b=c.dashboardBudgetStats(s);
  assert.equal(+b.against.toFixed(2),133,"833 − 700 (en la 264: 833)");
  assert.equal(Array.from(b.grandes).length,0,"no viaja al widget como «grande»");
  // El alquiler da margen (133 de 833) pero no baja lo gastado: el Plan dice lo mismo que Gastos (21/12/2026).
  assert.equal(c.planReparto(s,{}).gastado,Math.round(b.gastado*100),"el Plan gasta lo mismo que Gastos");
  assert.equal(Math.round(b.gastado*100),83300);
});
caso("(b) el mismo concepto e importe en dos meses anteriores devuelve margen",()=>{
  assert.equal(usado(estado([antes("09",700),antes("10",700),NOMINA,...COMPRAS,ALQUILER])),133);
});
caso("(b) borde ±5 %: 680 y 720 cuentan; 740 (5,7 %) no, y un solo mes no basta",()=>{
  assert.equal(usado(estado([antes("09",680),antes("10",720),NOMINA,...COMPRAS,ALQUILER])),133);
  assert.equal(usado(estado([antes("09",665),antes("10",735),NOMINA,...COMPRAS,ALQUILER])),133,"justo el 5 %");
  assert.equal(usado(estado([antes("09",740),antes("10",700),NOMINA,...COMPRAS,ALQUILER])),833);
  assert.equal(usado(estado([fila("x1","bancob","2026-10-01",-700,ALQ,"ingreso"),antes("10",700),NOMINA,...COMPRAS,ALQUILER])),833,"dos veces en el MISMO mes es un mes");
});
caso("un ingreso puntual sigue excluido (E3)",()=>{
  const s=estado([NOMINA,...COMPRAS,ALQUILER]);
  assert.equal(usado(s),833);
  assert.deepEqual(Array.from(c.dashboardBudgetStats(s).grandes),[c.keyOfExpense(s.expenses[4])]);
  assert.equal(c.planReparto(s,{}).gastado,83300);
});
caso("genérico o con el importe de la nómina: aunque se repita, sigue excluido",()=>{
  const gen=(id,d)=>fila(id,"bancob",d,-700,"Transferencia recibida","ingreso");
  assert.equal(usado(estado([gen("t1","2026-09-03"),gen("t2","2026-10-03"),NOMINA,...COMPRAS,gen("t3","2026-11-03")])),833);
  const mov=(id,d)=>fila(id,"bancob",d,-1400,"JUAN EJEMPLO","ingreso");
  assert.equal(usado(estado([mov("m1","2026-09-02"),mov("m2","2026-10-02"),NOMINA,...COMPRAS,mov("m3","2026-11-02")])),833,"la nómina pasada a otro banco");
});
caso("tope: un recurrente mayor que el gasto deja lo usado a 0 y libre en el límite",()=>{
  const big=fila("alq","bancob","2026-11-03",-1500,ALQ,"ingreso");
  const b=c.dashboardBudgetStats(estado([NOMINA,...COMPRAS,big],[FLUJO]));
  assert.equal(b.against,0);
  assert.equal(b.remaining,650,"no 1.317");
});
console.log("ciclo-ingreso-recurrente: "+n+" pruebas OK");
