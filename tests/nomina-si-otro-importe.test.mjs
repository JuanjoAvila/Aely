import assert from "node:assert/strict";
import {cargarMotor,base} from "./helpers/plan-reparto-fixture.mjs";
const t=Date.parse("2026-12-30T12:00:00Z"), mut=src=>src.replace('function nominaProxAdopta(s,ahora){','function nominaProxAdopta(s,ahora){return s;').replace(/const foto=r==="si"&&o\?\{[^\n]*:null;/,'const foto=null;');mut.modulo="08-motor-bank.js";
const old=cargarMotor(mut,t), c=cargarMotor(null,t), copy=s=>JSON.parse(JSON.stringify(s));
const e={id:"nom",ent:"sabadell",date:"2026-12-30T10:00:00Z",amount:-1735,merchant:"NOMINA EMPRESA EJEMPLO",obName:"NOMINA EMPRESA EJEMPLO",category:"ingreso",source:"ob",status:"BOOK",obAcc:"fake-1",extId:"fake-x"};
const estado=amount=>base({flows:[{id:"nomina",kind:"income",name:"Nomina",amount,to:"sabadell",day:31}],expenses:[e],accounts:[{id:"s",ent:"sabadell",role:"fijos",value:210,bankIban:"fake-1",balSaldo:210,anclaReglas:{r:240,v:210,t:"2026-12-30T11:00:00Z"}}],settings:{},bankTx:[],_netoUnaCuenta:true,trAnchor:"2026-12",cierreSinDiaria:"2026-12"});
const si=(m,s)=>copy(Object.assign({},s,m.adelantoDice(s,e,"si","nomina",2026*12+12,t)));
let viejo=si(old,estado(1685)), nuevo=c.nominaProxAdopta(viejo,t), f=nuevo.flows[0];
assert.equal(c.flowImporteEn(nuevo,f,2026,12),1685);assert.equal(c.flowImporteEn(nuevo,f,2027,1),1735);
assert.equal(f.amount,1685);assert.deepEqual(copy(nuevo.accounts),copy(viejo.accounts));
assert.equal(c.nominaProxAdopta(nuevo,t),nuevo,"una vez");
const v=c.nominaProxVisible(nuevo,f,t);assert.equal(v.nuevo,1735);assert.equal(v.antes,1685);
assert.equal(c.planChargesMonth(nuevo,1,2027,0).incomePending[0].amount,-1735);
assert.equal(c.pendingWalkEvents(nuevo,2027,1,0).find(x=>x.id===f.id).amt,1735);
const deshecho=c.nominaProxDeshacer(nuevo,v.h,t+1);assert.equal(c.flowImporteEn(deshecho,f,2027,1),1685);assert.equal(c.nominaProxAdopta(deshecho,t+2),deshecho);
const mezcla=Object.assign({},viejo,c.reciboNoUnion(viejo,deshecho));assert.equal(c.flowImporteEn(mezcla,f,2027,1),1685);assert.equal(c.nominaProxAdopta(mezcla,t+3),mezcla);
assert.equal(c.flowImporteEn(Object.assign({},viejo,c.reciboNoUnion(viejo,nuevo)),f,2027,1),1735,"viaja como la respuesta");
const cerca=c.nominaProxAdopta(si(old,estado(1720)),t);assert.equal(c.flowImporteEn(cerca,cerca.flows[0],2027,1),1720,"no pisa correccion cercana");
let manual=nuevo;c.patchFlowById(fn=>{manual=fn(manual);},f.id,{amount:1625});assert.equal(c.flowImporteEn(manual,manual.flows[0],2027,1),1625);assert.equal(c.nominaProxAdopta(manual,t+3),manual);
const nueva=si(c,estado(1685));assert.equal(c.flowImporteEn(nueva,nueva.flows[0],2027,1),1735);
const no=copy(Object.assign({},estado(1685),c.adelantoDice(estado(1685),e,"no","nomina",2026*12+12,t)));assert.equal(c.flowImporteEn(no,no.flows[0],2027,1),1685);
for(const dia of ["2026-12-30","2026-12-31","2027-01-01"]){
 const time=Date.parse(dia+"T12:00:00Z"), cc=cargarMotor(null,time), oo=cargarMotor(mut,time), [y,m,d]=dia.split("-").map(Number);
 const abre=(m,s)=>m.reconcileEarlyIncomeAnchors(m.reconcileTR(copy(s)),y,m,d);
 const cifra=(m,s)=>m.saldoCuentaMostrada(s.accounts[0],m.insumosSaldoGasto(s));
 assert.equal(cifra(cc,abre(cc,nuevo)),cifra(oo,abre(oo,viejo)),dia);
 const lectura=(m,s)=>m.applyBankBalances(abre(m,s),[{aspsp:"Sabadell",ok:true,accountPhases:1,balanceAt:dia+"T11:30:00Z",accounts:[{uid:"fake-1",iban:"fake-1",balanceOk:true,balanceAt:dia+"T11:30:00Z",balances:[{type:"CLBD",amount:210}]}]}]).state;
 assert.equal(cifra(cc,lectura(cc,nuevo)),cifra(oo,lectura(oo,viejo)),dia+" lectura");
}
console.log("Nomina proxima: legado, SI/NO, deshacer, mezcla, edicion, tres fechas y lectura bancaria");
// El limite del legado aceptado: una edicion anterior que difiera mas del 2 % se vuelve a adoptar
// una vez; el registro nuevo deja que deshacer sea persistente y que una edicion posterior gane.
let legadoEditado=si(old,estado(1645));old.patchFlowById(fn=>{legadoEditado=fn(legadoEditado);},"nomina",{amount:1685});
const limite=c.nominaProxAdopta(legadoEditado,t);assert.equal(c.flowImporteEn(limite,limite.flows[0],2027,1),1735);
assert.equal(c.flowImporteEn(c.nominaProxDeshacer(limite,c.nominaProxVisible(limite,limite.flows[0],t).h,t+1),limite.flows[0],2027,1),1685);
const tfeb=Date.parse("2027-01-30T12:00:00Z"), c2=cargarMotor(null,tfeb),e2={...e,id:"nom2",extId:"fake-y",date:"2027-01-30T10:00:00Z",amount:-1815};
const base2={...nuevo,expenses:[...nuevo.expenses,e2],accounts:[{...nuevo.accounts[0],anclaReglas:{r:240,v:210,t:"2027-01-30T11:00:00Z"}}]};
const dos=copy(Object.assign({},base2,c2.adelantoDice(base2,e2,"si","nomina",2027*12+1,tfeb)));
assert.equal(c2.flowImporteEn(dos,dos.flows[0],2027,1),1735);assert.equal(c2.flowImporteEn(dos,dos.flows[0],2027,2),1815);
assert.equal(c2.flowImporteEn(c2.nominaProxDeshacer(dos,v.h,tfeb+1),dos.flows[0],2027,2),1815,"deshacer primero no pisa el ultimo");
console.log("Limite legado y doble respuesta: queda la ultima");
// El cambio se materializa DESPUES del cierre anterior, para que el cliente anterior que reciba
// la nueva ficha no interprete la base reanclada con el importe viejo.
const jan=Date.parse("2027-01-01T12:00:00Z"), cj=cargarMotor(null,jan), oj=cargarMotor(mut,jan);
const j=cj.reconcileEarlyIncomeAnchors(cj.reconcileTR(copy(nuevo)),2027,1,1);
assert.equal(j.flows[0].amount,1735);assert.equal(cj.flowImporteEn(j,j.flows[0],2026,12),1685);
assert.equal(cj.saldoCuentaMostrada(j.accounts[0],cj.insumosSaldoGasto(j)),oj.saldoCuentaMostrada(j.accounts[0],oj.insumosSaldoGasto(j)));
const cancelJan=cj.nominaProxDeshacer(j,v.h,jan+1);assert.equal(cancelJan.flows[0].amount,1685);assert.equal(cj.nominaProxAdopta(cancelJan,jan+2),cancelJan);
const fin=Date.parse("2027-01-31T12:00:00Z"), cf=cargarMotor(null,fin);const jfin=cf.reconcileEarlyIncomeAnchors(cf.reconcileTR(copy(j)),2027,1,31);
assert.equal(cf.saldoCuentaMostrada(jfin.accounts[0],cf.insumosSaldoGasto(jfin)),1945,"mes siguiente con apertura previa");
console.log("Materializacion al cambiar de mes, deshacer tras reapertura y saldo al vencimiento");
// Dos afirmaciones en el mismo mes, distinto movimiento. Solo la ultima propuesta se ve.
const otro={...e,id:"otra-nomina",extId:"fake-z",amount:-1785};const sb={...nueva,expenses:[...nueva.expenses,otro]};
const ss=Object.assign({},sb,c.adelantoDice(sb,otro,"si","nomina",2026*12+12,t+10));
assert.equal(c.flowImporteEn(ss,ss.flows[0],2027,1),1785);
assert.equal(c.flowImporteEn(c.nominaProxDeshacer(ss,c.nominaProxVisible(nueva,nueva.flows[0],t).h,t+11),ss.flows[0],2027,1),1785);
console.log("Doble Si del mismo mes: gana el ultimo, Deshacer antiguo no lo pisa");
const viejoUndo=Object.assign({},viejo,old.adelantoDeshace(viejo,e,t+11));
const mergedUndo=Object.assign({},nuevo,c.reciboNoUnion(nuevo,viejoUndo)), cerrado=c.nominaProxAdopta(mergedUndo,t+12);
assert.equal(c.flowImporteEn(cerrado,cerrado.flows[0],2027,1),1685,"el deshacer del cliente anterior cancela la proxima");
assert.equal(c.nominaProxAdopta(cerrado,t+15),cerrado);
console.log("Deshacer del cliente anterior viaja al nuevo");
assert.equal(manual.flows[0].amount,1685,"editar la proxima no reescribe el mes cobrado");
assert.equal(c.flowImporteEn(manual,manual.flows[0],2026,12),1685);
assert.equal(c.flowImporteProximo(manual,manual.flows[0],t),1625);
assert.deepEqual(copy(manual.accounts),copy(nuevo.accounts));
console.log("Editar la siguiente cifra no cambia la ficha contable del mes cobrado");
let despues=jfin;cf.patchFlowById(fn=>{despues=fn(despues);},"nomina",{amount:1665});
assert.equal(cf.flowImporteEn(despues,despues.flows[0],2027,1),1735,"enero ya cobrado queda igual");
assert.equal(cf.flowImporteEn(despues,despues.flows[0],2027,2),1665);
assert.equal(cf.saldoCuentaMostrada(despues.accounts[0],cf.insumosSaldoGasto(despues)),1945);
console.log("Edicion manual despues del cobro conserva enero y cambia febrero");

// 239/240: salario de primer/ultimo laborable y dia fijo, con la misma respuesta anterior.
for(const when of ["last","first",null]){
 const st=estado(1685);if(when){delete st.flows[0].day;st.flows[0].when=when;}
 const anterior=si(old,st), adopt=c.nominaProxAdopta(anterior,t), flow=adopt.flows[0];
 assert.equal(c.flowImporteEn(adopt,flow,2027,1),1735,String(when));
 assert.equal(c.nominaProxAdopta(adopt,t+1),adopt);
 const nuevoSi=si(c,st);assert.equal(c.flowImporteEn(nuevoSi,nuevoSi.flows[0],2027,1),1735);
 const nota=c.nominaProxVisible(adopt,flow,t);assert.ok(nota);
 const undo=c.nominaProxDeshacer(adopt,nota.h,t+2);
 assert.equal(c.flowImporteEn(undo,flow,2027,1),1685);assert.equal(c.nominaProxAdopta(undo,t+3),undo);
 for(const dia of ["2026-12-30","2026-12-31","2027-01-01"]){
  const time=Date.parse(dia+"T12:00:00Z"),cc=cargarMotor(null,time),oo=cargarMotor(mut,time),[y,m,d]=dia.split("-").map(Number);
  const cifra=(motor,s)=>{const a=motor.reconcileEarlyIncomeAnchors(motor.reconcileTR(copy(s)),y,m,d);return motor.saldoCuentaMostrada(a.accounts[0],motor.insumosSaldoGasto(a));};
  assert.equal(cifra(cc,adopt),cifra(oo,anterior),String(when)+" "+dia);
 }
}
console.log("Nomina por dia, primer y ultimo laborable: legado, SI, deshacer, reapertura y saldos 30/31/1");

// 241: Deshacer LA RESPUESTA despues del vencimiento, con y sin lectura posterior.
for(const when of ["last","first",null]){
 const st=estado(1685);if(when){delete st.flows[0].day;st.flows[0].when=when;}
 // El primer laborable de enero es la entrada adelantada el 30/12; para ultimo/dia31 es diciembre.
 const mes=when==="first"?2027*12+1:2026*12+12, siguiente=when==="first"?2:1, despues=siguiente+1;
 const acepta=m=>copy(Object.assign({},st,m.adelantoDice(st,e,"si","nomina",mes,t)));
 const oldSi=acepta(old),yes=acepta(c);
 const abre=(m,s,y,mm,d)=>m.reconcileEarlyIncomeAnchors(m.reconcileTR(copy(s)),y,mm,d);
 const ve=(m,s)=>m.saldoCuentaMostrada(s.accounts[0],m.insumosSaldoGasto(s));
 const prev=Date.parse(`2027-0${siguiente}-01T12:00:00Z`),fin=Date.parse(`2027-0${despues}-01T12:00:00Z`);
 const ca=cargarMotor(null,prev),cf=cargarMotor(null,fin);
 const antes=abre(ca,yes,2027,siguiente,1), sinAntes=abre(ca,st,2027,siguiente,1);
 const pagado=abre(cf,antes,2027,despues,1),sin=abre(cf,sinAntes,2027,despues,1);
 const undo=Object.assign({},pagado,cf.adelantoDeshace(pagado,e,fin));
 assert.equal(cf.flowImporteEn(undo,undo.flows[0],2027,despues),1685,when+" futura sin lectura");
 assert.equal(ve(cf,undo),ve(cf,sin),when+" saldo sin lectura");
 assert.equal(ve(cf,abre(cf,undo,2027,despues,1)),ve(cf,undo),when+" reapertura sin lectura");
 const fecha=`2027-0${despues}-01T11:00:00Z`;
 const leido=cf.applyBankBalances(pagado,[{aspsp:"Sabadell",ok:true,accountPhases:1,balanceAt:fecha,accounts:[{uid:"fake-1",iban:"fake-1",balanceOk:true,balanceAt:fecha,balances:[{type:"CLBD",amount:2100}]}]}]).state;
 const des=Object.assign({},leido,cf.adelantoDeshace(leido,e,fin));
 assert.equal(cf.flowImporteEn(des,des.flows[0],2027,despues),1685,when+" futura con lectura");
 assert.equal(ve(cf,des),ve(cf,leido),when+" saldo con lectura");
 const oldUndo=Object.assign({},oldSi,old.adelantoDeshace(oldSi,e,fin));
 for(const a of [pagado,leido]){
  const mix=abre(cf,Object.assign({},a,cf.reciboNoUnion(a,oldUndo)),2027,despues,1);
  assert.equal(cf.flowImporteEn(mix,mix.flows[0],2027,despues),1685,when+" viejo deshacer futuro");
  assert.equal(ve(cf,mix),a===leido?ve(cf,leido):ve(cf,sin),when+" viejo deshacer saldo");
 }
 const no=Object.assign({},pagado,cf.adelantoDice(pagado,e,"no","nomina",mes,fin));
 assert.equal(cf.flowImporteEn(no,no.flows[0],2027,despues),1685,when+" no anula futuro");
 const sinYNo=Object.assign({},sin,cf.adelantoDice(sin,e,"no","nomina",mes,fin));
 assert.equal(ve(cf,no),ve(cf,sinYNo),when+" no conserva el importe equivocado");
}
console.log("Deshacer respuesta tras fecha: dia/first/last, con/sin lectura; mezcla y no");

// 242-A: editar otro campo con el importe que ya se ve no es una baja de la decision.
for(const [motor,estadoActual] of [[c,nuevo],[cj,j],[cf,jfin]]){
 let x=estadoActual;motor.patchFlowById(fn=>{x=fn(x);},"nomina",{amount:1735,name:"Sueldo renombrado",day:31});
 assert.equal(x.flows[0].name,"Sueldo renombrado");
 assert.equal(motor.flowImporteEn(x,x.flows[0],2027,2),1735);
 assert.equal(motor.saldoCuentaMostrada(x.accounts[0],motor.insumosSaldoGasto(x)),motor.saldoCuentaMostrada(estadoActual.accounts[0],motor.insumosSaldoGasto(estadoActual)));
}
