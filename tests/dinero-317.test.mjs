// Tanda 317 (auditoría de dinero del 22/12/2026): el saldo estimado al cambiar de mes, las deudas a plazos
// y el reparto de «Mi ciclo». Ejecuta el código real, `set` y `totals` de App incluidos, con reloj fijable.
// Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const reloj={t:0}, pon=iso=>{ reloj.t=Date.parse(iso); };
const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };
const app=lee("src/modules/11-app-main.js");
const trozo=(de,hasta)=>{ const i=app.indexOf(de), j=app.indexOf(hasta,i); assert.ok(i>0&&j>i,de); return app.slice(i,j); };
const totales=vm.runInNewContext("(function(state,calendarDay,useMemo){"+trozo("const totals=useMemo(()=>{","\n\n  const budgetMonth=")+";return totals;})",c);
const json=x=>JSON.parse(JSON.stringify(x)), eur=n=>+Number(n).toFixed(2);
const liquido=s=>eur(totales(s,"",f=>f()).liquid);
const saldo=(s,id)=>eur(c.saldoCuentaMostrada(s.accounts.find(a=>a.id===id),c.insumosSaldoGasto(s)));
// El `set` de App, con un React mínimo: aplica el updater sobre el estado que haya.
const conSet=s0=>{ const caja={s:s0};
  caja.set=vm.runInNewContext("(function(useCallback,setStateRaw){"+trozo("const set=useCallback((updater,edited=true)","\n  // En el propio commit")+";return set;})",c)(f=>f,f=>{ caja.s=f(caja.s); });
  return caja; };
const frio=s=>{ c.mcSaveRaw(c.mcStateKey(),json(s)); return c.loadState(); };
const congela=o=>{ if(o&&typeof o==="object"&&!Object.isFrozen(o)){ Object.freeze(o); Object.values(o).forEach(congela); } return o; };
const estado=mas=>Object.assign(json(c.buildEmpty()),{onboarded:true},mas);

/* ---- H1 · el mes cambia con la app abierta ---- */
const banco=(saldos,balanceAt)=>[{aspsp:"Banco de Sabadell",ok:true,accounts:saldos.map((v,i)=>({uid:"u"+i,iban:"ES000000000000000000000"+(i+1),name:"Cuenta "+i,currency:"EUR",balanceAt,
  balances:[{type:"ITAV",amount:String(v),currency:"EUR"}]}))}];
const VERDAD=21350.75, SALDOS=[15200.5,6150.25], GASTO=3000;
// Leída el 28/11 con 3.000 ya gastados en noviembre: el banco dice 21.350,75 y no se mueve más.
function noviembre(balanceAt){
  pon("2026-11-03T11:00:00Z");
  let s=c.applyBankBalances(estado(),banco([SALDOS[0]+GASTO,SALDOS[1]],balanceAt&&"2026-11-03T11:00:00Z")).state;
  s=c.promoteObAccount(s,totales(s,"",f=>f()),s.obAccounts[0].key,"diario");
  s=Object.assign({},s,{settings:Object.assign({},s.settings,{expenseBanks:["sabadell"]}),
    expenses:[{id:"g1",uuid:"g1",merchant:"Pago inventado",category:"otros",amount:GASTO,date:"2026-11-10T10:00:00.000Z",source:"ob",ent:"sabadell"}]});
  pon("2026-11-28T11:00:00Z");
  s=frio(c.applyBankBalances(s,banco(SALDOS,balanceAt&&"2026-11-28T11:00:00Z")).state);
  assert.equal(liquido(s),VERDAD,"el 28/11 se pinta lo del banco");
  return s;
}
const DIC1="2026-12-01T08:00:00Z";

test("H1a: la app viva al cambiar de mes sigue pintando el saldo del banco (antes 24.350,75)",()=>{
  const a=conSet(congela(noviembre())); pon(DIC1);
  a.set(s=>s,false);                       // lo que hace `pasaDia` al volver a la app
  assert.equal(liquido(a.s),VERDAD);
  assert.equal(a.s.trAnchor,"2026-12");
  const cerrado=a.s; a.set(s=>s,false);
  assert.equal(a.s,cerrado,"el mismo mes no se vuelve a cerrar ni cambia de objeto");
  assert.equal(liquido(frio(a.s)),VERDAD,"y el arranque siguiente tampoco");
});

