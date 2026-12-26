// Fallo 16 del cuadre contra el banco (26/12/2026): con sobre de efectivo, sacar del cajero bajaba TODO el pasado de
// la gráfica lo mismo que se sacó. Lectura del banco real y `netWorthSeries` real; lo esperado está escrito a mano,
// día a día, desde el extracto y los billetes. Todo inventado.
import assert from "node:assert/strict";
import fs from "node:fs";
import {test} from "node:test";
import {loadPureLogic} from "../scripts/load-pure-logic.mjs";
import * as bank from "./helpers/bank-download-fixture.mjs";
import {E,FakeDate,reloj} from "./helpers/banco-sintetico.mjs";

const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8").replaceAll("\r\n","\n");
// La fuente, no el `public/index.html` de la última compilación: se prueba lo que se está cambiando.
// Con `quita` y `pone` se deshace en memoria una pieza de la gráfica.
const monta=(quita,pone)=>read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(read("src/build-order.json")).map(f=>{
  const s=read("src/modules/"+f);if(quita==null||f!=="02-ui-shared.js")return s;
  assert.equal(s.split(quita).length,2,"no encuentro "+quita);return s.replace(quita,()=>pone);
}).join("\n"));
const carga=h=>{const c=loadPureLogic(h);c.Date=FakeDate;return c;};
const html=monta(),c=carga(html);
const dia=d=>"2026-12-"+d,mov=(id,d,eur,tienda)=>({entry_reference:id,booking_date:dia(d),value_date:dia(d),status:"BOOK",transaction_amount:{amount:eur.toFixed(2),currency:"EUR"},credit_debit_indicator:"DBIT",creditor:{name:tienda}});
const caj=(d,eur)=>mov("caj"+d,d,eur,"REINTEGRO CAJERO 4B AV. DEL MAR"),pan=mov("pan","02",10,"PANADERIA SOL");
const aMano=(d,eur,tienda,ent,category)=>({id:"m-"+d+tienda,date:dia(d)+"T11:00:00.000Z",amount:eur,merchant:tienda,category,ent,source:"manual"});
const compra=(d,eur)=>aMano(d,eur,"MERCADILLO","efectivo","super"),boton=(d,eur)=>aMano(d,eur,"Cajero","caixabank","traspaso");
// `sobre`: lo que hay escrito hoy, sin restar las compras del mes; null, no lleva efectivo.
function grafica(hoy,saldo,movs,{sobre=20,cierres=[],apuntes=[],previa,toca}={}){
  const reloj0=reloj.ms;
  try{
    const accounts=[{id:"cx",ent:"caixabank",role:"diario",spendFrom:true,value:saldo}].concat(sobre==null?[]:{id:"sobre",ent:"efectivo",role:"fijos",value:sobre});
    const s0={accounts,accountBalanceHistory:{"acc:sobre":cierres.map(([d,value])=>({day:dia(d),value}))},settings:{expenseBanks:["caixabank"]},expenses:apuntes,gemelos:[],deleted:[],fixed:[],debts:[],oneoffs:[],flows:[],investments:[],goals:[],assets:[],budget:1000,bankTx:[]};
    const lee=(s,hoy,saldo,movs)=>{reloj.ms=Date.parse(dia(hoy)+"T18:00:00Z");return bank.updater(html,[{aspsp:"CaixaBank",ok:true,accountPhases:1,syncFrom:"2026-11-23",accounts:[{uid:"u1",iban:"ES00SINTETICA",ok:true,transactionsOk:true,balanceOk:true,balances:[{type:"CLBD",amount:saldo,currency:"EUR"}],transactions:[pan,...movs].map(E.mapTransaction)}]}],s,c,true).state;};
    const antes=previa?lee(s0,...previa):s0,s=lee(toca?toca(antes):antes,hoy,saldo,movs);
    return serie(c,s,hoy);
  }finally{reloj.ms=reloj0;}
}
// Lo que enseña Inicio de un estado: { día: patrimonio }.
function serie(c,s,hoy){
  const i=c.insumosSaldoGasto(s),o={injTR:i.injTR,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank,roundup:i.roundup,monthlyInvest:i.monthlyInvest};
  const liquid=s.accounts.reduce((n,a)=>n+c.saldoCuentaMostrada(a,o),0);
  c.netWorthSeries.cache=[];
  return Object.fromEntries(Array.from(c.netWorthSeries(s,{today:dia(hoy),liquid,invested:0,debtTotal:0,balanceInputs:{...i,roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest}}),p=>[p.day.slice(8),p.value]));
}
const espera=(g,dias,que)=>assert.deepEqual(Object.fromEntries(Object.keys(dias).map(d=>[d,g[d]])),dias,que);

