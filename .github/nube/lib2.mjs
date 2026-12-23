// Arnés: funciones REALES de un árbol (publicada o candidato), con una nube y varios móviles de mentira. Datos inventados.
import os from "node:os"; try{ os.setPriority(os.constants.priority.PRIORITY_LOW); }catch{}
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { pathToFileURL } from "node:url";
export const copia=x=>JSON.parse(JSON.stringify(x));
export const AHORA=Date.parse("2026-12-22T18:00:00Z");
export const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
export const num=id=>+String(id).slice(-6);
export const fila=(n,dia,amount,merchant,category,extra)=>Object.assign({id:uuid(n),ent:"trade_republic",date:dia+"T12:00:00.000Z",amount,merchant,obName:merchant,category,source:"ob",status:"BOOK"},extra||{});
export const NOM=fila(903,"2026-12-01",-1500,"NOMINA ACME SL","ingreso",{ent:"caixabank"}), CAFE=fila(904,"2026-12-20",3.2,"Panaderia Ejemplo","super");
export const AVISO=fila(905,"2026-12-19",11.9,"Libreria Ejemplo","ocio",{source:"macrodroid"});
// Segundo apunte igual del día: lleva su ordinal, como en la app.
export const E=(n,x,d="2026-12-22",o)=>fila(n,d,-x,"Movimiento","ingreso",o>1?{obOrd:o}:null);
export const S=(n,x,d="2026-12-22",o)=>fila(n,d,x,"Movimiento","otros",o>1?{obOrd:o}:null);
export const estado=(expenses,cambios)=>copia(Object.assign({
  accounts:[{id:"cx",ent:"caixabank",role:"ambos",value:1000},{id:"tr",ent:"trade_republic",role:"diario",spendFrom:true,value:900,rewardInv:"f1"}],
  investments:[{id:"f1",ent:"trade_republic",name:"Fondo ficticio",cur:"EUR",shares:10,value:1000,cost:800}],
  fixed:[],debts:[],goals:[],oneoffs:[],flows:[],expenses,bankTx:[],deleted:[],assets:[],aportaciones:[],obAccounts:[],budget:500,
  settings:{expenseBanks:["caixabank","trade_republic"],gTotalMode:"split"}},cambios||{}));
