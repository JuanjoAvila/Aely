// Una deuda antigua guardada sin día de cobro (PR 337): Recibos la espera y el resto de la app la
// daba por pagada desde el día 1, con el saldo ya bajado. Tabla cerrada, cuota de 60 y 800 en la cuenta:
//   sin cargo ni lectura del mes ........ pendiente, saldo 800, 740 al acabar el mes
//   saldo tecleado o leído este mes ..... pendiente, el saldo que se tecleó o leyó
//   cargo marcado a mano como cuota ..... pagada, saldo 740
//   cargo enlazado solo por el motor .... pendiente, salvo con el cargo del mes anterior y el saldo leído otro día posterior
//   al cerrar el mes .................... el saldo la resta, como un recibo sin día
//   con día puesto ...................... como siempre
// Datos inventados; reloj de diciembre de 2026. Corre también con TZ=UTC.
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

let AHORA=0;
const reloj=(dia,mes=12,anyo=2026)=>{ AHORA=new Date(anyo,mes-1,dia,12).getTime(); };
const read=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8");
const c=loadPureLogic(read("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(read("src/build-order.json")).map(f=>read("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[AHORA])); } static now(){ return AHORA; } };
const main=read("src/modules/11-app-main.js").replaceAll("\r\n","\n"),ini=main.indexOf("const totals=useMemo(()=>{"),fin=main.indexOf("\n\n  const budgetMonth=",ini);
assert(ini>=0&&fin>ini,"callback real de totals");
const totalsDe=vm.runInNewContext("(function(state,calendarDay){"+main.slice(ini,fin)+";return totals;})",c);
const wi=main.indexOf("const widgetSafeLiq=(function(){"),wf=main.indexOf("})();",wi);
assert(wi>=0&&wf>wi,"lo disponible que se manda al widget");
const widgetDe=vm.runInNewContext("(function(state,totals,trAccW,widgetSinLeer){"+main.slice(wi,wf)+"})();return widgetSafeLiq;})",c);

const Y=2026,M=12,YM=Y*12+M;
const iso=(dia,mes=12)=>new Date(2026,mes-1,dia,9).toISOString();
const deuda=x=>Object.assign({id:"loan",name:"Préstamo sintético",value:6000,monthly:60,account:"sabadell",asOf:YM-1},x);
const cuenta=x=>Object.assign({id:"sb",ent:"sabadell",name:"Cuenta sintética",role:"fijos",value:800},x);
const estado=x=>Object.assign({debts:[deuda()],accounts:[cuenta()],expenses:[],fixed:[],flows:[],oneoffs:[],bankTx:[],deleted:[],goals:[],
  investments:[],assets:[],aportaciones:[],obAccounts:[],settings:{expenseBanks:[]},_dynBalAnchored:true,_netoUnaCuenta:true},x);
const cargo=x=>Object.assign({id:"ch",merchant:"Prestamista sintético",obName:"Prestamista sintético",amount:60,date:"2026-12-09",ent:"sabadell",category:"deudas",source:"ob",status:"BOOK",debtId:"loan"},x);
const saldo=s=>c.saldoCuentaMostrada(s.accounts[0],c.insumosSaldoGasto(s));
const foto=(s,dia=10)=>{
  reloj(dia); const T=totalsDe(s,"2026-12-"+String(dia).padStart(2,"0")),p=c.planChargesMonth(s,M,Y,dia);
  return {recibos:p.pendingBillsTotal,pagada:c.isDebtPaidThisMonth(s.debts[0],dia,s,Y,M),saldo:T.bankBal.sabadell,inicio:T.pendingThisMonth,
    fin:T.projectedByBank.sabadell,llega:c.planCoverState(T,"sabadell",0,p.pendingBills).min};
};
const PENDIENTE={recibos:60,pagada:false,saldo:800,inicio:60,fin:740,llega:740};

test("control: con día 20, aún por llegar, todos dicen pendiente",()=>assert.deepEqual(foto(estado({debts:[deuda({day:20})]})),PENDIENTE));
for(const [nombre,day] of [["sin el campo",undefined],["null",null],["cero",0]])
  test("sin día ("+nombre+") y sin cargo: pendiente en todas partes y el saldo no baja",()=>assert.deepEqual(foto(estado({debts:[deuda({day})]})),PENDIENTE));
test("con día 1 puesto no cambia nada: pagada por calendario",()=>{
  const f=foto(estado({debts:[deuda({day:1})]})); assert.equal(f.pagada,true); assert.equal(f.saldo,740); });
test("con pago final, el saldo tampoco baja la última cuota ni su final",()=>{
  const s=estado({debts:[deuda({months:3,balloon:500,value:680,asOf:YM-1})]}); reloj(10); assert.equal(saldo(s),800); });

