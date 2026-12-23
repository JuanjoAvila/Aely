// C6: la identidad del cobro (NO de Chatin a 62a66863e). Mismo banco y dos cuentas, 1/2/3 cobros, retención, compra suelta, subida de verdad,
// paso a Recibos, vuelta a la publicada, regreso y Deshacer. Publicada contra candidata. Datos inventados. `node c6.mjs mutantes` rompe cada regla.
import { arbol,pon,modelo,novel,acciones,cifras,estado,serie,copia,ym,r2,CAND,PUB } from "./lib.mjs";
const P=await arbol(PUB), J=JSON.stringify, h=ym(2026,12), HOY="2026-12-23T12:00:00Z";
export function corre(V,di){
  let n=0, mal=0; const uso={}, ok=(b,x,ex)=>{ n++; if(!b){ mal++; const k=x.split(" ")[0]; uso[k]=(uso[k]||0)+1; if(di&&uso[k]<4) console.log("ROJO",x,ex===undefined?"":J(ex).slice(0,300)); } };
  const CTA={misma:{obAcc:"a1"},otra:{obAcc:"a2"},"sin cuenta":{},"otro banco":{obAcc:"a3",ent:"sabadell"}}, EST={BOOK:{},PDNG:{status:"PDNG"},obPending:{status:undefined,obPending:true}};
  for(const [cn,C] of Object.entries(CTA)) for(const [en,E] of Object.entries(EST)) for(const nuevo of [13.49,15.99,19.99]) for(const cu of [1,2,3]) for(const dia of [18,20,22]) for(const sigue of [false,true]) for(const vieja of [{obAcc:"a1"},{}]){
    pon(V,HOY); pon(P,HOY); const id=[cn,en,nuevo,"x"+cu,"día",dia,sigue?"a la vez":"seguidas",vieja.obAcc?"":"vieja sin cuenta"].join(" ");
    const s=estado(serie("NETFLIX.COM",20,12.99,h-7,sigue?h:h-cu,Object.assign({category:"suscripciones"},vieja)).concat(serie("NETFLIX.COM",dia,nuevo,h-cu+1,h,Object.assign({category:"suscripciones"},C,E))),
      {accounts:[{id:"a1",ent:"revolut",role:"fijos",value:900},{id:"a2",ent:"revolut",role:"diario",value:300}]}); s.expenses.forEach((e,i)=>{ e.extId="REF-"+i; });
    const j0=J(s), M=modelo(V,s), vis=novel(P,s); ok(J(cifras(P,s))===J(cifras(V,s)),"cifras "+id); ok(J(s)===j0,"escribe "+id);
    vis.forEach(x=>ok(M.items.some(i=>i.serie&&i.serie.claves.concat(i.serie.mkey).includes(x.key)),"visible "+id,x.key));
    const suya=cn==="misma"&&!!vieja.obAcc&&en==="BOOK", casi=nuevo===13.49;
    // De baja con la publicada antes de que llegue el cobro: después, a la vista o de baja igual que en ella.
    if(!sigue){ const q={s:copia(s)}; q.s.expenses=q.s.expenses.slice(0,-cu); pon(P,"2026-09-25T12:00:00Z"); const v0=novel(P,q.s)[0]; if(v0){ acciones(P,q).baja(v0); q.s.expenses=copia(s.expenses); } pon(P,HOY);
      if(v0){ const pub=novel(P,q.s).map(x=>x.key), M3=modelo(V,q.s); pub.forEach(k=>ok(M3.items.some(i=>i.serie.claves.includes(k)&&!(i.baja&&!i.vuelve)),"vuelve-de-baja "+id,[pub,M3.items.map(i=>[i.key,i.baja,i.vuelve])]));
        if(!pub.length&&!suya) ok(M3.items.every(i=>i.baja&&!i.vuelve),"sigue-de-baja "+id,M3.items.map(i=>[i.key,i.baja,i.vuelve])); } }
    for(const it of M.items){
      const f=it.serie.filas, cs=new Set(f.map(r=>[r.e.ent,r.e.obAcc||""].join())), dos=cs.size>1&&vieja.obAcc&&cn!=="sin cuenta";
      // Dos cuentas conocidas en la misma serie: solo lo que el detector ya daba por una (importe casi igual y tres cobros o más).
      if(dos) ok(casi&&(cu>2||sigue),"mezcla cuentas "+id,f.map(r=>[r.e.obAcc,r.amount]));
      if(cu<3&&!sigue&&!suya&&!(casi&&cn==="sin cuenta"&&cu>1||casi&&!vieja.obAcc&&cn!=="otro banco"&&cu>1)) ok(it.serie.ultimo===12.99,"precio "+id,it.serie.ultimo);
      if(suya&&cu>1&&!sigue) ok(it.serie.ultimo===nuevo,"subida "+id,it.serie.ultimo);
      if(suya&&cu===1&&!sigue) ok(it.serie.ultimo===12.99,"suelto "+id,it.serie.ultimo);
      if(!casi&&cu<3&&!sigue&&!suya) ok(M.mes(h).total===12.99&&M.mes(h+1).total===12.99,"por-pagar "+id,[M.mes(h).total,M.mes(h+1).total]);
      // Pasar a Recibos: el mismo recibo que hacía la publicada; solo cambia si el precio nuevo es suyo y se sabe.
      const x=vis.find(q=>it.serie.claves.includes(q.key)); if(!x) continue;
      const bp={s:copia(s)}, bv={s:copia(s)}; acciones(P,bp).recibos(x,String(x.amount)); acciones(V,bv).recibo(it,"sub"); const fp=bp.s.fixed[0], fv=bv.s.fixed[0];
      const mira=(c,q)=>{ const a=c.planChargesMonth(q,1,2027,0); return [r2(a.pendingBillsTotal),r2(c.monthBudgetStats(q,c.__ahora,null,"split").spent)]; };
      if(!suya&&!(casi&&(cu>1||sigue))){ ok(fv.amount===fp.amount,"recibo "+id,[fp.amount,fv.amount]); ok(J(mira(P,bp.s))===J(mira(V,bv.s)),"gastos "+id,[mira(P,bp.s),mira(V,bv.s)]); }
      ok(f.some(r=>r.amount===fv.amount),"cobrado "+id,fv.amount);
      // Vuelta a la publicada con lo escrito, regreso y Deshacer.
      const pu=copia(P.slimForCloud(bv.s)); pu.expenses=copia(bv.s.expenses); ok(J(cifras(P,pu))===J(cifras(V,bv.s)),"vuelta "+id); ok(J(modelo(V,pu).items.map(i=>[i.key,i.nombre]))===J(modelo(V,bv.s).items.map(i=>[i.key,i.nombre])),"regreso "+id);
      bv.snack.d(); ok(J(cifras(V,bv.s))===J(cifras(V,s))&&J(modelo(V,bv.s).items.map(i=>[i.key,i.clave]))===J(M.items.map(i=>[i.key,i.clave])),"deshacer "+id);
      for(const q of ["baja","suelto"]){ const b={s:copia(s)}; acciones(V,b)[q](it); const M2=modelo(V,b.s), z=M2.items.find(i=>i.key===it.key); ok(q==="baja"?z&&z.baja&&!z.vuelve:!z,q+" "+id,z&&[z.baja,z.vuelve]);
        ok(q==="baja"||M2.items.length===M.items.length-1,"solo-esa "+id); if(q==="baja") ok(!novel(P,b.s).some(z=>it.serie.claves.includes(z.key)),"baja-en-la-publicada "+id); b.snack.d(); ok(J(modelo(V,b.s).items.map(i=>[i.key,i.clave,!!i.baja]))===J(M.items.map(i=>[i.key,i.clave,!!i.baja])),"deshacer-"+q+" "+id); }
    }
  }
  if(di) console.log(J(uso),"comprobaciones",n,"rojos",mal); return {n,mal,uso};
}
const MUT=[["la cuenta no se mira","return x&&y?x===y:null;","return true;"],["sin cuenta vale como la misma","return x&&y?x===y:null;","return x&&y?x===y:true;"],["la retención vale","return !e.obPending&&!obIsPending(e);","return true;"],
  ["un suelto basta","(recAmtClose(ult(v).amount,r.amount)&&(!csFijo(v.filas)||csCent(ult(v).amount)===csCent(r.amount))||resto.some(","(true||resto.some("],["las parecidas de otra cuenta se quedan",").length>=3) van.push(r);",").length>=1) van.push(r);"],["el último, sea de quien sea","const fijo=csFijo(van), suyos","const fijo=false, suyos"],
  ["la subida de su cuenta no se une","&&csCuenta(ult(v).e,r.e); };","&&false; };"],["la baja no mira lo visto","x.lastMs=Math.max(ult(x).ms,x.visto)","x.lastMs=ult(x).ms"],
  ["un parecido suelto basta","if(!fijo) return van.push(r);","return van.push(r);"],["el viejo por medio no se mira","&&!tras.some(function(o){ return de(o)&&o.ms<=sig.ms+medio; })",""],["el mismo día vale de segundo","return o.ms-r.ms>medio;","return o!==r;"],
  ["lo retenido da el mes por pagado","return csFirme(r.e)&&csYmDe(","return csYmDe("],["una serie de un cobro se une","x.filas.length>1&&csFirme(x.filas[0].e)&&casa(","casa("],["el parecido suelto entra por fuera","(!csFijo(v.filas)||csCent(ult(v).amount)===csCent(r.amount))","true"]];
if(process.argv[2]==="mutantes"){ let vivos=0; for(const [n,a,b] of MUT.filter(m=>!process.argv[3]||m[0].includes(process.argv[3]))){ let puesto=0; const V=await arbol(CAND,(f,s)=>{ if(!f.endsWith("calendario-logica.js")) return s; if(s.split(a).length!==2) throw new Error("ancla "+n); puesto++; return s.replace(a,()=>b); }); let r=corre(V); if(!r.mal){ const { corre:c7 }=await import("./c7.mjs"); r=c7(V); } if(!r.mal) vivos++; console.log(r.mal?"ROJO ":"VIVO ",n,J(r.uso)); } console.log("mutantes",MUT.length,"vivos",vivos); process.exitCode=vivos?1:0; }
else process.exitCode=corre(await arbol(process.argv[2]||CAND),true).mal?1:0;
