import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import {cargarMotor,base,mov,AHORA} from "./helpers/plan-reparto-fixture.mjs";
const flags=new Set(process.argv.slice(2)), clean=x=>JSON.parse(JSON.stringify(x));
const readSrc=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const when=Date.parse('2026-12-30T09:00:00+01:00');
const now=Date.parse('2026-12-30T10:00:00+01:00');
const make=(mut,mod,t)=>{ if(mut)mut.modulo=mod;return cargarMotor(mut,t); };
const fixedClock=(c,t)=>{c.Date=class extends Date{constructor(...a){super(...(a.length?a:[t]));}static now(){return t;}};};
const mutate=(s,a,b)=>{assert.equal(s.split(a).length,2,"ancla mutante cambia una vez");return s.replace(a,b)};
function totals(c,s,day){const app=readSrc('src/modules/11-app-main.js'),a=app.indexOf('const totals=useMemo(()=>{'),b=app.indexOf('\n\n  const budgetMonth=',a);assert.ok(a>=0&&b>a);return vm.runInNewContext('(function(state,calendarDay){'+app.slice(a,b)+';return totals;})',c)(s,day);}
const synthIban='ES00SINTETICA405';
function state(){return {_dataVer:6,_dynBalAnchored:true,_netoUnaCuenta:true,trAnchor:'2026-12',cierreSinDiaria:'2026-12',fixed:[],bankTx:[],expenses:[],oneoffs:[],flows:[],deleted:[],investments:[],assets:[],aportaciones:[],obAccounts:[],debts:[],goals:[],history:[],settings:{expenseBanks:['trade_republic','bbva']},accounts:[{id:'a',ent:'trade_republic',role:'ambos',spendFrom:true,value:0,inject:900},{id:'b',ent:'bbva',role:'fijos',value:0,bankIban:synthIban}],accountBalanceHistory:{'acc:a':[{day:'2026-12-28',value:900},{day:'2026-12-29',value:1000}],'acc:b':[{day:'2026-12-28',value:500},{day:'2026-12-29',value:500}]}};}
let bad=0;function test(n,f){try{f();console.log('PASS',n)}catch(e){bad++;console.error('FAIL',n,e.message);}}
// 3+4: la lectura bancaria real es 3900; el estado firme solo cambia la fase de comparacion.
test('3+4: dos nominas y cambio de ano, saldo leido y fecha exacta',()=>{
 const t=Date.parse('2027-01-01T12:00:00Z'), day='2027-01-01';
 const m=flags.has('--mutante-book')?s=>mutate(s,'combined=preferBookedExpenses(all,delSet,(prevList||[]).length,true)','combined=preferBookedExpenses(all,delSet)'):null;
 const fase=flags.has('--mutante-fase')?s=>mutate(s,'if(![1,3,6].includes(months)||!series.payrollDays?.length) return base;','return base;'):null;const c=fase?make(fase,'02-ui-shared.js',t):make(m,'00-core.js',t);const row=(id,ext,date,extra={})=>({id,extId:ext,ent:'bbva',obAcc:'u',source:'ob',date:date+'T12:00:00Z',amount:-1500,merchant:'Nomina Alfa Laboratorio SL',obName:'Nomina Alfa Laboratorio SL',category:'ingreso',...extra});
 const n1=row('aaaaaaaa-1111-4111-8111-111111111111','N1','2026-12-02');const p=row('bbbbbbbb-1111-4111-8111-111111111111','N2','2026-12-30',{obPending:true});const b=row('cccccccc-1111-4111-8111-111111111111','N2','2027-01-01');
 const coverage={...n1,id:'cccccccc-2222-4222-8222-222222222222',extId:'coverage',date:'2026-10-01T12:00:00Z',amount:0,merchant:'Inicio sintetico',obName:'Inicio sintetico'};
 let s={...state(),accounts:[{id:'b',ent:'bbva',role:'fijos',spendFrom:true,value:900,bankIban:synthIban}],accountBalanceHistory:{'acc:b':[{day:'2026-10-01',value:900},{day:'2026-11-30',value:900}]},settings:{expenseBanks:['bbva']},expenses:[coverage,n1,p]};
 s=c.applyBankBalances(s,[{aspsp:'BBVA',ok:true,accountPhases:1,accounts:[{uid:'u',iban:synthIban,ok:true,balanceOk:true,balanceAt:new Date(t).toISOString(),balances:[{type:'CLBD',amount:'3900',currency:'EUR'}]}]}]).state;
 const seriesFor=s=>{const tot=totals(c,s,day),ser=c.netWorthSeries(s,{today:day,liquid:tot.liquid,invested:tot.invested,debtTotal:tot.debtTotal,balanceInputs:{paidNetByBank:tot.paidNetByBank,spentByBank:tot.spentByBank}});return {tot,ser,range:c.netWorthRanges(ser,day).find(x=>x.id==='1m'),cmp:c.netWorthCompare(ser,'1m',day,0)};};
 const before=seriesFor(s),old=JSON.stringify(s);const merged=c.mergeExpensesFromCloud(s.expenses,[p,b],t,[]).list;const after=seriesFor({...s,expenses:merged});
 assert.equal(merged.filter(x=>x.extId==='N2').length,1);assert.equal(!!merged.find(x=>x.extId==='N2').obPending,false);assert.equal(merged.find(x=>x.extId==='N2').date,p.date,'fecha previa heredada, no alterar');assert.equal(JSON.stringify(s),old);
 assert.equal(before.tot.bankBal.bbva,3900);assert.equal(after.tot.bankBal.bbva,3900);assert.equal(before.tot.netWorth,3900);assert.equal(after.tot.netWorth,3900);assert.equal(before.ser.at(-1).value,3900);assert.equal(after.ser.at(-1).value,3900);
 console.log('CROSS34',JSON.stringify({before:{from:before.range.points[0].day,delta:before.cmp.delta,payroll:before.ser.payrollDays},after:{from:after.range.points[0].day,delta:after.cmp.delta,payroll:after.ser.payrollDays}}));
 assert.equal(before.range.points[0].day,'2026-12-01');assert.equal(before.cmp.delta,3000);assert.equal(after.range.points[0].day,'2026-12-02');assert.equal(after.cmp.delta,1500);const info=c.netWorthInfoRows(after.ser,{format:ms=>new Date(ms).toISOString().slice(0,10)},'1m').at(-1);assert.ok(info.v.includes('2026-12-02'),JSON.stringify(info));
});
if(bad)process.exitCode=1;
