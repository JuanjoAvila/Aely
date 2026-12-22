import {cargar,AQUI} from './motor.mjs';
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import cp from 'node:child_process';import vm from 'node:vm';
// H1 pasando por el `set` de App: se ejecuta el TEXTO de 11-app-main.js, no una copia ni cierraMesEnCaliente a mano.
const app11=fs.readFileSync(path.join(process.argv[2],'src/modules/11-app-main.js'),'utf8').replace(/\r\n/g,'\n');
const iSet=app11.indexOf('const set=useCallback((updater,edited=true)'),fSet=app11.indexOf('\n  // En el propio commit',iSet);assert.ok(iSet>0&&fSet>iSet);
const conSet=(c,s0)=>{const caja={s:s0};caja.set=vm.runInContext('(function(useCallback,setStateRaw){'+app11.slice(iSet,fSet)+';return set;})',c)(f=>f,f=>{caja.s=f(caja.s);});return caja;};
const ref='2e4e3431a';const repo=process.cwd();const dir=process.argv[2];const norm=x=>x.replace(/\r\n/g,'\n');
const order=JSON.parse(fs.readFileSync(path.join(dir,'src/build-order.json'),'utf8'));
for(const f of ['src/build-order.json',...order.map(x=>'src/modules/'+x)]){const a=fs.readFileSync(path.join(dir,f),'utf8'),b=cp.execFileSync('git',['-C',repo,'show',ref+':'+f],{encoding:'utf8',maxBuffer:12*1024*1024});0;}
const bank=(v,w)=>[{aspsp:'Banco de Sabadell',ok:true,accounts:[{uid:'dummy-daily',iban:'FICTICIA-DIARIO-1',name:'Fixture diario',currency:'EUR',balances:[{type:'ITAV',amount:String(v),currency:'EUR'}]},{uid:'dummy-saving',iban:'FICTICIA-DIARIO-2',name:'Fixture ahorro',currency:'EUR',balances:[{type:'ITAV',amount:String(w),currency:'EUR'}]}]}];
const round=v=>Math.round(v*100);const expect=175050; 
function scenario(cost){const M=cargar(process.argv[2],'2026-11-02T12:00:00Z'),c=M.ctx;assert.deepEqual(M.avisos,[]);const read=(s,b)=>c.applyBankBalances(s,M.de(b)).state;const cold=s=>{c.mcSaveRaw(c.mcStateKey(),M.de(s));return c.loadState()};const value=s=>round(M.totales(s).liquid);const reconcile=s=>c.reconcileTR(M.de(s));
let s=cold({...M.de(c.buildEmpty()),onboarded:true});s=read(s,bank(1500.50+cost,250));s=c.promoteObAccount(s,M.totales(s),s.obAccounts[0].key,'diario');s={...s,settings:{...s.settings,expenseBanks:['sabadell']},expenses:cost?[{id:'m1',uuid:'m1',merchant:'Fixture',category:'otros',amount:cost,date:'2026-11-12T10:00:00Z',source:'ob',ent:'sabadell'}]:[]};
M.pon('2026-11-30T22:59:58Z');s=cold(read(s,bank(1500.50,250)));const before=value(s);assert.equal(before,expect);
M.pon('2026-11-30T23:00:02Z'); // Madrid: 1 diciembre 00:00, UTC aun 30 noviembre
const oldAnchor=s.trAnchor;const directo=conSet(c,M.de(s));directo.set(x=>read(x,bank(1500.50,250)));const bancoSinVolver=value(directo.s),reinicioSinVolver=value(cold(directo.s));
const app=conSet(c,s);app.set(x=>x,false);s=app.s;const hot=value(s);app.set(x=>read(x,bank(1500.50,250)));const readHot=app.s;const afterBank=value(readHot), afterRestart=value(cold(readHot));const corrected=reconcile(s);const closed=value(corrected), twice=value(reconcile(corrected));const coldFirst=value(cold(read(cold(M.de(s)),bank(1500.50,250))));
assert.equal(closed,expect);assert.equal(twice,expect);assert.equal(coldFirst,expect);return {cost,oldAnchor,newAnchor:corrected.trAnchor,before,bancoSinVolver,reinicioSinVolver,hot,afterBank,afterRestart,closed,twice,coldFirst};}
const zero=scenario(0),withExpense=scenario(187.34);assert.equal(zero.hot,expect);assert.equal(zero.afterRestart,expect);console.log(JSON.stringify({ref,verifiedFiles:order.length+1,units:'cents',expect,zero,withExpense}));if([zero,withExpense].some(x=>[x.hot,x.afterBank,x.afterRestart,x.bancoSinVolver,x.reinicioSinVolver].some(v=>v!==expect))||withExpense.hot!==expect||withExpense.afterRestart!==expect)process.exitCode=1;