test("H1b: leer el banco con la app viva y reiniciar después no resta noviembre dos veces (antes 18.350,75)",()=>{
  const a=conSet(noviembre()); pon(DIC1);
  a.set(s=>c.applyBankBalances(s,banco(SALDOS)).state);
  assert.equal(liquido(a.s),VERDAD);
  assert.equal(liquido(frio(a.s)),VERDAD);
});

test("H1b: un estado ya leído en diciembre con el mes sin cerrar (cliente anterior) se cierra sin restarlo",()=>{
  const s0=noviembre(true); pon(DIC1);
  const s=c.applyBankBalances(s0,banco(SALDOS,DIC1)).state;   // sin pasar por `set`
  assert.equal(s.trAnchor,"2026-11");
  const f=frio(s);
  assert.equal(liquido(f),VERDAD);
  assert.equal(f.trAnchor,"2026-12");
});

test("H1: cierra varios meses, deja quieto el estado de React y no toca nada si no hay mes que cerrar",()=>{
  const s=congela(noviembre()); pon("2027-02-02T08:00:00Z");
  const r=c.cierraMesEnCaliente(s);
  assert.equal(liquido(r),VERDAD); assert.equal(r.trAnchor,"2027-02");
  assert.equal(s.trAnchor,"2026-11");
  assert.equal(c.cierraMesEnCaliente(r),r);
  assert.equal(c.cierraMesEnCaliente(null),null);
  const sinAncla=estado({trAnchor:undefined}); assert.equal(c.cierraMesEnCaliente(sinAncla),sinAncla);
});

test("H1: el aporte mensual a la inversión del cierre tampoco muta la posición de React",()=>{
  const s=congela(estado({trAnchor:"2026-11",accounts:[{id:"t",ent:"trade_republic",role:"diario",spendFrom:true,value:1000,monthlyInvest:50,monthlyInvestTo:"f"}],
    investments:[{id:"f",ent:"trade_republic",name:"Fondo",shares:10,value:1000,cost:900,cur:"EUR"}]}));
  pon(DIC1); const r=c.cierraMesEnCaliente(s);
  assert.deepEqual([r.accounts[0].value,r.investments[0].value,r.investments[0].shares],[950,1050,10.5]);
  assert.deepEqual([s.accounts[0].value,s.investments[0].value],[1000,1000]);
});

test("H1: cada cambio de día de App pasa por el cierre, y la medianoche también",()=>{
  assert.equal(app.split("setCalendarDay(").length-1,1,"solo `pasaDia` cambia el día");
  assert.match(app,/const pasaDia=function\(\)\{ setCalendarDay\(madridDay\(\)\); set\(function\(s\)\{ return s; \},false\); \};/);
  assert.equal(app.split("pasaDia();").length-1,4,"las tres vueltas a la app y la medianoche");
});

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

/* ---- H4 y H3 · «Mi ciclo» y los cargos de calendario ---- */
const fila=(id,date,amount,merchant,category)=>({id,uuid:id,date,amount,merchant,category,ent:"caixabank",source:"ob",extId:"x-"+id});
const ciclo=(mas,filas)=>{ const v=json(c.buildEmpty()), hasta=reloj.t;
  return Object.assign(v,{onboarded:true,budget:650,settings:Object.assign({},v.settings,{expenseBanks:["caixabank"],budgetCycle:true}),
    accounts:[{id:"a1",ent:"caixabank",name:"Diaria",role:"ambos",spendFrom:true,value:3000}]},json(mas),{expenses:filas.filter(f=>Date.parse(f.date)<=hasta)}); };
const mide=(iso,mas,filas)=>{ pon(iso); const s=ciclo(mas,filas), G=c.monthBudgetStats(s,null,null,null,c.budgetPeriodOf(s)), L=c.limiteDeStats(G,s), I=c.dashboardBudgetStats(s), P=c.planReparto(s,{});
  return {deu:P.deu/100,rec:P.rec/100,libre:P.libre/100,gastos:eur(L.budget),inicio:eur(I.budget),queda:eur(I.remaining)}; };
const nominas=dd=>["06","07","08"].map((m,i)=>fila("n"+i,"2026-"+m+"-"+dd+"T08:40:00.000Z",-1500,"Nómina Empresa SL","ingreso"));
const COMPRA=fila("g1","2026-06-25T10:00:00.000Z",60,"Mercadona","super");

