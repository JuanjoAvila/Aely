/* INVARIANTE DE LA CARTERA COMPARTIDA (verif-p2d 3.ª, 04/12/2026; docs/ios/CARTERA-COMPARTIDA.md §10).
   La base apartada de la invitada nacía marcada como de X; una edición antes de la primera bajada le
   sellaba `_savedAt`, ganaba a la fila de X y la dejaba VACÍA. Ahora la base lleva `_sinBase` hasta
   adoptar la fila de X: no sube, no gana, y lo apuntado en ese rato va ENCIMA de la fila de X. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {extractPureLogicSource,createLogicSandbox} from '../scripts/load-pure-logic.mjs';

const SRC=extractPureLogicSource(fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8'));
const APP=fs.readFileSync(new URL('../src/modules/11-app-main.js',import.meta.url),'utf8');
const X='33333333-3333-4333-8333-333333333333',YO='22222222-2222-4222-8222-222222222222';
const mem=new Map();
const c=createLogicSandbox({localStorage:{getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>{mem.set(k,String(v));},removeItem:k=>{mem.delete(k);}}});
vm.createContext(c);vm.runInContext(SRC,c);
const run=(code,args)=>{c.__a=args;return vm.runInContext(code,c);};
const json=v=>JSON.parse(JSON.stringify(v));

function filaDeX(){
  const s=json(run('buildEmpty()'));
  return Object.assign(s,{_historyOwner:X,_savedAt:Date.now()-86400000,budget:1717,monthStartNet:2828,
    accounts:[{id:'dex',ent:'sabadell',name:'DeXTitular',value:5000}],oneoffs:[{id:'ox',name:'PUNTUAL-DE-X',amount:99}]});
}
function apartada(){
  const mia=Object.assign(json(run('buildEmpty()')),{_historyOwner:YO,_savedAt:Date.now()-3000,accounts:[{id:'mia',ent:'efectivo',name:'MiaInvitada',value:123}],budget:4321});
  return json(run('mcApartarLocal(__a[0],__a[1],__a[2])',[mia,YO,X]));
}

test('la base apartada lleva la marca de que NO salió de la fila de X',()=>{
  const b=apartada();
  assert.equal(b._historyOwner,X);
  assert.equal(run('mcSinBase(__a[0],__a[1])',[b,X]),true);
  assert.equal(run('slimForCloud(__a[0])._sinBase',[b]),undefined,'la marca no viaja a la nube');
});

test('editar la base apartada (sello de _savedAt) no la convierte en base de X',()=>{
  const b=apartada(),editada=json(run('planSyncEditState(__a[0],Date.now())',[b]));
  assert.ok(editada._savedAt>filaDeX()._savedAt);
  assert.equal(run('mcSinBase(__a[0],__a[1])',[editada,X]),true);
});

const variantes=[
  ['una cuenta nueva',b=>Object.assign(b,{accounts:[{id:'nueva',ent:'efectivo',name:'CuentaApuntada',value:40}]}),
    r=>{assert.deepEqual(r.accounts.map(a=>a.name).sort(),['CuentaApuntada','DeXTitular']);assert.equal(r.budget,1717);}],
  ['el presupuesto (X ya tenía uno: gana el de X)',b=>Object.assign(b,{budget:500}),r=>{assert.equal(r.budget,1717);assert.deepEqual(r.accounts.map(a=>a.name),['DeXTitular']);}],
  ['el presupuesto (X no tenía: queda el suyo)',b=>Object.assign(b,{budget:500}),r=>assert.equal(r.budget,500),n=>Object.assign(n,{budget:0})],
  ['un puntual nuevo',b=>Object.assign(b,{oneoffs:[{id:'o-nuevo',name:'PuntualApuntado',amount:5}]}),
    r=>assert.deepEqual(r.oneoffs.map(o=>o.name).sort(),['PUNTUAL-DE-X','PuntualApuntado'])],
  ['nada (solo el sello de la edición)',b=>b,r=>{assert.deepEqual(r.accounts.map(a=>a.name),['DeXTitular']);assert.equal(r.budget,1717);assert.equal(r.monthStartNet,2828);}],
];
for(const [n,editar,mira,nube] of variantes) test('lo apuntado antes de la primera bajada va ENCIMA de la fila de X: '+n,()=>{
  const nx=filaDeX();if(nube)nube(nx);
  const prev=editar(json(run('planSyncEditState(__a[0],Date.now())',[apartada()])));
  const f=run('mcEncimaDeDatos(__a[0],__a[1],__a[2])',[prev,nx,X]);
  // El estado de partida en la mezcla es el de la nube (la base apartada no gana): lo de X entero.
  const r=Object.assign({},prev,nx);
  if(f) f.claves.forEach(k=>{if(Object.prototype.hasOwnProperty.call(f.estado,k))r[k]=f.estado[k];else delete r[k];});
  mira(json(r));
  assert.equal(r.monthStartNet,nx.monthStartNet,'lo de X que ella no tocó sigue');
  assert.ok(!JSON.stringify(r).includes('MiaInvitada'),'nada de su cartera propia');
});

test('syncFromCloud y pushAppState aplican el invariante',()=>{
  assert.match(APP,/const sinBase=mcSinBase\(prev,du\);\s*const localNewer=!freshLogin && localDeDu && !sinBase/,'la base sin origen en X no gana la mezcla');
  assert.match(APP,/const encima=sinBase\?mcEncimaDeDatos\(prev,cloudState,du\)/,'lo apuntado va encima de la fila de X');
  assert.match(APP,/delete baseObj\._sinBase;/,'solo la adopción quita la marca');
  assert.match(APP,/if\(mcSinBase\(snapshot,cloud\.datosUid\?cloud\.datosUid\(sessionRef\.current\):u\)\)return Promise\.resolve\(null\);/,'no se sube a X una base que no salió de X');
  assert.match(APP,/mcLocalEsDeDatos\(local,u,du\)&&!mcSinBase\(local,du\)/,'el rescate tampoco');
});

/* COMPORTAMIENTO del bloque REAL de `syncFromCloud` (verif-p2d 6.ª, m1): quitar `!sinBase` de `localNewer`
   dejaba los e2e en verde y solo lo cazaba la regex de arriba. Aquí corre el bloque construido (desde
   `const localDeDu=` hasta que se quita la marca) con los helpers reales: la base apartada y editada, con
   el `_savedAt` más nuevo que la fila de X, no puede ganar la mezcla ni dejar la fila de X vacía. */
