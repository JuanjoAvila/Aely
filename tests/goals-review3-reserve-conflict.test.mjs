import {commitCloudFixture} from './helpers/cloud-commit-fixture.mjs';
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {codeMask} from "../scripts/beta-source-code.mjs";
import {loadPureLogicFromFile} from "../scripts/load-pure-logic.mjs";
const root=new URL("../",import.meta.url),app=fs.readFileSync(new URL("src/modules/11-app-main.js",root),"utf8");
let core=fs.readFileSync(new URL("src/modules/00-core.js",root),"utf8")+fs.readFileSync(new URL("src/lazy/metas-nube.js",root),"utf8");
// El asiento de un lado que se pierde al unir (sale 120 en vez de 170), y la regla que se pierde por un choque de nombre.
const MUTANTES={asiento:["goalSyncNum(suyo+af)","goalSyncNum(suyo+ar)"],regla:["!goalSyncEqual(localReserves,reserves);","!goalSyncEqual(localReserves,reserves)||localChanged;"]};
if(process.env.INC0410_R3_MUTANT){const [from,to]=MUTANTES[process.env.INC0410_R3_MUTANT]||[];assert.ok(from&&core.includes(from),"mutante R3 aplicable");core=core.replace(from,to);}
const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v)),owner="synthetic-owner",NOV=Date.parse("2026-11-02T12:00:00Z"),cents=v=>Math.round(v*100);
function block(s,t){const m=codeMask(s),a=m.indexOf(t);assert.ok(a>=0,t);let b=m.indexOf("{",a)+1,n=1;for(;n&&b<m.length;b++){if(m[b]==="{")n++;if(m[b]==="}")n--;}assert.equal(n,0);return s.slice(a,b);}
const seed=()=>({accounts:[],debts:[],investments:[],fixed:[],expenses:[],bankTx:[{id:"local-feed"}],budget:1000,
 goals:[{id:"g",name:"Sintetica",target:1000,saved:100,done:false,doneAt:null},{id:"other",name:"Otra",target:1000,saved:0,done:false,doneAt:null}],
 settings:{reservaRules:[{id:"r",goalId:"g",kind:"fixed",value:50,mensual:true}]},reservaLog:[],_savedAt:NOV-10000,_historyOwner:owner});