test("H4: «Mi ciclo» no aparta la cuota de un mes anterior a la primera del plan (antes 125 de más el 1/07)",()=>{
  pon("2026-06-15T10:00:00Z"); const d=Object.assign(json(c.deudaAPlazos(300,50,2,"caixabank",15,"Tele")),{restarPres:true}), f=nominas("06").concat([COMPRA]);
  const en=iso=>mide(iso,{debts:[d]},f), antes={deu:0,rec:0,libre:1440,gastos:650,inicio:650,queda:590};
  assert.deepEqual(en("2026-06-30T21:30:00Z"),antes);
  assert.deepEqual(en("2026-06-30T22:30:00Z"),antes,"pasar de las 23:30 a las 00:30 no cambia nada");
  const julio=en("2026-07-10T10:00:00Z"), agosto=en("2026-08-10T10:00:00Z");
  assert.deepEqual([julio.deu,julio.gastos,julio.inicio,agosto.deu],[125,525,525,125],"en tres ciclos, los 250 que se deben");
});

test("H4: con la cuota antes del día de cobro, la primera sí es del ciclo que ya había empezado",()=>{
  pon("2026-06-15T10:00:00Z"); const d=json(c.deudaAPlazos(300,50,2,"caixabank",3,"Tele")), f=nominas("06").concat([COMPRA]);
  assert.deepEqual(["2026-06-30T21:30:00Z","2026-06-30T22:30:00Z","2026-07-10T10:00:00Z","2026-08-10T10:00:00Z"].map(i=>mide(i,{debts:[d]},f).deu),[125,125,125,0]);
});

test("H4: una deuda ya empezada y un préstamo sin plazo siguen contando el mes anterior",()=>{
  pon("2026-07-03T10:00:00Z"); const hoy=ymHoy(), f=nominas("20").concat([COMPRA]);
  const deu=d=>mide("2026-07-03T10:00:00Z",{debts:[Object.assign({id:"d",name:"Sofá",value:1200,monthly:100,day:25,account:"caixabank"},d)]},f).deu;
  assert.equal(deu({months:12,asOf:hoy}),0,"alta normal este mes: la del 25/06 no existió");
  assert.equal(deu({months:12,asOf:hoy-3}),100);
  assert.equal(deu({months:12}),100,"sin ancla guardada no se sabe cuándo empezó: como siempre");
  assert.equal(deu({asOf:hoy}),100,"sin plazo, el ancla es solo la fecha del saldo");
});

// Nómina del 23/10; la siguiente se retrasa. Alquiler de 500 el 26 y, si se pide, una cuota de 95 el 27, cobrados los dos meses.
const ALQ=dd=>({id:"r1",name:"Alquiler Ejemplo",amount:500,day:dd,freq:"mes",account:"caixabank",category:"vivienda"});
const COCHE={id:"d1",name:"Prestamo coche",value:900,monthly:95,months:12,day:27,asOf:2026*12+9,account:"caixabank"};
const hueco=(iso,{nomina,dd=26,cuota,deuda,sinCobro}={})=>{ pon(iso); const k=(id,date,n,m,cat)=>fila(id,date+"T07:00:00.000Z",n,m,cat), D=String(dd).padStart(2,"0");
  const s=ciclo({budget:1200,fixed:[ALQ(dd)],debts:cuota?[Object.assign({},COCHE,deuda)]:[]},[k("n1","2026-10-23",-1500,"Nómina Empresa SL","ingreso"),k("g1","2026-11-26",60,"Mercadona","super")]
    .concat(["2026-10-"+D,"2026-11-"+D,"2026-12-"+D].filter(f=>f>="2026-10-23"&&!sinCobro).map((f,i)=>k("a"+i,f,500,"ALQUILER EJEMPLO","vivienda")),
      cuota?["2026-10-27","2026-11-27"].map((f,i)=>Object.assign(k("q"+i,f,95,"PRESTAMO COCHE","deudas"),{debtId:"d1"})):[], nomina?[k("n2",nomina,-1500,"Nómina Empresa SL","ingreso")]:[]));
  s.budget=1200; return c.planReparto(s,{}); };
const rep=P=>[P.rec,P.deu,P.gastado,P.libre].map(x=>x/100);