test("PC5: saca 100 € el 9 sin apuntarlos y gasta 35 € en efectivo el 10: el pasado no baja",()=>{
  // El sobre no sube solo (REGLA 12): desde el 9 faltan los 100 €, pero antes estaban en el banco.
  espera(grafica("12",9890,[caj("09",100)],{apuntes:[compra("10",35)]}),{"02":10010,"08":10010,"09":9910,"10":9875,"12":9875});
});
test("RC5: igual con 160 € y céntimos",()=>
  espera(grafica("13",7455.85,[caj("05",160)],{sobre:45,apuntes:[compra("07",52.4)]}),{"02":7660.85,"04":7660.85,"05":7500.85,"07":7448.45,"13":7448.45}));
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
test("BT6: las mismas cuatro sin apuntar ninguna: cada una baja desde su día",()=>
  espera(grafica("20",9090,["04","08","12","16"].map(d=>caj(d,200)),{}),{"03":9910,"04":9710,"07":9710,"08":9510,"12":9310,"16":9110,"20":9110}));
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
test("control: con sobre y sin sacar nada, la línea no se mueve",()=>
  espera(grafica("12",9990,[],{cierres:[["01",20]]}),{"02":10010,"08":10010,"12":10010}));

/* La misma regla con el estado ya montado: qué cierre recoge qué retirada. `sobre` y `banco` son lo que se VE hoy. */
let n=0;
const fila = (d, amount, merchant, ent, o) => Object.assign({ id: "f" + (++n), date: dia(d) + "T12:00:00.000Z", amount, merchant, category: "traspaso", ent, source: "ob", extId: "e" + n, status: "BOOK" }, o);
const cajero = (d, eur) => fila(d, eur, "REINTEGRO CAJERO 4B", "caixabank");
const botonAMano = (d, eur) => fila(d, eur, "Cajero", "caixabank", { source: "manual", extId: undefined });
const enMetalico = (d, eur) => fila(d, eur, "MERCADILLO", "efectivo", { source: "manual", category: "super", extId: undefined });
// `banco` y `sobre`: lo que se VE hoy. La compra del día 2 solo fija dónde empieza la serie.
function directa(c, hoy, banco, movs, { sobre = 20, cierres = [], cuenta = {}, cash = {}, otras = [] } = {}) {
  reloj.ms = Date.parse(dia(hoy) + "T18:00:00Z");
  const s = { accounts: [Object.assign({ id: "cx", ent: "caixabank", role: "diario", spendFrom: true, bankIban: "ES00SINTETICA", bankUid: "u1", balanceAt: dia(hoy) + "T07:00:00Z", value: 0 }, cuenta)].concat(sobre == null ? [] : [Object.assign({ id: "sobre", ent: "efectivo", role: "fijos", value: 0 }, cash)], otras),
    accountBalanceHistory: { "acc:sobre": cierres.map(([d, value]) => ({ day: dia(d), value })) }, settings: { expenseBanks: ["caixabank"] }, expenses: [fila("02", 10, "PANADERIA SOL", "caixabank", { category: "otros" })].concat(movs),
    obAccounts: [], gemelos: [], deleted: [], fixed: [], debts: [], oneoffs: [], flows: [], investments: [], goals: [], assets: [], budget: 1000, bankTx: [] };
  const i = c.insumosSaldoGasto(s), o = { injTR: i.injTR, spentByBank: i.spentByBank, paidNetByBank: i.paidNetByBank, roundup: i.roundup, monthlyInvest: i.monthlyInvest };
  s.accounts = s.accounts.map(a => a.id === "cx" || a.id === "sobre" ? { ...a, value: Math.round(((a.id === "sobre" ? sobre : banco) - c.saldoCuentaMostrada(a, o)) * 100) / 100 } : a);
  return serie(c, s, hoy);
}
const CASOS = [
  ["PC5: saca 100 sin apuntarlos y gasta 35", c => directa(c, "12", 9890, [cajero("09", 100), enMetalico("10", 35)], { sobre: -15 }), { "02": 10010, "08": 10010, "09": 9910, "10": 9875, "12": 9875 }],
  ["sin apuntar, con cierres iguales", c => directa(c, "12", 9890, [cajero("09", 100)], { cierres: [["01", 20], ["11", 20]] }), { "02": 10010, "08": 10010, "09": 9910, "12": 9910 }],
  ["BT1: Cartera abierta el mismo día", c => directa(c, "12", 9890, [cajero("09", 100)], { sobre: 120, cierres: [["01", 20], ["09", 120]] }), { "02": 10010, "08": 10010, "09": 10010, "12": 10010 }],
  ["BT2: el cierre llega dos días después", c => directa(c, "12", 9890, [cajero("09", 100)], { sobre: 120, cierres: [["01", 20], ["11", 120]] }), { "02": 10010, "08": 10010, "11": 10010, "12": 10010 }],
  ["Cartera abierta doce días después", c => directa(c, "22", 9890, [cajero("09", 100)], { sobre: 120, cierres: [["08", 20], ["21", 120]] }), { "02": 10010, "09": 10010, "15": 10010, "22": 10010 }],
  ["hoy, sin cierre desde hace once días", c => directa(c, "12", 9890, [cajero("09", 100)], { sobre: 120, cierres: [["01", 20]] }), { "02": 10010, "06": 10010, "09": 10010, "11": 10010, "12": 10010 }],
  ["50 que te dan dos días después", c => directa(c, "12", 9890, [cajero("09", 100)], { sobre: 70, cierres: [["01", 20], ["09", 20], ["10", 20], ["11", 70]] }), { "08": 10010, "09": 9910, "10": 9910, "11": 9960, "12": 9960 }],
  ["99 tampoco son los 100", c => directa(c, "12", 9890, [cajero("09", 100)], { sobre: 119, cierres: [["01", 20], ["09", 20], ["11", 119]] }), { "08": 10010, "09": 9910, "11": 10009, "12": 10009 }],
  ["entran 100 y paga 30 en metálico", c => directa(c, "12", 9890, [cajero("09", 100), enMetalico("10", 30)], { sobre: 90, cierres: [["08", 20], ["11", 90]] }), { "08": 10010, "09": 10010, "10": 10010, "11": 9980, "12": 9980 }],
  ["dos de 100 y una sola subida", c => directa(c, "12", 9790, [cajero("09", 100), cajero("10", 100)], { sobre: 120, cierres: [["01", 20], ["09", 20], ["10", 20], ["11", 120]] }), { "08": 10010, "09": 9910, "10": 9910, "11": 9910, "12": 9910 }],
  ["la subida de tres semanas después no es esa", c => directa(c, "24", 9890, [cajero("03", 100)], { sobre: 120, cierres: [["02", 20], ["21", 20], ["22", 120]] }), { "02": 10010, "03": 9910, "21": 9910, "22": 10010, "24": 10010 }],
  ["la sube antes de que el banco la apunte", c => directa(c, "12", 9890, [cajero("09", 100)], { sobre: 120, cierres: [["05", 20], ["06", 20], ["07", 120]] }), { "06": 10010, "07": 10010, "09": 10010, "12": 10010 }],
  ["cuatro de 200, todas en el sobre", c => directa(c, "20", 9090, ["04", "08", "12", "16"].map(d => cajero(d, 200)), { sobre: 820, cierres: [["01", 20], ["04", 220], ["08", 420], ["12", 620], ["16", 820]] }), { "02": 9910, "04": 9910, "08": 9910, "15": 9910, "20": 9910 }],
  ["cuatro de 200, ninguna", c => directa(c, "20", 9090, ["04", "08", "12", "16"].map(d => cajero(d, 200))), { "03": 9910, "04": 9710, "08": 9510, "12": 9310, "16": 9110, "20": 9110 }],
  ["sin cierres y cabe: neutra", c => directa(c, "12", 9890, [cajero("09", 100)], { sobre: 120 }), { "02": 10010, "08": 10010, "12": 10010 }],
  ["sin cierres, dos de 100 y solo cabe la última", c => directa(c, "12", 9790, [cajero("05", 100), cajero("09", 100)], { sobre: 120 }), { "04": 10010, "05": 9910, "09": 9910, "12": 9910 }],
  ["sin sobre", c => directa(c, "12", 9890, [cajero("09", 100)], { sobre: null }), { "02": 9990, "08": 9990, "09": 9890, "12": 9890 }],
  ["botón y fila del banco: una retirada", c => directa(c, "12", 9890, [cajero("10", 100), botonAMano("09", 100)], { sobre: 120, cierres: [["01", 20], ["09", 120]] }), { "02": 10010, "08": 10010, "09": 10010, "12": 10010 }],
  ["botón y fila, con el sobre sin subir", c => directa(c, "12", 9890, [cajero("10", 100), botonAMano("09", 100)], { cierres: [["01", 20], ["11", 20]] }), { "02": 10010, "08": 10010, "10": 9910, "12": 9910 }],
  ["dos botones y el banco solo trae una", c => directa(c, "12", 9790, [cajero("09", 100), botonAMano("09", 100), botonAMano("10", 100)], { cierres: [["01", 20], ["11", 20]] }), { "08": 10010, "09": 9910, "10": 9810, "12": 9810 }],
  ["botón que el banco no trae en una semana", c => directa(c, "20", 9890, [botonAMano("09", 100)], { cierres: [["01", 20], ["18", 20]] }), { "02": 9910, "09": 9910, "20": 9910 }],
  ["botón y banco sin leer desde entonces", c => directa(c, "20", 9890, [botonAMano("09", 100)], { sobre: 120, cierres: [["01", 20], ["09", 120]], cuenta: { balanceAt: dia("08") + "T07:00:00Z" } }), { "02": 10010, "08": 10010, "09": 10010, "20": 10010 }],
  ["botón en cuenta con IBAN que no es la diaria", c => directa(c, "12", 9990, [botonAMano("11", 100)], { sobre: 120, cierres: [["01", 20], ["11", 120]], cuenta: { role: "fijos", spendFrom: false } }), { "02": 10010, "10": 10010, "11": 10110, "12": 10110 }],
  ["sobre que es la cuenta diaria, subido", c => directa(c, "12", 9890, [cajero("09", 100), enMetalico("11", 5)], { sobre: 115, cierres: [["06", 20], ["09", 120]], cuenta: { role: "fijos", spendFrom: false }, cash: { role: "diario", spendFrom: true } }), { "02": 10010, "08": 10010, "09": 10010, "11": 10005, "12": 10005 }],
  ["sobre que es la cuenta diaria, sin subir", c => directa(c, "12", 9890, [cajero("09", 100), enMetalico("11", 5)], { sobre: 15, cierres: [["05", 20], ["09", 20]], cuenta: { role: "fijos", spendFrom: false }, cash: { role: "diario", spendFrom: true } }), { "02": 10010, "08": 10010, "09": 9910, "11": 9905, "12": 9905 }],
  ["sobre llevado por sus compras, subido", c => directa(c, "12", 9890, [cajero("09", 100), enMetalico("10", 35)], { sobre: 85 }), { "02": 10010, "08": 10010, "09": 10010, "10": 9975, "12": 9975 }],
];
const falla=(c,[,f,dias])=>{const g=f(c);return Object.keys(dias).filter(d=>g[d]!==dias[d]).map(d=>d+": "+g[d]+" y no "+dias[d]).join(", ");};
const conReloj=fn=>()=>{const ms=reloj.ms;try{return fn();}finally{reloj.ms=ms;}};
CASOS.forEach(k=>test(k[0],conReloj(()=>assert.equal(falla(c,k),""))));

