// Ronda 238 (revisión de dinero 237, R2): dos cuentas de recibos del MISMO banco multiplicaban lo ya
// cobrado del mes. `insumosSaldoGasto` sumaba `monthNetForAccount(ent)` una vez por cuenta y cada
// cuenta pintaba `value + paidNetByBank[ent]`: un Teléfono de 30 € bajaba 120 € el «Tienes hoy» del
// banco (1.500 → 1.380). Ahora el neto del banco lo carga UNA cuenta (`cuentaDelNetoDeBanco`) y
// pintar, re-anclar, cambiar de rol, reordenar, borrar y cerrar el mes eligen la misma.
// Se siembran dos cuentas de Sabadell, otro banco de recibos (CaixaBank) y uno de gasto diario.
// Datos inventados; reloj del 16/11/2026. Corre también con TZ=UTC.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const order=JSON.parse(read("src/build-order.json"));
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>order.map(f=>read("src/modules/"+f)).join("\n")));
vm.runInNewContext(read("src/modules/14-v4-screens.js"),c);
const AHORA=new Date("2026-11-16T12:00:00+01:00").getTime();
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };
const Y=2026,M=11,HOY=16;
const main=read("src/modules/11-app-main.js").replaceAll("\r\n","\n"),ini=main.indexOf("const totals=useMemo(()=>{"),fin=main.indexOf("\n\n  const budgetMonth=",ini);
assert(ini>=0&&fin>ini,"callback real de totals");
const totalsDe=vm.runInNewContext("(function(state,calendarDay){"+main.slice(ini,fin)+";return totals;})",c);
const cents=n=>Math.round(n*100);
const json=x=>JSON.parse(JSON.stringify(x));

const cuentas=()=>[
  {id:"sb1",ent:"sabadell",name:"Corriente",role:"fijos",value:1000},
  {id:"sb2",ent:"sabadell",name:"Ahorro",role:"fijos",value:500},
  {id:"cx",ent:"caixabank",name:"Nómina",role:"fijos",value:800},
  {id:"rv",ent:"revolut",name:"Diaria",role:"diario",value:300,spendFrom:true}];
// Teléfono del 8 sin cobro en el extracto: a mano, el calendario ya lo da por restado.
const tel={id:"tel",name:"Teléfono",amount:30,day:8,account:"sabadell",freq:"mes"};
const seg={id:"seg",name:"Seguro",amount:150,day:20,account:"sabadell",freq:"mes"};
const alq={id:"alq",name:"Alquiler",amount:650,day:1,account:"caixabank",freq:"mes"};
const luz={id:"luz",name:"Luz",amount:40,day:25,account:"caixabank",freq:"mes"};
const estado=p=>Object.assign({accounts:cuentas(),fixed:[tel,seg,alq,luz],debts:[],bankTx:[],expenses:[],oneoffs:[],flows:[],
  goals:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],settings:{expenseBanks:["revolut"]},_dynBalAnchored:true,_netoUnaCuenta:true},p);
const pintado=s=>{ const i=c.insumosSaldoGasto(s),o={}; s.accounts.forEach(a=>{ o[a.id]=cents(c.saldoCuentaMostrada(a,i)); }); return o; };
const plan=s=>{
  const T=totalsDe(s,"2026-11-16"),pack=c.planChargesMonth(s,M,Y,HOY),bancos={};
  c.planRecibosBancos(T,pack,null).forEach(b=>{ bancos[b.bank]={bal:cents(b.bal),min:cents(b.min)}; });
  return {T,bancos,llega:json(c.planRecibosLlega(T,pack))};
};

test("Cartera: el Teléfono de 30 € se resta UNA vez, en la cuenta que carga el banco",()=>{
  const s=estado();
  assert.deepEqual(pintado(s),{sb1:97000,sb2:50000,cx:15000,rv:30000});
  const i=c.insumosSaldoGasto(s);
  assert.deepEqual(json(i.paidNetByBank),{sabadell:-30,caixabank:-650},"un término por banco, no por cuenta");
  // Segunda vía: lo guardado menos lo cobrado del mes, contado una vez por banco.
  assert.equal(cents(1000+500-30),pintado(s).sb1+pintado(s).sb2);
});

