// Arnés C1–C5 del calendario: funciones y acciones REALES de un árbol (publicada o candidata). Datos inventados.
import os from "node:os"; try{ os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); }catch{}
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { pathToFileURL } from "node:url";
export const copia=x=>JSON.parse(JSON.stringify(x));
export const CAND=process.env.CAND||"E:/wt-calendario", PUB=process.env.PUB||"E:/wt-beta-337";
export const r2=x=>Math.round(x*100)/100;
export async function arbol(root,cambia){
  const { loadPureLogic }=await import(pathToFileURL(path.join(root,"scripts/load-pure-logic.mjs")).href);
  const lee=f=>{ const s=fs.readFileSync(path.join(root,f),"utf8").replaceAll("\r\n","\n"); return cambia?cambia(f,s):s; };
  const c=loadPureLogic(lee("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(lee("src/build-order.json")).map(f=>lee("src/modules/"+f)).join("\n")));
  const pan=lee("src/modules/14-v4-screens.js");
  const fn=n=>{ const i=pan.indexOf("\nfunction "+n+"("), j=pan.indexOf("\n}\n",i); if(i<0) throw new Error(n); return pan.slice(i,j+3); };
  vm.runInNewContext(["rp4VistoEnBanco","pr6Importables"].map(fn).join(""),c);
  c.__ahora=0; c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[c.__ahora])); } static now(){ return c.__ahora; } };
  c.cand=fs.existsSync(path.join(root,"src/lazy/calendario-logica.js"));
  if(c.cand){
    vm.runInNewContext(lee("src/lazy/calendario-logica.js"),c);
    const h=lee("src/lazy/calendario-subs.js"), i=h.indexOf("    var ponBaja=function("), j=h.indexOf("    // Dos toques seguidos",i), k=h.indexOf("  function calSubsMarca("), l=h.indexOf("  window.calSubsMarca",k);
    if(i<0||j<0||k<0||l<0) throw new Error("sin ancla acciones");
    c.__acc=vm.runInNewContext("(function(state,set,m,snack,quita){"+h.slice(k,l)
      +"var t=function(k){return k;},tf=t,mudo={current:false},trasQuitar={current:null},askConfirm=function(){return {then:function(f){f(true);}};};"
      +"var avisa=function(x,d){snack.d=d;},quitar={remove:function(id){ quita(id); var y=trasQuitar.current; trasQuitar.current=null; if(y) y(); }};"
      +"var pon=function(c,fn){ set(function(s){ var x={}; x[c]=fn(s[c]); return Object.assign({},s,x); }); };"+h.slice(i,j)+"return acciones;})",c);
  }else{
    const g=lee("src/modules/04-tab-gastos.js"), i=g.indexOf("  const subARecibos=function("), j=g.indexOf("  useEffect(()=>{ setVisible(",i); if(i<0||j<0) throw new Error("sin ancla pub");
    c.__acc=vm.runInNewContext("(function(state,set){var showToast=function(){},t=function(k){return k;},tf=t,askConfirm=function(){return {then:function(f){f(true);}};};"+g.slice(i,j)+"return {recibos:subARecibos,baja:subBaja,no:subNo};})",c);
  }
  return c;
}
export const pon=(c,iso)=>{ c.__ahora=Date.parse(iso); return c; };
export const hoyDe=c=>{ const p=c.madridYmdParts(c.__ahora); return p; };
export const modelo=(c,s)=>c.csModelo(s,c.detectSubscriptions(s.expenses),c.__ahora);
// Lo que enseñaba la publicada en «Suscripciones» (novelSubs), con sus funciones.
export function novel(c,s){ const no=s.subsDismissed||[], b=s.subsBaja||{}, k=c.subsDeRecibos(s); return c.detectSubscriptions(s.expenses).filter(x=>x.active&&no.indexOf(x.key)<0&&!(b[x.key]!=null&&!(x.lastMs>b[x.key]))&&!c.subEsRecibo(s,x,k)); }
export const acciones=(c,box)=>{ const set=u=>{ box.s=Object.assign({},u(box.s),{_savedAt:c.__ahora}); }; box.snack=box.snack||{}; return c.cand?c.__acc(box.s,set,modelo(c,box.s),box.snack,id=>set(s=>Object.assign({},s,{fixed:s.fixed.filter(f=>f.id!==id)}))):c.__acc(box.s,set); };
// Todas las cifras de fuera del calendario, con los ids: gastado, ingresos, por pagar, pagados y con qué movimiento, de 14 meses.
export function cifras(c,s,atras=4,delante=3){
  const h=hoyDe(c), ym=h.y*12+h.m-1, o={};
  const b=c.monthBudgetStats(s,c.__ahora,null,"split"); o.gastado=r2(b.spent); o.ingresos=r2(b.income);
  o.meses={};
  for(let k=ym-atras;k<=ym+delante;k++){
    const y=Math.floor(k/12), m=k%12+1, t=k===ym?h.d:k<ym?new Date(y,m,0).getDate():0, p=c.planChargesMonth(s,m,y,t);
    o.meses[y+"-"+m]={porPagar:r2(p.pendingBillsTotal),pagado:r2(p.paidBillsTotal),pend:p.pendingBills.map(x=>[x.id,r2(x.amount),x.day]),pag:p.paidBills.map(x=>[x.id,r2(x.amount),x.day,x.paidAmount]),
      con:(s.fixed||[]).map(f=>{ const st=c.fixedPaymentState(s,f,y,m,t); return [f.id,st.paid,c.reciboPagadoCon(st)]; })};
  }
  // Qué fila cuenta como gasto y cuál como pago de un recibo.
  o.filas=(s.expenses||[]).filter(x=>c.cargoDeRecibo(x,s)).map(x=>x.id).sort();
  return copia(o);
}
let N=0;
export const fila=(merchant,date,amount,p)=>Object.assign({id:"x"+(++N),date:date+"T12:00:00.000Z",amount,merchant,obName:merchant,category:"ocio",source:"ob",ent:"revolut",status:"BOOK"},p);
export const estado=(expenses,p)=>copia(Object.assign({accounts:[{id:"sb",ent:"sabadell",role:"fijos",value:900},{id:"rv",ent:"revolut",role:"diario",spendFrom:true,value:300}],investments:[],
  fixed:[],bankTx:[],debts:[],oneoffs:[],flows:[],goals:[],deleted:[],budget:900,settings:{expenseBanks:["revolut","sabadell"]},expenses,_savedAt:1},p||{}));
