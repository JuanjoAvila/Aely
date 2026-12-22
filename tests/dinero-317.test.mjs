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
// Los mismos pasos que la bajada de App: fusiona a tres, cierra lo que falte y pasa por `set`.
const baja=(a,nube,gastos)=>a.set(s=>{ const r=c.estadoSyncPull(s,json(nube),"u","r",true,false), b=Object.assign({},s,json(nube),{expenses:gastos||s.expenses});
  if(r.fusion) r.fusion.claves.forEach(k=>{ b[k]=r.fusion.estado[k]; });
  return c.reconcileTR(json(Object.assign(b,{_stateSync:r._stateSync}))); },false);
const conBase=s=>Object.assign(s,{_stateSync:{owner:"u",base:c.estadoSyncBase(s)}});
const llega=(a,...g)=>a.set(x=>Object.assign({},x,{expenses:x.expenses.concat(g)}),false);
const nombra=a=>a.set(x=>Object.assign({},x,{accounts:x.accounts.map(y=>Object.assign({},y,{name:"Otro nombre"}))}));
const reinicia=a=>{ a.s=frio(a.s); };
const teclea=(x,v)=>c.manualBalanceWrite(x,[{id:"d",typed:v,expected:c.manualBalanceTarget(x.accounts[0])}]);
const NOV="2026-11-02T10:00:00Z", DIC="2026-12-02T10:00:00Z";
const cerradoEn=(iso,s)=>{ const a=conSet(congela(s||octubre())); pon(iso); a.set(x=>x,false); return a; };

test("H1: el cierre con la app abierta no compite con lo que otro móvil tecleó en octubre (antes 2.000 y 5.083,15)",()=>{
  for(const paso of [()=>{},nombra,reinicia]){
    const s=conBase(octubre()), nube=json(s); nube.accounts[0].saldoLeidoAt="2026-10-28T10:00:00.000Z"; nube.accounts[0].value=1700;
    const a=cerradoEn(NOV,s); assert.equal(saldo(a.s,"d"),1968.89);
    paso(a); baja(a,nube);
    assert.deepEqual([a.s.trAnchor,saldo(a.s,"d")],["2026-11",1668.89]);
  }
});

test("H1: si el cierre ya se subió, la bajada no lo repite, ni deshace un saldo tecleado después",()=>{
  const a=cerradoEn(NOV), nube=json(a.s); a.s=conBase(json(a.s));
  baja(a,nube); assert.equal(saldo(a.s,"d"),1968.89);
  a.set(x=>teclea(x,1500)); baja(a,nube); assert.equal(saldo(a.s,"d"),1500);
});

/* Poner al día lo de la nube no le presta claves de este móvil: sin su libro de Round up, la nube parecía tener ya sumado el aviso. */
test("H1: lo que la nube no trae sigue faltando al fusionar, cambie o no el mes",()=>{
  for(const [ym,dia] of [["2026-11","2026-11-20T10:00:00Z"],["2026-10",NOV]]){
    pon(dia);
    const s=conBase(Object.assign(octubre(),{trAnchor:ym,investments:[{id:"a",name:"A",value:100,shares:1},{id:"b",name:"B",value:100,shares:1}]})), nube=json(s);
    s.investments[0]={id:"a",name:"A",value:112.96,shares:1.1}; s.trRecompensas={x:12.96};
    nube.investments[1]={id:"b",name:"B",value:200,shares:2};
    const f=c.estadoSyncPull(c.cierraMesEnCaliente(s),nube,"u","r",true,false).fusion;
    assert.deepEqual(json(f.estado.investments.map(i=>i.value)),[100,200]);
    assert.equal(f.estado.trRecompensas,undefined);
  }
});

test("H1: dos meses seguidos sin subir, con un precio nuevo en medio, se fusionan con el mes de la nube",()=>{
  const s=octubre(); s.investments=[{id:"f",name:"Fondo",shares:1,value:100}]; conBase(s); const nube=json(s); nube.accounts[0].value=1700;
  const a=cerradoEn(NOV,s);
  a.set(x=>Object.assign({},x,{investments:x.investments.map(i=>Object.assign({},i,{value:101}))}),false);
  pon(DIC); a.set(x=>x,false); baja(a,nube);
  assert.deepEqual([a.s.trAnchor,saldo(a.s,"d"),a.s.investments[0].value],["2026-12",1668.89,101]);
});