test("«Tienes hoy», «¿Te llega?», la píldora y el widget dicen lo mismo que Cartera",()=>{
  const s=estado(),{T,bancos,llega}=plan(s),p=pintado(s);
  assert.equal(cents(T.bankBal.sabadell),p.sb1+p.sb2,"Tienes hoy = suma de las cuentas de Cartera");
  assert.equal(cents(T.bankBal.caixabank),p.cx);
  assert.deepEqual(bancos.sabadell,{bal:147000,min:132000},"1.470 − Seguro 150");
  assert.deepEqual(bancos.caixabank,{bal:15000,min:11000},"150 − Luz 40");
  assert.equal(cents(T.minByBank.sabadell),132000,"el mínimo que leen la píldora y el widget");
  assert.equal(cents(T.minByBank.caixabank),11000);
  assert.equal(llega.ok,true);
});

test("el orden manda solo en quién lo carga: al revés, la otra cuenta lo lleva y el banco suma igual",()=>{
  const s=estado({accounts:[cuentas()[1],cuentas()[0],cuentas()[2],cuentas()[3]]});
  assert.deepEqual(pintado(s),{sb2:47000,sb1:100000,cx:15000,rv:30000});
  assert.deepEqual(plan(s).bancos.sabadell,{bal:147000,min:132000});
});

test("con lectura del banco: tras re-anclar cada cuenta enseña lo que dice su banco",()=>{
  // Valores de partida lejos de lo esperado: si el re-anclaje no corre, el test no puede pasar.
  const acc=cuentas();acc[0].bankIban="ES00SINTETICA0001";acc[1].bankIban="ES00SINTETICA0002";acc[0].value=1100;acc[1].value=600;
  const s=estado({accounts:acc});
  // La forma que lee `pickBankBalanceInfo`: {type, amount}.
  const links=[{aspsp:"Banco Sabadell",ok:true,accounts:[
    {uid:"u1",iban:"ES00SINTETICA0001",balances:[{type:"CLBD",amount:"970.00",currency:"EUR"}]},
    {uid:"u2",iban:"ES00SINTETICA0002",balances:[{type:"CLBD",amount:"500.00",currency:"EUR"}]}]}];
  const r=c.applyBankBalances(s,links),next=r.state,p=pintado(next);
  assert.equal(r.synced.length,2,"las dos cuentas se re-anclan");
  assert.ok(next.accounts.slice(0,2).every(a=>!a.balanceStale),"ninguna queda rancia");
  assert.equal(p.sb1,97000,"la que carga el neto: base 1.000, pinta 970");
  assert.equal(p.sb2,50000,"la hermana, tal cual (antes 470)");
  assert.equal(next.accounts[0].value,1000);assert.equal(next.accounts[1].value,500);
  const {bancos,T}=plan(next);
  assert.equal(bancos.sabadell.bal,147000);
  assert.equal(cents(T.minByBank.sabadell),bancos.sabadell.min);
  assert.ok(bancos.sabadell.min<=147000-15000,"el Seguro del 20 sigue pendiente");
});

test("cambiar de rol la que carga el neto: la hermana lo hereda y ninguna salta",()=>{
  const s=estado(),antes=pintado(s),T=totalsDe(s,"2026-11-16");
  const next=c.applyAccountRole(s,T,"sb1","ambos");
  assert.deepEqual(pintado(next),antes,"ambos sigue cargándolo");
  // sb2 → diario: rv pasa a recibos (solo hay una diaria) y nadie del banco cambia de saldo.
  const n2=c.applyAccountRole(s,T,"sb2","diario");
  assert.deepEqual(pintado(n2),antes);
  // Reordenar sobre un estado ya ordenado a mano: sb1 deja de ser de recibos, sb2 lo hereda.
  const s3=estado({accounts:[cuentas()[0],cuentas()[1],cuentas()[2],Object.assign(cuentas()[3],{role:"fijos",spendFrom:false})]});
  const n3=c.applyAccountRole(s3,totalsDe(s3,"2026-11-16"),"sb1","diario");
  assert.deepEqual(pintado(n3),pintado(s3));
});

test("reordenar o borrar una de las dos no mueve el saldo de la que queda",()=>{
  const s=estado(),antes=pintado(s);
  const mov=c.moveAccountInList(s,"sb2","sb1");
  assert.deepEqual(mov.accounts.map(a=>a.id).slice(0,2),["sb2","sb1"]);
  assert.deepEqual(pintado(mov),antes);
  const sin=c.conservaNetoDeBanco(s,Object.assign({},s,{accounts:s.accounts.filter(a=>a.id!=="sb1")}));
  assert.equal(pintado(sin).sb2,antes.sb2,"la Ahorro hereda el neto sin bajar 30");
});

