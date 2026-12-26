// Fallo 19 del cuadre contra el banco (26/12/2026): con la retirada ya traída por el banco, «Saqué del cajero» la
// restaba otra vez hasta la siguiente lectura. Importador y updater reales; lo esperado está escrito a mano, en
// céntimos, desde el extracto. Todo inventado.
import assert from "node:assert/strict";
import fs from "node:fs";
import {test} from "node:test";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
import * as bank from "./helpers/bank-download-fixture.mjs";
import {E,FakeDate,reloj} from "./helpers/banco-sintetico.mjs";

const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8").replaceAll("\r\n","\n");
// La fuente, no el `public/index.html` de la última compilación: se prueba lo que se está cambiando.
const html=read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n"));
const c=loadPureLogic(html);c.Date=FakeDate;
const cts=n=>Math.round(n*100),pon=(dia,hora)=>{reloj.ms=Date.parse("2026-12-"+dia+"T"+(hora||"18:00")+":00Z");};
const estado=(sobre=20,mas={})=>({accounts:[{id:"cx",ent:"caixabank",role:"diario",spendFrom:true,value:9880},{id:"sobre",ent:"efectivo",role:"fijos",value:sobre}],settings:{expenseBanks:["caixabank"]},expenses:[],gemelos:[],deleted:[],fixed:[],debts:[],oneoffs:[],flows:[],investments:[],goals:[],assets:[],budget:1000,bankTx:[],...mas});
const mov=(id,dia,eur,tienda,st)=>({entry_reference:id,booking_date:"2026-12-"+dia,value_date:"2026-12-"+dia,status:st||"BOOK",transaction_amount:{amount:eur.toFixed(2),currency:"EUR"},credit_debit_indicator:"DBIT",creditor:{name:tienda}});
const LUZ=mov("luz","05",120,"LUZ DEL SUR"),caj=(id,dia,eur,st)=>mov(id,dia,eur,"REINTEGRO CAJERO 4B AV. DEL MAR",st);
function lee(s,dia,saldo,movs,tipo="CLBD"){
  pon(dia);
  return bank.updater(html,[{aspsp:"CaixaBank",ok:true,accountPhases:1,syncFrom:"2026-11-23",accounts:[{uid:"u1",iban:"ES00SINTETICA",ok:true,transactionsOk:true,balanceOk:true,balances:[{type:tipo,amount:saldo,currency:"EUR"}],transactions:[LUZ,...movs].map(E.mapTransaction)}]}],s,c,true).state;
}
const boton=(s,dia,eur,hora)=>{pon(dia,hora||"19:00");return c.applySaqueCajero(s,"caixabank",eur,"sobre");};
const ve=s=>{const i=c.insumosSaldoGasto(s),o={injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundup:i.roundup,monthlyInvest:i.monthlyInvest};return s.accounts.map(a=>cts(c.saldoCuentaMostrada(a,o)));};
const cajeros=s=>s.expenses.filter(e=>c.isAtmWithdrawal(e.obName||e.merchant)).length;
const caso=(nombre,fn)=>test(nombre,()=>{const antes=reloj.ms;try{fn();}finally{reloj.ms=antes;}});
// [banco, sobre] en céntimos
const dice=(s,banco,sobre,que)=>assert.deepEqual(ve(s),[banco,sobre],que);

caso("saca 100 €, el banco la trae y pulsa el botón esa tarde (BT2)",()=>{
  let s=lee(estado(),"09",9780,[caj("a","09",100)]);dice(s,978000,2000,"tras la lectura");
  s=boton(s,"09",100);dice(s,978000,12000,"el banco ya la tenía restada: solo sube el sobre");
  assert.equal(cajeros(s),1,"y no deja otro «Cajero»");
  s=lee(s,"10",9780,[caj("a","09",100)]);dice(s,978000,12000,"la lectura siguiente no mueve nada");assert.equal(cajeros(s),1);
});
caso("saca 160 € con céntimos en la cuenta (BR1)",()=>{
  let s=lee(estado(45),"05",7410.85,[caj("a","05",160)]);s=boton(s,"05",160);
  dice(s,741085,20500);dice(lee(s,"06",7410.85,[caj("a","05",160)]),741085,20500);
});
caso("dos retiradas iguales ya traídas: dos pulsaciones, ninguna resta",()=>{
  const s=boton(boton(lee(estado(),"09",9680,[caj("a","09",100),caj("b","09",100)]),"09",100),"09",100,"19:05");
  dice(s,968000,22000);assert.equal(cajeros(s),2);
});
caso("pendiente que el saldo disponible ya trae restada",()=>dice(boton(lee(estado(),"09",9780,[caj("a","09",100,"PDNG")],"ITAV"),"09",100),978000,12000));
caso("control: una compra a otro nombre por lo mismo no es una retirada",()=>dice(boton(lee(estado(),"09",9780,[mov("a","09",100,"FERRETERIA NOGAL")]),"09",100),968000,12000));

// Lo que ya salía bien y tiene que seguir igual.
caso("control: pulsa antes de que el banco la traiga",()=>{
  let s=boton(lee(estado(),"08",9880,[]),"09",100,"12:00");dice(s,978000,12000,"el botón la resta");
  s=lee(s,"09",9780,[caj("a","09",100)]);dice(s,978000,12000,"y al llegar no la resta otra vez");
});
caso("control: otra igual que el banco aún no ha traído se resta",()=>{
  const s=boton(boton(lee(estado(),"09",9780,[caj("a","09",100)]),"09",100),"09",100,"20:00");
  dice(s,968000,22000,"la primera ya la gastó la fila del banco");
  dice(lee(s,"11",9680,[caj("a","09",100),caj("b","09",100)]),968000,22000);
});
caso("control: el «Cajero» apuntado antes ya es esa fila",()=>{
  let s=boton(lee(estado(),"08",9880,[]),"09",100,"12:00");s=lee(s,"09",9780,[caj("a","09",100)]);
  dice(boton(s,"09",100),968000,22000,"la segunda del cajero es otra");
});
caso("control: otro importe, una de otro día o una borrada no son esa",()=>{
  const s=lee(estado(),"05",9780,[caj("a","05",100)]);
  dice(boton(s,"05",80),970000,10000,"otro importe");dice(boton(s,"06",100),968000,12000,"la de ayer puede ser otra sin apuntar: como siempre");
  const fila=s.expenses.find(e=>c.isAtmWithdrawal(e.obName||e.merchant));
  dice(boton({...s,deleted:[c.expenseDeletionKey(fila)]},"05",100),ve({...s,deleted:[c.expenseDeletionKey(fila)]})[0]-10000,12000,"borrada");
});
caso("control: pendiente con el saldo contable todavía sin ella",()=>dice(boton(lee(estado(),"09",9880,[caj("a","09",100,"PDNG")]),"09",100),ve(lee(estado(),"09",9880,[caj("a","09",100,"PDNG")]))[0]-10000,12000));
caso("control: un banco a mano no trae filas: resta y sube como siempre",()=>{
  pon("09");const s=estado(20,{settings:{expenseBanks:[]},accounts:[{id:"m",ent:"caixabank",role:"fijos",value:1000},{id:"sobre",ent:"efectivo",role:"fijos",value:20}]});
  dice(boton(s,"09",100),90000,12000);
});