export async function arbol(root,cambiar){
  const { loadPureLogic }=await import(pathToFileURL(path.join(root,"scripts/load-pure-logic.mjs")).href);
  const src=f=>{ const s=fs.readFileSync(path.join(root,f),"utf8").replaceAll("\r\n","\n"); return cambiar?cambiar(f,s):s; };
  const c=loadPureLogic(src("src/shell.html").replace("<!--MC_APP_SCRIPT-->",()=>JSON.parse(src("src/build-order.json")).map(f=>src("src/modules/"+f)).join("\n")));
  c.__ahora=AHORA; c.Date=class extends Date{ constructor(...a){ super(...(a.length?a:[c.__ahora])); } static now(){ return c.__ahora; } };
  const g=src("src/modules/04-tab-gastos.js"), corta=(a,b,desde=0)=>{ const i=g.indexOf(a,desde), j=g.indexOf(b,i+1); if(i<0||j<0) throw new Error("sin ancla "+a+" / "+b); return g.slice(i,j); };
  const k=corta("  const noEsTraspaso=function(","\n  };\n")+"\n  };\n";
  const q=g.indexOf("subRekey(rekeyFixedPaymentExpense(Object.assign({},s,{"), q0=g.lastIndexOf("    set(function(s){",q), edita=g.slice(q0,g.indexOf("    // Borrado y alta en la nube",q0)); if(q<0||q0<0) throw new Error("sin ancla fecha");
  c.__pantalla=vm.runInContext("(function(leer,set,sube){ var showToast=function(){},withdrawalPending={current:{}},sourceActionBusy=function(){return false;},undoTimerRef={current:null},undoDeleteRef={current:null},setUndoDelete=function(){},keyOfE=keyOfExpense,setTimeout=function(){return 1;},clearTimeout=function(){},subirBorrado=function(b){sube.borra(b);},subirGasto=function(r){sube.alta(r);return Promise.resolve();};"
    +"cloud.enabled=function(){return true;};cloud.setExpenseCat=function(e,cat){sube.cat(e,cat);return Promise.resolve(0);};"
    +corta("  const setSub=function(","  // Las órdenes de «Pregúntame»")
    +"return {setCat:setCat,no:function(ex){const state=leer();"+k+"noEsTraspaso(ex);},borra:function(ex){const state=leer();"+corta("  const delExpense=function(","  const undoLastDelete=")+"delExpense(ex);return undoDeleteRef.current;},deshaz:function(p){undoDeleteRef.current=p;const state=leer();"+corta("  const undoLastDelete=function(","  /* Posible repetido OB")+"undoLastDelete();},fecha:function(orig,newDay){const origDay=String(orig.date).slice(0,10),signed=orig.amount,soloNombreBanco=false,upd=Object.assign({},orig,{date:newDay});"+edita+"sube.borra(orig);sube.alta(upd);}};})",c);
  return c;
}
/* Un móvil: su estado y, si se le da, la nube compartida {filas, blob}. `red=false`: nada sube ni baja. */
export function movil(c,state,nube){
  const m={c,state,nube,red:true,cola:[]};
  const enNube=e=>nube.filas.find(x=>x.id===e.id)||nube.filas.find(x=>c.keyOfExpense(x)===c.keyOfExpense(e));
  const manda=f=>{ if(!nube) return; if(m.red) f(); };
  // Fecha, borrado y marca de recibo hechos sin red esperan en la cola del móvil y suben, en orden, al recuperarla.
  const encola=f=>{ if(!nube) return; if(m.red) f(); else m.cola.push(f); };
  const sube={ cat:(e,cat)=>manda(()=>{ m.escribe=(m.escribe||0)+1; const r=enNube(e); if(r){ r.category=cat; } }),
    borra:b=>encola(()=>{ const i=nube.filas.findIndex(x=>x.id===b.id); if(i>=0) nube.filas.splice(i,1); }),
    alta:r=>encola(()=>{ if(!nube.filas.some(x=>x.id===r.id)){ const y=copia(r); delete y.catStale; delete y.catAckAt; nube.filas.push(y); } }) };
  const p=c.__pantalla(()=>m.state,u=>{ m.state=u(m.state); },sube);
  // Lo que hace la ficha: enlazar la fila a un recibo y «No es este recibo». La marca viaja a la nube con la fila.
  const marca=(e,id)=>encola(()=>{ const r=enNube(e); if(r){ if(id) r.reciboId=id; else delete r.reciboId; } });
  m.enlaza=(n,rid)=>{ const e=m.f(n); c.__ahora+=60000; const l=c.linkFixedPayment(m.state,e.id,rid,2026,12,22); m.state=c.marcarCargosEnlazados(l,2026,12,22,e.id).state; marca(m.f(n),m.f(n).reciboId); m.blob(); return m.f(n).reciboId||null; };
  m.suelta=n=>{ const e=m.f(n); c.__ahora+=60000; const r=c.quitarCargoDeRecibo(m.state,e.id,c.__ahora); if(r&&r.state){ m.state=r.state; marca(m.f(n),m.f(n).reciboId); } m.blob(); return !!(r&&r.state); };
  m.f=n=>m.state.expenses.find(e=>num(e.id)===n);
  const con=f=>(n,...a)=>{ if(!m.f(n)) return; c.__ahora+=60000; const r=f(m.f(n),...a); m.blob(); return r; };
  // El estado viaja entero: antes de subir, el móvil une lo de la nube con lo suyo (como `pullState`).
  m.blob=()=>{ if(!nube||!m.red) return; const b=nube.blob, s=m.state; if(s.reciboNo||b.reciboNo) Object.assign(s,c.reciboNoUnion(s,b)); const L=c.unionPorHora(s.deleted,s.deletedAt,b.deleted,b.deletedAt); s.deleted=L.lista; s.deletedAt=L.at; nube.blob=copia({reciboNo:s.reciboNo,reciboNoAt:s.reciboNoAt,deleted:s.deleted,deletedAt:s.deletedAt}); };
  m.cat=con((e,x)=>p.setCat(e,x)); m.div=con(e=>p.setCat(e,"inversion",true)); m.fecha=con((e,d)=>p.fecha(e,d+"T12:00:00.000Z")); m.no=con(e=>p.no(e)); m.borra=con(e=>{ m.ultimo=p.borra(e); }); m.deshaz=()=>{ if(!m.ultimo) return; c.__ahora+=1000; p.deshaz(m.ultimo); m.ultimo=null; m.blob(); };
  m.sinc=()=>{
    c.__ahora+=60000;
    if(!nube){ const r=c.reconcileObDupes(m.state); m.state=r.state; return r.recat.length; }
    if(!m.red) return 0;
    m.cola.splice(0).forEach(f=>f());
    m.blob(); const t=c.__ahora, k=c.keepCategoryChoices(m.state.expenses,copia(nube.filas),t), g=c.mergeExpensesFromCloud(k.prev,k.incoming,t,c.expenseDeletedSet(m.state));
    const r=c.reconcileObDupes(Object.assign({},m.state,{expenses:g.list})); m.state=r.state;
    r.recat.forEach(x=>sube.cat(x.expense,x.cat));
    k.recat.forEach(x=>{ sube.cat(x.expense,x.cat); m.state=Object.assign({},m.state,{expenses:c.ackCategoryWrite(m.state.expenses,x.expense,x.cat,c.__ahora)}); });
    m.blob(); return r.recat.length;
  };
  return m;
}
export const nubeDe=s=>({filas:copia(s.expenses),blob:{}});
const r2=x=>Math.round(x*100)/100;
export function mide(c,s,t=AHORA){ const b=c.monthBudgetStats(s,t,null,"split"); return {g:r2(b.spent),i:r2(b.income),n:r2(b.income-b.spent),l:r2(b.remaining),p:s.investments[0].shares}; }
export const pares=(c,s)=>s.expenses.filter(e=>c.dividendoReinvertido&&c.dividendoReinvertido(e,s)).map(e=>[num(e.id),num(c.dividendoReinvertido(e,s).id)]);
export const pide=(c,s)=>s.expenses.filter(e=>c.dividendoPosible&&c.dividendoPosible(e,s)).map(e=>num(e.id));
export const cats=s=>s.expenses.filter(e=>num(e.id)<900).map(e=>num(e.id)+":"+e.category).join(" ");
// Las parejas y las propuestas, con sus IDs: el total cuadra aunque la pareja sea la que no es (Chatin, 23/12/2026).
export const propone=(c,s)=>s.expenses.map(e=>[num(e.id),c.dividendoPosible&&(c.dividendoPosible(e,s)||c.dividendoDescartado(e,s))]).filter(x=>x[1]).map(x=>[x[0],num(x[1].id)]).sort((a,b)=>a[0]-b[0]);
export const quien=(c,s)=>JSON.stringify({par:pares(c,s).sort((a,b)=>a[0]-b[0]),ofrece:propone(c,s)});
