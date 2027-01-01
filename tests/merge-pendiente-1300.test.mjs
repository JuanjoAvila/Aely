import fs from 'node:fs';
import assert from 'node:assert/strict';
import {loadPureLogic} from '../scripts/load-pure-logic.mjs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
let src=JSON.parse(read('src/build-order.json')).map(f=>read('src/modules/'+f)).join('\n');
if(process.argv.includes('--mutante')){const a='preferBookedExpenses((prevList||[]).concat(incoming||[]),delSet,(prevList||[]).length)';assert.ok(src.includes(a));src=src.replace(a,'preferBookedExpenses((prevList||[]).concat(incoming||[]),delSet)');}
const c=loadPureLogic(read('src/shell.html').replace('<!--MC_APP_SCRIPT-->',()=>src));
const clone=x=>JSON.parse(JSON.stringify(x));
const p={id:'11111111-1111-4111-8111-111111111111',source:'ob',ent:'caixabank',obAcc:'SYN-CUENTA-A',extId:'syn-ref-1300',date:'2026-10-14T12:00:00Z',merchant:'Compra sintetica',obName:'Compra sintetica',category:'otros',amount:17.43,obPending:true,note:'nota sintetica',noteEdited:true};
const book={...p,id:'22222222-2222-4222-8222-222222222222',date:'2026-10-15T12:00:00Z',obPending:undefined,note:undefined,noteEdited:undefined};
let ok=0,bad=0;
function test(name,fn){try{fn();console.log('PASS',name);ok++}catch(e){console.error('FAIL',name,e.message);bad++}}
const merge=(a,b,del)=>c.mergeExpenses(a,b,del).list;
for(const delta of [-2,1,7])test('pending local + BOOK otra fecha '+delta,()=>{
 const b={...book,date:new Date(Date.parse(p.date)+delta*864e5).toISOString()};
 const before=clone([p,b]),rows=merge([p],[b]);
 assert.equal(rows.length,1);assert.equal(rows[0].id,p.id);assert.equal(rows[0].date,p.date);assert.equal(rows[0].amount,p.amount);
 assert.equal(rows[0].note,p.note);assert.equal(!!rows[0].obPending,false);assert.deepEqual(clone([p,b]),before);
 assert.deepEqual(clone(merge(rows,[p,b])),clone(rows),'pull repetido no vuelve a pendiente');
});
test('dos filas de otra fecha traídas juntas conservan frontera FIN15',()=>{const r=merge([],[p,book]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('BOOK solo local no acredita nueva lectura entrante',()=>{const r=merge([p,book],[]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('BOOK viejo rival local bloquea promoción por fecha',()=>{const r=merge([p,{...book,id:'abcdefab-cdef-4abc-8def-abcdefabcdef',date:'2026-10-16T12:00:00Z'}],[book]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('BOOK primero no se degrada',()=>{const r=merge([book],[p]);assert.equal(r.length,1);assert.equal(r[0].id,book.id);assert.equal(!!r[0].obPending,false)});
test('mismo dia previo sigue',()=>{const r=merge([p],[{...book,date:p.date}]);assert.equal(!!r[0].obPending,false);assert.equal(r[0].id,p.id)});
for(const [name,patch] of [
 ['cuenta ausente',{obAcc:undefined}],['cuenta distinta',{obAcc:'SYN-CUENTA-B'}],['banco distinto',{ent:'bbva'}],['referencia distinta',{extId:'other-ref'}],['importe distinto',{amount:19.58}],['comercio distinto',{merchant:'Otra tienda',obName:'Otra tienda'}],['categoria distinta',{category:'restaurantes'}],['pendiente',{obPending:true}],['estado PDNG legado',{status:'PDNG'}],['duplicado dudoso',{possibleDup:true}],['fecha muy alejada',{date:'2026-11-15T12:00:00Z'}]
])test('no promover '+name,()=>{const r=merge([p],[{...book,...patch}]);const local=r.find(x=>x.id===p.id);assert.ok(local);assert.equal(local.obPending,true)});
test('ambiguo 2 BOOK dias diferentes',()=>{const r=merge([p],[book,{...book,id:'abcdefab-cdef-4abc-8def-abcdefabcdef',date:'2026-10-16T12:00:00Z'}]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('sin cuenta en ambos: no probar un cargo distinto',()=>{const r=merge([{...p,obAcc:undefined}],[{...book,obAcc:undefined}]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('BOOK retirado no prueba nada',()=>{const del={[c.expenseDeletionKey(book)]:1};assert.equal(c.expenseIsTombstoned(book,del),true);assert.equal(merge([p],[book],del).find(x=>x.id===p.id).obPending,true)});
test('legacy PDNG sin prueba no se maquilla',()=>{const legacy={...p,obPending:undefined,status:'PDNG'};const r=merge([legacy],[{...book,obAcc:undefined}]);assert.equal(r.find(x=>x.id===p.id).status,'PDNG')});
test('dos BOOK rivales con mismo ambito y ref aunque cambie comercio',()=>{const r=merge([p],[book,{...book,id:'abcdefab-cdef-4abc-8def-abcdefabcdef',merchant:'Otra tienda',obName:'Otra tienda'}]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('BOOK dudoso rival impide promover por otra fecha',()=>{const r=merge([p],[book,{...book,id:'abcdefab-cdef-4abc-8def-abcdefabcdef',possibleDup:true}]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('otra cuenta con ref reutilizada no impide la identidad exacta',()=>{const r=merge([p],[book,{...book,id:'abcdefab-cdef-4abc-8def-abcdefabcdef',obAcc:'SYN-CUENTA-B'}]);assert.equal(r.find(x=>x.id===p.id).obPending,undefined);assert.equal(r.length,2)});
test('fecha invalida no acredita cruce',()=>{const r=merge([p],[{...book,date:'2026-13-15T12:00:00Z'}]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('fecha de calendario imposible no acredita cruce',()=>{const q={...p,date:'2026-02-28T12:00:00Z'},b={...book,date:'2026-02-30T12:00:00Z'};assert.equal(merge([q],[b]).find(x=>x.id===p.id).obPending,true)});
test('legado PDNG no acredita BOOK en el mismo dia',()=>{const r=merge([p],[{...book,date:p.date,status:'PDNG'}]);assert.equal(r.find(x=>x.id===p.id).obPending,true)});
test('tombstone local no cambia estado',()=>{const del={[c.expenseDeletionKey(p)]:1};assert.equal(merge([p],[book],del).find(x=>x.id===p.id).obPending,true)});
test('abono negativo igual conserva signo e identidad',()=>{const a={...p,amount:-17.43},b={...book,amount:-17.43},r=merge([a],[b]);assert.equal(r[0].amount,-17.43);assert.equal(r[0].obPending,undefined);assert.equal(r.length,1)});

console.log(ok+' OK, '+bad+' NO');process.exitCode=bad?1:0;
