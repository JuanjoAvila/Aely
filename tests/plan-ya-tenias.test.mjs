import assert from "node:assert/strict";
import {cargarMotor,base,mov} from "./helpers/plan-reparto-fixture.mjs";
const now=Date.parse("2026-11-21T11:00:00Z"), c=cargarMotor(null,now);
const a={id:"sb",ent:"sabadell",role:"fijos",value:1883.42,balSaldo:1883.42,bankIban:"synthetic-1",anclaReglas:{r:240,v:1883.42,t:"2026-11-21T10:00:00Z"}};
const txn=(id,d,amount,extra={})=>mov(id,d,amount,{source:"ob",status:"BOOK",obAcc:"synthetic-1",extId:id,...extra});
const n=txn("nom",3,-1950,{merchant:"Nómina prueba"}), gasto=txn("g",5,175.25), abono=txn("ab",6,-28.31,{merchant:"Abono prueba"});
const s=base({accounts:[a],expenses:[n,gasto,abono],bankTx:[]});
const r=c.planReparto(s,{nowMs:now});
assert.equal(r.yaTenias,8036); // 1883,42 - (1950 - 175,25 + 28,31)
assert.equal(r.yaTenias+195000-17525+2831,188342);
assert.equal(r.libreCon,r.libre+r.yaTenias);
assert.equal(r.libreSiGastasCon,r.libreSiGastas+r.yaTenias);
const z=(ext)=>c.planReparto({...s,...ext},{nowMs:now});
assert.equal(z({accounts:[{...a,anclaReglas:null}]}).yaTenias,null);
assert.equal(z({accounts:[{...a,anclaReglas:{...a.anclaReglas,t:"2026-10-25T10:00:00Z"}}]}).yaTenias,null);
assert.equal(z({accounts:[{...a,value:1900}]}).yaTenias,null);
assert.equal(z({accounts:[{...a,role:"ahorro"}]}).yaTenias,null);
assert.equal(z({accounts:[{...a,name:"Conjunta"}]}).yaTenias,null);
assert.equal(z({expenses:[gasto,abono]}).yaTenias,null);
assert.equal(z({expenses:[n,gasto,abono,txn("p",7,94,{status:"PDNG"}),txn("dup",7,37,{possibleDup:true}),gasto]}).yaTenias,r.yaTenias);
assert.equal(z({accounts:[a,{id:"otro",ent:"bbva",role:"ahorro",value:400}],expenses:[n,gasto,abono,txn("otra",7,-400,{ent:"bbva",obAcc:"other",merchant:"Nómina otra empresa"})]}).yaTenias,null);
assert.equal(z({accounts:[a,{id:"otro",ent:"bbva",role:"ahorro",value:400}],expenses:[n,gasto,abono,txn("otra",7,987,{ent:"bbva",obAcc:"other"})]}).yaTenias,r.yaTenias);
for(const k of ["entra","libre","falta","st","total","libreSiGastas","trozos"]) assert.equal(JSON.stringify(r[k]),JSON.stringify(z({accounts:[{...a,anclaReglas:null}]} )[k]),k);
console.log("Plan: cuadre de saldo previo, 12 controles, motor anterior intacto");
const fixed={id:"r",name:"Recibo prueba",amount:27.01,day:25,freq:"mes",account:"sabadell"};
const anterior=z({fixed:[fixed]});
assert.equal(anterior.yaTenias,r.yaTenias);
assert.equal(anterior.pendienteAnterior,2701);
assert.equal(anterior.libreCon,anterior.libre+anterior.yaTenias-2701);
const pagado=txn("oct",25,27.01,{date:"2026-10-25T10:00:00Z",merchant:"Recibo prueba",reciboId:"r"});
assert.equal(z({fixed:[fixed],expenses:[n,gasto,abono,pagado]}).pendienteAnterior,0,"el anterior cobrado no se resta");
assert.equal(z({accounts:[{...a,saldoLeidoAt:"2026-11-21T10:30:00Z"}]}).yaTenias,null,"la correccion manual posterior no es una lectura");
assert.equal(z({accounts:[a,{...a,id:"otra",bankIban:"synthetic-2"}],expenses:[{...n,obAcc:null},gasto,abono]}).yaTenias,null,"nomina sin cuenta con dos posibles");
assert.equal(z({accounts:[a,{...a,id:"otra",bankIban:"synthetic-2"}],expenses:[n,gasto,abono,txn("otra",7,999,{obAcc:"synthetic-2"})]}).yaTenias,r.yaTenias,"dos cuentas pero una identificada");
assert.equal(z({expenses:[n,gasto,abono,{...gasto,amount:176}]}).yaTenias,null,"duplicado contradictorio: no se inventa");
console.log("Ocho controles adicionales: anterior pendiente o cobrado, lectura e identidad");

for(const when of ["last","first"]){
 const zc=z({flows:[{id:"nomina",kind:"income",name:"Nomina prueba",amount:1950,to:"sabadell",when}]});
 assert.equal(zc.yaTenias,r.yaTenias,when);
}

// 242: la hora del extracto no es la hora ficticia de sus filas de hoy.
for(const hora of ["07:30:00","11:00:00","17:00:00"]){
 const t=`2026-11-21T${hora}Z`,now=Date.parse(t)+300000,m=cargarMotor(null,now);
 for(const tipo of ["abono","cargo","nomina"]){
  const mov={id:"hoy",ent:"sabadell",source:"ob",status:"BOOK",obAcc:"synthetic-1",extId:"hoy",date:"2026-11-21T11:00:00Z",amount:tipo==="cargo"?40:tipo==="abono"?-200:-1950,merchant:tipo==="nomina"?"Nomina prueba":"Otro movimiento",category:tipo==="cargo"?"super":"ingreso"};
  const rows=tipo==="nomina"?[mov,gasto,abono]:[n,gasto,abono,mov];
  const neto=rows.reduce((v,e)=>v-Math.round(e.amount*100),0),saldo=(8036+neto)/100;
  const a1={...a,value:saldo,balSaldo:saldo,anclaReglas:{r:240,v:saldo,t}};
  const out=m.planReparto({...s,accounts:[a1],expenses:rows},{nowMs:now});
  assert.equal(out.yaTenias,8036,hora+" "+tipo);assert.equal(out.yaTenias+neto,Math.round(saldo*100));
 }
 const antes={...n,source:"ob",date:"2026-11-21T06:00:00Z"},despues={...gasto,source:"manual",date:"2026-11-21T20:00:00Z"};
 const neto=195000, saldo=(8036+neto)/100, a1={...a,value:saldo,balSaldo:saldo,anclaReglas:{r:240,v:saldo,t}};
 const out=m.planReparto({...s,accounts:[a1],expenses:[antes,despues]},{nowMs:now});
 assert.equal(out.yaTenias,8036,hora+" hora real futura excluida");
}
console.log("Lecturas 08:30, 12 y 18: abono/cargo/nomina del dia, mas hora real");
