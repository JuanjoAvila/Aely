import assert from "node:assert/strict";
import {cargarMotor,base,mov,AHORA} from "./helpers/plan-reparto-fixture.mjs";
const flags=new Set(process.argv.slice(2)),clean=x=>JSON.parse(JSON.stringify(x));
const mutate=(s,a,b)=>{assert.equal(s.split(a).length,2,"ancla mutante cambia una vez");return s.replace(a,b)};
const make=(mut,mod,t)=>{if(mut)mut.modulo=mod;return cargarMotor(mut,t);};
let bad=0;function test(n,f){try{f();console.log("PASS",n)}catch(e){bad++;console.error("FAIL",n,e.message)}}
test('2+5: cifras netas de hoja cuadran con nota de recibo más caro',()=>{
 const m=flags.has('--mutante-nota')?s=>mutate(s,'const sin=Math.min(r.despensa,Math.max(0,r.presupuestoRaw-r.libre-r.contra-extra));','const sin=0;'):null;
 const c=make(m,'17-plan-reparto.js',AHORA);const rec={id:'r1',name:'Agua sintetica',amount:100,day:4,freq:'mes',account:'sabadell'};let s=base({budget:1000,fixed:[rec],expenses:[mov('n1',3,-1200,{merchant:'Nomina Empresa SL'}),mov('g1',5,1000,{category:'super'})]});const o=c.despensaOferta(s,AHORA);assert.ok(o);s=c.usarDespensa(s,{...o,ms:AHORA});const id='pr1';s={...s,expenses:s.expenses.concat([mov(id,4,125,{category:'hogar',source:'ob',status:'BOOK',merchant:rec.name})])};s=c.linkFixedPayment(s,id,rec.id,2026,11,21);s={...s,fixed:s.fixed.concat([{id:'otro',name:'Otro recibo previsto ficticio',amount:20,day:9,freq:'mes',account:'sabadell'}])};const original=JSON.stringify(s),v=c.despensaAlDia(s,AHORA),n=c.despensaMotivo(v,s.reservaLog,AHORA),r=c.planReparto(v,{now:AHORA});assert.deepEqual(clean(n),{baja:2500,recibos:[{id:'fixed_r1',name:rec.name,extra:2500}]});assert.equal(r.totalConNeto-r.rec-r.deu-r.aho-r.met-r.gasNeto,r.libreCon);assert.equal(JSON.stringify(s),original);console.log('PLAN',r.totalConNeto,r.rec,r.deu,r.aho,r.met,r.gasNeto,r.libreCon,n.baja);
});
if(bad)process.exitCode=1;
