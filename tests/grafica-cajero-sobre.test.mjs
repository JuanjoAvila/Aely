// Fallo 16 del cuadre contra el banco (26/12/2026): sacar del cajero y meterlo en el sobre bajaba TODO el pasado de la
// gráfica lo mismo que se sacó. Lectura del banco real y `netWorthSeries` real; lo esperado está escrito a mano,
// día a día, desde el extracto y los billetes. Todo inventado.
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
const dia=d=>"2026-12-"+d,mov=(id,d,eur,tienda)=>({entry_reference:id,booking_date:dia(d),value_date:dia(d),status:"BOOK",transaction_amount:{amount:eur.toFixed(2),currency:"EUR"},credit_debit_indicator:"DBIT",creditor:{name:tienda}});
const caj=(d,eur)=>mov("caj"+d,d,eur,"REINTEGRO CAJERO 4B AV. DEL MAR"),pan=mov("pan","02",10,"PANADERIA SOL");
const aMano=(d,eur,tienda,ent,category)=>({id:"m-"+d+tienda,date:dia(d)+"T11:00:00.000Z",amount:eur,merchant:tienda,category,ent,source:"manual"});
const compra=(d,eur)=>aMano(d,eur,"MERCADILLO","efectivo","super"),boton=(d,eur)=>aMano(d,eur,"Cajero","caixabank","traspaso");
// `sobre`: lo que hay escrito hoy, sin restar las compras del mes; null, no lleva efectivo.
function grafica(hoy,saldo,movs,{sobre=20,cierres=[],apuntes=[],previa}={}){
  const reloj0=reloj.ms;
  try{
    const accounts=[{id:"cx",ent:"caixabank",role:"diario",spendFrom:true,value:saldo}].concat(sobre==null?[]:{id:"sobre",ent:"efectivo",role:"fijos",value:sobre});
    const s0={accounts,accountBalanceHistory:{"acc:sobre":cierres.map(([d,value])=>({day:dia(d),value}))},settings:{expenseBanks:["caixabank"]},expenses:apuntes,gemelos:[],deleted:[],fixed:[],debts:[],oneoffs:[],flows:[],investments:[],goals:[],assets:[],budget:1000,bankTx:[]};
    const lee=(s,hoy,saldo,movs)=>{reloj.ms=Date.parse(dia(hoy)+"T18:00:00Z");return bank.updater(html,[{aspsp:"CaixaBank",ok:true,accountPhases:1,syncFrom:"2026-11-23",accounts:[{uid:"u1",iban:"ES00SINTETICA",ok:true,transactionsOk:true,balanceOk:true,balances:[{type:"CLBD",amount:saldo,currency:"EUR"}],transactions:[pan,...movs].map(E.mapTransaction)}]}],s,c,true).state;};
    const s=lee(previa?lee(s0,...previa):s0,hoy,saldo,movs);
    const i=c.insumosSaldoGasto(s),o={injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundup:i.roundup,monthlyInvest:i.monthlyInvest};
    const liquid=s.accounts.reduce((n,a)=>n+c.saldoCuentaMostrada(a,o),0);
    c.netWorthSeries.cache=[];
    return Object.fromEntries(Array.from(c.netWorthSeries(s,{today:dia(hoy),liquid,invested:0,debtTotal:0,balanceInputs:{...i,roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest}}),p=>[p.day.slice(8),p.value]));
  }finally{reloj.ms=reloj0;}
}
const espera=(g,dias,que)=>assert.deepEqual(Object.fromEntries(Object.keys(dias).map(d=>[d,g[d]])),dias,que);

test("BT1, BT3 y BT4: Cartera abierta el 1 y el 9 con los billetes ya en el sobre",()=>
  espera(grafica("12",9890,[caj("09",100)],{sobre:120,cierres:[["01",20],["09",120]]}),{"02":10010,"08":10010,"09":10010,"12":10010}));
test("BT2 y BR1: el cierre del sobre llega dos días después",()=>
  espera(grafica("12",9890,[caj("09",100)],{sobre:120,cierres:[["01",20],["11",120]]}),{"02":10010,"08":10010,"11":10010,"12":10010}));
test("el botón de hoy, con el último cierre de ayer: sale de un sitio y entra en otro",()=>
  espera(grafica("09",9890,[caj("09",100)],{sobre:120,cierres:[["01",20],["08",20]]}),{"02":10010,"08":10010,"09":10010}));
test("BT5: cuatro retiradas de 200 €, todas en el sobre",()=>{
  const cuatro=["04","08","12","16"];
  espera(grafica("20",9090,cuatro.map(d=>caj(d,200)),{sobre:820,cierres:[["01",20],...cuatro.map((d,i)=>[d,220+200*i])]}),{"02":9910,"04":9910,"07":9910,"08":9910,"15":9910,"20":9910});
});
test("R14a: con comisión del cajero",()=>
  espera(grafica("12",9725.5,[caj("05",160),mov("com","05",4.5,"COMISION REINTEGRO CAJERO OTRA ENTIDAD")],{sobre:205,cierres:[["01",45],["05",205]]}),{"02":9935,"04":9935,"05":9930.5,"12":9930.5}));
test("el «Cajero» del botón y la fila del banco son una sola retirada",()=>
  espera(grafica("12",9890,[caj("09",100)],{sobre:120,cierres:[["01",20],["09",120]],apuntes:[boton("09",100)]}),{"02":10010,"08":10010,"09":10010,"12":10010}));

// Lo que ya salía bien y tiene que seguir igual.
test("control PC6 y DT2: sin sobre, la retirada baja desde su día",()=>
  espera(grafica("12",9890,[caj("09",100)],{sobre:null}),{"02":9990,"08":9990,"09":9890,"12":9890}));
test("control DR2: sin sobre y en rojo",()=>
  espera(grafica("12",-74.6,[mov("k","03",84.6,"ZAPATERIA RONDA"),caj("10",300)],{sobre:null,previa:["04",225.4,[mov("k","03",84.6,"ZAPATERIA RONDA")]]}),{"02":310,"03":225.4,"09":225.4,"10":-74.6}));
test("control: sin ningún cierre y los billetes caben en el sobre: neutra, como siempre",()=>
  espera(grafica("12",9890,[caj("09",100)],{sobre:120}),{"02":10010,"08":10010,"09":10010,"12":10010}));
test("control PC5, RC5 y BT6: sin apuntar los billetes en el sobre, la retirada sigue neutra",()=>{
  // Regla escrita (`comision-cajero`): «Los billetes solo bajan si no hay sobre: con él siguen siendo suyos».
  espera(grafica("12",9890,[caj("09",100)],{apuntes:[compra("10",35)]}),{"02":9910,"08":9910,"09":9910,"12":9875});
  espera(grafica("13",7455.85,[caj("05",160)],{sobre:45,apuntes:[compra("07",52.4)]}),{"02":7500.85,"05":7500.85,"07":7448.45,"13":7448.45});
  espera(grafica("20",9090,["04","08","12","16"].map(d=>caj(d,200))),{"03":9110,"04":9110,"12":9110,"20":9110});
});
test("control: el sobre recoge una de las dos retiradas y la otra sigue neutra",()=>
  espera(grafica("12",9790,[caj("04",100),caj("10",100)],{sobre:120,cierres:[["01",20],["10",120]]}),{"02":9910,"04":9910,"09":9910,"10":9910,"12":9910}));
test("control: con sobre y sin sacar nada, la línea no se mueve",()=>
  espera(grafica("12",9990,[],{cierres:[["01",20]]}),{"02":10010,"08":10010,"12":10010}));
