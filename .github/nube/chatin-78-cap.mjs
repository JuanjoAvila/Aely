// Apuntar a mano un recibo SIN tocar la categoría (23/12/2026): la hoja dejaba «Súper» puesta y el recibo contaba en
// Recibos y otra vez en Gastos. Aquí se apunta con la categoría que pone la hoja, no con una dada. Datos inventados.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadPureLogic } from "../scripts/load-pure-logic.mjs";

process.env.TZ="Europe/Madrid";
const lee=f=>fs.readFileSync(new URL("../"+f,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const T=Date.parse("2026-11-28T11:00:00Z");
const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
c.Date=class extends Date { constructor(...a){ super(...(a.length?a:[T])); } static now(){ return T; } };

const rec=(name,category,mas)=>Object.assign({id:"r-"+name,name,amount:50,day:26,freq:"mes",account:"sabadell"},category?{category}:{},mas);
const estado=(fixed,filas=[],mas)=>{ const v=JSON.parse(JSON.stringify(c.buildEmpty()));
  return Object.assign(v,{onboarded:true,budget:1200,settings:Object.assign({},v.settings,{expenseBanks:["sabadell","bbva"],budgetCycle:true}),
    accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100}],fixed},mas,
    {expenses:[{id:"n1",date:"2026-11-24T10:00:00.000Z",amount:-1500,merchant:"Nómina Empresa SL",category:"ingreso",ent:"sabadell",source:"ob",extId:"n1"},
      {id:"g1",date:"2026-11-25T10:00:00.000Z",amount:60,merchant:"Super Ejemplo",category:"super",ent:"sabadell",source:"ob",extId:"g1"}].concat(filas)}); };
// La categoría con la que se guarda: la que toca la persona o, si no toca, la que deja puesta la hoja.
const hoja=(s,x)=>x.tocada||c.categoriaApuntar(s,{concepto:x.merchant,importe:x.amount,banco:x.ent,fecha:x.date.slice(0,10)}).cat||"super";
const apunta=(fixed,merchant,mas,otras)=>{
  const x=Object.assign({id:"a",date:"2026-11-26T10:00:00.000Z",amount:50,merchant,ent:"sabadell",source:"manual"},mas), s=estado(fixed,otras);
  x.category=hoja(s,x); delete x.tocada; s.expenses=s.expenses.concat([x]); return s;   // lista nueva, como la hoja: los índices van por su referencia
};
const cat=s=>s.expenses.find(e=>e.id==="a").category;
// Recibos, Gastos y «Te sobran».
const cifras=s=>{ const P=c.planReparto(s,{}); return [P.rec,P.gastado,P.libre].map(x=>x/100); };
const UNA=[50,60,1390], DOS=[50,110,1340];

const FILA={id:"paid-1",date:"2026-11-26T10:00:00.000Z",amount:50,merchant:"Empresa Ejemplo SA",category:"otros",ent:"sabadell",source:"ob",extId:"paid-1"};
const cobrado=(f,como)=>{
  if(como==="marca") return estado([{...f,paidYm:2026*12+11,paidDay:26}]);
  let s=estado([f]); s.bankTx=[{ent:"sabadell",id:"paid-1",date:"2026-11-26",amount:50,merchant:FILA.merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"}];
  s=c.reconcileFixedPaymentProofs(s,2026,11,28); assert.equal(s.fixed[0].paymentProofs[2026*12+11].kind,"book");
  if(como==="nube"){ const k=JSON.parse(JSON.stringify(c.slimForCloud(s))); s=Object.assign({},s,{bankTx:k.bankTx||[],fixed:k.fixed}); assert.equal(s.bankTx.length,0); }
  return s;
};
const conApunte=(s,x)=>{ const e=Object.assign({id:"a",date:"2026-11-28T10:00:00.000Z",amount:50,ent:"sabadell",source:"manual"},x); e.category=e.category||hoja(s,e); return Object.assign({},s,{expenses:s.expenses.concat([e])}); };
const gasto=s=>cifras(s)[1], COMO=["extracto","nube","marca"];

for(const k of [498,499,500]) {
 let st=estado([rec('Luz','luz')]);st.bankTx=[{ent:'sabadell',acc:'ES1',id:'paid-1',date:'2026-11-26',amount:50,merchant:FILA.merchant,concept:'ADEUDO RECIBO SEPA',status:'BOOK'}];st=c.reconcileFixedPaymentProofs(st,2026,11,28);
 let x=conApunte(st,{merchant:'Luz',category:'luz'});
 let old={...FILA,obAcc:'ES1',id:'old',extId:'paid-1',possibleDup:true,possibleDupOf:'a'};
 let a=c.resolvePossibleDup({...x,expenses:[...x.expenses,old]},'old',true);
 // Historical state uses one legacy link per manual decision, as in 335.
 const legacy=a.gemelos[0]; a={...a,gemelos:[legacy,...Array.from({length:k-1},(_,i)=>({avisoId:'hist-'+i,aviso:'2025-01-01|1|Aviso'+i+'|hist-'+i,banco:'2025-01-01|1|Banco'+i}))]};
 const z={id:'z',date:'2026-11-28T10:00:00.000Z',amount:20,merchant:'Compra Z',category:'ocio',ent:'sabadell',source:'manual'};
 const b={...z,id:'z-bank',extId:'z-ref',obAcc:'ES1',source:'ob',possibleDup:true,possibleDupOf:'z'};
 const before={...a,expenses:[...a.expenses,z,b]}; const after=c.resolvePossibleDup(before,'z-bank',true);
 const slim=JSON.parse(JSON.stringify(c.slimForCloud(after)));
 console.log(JSON.stringify({k,before:before.gemelos.length,after:after.gemelos.length,oldBefore:before.gemelos.some(g=>g.avisoId==='a'),oldAfter:after.gemelos.some(g=>g.avisoId==='a'),oldCloud:slim.gemelos?.some(g=>g.avisoId==='a'),claimBefore:c.avisoYaEmparejado(c.avisosEmparejados(before),before.expenses.find(e=>e.id==='a')),claimAfter:c.avisoYaEmparejado(c.avisosEmparejados(after),after.expenses.find(e=>e.id==='a')),z:after.gemelos.filter(g=>g.avisoId==='z').length,planBefore:cifras(before),planAfter:cifras(after)}));
}

