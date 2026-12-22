// Tanda 317, H5 (auditoría de dinero del 22/12/2026): las cuotas de una financiación y el saldo estimado.
// Ejecuta el código real con reloj fijable. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const reloj={t:0}, pon=iso=>{ reloj.t=Date.parse(iso); };
const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };
const json=x=>JSON.parse(JSON.stringify(x)), eur=n=>+Number(n).toFixed(2);
const saldo=(s,id)=>eur(c.saldoCuentaMostrada(s.accounts.find(a=>a.id===id),c.insumosSaldoGasto(s)));
const frio=s=>{ c.mcSaveRaw(c.mcStateKey(),json(s)); return c.loadState(); };
const estado=mas=>Object.assign(json(c.buildEmpty()),{onboarded:true},mas);
const banco=(saldos,balanceAt)=>[{aspsp:"Banco de Sabadell",ok:true,accounts:saldos.map((v,i)=>({uid:"u"+i,iban:"ES000000000000000000000"+(i+1),name:"Cuenta "+i,currency:"EUR",balanceAt,
  balances:[{type:"ITAV",amount:String(v),currency:"EUR"}]}))}];

/* ---- H5 · las cuotas de una financiación y el saldo estimado ---- */
// Cuenta de recibos leída una vez (5.000 €) y nada más: el banco va cobrando 100 € el día 5.
const recibos=(debts,mas)=>estado(Object.assign({trAnchor:"2026-11",_dynBalAnchored:true,debts,accounts:[{id:"d",ent:"bbva",role:"diario",spendFrom:true,value:1000,saldoLeidoAt:"2026-11-28T10:00:00.000Z"},
  {id:"r",ent:"sabadell",role:"fijos",value:5000,saldoLeidoAt:"2026-11-28T10:00:00.000Z"}]},mas));
const ymHoy=()=>{ const p=c.madridYmdParts(reloj.t); return p.y*12+p.m-1; };
const NOV28="2026-11-28T11:00:00Z", dia=(iso,s)=>{ pon(iso); return frio(s); };
const recorre=(s,pasos)=>pasos.map(([iso,bien])=>{ s=dia(iso,s); assert.equal(saldo(s,"r"),bien,iso); return s; });

test("H5: pagada la última cuota, el saldo no la devuelve ni al cerrar el mes (antes 4.900)",()=>{
  pon("2026-12-02T08:00:00Z");
  const alta=()=>({id:"x",ent:"familia",name:"Sofá",value:200,monthly:100,amort:100,months:2,asOf:ymHoy(),day:5,account:"sabadell"});
  const s=recibos([alta()],{trAnchor:"2026-12"});
  recorre(s,[["2026-12-02T08:00:00Z",5000],["2026-12-10T08:00:00Z",4900],["2027-01-02T08:00:00Z",4900],["2027-01-10T08:00:00Z",4800],["2027-02-10T08:00:00Z",4800]]);
  // Sin abrir la app entre el 1 y el 5 de enero: ni diciembre ni enero se pierden.
  recorre(s,[["2026-12-10T08:00:00Z",4900],["2027-01-10T08:00:00Z",4800],["2027-04-10T08:00:00Z",4800]]);
});

test("H5: una compra a plazos no resta nada del mes anterior a su primera cuota (antes 4.900 el 2/12)",()=>{
  pon(NOV28); const d=json(c.deudaAPlazos(200,0,2,"sabadell",5,"Tele"));
  recorre(recibos([d]),[[NOV28,5000],["2026-12-02T08:00:00Z",5000],["2026-12-10T08:00:00Z",4900],["2027-01-10T08:00:00Z",4800],["2027-02-10T08:00:00Z",4800]]);
});

test("H5: liquidar o amortizar del todo no devuelve a la cuenta la cuota ya cobrada",()=>{
  pon("2026-12-10T08:00:00Z");
  const d={id:"x",name:"Sofá",value:600,monthly:100,amort:100,months:6,asOf:ymHoy(),day:5,account:"sabadell"};
  const s=recibos([d],{trAnchor:"2026-12"}); assert.equal(saldo(s,"r"),4900);
  const fin=Object.assign({},s,{debts:[json(c.deudaAmortizada(d,500,500))]});
  assert.equal(c.debtBalance(fin.debts[0]),0);
  recorre(fin,[["2026-12-10T08:00:00Z",4900],["2027-01-10T08:00:00Z",4900]]);
});

test("H5: el pago final sale con la última cuota y se queda restado",()=>{
  pon("2026-12-02T08:00:00Z");
  const d={id:"x",name:"Coche",value:1200,monthly:100,amort:100,balloon:1000,months:2,asOf:ymHoy(),day:5,account:"sabadell"};
  recorre(recibos([d],{trAnchor:"2026-12"}),[["2027-01-02T08:00:00Z",4900],["2027-01-10T08:00:00Z",3800],["2027-02-10T08:00:00Z",3800]]);
});

test("H5: sin plazo, la que se acaba también cuenta en su mes; antes del ancla, como siempre",()=>{
  pon("2027-02-10T08:00:00Z"); const hoy=ymHoy(), en=(d,k)=>c.debtCobradaEn(d,Math.floor((hoy+k)/12),(hoy+k)%12+1);
  const d={id:"p",value:200,monthly:100,asOf:hoy-2,day:5};
  assert.deepEqual([-3,-2,-1,0,1].map(k=>en(d,k)),[false,true,true,false,false]);
  const viva={id:"h",value:90000,monthly:500,asOf:hoy,day:5};
  assert.deepEqual([-2,0,3].map(k=>en(viva,k)),[true,true,true]);
  // El saldo se agota antes que el plazo: la cuota que ya no existe no se resta.
  assert.deepEqual([-2,-1,0].map(k=>en({id:"c",value:200,monthly:100,months:5,asOf:hoy-2,day:5},k)),[true,true,false]);
  // Plazo vencido con saldo pendiente (dato heredado): no se cobra nada más.
  assert.deepEqual([-1,0].map(k=>en({id:"v",value:500,monthly:100,months:2,asOf:hoy-2,day:5},k)),[true,false]);
  assert.equal(c.debtCobradaEn({id:"z",value:200,months:2,asOf:hoy},2027,2),false,"sin cuota, nada");
});

