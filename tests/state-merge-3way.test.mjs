/* FUSIÓN A TRES VÍAS DEL ESTADO (03/12/2026). Dos móviles con la MISMA cuenta se pisaban: el
   estado ganaba ENTERO por `_savedAt` (11-app-main.js, rama `localNewer`), así que el saldo que
   puso B desaparecía en cuanto A subía una deuda, y un reloj adelantado ganaba siempre.
   `fusionarEstado3(base, local, nube, opts)` decide clave a clave con la base que este móvil
   vio por última vez en la nube. Los casos son de dinero: saldos, deudas e inversiones. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPureLogicFromFile} from '../scripts/load-pure-logic.mjs';

const c=loadPureLogicFromFile();
const copy=x=>JSON.parse(JSON.stringify(x)),owner='synthetic-owner';
// La lógica corre en otro realm (vm): se compara su forma, no sus prototipos.
const igual=(a,b,m)=>assert.deepEqual(copy(a),copy(b),m);
const DIA=86400000;
// Cartera sintética: dos cuentas, dos inversiones, una deuda y un recibo. Nada real.
function cartera(){
  return {
    _dataVer:6,_netoUnaCuenta:true,_savedAt:1000,budget:900,monthStartNet:5000,
    accounts:[{id:'c1',name:'Nómina',ent:'sabadell',value:1500.25},{id:'c2',name:'Ahorro',ent:'myinvestor',value:3200.10}],
    investments:[{id:'i1',name:'MSCI World',value:2100.55,qty:12.5},{id:'i2',name:'Oro',value:480.00,qty:3}],
    assets:[],flows:[],oneoffs:[],goals:[{id:'g1',name:'Viaje',saved:300,target:1200}],
    debts:[{id:'d',name:'Coche',note:'Inicial',value:1200.23,monthly:100.11,asOf:2026*12+9,day:28,account:'sabadell'}],
    fixed:[{id:'f',name:'Luz',amount:42.37,account:'sabadell',freq:'mes',day:25,cat:'servicios'}],
    expenses:[],settings:{lang:'es',theme:'dark',profile:{handle:'familia'}}
  };
}
// Lo que hace hoy syncFromCloud sin base (11-app-main.js, `localNewer`), sin los gastos.
function hoy(local,nube,localNewer){ return localNewer?local:Object.assign({},local,nube); }

test('existe la fusión pura y la base se arma sin lo que viaja aparte',()=>{
  assert.equal(typeof c.fusionarEstado3,'function');
  assert.equal(typeof c.estadoSyncBase,'function');
  const base=c.estadoSyncBase(Object.assign(cartera(),{bankTx:[{x:1}],assetValueHistory:{i1:[1,2]},_stateSync:{owner}}));
  ['expenses','bankTx','accountBalanceHistory','assetValueHistory','debts','fixed','goals','_stateSync','_savedAt'].forEach(k=>assert.ok(!(k in base),k));
  igual(base.accounts,cartera().accounts);
  assert.ok(!('_stateSync' in c.slimForCloud(Object.assign(cartera(),{_stateSync:{owner,base}}))),'la base nunca sube a la nube');
});

/* El histórico de saldos SÍ va en la base desde el 23/12/2026: `mergeAccountBalanceHistory` necesita saber qué días
   ha tocado este móvil para no devolver la víspera de antes. La fusión general lo sigue dejando a su camino. */
