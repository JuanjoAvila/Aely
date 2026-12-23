// El barrido de Chatin (280): publicada frente a rama. Uso: node barrido4.mjs <publicada> <rama>
import path from "node:path"; import {pathToFileURL} from "node:url";
const T=Date.parse("2026-07-26T19:00:00Z"), [,,A,B]=process.argv;
const {base,mov,dia}=await import(pathToFileURL(path.join(path.resolve(B),"tests/helpers/plan-reparto-fixture.mjs")));
const M=async d=>(await import(pathToFileURL(path.join(path.resolve(d),"tests/helpers/plan-reparto-fixture.mjs")))).cargarMotor(null,T);
const pub=await M(A), ram=await M(B), n=(id,m,d)=>mov(id,d,-2100,{date:dia(d,m),merchant:"Nomina Empresa SL",source:"ob:sabadell",obAcc:"A"});
const g=(id,d,m,amt=120)=>mov(id,d,amt,{date:dia(d,m),category:"luz",merchant:"Luz sintetica",source:"ob",extId:id,obAcc:"A"});
const R={n:0,igual:0,masLibre:0,menosLibre:0,falta:0,explicadas:0}, ej={}, porQue={};
for(const ds of [[27,27,27],[31,31,27],[27,31,27],[30,30,27],[28,28,27],[27,28,30],[25,25,27]]) for(const day of [1,2,5,17,26,27,28,29,30,31]) for(const dd of [null,1,17,26]){
  const [a,b,d]=ds, soloMes=dd==null?{}:{[2026*12+7]:{day:dd}}, f={id:"r",name:"Luz sintetica",amount:120,day,freq:"mes",account:"sabadell",category:"luz",variable:true,soloMes};
  const p1=Math.max(d,Math.min(day,30)), p2=dd??Math.min(day,26);
  const s=base({budget:0,settings:{expenseBanks:["sabadell"],budgetCycle:true},expenses:[n("apr",4,Math.min(a,30)),n("may",5,b),n("jun",6,d),g("june",p1,6),g("july",p2,7,130)],fixed:[f],debts:[]});
  const x=pub.planReparto(s,{nowMs:T}), y=ram.planReparto(s,{nowMs:T});
  // La verdad, aparte del reparto: cargos reales que pagan algún mes, por identidad y con su fecha dentro del ciclo.
  const vistos={}, real=[5,6,7,8].map(m=>ram.fixedPaymentState(s,f,2026,m,m<7?31:m===7?26:0)).filter(z=>z.paid).map(z=>JSON.parse(ram.reciboPagadoCon(z))).filter(z=>{ const k=JSON.stringify(z), fuera=z[1]<"2026-06-"+String(d).padStart(2,"0")||vistos[k]; vistos[k]=1; return !fuera; });
  const cobrado=real.reduce((q,z)=>q+Math.round(z[2]*100),0), rec=y.rec-y.quedaPagar;
  R.n++; const dif=y.libre-x.libre; R[dif?dif>0?"masLibre":"menosLibre":"igual"]++;
  if(rec!==cobrado){ R.falta++; ej.falta=ej.falta||[ds,day,dd,x.rec,y.rec,y.quedaPagar,real]; }
  if(dif){ const q="rec "+x.rec/100+" -> "+y.rec/100+" (cobrado "+cobrado/100+", queda "+x.quedaPagar/100+" -> "+y.quedaPagar/100+")"; (porQue[q]=porQue[q]||[]).push([ds.join("/"),day,dd].join(" ")); }
}
console.log(JSON.stringify(R)); for(const q in porQue) console.log(porQue[q].length,q,"p. ej.",porQue[q].slice(0,2).join(" | ")); if(ej.falta) console.log("FALTA",JSON.stringify(ej.falta));
process.exit(R.falta?1:0);
