/* La tabla cerrada del gasto que llega con el mes ya cerrado (117 filas, 23/12/2026): lo que pintaba la 4.26.320
   (`pub`) y lo que debe salir (`debe`), en euros de líquido (de la 71 en adelante, el saldo de cada cuenta), con la app abierta y al volver a abrirla. Ejecuta el
   código real, `set`, `totals` y la bajada de la nube de App incluidos. Datos inventados.
   Con copias de versiones publicadas a mano se comprueban también sus columnas:
     TABLA_COPIA=<carpeta>  pasa la tabla por esa copia y exige `pub`
     TABLA_320, TABLA_310   el móvil viejo es esa copia de verdad; si no, se imita quitando el cierre en caliente */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const AQUI=path.dirname(path.dirname(fileURLToPath(import.meta.url))), COPIA=process.env.TABLA_COPIA;
const json=x=>JSON.parse(JSON.stringify(x));

function carga(raiz,imitaViejo){
  const lee=f=>fs.readFileSync(path.join(raiz,f),"utf8").replace(/\r\n/g,"\n"), reloj={t:0};
  const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
  c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[reloj.t])); } static now(){ return reloj.t; } };
  const app=lee("src/modules/11-app-main.js"), patri=lee("src/modules/07-tab-patri-fijos.js");
  const trozo=(de,hasta,f=app)=>{ const i=f.indexOf(de), j=f.indexOf(hasta,i); assert.ok(i>0&&j>i,de); return f.slice(i,j); };
  const val=x=>vm.runInNewContext(x,c);
  if(imitaViejo){   // ni cierra con la app abierta ni apunta lo que restó
    c.cierraMesEnCaliente=c.cierreAjeno=s=>s;
    c.gastoTardio=s=>{ s.accounts.forEach(a=>{ if(a&&a.cierreGasto&&a.cierreGasto.v===undefined) delete a.cierreGasto; }); return s; };
  }
  const totales=val("(function(state,calendarDay,useMemo){"+trozo("const totals=useMemo(()=>{","\n\n  const budgetMonth=")+";return totals;})");
  const conSet=val("(function(useCallback,setStateRaw){"+trozo("const set=useCallback((updater,edited=true)","\n  // En el propio commit")+";return set;})");
  const baja=val("(function(prev,cloudState,opts,freshLogin,du,u,cloudPack,read,sessionRef,cloudMergeKey){"+trozo("const localDeDu=","},false);")+"})");
  const nombra=val("(function(set,a){"+trozo("const guardaNombre=function(v)","\n  const banco=",patri)+";return guardaNombre;})");
  const horas=val("(function(prev,links){"+trozo("const balAt=Object.assign({},prev.obBalAt)","return Object.assign({}, r.state")+"return balAt;})");
  const M={ c, pon:iso=>{ reloj.t=typeof iso==="number"?iso:Date.parse(iso); }, ahora:()=>reloj.t,
    total:s=>totales(s,"",f=>f()), liq:s=>+Number(M.total(s).liquid).toFixed(2),
    // La gráfica se guarda aparte y con memoria: aquí hay varios móviles en un solo proceso y cada uno abre con la suya.
    frio:s=>{ c.mcSaveRaw.balanceHistory=null; val(`store.del(mcStateKey()+"_balhist")`); c.mcSaveRaw(c.mcStateKey(),json(s)); return c.loadState(); },
    // Lo que hace Cartera al pintarse: apunta en la gráfica el saldo que enseña cada cuenta ese día.
    pinta:b=>{ const T=M.total(b.s), o={injTR:T.injTR||0,spentByBank:T.spentByBank||{},paidNetByBank:T.paidNetByBank||{},roundup:T.roundupThisMonth||0,monthlyInvest:T.monthlyInvestThisMonth||0};
      const filas=c.accountBalanceRows(b.s,a=>c.saldoCuentaMostrada(a,o)); b.set(s=>({...s,accountBalanceHistory:c.recordAccountBalances(s.accountBalanceHistory,c.netWorthDay(),filas,c.netWorthDay(reloj.t+36e5))}),false); },
    // React repite los updaters: dos veces sobre el mismo estado tienen que dar lo mismo.
    caja:s0=>{ const b={s:s0}; b.set=conSet(f=>f,f=>{ const x=f(b.s); b.s=f(b.s); assert.equal(JSON.stringify(x),JSON.stringify(b.s)); }); return b; },
    abre:(b,edita)=>{ b.set(x=>x,false); if(edita) b.set(edita); return b; },
    llega:(b,...g)=>b.set(s=>({...s,expenses:s.expenses.concat(g)})),
    nombra:b=>nombra(b.set,b.s.accounts[0])("Otra etiqueta"),
    teclea:(s,v)=>c.manualBalanceWrite(s,[{id:s.accounts[0].id,typed:v,expected:c.manualBalanceTarget(s.accounts[0])}]),
    lee:(s,enlaces)=>({...c.applyBankBalances(s,enlaces).state,obBalAt:horas(s,enlaces)}),
    baja:(b,nube)=>b.set(prev=>baja(json(prev),json(c.slimForCloud(nube)),{},false,"u","u",{updated_at:new Date(reloj.t).toISOString()},{at:reloj.t,pending:[],confirmed:[]},{current:{user:{id:"u"}}},{current:"__recibo"}),false),
    par:b=>[M.liq(b.s),M.liq(M.frio(b.s))] };
  return M;
}
const N=carga(COPIA||AQUI);
const viejo=raiz=>carga(raiz||AQUI,!raiz);

const gasto=(id,date,amount,mas)=>({id,uuid:id,date,amount,merchant:"Compra "+id,category:"super",source:"manual",ent:"sabadell",...mas});
const DE_OCT=gasto("a","2026-10-25T12:00:00Z",100), TARDE=gasto("t","2026-10-29T12:00:00Z",35), OB={source:"ob"};
const cartera=M=>({...json(M.c.buildEmpty()),onboarded:true,_dynBalAnchored:true,accounts:[{id:"d",ent:"sabadell",role:"diario",spendFrom:true,value:1000}],expenses:[],trAnchor:"2026-10",_historyOwner:"u"});
const conGasto=(M,s)=>({...s,settings:{...s.settings,expenseBanks:["sabadell"]}});
const enlace=(aspsp,uid,v,balanceAt,entera,ok=true)=>({aspsp,ok,...(entera?{balanceAt}:{}),accounts:[{uid,iban:"ES000000000000000000000"+(uid==="s"?1:2),name:"Cuenta "+uid,currency:"EUR",balanceAt,balances:ok?[{type:"ITAV",amount:String(v),currency:"EUR"}]:[]}]});
const SAB="Banco de Sabadell", NOV="2026-11-02T10:00:00Z", DIC="2026-12-02T10:00:00Z";
// Cuenta del banco con 1000, 100 gastados el 25/10 y leída otra vez ese mes con `v`.
function leida(M,v,hora,entera){
  M.pon("2026-10-03T10:00:00Z");
  let s=M.lee({...json(M.c.buildEmpty()),onboarded:true},[enlace(SAB,"s",1000,"2026-10-03T10:00:00Z",entera)]);
  s=conGasto(M,M.c.promoteObAccount(s,M.total(s),s.obAccounts[0].key,"diario"));
  s={...s,expenses:[{...DE_OCT,...OB}]};
  M.pon(hora);
  return M.frio(M.lee(s,[enlace(SAB,"s",v,hora,entera)]));
}