test('del histórico de saldos la base guarda solo los 14 días que viajan, y la fusión ni lo mezcla ni lo apunta',()=>{
  const dias=n=>Array.from({length:n},(_,i)=>({day:new Date(Date.UTC(2026,11,23-n+i+1)).toISOString().slice(0,10),value:1000+i}));
  const ini=Object.assign(cartera(),{accountBalanceHistory:{'acc:c1':dias(60)}}),base=c.estadoSyncBase(ini);
  igual(base.accountBalanceHistory,{'acc:c1':dias(60).slice(-14)});
  assert.equal(base.accountBalanceHistory['acc:c1'][0].day,'2026-12-10');
  const con=v=>{const h=copy(ini.accountBalanceHistory);h['acc:c1'][58].value=v;return h;};                     // la víspera, 22/12
  const local={...copy(ini),_savedAt:5000,accountBalanceHistory:con(1234)};
  const nube={...copy(c.slimForCloud(ini)),_savedAt:3000,budget:950};nube.accountBalanceHistory['acc:c1'][12].value=5678;
  for(const [localNewer,suyo] of [[true,local],[false,nube]]){
    const f=c.fusionarEstado3(base,local,nube,{localNewer});
    assert.equal(f.estado.budget,950,'lo demás sí se fusiona');
    assert.equal(f.estado.accountBalanceHistory,suyo.accountBalanceHistory,'el histórico sale como estaba');
    assert.ok(!f.claves.includes('accountBalanceHistory'));assert.equal(f.conflictos.length,0);
  }
  // Quien lo mezcla es su camino: aquí nadie tocó la víspera, entra la de la nube; si se tocó, se queda la de aquí.
  const mezcla=mio=>c.mergeAccountBalanceHistory(mio,nube.accountBalanceHistory,base.accountBalanceHistory)['acc:c1'];
  assert.equal(mezcla(copy(ini.accountBalanceHistory))[58].value,5678);assert.equal(mezcla(local.accountBalanceHistory)[58].value,1234);
  assert.equal(mezcla(copy(ini.accountBalanceHistory)).length,60,'los días que ya no viajan se quedan');
  const sube=c.slimForCloud({...local,_stateSync:{owner,base},_sinBase:{owner,base},_baseSalida:{owner,_stateSync:{owner,base}}});
  assert.ok(!['_stateSync','_sinBase','_baseSalida'].some(x=>x in sube),'la base nunca sube, tampoco la guardada al salir');
  assert.equal(sube.accountBalanceHistory['acc:c1'].length,14);
});

test('A cambia una deuda y B el saldo de una cuenta: quedan los dos',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  const prev={...copy(ini),_historyOwner:owner};Object.assign(prev,c.planSyncPull(prev,copy(ini),owner,'r0',false));
  const local={...prev,_savedAt:5000,debts:[{...prev.debts[0],monthly:150.40}]};          // A: cuota nueva
  const nube={...copy(ini),_savedAt:3000,accounts:[{...ini.accounts[0],value:1320.75},ini.accounts[1]]}; // B: saldo
  const f=c.fusionarEstado3(base,local,nube,{});
  assert.equal(f.estado.accounts[0].value,1320.75,'el saldo de B no se pierde aunque A sea más nuevo');
  const plan=c.planSyncPull(local,nube,owner,'r1',false,true);
  assert.equal(plan.debts[0].monthly,150.40,'la deuda de A sigue por su propio sync');
  assert.equal(f.conflictos.length,0);
});

test('A borra una deuda que B no tocó: borrada (por el sync de Plan, que es el suyo)',()=>{
  const ini=cartera(),prev={...copy(ini),_historyOwner:owner};Object.assign(prev,c.planSyncPull(prev,copy(ini),owner,'r0',false));
  // Se borra como en la app (`planSyncDeleteDebt`), que deja la lápida versionada.
  const local={...c.planSyncDeleteDebt(prev,'d'),_savedAt:5000},nube={...copy(ini),_savedAt:3000};
  assert.equal(local.debts.length,0);
  const plan=c.planSyncPull(local,nube,owner,'r1',false,true);
  assert.equal(plan.debts.length,0);
  const f=c.fusionarEstado3(c.estadoSyncBase(ini),local,nube,{});
  assert.equal(f.estado.debts,local.debts,'la fusión general no toca las deudas');
});

