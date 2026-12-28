import assert from "node:assert/strict";
import fs from "node:fs";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replaceAll("\r\n","\n");
const js=JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n");

/* CORREGIR EL SALDO NO BAJA EL GASTO MEDIO (26/12/2026). Al corregir el pendiente de una deuda sin interés ni plazo,
   la cuenta pasa a empezar hoy y la cuota se borraba de los meses cerrados: el gasto medio (y la meta del colchón)
   bajaba solo. Importes inventados; reloj fijo el 15/11/2026. */
const AHORA=Date.parse("2026-11-15T11:00:00Z"),NOV=2026*12+10;
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>js));
c.Date=class extends Date{constructor(...a){super(...(a.length?a:[AHORA]));}static now(){return AHORA;}};
const plain=x=>JSON.parse(JSON.stringify(x));
const deuda=x=>({id:"d",name:"Deuda inventada",value:9000,original:12000,monthly:200,day:1,asOf:NOV-8,account:"sabadell",...x});
const fecha=(k,dia=9)=>new Date(Date.UTC(Math.floor(k/12),k%12,dia,12)).toISOString();
const compras=[1,2,3,4,5,6,7].map(k=>({id:"g"+k,date:fecha(NOV-k,k===7?1:9),amount:600,category:"super",merchant:"Compra",ent:"sabadell",source:"manual"}));
const pago=(k,x)=>({id:"p"+k,date:fecha(NOV-k,3),amount:200,category:"deudas",debtId:"d",merchant:"Cuota",ent:"sabadell",source:"ob:sabadell",status:"BOOK",...x});
const medio=(d,pagos=[],x={})=>{ const r=c.gastoRealMedio({debts:[d],expenses:compras.concat(pagos),fixed:[],accounts:[],settings:{expenseBanks:["sabadell"]},deleted:[],...x},AHORA);
  return {mes:r.mes,cuotas:plain(r.meses.map(f=>f.cuotas/100))}; };
const edita=(d,x)=>{ const r=c.debtEditResult(d,{...plain(c.debtEditDraft(d)),...x}); assert.equal(r.error,undefined); return r.item; };
let total=0,fallos=0;
function test(name,fn){ try{ fn();total++;console.log("✓ "+name); }catch(e){ fallos++;console.log("✗ "+name+"\n  "+String(e.message).slice(0,300)); } }

test("sin tipo, al 0 % o con capital propio: 600 de compras y 200 de cuota siguen siendo 800",()=>{
  for(const x of [{},{apr:null},{apr:0},{apr:"0"},{amort:150}]){
    const d=deuda(x),n=edita(d,{balance:"7000"});
    assert.deepEqual(medio(d),{mes:800,cuotas:[200,200,200,200,200,200]});
    assert.deepEqual(medio(n),medio(d),JSON.stringify(x));
    assert.equal(c.debtBalance(n),7000);assert.equal(n.asOf,NOV);
    // Y al corregirlo otra vez.
    assert.deepEqual(medio(edita(n,{balance:"6500"})),medio(d));
  }
});
test("dada de alta hace tres meses, no cuenta antes",()=>assert.deepEqual(medio(edita(deuda({asOf:NOV-3}),{balance:"7000"})).cuotas,[200,200,200,0,0,0]));
test("reabrir una a cero no la hace pagada en medio",()=>{
  for(const x of [{},{cuotaDesde:NOV-20}]){ const n=edita(deuda({value:0,...x}),{balance:"5000"});
    assert.ok(!("cuotaDesde" in n));assert.deepEqual(medio(n).cuotas,[0,0,0,0,0,0]);
    // Lo pagado antes de cerrarla sí se sabe; los meses de en medio, no.
    assert.deepEqual(medio(n,[pago(5),pago(6)]).cuotas,[0,0,0,0,200,200]); }
});
test("un ancla que aún no ha llegado se queda como estaba",()=>{
  const n=edita(deuda({asOf:NOV+2}),{balance:"7000"});assert.equal(n.asOf,NOV);assert.ok(!("cuotaDesde" in n));
});
{
  // Corregida con una versión anterior: el ancla es de hoy y no se guardó desde cuándo se pagaba.
  const vieja=deuda({asOf:NOV,value:7000});
  test("corregida antes de existir el campo: vuelven los meses con su pago enlazado, y solo esos",()=>{
    assert.deepEqual(medio(vieja,[1,2,3,4,5,6].map(k=>pago(k))),{mes:800,cuotas:[200,200,200,200,200,200]});
    assert.deepEqual(medio(vieja,[pago(1),pago(4)]).cuotas,[200,0,0,200,0,0]);
    assert.deepEqual(medio(vieja).cuotas,[0,0,0,0,0,0],"sin rastro, como hoy");
  });
  test("nunca cuenta más que la cuota ni más que lo pagado",()=>{
    assert.deepEqual(medio(vieja,[pago(1,{amount:1500}),pago(2,{amount:80}),pago(3,{amount:120}),pago(3,{id:"b",amount:80})]).cuotas,[200,80,200,0,0,0]);
  });
  test("lo que no prueba un pago no cuenta",()=>{
    for(const x of [{debtId:"otra"},{category:"otros"},{possibleDup:true},{amount:-200},{status:"PDNG"}]) assert.deepEqual(medio(vieja,[pago(1,x)]).cuotas,[0,0,0,0,0,0],JSON.stringify(x));
    const p=pago(1);assert.deepEqual(medio(vieja,[p],{deleted:[c.expenseDeletionKey(p)]}).cuotas,[0,0,0,0,0,0],"borrado");
  });
  test("con plazo o ya pagada, como siempre",()=>{
    const ps=[1,2,3].map(k=>pago(k));
    for(const x of [{months:24,day:20},{value:0}]) assert.deepEqual(medio(deuda({asOf:NOV,...x}),ps),medio(deuda({asOf:NOV,...x})),JSON.stringify(x));
  });
}
test("cerrada sigue a 0 al editarla, con interés o sin él, y sus meses no cambian",()=>{
  for(const x of [{apr:5,saldoBanco:true},{apr:5,cuotaDesde:NOV-14},{}]) for(const k of ["settledAt","archivedAt"]){
    const d=deuda({value:0,[k]:"2026-10-20T10:00:00.000Z",...x}),ps=[pago(1),pago(5),pago(6)],r=c.debtEditResult(d,{...plain(c.debtEditDraft(d)),day:"9"}),n=r.item||d;
    assert.equal(c.debtBalance(n),0);assert.equal(n.cuotaDesde,d.cuotaDesde);assert.deepEqual(medio(n,ps),medio(d,ps));assert.deepEqual(medio(n,ps).cuotas,[0,0,0,0,0,0]);
  }
});
test("dos móviles: el saldo corregido viaja con su «desde cuándo», y el otro no lo separa",()=>{
  const d=deuda(),n=edita(d,{balance:"7000"}),otro={...d,name:"Otro nombre"};
  for(const [l,r] of [[n,otro],[otro,n]]) for(const nuevo of [true,false]){
    const m=c.mergePlanThreeWay([d],[l],[r],"debts",[],nuevo).rows[0];
    assert.equal(m.name,"Otro nombre");assert.equal(c.debtBalance(m),7000);assert.deepEqual(medio(m),medio(d));
  }
});
console.log("deuda-medio-corregir: "+total+" bien, "+fallos+" mal");
if(fallos) process.exit(1);