const tabla=[];
const fila=(caso,pub,debe,hace)=>tabla.push({n:tabla.length+1,caso,pub,debe,hace});

for(const mes of [NOV,DIC]) for(const modo of ["","reabre","acuse","nombre"])   // 1-8
  fila("gasto del 29/10 tras cerrar "+mes.slice(5,7)+" "+modo,modo==="reabre"?[900,900]:[1000,865],[865,865],M=>{
    M.pon("2026-10-25T10:00:00Z");
    let b=M.caja(conGasto(M,cartera(M))); M.llega(b,DE_OCT);
    M.pon(mes); M.abre(b);
    if(modo==="reabre") b=M.caja(M.frio(b.s));
    if(modo==="acuse") b=M.caja({...b.s,_stateSync:{base:json(b.s)}});
    if(modo==="nombre") M.nombra(b);
    M.llega(b,TARDE); b.set(s=>({...s,expenses:s.expenses.slice()}));
    return M.par(b);
  });
for(const mes of [NOV,DIC]) for(const mezcla of ["viejo-viejo","viejo-nuevo","nuevo-viejo","nuevo-nuevo"])   // 9-16
  fila("dos móviles "+mezcla+" "+mes.slice(5,7),[900,900],[900,900],(M,V)=>{
    const [A,B]=mezcla.split("-").map(x=>x==="nuevo"?M:V), otro=A===B?carga(COPIA||AQUI,A===V):B;
    A.pon("2026-10-25T10:00:00Z"); otro.pon("2026-10-25T10:00:00Z");
    const base=json(A.teclea(conGasto(A,cartera(A)),1000)), a=A.caja(base), b=otro.caja(json(base));
    A.pon(mes); otro.pon(mes); A.abre(a); b.set(s=>otro.teclea(s,900));
    const junta=(X,mio,suyo)=>X.frio(X.c.fusionarEstado3(json(base),mio,json(suyo)).estado);
    const uno=junta(A,a.s,{...json(b.s),_savedAt:otro.ahora()});
    return [A.liq(uno),otro.liq(junta(otro,b.s,uno))];
  });
for(const cuando of ["antes","durante","después"]) for(const reabre of [false,true])   // 17-22
  fila("nombre "+cuando+(reabre?" y reabrir":""),reabre?[900,900]:[1000,865],[865,865],M=>{
    M.pon("2026-10-25T10:00:00Z");
    let b=M.caja(conGasto(M,cartera(M))); M.llega(b,DE_OCT);
    if(cuando==="antes") M.nombra(b);
    M.pon(NOV); if(cuando==="durante") M.nombra(b); else M.abre(b); if(cuando==="después") M.nombra(b);
    if(reabre) b=M.caja(M.frio(b.s));
    M.llega(b,TARDE); b.set(s=>({...s,expenses:s.expenses.map(x=>({...x}))}));
    return M.par(b);
  });
for(const entera of [false,true]) for(const antes of [true,false])   // 23-26
  fila("lecturas el 28/10 y el 2/11, gasto "+(antes?"antes":"después"),[865,730],[865,865],M=>{
    const b=M.caja(leida(M,900,"2026-10-28T10:00:00Z",entera)); M.pon(NOV); M.abre(b); M.nombra(b);
    const lee=()=>b.set(s=>M.lee(s,[enlace(SAB,"s",865,NOV,entera)]));
    if(antes) M.llega(b,{...TARDE,...OB}); lee(); if(!antes) M.llega(b,{...TARDE,...OB}); lee();
    return M.par(b);
  });
/* 27-34. LÍMITE CONOCIDO: el móvil sin actualizar, aún en el mes anterior, teclea 850 sobre un saldo que él no ha
   cerrado. El fallo está en ese móvil; aquí solo se exige lo mismo que ya daba. Cifras: al bajar y al volver al viejo. */
for(const v of ["320","310"]) for(const seg of [-120,120]) for(const reabre of [false,true])
  fila("móvil ."+v+", reloj "+seg+" s"+(reabre?", reabierto":""),reabre?[850,850]:[750,seg<0?750:850],reabre?[850,850]:[750,seg<0?750:850],(M,V320,V310)=>{
    const V=v==="320"?V320:V310;
    M.pon("2026-10-25T10:00:00Z"); V.pon("2026-10-25T10:00:00Z");
    let s={...M.teclea(conGasto(M,cartera(M)),1000),expenses:[DE_OCT],_savedAt:M.ahora()};
    s._stateSync=M.c.estadoSyncPull(null,s,"u","r0")._stateSync;
    const a=M.caja(s); let b=V.caja(json(s));
    M.pon(NOV); V.pon(Date.parse(NOV)+seg*1000); M.abre(a);
    if(reabre) b=V.caja(V.frio(b.s));
    b.set(x=>V.teclea(x,850));
    const nube={...b.s,_savedAt:V.ahora()};
    M.baja(a,nube); const uno=M.liq(a.s); M.baja(a,nube); assert.equal(M.liq(a.s),uno,"bajar dos veces da lo mismo");
    V.baja(b,{...a.s,_savedAt:M.ahora()});
    return [uno,V.liq(b.s)];
  });
for(const entera of [false,true]) for(const dia of ["28","29","30"])   // 35-40: leída el 29/10 a las 10:00Z
  fila("lectura del 29/10, gasto del "+dia+"/10",dia==="28"?[965,830]:[1000,865],[865,865],M=>{
    const b=M.caja(leida(M,dia==="28"?865:900,"2026-10-29T10:00:00Z",entera)); M.pon(NOV); M.abre(b);
    M.llega(b,gasto("t","2026-10-"+dia+"T12:00:00Z",35,OB));
    return M.par(b);
  });
fila("dos bancos, uno sin leer",[1865,1730],[1730,1730],M=>{   // 41
  const los=(v,t)=>[enlace(SAB,"s",v,t),enlace("BBVA","b",v,t)];
  M.pon("2026-10-03T10:00:00Z");
  let s=M.c.applyBankBalances({...json(M.c.buildEmpty()),onboarded:true},los(1000,"2026-10-03T10:00:00Z")).state;
  for(const a of [...s.obAccounts]) s=M.c.promoteObAccount(s,M.total(s),a.key,"diario");
  s={...s,settings:{...s.settings,expenseBanks:["sabadell","bbva"]},expenses:[{...DE_OCT,...OB},{...DE_OCT,...OB,id:"b",uuid:"b",ent:"bbva"}]};
  M.pon("2026-10-28T10:00:00Z"); s=M.frio(M.c.applyBankBalances(s,los(900,"2026-10-28T10:00:00Z")).state);
  M.pon(NOV); const b=M.abre(M.caja(s));
  b.set(x=>M.c.applyBankBalances(x,[enlace(SAB,"s",865,NOV),enlace("BBVA","b",900,"2026-10-28T10:00:00Z",false,false)]).state);
  M.llega(b,{...TARDE,...OB},{...TARDE,...OB,id:"tb",uuid:"tb",ent:"bbva"});
  return M.par(b);
});

/* 42-48. Un móvil nuevo baja el estado antes que los gastos: que aún no estén no es que se hayan borrado. Se mira lo que
   pinta y guarda sin ellos, lo que sale cuando llegan y lo que se lleva un móvil viejo si se subió en ese rato.
   En las tres últimas ese móvil cierra además noviembre sin gastos: hay 850 (100 de octubre y 50 de noviembre). */
