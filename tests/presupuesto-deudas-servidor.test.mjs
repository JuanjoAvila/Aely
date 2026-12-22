// El widget (servidor) tiene que restar de su presupuesto lo MISMO que Inicio cuando una deuda tiene el
// interruptor «Restar del presupuesto». Se cargan las dos implementaciones (cliente real con el reloj del
// 21/11/2026 y `_shared/presupuesto.ts` pasado por esbuild) y se exige el mismo número, al céntimo.
// Cifras inventadas. TZ=Europe/Madrid y TZ=UTC.
import assert from "node:assert/strict";
import fs from "node:fs";
import { transformSync } from "esbuild";
import {cargarMotor,AHORA,base,NOV,mov,dia,escenariosApagado} from "./helpers/plan-reparto-fixture.mjs";

const src=fs.readFileSync(new URL("../supabase/functions/_shared/presupuesto.ts",import.meta.url),"utf8");
const js=transformSync(src,{loader:"ts",format:"esm"}).code;
const srv=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
// El servidor usa Date.now() por defecto: se fija al mismo reloj que el cliente (sin esto, el test dependía del día real: el 25/11 la cuota del día 25 ya estaba pagada y daba 0 frente a 600,03).
Date.now=()=>AHORA;
const c=cargarMotor();
const deuda=extra=>Object.assign({id:"d1",name:"Préstamo sintético",value:12000,monthly:260,months:40,day:5,asOf:NOV-6,account:"sabadell",restarPres:true},extra||{});
const reciboAna=(extra)=>Object.assign({id:"r2",name:"Fibra sintética",amount:50,bankAmount:90,day:12,freq:"mes",account:"sabadell",
  reparto:[{id:"p1",n:"Ana",via:"debt",debtId:"d1",amt:40}]},extra||{});
