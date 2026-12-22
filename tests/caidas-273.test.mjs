// LAS DOS CAÍDAS DE LA 4.26.272 (QA con datos reales, 1/12/2026), con datos sintéticos.
// Aquí la del motor: Gastos → Filtros → «Todo» con una deuda que tiene «Restar del presupuesto».
// La de Apuntar (+) es de medida en pantalla y la vigila e2e/caidas-273.spec.mjs.
import assert from "node:assert/strict";
import {cargarMotor,base,mov,NOV} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
const deuda=extra=>Object.assign({id:"d1",name:"Préstamo sintético",value:12000,monthly:260,months:40,day:5,asOf:NOV-6,account:"sabadell"},extra||{});
// Saldada y archivada, pero con el interruptor que se quedó guardado: la forma del dato real.
const archivada=deuda({id:"d0",value:0,restarPres:true,settledAt:"2026-08-05",archivedAt:"2026-08-10"});
const TODO={startMs:-Infinity,todayEndMs:Infinity,cycle:null};
let fallos=0;
const caso=(nombre,fn)=>{ try{ fn(); console.log("  ✓ "+nombre); }catch(e){ fallos++; console.error("  ✗ "+nombre+"\n    "+(e&&e.message)); } };

caso("«Todo» (ventana desde −Infinity) con una deuda archivada que restaba no tumba la cifra de Gastos",()=>{
  const s=base({debts:[archivada]});
  const bs=c.monthBudgetStats(s,null,null,null,TODO);
  assert.ok(Number.isFinite(bs.spent),"lo gastado sale como número");
  assert.equal(bs.reserved||0,0,"una ventana sin principio no reserva cuotas");
});

caso("«Todo» con una deuda VIVA que resta tampoco cae: sin principio no hay periodo del que reservar",()=>{
  const s=base({debts:[deuda({restarPres:true})]});
  const r=c.reservaDeudasParaPresupuesto(s,-Infinity,null,null);
  assert.equal(r.euros,0);
  assert.doesNotThrow(()=>c.monthBudgetStats(s,null,null,null,TODO));
});

/* Aquí se miraba el campo `sinContar`, que ya no existe: la cuota cobrada y sin enlazar la deja fuera siempre
   `monthBudgetStats`, reste o no la deuda. Lo que guardaba se comprueba ahora en la cifra. */
caso("En «Todo», la cuota cobrada y sin enlazar no es gasto, reste o no del presupuesto",()=>{
  const cuota=mov("q1",5,260,{merchant:"Préstamo sintético",source:"ob"});
  const gastado=(debts,extra)=>{ const s=base({debts}); return c.monthBudgetStats(Object.assign({},s,{expenses:s.expenses.concat(extra)}),null,null,null,TODO).spent; };
  assert.equal(gastado([],[cuota]),gastado([],[])+260,"sin la deuda, ese cargo sí es gasto");
  [true,false].forEach(restarPres=>assert.equal(gastado([deuda({restarPres})],[cuota]),gastado([deuda({restarPres})],[]),"restarPres "+restarPres));
});

if(fallos){ console.error(fallos+" fallo(s)"); process.exit(1); }
console.log("caidas-273 OK");