/* El gasto atrasado de un mes ya cerrado, con lo que antes lo perdía: cambiar solo el nombre de la cuenta,
   reiniciar o subir el estado (1.968,89 en vez de 1.958,89). */
test("H1: un gasto atrasado se resta una sola vez aunque antes se cambie el nombre, se reinicie o se suba",()=>{
  const sube=a=>{ a.s=conBase(json(a.s)); };
  for(const iso of [NOV,DIC]) for(const pasos of [[],[nombra],[reinicia],[sube],[nombra,reinicia,sube,nombra]]){
    const a=cerradoEn(iso); pasos.forEach(f=>f(a)); assert.equal(saldo(a.s,"d"),1968.89);
    llega(a,tarde); assert.equal(saldo(a.s,"d"),1958.89,iso+" "+pasos.map(f=>f.name));
    pasos.forEach(f=>f(a)); a.set(x=>Object.assign({},x,{expenses:x.expenses.slice()}),false); reinicia(a);
    assert.equal(saldo(a.s,"d"),1958.89,"repetir no descuenta dos veces");
  }
});

test("H1: borrar o corregir el gasto atrasado devuelve lo justo",()=>{
  const a=cerradoEn(NOV); nombra(a); llega(a,tarde);
  a.set(x=>Object.assign({},x,{expenses:x.expenses.map(e=>e.id==="t"?Object.assign({},e,{amount:25.5}):e)}));
  assert.equal(saldo(a.s,"d"),1943.39); reinicia(a);
  a.set(x=>Object.assign({},x,{expenses:x.expenses.filter(e=>e.id!=="t")})); assert.equal(saldo(a.s,"d"),1968.89);
});

test("H1: con el banco leído o el saldo tecleado después, el gasto atrasado ya va dentro y no se carga otra vez",()=>{
  for(const antes of [true,false]){
    const a=cerradoEn(NOV); nombra(a); if(antes) llega(a,tarde);
    a.set(x=>teclea(x,1500)); if(!antes) llega(a,tarde);
    assert.equal(saldo(a.s,"d"),1500); reinicia(a); assert.equal(saldo(a.s,"d"),1500);
    pon(DIC); a.set(x=>x,false); llega(a,Object.assign({},tarde,{id:"t2",uuid:"t2",extId:"t2"}));
    assert.equal(saldo(a.s,"d"),1500,"tampoco al cerrar el mes siguiente");
  }
  const b=conSet(noviembre(true)), leer=()=>b.set(x=>c.applyBankBalances(x,banco(SALDOS,DIC1)).state);
  pon(DIC1); b.set(x=>x,false); nombra(b);
  llega(b,{id:"t",uuid:"t",merchant:"Compra tardía",category:"otros",amount:10,date:"2026-11-29T10:00:00.000Z",source:"ob",ent:"sabadell"});
  assert.equal(liquido(b.s),eur(VERDAD-10),"posterior a la lectura del 28/11: se resta"); leer(); assert.equal(liquido(b.s),VERDAD,"y manda la lectura");
  leer(); reinicia(b); assert.equal(liquido(b.s),VERDAD);
});