const sinGastos=(M,baja=NOV)=>{
  M.pon("2026-10-25T10:00:00Z"); let a=M.caja(conGasto(M,cartera(M))); M.llega(a,DE_OCT);
  M.pon(NOV); M.abre(a); a=M.frio(a.s); M.pon(baja);
  const b=M.caja({...json(M.c.buildEmpty()),_historyOwner:"u"}); M.baja(b,{...a,_savedAt:M.ahora()});
  return b;
};
fila("móvil nuevo, estado sin gastos",[900,900],[900,900],M=>M.par(sinGastos(M)));
fila("móvil nuevo, llegan los gastos",[900,900],[900,900],M=>{ const b=M.caja(M.frio(sinGastos(M).s)); M.llega(b,DE_OCT); return M.par(b); });
fila("móvil nuevo, llega antes el tardío",[900,900],[900,865],M=>{
  const b=sinGastos(M); M.llega(b,TARDE); const uno=M.liq(b.s); M.llega(b,DE_OCT); return [uno,M.liq(b.s)]; });
fila("móvil nuevo, sube sin gastos y lo baja uno viejo",[900,900],[900,900],(M,V)=>{
  const nube=sinGastos(M).s; V.pon(NOV); const v=V.caja({...json(V.c.buildEmpty()),_historyOwner:"u"});
  V.baja(v,{...nube,_savedAt:V.ahora()}); V.llega(v,DE_OCT); return V.par(v); });
const DE_NOV=gasto("n","2026-11-10T12:00:00Z",50);
fila("móvil nuevo en diciembre, sin gastos y luego con ellos",[900,900],[900,850],M=>{
  const b=sinGastos(M,DIC), uno=M.liq(b.s); M.llega(b,DE_OCT,DE_NOV); return [uno,M.liq(b.s)]; });
for(const antes of [DE_OCT,DE_NOV])
  fila("móvil nuevo, abierto en diciembre, llega antes "+antes.id,[900,850],[850,850],M=>{
    const b=sinGastos(M); M.pon(DIC); M.abre(b); M.llega(b,antes); M.llega(b,DE_OCT===antes?DE_NOV:DE_OCT); return M.par(b); });

/* 49-57. Lo que un móvil nuevo y uno viejo se pasan por la nube al cambiar de mes. Menos la 50, todas salían peor que la
   publicada y se quedaban así. `A` tenía la cartera, `V` es el viejo con lo mismo y `B` uno nuevo que baja el estado sin gastos.
   Con `sinNota`, la fila aún la cerró una versión anterior y no trae lo que restó. */
const tres=(M,V,sinNota,de=cartera)=>{
  const X=sinNota?V:M, pon=t=>{ M.pon(t); V.pon(t); }, nube=(de,x)=>({...json(x.s),_savedAt:de.ahora()}); let min=0;
  pon("2026-10-25T10:00:00Z"); let a=X.caja(conGasto(M,de(M))); X.llega(a,DE_OCT); let v=V.caja(json(a.s));
  pon(NOV); X.abre(a); a=M.caja(json(X.frio(a.s))); v=V.caja(V.frio(v.s));
  const b=M.caja({...json(M.c.buildEmpty()),_historyOwner:"u"}); M.baja(b,nube(M,a));
  return {a,b,v,nube, pasa:t=>pon(Date.parse(t||NOV)+6e4*++min), sube:(X,x,Y,y)=>{ pon(M.ahora()+6e4); Y.baja(y,nube(X,x)); }};
};
fila("móvil nuevo sin gastos, uno de noviembre a mano, sube y lo baja uno viejo",[850,850],[850,850],(M,V)=>{
  const {b,v,pasa,sube}=tres(M,V); pasa(DIC); M.abre(b); M.llega(b,DE_NOV); V.llega(v,DE_NOV); sube(M,b,V,v); V.abre(v); return V.par(v); });
fila("el mismo móvil nuevo cuando le llegan los demás",[900,850],[850,850],(M,V)=>{
  const {b,pasa}=tres(M,V); pasa(DIC); M.abre(b); M.llega(b,DE_NOV); M.llega(b,DE_OCT); return M.par(b); });
fila("un móvil viejo cierra noviembre y uno nuevo lo baja antes que los gastos",[850,850],[850,850],(M,V)=>{
  const {a,b,v,pasa,sube}=tres(M,V); sube(M,a,V,v); pasa(DIC); V.llega(v,DE_NOV); v.s=V.frio(v.s); sube(V,v,M,b); M.llega(b,DE_OCT,DE_NOV); return M.par(b); });
fila("tecleado en el viejo y sube uno nuevo que no ha tocado nada",[815,815],[815,815],(M,V)=>{
  const {a,b,v,pasa,sube}=tres(M,V); sube(M,b,V,v); sube(M,a,V,v); pasa(DIC); v.set(s=>V.teclea(s,815)); sube(M,b,V,v); return V.par(v); });
fila("tecleado en el nuevo y sube uno viejo que no ha tocado nada",[815,815],[815,815],(M,V)=>{
  const {a,b,v,pasa,sube}=tres(M,V); pasa(DIC); sube(M,a,M,b); b.set(s=>M.teclea(s,815)); sube(V,v,M,b); return M.par(b); });
fila("el viejo cierra sin tener aún el gasto y no resta nada",[850,850],[850,850],(M,V)=>{
  const {b,v,nube,pasa}=tres(M,V,true); pasa(DIC); v.s=V.frio(v.s); const suya=nube(V,v);
  pasa(DIC); M.llega(b,DE_OCT,DE_NOV); b.s=M.frio(b.s); M.baja(b,suya); return M.par(b); });
fila("tecleado en un móvil nuevo al que le faltan gastos, con noviembre aún abierto",[815,765],[815,815],(M,V)=>{
  const {b,pasa}=tres(M,V); pasa(DIC); M.abre(b); M.llega(b,DE_NOV); b.set(s=>M.teclea(s,815)); return M.par(b); });
fila("tecleado en el viejo y a uno nuevo le llega antes el gasto",[815,815],[815,815],(M,V)=>{
  const {b,v,nube,pasa,sube}=tres(M,V,true); pasa(DIC); v.s=V.frio(v.s); sube(V,v,M,b); v.set(s=>V.teclea(s,815)); const suya=nube(V,v);
  pasa("2026-12-02T11:00:00Z"); M.llega(b,DE_OCT,DE_NOV); M.baja(b,suya); return M.par(b); });
fila("tecleado en el nuevo y sube otro nuevo al que le llegó el gasto",[815,815],[815,815],(M,V)=>{
  const {a,b,v,nube,pasa,sube}=tres(M,V,true); pasa(DIC); v.s=V.frio(v.s); const suya=nube(V,v); sube(V,v,M,a); a.set(s=>M.teclea(s,815));
  pasa("2026-12-02T11:00:00Z"); M.baja(b,suya); M.llega(b,DE_OCT,DE_NOV); sube(M,b,M,a); return M.par(a); });

/* 58-62. El viejo teclea y luego cierra: lo que restó se saca de la lectura que viaja con la nube (`cierreAjeno`). */
fila("tecleado en el viejo en noviembre, cierra sin el gasto y no lo resta",[865,865],[815,815],(M,V)=>{
  const {b,v,pasa,sube}=tres(M,V); pasa(); v.set(s=>V.teclea(s,865)); pasa(DIC); v.s=V.frio(v.s); sube(V,v,M,b); M.llega(b,DE_OCT,DE_NOV); return M.par(b); });