test('A añade una cuenta y B otra: quedan las dos, sin duplicados',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  const local={...copy(ini),_savedAt:5000,accounts:[...ini.accounts,{id:'c3',name:'Revolut',ent:'revolut',value:75.5}]};
  const nube={...copy(ini),_savedAt:4000,accounts:[...ini.accounts,{id:'c4',name:'Efectivo',ent:'cash',value:40}]};
  const f=c.fusionarEstado3(base,local,nube,{});
  const ids=f.estado.accounts.map(a=>a.id);
  igual([...ids].sort(),['c1','c2','c3','c4']);
  assert.equal(new Set(ids).size,ids.length);
  const total=f.estado.accounts.reduce((s,a)=>s+a.value,0);
  assert.equal(Math.round(total*100),Math.round((1500.25+3200.10+75.5+40)*100),'ningún saldo contado dos veces');
});

test('A borra una inversión que B no tocó: borrada; B edita lo que A borró: se queda la edición y se apunta',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  let f=c.fusionarEstado3(base,{...copy(ini),_savedAt:5000,investments:[ini.investments[0]]},{...copy(ini),_savedAt:9000,accounts:[ini.accounts[0]]},{});
  igual(f.estado.investments.map(i=>i.id),['i1']);
  // Las dos cosas a la vez en la misma lista: B cambia i1 y A borra i2 (los dos tocaron `investments`).
  f=c.fusionarEstado3(base,{...copy(ini),_savedAt:5000,investments:[ini.investments[0]]},{...copy(ini),_savedAt:3000,investments:[{...ini.investments[0],value:2150},ini.investments[1]]},{});
  igual(f.estado.investments,[{...ini.investments[0],value:2150}]);
  assert.equal(f.conflictos.length,0);
  // Borrado contra edición: como Metas y las lápidas de deuda, la edición no se pierde.
  f=c.fusionarEstado3(base,{...copy(ini),_savedAt:9000,investments:[ini.investments[0]]},{...copy(ini),_savedAt:3000,investments:[ini.investments[0],{...ini.investments[1],qty:4,value:640}]},{});
  igual(f.estado.investments.map(i=>[i.id,i.qty]),[['i1',12.5],['i2',4]]);
  assert.equal(f.conflictos.length,1);
  assert.equal(f.conflictos[0].tipo,'borrado-contra-edicion');
  assert.equal(f.conflictos[0].id,'i2');
});

test('mismo campo en los dos: gana el `_savedAt` mayor y sale en conflictos',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  const local={...copy(ini),_savedAt:5000,accounts:[{...ini.accounts[0],value:1400},ini.accounts[1]],budget:950};
  const nube={...copy(ini),_savedAt:4000,accounts:[{...ini.accounts[0],value:1450},ini.accounts[1]],budget:1000};
  let f=c.fusionarEstado3(base,local,nube,{});
  assert.equal(f.estado.accounts[0].value,1400);assert.equal(f.estado.budget,950);
  igual(f.conflictos.map(x=>[x.clave,String(x.id),x.gana]).sort(),[['accounts','c1','local'],['budget','undefined','local']].sort());
  f=c.fusionarEstado3(base,{...local,_savedAt:3000},nube,{});
  assert.equal(f.estado.accounts[0].value,1450);assert.equal(f.estado.budget,1000);
  assert.ok(f.conflictos.every(x=>x.gana==='nube'));
  // `opts.localNewer` manda igual que en syncFromCloud.
  f=c.fusionarEstado3(base,local,nube,{localNewer:false});
  assert.equal(f.estado.accounts[0].value,1450);
});

test('reloj de A adelantado un día NO pisa una clave que A no tocó',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  const local={...copy(ini),_savedAt:Date.now()+DIA,budget:700};                       // A solo toca el presupuesto
  const nube={...copy(ini),_savedAt:Date.now(),accounts:[{...ini.accounts[0],value:980.4},ini.accounts[1]],investments:[ini.investments[0]]};
  assert.equal(hoy(local,nube,true).accounts[0].value,1500.25,'hoy: el reloj adelantado pisaba el saldo');
  const f=c.fusionarEstado3(base,local,nube,{});
  assert.equal(f.estado.accounts[0].value,980.4);
  igual(f.estado.investments.map(i=>i.id),['i1']);
  assert.equal(f.estado.budget,700);
  assert.equal(f.conflictos.length,0);
});