test("saldo tecleado este mes: es el de hoy, no se le devuelve la cuota",()=>{
  const s=estado({accounts:[cuenta({value:860,saldoLeidoAt:iso(5)})]});
  assert.deepEqual(foto(s),PENDIENTE); });
test("tecleado el mes pasado y ya cerrado: la cuota de este mes sigue por salir",()=>
  assert.deepEqual(foto(estado({trAnchor:"2026-12",accounts:[cuenta({saldoLeidoAt:iso(20,11)})]})),PENDIENTE));
for(const typed of [800,650.25]) test("teclear "+typed+" en la app enseña "+typed+", ahora y el mes que viene se cierra con la cuota",()=>{
  reloj(10); const s=estado(), a=s.accounts[0];
  const n=c.manualBalanceWrite(s,[{id:"sb",typed,expected:c.manualBalanceTarget(a)}]);
  assert.equal(Math.round(saldo(n)*100),Math.round(typed*100));
  assert.equal(c.isDebtPaidThisMonth(n.debts[0],10,n,Y,M),false); });

const enlace=(bal,dia)=>[{aspsp:"Banco Sabadell",ok:true,balanceAt:iso(dia),accounts:[{uid:"u1",iban:"ES00SINTETICA0001",ok:true,balanceOk:true,balanceAt:iso(dia),
  balances:[{type:"CLBD",amount:String(bal),currency:"EUR"}]}]}];
const lee=(s,bal,dia)=>{ reloj(dia); return Object.assign({},c.applyBankBalances(s,enlace(bal,dia)).state,{lastBankSync:AHORA,obBalAt:{"Banco Sabadell":iso(dia)}}); };
test("leído por el banco este mes: enseña lo del banco y la cuota sigue por salir",()=>{
  const s=lee(estado(),800,9); assert.deepEqual(foto(s),PENDIENTE); });
test("un ancla que dejó la versión anterior este mes no sube al actualizar",()=>{
  // 860 = 800 del banco + los 60 que la versión anterior ya restaba al anclar.
  const s=estado({accounts:[cuenta({value:860,bankIban:"ES00SINTETICA0001",balSaldo:800})],lastBankSync:Date.parse(iso(9))});
  assert.equal(foto(s).saldo,800); });
test("con rastro del banco y sin saber cuándo se leyó, no se devuelve nada",()=>{
  const s=estado({accounts:[cuenta({value:860,bankIban:"ES00SINTETICA0001",balSaldo:800})]});
  assert.equal(foto(s).saldo,800); });
test("una respuesta del banco de ayer aplicada el día 1 se enseña tal cual",()=>{
  reloj(1); const l=enlace(800,1); l[0].balanceAt=l[0].accounts[0].balanceAt=iso(30,11);
  const s=Object.assign({},c.applyBankBalances(estado(),l).state,{lastBankSync:AHORA}); assert.equal(saldo(s),800); });

test("cargo marcado a mano como cuota: pagada en Recibos y en Inicio, y el saldo la resta una vez",()=>{
  const s=estado({expenses:[cargo({debtManual:true})]});
  assert.deepEqual(foto(s),{recibos:0,pagada:true,saldo:740,inicio:0,fin:740,llega:740});
  assert.equal(c.debtPaymentState(s,s.debts[0],Y,M,10).day,9); });
test("la marca paga el mes de su cargo y ningún otro",()=>{
  const s=estado({expenses:[cargo({debtManual:true,date:"2026-11-28"})]}); reloj(10);
  assert.equal(c.debtPaymentState(s,s.debts[0],Y,11,30).paid,true); assert.equal(foto(s).pagada,false); });
test("enlazado solo por el motor: el mes no se adivina e Inicio dice lo mismo que Recibos",()=>
  assert.deepEqual(foto(estado({expenses:[cargo()]})),PENDIENTE));
test("cargo futuro, pendiente o apuntado a mano no la paga",()=>{
  for(const x of [{date:"2026-12-20"},{status:"PDNG"},{source:"manual"}]) assert.equal(foto(estado({expenses:[cargo(Object.assign({debtManual:true},x))]})).pagada,false,JSON.stringify(x)); });

test("al cerrar el mes el saldo la resta, y el mes nuevo empieza sin restar la suya",()=>{
  reloj(2,1,2027);
  const s=c.reconcileTR(estado({trAnchor:"2026-12",accounts:[cuenta(),{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:300,inject:0}]}));
  assert.equal(s.accounts[0].value,740); assert.equal(saldo(s),740); });
test("un estado que guardaba el saldo de hoy lo sigue enseñando tras anclarlo",()=>{
  reloj(10); const s=estado({}); delete s._dynBalAnchored; delete s._netoUnaCuenta;
  assert.equal(saldo(c.migrate(s)),800); });
