import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {authFragments,authWorld} from './helpers/auth-disposal-fixture.mjs';
import {betaRevision} from '../scripts/beta-revisions.mjs';
import {scopeText} from '../scripts/beta-source-code.mjs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/\r\n/g,'\n');
// El contrato histórico106 no puede exigir que su nota y todos los lectores sigan siendo los últimos.
const historyCache=new Map(),history106=f=>{if(!historyCache.has(f))historyCache.set(f,execFileSync('git',['show','d89937ab33fc8997a56133edd027dc66eaef7d81:'+f],{encoding:'utf8',maxBuffer:8e6}));return historyCache.get(f);};
const core=read('src/modules/00-core.js'),app=read('src/modules/11-app-main.js'),parts=authFragments(core,app);
const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};
const s=id=>({user:{id}});
const count=(w,t)=>w.trace.filter(x=>x.type===t).length;
// Cada disposal cancela el transporte. Un callback retenido por el transporte queda inerte.
const repeated=authWorld(parts);
for(let i=0;i<6;i++){const off=repeated.mount();off();}
const activeOff=repeated.mount();assert.equal(repeated.live.size,1);assert.equal(repeated.removed,6);
repeated.event('SIGNED_IN',s('active'),true);assert.equal(count(repeated,'session'),1);assert.equal(count(repeated,'sync'),1);
activeOff();const n=repeated.trace.length;repeated.event('PASSWORD_RECOVERY',s('late'),true);repeated.event('SIGNED_OUT',null,true);assert.equal(repeated.trace.length,n);assert.equal(repeated.timers.size,0);
for(const outcome of ['resolve','reject']){const w=authWorld(parts),off=w.mount(),timer=[...w.timers.values()][0];off();w.sessions[0][outcome](outcome==='resolve'?s('late'):Error('synthetic'));await flush();timer();w.idle();assert.equal(w.trace.length,0);}
{const w=authWorld(parts),off=w.mount();w.sessions[0].resolve(s('A'));await flush();assert.equal(count(w,'session'),1);assert.equal(w.idles.length,1);off();w.idle();assert.equal(count(w,'sync'),0);}
// Controles activos: preservan identidad y las opciones de cambio de titular.
{const w=authWorld(parts),off=w.mount();w.sessions[0].resolve(s('A'));await flush();w.idle();assert.equal(count(w,'sync'),1);
w.event('TOKEN_REFRESHED',s('A'));w.event('INITIAL_SESSION',s('A'));assert.equal(count(w,'sync'),1);
w.event('SIGNED_IN',s('B'));assert.deepEqual(w.trace.at(-1),{type:'sync',uid:'B',opts:{freshLogin:true,dropTx:true}});
w.event('SIGNED_OUT',null);assert.deepEqual(w.trace.at(-1),{type:'state',bankTx:[]});
w.event('PASSWORD_RECOVERY',s('B'));assert.equal(count(w,'recovery'),1);assert.equal(count(w,'showAuth'),1);assert.equal(w.env.sessionRef.current.user.id,'B');off();}
{const w=authWorld(parts);w.mount();w.sessions[0].resolve(null);await flush();assert.equal(count(w,'boot'),1);w.event('SIGNED_IN',s('A'));assert.deepEqual(w.trace.at(-1).opts,{freshLogin:true,dropTx:false});}
{const w=authWorld(parts,{offline:true});w.mount();assert.equal(count(w,'boot'),1);w.fireTimers();assert.equal(count(w,'boot'),2);}
{const w=authWorld(parts,{enabled:false});w.mount()();assert.equal(count(w,'boot'),1);assert.equal(w.live.size,0);assert.equal(w.sessions.length,0);assert.doesNotThrow(()=>w.env.cloud.onAuth(()=>{})());}
// Rojo sobre la fuente exacta anterior: siete suscripciones y continuación tras desmontar.
const old=f=>execFileSync('git',['show','7b95b72cc2719f755f4d1c2cb9ee903132766eaa:'+f],{encoding:'utf8',maxBuffer:8e6});
const red=authWorld(authFragments(old('src/modules/00-core.js'),old('src/modules/11-app-main.js')));
for(let i=0;i<6;i++)red.mount()();red.mount();assert.equal(red.live.size,7);red.event('SIGNED_IN',s('red'));assert.equal(count(red,'sync'),7);red.sessions[0].resolve(s('late'));await flush();red.idle();assert.equal(count(red,'sync'),8);
// El alcance nuevo identifica las dos partes y sus guards; las revisiones anteriores no se repinan.
const id='inc-0710-auth-disposal',rev=betaRevision(id,read).codigo;
for(const [file,a,b]of [
['src/modules/00-core.js','sub.data.subscription.unsubscribe();','void 0;'],
['src/modules/11-app-main.js','alive=false;','alive=true;'],
['src/modules/11-app-main.js','clearTimeout(tmr); off();','off();'],
['src/modules/11-app-main.js','tmr=setTimeout(boot, 2500)','tmr=setTimeout(mcBootReady, 2500)'],
['src/modules/11-app-main.js','clearTimeout(tmr);\n      if(!alive) return;','clearTimeout(tmr);'],
['src/modules/11-app-main.js','()=>{ clearTimeout(tmr); boot(); });','()=>{ clearTimeout(tmr); mcBootReady(); });'],
['src/modules/11-app-main.js','if(sessionRef.current===s&&!cloudPullRef.current){ if(alive) syncFromCloud(s); }','syncFromCloud(s);'],
['src/modules/11-app-main.js','const off=cloud.onAuth((s,ev)=>{\n      if(!alive) return;','const off=cloud.onAuth((s,ev)=>{']]){
 assert.ok(read(file).includes(a),'mutante toca fragmento exacto '+a);
 assert.notEqual(betaRevision(id,f=>f===file?read(f).replace(a,b):read(f)).codigo,rev,a);
 const mutant=authFragments(file==='src/modules/00-core.js'?core.replace(a,b):core,file==='src/modules/11-app-main.js'?app.replace(a,b):app);
 const w=authWorld(mutant),off=w.mount(),timer=[...w.timers.values()][0];
 if(a==='clearTimeout(tmr); off();'){off();assert.equal(w.timers.size,1,'mutante cleanup conserva timer');}
 else if(a==='sub.data.subscription.unsubscribe();'){off();assert.equal(w.live.size,1,'mutante transporte no se libera');}
 else if(a.includes('if(alive) syncFromCloud')){w.sessions[0].resolve(s('late'));await flush();off();const n=w.trace.length;w.idle();assert.ok(w.trace.length>n,'mutante idle actúa tras cleanup');}
 else if(a.includes('2500')){off();timer();assert.equal(count(w,'boot'),1,'mutante timer actúa tras cleanup');}
 else if(a.includes('const off')){off();w.event('PASSWORD_RECOVERY',s('late'),true);assert.ok(count(w,'session')>0,'mutante callback actúa tras cleanup');}
 else if(a.includes('clearTimeout(tmr); boot(); });')){off();w.sessions[0].reject(Error('synthetic'));await flush();assert.equal(count(w,'boot'),1,'mutante rechazo actúa tras cleanup');}
 else {off();w.sessions[0].resolve(s('late'));await flush();w.idle();assert.ok(w.trace.length>0,'mutante continuación actúa tras cleanup');}

}
const oldReg=JSON.parse(old('scripts/beta-sources.json')),historicalReg=JSON.parse(history106('scripts/beta-sources.json')),currentReg=JSON.parse(read('scripts/beta-sources.json'));
// La candidata106 conserva todos los alcances, auditorías y códigos anteriores.
for(const [key,scope]of Object.entries(oldReg)){
 assert.deepEqual(historicalReg[key],scope,key+': alcance y auditoría históricos intactos');
 assert.deepEqual(betaRevision(key,history106,undefined,scope),betaRevision(key,old,undefined,scope),key);
}
// La 135 (compras idénticas) hace que la fusión de gastos con la nube llame a `cloud.deleteExpense`/`cloud.logEvent` y a funciones nuevas: el cierre de lectores las suma al final y a los miembros de `cloud`.
const compras135=[{"file":"src/modules/08-motor-bank.js","function":"obPendingAbsorbedState"},{"file":"src/modules/00-core.js","function":"obAbsorptionKey"},{"file":"src/modules/08-motor-bank.js","function":"obPendingGroup"},{"file":"src/modules/08-motor-bank.js","function":"obIsPending"},{"file":"src/modules/00-core.js","function":"lapidaPon"},{"file":"src/modules/00-core.js","function":"borrarGastoNube"},{"file":"src/modules/00-core.js","function":"lapidasTope"},{"file":"src/modules/00-core.js","function":"pushDeleted"},{"file":"src/modules/00-core.js","function":"_errCloudMsg"},{"file":"src/modules/00-core.js","data":"DELETED_AT_MAX"},{"file":"src/modules/00-core.js","data":"DELETED_MAX"},{"file":"src/modules/00-core.js","function":"expenseCloudEq"},{"file":"src/modules/00-core.js","function":"mcLogEvent"},{"file":"src/modules/00-core.js","function":"expenseCloudKeys"},{"file":"src/modules/00-core.js","function":"isExpenseUuid"},{"file":"src/modules/00-core.js","data":"USO_OK"},{"file":"src/modules/00-core.js","data":"GASTO_ORIGENES"}];
// La 130 (emparejado automático de Trade Republic) mete `reconcileGemelosAutomaticos` en el `set` de App, que este alcance vigila: entra con su cierre de lectores.
const emparejadoAuto130=[{"file":"src/modules/08-motor-bank.js","function":"reconcileGemelosAutomaticos"},{"file":"src/modules/08-motor-bank.js","function":"gemeloMismosCampos"},{"file":"src/modules/08-motor-bank.js","function":"gemeloDatos"},{"file":"src/modules/00-core.js","function":"expenseBankOf"},{"file":"src/modules/08-motor-bank.js","function":"gemeloCompatible"},{"file":"src/modules/00-core.js","function":"gemeloDe"},{"file":"src/modules/00-core.js","function":"pushGemelos"},{"file":"src/modules/01-i18n.js","function":"expenseDeletedSet"},{"file":"src/modules/00-core.js","function":"expenseIsTombstoned"},{"file":"src/modules/00-core.js","function":"gemeloAvisoKey"},{"file":"src/modules/08-motor-bank.js","function":"gemeloBancoAutomatico"},{"file":"src/modules/00-core.js","function":"keyOfExpense"},{"file":"src/modules/00-core.js","function":"isManualExpenseSource"},{"file":"src/modules/08-motor-bank.js","function":"gemeloAvisoAutomatico"},{"file":"src/modules/08-motor-bank.js","function":"sinComercioReal"},{"file":"src/modules/01-i18n.js","function":"dateMs"},{"file":"src/modules/08-motor-bank.js","function":"gemeloAsignar"},{"file":"src/modules/08-motor-bank.js","function":"madridYmdParts"},{"file":"src/modules/00-core.js","function":"partirEntDeuda"},{"file":"src/modules/00-core.js","function":"keyOfExpenseLegacy"},{"file":"src/modules/00-core.js","function":"esFilaDeBanco"},{"file":"src/modules/00-core.js","function":"obOrdinalSufijo"},{"file":"src/modules/01-i18n.js","function":"_pdMs"},{"file":"src/modules/00-core.js","function":"obOrdinalOf"},{"file":"src/modules/08-motor-bank.js","data":"gemeloCache"},{"file":"src/modules/08-motor-bank.js","data":"DUP_DIAS_MS"},{"file":"src/modules/08-motor-bank.js","data":"gemeloDatosCache"},{"file":"src/modules/08-motor-bank.js","data":"gemeloDiasCache"},{"file":"src/modules/00-core.js","data":"GEMELOS_MAX"},{"file":"src/modules/01-i18n.js","data":"expenseDeletedSets"},{"file":"src/modules/08-motor-bank.js","data":"_mcMadridYmdFmt"},{"file":"src/modules/01-i18n.js","data":"_pdCache"}];
// La 141 (Metas a tres vías, PR 263; absorción por ranuras, PR 264) hace que el guardado y la absorción llamen a funciones nuevas: el cierre de lectores las suma al final.
const metas141=[{"file":"src/modules/00-core.js","function":"goalSyncClear"},{"file":"src/modules/00-core.js","function":"goalSyncRecords"},{"file":"src/modules/00-core.js","function":"goalSyncStore"},{"file":"src/modules/00-core.js","function":"obAbsorptionMatches"},{"file":"src/modules/00-core.js","function":"mcLoadRaw"},{"file":"src/modules/00-core.js","function":"goalSyncSnapshot"},{"file":"src/modules/00-core.js","function":"goalSyncCopy"},{"file":"src/modules/00-core.js","function":"goalSyncEqual"},{"file":"src/modules/00-core.js","function":"obAbsorptionIndex"},{"file":"src/modules/00-core.js","data":"obAbsorptionIndexes"}];
// La 143 (colas de absorción FIN-17, preferencia BOOK sobre PDNG y signo de referencia, PR 267/271/272) añade al guardado y a la fusión de gastos funciones y datos nuevos: el cierre de lectores las suma al final, en el orden en que se descubren.
const absorcion143=[{"file":"src/modules/00-core.js","function":"obConfirmedStorageKey"},{"file":"src/modules/00-core.js","function":"obConfirmedStorage"},{"file":"src/modules/00-core.js","function":"obAbsorbedClearNotice"},{"file":"src/modules/00-core.js","function":"obAbsorbedSignOut"},{"file":"src/modules/00-core.js","function":"obConfirmedPersist"},{"file":"src/modules/00-core.js","function":"obAbsorbedValid"},{"file":"src/modules/00-core.js","function":"obConfirmedMatches"},{"file":"src/modules/00-core.js","function":"obReferenceKey"},{"file":"src/modules/00-core.js","function":"obAbsorbedEnqueue"},{"file":"src/modules/00-core.js","function":"obPolarity"},{"file":"src/modules/00-core.js","function":"obConfirmedRestore"},{"file":"src/modules/00-core.js","function":"obAbsorbedRestore"},{"file":"src/modules/00-core.js","function":"obAbsorbedNoticeKey"},{"file":"src/modules/00-core.js","function":"obAbsorbedMerge"},{"file":"src/modules/00-core.js","function":"obAbsorbedIdsKey"},{"file":"src/modules/00-core.js","function":"obAbsorbedStorageKey"},{"file":"src/modules/00-core.js","function":"obAbsorbedWarn"},{"file":"src/modules/00-core.js","function":"obConfirmedValid"},{"file":"src/modules/00-core.js","function":"obConfirmedPack"},{"file":"src/modules/00-core.js","function":"obAbsorbedKeyOk"},{"file":"src/modules/00-core.js","function":"obAbsorbedJoin"},{"file":"src/modules/00-core.js","function":"obAbsorbedPersist"},{"file":"src/modules/00-core.js","function":"obConfirmedMerge"},{"file":"src/modules/00-core.js","function":"obAbsorbedDisk"},{"file":"src/modules/00-core.js","function":"obConfirmedHash"},{"file":"src/modules/00-core.js","function":"obConfirmedRead"},{"file":"src/modules/00-core.js","function":"obConfirmedJoin"},{"file":"src/modules/00-core.js","function":"obConfirmedUnpack"},{"file":"src/modules/00-core.js","data":"obConfirmedReadCache"},{"file":"src/modules/00-core.js","data":"obConfirmedBlocked"},{"file":"src/modules/00-core.js","data":"expenseConfirmedSets"},{"file":"src/modules/00-core.js","data":"obAbsorbedNotices"},{"file":"src/modules/00-core.js","data":"OB_CONFIRMED_MAX"},{"file":"src/modules/00-core.js","data":"OB_CONFIRMED_AGE"},{"file":"src/modules/00-core.js","data":"obConfirmedIndexes"},{"file":"src/modules/00-core.js","data":"OB_ABSORBED_MAX"},{"file":"src/modules/00-core.js","data":"obAbsorbedWarnings"},{"file":"src/modules/00-core.js","data":"obAbsorbedRuns"}];
// La 146 (vuelta a primer plano sin tirón) hace que el cierre de sesión olvide la memoria de filas: el cierre de lectores suma al final expenseRowMemoReset, mcSetLecturaNube y sus cuatro datos.
const vuelta146=[{"file":"src/modules/00-core.js","function":"expenseRowMemoReset"},{"file":"src/modules/00-core.js","function":"mcSetLecturaNube"},{"file":"src/modules/00-core.js","data":"_expRowMemo"},{"file":"src/modules/00-core.js","data":"_expRowCtx"},{"file":"src/modules/00-core.js","data":"_mcLecturaNube"},{"file":"src/modules/00-core.js","data":"_mcLecturaNubeCbs"}];
// FIN-19 (4.26.160): la identidad de gastos con ámbito entra en la lectura de borrados que ya usaba este contrato.
const fin19160=['expenseDeletionKey','expenseUnknownDeletionMatches','expenseKnownIdentity'].map(function_=>({file:'src/modules/00-core.js',function:function_}));
// FIN-04 fase 2 B (4.26.172, PR297): el cleanup de la sesión llama a planSyncClear, y el set de App y el guardado a planSyncEditState, planSyncStore, planSyncRecords y al token PLAN_EDIT_INTENT: el cierre de lectores los suma al final.
const plan172=[{file:'src/modules/00-core.js',function:'planSyncClear'},{file:'src/modules/00-core.js',function:'planSyncEditState'},{file:'src/modules/00-core.js',function:'planSyncStore'},{file:'src/modules/00-core.js',function:'planSyncRecords'},{file:'src/modules/00-core.js',data:'PLAN_EDIT_INTENT'}];
// FIN-29/30 (4.26.191, PR319): expenseIsTombstoned (que ya lee este contrato) llama a expenseRenameKey: el cierre de lectores la suma al final.
const renombre191=[{file:'src/modules/00-core.js',function:'expenseRenameKey'}];
// 4.26.201 (PR332, lectura manual trazable): planSyncEditState llama ahora a manualBalanceCommit (y esta a su vez a Account, Same, Model, IsManual, Read, accRole y saldoLoMandaPuenteNativo) y lee los símbolos MANUAL_BALANCE_INTENT y MANUAL_BALANCE_TYPED: el cierre de lectores los suma al final.
// 4.26.252 (22/11): el efecto de auth llama a estadoSinIngestToken (SEG-08 al salir o cambiar de cuenta): el cierre de lectores lo suma al final.
// El efecto de auth (4.26.252, SEG-08): cambio de cuenta y salida quitan el token de ingest de settings con el helper de 00.
const ingestCambio252='      if(login&&prev) set(estadoSinIngestToken);   // otra cuenta en el mismo móvil: sin el token de la anterior\n';
const setSalida252='        set(p=>{obAbsorbedSignOut(owner,p);return Object.assign({},p,{bankTx:[],_goalSync:null,_planSync:null,obAbsorbedPending:[],obAbsorbedConfirmed:[]});});';
const setSalidaNuevo252='        // Y el token de ingest de esa cuenta no se queda en el estado del móvil (SEG-08, también sin puente).\n        set(p=>{obAbsorbedSignOut(owner,p);return estadoSinIngestToken(Object.assign({},p,{bankTx:[],_goalSync:null,_planSync:null,obAbsorbedPending:[],obAbsorbedConfirmed:[]}));});';
const ingestToken252=[{file:'src/modules/00-core.js',function:'estadoSinIngestToken'}];
const manual201=["manualBalanceCommit","manualBalanceAccount","manualBalanceSame","manualBalanceModel","manualBalanceIsManual","manualBalanceRead"].map(function_=>({file:"src/modules/00-core.js",function:function_})).concat({file:"src/modules/01-i18n.js",function:"accRole"},{file:"src/modules/08-motor-bank.js",function:"saldoLoMandaPuenteNativo"},{file:"src/modules/00-core.js",data:"MANUAL_BALANCE_INTENT"},{file:"src/modules/00-core.js",data:"MANUAL_BALANCE_TYPED"});
assert.deepEqual(currentReg[id],{...historicalReg[id],web:[{...historicalReg[id].web[0],members:historicalReg[id].web[0].members.concat('deleteExpense','logEvent')},...historicalReg[id].web.slice(1)].concat({file:'src/modules/00-core.js',function:'mergeAccountBalanceHistory'},...emparejadoAuto130,...compras135,...metas141,...absorcion143,...vuelta146,...fin19160,...plan172,...renombre191,...manual201,...ingestToken252)},'contrato106 completo más la dependencia nueva del escritor de historial, el cierre del emparejado automático, el de las compras idénticas (4.26.135), el de Metas a tres vías (4.26.141) y el de las colas de absorción FIN-17 con la preferencia BOOK y el signo de referencia (4.26.143) la identidad de gastos con ámbito de FIN-19 (4.26.160) y el Plan a tres vías (4.26.172)');
// Partir el historial cambia los lectores/escritores compartidos, aunque no cambie auth.
// No se hereda el OK106: se acredita por separado el contrato auth y el cambio de identidad.
// Metas141 y FIN17 amplían la limpieza al salir. Se fija el bloque exacto; FIN17S prueba además conservación de IDs, ACK y aislamiento entre titulares.
const auth106=authFragments(history106('src/modules/00-core.js'),history106('src/modules/11-app-main.js')),viejoSalida="      if(!s&&ev===\"SIGNED_OUT\") set(p=>Object.assign({},p,{bankTx:[]}));",nuevoSalida="      // Otra cuenta (o ninguna): ni gastos memorizados ni hora de lectura de la anterior.\n      if(login&&prev||!s&&ev===\"SIGNED_OUT\") expenseRowMemoReset();\n      if(!s&&ev===\"SIGNED_OUT\"){\n        // El evento ya trae sesión nula: la partición pertenece a la sesión saliente.\n        const owner=prev&&prev.user&&prev.user.id;\n        if(owner){\n          const key=obConfirmedStorageKey(owner);\n          try{obConfirmedStorage().removeItem(key);}catch(e){}\n          obConfirmedReadCache.delete(key);obConfirmedBlocked.delete(owner);\n          obAbsorbedClearNotice(owner);\n        }\n        if(prev&&prev.user){goalSyncClear(mcStateKey(),prev.user.id);planSyncClear(mcStateKey(),prev.user.id);}\n        set(p=>{obAbsorbedSignOut(owner,p);return Object.assign({},p,{bankTx:[],_goalSync:null,_planSync:null,obAbsorbedPending:[],obAbsorbedConfirmed:[]});});\n      }";
assert.equal(auth106.effect.split(viejoSalida).length,2,'la salida de sesión de la 106 está una sola vez');
const cacheSalida='if(ev==="SIGNED_OUT")statePushCache.clear();';
assert.equal(parts.method.split(cacheSalida).length,2,"FIN17 invalida exactamente una vez su cache al salir");
const firstPullReset="      if(!s){if(cloudPullRef.current&&cloudPullRef.current.commit)cloudPullRef.current.commit(false);cloudReadRef.current=null;cloudUpdatedAtRef.current=null;cloudPullRef.current=null;}\n",ownerReset="      if(!s||login){if(cloudPullRef.current&&cloudPullRef.current.commit)cloudPullRef.current.commit(false);cloudReadRef.current=null;cloudUpdatedAtRef.current=null;cloudPullRef.current=null;}\n";
// FIN04: ampliaciones exactas revisadas; no se obtiene el esperado de la fuente actual.
const initialCancel='      if(sessionRef.current!==s)renewPull(s);\n';
const authCancel='      // También TOKEN_REFRESHED cambia el objeto sin cambiar UID: fuera del updater se\n      // cancela su espera de commit, que React puede descartar sin ejecutar sus efectos.\n      if(prev!==s)renewPull(s);\n';
const resumeScope="    var alive=true,resumePull=null,resumeTimer=null;\n    // La renovación invalida el objeto viejo, pero conserva la intención y opciones del pull.\n    // Diferir la nueva llamada evita entrar en Supabase dentro de su callback de autenticación.\n    const renewPull=function(s){\n      const read=cloudPullRef.current;\n      if(resumePull&&(!s||resumePull.owner!==s.user.id)){clearTimeout(resumeTimer);resumePull=null;cloudPullRef.resume=null;}\n      if(!read||read.session===s||!read.cancel)return;\n      if(s&&read.owner===s.user.id){\n        resumePull={owner:read.owner,opts:read.opts};cloudPullRef.resume=resumePull;clearTimeout(resumeTimer);\n        resumeTimer=setTimeout(function(){\n          const pending=resumePull;resumePull=null;\n          if(!pending||cloudPullRef.resume!==pending)return;\n          cloudPullRef.resume=null;\n          const current=sessionRef.current;\n          if(alive&&pending&&current&&current.user.id===pending.owner&&!cloudPullRef.current)syncFromCloud(current,pending.opts);\n        },0);\n      }\n      read.cancel();\n    };";
const oldIdle="      if(s) mcScheduleIdle(()=>{ if(alive) syncFromCloud(s); }); else boot();",newIdle="      if(s){if(!resumePull&&!cloudPullRef.current)mcScheduleIdle(()=>{ if(sessionRef.current===s&&!cloudPullRef.current){ if(alive) syncFromCloud(s); } });}else boot();";
const oldCleanup='return ()=>{ alive=false; clearTimeout(tmr); off(); };',newCleanup='return ()=>{ alive=false;clearTimeout(resumeTimer);resumePull=null;cloudPullRef.resume=null;\n      // Un vuelo que termina tras desmontar no conserva autoridad para releer ni escribir.\n      if(cloudPullRef.current&&cloudPullRef.current.cancel)cloudPullRef.current.cancel();\n      else if(cloudPullRef.current&&cloudPullRef.current.commit)cloudPullRef.current.commit(false);\n      cloudPullRef.current=null;cloudReadRef.current=null;cloudUpdatedAtRef.current=null;sessionRef.current=null;\n      clearTimeout(tmr); off(); };';
for(const insertion of [initialCancel,authCancel])assert.equal(app.split(insertion).length,2,'cancelación FIN04 exacta una sola vez');
const expectedEffect=auth106.effect.replace(viejoSalida,nuevoSalida).replace('      setSession(sessionRef.current=s);',initialCancel+'      setSession(sessionRef.current=s);').replace('      if(s) mcScheduleIdle',firstPullReset+'      if(s) mcScheduleIdle').replace('      const login=s&&(!prev||prev.user.id!==s.user.id);\n','      const login=s&&(!prev||prev.user.id!==s.user.id);\n'+authCancel+ownerReset).replace(oldCleanup,newCleanup).replace("    var alive=true;",resumeScope).replace(oldIdle,newIdle).replace('      if(login&&prev||!s&&ev==="SIGNED_OUT") expenseRowMemoReset();\n','      if(login&&prev||!s&&ev==="SIGNED_OUT") expenseRowMemoReset();\n'+ingestCambio252).replace(setSalida252,setSalidaNuevo252);
assert.deepEqual(parts,{method:auth106.method.replace(" cb(s,ev);", " "+cacheSalida+"cb(s,ev);"),effect:expectedEffect});
{const w=authWorld(parts),off=w.mount();let cancelled=0;w.env.sessionRef.current=s('active');w.env.cloudPullRef.current={commit:()=>cancelled++};w.env.cloudReadRef.current={owner:'active'};w.env.cloudUpdatedAtRef.current='revision';off();assert.equal(cancelled,1);for(const key of ['sessionRef','cloudPullRef','cloudReadRef','cloudUpdatedAtRef'])assert.equal(w.env[key].current,null);}
for(const event of ["SIGNED_OUT","SIGNED_IN"]){const w=authWorld(parts);w.mount();w.env.cloudReadRef.current={owner:"old",ready:true};w.env.cloudUpdatedAtRef.current="old-revision";w.env.cloudPullRef.current={owner:"old",promise:Promise.resolve()};w.event(event,event==="SIGNED_OUT"?null:s("new"));assert.equal(w.env.cloudReadRef.current,null);assert.equal(w.env.cloudUpdatedAtRef.current,null);assert.equal(w.env.cloudPullRef.current,null);}
// La cancelación ocurre antes de cambiar la sesión y no depende de que React evalúe el updater.
{const w=authWorld(parts),off=w.mount(),before=s('same'),next=s('same');let cancelled=0;w.env.sessionRef.current=before;
w.env.cloudPullRef.current={owner:"same",session:before,cancel:()=>{assert.equal(w.env.sessionRef.current,before);cancelled++;w.env.cloudPullRef.current=null;}};
w.sessions[0].resolve(next);await flush();assert.equal(cancelled,1);assert.equal(w.env.sessionRef.current,next);w.idle();assert.equal(count(w,'sync'),0);w.fireTimers();assert.equal(count(w,'sync'),1);off();assert.equal(w.timers.size,0);assert.equal(w.live.size,0);}
{const w=authWorld(parts),off=w.mount(),before=s('same'),next=s('same');let cancelled=0;w.env.sessionRef.current=before;
w.env.cloudPullRef.current={owner:"same",session:before,cancel:()=>{assert.equal(w.env.sessionRef.current,before);cancelled++;w.env.cloudPullRef.current=null;}};
w.event('TOKEN_REFRESHED',before);assert.equal(cancelled,0);w.event('TOKEN_REFRESHED',next);assert.equal(cancelled,1);assert.equal(w.env.sessionRef.current,next);assert.equal(count(w,'sync'),0);w.fireTimers();assert.equal(count(w,'sync'),1);off();}
{const w=authWorld(parts),off=w.mount();let cancelled=0,committed=0;w.env.sessionRef.current=s('active');w.env.cloudPullRef.current={cancel:()=>cancelled++,commit:()=>committed++};
off();assert.equal(cancelled,1);assert.equal(committed,0);for(const key of ['sessionRef','cloudPullRef','cloudReadRef','cloudUpdatedAtRef'])assert.equal(w.env[key].current,null);assert.equal(w.timers.size,0);assert.equal(w.live.size,0);const n=w.trace.length;w.event('TOKEN_REFRESHED',s('late'),true);assert.equal(w.trace.length,n);}
// mcPersistCommit (fix-170): mismas filas en otro array no marcan reescritura de gastos; también es persistencia.
const storage=['mcLoadRaw','mcSaveRaw','mcResetSandbox','mcPersistCommit'],file='src/modules/00-core.js';
assert.equal(core.split('  const statePushCache=new Map();\n').length,2,'cache FIN17 declarada una sola vez en cloud');
let previousStorage=core.replace(parts.method,auth106.method).replace('  const statePushCache=new Map();\n','');
for(const name of storage)previousStorage=previousStorage.replace(scopeText({file,function:name},read),scopeText({file,function:name},history106));
const guardado106=historicalReg[id].web.find(u=>u.from&&u.from.includes('INC-0410 guardado')),appFile='src/modules/11-app-main.js';
// El `set` de App (dentro del bloque del guardado) gana en la 130 el emparejado automático: también es persistencia, no auth.
// Solo las ampliaciones explícitas de Metas/FIN17 y cancelación FIN04 revisada: el resto sigue contra106.
const previousApp=read(appFile).replace(scopeText(guardado106,read),scopeText(guardado106,history106)).replace(setSalidaNuevo252,setSalida252).replace(ingestCambio252,'').replace(nuevoSalida,viejoSalida).replace(firstPullReset,"").replace(ownerReset,"").replace(initialCancel,"").replace(authCancel,"").replace(newCleanup,oldCleanup).replace(resumeScope,"    var alive=true;").replace(newIdle,oldIdle);
assert.deepEqual(betaRevision(id,f=>f===file?previousStorage:f===appFile?previousApp:read(f),undefined,historicalReg[id]),betaRevision(id,history106,undefined,historicalReg[id]),'sólo la persistencia (y el emparejado del set) cambia la identidad auth; resto del contrato106 intacto');
assert.notEqual(betaRevision(id,read).codigo,betaRevision(id,history106,undefined,historicalReg[id]).codigo,'persistencia y su unión nueva exigen revisión, nunca aprobación106');
console.log('✓ auth disposal: remount, callbacks/promesas/timer/idle tardíos, controles activos, rojo anterior; '+Object.keys(oldReg).length+' revisiones anteriores intactas');