test("cada pieza de la regla hace falta: sin ella cae algún caso",conReloj(()=>{
  for(const [que,quita,pone] of [
  ["la mitad de la subida", "c.room>=pide(s)&&", "c.room*2>=pide(s)&&"],
  ["no gasta la subida", "        k.c.room-=pide(k.s);\n", ""],
  ["ventana de 30 días", "const V=TRASPASO_VENTANA_DIAS,", "const V=30,"],
  ["hoy sin la retirada en la recta", "+(s.saque||0),", ","],
  ["no gasta los billetes", "        if(s) s.dentro+=pide(s);\n", ""],
  ["dos botones con la misma fila", "l.pop().boton=r;", "l[0].boton=r;"],
  ["sin mirar una semana", "if(!cta||Date.parse(cta.balanceAt||0)/864e5>r.civil+8)", "if(!cta)"],
  ["sin mirar la lectura", "Date.parse(cta.balanceAt||0)/864e5>r.civil+8", "hoy>r.civil+8"],
  ["sin mirar la cuenta", "if(!cta||Date.parse(cta.balanceAt||0)", "if(cta&&Date.parse(cta.balanceAt||0)"],
  ["sin lo pagado en metálico", "c.room=c.cents-a.cents+(s.paga?gastado(a.civil,c.civil):0);", "c.room=c.cents-a.cents;"],
  ["sin distancia al hueco", "Math.max(0,c.antes+1-dia)", "Math.max(0,c.civil-dia)"],
  ["sobre por compras como si tuviera escalón", "if(k.s.manual){", "if(k.s.manual||true){"],
  ["de la más vieja a la más nueva", ".sort((a,b)=>b.ms-a.ms);\n    // El", ".sort((a,b)=>a.ms-b.ms);\n    // El"],
  ["nunca cabe", "if(!recoge()&&!cabe())", "if(!recoge())"],
  ["el botón no se empareja", "const l=r.sobra?null:", "const l=r?null:"],
]){
    const m=carga(monta(quita,pone));
    assert.ok(CASOS.some(k=>{try{return falla(m,k);}catch(e){return true;}}),"sobrevive: "+que);
  }
}));

