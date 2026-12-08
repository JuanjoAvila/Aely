import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {createLogicSandbox,extractPureLogicSource} from "../scripts/load-pure-logic.mjs";

/* El coche del 08/12 (entrada 15.000, 48 × 134,97, pago final 23.636, TAE 10,41 %). Modelo nominal lineal:
   lo financiado es 48 × 134,97 + 23.636 = 30.114,56; con 33 pagadas quedan 15 y 25.660,55. */
const option=n=>{const i=process.argv.indexOf(n);return i<0?null:process.argv[i+1];};
const source=extractPureLogicSource(fs.readFileSync(option("--html")||"public/index.html","utf8"));
const time=Date.parse("2026-10-14T12:00:00Z");
class Clock extends Date{constructor(...a){super(...(a.length?a:[time]));}static now(){return time;}}
const c=createLogicSandbox({Date:Clock});vm.runInNewContext(source,c);
const now=2026*12+9,cents=x=>Math.round(x*100);
const coche={id:"coche",name:"Coche",value:30114.56,original:30114.56,monthly:134.97,amort:134.97,months:48,balloon:23636,downPayment:15000,apr:10.41,day:15,asOf:now-33,startMonth:now-33};

// Alta bien metida: cuotas 33 de 48, fin al plazo, sin fechas de 2049.
assert.equal(c.debtPaidCount(coche),33);
assert.equal(cents(c.debtBalance(coche)),2566055);
assert.deepEqual(JSON.parse(JSON.stringify(c.debtLeftInfo(coche))),{n:15,tot:48});
assert.equal(c.debtBalloonIn(coche,Math.floor((now+14)/12),(now+14)%12+1),23636,"El pago final cae en la cuota 48");

// El precio total a plazos (con la entrada) se reconoce y se propone lo financiado.
assert.equal(c.debtPareceTotalPlazos(45114.42,134.97,48,23636,15000),30114.56);
assert.equal(c.debtPareceTotalPlazos(45500,134.97,48,23636,15000),30114.56,"±1 %");
assert.equal(c.debtPareceTotalPlazos(30114.56,134.97,48,23636,15000),null);
assert.equal(c.debtPareceTotalPlazos(45114.42,134.97,48,23636,0),null,"Sin entrada no aplica");

// En EDITAR: deuda sin plazo (335 cuotas) con pendiente 22.780 y plazo 15 → propone 25.660,55.
const suelta={id:"suelta",name:"Coche",value:45114.42,original:45114.42,monthly:134.97,balloon:23636,downPayment:15000,apr:10.41,day:15,asOf:now-33};
const form=x=>({...c.debtEditDraft(suelta),...x});
let r=c.debtEditResult(suelta,form({balance:"22780",months:"15"}));
assert.equal(r.error,"db_err_term_quota");
assert.equal(r.range.fit,25660.55);assert.equal(r.range.n,15);
r=c.debtEditResult(suelta,form({balance:"25660,55",months:"15"}));
assert.equal(r.error,undefined,"El valor propuesto se guarda");
assert.equal(c.debtLeft(r.item),15);assert.equal(cents(c.debtBalance(r.item)),2566055);
// Con pago final y sin plazo no se guarda un calendario: el pago final no caería nunca.
assert.equal(c.debtEditResult(coche,{...c.debtEditDraft(coche),months:""}).error,"db_err_globo_plazo");
assert.equal(c.debtEditResult(suelta,form({balance:"25000"})).error,"db_err_globo_plazo");

// Cuota que no cubre los intereses y sin plazo: ninguna fecha de fin inventada.
assert.equal(c.debtLeftInfo({id:"x",value:35000,monthly:134.97,apr:10.41,day:15,asOf:now}),null);
assert.ok(c.debtLeftInfo({id:"y",value:3000,monthly:134.97,apr:10.41,day:15,asOf:now}),"La que sí los cubre conserva su estimación");
console.log("deuda-globo OK");