/* El banco puede dar el saldo de una sola cuenta, sin hora para el enlace entero: vale la de esa cuenta (23/12/2026). */
const tardio={id:"t",uuid:"t",merchant:"Compra tardía",category:"otros",amount:35,date:"2026-11-29T10:00:00.000Z",source:"ob",ent:"sabadell"};
const lee1=(b,v,hora,falla)=>b.set(x=>c.applyBankBalances(x,banco(v,hora).map(l=>Object.assign(l,{accounts:l.accounts.map((y,i)=>i===falla?Object.assign(y,{ok:false,balances:[]}):y)}))).state);
const dosCuentas=()=>{ let s=noviembre(true); s=c.promoteObAccount(s,totales(s,"",f=>f()),s.obAccounts[0].key,"fijos"); s=c.applyBankBalances(s,banco(SALDOS,"2026-11-28T11:00:00Z")).state; const b=conSet(s); pon(DIC1); b.set(x=>x,false); return b; };
const valores=b=>b.s.accounts.map(x=>saldo(b.s,x.id));
test("H1: leída solo la cuenta de gasto, el cargo atrasado no se resta otra vez, llegue antes o después",()=>{
  for(const nuevo of [SALDOS[0]-35,SALDOS[0]]) for(const antes of [true,false]) for(const paso of [()=>{},nombra,reinicia]){
    const b=dosCuentas(), otra=json(b.s.accounts[1]);
    if(antes) llega(b,tardio);
    lee1(b,[nuevo,1],DIC1,1); paso(b); if(!antes) llega(b,tardio);
    assert.deepEqual(valores(b),[eur(nuevo),SALDOS[1]],nuevo+" "+antes);
    assert.deepEqual(json(b.s.accounts[1].anclaReglas),otra.anclaReglas,"la no leída conserva su hora");
    assert.equal(b.s.accounts[1].balanceStale,true); lee1(b,[nuevo,1],DIC1,1); reinicia(b); assert.deepEqual(valores(b),[eur(nuevo),SALDOS[1]]);
  }
});
test("H1: si la que se quedó sin leer es la de gasto, el cargo atrasado se resta una vez",()=>{
  for(const antes of [true,false]){
    const b=dosCuentas(); if(antes) llega(b,tardio); lee1(b,[1,7000],DIC1,0); if(!antes) llega(b,tardio);
    assert.deepEqual(valores(b),[eur(SALDOS[0]-35),7000]); reinicia(b); assert.deepEqual(valores(b),[eur(SALDOS[0]-35),7000]);
  }
});
test("H1: una hora vieja, ausente o futura no acredita que el cargo ya estuviera en el saldo",()=>{
  for(const hora of ["2026-11-28T11:00:00Z",undefined,"2031-01-01T00:00:00Z"]){
    const b=dosCuentas(); lee1(b,SALDOS,hora); llega(b,tardio); assert.equal(valores(b)[0],eur(SALDOS[0]-35),String(hora));
    lee1(b,[SALDOS[0]-35,SALDOS[1]],DIC1); assert.equal(valores(b)[0],eur(SALDOS[0]-35)); reinicia(b); assert.equal(valores(b)[0],eur(SALDOS[0]-35),"y la lectura buena manda");
  }
  // El reloj del móvil, dos minutos por detrás del servidor: esa hora sí vale.
  const b=dosCuentas(); lee1(b,SALDOS,"2026-12-01T08:02:00Z"); llega(b,tardio); assert.equal(valores(b)[0],SALDOS[0]);
});
test("H1: con el puente de Trade Republic manda su lectura, no la hora que dejó antes el banco",()=>{
  const puente=(x,v)=>c.applyTrCash(x,v,totales(x,"",f=>f()));
  for(const nuevo of [965,1000]) for(const antes of [true,false]){
    pon("2026-11-28T11:00:00Z");
    const s=estado({trAnchor:"2026-11",_netoUnaCuenta:true,_dynBalAnchored:true,accounts:[{id:"t",ent:"trade_republic",name:"TR",role:"diario",spendFrom:true,value:1000,balSaldo:1000,anclaReglas:c.selloAncla(1000,"2026-11-10T10:00:00Z")}]});
    s.settings.expenseBanks=["trade_republic"]; s.settings.brokersOn=["trade_republic"];
    const b=conSet(puente(s,1000)), cargo=()=>llega(b,Object.assign({},tardio,{ent:"trade_republic"})); pon(DIC1); b.set(x=>x,false);
    if(antes){ cargo(); assert.equal(saldo(b.s,"t"),965,"posterior a la lectura del puente: se resta"); }
    b.set(x=>puente(x,nuevo)); if(!antes) cargo();
    assert.equal(saldo(b.s,"t"),nuevo); reinicia(b); assert.equal(saldo(b.s,"t"),nuevo);
  }
});

