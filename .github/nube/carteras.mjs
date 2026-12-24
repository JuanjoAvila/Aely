// Carteras inventadas y pasos comunes. Nada de aquí es real.
import { copia, Z, U, N, movil, nubeDe } from "./arnes.mjs";
/* El mes de prueba es el SIGUIENTE al de hoy: lo que la app hace «desde tal día» ya está en marcha. `--mes 2026-11` lo fija. */
const pedido=process.argv.includes("--mes")?process.argv[process.argv.indexOf("--mes")+1].split("-").map(Number):null, real=new Date();
export const [RY,RM]=pedido||(real.getMonth()===11?[real.getFullYear()+1,1]:[real.getFullYear(),real.getMonth()+2]);
export const D=(n,k=0)=>{ const t=RY*12+RM-1+k, y=Math.floor(t/12), m=t%12+1; return y+"-"+String(m).padStart(2,"0")+"-"+String(n).padStart(2,"0"); };   // día n del mes de prueba (k meses después)
export const HOY=Z(D(28)+"T11:00:00Z"), YM=RY*12+RM;
export const fecha=d=>(d.length===10?d+"T10:00:00.000Z":d);
export const rec=(name,category,mas)=>Object.assign({id:"r-"+name,name,amount:50,day:26,freq:"mes",account:"sabadell"},category?{category}:{},mas);
const par=x=>{ if(x.possibleDupOf) x.possibleDupOf=U(x.possibleDupOf); return x; };
export const banco=(id,dia,amount,merchant,category,mas)=>par(Object.assign({id:U(id),date:fecha(dia),amount,merchant,obName:merchant,category,ent:"sabadell",obAcc:"ES1",source:"ob",status:"BOOK",extId:"ref-"+id},mas));
export const mano=(id,dia,amount,merchant,category,mas)=>par(Object.assign({id:U(id),date:fecha(dia),amount,merchant,category,ent:"sabadell",source:"manual"},mas));
const BASE=()=>[banco("n1",D(24),-1500,"Nómina Empresa SL","ingreso"),banco("g1",D(25),60,"Super Ejemplo","super")];
export function cartera(v,o={}){
  const q=copia(v.c.buildEmpty());
  return Object.assign(q,{onboarded:true,budget:1200,settings:Object.assign({},q.settings,{expenseBanks:["sabadell","bbva","trade_republic"],budgetCycle:o.ciclo!==false},o.ajustes),
    accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100},{id:"tr",ent:"trade_republic",name:"Bróker",value:300,role:"diario"}],
    fixed:copia(o.recibos||[])},o.completa?COMPLETA():null,o.mas,{expenses:(o.sinBase?[]:BASE()).concat(o.completa?[banco("lector",D(24),11.9,"Librería Ejemplo","ocio",{ent:"trade_republic",obAcc:"TR1",source:"macrodroid",extId:undefined})]:[],copia(o.filas||[]))});
}
/* Todo encendido: lo nuevo suele exigir una inversión enlazada, el lector de avisos vivo, un titular… Sin eso la regla ni se mira y el verde no diría nada. */
const COMPLETA=()=>({accounts:[{id:"sb",ent:"sabadell",name:"Cuenta",value:2000,role:"ambos",spendFrom:true},{id:"bv",ent:"bbva",name:"Otra",value:100},{id:"tr",ent:"trade_republic",name:"Bróker",value:300,role:"diario",spendFrom:true,rewardInv:"f1"}],
  investments:[{id:"f1",ent:"trade_republic",name:"Fondo ficticio",cur:"EUR",shares:10,value:1000,cost:800}]});
export const pon=(s,...filas)=>Object.assign({},s,{expenses:s.expenses.concat(copia(filas))});   // lista NUEVA siempre: los índices de la app van por referencia
export const extracto=(id,dia,amount,merchant,mas)=>Object.assign({ent:"sabadell",acc:"ES1",id,date:dia,amount,merchant,concept:"ADEUDO RECIBO SEPA",status:"BOOK"},mas);
export function lee(v,s,tx,y=RY,m=RM,d=28){ return v.c.reconcileFixedPaymentProofs(Object.assign({},s,{bankTx:(s.bankTx||[]).concat(copia(tx))}),y,m,d); }
/* Otro móvil que abre lo guardado en la nube: el extracto no viaja, las filas sí. */
export function frio(v,s){ const k=copia(v.c.slimForCloud(s)); return Object.assign({},s,copia(k),{bankTx:k.bankTx||[],expenses:copia(s.expenses),gemelos:k.gemelos||[],deleted:k.deleted||s.deleted}); }
/* El mismo móvil, después de sincronizar dos veces: pasan todas las reconciliaciones automáticas de la app. */
export function sincroniza(v,s,t=HOY,n=2){ const a={t}, nube=nubeDe(v,s), m=movil(v,Object.assign(copia(s),{_savedAt:1}),nube,a); for(let i=0;i<n;i++) m.sinc(); return m.state; }
export const clona=(r,dato,id)=>{ const x=copia(r); x.id=U(id||N(r.id)+"-gemelo"); if(x.extId&&dato!=="banco"&&dato!=="cuenta") x.extId=r.extId+"-b";
  if(dato==="banco"){ x.ent=r.ent==="bbva"?"sabadell":"bbva"; if(x.obAcc) x.obAcc="ES9"; }
  if(dato==="cuenta"){ if(!x.obAcc) return null; x.obAcc=r.obAcc+"-B"; }
  if(dato==="referencia"&&!x.extId) return null;
  if(dato==="fecha") x.date=new Date(Date.parse(r.date)+(Date.parse(r.date)+864e5<HOY?864e5:-864e5)).toISOString();
  if(dato==="persona"){ x.merchant="Otra Persona Ejemplo"; if(x.obName) x.obName=x.merchant; }
  if(dato==="categoria"){ if(r.amount<0) return null; x.category=r.category==="ocio"?"super":"ocio"; x.catByUser=true; }
  return x; };
export const DATOS=["banco","cuenta","referencia","fecha","persona","categoria"];