fila("lo mismo, y el viejo ya tenía el gasto",[815,815],[815,815],(M,V)=>{
  const {b,v,pasa,sube}=tres(M,V); pasa(); v.set(s=>V.teclea(s,865)); v.set(s=>({...s,expenses:s.expenses.concat(DE_NOV)}),false);
  pasa(DIC); v.s=V.frio(v.s); sube(V,v,M,b); M.llega(b,DE_OCT,DE_NOV); return M.par(b); });
fila("tecleado en el viejo ya en diciembre y cierra después",[765,765],[815,815],(M,V)=>{
  const {b,v,pasa,sube}=tres(M,V); v.set(s=>({...s,expenses:s.expenses.concat(DE_NOV)}),false); pasa(DIC); v.set(s=>V.teclea(s,815));
  v.s=V.frio(v.s); sube(V,v,M,b); M.llega(b,DE_OCT,DE_NOV); return M.par(b); });
fila("lo mismo, con los gastos ya en el nuevo",[765,765],[815,815],(M,V)=>{
  const {a,v,pasa,sube}=tres(M,V); M.llega(a,DE_NOV); v.set(s=>({...s,expenses:s.expenses.concat(DE_NOV)}),false); pasa(DIC); v.set(s=>V.teclea(s,815));
  v.s=V.frio(v.s); sube(V,v,M,a); return M.par(a); });

fila("tecleado en el viejo sin subir y le bajan la fila con un gasto atrasado",[815,815],[815,815],(M,V)=>{
  const {a,v,nube,pasa}=tres(M,V); pasa(DIC); M.abre(a); V.baja(v,nube(M,a)); pasa(DIC); v.set(s=>V.teclea(s,815));
  pasa(DIC); M.llega(a,DE_NOV); V.baja(v,nube(M,a)); pasa(DIC); M.baja(a,nube(V,v)); return M.par(a); });
// Cada subida se confirma, como en la app: lo enviado pasa a ser la base.
const confirma=(X,x)=>{ const nube=json(X.c.slimForCloud({...x.s,_savedAt:x.s._savedAt||X.ahora()})); x.s=X.c.estadoSyncAck(x.s,"u",nube,(x.s._stateSync||{}).revision,new Date(X.ahora()).toISOString()); return nube; };
/* 63. Dos móviles nuevos: uno teclea en noviembre sin poder subirlo y el otro cierra y resta el gasto atrasado. */
fila("tecleado en noviembre en un nuevo y el otro nuevo ya cerró y restó",[815,815],[815,815],(M,V)=>{
  const {a,b,pasa}=tres(M,V); let nube;
  const sube=x=>{ nube=confirma(M,x); };
  sube(a); M.baja(b,nube); pasa(); b.set(s=>M.teclea(s,865)); pasa(DIC); M.abre(a); sube(a);
  pasa(DIC); M.llega(a,DE_NOV); b.set(s=>({...s,expenses:s.expenses.concat(DE_OCT,DE_NOV)}),false); M.baja(b,nube); sube(b);
  pasa(DIC); M.baja(a,nube); return M.par(a); });

/* 64-68. El viejo teclea, toca algo más y cierra: la lectura se borra y queda el punto que pintó ese día en la gráfica (`sinRestar`).
   Solo la 64 lo aprovecha; en las otras la cuenta ya estaba bien y no hay que tocarla. Cada paso pinta, como con Cartera abierta. */
const cuenta=(M,V,pasos,{de,tarde=[DE_NOV]}={})=>{
  const {a,v,nube}=tres(M,V,false,de), otro=V.caja(json(v.s)), pon=t=>{ M.pon(t); V.pon(t); };
  const haz={teclea:(b,x)=>b.set(s=>V.teclea(s,x)), gasto:(b,g)=>V.llega(b,g), toca:b=>b.set(s=>({...s,settings:{...s.settings}})), abierto:()=>{},
    cierra:b=>{ b.s=V.frio(b.s); }, diaria:b=>b.set(s=>V.c.applyAccountRole(s,V.total(s),"d","diario")), baja:b=>V.baja(b,json((b===v?otro:v).s))};
  // `segundo`: ese paso lo da otro móvil viejo, que hasta que baja la nube sigue con lo suyo.
  pasos.forEach(([dia,que,x,segundo])=>{ const b=segundo?otro:v; pon(dia+":00Z"); haz[que](b,x); V.pinta(b); }); pon("2026-12-03T12:00:00Z");
  const suya=nube(V,v); M.llega(a,...tarde); M.baja(a,suya);
  return {sube:JSON.stringify(V.c.slimForCloud(suya)),puntos:suya.accountBalanceHistory["acc:d"],fila:()=>[a.s,M.frio(a.s)].map(s=>s.accounts.find(x=>x.id==="d").value),sale:M.par(a)};
};
fila("tecleado dos veces en el viejo, cierra sin el gasto y no lo resta",[865,865],[815,815],(M,V)=>cuenta(M,V,
  [["2026-11-05T09:59","teclea",865],["2026-11-05T10:00","teclea",865],["2026-12-02T10:00","cierra"]]).sale);
fila("tecleado antes del gasto, que el viejo apunta y resta",[865,865],[865,865],(M,V)=>cuenta(M,V,
  [["2026-11-05T10:00","teclea",915],["2026-11-10T13:00","gasto",DE_NOV],["2026-12-02T10:00","cierra"]]).sale);
// Solo la fila de esa cuenta: el gasto era de la otra, la diaria de entonces.
const DOS=M=>({...cartera(M),accounts:[{id:"d",ent:"sabadell",role:"fijos",value:900},{id:"o",ent:"sabadell",role:"diario",spendFrom:true,value:1000}]});
fila("tecleado en una cuenta que se hizo la de gasto después",[865,865],[865,865],(M,V)=>cuenta(M,V,
  [["2026-11-05T10:00","teclea",865],["2026-12-02T10:00","cierra"],["2026-12-02T11:00","diaria"]],{de:DOS}).fila());
// Llegan el de 50 y otro sin hora del día de la lectura: no se sabe si el punto lo llevaba, y se deja lo de la publicada.
fila("el gasto que falta y otro sin hora el mismo día de la lectura",[865,865],[865,865],(M,V)=>cuenta(M,V,
  [["2026-11-05T10:00","teclea",865],["2026-11-05T10:01","toca"],["2026-12-02T10:00","cierra"]],{tarde:[gasto("q","2026-11-05",35),DE_NOV]}).sale);
/* 68. Bien leído en diciembre, con el punto de ese día pisado por otro móvil viejo que aún no había cerrado noviembre. */
const NOV_LEIDO=[["2026-11-05T10:00","teclea",815],["2026-11-10T13:00","gasto",DE_NOV],["2026-11-10T14:00","baja",0,1],["2026-11-10T14:01","gasto",DE_NOV,1]];
const PISA=["2026-12-02T11:00","toca",0,1], JUNTA=[["2026-12-03T10:00","baja",0,1],["2026-12-03T10:01","baja"]];
const CERRO=[...NOV_LEIDO,["2026-12-02T10:00","cierra"],["2026-12-02T10:30","teclea",765],["2026-12-02T10:40","toca"],PISA,...JUNTA];
fila("tecleado con noviembre ya cerrado y el punto de otro móvil sin cerrar",[765,765],[765,765],(M,V)=>cuenta(M,V,CERRO).sale);