/* LEÍDO O TECLEADO EL MES PASADO, SIN CUENTA DIARIA (revisión de la 379, 25/12/2026). El `value` lleva sumada
   la cuota de noviembre hasta que noviembre se cierra: sumar además la de diciembre enseñaba 860 (900 con dos). */
const DEUDAS={ "una deuda":[60,()=>[deuda({asOf:YM-2})]], "dos deudas":[100,()=>[deuda({asOf:YM-2}),deuda({id:"l2",name:"Segundo sintético",monthly:40,asOf:YM-2})]],
  "globo en su último mes":[60,()=>[deuda({months:2,balloon:500,value:620,asOf:YM-2})],500], "última cuota":[60,()=>[deuda({months:2,value:120,asOf:YM-2})]] };
const noviembre=(debts,banco,extra)=>{ reloj(20,11);
  const s=estado(Object.assign({debts,trAnchor:"2026-11"},extra));
  if(!banco) return c.manualBalanceWrite(s,[{id:"sb",typed:800,expected:c.manualBalanceTarget(s.accounts[0])}]);
  const l=enlace(800,20); l[0].balanceAt=l[0].accounts[0].balanceAt=iso(20,11);
  return Object.assign({},c.applyBankBalances(s,l).state,{lastBankSync:AHORA,obBalAt:{"Banco Sabadell":iso(20,11)}}); };
const abre=(s,dia,mes=12,anyo=2026)=>{ reloj(dia,mes,anyo); return c.reconcileTR(structuredClone(s)); };
for(const [nombre,[cuota,debts,final=0]] of Object.entries(DEUDAS)) for(const banco of [false,true]){
  const de=nombre+", "+(banco?"leída del banco":"tecleada")+" en noviembre";
  const DIC={recibos:cuota+final,pagada:false,saldo:800,llega:800-cuota-final};
  // La última cuota sin día no entra en `fin` tampoco en las versiones anteriores: aquí se mira en las demás.
  if(!nombre.includes("últim")) DIC.fin=800-cuota;
  const mira=(s,dia)=>{ const f=foto(s,dia); return Object.fromEntries(Object.keys(DIC).map(k=>[k,f[k]])); };
  test(de+": 800 al abrir en diciembre, también la primera vez tras actualizar",()=>{
    for(const extra of [{cierreSinDiaria:"2026-11"},{}]) assert.deepEqual(mira(abre(noviembre(debts(),banco,extra),10),10),DIC,JSON.stringify(extra)); });
  test(de+": 800 con la app abierta al cambiar de mes, antes de cerrar",()=>{
    for(const extra of [{cierreSinDiaria:"2026-11"},{}]) assert.deepEqual(mira(noviembre(debts(),banco,extra),1),DIC,JSON.stringify(extra)); });
}
for(const banco of [false,true]) test("en enero la cuota de diciembre ya ha salido y la de enero no, "+(banco?"leída":"tecleada"),()=>{
  const s=noviembre(DEUDAS["una deuda"][1](),banco,{cierreSinDiaria:"2026-11"});
  // i547: una cuota prevista sin nuevo saldo no reduce el ultimo recibo bancario.
  assert.equal(saldo(abre(s,3,1,2027)),banco?800:740); assert.equal(saldo(abre(abre(s,10),3,1,2027)),banco?800:740);
  // La penúltima de un plazo se resta al cerrar aunque la deuda ya haya acabado.
  const u=noviembre(DEUDAS["última cuota"][1](),banco,{cierreSinDiaria:"2026-11"});
  assert.equal(saldo(abre(u,3,1,2027)),800); assert.equal(saldo(abre(abre(u,10),3,1,2027)),800);
  // Recién actualizada no se cierran meses de antes: se queda en lo que enseñaba, y desde ahí sigue.
  const v=noviembre(DEUDAS["una deuda"][1](),banco,{}),ene=abre(v,3,1,2027);
  assert.equal(saldo(ene),800); assert.equal(saldo(abre(ene,3,2,2027)),banco?800:740); assert.equal(saldo(abre(abre(v,10),3,1,2027)),banco?800:740); });
test("sin noviembre cerrado, marcar la cuota de diciembre la resta una vez",()=>{
  const s=abre(noviembre([deuda({asOf:YM-2})],false,{}),10); s.expenses=[cargo({debtManual:true})]; assert.equal(saldo(s),740); });
test("recién actualizada y sin saber cuándo se tecleó, no se suma nada",()=>{
  const s=abre(estado({trAnchor:"2026-08",accounts:[cuenta({value:860})]}),10); assert.equal(saldo(s),800); });
