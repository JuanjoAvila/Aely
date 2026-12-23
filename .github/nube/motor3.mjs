/* ORÁCULO, 3.ª versión (corrige las objeciones de Chatin al contrato: deuda sin plazo, última cuota parcial y pago final, prueba gratis,
   frecuencias heredadas, «queda por pagar» como unión y nada de rellenar sin ciclos fiables antes). 2.ª versión: lo que DEBE dar cada recibo o cuota, escrito aparte y sin llamar al motor. Cifras inventadas, en céntimos.
   Cambia frente a `debe()` de motor.mjs: los abonos se juntan en ciclos antes de contar, el día y el importe son los de CADA mes, y la
   cadena de ciclos solo se enlaza si es fiable. Contrato completo: tabla-libre-borde.md. */
import {finDeMes as F} from "./motor4.mjs";
export const num=(y,m,d)=>Math.round(Date.UTC(y,m-1,d)/864e5), ymd=n=>{ const a=new Date(n*864e5); return [a.getUTCFullYear(),a.getUTCMonth()+1,a.getUTCDate()]; };
const YM=(y,m)=>y*12+m, deYM=k=>[Math.floor((k-1)/12),(k-1)%12+1];
/* 1. CICLOS. `abonos`: días civiles de Madrid de cada nómina (uno por abono). Varios el mismo día, o a 10 días o menos del último, son
   un ciclo que empieza en el más antiguo; sin ninguno en 45 días no hay ciclo. Del más viejo al de hoy. */
export function ciclos(abonos, hoy){
  const D=[...new Set(abonos.map(k=>num(...k)))].sort((a,b)=>a-b), out=[];
  for(let t=num(...hoy);;){ const c=D.filter(d=>d<=t&&d>=t-44); if(!c.length) return out; const u=c[c.length-1], s=c.find(d=>u-d<=10); out.unshift(s); t=s-1; }
}
/* 2. VENCIMIENTOS de un recibo o una deuda, con los datos de ESE mes. → {mensual, de(k)}: {n: fecha, d: día escrito, c: céntimos (0 = en pausa o mes sin
   cargo)} o null si se sabe que no existe. `cobrado`: {año*12+mes: céntimos} si el banco cobró otra cifra. */
export function vencimientos(it, deuda, hoy, cobrado){
  const dia=(y,m,d)=>num(y,m,Math.min(d==null?1:d,F(y,m))), C=(k,e)=>cobrado&&cobrado[k]!=null?cobrado[k]:Math.round(e*100);
  if(deuda){
    const ult=it.months==null?Infinity:it.asOf+1+it.months-1, prim=it.asOf!=null&&it.asOf+1>YM(hoy[0],hoy[1])?it.asOf+1:-Infinity;
    // La última cuota: lo que queda si es un pico declarado (`ultima`), más el pago final, que «Restar» no quita.
    return {mensual:true,alDia:it.day!=null,ult,de:k=>{ const [y,m]=deYM(k), u=k===ult; return k>ult||k<prim?null:{n:dia(y,m,it.day),d:it.day||1,nuevo:k===prim,fin:u?Math.round((it.balloon||0)*100):0,c:C(k,u&&it.ultima!=null?it.ultima:it.monthly)}; }};
  }
  const sch=it.schedule, anual=it.freq==="año"||it.freq==="anual", todos=[1,2,3,4,5,6,7,8,9,10,11,12], F0={mes:todos,mensual:todos,bimestral:[1,3,5,7,9,11],trimestral:[1,4,7,10],semestral:[1,7]};
  const pr=it.pruebaHasta?it.pruebaHasta.split("-").map(Number):null, prK=pr?YM(pr[0],pr[1]):-Infinity;
  const meses=sch?sch.map(x=>x.m):it.months||F0[it.freq]||[];
  return {mensual:new Set(meses).size===12,de:k=>{
    const [y,m]=deYM(k), o=(it.soloMes||{})[k]||{}, s=sch&&sch.find(x=>x.m===m);
    const pausa=it.pausedUntil>0&&k>=(it.pausedFrom||0)&&k<it.pausedUntil||k<prK;
    const hay=(meses.includes(m)||o.on===true)&&!pausa;
    const d=o.day||(sch?s&&s.day:it.day)||1;
    return {n:k===prK&&(o.day||(sch?s&&s.day:it.day))!=null?num(...pr):dia(y,m,d),d,nuevo:k-1<prK,c:hay?C(k,o.amt!=null?o.amt:sch?(s?s.amt:0):anual?it.amount/meses.length:it.amount):0};
  }};
}
/* 3. REPARTO. → {plan, restar, queda, meses} del ciclo de hoy. `queda`: lo que falta por salir de la cuenta (sin cargos del banco: el recibo sigue
   pendiente y la cuota se da por pagada al pasar su día, como en la publicada): lo contado, o lo que vence en el ciclo si es más, aunque lo contara el anterior. `marcas`: [[año*12+mes, día]] apuntados a mano antes de su día. */
/* f124 (23/12/2026): `pagos`, {año*12+mes: [día, céntimos]}, los cargos reales del banco. Cada uno cuenta en el ciclo de su fecha y una vez; el
   reparto solo decide lo que no ha salido. Si el del mes anterior sale en un ciclo sin vencimiento propio, no se adelanta el siguiente.
   Con el día cambiado el del mes anterior ya salió antes: el siguiente solo es de este ciclo si vence antes de la próxima nómina, por el día en que suele llegar. */