/* 69. Lo tecleado en un nuevo ya está en la nube y un viejo que no lo había bajado sube su fila encima al tocar otra cosa.
   El nuevo cierra el mes antes de volver a bajar: manda lo suyo, como cuando el cierre contaba como edición. */
fila("tecleado y subido en un nuevo, y uno viejo atrasado sube encima su fila",[815,815],[815,815],(M,V)=>{
  const {a,b,v,pasa}=tres(M,V), uno=confirma(M,a); M.baja(b,uno); V.baja(v,uno); M.llega(b,DE_OCT);
  pasa(); b.set(s=>M.teclea(s,865)); confirma(M,b); pasa(); v.set(s=>({...s,settings:{...s.settings,toque:1}})); const suya=confirma(V,v);
  pasa(DIC); M.llega(b,DE_NOV); b.s=M.frio(b.s); M.baja(b,suya); return M.par(b); });

/* 70. Como la 64, con la nota de octubre aún en la fila: el viejo la bajó, tecleó encima y no la toca. Es de antes de esa lectura. */
fila("tecleado dos veces en el viejo con la nota del mes anterior en la fila",[815,815],[815,815],(M,V)=>{
  const {a,b,v,pasa}=tres(M,V); let nube=confirma(M,a), rev=0; const visto=new Map([[a,0]]);
  const sinc=(X,x,t)=>{ pasa(t); if(visto.get(x)!==rev) X.baja(x,nube); X.pinta(x); nube=confirma(X,x); visto.set(x,++rev); };
  const teclea=()=>{ pasa(); V.pinta(v); v.set(s=>V.teclea(s,865)); V.pinta(v); };
  sinc(V,v); teclea(); sinc(V,v); sinc(M,b); teclea(); sinc(V,v,DIC); M.llega(b,DE_OCT,DE_NOV); b.s=M.frio(b.s); sinc(M,b,DIC); return M.par(b); });

/* 71 en adelante. VARIAS CUENTAS DEL MISMO BANCO y la de gasto cambiada: el atrasado se restaba en todas las que lo habían sido
   (1780 por 1815, 2720 por 2790). Aquí el total no basta, puede cuadrar con la cuenta equivocada: se mira el saldo de CADA una, y
   de tres maneras: sin cerrar nunca la app, al volver a abrirla, y abriéndola de nuevo cada mes.
   Pasos: un día avanza el reloj y abre; `>o` hace de `o` la de gasto; un gasto llega; una función hace lo demás. */
const CTA=(id,mas)=>({id,ent:"sabadell",role:"fijos",value:1000,...mas}), D1=CTA("d",{role:"diario",spendFrom:true}), O1=CTA("o"), P1=CTA("p"), SOBRE=CTA("e",{ent:"efectivo"});
const DIA=d=>(d<"02"?"2027-":"2026-")+d+"T10:00:00Z";
const BANCOS=(M,accounts)=>{ const s={...cartera(M),accounts:json(accounts)}; s.settings={...s.settings,expenseBanks:["sabadell","bbva"]}; return s; };
const ve=(M,s)=>{ const T=M.total(s), o={injTR:T.injTR||0,spentByBank:T.spentByBank||{},paidNetByBank:T.paidNetByBank||{},roundup:T.roundupThisMonth||0,monthlyInvest:T.monthlyInvestThisMonth||0};
  return s.accounts.map(a=>a.id+" "+M.c.saldoCuentaMostrada(a,o)).join(", "); };
const veces=(x,n)=>{ const l=x.split(" / "); return l.length>1?l:Array(n).fill(x); };
const varias=(caso,pub,debe,accounts,pasos)=>fila(caso,veces(pub,3),veces(debe,3),M=>{
  const corre=frio=>{ M.pon(DIA("10-25")); const b=M.caja(BANCOS(M,accounts));
    for(const q of pasos){
      if(typeof q==="function") q(b,M); else if(typeof q!=="string") M.llega(b,q);
      else if(q[0]===">") b.set(s=>M.c.applyAccountRole(s,M.total(s),q.slice(1),"diario"));
      else { M.pon(DIA(q)); M.abre(b); if(frio) b.s=M.frio(b.s); }
    } return b.s; };
  const s=corre(false); return [ve(M,s),ve(M,M.frio(s)),ve(M,M.frio(corre(true)))];
});
const G=(id,dia,amount,mas)=>gasto(id,DIA(dia).replace("T10","T12"),amount,mas), T=(dia,mas)=>G("t",dia,35,mas), EFE={ent:"efectivo"};
const abre=(b,M)=>{ b.s=M.frio(b.s); }, borra=id=>b=>b.set(s=>({...s,accounts:s.accounts.filter(a=>a.id!==id)}));
const lee=(id,v)=>(b,M)=>b.set(s=>M.c.manualBalanceWrite(s,[{id,typed:v,expected:M.c.manualBalanceTarget(s.accounts.find(a=>a.id===id))}]));
const OCT=(...mas)=>["10-25",G("a","10-25",100,...mas),"11-02"], N50=G("n","11-10",50), C25=G("c","12-10",25), DOS_MESES=[...OCT(),">o",N50,"12-02"], TRES=[...DOS_MESES,">p",C25,"01-02"];
const SUMA="d 1000, o 1000 / d 1000, o 815 / d 900, o 950";   // lo que da la publicada en casi todas: todo a la de hoy
varias("dos cuentas, el atrasado es de cuando la de gasto era la primera",SUMA,"d 865, o 950",[D1,O1],[...DOS_MESES,T("10-20")]);
varias("dos cuentas, el atrasado es de cuando era la segunda",SUMA,"d 900, o 915",[D1,O1],[...DOS_MESES,T("11-20")]);
for(const [mes,debe] of [["10","d 865, o 950, p 975"],["11","d 900, o 915, p 975"],["12","d 900, o 950, p 940"]])
  varias("tres cuentas, una por mes, atrasado del "+mes,"d 1000, o 1000, p 1000 / d 1000, o 1000, p 790 / d 900, o 950, p 975",debe,[D1,O1,P1],[...TRES,T(mes+"-20")]);
for(const [mes,debe] of [["10","d 840, o 950"],["11","d 875, o 915"],["12","d 840, o 950"]])
  varias("se vuelve a la primera, atrasado del "+mes,"d 1000, o 1000 / d 790, o 1000 / d 875, o 950",debe,[D1,O1],[...DOS_MESES,">d",C25,"01-02",T(mes+"-20")]);
for(const [dia,debe] of [["11-05","d 850, o 965"],["11-20","d 850, o 965"]])
  varias("cambio a mitad de mes, atrasado del "+dia,"d 950, o 1050 / d 950, o 865 / d 850, o 1000",debe,[D1,O1],[...OCT(),"11-12",N50,">o","12-02",T(dia)]);
