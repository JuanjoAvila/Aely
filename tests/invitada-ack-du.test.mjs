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
  return {c,run,mem};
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

/* p-dc-menores (06/12/2026): lo de X que la invitada guarda en SU móvil (absorciones confirmadas, su
   aviso y la cola) se iba con la identidad al cerrar sesión y lo de X se quedaba. Y cada lectura que
   fusionaba acababa en un PATCH sin nada nuevo: la comparación abría el paquete de X con la identidad. */
const CONF=o=>({owner:o,id:'44444444-4444-4444-8444-444444444444',key:'ob-absorbed2|sabadell|ext1|1|acc|2026-12-01',
  keepId:'55555555-5555-4555-8555-555555555555',keepKey:'ob-absorbed2|sabadell|ext2|1|acc|2026-12-01',ackAt:1796000000000});
const PEND=o=>({owner:o,id:'77777777-7777-4777-8777-777777777777',key:'ob-absorbed2|sabadell|ext3|1|acc|2026-12-02',
  keepId:'88888888-8888-4888-8888-888888888888',keepKey:'ob-absorbed2|sabadell|ext4|1|acc|2026-12-02',amount:12.5,merchant:'Bar'});

test('al cerrar sesión se borra también lo de la cartera en uso guardado en el móvil, y nada de otro dueño',()=>{
  const cuerpo=trozo('const owner=prev&&prev.user&&prev.user.id;','      // Vuelta del email de recuperación');
  const OTRO='66666666-6666-4666-8666-666666666666';
  for(const [quien,l,du] of [['invitada',invitada(),X],['sin compartir',logica(),YO]]){
    const claves=o=>({conf:l.run('obConfirmedStorageKey(__a[0])',[o]),cola:l.run('obAbsorbedStorageKey(__a[0])',[o]),
      ids:l.run('obAbsorbedIdsKey(__a[0])',[o]),aviso:l.run('obAbsorbedNoticeKey(__a[0])',[o])});
    for(const o of [du,OTRO]){
      assert.equal(l.run('obConfirmedPersist(__a[0],[__a[1]])',[o,CONF(o)]),true,quien+': no se sembró la confirmada');
      assert.equal(l.run('obAbsorbedPersist(__a[0],[__a[1]])',[o,PEND(o)]),true,quien+': no se sembró la cola');
      l.run('obAbsorbedWarn("persist",__a[0])',[o]);
    }
    const antes=Object.values(claves(OTRO)).map(k=>l.mem.get(k));
    let estado=Object.assign(json(l.run('buildEmpty()')),{_historyOwner:du,obAbsorbedPending:[PEND(du)],obAbsorbedConfirmed:[CONF(du)]});
    // El trozo acaba con la llave del `if(SIGNED_OUT)`: se abre una aquí.
    vm.runInContext('(function(prev,cloud,set){{'+cuerpo+'})',l.c)({user:{id:YO}},{datosUid:s=>l.c.mcDataUid(s)},fn=>{estado=fn(estado);});
    const k=claves(du);
    assert.equal(l.mem.has(k.conf),false,quien+': las absorciones confirmadas de la cartera en uso siguen en el móvil');
    assert.equal(l.mem.has(k.cola),false,quien+': la cola de absorciones (con importe y comercio) sigue en el móvil');
    assert.equal(l.mem.has(k.aviso),false,quien+': el aviso de absorciones sigue en el móvil');
    // Lo único que sobrevive es la intención sin ACK, solo con identificadores (FIN-11), como con la identidad.
    const ids=JSON.parse(l.mem.get(k.ids)||'null');
    assert.ok(ids&&ids.owner===du&&ids.pending.length===1&&ids.pending[0].idsOnly===true,quien+': la intención sin ACK no se conserva');
    assert.equal(l.mem.get(k.ids).includes('Bar'),false,quien+': la intención conserva el comercio');
    assert.deepEqual(Object.values(claves(OTRO)).map(k=>l.mem.get(k)),antes,quien+': se tocó lo de otro dueño');
    assert.deepEqual(json([estado.obAbsorbedPending,estado.obAbsorbedConfirmed]),[[],[]],quien);
  }
});

test('tras una lectura sin nada nuevo no se sube nada; con un cambio, una sola vez y a la cartera de los datos',async()=>{
  const cuerpo=trozo('const pushAppState=function(u,snapshot){','  const notifyGoalConflicts=function(');
  for(const [quien,l,du] of [['invitada',invitada(),X],['sin compartir',logica(),YO]]){
    // La fila tal como la deja `pushState`: las confirmadas empaquetadas con el dueño de los datos.
    const nube=Object.assign(json(l.run('buildEmpty()')),{_historyOwner:du,_savedAt:1796000000000,
      goals:[{id:'g1',name:'Viaje',target:900,saved:40}],obAbsorbedConfirmed:json(l.run('obConfirmedPack(__a[0],__a[1])',[[CONF(du)],du]))});
    // Y así queda el estado tras fusionarla: lo mismo, con el sello y la meta de sync de este móvil.
    const fusionado=Object.assign(json(nube),{_savedAt:1796000001000,obAbsorbedConfirmed:[CONF(du)],
      _stateSync:{owner:YO,revision:'R1',base:{},conflictos:[]}});
    const subir=async function(snapshot){
      const patch=[];
      const deps={cloudReadRef:{current:{owner:YO,ready:true,baseData:json(nube)}},sessionRef:{current:{user:{id:YO}}},
        cloudPullRef:{current:null},cloudUpdatedAtRef:{current:'R1'},setStateRaw:()=>{},
        syncFromCloud:()=>{throw new Error('no debe releer');},
        cloud:{datosUid:s=>l.c.mcDataUid(s),pushState:(d)=>{patch.push(d);return Promise.resolve({updated_at:'R2'});}}};
      const names=Object.keys(deps);
      const push=vm.runInContext('(function('+names.join(',')+'){'+cuerpo+'return pushAppState;})',l.c)(...names.map(k=>deps[k]));
      const r=await push(YO,snapshot);
      return {patch,r};
    };
    const igual=await subir(fusionado);
    assert.deepEqual(igual.patch,[],quien+': PATCH sin nada nuevo tras una lectura que fusiona');
    assert.equal(igual.r&&igual.r.unchanged,true,quien);
    const cambio=await subir(Object.assign(json(fusionado),{goals:[{id:'g1',name:'Viaje',target:900,saved:90}]}));
    assert.deepEqual(cambio.patch,[du],quien+': un cambio de verdad no sube una vez a la cartera de los datos');
  }
});