export function debe2(abonos, hoy, v, marcas, pagos){
  pagos=pagos||{}; const P=k=>pagos[k]&&pagos[k][0]<=num(...hoy)?pagos[k]:null;
  const S=ciclos(abonos,hoy), T=num(...hoy), bien=i=>i>0&&S[i]-S[i-1]>=20&&S[i]-S[i-1]<=45; let ya=new Set(), r={plan:0,restar:0,queda:0,meses:[]};
  S.forEach((ini,i)=>{
    const [y,m,d]=ymd(ini), e=YM(y,m)+1, [ey,em]=deYM(e), fin=num(ey,em,Math.min(d,F(ey,em))), ult=i===S.length-1, sig=ult?T+1:S[i+1];
    const cadena=v.mensual&&bien(i); if(!cadena) ya=new Set();
    const V=[]; for(let k=e-2;k<=e+2;k++){ const x=v.de(k); if(x) V.push({k,...x}); }
    const enV=V.filter(x=>x.n>=ini&&x.n<Math.max(fin,sig)); // lo que vence en la ventana, lo cuente quien lo cuente
    const una=()=>{
      const l=V.filter(x=>!ya.has(x.k)), plazo=l.filter(x=>x.n>=ini&&x.n<fin), tarde=l.filter(x=>x.n>=fin&&x.n<sig);
      if(cadena&&!plazo.length){
        const k=[e,e+1].find(z=>!ya.has(z)); if(k==null) return null;
        const x=v.de(k), a=v.de(k-1); if(x&&a&&!x.nuevo&&(a.d===x.d||x.n<num(ey,em,Math.min(Math.max(d,ymd(S[i-1])[2]),F(ey,em))))) { const p=P(k-1), no=!!p&&p[0]>=ini&&p[0]<sig; plazo.push({k,...x,presta:a.d===x.d&&!no,no}); }
      }
      return {plazo,tarde:tarde.filter(x=>!plazo.some(z=>z.k===x.k))};
    };
    let q=una(); if(!q){ ya=new Set(); q=una(); }
    const mano=ult?(marcas||[]).filter(z=>z[1]>=ini&&z[1]<sig&&!ya.has(z[0])&&!q.plazo.concat(q.tarde).some(x=>x.k===z[0])).map(z=>({k:z[0],...v.de(z[0])})):[];
    const todo=q.plazo.concat(q.tarde), cuenta=todo.concat(mano).filter(x=>!x.no&&!P(x.k)), tot=a=>a.reduce((t,x)=>t+x.c+(x.c?x.fin||0:0),0);
    const union=new Map(cuenta.concat(enV).map(x=>[x.k,x]));
    const salido=Object.values(pagos).filter(p=>p[0]>=ini&&p[0]<=T).reduce((t,p)=>t+p[1],0);
    r={plan:tot(cuenta)+salido,restar:q.plazo.reduce((t,x)=>t+x.c,0),queda:tot([...union.values()].filter(x=>!P(x.k)&&(!v.alDia||x.n>T||x.k===v.ult))),meses:cuenta.map(x=>x.k),cadena};
    todo.forEach(x=>{ if(x.presta!==false) ya.add(x.k); });
  });
  return r;
}
// Los cargos del banco de un recibo o de una deuda: cada uno, del vencimiento más cercano, a 15 días como mucho (el del 02/02 paga el del 31/01).
export function pagosDe(s, it, deuda, v){
  const o={}; (s.expenses||[]).filter(e=>e.amount>0&&e.source!=="manual"&&(deuda?e.debtId===it.id:e.merchant===it.name)).forEach(e=>{
    const [y,m,d]=e.date.slice(0,10).split("-").map(Number), n=num(y,m,d); let k=YM(y,m); const g=process.env.VERDAD&&/^[pc](2\d{4})$/.exec(e.id); // VERDAD=1: el mes que de verdad pagó cada cargo, que quien inventa los datos sabe (id p<mes> o c<mes>), no el más cercano
    if(g) k=+g[1]; else
    { const c=[k-1,k,k+1].map(z=>[z,v.de(z)]).filter(z=>z[1]).map(z=>[z[0],Math.abs(z[1].n-n)]).sort((a,b)=>a[1]-b[1])[0]; if(!c||c[1]>15) return; k=c[0]; }
    const x=v.de(k); if(x&&x.c) o[k]=[n,Math.round(e.amount*100)];
  }); return o;
}
export function debeEstado(s, abonos, hoy, x){
  x=x||{}; const o={plan:0,queda:0,lim:Math.round(s.budget*100)};
  (s.fixed||[]).forEach(f=>{ const v=vencimientos(f,false,hoy,x.cobrado), r=debe2(abonos,hoy,v,x.marcas,pagosDe(s,f,false,v)); o.plan+=r.plan; o.queda+=r.queda; });
  (s.debts||[]).forEach(d=>{ const v=vencimientos(d,true,hoy,x.cobrado), r=debe2(abonos,hoy,v,x.marcas,pagosDe(s,d,true,v)); o.plan+=r.plan; o.queda+=r.queda; if(d.restarPres) o.lim-=r.restar; });
  return o;
}
// Una nómina de 2.100 en 1, 2 o 3 abonos.
export const PARTES={1:[2100],2:[1400,700],3:[1000,700,400]};