varias("ida y vuelta en el mismo mes","d 1050, o 950 / d 865, o 950 / d 900, o 950","d 865, o 950",[D1,O1],[...OCT(),">o","11-12",N50,">d","12-02",T("11-05")]);
for(const [mes,debe] of [["10","d 1000, o 1000, e 815"],["11","d 1000, o 1000, e 815"]])
  varias("en efectivo, atrasado del "+mes,"d 1000, o 1000, e 1000 / d 1000, o 1000, e 815 / d 1000, o 1000, e 850",debe,[D1,O1,SOBRE],[...OCT(EFE),">o",G("n","11-10",50,EFE),"12-02",T(mes+"-20",EFE)]);
for(const [mes,debe] of [["10","d 1000, e 865, b 950"],["11","d 1000, e 900, b 915"]])
  varias("dos sobres de efectivo, atrasado del "+mes,"d 1000, e 1000, b 1000 / d 1000, e 1000, b 815 / d 1000, e 900, b 950",debe,[D1,SOBRE],[...OCT(EFE),b=>b.set(s=>({...s,accounts:s.accounts.concat({...SOBRE,id:"b"})})),G("n","11-10",50,EFE),"12-02",T(mes+"-20",EFE)]);
for(const [mes,debe] of [["10","d 900, e 915"],["11","d 900, e 915"]])
  varias("el sobre fue la de gasto en noviembre, atrasado en efectivo del "+mes,"d 1000, e 1000 / d 900, e 915 / d 900, e 950",debe,[D1,SOBRE],[...OCT(),">e",G("n","11-10",50,EFE),"12-02",">d",T(mes+"-20",EFE)]);
varias("la cuenta que cerró ese mes ya no está","d 1000 / d 815 / d 900","d 900",[D1,O1],[...DOS_MESES,">d",borra("o"),T("11-20")]);
for(const [mes,debe] of [["10","d 865, o 950"],["11","d 900, o 915"]])
  varias("dos bancos y atrasado sin banco del "+mes,"d 1000, o 1000 / d 1000, o 915 / d 900, o 950",debe,[D1,{...O1,ent:"bbva"}],[...OCT(),">o",{...N50,ent:"bbva"},"12-02",T(mes+"-20",{ent:undefined})]);
varias("tecleada después la que cerró ese mes: ya lo lleva","d 865, o 850 / d 865, o 850 / d 865, o 950","d 865, o 950",[D1,O1],[...DOS_MESES,abre,"12-03",lee("d",865),T("10-20")]);
varias("tecleada después la otra: se resta igual","d 1000, o 950 / d 1000, o 950 / d 900, o 950","d 865, o 950",[D1,O1],[...DOS_MESES,abre,"12-03",lee("o",950),T("10-20")]);
varias("meses cerrados sin decir en qué cuenta: no se resta","d 1000, o 850 / d 1000, o 850 / d 900, o 950","d 900, o 950",[D1,O1],[...DOS_MESES,abre,b=>b.set(s=>({...s,accounts:s.accounts.map(({cierreReglas,cierreGasto,...a})=>a)})),T("10-20")]);
varias("meses cerrados por la publicada, sin nota de lo restado","d 1000, o 850 / d 1000, o 850 / d 900, o 950","d 900, o 950",[D1,O1],[...DOS_MESES,abre,b=>b.set(s=>({...s,accounts:s.accounts.map(({cierreGasto,...a})=>a)})),T("10-20")]);
for(const [q,mismo,pub,debe] of [["distinto",false,"d 1000, o 1000 / d 1000, o 800 / d 900, o 1000","d 800, o 1000"],
  ["el mismo",true,"d 1000, o 1000 / d 1000, o 900 / d 900, o 1100","d 900, o 1000"]]) varias("posible repetido del mes que cerró la otra, resuelto: "+q,pub,debe,[D1,O1],[...OCT(),">o",G("t","10-25",100,{possibleDup:true,possibleDupOf:"a"}),(b,M)=>b.set(s=>M.c.resolvePossibleDup(s,"t",mismo))]);
/* De quién es el gasto. El banco dice la cuenta (`obAcc`): solo se resta si es la que cerró ese mes. Si es otra, aunque sea del
   mismo banco, o no se sabe cuál es, lo trae su propio saldo. Si no la dice, decide el banco. */
const IBAN={d:"CTA-A",o:"CTA-B",x:"CTA-X"}, DEL=c=>({source:"ob",extId:"x1",obAcc:IBAN[c]}), CON=[{...D1,bankIban:IBAN.d},{...O1,bankIban:IBAN.o}];
for(const [mes,cual,debe] of [["10","d","d 865, o 950"],["10","o","d 900, o 950"],["11","o","d 900, o 915"],["11","d","d 900, o 950"],["11","x","d 900, o 950"]])
  varias("el banco dice la cuenta "+cual+", atrasado del "+mes,SUMA,debe,CON,[...DOS_MESES,T(mes+"-20",DEL(cual))]);
varias("el banco lo da sin decir la cuenta",SUMA,"d 900, o 915",CON,[...DOS_MESES,T("11-20",{source:"ob",extId:"x1"})]);
varias("de otra cuenta del banco que solo se lee","d 1000 / d 865 / d 900","d 900",[D1],[b=>b.set(s=>({...s,obAccounts:[{key:"sabadell:x",ent:"sabadell",uid:"x",iban:IBAN.x,value:500,cur:"EUR"}]})),...OCT(),T("10-20",DEL("x"))]);
varias("una sola cuenta de ese banco, sin saber su número","d 1000 / d 865 / d 900","d 865",[D1],[...OCT(),T("10-20",DEL("d"))]);
varias("de otro banco que no cerró ningún mes","d 1000, o 1000 / d 1000, o 850 / d 900, o 950","d 900, o 950",CON,[...DOS_MESES,T("11-20",{...DEL("d"),ent:"bbva"})]);
/* Con dos móviles nuevos A y B (y V, uno viejo). `A:s` baja y sube; `A:>o` cambia la de gasto; `A:a` le llega ese gasto; `V:1000` teclea la `d`. Al final
   se sincronizan, les llega todo, se vuelven a abrir y se sincronizan otra vez: tiene que quedar lo mismo en todos. */
