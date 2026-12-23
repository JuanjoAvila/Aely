// 5 · TOPES: N−1, N y N+1 decisiones (no entradas) en cada lista con límite. La más vieja que la publicada aún recuerda no se puede perder.
import { copia, movil, Z, U } from "./arnes.mjs"; import { foto, tres } from "./foto.mjs";
import { cartera, rec, banco, mano, extracto, lee, pon, frio, D, HOY, YM } from "./carteras.mjs";
export function topes(M,base,nueva){
  const N=(n,x)=>base.k(n)||x, mide=(que,dato,tam,f)=>{ if(!M.toca(que,dato)) return; let a,b; try{ a=f(base); }catch(e){ M.falla("topes",que+": la publicada no puede ("+e.message+")"); return; } const k={fam:"topes",suelto:1,que,dato,tam};
    try{ b=f(nueva); }catch(e){ M.apunta(k,{peor:[{que:"se rompe",a:"funciona",b:e.message.slice(0,80),v:""}],mejor:[],otras:[]},a.t||"—","error"); return; }
    const p=[],j=[]; for(const q of Object.keys(a.v)) if(a.v[q]!==b.v[q]) (b.v[q]<a.v[q]?p:j).push({que:q,a:a.v[q],b:b.v[q],v:a.debe?a.debe[q]:""}); M.apunta(k,{peor:p,mejor:j,otras:[]},a.t||"—",b.t||"—"); };
  const cargo=(acc,ref)=>banco("b",D(26),50,"Empresa Ejemplo SA","otros",{obAcc:acc,extId:ref,possibleDup:true,possibleDupOf:"a"}), recuerda=(v,s,e)=>v.c.avisoYaEmparejado(v.c.avisosEmparejados(s),e)?1:0;
  // 5.1 «Es el mismo»: la lista de vínculos. Llena de decisiones viejas y una más con la versión que se prueba.
  const G=N("GEMELOS_MAX",500);
  for(const n of [G-2,G-1,G,G+1]) mide("«es el mismo» con la lista de vínculos casi llena",`recibo Luz 50 € cobrado y su apunte a mano ya emparejado, ${n-1} vínculos viejos más, y él confirma otro («Compra Z» 20 €)`,Math.abs(n-G),v=>{
    let s=lee(base,cartera(base,{recibos:[rec("Luz","luz")]}),[extracto("ref-b",D(26),50,"Empresa Ejemplo SA")]); s=base.c.resolvePossibleDup(pon(s,mano("a",D(28),50,"Luz","luz"),cargo("ES1","ref-b")),U("b"),true); const a=s.expenses.find(e=>e.id===U("a"));
    s=Object.assign({},s,{gemelos:(s.gemelos||[]).concat(Array.from({length:n-(s.gemelos||[]).length},(_,i)=>({avisoId:"hist-"+i,aviso:"2025-01-01|1|Aviso"+i+"|hist-"+i,banco:"2025-01-01|1|Banco"+i})))});
    s=pon(s,mano("z",D(28),20,"Compra Z","ocio"),banco("zb",D(28),20,"Compra Z SL","ocio",{possibleDup:true,possibleDupOf:"z"})); v.c.__ahora=HOY; s=v.c.resolvePossibleDup(s,U("zb"),true); const F=foto(v,s,HOY);
    return {v:{"recuerda el vínculo más viejo":recuerda(v,s,a),"recuerda el último":recuerda(v,s,s.expenses.find(e=>e.id===U("z")))},t:tres(F)}; });
  // Las mismas decisiones, tomadas TODAS con la versión que se prueba: cuántas caben.
  mide("cuántos «es el mismo» caben",`${G+1} respuestas «es el mismo» seguidas, cada una con su apunte y su cargo`,3,v=>{ v.c.__ahora=HOY; let s=cartera(v,{}); const A=[]; for(let i=0;i<=G;i++) A.push(mano("a"+i,D(1+i%28),1+i/100,"Apunte "+i,"ocio"));
    s=pon(s,...A); const vivos={}; for(let i=0;i<=G;i++){ s=pon(s,banco("b"+i,D(1+i%28),1+i/100,"Cargo "+i,"ocio",{possibleDup:true,possibleDupOf:"a"+i})); v.c.__ahora=HOY+i*1000; s=v.c.resolvePossibleDup(s,U("b"+i),true); if([G-2,G-1,G].includes(i)){ const q=v.c.avisosEmparejados(s); vivos["recuerda de "+(i+1)]=A.slice(0,i+1).filter(e=>v.c.avisoYaEmparejado(q,e)).length; } }
    return {v:vivos}; });
  // 5.2 «No es este recibo»: cada respuesta guarda varias claves; lo que cuenta es cuántas respuestas siguen valiendo.
  const Q=N("RECIBO_NO_MAX",400);
  mide("cuántos «no es este recibo» caben",`${Q+1} cargos de 50 € que él suelta del recibo Luz, uno detrás de otro`,3,v=>{ let s=cartera(v,{recibos:[rec("Luz","luz")]}); const A=[]; for(let i=0;i<=Q;i++) A.push(banco("c"+i,D(1+i%28),50,"Luz "+i,"luz")); const vivos={}, corte=[Q/4,Q/2-1,Q/2,Q/2+1,Q-1,Q].map(Math.floor);
    for(let i=0;i<=Q;i++){ v.c.__ahora=HOY+i*1000; const e=A[i], ident=v.c.reciboNoIdentidad?v.c.reciboNoIdentidad(e):v.c.fixedPaymentIdentity(v.c.expenseBankOf(e),e); const q=v.c.quitarCargoDeRecibo(Object.assign({},s,{expenses:[Object.assign({},e,{reciboId:"r-Luz"})]}),e.id,v.c.__ahora); if(!q||!q.state) throw new Error("quitarCargoDeRecibo no responde"); s=Object.assign({},s,{reciboNo:q.state.reciboNo,reciboNoAt:q.state.reciboNoAt}); e.__i=ident;
      if(corte.includes(i)) vivos["valen de "+(i+1)]=A.slice(0,i+1).filter(x=>v.c.reciboVetado(s,"r-Luz",x.__i,x.id)).length; } return {v:vivos}; });
  // 5.3 Borrados: los que siguen borrados aunque la nube los devuelva.
  const B=N("DELETED_MAX",500), H=N("DELETED_AT_MAX",200);
  mide("cuántos borrados se recuerdan",`${B+1} gastos del banco borrados uno a uno`,3,v=>{ const a={t:HOY}; let m=movil(v,cartera(v,{}),null,a); const A=[],vivos={}; for(let i=0;i<=B;i++){ const e=banco("d"+i,D(1+i%28),1+i/100,"Borrado "+i,"ocio"); A.push(e); m.state=Object.assign({},m.state,{expenses:[e]}); m.haz.borra(e.id); if([H-1,H,H+1,B-2,B-1,B].includes(i)){ const q=v.c.expenseDeletedSet(m.state); vivos["recuerda de "+(i+1)]=A.filter(x=>v.c.expenseIsTombstoned(x,q)).length; } } return {v:vivos}; });
  // 5.4 Pruebas de pago: con todos los meses ya ocupados, enlazar uno más no puede borrar otro.
  for(const dia of [1,5,15,28,29,30,31]) for(const cobro of [1,2,5,15,28]) for(const enl of [28,27,2]){ if(Math.min(Math.abs(cobro-dia),30-Math.abs(cobro-dia))>5) continue;
    mide("enlazar un cargo más con todos los meses pagados",`recibo Gimnasio 50 € día ${dia}, cobrado el día ${cobro} de los cinco últimos meses y guardado con la publicada; él enlaza un cargo de 50 € del día ${enl} de este mes`,dia===30?0:1,v=>{
      let s=cartera(base,{recibos:[rec("Gimnasio","deporte",{day:dia})]}); for(let i=4;i>=0;i--){ const f=D(cobro,-i),[y,m]=f.split("-").map(Number); base.c.__ahora=Z(D(Math.min(28,cobro+1),-i)+"T11:00:00Z"); s=lee(base,s,[extracto("ref-g"+i+"x",f,50,"Gimnasio")],y,m,Math.min(28,cobro+1)); }
      s=Object.assign({},s,{bankTx:[]}); const pag=q=>foto(v,q,HOY).pagados["r-Gimnasio"].split(" ").filter(Boolean); const antes=foto(base,s,HOY).pagados["r-Gimnasio"].split(" ").filter(Boolean).length;
      const m=movil(v,pon(s,banco("nuevo",D(enl),50,"Gimnasio Ejemplo","deporte")),null,{t:HOY}); m.haz.enlaza("nuevo","r-Gimnasio"); const F=foto(v,m.state,HOY); return {v:{"meses pagados":pag(m.state).length,"meses que ya estaban y siguen":Math.min(antes,pag(m.state).length)},t:tres(F)}; }); }
  // 5.5 Lo que viaja recortado a la nube: los históricos por cuenta.
  for(const campo of ["accountBalanceHistory","assetValueHistory"]) for(const n of [13,14,15,31]) mide("días de histórico que llegan a la nube",`${n} días en ${campo}`,2,v=>{ const s=cartera(v,{}); s[campo]={sb:Array.from({length:n},(_,i)=>({date:D(1+i%28,Math.floor(i/28)-1),d:D(1+i%28,Math.floor(i/28)-1),value:100+i,v:100+i}))}; const k=v.c.slimForCloud(s)[campo]; return {v:{"días":k&&k.sb?k.sb.length:0}}; });
  // 5.6 Límites nuevos o cambiados: si no tienen caso aquí, se dice; no se da por bueno.
  const lim=v=>{ const o={}; Object.entries(v.mod).forEach(([f,t])=>{ for(const m of t.matchAll(/\b([A-Z][A-Z0-9_]*(?:_MAX|_TOPE|_MESES))\s*=\s*(\d+)/g)) o[m[1]]=+m[2]; for(const m of t.matchAll(/([A-Za-z_.]+(?:\([^()\n]{0,40}\))?)\.slice\(-(\d+)\)/g)) if(+m[2]>=8) o[f+": "+m[1].slice(-40)+".slice(-"+m[2]+")"]=+m[2]; }); return o; };
  const a=lim(base), b=lim(nueva), con=["GEMELOS_MAX","RECIBO_NO_MAX","DELETED_MAX","DELETED_AT_MAX"], visto=process.argv.includes("--visto")?String(process.argv[process.argv.indexOf("--visto")+1]).split(";").map(x=>x.trim()):[];
  for(const k of Object.keys(b)) if(a[k]!==b[k]&&!con.includes(k)&&!visto.includes(k)) M.falla("topes",`límite ${a[k]==null?"nuevo":"cambiado ("+a[k]+" → "+b[k]+")"} sin caso propio: ${k}${a[k]==null?" = "+b[k]:""}. Prueba N−1, N y N+1 y repite con --visto "${k}"`);
}
