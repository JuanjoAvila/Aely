/* Rejilla: 5 formas de cobrar × 1, 2 o 3 abonos el mismo día × cargo 28-31 (y 1, 15 de control) × 27 ciclos (ene 2026-mar 2028) × 2 días
   × recibo, cuota y cuota con «Restar». uso: TZ=Europe/Madrid node rejilla3.mjs <carpeta> <salida.json> [abonos] */
import fs from "node:fs"; import {motor,ms,debe,nom,estado,finDeMes as F} from "./motor4.mjs"; import {debeEstado,PARTES} from "./motor3.mjs";
const M=await motor(process.argv[2]), out=[], N=(process.argv[4]||"1,2,3").split(",").map(Number); let viejo=0;
const lab=(y,m)=>{ let d=F(y,m); while([0,6].includes(new Date(Date.UTC(y,m-1,d)).getUTCDay())) d--; return d; };
const COBRO={28:()=>28,29:(y,m)=>Math.min(29,F(y,m)),30:(y,m)=>Math.min(30,F(y,m)),31:(y,m)=>F(y,m),laborable:lab};
for(const n of N) for(const [cn,f] of Object.entries(COBRO)){
  const cob=[]; for(let i=-1;i<28;i++){ const y=2026+Math.floor(i/12), m=(i+12)%12+1; cob.push([y,m,f(y,m)]); }
  for(let i=1;i<cob.length-1;i++){
    const c=cob.slice(0,i+1), ab=c.flatMap(k=>PARTES[n].map(()=>k)), t0=ms(...c[i]), t1=ms(...cob[i+1])-864e5;
    const filas=c.flatMap((k,j)=>PARTES[n].map((e,q)=>({...nom(k,j),id:"n"+j+"-"+q,amount:-e})));
    for(const [cuando,t] of [["medio",t0+10*864e5],["víspera",t1]]){
      const h=new Date(t), hoy=[h.getUTCFullYear(),h.getUTCMonth()+1,h.getUTCDate()];
      for(const day of [28,29,30,31,1,15]) for(const tipo of ["recibo","cuota","restar"]){
        const s=estado([],tipo==="recibo"?{fixed:[{id:"r1",name:"Alquiler sintético",amount:640,day,freq:"mes",account:"sabadell"}]}
          :{debts:[{id:"d1",name:"Préstamo sintético",value:128000,monthly:640,months:200,day,asOf:2025*12,account:"sabadell",restarPres:tipo==="restar"}]},filas);
        const x=M.mide(s,t), q=debeEstado(s,ab,hoy); if(n===1&&debe(c,hoy,day,()=>64000)!==q.plan) viejo++;
        out.push({n,cn,ini:c[i].join("-"),hoy:hoy.join("-"),cuando,day,tipo,q:q.plan,lim:q.lim,pend:q.queda,queda:x.queda,plan:x.rec+x.deu,libre:x.libre,planLim:x.planLim,inicio:x.inicio,gastos:x.gastos,widget:x.widget,recibos:x.recibos+x.recDeu});
      }
    }
  }
}
fs.writeFileSync(process.argv[3],JSON.stringify(out));
for(const n of N) for(const tipo of ["recibo","cuota","restar"]){
  const a=out.filter(r=>r.n===n&&r.tipo===tipo), c=f=>a.filter(f).length;
  console.log(n+" abonos",tipo,a.length,"| cambian",c(r=>r.plan!==r.q||r.libre!==210000-r.q||[r.planLim,r.inicio,r.gastos,r.widget].some(v=>v!=null&&v!==r.lim)),"| solo «queda por pagar»",c(r=>r.plan===r.q&&[r.planLim,r.inicio,r.gastos,r.widget].every(v=>v==null||v===r.lim)&&r.queda!==r.pend),"| Plan de menos",c(r=>r.plan<r.q),"| Plan de más",c(r=>r.plan>r.q),
    "| Libre no cuadra con Plan",c(r=>r.libre!==210000-r.plan),"| límite mal: Plan",c(r=>r.planLim!==r.lim),"Inicio",c(r=>r.inicio!==r.lim),"Gastos",c(r=>r.gastos!==r.lim),"widget",c(r=>r.widget!=null&&r.widget!==r.lim),"widget «—»",c(r=>r.widget==null),"| Queda por pagar: publicada de menos",c(r=>r.queda<r.pend),"de más",c(r=>r.queda>r.pend),"| Recibos≠640",c(r=>r.recibos!==64000));
}
console.log("filas",out.length,"| el oráculo nuevo da otra cifra que el viejo con un solo abono en",viejo);