const HTML=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const BLOQUE=HTML.match(/const localDeDu=[\s\S]*?delete baseObj\._sinBase;/);
const mezcla=(prev,nube)=>{
  c.__a=[prev,nube,X];
  return json(vm.runInContext('(function(prev,cloudCruda,du){const cloudState=goalNubeLee(cloudCruda).data,freshLogin=false,opts={},u='+JSON.stringify(YO)+
    ',cloudPack={updated_at:new Date().toISOString()},cloudMergeKey={current:"__m"},read={};'+BLOQUE[0]+'\nreturn baseObj;})(__a[0],__a[1],__a[2])',c));
};
test('bloque real: la base apartada no gana a la fila de X aunque su sello sea más nuevo',()=>{
  assert.ok(BLOQUE,'no se encuentra el bloque de mezcla de syncFromCloud en public/index.html');
  const nx=filaDeX(),prev=json(run('planSyncEditState(__a[0],Date.now())',[apartada()]));
  assert.ok(prev._savedAt>nx._savedAt);
  const r=mezcla(prev,nx);
  assert.deepEqual(r.accounts.map(a=>a.name),['DeXTitular'],'las cuentas de X siguen');
  assert.equal(r.budget,1717);assert.equal(r.monthStartNet,2828);
  assert.deepEqual(r.oneoffs.map(o=>o.name),['PUNTUAL-DE-X']);
  assert.equal(r._sinBase,undefined,'adoptada la fila de X, la marca se quita');
});
test('bloque real: lo apuntado en ese rato va encima de la fila de X, sin vaciarla',()=>{
  const nx=filaDeX(),prev=Object.assign(json(run('planSyncEditState(__a[0],Date.now())',[apartada()])),
    {oneoffs:[{id:'o-nuevo',name:'PuntualApuntado',amount:5}]});
  const r=mezcla(prev,nx);
  assert.deepEqual(r.oneoffs.map(o=>o.name).sort(),['PUNTUAL-DE-X','PuntualApuntado']);
  assert.deepEqual(r.accounts.map(a=>a.name),['DeXTitular']);
  assert.equal(r.monthStartNet,2828);
  assert.ok(!JSON.stringify(r).includes('MiaInvitada'),'nada de su cartera propia');
});
test('bloque real: lo que va con las cuentas de X (marca de la 238, libro de Round up) es lo de X',()=>{
  const nx=Object.assign(filaDeX(),{_netoUnaCuenta:true,trRecompensas:{'aviso-de-x':1}});
  const prev=json(run('planSyncEditState(__a[0],Date.now())',[apartada()]));
  delete prev._netoUnaCuenta;delete prev.trRecompensas;
  const r=mezcla(prev,nx);
  assert.equal(r._netoUnaCuenta,true,'sin la marca de X, seedFlows migraría otra vez las cuentas de X');
  assert.deepEqual(r.trRecompensas,{'aviso-de-x':1},'sin el libro de X, los avisos ya sumados se volverían a sumar');
});
test('bloque real: lo que la fusión a tres vías deja fuera (ahorroMes) también es lo de X',()=>{
  const nx=Object.assign(filaDeX(),{ahorroMes:{'2026-12':321}});
  const prev=json(run('planSyncEditState(__a[0],Date.now())',[apartada()]));delete prev.ahorroMes;
  assert.deepEqual(mezcla(prev,nx).ahorroMes,{'2026-12':321},'la base apartada no se queda con lo de X');
});
test('bloque real: fila de X de otra versión de datos (sin fusión posible): sigue entera',()=>{
  const nx=Object.assign(filaDeX(),{_dataVer:5});
  const prev=json(run('planSyncEditState(__a[0],Date.now())',[apartada()]));
  const r=mezcla(prev,nx);
  assert.deepEqual(r.accounts.map(a=>a.name),['DeXTitular']);
  assert.equal(r.budget,1717);assert.equal(r.monthStartNet,2828);
});