test('sin base fiable: exactamente lo de hoy (gana entero por `_savedAt`)',()=>{
  const ini=cartera();
  const local={...copy(ini),_savedAt:5000,budget:700,soloLocal:1},nube={...copy(ini),_savedAt:4000,accounts:[ini.accounts[1]],soloNube:2};
  [null,undefined,'x',[],0].forEach(function(base){
    igual(c.fusionarEstado3(base,local,nube,{}).estado,hoy(local,nube,true));
    igual(c.fusionarEstado3(base,{...local,_savedAt:3000},nube,{}).estado,hoy({...local,_savedAt:3000},nube,false));
    assert.equal(c.fusionarEstado3(base,local,nube,{}).conflictos.length,0);
  });
  // Una migración a medias en un lado (otro `_dataVer`) tampoco se mezcla: no se inventa coherencia.
  const f=c.fusionarEstado3(c.estadoSyncBase(ini),{...local,_dataVer:7},nube,{});
  igual(f.estado,hoy({...local,_dataVer:7},nube,true));
});

test('idempotente: un solo móvil intacto, local igual a la base da la nube, dos pasadas lo mismo',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  const local={...copy(ini),_savedAt:5000,accounts:[{...ini.accounts[0],value:1.01},ini.accounts[1],{id:'c9',name:'N',value:9}],settings:{...ini.settings,theme:'light'}};
  const solo=c.fusionarEstado3(base,local,{...copy(ini),_savedAt:1000},{});
  igual(solo.estado,local);
  Object.keys(local).forEach(k=>assert.equal(solo.estado[k],local[k],'misma referencia en '+k));
  const nube={...copy(ini),_savedAt:4000,accounts:[ini.accounts[0],{...ini.accounts[1],value:3300}],budget:1100};
  const quieto=c.fusionarEstado3(base,{...copy(ini),_savedAt:500},nube,{});
  ['accounts','budget','investments','settings'].forEach(k=>igual(quieto.estado[k],nube[k]));
  const once=c.fusionarEstado3(base,local,nube,{}),twice=c.fusionarEstado3(base,once.estado,nube,{});
  igual(twice.estado,once.estado);
  igual(once.estado.accounts.map(a=>[a.id,a.value]),[['c1',1.01],['c2',3300],['c9',9]]);
});

test('claves con sincronización propia: salen como hoy y las rehace su propio camino',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  const extra={expenses:[{id:'e1',amount:5}],bankTx:[{id:'t'}],goals:[{id:'g1',saved:400}],debts:[],fixed:[],deleted:['k'],gemelos:[{avisoId:'a'}],
    accountBalanceHistory:{c1:[1]},_goalSync:{owner},_planSync:{owner},reservaLog:[{id:'r'}],ahorroMes:50,reciboBorrado:{f:{d:1}},reciboNo:['x']};
  const local={...copy(ini),...copy(extra),_savedAt:5000,budget:1};
  const nube={...copy(ini),_savedAt:4000,accounts:[ini.accounts[0]],settings:{...ini.settings,theme:'light',reservaRules:[{id:'rr'}],profile:{handle:'otro'}}};
  const f=c.fusionarEstado3(base,local,nube,{});
  Object.keys(extra).forEach(k=>assert.equal(f.estado[k],local[k],k));
  assert.equal(f.estado.settings.theme,'light');
  igual(f.estado.settings.profile,{handle:'familia'},'el perfil sigue al que gana entero, como hoy');
  assert.ok(!f.claves.includes('debts')&&!f.claves.includes('expenses')&&f.claves.includes('accounts'));
  const g=c.fusionarEstado3(base,{...local,_savedAt:3000},nube,{});
  Object.keys(extra).forEach(k=>assert.equal(g.estado[k],hoy({...local,_savedAt:3000},nube,false)[k],k));
});

