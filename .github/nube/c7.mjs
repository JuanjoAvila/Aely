// C7 cuentas: un cobro con otro precio o retenido, contra la 337 y contra Recibos, Gastos y Plan. Datos inventados.
import { arbol,pon,modelo,novel,acciones,estado,serie,copia,ym,r2,CAND,PUB } from "./lib.mjs";
const P=await arbol(PUB), h=ym(2026,12), J=JSON.stringify, HOY="2026-12-23T12:00:00Z";
const PRE=[["igual",1],["-15%",.85],["-10%",.9],["-5%",.95],["+0,5%",1.005],["+4%",1.04],["+9,9%",1.099],["+10%",1.1],["+10,1%",1.101],["+25%",1.25],["+55%",1.55]];
const CTA={misma:[{obAcc:"a1"},{obAcc:"a1"}],"otra cuenta":[{obAcc:"a1"},{obAcc:"a2"}],"otro banco":[{obAcc:"a1"},{obAcc:"b1",ent:"sabadell"}],"sin saber":[{},{}],"una sin saber":[{obAcc:"a1"},{}]};
const EST={firme:[{}],retenida:[{status:"PDNG"}],"obPending":[{status:undefined,obPending:true}],"retenida y luego firme":[{status:"PDNG"},{}]};
export function corre(V,di){ [V,P].forEach(c=>pon(c,HOY));
let n=0, mal=0; const nada=new Set(), c={}, ve=(q,id,x)=>{ mal++; c[q]=(c[q]||0)+1; if(di&&c[q]<4) console.log("ROJO",q,"·",id,J(x)); }, dif={};
for(const base of [12.99,10,3.5,45]) for(const [pn,k] of PRE) for(const [cn,[A,B]] of Object.entries(CTA)) for(const [en,pasos] of Object.entries(EST)) for(const cuantos of [1,2,3]) for(const dia of [3,20]) for(const p of pasos){
  const x=r2(base*k), id=[base,pn,cn,en+(pasos.length>1?J(p):""),cuantos+" nuevos","día "+dia].join(" · "), viejos=serie("NETFLIX.COM",dia,base,h-6,h-cuantos,Object.assign({category:"suscripciones"},A));
  const ult=serie("NETFLIX.COM",dia,x,h-cuantos+1,h,Object.assign({category:"suscripciones"},B)); Object.assign(ult[ult.length-1],p);
  const s=estado(viejos.concat(ult),{accounts:[{id:"a1",ent:"revolut",role:"fijos",value:900},{id:"a2",ent:"revolut",role:"diario",value:300}]}); s.expenses.forEach((e,i)=>e.extId="R"+i);
  s.bankTx=s.expenses.filter(e=>e.obPending||e.status==="PDNG").map(e=>({id:e.extId,ent:e.ent,date:e.date.slice(0,10),amount:e.amount,merchant:e.merchant,status:"PDNG",acc:e.obAcc}));
  n++; const M=modelo(V,s), it=M.items.filter(q=>q.viva), o=novel(P,s), dic=M.mes(h).cobros, ene=M.mes(h+1).cobros, retenido=p.status==="PDNG"||p.obPending, firmes=cuantos-(retenido?1:0), igual=pn==="igual";
  if(dic.some(q=>q.pag&&q.fila&&(q.fila.status==="PDNG"||q.fila.obPending))) ve("una retención sale cobrada",id,dic.map(q=>[q.imp,q.pag]));
  if(!igual&&firmes<2&&(cn!=="otro banco"||firmes<3)){ if(it.length!==1||it[0].serie.ultimo!==base) ve("un cobro suelto cambia el precio",id,it.map(q=>q.serie.ultimo)); if(M.mes(h).total!==base) ve("diciembre no queda por pagar",id,dic.map(q=>[q.imp,q.pag])); }
  if(!igual&&firmes>=2&&cn==="misma"&&!retenido&&(it.length!==1||it[0].serie.ultimo!==x||M.mes(h).total!==0)) ve("dos seguidos no cambian el precio",id,[it.map(q=>q.serie.ultimo),dic.map(q=>[q.imp,q.pag])]);
  if(it.length!==1||o.length!==1){ const q=`series ${it.length}, la 337 ${o.length}`; dif[q]=(dif[q]||new Set()).add([pn,cn,en,cuantos].join(" ")); continue; }
  // Pasarla a Recibos en las dos versiones: recibo, Gastos y Plan.
  const bV={s:copia(s)}, bP={s:copia(s)}; acciones(V,bV).recibo(it[0],"sub"); acciones(P,bP).recibos(o[0],String(o[0].amount));
  const pl=(b,w,m,y,t)=>r2(w.planChargesMonth(b.s,m,y,t).pendingBillsTotal), ci=(b,w)=>({recibo:b.s.fixed[0].amount,gastos:r2(w.monthBudgetStats(b.s,w.__ahora,null,"split").spent),dic:pl(b,w,12,2026,23),ene:pl(b,w,1,2027,0)}), a=ci(bP,P), b=ci(bV,V);
  if(J(a)!==J(b)){ const q=`${a.recibo===r2(base)?"precio viejo":a.recibo===x?"precio nuevo":"otro"} → ${b.recibo===r2(base)?"precio viejo":b.recibo===x?"precio nuevo":"otro"}`; (dif[q]=dif[q]||new Set()).add([pn,cn,en,firmes+" firmes"+(retenido?" y 1 retenido":"")].join(" ")); if(firmes<1||igual||cuantos===1) ve("distinto de la 337 sin dos cobros firmes",id,[a,b]); }
  // El calendario, suelta y ya en Recibos, dice lo que dice Plan.
  const suma=(m,k)=>r2(m.mes(k).cobros.filter(q=>!q.pag).reduce((t,q)=>t+q.imp,0)), N=modelo(V,bV.s);
  [["suelta",M],["en Recibos",N]].forEach(([q,m])=>{ if(suma(m,h)!==b.dic||suma(m,h+1)!==b.ene) ve("calendario y Plan no cuadran, "+q,id,[suma(m,h),b.dic,suma(m,h+1),b.ene]); });
}
// Dos compras iguales el mismo día no son dos meses; y si el precio de antes se sigue cobrando, el otro no es el suyo.
for(const base of [12.99,45]) for(const [pn,k] of PRE.slice(1)) for(const [cn,[A,B]] of Object.entries(CTA)) for(const caso of ["dos el mismo día","el de antes sigue","el de antes sigue, dos meses"]){
  const x=r2(base*k), C={category:"suscripciones"}, id=[base,pn,cn,caso].join(" · "), va=(d,i,a,b,o)=>serie("NETFLIX.COM",d,i,a,b,Object.assign({},C,o));
  const f=caso==="dos el mismo día"?va(20,base,h-6,h-1,A).concat(va(20,x,h,h,B),va(20,x,h,h,B)):va(12,base,h-6,h,A).concat(va(18,x,caso.endsWith("meses")?h-1:h,h,B)); const s=estado(f); s.expenses.forEach((e,i)=>e.extId="R"+i);
  n++; const M=modelo(V,s), it=M.items.filter(q=>q.viva), debe=caso==="dos el mismo día"?base:0;
  // A mitad de mes con otro parecido el detector de la 337 no reconoce ninguna: el calendario tampoco se la inventa.
  if(!novel(P,s).length&&!it.length){ nada.add(pn); continue; }
  if(!it.some(q=>q.serie.ultimo===base)||it.some(q=>q.serie.filas.some(z=>z.amount===x)&&q.serie.filas.some(z=>z.amount===base))) ve(caso+": cambia el precio",id,it.map(q=>q.serie.filas.map(z=>z.amount)));
  if(M.mes(h).total!==debe) ve(caso+": el mes",id,M.mes(h).cobros.map(q=>[q.imp,q.pag]));
}
// Tres nuevos y solo uno firme; el nuevo y el de antes a turnos; y todo retenido: nada de eso son dos cobros seguidos y firmes.
for(const base of [12.99,45]) for(const [pn,k] of PRE) for(const [cn,[A,B]] of Object.entries(CTA)) for(const E of [{status:"PDNG"},{status:undefined,obPending:true}]) for(const caso of ["uno firme y dos retenidos","dos retenidos y uno firme","a turnos","todo retenido"]){
  const x=r2(base*k), C={category:"suscripciones"}, id=[base,pn,cn,caso,J(E)].join(" · "), va=(i,a,b,o)=>serie("NETFLIX.COM",20,i,a,b,Object.assign({},C,o)), R=Object.assign({},B,E);
  if(caso==="a turnos"&&pn==="igual") continue;
  const f=caso==="todo retenido"?va(base,h-6,h,Object.assign({},A,E)):caso==="a turnos"?va(base,h-6,h-3,A).concat(va(x,h-2,h-2,B),va(base,h-1,h-1,A),va(x,h,h,B)):va(base,h-6,h-3,A).concat(caso[0]==="u"?va(x,h-2,h-2,B).concat(va(x,h-1,h,R)):va(x,h-2,h-1,R).concat(va(x,h,h,B)));
  const s=estado(f); s.expenses.forEach((e,i)=>e.extId="R"+i); n++; const M=modelo(V,s), it=M.items.filter(q=>q.viva), dic=M.mes(h).cobros, de=it.filter(q=>q.serie.filas.some(z=>z.amount===base));
  if(dic.some(q=>q.pag&&q.fila&&(q.fila.status==="PDNG"||q.fila.obPending))) ve(caso+": una retención sale cobrada",id,dic.map(q=>[q.imp,q.pag]));
  if(caso==="todo retenido"){ if(it.length&&M.mes(h).total!==base) ve(caso+": el mes",id,dic.map(q=>[q.imp,q.pag])); continue; }
  // Si la de antes ya no está viva y la 337 enseña la nueva sola, igual; lo que no puede es heredarla con un solo cobro firme.
  if(pn!=="igual"&&(de.length>1||de.some(q=>q.serie.ultimo!==base||q.serie.filas.some(z=>z.amount===x&&caso!=="a turnos"))||!de.length&&!novel(P,s).some(q=>q.amount===x))) ve(caso+": cambia el precio",id,it.map(q=>[q.serie.ultimo,q.serie.filas.map(z=>z.amount)]));
}
if(di){ console.log(n,"casos, rojos",mal,J(c),"sin serie en ninguna de las dos:",[...nada].join(" ")); for(const [q,v] of Object.entries(dif)) console.log(" ",q,v.size,[...v].slice(0,40).join(" | ")); } return {n,mal,uso:c}; }

if(process.argv[1].endsWith("c7.mjs")) process.exitCode=corre(await arbol(CAND),true).mal?1:0;
