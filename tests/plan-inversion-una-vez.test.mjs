// EL PLAN DE INVERSIÓN DEL MES, UNA VEZ EN EL PATRIMONIO (26/12/2026). Con el efectivo de Trade Republic
// leído, el saldo ya no lleva restado el plan; seguir sumándolo a lo invertido lo contaba dos veces
// (7.000 leídos + 1.000 en posiciones daban 8.050). Reloj: 21/11/2026. Cifras inventadas.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {cargarMotor,AHORA,dia} from "./helpers/plan-reparto-fixture.mjs";

const c=cargarMotor();
function t(name,fn){ try{ fn(); console.log("  ✓ "+name); }catch(e){ console.error("  ✗ "+name); throw e; } }
console.log("plan-inversion-una-vez");

const etf=x=>Object.assign({id:"etf",ent:"trade_republic",name:"ETF inventado",isin:"IE00INVENTADO",value:1000,cost:1000,cur:"EUR"},x||{});
const sinLeer=(over,cuenta)=>Object.assign({budget:900,settings:{expenseBanks:["trade_republic"]},
  accounts:[Object.assign({id:"tr",ent:"trade_republic",name:"TR",role:"diario",spendFrom:true,value:0,monthlyInvest:50,rewardInv:"etf"},cuenta||{})],
  investments:[etf()],expenses:[],fixed:[],debts:[],goals:[],flows:[],oneoffs:[],assets:[],reservaLog:[],aportaciones:[],deleted:[]},over||{});
const totalesDe=s=>{ const i=c.insumosSaldoGasto(s); return {injTR:i.injTR,roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest,spentByBank:i.spentByBank,paidNetByBank:i.paidNetByBank}; };
// Lectura del puente: posiciones y efectivo a la vez, por la misma puerta que la app.
const leer=(s,cash)=>c.applyTrCash(Object.assign({},s,{lastTrSync:AHORA}),cash,totalesDe(s));
const cuenta=s=>{ const i=c.insumosSaldoGasto(s); return c.saldoCuentaMostrada(s.accounts[0],i); };
const cartera=s=>c.carteraInvertidaEur(s,c.insumosSaldoGasto(s));
const total=s=>Math.round((cuenta(s)+cartera(s))*100)/100;
const fila=(id,d,x)=>Object.assign({id:id,date:dia(d),amount:50,category:"inversion",merchant:"Plan inventado",ent:"trade_republic",source:"notif"},x||{});

t("cobrado y leído: 7.000 + 1.000 = 8.000, no 8.050", ()=>{
  const s=leer(sinLeer(),7000);
  assert.equal(cuenta(s),7000); assert.equal(cartera(s),1000); assert.equal(total(s),8000);
});

t("cobrado y con su fila en Gastos: también 8.000", ()=>{
  assert.equal(total(leer(sinLeer({expenses:[fila("p",2)]}),7000)),8000);
});

t("leído sin cobrar: el dinero está en la cuenta, una vez", ()=>{
  const s=leer(sinLeer({investments:[etf({value:950})]}),7050);
  assert.equal(cuenta(s),7050); assert.equal(cartera(s),950); assert.equal(total(s),8000);
});

t("cobrado DESPUÉS de leer: la fila sale de la cuenta y el plan va en camino", ()=>{
  const s=leer(sinLeer({investments:[etf({value:950})]}),7050);
  const tras=Object.assign({},s,{expenses:[fila("p",22)]});
  assert.equal(cuenta(tras),7000); assert.equal(cartera(tras),1000); assert.equal(total(tras),8000);
});

t("la fila del cobro llega después de la lectura que ya lo traía: resta de la cuenta y el total no baja", ()=>{
  const s=leer(sinLeer(),7000);
  assert.equal(total(Object.assign({},s,{expenses:[fila("p",2)]})),8000);
});

t("la fila ya compró su posición: no se suma otra vez", ()=>{
  const s=leer(sinLeer({investments:[etf({value:950})]}),7050);
  const tras=Object.assign({},s,{investments:[etf({value:1000})],expenses:[fila("p",22,{investInvId:"etf"})]});
  assert.equal(total(tras),8000);
});

t("sin leer el efectivo este mes: el saldo aún resta el plan y la cartera lo suma", ()=>{
  const s=sinLeer({},{value:7050});
  assert.equal(cuenta(s),7000); assert.equal(cartera(s),1050);
});

