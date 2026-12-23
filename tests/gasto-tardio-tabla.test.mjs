/* La tabla cerrada del gasto que llega con el mes ya cerrado (41 filas, 23/12/2026): lo que pintaba la 4.26.320
   (`pub`) y lo que debe salir (`debe`), en euros de líquido, con la app abierta y al volver a abrirla. Ejecuta el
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
    c.cierraMesEnCaliente=s=>s;
    c.gastoTardio=s=>{ s.accounts.forEach(a=>{ if(a&&a.cierreGasto&&a.cierreGasto.v===undefined) delete a.cierreGasto; }); return s; };
  }
  const totales=val("(function(state,calendarDay,useMemo){"+trozo("const totals=useMemo(()=>{","\n\n  const budgetMonth=")+";return totals;})");
  const conSet=val("(function(useCallback,setStateRaw){"+trozo("const set=useCallback((updater,edited=true)","\n  // En el propio commit")+";return set;})");
  const baja=val("(function(prev,cloudState,opts,freshLogin,du,u,cloudPack,read,sessionRef,cloudMergeKey){"+trozo("const localDeDu=","},false);")+"})");
  const nombra=val("(function(set,a){"+trozo("const guardaNombre=function(v)","\n  const banco=",patri)+";return guardaNombre;})");
  const horas=val("(function(prev,links){"+trozo("const balAt=Object.assign({},prev.obBalAt)","return Object.assign({}, r.state")+"return balAt;})");
  const M={ c, pon:iso=>{ reloj.t=typeof iso==="number"?iso:Date.parse(iso); }, ahora:()=>reloj.t,
    total:s=>totales(s,"",f=>f()), liq:s=>+Number(M.total(s).liquid).toFixed(2),
    frio:s=>{ c.mcSaveRaw(c.mcStateKey(),json(s)); return c.loadState(); },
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
test("las 41 filas de la tabla, exactas",()=>{ assert.equal(tabla.length,41); compara(tabla); });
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