const memoReg=currentReg['inc-0810-dashboard-recents-memo'];for(const key of ['historial','auditoria','codigosCompatibles','compatibilidadGit'])assert.equal(memoReg[key],undefined,'memo nueva sin heredar '+key);
const memoNote=JSON.parse(history106('src/data/release-notes.json'))[0].tandas.find(g=>g.id==='inc-0810-dashboard-recents-memo');
for(const key of ['codigoDesde','revisionesDesde','codigosCompatibles','compatibilidadGit','verdict'])assert.equal(memoNote[key],undefined,'memo nueva sin heredar '+key);

// La promoción conserva también los controles107/108/110/113 de main en su fuente exacta,
// y fija el registro actual aprobado117 completo: ningún alcance nuevo entra por copia de HEAD.
{
const mainCache=new Map(),mainRead=f=>{if(!mainCache.has(f))mainCache.set(f,execFileSync('git',['show','4935a3051d54a726670aa0ec4eea00d5486fd1bb:'+f],{encoding:'utf8',maxBuffer:8e6}));return mainCache.get(f);};
const reg=JSON.parse(mainRead('scripts/beta-sources.json'));
const oldReg=JSON.parse(execFileSync('git',['show','5c8126fff35630cad826b23f1022d68241de6d8a:scripts/beta-sources.json'],{encoding:'utf8',maxBuffer:8e6})),currentReg=JSON.parse(mainRead('scripts/beta-sources.json'));
// 107/108/110 cambian dependencias compartidas: sólo añadimos los cierres revisados, sin repinar auditorías ni heredar aprobaciones.
for(const [key,scope]of Object.entries(oldReg)){
 const expected=structuredClone(scope);
 if(['inc-0210-03-gastos-periodo','feature-0310-01-movilidad','inc-0310-gastos-sin-limite'].includes(key))expected.web.push({file:'src/modules/08-motor-bank.js',function:'madridYmdParts'},{file:'src/modules/08-motor-bank.js',data:'_mcMadridYmdFmt'});
 if(key==='inc-0310-01-meta-regla')expected.web.push(...['reservaRuleSame','editReservaRule'].map(name=>({file:'src/modules/08-motor-bank.js',function:name})));
 if(key==='inc-0310-broker-resultados'){
  const at=expected.web.findIndex(s=>s.file==='src/modules/02-ui-shared.js'&&s.data==='_mcBackStack');assert.ok(at>=0,'ancla histórica del controlador');
  expected.web.splice(at,0,
   ...['_mcBackSlot','_mcBackSame','_mcBackSchedule','_mcBackAdd','_mcBackDrop','_mcBackArm','_mcBackConsume','_mcBackFlush'].map(name=>({file:'src/modules/02-ui-shared.js',function:name})),
   ...['_mcBackHistory','_mcBackPending','_mcBackAt','_mcBackScheduled','_mcBackTurn','_mcBackNext','_mcBackOwner'].map(name=>({file:'src/modules/02-ui-shared.js',data:name})));
 }
 assert.deepEqual(currentReg[key],expected,key+': alcance histórico conservado salvo cierres Madrid99/108/110 explícitos');
}
const approved=f=>execFileSync('git',['show','d89937ab33fc8997a56133edd027dc66eaef7d81:'+f],{encoding:'utf8',maxBuffer:8e6});
assert.deepEqual(betaRevision('inc-0710-auth-disposal',mainRead,undefined,reg['inc-0710-auth-disposal']),betaRevision('inc-0710-auth-disposal',approved,undefined,JSON.parse(approved('scripts/beta-sources.json'))['inc-0710-auth-disposal']),'identidad auth exacta aprobada en106');
console.log('✓ auth disposal: remount, callbacks/promesas/timer/idle tardíos, controles activos, rojo anterior; '+Object.keys(oldReg).length+' descriptores históricos conservados salvo cierres Madrid99/108/110 explícitos');

const memoReg=currentReg['inc-0810-dashboard-recents-memo'];for(const key of ['historial','auditoria','codigosCompatibles','compatibilidadGit'])assert.equal(memoReg[key],undefined,'memo nueva sin heredar '+key);
const memoNote=JSON.parse(execFileSync('git',['show','d89937ab33fc8997a56133edd027dc66eaef7d81:src/data/release-notes.json'],{encoding:'utf8',maxBuffer:8e6}))[0].tandas.find(g=>g.id==='inc-0810-dashboard-recents-memo');
for(const key of ['codigoDesde','revisionesDesde','codigosCompatibles','compatibilidadGit','verdict'])assert.equal(memoNote[key],undefined,'memo nueva sin heredar '+key);

}
// La 235 (diseño): descriptor nuevo diseno-235 al final; crecen con el cierre de lectores los que leen `textSizeOf`, `accDaily` e
// `isEfectivoEnt`; y se reanclan, declarados en Catálogo235, inc-2909-03-retirada (segmentado de pago), gastos-v5-secciones (sin
// `GX_SECC_ICO`, que ya no existe), gastos-v5-ciclos-metas-inversiones (comentario CSS nuevo), bienes-completo (+ la cabecera con
// «Añadir») e inicio-patrimonio-flujos (+ `mcSinNada`); auditorias-233 deja `gestureAxis`, `GEST_LEAD` y `GEST_MAX` (solo los leía el asa).
// La 236 (16/11): descriptor nuevo remate-236 al final; crecen con el cierre de lectores los que leen el tope de la lectura
// sola del banco (`bankAuto*`, desde `cloud.bankSync`) y las cuotas en céntimos (`cuotasQueQuedan`); nueve reanclas declaradas en
// Catálogo236 (el remate de la 235 devuelve los iconos de sección, quita la tarjeta de origen y pasa la retirada a baldosa, con su
// bloque desde `retiradaEn`; Cartera pierde OrderableSections, `.edit-link` y el `label` de Inversiones).
// Cuarta vuelta: vibracion-r3 crece con el cierre de lectores (la ficha lee el catálogo de categorías).
// La 237 (17/11): descriptores nuevos diseno-237 y dinero-237 al final; crecen con el cierre de lectores los que leen el libro de
// avisos de TR (`recompensaDe`, `recompensasPendientes`… desde el saldo y el patrimonio), el casado de recibos por comercio
// (`fixedPaymentComercioDelRecibo`, `fixedPaymentNoAdeudo`) y la detección nueva de suscripciones; dos reanclas declaradas en
// Catálogo237 (gastos-v5-ciclos-metas-inversiones y auditorias-233 pasan al CSS nuevo de la fila de Gastos).
// La 238 (17/11): descriptor nuevo dinero-238 al final; crecen con el cierre de lectores los que leen quién carga el neto de un
// banco con dos cuentas de recibos (`paidNetDeCuenta`, `cuentaDelNetoDeBanco`, `llevaNetoDeBanco`); sin reanclas.
// La 239 (17/11): descriptor nuevo concepto-239 al final (Apuntar con el concepto a la vista) y dos reanclas declaradas en
// Catálogo239: el numérico de Apuntar pasa al pliegue (`.v4-ficha-kbfold`) en auditorias-233 y diseno-235.
// La 240 (18/11): descriptor nuevo diseno-240 al final (Deudas, Metas, Ajustes y Perfil) y una reancla declarada en Catálogo240:
// gastos-meses-letra-nombres cierra su bloque de la letra al final de los botones, sin la frase «Agranda toda la app.».
// La 241 (18/11): descriptor nuevo teclado-241 al final (Apuntar con el teclado del móvil de verdad), sin reanclas.
// La 240 (ronda recibos, 18/11): lo pendiente de `totals` pasa a la regla del saldo (`fijoCobrado`): se reanclan las dos unidades
// que vigilaban esa línea (recibo-vinculo-saldo, desde `bpMes`, y plan-recibos-t4) e inc-0210-01-plan-cuota crece con el cierre
// de lectores (`cuentaDelNetoDeBanco`, que lee `lecturaDeSusRecibos`).
// La 240 (18/11, saldos): sin descriptor nuevo; crecen con el cierre de lectores los que recorren «¿Te llega?» (`cuentaDelNetoDeBanco`,
// la lectura de la cuenta que carga los recibos) y los que leen la foto de Hogar (`saldoCuentaMostrada` y su cadena), el cierre de
// mes (`gastoDelCierre`) y resolver un posible repetido (`saldoTrasResolverRepetido`); sin reanclas.
// Integración 240-dinero (recibos + saldos): el mismo cierre de lectores sobre las dos, más el cierre con la regla vieja
// (`cierreConReglaVieja`), la marca que sigue al `value` (`conValor`) y el sobre de efectivo (`gastoDelSobre`, `expenseSaleDelSaldo`).
// Revisión de 240-dinero: la marca sigue al `value` también al conservar lo pintado y en el saque (`conValor`, `ponValor`) y el
// redondeo de «son distintos» va a la posición (`compraDeRecompensa`).
// Segunda vuelta: el Deshacer de Plan › Recibos repone con la marca (`reponerBases`), y el puente de TR marca sin hora.
// La 242 (18/11): integra 240-dinero sobre la 241: descriptor nuevo dinero-242 al final, el cierre de lectores de las dos rondas
// sobre el registro de la 241 y dos reanclas declaradas en Catálogo242 (recibo-vinculo-saldo y plan-recibos-t4, lo pendiente de `totals`).
// La 243 (18/11): descriptor nuevo beta-243 al final (actualización con checksum, anti-iframe, Trade Republic que vuelve solo,
// la CSP y la privacidad de la app); sin reanclas y sin que crezca nada más.
// La 244 (19/11): descriptor nuevo beta-244 al final (amortizar desde la ficha, el banco de reserva de Apuntar y el diálogo que no
// se corta) y el cierre de lectores de `apuntarBancoReserva` en los 20 alcances que leen el banco del widget; sin reanclas.
// La 245 (19/11): descriptor nuevo beta-245 al final (Inicio que abre lo que tocas, Bancos desde Ajustes, la vibración fija y el
// informe con vista previa) y lo declarado en Catálogo245: la reancla de beta-243 (`.cx-vuelta{`), la de la raíz de Inicio en seis rondas de
// vibración (gana `v4-inicio`) y la retirada de las unidades del ajustador (`HapticTuner`, `mcHapticTuneSave/Reset/Text`) en cinco; no crece nada más.
// La 246 (19/11): descriptor nuevo beta-246 al final (IBKR y Kraken por conexión: la tarjeta, la hoja, la primera lectura y la
// sync al abrir) y el cierre de lectores de `brkSyncCandidates` (`entOf`, `ENT`) en los dos alcances de la sync de brókers de App, cuya nube vigila además `brokerLinks` y `brokerSync`;
// sin reanclas.
// La 247 (19/11): descriptor nuevo beta-247 al final (Mis bancos por dentro y la ronda E1 de dinero) y el cierre de lectores de lo
// nuevo de E1 y D1 (`debenTitularEn`, `subirGastosEnLotes`/`GASTOS_POR_LOTE`/`renameFalloDeRed`, `invValueEur`/`toEurAmt`/`fxRateOf`/
// `fxTableOf`), con `addExpensesBatch` y `myinvestorStatus` en la nube de quien los lee; sin reanclas.
// La 248 (19/11): descriptor nuevo beta-248 al final (la ronda F y las categorías que aprenden); lo de ia-categorias reaplicado
// (fuera `suggestCategory` de las nubes, la reancla de `aiBusy` a `state:state` y la base del comercio al final de quien la lee) y el
// cierre de lectores de las `hh*` de Hogar en 00; sin miembros de nube nuevos.
// La 249 (21/11): descriptor nuevo beta-249 al final (traspaso propio, fecha final de la deuda a plazos y Recibos); el cierre de lectores del
// traspaso propio (`traspasoPropioDerivado` y lo que lee), del canje de la vuelta del banco y de Sentry diferido en 119 alcances; reanclas de E2
// (`ultimoScrollH`, tres alcances) y de `recibos-zona-pulida` (`.v4-sheet.rp4` con zoom); `beta-248` gana `getIngestToken` en su nube.
// La 250 (21/11): sin descriptor nuevo; `plan-recibos-t5` reancla su bloque «debt-descuento» a `18-plan-deudas-metas.js` y 61 alcances crecen con el
// cierre de lectores del aviso de sin conexión (`mcSinRed`, `mcSiRedViva`, `redViva`, `_redVivaAt`, `_redVivaPend`).
// La 254 (24/11): sin descriptor nuevo; 87 alcances (los que ya vigilan `hhRegenerarCodigo`) suman al final el cierre de lectores del código de hogar endurecido (`hhNormalizarCodigo`, `hhCodigoNuevo`, `HH_CODIGO_MIN`).
// La 255 (24/11): `deudas-metas-hoja-edicion` y `diseno-240` suman al final `accDaily`, que las hojas de añadir de Plan llaman desde `Debts`.
// La 259 (26/11): `deudas-metas-hoja-edicion`, `deudas-metas-hoja-cierre-suave`, `fichas-cierre-suave-atras` y `gastos-v5-ciclos-metas-inversiones` suman al final `reservaMetaActiva` (la llama `GoalEditSheet`).
// La 256 (24/11): `deudas-metas-hoja-sin-parpadeo` suma `uid`, `metaReservaSync` y el bloque del guardado con sus dependencias (las hojas de meta con interruptor escriben con el `set` real) y `deudas-metas-hoja-cierre-suave` suma `uid`.
// Apartados de ahorro (26/11): nueve alcances que pintan Inicio o la hoja de presupuesto suman al final `bolsasAplica` y su cierre (`bolsasDeAhorro`, `bolsaInvierte`, `bolsaEnBroker`, `bolsaDe`, `BOLSAS_FIJAS`, `BOLSA_BROKERS`) y `diseno-240` suma `bolsaDe`.
// Caducidad del reparto (26/11): los alcances de los apartados suman al final `vieneVigente`, `bolsasPrevio` y `bolsaCts`; los de la gráfica, `aportacionesEnDia`.
// La 260 (26/11): descriptor nuevo beta-260 al final (ahorro en apartados, con su cierre de lectores y el bloque del guardado); sin reanclas.
// La 261 (26/11): `diseno-240` suma al final `bolsasDeAhorro` y `BOLSAS_FIJAS`, que alcanza tras los arreglos de Plan; sin reanclas.
// La 264 (28/11): descriptor nuevo beta-264 al final (pospuesto fuera de Inicio, tu parte del recibo compartido, Mi ciclo con tope sin negativos y la cuota con céntimos, con su cierre de lectores y el bloque del guardado); los alcances que llegan a la cifra del ciclo suman al final `esIngresoGrandeDeCiclo`, y plan-recibos-qa y recibo-quitar-deshacer la duda de cuota (`cuotaDudaOfrecible`, `confirmarCobrosDeuda`, `cambiarCuotaAlCobro`; el segundo también `marcarCuotaAMano`); sin reanclas.
// La 265 (29/11): descriptor nuevo beta-265 al final (deuda del último mes, Ahorro sin parpadeo, Deudas y Metas, regla B del ciclo) y los 50 alcances que llegan a esIngresoGrandeDeCiclo suman al final ingresoRecurrenteDeCiclo y lo que lee; sin reanclas.
// La 266 (29/11): descriptor nuevo beta-266 al final (Metas: «Lo básico», ahorro al mes de un número y la revisión de dinero; sesión caducada de brókers); beta-260 deja de citar el CSS retirado de las bolsas y 16 alcances suman al final el cierre del ahorro al mes (`ahorroMesCts`, 00) o `numDecSep`; sin reanclas.
// La 267 (29/11): descriptor nuevo beta-267 al final (cada fallo de sync de TR registra tramo y HTTP: TRSync, trLogFailure, trSyncStage, mcLogEvent y su cierre); el resto del registro, intacto.
// La 268 (29/11): sin descriptor nuevo; limpieza-ajustes-perfil, cartera-ordenar-brokers, cartera-moneda, auditorias-233, remate-236, diseno-237 y beta-266 suman al final `invDatosAtMs` (00), la frescura de los datos de inversión que leen los avisos de datos antiguos; sin reanclas.
// La 269 (29/11, rehecha el 30/11 sobre el historial reescrito: los «sha» de auditoría van traducidos como en la beta, de ahí la huella): sin descriptor nuevo; beta-266 deja de citar `mbVeces`, `useMbCuenta` y `MbTarjeta` (retirados de Metas) y suma al final lo nuevo de «Lo básico» (09/18) y su cierre en 00/08; sin reanclas.
// La 270 (30/11): sin descriptor nuevo; los 120 alcances que llegan a `debtPaymentState` suman al final `gemeloBancoDeCuota` (08), la prueba de pago del aviso casado a una cuota cuyo cargo del banco quedó como gemelo; sin reanclas.
// La 271 (01/12): sin descriptor nuevo; beta-260 deja de citar el CSS del campo del ahorro y `ahorroTexto`; beta-266, ese CSS y `MbAnillo`, y suma `LIB_HORIZONTE_MESES`, `libertadEstado`, `mbHito` y `MbNivelLib`; los 123 alcances que ya alcanzaban la cuota cobrada a trozos suman al final sus reglas (08 y el inicio de mes de 01) y, detrás, los 18 que llegan a lo que esconde una cuenta quitada suman `obAccountHidden` (8 de ellos, además, `hideBankAccount` y `removeObAccount`); sin reanclas.
// La 273 (01/12): sin descriptor nuevo y nada se recorta (las funciones sin llamada que citan los descriptores siguen en el código); solo `deuda-ir-suave` reancla la línea de reduced-motion a `.rpt-row.v4-foco::after{`. Con las caídas, los recibos y Metas, los 127 alcances que llegan al redondeo del banco (`fixedPaymentPorImporte`, `fixedPaymentCobroDistinto`, `cuotaTrozoCasa`) suman al final `centimosRedondeo` y `CENTIMOS_REDONDEO` (08). Y los 21 que llegan a la ficha del cargo (`ExpenseDetailSheet`, 04) suman `cuotasEnlazablesAMano` (08), las cuotas que ofrece «Paga un recibo»; dos de ellos (`inc-3009-01-cargos`, `recibos-cargo-unico`), también `catName`, `catOf` y las categorías fijas de 00 que lee su botón.
// La 274 (01/12): sin descriptor nuevo; beta-266 suma `metaTarjeta` (09, las cifras de la meta que comparten Inicio y la ficha de Plan) tras `metaVista`, y beta-247 `centimosRedondeo` y `CENTIMOS_REDONDEO` (08, el pago con varias piezas a mano los usa); sin reanclas.
// La 275 (02/12): sin descriptor nuevo; los siete alcances que vigilan `BankPanel` suman al final `bankLinkSinCuentas` (08, las conexiones cuyas cuentas él quitó de Cartera) y `obAccountHidden` donde faltaba; `plan-recibos-t6` suelta el ancla del alta de `Reconcile`, que sale de Mis bancos.
// La 276 (02/12): sin descriptor nuevo y nada se recorta; los 107 alcances que ya llegan al hogar suman al final lo que lo pinta y lo cuenta: `APORTE_HOGAR_CAT` y `CAT_HOGAR_IN` (00), y del bloque CONVIVENCIA (08) `convivenciaDe`, `CONVIVENCIA_DEF`, `CONV_DIA_RE`, `CONV_YM_RE` y, en los 14 que llegan a la marca del ingest, `aporteHogarMarca/Mes/MesDe/Prueba`, `convDiaKey`, `convYm`, `convYmNum`, `convivenciaEnMes` y `convivenciaImporteEn`; 422 entradas, todas añadidas; sin reanclas.
// La 277 (02/12): sin descriptor nuevo y nada se recorta; `bancos-reconexion-revoca` reancla el aviso de la sync a mano (de `readWarnings.some(` a `if(opts.manual && links.length){` … `// Tramo antiguo (INC-2709-06)`) y su vecino termina en `const bankLabelOf=function(l)`; los alcances que llegan a Mis bancos o a ese aviso suman al final `saldoDeBancoEnlazado`, `horaSaldoDeBanco`, `filasSyncBancos` y `saldoLeidoDelBanco` (08) y su cierre de lectores.
// La 278 (02/12): sin descriptor nuevo ni reanclas; los 26 alcances que llegan a la sync de bancos o al pull de gastos suman al final `bancoSoloDe`, `obSoloDe`, `obSoloMarca`, `obSoloResponses`, `bankIssuesTrasLeer`, `bankUltimaGeneral`, `bankSelloSolo` (08) y `quitaPublicidadNoti`/`borrarGastoNube` (00) donde los leen; `sync-dos-moviles` suma `deleteExpense` al final de sus métodos de `cloud` (lo llama `borrarGastoNube`).
assert.equal(createHash('sha256').update(JSON.stringify(JSON.parse(read('scripts/beta-sources.json')))).digest('hex'),'b7fab7d8dddc4153bdc0dbf02e061e2158a39841173c34c26b1dd7aaae181704','registro131 íntegro: el de la beta 4.26.130 (42049950) más el descriptor nuevo cuenta-parte-mia al final (la parte mía de cada cuenta, su bloque del guardado y su cierre de lectores) y el cierre de lectores que las funciones nuevas exigen a los descriptores de Inicio, de bancos, del emparejado de Trade Republic y de la nómina anticipada; nada se recorta; la 143 suma los descriptores de sus tres tandas y el cierre de lectores de FIN-17, la preferencia BOOK y el signo de referencia; la 144 suma los descriptores de sus tres tandas (vibración, Guardar en Deudas, recibo renombrado) y el cierre de lectores de las pruebas de recibo v2 y del histórico de CaixaBank; la 145 suma los descriptores de la vibración ronda 3 y de Plan por confirmar (PR 281) (rampa, tirón repetido y cursor de la gráfica, y las pruebas de pago de Plan y la ficha); la 146 suma el descriptor de la vuelta sin tirón y las unidades de la memoria de categorías y filas en los alcances que las leen y los vigías de la reserva huérfana del hotfix 142; la 235 suma el descriptor diseno-235, el cierre de lectores de `textSizeOf`, `accDaily` e `isEfectivoEnt` y seis reanclas declaradas en Catálogo235, y su remate deshace dos y reancla otras cuatro; la 236 suma el descriptor remate-236, el cierre de lectores del tope de la lectura sola del banco y de las cuotas en céntimos, y nueve reanclas declaradas en Catálogo236; la 237 suma los descriptores diseno-237 y dinero-237, el cierre de lectores del libro de avisos de TR, del casado de recibos por comercio y de las suscripciones, y dos reanclas declaradas en Catálogo237; la 238 suma el descriptor dinero-238 y el cierre de lectores de quién carga el neto del banco; la 239 suma concepto-239 y dos reanclas del numérico de Apuntar; la 240 suma diseno-240 y la reancla del bloque de la letra; la 241 suma teclado-241; la 242 suma dinero-242 y dos reanclas de lo pendiente; la 243 suma beta-243; la 244 suma beta-244 y el cierre de lectores de `apuntarBancoReserva`; la 245 suma beta-245, dos reanclas (beta-243 y la raíz de Inicio) y la retirada de las unidades del ajustador; la 268 suma invDatosAtMs al final de siete alcances; la 274 suma metaTarjeta (las cifras de la meta que comparten Inicio y Plan) tras metaVista en beta-266; bancos-limpios retira el alta de Reconcile de plan-recibos-t6 y suma bankLinkSinCuentas (y obAccountHidden donde faltaba) a los alcances de BankPanel');