test("con cuenta diaria, antes de cerrar noviembre también enseña 800, y 800 al cerrarlo",()=>{
  const s=noviembre([deuda({asOf:YM-2})],false,{}); s.accounts=s.accounts.concat([{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:300,inject:0}]);
  reloj(1); assert.equal(saldo(s),800); assert.equal(saldo(abre(s,1)),800); });

/* EL CARGO QUE ENLAZÓ LA APP PAGA LA CUOTA SIN DÍA SOLO CON DOS PRUEBAS (25/12/2026): el mes anterior ya tiene el
   suyo, y el saldo se leyó otro día posterior al cargo. Si falta una, sigue pendiente. */
const NOV=cargo({id:"nov",date:"2026-11-10"});
const seis=(expenses,bal,dia,extra,hoy=10)=>{ const s=lee(estado(Object.assign({trAnchor:"2026-12",cierreSinDiaria:"2026-12",debts:[deuda({asOf:YM-2})],expenses},extra)),bal,dia);
  const f=foto(s,hoy); f.widget=widgetDe(s,totalsDe(s,"2026-12-"+hoy),s.accounts[0],false); return f; };
const pagada=x=>({recibos:0,pagada:true,saldo:x,inicio:0,fin:x,llega:x,widget:x}), espera=x=>({recibos:60,pagada:false,saldo:x,inicio:60,fin:x-60,llega:x-60,widget:x-60});
test("con el cargo de noviembre y el saldo leído después del de diciembre, pagada en los cuatro sitios",()=>{
  assert.deepEqual(seis([NOV,cargo()],740,10),pagada(740));
  assert.deepEqual(seis([cargo({id:"nov",date:"2026-11-28"}),cargo({date:"2026-12-01"})],740,2),pagada(740),"28/11 y 1/12");
  assert.deepEqual(seis([cargo({id:"nov",date:"2026-11-10",debtManual:true}),cargo()],740,10),pagada(740),"noviembre marcado a mano"); });
test("saldo leído antes del cargo o el mismo día: sigue por salir",()=>{
  assert.deepEqual(seis([NOV,cargo()],800,8),espera(800)); assert.deepEqual(seis([NOV,cargo()],740,9),espera(740)); });
for(const [nombre,filas] of Object.entries({"sin cargo de noviembre":[cargo()],"el de noviembre llegó tarde, el 1/12":[cargo({date:"2026-12-01"})],
  "solo el de noviembre":[NOV],"dos en noviembre":[NOV,cargo({id:"n2",date:"2026-11-28"})],"dos en diciembre":[NOV,cargo(),cargo({id:"d2",date:"2026-12-03"})],
  "noviembre sin la cuota entera":[Object.assign({},NOV,{amount:15}),cargo()],"diciembre de 59":[NOV,cargo({amount:59})],
  "posible repetido":[NOV,cargo({possibleDup:true})],"noviembre posible repetido":[Object.assign({},NOV,{possibleDup:true}),cargo()],
  "desenlazado":[NOV,cargo({debtId:undefined})],"pendiente en el banco":[NOV,cargo({status:"PDNG"})],"apuntado a mano":[NOV,cargo({source:"manual"})],"cobrado en otro banco":[NOV,cargo({ent:"caixabank"})]}))
  test("no paga la cuota sin día: "+nombre,()=>assert.deepEqual(seis(filas,740,10),espera(740)));
test("no paga la cuota sin día: borrado, en diciembre o en noviembre",()=>{
  for(const x of [cargo(),NOV]) assert.deepEqual(seis([NOV,cargo()],740,10,{deleted:[c.keyOfExpense(x)]}),espera(740)); });
test("marcada a mano sigue pagada sin noviembre ni lectura posterior",()=>
  assert.deepEqual(seis([cargo({debtManual:true})],740,9),pagada(740)));
test("sin ninguna lectura del saldo no se decide",()=>
  assert.equal(foto(estado({debts:[deuda({asOf:YM-2})],expenses:[NOV,cargo()]})).pagada,false));
test("tecleado al día siguiente del cargo vale como lectura",()=>{
  reloj(10); const s=estado({debts:[deuda({asOf:YM-2})],expenses:[NOV,cargo()],trAnchor:"2026-12"});
  const n=c.manualBalanceWrite(s,[{id:"sb",typed:740,expected:c.manualBalanceTarget(s.accounts[0])}]);
  const f=foto(n); assert.equal(f.saldo,740); assert.equal(f.fin,740); assert.equal(f.pagada,true); });
test("pagada así, al cerrar diciembre se resta una sola vez",()=>{
  const s=lee(estado({trAnchor:"2026-12",cierreSinDiaria:"2026-12",debts:[deuda({asOf:YM-2})],expenses:[NOV,cargo()]}),740,10);
  reloj(3,1,2027); assert.equal(saldo(c.reconcileTR(s)),740); });
