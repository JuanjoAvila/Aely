// Oráculo común de C2 y C5: un estado abierto por las dos versiones: mismos datos, abiertos por las dos. Peor = saldo distinto, más gastado, un cargo que deja de contar sin pagar
// ningún mes, un cargo que paga dos meses, un mes menos pagado, un cobro del Plan más alto sin cargo que lo explique o un límite sugerido más alto.
import {carga,disco,deGit,quienPaga,mesesDe,saldo,gastadoMes,plan,copia,ultimo,fecha,st} from "./comun.mjs";
export const N=carga(disco),V=carga(deGit);const cu={estados:0,cambia:0,ganaMes:0},ma={},ej={};
const mal=(j,q,x)=>{ ma[q]=(ma[q]||0)+1;(ej[q]=ej[q]||[]).length<(+process.env.EJ||3)&&ej[q].push([j,x]); };
const suman=(M,s,hoy)=>{ const now=M.pon(hoy),del=M.c.expenseDeletedSet(s),sin=M.c.repCuotasSinEnlazar(s),o={};s.expenses.forEach(e=>{ if(!(e.amount>0)) return;const p=M.c.budgetPeriodOf(s,Math.min(now,Date.parse(e.date+"T12:00:00+01:00")));
  o[e.id]=sin.has(e)||M.c.reciboSinMarca(e,s)?0:Math.round(M.c.budgetRowSigned(e,s,p,del)*100); });return o; };
