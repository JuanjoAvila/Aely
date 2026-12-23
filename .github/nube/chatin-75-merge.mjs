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

for(const [name,cat] of [['Luz','luz'],['Comunidad','vivienda']]){
 let st=estado([rec(name,cat)]);st.bankTx=[{ent:'sabadell',acc:'ES1',id:'paid-1',date:'2026-11-26',amount:50,merchant:FILA.merchant,concept:'ADEUDO RECIBO SEPA',status:'BOOK'}];st=c.reconcileFixedPaymentProofs(st,2026,11,28);const x=conApunte(st,{merchant:name,category:cat});
 const resolve=(acc)=>{const row={...FILA,obAcc:acc,id:'b-'+acc,extId:'paid-1',possibleDup:true,possibleDupOf:'a'};const before={...x,expenses:[...x.expenses,row]};return c.resolvePossibleDup(before,row.id,true)};
 const A=resolve('ES1'),B=resolve('ES2');const ab=c.fusionarGemelos(A.gemelos,B.gemelos),ba=c.fusionarGemelos(B.gemelos,A.gemelos);
 const ra={...A,gemelos:ab},rb={...B,gemelos:ba};const cold=(s)=>{const o=JSON.parse(JSON.stringify(c.slimForCloud(s)));return {...s,bankTx:o.bankTx||[],fixed:o.fixed,gemelos:o.gemelos||[]};};const r2a={...ra,gemelos:c.fusionarGemelos(ra.gemelos,rb.gemelos)},r2b={...rb,gemelos:c.fusionarGemelos(rb.gemelos,ra.gemelos)};
 console.log(JSON.stringify({name,A:{v:cifras(A),links:A.gemelos},B:{v:cifras(B),links:B.gemelos},AB:{v:cifras(ra),cold:cifras(cold(ra)),links:ab},BA:{v:cifras(rb),cold:cifras(cold(rb)),links:ba},pass2:[cifras(r2a),cifras(r2b)]}));
}