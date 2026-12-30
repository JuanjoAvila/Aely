import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import {cargarMotor} from "./helpers/plan-reparto-fixture.mjs";
const motor=clock=>{const c=cargarMotor(null,Date.parse(clock)); vm.runInNewContext(fs.readFileSync(new URL("../src/modules/14-v4-screens.js",import.meta.url),"utf8"),c); return c;};
const cases=[
 ["2026-12-30T12:00:00Z",2027,1,1,2],
 ["2026-12-31T12:00:00Z",2027,1,1,1],
 ["2027-01-01T12:00:00Z",2027,1,1,0],
 ["2027-03-27T23:30:00Z",2027,3,29,1],
 ["2026-10-24T23:30:00Z",2026,10,26,1],
 ["2027-01-02T12:00:00Z",2026,12,30,-3]
];
for(const [clock,y,m,day,expected] of cases){
 const c=motor(clock);
 assert.equal(c.planDiasHasta({day},y,m),expected,clock);
}
const c=motor("2026-12-30T12:00:00Z");
const pack={pendingBills:[{id:"a",day:1},{id:"b",day:5},{id:"c",day:6}],paidBills:[]};
assert.equal(c.planRecibosVista(pack,{confirmed:{}},0,{}, {},2027,1).week,2);
assert.equal(c.planDiasHasta({day:30,dayMes:12},2027,1),0);
console.log("Días de calendario: 8/8");