test("cierre de mes: el neto de octubre se arrastra una sola vez por banco",()=>{
  const s=estado({trAnchor:"2026-10"});
  const valores=a=>Object.fromEntries(a.map(x=>[x.id,cents(x.value)]));
  const out=c.reconcileTR(json(s));
  const v=valores(out.accounts);
  // Octubre entero: Teléfono 30 + Seguro 150 de Sabadell, Alquiler 650 + Luz 40 de CaixaBank.
  assert.equal(v.sb1+v.sb2,cents(1500-180),"antes 1.140: los 180 dos veces");
  assert.equal(v.sb2,50000);
  assert.equal(v.cx,cents(800-690));
});

test("una sola cuenta por banco: igual que siempre",()=>{
  const s=estado({accounts:[cuentas()[0],cuentas()[2],cuentas()[3]]});
  assert.deepEqual(pintado(s),{sb1:97000,cx:15000,rv:30000});
  assert.deepEqual(plan(s).bancos.sabadell,{bal:97000,min:82000});
});

// ---------- Migración de una vez (`_netoUnaCuenta`, revisión 238 P1) ----------
// Oráculo independiente de la regla vieja: cada cuenta de recibos pintaba value + k·N (k cuentas de
// recibos del banco, N = `monthNetForAccount` del mes hasta hoy). Lo que se pintaba ayer se tiene
// que pintar hoy, cuenta a cuenta.
const viejoPintado=s=>{
  const k={},o={};s.accounts.forEach(a=>{ if(c.accFixed(a)) k[a.ent]=(k[a.ent]||0)+1; });
  const i=c.insumosSaldoGasto(Object.assign({},s,{accounts:[]}));
  s.accounts.forEach(a=>{ o[a.id]=c.accFixed(a)?cents((a.value||0)+k[a.ent]*c.monthNetForAccount(s,a.ent,Y,M,HOY)):cents(c.saldoCuentaMostrada(a,i)); });
  return o;
};
const sinMarca=p=>{ const s=estado(p); delete s._netoUnaCuenta; return s; };

test("migración: cuentas a mano tecleadas con la versión vieja pintan lo mismo al actualizar",()=>{
  // La vieja guardó value = tecleado − 2·N: 970 → 1.030 y 500 → 560.
  const acc=cuentas();acc[0].value=1030;acc[1].value=560;
  const s=sinMarca({accounts:acc}),ayer=viejoPintado(s);
  assert.deepEqual(ayer,{sb1:97000,sb2:50000,cx:15000,rv:30000});
  const hoy=c.seedFlows(json(s));
  assert.equal(hoy._netoUnaCuenta,true);
  assert.deepEqual(pintado(hoy),ayer,"sin mover un céntimo");
  assert.equal(cents(totalsDe(hoy,"2026-11-16").bankBal.sabadell),147000);
  // De una vez: otra carga no vuelve a mover nada.
  assert.deepEqual(json(c.seedFlows(json(hoy)).accounts),json(hoy.accounts));
});

test("migración: cuentas OB ancladas con la regla vieja pintan lo mismo, y el siguiente sync las deja como el banco",()=>{
  // Ancla vieja: base = saldo − N en cada cuenta (970 → 1.000, 500 → 530); pintaban 940 y 470.
  const acc=cuentas();acc[0].bankIban="ES00SINTETICA0001";acc[1].bankIban="ES00SINTETICA0002";acc[0].value=1000;acc[1].value=530;
  const s=sinMarca({accounts:acc}),ayer=viejoPintado(s);
  assert.deepEqual([ayer.sb1,ayer.sb2],[94000,47000]);
  const hoy=c.seedFlows(json(s));
  assert.deepEqual(pintado(hoy),ayer);
  const links=[{aspsp:"Banco Sabadell",ok:true,accounts:[
    {uid:"u1",iban:"ES00SINTETICA0001",balances:[{type:"CLBD",amount:"970.00",currency:"EUR"}]},
    {uid:"u2",iban:"ES00SINTETICA0002",balances:[{type:"CLBD",amount:"500.00",currency:"EUR"}]}]}];
  const r=c.applyBankBalances(hoy,links);
  assert.equal(r.synced.length,2);
  const p=pintado(r.state);assert.deepEqual([p.sb1,p.sb2],[97000,50000]);
});

