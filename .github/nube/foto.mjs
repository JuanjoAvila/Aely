// La foto: todo lo que Chatin mira de una cartera, por componente y por movimiento.
import { copia, N } from "./arnes.mjs";
const r2=x=>x==null||!isFinite(x)?null:Math.round(x*100)/100;
export function foto(v,s0,t){
  const c=v.c; if(t) c.__ahora=t; const s=Object.assign({},s0), F={}, d=new Date(c.__ahora), Y=d.getFullYear(), M=d.getMonth()+1, D=d.getDate();
  const P=typeof c.planReparto==="function"?c.planReparto(s,{}):null; if(!P) throw new Error("planReparto no responde");
  F.recibos=r2(P.rec/100); F.gastado=r2(P.gastado/100); F.libre=P.libre==null?null:r2(P.libre/100); F.entra=r2((P.entra||0)/100);
  const L=typeof c.limiteSugerido==="function"?c.limiteSugerido(s,c.__ahora):null; F.limite=L&&L.c!=null?r2(L.c/100):null;
  const m=c.monthBudgetStats(s,c.__ahora); F.mes=r2(m.spent); F.ingresos=r2(m.income);
  F.patrimonio=null; F.cuentas=null; if(v.totales) try{ const T=v.totales(s); F.patrimonio=r2(T.netWorth); F.cuentas=r2(T.liquid); }catch(e){ F.sinPatrimonio=e.message; }
  F.categorias={}; (c.categorySpentByMonth(s,c.__ahora)||[]).forEach(x=>{ const k=x.cat||x.id||x.category||x.key; const g=r2(x.spent!=null?x.spent:x.total); if(k&&g) F.categorias[k]=r2((F.categorias[k]||0)+g); });
  F.pagados={}; (s.fixed||[]).filter(f=>f&&f.id).forEach(f=>{ const l=[]; for(let i=0;i<5;i++){ let y=Y,mm=M-i; if(mm<1){ mm+=12; y--; } const H=i?new Date(y,mm,0).getDate():D; let p=null; try{ p=c.fixedPaymentState(s,f,y,mm,H); }catch{} if(p&&p.paid) l.push(y+"-"+String(mm).padStart(2,"0")); } F.pagados[f.id]=l.reverse().join(" "); });
  const fuera=typeof c.repCuotasSinEnlazar==="function"?c.repCuotasSinEnlazar(s):null; F.filas={};
  (s.expenses||[]).forEach(e=>{ if(!e||!e.id) return; const cuenta=!!c.expenseCountsBudget(e,s)&&!(fuera&&fuera.has&&fuera.has(e)); F.filas[N(e.id)]={cuenta,cat:e.category,div:!!e.dividendo||!!e.reinversion,recibo:e.reciboId||"",imp:e.amount}; });
  return F;
}
const orden=o=>JSON.stringify(Object.keys(o||{}).sort().map(k=>[k,o[k]]));
export const CIFRAS=["recibos","gastado","libre","entra","limite","mes","ingresos","patrimonio","cuentas"];
/* Diferencias entre dos fotos de la MISMA cartera, por componente. */
export function dif(A,B){
  const l=[]; CIFRAS.forEach(k=>{ if(A[k]!==B[k]) l.push({k,a:A[k],b:B[k]}); });
  ["categorias","pagados"].forEach(q=>{ new Set([...Object.keys(A[q]),...Object.keys(B[q])]).forEach(k=>{ const a=A[q][k]||(q==="pagados"?"":0), b=B[q][k]||(q==="pagados"?"":0); if(a!==b) l.push({k:q+":"+k,a,b}); }); });
  new Set([...Object.keys(A.filas),...Object.keys(B.filas)]).forEach(id=>{ const a=A.filas[id],b=B.filas[id]; if(!a||!b){ l.push({k:"fila:"+id,a:a?"está":"no está",b:b?"está":"no está"}); return; }
    if(a.cuenta!==b.cuenta) l.push({k:"cuenta:"+id,a:a.cuenta?"cuenta":"no cuenta",b:b.cuenta?"cuenta":"no cuenta"}); ["cat","div","recibo"].forEach(x=>{ if(a[x]!==b[x]) l.push({k:x+":"+id,a:String(a[x]),b:String(b[x])}); }); });
  return l;
}
export const igual=(a,b)=>orden(a)===orden(b);
/* Los tres números que salen en la pantalla, para la tabla. */
export const tres=F=>[F.recibos,F.gastado,F.libre].map(x=>x==null?"—":String(x).replace(".",",")).join("/");
export { copia };
