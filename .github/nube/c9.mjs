// C9: en un recibo fijo manda Recibos. La MISMA operación (pasar a Recibos) con precios que cambian, y el calendario pide lo que pide Plan. Datos inventados.
// node c9.mjs [mutantes]: con «mutantes», cada fallo a propósito tiene que dar rojo.
import { arbol,pon,modelo,acciones,estado,serie,fila,copia,ym,r2,CAND } from "./lib.mjs";
const J=JSON.stringify, h=ym(2026,12);
export function corre(V,di){
  let n=0,mal=0,sueltos=0,pendientes=0; const cu={}; const ok=(q,b,x)=>{ if(!b){ mal++; cu[q]=(cu[q]||0)+1; if(di&&cu[q]<4) console.log("ROJO",q,J(x)); } };
  const suma=l=>r2(l.reduce((t,q)=>t+q.imp,0)), plan=(s,k,d)=>V.planChargesMonth(s,k%12+1,Math.floor(k/12),d);
  const mira=(s,id,hoyK,hoyD)=>{ const M=modelo(V,s);
    for(let k=hoyK;k<=hoyK+3;k++){ const cob=M.mes(k).cobros.filter(q=>q.item.fijo), falta=cob.filter(q=>!q.pag), p=plan(s,k,k===hoyK?hoyD:0), pp=p.pendingBills.filter(b=>String(b.id).startsWith("fixed_"));
      ok("total por pagar distinto de Plan",suma(falta)===r2(pp.reduce((t,b)=>t+b.amount,0)),[id,k-hoyK,falta.map(q=>[q.dia,q.imp]),pp.map(b=>[b.day,b.amount])]);
      ok("día distinto de Plan",J(falta.map(q=>q.dia).sort())===J(pp.map(b=>b.day).sort()),[id,k-hoyK]);
      ok("total del mes",r2(M.mes(k).total||0)===suma(M.mes(k).cobros.filter(q=>!q.pag&&!q.dentro)),[id,k-hoyK]);
      if(k!==hoyK) continue;
      s.fixed.forEach(f=>{ const m=k%12+1,y=Math.floor(k/12),st=V.fixedEstadoMes(s,f,y,m,hoyD), l=cob.filter(q=>q.item.fijo.id===f.id), pag=l.filter(q=>q.pag&&!q.suelto), su=l.filter(q=>q.suelto); sueltos+=su.length; pendientes+=l.filter(q=>!q.pag).length;
        if(p.pendingBills.concat(p.paidBills).some(b=>b.id==="fixed_"+f.id)){ ok("estado distinto de Recibos",st.paid?pag.length===1&&l.every(q=>q.pag):!pag.length&&l.filter(q=>!q.pag).length===1,[id,st.paid,l.map(q=>[q.imp,q.pag,!!q.suelto])]);
          if(st.paid&&!st.aMano&&su.length) ok("el mismo cobro dos veces",pag[0].fila||!su.some(q=>q.imp===pag[0].imp),[id,l.map(q=>[q.dia,q.imp,!!q.suelto])]); }
        ok("el importe del cobro aparte es el del banco",su.every(q=>q.imp===q.fila.amount),[id]); }); }
    return M; };
  const PRE={"12,99-13,49-13,99":[12.99,12.99,12.99,12.99,13.49,13.99],"tres precios en tres ciclos":[12.99,13.49,13.99],"estable dos veces":[12.99,12.99,12.99,13.99,13.99],"igual":[12.99,12.99,12.99,12.99],"baja y baja":[13.99,13.99,13.99,13.49,12.99],"a turnos":[12.99,13.99,12.99,13.99,12.99,13.99],"salto grande":[10,10,10,20,40],"céntimo":[12.99,12.99,12.99,13,13.01],"un salto suelto":[12.99,12.99,12.99,12.99,13.99]};
  const CTA=[["misma",{obAcc:"a1"},{obAcc:"a1"}],["otra",{obAcc:"a1"},{obAcc:"a2"}],["sin saber",{},{}],["otro banco",{obAcc:"a1"},{obAcc:"b1",ent:"sabadell"}]];
  const ULT={firme:{},retenida:{status:"PDNG"}}, EXTRA={nada:[],independiente:[5],"otro igual":["=" ]};
  for(const [HOY,hk,hd] of [["2026-12-23T12:00:00Z",h,23],["2026-12-31T12:00:00Z",h,31],["2027-01-01T12:00:00Z",h+1,1],["2027-01-29T12:00:00Z",h+1,29],["2027-02-28T12:00:00Z",h+2,28]]) for(const dia of [1,3,20,27,31]) for(const [pn,l] of Object.entries(PRE)) for(const [cn,A,B] of CTA) for(const [un,U] of Object.entries(ULT)) for(const [en,ex] of Object.entries(EXTRA)) for(const ext of [false,true]){
    pon(V,HOY); const tope=dia<=hd?hk:hk-1, C={category:"suscripciones"}, fs=l.flatMap((x,i)=>serie("NETFLIX.COM",dia,x,tope-l.length+1+i,tope-l.length+1+i,Object.assign({},C,i===l.length-1?B:A)));
    Object.assign(fs[fs.length-1],U); ex.forEach(x=>fs.push(...serie("NETFLIX.COM",Math.min(dia,hd),x==="="?l[l.length-1]:x,hk,hk,Object.assign({},C,A))));
    const s=estado(fs,{accounts:[{id:"a1",ent:"revolut",role:"fijos",value:900},{id:"a2",ent:"revolut",role:"diario",value:300}]}); s.expenses.forEach((e,i)=>e.extId="R"+i);
    if(ext) s.bankTx=s.expenses.slice(-3).map(e=>({id:e.extId,ent:e.ent,date:e.date.slice(0,10),amount:e.amount,merchant:e.merchant,status:e.status,acc:e.obAcc}));
    const id=[HOY.slice(0,10),"día "+dia,pn,cn,un,en,ext?"con extracto":"sin extracto"].join(" · "), g=x=>r2(V.monthBudgetStats(x,null,null,"split").spent);
    const it=modelo(V,s).items.filter(i=>i.viva&&!i.fijo)[0]; if(!it) continue; const b={s:copia(s)}; acciones(V,b).recibo(it,"sub"); n++;
    const g1=g(b.s), a=J(b.s); mira(b.s,id,hk,hd); ok("mirar escribe",J(b.s)===a,[id]); ok("Gastos",g(b.s)===g1,[id]);
    // Lo enlaza él en la ficha del gasto: Recibos lo da por pagado, y el calendario también.
    const e=b.s.expenses.filter(x=>x.date.slice(0,7)===HOY.slice(0,7)&&x.status!=="PDNG").at(-1), f=b.s.fixed[0]; if(e&&f&&V.linkFixedPayment){ const z=V.linkFixedPayment(copia(b.s),e.id,f.id,Math.floor(hk/12),hk%12+1,hd); if(z) mira(z,id+" · enlazado",hk,hd); }
    if(f){ const z=copia(b.s); z.fixed[0].pagadoAMano={[hk+1]:Math.min(dia,hd)}; mira(z,id+" · a mano",hk,hd); }
  }
  if(di) console.log(n,"casos, rojos",mal,J(cu),"cobros aparte",sueltos,"recibos pendientes",pendientes); return {n,mal,cu};
}
if(process.argv[1].endsWith("c9.mjs")){
  if(process.argv[2]!=="mutantes") process.exitCode=corre(await arbol(CAND),true).mal?1:0;
  else { const F="src/lazy/calendario-logica.js", M=[["el cobro paga sin preguntar","if(out.length&&ym>=hoy.ym&&toca&&mio!=null){","if(false){"],["la marca a mano no cuenta","st=fixedEstadoMes(s,f","st=fixedPaymentState(s,f"],["el aparte cuenta como pago","{ c.suelto=true; c.imp=c.fila.amount; }","{}"],["el recibo no sale pendiente","return out.concat(cobro(it,cleanDay(pago?pago.day:dia)","return pago?out:out;(cobro(it,cleanDay(pago?pago.day:dia)"],["sin buscar su copia en Gastos","r.e===st.expense||!!con&&","false&&"]];
    let mal=0; for(const [q,a,b] of M){ const V=await arbol(CAND,(f,s)=>{ if(f!==F) return s; if(s.split(a).length!==2) throw new Error("ANCLA "+q); return s.replace(a,()=>b); }), r=corre(V,false); if(!r.mal) mal++; console.log(r.mal?"BIEN":"MAL ",q,r.mal,J(r.cu)); } process.exitCode=mal?1:0; }
}
