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
const ymHoy=()=>{ const p=c.madridYmdParts(reloj.t); return p.y*12+p.m-1; };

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

/* La app viva cierra el mes ANTES de bajar lo del otro móvil. Datos inventados: 2.000 de base, 31,11 gastados en octubre. */
const octubre=()=>{ pon("2026-10-20T10:00:00Z");
  const s=estado({trAnchor:"2026-10",_netoUnaCuenta:true,_dynBalAnchored:true,accounts:[{id:"d",ent:"bbva",name:"D",role:"diario",spendFrom:true,value:2000},{id:"r",ent:"sabadell",name:"R",role:"fijos",value:5000}],
    expenses:[{id:"g",uuid:"g",merchant:"Compra inventada",category:"otros",amount:31.11,date:"2026-10-25T08:00:00.000Z",source:"ob",extId:"e",ent:"bbva"}]});
  s.settings.expenseBanks=["bbva"]; return s; };
const tarde={id:"t",uuid:"t",merchant:"Compra tardía",category:"otros",amount:10,date:"2026-10-30T08:00:00.000Z",source:"ob",extId:"t",ent:"bbva"};
// Los mismos pasos que la bajada de App: reabre lo que cerró solo este móvil, fusiona y cierra.
const baja=(s,nube)=>{ const p=c.reabreMesEnCaliente(s,true), f=c.fusionarEstado3(p._stateSync.base,p,json(nube),{localNewer:false}).estado;
  return c.reconcileTR(Object.assign({},f,{expenses:s.expenses})); };

test("H1: el cierre con la app abierta no compite con lo que otro móvil tecleó en octubre (antes 2.000 y 5.083,15)",()=>{
  const s=octubre(); s._stateSync={owner:"u",base:c.estadoSyncBase(s)};
  const nube=json(s); nube.accounts[0].name="Otro nombre"; nube.accounts[0].saldoLeidoAt="2026-10-28T10:00:00.000Z";
  const a=conSet(congela(s)); pon("2026-11-02T10:00:00Z"); a.set(x=>x,false);
  assert.equal(saldo(a.s,"d"),1968.89);
  const x=baja(congela(a.s),nube);
  assert.deepEqual([x.trAnchor,saldo(x,"d"),x.accounts[0].name],["2026-11",1968.89,"Otro nombre"]);
  assert.equal(s.accounts[0].value,2000,"reabrir no toca el estado guardado");
  assert.match(trozo("set(function(prev){\n          // Cerrar sesión mientras llega el pull","const localDeDu="),/prev=reabreMesEnCaliente\(prev,true\);/,"la bajada de App reabre antes de fusionar");
});

test("H1: si el cierre ya se subió, la bajada no lo reabre",()=>{
  const a=conSet(octubre()); pon("2026-11-02T10:00:00Z"); a.set(x=>x,false);
  const s=Object.assign({},a.s,{_stateSync:{owner:"u",base:c.estadoSyncBase(a.s)}});
  assert.equal(c.reabreMesEnCaliente(s,true),s);
  const e=conSet(s); e.set(x=>c.manualBalanceWrite(x,[{id:"d",typed:1500,expected:c.manualBalanceTarget(x.accounts[0])}]));
  assert.equal(c.reabreMesEnCaliente(e.s),e.s,"ni se deshace un saldo tecleado después");
});

test("H1: un gasto de octubre que llega con el mes ya cerrado en caliente se resta, una vez",()=>{
  const a=conSet(congela(octubre())); pon("2026-11-02T10:00:00Z"); a.set(x=>x,false);
  a.set(x=>Object.assign({},x,{expenses:x.expenses.concat(tarde)}),false);
  assert.equal(saldo(a.s,"d"),1958.89); a.set(x=>Object.assign({},x,{expenses:x.expenses.slice()}),false);
  assert.equal(saldo(a.s,"d"),1958.89); assert.equal(saldo(frio(a.s),"d"),1958.89);
});