test('ajustes una clave más abajo, y la marca de migración va con sus cuentas',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  let f=c.fusionarEstado3(base,{...copy(ini),_savedAt:5000,settings:{...ini.settings,lang:'en'}},{...copy(ini),_savedAt:4000,settings:{...ini.settings,theme:'light'}},{});
  assert.equal(f.estado.settings.lang,'en');assert.equal(f.estado.settings.theme,'light');
  // Cuentas migradas en un lado y sin migrar en el otro: el grupo entero, del más nuevo, y se avisa.
  const local={...copy(ini),_savedAt:5000,accounts:[{...ini.accounts[0],value:1000}]};
  const nube={...copy(ini),_savedAt:4000,accounts:[ini.accounts[0],{...ini.accounts[1],value:10}]};
  delete nube._netoUnaCuenta;
  f=c.fusionarEstado3(base,local,nube,{});
  igual(f.estado.accounts,local.accounts);assert.equal(f.estado._netoUnaCuenta,true);
  assert.equal(f.conflictos.length,1);assert.equal(f.conflictos[0].clave,'accounts');
});

test('la base se refresca al subir y es de un solo titular',()=>{
  const ini=cartera(),sent=c.slimForCloud(ini);
  const prev={...ini,_stateSync:{owner,revision:'r1',base:{}}};
  const ok=c.estadoSyncAck(prev,owner,sent,'r1','r2');
  assert.equal(ok._stateSync.revision,'r2');igual(ok._stateSync.base,c.estadoSyncBase(sent));
  assert.equal(c.estadoSyncAck(prev,owner,sent,'r0','r2'),prev,'un ACK de otra revisión no mueve la base');
  assert.equal(c.estadoSyncAck(prev,'otro',sent,'r1','r2'),prev,'ni el de otro titular');
});

// Fallos que cazó la verificación independiente (03/12/2026), con dinero de por medio.
test('un id número en un lado y texto en el otro es el MISMO elemento: no duplica',()=>{
  const ini=cartera();ini.accounts=[{id:1,name:'Nómina',value:100}];
  const base=c.estadoSyncBase(ini);
  const local={...copy(ini),_savedAt:5000,accounts:[{id:1,name:'Nómina',value:120}]};
  const nube={...copy(ini),_savedAt:3000,accounts:[{id:'1',name:'Nómina',value:100}]};
  const f=c.fusionarEstado3(base,local,nube,{});
  assert.equal(f.estado.accounts.length,1,'una sola cuenta');
  assert.equal(f.estado.accounts[0].value,120,'la edición de local se queda');
  const g=c.fusionarEstado3(base,{...local,_savedAt:3000},{...nube,_savedAt:5000},{});
  assert.equal(g.estado.accounts.length,1);assert.equal(g.estado.accounts[0].value,120,'aunque la nube sea más nueva');
});

test('una base vacía {} es «sin base»: no resucita bajas',()=>{
  const ini=cartera();
  const local={...copy(ini),_savedAt:5000,accounts:[ini.accounts[0]]};   // local dio de baja c2
  const nube={...copy(ini),_savedAt:3000};
  const f=c.fusionarEstado3({},local,nube,{});
  igual(f.estado.accounts,local.accounts,'gana entero el más nuevo, como sin base');
  assert.equal(f.claves.length,0);
});

test('una lista ausente en local no borra la de la nube',()=>{
  const ini=cartera(),base=c.estadoSyncBase(ini);
  const local={...copy(ini),_savedAt:5000};delete local.accounts;delete local.assets;
  const nube={...copy(ini),_savedAt:3000};
  const f=c.fusionarEstado3(base,local,nube,{});
  igual(f.estado.accounts,nube.accounts,'las cuentas de la nube siguen');
  igual(f.estado.assets,nube.assets);
  const g=c.fusionarEstado3(base,nube,{...local,_savedAt:1000},{});
  igual(g.estado.accounts,nube.accounts,'y al revés tampoco');
});