/* El botón «Saque del cajero» de verdad, que sube el sobre él solo, y después la fila del banco. */
const cajaDe=(fn)=>s=>{reloj.ms=Date.parse(dia("09")+"T11:00:00Z");return fn(s);};
const saca=s=>c.applySaqueCajero(s,"caixabank",100),ultimo=s=>s.expenses.find(e=>e.merchant==="Cajero");
const antes=["08",9990,[]],conBoton={cierres:[["01",20],["08",20]],previa:antes};
test("el botón y luego la fila del banco: la línea no se mueve",()=>
  espera(grafica("12",9890,[caj("10",100)],{...conBoton,toca:cajaDe(saca)}),{"02":10010,"08":10010,"09":10010,"10":10010,"12":10010}));
// Con su lápida, como borra la app: sin ella `saquesAlDia` entiende que la lista está a medias y no toca el sobre.
test("borra el saque: el sobre baja, y la gráfica dice que falta desde ese día y no antes",()=>
  espera(grafica("12",9890,[caj("09",100)],{...conBoton,toca:cajaDe(s=>{const x=saca(s),e=ultimo(x);return c.saquesAlDia({...x,expenses:x.expenses.filter(y=>y!==e),deleted:[c.expenseDeletionKey(e)]},x);})}),{"02":10010,"08":10010,"09":9910,"12":9910}));