test("H1: el histórico anterior a la lectura, o de una cuenta que no ha cerrado ningún mes, no mueve el saldo",()=>{
  const viejo=Object.assign({},tarde,{date:"2026-09-15T08:00:00.000Z"});
  const a=conSet(octubre()); llega(a,viejo); assert.equal(saldo(a.s,"d"),1968.89);
  const s=octubre(); s.accounts[0].saldoLeidoAt="2026-10-22T10:00:00.000Z";
  const b=cerradoEn(NOV,s); llega(b,viejo,Object.assign({},tarde,{id:"u",uuid:"u",extId:"u",date:"2026-10-21T08:00:00.000Z"}));
  assert.equal(saldo(b.s,"d"),1968.89);
});

test("H1: la fila que baja de otro móvil trae lo que ya restó; una de la versión anterior no se descuadra",()=>{
  const otro=cerradoEn(NOV,conBase(octubre())); llega(otro,tarde);
  const junto=cerradoEn(NOV,conBase(octubre())); baja(junto,otro.s,otro.s.expenses); assert.equal(saldo(junto.s,"d"),1958.89,"el gasto baja con la fila");
  const a=cerradoEn(NOV,conBase(octubre())); baja(a,otro.s); llega(a,tarde); assert.equal(saldo(a.s,"d"),1958.89,"o llega después");
  const antes=cerradoEn(NOV,conBase(octubre())); llega(antes,tarde); baja(antes,otro.s); assert.equal(saldo(antes.s,"d"),1958.89,"o ya estaba aquí");
  // El móvil sin actualizar arrastra el campo sin mirarlo: tecleó 900 y aquí manda su saldo.
  const vieja=json(a.s); vieja.accounts[0].value=900; a.s=conBase(json(a.s)); baja(a,vieja);
  assert.equal(saldo(a.s,"d"),900); reinicia(a); assert.equal(saldo(a.s,"d"),900);
  // Y una fila cerrada por él, sin el campo, se queda como la dejó.
  const sin=json(a.s); sin.accounts.forEach(x=>{ delete x.cierreGasto; }); const b=conSet(sin); b.set(x=>x,false); assert.equal(saldo(b.s,"d"),900);
});

test("H1: el sobre de efectivo también resta su compra atrasada, esté o no entre los bancos de gasto",()=>{
  for(const bancos of [["bbva"],["bbva","efectivo"]]){
    const s=octubre(); s.settings.expenseBanks=bancos; s.accounts.push({id:"e",ent:"efectivo",name:"Sobre",role:"fijos",value:200});
    const a=cerradoEn(NOV,s); nombra(a); reinicia(a); assert.equal(saldo(a.s,"e"),200);
    llega(a,Object.assign({},tarde,{source:"manual",ent:"efectivo"}));
    assert.deepEqual([saldo(a.s,"e"),saldo(a.s,"d")],[190,1968.89],bancos.join()); reinicia(a); assert.equal(saldo(a.s,"e"),190);
  }
});

test("H1: un gasto de octubre que llega con el mes ya cerrado en caliente se resta, una vez",()=>{
  const a=conSet(congela(octubre())); pon("2026-11-02T10:00:00Z"); a.set(x=>x,false);
  a.set(x=>Object.assign({},x,{expenses:x.expenses.concat(tarde)}),false);
  assert.equal(saldo(a.s,"d"),1958.89); a.set(x=>Object.assign({},x,{expenses:x.expenses.slice()}),false);
  assert.equal(saldo(a.s,"d"),1958.89); assert.equal(saldo(frio(a.s),"d"),1958.89);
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
  assert.equal(app.split("pasaDia();").length-1,3,"las tres vueltas a la app");
  assert.match(app,/setTimeout\(pasaDia, new Date\(\)\.setHours\(24,0,0,500\)-Date\.now\(\)\);[^\n]*\},\[calendarDay\]\);/,"y la medianoche, que se rearma cada día");
});

test("H1: sin cuenta de gasto diario no hay mes que cerrar, y un `set` que no cambia nada no crea otro estado",()=>{
  pon("2026-12-05T10:00:00Z"); const s=congela(estado({trAnchor:"2026-11",accounts:[{id:"r",ent:"sabadell",role:"fijos",value:5000}]}));
  assert.equal(c.cierraMesEnCaliente(s),s);
  const a=conSet(s); a.set(x=>x,false); assert.equal(a.s,s,"si no, toda la app se repintaba con cada aviso, para siempre");
});
