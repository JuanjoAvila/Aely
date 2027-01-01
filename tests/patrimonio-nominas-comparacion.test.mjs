import assert from "node:assert/strict";
import fs from "node:fs";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const c=loadPureLogic(fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8"));
const dt=d=>new Date(d+"T12:00:00Z"), iso=d=>d.toISOString().slice(0,10), add=(d,n)=>iso(new Date(dt(d).getTime()+n*86400000));
const lastWork=(y,m)=>{const d=new Date(Date.UTC(y,m,0,12));while([0,6].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()-1);return iso(d)};
const dates=(a,b)=>{const out=[];for(let d=a;d<=b;d=add(d,1))out.push(d);return out;};
// Dos años de recibos inventados; se observa diariamente un tramo de 14 meses.
// Una paga extra tiene valor real, pero no es un segundo ciclo ordinario.
const pay=[];for(let y=2025;y<=2027;y++)for(let m=1;m<=12;m++)pay.push(lastWork(y,m));
const advancedAt=pay.indexOf(lastWork(2026,6));pay[advancedAt]=add(pay[advancedAt],-6);
const extra="2026-07-14";
const first="2025-01-01", last="2027-02-28";
const allDays=dates(first,last);
const snapshots=allDays.map((day,i)=>({day,value:18000-13*i+pay.filter(x=>x<=day).length*1375+(extra<=day?525:0)}));
let compared=0, adjusted=0;
for(const today of dates("2026-01-01","2027-02-28")){
  const serie=snapshots.filter(p=>p.day<=today);serie.payrollDays=pay.filter(d=>d<=today);
  for(const [id,n] of [["1m",1],["3m",3],["6m",6]]){
    const range=c.netWorthRanges(serie,today).find(r=>r.id===id);
    assert.ok(range,id+" disponible "+today);
    const start=range.points[0].day;
    const count=pay.filter(d=>d>start&&d<=today).length;
    assert.equal(count,n,id+" "+today+" solo tiene "+count+" ciclos, desde "+start);
    const cmp=c.netWorthCompare(serie,id,today,0);
    assert.equal(cmp.delta,range.points.at(-1).value-range.points[0].value,id+" usa los extremos pintados "+today);
    assert.equal(cmp.months,n);
    assert.equal(cmp.days,Math.round((dt(today)-dt(start))/86400000));
    if(start!==c.netWorthMonthsBack(today,n)){
      adjusted++;
      const row=c.netWorthInfoRows(serie,{format:ms=>new Date(ms).toISOString().slice(0,10)},id).at(-1);
      assert.ok(row.v.includes(start),"info explains exact adjusted starting day");
    }
    compared++;
  }
  const year=c.netWorthRanges(serie,today).find(r=>r.id==="1y");
  assert.equal(year.points[0].day,c.netWorthMonthsBack(today,12),"1Y preserves calendar");
  assert.equal(c.netWorthCompare(serie,"1y",today,0).delta,year.points.at(-1).value-year.points[0].value);
  const whole=c.netWorthRanges(serie,today).find(r=>r.id==="all");
  assert.equal(whole.points[0].day,first,"Todo no cambia");
  assert.equal(c.netWorthCompare(serie,"all",today,0).delta,serie.at(-1).value-serie[0].value,"Todo no cambia");
  const noKnown=serie.slice();
  assert.equal(c.netWorthRanges(noKnown,today).find(r=>r.id==="1m").points[0].day,c.netWorthMonthsBack(today,1),"sin nómina conocida conserva calendario");
}
assert.ok(adjusted>0,"la prueba debe cubrir cambios reales de frontera");
console.log("Comparación: "+compared+" ventanas / "+adjusted+" ajustadas; Todo y saldo intactos");

// Integración con la serie real: historial de movimientos de una cuenta
// inventada, dos años de nóminas ordinarias y cobros que NO reinician ciclo.
const asOf="2026-12-30";
const fixtureEntry=(id,day,amount,extra={})=>({id,date:day+"T12:00:00Z",amount,ent:"sabadell",merchant:"Nómina Laboratorio Ficticio SL",category:"ingreso",...extra});
const rows=pay.filter(d=>d<=asOf).map((d,i)=>fixtureEntry("pay-"+i,d,-1375));
const bankState={
 accounts:[{id:"synthetic-a",ent:"sabadell",name:"Cuenta inventada",value:19000,role:"fijos",bankIban:"synthetic-account"}],
 investments:[],assets:[],debts:[],accountBalanceHistory:{},flows:[{id:"synthetic-salary",kind:"income",name:"Nómina Laboratorio Ficticio SL",when:"last",to:"sabadell",amount:1375}],
 expenses:[fixtureEntry("coverage","2025-01-01",0,{merchant:"Inicio sintético"})].concat(rows,[
  fixtureEntry("extra",extra,-525,{merchant:"Paga extra Laboratorio Ficticio SL"}),
  fixtureEntry("dup","2026-12-05",-1375,{possibleDup:true}),
  fixtureEntry("pend","2026-12-08",-1375,{obPending:true,status:"PDNG"}),
  fixtureEntry("future","2027-01-15",-1375),
  fixtureEntry("bizum","2026-12-10",-475,{merchant:"Bizum inventado",category:"bizum"}),
  fixtureEntry("other-bank","2026-12-12",-1375,{ent:"una-entidad-inventada"}),
 ]),
};
const opts={today:asOf,liquid:19000,invested:0,debtTotal:0};
const before=JSON.stringify(bankState);
const actual=c.netWorthSeries(bankState,opts);
assert.equal(JSON.stringify(bankState),before,"solo lectura del estado");
assert.equal(actual.at(-1).value,19000,"no se recalcula patrimonio actual");
assert.ok(actual.payrollDays.length>10,"la serie debe llevar fechas acreditadas");
assert.ok(actual.payrollDays.includes(pay[advancedAt]),"incluye el cobro adelantado por su día real");
assert.ok(!actual.payrollDays.includes(extra),"extra es patrimonio real pero no un ciclo adicional");
for(const d of ["2026-12-05","2026-12-08","2027-01-15","2026-12-10","2026-12-12"])assert.ok(!actual.payrollDays.includes(d),"no acredita nómina: "+d);
for(const [id,n] of [["1m",1],["3m",3],["6m",6]]){
 const range=c.netWorthRanges(actual,asOf).find(r=>r.id===id);
 assert.ok(range);
 assert.equal(actual.payrollDays.filter(d=>d>range.points[0].day&&d<=asOf).length,n);
 assert.equal(c.netWorthCompare(actual,id,asOf,0).delta,Math.round((range.points.at(-1).value-range.points[0].value)*100)/100);
}
assert.equal(c.netWorthRanges(actual,asOf).find(r=>r.id==="all").points.length,actual.length);
// Dos pagos ordinarios cercanos del mismo ciclo no dividen la fecha de
// inicio en mitad de ellos: se compara un ciclo completo anterior.
const doble=dates("2026-01-01","2026-03-30").map((day,i)=>({day,value:20000+i}));
doble.payrollDays=["2026-01-29","2026-02-25","2026-02-28"];
const rd=c.netWorthRanges(doble,"2026-03-30").find(r=>r.id==="1m");
assert.equal(rd.points[0].day,"2026-02-24","la frontera no parte dos cobros del mismo ciclo");
assert.equal(c.netWorthCompare(doble,"1m","2026-03-30",0).delta,rd.points.at(-1).value-rd.points[0].value);
const desconocida=doble.slice();desconocida.payrollDays=["2026-01-29"];
assert.equal(c.netWorthRanges(desconocida,"2026-03-30").find(r=>r.id==="1m").points[0].day,"2026-02-28","historial insuficiente conserva comparación anterior");
console.log("Serie real: nómina adelantada, paga extra, dos cobros cercanos, pendientes y duplicados controlados");