/* LA ÚLTIMA SINCRONIZACIÓN NO TOCÓ ESTA CUENTA (aviso de Chatin, 25/12/2026). `lastBankSync` se sella al leer
   cualquier banco: con noviembre cerrado y Sabadell sin contestar, leer CaixaBank bajaba el saldo a 740 y el fin de mes a 680. */
const dosBancos=()=>noviembre([deuda({asOf:YM-2})],true,{accounts:[cuenta(),{id:"ca",ent:"caixabank",role:"fijos",value:100,bankIban:"ES00SINTETICA0002"},
  {id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:300,inject:0}]});
const leeOtro=(s,dia)=>{ reloj(dia); const l=[{aspsp:"CaixaBank",ok:true,balanceAt:iso(dia),accounts:[{uid:"u2",iban:"ES00SINTETICA0002",ok:true,balanceOk:true,balanceAt:iso(dia),
  balances:[{type:"CLBD",amount:"100",currency:"EUR"}]}]}]; return Object.assign({},c.applyBankBalances(s,l).state,{lastBankSync:AHORA}); };
test("leer otro banco, o una respuesta sin saldos, no mueve esta cuenta",()=>{
  const s=abre(dosBancos(),10); assert.equal(saldo(s),800); assert.deepEqual(foto(s),PENDIENTE); // i547: el value interno antiguo deja de determinar el saldo
  assert.deepEqual(foto(leeOtro(s,10)),PENDIENTE); assert.deepEqual(foto(leeOtro(leeOtro(s,9),10)),PENDIENTE);
  assert.deepEqual(foto(Object.assign({},s,{lastBankSync:AHORA})),PENDIENTE); });
test("y cuando sí se lee la suya, manda lo que dice el banco",()=>{
  const s=lee(leeOtro(abre(dosBancos(),9),9),800,10); assert.equal(s.accounts[0].value,860); assert.deepEqual(foto(s),PENDIENTE);
  assert.deepEqual(foto(leeOtro(s,14),14),PENDIENTE); });

/* EL CAMBIO DE MES, HORA A HORA (repaso de Grok y Chatin, 25/12/2026). Leída el último día del mes y con el mes ya cerrado,
   leer otro banco el día 1 daba 740 y 680. `vieja`: sin la hora en que se aplicó, como lo deja la versión publicada; hasta
   que se lee su banco, lo de esa versión: la cuota pagada desde el día 1 (740 y 740 con el mes cerrado, 800 y 800 leída en él). */
const alas=(dia,mes,anyo,h)=>{ AHORA=new Date(anyo,mes-1,dia,h).getTime(); return new Date(AHORA).toISOString(); };
const aplica=(s,aspsp,iban,bal,leida)=>Object.assign({},c.applyBankBalances(s,[{aspsp,ok:true,balanceAt:leida,accounts:[{uid:"u"+iban,iban,ok:true,balanceOk:true,
  balanceAt:leida,balances:[{type:"CLBD",amount:String(bal),currency:"EUR"}]}]}]).state,{lastBankSync:AHORA,obBalAt:Object.assign({},s.obBalAt,{[aspsp]:leida})});
const vieja=s=>{ const n=structuredClone(s); n.accounts.forEach(a=>{ if(a.anclaReglas) delete a.anclaReglas.ap; }); return n; };
const tres=diaria=>estado({trAnchor:"2026-11",cierreSinDiaria:"2026-11",debts:[deuda({asOf:YM-2})],accounts:[cuenta(),{id:"ca",ent:"caixabank",role:"fijos",value:100,bankIban:"ES00SINTETICA0002"}]
  .concat(diaria?[{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:300,inject:0}]:[])});