/* La versión de antes anclaba sin restar la última cuota si la lectura llegaba después de su día (la deuda ya no
   estaba viva), y ese `value` sigue guardado. Dos cuotas de 100 y pago final de 75; 1.725 en el banco el 8/1. */
const finales=(t,cuenta,mas)=>{ pon(t); const a=2026*12+11;
  return recibos([{id:"x",name:"Inventada",value:275,original:275,amort:100,monthly:100,balloon:75,asOf:a,months:2,account:"sabadell",day:5}],
    Object.assign({trAnchor:"2027-01",accounts:[{id:"d",ent:"bbva",role:"diario",spendFrom:true,value:1000},Object.assign({id:"r",ent:"sabadell",role:"fijos"},cuenta)]},mas)); };
const DESPUES="2027-01-08T11:00:00.000Z", ANTES="2027-01-03T11:00:00.000Z";
const teclea=(s,id,x)=>c.manualBalanceWrite(s,[{id,typed:x,expected:c.manualBalanceTarget(s.accounts.find(a=>a.id===id))}]);

test("H5: un saldo leído con la versión de antes, pasada la última cuota, no la resta otra vez (antes 1.550)",()=>{
  for(const ancla of [{saldoLeidoAt:DESPUES},{anclaReglas:{r:240,v:1725,t:DESPUES},balSaldo:1725}])
    recorre(finales(DESPUES,Object.assign({value:1725},ancla)),[["2027-01-08T12:00:00Z",1725],["2027-01-31T12:00:00Z",1725],["2027-02-02T12:00:00Z",1725],["2027-04-10T12:00:00Z",1725]]);
  // Leído antes del cargo (o sin saber cuándo), la cuota sale en su día.
  for(const ancla of [{saldoLeidoAt:ANTES},{anclaReglas:{r:240,v:1900,t:ANTES},balSaldo:1900},{}])
    recorre(finales(ANTES,Object.assign({value:1900},ancla)),[["2027-01-04T12:00:00Z",1900],["2027-01-08T12:00:00Z",1725],["2027-02-02T12:00:00Z",1725]]);
});

test("H5: leído tras una cuota que no es la última, la versión de antes ya la restaba: no se cuenta dos veces",()=>{
  // 1.900 en el banco el 8/12, con la primera de las dos ya cobrada: `value` 2.000.
  const s=finales("2026-12-08T11:00:00Z",{value:2000,saldoLeidoAt:"2026-12-08T11:00:00.000Z"},{trAnchor:"2026-12"});
  recorre(s,[["2026-12-08T12:00:00Z",1900],["2027-01-02T12:00:00Z",1900],["2027-01-08T12:00:00Z",1725],["2027-02-02T12:00:00Z",1725]]);
});

test("H5: teclear el saldo antes o después de la última cuota lo deja en lo tecleado, también si repite la cifra",()=>{
  let s=finales(ANTES,{value:1900,saldoLeidoAt:ANTES});
  pon("2027-01-08T12:00:00Z"); assert.equal(saldo(s,"r"),1725);
  for(const x of [1725,1700,1700]){ s=teclea(s,"r",x); assert.equal(saldo(s,"r"),x); }
  recorre(s,[["2027-01-20T12:00:00Z",1700],["2027-02-02T12:00:00Z",1700]]);
});

test("H5: el banco y el puente de Trade Republic, al anclar, pintan lo leído y no se mueve al cambiar de mes",()=>{
  let s=finales(ANTES,{value:1900,bankIban:banco([0],DESPUES)[0].accounts[0].iban,balSaldo:1900,anclaReglas:{r:240,v:1900,t:ANTES}});
  pon("2027-01-08T12:00:00Z");
  s=c.applyBankBalances(s,banco([1725],DESPUES)).state; assert.equal(saldo(s,"r"),1725); assert.equal(s.accounts[1].anclaReglas.t,DESPUES);
  recorre(s,[["2027-01-20T12:00:00Z",1725],["2027-02-02T12:00:00Z",1725]]);
  const tr=finales(ANTES,{ent:"trade_republic",value:1900,saldoLeidoAt:ANTES}); tr.debts[0].account="trade_republic";
  pon("2027-01-08T12:00:00Z");
  const leido=c.applyTrCash(tr,1725,c.insumosSaldoGasto(tr)); assert.equal(saldo(leido,"r"),1725);
  recorre(leido,[["2027-02-02T12:00:00Z",1725]]);
});

test("H5: con dos cuentas del mismo banco solo cuenta la lectura de la que lleva los recibos",()=>{
  const s=finales(DESPUES,{value:1725,saldoLeidoAt:DESPUES}); s.accounts.push({id:"h",ent:"sabadell",role:"fijos",value:300,saldoLeidoAt:ANTES}); s._netoUnaCuenta=true;
  recorre(s,[["2027-01-20T12:00:00Z",1725],["2027-02-02T12:00:00Z",1725]]);
  assert.equal(saldo(s,"h"),300);
});
