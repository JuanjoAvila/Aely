import assert from 'node:assert/strict';
import {cargarMotor,base,mov,AHORA} from './helpers/plan-reparto-fixture.mjs';
const mut=process.argv.includes("--mutante-exceso")?s=>{const a="const sin=Math.min(r.despensa,Math.max(0,r.presupuestoRaw-r.libre-r.contra-extra));";assert.ok(s.includes(a));return s.replace(a,"const sin=0;");}:null;
const c=cargarMotor(mut);const f=(id,name,amount=100)=>({id,name,amount,day:4,freq:'mes',account:'sabadell'});
const agua=f('r1','Agua sintetica'), luz=f('r2','Luz sintetica');
function uso(fixed=[agua],ingreso=1200){const s=base({budget:1000,fixed,expenses:[mov('n1',3,-ingreso,{merchant:'Nomina Empresa SL'}),mov('g1',5,1000,{category:'super'})]});const o=c.despensaOferta(s,AHORA);assert.ok(o);return c.usarDespensa(s,{...o,ms:AHORA});}
function paga(s,rec,amt){const id='p'+rec.id; const z={...s,expenses:s.expenses.concat([mov(id,4,amt,{category:'hogar',source:'ob',status:'BOOK',merchant:rec.name})])};return c.linkFixedPayment(z,id,rec.id,2026,11,21);}
const copia=x=>JSON.parse(JSON.stringify(x));
function nota(s,espera){const raw=copia(s),v=c.despensaAlDia(s,AHORA); assert.equal(typeof c.despensaMotivo,'function');const n=c.despensaMotivo(v,s.reservaLog,AHORA);assert.deepEqual(copia(n),espera);assert.deepEqual(copia(s),raw,'no guarda nada');}
const tests=[
 ['recibo pagado mas caro',()=>nota(paga(uso(),agua,125),{baja:2500,recibos:[{id:'fixed_r1',name:agua.name,extra:2500}]})],
 ['recibo pagado mismo importe',()=>nota(paga(uso(),agua,100),null)],
 ['recibo mas barato',()=>nota(paga(uso(),agua,90),null)],
 ['dos recibos pagados mas caros',()=>nota(paga(paga(uso([agua,luz],1313),agua,125),luz,113.27),{baja:3827,recibos:[{id:'fixed_r1',name:agua.name,extra:2500},{id:'fixed_r2',name:luz.name,extra:1327}]})],
 ['reduccion por recibo nuevo sin exceso no atribuir',()=>{let s=uso();nota({...s,fixed:s.fixed.concat([f('nuevo','Nuevo sintetico',25)])},null);}],
 ['nuevo recibo y exceso: no atribuir todo al caro',()=>{let s=paga(uso(),agua,125);nota({...s,fixed:s.fixed.concat([f('nuevo','Nuevo sintetico',20)])},{baja:2500,recibos:[{id:'fixed_r1',name:agua.name,extra:2500}]});}],
 ['reduccion saturada por otra causa sin atribucion marginal',()=>{let s=paga(uso(),agua,125);nota({...s,fixed:s.fixed.concat([f('nuevo','Nuevo sintetico',150)])},null);}],
 ['importe atribuido nunca supera lo que queda de despensa',()=>nota(paga(uso([agua],1110),agua,125),{baja:1000,recibos:[{id:'fixed_r1',name:agua.name,extra:2500}]})],
 ['si vista no coincide con lo ajustado no se muestra',()=>{const s=paga(uso(),agua,125);assert.ok(c.despensaMotivo);assert.equal(c.despensaMotivo(s,s.reservaLog,AHORA),null);}],
 ['sin despensa no hay nota',()=>{const s=base();assert.ok(c.despensaMotivo);assert.equal(c.despensaMotivo(s,s.reservaLog,AHORA),null);}],
];let fail=0;for(const [n,f] of tests){try{f();console.log('PASS',n)}catch(e){fail++;console.error('FAIL',n,e.message)}}if(fail)process.exitCode=1;