const cifras=(s,y,m,dia)=>{ const T=totalsDe(s,y+"-"+String(m).padStart(2,"0")+"-"+String(dia).padStart(2,"0")); return [T.bankBal.sabadell,T.projectedByBank.sabadell]; };
for(const como of ["esta versión","la versión publicada"]) for(const diaria of [true,false]){
  const nueva=como==="esta versión", paso=nueva?x=>x:vieja, de=", leída con "+como+(diaria?"":", sin cuenta diaria");
  // i547: el saldo crudo y la hora conservados por el banco mandan incluso si falta ap.
  const cerrado=[800,740], delMes=[800,740];
  for(const h of [9,22]) test("leída el 30/11 a las "+h+" y otro banco el 1/12"+de,()=>{
    let s=tres(diaria); s=paso(aplica(s,"Banco Sabadell","ES00SINTETICA0001",800,alas(30,11,2026,h)));
    alas(1,12,2026,10); s=paso(c.reconcileTR(structuredClone(s))); assert.deepEqual(cifras(s,2026,12,1),cerrado);
    s=paso(aplica(s,"CaixaBank","ES00SINTETICA0002",100,alas(1,12,2026,10))); assert.deepEqual(cifras(s,2026,12,1),cerrado);
    alas(10,12,2026,10); assert.deepEqual(cifras(s,2026,12,10),cerrado);
    // Su propia lectura con esta versión, también si el banco repite cifra: 800 y la cuota por salir.
    s=aplica(s,"Banco Sabadell","ES00SINTETICA0001",800,alas(11,12,2026,10)); assert.deepEqual(cifras(s,2026,12,11),[800,740]); });
  test("leída el 31/12 y otro banco el 1/1"+de,()=>{
    let s=Object.assign(tres(diaria),{trAnchor:"2026-12",cierreSinDiaria:"2026-12"}); s=paso(aplica(s,"Banco Sabadell","ES00SINTETICA0001",800,alas(31,12,2026,22)));
    alas(1,1,2027,10); s=paso(c.reconcileTR(structuredClone(s)));
    s=paso(aplica(s,"CaixaBank","ES00SINTETICA0002",100,alas(1,1,2027,10))); assert.deepEqual(cifras(s,2027,1,1),cerrado); });
  /* Los tres casos que falló la hora deducida (Grok, 25/12/2026), en los dos cambios de mes. */
  for(const [m,y,ym] of [[12,2026,"2026-11"],[1,2027,"2026-12"]]){
    const vispera=h=>m===12?alas(30,11,2026,h):alas(31,12,2026,h), en=(dia,h)=>alas(dia,m,y,h), dia1=y+"-"+String(m).padStart(2,"0")+"-01";
    const base=x=>Object.assign(tres(diaria),{trAnchor:ym,cierreSinDiaria:ym},x);
    const cobro=(id,amount)=>({id,name:"Ingreso sintético",kind:"income",amount,day:1,to:"sabadell",freq:"mensual"});
    const gasto=(id,amount)=>({id,name:"Recibo sintético",amount,day:1,account:"sabadell",freq:"mensual"});
    const ambos=()=>{ const a=tres(diaria).accounts; a[0]=cuenta({role:"ambos"}); return a; };
    test("respuesta de la víspera aplicada el 1/"+m+", y otro banco ese día o más de 36 h después"+de,()=>{
      for(const extra of [{},{accounts:ambos(),flows:[cobro("f1",200)],fixed:[gasto("g1",100)]},{accounts:ambos(),flows:[cobro("f1",1500)],fixed:[gasto("g1",1500)]}]){
        const leida=vispera(22); en(1,10); let s=paso(aplica(c.reconcileTR(base(structuredClone(extra))),"Banco Sabadell","ES00SINTETICA0001",800,leida));
        // El ingreso de calendario vencido no acredita efectivo. El recibo pendiente
        // se reserva aun si el dia ya paso; no se resta del saldo.
        const esperado=[800,740-((extra.fixed||[])[0]?.amount||0)];
        assert.deepEqual(cifras(s,y,m,1),esperado);
        for(const [dia,h] of [[1,14],[3,10]]){ s=paso(aplica(s,"CaixaBank","ES00SINTETICA0002",100,en(dia,h))); assert.deepEqual(cifras(s,y,m,dia),esperado,dia+" "+JSON.stringify(extra)); } } });
    test("un ingreso el 1/"+m+" igual a la cuota, leída la víspera y el mes cerrado"+de,()=>{
      for(const [extra,mueve] of [[{},60],[{accounts:ambos(),fixed:[gasto("g1",60)]},0]]){
        // El recibo y el ingreso empiezan ese mes: el que se cierra no los lleva.
        let s=paso(aplica(base(extra.accounts?{accounts:extra.accounts}:{}),"Banco Sabadell","ES00SINTETICA0001",800,vispera(22)));
        en(1,10); s=paso(c.reconcileTR(structuredClone(s))); s.flows=[cobro("f1",60)]; s.fixed=extra.fixed||[];
        s=paso(aplica(s,"CaixaBank","ES00SINTETICA0002",100,en(1,11))); assert.deepEqual(cifras(s,y,m,1),[800,740-((extra.fixed||[])[0]?.amount||0)],dia1+" "+mueve); /* i547: ingreso previsto no computa como recibido */ } });
  }
}
test("la misma respuesta aplicada otra vez el mes siguiente cuenta como de ese mes",()=>{
  const leida=alas(30,11,2026,22), s=aplica(tres(true),"Banco Sabadell","ES00SINTETICA0001",800,leida);
  alas(1,12,2026,10); const n=aplica(c.reconcileTR(structuredClone(s)),"Banco Sabadell","ES00SINTETICA0001",800,leida); assert.deepEqual(cifras(n,2026,12,1),[800,740]); });