test("H3: con la nómina retrasada, el recibo y la cuota que ya han caído cuentan en el reparto (antes Libre 940)",()=>{
  assert.deepEqual(rep(hueco("2026-11-20T11:00:00Z")),[500,0,0,1000],"en fecha");
  assert.deepEqual(rep(hueco("2026-11-24T11:00:00Z")),[500,0,0,1000],"el del 26 aún no ha llegado");
  assert.equal(hueco("2026-11-26T11:00:00Z").rec,100000,"el mismo día ya cuenta");
  assert.deepEqual(rep(hueco("2026-11-28T11:00:00Z")),[1000,0,60,440]);
  const P=hueco("2026-11-28T11:00:00Z",{cuota:true});
  assert.deepEqual(rep(P),[1000,190,60,250]); assert.equal(P.nDeu,2);
  assert.equal(P.trozos.reduce((a,x)=>a+x.c,0),P.entra,"cada euro en un trozo");
});

test("H3: al llegar la nómina, el ciclo nuevo no los vuelve a contar",()=>{
  assert.deepEqual(rep(hueco("2026-12-01T11:00:00Z",{nomina:"2026-11-30",cuota:true})),[500,95,0,905]);
  assert.deepEqual(rep(hueco("2026-11-28T11:00:00Z",{nomina:"2026-11-23",cuota:true})),[500,95,60,845],"a tiempo, como siempre");
  // El recibo del mismo día en que llega la nómina es del ciclo nuevo, una vez.
  assert.equal(hueco("2026-11-28T11:00:00Z",{nomina:"2026-11-26"}).rec,50000);
});

test("H3: si el retraso entra en un tercer mes, sus recibos también cuentan",()=>{
  assert.equal(hueco("2026-12-03T11:00:00Z",{dd:2}).rec,100000,"2/11 y 2/12");
  assert.equal(hueco("2026-12-03T11:00:00Z",{dd:5}).rec,50000,"el del 5/12 aún no ha llegado");
});

test("H3: sin cobrar cuenta como pendiente, y el límite baja una sola cuota",()=>{
  const P=hueco("2026-11-28T11:00:00Z",{sinCobro:true}); assert.equal(P.rec,100000);
  const R=hueco("2026-11-28T11:00:00Z",{cuota:true,deuda:{restarPres:true}});
  assert.equal(R.reservaDeudas,9500,"el presupuesto es de un mes: incluye una cuota"); assert.equal(R.deu,19000);
});

test("H3: dos cuotas de la misma deuda en el ciclo son una sola línea en Deudas, con las dos sumadas",()=>{
  const P=hueco("2026-11-28T11:00:00Z",{cuota:true}), d=json(P.deudas); assert.equal(d.length,1);
  assert.deepEqual([d[0].id,d[0].c,d[0].una,d[0].pagadoC,d[0].faltaC,d[0].pagada],["d1",19000,9500,19000,0,true]);
  const uno=json(hueco("2026-11-20T11:00:00Z",{cuota:true}).deudas); assert.deepEqual([uno.length,uno[0].c,uno[0].una],[1,9500,undefined]);
});

/* ---- H2 · sin cuenta de gasto diario ---- */
const ALQUILER=[{id:"r1",name:"Alquiler",amount:500,day:5,freq:"mes",account:"sabadell",category:"vivienda"}];
const DIARIA={id:"d1",ent:"bbva",name:"De otro banco",role:"diario",spendFrom:true,value:1000};
// 5.000 el 28/11, tecleados o leídos del banco, en una cuenta que solo lleva el recibo de 500 del día 5.
function soloRecibos({leida,diaria,mas}={}){
  pon("2026-11-28T11:00:00Z");
  const otras=diaria?[DIARIA]:[];
  if(leida){
    const s=c.applyBankBalances(estado(Object.assign({fixed:ALQUILER,_dynBalAnchored:true,accounts:otras},mas)),banco([5000])).state;
    return frio(c.promoteObAccount(s,totales(s,"",f=>f()),s.obAccounts[0].key,"fijos"));
  }
  const s=estado(Object.assign({fixed:ALQUILER,_dynBalAnchored:true,accounts:otras.concat([{id:"r",ent:"sabadell",name:"Recibos",role:"fijos",value:0}])},mas));
  return frio(c.manualBalanceWrite(s,[{id:"r",typed:5000,expected:c.manualBalanceTarget(s.accounts.find(a=>a.id==="r"))}]));
}
const deRecibos=s=>eur(liquido(s)-(s.accounts.some(a=>a.id==="d1")?1000:0));
const FECHAS=["2026-12-10T08:00:00Z","2027-01-10T08:00:00Z"];

