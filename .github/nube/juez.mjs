// El juez: compara la nueva con la publicada y con lo que de verdad pasó, componente a componente.
import { foto, dif, tres } from "./foto.mjs"; import { HOY } from "./carteras.mjs";
const n2=x=>x==null?"nada":typeof x==="number"?String(x).replace(".",","):String(x);
/* verdad: {recibos,gastado,libre,limite,patrimonio…, cuenta:{id:bool}, grupo:{ids,min,max}, pagados:{recibo:"2026-11"}, cat:{id:x}, categorias:{cat:€}} */
export function juzga(A,B,V={}){
  const peor=[],mejor=[]; const anota=(que,a,b,v,mal)=>{ if(a===b) return; (mal?peor:mejor).push({que,a:n2(a),b:n2(b),v:n2(v)}); };
  ["recibos","gastado","libre","entra","mes","ingresos","patrimonio","cuentas"].forEach(k=>{ if(!(k in V)) return; const a=A[k],b=B[k],v=V[k]; if(a===b) return;
    const e=x=>x===v?0:x==null||v==null?1e9:Math.abs(x-v); const ea=e(a),eb=e(b); anota(k,a,b,v,eb>ea||(eb===ea&&(k==="libre"?b>a:b<a))); });
  if("limite" in V&&A.limite!==B.limite){ const v=V.limite, pasa=x=>x!=null&&(v==null||x>v); if(pasa(B.limite)&&(A.limite==null||B.limite>A.limite||!pasa(A.limite))) anota("límite",A.limite,B.limite,v,true); else if(pasa(A.limite)) anota("límite",A.limite,B.limite,v,false); }
  if(V.grupo){ const q=F=>V.grupo.ids.filter(i=>F.filas[i]&&F.filas[i].cuenta).length, a=q(A),b=q(B), e=x=>x<V.grupo.min?V.grupo.min-x:x>V.grupo.max?x-V.grupo.max:0;
    if(a!==b&&e(a)!==e(b)) anota("cuentan de "+V.grupo.ids.join("+"),a,b,V.grupo.min===V.grupo.max?V.grupo.min:V.grupo.min+"-"+V.grupo.max,e(b)>e(a)); }
  Object.entries(V.cuenta||{}).forEach(([id,v])=>{ const q=F=>!!(F.filas[id]&&F.filas[id].cuenta); const a=q(A),b=q(B); if(a!==b) anota("cuenta "+id,a?"sí":"no",b?"sí":"no",v?"sí":"no",b!==v); });
  Object.entries(V.cat||{}).forEach(([id,v])=>{ const q=F=>F.filas[id]?F.filas[id].cat:"no está"; const a=q(A),b=q(B); if(a!==b&&(a===v||b===v)) anota("categoría "+id,a,b,v,b!==v); });
  Object.entries(V.npagados||{}).forEach(([id,v])=>{ const q=F=>(F.pagados[id]||"").split(" ").filter(Boolean).length, a=q(A),b=q(B); if(a!==b&&Math.abs(a-v)!==Math.abs(b-v)) anota("meses pagados de "+id,a+" ("+A.pagados[id]+")",b+" ("+B.pagados[id]+")",v,Math.abs(b-v)>Math.abs(a-v)); });
  Object.entries(V.pagados||{}).forEach(([id,v])=>{ const a=A.pagados[id]||"",b=B.pagados[id]||""; if(a!==b&&(a===v||b===v)) anota("pagados "+id,a||"ninguno",b||"ninguno",v||"ninguno",b!==v); });
  return {peor,mejor,otras:peor.length||mejor.length?[]:dif(A,B)};
}
export function mesa(base,nueva,busca){
  const M={fam:{},fallos:[],toca:(que,dato)=>!busca||(que+" "+dato).toLowerCase().includes(busca.toLowerCase())};
  const f=q=>M.fam[q]=M.fam[q]||{casos:0,peor:[],igual:0,mejor:[],sinVerdad:[],ms:0};
  /* caso: {fam, que, dato, tam, haz:(v)=>estado | {s,t}, conBase:true si el estado lo hace siempre la publicada, verdad} */
  M.caso=k=>{ if(!M.toca(k.que,k.dato)) return null; const F=f(k.fam); let a,b,ea,eb; const una=v=>{ v.c.__ahora=k.t||HOY; const r=k.haz(v), s=r&&r.s?r.s:r; return foto(v,s,r&&r.t||k.t||HOY); };
    try{ a=una(base); }catch(e){ ea=e; } try{ b=una(nueva); }catch(e){ eb=e; }
    if(ea){ M.fallos.push(k.fam+" · "+k.que+": la publicada no puede con el caso ("+ea.message+")"); return null; }
    F.casos++; if(eb){ F.peor.push({que:k.que,dato:k.dato,tam:k.tam||0,det:[{que:"se rompe",a:"funciona",b:eb.message.slice(0,60),v:""}],a:tres(a),b:"error"}); return null; }
    const V=typeof k.verdad==="function"?k.verdad(a,b):k.verdad, r=juzga(a,b,V); M.apunta(k,r,tres(a),tres(b)); return {a,b,r}; };
  /* Para lo que no es una foto (vaivenes, móviles, topes): el veredicto llega hecho. */
  M.apunta=(k,r,a,b)=>{ const F=f(k.fam); if(k.suelto) F.casos++; const q={que:k.que,dato:k.dato,tam:k.tam||0,det:r.peor.length?r.peor:r.mejor,a,b,otras:r.otras}; if(r.peor.length) F.peor.push(q); else if(r.mejor.length) F.mejor.push(q); else { F.igual++; if(r.otras&&r.otras.length) F.sinVerdad.push(q); } };
  M.falla=(fam,e)=>{ f(fam); M.fallos.push(fam+": "+(e&&e.message||e)); };
  return M;
}
