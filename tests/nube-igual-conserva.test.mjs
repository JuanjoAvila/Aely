/**
 * LA NUBE QUE TRAE LO MISMO NO REHACE LA APP (23/12/2026, «la primera vez que abres se laguea un montón»).
 *
 * La primera lectura sustituía cada porción del estado por otra idéntica en un objeto nuevo, y todo
 * `useMemo` de Inicio, Gastos, Plan y Cartera se recalculaba al irse la ardilla. Aquí se CUENTAN
 * recálculos con las funciones reales (`set`, `syncFromCloud` y el efecto que sube), no milisegundos.
 * La otra mitad vigila el riesgo del arreglo: lo apuntado sin red tiene que seguir subiendo.
 */
import {commitCloudFixture} from "./helpers/cloud-commit-fixture.mjs";
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {codeMask} from "../scripts/beta-source-code.mjs";
import {loadPureLogicFromFile} from "../scripts/load-pure-logic.mjs";
const lee=f=>fs.readFileSync(new URL("../src/modules/"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const core=lee("00-core.js")+lee("../lazy/metas-nube.js"),app=lee("11-app-main.js"),owner="synthetic-owner";
function block(s,t){const mask=codeMask(s),start=mask.indexOf(t);assert.ok(start>=0,t);let i=mask.indexOf("{",start)+1,n=1;for(;n&&i<mask.length;i++){if(mask[i]==="{")n++;if(mask[i]==="}")n--;}return s.slice(start,i);}
const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const semilla=()=>({accounts:[{id:"a",name:"Sintética",balance:100}],investments:[{id:"i",value:5}],debts:[{id:"d",total:50}],fixed:[{id:"f",amount:9}],
  expenses:[{id:"e",date:"2026-10-01T12:00:00Z",amount:1,merchant:"Local"}],goals:[{id:"g",target:500,saved:0,done:false,doneAt:null}],budget:1000,
  settings:{reservaRules:[{id:"r",value:1}],expenseBanks:["x"],gTotalMode:"a"},reservaLog:[],_savedAt:10,_historyOwner:owner});
const conBase=s=>({...copy(s),_goalSync:{owner,base:copy(s.goals),reserves:{rules:copy(s.settings.reservaRules),log:copy(s.reservaLog)},revision:"r0",conflicts:[]}});
const PORCIONES=["accounts","investments","debts","fixed","expenses","goals","reservaLog","settings"];

// `reloj`: la hora del móvil. `calculado` es de cuándo es lo pintado; al abrir, la de abrir.
function movil(inicial,pack,reloj){
  const c=loadPureLogicFromFile(),disco=new Map();vm.createContext(c);
  // `loadPureLogic` no trae 02-ui-shared: el día de Madrid sale de aquí con su función de verdad.
  vm.runInContext(block(lee("02-ui-shared.js"),"function netWorthDay("),c);
  if(reloj){const Real=Date;c.Date=class extends Real{constructor(...a){super(...(a.length?a:[reloj.ms]));}static now(){return reloj.ms;}};}
  c.localStorage={getItem:k=>disco.get(k)??null,setItem:(k,v)=>disco.set(k,String(v)),removeItem:k=>disco.delete(k)};c.window.localStorage=c.localStorage;
  for(const n of [...core.matchAll(/^function (goal(?:Sync|Nube|Juntos|MismosJuntos|ConJuntos|Res)\w*|mergeGoalsThreeWay|nubePuedeConservar)\(/gm)].map(m=>m[1]))vm.runInContext(block(core,"function "+n+"("),c);
  c.window.addEventListener=()=>{};c.window.removeEventListener=()=>{};c.document={visibilityState:"visible",addEventListener(){},removeEventListener(){}};c.mcSandboxTransition=()=>false;
  let state=copy(inicial);const subidas=[],timers=new Map();let sig=0;
  const d={cloudMergeKey:{current:Symbol("merge")},cloudPullRef:{current:null},cloudReadRef:{current:{owner,ready:true}},obAbsorbedWriteBlocked:{current:false},
    stateRef:{current:state},sessionRef:{current:{user:{id:owner}}},cloudUpdatedAtRef:{current:"r0"},pullOkRef:{current:null},uid:owner,useCallback:f=>f,
    cloud:{pullState:async()=>copy(pack)},syncCloudExpenses:async()=>{},reservaMensualAlDia:()=>{},showToast:()=>{},mcBootReady:()=>{},navigator:{onLine:true},t:x=>x,
    pushAppState:async(u,s)=>{subidas.push(copy(s));return {};}};
  for(const k of ["reconcileGemelosAutomaticos","seedFlows","fixMovInvasion","fixRevoDupes","fixInvAuto","fixInvSold","reconcileTR","reconcileEarlyIncomeAnchors"])d[k]=x=>x;
  d.setStateRaw=f=>{state=f(state);d.stateRef.current=state;commitCloudFixture(app,c,d,state);};
  const a=app.indexOf("const set=useCallback((updater,edited=true)=>"),b=app.indexOf("},[]);",a)+6,nombres=Object.keys(d);
  const f=vm.runInContext("(function("+nombres.join(",")+"){"+app.slice(a,b)+block(app,"const syncFromCloud=function(")+";return {set,sync:syncFromCloud};})",c)(...nombres.map(k=>d[k]));
  // El efecto que sube, entero y con sus dependencias: cada `pinta()` es un render de App.
  const ini=app.indexOf("const cloudEffectState=useRef("),efecto=app.slice(ini,app.indexOf("// Al volver, los gastos",ini));
  const args=["state","uid","useRef","useEffect","setTimeout","clearTimeout","pushAppState","t","showToast","syncFromCloud","sessionRef","obAbsorbedWriteBlocked","stateRef","cloudMergeKey","cloudPullRef"];
  const render=vm.runInContext("(function("+args.join(",")+"){const cloudPushPendingRef={current:false};"+efecto+"})",c),refs=[];let h=0,ef=null;
  const pinta=()=>{h=0;render(state,owner,v=>refs[h++]||(refs[h-1]={current:v}),(fn,deps)=>{if(!ef||deps.some((v,i)=>v!==ef.deps[i])){if(ef&&ef.clean)ef.clean();ef={deps,clean:fn()};}},
    fn=>{timers.set(++sig,fn);return sig;},id=>timers.delete(id),d.pushAppState,x=>x,()=>{},()=>{},d.sessionRef,d.obAbsorbedWriteBlocked,d.stateRef,d.cloudMergeKey,d.cloudPullRef);};
  const vence=async()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn();}for(let i=0;i<12;i++)await Promise.resolve();};
  d.cloudPullRef.calculado=reloj?reloj.ms:Date.now();
  return {c,set:f.set,estado:()=>state,marca:()=>state[d.cloudMergeKey.current],subidas,pinta,vence,sync:async()=>{f.sync(d.sessionRef.current);await d.pullOkRef.current;}};
}
// Un `useMemo` por porción, como los de las pestañas: cuenta cuántos se rehacen entre dos estados.
const rehechos=(a,b)=>PORCIONES.filter(k=>a[k]!==b[k]);

test("una lectura idéntica no rehace ningún cálculo y sí apunta que se ha leído",async()=>{
  const s=conBase(semilla()),m=movil(s,{data:semilla(),updated_at:"r1"}),antes=m.estado();
  await m.sync();
  assert.deepEqual(rehechos(antes,m.estado()),[]);
  assert.notEqual(m.estado()._goalSync,antes._goalSync,"la base de metas se renueva en cada lectura");
  assert.equal(m.estado()._goalSync.revision,"r1");
});
test("una lectura con un cambio rehace SOLO lo suyo, con el valor de la nube",async()=>{
  const nube=semilla();nube.debts[0].total=40;nube.settings.gTotalMode="b";nube._savedAt=20;
  const m=movil(conBase(semilla()),{data:nube,updated_at:"r1"}),antes=m.estado();
  await m.sync();const st=m.estado();
  assert.deepEqual(rehechos(antes,st),["debts","settings"]);
  assert.equal(st.debts[0].total,40);assert.equal(st.settings.gTotalMode,"b");
  assert.equal(st.settings.expenseBanks,antes.settings.expenseBanks,"un ajuste distinto no arrastra a los demás");
});
test("el resultado vale lo mismo con y sin conservar: solo cambia quién lo guarda",()=>{
  const {c}=movil(semilla(),null),next=semilla(),prev=semilla(),marca=Symbol("marca");
  prev.soloAqui=[1];next.debts=[];next.nuevo={x:1};next.fixed=null;next._goalSync={owner};prev._goalSync={owner};next[marca]={read:1};
  const foto=JSON.stringify(next),r=c.goalSyncKeepEqual(prev,next);
  assert.equal(JSON.stringify(r),foto,"mismos valores y mismo orden de claves");assert.equal(JSON.stringify(next),foto,"no escribe en lo recibido");
  assert.ok(!("soloAqui" in r));assert.equal(r[marca],next[marca],"el marcador de la lectura viaja");
  assert.equal(r.accounts,prev.accounts);assert.equal(r._goalSync,next._goalSync,"las claves privadas no se conservan");
  assert.equal(c.goalSyncKeepEqual(null,next),next);assert.equal(c.goalSyncKeepEqual(prev,prev),prev);
});
test("★ lo apuntado sin red sube tras la primera lectura aunque la mezcla no cambie nada aquí",async()=>{
  // Se apuntó con la app cerrándose: está en el disco de este móvil y la nube no lo tiene.
  const local=conBase(semilla());local.budget=900;local._savedAt=30;
  const m=movil(local,{data:semilla(),updated_at:"r0"});
  // La primera lectura siembra claves nuevas y ya sube por eso; el móvil de cada día las trae puestas del disco.
  await m.sync();m.pinta();await m.vence();m.subidas.length=0;   // ese envío no llegó: la nube sigue con lo suyo
  await m.sync();m.pinta();await m.vence();
  assert.equal(m.estado().budget,900);assert.equal(m.subidas.length,1,"tras leer se repasa la subida");assert.equal(m.subidas[0].budget,900);
  m.pinta();await m.vence();assert.equal(m.subidas.length,1,"y una sola vez por lectura");
});
test("las pasadas que esperan a la nube se repiten en cada bajada aunque traiga lo mismo",async()=>{
  const m=movil(conBase(semilla()),{data:semilla(),updated_at:"r1"});
  await m.sync();const una=m.marca();await m.sync();assert.notEqual(m.marca(),una,"cada lectura estrena marca");
  for(const deps of ["state.expenses, state.debts, state.cuotaNo, state.cuotaAlias","state.expenses, state.fixed, state.reciboNo","state.expenses, state.accounts, state.investments, state.deleted, state.trRecompensas"])
    // Se admiten más dependencias en medio: otra tanda puede sumar la suya sin quitar la marca.
    assert.equal(app.split("  },["+deps).slice(1).filter(x=>x.split("]);")[0].endsWith("state[cloudMergeKey.current]")).length,1,deps);
});
/* VOLVER A LA APP (23/12/2026). Muchos `useMemo` leen la hora sin tenerla en sus deps y los refrescaba de rebote
   la lectura al volver. Conservar también ahí dejaba cifras del ciclo o del mes anterior; y mirar solo el día no
   vale: el ciclo de nómina corta a 45 días a la hora exacta. El recálculo de aquí es el de verdad. */
// Lo que la mezcla estrena en cada lectura desde la segunda; cuentas o deudas iguales ya las conservaba `estadoSyncPull`.
const MEZCLA=["expenses","goals","reservaLog","settings"];
const nomina=()=>({...semilla(),expenses:[{id:"n",date:"2026-10-20T12:00:00",amount:-1800,category:"nomina",merchant:"Nómina sintética"}]});
const ciclo=c=>{let deps=null,val=null;return st=>{if(!deps||deps[0]!==st.expenses||deps[1]!==st.settings){deps=[st.expenses,st.settings];val=c.lastPaydayOf(st.expenses);}return val;};};
for(const [caso,ini,fin] of [["el mismo día, al vencer los 45 días a su hora","2026-12-04T09:00:00","2026-12-04T14:00:00"],["al día siguiente","2026-12-03T23:00:00","2026-12-05T08:00:00"]])
  test("★ volver con la nube igual da el ciclo de ahora: "+caso,async()=>{
    const reloj={ms:Date.parse(ini)},nube=nomina(),m=movil(conBase(nomina()),{data:nube,updated_at:"r1"},reloj),memo=ciclo(m.c);
    await m.sync();assert.ok(memo(m.estado()),"al abrir la nómina abre el ciclo");
    reloj.ms=Date.parse(fin);await m.sync();
    assert.equal(memo(m.estado()),m.c.lastPaydayOf(m.estado().expenses));assert.equal(memo(m.estado()),null,"ya no la cuenta");
  });
test("abrir y leer enseguida conserva; lo de hace rato, otro día u otro reloj no",()=>{
  const c=movil(semilla(),null).c,f=(a,b)=>c.nubePuedeConservar(Date.parse(a),Date.parse(b));
  assert.equal(f("2026-10-01T10:00:00Z","2026-10-01T10:00:08Z"),true);
  assert.equal(f("2026-10-01T10:00:00Z","2026-10-01T10:00:30Z"),false,"medio minuto");
  assert.equal(f("2026-10-01T10:00:08Z","2026-10-01T10:00:00Z"),false,"el reloj retrocede");
  assert.equal(f("2026-09-30T21:59:55Z","2026-09-30T22:00:05Z"),false,"medianoche de Madrid, aunque en Canarias falte una hora");
  const local=new Date(2026,9,2,0,0,5).getTime();assert.equal(c.nubePuedeConservar(local-10000,local),false,"medianoche del móvil");
});
test("una lectura que conserva no estrena la hora de lo pintado: la siguiente, pasado el rato, rehace",async()=>{
  const reloj={ms:Date.parse("2026-10-05T10:00:00Z")},m=movil(conBase(semilla()),{data:semilla(),updated_at:"r1"},reloj);
  reloj.ms+=20000;let antes=m.estado();await m.sync();assert.deepEqual(rehechos(antes,m.estado()),[]);
  reloj.ms+=20000;antes=m.estado();await m.sync();assert.deepEqual(rehechos(antes,m.estado()),MEZCLA,"40 s desde lo pintado");
  reloj.ms+=5000;antes=m.estado();await m.sync();assert.deepEqual(rehechos(antes,m.estado()),[],"recién rehecho vuelve a conservar");
});
/* El medio minuto de conservar puede caer justo encima de una hora exacta: el mismo día, segundos antes y segundos después. */
test("★ si la nómina cumple sus 45 días entre abrir y leer, la lectura rehace y el ciclo ya no la cuenta",async()=>{
  const vence=Date.parse(nomina().expenses[0].date)+45*864e5,reloj={ms:vence-20000},m=movil(conBase(nomina()),{data:nomina(),updated_at:"r1"},reloj),memo=ciclo(m.c);
  await m.sync();assert.ok(memo(m.estado()),"todavía la cuenta");
  reloj.ms=vence+5000;await m.sync();
  assert.equal(m.c.lastPaydayOf(m.estado().expenses),null,"premisa: recién abierta no la contaría");assert.equal(memo(m.estado()),null);
});
test("★ si el saldo de Trade Republic cumple 30 días entre abrir y leer, la lectura rehace",async()=>{
  const reloj={ms:Date.parse("2026-10-05T10:00:00Z")},cobro=new Date(reloj.ms+15000-30*864e5).toISOString(),s=()=>({...semilla(),lastTrCash:cobro});
  const m=movil(conBase(s()),{data:s(),updated_at:"r1"},reloj);
  await m.sync();reloj.ms+=25000;const antes=m.estado();await m.sync();
  assert.deepEqual(rehechos(antes,m.estado()),MEZCLA);
});
for(const [caso,dias,cada,veces] of [["semanal",21,7,4],["anual",400,365,2]])
  test("★ si una suscripción "+caso+" deja de estar viva entre abrir y leer, la lectura rehace y ya no cuenta",async()=>{
    const vence=Date.parse("2026-10-19T12:00:00Z"),ultimo=vence-dias*864e5,reloj={ms:vence-2000},s=()=>({...semilla(),
      expenses:Array.from({length:veces},(_,i)=>({id:"s"+i,date:new Date(ultimo-(veces-1-i)*cada*864e5).toISOString(),amount:10,merchant:"Netflix",category:"ocio",source:"ob",ent:"revolut"}))});
    const m=movil(conBase(s()),{data:s(),updated_at:"r1"},reloj);let de=null,val=null;
    const vivas=()=>{const x=m.estado().expenses;if(x!==de){de=x;val=m.c.detectSubscriptions(x).filter(y=>y.active).length;}return val;};
    assert.equal(vivas(),1,"premisa: todavía cuenta");
    reloj.ms=vence+2000;await m.sync();assert.equal(vivas(),0);
  });
test("solo cuentan los límites que caen dentro del rato, y una fecha ilegible no vence nunca",()=>{
  const c=movil(semilla(),null).c,a=Date.parse("2026-10-05T10:00:00Z"),b=a+10000,D=864e5,con=ms=>({expenses:[{id:"x",date:new Date(ms).toISOString()}]}),f=s=>c.nubePuedeConservar(a,b,s);
  for(const d of [0,1,21,30,40,45,110,400]){assert.equal(f(con(a+5000-d*D)),false,d+" días");assert.equal(f(con(a-5000-d*D)),true,d+" días, vencido ya al abrir");assert.equal(f(con(b+5000-d*D)),true,d+" días, vence después");}
  for(const k of ["lastTrCash","lastTrSync"])assert.equal(f({expenses:[],[k]:new Date(a+5000-30*D).toISOString()}),false,k);
  for(const date of ["sin fecha","",null,undefined])assert.equal(f({expenses:[{id:"x",date}]}),true,String(date));
});