t("no se puede saber: posiciones de otro mes, a mano o en otro bróker, como estaba", ()=>{
  const s=leer(sinLeer(),7000);
  assert.equal(cartera(Object.assign({},s,{lastTrSync:Date.parse("2026-10-20T10:00:00Z")})),1050,"posiciones de octubre");
  assert.equal(cartera(Object.assign({},s,{lastTrSync:null})),1050,"nunca leídas");
  assert.equal(cartera(Object.assign({},s,{investments:[etf({isin:null})]})),1050,"posición escrita a mano");
  assert.equal(cartera(Object.assign({},s,{investments:[etf(),etf({id:"otro",ent:"myinvestor",value:0})],accounts:[Object.assign({},s.accounts[0],{rewardInv:"otro"})]})),1050,"destino en otro bróker");
  assert.equal(cartera(Object.assign({},s,{lastTrSync:AHORA-3600e3})),1050,"efectivo leído después que las posiciones");
});

// Las dos puertas de la app: «Sincronizar» (11) y «Aplicar» en la tarjeta de Trade Republic (lazy/brokers), con su texto.
const fuente=["lazy/brokers.js","modules/11-app-main.js"].map(f=>fs.readFileSync(new URL("../src/"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n"));
const trozo=(js,de,hasta)=>{ const i=js.indexOf(de), f=js.indexOf(hasta,i); assert.ok(i>0&&f>i,de); return js.slice(i,f); };
const deLaApp=(args,cuerpo)=>vm.runInNewContext("(function("+args+"){let out=state;const set=function(f){out=f(out);},setDoneN=function(){},setPositions=setDoneN,setStep=setDoneN;"+cuerpo+"return out;})",c);
const sincroniza=deLaApp("state,totals,pos,cash",trozo(fuente[1],"const applyBrokerPositions=","\n\n  // opts.manual = botón")+";applyBrokerPositions(pos,'lastTrSync',cash);");
const tarjeta=deLaApp("state,totals,positions,map,cash",trozo(fuente[0],"  const mappedN=positions?positions.filter(function(p){ return map[p.isin]; })","\n  const disconnect=function(){")+";apply();");
const po=(isin,name,value)=>({isin,name,shares:1,value});
const ETF=po("IE00INVENTADO","ETF inventado",1000), RARO=po("IE00NUEVO","Fondo distinto",50), PARECIDO=po("IE00NUEVO","Otro inventado",50);

t("el plan compró un fondo que la app no tiene: 7.000 + 1.000 + 50 en camino = 8.050, como antes", ()=>{
  const s0=sinLeer(), tt=totalesDe(s0);
  assert.equal(total(sincroniza(s0,tt,[ETF],7000)),8000,"todo emparejado: una vez");
  assert.equal(total(tarjeta(s0,tt,[ETF],{IE00INVENTADO:"etf"},7000)),8000);
  const s=sincroniza(s0,tt,[ETF,RARO],7000);
  assert.equal(total(s),8050,"«Sincronizar» no lo empareja");
  assert.equal(total(tarjeta(s0,tt,[ETF,RARO],{IE00INVENTADO:"etf"},7000)),8050,"en la tarjeta se deja sin elegir");
  assert.equal(total(sincroniza(s0,tt,[ETF,PARECIDO],7000)),8050,"el nombre se parece y cae en la misma posición");
  assert.equal(total(sincroniza(s0,tt,[],7000)),8050,"llegó el efectivo sin posiciones");
  assert.equal(total(sincroniza(s0,tt,[Object.assign({},ETF,{value:null})],7000)),8050,"una posición sin precio");
  // Al darlo de alta en la tarjeta ya está en la cartera: deja de ir en camino y el total no se mueve.
  const alta=tarjeta(s,totalesDe(s),[ETF,RARO],{IE00INVENTADO:"etf",IE00NUEVO:"__new"},7000);
  assert.equal(cartera(alta),1050); assert.equal(total(alta),8050);
  assert.equal(total(sincroniza(alta,totalesDe(alta),[ETF,RARO],7000)),8050,"y en la siguiente lectura");
});

t("si sube el plan después de leer, el patrimonio no se mueve", ()=>{
  const s=leer(sinLeer(),7000);
  const mas=Object.assign({},s,{accounts:[Object.assign({},s.accounts[0],{monthlyInvest:80})]});
  assert.equal(total(mas),8000);
});

t("Inicio, Cartera, meta de libertad y gráfica dan la misma cifra", ()=>{
  const s=leer(sinLeer(),7000);
  const m=c.metaLibertadProgreso(s,null,AHORA);
  assert.equal(m.ahorrado,1000); assert.equal(m.puesto+m.mercado+m.regalo,1000,"las partes suman");
  const src=fs.readFileSync(new URL("../src/modules/11-app-main.js",import.meta.url),"utf8");
  assert.ok(src.includes("+ planInversionEnCamino(state, monthlyInvestThisMonth) +"),"Inicio y Cartera (`totals.invested`) usan la misma regla");
  const serie=c.netWorthSeries(s,{today:"2026-11-21"}), puntos=serie.points||serie;
  assert.equal(Math.round(puntos[puntos.length-1].value*100)/100,8000,"último punto de la gráfica");
});