test("lo corrige a 30 € porque sacó 30",()=>
  espera(grafica("12",9960,[caj("09",30)],{...conBoton,toca:cajaDe(s=>{const x=saca(s),e=ultimo(x);return c.saquesAlDia({...x,expenses:x.expenses.map(y=>y===e?{...y,amount:30}:y)},x);})}),{"02":10010,"08":10010,"09":10010,"12":10010}));

/* Con 2.000 retiradas la gráfica no puede tardar varias veces más que sin ninguna: la primera versión pasaba de 34 a 233 ms. */
test("muchas retiradas no la hacen lenta",conReloj(()=>{
  reloj.ms=Date.parse("2026-12-20T18:00:00Z");
  const dia=k=>new Date(reloj.ms-(1+k%1400)*864e5).toISOString().slice(0,10),tarda=retiradas=>{
    const expenses=Array.from({length:20000},(_,k)=>k<retiradas?{id:"r"+k,date:dia(k>>1)+"T11:00:00.000Z",amount:50,merchant:k%2?"Cajero":"REINTEGRO CAJERO 4B",category:"traspaso",ent:"caixabank",source:k%4===0?"ob":"manual"}
      :{id:"g"+k,date:dia(k*7)+"T10:00:00.000Z",amount:1+k%90,merchant:"SUPER SOL "+k%40,category:"super",ent:k%9?"caixabank":"efectivo",source:"manual"});
    const s={accounts:[{id:"cx",ent:"caixabank",role:"diario",spendFrom:true,bankIban:"ES00SINTETICA",balanceAt:"2026-12-20T07:00:00Z",value:90000},{id:"sobre",ent:"efectivo",role:"fijos",value:9000}],
      accountBalanceHistory:{"acc:sobre":Array.from({length:399},(_,i)=>({day:dia(398-i),value:20+50*(i%3)}))},settings:{expenseBanks:["caixabank"]},expenses,obAccounts:[],fixed:[],debts:[],investments:[],assets:[]};
    let mejor=1/0;
    for(let i=0;i<7;i++){c.netWorthSeries.cache=[];const t=performance.now();c.netWorthSeries(s,{today:"2026-12-20",liquid:99000,invested:0,debtTotal:0});mejor=Math.min(mejor,performance.now()-t);}
    return mejor;
  };
  const sin=tarda(0),con=tarda(2000);
  assert.ok(con<sin*3,"sin retiradas "+sin.toFixed(0)+" ms y con 2.000 "+con.toFixed(0)+" ms");
}));