function logic(){const c=loadPureLogicFromFile(),storage=new Map();vm.createContext(c);c.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};c.window.localStorage=c.localStorage;for(const name of [...core.matchAll(/^function (goal(?:Sync|Nube|Juntos|MismosJuntos|ConJuntos|Res)\w*|mergeGoalsThreeWay)\(/gm)].map(m=>m[1]))vm.runInContext(block(core,"function "+name+"("),c);return c;}
function bank(){
 let now=NOV,row={user_id:owner,data:seed(),updated_at:"r0"},casMisses=0;
 const sb={auth:{getSession:async()=>({data:{session:{user:{id:owner}}},error:null})},from(){let value,mode="read",where=[];const q={update(v){value=v;mode="update";return q;},upsert(v){value=v;mode="upsert";return q;},eq(k,v){where.push([k,v]);return q;},select(){if(mode==="read")return q;const match=mode==="upsert"||where.every(([k,v])=>row[k]===v);if(match)row=copy(value);else casMisses++;return Promise.resolve({data:match?[{updated_at:row.updated_at}]:[],error:null});},maybeSingle:async()=>({data:copy(row),error:null})};return q;}};
 function device(){
  const c=logic();class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}c.Date=Clock;
  let state=seed();Object.assign(state,c.goalSyncPull(state,copy(state),owner,"r0",false));const beforeMonthly=[];
  const deps={cloudMergeKey:{current:Symbol("merge")},cloudPullRef:{current:null},cloudReadRef:{current:{owner,ready:true}},obAbsorbedWriteBlocked:{current:false},stateRef:{current:state},sessionRef:{current:{user:{id:owner}}},cloudUpdatedAtRef:{current:"r0"},pullOkRef:{current:null},uid:owner,useCallback:f=>f,
   setStateRaw:f=>{state=f(state);deps.stateRef.current=state;},syncCloudExpenses:async()=>{beforeMonthly.push(copy(state));},showToast:()=>{},mcBootReady:()=>{},t:x=>x,navigator:{onLine:true},reconcileGemelosAutomaticos:x=>x,
   seedFlows:x=>x,fixMovInvasion:x=>x,fixRevoDupes:x=>x,fixInvAuto:x=>x,fixInvSold:x=>x,reconcileTR:x=>x,reconcileEarlyIncomeAnchors:x=>x};
  const applyState=deps.setStateRaw;deps.setStateRaw=f=>{applyState(f);commitCloudFixture(app,c,deps,state);};
  deps.cloud=vm.runInContext("(function(sb){const statePushCache=new Map();return {"+["async session(","async pullState(","async pushState("].map(t=>block(core,t)).join(",")+"};})",c)(sb);
  const a=app.indexOf("const set=useCallback((updater,edited=true)=>"),b=app.indexOf("},[]);",a)+"},[]);".length,names=Object.keys(deps);
  const api=vm.runInContext("(function("+names.join(",")+"){"+app.slice(a,b)+block(app,"const reservaMensualAlDia=function(")+";"+block(app,"const pushAppState=function(")+";"+block(app,"const syncFromCloud=function(")+";return {set,push:pushAppState,sync:syncFromCloud};})",c)(...names.map(k=>deps[k]));
  return {c,state:()=>copy(state),beforeMonthly,edit:fn=>{now+=1000;api.set(fn);},settle:()=>{now+=1000;api.set(s=>c.applyReservaMensual(s,now));},send:async()=>{now+=1000;const r=await api.push(owner,state);if(r?.conflict){api.sync(deps.sessionRef.current);await deps.pullOkRef.current;await Promise.resolve();}return r;},
   lee:async()=>{now+=1000;api.sync(deps.sessionRef.current);await deps.pullOkRef.current;await Promise.resolve();}};
 }
 // Como la lee un móvil al día: lo que uno sin actualizar no sabría unir viaja aparte (`goalNubeLee`).
 const lector=logic();
 return {device,row:()=>{const r=copy(row);r.data=copy(lector.goalNubeLee(r.data).data);return r;},casMisses:()=>casMisses};
}
for(const editFirst of ["Z-asiento","A-aporte"]){
 test("R3-1: Z50 offline/A20 nube, orden de edición "+editFirst+", reaplica hasta17000c",async()=>{
  const b=bank(),z=b.device(),a=b.device(),add=()=>a.edit(s=>({...s,goals:s.goals.map(g=>g.id==="g"?{...g,saved:g.saved+20}:g)}));
  if(editFirst==="Z-asiento"){z.settle();add();}else{add();z.settle();}
  const local=z.state();assert.equal(cents(local.goals[0].saved),15000);assert.equal(local.reservaLog.length,1);
  await a.send();assert.equal(cents(b.row().data.goals[0].saved),12000);assert.equal(b.row().data.reservaLog.length,0);await z.send();assert.equal(b.casMisses(),1);
  assert.equal(cents(z.state().goals[0].saved),17000,"asiento50 tras nube120 debe producir17000c, no quedar marcado sobre12000c");
  // Tabla v7 (24/12/2026): un asiento aquí y un aporte allí no chocan. Vale desde la primera foto, sin rechazarla ni volver a asentar.
  const primera=z.beforeMonthly[0];assert.equal(cents(primera.goals[0].saved),17000);assert.deepEqual(primera.reservaLog,local.reservaLog,"el mismo asiento, no otro");
  assert.equal(primera._goalSync.cloudOnly,false);assert.equal(primera._goalSync.keepLocalReserves,true);assert.deepEqual(primera._goalSync.conflicts,[],"sin choque de verdad no hay copia de conflicto");
  assert.equal(z.state().reservaLog.length,1);assert.equal(cents(z.state().reservaLog[0].amount),5000);
  await z.send();assert.equal(cents(b.row().data.goals[0].saved),17000);assert.equal(b.row().data.reservaLog.length,1);assert.equal(b.row().data._goalSync,undefined);
  const before=z.state();z.settle();assert.equal(cents(z.state().goals[0].saved),17000);assert.deepEqual(z.state().reservaLog,before.reservaLog);
  // El otro móvil lo recibe y su motor mensual no lo pone otra vez. Repetir la lectura no mueve nada.
  a.edit(s=>({...s,budget:1001}));await a.send();a.settle();await a.send();
  for(const m of [a,z]){await m.lee();await m.lee();assert.equal(cents(m.state().goals[0].saved),17000);assert.equal(m.state().reservaLog.length,1);assert.deepEqual(m.state()._goalSync.conflicts,[]);}
  assert.equal(cents(b.row().data.goals[0].saved),17000);assert.equal(b.row().data.reservaLog.length,1);
 });
}
test("R3-1 inverso de entrega: el aporte llega sobre el asiento remoto y suma directo; uno posterior suma otra vez",async()=>{
 const b=bank(),z=b.device(),a=b.device(),mas20=()=>a.edit(s=>({...s,goals:s.goals.map(g=>g.id==="g"?{...g,saved:g.saved+20}:g)}));z.settle();mas20();
 await z.send();await a.send();const after=a.state();assert.equal(cents(after.goals[0].saved),17000);assert.equal(after.reservaLog.length,1);assert.deepEqual(after._goalSync.conflicts,[],"no ha chocado nada");
 await a.send();assert.equal(cents(b.row().data.goals[0].saved),17000);assert.equal(b.row().data.reservaLog.length,1);assert.equal(cents(a.state()._goalSync.base[0].saved),17000);assert.deepEqual(a.state()._goalSync.reserves.log,after.reservaLog);
 const subida=b.row().updated_at;for(const m of [z,a]){await m.lee();await m.lee();assert.equal(cents(m.state().goals[0].saved),17000);assert.equal(m.state().reservaLog.length,1);}assert.equal(b.row().updated_at,subida,"leer no envía");
 mas20();await a.send();await z.lee();for(const s of [b.row().data,a.state(),z.state()]){assert.equal(cents(s.goals[0].saved),19000);assert.equal(s.reservaLog.length,1);}
});
test("R3-1: el mismo nombre cambiado en los dos no descarta la regla nueva; reservas contra reservas sigue ganando la nube",()=>{
 const c=logic(),base=seed(),local=seed(),remote=seed();local._goalSync={owner,base:copy(base.goals),reserves:c.goalSyncReserves(base),revision:"r0",conflicts:[]};
 local.settings.reservaRules.push({id:"new",goalId:"g",kind:"fixed",value:10,mensual:true});local.goals[0].name="Local";remote.goals[0].name="Nube";
 const result=c.goalSyncPull(local,remote,owner,"r1",false,true);assert.equal(result._goalSync.cloudOnly,false);assert.equal(result._goalSync.keepLocalReserves,true);
 assert.equal(result.goals[0].name,"Nube");assert.equal(cents(result.goals[0].saved),10000);
 assert.equal(result._goalSync.conflicts.length,1);const k=result._goalSync.conflicts[0];assert.deepEqual([k.code,k.goalId,copy(k.fields),k.local.name],["goals_field_conflict","g",["name"],"Local"]);
 assert.equal(c.goalSyncPull({...local,...result},remote,owner,"r1",false,true)._goalSync.conflicts.length,1,"repetir no lo apunta otra vez");
 remote.settings.reservaRules.push({id:"otra",goalId:"other",kind:"fixed",value:5,mensual:true});
 const choque=c.goalSyncPull(local,remote,owner,"r1",false,true);assert.equal(choque._goalSync.cloudOnly,true);assert.equal(choque._goalSync.keepLocalReserves,false);
 const foto=choque._goalSync.conflicts.find(x=>x.code==="goals_reserve_conflict");assert.deepEqual(copy(foto.local.settings.reservaRules).map(x=>x.id),["r","new"],"la regla perdida queda en la copia");
 assert.deepEqual(copy(choque.goals).map(g=>cents(g.saved)),[10000,0]);
});
test("R3 control: conflicto en una meta ajena al asiento nuevo conserva las reservas locales",()=>{
 const c=logic(),base=seed(),local=copy(c.applyReservaMensual(seed(),NOV)),remote=seed();local._goalSync={owner,base:copy(base.goals),reserves:c.goalSyncReserves(base),revision:"r0",conflicts:[]};
 local.goals[1].name="Local";remote.goals[1].name="Nube";const result=c.goalSyncPull(local,remote,owner,"r1",false,true);
 assert.equal(result._goalSync.cloudOnly,false);assert.equal(result._goalSync.keepLocalReserves,true);assert.equal(cents(result.goals[0].saved),15000);assert.equal(result.goals[1].name,"Nube");assert.equal(result._goalSync.conflicts[0].goalId,"other");
});
test("R3 control: una regla base sin editar no convierte un conflicto ajeno al cambio de reservas en rechazo",()=>{
 const c=logic(),base=seed(),local=seed(),remote=seed();local._goalSync={owner,base:copy(base.goals),reserves:c.goalSyncReserves(base),revision:"r0",conflicts:[]};
 local.reservaLog=[{id:"new-other",goalId:"other",ruleId:"other-rule",amount:20}];local.goals[1].saved=20;local.goals[0].saved=120;remote.goals[0].saved=130;
 const result=c.goalSyncPull(local,remote,owner,"r1",false,true);assert.equal(result._goalSync.cloudOnly,false);assert.equal(result._goalSync.keepLocalReserves,true);assert.deepEqual(copy(result.goals).map(g=>cents(g.saved)),[13000,2000]);
});