test("H2: una cuenta de recibos cierra sus meses sin cuenta de gasto diario (antes 5.000 siempre)",()=>{
  for(const leida of [false,true]) for(const diaria of [false,true]){
    let s=soloRecibos({leida,diaria}); const r=[deRecibos(s)];
    for(const f of FECHAS){ pon(f); s=frio(s); r.push(deRecibos(s)); }
    assert.deepEqual(r,[5000,4500,4000],"leída "+leida+", con diaria "+diaria);
    assert.equal(s.trAnchor,"2027-01");
  }
});

test("H2: con la app abierta también, y un mes ya cerrado no se repite",()=>{
  const a=conSet(congela(soloRecibos())); pon(FECHAS[0]); a.set(s=>s,false);
  assert.equal(deRecibos(a.s),4500); const s=a.s; a.set(x=>x,false); assert.equal(a.s,s);
  assert.equal(deRecibos(frio(a.s)),4500); pon("2027-03-10T08:00:00Z"); assert.equal(deRecibos(frio(a.s)),3000,"tres meses de golpe");
});

test("H2: recién estrenada la app, sin ningún arranque de por medio, también cierra",()=>{
  pon("2026-11-28T11:00:00Z"); const s0=estado({fixed:ALQUILER,_dynBalAnchored:true,accounts:[{id:"r",ent:"sabadell",name:"Recibos",role:"fijos",value:0}]});
  const a=conSet(c.manualBalanceWrite(s0,[{id:"r",typed:5000,expected:c.manualBalanceTarget(s0.accounts[0])}]));
  pon(FECHAS[0]); a.set(s=>s,false); assert.equal(deRecibos(a.s),4500);
});

test("H2: un estado de antes, con el mes parado hace tiempo, solo se pone al día: no resta de golpe lo atrasado",()=>{
  const s=json(soloRecibos({mas:{trAnchor:"2026-06"}})); delete s._mesCerrado; s.trAnchor="2026-06"; pon(FECHAS[0]);
  const antes=deRecibos(s), f=frio(s);
  assert.equal(deRecibos(f),antes,"al actualizar no se mueve"); assert.equal(f.trAnchor,"2026-12");
  pon(FECHAS[1]); assert.equal(deRecibos(frio(f)),antes-500,"y desde ahí cierra cada mes");
});

test("H2: el arranque que pone el mes al día lo deja escrito, aunque luego no se toque nada",()=>{
  const m=new Map(); c.localStorage={getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{ m.set(k,String(v)); },removeItem:k=>{ m.delete(k); }};
  try{
    const s=json(soloRecibos()); delete s._mesCerrado; pon(FECHAS[0]); c.mcSaveRaw(c.mcStateKey(),s);
    c.loadState(); const g=c.mcLoadRaw(c.mcStateKey()); assert.deepEqual([g.trAnchor,g._mesCerrado],["2026-12","2026-12"]);
    pon(FECHAS[1]); assert.equal(deRecibos(c.loadState()),4500,"enero ya cierra diciembre");
  }finally{ delete c.localStorage; }
});

test("H2: si otro cliente mueve el mes por su cuenta, el sello no casa y no se cierra a ciegas",()=>{
  const s=json(soloRecibos()); s.trAnchor="2026-08"; pon(FECHAS[0]);
  assert.equal(deRecibos(frio(s)),5000);
});

test("H2: quitar la cuenta de gasto diario no para los cierres",()=>{
  let s=soloRecibos({diaria:true}); s=Object.assign({},s,{accounts:s.accounts.filter(a=>a.id!=="d1")});
  pon(FECHAS[0]); assert.equal(deRecibos(frio(s)),4500);
});

test("H2: el sobre de efectivo arrastra sus compras sin cuenta de gasto diario",()=>{
  pon("2026-11-10T11:00:00Z");
  let s=frio(estado({_dynBalAnchored:true,accounts:[{id:"e",ent:"efectivo",name:"Efectivo",role:"fijos",value:200}],
    expenses:[{id:"c1",uuid:"c1",merchant:"Mercado",category:"super",amount:30,date:"2026-11-10T10:00:00.000Z",ent:"efectivo"}]}));
  assert.equal(liquido(s),170); pon(FECHAS[0]); s=frio(s); assert.equal(liquido(s),170); assert.equal(s.accounts.length,1);
  pon(FECHAS[1]); assert.equal(liquido(frio(s)),170);
});