const varios=(caso,pub,debe,accounts,pasos)=>{ const n=pasos.includes("V:")?3:2; fila(caso,veces(pub,n),veces(debe,n),(M,V)=>{
  const GG={a:G("a","10-22",100),b:G("b","10-27",50),c:G("c","11-04",25),n:G("n","11-20",10)}; let t=0, nube=null;
  const pon=x=>{ t=x; M.pon(x); V.pon(x); }; pon(Date.parse(DIA("10-20")));
  const T={A:M,B:M,...(pasos.includes("V:")?{V}:{})}, L=Object.keys(T).map(n=>({n,X:T[n],b:T[n].caja(BANCOS(M,accounts)),rev:0}));
  const sinc=q=>{ pon(t+6e4); if(nube&&q.rev!==nube.rev) q.X.baja(q.b,nube.s); nube={s:confirma(q.X,q.b),rev:(nube?nube.rev:0)+1}; q.rev=nube.rev; };
  const da=(q,l)=>{ const f=l.filter(g=>Date.parse(g.date)<=t&&!q.b.s.expenses.some(e=>e.id===g.id)); if(f.length) q.X.llega(q.b,...json(f)); };
  L.forEach(sinc); L.forEach(sinc);
  for(const paso of pasos.split(" ")){ const [n,que]=paso.split(":"), q=L.find(x=>x.n===n); pon(t+6e4);
    if(!q) pon(Date.parse(DIA(paso))); else if(que==="s") sinc(q); else if(que==="abre") q.X.abre(q.b); else if(que[0]===">") q.b.set(s=>q.X.c.applyAccountRole(s,q.X.total(s),que.slice(1),"diario")); else if(+que) lee("d",+que)(q.b,q.X); else da(q,[GG[que]]); }
  L.forEach(sinc); L.forEach(q=>da(q,Object.values(GG))); L.forEach(q=>da(q,Object.values(GG)));
  for(const k of [1,2]) L.forEach(q=>{ q.b=q.X.caja(q.X.frio(q.b.s)); sinc(q); });
  return L.map(q=>ve(q.X,q.b.s));
}); };
varios("uno cambia la de gasto en noviembre y el otro cierra octubre","d 1000, o 975","d 850, o 975",[D1,O1],"11-02 11-08 B:>o");
varios("uno la cambia en octubre y al otro le llega el gasto con el mes cerrado","d 875, o 975","d 1000, o 825",[D1,O1],"B:>o 11-02 A:a 11-08");
varios("cambiada y subida, y vuelta a la primera el mes siguiente","d 850, o 1000","d 850, o 1000",[D1,O1],"A:s A:>o 11-02 A:>d");
varios("los dos la cambian a la vez, cada uno a una","d 1000, o 975, p 975","d 1000, o 1000, p 825",[D1,O1,P1],"A:>o B:>p 11-02 11-08");
varios("los dos la cambian con un mes ya cerrado en uno","d 1000, o 1000, p 965","d 815, o 1000, p 1000",[D1,O1,P1],"11-02 A:>p A:s 12-02 B:>o A:abre");
varios("ida y vuelta en los dos sin sincronizar","d 950, o 1000, p 1000","d 850, o 1000, p 1000",[D1,O1,P1],"B:>o 11-02 B:>d A:b A:>o A:>d");
varios("cada uno cierra un mes con su cuenta, con sobre de efectivo","d 975, o 975, e 1000","d 1000, o 825, e 1000",[D1,O1,SOBRE],"A:a A:s B:s B:>o 11-02 A:abre B:b 11-08 A:c");
varios("al cerrar el segundo mes le falta lo del primero, que cerró con la otra","d 1000, o 900","d 850, o 965",[D1,O1],"11-02 A:abre B:abre B:>o B:s 12-02 A:abre A:a");
varios("cambio de papel con gasto del mes ya dentro, y vuelta en el otro","d 900, o 950","d 900, o 950",[D1,O1],"B:>o 10-26 B:s A:a A:>o 11-02 B:>d A:b");
varios("uno viejo la cambia al empezar el mes","d 850, o 1000","d 850, o 1000",[D1,O1],"A:s 11-02 V:>o");
varios("uno viejo la cambia con gasto del mes nuevo ya dentro","d 825, o 1000","d 825, o 1000",[D1,O1],"A:s 11-02 11-08 V:c V:>o");
varios("uno viejo la teclea con todo dentro y la cambia","d 1000, o 1000","d 1000, o 1000",[D1,O1],"10-28 V:1000 11-02 V:>o");
/* FUERA DE LA TABLA: el gasto del MISMO día que la lectura, por lo que se sabe de su hora, si la lectura ya lo traía
   y si antes de que llegara se reabrió o se bajó de la nube (las dos cosas dan el cierre por firme). Lo que hay de verdad son siempre 865 y nada puede quedar más lejos que en la
   publicada. Sin hora e incluido (830) sigue mal, como en ella: sin hora no se distingue del que no iba incluido. */
const HORAS={"banco, solo fecha":["2026-10-29T11:00:00.000Z",OB],"a mano, solo día":["2026-10-29",{}],"a mano, vuelto de la nube":["2026-10-29T00:00:00.000Z",{}],
  "aviso de antes":["2026-10-29T07:41:12.000Z",{source:"macrodroid"}],"aviso de después":["2026-10-29T15:20:05.000Z",{source:"macrodroid"}]};
const LEE={banco:(M,v)=>leida(M,v,"2026-10-29T10:00:00Z",true),
  tecleado:(M,v)=>{ M.pon("2026-10-25T10:00:00Z"); const s={...conGasto(M,cartera(M)),expenses:[DE_OCT]}; M.pon("2026-10-29T10:00:00Z"); return M.frio(M.teclea(s,v)); }};
const extra=[];
for(const [origen,lee] of Object.entries(LEE)) for(const [hora,[date,mas]] of Object.entries(HORAS)) for(const dentro of [true,false]) for(const reabre of ["","reabierta","bajada de la nube"]){
  const sabe=hora.startsWith("aviso"); if(sabe&&dentro!==(hora==="aviso de antes")) continue;   // la hora ya dice si iba dentro
  extra.push({caso:origen+" · "+hora+(dentro?" · incluido":" · no incluido")+(reabre&&" · "+reabre+" antes"),
    pub:reabre?(dentro?[865,865]:[900,900]):dentro?[965,830]:[1000,865],
    debe:sabe?[865,865]:reabre?(dentro?[865,865]:[900,900]):dentro?[830,830]:[865,865],
    hace:M=>{ let b=M.caja(lee(M,dentro?865:900)); M.pon(NOV); M.abre(b); if(reabre==="reabierta") b=M.caja(M.frio(b.s)); else if(reabre) M.baja(b,b.s); M.llega(b,gasto("t",date,35,mas)); return M.par(b); }});
}

const V320=viejo(process.env.TABLA_320), V310=process.env.TABLA_310?viejo(process.env.TABLA_310):V320;
const mide=f=>f.hace(N,V320,V310), columna=COPIA?"pub":"debe";
const compara=filas=>assert.deepEqual(filas.map(f=>[f.n||0,f.caso,...mide(f)]),filas.map(f=>[f.n||0,f.caso,...f[columna]]));
test("las 117 filas de la tabla, exactas",()=>{ assert.equal(tabla.length,117); compara(tabla); });
test("el gasto del mismo día que la lectura, con hora y sin hora",()=>compara(extra));
test("fuera de la tabla nada queda más lejos de lo que hay que en la 4.26.320",()=>{
  extra.forEach(f=>f.debe.forEach((v,i)=>assert.ok(Math.abs(v-865)<=Math.abs(f.pub[i]-865),f.caso)));
});
if(!COPIA) test("sin hora y con el cierre firme, ni borrarlo ni bajarlo de otro móvil mueve el saldo",()=>{
  const g=gasto("t","2026-10-29T11:00:00.000Z",35,OB);
  let b=N.caja(leida(N,900,"2026-10-29T10:00:00Z",true)); N.pon(NOV); N.abre(b); N.llega(b,g);
  assert.equal(N.liq(b.s),865);
  // Otro móvil recibe la fila ya restada antes que el gasto: ni lo devuelve ni lo resta otra vez.
  const c=N.caja(json({...b.s,expenses:b.s.expenses.filter(x=>x.id!=="t")})); N.c.reconcileTR(c.s);
  c.set(x=>({...x,settings:{...x.settings}})); assert.equal(N.liq(c.s),865); N.llega(c,g); assert.equal(N.liq(c.s),865);
  b=N.caja(N.frio(b.s)); b.set(s=>({...s,expenses:s.expenses.filter(x=>x.id!=="t")})); assert.equal(N.liq(b.s),865);
  // Con la app aún abierta, en cambio, borrarlo o corregirlo devuelve lo justo.
  b=N.caja(leida(N,900,"2026-10-29T10:00:00Z",true)); N.pon(NOV); N.abre(b); N.llega(b,g);
  b.set(s=>({...s,expenses:s.expenses.map(x=>x.id==="t"?{...x,amount:20}:x)})); assert.equal(N.liq(b.s),880);
  b.set(s=>({...s,expenses:s.expenses.filter(x=>x.id!=="t")})); assert.equal(N.liq(b.s),900);
});
/* Dos móviles nuevos a los dos lados de la medianoche del cambio de mes: el que sigue en noviembre quitaba la nota del cierre del
   otro, el otro la volvía a poner, y se subían la fila sin parar (23/12/2026). Al bajar no puede quedar nada que responder. */