test("H1: dos meses seguidos sin subir se deshacen hasta el mes de la nube, y un precio nuevo no lo impide",()=>{
  const s=octubre(); s.investments=[{id:"f",name:"Fondo",shares:1,value:100}]; s._stateSync={owner:"u",base:c.estadoSyncBase(s)};
  const a=conSet(congela(s)); pon("2026-11-02T10:00:00Z"); a.set(x=>x,false);
  a.set(x=>Object.assign({},x,{investments:x.investments.map(i=>Object.assign({},i,{value:101}))}),false);
  pon("2026-12-02T10:00:00Z"); a.set(x=>x,false); assert.equal(a.s.trAnchor,"2026-12");
  const r=c.reabreMesEnCaliente(a.s,true); assert.deepEqual([r.trAnchor,r.accounts[0].value,r.investments[0].value],["2026-10",2000,101]);
});

test("H1: el aporte del mes a la inversión también se deshace y se repite una sola vez",()=>{
  const s=octubre(); Object.assign(s.accounts[0],{monthlyInvest:50,monthlyInvestTo:"f"}); s.investments=[{id:"f",name:"Fondo",shares:10,value:1000,cost:900,cur:"EUR"}];
  const a=conSet(congela(s)); pon("2026-11-02T10:00:00Z"); a.set(x=>x,false);
  const una=[a.s.accounts[0].value,a.s.investments[0].shares,a.s.investments[0].value];
  a.set(x=>Object.assign({},x,{expenses:x.expenses.concat(tarde)}),false);
  assert.deepEqual([eur(a.s.accounts[0].value+10),a.s.investments[0].shares,a.s.investments[0].value],una);
});