test("anclada por una versión sin marca, con noviembre cerrado: otro banco no la mueve",()=>{
  let s=aplica(tres(true),"Banco Sabadell","ES00SINTETICA0001",800,alas(20,11,2026,10)); s.accounts.forEach(a=>{ delete a.anclaReglas; });
  alas(10,12,2026,10); s=aplica(c.reconcileTR(structuredClone(s)),"CaixaBank","ES00SINTETICA0002",100,alas(10,12,2026,10));
  assert.deepEqual(cifras(s,2026,12,10),[800,740]); // no mezclar saldo y proyeccion
  // Y si la que se leyó en diciembre es la suya, se enseña lo del banco.
  s=aplica(s,"Banco Sabadell","ES00SINTETICA0001",800,alas(10,12,2026,11)); s.accounts.forEach(a=>{ delete a.anclaReglas; }); assert.deepEqual(cifras(s,2026,12,10),[800,740]); });
test("otro móvil cerró noviembre y ya no hay cuenta diaria: en enero noviembre no cuenta como sin cerrar",()=>{
  let s=aplica(tres(true),"Banco Sabadell","ES00SINTETICA0001",800,alas(20,11,2026,10));
  alas(3,12,2026,10); s=vieja(c.reconcileTR(structuredClone(s))); delete s.cierreSinDiaria; s.accounts=s.accounts.filter(a=>a.id!=="tr");
  alas(2,1,2027,10); s=c.reconcileTR(structuredClone(s)); assert.deepEqual(cifras(s,2027,1,2),[800,740]); /* saldo leido de noviembre no se reescribe */ });
test("anclada por la versión publicada, todos dicen lo de esa versión; el cargo marcado a mano la paga y no se resta otra vez",()=>{
  reloj(10); const s=estado({debts:[deuda({asOf:YM-2})],accounts:[cuenta({value:860,bankIban:"ES00SINTETICA0001",balSaldo:800})],lastBankSync:AHORA,obBalAt:{"Banco Sabadell":iso(9)}});
  assert.deepEqual(foto(s),PENDIENTE); // i547: dato bruto recuperable aunque falte la marca nueva
  assert.equal(widgetDe(s,totalsDe(s,"2026-12-10"),s.accounts[0],false),740);
  for(const amount of [60,15]){ const f=foto(Object.assign({},s,{expenses:[cargo({debtManual:true,amount})]})); assert.deepEqual([f.saldo,f.fin,f.pagada],[800,800-amount,true],amount); /* cargo sin hora: se reserva en proyeccion, no se inventa el saldo */ }
  // i547: dos pruebas y fecha del saldo literal posterior, aunque el recibo venga de un cliente anterior.
  assert.equal(c.debtPaymentState(Object.assign({},s,{expenses:[cargo({id:"nov",date:"2026-11-10"}),cargo({date:"2026-12-05"})]}),s.debts[0],Y,M,10).paid,true); });
test("con rastro del banco y tecleada después: sin lectura suya, como en la versión publicada",()=>{
  reloj(20,11); let s=estado({debts:[deuda({asOf:YM-2})],trAnchor:"2026-11",cierreSinDiaria:"2026-11",accounts:[cuenta({value:860,balSaldo:800})],obBalAt:{"Banco Sabadell":iso(10,11)},lastBankSync:AHORA});
  s=c.manualBalanceWrite(s,[{id:"sb",typed:750,expected:c.manualBalanceTarget(s.accounts[0])}]);
  assert.equal(saldo(s),750); const f=foto(abre(s,10)); assert.deepEqual([f.saldo,f.fin,f.pagada],[690,690,true]); });
/* TECLEADA A MANO Y LUEGO CONECTADA CON LA VERSIÓN PUBLICADA (Grok, 25/12/2026): la conexión conserva `saldoLeidoAt`
   del mes pasado y no deja `ap`. Salía 860 con 800 en el banco. */