test("migración: con una cuenta de recibos por banco no se toca nada",()=>{
  const s=sinMarca({accounts:[cuentas()[0],cuentas()[2],cuentas()[3]]});
  const hoy=c.seedFlows(json(s));
  assert.deepEqual(hoy.accounts,json(s).accounts,"mismos valores, mismos objetos");
  assert.deepEqual(pintado(hoy),viejoPintado(s));
  assert.equal(hoy._netoUnaCuenta,true);
});

test("migración: el primer arranque tras cambiar de mes cierra con la regla vieja y pinta lo mismo",()=>{
  // Último uso en octubre con la vieja; se abre el 16/11 ya actualizada.
  const acc=cuentas();acc[0].value=1030;acc[1].value=560;
  const s=sinMarca({accounts:acc,trAnchor:"2026-10"});
  // Oráculo: el cierre viejo arrastraba el neto de octubre entero a CADA cuenta.
  const cerradaVieja=json(s);cerradaVieja.accounts.forEach(a=>{ if(!a.spendFrom) a.value=+(a.value+c.monthNetForAccount(s,a.ent,2026,10,null)).toFixed(2); });
  const ayer=viejoPintado(cerradaVieja);
  const hoy=c.seedFlows(c.reconcileTR(json(s)));
  const p=pintado(hoy);
  for(const id of ["sb1","sb2","cx"]) assert.equal(p[id],ayer[id],id);
});

test("un estado nuevo nace migrado",()=>{
  assert.equal(c.buildEmpty()._netoUnaCuenta,true);
});

test("dos cuentas sin id del mismo banco: el neto lo carga una sola",()=>{
  const acc=cuentas().map(a=>{ const o=Object.assign({},a); delete o.id; return o; });
  const s=estado({accounts:acc}),i=c.insumosSaldoGasto(s);
  const v=s.accounts.map(a=>cents(c.saldoCuentaMostrada(a,i)));
  assert.deepEqual(v.slice(0,2),[97000,50000],"antes 970 + 470");
  assert.equal(c.llevaNetoDeBanco(s.accounts,s.accounts[1]),false);
  assert.equal(cents(totalsDe(s,"2026-11-16").bankBal.sabadell),147000);
});

// ---------- El pull de la nube al arrancar (revisión 238, segunda vuelta) ----------
// Misma cadena que `syncFromCloud` (11-app-main): base del pull → cierre de mes → `seedFlows`.
// `loadState` migra en local sin sellar `_savedAt`; la nube tiene las cuentas de ayer sin marca y el
// mismo sello, así que gana la nube. Antes la marca local se quedaba y las cuentas sin migrar no se
// migraban: 1.000/560 en vez de 970/500, y subido así.
// El bloque REAL de último-que-escribe de `syncFromCloud` (como `ob-iguales-ordinal`), con los
// helpers reales del bundle; `localNewer` sale de los `_savedAt` igual que en la app.
const mPull=main.match(/const localDeDu=[^\n]*\n\s*const sameOwner=![^\n]*\n\s*const preferenceDeleted=[\s\S]*?if\(gem!==baseObj\.gemelos\) baseObj\.gemelos=gem;/);
assert.ok(mPull,"no se encuentra el bloque de último-que-escribe en syncFromCloud");
assert.ok(mPull[0].includes("_netoUnaCuenta"),"la marca se decide dentro del bloque");
const bloquePull=new Function("prev","cloudState","freshLogin","mergeExpenses","fusionarGemelos","opts","u","cloudPack","goalSyncPull","goalSyncCopy","despensaJunta","expenseDeletedSet","planSyncPull","estadoSyncPull","du","mcSinBase","mcEncimaDeDatos","cloudCruda","goalNubeSinMeta",mPull[0]+"\nreturn baseObj;");
const mezclaPull=(prev,nube)=>bloquePull(prev,c.goalNubeLee(nube).data,false,(p,n)=>({list:p}),c.fusionarGemelos,{},"e2e-user",{updated_at:"2026-11-16T10:59:00Z"},c.goalSyncPull,c.goalSyncCopy,c.despensaJunta,c.expenseDeletedSet,c.planSyncPull,c.estadoSyncPull,"e2e-user",c.mcSinBase,c.mcEncimaDeDatos,nube,c.goalNubeSinMeta);
// Después, la misma cadena que la app: cierre de mes → `seedFlows`.
const tirar=(prev,nube)=>c.seedFlows(c.reconcileTR(mezclaPull(json(prev),json(nube))));
const ayerEnLaNube=()=>{ const acc=cuentas();acc[0].value=1030;acc[1].value=560; return Object.assign(sinMarca({accounts:acc}),{_savedAt:1000}); };