if(!COPIA) test("con uno aún en noviembre y otro ya en diciembre, bajar la nube no deja la cuenta pendiente de subir",()=>{
  const {a,b}=tres(N,V320), NOCHE="2026-11-30T22:50:00Z", YA="2026-11-30T23:05:00Z";
  N.pon(NOCHE); let nube=confirma(N,a); N.pon(YA); N.baja(b,nube); N.abre(b); nube=confirma(N,b); assert.ok(nube.accounts[0].cierreGasto);
  for(const [x,hora] of [[a,NOCHE],[b,YA],[a,NOCHE],[b,YA]]){
    N.pon(hora); N.baja(x,nube); assert.deepEqual(json(N.c.slimForCloud(x.s).accounts),nube.accounts); nube=confirma(N,x); }
});
/* EL LÍMITE, demostrado: tecleado ya en el mes nuevo y, si después se toca algo más en el viejo, la lectura se borra. Cada pareja
   son dos historias que suben a la nube el mismo estado, gráfica incluida, y con los mismos gastos, y en la cuenta hay dinero
   distinto. Ningún código puede acertar las dos: acercarse en la segunda estropea la primera, que hoy sale exacta. */
if(!COPIA) test("tecleado en el mes nuevo y sin la lectura, dos historias distintas suben la misma nube: no hay arreglo",()=>{
  // Hay 765 (cerró y luego leyó 765) y 815 (leyó 815 con noviembre aún abierto y el cierre lo restó otra vez).
  const iguales=(cerro,abierto)=>{ const [a,b]=[cerro,abierto].map(p=>cuenta(N,V320,p));
    assert.equal(a.sube,b.sube); assert.deepEqual([a.sale,b.sale],[[765,765],[765,765]]); return a.puntos.map(p=>p.value); };
  // El mismo día: el cierre pisa el punto de lo tecleado.
  assert.deepEqual(iguales([["2026-12-02T09:00","cierra"],["2026-12-02T10:00","teclea",765],["2026-12-02T11:00","gasto",DE_NOV]],
    [["2026-12-02T10:00","teclea",815],["2026-12-02T11:00","gasto",DE_NOV],["2026-12-02T12:00","cierra"]]),[765]);
  // Otro día: el punto 815 sigue ahí, pero también lo deja otro móvil que no había cerrado (fila 68).
  assert.deepEqual(iguales(CERRO,[...NOV_LEIDO,["2026-12-02T10:30","teclea",815],["2026-12-02T10:40","toca"],PISA,["2026-12-03T09:00","cierra"],...JUNTA]),[815,765,815,765]);
});
/* Y el otro: lo tecleado en el viejo sin subir, y después toca algo más (sin eso, fila 62). Otro móvil resta un gasto atrasado,
   y al bajarlo el viejo cambia la fila entera. De lo tecleado solo queda el punto de la gráfica, y el mismo lo deja un gasto
   apuntado ese día y borrado al siguiente: ni él ni los demás pueden saberlo. Para no pisarlo habría que no restar nunca el
   gasto atrasado, que es lo que esta tabla arregla. */
if(!COPIA&&process.env.TABLA_320) test("lo tecleado en el viejo sin subir no se distingue de un gasto borrado si luego toca algo más",()=>{
  const {a,v,nube}=tres(N,V320), pon=t=>{ N.pon(t); V320.pon(t); }, G=gasto("x","2026-12-02T10:00:00Z",85), toca=x=>x.set(s=>({...s,settings:{...s.settings}}));
  pon("2026-12-02T10:01:00Z"); N.abre(a); V320.baja(v,nube(N,a)); const sin=V320.caja(json(v.s));
  pon("2026-12-02T11:00:00Z"); v.set(s=>V320.teclea(s,815)); V320.llega(sin,G); [v,sin].forEach(x=>{ toca(x); V320.pinta(x); assert.equal(V320.liq(x.s),815); });
  pon("2026-12-03T10:00:00Z"); sin.set(s=>({...s,expenses:s.expenses.filter(e=>e.id!=="x")})); toca(v);
  pon("2026-12-03T11:00:00Z"); N.llega(a,DE_NOV); const suya=nube(N,a); assert.equal(N.liq(a.s),850);
  [v,sin].forEach(x=>{ V320.baja(x,suya); V320.pinta(x); assert.equal(V320.liq(x.s),850); });
  assert.equal(JSON.stringify(V320.c.slimForCloud(v.s)),JSON.stringify(V320.c.slimForCloud(sin.s)));
  assert.deepEqual(json(v.s.accountBalanceHistory["acc:d"].map(p=>p.value)),[815,850]);
});
/* Y el tercero: el viejo teclea en noviembre, no lo sube, y uno nuevo cierra ese mes antes. Al juntarlos el viejo se deja la marca
   de que la cuenta era la de gasto en noviembre, y sin ella no se resta: lo mismo sube si dejó de serlo ese mes y volvió en
   diciembre, y ahí los 865 son de verdad (fila 66). La publicada tampoco acierta: 850 por 815. */
if(!COPIA&&process.env.TABLA_320) test("tecleado en el viejo sin subir y cerrado antes en otro, no se distingue de una cuenta que ese mes no era la de gasto",()=>{
  const V=V320, pinta=(b,f)=>{ b.set(f); V.pinta(b); }, toca=s=>({...s,settings:{...s.settings}}), papel=r=>s=>V.c.applyAccountRole(s,V.total(s),"d",r);
  const pon=t=>{ N.pon(t+":00Z"); V.pon(t+":00Z"); };
  const sube=cambia=>{
    pon("2026-10-25T10:00"); let a=V.caja(conGasto(V,cartera(V))); V.llega(a,DE_OCT); pon("2026-11-02T10:00"); a=N.caja(json(V.frio(a.s)));
    confirma(N,a); const v=V.caja(json(a.s)); V.pinta(v);
    pon("2026-11-05T10:00"); pinta(v,s=>V.teclea(s,865)); pon("2026-11-05T10:01"); pinta(v,cambia?papel("fijos"):toca);
    pon("2026-12-02T09:00"); a.s=N.frio(a.s); const nube=confirma(N,a); assert.equal(nube.accounts[0].cierreReglas["2026-11"],240);
    pon("2026-12-02T10:00"); if(cambia) v.s=V.frio(v.s); pinta(v,cambia?papel("diario"):toca); V.baja(v,nube); V.pinta(v); return confirma(V,v); };
  const [suya,otra]=[sube(false),sube(true)];
  assert.deepEqual(suya,otra); assert.equal(suya.accounts[0].value,865); assert.equal(suya.accounts[0].cierreReglas["2026-11"],undefined);
});