for(const [m,y,ym] of [[12,2026,"2026-11"],[1,2027,"2026-12"]]) for(const [cuando,dia,h] of [["el 20",20,10],["la víspera a las 23",m===12?30:31,23]])
  for(const conHora of [false,true]) test("tecleada "+cuando+", mes cerrado y conectada el 1/"+m+" con la publicada, "+(conHora?"saldo de la víspera":"sin hora del saldo"),()=>{
    const am=m===12?11:12, ult=m===12?30:31;
    for(const diaria of [true,false]){
      alas(dia,am,2026,h); let s=Object.assign(tres(diaria),{trAnchor:ym,cierreSinDiaria:ym});
      s=c.manualBalanceWrite(s,[{id:"sb",typed:800,expected:c.manualBalanceTarget(s.accounts[0])}]);
      const leida=conHora?alas(ult,am,2026,22):undefined;
      alas(1,m,y,10); s=vieja(aplica(c.reconcileTR(structuredClone(s)),"Banco Sabadell","ES00SINTETICA0001",800,leida));
      assert.ok(s.accounts[0].saldoLeidoAt); assert.equal(s.accounts[0].value,860);
      assert.deepEqual(cifras(s,y,m,1),[800,740]); // i547: reserva la cuota aunque falte la marca ap
      alas(3,m,y,10); s=aplica(s,"CaixaBank","ES00SINTETICA0002",100,alas(3,m,y,10)); assert.deepEqual(cifras(s,y,m,3),[800,740]);
      s=aplica(s,"Banco Sabadell","ES00SINTETICA0001",800,alas(3,m,y,12)); assert.deepEqual(cifras(s,y,m,3),[800,740]);
    } });
/* EL PUENTE DE TRADE REPUBLIC ES UNA LECTURA SUYA: con rastro de Open Banking, también guarda cuándo se aplicó. */
const puente=(s,cash)=>{ const i=c.insumosSaldoGasto(s); return c.applyTrCash(s,cash,Object.assign({},i,{roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest})); };
for(const rastro of [{},{bankIban:"ES00SINTETICA0003",balSaldo:900}]) for(const rol of [{role:"ambos",spendFrom:true,inject:0,monthlyInvest:0},{role:"fijos"}])
  test("puente de Trade Republic, "+rol.role+(rastro.balSaldo?", con rastro del banco":"")+": leído este mes o el pasado, la cuota sigue por salir",()=>{
    const base=()=>estado({trAnchor:"2026-11",cierreSinDiaria:"2026-11",debts:[deuda({account:"trade_republic",asOf:YM-2})],accounts:[Object.assign({id:"tr",ent:"trade_republic",name:"TR",value:860},rol,rastro)]});
    const ve=(s,dia)=>{ const T=totalsDe(s,"2026-12-"+String(dia).padStart(2,"0")); return [T.bankBal.trade_republic,T.projectedByBank.trade_republic,c.isDebtPaidThisMonth(s.debts[0],dia,s,Y,M)]; };
    reloj(20,11); let s=puente(base(),800); assert.equal(s.accounts[0].anclaReglas.ap,AHORA);
    assert.deepEqual(ve(abre(s,10),10),[800,740,false]);
    s=puente(abre(s,10),790); assert.deepEqual(ve(s,10),[790,730,false]);
    // Leído por la versión publicada: sin esa hora, lo de siempre hasta la lectura siguiente.
    if(rastro.balSaldo){ const v=vieja(s); assert.deepEqual(ve(v,10),[790,730,false]); /* recibo real conserva la reserva */ assert.deepEqual(ve(puente(v,790),10),[790,730,false]); } });
test("dar uso a una cuenta del banco cuenta como lectura suya: la cuota sigue por salir",()=>{
  reloj(10); const s=estado({accounts:[],obAccounts:[{key:"u1",iban:"ES00SINTETICA0001",ent:"sabadell",aspsp:"Banco Sabadell",value:800,cur:"EUR",balanceAt:iso(10)}],lastBankSync:AHORA,obBalAt:{"Banco Sabadell":iso(10)}});
  assert.deepEqual(foto(c.promoteObAccount(s,totalsDe(s,"2026-12-10"),"u1","fijos","sb")),PENDIENTE); });

test("efectivo del puente de Trade Republic: se enseña el que llega",()=>{
  reloj(10); const s=estado({debts:[deuda({account:"trade_republic"})],accounts:[cuenta({ent:"trade_republic",role:"ambos",spendFrom:true,inject:0,monthlyInvest:0})]});
  const i=c.insumosSaldoGasto(s), n=c.applyTrCash(s,900,Object.assign({},i,{roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest}));
  assert.equal(saldo(s),800); assert.equal(saldo(n),900); });
test("cambiar de rol no mueve el saldo",()=>{
  reloj(10); const s=estado(),i=c.insumosSaldoGasto(s),t=Object.assign({},i,{roundupThisMonth:i.roundup,monthlyInvestThisMonth:i.monthlyInvest});
  const n=c.applyAccountRole(s,t,"sb","ambos"); assert.equal(saldo(n),800); });
test("«Puedes gastar» del widget aparta la cuota que falta",()=>{
  const s=estado(); reloj(10); const T=totalsDe(s,"2026-12-10");
  assert.equal(widgetDe(s,T,s.accounts[0],false),740); });
