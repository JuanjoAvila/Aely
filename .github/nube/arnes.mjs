// Arnés: funciones REALES de un árbol de la app (publicado o candidato), nube y móviles de mentira. Datos inventados.
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { pathToFileURL } from "node:url";
export const copia=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
export const Z=t=>Date.parse(t);
/* En la app los ids son UUID y hay reglas que solo miran esos: cada nombre corto de las pruebas tiene el suyo. */
const NOMBRES=new Map(), hex=(x,n)=>x.toString(16).padStart(n,"0");
export const U=n=>{ if(NOMBRES.has(n)) return n; let a=2166136261,b=5381; for(const q of String(n)){ a=Math.imul(a^q.charCodeAt(0),16777619)>>>0; b=(Math.imul(b,33)+q.charCodeAt(0))>>>0; } const id=hex(a,8)+"-0000-4000-8000-"+hex(b,12); NOMBRES.set(id,String(n)); return id; };
export const N=id=>NOMBRES.get(id)||id;
export async function carga(root,nombre){
  const { loadPureLogic }=await import(pathToFileURL(path.join(root,"scripts/load-pure-logic.mjs")).href);
  const lee=f=>fs.readFileSync(path.join(root,f),"utf8").replaceAll("\r\n","\n");
  const orden=JSON.parse(lee("src/build-order.json")), mod=Object.fromEntries(orden.map(f=>[f,lee("src/modules/"+f)]));
  const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>orden.map(f=>mod[f]).join("\n")));
  c.__ahora=Z("2026-11-28T11:00:00Z");
  c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[c.__ahora])); } static now(){ return c.__ahora; } };
  const v={c,root,nombre,mod,avisos:[]};
  // Lo que vive dentro de la pantalla se saca por anclas; si el árbol no las tiene, se dice y se degrada.
  const saca=(que,f)=>{ try{ return f(); }catch(e){ v.avisos.push(que+": "+e.message); return null; } };
  const corta=(t,a,b,desde=0)=>{ const i=t.indexOf(a,desde), j=i<0?-1:t.indexOf(b,i+a.length); if(j<0) throw new Error("sin ancla "+a.trim().slice(0,40)); return t.slice(i,j); };
  const G=mod["04-tab-gastos.js"], A=mod["11-app-main.js"];
  v.totales=saca("patrimonio",()=>{ const x="const totals=useMemo(()=>{"; return vm.runInContext("(function(state){"+corta(A,x,"\n  },[").slice(x.length)+"\n})",c); });
  v.pantalla=saca("ficha del gasto",()=>{
    const k=corta(G,"  const noEsTraspaso=function(","\n  };\n")+"\n  };\n";
    const q=G.indexOf("subRekey(rekeyFixedPaymentExpense(Object.assign({},s,{"), q0=G.lastIndexOf("    set(function(s){",q); if(q<0||q0<0) throw new Error("sin ancla fecha");
    // Dos anclas: la publicada lleva el comentario; la rama de «corregir gasto» lo reescribe y ahí manda el `if` (23/12, avisado por aely)
    const fines=["    // Borrado y alta en la nube","    if(cloud.enabled()){ editCola.current.pend.push("].map(x=>G.indexOf(x,q0)).filter(i=>i>0); if(!fines.length) throw new Error("sin ancla de la subida del gasto");
    const edita=G.slice(q0,Math.min(...fines));
    return vm.runInContext("(function(leer,set,sube){ var showToast=function(){},withdrawalPending={current:{}},sourceActionBusy=function(){return false;},undoTimerRef={current:null},undoDeleteRef={current:null},setUndoDelete=function(){},keyOfE=keyOfExpense,setTimeout=function(){return 1;},clearTimeout=function(){},subirBorrado=function(b){sube.borra(b);},subirGasto=function(r){sube.alta(r);return Promise.resolve();};"
      +"cloud.enabled=function(){return true;};cloud.setExpenseCat=function(e,cat){sube.cat(e,cat);return Promise.resolve(0);};"
      +corta(G,"  const setSub=function(","  // Las órdenes de «Pregúntame»")
      +"return {setCat:setCat,no:function(ex){const state=leer();"+k+"noEsTraspaso(ex);},borra:function(ex){const state=leer();"+corta(G,"  const delExpense=function(","  const undoLastDelete=")+"delExpense(ex);return undoDeleteRef.current;},fecha:function(orig,newDay){const origDay=String(orig.date).slice(0,10),signed=orig.amount,soloNombreBanco=false,upd=Object.assign({},orig,{date:newDay}),state=leer(),dudosa=typeof edicionDudosa===\"function\"?edicionDudosa(state,orig,upd):false;"+edita+"sube.borra(orig);sube.alta(upd);}};})",c); });
  // Bajar el estado de la nube: el updater de `syncFromCloud`, tal cual.
  v.bajaEstado=saca("bajada del estado",()=>{
    const i=A.indexOf("          const localDeDu=prev._historyOwner"), j=A.indexOf("\n        },false);",i); if(i<0||j<0) throw new Error("sin ancla localDeDu");
    return vm.runInContext("(function(prev,cloudState,freshLogin,revision){var opts=null,du='u1',u='u1',cloudPack={updated_at:revision},cloudMergeKey={current:'__m'},read={pending:[],confirmed:[],at:Date.now()},sessionRef={current:{user:{id:'u1'}}};\n"+A.slice(i,j)+"\n})",c); });
  // Bajar las filas: el updater de `syncCloudExpenses`, tal cual, hasta devolver el estado.
  v.bajaFilas=saca("bajada de movimientos",()=>{
    const nk="const kept=hecha?hecha.kept:keepCategoryChoices(", i=A.indexOf(nk)>=0?A.indexOf(nk):A.indexOf("const kept=keepCategoryChoices("), j=A.indexOf("trasLeer({",i), k=A.indexOf(");\n",j); if(i<0||j<0||k<0||j-i>6000) throw new Error("sin ancla keepCategoryChoices");
    return vm.runInContext("(function(prev,incoming,readStartedAt,trasLeer){var hecha=null,cloudGemelos=[],leidas=incoming,identityScope=typeof expenseIdentityScopes==='function'?expenseIdentityScopes(prev.expenses||[],incoming):undefined;\n"+A.slice(i,k+2)+"\nreturn rec.state;})",c); });
  v.k=n=>{ try{ return vm.runInContext(n,c); }catch{ return undefined; } };
  return v;
}
export const nubeDe=(v,s)=>({filas:copia(s.expenses),blob:Object.assign(copia(v.c.slimForCloud(s)),{_savedAt:1}),rev:1});
/* Un móvil con su versión, su estado y la nube compartida. Sin red nada sube ni baja: los cambios de fila esperan en la cola. */
export function movil(v,state,nube,ahora){
  const c=v.c, m={v,state,nube,red:true,cola:[]};
  const reloj=()=>{ c.__ahora=ahora.t+=60000; };
  const enNube=e=>nube.filas.find(x=>x.id===e.id)||nube.filas.find(x=>c.keyOfExpense(x)===c.keyOfExpense(e));
  const manda=f=>{ if(!nube) return; if(m.red) f(); else m.cola.push(f); };
  const sube={cat:(e,cat)=>{ if(nube&&m.red){ const r=enNube(e); if(r) r.category=cat; } },   // sin red la categoría no se encola: la rescata `keepCategoryChoices`, como en la app
    borra:b=>manda(()=>{ const i=nube.filas.findIndex(x=>x.id===b.id); if(i>=0) nube.filas.splice(i,1); }),
    alta:r=>manda(()=>{ if(!nube.filas.some(x=>x.id===r.id)){ const y=copia(r); delete y.catStale; delete y.catAckAt; nube.filas.push(y); } }),
    dup:(e,d)=>manda(()=>{ const r=enNube(e); if(r){ if(d) r.possibleDup=true; else { delete r.possibleDup; delete r.possibleDupOf; } } }),
    recibo:(e,id)=>manda(()=>{ const r=enNube(e); if(r){ if(id) r.reciboId=id; else delete r.reciboId; } })};
  const p=v.pantalla&&v.pantalla(()=>m.state,u=>{ m.state=u(m.state); },sube);
  m.f=id=>m.state.expenses.find(e=>e.id===U(id));
  const sella=()=>{ m.state=Object.assign({},m.state,{_savedAt:c.__ahora}); m.sube(); };
  m.sube=()=>{ if(nube&&m.red){ nube.blob=copia(c.slimForCloud(m.state)); nube.rev++; } };
  const con=f=>(id,...a)=>{ const e=m.f(id); if(!e) return null; reloj(); const r=f(e,...a); sella(); return r; };
  const falta=()=>{ throw new Error("este árbol no deja sacar la ficha del gasto"); };
  const hoy=()=>{ const d=new Date(c.__ahora); return [d.getFullYear(),d.getMonth()+1,d.getDate()]; };
  m.haz={
    cat:con((e,x)=>p?p.setCat(e,x):falta()), div:con(e=>p?p.setCat(e,"inversion",true):falta()), no:con(e=>p?p.no(e):falta()), borra:con(e=>p?p.borra(e):falta()),
    fecha:con((e,d)=>p?p.fecha(e,d+"T12:00:00.000Z"):falta()),
    enlaza:con((e,rid)=>{ m.state=c.marcarCargosEnlazados(c.linkFixedPayment(m.state,e.id,rid,...hoy()),...hoy(),e.id).state; sube.recibo(m.f(e.id),m.f(e.id).reciboId); }),
    suelta:con(e=>{ const r=c.quitarCargoDeRecibo(m.state,e.id,c.__ahora); if(r&&r.state){ m.state=r.state; sube.recibo(m.f(e.id),m.f(e.id).reciboId); } }),
    mismo:con((e,si)=>{ m.state=c.resolvePossibleDup(m.state,e.id,si); if(si) sube.borra(e); else sube.dup(e,false); }),
    lee:(id,tx)=>{ reloj(); m.state=Object.assign({},m.state,{bankTx:(m.state.bankTx||[]).concat(copia(tx))}); m.state=c.reconcileFixedPaymentProofs(m.state,...hoy()); sella(); } };
  m.sinc=()=>{
    if(!nube||!m.red) return 0; reloj(); m.cola.splice(0).forEach(f=>f());
    // La app baja el estado, lo mezcla y sube el resultado; después baja las filas.
    if(!v.bajaEstado||!v.bajaFilas) throw new Error("este árbol no deja sacar la sincronización: "+v.avisos.join("; "));
    const r=v.bajaEstado(m.state,copia(nube.blob),false,String(nube.rev)); if(r.__m&&(r.__m.planInvalid||r.__m.blocked)) throw new Error("la bajada quedó bloqueada"); delete r.__m; m.state=r; m.sube();
    let n=0; const t=c.__ahora;
    m.state=v.bajaFilas(m.state,copia(nube.filas),t,x=>{ (x.recat||[]).forEach(y=>{ n++; sube.cat(y.expense,y.cat); }); (x.sinMarca||[]).forEach(e=>sube.recibo(e,e.reciboId)); (x.repairs||[]).forEach(y=>sube.dup(y.expense,y.dup));
      (x.elegidas||[]).forEach(y=>{ n++; sube.cat(y.expense,y.cat); m.acks=(m.acks||[]).concat(y); }); });
    (m.acks||[]).splice(0).forEach(y=>{ m.state=Object.assign({},m.state,{expenses:c.ackCategoryWrite(m.state.expenses,y.expense,y.cat,c.__ahora)}); });
    m.sube(); return n;
  };
  return m;
}
// Un móvil que abre desde cero: no tiene nada y adopta la nube.
export function movilNuevo(v,nube,ahora){ const m=movil(v,Object.assign(copia(v.c.buildEmpty()),{expenses:[]}),nube,ahora);
  v.c.__ahora=ahora.t+=60000; const r=v.bajaEstado(m.state,copia(nube.blob),true,String(nube.rev)); delete r.__m; m.state=r; m.state=v.bajaFilas(m.state,copia(nube.filas),v.c.__ahora,()=>{}); return m; }