export function revisa(j,s,hoy){ const H=hoy.split("-").map(Number),t0=H[0]*12+H[1];cu.estados++;
  const lee=M=>{ let q=copia(s);const pg={};if(process.env.MARCA){ M.pon(hoy);q=M.c.marcarCargosEnlazados(q,...H).state; }q.fixed.forEach(f=>pg[f.id]=mesesDe(2026*12+9,t0+1).map(([y,m])=>quienPaga(M,q,f.id,y,m,hoy)));M.pon(hoy);const l=M.c.limiteSugerido(q,M.pon(hoy));
    return {pg,saldo:saldo(M,q),gasto:gastadoMes(M,q,hoy),plan:plan(M,q,hoy),deu:(r=>[r.deu,r.met,r.res])(M.c.planReparto(q,{nowMs:M.pon(hoy)})),sum:suman(M,q,hoy),lim:l?l.c:null,limRec:l?l.rec:null}; };
  const a=lee(V),b=lee(N);if(JSON.stringify(a)!==JSON.stringify(b)) cu.cambia++;
  if(JSON.stringify(a.deu)!==JSON.stringify(b.deu)) mal(j,"cambia una deuda",[a.deu,b.deu]);
  if(a.saldo!==b.saldo) mal(j,"saldo",[a.saldo,b.saldo]);if(b.gasto>a.gasto) mal(j,"más gastado",[a.gasto,b.gasto]);
  const L=x=>Object.values(x.pg).flat().filter(z=>z!=="-"),R=x=>L(x).filter(z=>z!=="marca"),dob=x=>R(x).length-new Set(R(x)).size;
  if(dob(b)>dob(a)) mal(j,"un cargo paga dos",b.pg);if(new Set(R(b)).size+L(b).length-R(b).length<new Set(R(a)).size+L(a).length-R(a).length) mal(j,"menos meses pagados",[hoy,s.fixed.map(f=>f.day+f.freq),a.pg,b.pg]);if(L(b).length>L(a).length) cu.ganaMes++;
  /* El aviso del móvil y su cargo del banco días después son un solo pago. */const mismo=z=>{ const [k,d,c,n]=JSON.parse(z);return s.expenses.some(e=>e.source==="wallet"&&e.amount===c&&e.merchant===n&&e.ent===k&&e.date<d&&Date.parse(d)-Date.parse(e.date)<=3*864e5); };const pagan=new Set(R(b)),antes=new Set(R(a));antes.forEach(z=>{ if(!pagan.has(z)&&!mismo(z)) mal(j,"un cargo que pagaba ya no paga",[hoy,s.fixed.map(f=>f.day+f.freq),z,a.pg,b.pg]); });
  s.expenses.forEach(e=>{ if(!(e.amount>0)) return;const x=a.sum[e.id],y=b.sum[e.id];if(y>x) mal(j,"una fila suma de más",[hoy,e.id,e.date,x,y]);
    if(y<x&&!R(b).some(z=>z.includes('"'+e.date+'"')||z.includes(e.id))&&!s.fixed.some(f=>Object.values(f.paymentProofs||{}).some(p=>p.date===e.date))) mal(j,"deja de sumar sin pagar nada",[hoy,e.id,e.date,b.pg]); });
  // Los de Plan ya sumados en Gastos no se cuentan otra vez; una marca vale en su día. Lo que toca contar en el periodo, sumado aparte: los cargos ya cobrados dentro y los vencimientos de dentro que nadie ha pagado.
  if(b.plan.rec!==a.plan.rec||(b.lim||0)!==(a.lim||0)){ N.pon(hoy);const w=N.c.planReparto(copia(s),{nowMs:N.pon(hoy),unMes:true}).periodo,d0=new Date(w.startMs+432e5).toISOString().slice(0,10),d1=new Date(Math.max(w.endMs-432e5,N.pon(hoy))).toISOString().slice(0,10);let toca=0,topado=0,sinMarcar=0;
    const cobra=(f,y,m)=>(N.c.chargeMonths(f).indexOf(m)>=0)&&!N.c.fixedSinCobroIn(f,y,m),meses=mesesDe(t0-2,t0+2);
    s.fixed.forEach(f=>{ let suyo=0;meses.forEach(([y,m])=>{ N.pon(hoy);const imp=N.c.occAmountIn(f,m,y),z=quienPaga(N,s,f.id,y,m,hoy),c=z==="marca"&&f.paidDay?fecha(y,m,Math.min(f.paidDay,ultimo(y,m))):(/"(20\d\d-\d\d-\d\d)"/.exec(z)||[])[1],enG=c&&s.expenses.some(e=>e.date===c&&b.sum[e.id]>0&&Math.abs(e.amount-imp)<1),v=fecha(y,m,Math.min(N.c.dayIn(f,m,y)||1,ultimo(y,m)));
      if(c?!enG&&c>=d0&&c<=d1:cobra(f,y,m)&&v>=d0&&v<=d1) suyo+=Math.round(imp*100);else if(enG&&c>=d0&&c<=d1) sinMarcar+=Math.round(imp*100); });toca+=suyo;topado+=Math.min(suyo,f.freq==="mes"?Math.round(f.amount*100):suyo); });
    /* La fila que paga y aún no lleva marca sale en las dos partidas también en la publicada. */const di=x=>Math.min(Math.abs(x-toca),Math.abs(x-toca-sinMarcar)),q=b.plan.rec!==a.plan.rec?"plan":"límite";cu[q+"Cambia"]=(cu[q+"Cambia"]||0)+1;
    if(b.plan.rec!==a.plan.rec&&di(b.plan.rec)>di(a.plan.rec)+100) mal(j,"el Plan se aleja de lo que toca",[hoy,d0,d1,"toca",toca,a.plan.rec,b.plan.rec,a.pg,b.pg]);
    if((b.lim||0)>(a.lim||0)&&b.limRec<topado-100) mal(j,"límite más alto con recibos sin contar",[hoy,d0,d1,"toca",topado,a.limRec,b.limRec,a.lim,b.lim,b.pg]);
    if((b.lim||0)>(a.lim||0)) cu.limiteSube=(cu.limiteSube||0)+1; }
 if(b.plan.libre!=null&&a.plan.libre!=null&&b.plan.libre>a.plan.libre) cu.masLibre=(cu.masLibre||0)+1;
}
export function fin(extra){ console.log(JSON.stringify(Object.assign(cu,extra)),"peores",JSON.stringify(ma));Object.entries(ej).forEach(([k,v])=>v.forEach(x=>console.log(k,JSON.stringify(x).slice(0,900))));process.exitCode=Object.keys(ma).length?1:0;
}