test("pull: nube sin marca + local ya migrado → se migra una sola vez",()=>{
  const nube=ayerEnLaNube(),prev=c.seedFlows(json(nube));
  assert.deepEqual([pintado(prev).sb1,pintado(prev).sb2],[97000,50000],"el arranque local ya migró");
  // Lo de antes: la marca local sobre las cuentas de la nube, sin migrar.
  const antes=c.seedFlows(Object.assign({},json(prev),json(nube)));
  assert.deepEqual([pintado(antes).sb1,pintado(antes).sb2],[100000,56000],"el fallo que se arregla");
  const s=tirar(prev,nube);
  assert.equal(s._netoUnaCuenta,true);
  assert.deepEqual(pintado(s),pintado(prev),"lo mismo que el arranque local");
  assert.deepEqual(json(s.accounts),json(prev.accounts),"mismos valores: no migra dos veces");
  // Otro pull con lo ya migrado (la nube ya trae la marca): nada se mueve.
  assert.deepEqual(json(tirar(s,s).accounts),json(s.accounts));
});

test("pull: nube con marca → no se toca nada",()=>{
  const nube=c.seedFlows(json(ayerEnLaNube())),prev=json(nube);
  prev.accounts[1].value=999;   // lo local pierde: manda la nube, tal cual
  const s=tirar(prev,nube);
  assert.deepEqual(json(s.accounts),json(nube.accounts));
  assert.deepEqual([pintado(s).sb1,pintado(s).sb2],[97000,50000]);
});

test("pull: lo local más nuevo sube los valores migrados con su marca",()=>{
  const nube=ayerEnLaNube(),prev=Object.assign(c.seedFlows(json(nube)),{_savedAt:2000});
  const s=tirar(prev,nube);
  assert.equal(s._netoUnaCuenta,true);
  assert.deepEqual(json(s.accounts),json(prev.accounts));
  assert.deepEqual([pintado(s).sb1,pintado(s).sb2],[97000,50000]);
});

/* Ronda 240 (P3 de la tercera vuelta de la 238): la rama `cloudOnly` no la vigilaba nadie. Lo local
   es más nuevo, pero las reservas de las metas chocan con las de la nube y gana la nube ENTERA
   (`goalSyncPull` → `cloudOnly`): las cuentas vuelven a ser las de la nube, sin migrar y sin marca.
   Si la marca local se quedara, `seedFlows` no las migraría y se pintaría 1.000/560 (el P1 de la
   segunda vuelta otra vez, por la puerta de atrás). Quitar «||…cloudOnly» de `syncFromCloud` tumba
   este test y ningún otro. */
test("pull: lo local es más nuevo pero gana la nube por un choque de reservas → la marca va con las cuentas de la nube",()=>{
  const regla=id=>({id,goalId:"g1",kind:"pct",pct:10});
  const nube=Object.assign(ayerEnLaNube(),{settings:{expenseBanks:["revolut"],reservaRules:[regla("r-nube")]}});
  const prev=Object.assign(c.seedFlows(json(Object.assign({},nube,{settings:{expenseBanks:["revolut"],reservaRules:[regla("r-local")]}}))),
    {_savedAt:2000,_goalSync:{owner:"e2e-user",revision:null,base:[],reserves:{rules:[],log:[]},keepLocalReserves:false,cloudOnly:false,conflicts:[]}});
  assert.deepEqual([pintado(prev).sb1,pintado(prev).sb2],[97000,50000],"lo local ya migró");
  const base=mezclaPull(json(prev),json(nube));
  assert.equal(base._goalSync.cloudOnly,true,"el choque de reservas manda la nube entera");
  assert.equal(base._netoUnaCuenta,undefined,"la marca no se queda sobre las cuentas de la nube");
  const s=tirar(prev,nube);
  assert.equal(s._netoUnaCuenta,true);
  assert.deepEqual([pintado(s).sb1,pintado(s).sb2],[97000,50000],"lo mismo que pintaba el arranque local");
  // Y un segundo pull con lo ya migrado no migra otra vez.
  assert.deepEqual(json(tirar(s,s).accounts),json(s.accounts));
});