const inicioMes=srv.inicioDeMesMs(AHORA);
let n=0;
function igual(nombre,s,desde){
  const cli=c.monthBudgetStats(s,undefined),ini=desde!=null?desde:cli.periodStart;
  const sv=srv.statsDelMes([],s,ini);
  assert.equal(sv.reserved,cli.reserved,nombre+": reservado");
  assert.equal(sv.budget,cli.budget,nombre+": presupuesto");
  n++;
}
const casos={
  "una deuda sin descuento":base({debts:[deuda({monthly:260})]}),
  "con descuento de un recibo compartido":base({debts:[deuda()],fixed:[reciboAna()]}),
  "descuento que no cuadra al céntimo: no se reparte":base({debts:[deuda()],fixed:[reciboAna({amount:51})]}),
  "recibo pausado ese mes":base({debts:[deuda()],fixed:[reciboAna({pausedFrom:NOV,pausedUntil:NOV+2})]}),
  "recibo solo este mes distinto":base({debts:[deuda()],fixed:[reciboAna({soloMes:{[2026*12+11]:{amt:60,reparto:[{id:"p1",n:"Ana",via:"debt",debtId:"d1",amt:30}]}}})]}),
  "dos deudas y una apagada":base({debts:[deuda(),deuda({id:"d2",monthly:100,day:20,restarPres:false}),deuda({id:"d3",monthly:75.5,day:9})]}),
  "deuda con interés: no se descuenta":base({debts:[deuda({apr:3})],fixed:[reciboAna()]}),
  "deuda acabada":base({debts:[deuda({months:6,asOf:NOV-12})]}),
  "última cuota con ajuste":base({debts:[deuda({monthly:600.03,value:7200.36,months:12,asOf:NOV-11,day:25})]}),
  "compra a plazos que empieza el mes que viene":base({debts:[deuda({asOf:NOV+1,months:12,value:1200,monthly:100})]}),
  "con reservas de metas":base({debts:[deuda()],reservaLog:[{id:"x",goalId:"g1",amount:150,date:dia(4)}]}),
  "interruptor apagado":base({debts:[deuda({restarPres:false}),deuda({id:"d2",restarPres:undefined})],fixed:[reciboAna()]}),
};
for(const [nombre,s] of Object.entries(casos)) igual(nombre,s);
// Mi ciclo: del 14/11 al 14/12; la cuota del 5 de diciembre y su descuento caen dentro.
{
  const s=base({debts:[deuda()],fixed:[reciboAna()],settings:{expenseBanks:["sabadell"],budgetCycle:true},
    expenses:[mov("n1",14,-3000,{merchant:"Nómina Empresa SL"}),mov("gh",16,30,{category:"super"})]});
  const cli=c.monthBudgetStats(s);
  assert.equal(cli.cycle,true);assert.equal(cli.reserved,300);
  const sv=srv.statsDelMes([],s,cli.periodStart);
  assert.equal(sv.reserved,300,"ciclo: reservado");assert.equal(sv.budget,600,"ciclo: presupuesto");n++;
}
/* H4 (22/12/2026): el ciclo del 14/10 al 14/11 mirado desde noviembre, con la primera cuota en noviembre. La lista de la app
   (`previas`) hace que el servidor diga lo mismo, también si un cargo pagó la de octubre antes de reanclar. */
{
  const T=Date.parse("2026-11-10T11:00:00Z"),h=cargarMotor(null,T),antes=Date.now; Date.now=()=>T;
  const f=(id,date,amount,extra)=>mov(id,1,amount,Object.assign({date:date+"T10:00:00.000Z",source:"ob",extId:"x-"+id},extra));
  const gastos=[f("n0","2026-10-14",-3000,{merchant:"Nómina Empresa SL"}),f("gh","2026-10-16",30,{category:"super"})];
  const pago=f("q1","2026-10-20",260,{category:"deudas",debtId:"d1",merchant:"PRESTAMO SINTETICO"});
  const de=(d,extra)=>base({debts:[deuda(Object.assign({asOf:NOV,day:20,months:12,value:3120},d))],settings:{expenseBanks:["sabadell"],budgetCycle:true},expenses:gastos.concat(extra||[])});
  const lado=(s)=>{ const cli=h.monthBudgetStats(s); assert.equal(cli.cycle,true);
    s.widgetPeriod=h.widgetPeriodOf(cli,"a",h.widgetScopeOf(s,cli,"a","sabadell")); return [cli.reserved,srv.statsDelMes([],s,cli.periodStart).reserved,Array.from(s.widgetPeriod.previas).join()]; };
  assert.deepEqual(lado(de()),[0,0,""],"la de octubre no se debe");n++;
  assert.deepEqual(lado(de({},[pago])),[260,260,"d1|"+(NOV-1)],"pero si un cargo la pagó, cuenta en los dos");n++;
  assert.deepEqual(lado(de({day:12})),[260,260,""],"la primera cae en este ciclo");n++;
  assert.deepEqual(lado(de({asOf:NOV-3})),[260,260,""],"ya empezada");n++;
  assert.deepEqual(lado(de({months:null})),[260,260,""],"sin plazo");n++;
  assert.equal(h.widgetPeriodOf(h.monthBudgetStats(base()),"","x").previas,undefined,"el mes natural no lleva lista");n++;
  Date.now=antes;
}
// Apagado: el servidor devuelve lo de siempre (solo reservas de metas) y el oráculo del cliente coincide.
for(const s of escenariosApagado()){
  if((s.settings||{}).budgetCycle) continue;
  const sv=srv.statsDelMes([],s,inicioMes);
  assert.equal(sv.reserved,srv.reservadoDesde(s,inicioMes),"sin interruptor, reservado = reservaLog");
  assert.equal(srv.reservadoDeudas(s,inicioMes,AHORA),0);n++;
}
assert.equal(srv.reservadoDeudas(base({debts:[deuda()]}),inicioMes,AHORA),260);
console.log("presupuesto-deudas-servidor: "+n+" escenarios iguales en cliente y servidor");