export const dd=n=>String(n).padStart(2,"0");
// Cobros mensuales en `dia` (31 baja al último), de `desde` (ym) a `hasta`.
export const serie=(n,dia,imp,desde,hasta,p,paso=1)=>{ const r=[]; for(let k=desde;k<=hasta;k+=paso){ const y=Math.floor(k/12), m=k%12+1; r.push(fila(n,`${y}-${dd(m)}-${dd(Math.min(dia,new Date(y,m,0).getDate()))}`,imp,p)); } return r; };
export const ym=(y,m)=>y*12+m-1;

// Bajar y subir con las mismas piezas y en el mismo orden que `syncFromCloud` y `pushAppState` (11-app-main:1035-1110 y 594).
export function baja(c,m,nube){
  if(!nube.blob) return;
  const prev=m.s, cs=copia(nube.blob), du="o", nuevo=(prev._savedAt||0)>(cs._savedAt||0);
  let b=nuevo?Object.assign({},prev):Object.assign({},prev,cs,{expenses:prev.expenses});
  const plan=c.planSyncPull(prev,cs,du,nube.rev,false,nuevo); if(!plan) throw new Error("planInvalid");
  Object.assign(b,plan);
  const e=c.estadoSyncPull(prev,cs,du,nube.rev,true,nuevo);
  if(e.fusion) e.fusion.claves.forEach(k=>{ if(Object.prototype.hasOwnProperty.call(e.fusion.estado,k)) b[k]=e.fusion.estado[k]; else delete b[k]; });
  b._stateSync=e._stateSync; b.gemelos=c.fusionarGemelos(prev.gemelos,cs.gemelos); b._historyOwner=du; m.s=b;
}
export function sube(c,m,nube){
  const sent=copia(c.slimForCloud(m.s)), exp=nube.rev||null; nube.rev=(nube.rev||0)+1; nube.blob=sent;
  m.s=c.estadoSyncAck(c.planSyncAck(m.s,"o",sent,exp,nube.rev),"o",sent,exp,nube.rev);
}
export const sinc=(c,m,nube)=>{ baja(c,m,nube); sube(c,m,nube); };
