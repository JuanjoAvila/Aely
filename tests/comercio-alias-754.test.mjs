// #754-6 paso 4: el comercio que llega como código («1801086») se renombra desde la ficha y el
// nombre se recuerda POR CÓDIGO en `state.merchantAlias` (viaja con el estado como `catRules`).
// La fila conserva `merchant` = código: es parte de la clave de borrados/lápidas y del casado
// TR+Wallet, así que el alias solo cambia lo que se ve, en los pagos pasados y en los siguientes.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInContext} from 'node:vm';
import {environment,section,plain,owner,uuid,cents} from './helpers/fin19-r4-fixture.mjs';
const root=new URL('../',import.meta.url),read=p=>fs.readFileSync(new URL(p,root),'utf8');
const script=JSON.parse(read('src/build-order.json')).map(p=>read('src/modules/'+p)).map(s=>s.endsWith('\n')?s:s+'\n').join('');
const parts=read('src/shell.html').split('<!--MC_APP_SCRIPT-->');
const html=parts[0]+script.trimEnd()+parts[1];
const callback=section(html,'  const saveEdit=function(orig, extra){','  const todayKey=');
const wire=(n,extra={})=>({id:uuid(n),user_id:owner,fecha:new Date(Date.parse('2026-10-19T10:00:00.000Z')+n*86400000).toISOString(),importe:4.5,comercio:'1801086',cat:'otros',source:'macrodroid',...extra});
function setup(mode,rows){
 const env=environment(html,rows),edits=[],toasts=[];
 env.edits=edits;env.toasts=toasts;
 env.save=async(id,extra)=>{
  const f=runInContext('(function(api,mode,editExp){const state=api.stateRef.current,set=api.set,cloud=Object.assign({},api.cloud,{enabled:()=>mode!=="offline"}),mcSandbox=()=>false,mcSandboxTransition=()=>false,editCola={current:{pend:[]}},renameSequence={current:0},retryRenames=()=>{throw Error("unexpected rename retry");},separarGemelo=()=>{throw Error("unexpected twin split");},setEditExp=e=>api.edits.push(e),showToast=t=>api.toasts.push(t),subeEdicionesDeGasto=()=>{throw Error("unexpected cloud edit");};'+callback+'return saveEdit;})',env.c);
  const orig=env.stateRef.current.expenses.find(e=>e.id===id);assert.ok(orig);
  const shown=env.c.comercioVisto(orig,env.stateRef.current.merchantAlias);
  f(env,mode,{id,merchant:shown,amount:String(Math.abs(orig.amount)),income:orig.amount<0,date:String(orig.date).slice(0,10)})(orig,extra);
 };
 env.shown=()=>plain(env.stateRef.current.expenses.map(e=>env.c.comercioVisto(e,env.stateRef.current.merchantAlias)));
 return env;
}

test('código de comercio: solo filas no manuales con merchant numérico',()=>{
 const env=environment(html,[]),c=env.c;
 assert.equal(c.comercioCodigo({merchant:'1801086',source:'macrodroid'}),'1801086');
 assert.equal(c.comercioCodigo({merchant:' 1801086 ',source:'ob:trade_republic#x'}),'1801086');
 assert.equal(c.comercioCodigo({merchant:'Mercadona',source:'macrodroid'}),'');
 assert.equal(c.comercioCodigo({merchant:'12',source:'macrodroid'}),'');
 assert.equal(c.comercioCodigo({merchant:'1801086',source:'manual'}),'');
 assert.equal(c.comercioVisto({merchant:'1801086',source:'macrodroid'},{'1801086':'Bar Pepe'}),'Bar Pepe');
 assert.equal(c.comercioVisto({merchant:'1801086',source:'macrodroid'},{}),'1801086');
 assert.equal(c.comercioVisto({merchant:'1801086',source:'manual'},{'1801086':'Bar Pepe'}),'1801086');
});

for(const mode of ['offline','online'])test('renombrar 1801086 desde la ficha guarda el alias y no toca la fila '+mode,async()=>{
 const env=setup(mode,[wire(1),wire(2)]);
 const before=plain(env.stateRef.current.expenses),deleted=plain(env.stateRef.current.deleted);
 await env.save(uuid(1),{merchant:'Bar Pepe'});
 const s=env.stateRef.current;
 assert.deepEqual(plain(s.merchantAlias),{'1801086':'Bar Pepe'});
 assert.deepEqual(plain(s.expenses),before,'la fila conserva el código (clave de lápidas y casado TR+Wallet)');
 assert.deepEqual(plain(s.deleted),deleted,'sin lápidas nuevas');
 assert.equal(cents(s.expenses),900);
 assert.deepEqual(env.shown(),['Bar Pepe','Bar Pepe'],'también el pago pasado con ese código');
 assert.equal(env.edits.at(-1).merchant,'Bar Pepe','la ficha enseña el nombre nuevo');
 // Recargar y un pull no lo pierden; el pago siguiente con ese código nace con el nombre.
 env.persist();assert.deepEqual(plain(env.stateRef.current.merchantAlias),{'1801086':'Bar Pepe'});
 env.remote.push(wire(3));await env.pull();
 assert.equal(env.stateRef.current.expenses.length,3);
 assert.deepEqual(env.shown(),['Bar Pepe','Bar Pepe','Bar Pepe']);
 assert.equal(env.writes.length,0,'nada se reescribe en la tabla de gastos');
 // Volver a ponerle el código lo olvida.
 await env.save(uuid(2),{merchant:'1801086'});
 assert.deepEqual(plain(env.stateRef.current.merchantAlias),{});
 assert.deepEqual(env.shown(),['1801086','1801086','1801086']);
});

test('la lista, el grupo gris, la búsqueda y el borrado enseñan el alias',()=>{
 const movRow=section(html,'const MovRow=React.memo(function MovRow(','  const note=expenseNote(e);');
 assert.match(movRow,/shownName=pendingName\?e\.renamePending\.merchant:\(alias\|\|e\.merchant\)/);
 assert.match(section(html,'React.createElement(MovRow,{','reordenable:'),/alias:comercioCodigo\(g\.e\)\?comercioVisto\(g\.e,state\.merchantAlias\)/);
 assert.match(section(html,'function GastosGris(','const MovRow=React.memo'),/comercioVisto\(/);
 assert.match(section(html,'      if(needle){','        if(!hay) continue;'),/comercioVisto\(/);
 assert.match(section(html,'  const doDel=function(){','  const lockedToast='),/comercioVisto\(/);
 assert.match(section(html,'  const editDe=function(e){','  const openDetail='),/comercioVisto\(/);
});