test("H1: cada cambio de día de App pasa por el cierre, y la medianoche también",()=>{
  assert.equal(app.split("setCalendarDay(").length-1,1,"solo `pasaDia` cambia el día");
  assert.match(app,/const pasaDia=function\(\)\{ setCalendarDay\(madridDay\(\)\); set\(function\(s\)\{ return s; \},false\); \};/);
  assert.equal(app.split("pasaDia();").length-1,4,"las tres vueltas a la app y la medianoche");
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

test("H4: la cuota ya cobrada de un mes anterior al ancla sigue en Recibos y en el ciclo que la pagó",()=>{
  const f=nominas("20").concat([COMPRA]), q=(id,date,mas)=>Object.assign(fila(id,date+"T07:00:00.000Z",100,"SOFA A PLAZOS","deudas"),{debtId:"d"},mas);
  const d=mas=>Object.assign({id:"d",name:"Sofá",value:1200,monthly:100,months:12,day:25,asOf:2026*12+6,account:"caixabank"},mas);   // reanclada en julio
  const de=(deuda,filas)=>{ pon("2026-07-03T10:00:00Z"); const s=ciclo({debts:[deuda]},f.concat(filas)), p=c.planChargesMonth(s,6,2026,30), P=c.planReparto(s,{});
    return [p.paidBills.filter(x=>x.kind==="debt").length,p.pendingBills.filter(x=>x.kind==="debt").length,P.deu/100,P.reservaDeudas/100,P.trozos.reduce((a,x)=>a+x.c,0)===P.entra]; };
  assert.deepEqual(de(d(),[q("q1","2026-06-25")]),[1,0,100,0,true]);
  assert.deepEqual(de(d({restarPres:true}),[q("q1","2026-06-25")]),[1,0,100,100,true],"y el límite descuenta la misma cuota");
  assert.deepEqual(de(d(),[]),[0,0,0,0,true],"sin cargo del banco no se inventa: que haya pasado el día no prueba nada");
  assert.deepEqual(de(d(),[q("q2","2026-06-25",{debtId:"otra"})])[0],0,"la cuota de otra deuda no vale");
  assert.deepEqual(de(d({day:2}),[q("q3","2026-06-30")]).slice(0,3),[0,0,100],"la 1.ª de julio cobrada dos días antes es la de julio, una vez");
});

test("H1: con el mes ya cerrado, un `set` que no cambia nada no crea otro estado, haya o no cuenta de gasto diario",()=>{
  pon("2026-12-05T10:00:00Z"); const s=congela(estado({trAnchor:"2026-11",_mesCerrado:"2026-11",accounts:[{id:"r",ent:"sabadell",role:"fijos",value:5000}]}));
  const a=conSet(s); a.set(x=>x,false); const b=a.s; assert.equal(b.trAnchor,"2026-12");
  a.set(x=>x,false); assert.equal(a.s,b,"si no, toda la app se repintaba con cada aviso, para siempre");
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

// Dos móviles: el que cierra dejó octubre sellado; el otro no cierra (versión anterior) y ancla en noviembre.
const DOS={fixed:[{id:"r1",name:"Luz Ejemplo",amount:83.15,day:12,freq:"mes",account:"sabadell",category:"vivienda"}],flows:[{id:"f1",kind:"income",name:"Ingreso Alfa",amount:910.4,day:2,freq:"mes",to:"sabadell"}]};
const enOctubre=(mas,v)=>{ pon("2026-10-20T10:00:00Z"); const s=estado(Object.assign({_dynBalAnchored:true,accounts:[{id:"r",ent:"sabadell",name:"Recibos",role:"fijos",value:0}]},DOS,mas));
  return c.manualBalanceWrite(s,[{id:"r",typed:v||3333.33,expected:c.manualBalanceTarget(s.accounts.find(a=>a.id==="r"))}]); };
const tecleaR=(s,v)=>c.manualBalanceWrite(json(s),[{id:"r",typed:v,expected:c.manualBalanceTarget(s.accounts.find(a=>a.id==="r"))}]);

test("H2: lo que teclea en noviembre un móvil que no cierra no se vuelve a cerrar aquí (antes 4.827,25)",()=>{
  let s=json(enOctubre()); assert.equal(s._mesCerrado,"2026-10"); pon("2026-11-20T12:00:00Z"); s=tecleaR(s,4000); assert.equal(s.trAnchor,"2026-10");
  pon("2026-11-20T13:00:00Z"); s=frio(s); assert.equal(saldo(s,"r"),4000);
  pon("2026-12-20T12:00:00Z"); s=frio(s); assert.equal(saldo(s,"r"),4000+910.4-83.15,"noviembre sí es lo que falta por cerrar: diciembre trae otro ingreso y otra luz");
});

test("H2: tampoco si lo tecleado coincide con lo que ya se veía",()=>{
  let s=json(enOctubre()); pon("2026-11-20T12:00:00Z"); const ve=saldo(s,"r"); s=tecleaR(s,ve); assert.equal(saldo(frio(s),"r"),ve);
});

test("H2: ni con cuenta de gasto diario (S5: 7.000 tecleados en noviembre, 7.827,25 al reiniciar)",()=>{
  let s=json(enOctubre({accounts:[DIARIA,{id:"r",ent:"sabadell",name:"Recibos",role:"fijos",value:0}]},7777.7)); pon("2026-11-03T09:00:00Z");
  s=tecleaR(s,7000); pon("2026-11-03T10:00:00Z"); assert.equal(saldo(frio(s),"r"),7000);
});

test("H2: un saldo del banco guardado sin su hora usa la de la última lectura",()=>{
  let s=json(soloRecibos({leida:true})); pon("2026-12-10T08:00:00Z"); s=json(c.applyBankBalances(s,banco([4000])).state); s.lastBankSync="2026-12-10T08:00:00.000Z";
  assert.equal(s.trAnchor,"2026-11"); assert.equal(deRecibos(frio(s)),4000);
  s.lastBankSync="2026-11-28T11:00:00.000Z"; assert.equal(deRecibos(frio(s)),3500,"leído en noviembre: diciembre lo resta");
});

test("H2: la diaria tecleada conserva su cifra, y el aporte del mes cerrado llega a la inversión",()=>{
  pon("2026-11-28T11:00:00Z"); let s=estado({_dynBalAnchored:true,accounts:[{id:"t",ent:"trade_republic",name:"T",role:"diario",spendFrom:true,value:1000,monthlyInvest:50,monthlyInvestTo:"f"}],
    investments:[{id:"f",ent:"trade_republic",name:"Fondo",shares:10,value:1000,cost:900,cur:"EUR"}]});
  pon("2026-12-03T11:00:00Z"); s=c.manualBalanceWrite(json(s),[{id:"t",typed:800,expected:c.manualBalanceTarget(s.accounts[0])}]);
  const f=frio(s); assert.deepEqual([saldo(f,"t"),f.investments[0].value],[800,1050]);
});

test("H2: lo tecleado en un mes anterior sigue cerrándose mes a mes",()=>{
  let s=json(enOctubre()); pon("2026-12-20T12:00:00Z"); assert.equal(saldo(frio(s),"r"),eur(3333.33+2*(910.4-83.15)));
});
