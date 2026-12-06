/* CARTERA COMPARTIDA: IDENTIDAD (u) Y DUEÑO DE DATOS (du) NO SE MEZCLAN EN LA MISMA CLAVE
   (p6-ack-du, 05/12/2026; sigue al arreglo de R11). `syncFromCloud` ya marca Metas/Plan y la cola de
   absorciones con du (la cartera de X), pero quedaban sitios que las miraban con la identidad de la
   invitada: el ACK de la subida (la base de Metas/Plan no avanzaba), el aviso de conflictos de Metas,
   el borrado de esas particiones al cerrar sesión y el reintento de absorciones de Open Banking.
   Se ejecutan los trozos REALES de 11-app-main, no una copia: si vuelven a la identidad, esto cae. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {extractPureLogicSource,createLogicSandbox} from '../scripts/load-pure-logic.mjs';

const SRC=extractPureLogicSource(fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const APP=fs.readFileSync(new URL('../src/modules/11-app-main.js',import.meta.url),'utf8');
const X='33333333-3333-4333-8333-333333333333',YO='22222222-2222-4222-8222-222222222222';
const json=v=>JSON.parse(JSON.stringify(v));

function logica(){
  const mem=new Map();
  const c=createLogicSandbox({AbortController,localStorage:{getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>{mem.set(k,String(v));},removeItem:k=>{mem.delete(k);}}});
  vm.createContext(c);vm.runInContext(SRC,c);
  const run=(code,args)=>{c.__a=args;return vm.runInContext(code,c);};
  return {c,run};
}
// La invitada (YO) trabaja sobre la cartera de X: es lo que deja apuntado `datos_mi_dueno`.
function invitada(){const l=logica();l.run('mcDatosRecordar(__a[0],__a[1])',[YO,X]);return l;}
function trozo(desde,hasta){
  const a=APP.indexOf(desde),z=APP.indexOf(hasta,a+desde.length);
  assert.ok(a>=0&&z>a,'no se encontró el trozo «'+desde+'» de 11-app-main');
  return APP.slice(a,z);
}

test('tras subir, la base de Metas y de Plan de la invitada avanza a la revisión nueva',()=>{
  const m=APP.match(/return (estadoSyncAck\(planSyncAck\(goalSyncAck\(prev,[^\n]*\));\r?\n/);
  assert.ok(m,'no se encontró el ACK de pushAppState');
  const ack=function(l,u,du){
    const sent=Object.assign(json(l.run('buildEmpty()')),{_historyOwner:du,goals:[{id:'g1',name:'Viaje',target:900,saved:40}],fixed:[{id:'f1',name:'Luz',amount:30,day:5}]});
    // Así lo deja `syncFromCloud`: Metas/Plan con du, el estado general con la identidad.
    const prev=Object.assign(json(sent),{goals:[],fixed:[],
      _goalSync:{owner:du,revision:'R1',base:[],reserves:[],conflicts:[]},
      _planSync:{owner:du,revision:'R1',base:{fixed:[],debts:[]},conflicts:[]},
      _stateSync:{owner:u,revision:'R1',base:{},conflictos:[]}});
    const f=vm.runInContext('(function(prev,u,du,sent,expected,r){return '+m[1]+';})',l.c);
    return {sent,r:f(prev,u,du,sent,'R1',{updated_at:'R2'})};
  };
  for(const [quien,l,u,du] of [['invitada',invitada(),YO,X],['sin compartir (du===u)',logica(),YO,YO]]){
    const {sent,r}=ack(l,u,du);
    assert.equal(r._goalSync.revision,'R2',quien+': la base de Metas se queda en la revisión vieja');
    assert.equal(r._goalSync.owner,du,quien);
    assert.deepEqual(json(r._goalSync.base),json(sent.goals),quien+': la base de Metas es lo enviado');
    assert.equal(r._planSync.revision,'R2',quien+': la base de Plan se queda en la revisión vieja');
    assert.deepEqual(json(r._planSync.base.fixed),json(sent.fixed),quien+': la base de Plan es lo enviado');
    assert.equal(r._stateSync.revision,'R2',quien+': el estado general sigue avanzando con la identidad');
  }
});

test('el aviso de conflictos de Metas llega también a la invitada',()=>{
  const cuerpo=trozo('const notifyGoalConflicts=function(','const bankSyncing=useRef(');
  for(const [quien,l,du] of [['invitada',invitada(),X],['sin compartir',logica(),YO]]){
    const avisos=[];
    const deps={state:{_goalSync:{owner:du,conflicts:[{code:'goals_reserve_conflict'}]}},uid:YO,session:{user:{id:YO}},
      cloud:{datosUid:s=>l.c.mcDataUid(s),logEvent:()=>{}},useEffect:f=>f(),goalSyncNotify:(k,meta)=>{avisos.push(meta.owner);}};
    const names=Object.keys(deps);
    vm.runInContext('(function('+names.join(',')+'){'+cuerpo+'})',l.c)(...names.map(k=>deps[k]));
    assert.deepEqual(avisos,[du],quien+': los conflictos de Metas no se avisan');
  }
});

test('al cerrar sesión se borran los conflictos de Metas/Plan de la cartera en uso',()=>{
  const cuerpo=trozo('const owner=prev&&prev.user&&prev.user.id;','// Y el token de ingest');
  for(const [quien,l,du] of [['invitada',invitada(),X],['sin compartir',logica(),YO]]){
    l.run('mcSaveRaw(mcStateKey()+"_goal_conflicts",{owner:__a[0],records:[{code:"goals_reserve_conflict"}]});store.set(mcStateKey()+"_plan_conflicts",{owner:__a[0],records:[]})',[du]);
    vm.runInContext('(function(prev,cloud){'+cuerpo+'})',l.c)({user:{id:YO}},{datosUid:s=>l.c.mcDataUid(s)});
    assert.equal(l.run('mcLoadRaw(mcStateKey()+"_goal_conflicts")'),null,quien+': los conflictos de Metas siguen en el móvil');
    assert.equal(l.run('store.get(mcStateKey()+"_plan_conflicts")'),null,quien+': los conflictos de Plan siguen en el móvil');
    assert.equal(l.run('goalSyncStore.blocked[mcStateKey()]'),du,quien+': Metas no queda bloqueada para la cartera en uso');
    assert.equal(l.run('planSyncStore.blocked[mcStateKey()]'),du,quien+': Plan no queda bloqueado para la cartera en uso');
  }
});

test('la invitada reintenta en la nube las absorciones pendientes de la cartera de X',async()=>{
  const cuerpo=trozo('const retryObAbsorbedCloud=function(){','  const sessionRef=useRef(null);');
  for(const [quien,l,du] of [['invitada',invitada(),X],['sin compartir',logica(),YO]]){
    const cloud=l.run('cloud'),llamadas=[];
    cloud.enabled=()=>true;
    cloud.settleObAbsorbed=async(p,actual)=>{llamadas.push([p.owner,actual()]);return false;};
    const p={owner:du,id:'44444444-4444-4444-8444-444444444444',key:'ob-absorbed2|sabadell|ext1|1|acc|2026-12-01',
      keepId:'55555555-5555-4555-8555-555555555555',keepKey:'ob-absorbed2|sabadell|ext2|1|acc|2026-12-01',amount:12.5,merchant:'Bar'};
    const stateRef={current:Object.assign(json(l.run('buildEmpty()')),{_historyOwner:du,obAbsorbedPending:[p]})};
    const deps={obAbsorbedLive:{current:true},sessionRef:{current:{user:{id:YO}}},obAbsorbedCursor:{current:{owner:null,offset:0}},
      stateRef,set:fn=>{stateRef.current=fn(stateRef.current);},cloud};
    const names=Object.keys(deps);
    const retry=vm.runInContext('(function('+names.join(',')+'){'+cuerpo+'return retryObAbsorbedCloud;})',l.c)(...names.map(k=>deps[k]));
    await retry();
    assert.deepEqual(llamadas,[[du,du]],quien+': la absorción pendiente no se reintenta');
  }
});
